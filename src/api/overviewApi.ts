import api from '@src/api/axiosInstance';
import { PaginatedResponse } from '@src/types/common';
import {
	FetchOverviewChatsParams,
	OverviewChat,
	OverviewListResponse,
	OverviewNumbersResponse,
} from '@src/types/overview';

// The multi-number view works with the backend session only, never the tab's
// token: the token belongs to one inbox. withCredentials sends the session
// cookie also when the API runs on another origin (local dev).
const withSession = { withCredentials: true };

const viewURL = (clientId: string) =>
	`/overview/${encodeURIComponent(clientId)}/`;

export const fetchOverviews = async () => {
	const response = await api.get<OverviewListResponse>(
		'/overview/',
		withSession
	);
	return response.data;
};

export const fetchOverviewNumbers = async (clientId: string) => {
	const response = await api.get<OverviewNumbersResponse>(
		`${viewURL(clientId)}numbers/`,
		withSession
	);
	return response.data;
};

export const fetchOverviewChats = async (
	clientId: string,
	params: FetchOverviewChatsParams,
	signal?: AbortSignal
) => {
	const response = await api.get<PaginatedResponse<OverviewChat>>(
		`${viewURL(clientId)}chats/`,
		{ ...withSession, params, signal }
	);
	return response.data;
};
