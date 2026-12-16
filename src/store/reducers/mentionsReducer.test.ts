import reducer, {
	addUnreadMention,
	countUnreadMentionsByWaId,
	removeUnreadMention,
	setUnreadMentions,
	startUnreadMentionsRequest,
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

	const run = (...actions: Parameters<typeof reducer>[1][]) =>
		actions.reduce<ReturnType<typeof reducer> | undefined>(reducer, undefined);

	it('keeps what arrived or was read while the mentions were requested', () => {
		const state = run(
			startUnreadMentionsRequest(),
			addUnreadMention(mention('arrived', '1')),
			removeUnreadMention('read'),
			setUnreadMentions([mention('read', '1'), mention('old', '2')])
		);
		expect(state?.unread).toEqual({ arrived: '1', old: '2' });
	});

	it('lets the server say what was read while the socket was closed', () => {
		const state = run(
			addUnreadMention(mention('read elsewhere', '1')),
			startUnreadMentionsRequest(),
			setUnreadMentions([mention('old', '2')])
		);
		expect(state?.unread).toEqual({ old: '2' });
	});
});
