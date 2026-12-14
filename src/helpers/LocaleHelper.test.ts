import { getIntlLocale } from './LocaleHelper';

describe('getIntlLocale', () => {
	it('gives Arabic Latin digits and Arabic month names', () => {
		expect(getIntlLocale('ar')).toBe('ar-u-nu-latn');
		expect(new Intl.NumberFormat(getIntlLocale('ar')).format(1234.5)).toMatch(
			/^1[^\d]?234[^\d]5$/
		);
		expect(
			new Intl.DateTimeFormat(getIntlLocale('ar'), {
				month: 'long',
				day: 'numeric',
			}).format(new Date(2026, 11, 8))
		).toBe('8 ديسمبر');
	});

	it('keeps the other languages as they are', () => {
		expect(getIntlLocale('ar-SA')).toBe('ar-SA-u-nu-latn');
		expect(getIntlLocale('tr')).toBe('tr');
		expect(getIntlLocale(undefined)).toBeUndefined();
	});
});
