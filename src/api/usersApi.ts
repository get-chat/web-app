import axios from './axiosInstance';
import { AxiosRequestConfig } from 'axios';
import { EmptyResponse, PaginatedResponse } from '@src/types/common';
import {
	ChangeUserPasswordRequest,
	CreateUserRequest,
	CreateUserResponse,
	UpdateUserAvailabilityRequest,
	UpdateUserAvailabilityResponse,
	UpdateUserRequest,
	User,
} from '@src/types/users';
import api from './axiosInstance';

// `includeOpenChats` adds `open_chats` and `effective_max_open_chats` to the users
export const fetchUsers = async (limit?: number, includeOpenChats = false) => {
	const response = await axios.get<PaginatedResponse<User>>('/users/', {
		params: {
			...(limit && { limit }),
			...(includeOpenChats && { include_open_chats: true }),
		},
	});
	return response.data;
};

export const fetchCurrentUser = async (
	config?: AxiosRequestConfig
): Promise<User> => {
	const response = await axios.get<User>('/users/current/', config);
	return response.data;
};

export const updateUserAvailability = async (
	user_id: number,
	data: UpdateUserAvailabilityRequest,
	config?: AxiosRequestConfig
) => {
	const response = await api.patch<UpdateUserAvailabilityResponse>(
		`/users/${user_id}/availability`,
		data,
		config
	);
	return response.data;
};

// Admin only
export const updateUser = async (user_id: number, data: UpdateUserRequest) => {
	const response = await api.patch<User>(`/users/${user_id}/`, data);
	return response.data;
};

// Admin only. The response contains an activation_url, which is returned only once.
export const createUser = async (data: CreateUserRequest) => {
	const response = await api.post<CreateUserResponse>('/users/', data);
	return response.data;
};

// Admin only. The create endpoint doesn't accept a password, it is set separately.
export const changeUserPassword = async (
	user_id: number,
	data: ChangeUserPasswordRequest
) => {
	const response = await api.put<EmptyResponse>(
		`/users/${user_id}/password/change/`,
		data
	);
	return response.data;
};
