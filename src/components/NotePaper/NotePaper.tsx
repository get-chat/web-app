import React from 'react';
import { cn } from '@src/lib/utils';

interface Props {
	// What the note is, for screen readers
	label: string;
	className?: string;
	// The paper's own classes, e.g. its padding
	paperClassName?: string;
	children: React.ReactNode;
}

/**
 * A yellow note paper with a folded corner: the reason under an assignment
 * event, and the team's internal notes in a chat
 */
const NotePaper: React.FC<Props> = ({
	label,
	className,
	paperClassName,
	children,
}) => (
	<div
		className={cn('drop-shadow-[0_2px_1.5px_rgb(120_90_20/0.22)]', className)}
	>
		<div
			role="note"
			aria-label={label}
			className={cn(
				"relative rounded-[6px] bg-[#fff5c9] px-2.5 pt-4.5 pb-2.5 text-start [clip-path:polygon(0_0,100%_0,100%_calc(100%-10px),calc(100%-10px)_100%,0_100%)] after:absolute after:inset-e-0 after:bottom-0 after:size-2.5 after:bg-[linear-gradient(to_bottom_right,#ecd682_50%,transparent_50%)] after:content-['']",
				paperClassName
			)}
		>
			{children}
		</div>
	</div>
);

interface TextProps {
	className?: string;
	children: React.ReactNode;
}

/** Text written on the note paper's ruled lines */
export const NotePaperText: React.FC<TextProps> = ({ className, children }) => (
	<div
		className={cn(
			'bg-[repeating-linear-gradient(transparent_0_17px,rgb(190_150_40/0.28)_17px_18px)] leading-[18px] break-words whitespace-pre-wrap text-ink/80',
			className
		)}
		dir="auto"
	>
		{children}
	</div>
);

export default NotePaper;
