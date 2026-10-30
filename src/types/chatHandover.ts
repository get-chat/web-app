import { User } from '@src/types/users';

// Who answers a chat on a number with Meta Business Agent (MBA): the agent
// ('mba') or the team in the inbox ('inbox')
export type ThreadController = 'mba' | 'inbox';

export interface ChatHandoverEvent {
	timestamp: number;
	wa_id: string;
	// Who holds the chat after this event
	controller: ThreadController;
	// What caused it: a Meta webhook, the inbox inferring it from message
	// routing, an inbox user sending a message, or the hand-over action
	initiator: 'handover_webhook' | 'inferred' | 'message_sent' | 'api';
	done_by?: User | null;
	// Why the agent handed the chat to the team, e.g. 'customer_request', and
	// its summary of the conversation so far ('* ' bullets, one per line)
	reason?: string | null;
	summary?: string | null;
}

export interface FetchChatHandoverEventsRequest {
	wa_id: string;
	before_time?: number;
	since_time?: number;
}

export interface HandoverChatResponse {
	thread_controller: ThreadController;
	// `pass` hands the chat to the agent now; `release` (on an idle chat)
	// leaves the customer's next message to it
	action?: 'pass' | 'release';
}

// 409 while messages to the chat are still being sent
export interface HandoverChatConflict {
	reason: string;
}
