// @ts-ignore
import { getEmojiDataFromNative, NimbleEmoji } from 'emoji-mart';
import { EMOJI_SET, EMOJI_SHEET_SIZE } from '../Constants';
import data from '../EmojiData.json';
import emojiRegex from 'emoji-regex';

function containsOnlyEmojis(text: string) {
	const onlyEmojis = text.replace(new RegExp('[\u0000-\u1eeff]', 'g'), '');
	const visibleChars = text.replace(new RegExp('[\n\rs]+|( )+', 'g'), '');
	return onlyEmojis.length === visibleChars.length;
}

// NimbleEmoji and not Emoji, which brings an emoji table of its own
export const emojiToHTML = (emoji: any, size: number): string | null =>
	NimbleEmoji({
		html: true,
		emoji,
		size,
		set: EMOJI_SET,
		sheetSize: EMOJI_SHEET_SIZE,
		data,
	});

export const replaceEmojis = (
	message: string,
	ignoreOnlyEmojis: boolean = false
) => {
	if (!message) return;

	const onlyEmojis = !ignoreOnlyEmojis ? containsOnlyEmojis(message) : false;
	const regex = emojiRegex();

	return message.replace(regex, function (occurrence) {
		// TODO: Finding emoji data is too slow, find an alternative or improve it
		const emojiData = getEmojiDataFromNative(occurrence, EMOJI_SET, data);
		if (emojiData) {
			// Emoji might be null
			return emojiToHTML(emojiData, onlyEmojis ? 44 : 22) ?? occurrence;
		} else {
			return occurrence;
		}
	});
};
