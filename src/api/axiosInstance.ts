import axios from 'axios';
import { generateUniqueID } from '@src/helpers/Helpers';
import { getToken } from '@src/helpers/StorageHelper';

const api = axios.create({
	baseURL: '',
	headers: {
		'Content-Type': 'application/json',
		Accept: 'application/json',
		'X-Request-ID': generateUniqueID(),
	},
});

// Add request interceptor for auth token
api.interceptors.request.use(
	(config) => {
		const token = getToken();
		// A token passed with the request wins (e.g. trying another inbox's)
		if (token && !config.headers.Authorization) {
			config.headers.Authorization = `Token ${token}`;
		}
		return config;
	},
	(error) => Promise.reject(error)
);

export default api;
