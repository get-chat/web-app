import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { login } from '@src/api/authApi';
import { getTokenWithoutPassword, openInbox } from '@src/helpers/InboxHelper';
import {
	storeLastTenantId,
	storeTenantToken,
} from '@src/helpers/StorageHelper';
import { useAppDispatch, useAppSelector } from '@src/store/hooks';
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

	return { username, switchTo, switchWithPassword };
};

export default useInboxSwitch;
