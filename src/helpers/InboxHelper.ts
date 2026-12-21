import { AxiosError } from 'axios';
import { fetchSessionToken } from '@src/api/authApi';
import {
	acceptInvite,
	fetchCurrentTenant,
	fetchTenants,
	switchSessionTenant,
} from '@src/api/tenantsApi';
import { fetchCurrentUser, updateUserAvailability } from '@src/api/usersApi';
import { fetchUserAvailabilitySettings } from '@src/api/settingsApi';
import { fetchOverviews } from '@src/api/overviewApi';
import {
	getTenantToken,
	getToken,
	isStorageLostOnLoad,
	markPageWithInbox,
	removeTenantToken,
	storeCurrentTenantId,
	storeInboxForNextPage,
	storeTenantToken,
	storeToken,
	unmarkPageForOtherInbox,
} from '@src/helpers/StorageHelper';
import { navigateTo, withoutOneTimeParams } from '@src/helpers/URLHelper';
import { AcceptInviteRequest, Tenant } from '@src/types/tenants';

/*
 * Multi-tenant inboxes (MT 3.6, backend inbox#1154). One account can be a
 * member of several inboxes, and an auth token belongs to one of them. The
 * backend gives no token for another inbox in exchange for a token (decision
 * D11: a leaked token must not open every inbox), so the app gets one with:
 *   1. a token at hand: one an accepted invite just gave, else the one this
 *      device saved for the account and inbox before;
 *   2. the backend session, if this browser has one of the same account (a
 *      "Login with 360dialog" or admin panel login): it is switched to the
 *      inbox and gives its token;
 *   3. otherwise the password, once per inbox and device.
 */

// Whether `token` opens the backend as `username`. 'rejected' is the backend
// saying no (401/403) or answering as another account; a network error or a
// server error is 'unknown', and such a token is not thrown away.
const checkToken = async (
	token: string,
	username: string
): Promise<'valid' | 'rejected' | 'unknown'> => {
	try {
		const user = await fetchCurrentUser({
			headers: { Authorization: `Token ${token}` },
		});
		return user.username === username ? 'valid' : 'rejected';
	} catch (error: any | AxiosError) {
		const status = error?.response?.status;
		return status === 401 || status === 403 ? 'rejected' : 'unknown';
	}
};

const getSessionToken = async () => {
	try {
		return (await fetchSessionToken()).token;
	} catch (error) {
		return undefined;
	}
};

// Step 2: only a session of the same account may be used, it could be a
// colleague's admin panel login on a shared machine
const getTokenFromSession = async (tenantId: string, username: string) => {
	const sessionToken = await getSessionToken();
	if (!sessionToken || (await checkToken(sessionToken, username)) !== 'valid') {
		return undefined;
	}
	try {
		await switchSessionTenant(tenantId);
	} catch (error) {
		// A 360dialog login may enter only the inboxes it was authorized for
		return undefined;
	}
	return getSessionToken();
};

// A token for the inbox without asking for the password, if there is a way.
// `token`: one at hand already (an accepted invite's), checked like a saved
// one, so an unusable token ends in the password step instead of a logout.
export const getTokenWithoutPassword = async (
	tenantId: string,
	username: string,
	token?: string
) => {
	const saved = getTenantToken(username, tenantId);
	const candidates = saved === token ? [token] : [token, saved];
	for (const candidate of candidates) {
		if (!candidate) continue;
		const result = await checkToken(candidate, username);
		if (result === 'valid') {
			return candidate;
		}
		if (result === 'rejected') {
			// Revoked, or the membership was switched off
			removeTenantToken(candidate);
		}
	}
	return getTokenFromSession(tenantId, username);
};

// Accepts an invite and keeps the new membership's token right away,
// replacing any saved for the inbox before: for an account without a password
// it may be the only way into it. Backends before inbox!1117 send none.
export const acceptInviteKeepingToken = async (data: AcceptInviteRequest) => {
	const accepted = await acceptInvite(data);
	if (accepted.token) {
		storeTenantToken(accepted.username, accepted.tenant.id, accepted.token);
	}
	return accepted;
};

// The inbox of this tab's token among the account's. Only the backend tells for
// sure: a guess would name one inbox and send from another.
const findCurrentTenant = async (tenants: Tenant[]) => {
	if (tenants.length <= 1) return tenants[0];
	try {
		const { id } = await fetchCurrentTenant();
		return tenants.find((tenant) => tenant.id === id);
	} catch (error) {
		console.error(error);
		return undefined;
	}
};

// The account's inboxes and which one this is, remembering this tab's token as
// the account's for that inbox
export const loadTenants = async (username: string) => {
	const { tenants } = await fetchTenants();
	const current = await findCurrentTenant(tenants);
	const token = getToken();
	if (current && token) {
		storeCurrentTenantId(current.id);
		storeTenantToken(username, current.id, token);
	}
	return { tenants, currentTenantId: current?.id };
};

// The multi-number views the account can open (PTSS-588), read with the
// backend session. Only a session of the same account counts: it could be a
// colleague's admin panel login on a shared machine. None where the backend
// has no such view, or the browser has no session (a password login before
// the backend opened one).
export const loadOverviews = async (username: string) => {
	try {
		const overviews = await fetchOverviews();
		return overviews.username === username ? overviews.views : [];
	} catch (error) {
		return [];
	}
};

// The token of one of the account's inboxes, from the backend session, to open
// a chat of the multi-number view in its own inbox. Checked to be that inbox's:
// another inbox's token would show the same customer's chat there, and the
// reply would go out from the wrong number. And checked to be `username`'s:
// another tab may have logged the browser's session into another account.
export const getSessionTokenOf = async (tenantId: string, username: string) => {
	const { token } = await fetchSessionToken(tenantId);
	const config = { headers: { Authorization: `Token ${token}` } };
	const [tenant, user] = await Promise.all([
		fetchCurrentTenant(config),
		fetchCurrentUser(config),
	]);
	if (tenant.id !== tenantId) {
		throw new Error('The session answered with the token of another inbox');
	}
	if (user.username !== username) {
		throw new Error('The session is of another account');
	}
	return token;
};

// In the inbox of `token`, or of this page
const setAvailability = async (isAvailable: boolean, token?: string) => {
	const config = token
		? { headers: { Authorization: `Token ${token}` } }
		: undefined;
	try {
		const { feature_set_enabled } = await fetchUserAvailabilitySettings(
			undefined,
			config
		);
		if (!feature_set_enabled) return;

		const { id, profile } = await fetchCurrentUser(config);
		if (profile && !!profile.is_available !== isAvailable) {
			await updateUserAvailability(id, { is_available: isAvailable }, config);
		}
	} catch (error: any | AxiosError) {
		// Accounts without a profile (e.g. superadmin) get a 404 here but can
		// still use the app. Nothing else is worth keeping anybody out either.
		if (error?.response?.status !== 404) console.error(error);
	}
};

// Entering an inbox marks the user available in it, if that feature is on
// there (a backend setting). Leaving one marks them unavailable, like a
// logout, so it stops assigning chats to somebody who is not looking.
const moveAvailability = async (token: string) => {
	if (getToken()) await setAvailability(false);
	await setAvailability(true, token);
};

/**
 * Opens the inbox of `token`, on a new page. That is the only way into an inbox
 * once the app is loaded: whatever this page still has to send or receive
 * belongs to its own inbox, and ends with it.
 */
export const openInbox = async (
	token: string,
	tenantId?: string,
	path = '/main'
) => {
	const isLoggedIn = !!getToken();
	await moveAvailability(token);
	// Logged out in another tab meanwhile: this would log in again
	if (isLoggedIn && !getToken()) return;

	window.AndroidWebInterface?.registerUserToken(token);
	const nextPath = withoutOneTimeParams(path);

	if (isStorageLostOnLoad() && !getToken()) {
		// A new page would ask to log in again. This one is the login page, and
		// has had no inbox (clearUserSession).
		storeToken(token);
		if (tenantId) storeCurrentTenantId(tenantId);
		window.history.pushState(null, '', nextPath);
		markPageWithInbox();
		window.dispatchEvent(new PopStateEvent('popstate'));
		return;
	}
	storeInboxForNextPage(token, tenantId);
	// The same customer's chat in another number: the page is replaced, not left
	const next = new URL(nextPath, window.location.href);
	if (next.href === window.location.href) unmarkPageForOtherInbox();
	navigateTo(nextPath);
};

// Takes this page to the inbox of `token`, while the app loads: nothing of
// another inbox is on it yet. `isSwitching`: a user logged in to another inbox
// moves to this one.
export const enterInboxOnLoad = async (token: string, isSwitching: boolean) => {
	if (isSwitching) await moveAvailability(token);
	storeToken(token);
	window.AndroidWebInterface?.registerUserToken(token);
};
