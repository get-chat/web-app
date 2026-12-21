import { AxiosError } from 'axios';
import api from '@src/api/axiosInstance';
import {
	ChangePasswordRequest,
	ConvertRefreshTokenRequest,
	ConvertRefreshTokenResponse,
	LoginRequest,
	LoginResponse,
	SetPasswordWithActivationCodeRequest,
	SetPasswordWithActivationCodeResponse,
} from '@src/types/auth';
import { EmptyResponse } from '@src/types/common';

// Logs in with the password. On a shared instance it also opens a backend
// session of the account (PTSS-588), which the multi-number view reads with.
// Elsewhere, and on backends before it, the session login does not exist
// (404, or 405 where the path is taken): the token login answers the same.
export const login = async (data: LoginRequest) => {
	try {
		const response = await api.post<LoginResponse>('/auth/session/', data, {
			// Keep the session cookie also when the API runs on another origin
			// (local dev)
			withCredentials: true,
		});
		return response.data;
	} catch (error: any | AxiosError) {
		if (![404, 405].includes(error?.response?.status)) throw error;
	}
	const response = await api.post<LoginResponse>('/auth/token/', data);
	return response.data;
};

// Retrieves the auth token using the backend session cookie, if any: the one
// of the inbox the session serves, or with `tenant`, of that inbox of the
// account, without switching the session (403 if it may not enter it)
export const fetchSessionToken = async (tenant?: string) => {
	const response = await api.get<LoginResponse>('/auth/token/current/', {
		// Send the session cookie also when the API runs on another origin (local dev)
		withCredentials: true,
		...(tenant && { params: { tenant } }),
	});
	return response.data;
};

export const changePassword = async (data: ChangePasswordRequest) => {
	const response = await api.put<EmptyResponse>(
		'/users/password/change/',
		data
	);
	return response.data;
};

// Clears the backend session (Django LogoutView, POST-only since Django 5.0)
export const logout = async () => {
	const response = await api.post<EmptyResponse>('/auth/logout/', undefined, {
		// Send the session cookie also when the API runs on another origin (local dev)
		withCredentials: true,
		// Django's LogoutView is CSRF-protected; axios attaches the header
		// for same-origin requests only, cross-origin logout is rejected by
		// Django's CSRF origin check anyway
		xsrfCookieName: 'csrftoken',
		xsrfHeaderName: 'X-CSRFToken',
	});
	return response.data;
};

export const convertRefreshToken = async (data: ConvertRefreshTokenRequest) => {
	const response = await api.post<ConvertRefreshTokenResponse>(
		'/auth/convert_refresh_token/',
		data
	);
	return response.data;
};

// Nobody is logged in yet: the code of the activation link is the credential
export const setPasswordWithActivationCode = async (
	data: SetPasswordWithActivationCodeRequest
) => {
	const response = await api.post<SetPasswordWithActivationCodeResponse>(
		'/auth/set_password/',
		data
	);
	return response.data;
};
