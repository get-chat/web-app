// Letters of the scripts written right to left
const RTL_LETTER =
	/[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Adlam}]/u;

/**
 * The direction of a text from its first letter, as dir="auto" decides it:
 * "rtl" for Arabic or Hebrew, "ltr" for Latin and the other scripts, and
 * undefined when it has no letter (digits, emoji, punctuation), so that it
 * follows the layout.
 */
export const getTextDirection = (
	text: string | undefined | null
): 'ltr' | 'rtl' | undefined => {
	const letter = text?.match(/\p{L}/u)?.[0];
	if (!letter) return undefined;
	return RTL_LETTER.test(letter) ? 'rtl' : 'ltr';
};
