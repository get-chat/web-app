import { LocalStorage } from '../storage/LocalStorage';
import { MemoryStorage } from '../storage/MemoryStorage';
import { UserPreference } from '@src/interfaces/UserPreference';
import { UserPreferences } from '@src/interfaces/UserPreferences';
import { getObjLength } from '@src/helpers/ObjectHelper';
import { AppConfig } from '@src/config/application';
import { isInboxURL } from '@src/helpers/URLHelper';

export const STORAGE_TAG_TOKEN = 'token';
const STORAGE_TAG_USER_PREFERENCES = 'user_preferences';
const STORAGE_TAG_DISPLAY_ASSIGNMENT_AND_TAGGING_HISTORY =
	'display_assignment_and_tagging_history';
const STORAGE_TAG_CONTACT_PROVIDERS_DATA = 'contact_providers_data';
const STORAGE_TAG_CONTACT_PROVIDERS_DATA_TIME = 'contact_providers_data_time';
const STORAGE_TAG_CURRENT_API_BASE_URL = 'current_api_base_url';
const STORAGE_TAG_API_BASE_URLS = 'api_base_urls';
const STORAGE_TAG_MESSAGE_DRAFTS = 'message_drafts';
const STORAGE_TAG_USED_CHAT_DRAFTS = 'used_chat_drafts';
const STORAGE_TAG_DIRECT_SEND_ACKNOWLEDGED = 'direct_send_acknowledged';
// Multi-tenant inboxes (MT 3.6): the inbox the stored token belongs to, the
// tokens of the account's inboxes this device has opened, and the inbox each
// username used last (where a login lands). The tokens outlive a logout: for
// an account that logs in with 360dialog only, the token an accepted invite
// gave may be the only way back into that inbox.
const STORAGE_TAG_CURRENT_TENANT = 'current_tenant';
const STORAGE_TAG_TENANT_TOKENS = 'tenant_tokens';
const STORAGE_TAG_LAST_TENANTS = 'last_tenants';

const getLocalStorage = () => {
	try {
		return window.localStorage;
	} catch (e) {
		console.warn(e?.toString());
	}
};

export const initStorageType = () => {
	// @ts-ignore
	window.activeStorage = getLocalStorage()
		? new LocalStorage()
		: new MemoryStorage();
};

// A browser that blocks storage: a new page would know nothing of this one
export const isStorageLostOnLoad = () => getStorage() instanceof MemoryStorage;

const getActiveStorage = () => {
	// @ts-ignore
	return window.activeStorage;
};

export const getStorage = () => {
	return getActiveStorage();
};

function isQuotaExceededError(err: unknown): boolean {
	return (
		err instanceof DOMException &&
		// everything except Firefox
		(err.code === 22 ||
			// Firefox
			err.code === 1014 ||
			// test name field too, because code might not be present
			// everything except Firefox
			err.name === 'QuotaExceededError' ||
			// Firefox
			err.name === 'NS_ERROR_DOM_QUOTA_REACHED')
	);
}

/*
 * The inbox of this tab: its token and id. A tab must send as the inbox it
 * shows, and the storage is shared by all tabs of the browser: there, another
 * tab may have entered another inbox since. So
 * - a page reads its inbox once, and never moves to another: entering one loads
 *   a new page (openInbox);
 * - a tab keeps its inbox over reloads, in its sessionStorage, for as long as
 *   the browser stays logged in. STORAGE_TAG_LOGIN_ID is there while it is, and
 *   tells one login from the next, which may be somebody else's;
 * - the token and tenant in the shared storage are the ones entered last, which
 *   a new tab opens.
 */
interface TabInbox {
	token: string | null;
	tenantId: string | null;
	loginId: string | null;
}

export const STORAGE_TAG_LOGIN_ID = 'login_id';
const SESSION_TAG_TAB_INBOX = 'tab_inbox';

let tabInbox: TabInbox | undefined;

const getSessionJSON = (tag: string) => {
	try {
		return JSON.parse(window.sessionStorage.getItem(tag) ?? 'null');
	} catch (e) {
		return null;
	}
};

const storeSessionJSON = (tag: string, value: object) => {
	try {
		window.sessionStorage.setItem(tag, JSON.stringify(value));
	} catch (e) {
		// Not kept: a reload then opens the inbox entered last
	}
};

const startLogin = () => {
	const loginId = `${Date.now()}-${Math.random()}`;
	getStorage()?.setItem(STORAGE_TAG_LOGIN_ID, loginId);
	return loginId;
};

const getTabInbox = (): TabInbox => {
	if (tabInbox) return tabInbox;
	const storage = getStorage();
	// Not set up yet
	if (!storage) return { token: null, tenantId: null, loginId: null };

	const token = storage.getItem(STORAGE_TAG_TOKEN) ?? null;
	const loginId =
		// Logged in before there was one
		storage.getItem(STORAGE_TAG_LOGIN_ID) ?? (token ? startLogin() : null);
	const kept: TabInbox | null = getSessionJSON(SESSION_TAG_TAB_INBOX);
	tabInbox =
		kept?.token && loginId && kept.loginId === loginId
			? kept
			: {
					token,
					tenantId: storage.getItem(STORAGE_TAG_CURRENT_TENANT) ?? null,
					loginId,
			  };
	storeSessionJSON(SESSION_TAG_TAB_INBOX, tabInbox);
	return tabInbox;
};

const updateTabInbox = (changes: Partial<TabInbox>) => {
	tabInbox = { ...getTabInbox(), ...changes };
	storeSessionJSON(SESSION_TAG_TAB_INBOX, tabInbox);
};

const isSharedInboxOwn = () => {
	const sharedToken = getStorage()?.getItem(STORAGE_TAG_TOKEN);
	return !sharedToken || sharedToken === getTabInbox().token;
};

// What the tabs share. Answers the login it belongs to.
const shareInbox = (token: string, tenantId?: string): string | null => {
	const storage = getStorage();
	// Only logging out ends one (clearToken)
	const loginId = storage?.getItem(STORAGE_TAG_LOGIN_ID) ?? startLogin();
	storage?.setItem(STORAGE_TAG_TOKEN, token);
	if (tenantId) {
		storage?.setItem(STORAGE_TAG_CURRENT_TENANT, tenantId);
	} else {
		storage?.removeItem(STORAGE_TAG_CURRENT_TENANT);
	}
	return loginId;
};

export const getToken = () => getTabInbox().token;

// Takes this page to the inbox of `token`: only while nothing of another inbox
// is on it (enterInboxOnLoad)
export const storeToken = (token: string) =>
	updateTabInbox({ token, tenantId: null, loginId: shareInbox(token) });

// The inbox the next page of this tab opens; this page keeps its own
export const storeInboxForNextPage = (token: string, tenantId?: string) =>
	storeSessionJSON(SESSION_TAG_TAB_INBOX, {
		token,
		tenantId: tenantId ?? null,
		loginId: shareInbox(token, tenantId),
	});

// Logs the browser out, with all its tabs (see useLogoutInOtherTab)
export const clearToken = () => {
	getStorage()?.removeItem(STORAGE_TAG_TOKEN);
	getStorage()?.removeItem(STORAGE_TAG_CURRENT_TENANT);
	getStorage()?.removeItem(STORAGE_TAG_LOGIN_ID);
	forgetTabInbox();
};

// The backend refused this tab's token. The other tabs' may be fine.
export const clearRefusedToken = () => {
	if (isSharedInboxOwn()) {
		getStorage()?.removeItem(STORAGE_TAG_TOKEN);
		getStorage()?.removeItem(STORAGE_TAG_CURRENT_TENANT);
	}
	forgetTabInbox();
};

// This tab only; the browser stays logged in
export const forgetTabInbox = () =>
	updateTabInbox({ token: null, tenantId: null });

// Enough of the token to tell inboxes apart: the inbox's id may not be known yet
const getInboxKey = (token = getToken()) => token?.slice(-8) ?? '';

/*
 * The inbox a page of the browser's history was shown in. The address of a chat
 * does not name its inbox: the Back button after a switch, or a reload after
 * another login, would open the same customer's chat in the other inbox. It
 * looks the same, but the reply goes out from the other number.
 */
export const markPageWithInbox = () => {
	if (!getToken()) return;
	window.history.replaceState(
		{ ...window.history.state, inbox: getInboxKey() },
		''
	);
};

// This page is left for its own address in another inbox: the browser keeps
// the state of a page that loads its own address again, and with this inbox's
// mark the next page would take its chat for another inbox's.
export const unmarkPageForOtherInbox = () => {
	if (!getInboxOfPage()) return;
	window.history.replaceState(
		{ ...window.history.state, inbox: undefined },
		''
	);
};

export const getInboxOfPage = (): string | undefined =>
	window.history.state?.inbox;

export const isPageOfOtherInbox = (
	inbox = getInboxOfPage(),
	token = getToken()
) => !!inbox && inbox !== getInboxKey(token);

// Left before it was shown, or opened while logged out: its inbox is not known
export const isPageUnmarked = () => !!getToken() && !getInboxOfPage();

const getJSONObject = (tag: string): { [key: string]: string } => {
	try {
		const data = getStorage()?.getItem(tag);
		return data ? JSON.parse(data) ?? {} : {};
	} catch (e) {
		console.warn(e);
		return {};
	}
};

export const getCurrentTenantId = (): string | undefined =>
	getTabInbox().tenantId ?? undefined;

export const storeCurrentTenantId = (tenantId: string) => {
	// Drafts are kept per inbox. The first inbox known on this device adopts
	// the drafts written before inboxes were told apart.
	if (!getCurrentTenantId()) {
		const legacyDrafts = getStorage()?.getItem(STORAGE_TAG_MESSAGE_DRAFTS);
		const draftsTag = getMessageDraftsTag(tenantId);
		if (legacyDrafts && !getStorage()?.getItem(draftsTag)) {
			getStorage()?.setItem(draftsTag, legacyDrafts);
		}
		getStorage()?.removeItem(STORAGE_TAG_MESSAGE_DRAFTS);
	}
	updateTabInbox({ tenantId });
	if (isSharedInboxOwn()) {
		getStorage()?.setItem(STORAGE_TAG_CURRENT_TENANT, tenantId);
	}
};

// Per username, then per inbox: two accounts on one browser can be members of
// the same inbox, and neither may overwrite or drop the other's token
type TenantTokens = { [username: string]: { [tenantId: string]: string } };

const getTenantTokens = (): TenantTokens => {
	try {
		const data = JSON.parse(
			getStorage()?.getItem(STORAGE_TAG_TENANT_TOKENS) ?? '{}'
		);
		// Skips the flat { tenantId: token } of the first builds
		return Object.fromEntries(
			Object.entries(data ?? {}).filter(
				([, tokens]) => tokens && typeof tokens === 'object'
			)
		) as TenantTokens;
	} catch (e) {
		console.warn(e);
		return {};
	}
};

const storeTenantTokens = (tokens: TenantTokens) =>
	getStorage()?.setItem(STORAGE_TAG_TENANT_TOKENS, JSON.stringify(tokens));

export const getTenantToken = (
	username: string,
	tenantId: string
): string | undefined => getTenantTokens()[username]?.[tenantId];

// Replaces the token saved before for this account and inbox, e.g. one that an
// invite back into the inbox (after access was switched off) has invalidated
export const storeTenantToken = (
	username: string,
	tenantId: string,
	token: string
) => {
	// No account to keep it for (no current user yet)
	if (!username) return;
	const tokens = getTenantTokens();
	tokens[username] = { ...tokens[username], [tenantId]: token };
	storeTenantTokens(tokens);
};

// Only for a token the backend rejected (401/403, or another account's),
// wherever it is saved
export const removeTenantToken = (token: string) => {
	const tokens = getTenantTokens();
	Object.values(tokens).forEach((byTenant) =>
		Object.keys(byTenant).forEach((tenantId) => {
			if (byTenant[tenantId] === token) delete byTenant[tenantId];
		})
	);
	storeTenantTokens(tokens);
};

// Switching to another API host (the legacy switcher): these tokens are the
// other host's
export const clearTenantTokens = () =>
	getStorage()?.removeItem(STORAGE_TAG_TENANT_TOKENS);

// Every inbox a token was saved for, of any account
const getTenantIdsWithTokens = () =>
	Object.values(getTenantTokens()).flatMap((byTenant) => Object.keys(byTenant));

export const getLastTenantId = (username: string): string | undefined =>
	getJSONObject(STORAGE_TAG_LAST_TENANTS)[username];

export const storeLastTenantId = (username: string, tenantId: string) => {
	const lastTenants = getJSONObject(STORAGE_TAG_LAST_TENANTS);
	lastTenants[username] = tenantId;
	getStorage()?.setItem(STORAGE_TAG_LAST_TENANTS, JSON.stringify(lastTenants));
};

export const getApiBaseURLs = (): string[] => {
	try {
		const data = getStorage()?.getItem(STORAGE_TAG_API_BASE_URLS);
		return data ? JSON.parse(data).filter(isInboxURL) : [];
	} catch (e) {
		console.warn(e);
		return [];
	}
};

export const getApiBaseURLsMergedWithConfig = (config: AppConfig | null) => {
	const urls = getApiBaseURLs();
	if (config && !urls.includes(config.API_BASE_URL)) {
		urls.push(config.API_BASE_URL);
	}
	return urls;
};

export const storeApiBaseURLs = (urls: string[]) =>
	getStorage()?.setItem(STORAGE_TAG_API_BASE_URLS, JSON.stringify(urls));

export const getCurrentApiBaseURL = (): string | undefined => {
	const url = getStorage()?.getItem(STORAGE_TAG_CURRENT_API_BASE_URL);
	// Any link could store one before links were checked
	return url && isInboxURL(url) ? url : undefined;
};

export const storeCurrentApiBaseURL = (url?: string) =>
	getStorage()?.setItem(STORAGE_TAG_CURRENT_API_BASE_URL, url);

export const getUserPreferences = (): UserPreferences => {
	try {
		const data = getStorage()?.getItem(STORAGE_TAG_USER_PREFERENCES);
		return data ? JSON.parse(data) : {};
	} catch (e) {
		console.warn(e);
		return {};
	}
};

/** Updates the given preferences of the user and keeps their others */
export const storeUserPreference = (
	userId: number | undefined,
	changes: UserPreference
) => {
	console.log('Storing user preferences...');

	if (!userId) return false;

	let userPreferences = getUserPreferences();
	// Read first, as this user's may be the ones deleted below
	const current = userPreferences[userId];

	// Prevent overgrowing
	try {
		if (getObjLength(userPreferences) >= 20) {
			const oldestKey = Object.entries(userPreferences).reduce((prev, next) =>
				(prev[1].updatedAt ?? 0) > (next[1].updatedAt ?? 0) ? next : prev
			)[0];
			delete userPreferences[oldestKey];
		}
	} catch (e) {
		console.warn(e);
		userPreferences = {};
	}

	userPreferences[userId] = {
		...current,
		...changes,
		updatedAt: new Date().getTime(),
	};
	return getStorage()?.setItem(
		STORAGE_TAG_USER_PREFERENCES,
		JSON.stringify(userPreferences)
	);
};

export const getDisplayAssignmentAndTaggingHistory = () => {
	const result = getStorage().getItem(
		STORAGE_TAG_DISPLAY_ASSIGNMENT_AND_TAGGING_HISTORY
	);
	return result ? result === 'true' : true;
};

export const setDisplayAssignmentAndTaggingHistory = (willDisplay: boolean) => {
	return getStorage().setItem(
		STORAGE_TAG_DISPLAY_ASSIGNMENT_AND_TAGGING_HISTORY,
		willDisplay
	);
};

// Whether the utility message guidelines were confirmed on this device, so not
// one of the preferences, which are kept per user
export const isDirectSendAcknowledged = () =>
	getStorage().getItem(STORAGE_TAG_DIRECT_SEND_ACKNOWLEDGED) === 'true';

export const storeDirectSendAcknowledged = () =>
	getStorage().setItem(STORAGE_TAG_DIRECT_SEND_ACKNOWLEDGED, 'true');

// One copy, of the inbox that stored it last: another inbox's tab sees none and
// fetches its own
const getStoredContactProviders = () => {
	clearContactProvidersDataIfExpired();

	const stored = getStorage().getItem(STORAGE_TAG_CONTACT_PROVIDERS_DATA);
	const content = stored ? JSON.parse(stored) ?? {} : ({} as any);
	return content.inbox === getInboxKey() ? content : {};
};

export const getContactProvidersData = () =>
	getStoredContactProviders().data ?? {};

/** Whether what is stored is the full list, not only contacts looked up */
export const isContactListStored = (): boolean =>
	getStoredContactProviders().isFullList === true;

export const storeContactProvidersData = (data: any, isFullList: boolean) => {
	try {
		getStorage().setItem(
			STORAGE_TAG_CONTACT_PROVIDERS_DATA,
			JSON.stringify({ inbox: getInboxKey(), data, isFullList })
		);
	} catch (e) {
		if (isQuotaExceededError(e)) {
			clearContactProvidersData();
		}
	}
};

export const clearContactProvidersData = () => {
	getStorage().removeItem(STORAGE_TAG_CONTACT_PROVIDERS_DATA);
};

export const getContactProvidersDataTime = () => {
	const data = getStorage().getItem(STORAGE_TAG_CONTACT_PROVIDERS_DATA_TIME);
	return data ? JSON.parse(data) : undefined;
};

export const storeContactProvidersDataTime = (time: any) => {
	getStorage().setItem(STORAGE_TAG_CONTACT_PROVIDERS_DATA_TIME, time);
};

export const clearContactProvidersDataTime = () => {
	getStorage().removeItem(STORAGE_TAG_CONTACT_PROVIDERS_DATA_TIME);
};

const clearContactProvidersDataIfExpired = () => {
	const now = new Date().getTime();
	const storedAt = getContactProvidersDataTime();
	if (storedAt) {
		const hoursPast = Math.floor((now - storedAt) / 1000 / 60 / 60);
		if (hoursPast > 24) {
			clearContactProvidersDataTime();
			clearContactProvidersData();
		}
	} else {
		storeContactProvidersDataTime(now);
	}
};

// Message Drafts Storage
interface MessageDrafts {
	[waId: string]: string;
}

// One set of drafts per inbox: the same contact can be in two of them
const getMessageDraftsTag = (tenantId = getCurrentTenantId()) =>
	tenantId
		? `${STORAGE_TAG_MESSAGE_DRAFTS}:${tenantId}`
		: STORAGE_TAG_MESSAGE_DRAFTS;

export const getMessageDrafts = (): MessageDrafts => {
	try {
		const data = getStorage()?.getItem(getMessageDraftsTag());
		return data ? JSON.parse(data) : {};
	} catch (e) {
		console.warn(e);
		return {};
	}
};

export const getMessageDraft = (waId: string): string | undefined => {
	const drafts = getMessageDrafts();
	return drafts[waId];
};

export const storeMessageDraft = (waId: string, draft: string) => {
	try {
		const drafts = getMessageDrafts();
		if (draft && draft.trim().length > 0) {
			drafts[waId] = draft;
		} else {
			// Remove empty drafts
			delete drafts[waId];
		}
		getStorage()?.setItem(getMessageDraftsTag(), JSON.stringify(drafts));
	} catch (e) {
		if (isQuotaExceededError(e)) {
			console.warn(
				'Storage quota exceeded when saving draft, clearing old drafts'
			);
			clearMessageDrafts();
		}
	}
};

export const removeMessageDraft = (waId: string) => {
	try {
		const drafts = getMessageDrafts();
		delete drafts[waId];
		getStorage()?.setItem(getMessageDraftsTag(), JSON.stringify(drafts));
	} catch (e) {
		console.warn(e);
	}
};

// The shared draft (GC-125) taken into a chat's composer, whose text is kept
// above: edited, only this tells that it is that draft
export interface UsedChatDraft {
	revision: string;
	// What was in the composer before
	typedText: string;
}

const getUsedChatDraftsTag = (tenantId = getCurrentTenantId()) =>
	tenantId
		? `${STORAGE_TAG_USED_CHAT_DRAFTS}:${tenantId}`
		: STORAGE_TAG_USED_CHAT_DRAFTS;

const getUsedChatDrafts = (): { [waId: string]: UsedChatDraft } => {
	try {
		const data = getStorage()?.getItem(getUsedChatDraftsTag());
		return data ? JSON.parse(data) : {};
	} catch (e) {
		console.warn(e);
		return {};
	}
};

export const getUsedChatDraft = (waId: string): UsedChatDraft | undefined =>
	getUsedChatDrafts()[waId];

// `undefined` once it was sent, or left the composer
export const storeUsedChatDraft = (
	waId: string,
	used: UsedChatDraft | undefined
) => {
	try {
		const { [waId]: _previous, ...others } = getUsedChatDrafts();
		getStorage()?.setItem(
			getUsedChatDraftsTag(),
			JSON.stringify(used ? { ...others, [waId]: used } : others)
		);
	} catch (e) {
		console.warn(e);
	}
};

// The drafts of every inbox this device has opened
export const clearMessageDrafts = () => {
	const tenantIds = new Set([
		...getTenantIdsWithTokens(),
		getCurrentTenantId(),
	]);
	getStorage()?.removeItem(STORAGE_TAG_MESSAGE_DRAFTS);
	getStorage()?.removeItem(STORAGE_TAG_USED_CHAT_DRAFTS);
	tenantIds.forEach((tenantId) => {
		if (!tenantId) return;
		getStorage()?.removeItem(getMessageDraftsTag(tenantId));
		getStorage()?.removeItem(getUsedChatDraftsTag(tenantId));
	});
};

// What the link this tab was opened with asks of the login. sessionStorage, as
// it belongs to this tab: a failed 360dialog login comes back without it, and
// the retry needs it.
export interface HubLink {
	// The partner to log in to 360dialog as (GC-86)
	partnerId?: string;
	// The 360dialog channel whose inbox to open, as a shared instance has many
	channelId?: string;
}

const SESSION_TAG_HUB_LINK = 'hub_link';

// A browser that blocks storage throws on window.sessionStorage: the link is
// then simply not kept
export const getHubLink = (): HubLink => {
	try {
		return JSON.parse(
			window.sessionStorage.getItem(SESSION_TAG_HUB_LINK) ?? '{}'
		);
	} catch (e) {
		return {};
	}
};

export const storeHubLink = (link: HubLink) => {
	try {
		window.sessionStorage.setItem(SESSION_TAG_HUB_LINK, JSON.stringify(link));
	} catch (e) {
		// Not kept
	}
};

export const clearHubLink = () => {
	try {
		window.sessionStorage.removeItem(SESSION_TAG_HUB_LINK);
	} catch (e) {
		// Nothing kept
	}
};

// The all-numbers mode of this tab (PTSS-588): the 360dialog client whose
// numbers' chats the sidebar lists. Per tab, like the tab's inbox, so it
// stays when a chat of another number loads that number's inbox.
const SESSION_TAG_ALL_NUMBERS = 'all_numbers';
// A chat to start once the next page has loaded: "New chat" picked another
// number of the view, whose inbox opens for it
const SESSION_TAG_PENDING_NEW_CHAT = 'all_numbers_new_chat';
// The first chats of the combined list, shown at once on the next page
const SESSION_TAG_ALL_NUMBERS_CHATS = 'all_numbers_chats';

const getSessionItem = (tag: string): string | undefined => {
	try {
		return window.sessionStorage.getItem(tag) ?? undefined;
	} catch (e) {
		return undefined;
	}
};

const setSessionItem = (tag: string, value: string | undefined) => {
	try {
		if (value === undefined) {
			window.sessionStorage.removeItem(tag);
		} else {
			window.sessionStorage.setItem(tag, value);
		}
	} catch (e) {
		// Not kept: the tab then shows its own number's chats, as without
	}
};

export const getAllNumbersMode = (): string | undefined =>
	getSessionItem(SESSION_TAG_ALL_NUMBERS);

export const storeAllNumbersMode = (clientId: string) =>
	setSessionItem(SESSION_TAG_ALL_NUMBERS, clientId);

export const clearAllNumbersMode = () => {
	setSessionItem(SESSION_TAG_ALL_NUMBERS, undefined);
	setSessionItem(SESSION_TAG_PENDING_NEW_CHAT, undefined);
	setSessionItem(SESSION_TAG_ALL_NUMBERS_CHATS, undefined);
};

export const storePendingNewChat = (tenantId: string) =>
	setSessionItem(SESSION_TAG_PENDING_NEW_CHAT, tenantId);

// Whether a new chat waits to be started in `tenantId`, the inbox this page
// opened. Taken either way: one picked for another inbox is not started here,
// where it would go out from the wrong number.
export const takePendingNewChat = (tenantId: string): boolean => {
	const pending = getSessionItem(SESSION_TAG_PENDING_NEW_CHAT);
	setSessionItem(SESSION_TAG_PENDING_NEW_CHAT, undefined);
	return pending === tenantId;
};

// Only `username`'s: another account may log in in this tab next
export const getCachedAllNumbersChats = <T>(
	clientId: string,
	username: string
): T[] => {
	try {
		const cached = JSON.parse(
			getSessionItem(SESSION_TAG_ALL_NUMBERS_CHATS) ?? 'null'
		);
		return username &&
			cached?.clientId === clientId &&
			cached.username === username &&
			Array.isArray(cached.chats)
			? cached.chats
			: [];
	} catch (e) {
		return [];
	}
};

export const storeCachedAllNumbersChats = <T>(
	clientId: string,
	username: string,
	chats: T[]
) =>
	setSessionItem(
		SESSION_TAG_ALL_NUMBERS_CHATS,
		JSON.stringify({ clientId, username, chats })
	);
