import React from 'react';
import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
} from '@testing-library/react';
import { setState } from '@src/store/reducers/UIReducer';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import PubSub from 'pubsub-js';
import { TestProviders } from '@src/__mocks__/test-utils';
import Sidebar from '@src/components/Main/Sidebar/Sidebar';
import { store } from '@src/store';
import { setChats } from '@src/store/reducers/chatsReducer';
import { setCurrentUser } from '@src/store/reducers/currentUserReducer';
import { setGroups } from '@src/store/reducers/groupsReducer';
import { fetchChat, fetchChats } from '@src/api/chatsApi';
import {
	initStorageType,
	storeUserPreference,
} from '@src/helpers/StorageHelper';
import {
	EVENT_TOPIC_CHAT_ASSIGNMENT,
	EVENT_TOPIC_WHATSAPP_GROUP_UPDATE,
} from '@src/Constants';

/** The chat list of the sidebar while it is filtered */

// With Trans, which the number of chats found uses. The same t each time, as
// effects depend on it
jest.mock('react-i18next', () => {
	const t = (key: string) => key;
	return {
		useTranslation: () => ({ t, i18n: { resolvedLanguage: 'en' } }),
		Trans: ({ children }: any) => children,
	};
});
jest.mock('pubsub-js', () => jest.requireActual('pubsub-js'));
// The real ones instead of the mocks in src/__mocks__
jest.mock('@src/store/hooks', () => jest.requireActual('@src/store/hooks'));
jest.mock('@src/helpers/StorageHelper', () =>
	jest.requireActual('@src/helpers/StorageHelper')
);
jest.mock('@src/api/chatsApi', () => ({
	fetchChats: jest.fn(),
	fetchChat: jest.fn(),
}));
jest.mock('@src/api/settingsApi', () => ({
	fetchProfilePhoto: () => Promise.resolve(new ArrayBuffer(0)),
}));
jest.mock('@src/api/whatsAppAccountsApi', () => ({
	fetchWhatsAppAccounts: jest.fn().mockResolvedValue({ results: [] }),
}));
// jsdom has no layout, so the virtual list would render no rows
jest.mock('react-viewport-list', () => ({
	ViewportList: ({ items, children }: any) => items.map(children),
}));
jest.mock('@src/components/ChatListItem', () => ({
	__esModule: true,
	default: ({ chatData }: any) => <div>{chatData.contact.initials}</div>,
}));

const SALES = { id: 5, name: 'Sales' };
const SUPPORT = { id: 6, name: 'Support' };
// Not a group of ann's
const LEGAL = { id: 7, name: 'Legal' };
const ANN = {
	id: 1,
	username: 'ann',
	groups: [SALES],
	profile: { role: 'user' },
	permissions: { can_read_chats: 'all' },
};

const buildChat = (waId: string, name: string, chat = {}) => ({
	wa_id: waId,
	new_messages: 0,
	tags: [],
	assigned_to_user: null,
	assigned_group: null,
	contact: {
		wa_id: waId,
		initials: name,
		resolved: false,
		blocked: false,
		last_message_timestamp: 1,
		waba_payload: { wa_id: waId, profile: { name } },
	},
	...chat,
});

describe('Sidebar: filtered chats', () => {
	const user = userEvent.setup();

	beforeAll(() => initStorageType());

	beforeEach(() => {
		jest.clearAllMocks();
		window.localStorage.clear();
		store.dispatch(setCurrentUser(ANN as any));
		store.dispatch(setGroups({ [SALES.id]: SALES } as any));
		store.dispatch(setChats({}));
		jest.mocked(fetchChats).mockResolvedValue({ count: 0, results: [] } as any);
	});

	const renderSidebar = async () => {
		render(
			<Provider store={store}>
				<TestProviders>
					<Sidebar
						isLoaded
						displayNotification={jest.fn()}
						contactProvidersData={{}}
						isChatOnly={false}
						setChatTagsListVisible={jest.fn()}
					/>
				</TestProviders>
			</Provider>
		);
		await waitFor(() => expect(fetchChats).toHaveBeenCalled());
	};

	it('tries again when the chats do not load at startup', async () => {
		store.dispatch(setState({ loadingProgress: 70 }));
		jest.spyOn(console, 'error').mockImplementation(() => undefined);
		jest
			.mocked(fetchChats)
			.mockRejectedValueOnce({ response: { status: 502 } })
			.mockResolvedValue({ count: 1, results: [buildChat('1', 'Ada')] } as any);
		await renderSidebar();
		expect(store.getState().UI.loadingProgress).toBe(70);

		expect(
			await screen.findByText('Ada', {}, { timeout: 7000 })
		).toBeInTheDocument();
		expect(store.getState().UI.loadingProgress).toBe(100);
	}, 10000);

	it('asks the API for waiting chats only while the chip is on', async () => {
		await renderSidebar();
		expect(jest.mocked(fetchChats).mock.calls[0][0].waiting).toBeUndefined();
		const chip = screen.getByRole('button', { name: 'Waiting' });
		expect(chip).toHaveAttribute('aria-pressed', 'false');

		await user.click(chip);

		expect(chip).toHaveAttribute('aria-pressed', 'true');
		await waitFor(() =>
			expect(fetchChats).toHaveBeenLastCalledWith(
				expect.objectContaining({ waiting: true }),
				{},
				expect.anything()
			)
		);
	});

	it('drops a chat from the list once it is assigned', async () => {
		const waiting = buildChat('1', 'Waiting customer');
		jest
			.mocked(fetchChats)
			.mockResolvedValue({ count: 1, results: [waiting] } as any);
		await renderSidebar();
		await user.click(screen.getByRole('button', { name: 'Waiting' }));
		expect(await screen.findByText('Waiting customer')).toBeInTheDocument();

		act(() => {
			store.dispatch(
				setChats({ chat_1: { ...waiting, assigned_to_user: ANN } } as any)
			);
		});

		expect(screen.queryByText('Waiting customer')).toBeNull();
	});

	// Used to be the other way round: chats of the chosen group were dropped
	it('adds a chat of the chosen group that arrives later', async () => {
		storeUserPreference(ANN.id, {
			filters: { filterAssignedGroupId: SALES.id },
		});
		await renderSidebar();
		await waitFor(() =>
			expect(fetchChats).toHaveBeenLastCalledWith(
				expect.objectContaining({ assigned_group: SALES.id }),
				{},
				expect.anything()
			)
		);
		jest
			.mocked(fetchChat)
			.mockResolvedValue(
				buildChat('2', 'Sales customer', { assigned_group: SALES }) as any
			);

		act(() => {
			PubSub.publish(EVENT_TOPIC_WHATSAPP_GROUP_UPDATE, { wa_id: '2' });
		});

		expect(await screen.findByText('Sales customer')).toBeInTheDocument();
	});

	// The API no longer counts the chats that have left the filter: an offset
	// with them would skip as many that have not been loaded yet
	it('loads more from the number of chats it shows', async () => {
		storeUserPreference(ANN.id, { filters: { filterAssignedToMe: true } });
		const first = buildChat('1', 'Ada', { assigned_to_user: ANN });
		const second = buildChat('2', 'Bea', { assigned_to_user: ANN });
		jest
			.mocked(fetchChats)
			.mockResolvedValue({ count: 30, results: [first, second] } as any);
		await renderSidebar();
		await screen.findByText('Ada');

		act(() => {
			store.dispatch(
				setChats({
					chat_1: { ...first, assigned_to_user: null },
					chat_2: second,
				} as any)
			);
		});
		expect(screen.queryByText('Ada')).toBeNull();

		const list = screen.getByText('Bea').parentElement as HTMLElement;
		// jsdom has no layout
		Object.defineProperty(list, 'scrollHeight', { value: 1000 });
		Object.defineProperty(list, 'clientHeight', { value: 500 });
		fireEvent.scroll(list);

		await waitFor(() =>
			expect(fetchChats).toHaveBeenLastCalledWith(
				expect.objectContaining({ offset: 1 }),
				{},
				expect.anything()
			)
		);
	});

	// The API returns the chats of all the user's groups, whichever is chosen:
	// the offset has to count those that are loaded but not shown
	it('counts the chats of other own groups when loading more of a group', async () => {
		store.dispatch(setCurrentUser({ ...ANN, groups: [SALES, SUPPORT] } as any));
		storeUserPreference(ANN.id, {
			filters: { filterAssignedGroupId: SALES.id },
		});
		const sales = buildChat('1', 'Ada', { assigned_group: SALES });
		const support = buildChat('2', 'Bea', { assigned_group: SUPPORT });
		const mine = buildChat('3', 'Cleo', { assigned_to_user: ANN });
		const moved = buildChat('4', 'Dan', { assigned_group: SALES });
		jest.mocked(fetchChats).mockResolvedValue({
			count: 30,
			results: [sales, support, mine, moved],
		} as any);
		await renderSidebar();
		await screen.findByText('Dan');

		// To a group of others, so the API no longer returns it
		act(() => {
			store.dispatch(
				setChats({
					chat_1: sales,
					chat_2: support,
					chat_3: mine,
					chat_4: { ...moved, assigned_group: LEGAL },
				} as any)
			);
		});
		expect(screen.queryByText('Bea')).toBeNull();
		expect(screen.queryByText('Dan')).toBeNull();

		const list = screen.getByText('Ada').parentElement as HTMLElement;
		// jsdom has no layout
		Object.defineProperty(list, 'scrollHeight', { value: 1000 });
		Object.defineProperty(list, 'clientHeight', { value: 500 });
		fireEvent.scroll(list);

		await waitFor(() =>
			expect(fetchChats).toHaveBeenLastCalledWith(
				expect.objectContaining({ offset: 3 }),
				{},
				expect.anything()
			)
		);
	});

	describe('a chat that an assignment event adds', () => {
		const unassigned = { assigned_to_user_was_cleared: true };
		const assignedToSales = { assigned_group_set: SALES };

		const receive = (assignmentEvent: object) =>
			PubSub.publish(EVENT_TOPIC_CHAT_ASSIGNMENT, {
				message: { customer_wa_id: '9', assignment_event: assignmentEvent },
			});

		beforeEach(() => {
			jest
				.mocked(fetchChat)
				.mockResolvedValue(
					buildChat('9', 'Nina', { assigned_group: SALES }) as any
				);
		});

		it.each([
			['all', unassigned],
			['group', assignedToSales],
		])(
			'is not added to search results (can_read_chats: %s)',
			async (canReadChats, assignmentEvent) => {
				store.dispatch(
					setCurrentUser({
						...ANN,
						permissions: { can_read_chats: canReadChats },
					} as any)
				);
				await renderSidebar();
				await user.click(screen.getByRole('button', { name: 'Waiting' }));
				const search = screen.getAllByRole('textbox')[0];
				await user.type(search, 'zzz');

				receive(assignmentEvent);
				// Longer than the 2 s after which missing chats are loaded
				await new Promise((resolve) => setTimeout(resolve, 2500));
				expect(fetchChat).not.toHaveBeenCalled();

				// The same event without a search
				await user.clear(search);
				receive(assignmentEvent);
				expect(
					await screen.findByText('Nina', {}, { timeout: 3500 })
				).toBeInTheDocument();
			},
			15000
		);
	});
});
