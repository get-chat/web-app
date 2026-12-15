import { handleChatNoteEvents } from '@src/helpers/ChatNoteEvents';
import {
	EVENT_TOPIC_CHAT_NOTE,
	EVENT_TOPIC_COMPOSING,
	EVENT_TOPIC_MENTION,
} from '@src/Constants';
import { ChatNote } from '@src/types/chatNotes';
import { User } from '@src/types/users';

const author = { id: 5, username: 'anna' } as User;
const note: ChatNote = {
	id: 'n1',
	wa_id: '4915',
	author,
	text: 'Hi @me',
	mentioned_user_ids: [1],
	created_at: 1700000000,
	edited_at: null,
	deleted_at: null,
};

const handlers = (currentUserId = 1) => ({
	publish: jest.fn(),
	addUnreadMention: jest.fn(),
	removeUnreadMention: jest.fn(),
	notifyMention: jest.fn(),
	currentUserId,
	focusedWaIds: [] as (string | undefined)[],
});

describe('handleChatNoteEvents', () => {
	it('publishes note events for the open chat', () => {
		const h = handlers();
		const event = { action: 'created' as const, note };
		handleChatNoteEvents({ chat_note: event }, h);
		expect(h.publish).toHaveBeenCalledWith(EVENT_TOPIC_CHAT_NOTE, event);
		expect(h.addUnreadMention).not.toHaveBeenCalled();
	});

	it('counts a mention as unread and notifies of it', () => {
		const h = handlers();
		const mention = { note, read_at: null };
		handleChatNoteEvents({ mention }, h);
		expect(h.addUnreadMention).toHaveBeenCalledWith(mention);
		expect(h.publish).toHaveBeenCalledWith(EVENT_TOPIC_MENTION, mention);
		expect(h.notifyMention).toHaveBeenCalledWith(mention);
	});

	it('does not notify of a mention in the chat the user is looking at', () => {
		// Opened by its number, or by another id of the contact
		[['4915', '4915'], ['DE.123', '4915'], ['4915']].forEach((focusedWaIds) => {
			const h = { ...handlers(), focusedWaIds };
			const mention = { note, read_at: null };
			handleChatNoteEvents({ mention }, h);
			expect(h.addUnreadMention).toHaveBeenCalledWith(mention);
			expect(h.notifyMention).not.toHaveBeenCalled();
		});
	});

	it('drops the unread mention of a note deleted or edited without the user', () => {
		const h = handlers();
		handleChatNoteEvents(
			{
				chat_note: {
					action: 'deleted',
					note: { ...note, text: '', mentioned_user_ids: [] },
				},
			},
			h
		);
		handleChatNoteEvents(
			{
				chat_note: {
					action: 'edited',
					note: { ...note, mentioned_user_ids: [7] },
				},
			},
			h
		);
		expect(h.removeUnreadMention).toHaveBeenCalledTimes(2);
		expect(h.removeUnreadMention).toHaveBeenCalledWith('n1');
	});

	it('keeps the unread mention of a note that still mentions the user', () => {
		const h = handlers();
		handleChatNoteEvents({ chat_note: { action: 'edited', note } }, h);
		expect(h.removeUnreadMention).not.toHaveBeenCalled();
	});

	it('does not notify the author of their own mention', () => {
		const h = handlers(5);
		handleChatNoteEvents({ mention: { note, read_at: null } }, h);
		expect(h.notifyMention).not.toHaveBeenCalled();
	});

	it('publishes "someone is replying"', () => {
		const h = handlers();
		const composing = {
			wa_id: '4915',
			user: { id: 5, username: 'anna', first_name: '', last_name: '' },
		};
		handleChatNoteEvents({ composing }, h);
		expect(h.publish).toHaveBeenCalledWith(EVENT_TOPIC_COMPOSING, composing);
	});

	it('ignores payloads without these events', () => {
		const h = handlers();
		handleChatNoteEvents({ chat_resolved: undefined }, h);
		handleChatNoteEvents(undefined, h);
		expect(h.publish).not.toHaveBeenCalled();
	});
});
