import React from 'react';
import { useTranslation } from 'react-i18next';
import Moment from 'react-moment';
import BidiText from '@src/components/BidiText';
import CustomAvatar from '@src/components/CustomAvatar';
import GroupsIcon from '@src/components/icons/Groups';
import ChatDraftLabel from '@src/components/ChatDraftLabel';
import InboxAvatar from '@src/components/InboxSwitcher/InboxAvatar';
import { getInboxTitle } from '@src/components/InboxSwitcher/InboxList';
import ChatMessageShortContent from '@src/components/Main/Chat/ChatMessage/ChatMessageShortContent';
import { Spinner } from '@src/components/ui/spinner';
import {
	getChatContactName,
	getLastMessageTimestamp,
	isLastMessageOutgoing,
} from '@src/helpers/ChatHelper';
import { getCalendarShort } from '@src/helpers/DateHelper';
import { getMessageCaption } from '@src/helpers/MessageHelper';
import { cn } from '@src/lib/utils';
import { MessageType } from '@src/types/messages';
import { OverviewChat } from '@src/types/overview';

interface Props {
	chat: OverviewChat;
	// The chat open in this tab
	isActive: boolean;
	isReadOnly: boolean;
	// This chat's inbox is being opened
	isOpening: boolean;
	isDisabled: boolean;
	onOpen: (chat: OverviewChat) => void;
}

// A chat of the all-numbers mode's list: the chat list's row, with the number
// it belongs to
const AllNumbersChatRow: React.FC<Props> = ({
	chat,
	isActive,
	isReadOnly,
	isOpening,
	isDisabled,
	onOpen,
}) => {
	const { t } = useTranslation();
	const name = getChatContactName(chat);
	const timestamp = getLastMessageTimestamp(chat);
	const payload = chat.last_message?.waba_payload;

	return (
		<button
			type="button"
			className={cn(
				'flex w-full cursor-pointer items-center gap-3.75 border-0 px-3.75 py-2.5 text-start [font:inherit] text-inherit outline-none! transition-[background-color] duration-150 ease-out hover:bg-gray-lighter focus-visible:bg-gray-lighter disabled:cursor-default',
				isActive ? 'bg-gray-lighter' : 'bg-white',
				isDisabled && !isOpening && 'opacity-60'
			)}
			disabled={isDisabled}
			aria-current={isActive || undefined}
			onClick={() => onOpen(chat)}
			data-testid="all-numbers-chat"
		>
			<div className="relative shrink-0">
				<CustomAvatar
					className="size-12.5"
					generateBgColorBy={chat.is_group ? undefined : name}
				>
					{chat.is_group ? (
						<GroupsIcon className="size-7!" />
					) : (
						chat.contact.initials
					)}
				</CustomAvatar>
				{chat.new_messages > 0 && (
					<div
						className="absolute -bottom-0.75 inset-s-8.25 flex min-w-4.5 items-center justify-center rounded-[10px] border border-[red] bg-[red] px-1.25 py-px text-[10px] font-semibold text-white"
						aria-label={t('Unread messages: %s', chat.new_messages)}
					>
						{chat.new_messages > 99 ? '99+' : chat.new_messages}
					</div>
				)}
			</div>

			<div className="min-w-0 flex-1">
				<div className="flex items-center justify-between gap-2">
					<h2 className="line-clamp-1 flex-1 text-[14px] font-semibold break-all">
						<BidiText>{name}</BidiText>
					</h2>
					{isOpening ? (
						<Spinner size={16} />
					) : (
						Boolean(timestamp) && (
							<Moment
								className="shrink-0 text-[10px] text-ink/60"
								date={timestamp}
								calendar={getCalendarShort()}
								unix
							/>
						)
					)}
				</div>
				<div className="text-[14px] text-ink/70">
					<ChatMessageShortContent
						className="line-clamp-1 text-ellipsis break-all"
						type={payload?.type ?? MessageType.none}
						template={payload?.template}
						buttonText={payload?.button?.text}
						interactiveButtonText={payload?.interactive?.button_reply?.title}
						text={payload?.text?.body}
						caption={getMessageCaption(chat.last_message)}
						isLastMessageFromUs={isLastMessageOutgoing(chat)}
						reaction={payload?.reaction}
					/>
				</div>
				<div className="mt-1 flex min-w-0 items-center gap-1.5 text-[12px] text-ink/60">
					<InboxAvatar
						tenant={chat.tenant}
						className="size-4 rounded-[4px] text-[7px]/none"
					/>
					<span className="truncate" data-testid="all-numbers-chat-number">
						<BidiText>{getInboxTitle(chat.tenant)}</BidiText>
					</span>
					{chat.draft && <ChatDraftLabel />}
					{isReadOnly && (
						<span className="shrink-0 rounded-full bg-ink/8 px-1.5 text-[11px] font-medium text-ink/70">
							{t('Read-only')}
						</span>
					)}
				</div>
			</div>
		</button>
	);
};

export default AllNumbersChatRow;
