import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import PendingMessage from '@src/interfaces/PendingMessage';

interface PendingMessagesState {
	value: PendingMessage[];
}

const initialState: PendingMessagesState = {
	value: [],
};

// The queue of messages to send. Each change is made to the queue as it is now:
// a component's copy is outdated by the time a request is answered, and writing
// that back would drop what was queued meanwhile.
const pendingMessagesSlice = createSlice({
	name: 'pendingMessages',
	initialState,
	reducers: {
		addPendingMessage: (state, action: PayloadAction<PendingMessage>) => {
			state.value.push(action.payload);
		},
		setPendingMessageFailed: (state, action: PayloadAction<string>) => {
			const message = state.value.find(({ id }) => id === action.payload);
			if (message) {
				message.isFailed = true;
				message.willRetry = false;
			}
		},
		// Sent, or given up. One that failed stays, for the user to retry.
		completePendingMessage: (state, action: PayloadAction<string>) => {
			state.value = state.value.filter(
				({ id, isFailed, willRetry }) =>
					id !== action.payload || (isFailed && !willRetry)
			);
		},
		// The user leaves the inbox, and the messages must not go out from another
		clearPendingMessages: (state) => {
			state.value = [];
		},
		retryFailedPendingMessages: (state) => {
			state.value.forEach((message) => {
				if (message.isFailed) message.willRetry = true;
			});
		},
	},
});

export const {
	addPendingMessage,
	setPendingMessageFailed,
	completePendingMessage,
	clearPendingMessages,
	retryFailedPendingMessages,
} = pendingMessagesSlice.actions;

export default pendingMessagesSlice.reducer;
