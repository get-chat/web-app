import { get360dialogLoginPageURL } from './URLHelper';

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
