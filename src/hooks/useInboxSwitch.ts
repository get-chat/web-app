import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { login } from '@src/api/authApi';
import {
	getSessionTokenOf,
	getTokenWithoutPassword,
	openInbox,
} from '@src/helpers/InboxHelper';
import {
	clearAllNumbersMode,
	storeAllNumbersMode,
	storeLastTenantId,
	storePendingNewChat,
	storeTenantToken,
} from '@src/helpers/StorageHelper';
import { useAppDispatch, useAppSelector } from '@src/store/hooks';
import { setAllNumbersClientId } from '@src/store/reducers/inboxesReducer';
import { clearPendingMessages } from '@src/store/reducers/pendingMessagesReducer';
import { Tenant } from '@src/types/tenants';

export type SwitchResult = 'switched' | 'needsPassword' | 'cancelled';

// Switching the app to another of the account's inboxes, which loads a new page:
// nothing of the previous inbox stays
const useInboxSwitch = () => {
	const { t } = useTranslation();
	const dispatch = useAppDispatch();
	const location = useLocation();

	const currentUser = useAppSelector((state) => state.currentUser.value);
	const hasUnsentMessages = useAppSelector(
		(state) => state.pendingMessages.value.length > 0
	);

	const username = currentUser?.username ?? '';

	const enter = async (tenant: Tenant, token: string) => {
		// Confirmed already: the browser would ask again
		dispatch(clearPendingMessages());

		storeTenantToken(username, tenant.id, token);
		if (username) storeLastTenantId(username, tenant.id);
		// One number picked: its own chats, not those of all numbers
		clearAllNumbersMode();
		await openInbox(token, tenant.id, '/main' + location.search);
	};

	// Unsent messages are lost when the app leaves the inbox
	const confirmLeaving = () =>
		!hasUnsentMessages ||
		window.confirm(
			t(
				'There are unsent messages in the chat. If you continue, they will be deleted. Are you sure you want to continue?'
			)
		);

	// Opens the inbox if a token is at hand, else the caller asks for the
	// password and calls switchWithPassword. `token`: one known already (an
	// accepted invite's); it is checked first, like a saved one.
	const switchTo = async (
		tenant: Tenant,
		knownToken?: string
	): Promise<SwitchResult> => {
		if (!confirmLeaving()) {
			return 'cancelled';
		}

		const token = await getTokenWithoutPassword(
			tenant.id,
			username,
			knownToken
		);
		if (!token) {
			return 'needsPassword';
		}
		await enter(tenant, token);
		return 'switched';
	};

	// Throws the login's error: 400 for a wrong password, 403 with a reason
	// when the inbox can't be entered (suspended, access removed)
	const switchWithPassword = async (tenant: Tenant, password: string) => {
		const { token } = await login({ username, password, tenant: tenant.id });
		await enter(tenant, token);
	};

	// The all-numbers mode (PTSS-588): the sidebar lists the chats of all
	// numbers of a 360dialog client. This tab's inbox stays as it is.
	const enterAllNumbers = (clientId: string) => {
		storeAllNumbersMode(clientId);
		dispatch(setAllNumbersClientId(clientId));
	};

	const leaveAllNumbers = () => {
		clearAllNumbersMode();
		dispatch(setAllNumbersClientId(undefined));
	};

	// Opens another number of the all-numbers mode at `path`, on a new page
	// like every way into an inbox, with the session's token of that number:
	// checked to be of it and of this account, so a reply goes out from the
	// chat's own number. Still in the mode. `isNewChat`: starts a chat there.
	const openInNumber = async (
		tenantId: string,
		path: string,
		isNewChat = false
	): Promise<'opened' | 'cancelled'> => {
		if (!confirmLeaving()) return 'cancelled';
		const token = await getSessionTokenOf(tenantId, username);
		dispatch(clearPendingMessages());
		storeTenantToken(username, tenantId, token);
		storeLastTenantId(username, tenantId);
		if (isNewChat) storePendingNewChat(tenantId);
		await openInbox(token, tenantId, path + location.search);
		return 'opened';
	};

	return {
		username,
		switchTo,
		switchWithPassword,
		enterAllNumbers,
		leaveAllNumbers,
		openInNumber,
	};
};

export default useInboxSwitch;
