import { User } from '@src/types/users';

// A reply prepared for the chat (GC-125), e.g. by an AI agent through the
// Inbox MCP: one per chat, shared by its readers, sent only when one of them
// sends it
export interface ChatDraft {
	// New with every save: sending or discarding this draft leaves a newer one
	revision: string;
	text: string;
	// Null once their account is deleted
	saved_by: Pick<User, 'id' | 'username' | 'first_name' | 'last_name'> | null;
	saved_at: number;
}

// Sent to the users who read the chat
export interface ChatDraftEvent {
	action: 'saved' | 'discarded';
	wa_id: string;
	revision: string;
	draft: ChatDraft | null;
}
