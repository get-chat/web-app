import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ContactBlockedFooter from './ContactBlockedFooter';
import { unblockContact } from '@src/api/contactsApi';

jest.mock('@src/api/contactsApi', () => ({
	blockContact: jest.fn(),
	unblockContact: jest.fn(() => Promise.resolve()),
}));

const notice = 'You blocked this contact, so messages cannot be sent.';

describe('ContactBlockedFooter', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		window.displaySuccess = jest.fn();
		window.displayCustomError = jest.fn();
	});

	it('unblocks from the notice', async () => {
		const onUnblocked = jest.fn();
		render(
			<ContactBlockedFooter
				waId="905383192532"
				name="Ayşe"
				canUnblock
				onUnblocked={onUnblocked}
			/>
		);
		expect(screen.getByText(notice)).toBeInTheDocument();

		fireEvent.click(screen.getByRole('button', { name: 'Unblock' }));
		// The dialog's own Unblock button
		const buttons = await screen.findAllByRole('button', { name: 'Unblock' });
		fireEvent.click(buttons[buttons.length - 1]);

		await waitFor(() => expect(onUnblocked).toHaveBeenCalled());
		expect(unblockContact).toHaveBeenCalledWith('905383192532');
	});

	it('only explains to a user who may not unblock', () => {
		render(
			<ContactBlockedFooter
				waId="905383192532"
				name="Ayşe"
				canUnblock={false}
				onUnblocked={jest.fn()}
			/>
		);
		expect(screen.getByText(notice)).toBeInTheDocument();
		expect(screen.queryByRole('button')).not.toBeInTheDocument();
	});
});
