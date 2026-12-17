import { useEffect } from 'react';
import {
	forgetTabInbox,
	STORAGE_TAG_LOGIN_ID,
} from '@src/helpers/StorageHelper';
import { navigateTo } from '@src/helpers/URLHelper';

// Logging out in one tab of the browser logs the others out too: each keeps an
// inbox of its own. A tab that enters another inbox does not matter to them.
const useLogoutInOtherTab = () => {
	useEffect(() => {
		const handleStorage = (event: StorageEvent) => {
			if (event.key === STORAGE_TAG_LOGIN_ID && !event.newValue) {
				forgetTabInbox();
				navigateTo('/main');
			}
		};

		// Fires for changes by other tabs only
		window.addEventListener('storage', handleStorage);
		return () => window.removeEventListener('storage', handleStorage);
	}, []);
};

export default useLogoutInOtherTab;
