import { useEffect, useState } from 'react';
import PubSub from 'pubsub-js';
import { isAxiosError } from 'axios';
// @ts-ignore
import decode from 'unescape';
import { Chat } from '@src/types/chats';
import { ChatDraft, ChatDraftEvent } from '@src/types/chatDrafts';
import { discardChatDraft } from '@src/api/chatDraftsApi';
import { translateHTMLInputToText } from '@src/helpers/Helpers';
import { useAppDispatch } from '@src/store/hooks';
import { setChatDraft } from '@src/store/reducers/chatsReducer';
import {
	EVENT_TOPIC_CHAT_DRAFT,
	EVENT_TOPIC_INSERT_INTO_COMPOSER,
} from '@src/Constants';

interface Props {
	waId: string | undefined;
	chat: Chat | undefined;
	input: string;
	isNoteMode: boolean;
}

// The drafts taken into the composer of their chat, by revision
type UsedDrafts = { [revision: string]: { waId: string; isSent: boolean } };

const toText = (input: string) =>
	decode(translateHTMLInputToText(input).trim());

/**
 * The chat's shared draft (GC-125): it goes into the composer when the user
 * takes it, and is discarded once the server took the reply
 */
const useChatDraft = ({ waId, chat, input, isNoteMode }: Props) => {
	const dispatch = useAppDispatch();
	const [usedDrafts, setUsedDrafts] = useState<UsedDrafts>({});

	const draft = chat?.draft ?? undefined;
	const used = draft && usedDrafts[draft.revision];

	const release = (revision: string) =>
		setUsedDrafts((prevState) => {
			const { [revision]: _released, ...others } = prevState;
			return others;
		});

	// The composer was emptied without sending: the draft is offered again
	const isLeftUnused =
		used && !used.isSent && used.waId === waId && !isNoteMode && !toText(input);
	useEffect(() => {
		if (isLeftUnused && draft) release(draft.revision);
	}, [isLeftUnused, draft]);

	const discard = async (chatWaId: string, revision: string) => {
		try {
			await discardChatDraft(chatWaId, revision);
		} catch (error) {
			// Someone else sent, discarded or replaced it
			if (!isAxiosError(error) || error.response?.status !== 404) throw error;
		}
		const event: ChatDraftEvent = {
			action: 'discarded',
			wa_id: chatWaId,
			revision,
			draft: null,
		};
		dispatch(setChatDraft(event));
		PubSub.publish(EVENT_TOPIC_CHAT_DRAFT, event);
	};

	const insertDraft = ({ revision, text }: ChatDraft) => {
		if (!waId) return;
		setUsedDrafts((prevState) => ({
			...prevState,
			[revision]: { waId, isSent: false },
		}));
		// Now, so that the composer has the text when this is rendered
		PubSub.publishSync(EVENT_TOPIC_INSERT_INTO_COMPOSER, {
			waId,
			text,
			isAppended: true,
		});
	};

	/**
	 * To be called when the composer's text is sent: whether it is the draft,
	 * as it was or edited, and what to do once it is sent, or was not
	 */
	const getSentDraft = () => {
		if (!waId || !chat || !draft) return undefined;
		if (used?.waId !== waId && toText(input) !== draft.text) return undefined;
		const { revision } = draft;
		let isAccepted = false;
		return {
			onQueued: () =>
				setUsedDrafts((prevState) => ({
					...prevState,
					[revision]: { waId, isSent: true },
				})),
			onSuccess: () => {
				isAccepted = true;
				discard(chat.wa_id, revision).catch((error) => {
					console.error(error);
					release(revision);
				});
			},
			// Refused, or waiting for a retry: the draft is still there
			onComplete: () => {
				if (!isAccepted) release(revision);
			},
		};
	};

	return {
		// In the composer it is not offered a second time
		offeredDraft: used ? undefined : draft,
		insertDraft,
		discardDraft: discard,
		getSentDraft,
	};
};

export default useChatDraft;
