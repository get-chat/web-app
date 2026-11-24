import * as Sentry from '@sentry/react';

/**
 * Report an interactive message whose payload lacks what its type requires.
 *
 * Such a message is still rendered (as much of it as can be), so the agent
 * keeps the rest of the chat; without this report the bad payload would go
 * unnoticed. Grouped per interactive type and problem, and carries only
 * identifiers, never message content.
 *
 * See: GETCHAT-INBOX-FRONTEND-44
 */
const reportMalformedInteractive = (
	interactiveType: string,
	problem: string,
	messageId?: string
) => {
	Sentry.captureMessage(
		`Malformed interactive message (${interactiveType}): ${problem}`,
		{
			level: 'warning',
			fingerprint: ['malformed-interactive', interactiveType, problem],
			tags: { interactive_type: interactiveType },
			extra: { message_id: messageId },
		}
	);
};

export default reportMalformedInteractive;
