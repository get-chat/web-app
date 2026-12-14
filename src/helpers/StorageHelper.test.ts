import {
	clearHubPartnerId,
	getHubPartnerId,
	storeHubPartnerId,
} from './StorageHelper';

describe('Hub partner id', () => {
	afterEach(() => {
		jest.restoreAllMocks();
		sessionStorage.clear();
	});

	it('is kept in sessionStorage until cleared', () => {
		expect(getHubPartnerId()).toBeNull();
		storeHubPartnerId('NXRdnAPA');
		expect(sessionStorage.getItem('hub_partner_id')).toBe('NXRdnAPA');
		expect(getHubPartnerId()).toBe('NXRdnAPA');
		clearHubPartnerId();
		expect(getHubPartnerId()).toBeNull();
	});

	it('is simply not kept when the browser blocks storage', () => {
		jest.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
			throw new DOMException('blocked', 'SecurityError');
		});
		expect(() => storeHubPartnerId('NXRdnAPA')).not.toThrow();
		expect(getHubPartnerId()).toBeNull();
		expect(() => clearHubPartnerId()).not.toThrow();
	});
});
