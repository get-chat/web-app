import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import PubSub from 'pubsub-js';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ChatView from '@src/components/Main/Chat/ChatView/ChatView';
import { TooltipProvider } from '@src/components/ui/tooltip';
import {
	EVENT_TOPIC_CATCH_UP_CHAT,
	EVENT_TOPIC_FORCE_REFRESH_CHAT,
	EVENT_TOPIC_GO_TO_MSG_ID,
	EVENT_TOPIC_NEW_CHAT_MESSAGES,
} from '@src/Constants';
import rootReducer from '@src/store/reducers';
import { setState } from '@src/store/reducers/UIReducer';
import { initStorageType } from '@src/helpers/StorageHelper';
import { fetchMessages, markAsReceived } from '@src/api/messagesApi';
import { fetchChatAssignmentEvents } from '@src/api/chatAssignmentApi';
import { retrievePerson } from '@src/api/personsApi';

/**
 * The open chat shows every message, and marks them as received (which sends
 * the customer a read receipt) only while somebody is looking.
 */

// The real ones, not the mocks kept in src/__mocks__
jest.mock('pubsub-js', () => jest.requireActual('pubsub-js'));
jest.mock('@src/helpers/StorageHelper', () =>
	jest.requireActual('@src/helpers/StorageHelper')
);
jest.mock('@src/store/hooks', () => jest.requireActual('@src/store/hooks'));
jest.mock('@src/api/messagesApi', () => ({
	fetchMessages: jest.fn(),
	markAsReceived: jest.fn(() => Promise.resolve()),
}));
jest.mock('@src/api/chatsApi', () => ({
	fetchChat: jest.fn((waId: string) =>
		Promise.resolve({ wa_id: waId, tags: [] })
	),
	fetchChatHandoverEvents: jest.fn(() => Promise.resolve({ results: [] })),
}));
jest.mock('@src/api/chatNotesApi', () => ({
	fetchAllChatNotes: jest.fn(() => Promise.resolve([])),
	readMention: jest.fn(() => Promise.resolve()),
}));
jest.mock('@src/api/mbaApi', () => ({
	fetchMBAStatus: () => Promise.resolve({ live: false, state: 'off' }),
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

jest.mock('@src/components/ChatFooter', () => () => null);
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
jest.mock(
	'@src/components/Main/Chat/ChatMessage/ChatMessage',
	() =>
		({ data }: any) =>
			<div data-testid="timeline">{data.id}</div>
);
jest.mock('@src/components/ScrollToBottomButton', () => ({ onClick }: any) => (
	<button data-testid="scroll-button" onClick={onClick} />
));

const A = '905383192532';
const START = 1790000000;

const message = (index: number, fields = {}) => ({
	id: String(index),
	waba_payload: {
		id: 'wamid.' + index,
		type: 'text',
		timestamp: String(START + index),
		text: { body: 'Message ' + index },
	},
	waba_statuses: {},
	from_us: false,
	received: false,
	customer_wa_id: A,
	tags: [],
	chat_tags: [],
	is_failed: false,
	...fields,
});

// The messages the server has, oldest first
let stored: any[];
let store: any;

// Requests answer at once; ChatView's own timers take up to 100 ms
const settle = () =>
	act(async () => {
		await jest.advanceTimersByTimeAsync(300);
	});

const open = async () => {
	render(
		<Provider store={store}>
			<TooltipProvider>
				<MemoryRouter initialEntries={['/main/chat/' + A]}>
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

const publish = async (topic: string, data: unknown) => {
	act(() => {
		PubSub.publishSync(topic, data);
	});
	await settle();
};

const receive = (received: any) => {
	stored.push(received);
	return publish(EVENT_TOPIC_NEW_CHAT_MESSAGES, {
		[received.waba_payload.id]: received,
	});
};

const setBlurred = async (isBlurred: boolean) => {
	act(() => {
		store.dispatch(setState({ isBlurred }));
	});
	await settle();
};

const shown = () =>
	screen.queryAllByTestId('timeline').map((element) => element.textContent);

const range = (from: number, to: number) =>
	Array.from({ length: to - from + 1 }, (_, index) => String(from + index));

describe('Messages of the open chat', () => {
	beforeEach(() => {
		jest.useFakeTimers();
		localStorage.clear();
		initStorageType();
		jest.spyOn(console, 'log').mockImplementation(() => undefined);
		jest.spyOn(console, 'warn').mockImplementation(() => undefined);
		Element.prototype.scroll = jest.fn() as any;
		window.displayCustomError = jest.fn();
		window.displayError = jest.fn();
		store = configureStore({
			reducer: rootReducer,
			middleware: (getDefaultMiddleware) =>
				getDefaultMiddleware({ serializableCheck: false }),
		});
		stored = [];
		jest.mocked(markAsReceived).mockClear();
		jest
			.mocked(fetchChatAssignmentEvents)
			.mockResolvedValue({ results: [] } as any);
		// Newest first, as the server answers
		jest.mocked(fetchMessages).mockImplementation(async (params) => {
			const matching = stored
				.filter(({ waba_payload: { timestamp } }) => {
					const time = Number(timestamp);
					return (
						(!params.since_time || time > params.since_time) &&
						(!params.before_time || time < params.before_time)
					);
				})
				.reverse();
			const offset = params.offset ?? 0;
			const results = matching.slice(offset, offset + (params.limit ?? 30));
			return {
				count: matching.length,
				next: offset + results.length < matching.length ? 'next' : null,
				results,
			} as any;
		});
	});

	afterEach(() => {
		jest.restoreAllMocks();
		jest.useRealTimers();
	});

	it('loads what was missed while the websocket was closed', async () => {
		stored = [message(1), message(2)];
		await open();
		expect(shown()).toEqual(['1', '2']);

		stored.push(message(3), message(4, { from_us: true }));
		await publish(EVENT_TOPIC_CATCH_UP_CHAT, true);
		expect(shown()).toEqual(['1', '2', '3', '4']);

		// Still the live chat
		await receive(message(5));
		expect(shown()).toEqual(['1', '2', '3', '4', '5']);
	});

	it('keeps the order of messages sent in the same second', async () => {
		const atOnce = (index: number) => {
			const sent = message(index);
			sent.waba_payload.timestamp = String(START + 10);
			return sent;
		};
		await open();
		await receive(atOnce(1));
		await receive(atOnce(2));
		stored.push(atOnce(3));
		await publish(EVENT_TOPIC_CATCH_UP_CHAT, true);
		expect(shown()).toEqual(['1', '2', '3']);
	});

	it('keeps a message that arrives while the missed ones load', async () => {
		stored = range(1, 30).map((index) => message(Number(index)));
		await open();
		stored.push(message(31));
		const answer = jest.mocked(fetchMessages).getMockImplementation()!;
		// The server answers before the message, but it comes after it
		jest.mocked(fetchMessages).mockImplementationOnce(async (...args) => {
			const missed = await answer(...args);
			await new Promise((resolve) => setTimeout(resolve, 100));
			return missed;
		});

		act(() => {
			PubSub.publishSync(EVENT_TOPIC_CATCH_UP_CHAT, true);
		});
		await act(() => jest.advanceTimersByTimeAsync(10));
		await receive(message(32));
		await settle();

		expect(shown().slice(-2)).toEqual(['31', '32']);
	});

	it('shows a message that arrives while the chat is being opened', async () => {
		stored = [message(1), message(2)];
		const answer = jest.mocked(fetchMessages).getMockImplementation()!;
		// A short history loads a second page, after it shows the first one
		jest.mocked(fetchMessages).mockImplementation(async (...args) => {
			if (args[0].before_time) {
				await new Promise((resolve) => setTimeout(resolve, 1000));
			}
			return answer(...args);
		});
		await open();
		expect(shown()).toEqual(['1', '2']);

		await receive(message(3));
		await act(() => jest.advanceTimersByTimeAsync(2000));

		expect(shown()).toEqual(['1', '2', '3']);
	});

	it('leaves no gap when more was missed than one page', async () => {
		stored = range(1, 40).map((index) => message(Number(index)));
		await open();

		range(41, 110).forEach((index) => stored.push(message(Number(index))));
		await publish(EVENT_TOPIC_CATCH_UP_CHAT, true);

		const numbers = shown().map(Number);
		expect(numbers[numbers.length - 1]).toBe(110);
		numbers.forEach((number, index) => {
			if (index > 0) expect(number).toBe(numbers[index - 1] + 1);
		});
	});

	it('does not put a new message after older history with a gap between', async () => {
		stored = range(1, 200).map((index) => message(Number(index)));
		await open();
		// A search result of long ago
		await publish(EVENT_TOPIC_GO_TO_MSG_ID, message(10));
		expect(shown()[0]).toBe('10');
		const before = shown();
		expect(before).not.toContain('200');

		await receive(message(201));

		expect(shown()).toEqual(before);
	});

	it('shows new messages after a chat that ends with an event was left and loaded again', async () => {
		localStorage.setItem('displayAssignmentAndTaggingHistory', 'true');
		stored = range(1, 200).map((index) => message(Number(index)));
		jest.mocked(fetchChatAssignmentEvents).mockImplementation(
			async ({ before_time }: any) =>
				({
					results: before_time
						? []
						: [{ wa_id: A, timestamp: START + 200.5, done_by: {} }],
				} as any)
		);
		await open();
		expect(shown()[shown().length - 1]).toMatch(/^assignmentEvent_/);
		await publish(EVENT_TOPIC_GO_TO_MSG_ID, message(10));
		expect(shown()).not.toContain('200');
		await act(async () => {
			fireEvent.click(screen.getByTestId('scroll-button'));
		});
		await settle();

		await receive(message(201));

		expect(shown()).toContain('201');
	});

	it('loads a chat that could not load without a connection', async () => {
		stored = [message(1)];
		jest.mocked(retrievePerson).mockRejectedValueOnce(new Error('offline'));
		await open();
		expect(shown()).toEqual([]);

		await publish(EVENT_TOPIC_CATCH_UP_CHAT, true);
		expect(shown()).toEqual(['1']);
	});

	it('marks what was missed as received when the last message is no longer on the page', async () => {
		stored = [message(1)];
		await open();
		await receive(message(2, { from_us: true }));
		jest.mocked(markAsReceived).mockClear();

		range(3, 50).forEach((index) => stored.push(message(Number(index))));
		await publish(EVENT_TOPIC_CATCH_UP_CHAT, true);

		expect(shown()).toContain('50');
		expect(markAsReceived).toHaveBeenCalledWith(
			{ customer_wa_id: A, timestamp: START + 50 },
			expect.anything()
		);
	});

	it('loads what was missed while the chat was being opened', async () => {
		stored = [message(1), message(2)];
		const answer = jest.mocked(fetchMessages).getMockImplementation()!;
		// A short history loads a second page, after it shows the first one
		jest.mocked(fetchMessages).mockImplementation(async (...args) => {
			if (args[0].before_time) {
				await new Promise((resolve) => setTimeout(resolve, 1000));
			}
			return answer(...args);
		});
		await open();
		stored.push(message(3));
		await publish(EVENT_TOPIC_CATCH_UP_CHAT, true);
		await act(() => jest.advanceTimersByTimeAsync(2000));
		expect(shown()).toEqual(['1', '2', '3']);

		await receive(message(4));
		expect(shown()).toEqual(['1', '2', '3', '4']);
	});

	describe('when catching up is not possible right away', () => {
		let isAtTop: boolean;
		let element: HTMLElement;

		// jsdom has no layout
		const scroll = async (_isAtTop: boolean) => {
			isAtTop = _isAtTop;
			fireEvent.scroll(element);
			await settle();
		};

		beforeEach(async () => {
			isAtTop = false;
			stored = range(1, 40).map((index) => message(Number(index)));
			await open();
			element = screen.getAllByTestId('timeline')[0];
			while (!element.className.includes('overflow-y')) {
				element = element.parentElement as HTMLElement;
			}
			Object.defineProperties(element, {
				scrollHeight: { value: 9000 },
				clientHeight: { value: 500 },
				scrollTop: { get: () => (isAtTop ? 4000 : 8500), set: () => {} },
			});
		});

		it('leaves no gap when the missed messages fail to load', async () => {
			stored.push(message(41));
			jest.mocked(fetchMessages).mockRejectedValueOnce(new Error('offline'));
			await publish(EVENT_TOPIC_CATCH_UP_CHAT, true);
			expect(shown()).not.toContain('41');
			expect(window.displayCustomError).toHaveBeenCalledTimes(1);

			// Loads both, unless it fails again
			jest.mocked(fetchMessages).mockRejectedValueOnce(new Error('offline'));
			await receive(message(42));
			expect(shown().slice(-1)).toEqual(['40']);
			await receive(message(43));
			expect(shown().slice(-4)).toEqual(['40', '41', '42', '43']);
		});

		it('loads what was missed on scrolling down', async () => {
			await scroll(true);
			const before = shown();
			stored[39] = message(40, { id: '40, read' });
			stored.push(message(41));
			await publish(EVENT_TOPIC_CATCH_UP_CHAT, true);
			await receive(message(42));
			expect(shown()).toEqual(before);

			await scroll(false);
			await scroll(false);
			expect(shown().slice(-3)).toEqual(['40, read', '41', '42']);

			// Once
			jest.mocked(fetchMessages).mockClear();
			await scroll(false);
			expect(fetchMessages).not.toHaveBeenCalled();
			await receive(message(43));
			expect(shown().slice(-1)).toEqual(['43']);
		});

		it('loads changes after a reply of the team that WhatsApp has not taken yet', async () => {
			await scroll(true);
			stored[39] = message(40, { id: '40, read' });
			await publish(EVENT_TOPIC_CATCH_UP_CHAT, true);
			const reply = message(41, { from_us: true });
			delete (reply.waba_payload as any).id;
			stored.push(reply);
			await publish(EVENT_TOPIC_NEW_CHAT_MESSAGES, { 41: reply });

			await scroll(false);
			await scroll(false);
			expect(shown().slice(-2)).toEqual(['40, read', '41']);
			jest.mocked(fetchMessages).mockClear();
			await scroll(false);
			expect(fetchMessages).not.toHaveBeenCalled();
		});

		it('is up to date once the whole chat is loaded again', async () => {
			await scroll(true);
			await publish(EVENT_TOPIC_CATCH_UP_CHAT, true);
			isAtTop = false;
			await publish(EVENT_TOPIC_FORCE_REFRESH_CHAT, true);
			jest.mocked(fetchMessages).mockClear();
			await receive(message(41));
			expect(shown().slice(-2)).toEqual(['40', '41']);
			expect(fetchMessages).not.toHaveBeenCalled();
		});

		it('loads changes when no message was missed', async () => {
			await scroll(true);
			stored[39] = message(40, { id: '40, read' });
			await publish(EVENT_TOPIC_CATCH_UP_CHAT, true);
			jest.mocked(fetchMessages).mockClear();
			await scroll(true);
			expect(fetchMessages).not.toHaveBeenCalled();

			await scroll(false);
			expect(shown().slice(-1)).toEqual(['40, read']);
		});

		it('stays at the older messages the user scrolls up to meanwhile', async () => {
			const before = shown();
			stored.push(message(41));
			const answer = jest.mocked(fetchMessages).getMockImplementation()!;
			jest.mocked(fetchMessages).mockImplementationOnce(async (...args) => {
				await new Promise((resolve) => setTimeout(resolve, 1000));
				return answer(...args);
			});
			await publish(EVENT_TOPIC_CATCH_UP_CHAT, true);
			await scroll(true);
			await act(() => jest.advanceTimersByTimeAsync(1000));
			expect(shown()).toEqual(before);

			await scroll(false);
			expect(shown()).toContain('41');
		});
	});

	describe('read receipts', () => {
		it('are sent for a message that arrives while somebody is looking', async () => {
			await open();
			await receive(message(1));
			expect(markAsReceived).toHaveBeenCalledWith(
				{ customer_wa_id: A, timestamp: START + 1 },
				expect.anything()
			);
		});

		it('wait until somebody is back at the window', async () => {
			await open();
			await setBlurred(true);
			jest.mocked(markAsReceived).mockClear();

			await receive(message(1));
			await receive(message(2));
			expect(shown()).toEqual(['1', '2']);
			expect(markAsReceived).not.toHaveBeenCalled();

			await setBlurred(false);
			expect(markAsReceived).toHaveBeenCalledTimes(1);
			expect(markAsReceived).toHaveBeenCalledWith(
				{ customer_wa_id: A, timestamp: START + 2 },
				expect.anything()
			);

			// Once
			await setBlurred(true);
			await setBlurred(false);
			expect(markAsReceived).toHaveBeenCalledTimes(1);
		});

		it('wait while the tab is in the background', async () => {
			const visibility = jest
				.spyOn(document, 'visibilityState', 'get')
				.mockReturnValue('hidden');
			stored = [message(1)];
			await open();
			expect(markAsReceived).not.toHaveBeenCalled();

			visibility.mockReturnValue('visible');
			act(() => {
				document.dispatchEvent(new Event('visibilitychange'));
			});
			await settle();
			expect(markAsReceived).toHaveBeenCalledTimes(1);
		});

		it('are sent on scrolling down to a long message that waited', async () => {
			await open();
			await setBlurred(true);
			jest.mocked(markAsReceived).mockClear();
			await receive(message(1));

			// jsdom has no layout: the message ends below the visible part
			let element = screen.getByTestId('timeline') as HTMLElement;
			while (!element.className.includes('overflow-y')) {
				element = element.parentElement as HTMLElement;
			}
			Object.defineProperty(element, 'scrollHeight', { value: 2000 });
			Object.defineProperty(element, 'clientHeight', { value: 500 });
			await setBlurred(false);
			expect(markAsReceived).not.toHaveBeenCalled();

			element.scrollTop = 1500;
			fireEvent.scroll(element);
			await settle();
			expect(markAsReceived).toHaveBeenCalledTimes(1);
		});
	});
});
