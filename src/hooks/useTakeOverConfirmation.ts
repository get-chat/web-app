import { useRef, useState } from 'react';
import { ThreadController } from '@src/types/chatHandover';

interface Options {
	waId: string | undefined;
	threadController: ThreadController | null | undefined;
	// Whether the agent may be answering: live, or its status is unknown.
	// False only once 360dialog said the agent is off or not set up, as
	// `thread_controller` can still say 'mba' then
	mayAgentAnswer: boolean;
	// Utility messages (Direct Send) don't take the chat over
	isDirectSendMode: boolean;
}

interface SendOptions {
	// Gives back what the send would have sent, e.g. media that no longer
	// has a preview or recorder holding it
	onCancel?: () => void;
	// Whether this send is a utility message; the composer's mode by default
	isUtility?: boolean;
}

interface PendingSend {
	waId: string | undefined;
	send: () => unknown;
	onCancel?: () => void;
}

/**
 * Sending a service message while Meta Business Agent holds the chat takes
 * the chat over from it, so the first such send is confirmed. Templates and
 * utility messages don't take the chat over and are sent without asking.
 */
const useTakeOverConfirmation = ({
	waId,
	threadController,
	mayAgentAnswer,
	isDirectSendMode,
}: Options) => {
	// A ref, so a close right after the confirm (the dialog closes either
	// way) finds nothing left to cancel
	const pendingSend = useRef<PendingSend>();
	const [isConfirmationOpen, setConfirmationOpen] = useState(false);
	// The chat whose take-over the user confirmed while the agent held it
	const [confirmedForWaId, setConfirmedForWaId] = useState<string>();

	// Adjusted while rendering, so a send right after the change already
	// sees it: the agent holds the chat again, so ask again; or another
	// chat is open, so a question about the previous one no longer applies
	const [previous, setPrevious] = useState({ threadController, waId });
	if (
		threadController !== previous.threadController ||
		waId !== previous.waId
	) {
		setPrevious({ threadController, waId });
		if (threadController === 'mba') setConfirmedForWaId(undefined);
		if (waId !== previous.waId && pendingSend.current) {
			pendingSend.current = undefined;
			setConfirmationOpen(false);
		}
	}

	const isTakeOverPending =
		mayAgentAnswer && threadController === 'mba' && confirmedForWaId !== waId;
	const isConfirmationNeeded = isTakeOverPending && !isDirectSendMode;

	const takePendingSend = () => {
		const pending = pendingSend.current;
		pendingSend.current = undefined;
		setConfirmationOpen(false);
		return pending;
	};

	// Sends now, or once the user confirms; `onCancel` runs if they don't
	const withTakeOverConfirmation = (
		send: () => unknown,
		{ onCancel, isUtility = isDirectSendMode }: SendOptions = {}
	) => {
		if (!isTakeOverPending || isUtility) {
			return send();
		}
		// One question at a time: a send replaced while waiting is given back
		pendingSend.current?.onCancel?.();
		pendingSend.current = { waId, send, onCancel };
		setConfirmationOpen(true);
	};

	const confirm = async () => {
		const pending = takePendingSend();
		if (!pending) return;
		setConfirmedForWaId(pending.waId);
		let result: unknown;
		try {
			result = await pending.send();
		} catch (error) {
			console.error(error);
			result = false;
		}
		// Nothing was sent (e.g. refused before queueing), so the agent still
		// holds the chat: ask again next time
		if (result === false) setConfirmedForWaId(undefined);
	};

	const cancel = () => takePendingSend()?.onCancel?.();

	return {
		isConfirmationNeeded,
		withTakeOverConfirmation,
		isConfirmationOpen,
		confirm,
		cancel,
	};
};

export default useTakeOverConfirmation;
