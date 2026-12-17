import api from '@src/api/axiosInstance';
import { fetchUsers, updateUser } from '@src/api/usersApi';

/** The open chats and their maximum on the users API (GC-82) */

jest.mock('@src/api/axiosInstance', () => ({
	__esModule: true,
	default: {
		get: jest.fn().mockResolvedValue({ data: { results: [] } }),
		patch: jest.fn().mockResolvedValue({ data: { id: 7 } }),
	},
}));

describe('usersApi', () => {
	beforeEach(() => jest.clearAllMocks());

	it('asks for the open chats only on request', async () => {
		await fetchUsers(1000);
		expect(api.get).toHaveBeenLastCalledWith('/users/', {
			params: { limit: 1000 },
		});

		await fetchUsers(1000, true);
		expect(api.get).toHaveBeenLastCalledWith('/users/', {
			params: { limit: 1000, include_open_chats: true },
		});
	});

	it('updates a user', async () => {
		const data = { profile: { role: 'user' as const, max_open_chats: 7 } };

		expect(await updateUser(7, data)).toEqual({ id: 7 });
		expect(api.patch).toHaveBeenCalledWith('/users/7/', data);
	});
});
