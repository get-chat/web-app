import React from 'react';
import { act, render, screen } from '@testing-library/react';
import PubSub from 'pubsub-js';
import ComposingIndicator, {
	COMPOSING_VISIBLE_MS,
	getComposingNames,
} from '@src/components/ComposingIndicator/ComposingIndicator';
import { EVENT_TOPIC_COMPOSING } from '@src/Constants';

// The real PubSub: the component subscribes, the test publishes
jest.mock('pubsub-js', () => jest.requireActual('pubsub-js'));

jest.mock('react-i18next', () => ({
	useTranslation: () => ({
		t: (key: string, ...args: string[]) =>
			args.reduce((text, arg) => text.replace('%s', arg), key),
	}),
}));

describe('getComposingNames', () => {
	it('keeps those still replying, by name', () => {
		expect(
			getComposingNames(
				{
					1: { name: 'Zoe', until: 10 },
					2: { name: 'Anna', until: 10 },
					3: { name: 'Gone', until: 5 },
				},
				6
			)
		).toEqual(['Anna', 'Zoe']);
	});
});

describe('ComposingIndicator', () => {
	beforeEach(() => jest.useFakeTimers());
	afterEach(() => {
		PubSub.clearAllSubscriptions();
		jest.useRealTimers();
	});

	const composing = (waId: string, id: number, firstName: string) =>
		act(() => {
			PubSub.publishSync(EVENT_TOPIC_COMPOSING, {
				wa_id: waId,
				user: { id, username: 'u' + id, first_name: firstName, last_name: '' },
			});
		});

	it('shows who is replying in the open chat, for a few seconds', () => {
		render(<ComposingIndicator waId="4915" currentUserId={9} />);
		composing('4916', 2, 'Other');
		composing('4915', 9, 'Me');
		expect(screen.queryByTestId('composing-indicator')).toBeNull();

		composing('4915', 1, 'Anna');
		expect(screen.getByTestId('composing-indicator').textContent).toBe(
			'Anna is replying…'
		);
		composing('4915', 3, 'Cem');
		expect(screen.getByTestId('composing-indicator').textContent).toBe(
			'Anna and Cem are replying…'
		);

		act(() => {
			jest.advanceTimersByTime(COMPOSING_VISIBLE_MS + 1000);
		});
		expect(screen.queryByTestId('composing-indicator')).toBeNull();
	});
});
