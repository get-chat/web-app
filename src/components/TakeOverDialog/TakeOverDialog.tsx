import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@src/components/ui/button';
import {
	Dialog,
	DialogBody,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@src/components/ui/dialog';
import SmartToyIcon from '@src/components/icons/SmartToy';

interface Props {
	open: boolean;
	onConfirm: () => Promise<unknown> | void;
	onClose: () => void;
}

/** Asks before a reply takes a chat over from Meta Business Agent */
const TakeOverDialog: React.FC<Props> = ({ open, onConfirm, onClose }) => {
	const { t } = useTranslation();
	const [isBusy, setBusy] = useState(false);

	const confirm = async () => {
		setBusy(true);
		try {
			await onConfirm();
		} finally {
			setBusy(false);
			onClose();
		}
	};

	return (
		<Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
			<DialogContent size="xs">
				<DialogHeader>
					<DialogTitle className="flex items-center gap-2.5">
						{/* The agent's colours, as on its pill in the chat header */}
						<span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-warning-soft">
							<SmartToyIcon className="size-4.5! text-warning!" />
						</span>
						{t('Take over from the AI agent?')}
					</DialogTitle>
				</DialogHeader>
				<DialogBody>
					<DialogDescription className="text-[14px]">
						{t(
							'The AI agent is answering this chat. Sending this message takes the chat over and the agent stops answering. Send anyway?'
						)}
					</DialogDescription>
				</DialogBody>
				<DialogFooter>
					<Button variant="ghost" color="neutral" onClick={onClose}>
						{t('Cancel')}
					</Button>
					<Button
						variant="solid"
						color="primary"
						loading={isBusy}
						onClick={confirm}
						data-testid="take-over-confirm"
					>
						{t('Send')}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
};

export default TakeOverDialog;
