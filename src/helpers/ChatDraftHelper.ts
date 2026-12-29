import PubSub from 'pubsub-js';
import { EVENT_TOPIC_CHAT_DRAFT } from '@src/Constants';
import { Chat } from '@src/types/chats';
import { Message } from '@src/types/messages';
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

/**
 * To be called before chats are requested: the answer may predate the draft
 * events that arrive meanwhile
 */
export const collectChatDraftEvents = () => {
	const events: ChatDraftEvent[] = [];
	const token = PubSub.subscribe(
		EVENT_TOPIC_CHAT_DRAFT,
		(_topic: string, event: ChatDraftEvent) => {
			events.push(event);
		}
	);
	return {
		applyTo: (loaded: Chat): Chat =>
			events
				.filter((event) => event.wa_id === loaded.wa_id)
				.reduce(
					(chat, event) => ({
						...chat,
						draft: applyChatDraftEvent(chat.draft, event),
					}),
					loaded
				),
		stop: () => PubSub.unsubscribe(token),
	};
};

/**
 * Whether something was said in the chat since the draft was written. The
 * messages loaded may be older history, without the chat's last one
 */
export const hasNewerMessages = (
	messages: ChatMessageList,
	lastMessage: Message | undefined,
	draft: ChatDraft
) =>
	[...Object.values(messages), ...(lastMessage ? [lastMessage] : [])].some(
		(message) =>
			// Notes, assignments and other events are not messages
			message.waba_payload?.type !== MessageType.none &&
			(getMessageTimestamp(message) ?? 0) > draft.saved_at
	);
