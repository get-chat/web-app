import * as Sentry from '@sentry/react';

import { isEmptyString } from '@src/helpers/Helpers';
// @ts-ignore next-line
import packageJson from '../../package.json';

import type { AppConfig } from './application';
import i18next from 'i18next';
import { getBaseDomain } from '@src/helpers/URLHelper';

export const initializeSentry = (config: AppConfig) => {
	if (process.env.NODE_ENV === 'production' && config.APP_SENTRY_DSN) {
		Sentry.init({
			debug: true,
			dsn: config.APP_SENTRY_DSN,
			release: packageJson.version,
			integrations: [
				Sentry.browserTracingIntegration(),
				Sentry.replayIntegration(),
			],

			// Tracing
			// Kept in sync with the backend's INBOX_SENTRY_TRACES_SAMPLE_RATE:
			// distributed tracing propagates this decision to the inbox API, and
			// the backend's traces_sampler inherits it - so this rate, not the
			// backend one, governs every browser-initiated API transaction.
			// It samples sessions, not requests: a sampled page load traces every
			// API call the tab makes until the next navigation, often for hours.
			tracesSampleRate: 0.005,
			// Set 'tracePropagationTargets' to control for which URLs distributed tracing should be enabled
			tracePropagationTargets: ['localhost:3000', 'getchat.360dialog.io'],
			// Session Replay
			replaysSessionSampleRate: 0.002, // This sets the sample rate at 10%. You may want to change it to 100% while in development and then sample at a lower rate in production.
			replaysOnErrorSampleRate: 1.0, // If you're not already sampling the entire session, change the sample rate to 100% when sampling sessions where errors occur.

			ignoreErrors: ['ResizeObserver loop limit exceeded'],
			beforeSend(event) {
				const extraEvent = event.extra?.event as any;
				const isWebSocketEvent =
					typeof extraEvent === 'object' &&
					extraEvent !== null &&
					('wasClean' in extraEvent ||
						(typeof extraEvent.target == 'string' &&
							extraEvent.target.includes('WebSocket')));

				// Check if it is an exception, and if so, show the report dialog
				if (event.exception && !isWebSocketEvent) {
					Sentry.showReportDialog({ eventId: event.event_id });
				}
				return event;
			},
		});

		if (!isEmptyString(config.APP_SENTRY_TAG_CLIENT)) {
			Sentry.setTag('client', config.APP_SENTRY_TAG_CLIENT);
		}

		Sentry.setTag('browser_locale', navigator.language);
		Sentry.setTag('page_locale', i18next.resolvedLanguage);
		// The language can be changed from the sidebar menu
		i18next.on('languageChanged', () => {
			Sentry.setTag('page_locale', i18next.resolvedLanguage);
		});
	}
};
