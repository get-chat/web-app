import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TestProviders } from '@src/__mocks__/test-utils';
import InboxList, {
	getOverviewSubtitle,
} from '@src/components/InboxSwitcher/InboxList';
import InboxSwitcher from '@src/components/InboxSwitcher';
import { OverviewEntry } from '@src/types/overview';
import { Tenant } from '@src/types/tenants';

/** The way into the multi-number view, and back (PTSS-588) */

jest.mock('@src/api/overviewApi');
jest.mock('@src/api/tenantsApi');
jest.mock('@src/api/usersApi');

const overviewApi = require('@src/api/overviewApi');
const tenantsApi = require('@src/api/tenantsApi');
const usersApi = require('@src/api/usersApi');
const authApi = require('@src/api/authApi');
const { useAppSelector } = require('@src/store/hooks');
const { getSessionTokenOf, loadOverviews } = jest.requireActual(
	'@src/helpers/InboxHelper'
);

const SUPPORT: Tenant = {
	id: 'aaaa1111',
	name: 'Acme Support',
	phone_number: '4915100000001',
};
const SALES: Tenant = {
	id: 'bbbb2222',
	name: 'Acme Sales',
	phone_number: '4915100000002',
};
const ACME: OverviewEntry = {
	client_id: 'client-acme',
	number_count: 5,
	names: ['Acme Sales', 'Acme Support', '4915100000009'],
};

const withState = (overviews: OverviewEntry[], allNumbersClientId?: string) =>
	useAppSelector.mockImplementation((selector: (state: any) => any) =>
		selector({
			pendingMessages: { value: [] },
			currentUser: { value: { id: 1, username: 'agent' } },
			inboxes: {
				tenants: [SUPPORT, SALES],
				currentTenantId: SUPPORT.id,
				overviews,
				allNumbersClientId,
			},
		})
	);

beforeAll(() => {
	// cmdk scrolls the highlighted row into view, which jsdom lacks
	Element.prototype.scrollIntoView = jest.fn();
});

beforeEach(() => {
	jest.clearAllMocks();
	window.sessionStorage.clear();
});

describe('The views of an account', () => {
	it('are the ones of its own session', async () => {
		overviewApi.fetchOverviews.mockResolvedValue({
			username: 'agent',
			views: [ACME],
		});
		expect(await loadOverviews('agent')).toEqual([ACME]);
	});

	it("are none with another account's session", async () => {
		overviewApi.fetchOverviews.mockResolvedValue({
			username: 'colleague',
			views: [ACME],
		});
		expect(await loadOverviews('agent')).toEqual([]);
	});

	it('are none without a session, or a backend that has them', async () => {
		for (const status of [403, 404]) {
			overviewApi.fetchOverviews.mockRejectedValue({ response: { status } });
			expect(await loadOverviews('agent')).toEqual([]);
		}
	});
});

describe('The token of a chat of the view', () => {
	it("is the session's token of the chat's own inbox", async () => {
		authApi.fetchSessionToken.mockResolvedValue({ token: 'sales-token' });
		tenantsApi.fetchCurrentTenant.mockResolvedValue({ id: SALES.id });
		usersApi.fetchCurrentUser.mockResolvedValue({ username: 'agent' });

		expect(await getSessionTokenOf(SALES.id, 'agent')).toBe('sales-token');
		expect(authApi.fetchSessionToken).toHaveBeenCalledWith(SALES.id);
		const withToken = { headers: { Authorization: 'Token sales-token' } };
		expect(tenantsApi.fetchCurrentTenant).toHaveBeenCalledWith(withToken);
		expect(usersApi.fetchCurrentUser).toHaveBeenCalledWith(withToken);
	});

	it('is refused when it is of another account', async () => {
		// Another tab logged the browser's session into another account
		authApi.fetchSessionToken.mockResolvedValue({ token: 'other-token' });
		tenantsApi.fetchCurrentTenant.mockResolvedValue({ id: SALES.id });
		usersApi.fetchCurrentUser.mockResolvedValue({ username: 'colleague' });

		await expect(getSessionTokenOf(SALES.id, 'agent')).rejects.toThrow(
			'another account'
		);
	});

	it('is refused when it opens another inbox', async () => {
		// A backend that ignores the inbox asked for answers with its own
		authApi.fetchSessionToken.mockResolvedValue({ token: 'support-token' });
		tenantsApi.fetchCurrentTenant.mockResolvedValue({ id: SUPPORT.id });
		usersApi.fetchCurrentUser.mockResolvedValue({ username: 'agent' });

		await expect(getSessionTokenOf(SALES.id, 'agent')).rejects.toThrow(
			'another inbox'
		);
	});
});

describe('The inbox list', () => {
	const user = userEvent.setup();

	it('names the numbers of a view', () => {
		expect(getOverviewSubtitle(ACME)).toBe(
			'Acme Sales, Acme Support, +4915100000009 +2'
		);
		expect(getOverviewSubtitle({ ...ACME, number_count: 3 })).toBe(
			'Acme Sales, Acme Support, +4915100000009'
		);
	});

	it('offers the views above the inboxes', async () => {
		const onSelectOverview = jest.fn();
		render(
			<InboxList
				tenants={[SUPPORT, SALES]}
				overviews={[ACME]}
				onSelectOverview={onSelectOverview}
				currentTenantId={SUPPORT.id}
				onSelect={jest.fn()}
			/>
		);

		const options = screen.getAllByRole('option');
		expect(options[0]).toHaveAttribute('data-testid', 'overview-option');
		expect(screen.getAllByTestId('inbox-option')).toHaveLength(2);

		await user.click(screen.getByTestId('overview-option'));
		expect(onSelectOverview).toHaveBeenCalledWith(ACME);
	});

	it('marks the view whose mode is on as the current entry', () => {
		render(
			<InboxList
				tenants={[SUPPORT, SALES]}
				overviews={[ACME]}
				onSelectOverview={jest.fn()}
				currentOverviewId={ACME.client_id}
				onSelect={jest.fn()}
			/>
		);

		expect(screen.getByTestId('overview-option')).toHaveAttribute(
			'aria-current',
			'true'
		);
		screen
			.getAllByTestId('inbox-option')
			.forEach((option) => expect(option).not.toHaveAttribute('aria-current'));
	});

	it('offers none without views', () => {
		render(
			<InboxList
				tenants={[SUPPORT, SALES]}
				onSelect={jest.fn()}
				onSelectOverview={jest.fn()}
			/>
		);
		expect(screen.queryByTestId('overview-option')).not.toBeInTheDocument();
	});
});

describe('The all-numbers mode in the switcher', () => {
	const user = userEvent.setup();

	const renderSwitcher = () =>
		render(
			<TestProviders>
				<InboxSwitcher />
			</TestProviders>
		);

	it('is shown while on, with a way back to the number alone', async () => {
		withState([ACME], ACME.client_id);
		window.sessionStorage.setItem('all_numbers', ACME.client_id);
		renderSwitcher();

		// (The tests' i18n leaves the count out)
		expect(screen.getByTestId('all-numbers-mode')).toHaveTextContent(
			'All numbers'
		);
		await user.click(screen.getByTestId('leave-all-numbers'));
		expect(window.sessionStorage.getItem('all_numbers')).toBeNull();
	});

	it('is not shown while off', () => {
		withState([ACME]);
		renderSwitcher();
		expect(screen.queryByTestId('all-numbers-mode')).not.toBeInTheDocument();
	});

	it('is not shown once the view is gone', () => {
		withState([], ACME.client_id);
		renderSwitcher();
		expect(screen.queryByTestId('all-numbers-mode')).not.toBeInTheDocument();
	});
});
