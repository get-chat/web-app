import i18n from 'i18next';

export interface AppLanguage {
	/** ISO 639-1 code, as the folders in src/locales are named */
	code: string;
	/** The language's own name for itself, shown as it is in every language */
	nativeName: string;
	/** For when the browser cannot name the language in the current one */
	englishName: string;
}

// The languages in src/locales, in the order of their codes. Also the
// languages i18next offers (supportedLngs in i18n.ts): another browser
// language gets English. Shown as two-letter codes, not flags: a flag is a
// country, and Arabic, Spanish or Portuguese are spoken in many.
export const APP_LANGUAGES: AppLanguage[] = [
	{ code: 'ar', nativeName: 'العربية', englishName: 'Arabic' },
	{ code: 'en', nativeName: 'English', englishName: 'English' },
	{ code: 'es', nativeName: 'Español', englishName: 'Spanish' },
	{ code: 'pl', nativeName: 'Polski', englishName: 'Polish' },
	{ code: 'pt', nativeName: 'Português', englishName: 'Portuguese' },
	{ code: 'tr', nativeName: 'Türkçe', englishName: 'Turkish' },
];

export const SUPPORTED_LANGUAGE_CODES = APP_LANGUAGES.map(({ code }) => code);

/**
 * Where a language picked by hand is kept. Only that choice is stored, so
 * without one the browser's language still decides (see i18n.ts).
 */
export const LANGUAGE_STORAGE_KEY = 'interface_language';

/** The language the interface is shown in, as one of APP_LANGUAGES */
export const getCurrentLanguage = (language?: string): AppLanguage =>
	APP_LANGUAGES.find(({ code }) => code === language) ??
	APP_LANGUAGES.find(({ code }) => code === 'en')!;

/** A language's name in another, e.g. "Polish" or, in Spanish, "polaco" */
export const getLanguageName = (
	language: AppLanguage,
	inLanguage: string
): string => {
	try {
		const name = new Intl.DisplayNames([inLanguage], { type: 'language' }).of(
			language.code
		);
		if (name && name !== language.code) {
			return name.charAt(0).toLocaleUpperCase(inLanguage) + name.slice(1);
		}
	} catch {
		// Intl.DisplayNames is missing in older browsers
	}
	return language.englishName;
};

/**
 * Shows the interface in a language and remembers it on this device. Straight
 * into localStorage, not through StorageHelper: i18next's language detector
 * reads this raw key itself when the app starts (see i18n.ts).
 */
export const changeLanguage = (code: string) => {
	try {
		window.localStorage.setItem(LANGUAGE_STORAGE_KEY, code);
	} catch {
		// Storage is blocked: the choice lasts until the page is reloaded
	}
	return i18n.changeLanguage(code);
};
