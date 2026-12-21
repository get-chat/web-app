export const STORAGE_TAG_TOKEN = 'token';
export const getStorage = jest.fn(() => ({
	getItem: jest.fn(() => null),
	setItem: jest.fn(),
	removeItem: jest.fn(),
}));
export const storeToken = jest.fn();
export const storeInboxForNextPage = jest.fn();
export const getToken = jest.fn(() => null);
export const clearToken = jest.fn();
export const clearMessageDrafts = jest.fn();
export const clearContactProvidersData = jest.fn();
export const getCurrentApiBaseURL = jest.fn(() => 'http://localhost/api/v1/');
export const getApiBaseURLsMergedWithConfig = jest.fn(() => []);
export const getCurrentTenantId = jest.fn(() => undefined);
export const storeCurrentTenantId = jest.fn();
export const getTenantToken = jest.fn(() => undefined);
export const storeTenantToken = jest.fn();
export const removeTenantToken = jest.fn();
export const forgetTabInbox = jest.fn();
export const isPageOfOtherInbox = jest.fn(() => false);
export const isPageUnmarked = jest.fn(() => false);
export const getInboxOfPage = jest.fn();
export const markPageWithInbox = jest.fn();
export const unmarkPageForOtherInbox = jest.fn();
export const clearRefusedToken = jest.fn();
export const STORAGE_TAG_LOGIN_ID = 'login_id';
export const isStorageLostOnLoad = jest.fn(() => false);
export const clearTenantTokens = jest.fn();
export const getLastTenantId = jest.fn(() => undefined);
export const storeLastTenantId = jest.fn();
// Backed by jsdom's sessionStorage, as the real helpers are
export const getHubLink = jest.fn(() =>
	JSON.parse(window.sessionStorage.getItem('hub_link') ?? '{}')
);
export const storeHubLink = jest.fn((link: object) =>
	window.sessionStorage.setItem('hub_link', JSON.stringify(link))
);
export const clearHubLink = jest.fn(() =>
	window.sessionStorage.removeItem('hub_link')
);
export const getAllNumbersMode = jest.fn(
	() => window.sessionStorage.getItem('all_numbers') ?? undefined
);
export const storeAllNumbersMode = jest.fn((clientId: string) =>
	window.sessionStorage.setItem('all_numbers', clientId)
);
export const clearAllNumbersMode = jest.fn(() =>
	window.sessionStorage.removeItem('all_numbers')
);
export const storePendingNewChat = jest.fn((tenantId: string) =>
	window.sessionStorage.setItem('all_numbers_new_chat', tenantId)
);
export const takePendingNewChat = jest.fn((tenantId: string) => {
	const pending = window.sessionStorage.getItem('all_numbers_new_chat');
	window.sessionStorage.removeItem('all_numbers_new_chat');
	return pending === tenantId;
});
export const getCachedAllNumbersChats = jest.fn(() => []);
export const storeCachedAllNumbersChats = jest.fn();

export const resetStorageHelperMocks = () => {
	storeToken.mockReset();
	getToken.mockReset();
	clearToken.mockReset();
	getCurrentApiBaseURL.mockReset();
	getApiBaseURLsMergedWithConfig.mockReset();
};
