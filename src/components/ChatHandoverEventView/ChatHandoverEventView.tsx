import React from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { ChatHandoverEvent } from '@src/types/chatHandover';
import ChatEvent from '@src/components/ChatEvent';
import { isAgentHandoverToTeam } from '@src/helpers/MessageHelper';

// 'customer_request' -> 'Customer request'
export const humanizeHandoverReason = (reason: string) => {
	const words = reason.replace(/_/g, ' ').trim();
	return words.charAt(0).toUpperCase() + words.slice(1);
};

interface Props {
	data: ChatHandoverEvent;
}

/** Control of the chat passed between Meta Business Agent and the team */
const ChatHandoverEventView: React.FC<Props> = ({ data }) => {
	const { t } = useTranslation();
	const username = data.done_by?.username;

	let text;
	if (data.controller === 'mba') {
		text = username ? (
			<Trans values={{ postProcess: 'sprintf', sprintf: [username] }}>
				<span className="font-semibold">%s</span> handed the chat over to the AI
				agent.
			</Trans>
		) : (
			t('The AI agent took over the chat.')
		);
	} else {
		text = username ? (
			<Trans values={{ postProcess: 'sprintf', sprintf: [username] }}>
				<span className="font-semibold">%s</span> took over the chat from the AI
				agent.
			</Trans>
		) : (
			t('The AI agent handed the chat over to the team.')
		);
	}

	// Why the agent handed the chat to the team, and its summary of the
	// conversation so far
	const isFromAgent = isAgentHandoverToTeam(data);
	const reason = isFromAgent && data.reason?.trim();
	const summary = isFromAgent && data.summary?.trim();

	return (
		<ChatEvent timestamp={data.timestamp}>
			<div>{text}</div>
			{reason && (
				<div className="mt-1" data-testid="handover-reason">
					<span className="font-semibold">{t('Reason')}:</span>{' '}
					{humanizeHandoverReason(reason)}
				</div>
			)}
			{summary && (
				<div
					className="mt-1 max-w-[480px] self-stretch text-left"
					data-testid="handover-summary"
				>
					<div className="font-semibold">{t('Summary')}</div>
					<div className="whitespace-pre-line break-words">{summary}</div>
				</div>
			)}
		</ChatEvent>
	);
};

export default ChatHandoverEventView;
