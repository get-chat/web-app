import { convertRefreshToken } from '@src/api/authApi';
import { clearUserSession } from '@src/helpers/ApiHelper';
import { enterInbox, setAvailableOnEntry } from '@src/helpers/InboxHelper';
import { getToken } from '@src/helpers/StorageHelper';
import useRefreshToken from '@src/hooks/init/useRefreshToken';

jest.mock('@src/api/authApi', () => ({ convertRefreshToken: jest.fn() }));
jest.mock('@src/helpers/StorageHelper');
jest.mock('@src/helpers/ApiHelper', () => ({ clearUserSession: jest.fn() }));
jest.mock('@src/helpers/InboxHelper', () => ({
	enterInbox: jest.fn(),
	setAvailableOnEntry: jest.fn(),
}));

const LINK = JSON.stringify({ partnerId: 'NXRdnAPA' });
const INBOX_LINK = JSON.stringify({ channelId: 'sAnDbCH' });

describe('useRefreshToken', () => {
	beforeEach(() => {
		sessionStorage.setItem('hub_link', LINK);
		window.history.pushState(null, '', '/?refresh_token=rt');
	});

	afterEach(() => {
		sessionStorage.clear();
		jest.clearAllMocks();
	});

	it("forgets the Hub link's partner once the login succeeded", async () => {
		(convertRefreshToken as jest.Mock).mockResolvedValue({ token: 't' });

		await useRefreshToken().handle();

		expect(sessionStorage.getItem('hub_link')).toBeNull();
	});

	it('keeps it for a retry when the conversion fails', async () => {
		(convertRefreshToken as jest.Mock).mockRejectedValue({
			response: { data: { reason: 'expired' } },
		});

		await useRefreshToken().handle();

		expect(sessionStorage.getItem('hub_link')).toBe(LINK);
	});

	it('replaces a session, with its message drafts', async () => {
		(getToken as jest.Mock).mockReturnValueOnce('old');
		(convertRefreshToken as jest.Mock).mockResolvedValue({ token: 't' });

		await useRefreshToken().handle();

		expect(clearUserSession).toHaveBeenCalled();
		expect(enterInbox).toHaveBeenCalledWith('t');
		expect(setAvailableOnEntry).not.toHaveBeenCalled();
	});

	it("switches to a link's inbox, keeping the message drafts", async () => {
		sessionStorage.setItem('hub_link', INBOX_LINK);
		(getToken as jest.Mock).mockReturnValueOnce('old');
		(setAvailableOnEntry as jest.Mock).mockRejectedValue(new Error('down'));
		(convertRefreshToken as jest.Mock).mockResolvedValue({ token: 't' });

		await useRefreshToken().handle();

		expect(clearUserSession).not.toHaveBeenCalled();
		expect(enterInbox).toHaveBeenCalledWith('t');
		expect(setAvailableOnEntry).toHaveBeenCalled();
		// Availability is not worth failing the login
		expect(window.location.pathname).toBe('/');
		expect(sessionStorage.getItem('hub_link')).toBeNull();
	});

	it('stays in the inbox logged in to when the switch fails', async () => {
		sessionStorage.setItem('hub_link', INBOX_LINK);
		(getToken as jest.Mock).mockReturnValueOnce('old');
		(convertRefreshToken as jest.Mock).mockRejectedValue({});

		await useRefreshToken().handle();

		expect(clearUserSession).not.toHaveBeenCalled();
		expect(enterInbox).not.toHaveBeenCalled();
	});
});
