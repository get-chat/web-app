import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { Provider } from 'react-redux';
import PubSub from 'pubsub-js';
import {
	MemoryRouter,
	NavigateFunction,
	Route,
	Routes,
	useNavigate,
} from 'react-router-dom';
import ChatView from '@src/components/Main/Chat/ChatView/ChatView';
import { TooltipProvider } from '@src/components/ui/tooltip';
import ChosenFileClass from '@src/ChosenFileClass';
import {
	EVENT_TOPIC_CHAT_MESSAGE_STATUS_CHANGE,
	EVENT_TOPIC_NEW_CHAT_MESSAGES,
} from '@src/Constants';
import api from '@src/api/axiosInstance';
import { fetchChat } from '@src/api/chatsApi';
import { fetchMBAStatus } from '@src/api/mbaApi';
import { clearMBAStatusCache } from '@src/hooks/useMBAStatus';
import rootReducer from '@src/store/reducers';
import { retryFailedPendingMessages } from '@src/store/reducers/pendingMessagesReducer';
import { initStorageType } from '@src/helpers/StorageHelper';

/**
 * Retrying a message whose first send may have reached the server (GC-117):
 * the queue, the store and the requests are real, only the server is not.
 */

// The real ones, not the mocks kept in src/__mocks__
jest.mock('pubsub-js', () => jest.requireActual('pubsub-js'));
jest.mock('@src/helpers/StorageHelper', () =>
	jest.requireActual('@src/helpers/StorageHelper')
);
jest.mock('@src/store/hooks', () => jest.requireActual('@src/store/hooks'));
jest.mock('@src/api/messagesApi', () =>
	jest.requireActual('@src/api/messagesApi')
);
jest.mock('@src/api/chatsApi', () => ({
	fetchChat: jest.fn((waId: string) =>
		Promise.resolve({ wa_id: waId, tags: [] })
	),
	fetchChatHandoverEvents: jest.fn(() => Promise.resolve({ results: [] })),
	handoverChat: jest.fn(),
}));
jest.mock('@src/api/chatNotesApi', () => ({
	createChatNote: jest.fn(),
	fetchAllChatNotes: jest.fn(() => Promise.resolve([])),
	readMention: jest.fn(() => Promise.resolve()),
}));
jest.mock('@src/api/mbaApi', () => ({
	fetchMBAStatus: jest.fn(() => Promise.resolve({ live: false, state: 'off' })),
}));
jest.mock('@src/api/personsApi', () => ({
	retrievePerson: jest.fn((waId: string) =>
		Promise.resolve({ wa_id: waId, waba_payload: { wa_id: waId } })
	),
}));
jest.mock('@src/api/chatTaggingApi', () => ({
	fetchChatTaggingEvents: jest.fn(() => Promise.resolve({ results: [] })),
}));
jest.mock('@src/api/chatAssignmentApi', () => ({
	fetchChatAssignmentEvents: jest.fn(() => Promise.resolve({ results: [] })),
}));

// The composer's props, to type and send through
let mockFooter: any;
jest.mock('@src/components/ChatFooter', () => (props: any) => {
	mockFooter = props;
	return null;
});
jest.mock('@src/components/ChatHeader', () => () => null);
jest.mock('@src/components/ChatBodySkeleton', () => () => null);
jest.mock('@src/components/TemplateListWithControls', () => () => null);
jest.mock('@src/components/SendTemplateDialog', () => () => null);
jest.mock('@src/components/SendInteractiveMessageDialog', () => () => null);
jest.mock('@src/components/InteractiveMessageList', () => () => null);
jest.mock('@src/components/SavedResponseList', () => () => null);
jest.mock('@src/components/QuickReactionsMenu', () => () => null);
jest.mock('@src/components/ReactionsEmojiPicker', () => () => null);
jest.mock('@src/components/ReactionDetails', () => () => null);
jest.mock('@src/components/Main/Chat/PreviewSendMedia', () => () => null);
jest.mock(
	'@src/components/Main/Chat/ChatMessage/ChatMessageOptionsMenu',
	() => () => null
);
// The Retry of a message that failed after the server took it
let mockRetryMessage: any;
jest.mock(
	'@src/components/Main/Chat/ChatMessage/ChatMessage',
	() =>
		({ data, retryMessage }: any) => {
			mockRetryMessage = retryMessage;
			return (
				<div data-testid="timeline" data-message={JSON.stringify(data)}>
					{data.id}
				</div>
			);
		}
);
jest.mock('@src/components/ScrollToBottomButton', () => () => null);

const A = '905383192532';
const B = '491511234567';

// The server: its answers to sends, in order (then it takes them), what was
// sent to it, and the messages of each chat
type Failure = 'no answer' | number;
let failures: Failure[];
let sends: { key: unknown; body: any }[];
let stored: { [waId: string]: any[] };
let uploads: number;
// Holds back the messages of A until it resolves
let messagesOfA: Promise<void> | undefined;
let isStoredMessageUnavailable: boolean;

const server = async (config: InternalAxiosRequestConfig) => {
	const answer = (status: number, data: unknown) => ({
		data,
		status,
		statusText: '',
		headers: {},
		config,
	});

	if (config.url === '/media/') {
		uploads++;
		return answer(201, { id: 'media', file: `https://media/${uploads}` });
	}
	if (config.url === '/messages/stored/') {
		if (isStoredMessageUnavailable || !stored[A][0]) {
			throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config);
		}
		return answer(200, stored[A][0]);
	}
	if (config.url !== '/messages/') {
		throw new Error('Unexpected request: ' + config.url);
	}
	if (config.method === 'get') {
		const results = stored[config.params.wa_id] ?? [];
		if (config.params.wa_id === A) await messagesOfA;
		return answer(200, { count: results.length, next: null, results });
	}

	const key = config.headers.get('Idempotency-Key');
	const body = JSON.parse(config.data);
	sends.push({ key, body });

	const failure = failures.shift();
	if (failure === 'no answer') {
		throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config);
	}
	if (failure) {
		throw new AxiosError(
			'Refused',
			AxiosError.ERR_BAD_RESPONSE,
			config,
			undefined,
			answer(failure, { reason: 'Message gateway is unavailable.' }) as any
		);
	}
	return answer(202, { id: 'stored', reason: '' });
};

let store: any;
let navigate: NavigateFunction;
const Navigator = () => {
	navigate = useNavigate();
	return null;
};

// Requests answer at once; ChatView's own timers take up to 100 ms
const settle = () =>
	act(async () => {
		await jest.advanceTimersByTimeAsync(200);
	});

const open = async (waId: string) => {
	render(
		<Provider store={store}>
			<TooltipProvider>
				<MemoryRouter initialEntries={['/main/chat/' + waId]}>
					<Navigator />
					<Routes>
						<Route
							path="/main/chat/:waId"
							element={
								<ChatView
									createSavedResponse={jest.fn()}
									contactProvidersData={{}}
									retrieveContactData={jest.fn()}
									displayNotification={jest.fn()}
									isChatOnly={false}
									setChatTagsVisible={jest.fn()}
									searchMessagesByKeyword={jest.fn()}
									setMessageWithStatuses={jest.fn()}
								/>
							}
						/>
					</Routes>
				</MemoryRouter>
			</TooltipProvider>
		</Provider>
	);
	await settle();
};

const goTo = async (waId: string) => {
	act(() => navigate('/main/chat/' + waId));
	await settle();
};

const sendText = async (text: string) => {
	act(() => mockFooter.setInput(text));
	act(() => {
		mockFooter.sendMessage(true, { preventDefault: jest.fn() });
	});
	await settle();
};

const sendPhoto = async () => {
	const photo = new File(['x'], 'photo.png', { type: 'image/png' });
	act(() => {
		mockFooter.sendHandledChosenFiles({ 0: new ChosenFileClass('0', photo) });
	});
	await settle();
};

// "Retry failed messages" in the sidebar
const retry = async () => {
	act(() => {
		store.dispatch(retryFailedPendingMessages());
	});
	await settle();
};

const queue = () => store.getState().pendingMessages.value;
const timeline = () =>
	screen.queryAllByTestId('timeline').map((element) => element.textContent);

const shown = () =>
	screen
		.queryAllByTestId('timeline')
		.map((element) => JSON.parse(element.dataset.message ?? ''));

const SENT_AT = 1790000000;

// The first send's message, as the server has it once WhatsApp took it
const sentMessage = {
	id: 'stored',
	waba_payload: {
		id: 'wamid.1',
		type: 'text',
		timestamp: String(SENT_AT),
		text: { body: 'Hello' },
	},
	waba_statuses: { sent: SENT_AT + 1 },
	from_us: true,
	received: true,
	customer_wa_id: A,
	tags: [],
	chat_tags: [],
	is_failed: false,
};

// ... and when WhatsApp refused it: it never got an id of WhatsApp's
const refusedMessage = {
	...sentMessage,
	waba_payload: {
		type: 'text',
		timestamp: String(SENT_AT),
		text: { body: 'Hello' },
		errors: [{ code: 131026, title: 'Message undeliverable' }],
	},
	waba_statuses: {},
};

const deliver = (key: string) =>
	act(() => {
		PubSub.publishSync(EVENT_TOPIC_CHAT_MESSAGE_STATUS_CHANGE, {
			[key]: {
				id: key,
				getchat_id: 'stored',
				recipient_id: A,
				status: 'delivered',
				timestamp: String(SENT_AT + 5),
			},
		});
	});

describe('Retrying a message', () => {
	const adapter = api.defaults.adapter;

	beforeEach(() => {
		jest.useFakeTimers();
		localStorage.clear();
		initStorageType();
		jest.spyOn(console, 'log').mockImplementation(() => undefined);
		jest.spyOn(console, 'warn').mockImplementation(() => undefined);
		jest.spyOn(console, 'error').mockImplementation(() => undefined);
		Element.prototype.scroll = jest.fn() as any;
		window.displayCustomError = jest.fn();
		window.displayError = jest.fn();
		api.defaults.adapter = server;
		store = configureStore({
			reducer: rootReducer,
			middleware: (getDefaultMiddleware) =>
				getDefaultMiddleware({ serializableCheck: false }),
		});
		failures = [];
		sends = [];
		uploads = 0;
		stored = { [A]: [] };
		messagesOfA = undefined;
		isStoredMessageUnavailable = false;
	});

	afterEach(() => {
		api.defaults.adapter = adapter;
		jest.restoreAllMocks();
		jest.useRealTimers();
	});

	it.each<[string, Failure]>([
		['the connection dropped', 'no answer'],
		['the gateway timed out', 503],
		['a proxy timed out', 504],
	])('sends the same key again after %s', async (_, failure) => {
		failures = [failure, failure];
		await open(A);
		await sendText('Hello');
		expect(queue()).toMatchObject([{ isFailed: true }]);

		// However often it fails
		await retry();
		await retry();

		expect(sends).toHaveLength(3);
		expect(sends[0].key).toEqual(expect.stringMatching(/.+/));
		expect(sends[1]).toEqual(sends[0]);
		expect(sends[2]).toEqual(sends[0]);
		expect(queue()).toEqual([]);
		expect(timeline()).toEqual(['stored']);
	});

	it('sends different keys with different messages, also of the same text', async () => {
		await open(A);
		await sendText('Hello');
		await sendText('Hello');

		expect(sends.map(({ body }) => body.text.body)).toEqual(['Hello', 'Hello']);
		expect(sends[0].key).toBeTruthy();
		expect(sends[1].key).toBeTruthy();
		expect(sends[1].key).not.toBe(sends[0].key);
	});

	it('sends the same key with a file uploaded again', async () => {
		failures = ['no answer'];
		await open(A);
		await sendPhoto();
		await retry();

		expect(sends.map(({ body }) => body.image.link)).toEqual([
			'https://media/1',
			'https://media/2',
		]);
		expect(sends[0].key).toBeTruthy();
		expect(sends[1].key).toBe(sends[0].key);
		expect(queue()).toEqual([]);
	});

	it('shows a message once when the chat already has it from the first send', async () => {
		failures = ['no answer'];
		await open(A);
		await sendText('Hello');

		// The server had taken it: the chat has it when it is opened again,
		// under the id WhatsApp gave it since
		stored[A] = [sentMessage];
		await goTo(B);
		await goTo(A);
		expect(timeline()).toEqual(['stored']);

		await retry();

		expect(sends).toHaveLength(2);
		expect(queue()).toEqual([]);
		expect(timeline()).toEqual(['stored']);
	});

	it.each([
		['sent', sentMessage],
		['refused by WhatsApp', refusedMessage],
	])(
		'shows a message %s once when it is retried while the chat loads',
		async (_, message) => {
			failures = ['no answer'];
			await open(A);
			await sendText('Hello');
			await goTo(B);

			stored[A] = [message];
			// Only the loaded page can tell
			isStoredMessageUnavailable = true;
			let answerMessages = () => {};
			messagesOfA = new Promise((resolve) => (answerMessages = resolve));
			await goTo(A);
			await retry();
			expect(sends).toHaveLength(2);
			answerMessages();
			await settle();

			expect(shown()).toEqual([
				{ ...message, is_failed: message === refusedMessage },
			]);
		}
	);

	it('shows what became of a message the chat was not told of', async () => {
		failures = [503];
		await open(A);
		await sendText('Hello');
		stored[A] = [sentMessage];
		await retry();

		expect(shown()).toEqual([sentMessage]);
		expect(queue()).toEqual([]);

		// The next status finds it
		deliver('wamid.1');
		expect(shown()).toMatchObject([
			{ waba_statuses: { sent: SENT_AT + 1, delivered: SENT_AT + 5 } },
		]);
	});

	it('shows that WhatsApp refused a message before it was retried', async () => {
		failures = [503];
		await open(A);
		await sendText('Hello');
		stored[A] = [refusedMessage];
		await retry();

		expect(shown()).toEqual([{ ...refusedMessage, is_failed: true }]);
	});

	it('leaves a message the chat was told of as it is', async () => {
		failures = [503];
		await open(A);
		await sendText('Hello');
		act(() => {
			PubSub.publishSync(EVENT_TOPIC_NEW_CHAT_MESSAGES, {
				'wamid.1': sentMessage,
			});
		});
		deliver('wamid.1');
		// Read before the delivery
		stored[A] = [sentMessage];
		await retry();

		expect(shown()).toMatchObject([
			{ waba_statuses: { sent: SENT_AT + 1, delivered: SENT_AT + 5 } },
		]);
	});

	it('shows the message as queued when it cannot be loaded', async () => {
		failures = [503];
		isStoredMessageUnavailable = true;
		await open(A);
		await sendText('Hello');
		await retry();

		expect(shown()).toMatchObject([
			{ id: 'stored', waba_payload: { text: { body: 'Hello' } } },
		]);
		expect(queue()).toEqual([]);
		expect(window.displayError).not.toHaveBeenCalled();
		expect(window.displayCustomError).not.toHaveBeenCalled();
	});

	it('sends the content of a failed message again and keeps what is being written', async () => {
		stored[A] = [refusedMessage];
		await open(A);
		act(() => mockFooter.setInput('Half a reply'));

		act(() => mockRetryMessage(shown()[0]));
		await settle();

		expect(sends).toHaveLength(1);
		expect(sends[0].body).toMatchObject({
			wa_id: A,
			type: 'text',
			text: { body: 'Hello' },
		});
		// None of the refused message's own fields
		expect(sends[0].body).not.toHaveProperty('errors');
		expect(sends[0].body).not.toHaveProperty('timestamp');
		expect(mockFooter.input).toBe('Half a reply');
	});

	it('sends a failed message again only once', async () => {
		stored[A] = [refusedMessage];
		await open(A);
		const [failedMessage] = shown();
		const retryMessage = mockRetryMessage;

		act(() => {
			retryMessage(failedMessage);
			retryMessage(failedMessage);
		});
		// Its button is gone
		expect(mockRetryMessage).toBeUndefined();
		await settle();
		act(() => retryMessage(failedMessage));
		await settle();

		expect(sends).toHaveLength(1);
	});

	it('offers a failed message again when the server refuses it', async () => {
		stored[A] = [refusedMessage];
		failures = [400];
		await open(A);
		act(() => mockRetryMessage(shown()[0]));
		await settle();
		expect(sends).toHaveLength(1);

		act(() => mockRetryMessage(shown()[0]));
		await settle();
		expect(sends).toHaveLength(2);
	});

	it('offers a failed message again when the take-over is cancelled', async () => {
		(fetchMBAStatus as jest.Mock).mockResolvedValueOnce({ live: true });
		clearMBAStatusCache();
		(fetchChat as jest.Mock).mockResolvedValueOnce({
			wa_id: A,
			tags: [],
			thread_controller: 'mba',
		});
		stored[A] = [refusedMessage];
		await open(A);

		act(() => mockRetryMessage(shown()[0]));
		act(() => screen.getByText('Cancel').click());
		await settle();
		expect(sends).toHaveLength(0);

		act(() => mockRetryMessage(shown()[0]));
		act(() => screen.getByTestId('take-over-confirm').click());
		await settle();
		expect(sends).toHaveLength(1);
		clearMBAStatusCache();
	});

	it('sends a failed photo again', async () => {
		const image = { link: 'https://media/1', caption: 'Our shop' };
		stored[A] = [
			{
				...refusedMessage,
				waba_payload: { ...refusedMessage.waba_payload, type: 'image', image },
			},
		];
		await open(A);

		act(() => mockRetryMessage(shown()[0]));
		await settle();

		expect(sends.map(({ body }) => body)).toEqual([
			{ wa_id: A, type: 'image', image },
		]);
		expect(queue()).toEqual([]);
	});

	it('sends the same key when a failed photo gets no answer again', async () => {
		const image = { link: 'https://media/1' };
		stored[A] = [
			{
				...refusedMessage,
				waba_payload: { ...refusedMessage.waba_payload, type: 'image', image },
			},
		];
		failures = ['no answer'];
		await open(A);

		act(() => mockRetryMessage(shown()[0]));
		await settle();
		expect(queue()).toMatchObject([{ isFailed: true }]);
		await retry();

		expect(sends).toHaveLength(2);
		expect(sends[0].key).toEqual(expect.stringMatching(/.+/));
		expect(sends[1]).toEqual(sends[0]);
		expect(queue()).toEqual([]);
	});

	it('tells why a template was refused when it is sent again', async () => {
		stored[A] = [
			{
				...refusedMessage,
				waba_payload: {
					...refusedMessage.waba_payload,
					type: 'template',
					template: { name: 'offer', language: { code: 'en' } },
				},
			},
		];
		failures = [400];
		await open(A);

		act(() => mockRetryMessage(shown()[0]));
		await settle();

		expect(sends).toHaveLength(1);
		expect(window.displayError).toHaveBeenCalledTimes(1);
	});
});
