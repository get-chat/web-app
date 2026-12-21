import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { AxiosError } from 'axios';
import { fetchOverviewNumbers } from '@src/api/overviewApi';
import InboxList from '@src/components/InboxSwitcher/InboxList';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from '@src/components/ui/dialog';
import { Spinner } from '@src/components/ui/spinner';
import useInboxSwitch from '@src/hooks/useInboxSwitch';
import { OverviewNumber } from '@src/types/overview';
import { Tenant } from '@src/types/tenants';

interface Props {
	clientId: string;
	open: boolean;
	onClose: () => void;
	// This tab's number, and whether this account may start chats in it
	tabTenantId?: string;
	canStartInTab: boolean;
	// This tab's number was picked: the new chat starts here
	onPickTabNumber: () => void;
}

/*
 * "New chat" in the all-numbers mode (PTSS-588): which number the chat starts
 * from. Another number than this tab's opens its inbox with the new chat, so
 * only that number's templates are offered and the message goes out from it.
 * Read-only numbers cannot send, and are left out, as is this tab's number
 * when this account may not start chats in it.
 */
const NewChatNumberDialog: React.FC<Props> = ({
	clientId,
	open,
	onClose,
	tabTenantId,
	canStartInTab,
	onPickTabNumber,
}) => {
	const { t } = useTranslation();
	const { openInNumber } = useInboxSwitch();
	const [numbers, setNumbers] = useState<OverviewNumber[]>();
	const [pendingId, setPendingId] = useState<string>();

	useEffect(() => {
		if (!open) return;
		let isCancelled = false;
		setNumbers(undefined);
		fetchOverviewNumbers(clientId)
			.then((view) => {
				if (isCancelled) return;
				setNumbers(
					view.numbers.filter(
						(number) =>
							number.access_mode !== 'read_only' &&
							(canStartInTab || number.id !== tabTenantId)
					)
				);
			})
			.catch((error) => {
				if (isCancelled) return;
				console.error(error);
				toast.error(t('This inbox could not be opened. Please try again.'));
				onClose();
			});
		return () => {
			isCancelled = true;
		};
	}, [open, clientId, tabTenantId, canStartInTab]);

	const pick = async (number: Tenant) => {
		if (number.id === tabTenantId) {
			onClose();
			onPickTabNumber();
			return;
		}
		setPendingId(number.id);
		try {
			if ((await openInNumber(number.id, '/main', true)) === 'cancelled') {
				setPendingId(undefined);
			}
		} catch (error: any | AxiosError) {
			setPendingId(undefined);
			console.error(error);
			toast.error(
				error?.response?.data?.reason ??
					t('This inbox could not be opened. Please try again.')
			);
		}
	};

	return (
		<Dialog
			open={open}
			onOpenChange={(isOpen) => !isOpen && !pendingId && onClose()}
		>
			<DialogContent size="xs" className="overflow-hidden p-0">
				<DialogHeader className="px-5 pt-5">
					<DialogTitle>{t('New chat')}</DialogTitle>
					<DialogDescription className="text-[14px]">
						{t('Which number should the chat start from?')}
					</DialogDescription>
				</DialogHeader>
				{!numbers && (
					<div className="flex justify-center p-8">
						<Spinner size={24} className="text-primary" />
					</div>
				)}
				{numbers?.length === 0 && (
					<p className="px-5 pb-5 text-[14px] text-ink/60">
						{t('No results found.')}
					</p>
				)}
				{!!numbers?.length && (
					<InboxList
						tenants={numbers}
						currentTenantId={tabTenantId}
						pendingTenantId={pendingId}
						onSelect={pick}
						listClassName="max-h-[360px]"
					/>
				)}
			</DialogContent>
		</Dialog>
	);
};

export default NewChatNumberDialog;
