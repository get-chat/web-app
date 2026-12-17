import React from 'react';
import { User } from '@src/types/users';

interface Props {
	// Fetched with the open chats, see fetchUsers()
	user?: User;
}

/**
 * A user's open chats and the maximum that applies, "7 / 20", or only "7"
 * without one. Reads left to right in every language.
 */
const OpenChatsCount: React.FC<Props> = ({ user }) => {
	if (user?.open_chats === undefined) return null;

	const maximum = user.effective_max_open_chats ?? null;

	return (
		<span dir="ltr" className="tabular-nums">
			{maximum === null ? user.open_chats : `${user.open_chats} / ${maximum}`}
		</span>
	);
};

export default OpenChatsCount;
