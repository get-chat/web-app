import React from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { ChatAssignmentEvent } from '@src/types/chatAssignment';
import ChatEvent from '@src/components/ChatEvent';

interface Props {
	data: ChatAssignmentEvent;
}

const ChatAssignmentEventView: React.FC<Props> = ({ data }) => {
	const { t } = useTranslation();

	// Why the assignment changed, as a note tucked under the event. A plain
	// text child, not a Trans value: React escapes it, and markup-like text in
	// it is not parsed as translation tags
	const note = data.description ? (
		<div className="drop-shadow-[0_2px_1.5px_rgb(120_90_20/0.22)]">
			<div
				role="note"
				aria-label={t('Reason')}
				className="relative rounded-[6px] bg-[#fff5c9] px-2.5 pt-4.5 pb-2.5 text-start [clip-path:polygon(0_0,100%_0,100%_calc(100%-10px),calc(100%-10px)_100%,0_100%)] after:absolute after:inset-e-0 after:bottom-0 after:size-2.5 after:bg-[linear-gradient(to_bottom_right,#ecd682_50%,transparent_50%)] after:content-['']"
			>
				<div
					className="bg-[repeating-linear-gradient(transparent_0_17px,rgb(190_150_40/0.28)_17px_18px)] leading-[18px] break-words whitespace-pre-wrap text-ink/80"
					dir="auto"
				>
					{data.description}
				</div>
			</div>
		</div>
	) : undefined;

	return (
		<ChatEvent timestamp={data.timestamp} note={note}>
			{data.done_by ? (
				<div>
					<Trans
						values={{
							postProcess: 'sprintf',
							sprintf: [data.done_by?.username ?? 'a user'],
						}}
					>
						<span className="font-semibold">%s</span> has changed chat
						assignments.
					</Trans>
				</div>
			) : (
				<div>{t('Chat assignments were changed.')}</div>
			)}

			{data.assigned_to_user_set && (
				<div>
					<Trans
						values={{
							postProcess: 'sprintf',
							sprintf: [data.assigned_to_user_set.username],
						}}
					>
						assigned to user: <span className="font-semibold">%s</span>
					</Trans>
				</div>
			)}

			{data.assigned_group_set && (
				<div>
					<Trans
						values={{
							postProcess: 'sprintf',
							sprintf: [data.assigned_group_set.name],
						}}
					>
						assigned to group: <span className="font-semibold">%s</span>
					</Trans>
				</div>
			)}

			{data.assigned_to_user_was_cleared && (
				<div>{t('cleared assigned user')}</div>
			)}

			{data.assigned_group_was_cleared && (
				<div>{t('cleared assigned group')}</div>
			)}
		</ChatEvent>
	);
};

export default ChatAssignmentEventView;
