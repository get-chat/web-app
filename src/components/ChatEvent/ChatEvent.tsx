import React from 'react';
import Moment from 'react-moment';
import { cn } from '@src/lib/utils';

interface Props {
	/** Unix timestamp of the event, shown below the bubble */
	timestamp: number;
	/** A note tucked under the bubble, as wide as the bubble and never wider */
	note?: React.ReactNode;
	children: React.ReactNode;
}

/** A system event in the chat (assignment, tagging...): a centred bubble with its time */
const ChatEvent: React.FC<Props> = ({ timestamp, note, children }) => (
	<div className="mb-6.25 flex justify-center">
		<div className="flex flex-col items-center text-[12px]">
			<div className="flex flex-col">
				<div
					className={cn(
						'relative z-1 flex flex-col items-center rounded-[15px] px-2.5 py-1.25 text-ink/70 shadow-[0_4px_5px_-6px_rgb(185,152,136)]',
						// Opaque over a note, or its tucked edge shows through
						note ? 'bg-white' : 'bg-white/80'
					)}
				>
					{children}
				</div>
				{note && (
					// No width of its own (w-0), at least the bubble's (min-w):
					// the bubble sets the width and the note's text wraps in it
					<div className="mx-2.5 -mt-2 w-0 min-w-[calc(100%-1.25rem)]">
						{note}
					</div>
				)}
			</div>
			<div className="mt-1.25 text-[10px] text-ink/60">
				<Moment date={timestamp} format="H:mm" unix />
			</div>
		</div>
	</div>
);

export default ChatEvent;
