import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { AxiosError } from 'axios';
import PubSub from 'pubsub-js';
import FilterOption from '@src/components/FilterOption';
import HourglassBottomIcon from '@src/components/icons/HourglassBottom';
import PersonIcon from '@src/components/icons/Person';
import InboxIcon from '@src/components/icons/Inbox';
import InboxList, {
	getInboxTitle,
} from '@src/components/InboxSwitcher/InboxList';
import SearchBar from '@src/components/SearchBar';
import { Button } from '@src/components/ui/button';
import {
	Popover,
	PopoverAnchor,
	PopoverContent,
} from '@src/components/ui/popover';
import { Spinner } from '@src/components/ui/spinner';
import {
	EVENT_TOPIC_CHAT_ASSIGNMENT,
	EVENT_TOPIC_CHAT_TAGGING,
	EVENT_TOPIC_FORCE_REFRESH_CHAT_LIST,
	EVENT_TOPIC_MARKED_AS_RECEIVED,
	EVENT_TOPIC_NEW_CHAT_MESSAGES,
} from '@src/Constants';
import useInboxSwitch from '@src/hooks/useInboxSwitch';
import { getChatPath } from '@src/helpers/RouteHelper';
import { useAppSelector } from '@src/store/hooks';
import { OverviewChat } from '@src/types/overview';
import AllNumbersChatRow from './AllNumbersChatRow';
import useAllNumbersChats, {
	AllNumbersFilters,
	getChatKey,
} from './useAllNumbersChats';

const SEARCH_DELAY_MS = 400;
// Events of this tab's number change its chats in the list: reloaded once
// they calm down
const EVENT_REFRESH_DELAY_MS = 1000;

const useDebounced = <T,>(value: T, delay: number) => {
	const [debounced, setDebounced] = useState(value);
	useEffect(() => {
		const timeout = window.setTimeout(() => setDebounced(value), delay);
		return () => window.clearTimeout(timeout);
	}, [value, delay]);
	return debounced;
};

interface Props {
	clientId: string;
}

/*
 * The sidebar's chat list in the all-numbers mode (PTSS-588): the chats of all
 * numbers of one 360dialog client, newest first, each with its number. A chat
 * of this tab's number opens in place; one of another number opens that
 * number's inbox, on a new page, still in this mode. Every chat is answered in
 * its own number's inbox, so a reply goes out from the number written to.
 */
const AllNumbersChatList: React.FC<Props> = ({ clientId }) => {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const location = useLocation();
	const { waId } = useParams();
	const { username, openInNumber, leaveAllNumbers } = useInboxSwitch();
	// This page's inbox, as the backend answered for its token. Only its chats
	// open in place, where a reply goes out with that token; until it is known,
	// every chat opens on a new page with its own number's checked token.
	const tabTenantId = useAppSelector((state) => state.inboxes.currentTenantId);

	const [search, setSearch] = useState('');
	const [tenant, setTenant] = useState<string>();
	const [waiting, setWaiting] = useState(false);
	const [assignedToMe, setAssignedToMe] = useState(false);
	const [isNumberMenuOpen, setNumberMenuOpen] = useState(false);
	const [openingKey, setOpeningKey] = useState<string>();

	const debouncedSearch = useDebounced(search, SEARCH_DELAY_MS);
	const filters: AllNumbersFilters = useMemo(
		() => ({ search: debouncedSearch, tenant, waiting, assignedToMe }),
		[debouncedSearch, tenant, waiting, assignedToMe]
	);

	const {
		status,
		setStatus,
		numbers,
		chats,
		count,
		isLoadingChats,
		isLoadingMore,
		loadMore,
		refresh,
	} = useAllNumbersChats(clientId, username, filters);

	const readOnlyIds = useMemo(
		() =>
			new Set(
				numbers
					.filter((number) => number.access_mode === 'read_only')
					.map((number) => number.id)
			),
		[numbers]
	);
	const selectedNumber = numbers.find((number) => number.id === tenant);

	// What happens to this tab's number's chats shows at once; the other
	// numbers' at the next refresh
	useEffect(() => {
		if (status !== 'ready') return;
		let timeout: number | undefined;
		const onEvent = () => {
			window.clearTimeout(timeout);
			timeout = window.setTimeout(refresh, EVENT_REFRESH_DELAY_MS);
		};
		const tokens = [
			EVENT_TOPIC_NEW_CHAT_MESSAGES,
			EVENT_TOPIC_CHAT_ASSIGNMENT,
			EVENT_TOPIC_CHAT_TAGGING,
			EVENT_TOPIC_MARKED_AS_RECEIVED,
			EVENT_TOPIC_FORCE_REFRESH_CHAT_LIST,
		].map((topic) => PubSub.subscribe(topic, onEvent));
		return () => {
			window.clearTimeout(timeout);
			tokens.forEach((token) => PubSub.unsubscribe(token));
		};
	}, [status, refresh]);

	const openChat = async (chat: OverviewChat) => {
		const path = getChatPath(chat.wa_id);
		if (chat.tenant.id === tabTenantId) {
			navigate(path + location.search);
			return;
		}
		setOpeningKey(getChatKey(chat));
		try {
			if ((await openInNumber(chat.tenant.id, path)) === 'cancelled') {
				setOpeningKey(undefined);
			}
		} catch (error: any | AxiosError) {
			setOpeningKey(undefined);
			const response = error?.response;
			// Without a reason, a refusal is of the session itself: it ended
			if (
				response?.status === 401 ||
				(response?.status === 403 && !response.data?.reason)
			) {
				setStatus('sessionEnded');
				return;
			}
			console.error(error);
			toast.error(
				response?.data?.reason ??
					t('This inbox could not be opened. Please try again.')
			);
		}
	};

	const renderNotice = (message: string) => (
		<div className="flex flex-1 flex-col items-center justify-center gap-4 bg-white p-8 text-center">
			<p className="max-w-[320px] text-[14px] text-ink/70">{message}</p>
			<Button color="primary" onClick={leaveAllNumbers}>
				{t('Show only this number')}
			</Button>
		</div>
	);

	if (status === 'unavailable') {
		return renderNotice(t('This view of all numbers is not available.'));
	}
	if (status === 'sessionEnded') {
		return renderNotice(
			t('Your session has ended. Log in again to see all numbers in one list.')
		);
	}

	return (
		<>
			<div className="flex flex-col gap-2.5 bg-white py-2.5">
				<SearchBar
					value={search}
					onChange={setSearch}
					isLoading={isLoadingChats}
					className="bg-transparent py-0"
				/>
				<div className="flex flex-wrap items-center gap-1.5 px-3.75">
					<Popover open={isNumberMenuOpen} onOpenChange={setNumberMenuOpen}>
						<PopoverAnchor asChild>
							<div>
								<FilterOption
									icon={<InboxIcon />}
									label={
										(selectedNumber && getInboxTitle(selectedNumber)) ||
										t('All numbers')
									}
									isActive={!!selectedNumber}
									onClick={() => setNumberMenuOpen(true)}
									onClear={() => setTenant(undefined)}
								/>
							</div>
						</PopoverAnchor>
						<PopoverContent
							align="start"
							className="w-[320px] overflow-hidden p-0"
						>
							<InboxList
								tenants={numbers}
								currentTenantId={tenant}
								heading={t('Your inboxes')}
								onSelect={(number) => {
									setTenant(number.id === tenant ? undefined : number.id);
									setNumberMenuOpen(false);
								}}
							/>
						</PopoverContent>
					</Popover>
					<FilterOption
						icon={<HourglassBottomIcon />}
						label={t('Waiting')}
						isActive={waiting}
						onClick={() => setWaiting(!waiting)}
						onClear={() => setWaiting(false)}
					/>
					<FilterOption
						icon={<PersonIcon />}
						label={t('Assigned to me')}
						isActive={assignedToMe}
						onClick={() => setAssignedToMe(!assignedToMe)}
						onClear={() => setAssignedToMe(false)}
					/>
				</div>
			</div>

			<div
				className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-white"
				data-testid="all-numbers-chats"
			>
				{status === 'loading' && chats.length === 0 && (
					<div className="flex justify-center p-8">
						<Spinner size={24} className="text-primary" />
					</div>
				)}
				{status === 'ready' && !isLoadingChats && chats.length === 0 && (
					<p className="px-3.75 py-2.5 text-[14px] text-ink/60">
						{t('No results found.')}
					</p>
				)}
				{chats.map((chat) => {
					const key = getChatKey(chat);
					return (
						<AllNumbersChatRow
							key={key}
							chat={chat}
							isActive={chat.tenant.id === tabTenantId && chat.wa_id === waId}
							isReadOnly={readOnlyIds.has(chat.tenant.id)}
							isOpening={openingKey === key}
							isDisabled={!!openingKey}
							onOpen={openChat}
						/>
					);
				})}
				{chats.length < count && (
					<div className="flex justify-center p-3">
						<Button
							variant="ghost"
							color="neutral"
							loading={isLoadingMore}
							onClick={loadMore}
						>
							{t('Load more')}
						</Button>
					</div>
				)}
			</div>
		</>
	);
};

// A list of its own per client: nothing of one client's list (chats, numbers,
// filters) shows under another's
const AllNumbersChats: React.FC<Props> = ({ clientId }) => (
	<AllNumbersChatList key={clientId} clientId={clientId} />
);

export default AllNumbersChats;
