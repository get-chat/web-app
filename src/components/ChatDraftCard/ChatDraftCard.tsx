import React, { useState } from 'react';
import Moment from 'react-moment';
import { useTranslation } from 'react-i18next';
import { ChatDraft } from '@src/types/chatDrafts';
import { getCalendarNormal } from '@src/helpers/DateHelper';
import { getUserDisplayName } from '@src/helpers/ChatNoteHelper';
import BidiText from '@src/components/BidiText';
import EditIcon from '@src/components/icons/Edit';
import { Button } from '@src/components/ui/button';

interface Props {
	draft: ChatDraft;
	// The customer or the team wrote since
	isOutdated: boolean;
	// Why it cannot be put into the composer now, if it cannot
	blockedReason?: string;
	// None in an inbox the user only reads
	onUse?: () => void;
	onDiscard?: () => Promise<void>;
}

/** A reply prepared for the chat, above the composer: nothing is sent until someone does */
const ChatDraftCard: React.FC<Props> = ({
	draft,
	isOutdated,
	blockedReason,
	onUse,
	onDiscard,
}) => {
	const { t } = useTranslation();
	const [isDiscarding, setDiscarding] = useState(false);

	const discard = async () => {
		setDiscarding(true);
		try {
			await onDiscard?.();
		} catch (error) {
			console.error(error);
			window.displayCustomError(t('The draft could not be discarded.'));
		} finally {
			setDiscarding(false);
		}
	};

	return (
		<div className="border-s border-[lightgray] px-5 py-2 max-md:border-s-0 max-md:px-2.5">
			<section
				aria-label={t('Draft reply')}
				className="rounded-[10px] border border-ink/10 bg-white px-3 py-2 text-[13px]"
				data-testid="chat-draft"
			>
				<div className="flex items-center gap-1.5 text-[11px] text-ink/60">
					<EditIcon className="size-3.5! shrink-0 text-primary!" />
					<span className="shrink-0 font-semibold text-primary">
						{t('Draft reply')}
					</span>
					<span className="truncate font-semibold text-ink/70">
						<BidiText>
							{draft.saved_by
								? getUserDisplayName(draft.saved_by)
								: t('Deleted user')}
						</BidiText>
					</span>
					<Moment
						className="shrink-0"
						date={draft.saved_at}
						calendar={getCalendarNormal()}
						unix
					/>
				</div>

				<div
					className="my-1.5 max-h-32 overflow-y-auto break-words whitespace-pre-wrap text-ink/80"
					dir="auto"
				>
					{draft.text}
				</div>

				<div className="flex items-center gap-1.5">
					<div className="flex-1 text-[12px] text-ink/60">
						{isOutdated && (
							<p className="mb-0 text-warning">
								{t('There are newer messages than this draft.')}
							</p>
						)}
						{onUse && blockedReason && <p className="mb-0">{blockedReason}</p>}
					</div>
					{onDiscard && (
						<Button
							type="button"
							variant="ghost"
							color="secondary"
							size="sm"
							disabled={isDiscarding}
							onClick={discard}
						>
							{t('Discard')}
						</Button>
					)}
					{onUse && (
						<Button
							type="button"
							color="primary"
							size="sm"
							disabled={isDiscarding || Boolean(blockedReason)}
							onClick={onUse}
						>
							{t('Use')}
						</Button>
					)}
				</div>
			</section>
		</div>
	);
};

export default ChatDraftCard;
