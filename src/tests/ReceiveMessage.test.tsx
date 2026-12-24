import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { fetchChatHandoverEvents } from '@src/api/chatsApi';
import { fetchAllChatNotes } from '@src/api/chatNotesApi';
import { fetchMessages } from '@src/api/messagesApi';
import { retrievePerson } from '@src/api/personsApi';
import { fromIncomingMessageWabaPayload } from '@src/helpers/MessageHelper';
import { TestProviders } from '@src/__mocks__/test-utils';
import ChatView from '@src/components/Main/Chat/ChatView/ChatView';
import {
	EVENT_TOPIC_FORCE_REFRESH_CHAT,
	EVENT_TOPIC_GO_TO_MSG_ID,
	EVENT_TOPIC_NEW_CHAT_MESSAGES,
} from '@src/Constants';
import { MessageType } from '@src/types/messages';

jest.mock('pubsub-js');
const { mockSubscribe } = require('pubsub-js');

// Keep the test focused on the message list.
jest.mock('@src/components/VoiceRecord/VoiceRecord');
jest.mock('@src/components/ChatHeader', () => () => null);
jest.mock('@src/components/ChatFooter', () => () => null);
jest.mock('@src/hooks/useMBAStatus');

// Mock API
jest.mock('@src/api/chatsApi');
jest.mock('@src/api/chatNotesApi', () => ({
	createChatNote: jest.fn(),
	fetchAllChatNotes: jest.fn(),
	readMention: jest.fn(() => Promise.resolve()),
}));
jest.mock('@src/api/messagesApi');
jest.mock('@src/api/personsApi');
jest.mock('@src/api/chatTaggingApi');
jest.mock('@src/api/chatAssignmentApi');
jest.mock('@src/helpers/StorageHelper', () => ({
	...jest.requireActual('@src/helpers/StorageHelper'),
	getMessageDraft: jest.fn(),
	getDisplayAssignmentAndTaggingHistory: () => false,
}));

// Mock Redux
jest.mock('@src/store/hooks');

describe('ChatView - Message Receiving', () => {
	const mockProps = {
		createSavedResponse: jest.fn(),
		contactProvidersData: {},
		retrieveContactData: jest.fn(),
		displayNotification: jest.fn(),
		isChatOnly: false,
		setChatTagsVisible: jest.fn(),
		searchMessagesByKeyword: jest.fn(),
		setMessageWithStatuses: jest.fn(),
	};

	beforeEach(() => {
		jest.clearAllMocks();
		jest.mocked(fetchAllChatNotes).mockResolvedValue([]);

		mockSubscribe.mockReturnValue('mock-token');
	});

	const target = { id: 'msg-123', timestamp: 1700000000 };
	const message = (id: string, timestamp: number) => ({
		...fromIncomingMessageWabaPayload({
			id: 'waba-' + id,
			from: '1234567890',
			timestamp: String(timestamp),
			type: MessageType.text,
			text: { body: 'Search result' },
		}),
		id,
	});
	const match = message(target.id, target.timestamp);
	const latest = message('latest', target.timestamp + 60);
	const requests = jest.mocked(fetchMessages);

	const renderChat = (goToMessage?: typeof target) => {
		const entry = <Navigate to="/chat/1234567890" state={{ goToMessage }} />;
		const { container } = render(
			<TestProviders>
				<Routes>
					<Route path="/" element={entry} />
					<Route path="/chat/:waId" element={<ChatView {...mockProps} />} />
				</Routes>
			</TestProviders>
		);
		const body = container.querySelector('#chat-body')!;
		body.scroll = jest.fn();
		return body;
	};

	const publish = (topic: string, data: unknown) => {
		const handler = mockSubscribe.mock.calls
			.filter(([name]: [string]) => name === topic)
			.pop()[1];
		handler(topic, data);
	};

	it('appends live arrivals to the latest page', async () => {
		requests.mockImplementation(async ({ before_time }) => {
			const results = before_time ? [] : [match];
			return { results, count: results.length, next: null, previous: null };
		});
		const body = renderChat();
		// The first page mounts before the loaded chat subscribes to arrivals.
		await act(async () => {
			await waitFor(() =>
				expect(body.querySelector('#message_msg-123')).toBeInTheDocument()
			);
		});
		await act(async () =>
			publish(EVENT_TOPIC_NEW_CHAT_MESSAGES, { 'waba-latest': latest })
		);
		expect(body.querySelector('#message_latest')).toBeInTheDocument();
	});

	it.each([
		{ onFirstPage: true, pendingRequest: 'none' },
		{ onFirstPage: false, pendingRequest: 'none' },
		{ onFirstPage: false, pendingRequest: 'messages' },
		{ onFirstPage: false, pendingRequest: 'notes' },
	])(
		'positions the selected message (on first page: $onFirstPage, pending request at reselection: $pendingRequest)',
		async ({ onFirstPage, pendingRequest }) => {
			let release!: () => void;
			const pending = new Promise<void>((resolve) => {
				release = resolve;
			});
			requests.mockImplementation(async ({ before_time, since_time }) => {
				if (pendingRequest === 'messages' && since_time) await pending;
				const page = onFirstPage || since_time ? [latest, match] : [latest];
				const results = before_time ? [] : page;
				return { results, count: results.length, next: null, previous: null };
			});

			const notes = jest.mocked(fetchAllChatNotes);
			if (pendingRequest === 'notes') {
				notes.mockImplementation(async (_, params) => {
					if (params.since_time === target.timestamp - 1) await pending;
					return [];
				});
			}

			const body = renderChat(target);
			if (pendingRequest !== 'none') {
				await waitFor(() => {
					const calls =
						pendingRequest === 'notes'
							? notes.mock.calls.map(([, params]) => params)
							: requests.mock.calls.map(([params]) => params);
					expect(calls.some((p) => p.since_time === target.timestamp - 1)).toBe(
						true
					);
				});
				await act(async () => {
					publish(EVENT_TOPIC_GO_TO_MSG_ID, latest);
					release();
				});
				expect(body.querySelector('[data-blink]')?.id).toBe('message_latest');
				expect(body.querySelector('#message_msg-123')).toBeNull();
				expect(body.scroll).toHaveBeenLastCalledWith(
					expect.objectContaining({ behavior: 'auto' })
				);
				return;
			}
			await waitFor(() =>
				expect(body.querySelector('[data-blink]')?.id).toBe(
					'message_' + target.id
				)
			);
			const jumps = requests.mock.calls
				.map(([params]) => params.since_time)
				.filter((time) => time !== undefined);
			expect(jumps).toEqual(onFirstPage ? [] : [target.timestamp - 1]);
			expect(body.scroll).toHaveBeenLastCalledWith(
				expect.objectContaining({ behavior: 'auto' })
			);
		}
	);

	it('keeps the result selected while the chat is refreshing', async () => {
		requests.mockImplementation(async ({ before_time, since_time }) => {
			const results = before_time
				? []
				: since_time
				? [latest, match]
				: [latest];
			return { results, count: results.length, next: null, previous: null };
		});
		const body = renderChat();
		await waitFor(() =>
			expect(body.querySelector('#message_latest')).toBeTruthy()
		);

		const person = jest.mocked(retrievePerson);
		const original = person.getMockImplementation()!;
		let release!: () => void;
		const pending = new Promise<void>((resolve) => {
			release = resolve;
		});
		person.mockImplementationOnce(async (...args) => {
			await pending;
			return original(...args);
		});
		await act(async () => publish(EVENT_TOPIC_FORCE_REFRESH_CHAT, true));
		await act(async () => publish(EVENT_TOPIC_GO_TO_MSG_ID, match));
		expect(requests.mock.calls.some(([params]) => params.since_time)).toBe(
			false
		);
		await act(async () => release());
		expect(body.querySelector('[data-blink]')?.id).toBe('message_' + target.id);
		expect(body.scroll).toHaveBeenLastCalledWith(
			expect.objectContaining({ behavior: 'auto' })
		);
	});

	it.each(['none', 'before return', 'during return'])(
		'returns from older history when a handover follows the newest message (live arrival: %s)',
		async (liveArrival) => {
			const incoming = message('incoming', target.timestamp + 120);
			let newest = latest;
			requests.mockImplementation(
				async ({ before_time, since_time, offset }) => {
					const results = before_time ? [] : offset ? [match] : [newest];
					return {
						results,
						count: since_time ? 31 : results.length,
						next: since_time && !offset ? 'next' : null,
						previous: offset ? 'previous' : null,
					};
				}
			);
			jest
				.mocked(fetchChatHandoverEvents)
				.mockImplementation(async ({ before_time }) => ({
					results: before_time
						? []
						: [
								{
									wa_id: '1234567890',
									timestamp: target.timestamp + 130,
									controller: 'mba' as const,
									initiator: 'inferred' as const,
									done_by: null,
									reason: null,
									summary: null,
								},
						  ],
					count: before_time ? 0 : 1,
					next: null,
					previous: null,
				}));
			const body = renderChat(target);
			const arrow = body.nextElementSibling!;
			await waitFor(() =>
				expect(body.querySelector('#message_msg-123')).toBeTruthy()
			);
			expect(body.querySelector('#message_latest')).toBeNull();
			expect(arrow).toHaveClass('visible');
			if (liveArrival === 'during return') {
				let release!: () => void;
				const pending = new Promise<void>((resolve) => {
					release = resolve;
				});
				requests.mockImplementationOnce(async () => {
					await pending;
					return { results: [latest], count: 1, next: null, previous: null };
				});
				fireEvent.click(arrow.querySelector('button')!);
				newest = incoming;
				await act(async () =>
					publish(EVENT_TOPIC_NEW_CHAT_MESSAGES, { 'waba-incoming': incoming })
				);
				await act(async () => release());
				expect(body.querySelector('#message_latest')).toBeInTheDocument();
				expect(body.querySelector('#message_incoming')).toBeNull();
				expect(arrow).toHaveClass('visible');
			} else if (liveArrival === 'before return') {
				const edit = {
					...match,
					waba_payload: {
						...match.waba_payload!,
						text: { body: 'Updated result' },
					},
				};
				await act(async () =>
					publish(EVENT_TOPIC_NEW_CHAT_MESSAGES, { 'waba-msg-123': edit })
				);
				expect(body.querySelector('#message_msg-123')).toHaveTextContent(
					'Updated result'
				);
				expect(arrow).toHaveClass('visible');
				newest = incoming;
				await act(async () =>
					publish(EVENT_TOPIC_NEW_CHAT_MESSAGES, { 'waba-incoming': incoming })
				);
				expect(body.querySelector('#message_incoming')).toBeNull();
				expect(arrow).toHaveClass('visible');
			}
			fireEvent.click(arrow.querySelector('button')!);
			await waitFor(() =>
				expect(body.querySelector('#message_' + newest.id)).toBeTruthy()
			);
			expect(body.querySelector('#message_msg-123')).toBeNull();
			expect(arrow).toHaveClass('invisible');
		}
	);
});
