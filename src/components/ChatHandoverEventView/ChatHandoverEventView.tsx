import React from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { ChatHandoverEvent } from '@src/types/chatHandover';
import ChatEvent from '@src/components/ChatEvent';
import SmartToyIcon from '@src/components/icons/SmartToy';
import { isAgentHandoverToTeam } from '@src/helpers/MessageHelper';

// 'customer_request' -> 'Customer request'
export const humanizeHandoverReason = (reason: string) => {
	const words = reason.replace(/_/g, ' ').trim();
	return words.charAt(0).toUpperCase() + words.slice(1);
};

const BULLET = /^\s*[*\-•]\s+/;

// The agent writes its summary as '* ' bullets, one per line: a list then,
// the text as it came otherwise
export const getSummaryItems = (summary: string) => {
	const lines = summary
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean);
	return lines.length > 0 && lines.every((line) => BULLET.test(line))
		? lines.map((line) => line.replace(BULLET, ''))
		: undefined;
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
	const reason = isFromAgent ? data.reason?.trim() : undefined;
	const summary = isFromAgent ? data.summary?.trim() : undefined;
	const summaryItems = summary ? getSummaryItems(summary) : undefined;

	// The summary as a note tucked under the event, like an assignment's
	// reason, in the agent's colours. Plain text children: React escapes them
	const note = summary ? (
		<div className="drop-shadow-warning-note">
			<div
				role="note"
				aria-label={t('Summary')}
				className="rounded-b-[10px] bg-warning-faint px-2.5 pt-4.5 pb-2.5 text-start text-ink/80"
				data-testid="handover-summary"
			>
				<div className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-warning">
					<SmartToyIcon className="size-3.5! shrink-0 text-warning!" />
					{t('Summary')}
				</div>
				{summaryItems ? (
					<ul
						className="list-disc space-y-0.5 ps-4 leading-[17px] break-words marker:text-warning-strong"
						dir="auto"
					>
						{summaryItems.map((item, index) => (
							<li key={index}>{item}</li>
						))}
					</ul>
				) : (
					<div
						className="leading-[17px] break-words whitespace-pre-line"
						dir="auto"
					>
						{summary}
					</div>
				)}
			</div>
		</div>
	) : undefined;

	return (
		<ChatEvent timestamp={data.timestamp} note={note}>
			<div className="flex items-center gap-1">
				<SmartToyIcon className="size-3.5! shrink-0 text-warning!" />
				<span>{text}</span>
			</div>
			{reason && (
				<span
					className="mt-1 mb-0.5 inline-flex rounded-full bg-warning-soft px-2 py-px text-[11px] font-medium text-warning"
					title={t('Reason')}
					data-testid="handover-reason"
				>
					{humanizeHandoverReason(reason)}
				</span>
			)}
		</ChatEvent>
	);
};

export default ChatHandoverEventView;
