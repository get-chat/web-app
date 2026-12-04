import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import BlockContactDialog from '@src/components/BlockContactDialog';
import { Button } from '@src/components/ui/button';

interface Props {
	waId: string;
	name: string;
	// Whether this user may unblock: else the notice only explains
	canUnblock: boolean;
	onUnblocked: () => void;
}

/**
 * Takes the composer's place in the chat of a contact the business blocked:
 * WhatsApp delivers no message to a blocked user.
 */
const ContactBlockedFooter: React.FC<Props> = ({
	waId,
	name,
	canUnblock,
	onUnblocked,
}) => {
	const { t } = useTranslation();
	const [isDialogVisible, setDialogVisible] = useState(false);

	return (
		<div
			className="flex items-center justify-center gap-3 border-l border-[lightgray] bg-[#f2edea] px-5 py-3.75 text-center text-[14px] text-[#736054]"
			data-test-id="contact-blocked-footer"
		>
			<span>{t('You blocked this contact, so messages cannot be sent.')}</span>
			{canUnblock && (
				<>
					<Button
						variant="outline"
						color="neutral"
						size="sm"
						onClick={() => setDialogVisible(true)}
					>
						{t('Unblock')}
					</Button>
					<BlockContactDialog
						open={isDialogVisible}
						waId={waId}
						name={name}
						isBlocked
						onChange={(isBlocked) => !isBlocked && onUnblocked()}
						onClose={() => setDialogVisible(false)}
					/>
				</>
			)}
		</div>
	);
};

export default ContactBlockedFooter;
