import { MessageType } from '@src/types/messages';
import { cn } from '@src/lib/utils';

/**
 * The first message of each sender group carries a small tail pointing to
 * the sender's side. It inherits the bubble's background, so it matches
 * every bubble colour. Shared with ChatBodySkeleton, so the placeholder
 * bubbles keep exactly the same shape.
 *
 * The tail is a soft sweep with a rounded tip, leaving the bubble edge
 * tangentially so the junction stays smooth. Its path is drawn for left to
 * right; right to left mirrors it, as it does the side it sits on.
 */
export const messageBubbleTailClassName = (isOutgoing?: boolean) =>
	isOutgoing
		? "rounded-se-none before:absolute before:top-0 before:-inset-e-1.5 before:h-2.5 before:w-1.5 before:bg-inherit before:content-[''] rtl:before:-scale-x-100 before:[clip-path:path('M0_0_L0_10_C0_8_1.4_5.6_5.4_2.6_Q6_1_4.4_0_Z')]"
		: "rounded-ss-none before:absolute before:top-0 before:-inset-s-1.5 before:h-2.5 before:w-1.5 before:bg-inherit before:content-[''] rtl:before:-scale-x-100 before:[clip-path:path('M6_0_L6_10_C6_8_4.6_5.6_0.6_2.6_Q0_1_1.6_0_Z')]";

interface MessageBubbleOptions {
	type?: MessageType;
	isOutgoing?: boolean;
	/** Has media to preview: the bubble shrinks to it */
	hasMedia?: boolean;
	/** Makes room for the reactions pill below */
	hasReaction?: boolean;
	/** Continues the group above: pulled up under its sender name */
	isSenderHidden?: boolean;
	/** The first of its sender group: carries the tail */
	isFirstInGroup?: boolean;
	/** Sent outside the customer care window, like a template (Direct Send) */
	isBusinessInitiated?: boolean;
}

/**
 * A message bubble. Keeps the chat__message class, which Chat.css and the
 * panels above the footer still style.
 */
export const messageBubbleClassName = ({
	type,
	isOutgoing,
	hasMedia,
	hasReaction,
	isSenderHidden,
	isFirstInGroup,
	isBusinessInitiated,
}: MessageBubbleOptions) =>
	cn(
		'chat__message relative mb-6.25 max-w-[70%] rounded-[12px] bg-white px-2.5 py-1.25 text-[14px] shadow-[0_1px_1px_rgba(94,56,38,0.1),0_2px_6px_-2px_rgba(94,56,38,0.12)] transition-opacity duration-1000 ease-[ease] [&_.printMessage]:whitespace-pre-line [&_a]:text-light-blue [&_img]:bg-ink/10',
		hasMedia || type === MessageType.location ? 'w-min' : 'w-fit',
		isSenderHidden ? '-mt-5.5' : 'mt-0',
		hasReaction && 'mb-10.5',
		isOutgoing && 'ms-auto bg-[#dcf8c6]',
		// Templates, interactive and utility messages are yellow on either side
		(type === MessageType.template ||
			type === MessageType.interactive ||
			isBusinessInitiated) &&
			'bg-[#f4f0d7]!',
		isFirstInGroup && messageBubbleTailClassName(isOutgoing)
	);

/** An image, video or map inside a bubble, reaching out to its edges */
export const messageMediaClassName =
	'-mx-1.5 -mt-px mb-1 block h-[150px] w-[250px] cursor-pointer rounded-[8px] border-none object-cover';

/**
 * A message's status tick (sent, delivered, read, failed), sized by its
 * font size. All but the pending one pop in, since a status change swaps
 * the icon.
 */
export const statusIconClassName = (isAnimated = true) =>
	cn('ms-1.25', isAnimated && 'motion-safe:animate-status-in');
