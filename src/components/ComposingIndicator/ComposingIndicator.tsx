import React, { useEffect, useState } from 'react';
import PubSub from 'pubsub-js';
import { useTranslation } from 'react-i18next';
import { EVENT_TOPIC_COMPOSING } from '@src/Constants';
import { ComposingEvent } from '@src/types/chatNotes';
import { getUserDisplayName } from '@src/helpers/ChatNoteHelper';

// How long someone counts as replying after their last composing event (the
// server forwards one every 2 s at most while they type)
export const COMPOSING_VISIBLE_MS = 5000;

export type ComposingUsers = {
	[userId: number]: { name: string; until: number };
};

/** The users still replying at `now`, by name */
export const getComposingNames = (users: ComposingUsers, now: number) =>
	Object.values(users)
		.filter((user) => user.until > now)
		.map((user) => user.name)
		.sort((a, b) => a.localeCompare(b));

interface Props {
	// The open chat, as routed and as loaded (its canonical wa_id)
	waId: string | undefined;
	chatWaId?: string;
	// The user's own typing, from another tab, is not shown
	currentUserId?: number;
}

/** "Anna is replying…": other members typing a reply in the open chat */
const ComposingIndicator: React.FC<Props> = ({
	waId,
	chatWaId,
	currentUserId,
}) => {
	const { t } = useTranslation();
	const [users, setUsers] = useState<ComposingUsers>({});
	const [now, setNow] = useState(() => Date.now());

	useEffect(() => {
		setUsers({});
		const token = PubSub.subscribe(
			EVENT_TOPIC_COMPOSING,
			(msg: string, event: ComposingEvent) => {
				if (!waId || (event.wa_id !== waId && event.wa_id !== chatWaId)) return;
				if (event.user.id === currentUserId) return;
				const at = Date.now();
				setNow(at);
				setUsers((prevState) => ({
					...prevState,
					[event.user.id]: {
						name: getUserDisplayName(event.user),
						until: at + COMPOSING_VISIBLE_MS,
					},
				}));
			}
		);
		return () => {
			PubSub.unsubscribe(token);
		};
	}, [waId, chatWaId, currentUserId]);

	const names = getComposingNames(users, now);

	// Ticks while someone is shown, so the line goes once they stop
	useEffect(() => {
		if (names.length === 0) return;
		const id = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(id);
	}, [names.length]);

	if (names.length === 0) return null;

	let text;
	if (names.length === 1) {
		text = t('%s is replying…', names[0]);
	} else if (names.length === 2) {
		text = t('%s and %s are replying…', names[0], names[1]);
	} else {
		text = t('Several people are replying…');
	}

	return (
		<div
			className="truncate border-s border-[lightgray] px-5 pt-1 text-[12px] text-ink/60 italic max-md:border-s-0"
			aria-live="polite"
			data-testid="composing-indicator"
		>
			{text}
		</div>
	);
};

export default ComposingIndicator;
