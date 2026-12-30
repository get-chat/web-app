import {
	clearHubLink,
	getApiBaseURLs,
	getCurrentApiBaseURL,
	getHubLink,
	getUserPreferences,
	initStorageType,
	storeApiBaseURLs,
	storeCurrentApiBaseURL,
	storeHubLink,
	storeUserPreference,
} from './StorageHelper';

describe('Hub link', () => {
	const LINK = { partnerId: 'NXRdnAPA', channelId: 'sAnDbCH' };

	afterEach(() => {
		jest.restoreAllMocks();
		sessionStorage.clear();
	});

	it('is kept in sessionStorage until cleared', () => {
		expect(getHubLink()).toEqual({});
		storeHubLink(LINK);
		expect(getHubLink()).toEqual(LINK);
		clearHubLink();
		expect(getHubLink()).toEqual({});
	});

	it('replaces all of an earlier link', () => {
		storeHubLink(LINK);
		storeHubLink({ partnerId: undefined, channelId: 'oThErCH' });
		expect(getHubLink()).toEqual({ channelId: 'oThErCH' });
	});

	it('is simply not kept when the browser blocks storage', () => {
		jest.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
			throw new DOMException('blocked', 'SecurityError');
		});
		expect(() => storeHubLink(LINK)).not.toThrow();
		expect(getHubLink()).toEqual({});
		expect(() => clearHubLink()).not.toThrow();
	});
});

describe('Stored API base URLs', () => {
	const INBOX = 'https://acme.inbox.getchat.360dialog.io/api/v1/';
	const OTHER = 'https://evil.example/api/v1/';

	beforeEach(() => initStorageType());

	afterEach(() => localStorage.clear());

	it('are used when they are inboxes only', () => {
		storeApiBaseURLs([INBOX, OTHER]);
		expect(getApiBaseURLs()).toEqual([INBOX]);

		storeCurrentApiBaseURL(OTHER);
		expect(getCurrentApiBaseURL()).toBeUndefined();
		storeCurrentApiBaseURL(INBOX);
		expect(getCurrentApiBaseURL()).toBe(INBOX);
	});
});

describe('user preferences', () => {
	beforeEach(() => {
		localStorage.clear();
		initStorageType();
	});
	afterEach(() => localStorage.clear());

	it('keep the ones that are not changed, per user', () => {
		storeUserPreference(1, { weekStartsOn: 0 });
		storeUserPreference(2, { weekStartsOn: 6 });
		storeUserPreference(1, { filters: { filterUnread: true } });
		// A changed one is replaced as a whole
		storeUserPreference(1, { filters: { filterWaiting: true } });

		expect(getUserPreferences()).toEqual({
			1: {
				weekStartsOn: 0,
				filters: { filterWaiting: true },
				updatedAt: expect.any(Number),
			},
			2: { weekStartsOn: 6, updatedAt: expect.any(Number) },
		});
	});

	it('are kept for a user whose entry is the oldest of too many', () => {
		const now = jest.spyOn(Date.prototype, 'getTime');
		for (let id = 1; id <= 20; id++) {
			now.mockReturnValue(id);
			storeUserPreference(id, { weekStartsOn: 0 });
		}
		now.mockReturnValue(21);
		storeUserPreference(1, { filters: {} });
		now.mockRestore();

		expect(getUserPreferences()[1]).toEqual({
			weekStartsOn: 0,
			filters: {},
			updatedAt: 21,
		});
	});
});
