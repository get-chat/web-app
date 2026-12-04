import React from 'react';
import { useTranslation } from 'react-i18next';
import ConfirmDialog from '@src/components/WhatsAppGroups/ConfirmDialog';
import { blockContact, unblockContact } from '@src/api/contactsApi';
import { getBlockErrorMessage } from '@src/helpers/PersonHelper';

interface Props {
	open: boolean;
	waId: string;
	name: string;
	// What the contact is now: the dialog offers the other
	isBlocked: boolean;
	onChange: (isBlocked: boolean) => void;
	onClose: () => void;
}

/**
 * Asks before blocking a contact in WhatsApp, or unblocking it, and does it.
 * A failure is shown with WhatsApp's reason and changes nothing.
 */
const BlockContactDialog: React.FC<Props> = ({
	open,
	waId,
	name,
	isBlocked,
	onChange,
	onClose,
}) => {
	const { t } = useTranslation();

	const confirm = async () => {
		try {
			if (isBlocked) {
				await unblockContact(waId);
				onChange(false);
				window.displaySuccess(t('Contact unblocked.'));
			} else {
				await blockContact(waId);
				onChange(true);
				window.displaySuccess(t('Contact blocked.'));
			}
		} catch (error: any) {
			window.displayCustomError(
				getBlockErrorMessage(
					error,
					isBlocked
						? t('The contact could not be unblocked.')
						: t('The contact could not be blocked.')
				)
			);
		}
	};

	return (
		<ConfirmDialog
			open={open}
			title={
				isBlocked
					? t('Unblock %s?', { postProcess: 'sprintf', sprintf: [name] })
					: t('Block %s?', { postProcess: 'sprintf', sprintf: [name] })
			}
			description={
				isBlocked
					? t('This contact will be able to message you again.')
					: t(
							'This contact will no longer be able to message you. WhatsApp only allows blocking contacts who messaged you in the last 24 hours.'
					  )
			}
			confirmLabel={isBlocked ? t('Unblock') : t('Block')}
			isDestructive={!isBlocked}
			onConfirm={confirm}
			onClose={onClose}
		/>
	);
};

export default BlockContactDialog;
