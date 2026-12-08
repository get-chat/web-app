/**
 * The Intl locale for an interface language. Arabic keeps Latin digits
 * ("-u-nu-latn"), as Saudi business software shows them; month and day names
 * are still Arabic.
 */
export const getIntlLocale = (language: string | undefined) => {
	if (!language) return undefined;
	return language.split('-')[0] === 'ar' ? `${language}-u-nu-latn` : language;
};
