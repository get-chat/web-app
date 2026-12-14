import React, { useContext, useEffect, useState } from 'react';
import { ArrowBack, MoreVert, Search } from '@src/components/icons';
import { EVENT_TOPIC_FORCE_REFRESH_CHAT } from '@src/Constants';
import PubSub from 'pubsub-js';
import { extractAvatarFromContactProviderData } from '@src/helpers/Helpers';
import { addPlus } from '@src/helpers/PhoneNumberHelper';
import WarningIcon from '@src/components/icons/Warning';
import { isMobileOnly } from 'react-device-detect';
import {
	getDisplayAssignmentAndTaggingHistory,
	setDisplayAssignmentAndTaggingHistory,
} from '@src/helpers/StorageHelper';
import { useTranslation } from 'react-i18next';
import PrintMessage from '../PrintMessage';
import AssigneeChip from '@src/components/AssigneeChip';
import useChatAssignmentAPI from '@src/hooks/api/useChatAssignmentAPI';
import AssignmentTurnedInIcon from '@src/components/icons/AssignmentTurnedIn';
import SellIcon from '@src/components/icons/Sell';
import EventNoteIcon from '@src/components/icons/EventNote';
import AccountBoxIcon from '@src/components/icons/AccountBox';
import CloseIcon from '@src/components/icons/Close';
import SettingsBackupRestoreIcon from '@src/components/icons/SettingsBackupRestore';
import { useAppDispatch, useAppSelector } from '@src/store/hooks';
import { setState } from '@src/store/reducers/UIReducer';
import { Chat } from '@src/types/chats';
import { Person } from '@src/types/persons';
import {
	canBlockPerson,
	getPersonName,
	isPersonExpired,
} from '@src/helpers/PersonHelper';
import TagsChip from '@src/components/TagsChip';
import MarketingOptOutBadge from '@src/components/MarketingOptOutBadge';
import BlockContactDialog from '@src/components/BlockContactDialog';
import BlockIcon from '@src/components/icons/Block';
import { Badge } from '@src/components/ui/badge';
import useIsTenantReadOnly from '@src/hooks/useIsTenantReadOnly';
import { AxiosError } from 'axios';
import { updateResolved } from '@src/api/chatsApi';
import DoneIcon from '@src/components/icons/Check';
import SmartToyIcon from '@src/components/icons/SmartToy';
import { AppConfigContext } from '@src/contexts/AppConfigContext';
import { useIsUserActionsRestricted } from '@src/hooks/useIsUserActionsRestricted';
import CustomAvatar from '@src/components/CustomAvatar';
import { Button } from '@src/components/ui/button';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@src/components/ui/dropdown-menu';
import { Skeleton } from '@src/components/ui/skeleton';
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from '@src/components/ui/tooltip';
import { cn } from '@src/lib/utils';
import GroupsIcon from '@src/components/icons/Groups';
import {
	getJoinApprovalModeLabel,
	getWhatsAppGroupParticipantCount,
	getWhatsAppGroupStatusLabel,
} from '@src/helpers/WhatsAppGroupHelper';

// Brown header icons
const headerIconButton = 'text-black/54 [&_svg]:text-chat-icon!';

interface Props {
	chat?: Chat;
	person?: Person;
	contactProvidersData: { [key: string]: any };
	isChatOnly: boolean | Number;
	setChatTagsVisible: (isVisible: boolean) => void;
	closeChat: () => void;
	waId: string;
	onBlockedChange: (waId: string, isBlocked: boolean) => void;
	// Whether Meta Business Agent is live on this number: the hand-back shows
	// only then
	isMBALive?: boolean;
	// Whether the agent may be answering (live, or its status unknown): the
	// AI agent mark shows then, for chats it holds
	mayMBAAnswer?: boolean;
	// Hands the chat back to Meta Business Agent; not passed when the inbox
	// can't act on chats
	onHandBackToAgent?: () => void;
	// While messages to the chat are still being sent: the agent must not
	// take the chat back before the customer has the team's last reply
	isHandBackDisabled?: boolean;
}

const ChatHeader: React.FC<Props> = ({
	chat,
	person,
	contactProvidersData,
	isChatOnly,
	setChatTagsVisible,
	closeChat,
	waId,
	onBlockedChange,
	isMBALive = false,
	mayMBAAnswer = isMBALive,
	onHandBackToAgent,
	isHandBackDisabled = false,
}) => {
	const config = useContext(AppConfigContext);

	const dispatch = useAppDispatch();

	const { t } = useTranslation();

	const { isReadOnly, hasFailedMessages, currentWhatsAppGroup } =
		useAppSelector((state) => state.UI);

	// A WhatsApp group chat: its subject is the contact's name
	const isWhatsAppGroup = Boolean(chat?.is_group);
	const whatsAppGroup = isWhatsAppGroup ? currentWhatsAppGroup : undefined;
	const participantCount = getWhatsAppGroupParticipantCount(whatsAppGroup);
	const groupStatusLabel = getWhatsAppGroupStatusLabel(
		whatsAppGroup?.status,
		t
	);

	const isUserActionsRestricted = useIsUserActionsRestricted();
	const isTenantReadOnly = useIsTenantReadOnly();

	const [isResolved, setIsResolved] = useState(false);

	useEffect(() => {
		setIsResolved(chat?.contact?.resolved ?? false);
	}, [chat]);

	const isBlocked = Boolean(person?.blocked);
	const [isBlockDialogVisible, setBlockDialogVisible] = useState(false);

	// Read-only inboxes (GC-72) and restricted users block no one
	const canBlock =
		!isReadOnly &&
		!isTenantReadOnly &&
		!isUserActionsRestricted &&
		canBlockPerson(person, isWhatsAppGroup);

	const { partialUpdateChatAssignment } = useChatAssignmentAPI();

	const showSearchMessages = () => {
		dispatch(setState({ isSearchMessagesVisible: true }));
	};

	const showContactDetails = () => {
		dispatch(setState({ isContactDetailsVisible: true }));
	};

	const showChatAssignment = () => {
		dispatch(setState({ isChatAssignmentVisible: true }));
	};

	const showChatTags = () => {
		setChatTagsVisible(true);
	};

	const toggleAssignmentAndTaggingHistory = () => {
		setDisplayAssignmentAndTaggingHistory(
			!getDisplayAssignmentAndTaggingHistory()
		);

		// Force refresh chat
		PubSub.publish(EVENT_TOPIC_FORCE_REFRESH_CHAT, true);
	};

	const updateResolvedCall = async (resolved: boolean) => {
		try {
			const data = await updateResolved(waId, {
				resolved: resolved,
			});
			setIsResolved(data.resolved);
		} catch (error: any | AxiosError) {
			console.error(error);
		}
	};

	return (
		<div
			className="flex h-(--header-height) items-center border-s border-[lightgray] bg-[#6843301f] px-[15px] max-md:z-1 max-md:border-s-0 max-md:px-2.5 max-md:py-1 max-md:shadow-[0_4px_5px_-6px_rgba(0,0,45,0.4)]"
			onDrop={(event) => event.preventDefault()}
		>
			{!isChatOnly && (
				<div className="sm:hidden">
					<Button
						variant="ghost"
						color="neutral"
						size="icon-xl"
						className={cn(headerIconButton, 'me-[5px]')}
						onClick={closeChat}
					>
						<ArrowBack />
					</Button>
				</div>
			)}

			<div
				className={cn(
					'flex flex-1 items-center overflow-hidden text-ellipsis whitespace-nowrap',
					person && 'cursor-pointer'
				)}
				onClick={person ? showContactDetails : undefined}
			>
				{!person ? (
					<>
						<Skeleton variant="circular" className="size-10" />
						<div className="ps-[15px]">
							<Skeleton className="w-[140px] text-[16px]" />
							<Skeleton className="w-[100px] text-[12px]" />
						</div>
					</>
				) : (
					<>
						<CustomAvatar
							className={cn(isPersonExpired(person) && '[&_img]:grayscale')}
							src={
								isWhatsAppGroup
									? undefined
									: extractAvatarFromContactProviderData(
											contactProvidersData[waId]
									  )
							}
							generateBgColorBy={
								!isPersonExpired(person) ? getPersonName(person) : undefined
							}
						>
							{isWhatsAppGroup ? (
								<GroupsIcon className="size-6!" />
							) : (
								person.initials
							)}
						</CustomAvatar>

						<div className="ps-[15px]">
							<PrintMessage
								as="h3"
								className="mb-0 text-base text-chat-icon-dark [&_.emoji-mart-emoji]:size-4!"
								message={
									contactProvidersData[waId]?.[0]?.name ??
									getPersonName(person) ??
									(person.wa_id && !isUserActionsRestricted
										? addPlus(person.wa_id)
										: '')
								}
							/>

							<div className="-mt-px flex items-center gap-2.5 text-[12px] max-sm:gap-1.5">
								{whatsAppGroup && (
									<span className="truncate text-chat-icon">
										{participantCount !== undefined &&
											t('%d participant', {
												count: participantCount,
												postProcess: 'sprintf',
												sprintf: [participantCount],
											}) + ' · '}
										{getJoinApprovalModeLabel(
											whatsAppGroup.join_approval_mode,
											t
										)}
									</span>
								)}

								{groupStatusLabel && (
									<span className="rounded-[10px] bg-destructive px-[5px] text-white">
										{groupStatusLabel}
									</span>
								)}

								{!isWhatsAppGroup &&
									person.wa_id &&
									!isUserActionsRestricted && (
										<span className="text-chat-icon max-sm:hidden">
											<bdi dir="ltr">{addPlus(person.wa_id)}</bdi>
										</span>
									)}

								{mayMBAAnswer && chat?.thread_controller === 'mba' && (
									// First, as what matters before sending; icon only on
									// phones, where the row is narrow
									<span
										className="inline-flex items-center gap-0.5 rounded-[10px] bg-warning-soft px-[5px] text-warning"
										title={t('AI agent')}
									>
										<SmartToyIcon className="size-3.5! text-warning!" />
										<span className="max-sm:hidden">{t('AI agent')}</span>
									</span>
								)}

								{isPersonExpired(person) && (
									<span className="rounded-[10px] bg-chat-icon px-[5px] text-white">
										{t('Expired')}
									</span>
								)}

								{isResolved && (
									<span className="rounded-[10px] bg-success-soft px-[5px] text-success">
										{t('Resolved')}
									</span>
								)}

								{person.marketing_opt_out && <MarketingOptOutBadge />}

								{isBlocked && (
									<Badge
										color="destructive"
										size="sm"
										data-test-id="contact-blocked-badge"
									>
										{t('Blocked')}
									</Badge>
								)}
							</div>
						</div>
					</>
				)}
			</div>

			<div className="flex justify-between">
				{chat && (
					<div className="me-[5px] flex items-center justify-center gap-2.5 max-sm:hidden">
						<TagsChip
							className="bg-chat-bg"
							waId={waId}
							showChatTagsList={showChatTags}
						/>

						<AssigneeChip
							className="bg-chat-bg"
							assigneeType="user"
							name={chat.assigned_to_user?.username}
							secondaryName={chat.assigned_group?.name}
							assignedUserId={chat.assigned_to_user?.id}
							assignedGroupId={chat.assigned_group?.id}
							isActionable={!isReadOnly}
							onAction={(userId, groupId) => {
								partialUpdateChatAssignment(waId, userId, groupId);
							}}
						/>
					</div>
				)}

				{isMobileOnly && hasFailedMessages && (
					<Tooltip disableHoverableContent>
						<TooltipTrigger asChild>
							<Button
								variant="ghost"
								color="neutral"
								size="icon-xl"
								className={headerIconButton}
								onClick={closeChat}
							>
								<WarningIcon className="error" />
							</Button>
						</TooltipTrigger>
						<TooltipContent>
							{t('Failed to send some messages!')}
						</TooltipContent>
					</Tooltip>
				)}
				<Button
					variant="ghost"
					color="neutral"
					size="icon-xl"
					className={headerIconButton}
					onClick={showSearchMessages}
				>
					<Search />
				</Button>

				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button
							variant="ghost"
							color="neutral"
							size="icon-xl"
							className={headerIconButton}
						>
							<MoreVert />
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end">
						<DropdownMenuItem onSelect={showContactDetails}>
							{isWhatsAppGroup ? <GroupsIcon /> : <AccountBoxIcon />}
							{isWhatsAppGroup ? t('Group info') : t('Contact details')}
						</DropdownMenuItem>
						{!isReadOnly && (
							<>
								<DropdownMenuSeparator />
								{isResolved ? (
									<DropdownMenuItem onSelect={() => updateResolvedCall(false)}>
										<SettingsBackupRestoreIcon />
										{t('Mark as unresolved')}
									</DropdownMenuItem>
								) : (
									<DropdownMenuItem onSelect={() => updateResolvedCall(true)}>
										<DoneIcon />
										{t('Mark as resolved')}
									</DropdownMenuItem>
								)}
								<DropdownMenuSeparator />
								<DropdownMenuItem onSelect={showChatAssignment}>
									<AssignmentTurnedInIcon />
									{t('Assign chat')}
								</DropdownMenuItem>
								<DropdownMenuItem onSelect={showChatTags}>
									<SellIcon />
									{t('Change tags')}
								</DropdownMenuItem>
								{isMBALive &&
									chat?.thread_controller === 'inbox' &&
									onHandBackToAgent && (
										<>
											<DropdownMenuSeparator />
											<DropdownMenuItem
												onSelect={onHandBackToAgent}
												disabled={isHandBackDisabled}
												data-testid="hand-back-menu-item"
											>
												<SmartToyIcon />
												{/* Disabled items take no pointer events, so the reason
												is shown, not left to a tooltip */}
												<span className="flex flex-col">
													{t('Hand back to AI agent')}
													{isHandBackDisabled && (
														<span
															className="text-xs text-muted-foreground"
															data-testid="hand-back-disabled-reason"
														>
															{t(
																'Wait until your messages are sent, then hand the chat back.'
															)}
														</span>
													)}
												</span>
											</DropdownMenuItem>
										</>
									)}
							</>
						)}
						{canBlock && (
							<>
								<DropdownMenuSeparator />
								<DropdownMenuItem
									variant={isBlocked ? 'default' : 'destructive'}
									onSelect={() => setBlockDialogVisible(true)}
									data-test-id="block-contact-menu-item"
								>
									<BlockIcon />
									{isBlocked ? t('Unblock contact') : t('Block contact')}
								</DropdownMenuItem>
							</>
						)}
						<DropdownMenuSeparator />
						<DropdownMenuItem onSelect={toggleAssignmentAndTaggingHistory}>
							<EventNoteIcon />
							{t('Toggle event history')}
						</DropdownMenuItem>
						<DropdownMenuSeparator />
						<DropdownMenuItem onSelect={closeChat}>
							<CloseIcon />
							{t('Close view')}
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
			</div>

			{canBlock && (
				<BlockContactDialog
					open={isBlockDialogVisible}
					waId={waId}
					name={getPersonName(person) || addPlus(person?.wa_id) || ''}
					isBlocked={isBlocked}
					onChange={(blocked) => onBlockedChange(person?.wa_id ?? '', blocked)}
					onClose={() => setBlockDialogVisible(false)}
				/>
			)}
		</div>
	);
};

export default ChatHeader;
