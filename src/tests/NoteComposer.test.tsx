import React, { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { TestProviders } from '@src/__mocks__/test-utils';
import ChatFooter from '@src/components/ChatFooter/ChatFooter';
import useChat from '@src/components/Main/Chat/ChatView/useChat';

/**
 * The real composer on the real draft state: what is typed as a note never
 * becomes a reply, and the other way round.
 */

jest.mock('@src/lib/liveSocket', () => ({ sendComposing: jest.fn() }));

const mockDrafts: { [waId: string]: string } = {};
jest.mock('@src/helpers/StorageHelper', () => ({
	...jest.requireActual('@src/helpers/StorageHelper'),
	getMessageDraft: (waId: string) => mockDrafts[waId],
	storeMessageDraft: (waId: string, draft: string) => {
		if (draft.trim()) mockDrafts[waId] = draft;
		else delete mockDrafts[waId];
	},
	removeMessageDraft: (waId: string) => delete mockDrafts[waId],
}));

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
	useAppDispatch: () => jest.fn(),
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
jest.mock('@src/components/QuickActionsMenu', () => () => (
	<div data-testid="quick-actions-menu" />
));

// Stands in for the recorder: starts and sends on a click
const mockVoiceRecord = jest.fn();
jest.mock('@src/components/VoiceRecord', () => (props: any) => {
	mockVoiceRecord(props);
	return (
		<button
			data-testid="start-recording"
			onClick={() => props.setRecording(true)}
		/>
	);
});

const A = '905383192532';
const B = '491511234567';

const Harness: React.FC<{ waId: string; isNoteOnly?: boolean }> = ({
	waId,
	isNoteOnly = false,
}) => {
	const [isChosen, setChosen] = useState(false);
	const isNoteMode = isChosen || isNoteOnly;
	const { input, setInput } = useChat({
		waId,
		isLoaded: true,
		setExpired: jest.fn(),
		handleIfUnauthorized: jest.fn(),
		MESSAGES_PER_PAGE: 30,
		isNoteMode,
	});
	return (
		<TestProviders>
			<output data-testid="state">{input}</output>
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
				isNoteMode={isNoteMode}
				onToggleNoteMode={
					isNoteOnly ? undefined : () => setChosen((value) => !value)
				}
			/>
		</TestProviders>
	);
};

const box = () => document.getElementById('typeBox__editable')!;
const state = () => screen.getByTestId('state').textContent;
const type = (text: string) => {
	box().innerHTML = text;
	fireEvent.input(box());
	act(() => {
		jest.advanceTimersByTime(400);
	});
};
const toggle = () => fireEvent.click(screen.getByTestId('note-mode-button'));

describe('Composer switching between replies and notes', () => {
	beforeEach(() => {
		jest.useFakeTimers();
		mockVoiceRecord.mockClear();
		Object.keys(mockDrafts).forEach((key) => delete mockDrafts[key]);
	});
	afterEach(() => jest.useRealTimers());

	it('brings the reply back into the box, not the note', () => {
		render(<Harness waId={A} />);
		type('Hello');
		toggle();
		expect(box().innerHTML).toBe('');
		type('customer is difficult');
		toggle();
		expect(state()).toBe('Hello');
		expect(box().innerHTML).toBe('Hello');
		expect(mockDrafts[A]).toBe('Hello');
	});

	it('drops the note when there is no reply to bring back', () => {
		render(<Harness waId={A} />);
		toggle();
		type('customer is difficult');
		toggle();
		expect(state()).toBe('');
		expect(box().innerHTML).toBe('');
		expect(mockDrafts[A]).toBeUndefined();
	});

	it('ignores a keystroke still being read when the mode changes', () => {
		render(<Harness waId={A} />);
		type('Hello');
		toggle();
		box().innerHTML = 'customer is difficult';
		fireEvent.input(box());
		// Within the 5 ms the footer waits before reading the box
		toggle();
		act(() => {
			jest.advanceTimersByTime(400);
		});
		expect(state()).toBe('Hello');
		expect(box().innerHTML).toBe('Hello');
		expect(mockDrafts[A]).toBe('Hello');
	});

	it('keeps reply drafts out of a notes-only composer on a chat switch', () => {
		mockDrafts[B] = 'Your order ships tomorrow';
		const { rerender } = render(<Harness waId={A} isNoteOnly />);
		rerender(<Harness waId={B} isNoteOnly />);
		expect(state()).toBe('');
		expect(box().innerHTML).toBe('');
		expect(mockDrafts[B]).toBe('Your order ships tomorrow');
	});

	it('opens a chat with its reply draft, and keeps each chat its own', () => {
		mockDrafts[B] = 'Your order ships tomorrow';
		const { rerender } = render(<Harness waId={A} />);
		type('Hello');
		rerender(<Harness waId={B} />);
		expect(box().innerHTML).toBe('Your order ships tomorrow');
		rerender(<Harness waId={A} />);
		expect(box().innerHTML).toBe('Hello');
	});

	it('does not open Quick Actions for a note that starts with a slash', () => {
		render(<Harness waId={A} />);
		type('/');
		expect(screen.getByTestId('quick-actions-menu')).toBeInTheDocument();
		toggle();
		expect(screen.queryByTestId('quick-actions-menu')).toBeNull();
		type('/');
		expect(screen.queryByTestId('quick-actions-menu')).toBeNull();
	});

	it('cannot switch to a note while recording', () => {
		render(<Harness waId={A} />);
		fireEvent.click(screen.getByTestId('start-recording'));
		expect(screen.getByTestId('note-mode-button')).toBeDisabled();
	});

	it('tells the recorder to stop when only notes can be written', () => {
		const { rerender } = render(<Harness waId={A} />);
		fireEvent.click(screen.getByTestId('start-recording'));
		rerender(<Harness waId={A} isNoteOnly />);
		expect(mockVoiceRecord).toHaveBeenLastCalledWith(
			expect.objectContaining({ isDisabled: true })
		);
		expect(screen.getByTestId('start-recording').parentElement).toHaveClass(
			'hidden'
		);
	});
});
