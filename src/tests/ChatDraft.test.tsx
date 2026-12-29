import React from 'react';
import PubSub from 'pubsub-js';
import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
} from '@testing-library/react';
import { TestProviders } from '@src/__mocks__/test-utils';
import ChatFooter from '@src/components/ChatFooter/ChatFooter';
import ChatDraftCard from '@src/components/ChatDraftCard';
import useChat from '@src/components/Main/Chat/ChatView/useChat';
import useChatDraft from '@src/components/Main/Chat/ChatView/useChatDraft';
import { discardChatDraft } from '@src/api/chatDraftsApi';
import { EVENT_TOPIC_CHAT_DRAFT } from '@src/Constants';
import { ChatDraft, ChatDraftEvent } from '@src/types/chatDrafts';
import { Chat } from '@src/types/chats';
import {
	applyChatDraftEvent,
	collectChatDraftEvents,
	hasNewerMessages,
} from '@src/helpers/ChatDraftHelper';
import chatsReducer, {
	setChatDraft,
	setChats,
} from '@src/store/reducers/chatsReducer';
import {
	getMessageDraft,
	getUsedChatDraft,
	initStorageType,
} from '@src/helpers/StorageHelper';
import { translateHTMLInputToText } from '@src/helpers/Helpers';

jest.unmock('pubsub-js');
jest.mock('@src/lib/liveSocket', () => ({ sendComposing: jest.fn() }));
jest.mock('@src/api/chatDraftsApi', () => ({
	discardChatDraft: jest.fn(() => Promise.resolve()),
}));

jest.mock('@src/helpers/StorageHelper', () => ({
	...jest.requireActual('@src/helpers/StorageHelper'),
	getMessageDraft: jest.fn(),
	storeMessageDraft: jest.fn(),
	removeMessageDraft: jest.fn(),
}));

const mockDispatch = jest.fn();
const mockState = {
	currentUser: { value: undefined },
	users: { value: {} },
	templates: { value: {} },
	savedResponses: { value: {} },
	pendingMessages: { value: [] },
	UI: {},
	phoneNumber: { value: '' },
	waId: { value: '' },
};
jest.mock('@src/store/hooks', () => ({
	useAppSelector: (selector: (state: any) => any) => selector(mockState),
	useAppDispatch: () => mockDispatch,
}));
jest.mock('@src/hooks/useIsUserActionsRestricted', () => ({
	useIsUserActionsRestricted: () => false,
}));
jest.mock('@src/hooks/useIsDirectSendEnabled', () => ({
	useIsDirectSendEnabled: () => false,
}));
jest.mock('emoji-mart', () => ({ Emoji: () => '', NimblePicker: () => null }));
jest.mock('@src/components/ContactsModal', () => () => null);
jest.mock('@src/components/LocationModal', () => () => null);
jest.mock('@src/components/QuickActionsMenu', () => () => null);
jest.mock('@src/components/VoiceRecord', () => () => null);

const A = '905383192532';
const mockDiscard = discardChatDraft as jest.Mock;

const DRAFT: ChatDraft = {
	revision: 'r1',
	text: 'Your order <ships> today.\nBye & thanks',
	saved_by: { id: 1, username: 'anna', first_name: 'Anna', last_name: '' },
	saved_at: 100,
};
const NEWER: ChatDraft = {
	...DRAFT,
	revision: 'r2',
	text: 'Newer',
	saved_at: 200,
};
const event = (
	action: 'saved' | 'discarded',
	draft: ChatDraft
): ChatDraftEvent => ({
	action,
	wa_id: A,
	revision: draft.revision,
	draft: action === 'saved' ? draft : null,
});

let sent: ReturnType<ReturnType<typeof useChatDraft>['getSentDraft']>;

const Harness: React.FC<{ draft?: ChatDraft | null; waId?: string }> = ({
	draft = DRAFT,
	waId = A,
}) => {
	const { input, setInput } = useChat({
		waId,
		isLoaded: true,
		setExpired: jest.fn(),
		handleIfUnauthorized: jest.fn(),
		MESSAGES_PER_PAGE: 30,
	});
	const { offeredDraft, insertDraft, discardDraft, getSentDraft } =
		useChatDraft({
			waId,
			chat: { wa_id: waId, draft } as Chat,
			input,
			isNoteMode: false,
		});
	const send = () => {
		sent = getSentDraft();
		sent?.onQueued();
		setInput('');
	};
	return (
		<TestProviders>
			<output data-testid="state">{translateHTMLInputToText(input)}</output>
			{offeredDraft && (
				<ChatDraftCard
					draft={offeredDraft}
					isOutdated={false}
					onUse={() => insertDraft(offeredDraft)}
					onDiscard={() => discardDraft(waId, offeredDraft.revision)}
				/>
			)}
			<button data-testid="send" onClick={send} />
			<ChatFooter
				waId={waId}
				isExpired={false}
				input={input}
				setInput={setInput}
				sendMessage={jest.fn()}
				setSelectedFiles={jest.fn()}
				accept=""
				setAccept={jest.fn()}
				sendHandledChosenFiles={jest.fn()}
				processCommand={jest.fn()}
			/>
		</TestProviders>
	);
};

const box = () => document.getElementById('typeBox__editable')!;
const type = async (text: string) => {
	box().innerHTML = text;
	fireEvent.input(box());
	await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
};
const use = () => fireEvent.click(screen.getByText('Use'));
const send = () => fireEvent.click(screen.getByTestId('send'));
const card = () => screen.queryByTestId('chat-draft');

describe('The draft reply of a chat', () => {
	let published: ChatDraftEvent[];
	let token: string;

	beforeEach(() => {
		window.localStorage.clear();
		initStorageType();
		(getMessageDraft as jest.Mock).mockReset();
		mockDiscard.mockReset().mockResolvedValue(undefined);
		window.displayCustomError = jest.fn();
		published = [];
		token = PubSub.subscribe(
			EVENT_TOPIC_CHAT_DRAFT,
			(_topic: string, data: ChatDraftEvent) => published.push(data)
		);
	});
	afterEach(() => PubSub.unsubscribe(token));

	it('goes into the composer as text, and is not offered twice', () => {
		render(<Harness />);
		expect(card()).toHaveTextContent('Anna');
		use();
		expect(screen.getByTestId('state').textContent).toBe(
			'Your order &lt;ships&gt; today.\nBye &amp; thanks'
		);
		expect(card()).toBeNull();
		expect(mockDiscard).not.toHaveBeenCalled();
	});

	it('goes after what is typed, also when the cursor is inside it', async () => {
		render(<Harness />);
		await type('Hello there');
		window
			.getSelection()!
			.setBaseAndExtent(box().firstChild!, 0, box().firstChild!, 5);
		use();
		expect(screen.getByTestId('state').textContent).toMatch(
			/^Hello there\nYour order/
		);
	});

	it('is offered again when the composer is emptied without sending', async () => {
		render(<Harness />);
		use();
		await type('');
		expect(card()).not.toBeNull();
	});

	it('is discarded once its reply, edited or not, was accepted', async () => {
		render(<Harness />);
		use();
		await type('Edited');
		send();
		expect(card()).toBeNull();
		expect(mockDiscard).not.toHaveBeenCalled();
		await act(async () => {
			sent!.onSuccess();
			sent!.onComplete();
		});
		expect(mockDiscard).toHaveBeenCalledWith(A, 'r1');
		await waitFor(() => expect(published).toEqual([event('discarded', DRAFT)]));
		expect(card()).toBeNull();
	});

	it('is offered again when its reply was not accepted', () => {
		render(<Harness />);
		use();
		send();
		act(() => sent!.onComplete());
		expect(card()).not.toBeNull();
		expect(mockDiscard).not.toHaveBeenCalled();
	});

	it('is not offered again while its reply waits for a retry', async () => {
		render(<Harness />);
		use();
		send();
		act(() => sent!.onComplete(true));
		expect(card()).toBeNull();
		// The retry goes out
		await act(async () => {
			sent!.onSuccess();
			sent!.onComplete();
		});
		expect(mockDiscard).toHaveBeenCalledWith(A, 'r1');
		expect(card()).toBeNull();
	});

	it('is not offered again once sent, also when discarding it fails', async () => {
		jest.spyOn(console, 'error').mockImplementation(() => undefined);
		mockDiscard.mockRejectedValue(new Error('offline'));
		render(<Harness />);
		use();
		send();
		jest.useFakeTimers();
		try {
			await act(async () => {
				sent!.onSuccess();
				sent!.onComplete();
			});
			expect(mockDiscard).toHaveBeenCalledTimes(1);
			expect(window.displayCustomError).not.toHaveBeenCalled();
			await act(async () => {
				await jest.advanceTimersByTimeAsync(20000);
			});
		} finally {
			jest.useRealTimers();
		}
		expect(mockDiscard).toHaveBeenCalledTimes(3);
		expect(window.displayCustomError).toHaveBeenCalledTimes(1);
		expect(card()).toBeNull();
	});

	it('is still known after a reload, also edited', async () => {
		const { unmount } = render(<Harness />);
		use();
		await type('Edited');
		unmount();

		(getMessageDraft as jest.Mock).mockReturnValue('Edited');
		render(<Harness />);
		expect(card()).toBeNull();
		send();
		expect(sent).toBeDefined();
		expect(getUsedChatDraft(A)).toBeUndefined();
	});

	it('is offered again when only what was typed before is left', async () => {
		render(<Harness />);
		await type('One moment please');
		use();
		expect(card()).toBeNull();
		await type('One moment please<br>');
		expect(card()).not.toBeNull();
		expect(getUsedChatDraft(A)).toBeUndefined();
		send();
		expect(sent).toBeUndefined();
	});

	it('is recognised by its text', async () => {
		render(<Harness />);
		await type('Your order &lt;ships&gt; today.<br>Bye &amp; thanks');
		send();
		expect(sent).toBeDefined();
	});

	it('stays when another reply is sent, or it was replaced', async () => {
		const { rerender } = render(<Harness />);
		await type('Something else');
		send();
		expect(sent).toBeUndefined();

		use();
		rerender(<Harness draft={NEWER} />);
		expect(card()).toHaveTextContent('Newer');
		send();
		expect(sent).toBeUndefined();
	});

	it('can be discarded, also when it is gone already', async () => {
		mockDiscard.mockRejectedValue({
			isAxiosError: true,
			response: { status: 404 },
		});
		render(<Harness />);
		await act(async () => {
			fireEvent.click(screen.getByText('Discard'));
		});
		await waitFor(() => expect(published).toEqual([event('discarded', DRAFT)]));
		expect(window.displayCustomError).not.toHaveBeenCalled();
	});

	it('stays when it could not be discarded', async () => {
		mockDiscard.mockRejectedValue(new Error('offline'));
		jest.spyOn(console, 'error').mockImplementation(() => undefined);
		render(<Harness />);
		await act(async () => {
			fireEvent.click(screen.getByText('Discard'));
		});
		expect(window.displayCustomError).toHaveBeenCalled();
		expect(published).toEqual([]);
		expect(card()).not.toBeNull();
	});
});

describe('Draft events', () => {
	it('keep the newest draft, in whatever order they arrive', () => {
		expect(applyChatDraftEvent(null, event('saved', DRAFT))).toBe(DRAFT);
		expect(applyChatDraftEvent(DRAFT, event('saved', NEWER))).toBe(NEWER);
		expect(applyChatDraftEvent(NEWER, event('saved', DRAFT))).toBe(NEWER);
		expect(applyChatDraftEvent(NEWER, event('discarded', DRAFT))).toBe(NEWER);
		expect(applyChatDraftEvent(DRAFT, event('discarded', DRAFT))).toBeNull();
		expect(
			applyChatDraftEvent(undefined, event('discarded', DRAFT))
		).toBeNull();
	});

	it('that arrive while chats are loading are applied to the answer', () => {
		const chat = (draft: ChatDraft | null, wa_id = A) =>
			({ wa_id, draft } as Chat);
		PubSub.publishSync(EVENT_TOPIC_CHAT_DRAFT, event('discarded', NEWER));
		const events = collectChatDraftEvents();
		expect(events.applyTo(chat(NEWER)).draft).toBe(NEWER);

		PubSub.publishSync(EVENT_TOPIC_CHAT_DRAFT, event('discarded', DRAFT));
		expect(events.applyTo(chat(DRAFT)).draft).toBeNull();
		expect(events.applyTo(chat(DRAFT, 'other')).draft).toBe(DRAFT);

		PubSub.publishSync(EVENT_TOPIC_CHAT_DRAFT, event('saved', NEWER));
		expect(events.applyTo(chat(DRAFT)).draft).toBe(NEWER);

		events.stop();
		PubSub.publishSync(EVENT_TOPIC_CHAT_DRAFT, event('discarded', NEWER));
		expect(events.applyTo(chat(NEWER)).draft).toBe(NEWER);
	});

	it('update the chat in the chat list', () => {
		const chats = { ['chat_' + A]: { wa_id: A } as Chat };
		const loaded = chatsReducer(undefined, setChats(chats));
		const key = Object.keys(loaded.value)[0];
		const saved = chatsReducer(loaded, setChatDraft(event('saved', DRAFT)));
		expect(saved.value[key].draft).toEqual(DRAFT);
		const gone = chatsReducer(saved, setChatDraft(event('discarded', DRAFT)));
		expect(gone.value[key].draft).toBeNull();
	});

	it('tell whether something was said since, notes aside', () => {
		const message = (type: string, timestamp: string) =>
			({ waba_payload: { type, timestamp } } as any);
		const isNewer = (loaded: any, last?: any) =>
			hasNewerMessages({ a: loaded }, last, DRAFT);
		expect(isNewer(message('text', '99'))).toBe(false);
		expect(isNewer(message('none', '101'))).toBe(false);
		expect(isNewer(message('text', '101'))).toBe(true);
		// Older history is shown, without the last message
		expect(isNewer(message('text', '50'), message('text', '101'))).toBe(true);
		expect(isNewer(message('text', '50'), message('text', '99'))).toBe(false);
	});
});
