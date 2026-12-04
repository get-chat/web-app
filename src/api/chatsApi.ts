import axios from '@src/api/axiosInstance';
import { PaginatedResponse } from '@src/types/common';
import {
	Chat,
	FetchChatsParams,
	ResolveChatRequest,
	ResolveChatResponse,
} from '@src/types/chats';
import {
	ChatHandoverEvent,
	FetchChatHandoverEventsRequest,
	HandoverChatResponse,
} from '@src/types/chatHandover';
import api from '@src/api/axiosInstance';

export const fetchChats = async (
	params: FetchChatsParams,
	dynamic_filters?: { [key: string]: any },
	signal?: AbortSignal
) => {
	const response = await axios.get<PaginatedResponse<Chat>>('/chats/', {
		params: { ...params, ...dynamic_filters },
		signal,
	});
	return response.data;
};

export const fetchChat = async (wa_id: string) => {
	const response = await axios.get<Chat>(
		`/chats/${encodeURIComponent(wa_id)}/`
	);
	return response.data;
};

export const updateResolved = async (
	wa_id: string,
	data: ResolveChatRequest
) => {
	const response = await api.patch<ResolveChatResponse>(
		`/chats/${encodeURIComponent(wa_id)}/resolve`,
		data
	);
	return response.data;
};

// Hands the chat back to Meta Business Agent. Taking it over needs no call:
// sending a message does that
export const handoverChat = async (wa_id: string) => {
	const response = await axios.post<HandoverChatResponse>(
		`/chats/${encodeURIComponent(wa_id)}/handover`
	);
	return response.data;
};

export const fetchChatHandoverEvents = async (
	params: FetchChatHandoverEventsRequest,
	signal?: AbortSignal
) => {
	const response = await axios.get<PaginatedResponse<ChatHandoverEvent>>(
		'/chat_handover_events/',
		{ params, signal }
	);
	return response.data;
};
