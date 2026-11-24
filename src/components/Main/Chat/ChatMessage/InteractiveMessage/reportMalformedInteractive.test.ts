import * as Sentry from '@sentry/react';
import reportMalformedInteractive from './reportMalformedInteractive';

jest.mock('@sentry/react', () => ({
	captureMessage: jest.fn(),
}));

describe('reportMalformedInteractive', () => {
	it('sends a warning grouped by interactive type and problem', () => {
		reportMalformedInteractive('list_reply', 'missing list_reply', 'msg-1');

		expect(Sentry.captureMessage).toHaveBeenCalledWith(
			'Malformed interactive message (list_reply): missing list_reply',
			{
				level: 'warning',
				fingerprint: [
					'malformed-interactive',
					'list_reply',
					'missing list_reply',
				],
				tags: { interactive_type: 'list_reply' },
				extra: { message_id: 'msg-1' },
			}
		);
	});
});
