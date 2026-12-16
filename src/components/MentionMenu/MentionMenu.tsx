import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { User } from '@src/types/users';
import { getUserDisplayName } from '@src/helpers/ChatNoteHelper';
import { generateInitialsHelper } from '@src/helpers/Helpers';
import { cn } from '@src/lib/utils';

interface Props {
	users: User[];
	activeIndex: number;
	onSelect: (user: User) => void;
	onActiveIndexChange: (index: number) => void;
}

/**
 * The members an @ in a note can mention, over the composer. The composer
 * keeps the focus and moves through the list with the arrow keys.
 */
const MentionMenu: React.FC<Props> = ({
	users,
	activeIndex,
	onSelect,
	onActiveIndexChange,
}) => {
	const { t } = useTranslation();
	const listRef = useRef<HTMLUListElement>(null);

	useEffect(() => {
		listRef.current
			?.querySelector('[aria-selected="true"]')
			?.scrollIntoView?.({ block: 'nearest' });
	}, [activeIndex]);

	return (
		<div
			className="absolute inset-e-0 bottom-full inset-s-0 z-999 mx-2.5 mb-1 overflow-hidden rounded-[10px] bg-white shadow-[var(--shadow-sm),0_0_0_1px_rgba(94,56,38,0.06)]"
			data-testid="mention-menu"
		>
			<div className="border-b border-gray-light px-3.75 py-1.5 text-[12px] font-semibold text-ink/60">
				{t('Mention a team member')}
			</div>
			{users.length === 0 ? (
				<div className="px-3.75 py-2 text-[14px] text-ink/50">
					{t('No one in this chat matches.')}
				</div>
			) : (
				<ul
					ref={listRef}
					role="listbox"
					aria-label={t('Mention a team member')}
					className="m-0 max-h-[220px] list-none overflow-y-auto ps-0 py-1"
				>
					{users.map((user, index) => {
						const name = getUserDisplayName(user);
						return (
							<li
								key={user.id}
								role="option"
								aria-selected={index === activeIndex}
								className={cn(
									'flex cursor-pointer items-center gap-2.5 px-3.75 py-1.5 text-[14px]',
									index === activeIndex && 'bg-black/5'
								)}
								// Keeps the composer's selection, where the mention goes
								onMouseDown={(event) => event.preventDefault()}
								onMouseEnter={() => onActiveIndexChange(index)}
								onClick={() => onSelect(user)}
							>
								<span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[11px] font-semibold text-ink/70">
									{generateInitialsHelper(name)}
								</span>
								<span className="min-w-0 flex-1 truncate">{name}</span>
								<span className="shrink-0 text-[12px] text-ink/50" dir="ltr">
									@{user.username}
								</span>
							</li>
						);
					})}
				</ul>
			)}
		</div>
	);
};

export default MentionMenu;
