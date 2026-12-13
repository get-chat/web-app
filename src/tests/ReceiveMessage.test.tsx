import React from 'react';
import { act, render, waitFor } from '@testing-library/react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { fetchMessages } from '@src/api/messagesApi';
import { fromIncomingMessageWabaPayload } from '@src/helpers/MessageHelper';
import { TestProviders } from '@src/__mocks__/test-utils';
import ChatView from '@src/components/Main/Chat/ChatView/ChatView';
import {
	EVENT_TOPIC_GO_TO_MSG_ID,
	EVENT_TOPIC_NEW_CHAT_MESSAGES,
} from '@src/Constants';
import { Message, MessageType } from '@src/types/messages';
import ChatMessageList from '@src/interfaces/ChatMessageList';

jest.mock('pubsub-js');
const { mockSubscribe } = require('pubsub-js');

// Keep the test focused on the message list.
jest.mock('@src/components/VoiceRecord/VoiceRecord');
jest.mock('@src/components/ChatHeader', () => () => null);
jest.mock('@src/components/ChatFooter', () => () => null);
jest.mock('@src/hooks/useMBAStatus');

// Mock API
jest.mock('@src/api/chatsApi');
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

		// Setup default mock for subscribe
		mockSubscribe.mockImplementation((topic: any, handler: any) => {
			if (topic === EVENT_TOPIC_NEW_CHAT_MESSAGES) {
				return 'mock-token';
			}
			return 'mock-token';
		});
	});

	it('should handle new incoming messages correctly', async () => {
		// Prepare
		const testMessage: Message = {
			id: 'msg-123',
			waba_payload: {
				id: 'waba-123',
				type: MessageType.text,
				text: { body: 'Hello from test' },
				wa_id: '1234567890',
				timestamp: '0',
			},
			from_us: false,
			received: false,
			customer_wa_id: '1234567890',
			tags: [],
			chat_tags: [],
			is_failed: false,
		};

		const testMessages: ChatMessageList = {
			'waba-123': testMessage,
		};

		// Mock useParams to return a waId
		jest.mock('react-router-dom', () => ({
			...jest.requireActual('react-router-dom'),
			useParams: () => ({ waId: '1234567890' }),
		}));

		// Act
		const { container } = await act(async () => {
			return render(
				<TestProviders>
					<ChatView {...mockProps} />
				</TestProviders>
			);
		});

		await act(async () => {
			const handler = mockSubscribe.mock.calls.find(
				(call: any) => call[0] === EVENT_TOPIC_NEW_CHAT_MESSAGES
			)?.[1];
			if (handler) {
				handler(EVENT_TOPIC_NEW_CHAT_MESSAGES, testMessages);
			}
		});

		// Assert
		expect(mockSubscribe).toHaveBeenCalledWith(
			EVENT_TOPIC_NEW_CHAT_MESSAGES,
			expect.any(Function)
		);
	});

	it.each([
		{ onFirstPage: true, changeSelection: false },
		{ onFirstPage: false, changeSelection: false },
		{ onFirstPage: false, changeSelection: true },
	])(
		'positions the selected message (on first page: $onFirstPage, selection changed: $changeSelection)',
		async ({ onFirstPage, changeSelection }) => {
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
			let release!: () => void;
			const pending = new Promise<void>((resolve) => {
				release = resolve;
			});
			requests.mockImplementation(async ({ before_time, since_time }) => {
				if (changeSelection && since_time) await pending;
				const page = onFirstPage || since_time ? [match, latest] : [latest];
				const results = before_time ? [] : page;
				return { results, count: results.length, next: null, previous: null };
			});

			const entry = (
				<Navigate to="/chat/1234567890" state={{ goToMessage: target }} />
			);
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
			if (changeSelection) {
				await waitFor(() =>
					expect(
						requests.mock.calls.some(([params]) => params.since_time)
					).toBe(true)
				);
				const handler = mockSubscribe.mock.calls
					.filter(([topic]: [string]) => topic === EVENT_TOPIC_GO_TO_MSG_ID)
					.pop()[1];
				await act(async () => {
					handler(EVENT_TOPIC_GO_TO_MSG_ID, latest);
					release();
				});
				expect(body.querySelector('[data-blink]')?.id).toBe('message_latest');
				expect(body.querySelector('#message_msg-123')).toBeNull();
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
});
