import {
	applyChatNoteEvent,
	chatNoteKey,
	extractMentionedUserIds,
	filterMentionableUsers,
	fromChatNote,
	fromChatNotes,
	getMentionableUsers,
	getMentionQuery,
	getUserDisplayName,
	insertMentionIntoHtml,
	readsChat,
} from '@src/helpers/ChatNoteHelper';
import { ChatNote } from '@src/types/chatNotes';
import { Chat } from '@src/types/chats';
import { User, UserPermissions } from '@src/types/users';

const user = (
	id: number,
	username: string,
	canRead: UserPermissions['can_read_chats'],
	extra: Partial<User> = {}
): User => ({
	url: '',
	id,
	username,
	first_name: '',
	last_name: '',
	email: '',
	profile: {
		role: 'user',
		is_available: true,
		max_open_chats: null,
		avatar: '',
		large_avatar: '',
	},
	groups: [],
	permissions: {
		can_use_tags: true,
		can_read_chats: canRead,
		can_write_to_chats: canRead,
	},
	...extra,
});

const note = (overrides: Partial<ChatNote> = {}): ChatNote => ({
	id: 'n1',
	wa_id: '4915',
	author: null,
	text: 'Call back',
	mentioned_user_ids: [],
	created_at: 1700000000.5,
	edited_at: null,
	deleted_at: null,
	...overrides,
});

describe('fromChatNote', () => {
	it('keeps the note in the timeline under its own key and time', () => {
		const message = fromChatNote(note());
		expect(message.id).toBe('note_n1');
		expect(message.customer_wa_id).toBe('4915');
		expect(message.note?.text).toBe('Call back');
		expect(message.waba_payload?.timestamp).toBe('1700000000.5');
		// Never counted as the customer's message
		expect(message.from_us).toBe(true);
	});

	it('leaves deleted notes out of a list', () => {
		const list = fromChatNotes([
			note(),
			note({ id: 'n2', deleted_at: 1700000001 }),
		]);
		expect(Object.keys(list)).toEqual(['note_n1']);
	});
});

describe('applyChatNoteEvent', () => {
	const shown = { [chatNoteKey('n1')]: fromChatNote(note()) };

	it('adds a created note of the open chat', () => {
		const next = applyChatNoteEvent({}, { action: 'created', note: note() });
		expect(Object.keys(next)).toEqual(['note_n1']);
	});

	it('replaces an edited note that is shown, and only then', () => {
		const edited = note({ text: 'Called', edited_at: 1700000100 });
		const next = applyChatNoteEvent(shown, { action: 'edited', note: edited });
		expect(next.note_n1.note?.text).toBe('Called');
		expect(applyChatNoteEvent({}, { action: 'edited', note: edited })).toEqual(
			{}
		);
	});

	it('takes a deleted note out', () => {
		const next = applyChatNoteEvent(shown, {
			action: 'deleted',
			note: note({ deleted_at: 1700000200 }),
		});
		expect(next).toEqual({});
	});
});

describe('mentions', () => {
	const anna = user(1, 'anna', 'all', { first_name: 'Anna', last_name: 'Ek' });
	const bob = user(2, 'bob.s', 'user');
	const cem = user(3, 'cem', 'group', {
		groups: [{ id: 7, name: 'Sales' }],
	});
	const bot = user(4, 'bot', 'all', {
		profile: {
			role: 'app',
			is_available: true,
			max_open_chats: null,
			avatar: '',
			large_avatar: '',
		},
	});
	const users = { 1: anna, 2: bob, 3: cem, 4: bot };
	const chat = (extra: Partial<Chat>) =>
		({ wa_id: '4915', assigned_group: null, ...extra } as Chat);

	it('follows who reads the chat', () => {
		expect(readsChat(anna, chat({}))).toBe(true);
		expect(readsChat(bob, chat({}))).toBe(false);
		expect(readsChat(bob, chat({ assigned_to_user: bob }))).toBe(true);
		expect(readsChat(cem, chat({ assigned_group: { id: 7 } }))).toBe(true);
		expect(readsChat(cem, chat({ assigned_group: { id: 8 } }))).toBe(false);
	});

	it('offers the readers but the current user and API users', () => {
		const offered = getMentionableUsers(
			users,
			chat({ assigned_to_user: bob }),
			1
		);
		expect(offered.map((u) => u.id)).toEqual([2]);
		expect(
			getMentionableUsers(users, chat({ assigned_group: { id: 7 } })).map(
				(u) => u.id
			)
		).toEqual([1, 3]);
	});

	it('finds the @usernames in a text', () => {
		expect(
			extractMentionedUserIds('@bob.s, can you ask @anna? not@cem', [
				anna,
				bob,
				cem,
			])
		).toEqual([1, 2]);
		expect(extractMentionedUserIds('@annabelle', [anna])).toEqual([]);
	});

	it('tells a username with a dot from one it starts with', () => {
		const shortBob = user(5, 'bob', 'all');
		const both = [shortBob, bob];
		const ids = (text: string) => extractMentionedUserIds(text, both);
		expect(ids('@bob.s please check')).toEqual([2]);
		expect(ids('Ask @BOB.S.')).toEqual([2]);
		expect(ids('Ask @bob. And then?')).toEqual([5]);
		expect(ids('Ask @bob...')).toEqual([5]);
		expect(ids('(@bob) @bob,ok')).toEqual([5]);
		expect(ids('@bob and\n@bob.s')).toEqual([2, 5]);
		// Someone else, who cannot be mentioned
		expect(ids('@bob.x please check')).toEqual([]);
		expect(ids('')).toEqual([]);
	});

	it('reads the @ being typed', () => {
		expect(getMentionQuery('Hi @an')).toBe('an');
		expect(getMentionQuery('@')).toBe('');
		expect(getMentionQuery('mail@example')).toBeUndefined();
		expect(getMentionQuery('Hi @anna ')).toBeUndefined();
	});

	it('filters by username and name', () => {
		expect(filterMentionableUsers([anna, bob], 'ek')).toEqual([anna]);
		expect(filterMentionableUsers([anna, bob], 'BOB')).toEqual([bob]);
	});

	it('puts the picked user in place of the @ being typed', () => {
		expect(insertMentionIntoHtml('Hi @an', 'anna')).toBe('Hi @anna&nbsp;');
		expect(insertMentionIntoHtml('Hi&nbsp;@<br>', 'anna')).toBe(
			'Hi&nbsp;@anna&nbsp;'
		);
	});

	it('inserts the mention on the line the @ is typed on', () => {
		expect(insertMentionIntoHtml('line1<div>@an</div>', 'anna')).toBe(
			'line1<div>@anna&nbsp;</div>'
		);
		expect(insertMentionIntoHtml('line1<div>@an<br></div>', 'anna')).toBe(
			'line1<div>@anna&nbsp;</div>'
		);
	});

	it('names users by their name, else their username', () => {
		expect(getUserDisplayName(anna)).toBe('Anna Ek');
		expect(getUserDisplayName(bob)).toBe('bob.s');
		expect(getUserDisplayName(null)).toBe('');
	});
});
