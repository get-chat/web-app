import api from '@src/api/axiosInstance';
import { ApiResponse, PaginatedResponse } from '@src/types/common';
import {
	CreateMessageRequest,
	CreateMessageResponse,
	FetchMessagesRequest,
	MarkAsReceivedRequest,
	Message,
} from '@src/types/messages';

export const fetchMessages = async (
	params: FetchMessagesRequest,
	signal?: AbortSignal
) => {
	const response = await api.get<PaginatedResponse<Message>>('/messages/', {
		params,
		signal,
	});
	return response.data;
};

export const fetchMessage = async (id: string) => {
	const response = await api.get<Message>(`/messages/${id}/`);
	return response.data;
};

// A queued message's id is its Idempotency-Key, the same on every retry: when
// the server already took the message, it answers with that one (GC-117)
export const createMessage = async ({
	pending_message_unique_id: idempotencyKey,
	...data
}: CreateMessageRequest) => {
	const response = await api.post<CreateMessageResponse>(
		'/messages/',
		data,
		idempotencyKey
			? { headers: { 'Idempotency-Key': idempotencyKey } }
			: undefined
	);
	return {
		status: response.status,
		data: response.data,
	} as ApiResponse<CreateMessageResponse>;
};

export const markAsReceived = async (
	data: MarkAsReceivedRequest,
	signal?: AbortSignal
) => {
	return await api.post('/mark_as_received/', data, { signal });
};
