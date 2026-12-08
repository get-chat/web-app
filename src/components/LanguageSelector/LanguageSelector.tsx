import React from 'react';
import { useTranslation } from 'react-i18next';
import LanguageIcon from '@src/components/icons/Language';
import KeyboardArrowDownIcon from '@src/components/icons/KeyboardArrowDown';
import { Button } from '@src/components/ui/button';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuTrigger,
} from '@src/components/ui/dropdown-menu';
import { getCurrentLanguage } from '@src/helpers/LanguageHelper';
import { cn } from '@src/lib/utils';
import LanguageMenuItems from './LanguageMenuItems';

interface Props {
	className?: string;
	align?: 'start' | 'center' | 'end';
	side?: 'top' | 'bottom';
}

/**
 * A small pill showing the current language that opens the list of languages,
 * for pages without the sidebar's menu (the login page). Inside the app, put
 * LanguageMenuItems in a submenu instead.
 */
const LanguageSelector: React.FC<Props> = ({
	className,
	align = 'center',
	side = 'top',
}) => {
	const { t, i18n } = useTranslation();
	const current = getCurrentLanguage(i18n.resolvedLanguage);

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					variant="ghost"
					color="neutral"
					size="sm"
					aria-label={`${t('Language')}: ${current.nativeName}`}
					data-testid="language-selector"
					className={cn(
						'group/language h-8 gap-1.5 rounded-full border border-black/[0.06] bg-white/70 pr-2 pl-2.5 text-[13px] font-normal text-muted-foreground shadow-[0_1px_2px_rgba(0,0,45,0.04)] backdrop-blur-sm hover:bg-white hover:text-foreground hover:shadow-[0_2px_8px_-2px_rgba(0,0,45,0.12)] data-[state=open]:bg-white data-[state=open]:text-foreground data-[state=open]:shadow-[0_2px_8px_-2px_rgba(0,0,45,0.12)] has-[>svg]:pr-2 has-[>svg]:pl-2.5 motion-reduce:transition-none',
						className
					)}
				>
					<LanguageIcon className="size-4! text-current! opacity-80" />
					<span lang={current.code}>{current.nativeName}</span>
					<KeyboardArrowDownIcon className="size-4! text-current! opacity-70 transition-transform duration-200 ease-[cubic-bezier(0.2,0,0,1)] group-data-[state=open]/language:rotate-180 motion-reduce:transition-none" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent className="w-64" align={align} side={side}>
				<LanguageMenuItems />
			</DropdownMenuContent>
		</DropdownMenu>
	);
};

export default LanguageSelector;
