import axios from '@src/api/axiosInstance';

// Only this revision: 404 when it was replaced or is gone
export const discardChatDraft = async (wa_id: string, revision: string) => {
	await axios.delete(`/chats/${encodeURIComponent(wa_id)}/draft/`, {
		params: { revision },
	});
};
