import React from 'react';
import BidiText from '@src/components/BidiText';
import { useTranslation } from 'react-i18next';
import CheckIcon from '@src/components/icons/Check';
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from '@src/components/ui/command';
import { Spinner } from '@src/components/ui/spinner';
import { addPlus } from '@src/helpers/PhoneNumberHelper';
import { cn } from '@src/lib/utils';
import { OverviewEntry } from '@src/types/overview';
import { Tenant } from '@src/types/tenants';
import InboxAvatar from './InboxAvatar';
import InboxIcon from '@src/components/icons/Inbox';

// Above this many inboxes the list gets a search field
const SEARCH_THRESHOLD = 5;

// Accents and case don't matter: "cafe" finds "Café"
const normalize = (text: string) =>
	text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// A plain substring match on the name and number. Not cmdk's fuzzy default:
// it also matches the row's value, the hex id, where most short searches
// find their letters. An id matches only when (part of) one is pasted.
export const filterInboxes = (
	id: string,
	search: string,
	keywords?: string[]
) => {
	const query = normalize(search.trim());
	if (!query) return 1;
	const digits = query.replace(/[\s+()-]/g, '');
	const [name = '', phoneNumber = ''] = keywords ?? [];
	return normalize(name).includes(query) ||
		(/^\d+$/.test(digits) && phoneNumber.includes(digits)) ||
		(query.length >= 8 && id.includes(query))
		? 1
		: 0;
};

// The second line under an inbox's name: its number, unless the name already
// is the number (the backend's fallback for an unnamed inbox)
export const getInboxSubtitle = (tenant: Tenant) =>
	tenant.phone_number && tenant.name !== tenant.phone_number
		? addPlus(tenant.phone_number)
		: undefined;

export const getInboxTitle = (tenant: Tenant) =>
	tenant.name === tenant.phone_number ? addPlus(tenant.name) : tenant.name;

export const InboxLabel: React.FC<{ tenant: Tenant; className?: string }> = ({
	tenant,
	className,
}) => {
	const subtitle = getInboxSubtitle(tenant);
	return (
		<span className={cn('flex min-w-0 flex-1 flex-col', className)}>
			<span className="truncate font-medium">
				<BidiText>{getInboxTitle(tenant)}</BidiText>
			</span>
			{subtitle && (
				<span className="truncate text-[12px] text-menu-muted">
					<bdi dir="ltr">{subtitle}</bdi>
				</span>
			)}
		</span>
	);
};

// A multi-number view's numbers, as far as their names tell them apart:
// "Acme Sales, Acme Support +3"
export const getOverviewSubtitle = (entry: OverviewEntry) => {
	const names = entry.names.map((name) =>
		/^\d+$/.test(name) ? addPlus(name) : name
	);
	const more = entry.number_count - names.length;
	return names.join(', ') + (more > 0 ? ` +${more}` : '');
};

const OVERVIEW_VALUE_PREFIX = 'overview:';

interface Props {
	tenants: Tenant[];
	// The multi-number views to offer above the inboxes (PTSS-588)
	overviews?: OverviewEntry[];
	onSelectOverview?: (entry: OverviewEntry) => void;
	// The view whose all-numbers mode is on, then the current entry
	currentOverviewId?: string;
	currentTenantId?: string;
	// The inbox being opened, shown with a spinner
	pendingTenantId?: string;
	heading?: string;
	onSelect: (tenant: Tenant) => void;
	className?: string;
	listClassName?: string;
}

const InboxList: React.FC<Props> = ({
	tenants,
	overviews = [],
	onSelectOverview,
	currentOverviewId,
	currentTenantId,
	pendingTenantId,
	heading,
	onSelect,
	className,
	listClassName,
}) => {
	const { t } = useTranslation();

	return (
		<Command
			className={className}
			// Arrow keys start from the current entry
			defaultValue={
				currentOverviewId
					? OVERVIEW_VALUE_PREFIX + currentOverviewId
					: currentTenantId
			}
			filter={filterInboxes}
			loop
		>
			{tenants.length > SEARCH_THRESHOLD && (
				<CommandInput placeholder={t('Find an inbox')} />
			)}
			<CommandList className={listClassName}>
				<CommandEmpty>{t('No inboxes found')}</CommandEmpty>
				{overviews.length > 0 && onSelectOverview && (
					<CommandGroup heading={t('All numbers')}>
						{overviews.map((entry) => {
							const subtitle = getOverviewSubtitle(entry);
							const isCurrent = entry.client_id === currentOverviewId;
							return (
								<CommandItem
									key={entry.client_id}
									value={OVERVIEW_VALUE_PREFIX + entry.client_id}
									keywords={[`${t('All numbers')} ${subtitle}`]}
									disabled={!!pendingTenantId}
									aria-current={isCurrent || undefined}
									className="min-h-13 gap-3 py-1.5"
									onSelect={() => !pendingTenantId && onSelectOverview(entry)}
									data-testid="overview-option"
								>
									<span
										aria-hidden
										className="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-ink/8"
									>
										<InboxIcon className="size-4.5! text-menu-icon!" />
									</span>
									<span className="flex min-w-0 flex-1 flex-col">
										<span className="truncate font-medium">
											{t('All numbers (%s)', entry.number_count)}
										</span>
										<span className="truncate text-[12px] text-menu-muted">
											<BidiText>{subtitle}</BidiText>
										</span>
									</span>
									{isCurrent && (
										<CheckIcon
											className="text-selection!"
											aria-label={t('Current inbox')}
										/>
									)}
								</CommandItem>
							);
						})}
					</CommandGroup>
				)}
				<CommandGroup heading={heading}>
					{tenants.map((tenant) => {
						const isCurrent = tenant.id === currentTenantId;
						return (
							<CommandItem
								key={tenant.id}
								value={tenant.id}
								keywords={[tenant.name, tenant.phone_number]}
								// While one opens, the others wait
								disabled={!!pendingTenantId && tenant.id !== pendingTenantId}
								aria-current={isCurrent || undefined}
								className="min-h-13 gap-3 py-1.5"
								onSelect={() => !pendingTenantId && onSelect(tenant)}
								data-testid="inbox-option"
							>
								<InboxAvatar tenant={tenant} />
								<InboxLabel tenant={tenant} />
								{tenant.id === pendingTenantId ? (
									<Spinner size={18} />
								) : (
									isCurrent && (
										<CheckIcon
											className="text-selection!"
											aria-label={t('Current inbox')}
										/>
									)
								)}
							</CommandItem>
						);
					})}
				</CommandGroup>
			</CommandList>
		</Command>
	);
};

export default InboxList;
