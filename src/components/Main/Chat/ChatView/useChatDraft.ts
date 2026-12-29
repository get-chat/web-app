import { useEffect, useLayoutEffect, useState } from 'react';
import PubSub from 'pubsub-js';
import { isAxiosError } from 'axios';
import { useTranslation } from 'react-i18next';
// @ts-ignore
import decode from 'unescape';
import { Chat } from '@src/types/chats';
import { ChatDraft, ChatDraftEvent } from '@src/types/chatDrafts';
import { discardChatDraft } from '@src/api/chatDraftsApi';
import { translateHTMLInputToText } from '@src/helpers/Helpers';
import {
	getUsedChatDraft,
	storeUsedChatDraft,
} from '@src/helpers/StorageHelper';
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
type UsedDrafts = {
	[revision: string]: {
		waId: string;
		// What was in the composer before
		typedText: string;
		isSent: boolean;
	};
};

// Before a sent draft that could not be discarded is tried again
const DISCARD_RETRY_DELAYS = [2000, 10000];

const toText = (input: string) =>
	decode(translateHTMLInputToText(input).trim());

/**
 * The chat's shared draft (GC-125): it goes into the composer when the user
 * takes it, and is discarded once the server took the reply
 */
const useChatDraft = ({ waId, chat, input, isNoteMode }: Props) => {
	const { t } = useTranslation();
	const dispatch = useAppDispatch();
	const [usedDrafts, setUsedDrafts] = useState<UsedDrafts>({});

	const draft = chat?.draft ?? undefined;
	const used = draft && usedDrafts[draft.revision];

	const forgetStored = (chatWaId: string, revision: string) => {
		if (getUsedChatDraft(chatWaId)?.revision === revision) {
			storeUsedChatDraft(chatWaId, undefined);
		}
	};

	const release = (chatWaId: string, revision: string) => {
		forgetStored(chatWaId, revision);
		setUsedDrafts((prevState) => {
			const { [revision]: _released, ...others } = prevState;
			return others;
		});
	};

	// After a reload the composer has its text back, and with it the draft.
	// Before the draft is painted, so that it does not flash
	const revision = draft?.revision;
	useLayoutEffect(() => {
		const stored = waId ? getUsedChatDraft(waId) : undefined;
		if (!waId || !stored || stored.revision !== revision) return;
		setUsedDrafts((prevState) =>
			prevState[revision]
				? prevState
				: {
						...prevState,
						[revision]: { waId, typedText: stored.typedText, isSent: false },
				  }
		);
	}, [waId, revision]);

	// The composer was emptied without sending, or has again what was in it
	// before the draft: the draft is offered again
	const isLeftUnused =
		used &&
		!used.isSent &&
		used.waId === waId &&
		!isNoteMode &&
		['', used.typedText].includes(toText(input));
	useEffect(() => {
		if (isLeftUnused && revision) release(used.waId, revision);
	}, [isLeftUnused, revision]);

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
		PubSub.publishSync(EVENT_TOPIC_CHAT_DRAFT, event);
	};

	// The message went out: the draft must not be offered again, whatever happens
	const discardSent = async (chatWaId: string, sentRevision: string) => {
		for (const delay of [...DISCARD_RETRY_DELAYS, undefined]) {
			try {
				return await discard(chatWaId, sentRevision);
			} catch (error) {
				console.error(error);
				if (delay === undefined) {
					window.displayCustomError(t('The draft could not be discarded.'));
				} else {
					await new Promise((resolve) => setTimeout(resolve, delay));
				}
			}
		}
	};

	const insertDraft = ({ revision, text }: ChatDraft) => {
		if (!waId) return;
		const typedText = toText(input);
		storeUsedChatDraft(waId, { revision, typedText });
		setUsedDrafts((prevState) => ({
			...prevState,
			[revision]: { waId, typedText, isSent: false },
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
			onQueued: () => {
				forgetStored(waId, revision);
				setUsedDrafts((prevState) => ({
					...prevState,
					[revision]: { waId, typedText: '', isSent: true },
				}));
			},
			onSuccess: () => {
				isAccepted = true;
				discardSent(chat.wa_id, revision);
			},
			// Refused: the draft is still to be sent. While its message waits for a
			// retry it is not, or the customer could get it twice
			onComplete: (willBeRetried?: boolean) => {
				if (!isAccepted && !willBeRetried) release(waId, revision);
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
