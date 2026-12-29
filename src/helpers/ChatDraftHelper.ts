import { ChatDraft, ChatDraftEvent } from '@src/types/chatDrafts';
import ChatMessageList from '@src/interfaces/ChatMessageList';
import { MessageType } from '@src/types/messages';
import { getMessageTimestamp } from '@src/helpers/MessageHelper';

/** The chat's draft after the event. Events may arrive in another order */
export const applyChatDraftEvent = (
	current: ChatDraft | null | undefined,
	event: ChatDraftEvent
): ChatDraft | null => {
	if (event.action === 'saved' && event.draft) {
		return current && current.saved_at > event.draft.saved_at
			? current
			: event.draft;
	}
	return current && current.revision !== event.revision ? current : null;
};

/** Whether something was said in the chat since the draft was written */
export const hasNewerMessages = (messages: ChatMessageList, draft: ChatDraft) =>
	Object.values(messages).some(
		(message) =>
			// Notes, assignments and other events are not messages
			message.waba_payload?.type !== MessageType.none &&
			(getMessageTimestamp(message) ?? 0) > draft.saved_at
	);
