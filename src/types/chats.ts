import { Tag } from '@src/types/tags';
import { Message } from '@src/types/messages';
import { User } from '@src/types/users';
import { Person } from '@src/types/persons';
import { WhatsAppGroup } from '@src/types/whatsappGroups';
import { ThreadController } from '@src/types/chatHandover';
import { ChatDraft } from '@src/types/chatDrafts';

export interface Chat {
	contact: Person;
	new_messages: number;
	wa_id: string;
	// Business-Scoped User ID, set when the contact hides their phone number.
	bsuid?: string | null;
	// Null for username-only (BSUID) contacts.
	phone_number?: string | null;
	last_message?: Message;
	assigned_to_user?: User;
	assigned_group: any;
	tags: Tag[];
	// A WhatsApp group chat: wa_id is the group id, the contact's name its subject
	is_group?: boolean;
	whatsapp_group?: WhatsAppGroup | null;
	// Who answers the chat on a number with Meta Business Agent; null when
	// the agent was never involved in it
	thread_controller?: ThreadController | null;
	// A prepared reply that waits for someone to send it (GC-125)
	draft?: ChatDraft | null;
}

export interface FetchChatsParams {
	limit?: number;
	offset?: number;
	chat_tag_id?: number;
	search?: string;
	assigned_to_me?: boolean;
	assigned_group?: number;
	messages_since_time?: number;
	messages_before_time?: number;
	unread?: boolean;
	is_group?: boolean;
	// Chats that wait for a user, see isChatWaiting()
	waiting?: boolean;
	blocked?: boolean;
	reported?: boolean;
	message_has_referral?: boolean;
	message_referral_source_url?: string;
	message_referral_source_id?: string;
	message_referral_source_type?: 'ad' | 'post';
	message_referral_headline?: string;
	message_referral_body?: string;
	message_referral_media_type?: 'image' | 'video';
}

export interface ChatList {
	[key: string]: Chat;
}

export interface ResolveChatRequest {
	resolved: boolean;
}

export interface ResolveChatResponse {
	wa_id: string;
	resolved: boolean;
}
