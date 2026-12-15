import reducer, {
	addUnreadMention,
	countUnreadMentionsByWaId,
	removeUnreadMention,
	setUnreadMentions,
} from '@src/store/reducers/mentionsReducer';
import { ChatMention, ChatNote } from '@src/types/chatNotes';

const mention = (
	id: string,
	waId: string,
	extra: Partial<ChatNote> = {},
	readAt: number | null = null
): ChatMention => ({
	note: {
		id,
		wa_id: waId,
		author: null,
		text: '',
		mentioned_user_ids: [],
		created_at: 1,
		edited_at: null,
		deleted_at: null,
		...extra,
	},
	read_at: readAt,
});

describe('mentionsReducer', () => {
	it('keeps the unread mentions of notes not deleted, by chat', () => {
		let state = reducer(
			undefined,
			setUnreadMentions([
				mention('a', '1'),
				mention('b', '1'),
				mention('c', '2', {}, 5),
				mention('d', '2', { deleted_at: 3 }),
			])
		);
		expect(countUnreadMentionsByWaId(state.unread)).toEqual({ '1': 2 });

		state = reducer(state, addUnreadMention(mention('e', '2')));
		expect(countUnreadMentionsByWaId(state.unread)).toEqual({
			'1': 2,
			'2': 1,
		});

		state = reducer(state, removeUnreadMention('a'));
		expect(state.unread).toEqual({ b: '1', e: '2' });
	});
});
