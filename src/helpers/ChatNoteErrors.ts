import axios from 'axios';

const firstString = (value: unknown): string | undefined => {
	if (typeof value === 'string') return value;
	if (Array.isArray(value)) return firstString(value[0]);
	return undefined;
};

/**
 * What the server said is wrong with a note request (a mention of someone
 * who cannot read the chat, a blank text, a forbidden edit), if it said so
 */
export const getNoteRequestError = (error: unknown): string | undefined => {
	if (!axios.isAxiosError(error)) return undefined;
	const data = error.response?.data as Record<string, unknown> | undefined;
	if (!data || typeof data !== 'object') return undefined;
	return (
		firstString(data.mentioned_user_ids) ??
		firstString(data.text) ??
		firstString(data.detail) ??
		firstString(data.non_field_errors)
	);
};
