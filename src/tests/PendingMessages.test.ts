import reducer, {
	addPendingMessage,
	completePendingMessage,
	retryFailedPendingMessages,
	setPendingMessageFailed,
} from '@src/store/reducers/pendingMessagesReducer';
import {
	getFirstPendingMessageToSend,
	hasFailedPendingMessages,
} from '@src/helpers/PendingMessagesHelper';
import PendingMessage from '@src/interfaces/PendingMessage';

const message = (id: string): PendingMessage => ({
	id,
	requestBody: { wa_id: '49123', type: 'text', text: { body: id } },
	formData: undefined,
	isFailed: false,
	willRetry: false,
});

describe('The queue of messages', () => {
	const run = (...actions: any[]) =>
		actions.reduce(reducer, undefined as any).value as PendingMessage[];
	const ids = (messages: PendingMessage[]) => messages.map(({ id }) => id);

	it('keeps what is queued while another is being sent', () => {
		const messages = run(
			addPendingMessage(message('one')),
			addPendingMessage(message('two')),
			addPendingMessage(message('three')),
			completePendingMessage('one')
		);

		expect(ids(messages)).toEqual(['two', 'three']);
		expect(getFirstPendingMessageToSend(messages)?.id).toBe('two');
	});

	it('keeps one that failed, also the first, and goes on with the next', () => {
		const messages = run(
			addPendingMessage(message('one')),
			addPendingMessage(message('two')),
			setPendingMessageFailed('one'),
			completePendingMessage('one')
		);

		expect(ids(messages)).toEqual(['one', 'two']);
		expect(hasFailedPendingMessages(messages)).toBe(true);
		expect(getFirstPendingMessageToSend(messages)?.id).toBe('two');
	});

	it('sends one that failed again only when the user retries', () => {
		const failed = [
			addPendingMessage(message('one')),
			setPendingMessageFailed('one'),
			completePendingMessage('one'),
		];
		expect(getFirstPendingMessageToSend(run(...failed))).toBeUndefined();

		const retried = [...failed, retryFailedPendingMessages()];
		expect(getFirstPendingMessageToSend(run(...retried))?.id).toBe('one');
		expect(run(...retried, completePendingMessage('one'))).toEqual([]);

		// It failed again
		const failedAgain = run(
			...retried,
			setPendingMessageFailed('one'),
			completePendingMessage('one')
		);
		expect(ids(failedAgain)).toEqual(['one']);
		expect(getFirstPendingMessageToSend(failedAgain)).toBeUndefined();
	});
});
