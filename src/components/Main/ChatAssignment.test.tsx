import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ChatAssignment from './ChatAssignment';
import { updateChatAssignment } from '@src/api/chatAssignmentApi';

/** The dialog sends the optional reason along with the assignment */

jest.mock('@src/store/hooks', () => ({
	useAppSelector: (selector: (state: any) => any) =>
		selector({
			users: { value: {} },
			currentUser: { value: { id: 1, profile: { role: 'admin' } } },
		}),
}));

jest.mock('@src/api/groupsApi', () => ({
	fetchGroups: jest.fn().mockResolvedValue({ results: [] }),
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
