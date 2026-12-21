import {
	clearAllNumbersMode,
	clearContactProvidersData,
	clearMessageDrafts,
	clearRefusedToken,
	clearToken,
	getInboxOfPage,
	getToken,
	isStorageLostOnLoad,
	removeTenantToken,
} from './StorageHelper';
import { navigateTo } from '@src/helpers/URLHelper';
import axios, {
	AxiosError,
	AxiosRequestConfig,
	CancelToken,
	CancelTokenSource,
} from 'axios';
import { generateUniqueID } from '@src/helpers/Helpers';
import { ResponseType } from 'axios';
import { NavigateFunction, Location } from 'react-router-dom';

export const generateCancelToken = (): CancelTokenSource => {
	return axios.CancelToken.source();
};

export const getRequestConfig = (
	params?: any,
	cancelToken?: CancelToken,
	responseType?: ResponseType,
	timeout?: number
) => {
	const requestConfig: AxiosRequestConfig = {
		withCredentials: false,
		params,
		headers: {
			Authorization: 'Token ' + getToken(),
			'Content-Type': 'application/json',
			Accept: 'application/json',
			'X-Request-ID': generateUniqueID(),
		},
		cancelToken: cancelToken,
	};

	if (responseType !== undefined) {
		requestConfig.responseType = responseType;
	}

	if (timeout !== undefined) {
		requestConfig.timeout = timeout;
	}

	return requestConfig;
};

export const handleIfUnauthorized = (
	error: AxiosError | undefined,
	navigate: NavigateFunction | undefined
) => {
	if (error?.response?.status === 401) {
		clearUserSession('invalidToken', undefined, navigate);
	}
};

export const clearUserSession = (
	errorCase: string | undefined,
	nextLocation: Location | undefined,
	navigate: NavigateFunction | undefined
) => {
	// The backend rejected the token: it goes from the saved inbox tokens
	// too. Any other way out keeps them (see StorageHelper)
	const token = getToken();
	if (errorCase === 'invalidToken' && token) {
		removeTenantToken(token);
	}
	if (token) {
		clearContactProvidersData();
		clearMessageDrafts();
		// The next login, maybe of another account, starts in its own inbox
		clearAllNumbersMode();
	}
	if (token && !errorCase) {
		clearToken();
	} else {
		// This inbox only, or none: the other tabs may be fine in theirs
		clearRefusedToken();
	}

	let path;

	if (errorCase) {
		path = `/main/login/error/${errorCase}`;
	} else {
		path = '/';
	}

	if (navigate && token && isStorageLostOnLoad()) {
		// A login stays on its page then (openInbox), which must be a new one
		navigateTo(path);
	} else if (navigate) {
		navigate(path, {
			state: {
				nextPath: nextLocation?.pathname,
				search: nextLocation?.search,
				inbox: getInboxOfPage(),
			},
		});
	}
};
