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
import { setNewMessages } from '@src/store/reducers/newMessagesReducer';
import { setGroups } from '@src/store/reducers/groupsReducer';
import { fetchChat, fetchChats } from '@src/api/chatsApi';
import {
	initStorageType,
	storeUserPreference,
} from '@src/helpers/StorageHelper';
import {
	EVENT_TOPIC_CHAT_ASSIGNMENT,
	EVENT_TOPIC_FORCE_REFRESH_CHAT_LIST,
	EVENT_TOPIC_NEW_CHAT_MESSAGES,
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

	it('keeps the filters when it is refreshed', async () => {
		await renderSidebar();
		await user.click(screen.getByRole('button', { name: 'Waiting' }));
		await waitFor(() =>
			expect(jest.mocked(fetchChats).mock.lastCall?.[0].waiting).toBe(true)
		);
		jest.mocked(fetchChats).mockClear();

		act(() => {
			PubSub.publishSync(EVENT_TOPIC_FORCE_REFRESH_CHAT_LIST, true);
		});

		await waitFor(() => expect(fetchChats).toHaveBeenCalledTimes(1));
		expect(jest.mocked(fetchChats).mock.lastCall?.[0].waiting).toBe(true);
	});

	it('keeps the chats loaded by scrolling when it is refreshed', async () => {
		await renderSidebar();
		const chats = Array.from({ length: 70 }, (_, index) =>
			buildChat(String(index), 'Chat ' + index)
		);
		act(() => {
			store.dispatch(
				setChats(
					Object.fromEntries(
						chats.map((chat) => ['chat_' + chat.wa_id, chat])
					) as any
				)
			);
		});
		jest.mocked(fetchChats).mockClear();

		act(() => {
			PubSub.publishSync(EVENT_TOPIC_FORCE_REFRESH_CHAT_LIST, true);
		});

		await waitFor(() => expect(fetchChats).toHaveBeenCalledTimes(1));
		expect(jest.mocked(fetchChats).mock.lastCall?.[0].limit).toBe(70);
	});

	const buildMessage = (waId: string, id: string) => ({
		id,
		customer_wa_id: waId,
		from_us: false,
		waba_payload: { id, type: 'text', timestamp: '5', text: { body: id } },
	});

	it('keeps what changed in the list while a chat was loading', async () => {
		const ada = buildChat('1', 'Ada');
		jest
			.mocked(fetchChats)
			.mockResolvedValue({ count: 1, results: [ada] } as any);
		await renderSidebar();
		await screen.findByText('Ada');
		// Two chats load at the same time, and the list changes meanwhile
		const answers: { [waId: string]: (chat: any) => void } = {};
		jest.mocked(fetchChat).mockImplementation(
			(waId) =>
				new Promise((resolve) => {
					answers[waId] = resolve;
				})
		);
		act(() => {
			PubSub.publishSync(EVENT_TOPIC_WHATSAPP_GROUP_UPDATE, { wa_id: '2' });
			PubSub.publishSync(EVENT_TOPIC_WHATSAPP_GROUP_UPDATE, { wa_id: '3' });
			PubSub.publishSync(EVENT_TOPIC_NEW_CHAT_MESSAGES, {
				m1: buildMessage('1', 'm1'),
			});
		});
		await act(async () => {
			answers['2'](buildChat('2', 'Bea'));
			answers['3'](buildChat('3', 'Cleo'));
		});

		expect(screen.getByText('Bea')).toBeInTheDocument();
		expect(screen.getByText('Cleo')).toBeInTheDocument();
		expect(store.getState().chats.value.chat_1.last_message?.id).toBe('m1');
	});

	it('keeps a new chat whose message arrives while the list is refreshed', async () => {
		store.dispatch(setNewMessages({}));
		await renderSidebar();
		let answer: (data: any) => void = () => undefined;
		jest.mocked(fetchChats).mockImplementation(
			() =>
				new Promise((resolve) => {
					answer = resolve;
				})
		);
		jest
			.mocked(fetchChat)
			.mockImplementation(
				async (waId) => buildChat(waId, waId === '1' ? 'Ada' : 'Bea') as any
			);

		act(() => {
			PubSub.publishSync(EVENT_TOPIC_FORCE_REFRESH_CHAT_LIST, true);
			PubSub.publishSync(EVENT_TOPIC_NEW_CHAT_MESSAGES, {
				m1: buildMessage('1', 'm1'),
				m2: buildMessage('2', 'm2'),
			});
		});
		// From before the messages
		await act(async () => {
			answer({ count: 1, results: [buildChat('1', 'Ada')] });
		});

		expect(await screen.findByText('Bea')).toBeInTheDocument();
		expect(store.getState().newMessages.value['1'].newMessages).toBe(1);
	});

	it('keeps a message that arrives while its chat is refreshed', async () => {
		const receive = (id: string) =>
			act(() => {
				PubSub.publishSync(EVENT_TOPIC_NEW_CHAT_MESSAGES, {
					[id]: buildMessage('1', id),
				});
			});
		const ada = buildChat('1', 'Ada', {
			last_message: buildMessage('1', 'm0'),
		});
		jest
			.mocked(fetchChats)
			.mockResolvedValue({ count: 1, results: [ada] } as any);
		await renderSidebar();
		await screen.findByText('Ada');

		let answerList: (data: any) => void = () => undefined;
		let answerChat: (data: any) => void = () => undefined;
		jest
			.mocked(fetchChats)
			.mockImplementation(
				() => new Promise((resolve) => (answerList = resolve))
			);
		jest
			.mocked(fetchChat)
			.mockImplementation(
				() => new Promise((resolve) => (answerChat = resolve))
			);
		const chat = () => store.getState().chats.value.chat_1;

		act(() => {
			PubSub.publishSync(EVENT_TOPIC_FORCE_REFRESH_CHAT_LIST, true);
		});
		receive('m1');
		await act(async () => answerList({ count: 1, results: [ada] }));
		expect(chat().last_message?.id).toBe('m1');
		expect(chat().contact.last_message_timestamp).toBe(5);

		// The chat itself is loaded too, as it has changed
		receive('m2');
		await act(async () =>
			answerChat({ ...ada, last_message: buildMessage('1', 'm1') })
		);
		expect(chat().last_message?.id).toBe('m2');
		expect(chat().contact.last_message_timestamp).toBe(5);
	});

	it('counts every new message of one event', async () => {
		store.dispatch(setNewMessages({}));
		await renderSidebar();

		act(() => {
			PubSub.publishSync(EVENT_TOPIC_NEW_CHAT_MESSAGES, {
				m1: buildMessage('1', 'm1'),
				m2: buildMessage('1', 'm2'),
				m3: buildMessage('2', 'm3'),
			});
		});

		const counts = store.getState().newMessages.value;
		expect(counts['1'].newMessages).toBe(2);
		expect(counts['2'].newMessages).toBe(1);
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
