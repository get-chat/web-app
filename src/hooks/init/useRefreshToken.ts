import {
	dropRefreshTokenFromAddress,
	getURLParams,
} from '@src/helpers/URLHelper';
import { AxiosError } from 'axios';
import {
	clearContactProvidersData,
	clearHubLink,
	clearMessageDrafts,
	forgetTabInbox,
	getHubLink,
	getToken,
} from '@src/helpers/StorageHelper';
import { enterInboxOnLoad } from '@src/helpers/InboxHelper';
import { convertRefreshToken } from '@src/api/authApi';

const useRefreshToken = () => {
	const handle = async (onComplete?: () => void) => {
		const refreshToken = getURLParams().get('refresh_token');
		const keepRefreshToken = getURLParams().get('keep_refresh_token') === '1';
		if (refreshToken) {
			dropRefreshTokenFromAddress();

			// A link moves a logged-in user to its inbox, like the inbox switcher
			const isSwitchingInbox = !!getToken() && !!getHubLink().channelId;
			if (!isSwitchingInbox) {
				// Clear existing user session, of this tab: others may well show the
				// inbox this token is for
				clearContactProvidersData();
				clearMessageDrafts();
				forgetTabInbox();
			}

			// Converting refresh token
			try {
				const data = await convertRefreshToken({
					refresh_token: refreshToken,
					keep_refresh_token: keepRefreshToken,
				});
				await enterInboxOnLoad(data.token, isSwitchingInbox);
				// The Hub link did its job; a failed conversion keeps it for
				// the retry
				clearHubLink();
			} catch (error: any | AxiosError) {
				const reason = btoa(error.response?.data?.reason ?? '');

				// Redirect it this way as routes are not initialized yet
				window.history.pushState(null, '', '/id_token_error?reason=' + reason);
			} finally {
				onComplete?.();
			}
		} else {
			onComplete?.();
		}
	};

	return {
		handle,
	};
};

export default useRefreshToken;
