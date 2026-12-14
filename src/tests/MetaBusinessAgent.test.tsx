import React from 'react';
import {
	act,
	render,
	renderHook,
	screen,
	waitFor,
} from '@testing-library/react';
import { AxiosError, AxiosHeaders } from 'axios';
import { TestProviders } from '@src/__mocks__/test-utils';
import ChatMessage from '@src/components/Main/Chat/ChatMessage/ChatMessage';
import useMBAStatus, {
	clearMBAStatusCache,
	MBA_STATUS_TTL_MS,
} from '@src/hooks/useMBAStatus';
import useTakeOverConfirmation from '@src/hooks/useTakeOverConfirmation';
import { fetchMBAStatus } from '@src/api/mbaApi';
import {
	getHandBackFailure,
	getHandBackFailureReason,
	hasPendingOutgoingMessages,
	PENDING_OUTGOING_MAX_AGE_SECONDS,
} from '@src/helpers/MBAHelper';
import {
	fromHandoverEvent,
	getLastMessageIdsBeforeAgentHandover,
	getUniqueSender,
} from '@src/helpers/MessageHelper';
import ChatMessageList from '@src/interfaces/ChatMessageList';
import PendingMessage from '@src/interfaces/PendingMessage';
import { ChatHandoverEvent, ThreadController } from '@src/types/chatHandover';
import { Message, MessageEchoOrigin, MessageType } from '@src/types/messages';
import { MBAStatus } from '@src/types/mba';

jest.mock('@src/store/hooks');
jest.mock('@src/api/mbaApi', () => ({ fetchMBAStatus: jest.fn() }));
jest.mock('@src/components/PrintMessage', () => ({
	__esModule: true,
	default: ({ message }: { message: string }) => <span>{message}</span>,
}));

const WA_ID = '48123123123';
const NOW = 1_783_523_820;

const buildMessage = (overrides: Partial<Message> = {}): Message =>
	({
		id: 'wamid.' + Math.random(),
		waba_payload: {
			id: 'wamid.TEST',
			from: WA_ID,
			type: MessageType.text,
			timestamp: String(NOW),
			text: { body: 'Hello' },
		},
		waba_statuses: {},
		from_us: false,
		received: true,
		customer_wa_id: WA_ID,
		tags: [],
		chat_tags: [],
		is_failed: false,
		...overrides,
	} as Message);

const inbound = (id: string, timestamp: number) =>
	buildMessage({
		id,
		waba_payload: {
			id,
			from: WA_ID,
			type: MessageType.text,
			timestamp: String(timestamp),
			text: { body: id },
		},
	});

const outgoing = (id: string, timestamp: number, overrides = {}) =>
	buildMessage({
		id,
		from_us: true,
		waba_payload: {
			id,
			wa_id: WA_ID,
			type: MessageType.text,
			timestamp: String(timestamp),
			text: { body: id },
		},
		...overrides,
	});

const handover = (overrides: Partial<ChatHandoverEvent>) =>
	fromHandoverEvent({
		timestamp: NOW,
		wa_id: WA_ID,
		controller: 'inbox',
		initiator: 'handover_webhook',
		done_by: null,
		reason: null,
		summary: null,
		...overrides,
	});

const listOf = (...messages: Message[]): ChatMessageList =>
	Object.fromEntries(messages.map((message) => [message.id, message]));

const status = (live: boolean): MBAStatus => ({
	live,
	state: live ? 'live' : 'off',
	ai_audience: live ? 'EVERYONE' : null,
	source: 'settings',
});

describe('useMBAStatus', () => {
	const mockFetch = fetchMBAStatus as jest.Mock;

	beforeEach(() => {
		clearMBAStatusCache();
		mockFetch.mockReset();
		jest.spyOn(console, 'error').mockImplementation(() => undefined);
	});

	afterEach(() => {
		jest.restoreAllMocks();
	});

	it('reports the agent live once the status says so', async () => {
		mockFetch.mockResolvedValue(status(true));

		const { result } = renderHook(() => useMBAStatus());

		expect(result.current).toBeUndefined();
		await waitFor(() => expect(result.current?.live).toBe(true));
	});

	it('asks once for every component on the page', async () => {
		mockFetch.mockResolvedValue(status(true));

		const first = renderHook(() => useMBAStatus());
		const second = renderHook(() => useMBAStatus());
		await waitFor(() => expect(second.result.current?.live).toBe(true));
		expect(first.result.current?.live).toBe(true);

		expect(mockFetch).toHaveBeenCalledTimes(1);
	});

	it('asks again on window focus only once the answer is 10 minutes old', async () => {
		const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
		mockFetch.mockResolvedValueOnce(status(true));
		mockFetch.mockResolvedValueOnce(status(false));

		const { result } = renderHook(() => useMBAStatus());
		await waitFor(() => expect(result.current?.live).toBe(true));

		act(() => {
			window.dispatchEvent(new Event('focus'));
		});
		expect(mockFetch).toHaveBeenCalledTimes(1);

		now.mockReturnValue(1_000_000 + MBA_STATUS_TTL_MS + 1);
		act(() => {
			window.dispatchEvent(new Event('focus'));
		});
		await waitFor(() => expect(result.current?.live).toBe(false));
		expect(mockFetch).toHaveBeenCalledTimes(2);
	});

	it('hides the controls when the status cannot be read', async () => {
		mockFetch.mockRejectedValue(new Error('Network Error'));

		const { result } = renderHook(() => useMBAStatus());

		await waitFor(() => expect(mockFetch).toHaveBeenCalled());
		expect(result.current?.live).toBeFalsy();
	});
});

describe('useTakeOverConfirmation', () => {
	const renderConfirmation = (
		initial: Partial<{
			threadController: ThreadController | null;
			mayAgentAnswer: boolean;
			isDirectSendMode: boolean;
		}> = {}
	) =>
		renderHook((props) => useTakeOverConfirmation(props), {
			initialProps: {
				waId: WA_ID,
				threadController: 'mba' as ThreadController | null,
				mayAgentAnswer: true,
				isDirectSendMode: false,
				...initial,
			},
		});

	it('asks before the first send while the AI agent holds the chat', async () => {
		const send = jest.fn();
		const { result } = renderConfirmation();

		act(() => {
			result.current.withTakeOverConfirmation(send);
		});

		expect(send).not.toHaveBeenCalled();
		expect(result.current.isConfirmationOpen).toBe(true);

		await act(async () => {
			await result.current.confirm();
		});

		expect(send).toHaveBeenCalledTimes(1);
		expect(result.current.isConfirmationOpen).toBe(false);

		// Confirmed once: the next message goes out without asking
		act(() => {
			result.current.withTakeOverConfirmation(send);
		});
		expect(send).toHaveBeenCalledTimes(2);
		expect(result.current.isConfirmationOpen).toBe(false);
	});

	it('sends nothing when the user cancels', () => {
		const send = jest.fn();
		const { result } = renderConfirmation();

		act(() => {
			result.current.withTakeOverConfirmation(send);
		});
		act(() => result.current.cancel());

		expect(send).not.toHaveBeenCalled();
		expect(result.current.isConfirmationOpen).toBe(false);
	});

	it('gives back what a cancelled send would have sent', () => {
		const send = jest.fn();
		const onCancel = jest.fn();
		const { result } = renderConfirmation();

		act(() => {
			result.current.withTakeOverConfirmation(send, { onCancel });
		});
		act(() => result.current.cancel());

		expect(send).not.toHaveBeenCalled();
		expect(onCancel).toHaveBeenCalledTimes(1);
	});

	it('gives back a waiting send that another send replaces', () => {
		const onCancel = jest.fn();
		const { result } = renderConfirmation();

		act(() => {
			result.current.withTakeOverConfirmation(jest.fn(), { onCancel });
		});
		act(() => {
			result.current.withTakeOverConfirmation(jest.fn());
		});

		expect(onCancel).toHaveBeenCalledTimes(1);
		expect(result.current.isConfirmationOpen).toBe(true);
	});

	it('drops the question when another chat is opened', async () => {
		const send = jest.fn();
		const onCancel = jest.fn();
		const { result, rerender } = renderConfirmation();

		act(() => {
			result.current.withTakeOverConfirmation(send, { onCancel });
		});
		rerender({
			waId: '905383192532',
			threadController: 'mba',
			mayAgentAnswer: true,
			isDirectSendMode: false,
		});

		expect(result.current.isConfirmationOpen).toBe(false);
		await act(async () => {
			await result.current.confirm();
		});
		act(() => result.current.cancel());
		// Nothing of the first chat is sent or reopened in the second
		expect(send).not.toHaveBeenCalled();
		expect(onCancel).not.toHaveBeenCalled();
		expect(result.current.isConfirmationNeeded).toBe(true);
	});

	it('asks for a regular message retried while Direct Send is on', () => {
		const send = jest.fn();
		const { result } = renderConfirmation({ isDirectSendMode: true });

		act(() => {
			result.current.withTakeOverConfirmation(send, { isUtility: false });
		});

		expect(send).not.toHaveBeenCalled();
		expect(result.current.isConfirmationOpen).toBe(true);
	});

	it('does not give the files back when the dialog closes after a confirm', async () => {
		const send = jest.fn();
		const onCancel = jest.fn();
		const { result } = renderConfirmation();

		act(() => {
			result.current.withTakeOverConfirmation(send, { onCancel });
		});
		// The dialog confirms, then closes, with the handlers of one render
		const { confirm, cancel } = result.current;
		await act(async () => {
			await confirm();
		});
		act(() => cancel());

		expect(send).toHaveBeenCalledTimes(1);
		expect(onCancel).not.toHaveBeenCalled();
	});

	it.each([
		['refused before queueing', () => false],
		[
			'failed',
			() => {
				throw new Error('Network Error');
			},
		],
	])('asks again when the confirmed send was %s', async (_, failingSend) => {
		jest.spyOn(console, 'error').mockImplementation(() => undefined);
		const { result } = renderConfirmation();

		act(() => {
			result.current.withTakeOverConfirmation(failingSend);
		});
		await act(async () => {
			await result.current.confirm();
		});

		expect(result.current.isConfirmationNeeded).toBe(true);
	});

	it.each([
		['the team holds the chat', { threadController: 'inbox' as const }],
		['the agent never held the chat', { threadController: null }],
		['the agent is off or not set up', { mayAgentAnswer: false }],
		['a utility message (Direct Send) is sent', { isDirectSendMode: true }],
	])('sends without asking when %s', (_, options) => {
		const send = jest.fn();
		const { result } = renderConfirmation(options);

		act(() => {
			result.current.withTakeOverConfirmation(send);
		});

		expect(send).toHaveBeenCalledTimes(1);
		expect(result.current.isConfirmationOpen).toBe(false);
	});

	it('asks again once the agent holds the chat again', async () => {
		const send = jest.fn();
		const { result, rerender } = renderConfirmation();

		act(() => {
			result.current.withTakeOverConfirmation(send);
		});
		await act(async () => {
			await result.current.confirm();
		});

		const props = {
			waId: WA_ID,
			mayAgentAnswer: true,
			isDirectSendMode: false,
		};
		rerender({ ...props, threadController: 'inbox' });
		rerender({ ...props, threadController: 'mba' });

		expect(result.current.isConfirmationNeeded).toBe(true);
	});
});

describe('hasPendingOutgoingMessages', () => {
	const pending = (overrides: Partial<PendingMessage> = {}) =>
		({
			id: 'pending-1',
			requestBody: { wa_id: WA_ID },
			formData: undefined,
			isFailed: false,
			willRetry: false,
			...overrides,
		} as PendingMessage);

	it('counts messages queued in the app', () => {
		expect(hasPendingOutgoingMessages(WA_ID, [pending()], {}, NOW)).toBe(true);
	});

	it('ignores failed queued messages and other chats', () => {
		expect(
			hasPendingOutgoingMessages(
				WA_ID,
				[
					pending({ isFailed: true }),
					pending({ requestBody: { wa_id: '905383192532' } }),
				],
				{},
				NOW
			)
		).toBe(false);
	});

	// Stored but not accepted by WhatsApp yet: no wamid
	const unsent = (timestamp: number, overrides = {}) => {
		const message = outgoing('getchat-1', timestamp, overrides);
		return {
			...message,
			waba_payload: { ...message.waba_payload, id: null },
		} as unknown as ReturnType<typeof outgoing>;
	};

	it('counts a recent outgoing message WhatsApp has not accepted yet', () => {
		const messages = listOf(unsent(NOW - 5));

		expect(hasPendingOutgoingMessages(WA_ID, [], messages, NOW)).toBe(true);
	});

	it('does not count a failed message', () => {
		const messages = listOf(unsent(NOW - 5, { is_failed: true }));

		expect(hasPendingOutgoingMessages(WA_ID, [], messages, NOW)).toBe(false);
	});

	it.each([
		['accepted inbox message without a status yet', {}],
		["Meta Business Agent's message", { sent_by_mba: true }],
		[
			'echo of a message sent elsewhere',
			{ echo_origin: MessageEchoOrigin.smb },
		],
	])('does not count an %s', (_, overrides) => {
		// Accepted by WhatsApp (it has a wamid), whether or not a status came
		const messages = listOf(outgoing('wamid.1', NOW - 5, overrides));

		expect(hasPendingOutgoingMessages(WA_ID, [], messages, NOW)).toBe(false);
	});

	it('does not count old unsent messages, stuck in retries', () => {
		const messages = listOf(unsent(NOW - PENDING_OUTGOING_MAX_AGE_SECONDS - 1));

		expect(hasPendingOutgoingMessages(WA_ID, [], messages, NOW)).toBe(false);
	});

	it('does not count chat events or customer messages', () => {
		const messages = listOf(
			handover({ timestamp: NOW - 5 }),
			inbound('wamid.in', NOW - 5)
		);

		expect(hasPendingOutgoingMessages(WA_ID, [], messages, NOW)).toBe(false);
	});
});

describe('getHandBackFailure', () => {
	const axiosError = (status: number, data: unknown) =>
		new AxiosError('Request failed', String(status), undefined, undefined, {
			status,
			statusText: '',
			headers: {},
			config: { headers: new AxiosHeaders() },
			data,
		});

	it('asks to wait for an unsent message on 409', () => {
		const error = axiosError(409, {
			reason: 'A message sent to this chat is still unsent.',
		});

		expect(getHandBackFailure(error)).toBe('unsent_messages');
		expect(getHandBackFailureReason(error)).toBe(
			'A message sent to this chat is still unsent.'
		);
	});

	it('keeps the chat with the team when Meta refused on 502', () => {
		const error = axiosError(502, {
			reason: 'Meta refused the thread-control pass.',
			waba_status: 400,
			errors: [{ code: 131070 }],
		});

		expect(getHandBackFailure(error)).toBe('refused');
		expect(getHandBackFailureReason(error)).toBe(
			'Meta refused the thread-control pass.'
		);
	});

	it.each([
		['another status', axiosError(500, 'Server error')],
		['a network error', new Error('Network Error')],
	])('reports a plain failure for %s', (_, error) => {
		expect(getHandBackFailure(error)).toBe('failed');
		expect(getHandBackFailureReason(error)).toBeUndefined();
	});
});

describe('getLastMessageIdsBeforeAgentHandover', () => {
	it("marks the customer's last message before the agent handed over", () => {
		const messages = listOf(
			inbound('wamid.1', NOW - 30),
			outgoing('wamid.agent', NOW - 20, { sent_by_mba: true }),
			inbound('wamid.2', NOW - 10),
			handover({ timestamp: NOW }),
			inbound('wamid.3', NOW + 10)
		);

		expect([...getLastMessageIdsBeforeAgentHandover(messages)]).toEqual([
			'wamid.2',
		]);
	});

	it('counts a message sent at the moment of an inferred hand-over', () => {
		const messages = listOf(
			inbound('wamid.1', NOW),
			handover({ timestamp: NOW, initiator: 'inferred' })
		);

		expect([...getLastMessageIdsBeforeAgentHandover(messages)]).toEqual([
			'wamid.1',
		]);
	});

	it.each([
		['the agent took the chat', { controller: 'mba' as const }],
		[
			'a team member took the chat by sending',
			{ initiator: 'message_sent' as const },
		],
	])('marks nothing when %s', (_, overrides) => {
		const messages = listOf(
			inbound('wamid.1', NOW - 10),
			handover({ timestamp: NOW, ...overrides })
		);

		expect(getLastMessageIdsBeforeAgentHandover(messages).size).toBe(0);
	});
});

describe('Meta Business Agent messages', () => {
	it("labels the agent's messages instead of a sender name", () => {
		render(
			<TestProviders>
				<ChatMessage
					data={outgoing('wamid.agent', NOW, { sent_by_mba: true })}
					displaySender
				/>
			</TestProviders>
		);

		expect(screen.getByText('AI agent')).toBeInTheDocument();
		expect(screen.getByTestId('SmartToyIcon')).toBeInTheDocument();
	});

	it("shows no clock on the agent's messages without a status", () => {
		// Sent by another app: their statuses may never reach the inbox
		render(
			<TestProviders>
				<ChatMessage
					data={outgoing('wamid.agent', NOW, { sent_by_mba: true })}
					displaySender
				/>
			</TestProviders>
		);

		expect(screen.queryByTestId('ScheduleIcon')).not.toBeInTheDocument();
	});

	it("groups the agent's messages apart from the team's", () => {
		expect(
			getUniqueSender(outgoing('wamid.agent', NOW, { sent_by_mba: true }))
		).not.toEqual(getUniqueSender(outgoing('wamid.team', NOW)));
	});

	it('highlights the last message before the agent handed over', () => {
		render(
			<TestProviders>
				<ChatMessage data={inbound('wamid.1', NOW)} isLastBeforeHandover />
			</TestProviders>
		);

		expect(
			screen.getByText('Last message before the AI agent handed over')
		).toBeInTheDocument();
	});

	it('leaves other messages unmarked', () => {
		render(
			<TestProviders>
				<ChatMessage data={inbound('wamid.1', NOW)} />
			</TestProviders>
		);

		expect(
			screen.queryByTestId('last-before-handover')
		).not.toBeInTheDocument();
	});
});
