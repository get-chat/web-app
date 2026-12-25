import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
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
import {
	EVENT_TOPIC_CHAT_NOTE,
	EVENT_TOPIC_DROPPED_FILES,
	EVENT_TOPIC_GO_TO_MSG_ID,
} from '@src/Constants';
import { ChatNote } from '@src/types/chatNotes';
import { createChatNote, fetchAllChatNotes } from '@src/api/chatNotesApi';
import { fetchMessages } from '@src/api/messagesApi';
import { initStorageType } from '@src/helpers/StorageHelper';

/**
 * Notes in the open chat's timeline: saved from the composer, told of over
 * the websocket, and loaded with the messages.
 */

// The real ones, not the mocks kept in src/__mocks__
jest.mock('pubsub-js', () => jest.requireActual('pubsub-js'));
jest.mock('@src/helpers/StorageHelper', () =>
	jest.requireActual('@src/helpers/StorageHelper')
);
jest.mock('@src/api/chatsApi', () => ({
	fetchChat: jest.fn((waId: string) =>
		Promise.resolve({
			// The server's own form of the number, whatever form was asked for
			wa_id: waId === '5511912345678' ? '551112345678' : waId,
			tags: [],
		})
	),
	fetchChatHandoverEvents: jest.fn(() => Promise.resolve({ results: [] })),
	handoverChat: jest.fn(),
}));
jest.mock('@src/api/chatNotesApi', () => ({
	createChatNote: jest.fn(),
	fetchAllChatNotes: jest.fn(),
	readMention: jest.fn(() => Promise.resolve()),
}));
jest.mock('@src/api/messagesApi', () => ({
	createMessage: jest.fn(),
	fetchMessages: jest.fn(),
	markAsReceived: jest.fn(() => Promise.resolve()),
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

const mockState = {
	UI: {},
	pendingMessages: { value: [] },
	newMessages: { value: {} },
	currentUser: { value: { id: 1, username: 'me' } },
	currentTenant: { value: undefined },
	users: { value: {} },
	templates: { value: {} },
	savedResponses: { value: {} },
	inboxes: { tenants: [] },
	mentions: { unread: {} },
};
jest.mock('@src/store/hooks', () => ({
	useAppSelector: (selector: (state: any) => any) => selector(mockState),
	useAppDispatch: () => mockDispatch,
}));
const mockDispatch = jest.fn();

// The composer's props, to type and save through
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
jest.mock('@src/components/Main/Chat/PreviewSendMedia', () => () => (
	<div data-testid="media-preview" />
));
jest.mock(
	'@src/components/Main/Chat/ChatMessage/ChatMessageOptionsMenu',
	() => () => null
);
jest.mock(
	'@src/components/Main/Chat/ChatMessage/ChatMessage',
	() => (props: any) => {
		mockDrawMessage();
		return (
			<div data-testid="timeline">{props.data.note?.text ?? props.data.id}</div>
		);
	}
);
const mockDrawMessage = jest.fn();
let mockScrollButton: any;
jest.mock('@src/components/ScrollToBottomButton', () => (props: any) => {
	mockScrollButton = props;
	return null;
});

const A = '905383192532';
const B = '491511234567';
const T = 1_790_000_000;

const message = (id: string, timestamp: number, waId = A) => ({
	id,
	waba_payload: {
		id,
		type: 'text',
		timestamp: String(timestamp),
		text: { body: id },
	},
	waba_statuses: {},
	from_us: false,
	received: true,
	customer_wa_id: waId,
	tags: [],
	chat_tags: [],
	is_failed: false,
});

const note = (text: string, created_at: number, wa_id = A): ChatNote => ({
	id: text,
	wa_id,
	author: null,
	text,
	mentioned_user_ids: [],
	created_at,
	edited_at: null,
	deleted_at: null,
});

// The server: every message and note of each chat
let messages: { [waId: string]: ReturnType<typeof message>[] };
let notes: ChatNote[];

const inRange = (time: number, params: any) =>
	(params.before_time === undefined || time < params.before_time) &&
	(params.since_time === undefined || time >= params.since_time);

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
	);
	await settle();
};

const timeline = () =>
	screen.queryAllByTestId('timeline').map((element) => element.textContent);

const startNote = (text: string) => {
	act(() => mockFooter.onToggleNoteMode());
	act(() => mockFooter.setInput(text));
};
// Saving waits for the answer it returns
const save = () => {
	act(() => {
		mockFooter.sendMessage(true);
	});
};
const holdCreate = () => {
	let answer: (note: ChatNote) => void = () => undefined;
	(createChatNote as jest.Mock).mockImplementationOnce(
		() => new Promise((resolve) => (answer = resolve))
	);
	return (saved: ChatNote) =>
		act(async () => {
			answer(saved);
			await jest.advanceTimersByTimeAsync(200);
		});
};

describe('ChatView notes', () => {
	beforeEach(() => {
		jest.useFakeTimers();
		jest.clearAllMocks();
		localStorage.clear();
		initStorageType();
		jest.spyOn(console, 'log').mockImplementation(() => undefined);
		Element.prototype.scroll = jest.fn() as any;
		window.displayCustomError = jest.fn();
		messages = {
			[A]: [message('a1', T), message('a2', T + 10)],
			[B]: [message('b1', T, B)],
		};
		notes = [];
		(fetchMessages as jest.Mock).mockImplementation(async (params) => {
			const found = (messages[params.wa_id] ?? [])
				.filter((m) => inRange(Number(m.waba_payload.timestamp), params))
				.reverse();
			const end = params.offset + params.limit;
			return {
				count: found.length,
				next: end < found.length ? 'next' : null,
				results: found.slice(params.offset, end),
			};
		});
		(fetchAllChatNotes as jest.Mock).mockImplementation(async (waId, params) =>
			notes.filter((n) => n.wa_id === waId && inRange(n.created_at, params))
		);
	});

	afterEach(() => jest.useRealTimers());

	it('shows a saved note and empties the composer', async () => {
		(createChatNote as jest.Mock).mockResolvedValue(note('mine', T + 20));
		await open(A);
		startNote('mine');
		save();
		await settle();
		expect(timeline()).toEqual(['a1', 'a2', 'mine']);
		expect(mockFooter.input).toBe('');
	});

	it('keeps a note saved after the chat was left out of the next chat', async () => {
		const answer = holdCreate();
		await open(A);
		startNote('about A');
		save();
		act(() => navigate('/main/chat/' + B));
		await settle();
		act(() => mockFooter.setInput('Reply to B'));
		await answer(note('about A', T + 20));
		expect(timeline()).toEqual(['b1']);
		expect(mockFooter.input).toBe('Reply to B');
	});

	it('saves a note once, whatever is pressed while it is being saved', async () => {
		const answer = holdCreate();
		await open(A);
		startNote('once');
		save();
		save();
		expect(createChatNote).toHaveBeenCalledTimes(1);
		await answer(note('once', T + 20));
		// Once saved, the next note can be written
		(createChatNote as jest.Mock).mockResolvedValue(note('twice', T + 30));
		act(() => mockFooter.setInput('twice'));
		save();
		await settle();
		expect(createChatNote).toHaveBeenCalledTimes(2);
	});

	it('does not redraw the messages on each keystroke', async () => {
		await open(A);
		startNote('n');
		mockDrawMessage.mockClear();
		act(() => mockFooter.setInput('no'));
		expect(mockFooter.input).toBe('no');
		expect(mockDrawMessage).not.toHaveBeenCalled();
	});

	it('keeps what was typed while a note was being saved', async () => {
		const answer = holdCreate();
		await open(A);
		startNote('first');
		save();
		act(() => mockFooter.setInput('first and more'));
		await answer(note('first', T + 20));
		expect(mockFooter.input).toBe('first and more');
	});

	it('loads the latest messages with a note saved in older history', async () => {
		messages[A] = Array.from({ length: 100 }, (_, i) =>
			message('m' + i, T + i * 10)
		);
		await open(A);
		// Jump to the start: the messages up to the latest are not loaded
		act(() => {
			PubSub.publishSync(EVENT_TOPIC_GO_TO_MSG_ID, messages[A][0]);
		});
		await settle();
		expect(timeline()).toContain('m0');
		expect(timeline()).not.toContain('m99');

		(createChatNote as jest.Mock).mockImplementation(async () => {
			notes = [note('mine', T + 5000)];
			return notes[0];
		});
		startNote('mine');
		save();
		await settle();
		expect(timeline().slice(-2)).toEqual(['m99', 'mine']);
		expect(timeline()).not.toContain('m0');
	});

	it('keeps notes newer than the last message when the latest page loads again', async () => {
		messages[A] = Array.from({ length: 100 }, (_, i) =>
			message('m' + i, T + i * 10)
		);
		notes = [note('after the last message', T + 5000)];
		await open(A);
		expect(timeline().slice(-1)).toEqual(['after the last message']);
		act(() => {
			PubSub.publishSync(EVENT_TOPIC_GO_TO_MSG_ID, messages[A][0]);
		});
		await settle();
		// In a page of older messages it would be out of order
		expect(timeline()).not.toContain('after the last message');
		act(() => mockScrollButton.onClick());
		await settle();
		expect(timeline().slice(-2)).toEqual(['m99', 'after the last message']);
	});

	it('follows note events of a chat opened by another form of its number', async () => {
		messages['5511912345678'] = [message('br', T, '551112345678')];
		await open('5511912345678');
		const theirs = note('theirs', T + 20, '551112345678');
		act(() => {
			PubSub.publishSync(EVENT_TOPIC_CHAT_NOTE, {
				action: 'created',
				note: theirs,
			});
		});
		expect(timeline()).toEqual(['br', 'theirs']);
		act(() => {
			PubSub.publishSync(EVENT_TOPIC_CHAT_NOTE, {
				action: 'deleted',
				note: theirs,
			});
		});
		expect(timeline()).toEqual(['br']);
	});

	it('takes dropped files for a reply, not for a note', async () => {
		URL.createObjectURL = jest.fn(() => 'blob:photo');
		await open(A);
		const drop = async () => {
			fireEvent.drop(document.getElementById('chat-body')!, {
				dataTransfer: {
					files: [new File(['x'], 'photo.png', { type: 'image/png' })],
				},
			});
			await settle();
		};
		startNote('mine');
		await drop();
		expect(screen.queryByTestId('media-preview')).toBeNull();
		act(() => mockFooter.onToggleNoteMode());
		await drop();
		expect(screen.getByTestId('media-preview')).toBeInTheDocument();
	});

	it('refuses files dropped on the chat in the sidebar for a note', async () => {
		URL.createObjectURL = jest.fn(() => 'blob:photo');
		await open(A);
		startNote('mine');
		act(() => {
			PubSub.publishSync(EVENT_TOPIC_DROPPED_FILES, {
				0: new File(['x'], 'photo.png', { type: 'image/png' }),
			});
		});
		await settle();
		expect(screen.queryByTestId('media-preview')).toBeNull();
	});

	it('shows the notes of others live in a chat without messages', async () => {
		messages[A] = [];
		await open(A);
		const theirs = note('theirs', T);
		const tell = (action: string, about: ChatNote) =>
			act(() => {
				PubSub.publishSync(EVENT_TOPIC_CHAT_NOTE, { action, note: about });
			});
		tell('created', theirs);
		expect(timeline()).toEqual(['theirs']);
		tell('deleted', theirs);
		tell('created', note('next', T + 10));
		expect(timeline()).toEqual(['next']);
	});

	it('stays at the latest messages when the last note is deleted', async () => {
		const last = note('last', T + 20);
		notes = [last];
		await open(A);
		act(() => {
			PubSub.publishSync(EVENT_TOPIC_CHAT_NOTE, {
				action: 'deleted',
				note: last,
			});
		});
		act(() => {
			PubSub.publishSync(EVENT_TOPIC_CHAT_NOTE, {
				action: 'created',
				note: note('next', T + 30),
			});
		});
		expect(timeline()).toEqual(['a1', 'a2', 'next']);
	});
});
