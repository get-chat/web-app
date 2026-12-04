import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import BlockContactDialog from './BlockContactDialog';
import { blockContact, unblockContact } from '@src/api/contactsApi';

jest.mock('@src/api/contactsApi', () => ({
	blockContact: jest.fn(),
	unblockContact: jest.fn(),
}));

const renderDialog = (isBlocked: boolean) => {
	const onChange = jest.fn();
	const onClose = jest.fn();
	render(
		<BlockContactDialog
			open
			waId="905383192532"
			name="Ayşe"
			isBlocked={isBlocked}
			onChange={onChange}
			onClose={onClose}
		/>
	);
	return { onChange, onClose };
};

describe('BlockContactDialog', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		window.displaySuccess = jest.fn();
		window.displayCustomError = jest.fn();
	});

	it('blocks the contact', async () => {
		(blockContact as jest.Mock).mockResolvedValue(undefined);
		const { onChange, onClose } = renderDialog(false);

		fireEvent.click(screen.getByRole('button', { name: 'Block' }));

		await waitFor(() => expect(onClose).toHaveBeenCalled());
		expect(blockContact).toHaveBeenCalledWith('905383192532');
		expect(onChange).toHaveBeenCalledWith(true);
		expect(window.displaySuccess).toHaveBeenCalledWith('Contact blocked.');
	});

	it('unblocks the contact', async () => {
		(unblockContact as jest.Mock).mockResolvedValue(undefined);
		const { onChange, onClose } = renderDialog(true);

		fireEvent.click(screen.getByRole('button', { name: 'Unblock' }));

		await waitFor(() => expect(onClose).toHaveBeenCalled());
		expect(unblockContact).toHaveBeenCalledWith('905383192532');
		expect(onChange).toHaveBeenCalledWith(false);
	});

	it("shows WhatsApp's reason and changes nothing when the block fails", async () => {
		(blockContact as jest.Mock).mockRejectedValue({
			response: {
				data: {
					block_users: {
						failed_users: [
							{ errors: [{ error_data: { details: 'Not engaged contact' } }] },
						],
					},
				},
			},
		});
		const { onChange, onClose } = renderDialog(false);

		fireEvent.click(screen.getByRole('button', { name: 'Block' }));

		await waitFor(() => expect(onClose).toHaveBeenCalled());
		expect(onChange).not.toHaveBeenCalled();
		expect(window.displayCustomError).toHaveBeenCalledWith(
			'Not engaged contact'
		);
	});
});
