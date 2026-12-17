import {
	clearHubLink,
	getApiBaseURLs,
	getCurrentApiBaseURL,
	getHubLink,
	initStorageType,
	storeApiBaseURLs,
	storeCurrentApiBaseURL,
	storeHubLink,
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
