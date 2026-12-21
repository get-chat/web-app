import { useEffect } from 'react';
import { flushSync } from 'react-dom';
import {
	clearAllNumbersMode,
	forgetTabInbox,
	STORAGE_TAG_LOGIN_ID,
} from '@src/helpers/StorageHelper';
import { navigateTo } from '@src/helpers/URLHelper';
import { useAppDispatch } from '@src/store/hooks';
import { clearPendingMessages } from '@src/store/reducers/pendingMessagesReducer';

// Logging out in one tab of the browser logs the others out too: each keeps an
// inbox of its own. A tab that enters another inbox does not matter to them.
const useLogoutInOtherTab = () => {
	const dispatch = useAppDispatch();

	useEffect(() => {
		const handleStorage = (event: StorageEvent) => {
			if (event.key === STORAGE_TAG_LOGIN_ID && !event.newValue) {
				forgetTabInbox();
				// The next login, maybe of another account, starts in its own inbox
				clearAllNumbersMode();
				// At once: with unsent messages the browser asks before it leaves, and
				// the chats would stay on screen
				flushSync(() => {
					dispatch(clearPendingMessages());
				});
				navigateTo('/main');
			}
		};

		// Fires for changes by other tabs only
		window.addEventListener('storage', handleStorage);
		return () => window.removeEventListener('storage', handleStorage);
	}, []);
};

export default useLogoutInOtherTab;
