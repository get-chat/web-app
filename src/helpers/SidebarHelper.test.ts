import {
	filterChat,
	handleChatAssignmentEvent,
} from '@src/helpers/SidebarHelper';
import { Chat, ChatList } from '@src/types/chats';
import { ChatAssignmentEvent } from '@src/types/chatAssignment';
import { Message } from '@src/types/messages';
import { User } from '@src/types/users';

const WA_ID = '905383192532';
const SALES = { id: 5, name: 'Sales' };
const SUPPORT = { id: 6, name: 'Support' };
const TAG_ID = 9;

const buildUser = (canReadChats: User['permissions']['can_read_chats']) =>
	({
		id: 1,
		username: 'ann',
		groups: [SALES],
		permissions: { can_read_chats: canReadChats },
	} as unknown as User);

const buildChat = (chat: Partial<Chat> = {}) =>
	({
		wa_id: WA_ID,
		tags: [],
		assigned_to_user: undefined,
		assigned_group: undefined,
		contact: { wa_id: WA_ID, resolved: false, blocked: false },
		...chat,
	} as unknown as Chat);

describe('filterChat: waiting chats (GC-82)', () => {
	const ann = buildUser('all');
	const assigned = buildChat({ assigned_to_user: ann });

	const filter = (
		chat: Chat,
		{
			tagId,
			groupId,
			isUnread,
		}: { tagId?: number; groupId?: number; isUnread?: boolean } = {}
	) =>
		filterChat(
			ann,
			chat,
			{},
			tagId,
			false,
			groupId,
			isUnread,
			false,
			// filterWaiting
			true
		);

	it('shows waiting chats only', () => {
		expect(filter(buildChat())).toBe(true);
		expect(filter(assigned)).toBe(false);
	});

	it('shows every chat while the filter is off', () => {
		expect(filterChat(ann, assigned, {})).toBe(true);
	});

	// The other filters return early: waiting has to be checked before them
	it('narrows down a group', () => {
		expect(
			filter(buildChat({ assigned_group: SALES }), { groupId: SALES.id })
		).toBe(true);
		expect(
			filter(buildChat({ assigned_group: SUPPORT }), { groupId: SALES.id })
		).toBe(false);
		expect(
			filter(buildChat({ assigned_group: SALES, assigned_to_user: ann }), {
				groupId: SALES.id,
			})
		).toBe(false);
	});

	it('narrows down a tag', () => {
		const tags = [{ id: TAG_ID }] as Chat['tags'];
		expect(filter(buildChat({ tags }), { tagId: TAG_ID })).toBe(true);
		expect(filter(buildChat(), { tagId: TAG_ID })).toBe(false);
		expect(
			filter(buildChat({ tags, assigned_to_user: ann }), { tagId: TAG_ID })
		).toBe(false);
	});

	it('narrows down unread chats', () => {
		expect(filter(buildChat(), { isUnread: true })).toBe(false);
	});
});

describe('handleChatAssignmentEvent: a chat that is not loaded loses its user', () => {
	const unassigned = {
		event1: {
			customer_wa_id: WA_ID,
			assignment_event: {
				wa_id: WA_ID,
				timestamp: 1,
				assigned_to_user_was_cleared: true,
				assigned_group_was_cleared: false,
			} as ChatAssignmentEvent,
		} as unknown as Message,
	};

	const handle = (
		user: User,
		isWaitingFilterActive: boolean,
		chats: ChatList = {}
	) =>
		handleChatAssignmentEvent(user, chats, unassigned, isWaitingFilterActive)
			?.newMissingChats;

	it('fetches it while waiting chats are shown', () => {
		expect(handle(buildUser('all'), true)).toEqual([WA_ID]);
	});

	it('does not fetch it without the filter', () => {
		expect(handle(buildUser('all'), false)).toEqual([]);
	});

	it('does not fetch a chat that is loaded', () => {
		expect(
			handle(buildUser('all'), true, { [`chat_${WA_ID}`]: buildChat() })
		).toEqual([]);
	});

	// The event reaches every user and does not name the chat's group, so they
	// may not be able to read it. A failed fetch is retried every 2 seconds.
	it.each(['group', 'user', 'none'] as const)(
		'does not fetch it for a user who can read %s chats',
		(canReadChats) => {
			expect(handle(buildUser(canReadChats), true)).toEqual([]);
		}
	);
});
