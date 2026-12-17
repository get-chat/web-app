import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ChatAssignment from './ChatAssignment';
import { updateChatAssignment } from '@src/api/chatAssignmentApi';
import { fetchUsers } from '@src/api/usersApi';

/**
 * The dialog sends the optional reason along with the assignment, and shows
 * how many open chats each user has (GC-82)
 */

const mockUsers: { [key: string]: any } = {};

jest.mock('@src/store/hooks', () => ({
	useAppSelector: (selector: (state: any) => any) =>
		selector({
			users: { value: mockUsers },
			currentUser: { value: { id: 1, profile: { role: 'admin' } } },
		}),
}));

jest.mock('@src/api/groupsApi', () => ({
	fetchGroups: jest.fn().mockResolvedValue({ results: [] }),
}));

jest.mock('@src/api/usersApi', () => ({
	fetchUsers: jest.fn().mockResolvedValue({ results: [] }),
}));

jest.mock('@src/api/chatAssignmentApi', () => ({
	fetchChatAssignment: jest.fn().mockResolvedValue({
		wa_id: '905383192532',
		assigned_to_user: null,
		assigned_group: null,
	}),
	updateChatAssignment: jest.fn().mockResolvedValue({}),
}));

const renderDialog = async () => {
	render(<ChatAssignment open setOpen={jest.fn()} waId="905383192532" />);
	return screen.findByLabelText('Reason (optional)');
};

describe('ChatAssignment reason', () => {
	beforeEach(() => jest.mocked(updateChatAssignment).mockClear());

	it('sends the trimmed reason', async () => {
		fireEvent.change(await renderDialog(), {
			target: { value: '  Customer asked for billing  ' },
		});
		fireEvent.click(screen.getByText('Update'));

		await waitFor(() =>
			expect(updateChatAssignment).toHaveBeenCalledWith(
				expect.objectContaining({ description: 'Customer asked for billing' })
			)
		);
	});

	it('sends null when no reason is given', async () => {
		await renderDialog();
		fireEvent.click(screen.getByText('Update'));

		await waitFor(() =>
			expect(updateChatAssignment).toHaveBeenCalledWith(
				expect.objectContaining({ description: null })
			)
		);
	});
});

describe('ChatAssignment open chats', () => {
	const buildUser = (id: number, username: string) => ({
		id,
		username,
		groups: [],
		profile: { role: 'user' },
	});

	const openUserList = async () => {
		await renderDialog();
		// Wait for the counts, or for their failure
		await waitFor(() => expect(fetchUsers).toHaveBeenCalled());
		fireEvent.keyDown(screen.getByRole('combobox', { name: 'User' }), {
			key: 'Enter',
		});
		return screen.findAllByRole('option');
	};

	beforeAll(() => {
		// Radix scrolls the selected option into view, which jsdom lacks
		Element.prototype.scrollIntoView = jest.fn();
	});

	beforeEach(() => {
		jest.mocked(updateChatAssignment).mockClear();
		jest.mocked(fetchUsers).mockReset();
		Object.assign(mockUsers, {
			1: buildUser(1, 'ann'),
			2: buildUser(2, 'bob'),
			3: buildUser(3, 'cem'),
		});
		jest.mocked(fetchUsers).mockResolvedValue({
			results: [
				{ ...mockUsers[1], open_chats: 7, effective_max_open_chats: 20 },
				{ ...mockUsers[2], open_chats: 4, effective_max_open_chats: null },
				{ ...mockUsers[3], open_chats: 20, effective_max_open_chats: 20 },
			],
		} as any);
	});

	afterEach(() => {
		Object.keys(mockUsers).forEach((id) => delete mockUsers[id]);
	});

	it('asks for the current counts each time it opens', async () => {
		await renderDialog();

		await waitFor(() =>
			expect(fetchUsers).toHaveBeenCalledWith(expect.any(Number), true)
		);
	});

	it('shows the open chats with the maximum, or alone without one', async () => {
		await openUserList();

		expect(
			await screen.findByRole('option', { name: /ann.*7 \/ 20/ })
		).toBeInTheDocument();
		const bob = screen.getByRole('option', { name: /bob/ });
		expect(bob).toHaveTextContent('4');
		expect(bob).not.toHaveTextContent('/');
	});

	it('keeps the order of the numbers in right-to-left languages', async () => {
		await openUserList();

		expect(await screen.findByText('7 / 20')).toHaveAttribute('dir', 'ltr');
	});

	it('still lets a full user be chosen, and shows only the name then', async () => {
		await openUserList();
		const cem = await screen.findByRole('option', { name: /cem.*20 \/ 20/ });
		expect(cem).not.toHaveAttribute('aria-disabled', 'true');

		fireEvent.keyDown(cem, { key: 'Enter' });

		await waitFor(() =>
			expect(
				screen.getByRole('combobox', { name: 'User', hidden: true })
			).toHaveTextContent(/^cem$/)
		);
		fireEvent.click(screen.getByText('Update'));
		await waitFor(() =>
			expect(updateChatAssignment).toHaveBeenCalledWith(
				expect.objectContaining({ assigned_to_user: 3 })
			)
		);
	});

	it('lists the users without counts when these cannot be loaded', async () => {
		const consoleError = jest.spyOn(console, 'error').mockImplementation();
		jest.mocked(fetchUsers).mockRejectedValue(new Error('Network Error'));

		const options = await openUserList();

		expect(options.map((option) => option.textContent)).toEqual([
			'Unassigned',
			'ann',
			'bob',
			'cem',
		]);
		consoleError.mockRestore();
	});
});
