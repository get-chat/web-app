import { convertRefreshToken } from '@src/api/authApi';
import { enterInboxOnLoad } from '@src/helpers/InboxHelper';
import {
	clearMessageDrafts,
	forgetTabInbox,
	getToken,
} from '@src/helpers/StorageHelper';
import useRefreshToken from '@src/hooks/init/useRefreshToken';

jest.mock('@src/api/authApi', () => ({ convertRefreshToken: jest.fn() }));
jest.mock('@src/helpers/StorageHelper');
jest.mock('@src/helpers/InboxHelper', () => ({
	enterInboxOnLoad: jest.fn(),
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

		expect(forgetTabInbox).toHaveBeenCalled();
		expect(clearMessageDrafts).toHaveBeenCalled();
		expect(enterInboxOnLoad).toHaveBeenCalledWith('t', false);
	});

	it("switches to a link's inbox, keeping the message drafts", async () => {
		sessionStorage.setItem('hub_link', INBOX_LINK);
		(getToken as jest.Mock).mockReturnValueOnce('old');
		(convertRefreshToken as jest.Mock).mockResolvedValue({ token: 't' });

		await useRefreshToken().handle();

		expect(forgetTabInbox).not.toHaveBeenCalled();
		expect(clearMessageDrafts).not.toHaveBeenCalled();
		expect(enterInboxOnLoad).toHaveBeenCalledWith('t', true);
		expect(window.location.pathname).toBe('/');
		expect(sessionStorage.getItem('hub_link')).toBeNull();
	});

	it('stays in the inbox logged in to when the switch fails', async () => {
		sessionStorage.setItem('hub_link', INBOX_LINK);
		(getToken as jest.Mock).mockReturnValueOnce('old');
		(convertRefreshToken as jest.Mock).mockRejectedValue({});

		await useRefreshToken().handle();

		expect(forgetTabInbox).not.toHaveBeenCalled();
		expect(clearMessageDrafts).not.toHaveBeenCalled();
		expect(enterInboxOnLoad).not.toHaveBeenCalled();
	});
});
