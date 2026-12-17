import { User } from '@src/types/users';

// An internal note on a chat (GC-80): seen by the team only, never sent to
// the customer. A deleted note keeps no text and no mentions
export interface ChatNote {
	id: string;
	wa_id: string;
	// Null once the author's account is deleted
	author: User | null;
	text: string;
	mentioned_user_ids: number[];
	created_at: number;
	edited_at: number | null;
	deleted_at: number | null;
}

export type ChatNoteAction = 'created' | 'edited' | 'deleted';

// Sent to the users who read the chat
export interface ChatNoteEvent {
	action: ChatNoteAction;
	note: ChatNote;
}

// The current user mentioned in a note
export interface ChatMention {
	note: ChatNote;
	read_at: number | null;
}

// Someone else is typing a reply in a chat the current user reads
export interface ComposingEvent {
	wa_id: string;
	user: {
		id: number;
		username: string;
		first_name: string;
		last_name: string;
	};
}

export interface FetchChatNotesRequest {
	limit?: number;
	offset?: number;
	since_time?: number;
	before_time?: number;
}

export interface CreateChatNoteRequest {
	text: string;
	mentioned_user_ids?: number[];
}

export interface UpdateChatNoteRequest {
	text?: string;
	mentioned_user_ids?: number[];
}

export interface FetchMentionsRequest {
	unread?: boolean;
	limit?: number;
	offset?: number;
}
