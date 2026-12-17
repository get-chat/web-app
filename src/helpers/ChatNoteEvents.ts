import { LegacyWabaWebhookWabaPayload } from '@src/types/messages';
import { ChatMention } from '@src/types/chatNotes';
import {
	EVENT_TOPIC_CHAT_NOTE,
	EVENT_TOPIC_COMPOSING,
	EVENT_TOPIC_MENTION,
} from '@src/Constants';

export interface ChatNoteEventHandlers {
	publish: (topic: string, data: unknown) => void;
	// The user was mentioned: count it as unread
	addUnreadMention: (mention: ChatMention) => void;
	// A note no longer mentions the user (deleted, or edited without them)
	removeUnreadMention: (noteId: string) => void;
	// The user was mentioned by someone else: tell them
	notifyMention: (mention: ChatMention) => void;
	currentUserId?: number;
	// The chat the user has open and is looking at, as routed and by its
	// canonical wa_id: no notification for it
	focusedWaIds: (string | undefined)[];
}

/**
 * Hands the GC-80 events of a getchat_webhook socket message on: notes to
 * the open chat, mentions to the unread count (and a notification when
 * someone else wrote the note), "someone is replying" to the chat view.
 */
export const handleChatNoteEvents = (
	payload: LegacyWabaWebhookWabaPayload | undefined,
	handlers: ChatNoteEventHandlers
) => {
	if (!payload) return;

	const chatNote = payload.chat_note;
	if (chatNote) {
		handlers.publish(EVENT_TOPIC_CHAT_NOTE, chatNote);
		const userId = handlers.currentUserId;
		if (
			userId !== undefined &&
			(chatNote.action === 'deleted' ||
				chatNote.note.deleted_at ||
				!chatNote.note.mentioned_user_ids.includes(userId))
		) {
			handlers.removeUnreadMention(chatNote.note.id);
		}
	}

	const mention = payload.mention;
	if (mention) {
		handlers.addUnreadMention(mention);
		handlers.publish(EVENT_TOPIC_MENTION, mention);
		const author = mention.note.author;
		if (
			author &&
			author.id !== handlers.currentUserId &&
			!handlers.focusedWaIds.includes(mention.note.wa_id)
		) {
			handlers.notifyMention(mention);
		}
	}

	if (payload.composing) {
		handlers.publish(EVENT_TOPIC_COMPOSING, payload.composing);
	}
};
