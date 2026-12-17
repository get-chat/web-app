import { getURLParams } from '@src/helpers/URLHelper';
import { clearUserSession } from '@src/helpers/ApiHelper';
import { AxiosError } from 'axios';
import { clearHubLink, getHubLink, getToken } from '@src/helpers/StorageHelper';
import { enterInbox, setAvailableOnEntry } from '@src/helpers/InboxHelper';
import { convertRefreshToken } from '@src/api/authApi';

const useRefreshToken = () => {
	const handle = async (onComplete?: () => void) => {
		const refreshToken = getURLParams().get('refresh_token');
		const keepRefreshToken = getURLParams().get('keep_refresh_token') === '1';
		if (refreshToken) {
			// A link moves a logged-in user to its inbox, like the inbox switcher
			const isSwitchingInbox = !!getToken() && !!getHubLink().channelId;
			if (!isSwitchingInbox) {
				// Clear existing user session
				clearUserSession(undefined, undefined, undefined);
			}

			// Converting refresh token
			try {
				const data = await convertRefreshToken({
					refresh_token: refreshToken,
					keep_refresh_token: keepRefreshToken,
				});
				await enterInbox(data.token);
				if (isSwitchingInbox) {
					await setAvailableOnEntry().catch(console.error);
				}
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
