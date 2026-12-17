import { useEffect } from 'react';
import { getToken, STORAGE_TAG_TOKEN } from '@src/helpers/StorageHelper';

// The token is shared by the tabs of this browser, and each request reads it.
// When another tab enters another inbox, e.g. by a link, this one would go on
// showing the old inbox while its replies are sent from the new one. It opens
// the new inbox instead.
const useFollowLoginInOtherTab = () => {
	useEffect(() => {
		const token = getToken();

		const handleStorage = (event: StorageEvent) => {
			if (
				event.key === STORAGE_TAG_TOKEN &&
				event.newValue &&
				event.newValue !== token
			) {
				// Keeps the view's options, but does not log in again by its link
				const params = new URLSearchParams(window.location.search);
				params.delete('refresh_token');
				params.delete('keep_refresh_token');
				window.location.assign(`/main?${params}`);
			}
		};

		// Fires for changes by other tabs only
		window.addEventListener('storage', handleStorage);
		return () => window.removeEventListener('storage', handleStorage);
	}, []);
};

export default useFollowLoginInOtherTab;
