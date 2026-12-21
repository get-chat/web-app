import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { TooltipProvider } from '@src/components/ui/tooltip';
import AllNumbersChats from '@src/components/Main/Sidebar/AllNumbers/AllNumbersChats';
import { EVENT_TOPIC_NEW_CHAT_MESSAGES } from '@src/Constants';
import { OverviewChat, OverviewNumber } from '@src/types/overview';
import { Tenant } from '@src/types/tenants';

/** The sidebar's chat list in the all-numbers mode (PTSS-588) */

jest.mock('@src/api/overviewApi');
jest.mock('@src/helpers/InboxHelper', () => ({
	getSessionTokenOf: jest.fn(),
	getTokenWithoutPassword: jest.fn(),
	openInbox: jest.fn(),
}));
jest.mock('sonner', () => ({ toast: { error: jest.fn() } }));

const overviewApi = require('@src/api/overviewApi');
const inboxHelper = require('@src/helpers/InboxHelper');
const storage = require('@src/helpers/StorageHelper');
const { mockSubscribe } = require('pubsub-js');
const { useAppSelector } = require('@src/store/hooks');
const { toast } = require('sonner');

const CLIENT = 'client-acme';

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

const NUMBERS: OverviewNumber[] = [
	{ ...SALES, access_mode: 'read_only', read_only_reason: 'trial_ended' },
	{ ...SUPPORT, access_mode: 'full', read_only_reason: null },
];

const chat = (tenant: Tenant, waId: string, name: string): OverviewChat =>
	({
		wa_id: waId,
		tenant,
		new_messages: 0,
		tags: [],
		assigned_group: null,
		contact: {
			wa_id: waId,
			initials: name.slice(0, 2).toUpperCase(),
			waba_payload: { profile: { name } },
			last_message_timestamp: 1_700_000_000,
		},
	} as unknown as OverviewChat);

// The same customer writes to both numbers: two chats
const CHATS = [
	chat(SUPPORT, '4917000000001', 'Ann'),
	chat(SALES, '4917000000001', 'Ann'),
	chat(SALES, '4917000000002', 'Bob'),
];

const page = (results: OverviewChat[], count = results.length) => ({
	count,
	next: null,
	previous: null,
	results,
});

const refused = (status: number, data = {}) => ({ response: { status, data } });

// This tab is in Acme Support's inbox, as `agent`
const withState = (
	hasUnsentMessages = false,
	// null: not answered by the backend
	currentTenantId: string | null = SUPPORT.id
) =>
	useAppSelector.mockImplementation((selector: (state: any) => any) =>
		selector({
			pendingMessages: { value: hasUnsentMessages ? [{}] : [] },
			templates: { value: {} },
			currentUser: { value: { id: 1, username: 'agent' } },
			inboxes: {
				tenants: [SUPPORT, SALES],
				currentTenantId: currentTenantId ?? undefined,
				overviews: [],
				allNumbersClientId: CLIENT,
			},
		})
	);

const Location = () => (
	<div data-testid="location">{useLocation().pathname}</div>
);

const tree = (path: string, clientId: string) => (
	<TooltipProvider>
		<MemoryRouter initialEntries={[path]}>
			<Routes>
				{['/main', '/main/chat/:waId'].map((route) => (
					<Route
						key={route}
						path={route}
						element={
							<>
								<AllNumbersChats clientId={clientId} />
								<Location />
							</>
						}
					/>
				))}
			</Routes>
		</MemoryRouter>
	</TooltipProvider>
);

const renderList = (path = '/main') => render(tree(path, CLIENT));

const SESSION_ENDED =
	'Your session has ended. Log in again to see all numbers in one list.';

beforeAll(() => {
	// cmdk scrolls the highlighted row into view, which jsdom lacks
	Element.prototype.scrollIntoView = jest.fn();
});

beforeEach(() => {
	jest.clearAllMocks();
	window.sessionStorage.clear();
	withState();
	storage.getCachedAllNumbersChats.mockReturnValue([]);
	overviewApi.fetchOverviews.mockResolvedValue({
		username: 'agent',
		views: [
			{
				client_id: CLIENT,
				number_count: 2,
				names: ['Acme Sales', 'Acme Support'],
			},
		],
	});
	overviewApi.fetchOverviewNumbers.mockResolvedValue({ numbers: NUMBERS });
	overviewApi.fetchOverviewChats.mockResolvedValue(page(CHATS));
	inboxHelper.getSessionTokenOf.mockResolvedValue('sales-token');
});

describe('The chats of all numbers', () => {
	const user = userEvent.setup();

	it('are listed with their numbers', async () => {
		renderList();

		const rows = await screen.findAllByTestId('all-numbers-chat');
		expect(rows).toHaveLength(3);
		expect(
			screen.getAllByTestId('all-numbers-chat-number').map((n) => n.textContent)
		).toEqual(['Acme Support', 'Acme Sales', 'Acme Sales']);
		expect(overviewApi.fetchOverviewChats).toHaveBeenCalledWith(
			CLIENT,
			{
				limit: 30,
				offset: 0,
				search: undefined,
				tenant: undefined,
				waiting: undefined,
				assigned_to_me: undefined,
			},
			expect.anything()
		);
		// Unfiltered: kept for the next page
		expect(storage.storeCachedAllNumbersChats).toHaveBeenCalledWith(
			CLIENT,
			'agent',
			CHATS
		);
	});

	it('show the cached ones at once', async () => {
		storage.getCachedAllNumbersChats.mockImplementation(
			(clientId: string, username: string) =>
				clientId === CLIENT && username === 'agent' ? CHATS.slice(0, 1) : []
		);
		overviewApi.fetchOverviews.mockReturnValue(new Promise(() => {}));
		renderList();

		expect(screen.getAllByTestId('all-numbers-chat')).toHaveLength(1);
	});

	it('show nothing of the previous view under another one', async () => {
		const { rerender } = renderList();
		await screen.findAllByTestId('all-numbers-chat');

		overviewApi.fetchOverviews.mockReturnValue(new Promise(() => {}));
		rerender(tree('/main', 'client-beta'));

		expect(screen.queryByTestId('all-numbers-chat')).not.toBeInTheDocument();
	});

	it('mark the chats of a read-only number', async () => {
		renderList();

		await screen.findAllByTestId('all-numbers-chat');
		// Both Sales chats, not the Support one
		expect(screen.getAllByText('Read-only')).toHaveLength(2);
	});

	it('mark the chat open in this tab, of its own number only', async () => {
		renderList('/main/chat/4917000000001');

		const rows = await screen.findAllByTestId('all-numbers-chat');
		expect(rows[0]).toHaveAttribute('aria-current', 'true');
		expect(rows[1]).not.toHaveAttribute('aria-current');
	});

	it("open a chat of this tab's number in place", async () => {
		renderList();

		const rows = await screen.findAllByTestId('all-numbers-chat');
		await user.click(rows[0]);

		expect(screen.getByTestId('location')).toHaveTextContent(
			'/main/chat/4917000000001'
		);
		expect(inboxHelper.getSessionTokenOf).not.toHaveBeenCalled();
		expect(inboxHelper.openInbox).not.toHaveBeenCalled();
	});

	it("open a chat of another number in that number's inbox", async () => {
		window.sessionStorage.setItem('all_numbers', CLIENT);
		renderList();

		const rows = await screen.findAllByTestId('all-numbers-chat');
		await user.click(rows[1]);

		await waitFor(() =>
			expect(inboxHelper.openInbox).toHaveBeenCalledWith(
				'sales-token',
				SALES.id,
				'/main/chat/4917000000001'
			)
		);
		expect(inboxHelper.getSessionTokenOf).toHaveBeenCalledWith(
			SALES.id,
			'agent'
		);
		expect(storage.storeTenantToken).toHaveBeenCalledWith(
			'agent',
			SALES.id,
			'sales-token'
		);
		expect(storage.storeLastTenantId).toHaveBeenCalledWith('agent', SALES.id);
		// Still in the mode there
		expect(window.sessionStorage.getItem('all_numbers')).toBe(CLIENT);
		expect(storage.storePendingNewChat).not.toHaveBeenCalled();
	});

	it("open on a new page while this page's number is not confirmed", async () => {
		// The tab's stored inbox says Support, but the backend has not answered
		withState(false, null);
		window.sessionStorage.setItem(
			'tab_inbox',
			JSON.stringify({ token: 't', tenantId: SUPPORT.id, loginId: 'l' })
		);
		inboxHelper.getSessionTokenOf.mockResolvedValue('support-token');
		renderList();

		const rows = await screen.findAllByTestId('all-numbers-chat');
		await user.click(rows[0]);

		await waitFor(() =>
			expect(inboxHelper.openInbox).toHaveBeenCalledWith(
				'support-token',
				SUPPORT.id,
				'/main/chat/4917000000001'
			)
		);
		expect(inboxHelper.getSessionTokenOf).toHaveBeenCalledWith(
			SUPPORT.id,
			'agent'
		);
		expect(screen.getByTestId('location')).toHaveTextContent('/main');
		expect(screen.getByTestId('location')).not.toHaveTextContent('/chat/');
	});

	it('ask first when there are unsent messages', async () => {
		withState(true);
		const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
		renderList();

		const rows = await screen.findAllByTestId('all-numbers-chat');
		await user.click(rows[1]);

		expect(confirm).toHaveBeenCalled();
		expect(inboxHelper.getSessionTokenOf).not.toHaveBeenCalled();
		expect(inboxHelper.openInbox).not.toHaveBeenCalled();
		expect(rows[1]).not.toBeDisabled();
		confirm.mockRestore();
	});

	it('stay when the number may not be opened', async () => {
		inboxHelper.getSessionTokenOf.mockRejectedValue(
			refused(403, { reason: 'This inbox is suspended.' })
		);
		renderList();

		const rows = await screen.findAllByTestId('all-numbers-chat');
		await user.click(rows[1]);

		await waitFor(() =>
			expect(toast.error).toHaveBeenCalledWith('This inbox is suspended.')
		);
		expect(inboxHelper.openInbox).not.toHaveBeenCalled();
		// The rows can be used again
		expect(rows[1]).not.toBeDisabled();
	});

	it('say the session ended when a token is refused without a reason', async () => {
		inboxHelper.getSessionTokenOf.mockRejectedValue(
			refused(403, { detail: 'Authentication credentials were not provided.' })
		);
		renderList();

		const rows = await screen.findAllByTestId('all-numbers-chat');
		await user.click(rows[1]);

		expect(await screen.findByText(SESSION_ENDED)).toBeInTheDocument();
		expect(toast.error).not.toHaveBeenCalled();
		expect(inboxHelper.openInbox).not.toHaveBeenCalled();
	});

	it('are filtered by waiting and assigned to me', async () => {
		renderList();
		await screen.findAllByTestId('all-numbers-chat');

		await user.click(screen.getByRole('button', { name: 'Waiting' }));
		await waitFor(() =>
			expect(overviewApi.fetchOverviewChats).toHaveBeenLastCalledWith(
				CLIENT,
				expect.objectContaining({ waiting: true }),
				expect.anything()
			)
		);

		await user.click(screen.getByRole('button', { name: 'Assigned to me' }));
		await waitFor(() =>
			expect(overviewApi.fetchOverviewChats).toHaveBeenLastCalledWith(
				CLIENT,
				expect.objectContaining({ waiting: true, assigned_to_me: true }),
				expect.anything()
			)
		);
		// Filtered: not what the next page shows first
		expect(storage.storeCachedAllNumbersChats).toHaveBeenCalledTimes(1);
	});

	it('are searched', async () => {
		renderList();
		await screen.findAllByTestId('all-numbers-chat');

		await user.type(screen.getByPlaceholderText('Search'), 'bob');

		await waitFor(
			() =>
				expect(overviewApi.fetchOverviewChats).toHaveBeenLastCalledWith(
					CLIENT,
					expect.objectContaining({ search: 'bob' }),
					expect.anything()
				),
			{ timeout: 2000 }
		);
	});

	it('load more', async () => {
		overviewApi.fetchOverviewChats.mockResolvedValueOnce(
			page(CHATS.slice(0, 2), 3)
		);
		renderList();
		await screen.findAllByTestId('all-numbers-chat');

		overviewApi.fetchOverviewChats.mockResolvedValueOnce(
			page(CHATS.slice(2), 3)
		);
		await user.click(screen.getByRole('button', { name: 'Load more' }));

		await waitFor(() =>
			expect(screen.getAllByTestId('all-numbers-chat')).toHaveLength(3)
		);
		expect(overviewApi.fetchOverviewChats).toHaveBeenLastCalledWith(
			CLIENT,
			expect.objectContaining({ limit: 30, offset: 2 })
		);
		expect(
			screen.queryByRole('button', { name: 'Load more' })
		).not.toBeInTheDocument();
	});

	it('load more while a refresh is under way', async () => {
		overviewApi.fetchOverviewChats.mockResolvedValueOnce(
			page(CHATS.slice(0, 2), 3)
		);
		jest.useFakeTimers({ advanceTimers: true });
		try {
			renderList();
			await screen.findAllByTestId('all-numbers-chat');

			// The page of more answers only after a refresh has started
			let answer: (value: unknown) => void = () => {};
			overviewApi.fetchOverviewChats.mockImplementationOnce(
				() => new Promise((resolve) => (answer = resolve))
			);
			overviewApi.fetchOverviewChats.mockResolvedValue(
				page(CHATS.slice(0, 2), 3)
			);
			await user.click(screen.getByRole('button', { name: 'Load more' }));
			await act(async () => {
				jest.advanceTimersByTime(10_000);
			});
			await act(async () => {
				answer(page(CHATS.slice(2), 3));
			});

			await waitFor(() =>
				expect(screen.getAllByTestId('all-numbers-chat')).toHaveLength(3)
			);
		} finally {
			jest.useRealTimers();
		}
	});

	it('are refreshed every few seconds', async () => {
		jest.useFakeTimers({ advanceTimers: true });
		try {
			renderList();
			await screen.findAllByTestId('all-numbers-chat');
			const calls = overviewApi.fetchOverviewChats.mock.calls.length;

			await act(async () => {
				jest.advanceTimersByTime(10_000);
			});

			expect(overviewApi.fetchOverviewChats.mock.calls.length).toBe(calls + 1);
		} finally {
			jest.useRealTimers();
		}
	});

	it('keep the rows past those a refresh reloads', async () => {
		const many = Array.from({ length: 230 }, (_, i) =>
			chat(SUPPORT, `49170${String(i).padStart(8, '0')}`, `Customer ${i}`)
		);
		overviewApi.fetchOverviewChats.mockResolvedValue(page(many, 300));
		jest.useFakeTimers({ advanceTimers: true });
		try {
			renderList();
			await waitFor(() =>
				expect(screen.getAllByTestId('all-numbers-chat')).toHaveLength(230)
			);

			// The first 200 again, one of them new on top
			const fresh = chat(SALES, '4917000000009', 'Newcomer');
			overviewApi.fetchOverviewChats.mockResolvedValue(
				page([fresh, ...many.slice(0, 199)], 301)
			);
			await act(async () => {
				jest.advanceTimersByTime(10_000);
			});

			expect(overviewApi.fetchOverviewChats).toHaveBeenLastCalledWith(
				CLIENT,
				expect.objectContaining({ limit: 200, offset: 0 }),
				expect.anything()
			);
			const rows = screen.getAllByTestId('all-numbers-chat');
			expect(rows).toHaveLength(231);
			expect(rows[0]).toHaveTextContent('Newcomer');
			expect(rows[230]).toHaveTextContent('Customer 229');
		} finally {
			jest.useRealTimers();
		}
	});

	it("are refreshed when this tab's number reports a change", async () => {
		jest.useFakeTimers({ advanceTimers: true });
		try {
			renderList();
			await screen.findAllByTestId('all-numbers-chat');
			const calls = overviewApi.fetchOverviewChats.mock.calls.length;
			const onNewMessages = mockSubscribe.mock.calls.find(
				([topic]: [string]) => topic === EVENT_TOPIC_NEW_CHAT_MESSAGES
			)[1];

			// A burst of events: one refresh, once it calms down
			act(() => {
				onNewMessages();
				onNewMessages();
			});
			await act(async () => {
				jest.advanceTimersByTime(1000);
			});

			expect(overviewApi.fetchOverviewChats.mock.calls.length).toBe(calls + 1);
		} finally {
			jest.useRealTimers();
		}
	});

	it("are not shown with another account's session", async () => {
		overviewApi.fetchOverviews.mockResolvedValue({
			username: 'colleague',
			views: [{ client_id: CLIENT, number_count: 2, names: [] }],
		});
		renderList();

		expect(
			await screen.findByText('This view of all numbers is not available.')
		).toBeInTheDocument();
		expect(overviewApi.fetchOverviewChats).not.toHaveBeenCalled();
	});

	it('are not shown when the view is gone, with a way out', async () => {
		overviewApi.fetchOverviewNumbers.mockRejectedValue(refused(404));
		window.sessionStorage.setItem('all_numbers', CLIENT);
		renderList();

		expect(
			await screen.findByText('This view of all numbers is not available.')
		).toBeInTheDocument();

		await user.click(
			screen.getByRole('button', { name: 'Show only this number' })
		);
		expect(window.sessionStorage.getItem('all_numbers')).toBeNull();
	});

	it('are tried again after a network or server error', async () => {
		overviewApi.fetchOverviewNumbers.mockRejectedValueOnce(refused(502));
		jest.spyOn(console, 'error').mockImplementation(() => {});
		jest.useFakeTimers({ advanceTimers: true });
		try {
			renderList();
			await waitFor(() =>
				expect(overviewApi.fetchOverviewNumbers).toHaveBeenCalledTimes(1)
			);
			expect(
				screen.queryByText('This view of all numbers is not available.')
			).not.toBeInTheDocument();

			await act(async () => {
				jest.advanceTimersByTime(5_000);
			});

			expect(await screen.findAllByTestId('all-numbers-chat')).not.toHaveLength(
				0
			);
			expect(overviewApi.fetchOverviewNumbers).toHaveBeenCalledTimes(2);
		} finally {
			jest.useRealTimers();
		}
	});

	it('say so when the session has ended', async () => {
		overviewApi.fetchOverviews.mockRejectedValue(refused(403));
		renderList();

		expect(await screen.findByText(SESSION_ENDED)).toBeInTheDocument();
	});

	it('say so when the session ends while they are shown', async () => {
		renderList();
		await screen.findAllByTestId('all-numbers-chat');

		overviewApi.fetchOverviewChats.mockRejectedValue(refused(403));
		await user.click(screen.getByRole('button', { name: 'Waiting' }));

		expect(await screen.findByText(SESSION_ENDED)).toBeInTheDocument();
	});
});
