import {
	get360dialogLoginPageURL,
	getIntegrationApiBaseURL,
	isInboxURL,
} from './URLHelper';

describe('get360dialogLoginPageURL', () => {
	const next = encodeURIComponent('https://app.example.com/');

	it('starts the SSO flow with next', () => {
		expect(
			get360dialogLoginPageURL(
				'https://api.example.com/api/v1/',
				'https://app.example.com/'
			)
		).toBe(
			`https://api.example.com/api/v1/auth/login/?sso=360dialog&next=${next}`
		);
	});

	it('passes the partner and the account switch on', () => {
		expect(
			get360dialogLoginPageURL(
				'https://api.example.com/api/v1/',
				'https://app.example.com/',
				true,
				{ partnerId: 'NXR dn' }
			)
		).toBe(
			`https://api.example.com/api/v1/auth/login/?sso=360dialog&next=${next}&sso_switch=1&partner_id=NXR%20dn`
		);
	});

	it('names the inbox to open', () => {
		expect(
			get360dialogLoginPageURL(
				'https://api.example.com/api/v1/',
				'https://app.example.com/',
				false,
				{ channelId: 'sAnDbCH' }
			)
		).toBe(
			`https://api.example.com/api/v1/auth/login/?sso=360dialog&next=${next}&channel_id=sAnDbCH`
		);
	});
});

describe('the servers the app may talk to', () => {
	beforeEach(() => {
		// @ts-ignore
		window.config = { API_BASE_URL: 'https://api.fork.example/api/v1/' };
		jest.spyOn(console, 'error').mockImplementation();
	});

	afterEach(() => {
		// @ts-ignore
		delete window.config;
		jest.restoreAllMocks();
		window.history.replaceState(null, '', '/');
	});

	it.each([
		'https://acme.inbox.getchat.360dialog.io/api/v1/',
		'https://api.inbox.platform.get.chat/api/v1/',
		'https://api.fork.example/api/v1/',
		'/api/v1/',
	])('are inboxes, the configured one and its own: %s', (url) => {
		expect(isInboxURL(url)).toBe(true);
	});

	it.each([
		'https://evil.example/api/v1/',
		'https://inbox.getchat.360dialog.io.evil.example/api/v1/',
		'https://evilinbox.getchat.360dialog.io/api/v1/',
		'https://acme.inbox.getchat.360dialog.io@evil.example/api/v1/',
		'http://acme.inbox.getchat.360dialog.io/api/v1/',
		'javascript:alert(1)',
		'https://',
	])('are no others: %s', (url) => {
		expect(isInboxURL(url)).toBe(false);
	});

	it('limit what a link can ask for', () => {
		const ask = (url: string) => {
			window.history.replaceState(
				null,
				'',
				`/?integration_api_base_url=${encodeURIComponent(url)}`
			);
			return getIntegrationApiBaseURL();
		};
		expect(ask('acme.inbox.getchat.360dialog.io')).toBe(
			'https://acme.inbox.getchat.360dialog.io/api/v1/'
		);
		expect(ask('evil.example')).toBeUndefined();
	});
});
