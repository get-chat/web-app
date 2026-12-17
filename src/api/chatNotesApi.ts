import axios from '@src/api/axiosInstance';
import { PaginatedResponse } from '@src/types/common';
import {
	ChatMention,
	ChatNote,
	CreateChatNoteRequest,
	FetchChatNotesRequest,
	FetchMentionsRequest,
	UpdateChatNoteRequest,
} from '@src/types/chatNotes';

export const fetchChatNotes = async (
	wa_id: string,
	params: FetchChatNotesRequest,
	signal?: AbortSignal
) => {
	const response = await axios.get<PaginatedResponse<ChatNote>>(
		`/chats/${encodeURIComponent(wa_id)}/notes/`,
		{ params, signal }
	);
	return response.data;
};

export const createChatNote = async (
	wa_id: string,
	data: CreateChatNoteRequest
) => {
	const response = await axios.post<ChatNote>(
		`/chats/${encodeURIComponent(wa_id)}/notes/`,
		data
	);
	return response.data;
};

// The author only
export const updateChatNote = async (
	id: string,
	data: UpdateChatNoteRequest
) => {
	const response = await axios.patch<ChatNote>(
		`/notes/${encodeURIComponent(id)}/`,
		data
	);
	return response.data;
};

// The author or an admin
export const deleteChatNote = async (id: string) => {
	await axios.delete(`/notes/${encodeURIComponent(id)}/`);
};

// Every page, up to maxPages of them
const fetchAllPages = async <T>(
	fetchPage: (offset: number) => Promise<PaginatedResponse<T>>,
	maxPages = 20
) => {
	const results: T[] = [];
	for (let page = 0; page < maxPages; page++) {
		const data = await fetchPage(results.length);
		results.push(...data.results);
		if (!data.next || data.results.length === 0) break;
	}
	return results;
};

// Every note of the chat in the time range, page by page
export const fetchAllChatNotes = (
	wa_id: string,
	params: Omit<FetchChatNotesRequest, 'offset'>,
	signal?: AbortSignal
) =>
	fetchAllPages((offset) =>
		fetchChatNotes(wa_id, { ...params, offset }, signal)
	);

// Every mention of the user, page by page
export const fetchAllMentions = (
	params: Omit<FetchMentionsRequest, 'offset'>
) => fetchAllPages((offset) => fetchMentions({ ...params, offset }));

export const fetchMentions = async (params: FetchMentionsRequest) => {
	const response = await axios.get<PaginatedResponse<ChatMention>>(
		'/mentions/',
		{ params }
	);
	return response.data;
};

// Reading it again keeps the first time
export const readMention = async (noteId: string) => {
	const response = await axios.post<ChatMention>(
		`/mentions/${encodeURIComponent(noteId)}/read/`
	);
	return response.data;
};
