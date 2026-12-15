import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { ChatMention } from '@src/types/chatNotes';

interface MentionsState {
	// The chat (wa_id) of each note that mentions the current user and that
	// they have not read yet, by note id
	unread: { [noteId: string]: string };
	// What changed since the last request for them started: the chat of a
	// mention that arrived, null for one read or gone. The answer may have
	// been put together before
	changedSinceRequest: { [noteId: string]: string | null };
}

const initialState: MentionsState = {
	unread: {},
	changedSinceRequest: {},
};

const mentionsSlice = createSlice({
	name: 'mentions',
	initialState,
	reducers: {
		startUnreadMentionsRequest: (state) => {
			state.changedSinceRequest = {};
		},
		setUnreadMentions: (state, action: PayloadAction<ChatMention[]>) => {
			state.unread = {};
			action.payload.forEach((mention) => {
				if (!mention.read_at && !mention.note.deleted_at) {
					state.unread[mention.note.id] = mention.note.wa_id;
				}
			});
			Object.entries(state.changedSinceRequest).forEach(([noteId, waId]) => {
				if (waId === null) delete state.unread[noteId];
				else state.unread[noteId] = waId;
			});
		},
		addUnreadMention: (state, action: PayloadAction<ChatMention>) => {
			const { note, read_at } = action.payload;
			if (!read_at && !note.deleted_at) {
				state.unread[note.id] = note.wa_id;
				state.changedSinceRequest[note.id] = note.wa_id;
			}
		},
		removeUnreadMention: (state, action: PayloadAction<string>) => {
			delete state.unread[action.payload];
			state.changedSinceRequest[action.payload] = null;
		},
	},
});

export const {
	startUnreadMentionsRequest,
	setUnreadMentions,
	addUnreadMention,
	removeUnreadMention,
} = mentionsSlice.actions;

/** How many unread mentions each chat has */
export const countUnreadMentionsByWaId = (unread: {
	[noteId: string]: string;
}) => {
	const counts: { [waId: string]: number } = {};
	Object.values(unread).forEach((waId) => {
		counts[waId] = (counts[waId] ?? 0) + 1;
	});
	return counts;
};

export default mentionsSlice.reducer;
