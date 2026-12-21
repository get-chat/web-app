import api from '@src/api/axiosInstance';

/** The password login opens a backend session where it can (PTSS-588) */

jest.mock('@src/api/axiosInstance', () => ({
	__esModule: true,
	default: { get: jest.fn(), post: jest.fn() },
}));

// The real module, not the shared manual mock
const { fetchSessionToken, login } = jest.requireActual('@src/api/authApi');

const credentials = {
	username: 'agent',
	password: 'secret',
	tenant: 'bbbb2222',
};
const refused = (status: number) => ({ response: { status, data: {} } });

describe('login', () => {
	beforeEach(() => jest.clearAllMocks());

	it('opens a session on a shared instance', async () => {
		(api.post as jest.Mock).mockResolvedValue({ data: { token: 'abc' } });

		expect(await login(credentials)).toEqual({ token: 'abc' });
		expect(api.post).toHaveBeenCalledTimes(1);
		expect(api.post).toHaveBeenCalledWith('/auth/session/', credentials, {
			withCredentials: true,
		});
	});

	it.each([404, 405])(
		'logs in with a token alone where there is no session login (%s)',
		async (status) => {
			(api.post as jest.Mock)
				.mockRejectedValueOnce(refused(status))
				.mockResolvedValueOnce({ data: { token: 'abc' } });

			expect(await login(credentials)).toEqual({ token: 'abc' });
			expect(api.post).toHaveBeenLastCalledWith('/auth/token/', credentials);
		}
	);

	it.each([400, 403, 500])(
		'answers what the session login answered (%s)',
		async (status) => {
			(api.post as jest.Mock).mockRejectedValue(refused(status));

			await expect(login(credentials)).rejects.toEqual(refused(status));
			expect(api.post).toHaveBeenCalledTimes(1);
		}
	);

	it('does not try the token login after a network error', async () => {
		(api.post as jest.Mock).mockRejectedValue(new Error('Network Error'));

		await expect(login(credentials)).rejects.toThrow('Network Error');
		expect(api.post).toHaveBeenCalledTimes(1);
	});
});

describe('fetchSessionToken', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		(api.get as jest.Mock).mockResolvedValue({ data: { token: 'abc' } });
	});

	it("gives the session's own inbox token", async () => {
		await fetchSessionToken();
		expect(api.get).toHaveBeenCalledWith('/auth/token/current/', {
			withCredentials: true,
		});
	});

	it('gives the token of a named inbox', async () => {
		await fetchSessionToken('bbbb2222');
		expect(api.get).toHaveBeenCalledWith('/auth/token/current/', {
			withCredentials: true,
			params: { tenant: 'bbbb2222' },
		});
	});
});
