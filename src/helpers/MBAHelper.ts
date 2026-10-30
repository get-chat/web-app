import axios from 'axios';
import PendingMessage from '@src/interfaces/PendingMessage';
import ChatMessageList from '@src/interfaces/ChatMessageList';
import { getMessageTimestamp, isPending } from '@src/helpers/MessageHelper';
import { HandoverChatConflict } from '@src/types/chatHandover';

// Outgoing messages older than this without a status are not counted as
// still being sent: the server's 409 still guards a hand-back
export const PENDING_OUTGOING_MAX_AGE_SECONDS = 10 * 60;

/**
 * Whether messages to this chat are not sent yet: queued in the app, or
 * created recently and without a status from WhatsApp. Handing the chat back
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
			!message.is_failed &&
			!message.assignment_event &&
			!message.tagging_event &&
			!message.handover_event &&
			isPending(message) &&
			(getMessageTimestamp(message) ?? 0) >= recentSince
	);
};

/** The server's reason for refusing a hand-back (409), if that's the error */
export const getHandBackConflictReason = (error: unknown) => {
	if (!axios.isAxiosError(error) || error.response?.status !== 409) {
		return undefined;
	}
	const reason = (error.response.data as HandoverChatConflict | undefined)
		?.reason;
	return typeof reason === 'string' && reason ? reason : undefined;
};
