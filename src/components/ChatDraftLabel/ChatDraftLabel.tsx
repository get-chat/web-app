import React from 'react';
import { useTranslation } from 'react-i18next';

/** Marks a chat in a list whose draft reply waits for someone to send it */
const ChatDraftLabel: React.FC = () => {
	const { t } = useTranslation();
	return (
		<span
			className="me-1.25 shrink-0 text-[11px] font-semibold text-primary"
			data-testid="chat-draft-label"
		>
			{t('Draft')}
		</span>
	);
};

export default ChatDraftLabel;
