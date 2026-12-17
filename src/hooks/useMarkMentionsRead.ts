import { useEffect, useRef } from 'react';
import { useAppDispatch, useAppSelector } from '@src/store/hooks';
import { readMention } from '@src/api/chatNotesApi';
import { removeUnreadMention } from '@src/store/reducers/mentionsReducer';

/**
 * Marks the user's unread mentions in the open chat read, while the window
 * has the focus: on opening the chat, and as new mentions arrive in it.
 * Mentions name the chat by its canonical wa_id (chatWaId), which may differ
 * from the one it was opened by.
 */
const useMarkMentionsRead = (waId: string | undefined, chatWaId?: string) => {
	const dispatch = useAppDispatch();
	const unread = useAppSelector((state) => state.mentions.unread);
	const isBlurred = useAppSelector((state) => state.UI.isBlurred);
	// Mentions being marked, so a re-render does not mark them twice
	const marking = useRef(new Set<string>());

	useEffect(() => {
		if (!waId || isBlurred) return;
		Object.entries(unread).forEach(([noteId, noteWaId]) => {
			if (noteWaId !== waId && noteWaId !== chatWaId) return;
			if (marking.current.has(noteId)) return;
			marking.current.add(noteId);
			readMention(noteId)
				.then(() => dispatch(removeUnreadMention(noteId)))
				.catch((error) => {
					// A 404: the note was deleted or the chat is no longer the
					// user's; either way there is nothing left to read
					if (error?.response?.status === 404) {
						dispatch(removeUnreadMention(noteId));
					} else {
						console.error(error);
					}
				})
				.finally(() => marking.current.delete(noteId));
		});
	}, [waId, chatWaId, unread, isBlurred]);
};

export default useMarkMentionsRead;
