import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import Backend from 'i18next-http-backend';
import LanguageDetector from 'i18next-browser-languagedetector';

import TRANSLATION_EN from './locales/en/translation.json';
import TRANSLATION_ES from './locales/es/translation.json';
import TRANSLATION_PL from './locales/pl/translation.json';
import TRANSLATION_PT from './locales/pt/translation.json';
import TRANSLATION_TR from './locales/tr/translation.json';
import sprintf from 'i18next-sprintf-postprocessor';
import { LANGUAGE_STORAGE_KEY } from '@src/helpers/LanguageHelper';
import moment from 'moment';
// Moment's own wording for each language in src/locales but English
import 'moment/locale/es';
import 'moment/locale/pl';
import 'moment/locale/pt-br';
import 'moment/locale/tr';

// Where moment's locale for a language has another name: our Portuguese
// translations are Brazilian, and moment's "pt" is Portugal's
const MOMENT_LOCALES: Record<string, string> = { pt: 'pt-br' };

// Keeps dates (moment) and <html lang> (for screen readers, hyphenation and
// the browser's own controls) in the interface language. Set before init,
// which picks the first language.
i18n.on('languageChanged', () => {
	const language = i18n.resolvedLanguage ?? 'en';
	// English if moment has no locale for it, not the one picked before
	moment.locale([MOMENT_LOCALES[language] ?? language, 'en']);
	document.documentElement.lang = language;
});

i18n
	// load translation using http -> see /public/locales (i.e. https://github.com/i18next/react-i18next/tree/master/example/react/public/locales)
	// learn more: https://github.com/i18next/i18next-http-backend
	// want your translations to be loaded from a professional CDN? => https://github.com/locize/react-tutorial#step-2---use-the-locize-cdn
	.use(Backend)
	// detect user language
	// learn more: https://github.com/i18next/i18next-browser-languageDetector
	.use(LanguageDetector)
	// pass the i18n instance to react-i18next.
	.use(initReactI18next)
	.use(sprintf)
	// init i18next
	// for all options read: https://www.i18next.com/overview/configuration-options
	.init({
		// lng: 'en',
		fallbackLng: 'en',
		compatibilityJSON: 'v4',
		debug: false,
		detection: {
			// A language picked in the language selector wins over the browser's.
			// Only that choice is stored (by changeLanguage in LanguageHelper),
			// not what was detected, so the browser's language keeps deciding
			// for everyone who never picked one.
			order: ['querystring', 'localStorage', 'navigator'],
			lookupLocalStorage: LANGUAGE_STORAGE_KEY,
			caches: [],
			convertDetectedLanguage: (lng: string) => lng.substring(0, 2),
		},
		overloadTranslationOptionHandler: sprintf.overloadTranslationOptionHandler,
		keySeparator: false,
		nsSeparator: false,
		react: {
			useSuspense: false,
		},
		returnObjects: true,
		returnEmptyString: false,
		// saveMissing: true,
		resources: {
			en: { translation: TRANSLATION_EN },
			es: { translation: TRANSLATION_ES },
			pl: { translation: TRANSLATION_PL },
			pt: { translation: TRANSLATION_PT },
			tr: { translation: TRANSLATION_TR },
		},
		interpolation: {
			escapeValue: false, // not needed for react as it escapes by default
		},
	});

export default i18n;
