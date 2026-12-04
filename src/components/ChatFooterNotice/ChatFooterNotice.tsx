import React from 'react';
import { cn } from '@src/lib/utils';

/**
 * Takes the composer's place in a chat that cannot be sent to, saying why: a
 * read-only inbox, a blocked contact, a WhatsApp group the number left.
 */
const ChatFooterNotice: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
	className,
	...props
}) => (
	<div
		className={cn(
			'border-l border-[lightgray] bg-[#f2edea] px-5 py-3.75 text-center text-[14px] text-[#736054]',
			className
		)}
		{...props}
	/>
);

export default ChatFooterNotice;
