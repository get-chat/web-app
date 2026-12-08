import React from 'react';
import { useTranslation } from 'react-i18next';
import {
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
} from '@src/components/ui/dropdown-menu';
import {
	APP_LANGUAGES,
	changeLanguage,
	getCurrentLanguage,
	getLanguageName,
} from '@src/helpers/LanguageHelper';
import { cn } from '@src/lib/utils';

/**
 * The languages as menu items, for a DropdownMenuContent or a submenu's
 * DropdownMenuSubContent. Each row names the language in its own words, so
 * anyone can find theirs whatever the interface is shown in now, and in the
 * current one below that.
 */
const LanguageMenuItems: React.FC<{ showLabel?: boolean }> = ({
	showLabel = true,
}) => {
	const { t, i18n } = useTranslation();
	const current = getCurrentLanguage(i18n.resolvedLanguage);

	return (
		<>
			{showLabel && <DropdownMenuLabel>{t('Language')}</DropdownMenuLabel>}
			<DropdownMenuRadioGroup
				value={current.code}
				onValueChange={changeLanguage}
			>
				{APP_LANGUAGES.map((language) => {
					const isCurrent = language.code === current.code;
					return (
						<DropdownMenuRadioItem
							key={language.code}
							value={language.code}
							indicator="check"
							className="h-auto gap-3 py-1.5 pr-3.5"
							data-testid={`language-${language.code}`}
						>
							<LanguageBadge code={language.code} isCurrent={isCurrent} />
							<span className="flex min-w-0 flex-1 flex-col">
								<span
									lang={language.code}
									className="truncate text-[14px] leading-5 font-medium"
								>
									{language.nativeName}
								</span>
								<span className="truncate text-[12px] leading-4 text-menu-muted">
									{isCurrent
										? t('Current language')
										: getLanguageName(language, current.code)}
								</span>
							</span>
						</DropdownMenuRadioItem>
					);
				})}
			</DropdownMenuRadioGroup>
		</>
	);
};

/** The language's code in a small tile, tinted for the current language */
const LanguageBadge: React.FC<{ code: string; isCurrent: boolean }> = ({
	code,
	isCurrent,
}) => (
	<span
		aria-hidden
		className={cn(
			'flex size-8 shrink-0 items-center justify-center rounded-[9px] text-[11px] font-semibold tracking-[0.08em] uppercase ring-1 indent-[0.08em] transition-colors duration-200 ring-inset motion-reduce:transition-none',
			isCurrent
				? 'bg-primary/15 text-primary-deep ring-primary/30'
				: 'bg-gray-lighter text-ink/55 ring-black/5 group-data-[highlighted]/radio:bg-white'
		)}
	>
		{code}
	</span>
);

export default LanguageMenuItems;
