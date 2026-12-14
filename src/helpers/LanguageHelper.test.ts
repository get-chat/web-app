import i18n from 'i18next';
import {
	APP_LANGUAGES,
	changeLanguage,
	getCurrentLanguage,
	getLanguageName,
	LANGUAGE_STORAGE_KEY,
} from './LanguageHelper';

jest.mock('i18next', () => ({ changeLanguage: jest.fn() }));

const spanish = APP_LANGUAGES.find(({ code }) => code === 'es')!;

describe('LanguageHelper', () => {
	afterEach(() => window.localStorage.clear());

	it('falls back to English for a language the app does not have', () => {
		expect(getCurrentLanguage('de').code).toBe('en');
		expect(getCurrentLanguage(undefined).code).toBe('en');
		expect(getCurrentLanguage('tr').nativeName).toBe('Türkçe');
	});

	it('names a language in the current one, capitalised', () => {
		expect(getLanguageName(spanish, 'en')).toBe('Spanish');
		expect(getLanguageName(spanish, 'pl')).toBe('Hiszpański');
	});

	it('keeps a picked language for the next visit', () => {
		changeLanguage('pl');
		expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('pl');
		expect(i18n.changeLanguage).toHaveBeenCalledWith('pl');
	});
});
