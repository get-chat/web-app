import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ChatNoteView, {
	isMentionPart,
	splitMentions,
} from '@src/components/ChatNoteView/ChatNoteView';
import { ChatNote } from '@src/types/chatNotes';
import { User } from '@src/types/users';
import { updateChatNote } from '@src/api/chatNotesApi';
import { useAppSelector } from '@src/store/hooks';
import { TooltipProvider } from '@src/components/ui/tooltip';

const renderNote = (data: ChatNote) =>
	render(
		<TooltipProvider>
			<ChatNoteView data={data} />
		</TooltipProvider>
	);

jest.mock('@src/store/hooks');
jest.mock('@src/api/chatNotesApi');
jest.mock('react-i18next', () => ({
	useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('react-moment', () => () => null);

const anna = {
	id: 5,
	username: 'anna',
	first_name: 'Anna',
	last_name: '',
} as User;
const bob = { id: 6, username: 'bob', first_name: '', last_name: '' } as User;

const note: ChatNote = {
	id: 'n1',
	wa_id: '4915',
	author: anna,
	text: 'Ask @bob, please',
	mentioned_user_ids: [6],
	created_at: 1700000000,
	edited_at: 1700000100,
	deleted_at: null,
};

const asUser = (currentUser: Partial<User>, isReadOnly = false) =>
	(useAppSelector as jest.Mock).mockImplementation((selector) =>
		selector({
			currentUser: { value: currentUser },
			users: { value: { 5: anna, 6: bob } },
			UI: { isReadOnly },
		})
	);

describe('ChatNoteView', () => {
	it('shows the author, the edited marker and the mentions', () => {
		asUser({ id: 6, profile: { role: 'user' } as User['profile'] });
		renderNote(note);
		expect(screen.getByRole('note').textContent).toContain('Anna');
		expect(screen.getByTestId('chat-note-edited')).toBeTruthy();
		expect(screen.getByText('@bob,').className).toContain('font-semibold');
		// Neither the author nor an admin
		expect(screen.queryByLabelText('Edit note')).toBeNull();
		expect(screen.queryByLabelText('Delete note')).toBeNull();
	});

	it('lets an admin delete but not edit', () => {
		asUser({ id: 7, profile: { role: 'admin' } as User['profile'] });
		renderNote(note);
		expect(screen.queryByLabelText('Edit note')).toBeNull();
		expect(screen.getByLabelText('Delete note')).toBeTruthy();
	});

	it('offers no changes in a read-only deployment', () => {
		// The author, and an admin
		asUser({ id: 5, profile: { role: 'admin' } as User['profile'] }, true);
		renderNote(note);
		expect(screen.queryByLabelText('Edit note')).toBeNull();
		expect(screen.queryByLabelText('Delete note')).toBeNull();
	});

	it('does not save on the Enter that ends an IME composition', () => {
		(updateChatNote as jest.Mock).mockClear();
		asUser({ id: 5, profile: { role: 'user' } as User['profile'] });
		renderNote(note);
		fireEvent.click(screen.getByLabelText('Edit note'));
		const input = screen.getByRole('textbox');
		fireEvent.change(input, { target: { value: 'にほ' } });
		fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
		// Safari
		fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 });
		expect(updateChatNote).not.toHaveBeenCalled();
		expect(screen.getByRole('textbox')).toBeInTheDocument();
	});

	it('lets the author edit, with the mentions read again', async () => {
		asUser({ id: 5, profile: { role: 'user' } as User['profile'] });
		(updateChatNote as jest.Mock).mockResolvedValue({
			...note,
			text: 'Ask @bob now',
		});
		renderNote(note);
		fireEvent.click(screen.getByLabelText('Edit note'));
		const input = screen.getByRole('textbox');
		fireEvent.change(input, { target: { value: 'Ask @bob now' } });
		fireEvent.keyDown(input, { key: 'Enter' });
		await waitFor(() =>
			expect(updateChatNote).toHaveBeenCalledWith('n1', {
				text: 'Ask @bob now',
				mentioned_user_ids: [6],
			})
		);
	});
});

describe('splitMentions', () => {
	it('marks only the usernames of mentioned users', () => {
		const parts = splitMentions('Hi @bob and @zed', ['bob']);
		expect(parts.filter((part) => isMentionPart(part, ['bob']))).toEqual([
			'@bob',
		]);
	});
});
