import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { ChatMention } from '@src/types/chatNotes';

interface MentionsState {
	// The chat (wa_id) of each note that mentions the current user and that
	// they have not read yet, by note id
	unread: { [noteId: string]: string };
}

const initialState: MentionsState = {
	unread: {},
};

const mentionsSlice = createSlice({
	name: 'mentions',
	initialState,
	reducers: {
		setUnreadMentions: (state, action: PayloadAction<ChatMention[]>) => {
			state.unread = {};
			action.payload.forEach((mention) => {
				if (!mention.read_at && !mention.note.deleted_at) {
					state.unread[mention.note.id] = mention.note.wa_id;
				}
			});
		},
		addUnreadMention: (state, action: PayloadAction<ChatMention>) => {
			const { note, read_at } = action.payload;
			if (!read_at && !note.deleted_at) {
				state.unread[note.id] = note.wa_id;
			}
		},
		removeUnreadMention: (state, action: PayloadAction<string>) => {
			delete state.unread[action.payload];
		},
	},
});

export const { setUnreadMentions, addUnreadMention, removeUnreadMention } =
	mentionsSlice.actions;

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
