import React from 'react';
import {
	act,
	render,
	renderHook,
	screen,
	waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { TestProviders } from '@src/__mocks__/test-utils';
import NewChatNumberDialog from '@src/components/Main/Sidebar/AllNumbers/NewChatNumberDialog';
import useInboxSwitch from '@src/hooks/useInboxSwitch';
import { OverviewNumber } from '@src/types/overview';
import { Tenant } from '@src/types/tenants';

/** Entering, leaving and working in the all-numbers mode (PTSS-588) */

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
const RETURNS: Tenant = {
	id: 'cccc3333',
	name: 'Acme Returns',
	phone_number: '4915100000003',
};

const NUMBERS: OverviewNumber[] = [
	{ ...RETURNS, access_mode: 'full', read_only_reason: null },
	{ ...SALES, access_mode: 'read_only', read_only_reason: 'trial_ended' },
	{ ...SUPPORT, access_mode: 'full', read_only_reason: null },
];

const withState = (hasUnsentMessages = false) =>
	useAppSelector.mockImplementation((selector: (state: any) => any) =>
		selector({
			pendingMessages: { value: hasUnsentMessages ? [{}] : [] },
			currentUser: { value: { id: 1, username: 'agent' } },
			inboxes: {
				tenants: [SUPPORT, SALES, RETURNS],
				currentTenantId: SUPPORT.id,
				overviews: [],
				allNumbersClientId: CLIENT,
			},
		})
	);

const wrapper = ({ children }: { children: React.ReactNode }) => (
	<TestProviders>{children}</TestProviders>
);

beforeAll(() => {
	// cmdk scrolls the highlighted row into view, which jsdom lacks
	Element.prototype.scrollIntoView = jest.fn();
});

beforeEach(() => {
	jest.clearAllMocks();
	window.sessionStorage.clear();
	withState();
	inboxHelper.getSessionTokenOf.mockResolvedValue('returns-token');
	overviewApi.fetchOverviewNumbers.mockResolvedValue({ numbers: NUMBERS });
});

describe('The all-numbers mode', () => {
	it('is entered and left in place', () => {
		const { result } = renderHook(() => useInboxSwitch(), { wrapper });

		act(() => result.current.enterAllNumbers(CLIENT));
		expect(window.sessionStorage.getItem('all_numbers')).toBe(CLIENT);
		expect(inboxHelper.openInbox).not.toHaveBeenCalled();

		act(() => result.current.leaveAllNumbers());
		expect(window.sessionStorage.getItem('all_numbers')).toBeNull();
	});

	it('ends when one number is picked', async () => {
		window.sessionStorage.setItem('all_numbers', CLIENT);
		inboxHelper.getTokenWithoutPassword.mockResolvedValue('sales-token');
		const { result } = renderHook(() => useInboxSwitch(), { wrapper });

		await act(async () => {
			await result.current.switchTo(SALES);
		});

		expect(window.sessionStorage.getItem('all_numbers')).toBeNull();
		expect(inboxHelper.openInbox).toHaveBeenCalledWith(
			'sales-token',
			SALES.id,
			'/main'
		);
	});

	it('opens another number with its checked session token', async () => {
		window.sessionStorage.setItem('all_numbers', CLIENT);
		const { result } = renderHook(() => useInboxSwitch(), { wrapper });

		let outcome;
		await act(async () => {
			outcome = await result.current.openInNumber(
				RETURNS.id,
				'/main/chat/4917000000003'
			);
		});

		expect(outcome).toBe('opened');
		expect(inboxHelper.getSessionTokenOf).toHaveBeenCalledWith(
			RETURNS.id,
			'agent'
		);
		expect(storage.storeTenantToken).toHaveBeenCalledWith(
			'agent',
			RETURNS.id,
			'returns-token'
		);
		expect(inboxHelper.openInbox).toHaveBeenCalledWith(
			'returns-token',
			RETURNS.id,
			'/main/chat/4917000000003'
		);
		// Still on in the number opened
		expect(window.sessionStorage.getItem('all_numbers')).toBe(CLIENT);
	});

	it('keeps the address parameters, as a switch does', async () => {
		const { result } = renderHook(() => useInboxSwitch(), {
			wrapper: ({ children }: { children: React.ReactNode }) => (
				<MemoryRouter initialEntries={['/main?chatonly=1']}>
					{children}
				</MemoryRouter>
			),
		});

		await act(async () => {
			await result.current.openInNumber(RETURNS.id, '/main/chat/4917000000003');
		});

		expect(inboxHelper.openInbox).toHaveBeenCalledWith(
			'returns-token',
			RETURNS.id,
			'/main/chat/4917000000003?chatonly=1'
		);
	});

	it('opens nothing when a token cannot be had', async () => {
		inboxHelper.getSessionTokenOf.mockRejectedValue(
			new Error('The session is of another account')
		);
		const { result } = renderHook(() => useInboxSwitch(), { wrapper });

		await expect(
			act(() => result.current.openInNumber(RETURNS.id, '/main'))
		).rejects.toThrow('another account');
		expect(storage.storeTenantToken).not.toHaveBeenCalled();
		expect(inboxHelper.openInbox).not.toHaveBeenCalled();
	});
});

describe('A new chat in the all-numbers mode', () => {
	const user = userEvent.setup();

	const renderDialog = (
		onPickTabNumber = jest.fn(),
		onClose = jest.fn(),
		canStartInTab = true
	) =>
		render(
			<TestProviders>
				<NewChatNumberDialog
					clientId={CLIENT}
					open
					onClose={onClose}
					tabTenantId={SUPPORT.id}
					canStartInTab={canStartInTab}
					onPickTabNumber={onPickTabNumber}
				/>
			</TestProviders>
		);

	it('offers the numbers that can send', async () => {
		renderDialog();

		const options = await screen.findAllByTestId('inbox-option');
		expect(options.map((option) => option.textContent)).toEqual([
			expect.stringContaining('Acme Returns'),
			expect.stringContaining('Acme Support'),
		]);
	});

	it("leaves out this tab's number when it may not start chats there", async () => {
		renderDialog(jest.fn(), jest.fn(), false);

		const options = await screen.findAllByTestId('inbox-option');
		expect(options.map((option) => option.textContent)).toEqual([
			expect.stringContaining('Acme Returns'),
		]);
	});

	it('says so when no number can start a chat', async () => {
		overviewApi.fetchOverviewNumbers.mockResolvedValue({
			numbers: NUMBERS.slice(1),
		});
		renderDialog(jest.fn(), jest.fn(), false);

		expect(await screen.findByText('No results found.')).toBeInTheDocument();
		expect(screen.queryByTestId('inbox-option')).not.toBeInTheDocument();
	});

	it("starts here for this tab's number", async () => {
		const onPickTabNumber = jest.fn();
		const onClose = jest.fn();
		renderDialog(onPickTabNumber, onClose);

		const options = await screen.findAllByTestId('inbox-option');
		await user.click(options[1]);

		expect(onClose).toHaveBeenCalled();
		expect(onPickTabNumber).toHaveBeenCalled();
		expect(inboxHelper.openInbox).not.toHaveBeenCalled();
	});

	it("starts in another number's inbox", async () => {
		renderDialog();

		const options = await screen.findAllByTestId('inbox-option');
		await user.click(options[0]);

		await waitFor(() =>
			expect(inboxHelper.openInbox).toHaveBeenCalledWith(
				'returns-token',
				RETURNS.id,
				'/main'
			)
		);
		expect(storage.storePendingNewChat).toHaveBeenCalledWith(RETURNS.id);
	});

	it('stays when that number cannot be opened', async () => {
		inboxHelper.getSessionTokenOf.mockRejectedValue({
			response: { status: 403, data: { reason: 'This inbox is suspended.' } },
		});
		renderDialog();

		const options = await screen.findAllByTestId('inbox-option');
		await user.click(options[0]);

		await waitFor(() =>
			expect(toast.error).toHaveBeenCalledWith('This inbox is suspended.')
		);
		expect(storage.storePendingNewChat).not.toHaveBeenCalled();
		expect(inboxHelper.openInbox).not.toHaveBeenCalled();
	});
});
