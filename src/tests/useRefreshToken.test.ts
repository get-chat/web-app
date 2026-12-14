import { convertRefreshToken } from '@src/api/authApi';
import useRefreshToken from '@src/hooks/init/useRefreshToken';

jest.mock('@src/api/authApi', () => ({ convertRefreshToken: jest.fn() }));
jest.mock('@src/helpers/StorageHelper');
jest.mock('@src/helpers/ApiHelper', () => ({ clearUserSession: jest.fn() }));

describe('useRefreshToken', () => {
	beforeEach(() => {
		sessionStorage.setItem('hub_partner_id', 'NXRdnAPA');
		window.history.pushState(null, '', '/?refresh_token=rt');
	});

	afterEach(() => {
		sessionStorage.clear();
		jest.clearAllMocks();
	});

	it("forgets the Hub link's partner once the login succeeded", async () => {
		(convertRefreshToken as jest.Mock).mockResolvedValue({ token: 't' });

		await useRefreshToken().handle();

		expect(sessionStorage.getItem('hub_partner_id')).toBeNull();
	});

	it('keeps it for a retry when the conversion fails', async () => {
		(convertRefreshToken as jest.Mock).mockRejectedValue({
			response: { data: { reason: 'expired' } },
		});

		await useRefreshToken().handle();

		expect(sessionStorage.getItem('hub_partner_id')).toBe('NXRdnAPA');
	});
});
