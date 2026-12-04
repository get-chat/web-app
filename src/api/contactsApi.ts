import axios from '@src/api/axiosInstance';
import {
	Contact,
	FetchContactsRequest,
	ResolveContactResponse,
} from '@src/types/contacts';
import { PaginatedResponse } from '@src/types/common';

export const resolveContact = async (wa_id: string) => {
	const response = await axios.get<ResolveContactResponse>(
		`/contacts/${wa_id}/`
	);
	return response.data;
};

export const fetchContacts = async (params: FetchContactsRequest) => {
	const response = await axios.get<PaginatedResponse<Contact>>(`/contacts/`, {
		params,
	});
	return response.data;
};

// Blocks the customer from messaging the business in WhatsApp. WhatsApp only
// allows it within 24 hours of the customer's last message. The reason is kept
// in the Inbox only; the API refuses an empty one, so none is sent then.
export const blockContact = async (wa_id: string, reason?: string) => {
	await axios.post(
		`/contacts/${encodeURIComponent(wa_id)}/block`,
		reason ? { reason } : {}
	);
};

export const unblockContact = async (wa_id: string) => {
	await axios.post(`/contacts/${encodeURIComponent(wa_id)}/unblock`);
};
