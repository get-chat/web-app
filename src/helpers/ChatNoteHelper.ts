import ChatMessageList from '@src/interfaces/ChatMessageList';
import { ChatNote, ChatNoteEvent } from '@src/types/chatNotes';
import { Chat } from '@src/types/chats';
import { Message, MessageType } from '@src/types/messages';
import { User, UserList } from '@src/types/users';
import { generateEmptyMessage } from '@src/helpers/MessageHelper';

// Notes are kept in a chat's message list under a key of their own, so an
// edit or a deletion finds the note it changes
export const chatNoteKey = (noteId: string) => 'note_' + noteId;

export const fromChatNote = (note: ChatNote): Message => {
	const id = chatNoteKey(note.id);
	return {
		...generateEmptyMessage(),
		id,
		customer_wa_id: note.wa_id,
		note,
		waba_payload: {
			id,
			type: MessageType.none,
			timestamp: note.created_at.toString(),
		},
	};
};

export const fromChatNotes = (notes: ChatNote[]): ChatMessageList => {
	const result: ChatMessageList = {};
	notes.forEach((note) => {
		if (note.deleted_at) return;
		const prepared = fromChatNote(note);
		result[prepared.id] = prepared;
	});
	return result;
};

/**
 * The chat's message list with a note event applied: a created note put in,
 * an edited one replaced (when it is shown: an older note not loaded stays
 * out), a deleted one taken out. Notes of other chats leave it as it is.
 */
export const applyChatNoteEvent = (
	messages: ChatMessageList,
	event: ChatNoteEvent,
	waId: string | undefined
): ChatMessageList => {
	if (!waId || event.note.wa_id !== waId) return messages;
	const key = chatNoteKey(event.note.id);
	if (event.action === 'deleted' || event.note.deleted_at) {
		if (!(key in messages)) return messages;
		const { [key]: _removed, ...rest } = messages;
		return rest;
	}
	if (event.action === 'edited' && !(key in messages)) return messages;
	return { ...messages, [key]: fromChatNote(event.note) };
};

export const getUserDisplayName = (
	user: Pick<User, 'username' | 'first_name' | 'last_name'> | null | undefined
) => {
	if (!user) return '';
	const name = [user.first_name, user.last_name]
		.filter(Boolean)
		.join(' ')
		.trim();
	return name || user.username;
};

const READS_ASSIGNED = ['user', 'group', 'all'];
const READS_GROUP = ['group', 'all'];

/** Whether the user reads the chat, as the server decides it */
export const readsChat = (user: User, chat: Chat | undefined) => {
	const canRead = user.permissions?.can_read_chats;
	if (canRead === 'all') return true;
	if (!chat || !canRead) return false;
	if (chat.assigned_to_user?.id === user.id && READS_ASSIGNED.includes(canRead))
		return true;
	const groupId = chat.assigned_group?.id;
	return (
		groupId !== undefined &&
		READS_GROUP.includes(canRead) &&
		(user.groups ?? []).some((group) => group.id === groupId)
	);
};

/**
 * The members who may be mentioned in the chat's notes: those who read it,
 * apart from the current user and API users. The server checks it again.
 */
export const getMentionableUsers = (
	users: UserList,
	chat: Chat | undefined,
	currentUserId?: number
) =>
	Object.values(users)
		.filter(
			(user) =>
				user.id !== currentUserId &&
				user.profile?.role !== 'app' &&
				readsChat(user, chat)
		)
		.sort((a, b) => getUserDisplayName(a).localeCompare(getUserDisplayName(b)));

const escapeRegExp = (text: string) =>
	text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The ids of the users the text mentions as @username */
export const extractMentionedUserIds = (text: string, users: User[]) =>
	users
		.filter((user) =>
			new RegExp(
				`(?:^|\\s)@${escapeRegExp(user.username)}(?=$|[\\s.,!?;:)])`,
				'i'
			).test(text)
		)
		.map((user) => user.id)
		.sort((a, b) => a - b);

/** What follows an @ the text ends with, while a mention is being typed */
export const getMentionQuery = (text: string): string | undefined => {
	const match = /(?:^|\s)@([^\s@]*)$/.exec(text);
	return match ? match[1] : undefined;
};

export const filterMentionableUsers = (users: User[], query: string) => {
	const needle = query.toLowerCase();
	return users.filter(
		(user) =>
			user.username.toLowerCase().includes(needle) ||
			getUserDisplayName(user).toLowerCase().includes(needle)
	);
};

/**
 * The composer's HTML with the @ being typed at its end replaced by the
 * user's @username and a space
 */
export const insertMentionIntoHtml = (html: string, username: string) => {
	const trimmed = html.replace(/(<br\s*\/?>)+$/i, '');
	const mention = '@' + username + '&nbsp;';
	// A new line is a <div> (or ends in a <br>) in a contenteditable: the @
	// may be followed by the tags that close it
	const match = /@[^\s@<>&;]*((?:<br\s*\/?>|<\/[a-z]+>)*)$/i.exec(trimmed);
	if (match) {
		const closingTags = match[1].replace(/<br\s*\/?>/gi, '');
		return trimmed.slice(0, match.index) + mention + closingTags;
	}
	return trimmed + mention;
};
