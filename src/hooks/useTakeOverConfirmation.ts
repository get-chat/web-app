import { useState } from 'react';
import { ThreadController } from '@src/types/chatHandover';

interface Options {
	waId: string | undefined;
	threadController: ThreadController | null | undefined;
	isMBALive: boolean;
	// Utility messages (Direct Send) don't take the chat over
	isDirectSendMode: boolean;
}

/**
 * Sending a service message while Meta Business Agent holds the chat takes
 * the chat over from it, so the first such send is confirmed. Templates and
 * utility messages don't take the chat over and are sent without asking.
 */
const useTakeOverConfirmation = ({
	waId,
	threadController,
	isMBALive,
	isDirectSendMode,
}: Options) => {
	const [pendingSend, setPendingSend] = useState<(() => unknown) | undefined>();
	// The chat whose take-over the user confirmed while the agent held it
	const [confirmedForWaId, setConfirmedForWaId] = useState<string>();

	// The agent holds the chat again: ask again. Adjusted while rendering, so
	// a send right after the change already asks.
	const [previousController, setPreviousController] =
		useState(threadController);
	if (threadController !== previousController) {
		setPreviousController(threadController);
		if (threadController === 'mba') setConfirmedForWaId(undefined);
	}

	const isConfirmationNeeded =
		isMBALive &&
		threadController === 'mba' &&
		!isDirectSendMode &&
		confirmedForWaId !== waId;

	// Sends now, or once the user confirms
	const withTakeOverConfirmation = (send: () => unknown) => {
		if (!isConfirmationNeeded) {
			return send();
		}
		setPendingSend(() => send);
	};

	const confirm = async () => {
		const send = pendingSend;
		setPendingSend(undefined);
		setConfirmedForWaId(waId);
		await send?.();
	};

	const cancel = () => setPendingSend(undefined);

	return {
		isConfirmationNeeded,
		withTakeOverConfirmation,
		isConfirmationOpen: pendingSend !== undefined,
		confirm,
		cancel,
	};
};

export default useTakeOverConfirmation;
