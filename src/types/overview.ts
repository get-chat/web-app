import { Chat } from '@src/types/chats';
import { CurrentTenant, Tenant } from '@src/types/tenants';

/*
 * The multi-number view (PTSS-588): the chats of all numbers of one 360dialog
 * client in one list, on shared instances. It only reads, with the browser
 * session; a chat is opened in its own number's inbox, with that number's
 * token, so nothing is ever sent from another number than the chat's.
 */

// A view the session can open: the numbers of one client
export interface OverviewEntry {
	client_id: string;
	number_count: number;
	// The first few numbers' names, sorted by name
	names: string[];
}

export interface OverviewListResponse {
	// The account of the session: a tab logged in as another one must not use it
	username: string;
	views: OverviewEntry[];
}

export type OverviewNumber = Tenant &
	Pick<CurrentTenant, 'access_mode' | 'read_only_reason'>;

export interface OverviewNumbersResponse {
	numbers: OverviewNumber[];
}

// A chat as its number's chat list shows it, with the number
export interface OverviewChat extends Chat {
	tenant: Tenant;
}

export interface FetchOverviewChatsParams {
	limit?: number;
	offset?: number;
	// Only the chats of this number
	tenant?: string;
	search?: string;
	assigned_to_me?: boolean;
	waiting?: boolean;
}
