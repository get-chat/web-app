import api from './axiosInstance';
import { fetchAllPages } from '@src/api/pagination';
import {
	CreateSavedResponseRequest,
	FetchSavedResponsesParams,
	SavedResponse,
	UpdateSavedResponseRequest,
} from '../types/savedResponses';
import { PaginatedResponse } from '@src/types/common';

const SAVED_RESPONSES_PER_PAGE = 100;

export const fetchSavedResponses = async (
	params?: FetchSavedResponsesParams
) => {
	const response = await api.get<PaginatedResponse<SavedResponse>>(
		'/saved_responses/',
		{ params }
	);
	return response.data;
};

// All of them: a shortcut has to find its quick reply however old it is
export const fetchAllSavedResponses = () =>
	fetchAllPages(
		(offset) =>
			fetchSavedResponses({ limit: SAVED_RESPONSES_PER_PAGE, offset }),
		Infinity
	);

export const createSavedResponse = async (data: CreateSavedResponseRequest) => {
	const response = await api.post<SavedResponse>('/saved_responses/', data);
	return response.data;
};

export const updateSavedResponse = async (
	id: number,
	data: UpdateSavedResponseRequest
) => {
	const response = await api.patch<SavedResponse>(
		`/saved_responses/${id}/`,
		data
	);
	return response.data;
};

export const deleteSavedResponse = async (id: number): Promise<void> => {
	await api.delete(`/saved_responses/${id}/`);
};
