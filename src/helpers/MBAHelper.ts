import axios from 'axios';
import PendingMessage from '@src/interfaces/PendingMessage';
import ChatMessageList from '@src/interfaces/ChatMessageList';
import {
	getMessageEchoOrigin,
	getMessageTimestamp,
} from '@src/helpers/MessageHelper';
import { HandoverChatFailure } from '@src/types/chatHandover';

// The server waits this long for a message to be sent before a hand-back
// (409); an older one is stuck in retries and doesn't hold the chat
export const PENDING_OUTGOING_MAX_AGE_SECONDS = 10 * 60;

/**
 * Whether messages to this chat are not sent yet: queued in the app, or sent
 * from the inbox recently and not accepted by WhatsApp yet (no wamid), as the
 * server counts them. Messages of Meta Business Agent and echoes of other
 * apps' messages always have a wamid, whether or not their statuses reach
 * the inbox. Handing the chat back
 * to Meta Business Agent then would let it take the chat before the customer
 * has the team's last reply.
 */
export const hasPendingOutgoingMessages = (
	waId: string | undefined,
	pendingMessages: PendingMessage[],
	messages: ChatMessageList,
	nowSeconds = Date.now() / 1000
) => {
	if (!waId) return false;
	const isQueued = pendingMessages.some(
		(pendingMessage) =>
			pendingMessage.requestBody?.wa_id === waId && !pendingMessage.isFailed
	);
	if (isQueued) return true;

	const recentSince = nowSeconds - PENDING_OUTGOING_MAX_AGE_SECONDS;
	return Object.values(messages).some(
		(message) =>
			message.from_us &&
			!message.waba_payload?.id &&
			!message.sent_by_mba &&
			!getMessageEchoOrigin(message) &&
			!message.is_failed &&
			!message.assignment_event &&
			!message.tagging_event &&
			!message.handover_event &&
			(getMessageTimestamp(message) ?? 0) >= recentSince
	);
};

// Why a hand-back failed: a message to the chat is still unsent (409, the
// user can retry once it is sent), 360dialog or Meta refused the thread-control
// pass (502, the chat stays with the team), or anything else
export type HandBackFailure = 'unsent_messages' | 'refused' | 'failed';

export const getHandBackFailure = (error: unknown): HandBackFailure => {
	if (!axios.isAxiosError(error)) return 'failed';
	switch (error.response?.status) {
		case 409:
			return 'unsent_messages';
		case 502:
			return 'refused';
		default:
			return 'failed';
	}
};

/** The server's reason for a failed hand-back (409 and 502 carry one) */
export const getHandBackFailureReason = (error: unknown) => {
	if (!axios.isAxiosError(error)) return undefined;
	const reason = (error.response?.data as HandoverChatFailure | undefined)
		?.reason;
	return typeof reason === 'string' && reason ? reason : undefined;
};
