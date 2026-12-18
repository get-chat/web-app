import PendingMessage from '@src/interfaces/PendingMessage';

export const hasFailedPendingMessages = (pendingMessages: PendingMessage[]) => {
	for (let i = 0; i < pendingMessages.length; i++) {
		// Consider willRetry additionally
		if (pendingMessages[i].isFailed) return true;
	}

	return false;
};

export const getFirstPendingMessageToSend = (
	pendingMessages: PendingMessage[]
) => {
	for (let i = 0; i < pendingMessages.length; i++) {
		const curPendingMessage = pendingMessages[i];
		if (!curPendingMessage.isFailed || curPendingMessage.willRetry) {
			return curPendingMessage;
		}
	}
};

export const getFirstFailedPendingMessage = (
	pendingMessages: PendingMessage[]
) => {
	for (let i = 0; i < pendingMessages.length; i++) {
		const curPendingMessage = pendingMessages[i];
		if (curPendingMessage.isFailed) {
			return curPendingMessage;
		}
	}
};

export const extractFailedWaIds = (pendingMessages: PendingMessage[]) => {
	const result: string[] = [];
	for (let i = 0; i < pendingMessages.length; i++) {
		const currentPendingMessage = pendingMessages[i];
		const waId = currentPendingMessage.requestBody?.wa_id;
		if (currentPendingMessage.isFailed && !result.includes(waId)) {
			result.push(waId);
		}
	}

	return result;
};
