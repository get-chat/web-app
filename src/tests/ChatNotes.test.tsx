import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TestProviders } from '@src/__mocks__/test-utils';
import ChatFooter from '@src/components/ChatFooter/ChatFooter';
import { sendComposing } from '@src/lib/liveSocket';
import { User } from '@src/types/users';

jest.mock('@src/lib/liveSocket', () => ({ sendComposing: jest.fn() }));

jest.mock('@src/helpers/StorageHelper', () => ({
	...jest.requireActual('@src/helpers/StorageHelper'),
	getMessageDraft: jest.fn(),
	storeMessageDraft: jest.fn(),
	removeMessageDraft: jest.fn(),
}));

jest.mock('@src/store/hooks', () => ({
	useAppSelector: jest.fn((selector: (state: any) => any) =>
		selector({
			currentUser: { value: undefined },
			users: { value: {} },
			templates: { value: {} },
			savedResponses: { value: {} },
			pendingMessages: { value: [] },
			UI: {},
			phoneNumber: { value: '' },
			waId: { value: '' },
		})
	),
	useAppDispatch: () => jest.fn(),
}));

jest.mock('@src/hooks/useIsUserActionsRestricted', () => ({
	useIsUserActionsRestricted: jest.fn(() => false),
}));
jest.mock('@src/hooks/useIsDirectSendEnabled', () => ({
	useIsDirectSendEnabled: jest.fn(() => true),
}));

jest.mock('emoji-mart', () => ({ Emoji: () => '', NimblePicker: () => null }));
jest.mock('@src/components/VoiceRecord', () => () => null);
jest.mock('@src/components/ContactsModal', () => () => null);
jest.mock('@src/components/LocationModal', () => () => null);
jest.mock('@src/components/QuickActionsMenu', () => () => null);

const WA_ID = '905383192532';

const users = [
	{ id: 2, username: 'anna', first_name: 'Anna', last_name: 'Ek' },
	{ id: 3, username: 'bob', first_name: '', last_name: '' },
] as User[];

const renderFooter = (
	props: Partial<React.ComponentProps<typeof ChatFooter>>
) =>
	render(
		<TestProviders>
			<ChatFooter
				waId={WA_ID}
				isExpired={false}
				input=""
				setInput={jest.fn()}
				sendMessage={jest.fn()}
				setSelectedFiles={jest.fn()}
				accept=""
				setAccept={jest.fn()}
				sendHandledChosenFiles={jest.fn()}
				processCommand={jest.fn()}
				onToggleNoteMode={jest.fn()}
				mentionableUsers={users}
				{...props}
			/>
		</TestProviders>
	);

describe('ChatFooter - internal notes', () => {
	beforeEach(() => jest.clearAllMocks());

	it('writes notes only when no reply can be sent', () => {
		renderFooter({
			isNoteMode: true,
			isExpired: true,
			onToggleNoteMode: undefined,
		});
		expect(screen.getByTestId('note-mode-strip')).toBeInTheDocument();
		expect(screen.queryByTestId('note-mode-button')).not.toBeInTheDocument();
		expect(
			screen.queryByRole('button', { name: 'Back to replying' })
		).not.toBeInTheDocument();
		expect(screen.getByText('Write an internal note')).toBeInTheDocument();
	});

	it('switches to note mode from the footer', async () => {
		const onToggleNoteMode = jest.fn();
		renderFooter({ onToggleNoteMode });
		await userEvent.click(screen.getByTestId('note-mode-button'));
		expect(onToggleNoteMode).toHaveBeenCalled();
	});

	it('writes a note even while the window is closed', () => {
		const sendMessage = jest.fn();
		renderFooter({
			isNoteMode: true,
			isExpired: true,
			input: 'Call back',
			sendMessage,
		});
		expect(screen.getByTestId('note-mode-strip')).toBeInTheDocument();
		expect(
			screen.queryByText(
				'This chat has expired. You need to answer with template messages.'
			)
		).not.toBeInTheDocument();

		fireEvent.keyDown(document.getElementById('typeBox__editable')!, {
			key: 'Enter',
			keyCode: 13,
		});
		expect(sendMessage).toHaveBeenCalled();
	});

	it('says what the empty composer writes', () => {
		renderFooter({ isNoteMode: true, isExpired: true });
		expect(screen.getByText('Write an internal note')).toBeInTheDocument();
	});

	it('suggests the chat members after an @ and puts the pick in', async () => {
		const setInput = jest.fn();
		const sendMessage = jest.fn();
		renderFooter({
			isNoteMode: true,
			input: 'Ask @an',
			setInput,
			sendMessage,
		});
		const editable = document.getElementById('typeBox__editable')!;
		editable.innerHTML = 'Ask @an';

		const menu = screen.getByTestId('mention-menu');
		expect(menu.textContent).toContain('Anna Ek');
		expect(menu.textContent).not.toContain('@bob');

		// Enter picks the suggestion instead of saving the note
		fireEvent.keyDown(editable, { key: 'Enter', keyCode: 13 });
		expect(sendMessage).not.toHaveBeenCalled();
		expect(setInput).toHaveBeenCalledWith('Ask @anna&nbsp;');
	});

	it('leaves the keys of an IME composition alone', () => {
		const setInput = jest.fn();
		renderFooter({ isNoteMode: true, input: 'Ask @an', setInput });
		const editable = document.getElementById('typeBox__editable')!;
		fireEvent.keyDown(editable, { key: 'Enter', isComposing: true });
		fireEvent.keyDown(editable, { key: 'Enter', keyCode: 229 });
		expect(setInput).not.toHaveBeenCalled();
		expect(screen.getByTestId('mention-menu')).toBeInTheDocument();
	});

	it('hides the suggestions on Escape', () => {
		renderFooter({ isNoteMode: true, input: 'Ask @' });
		fireEvent.keyDown(document.getElementById('typeBox__editable')!, {
			key: 'Escape',
		});
		expect(screen.queryByTestId('mention-menu')).not.toBeInTheDocument();
	});

	it('tells the team someone is replying, but not for a note', () => {
		const { unmount } = renderFooter({});
		fireEvent.input(document.getElementById('typeBox__editable')!);
		expect(sendComposing).toHaveBeenCalledWith(WA_ID);
		unmount();

		(sendComposing as jest.Mock).mockClear();
		renderFooter({ isNoteMode: true });
		fireEvent.input(document.getElementById('typeBox__editable')!);
		expect(sendComposing).not.toHaveBeenCalled();
	});
});
