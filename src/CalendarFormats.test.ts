import moment from 'moment';
import 'moment/locale/es';
import 'moment/locale/tr';
import {
	CALENDAR_NORMAL,
	CALENDAR_SHORT,
	CALENDAR_SHORT_DAYS,
} from '@src/Constants';

// A Tuesday afternoon, and dates before it
const NOW = '2026-12-08T15:45:00';
const format = (
	locale: string,
	date: string,
	calendar: moment.CalendarSpec
): string => {
	moment.locale(locale);
	return moment(date).calendar(moment(NOW), calendar);
};

describe('calendar formats', () => {
	afterEach(() => moment.locale('en'));

	it('keep their English wording and 24-hour clock', () => {
		expect(format('en', '2026-12-08T09:05:00', CALENDAR_NORMAL)).toBe(
			'Today at 9:05'
		);
		expect(format('en', '2026-12-07T21:05:00', CALENDAR_NORMAL)).toBe(
			'Yesterday at 21:05'
		);
		expect(format('en', '2026-12-03T09:05:00', CALENDAR_NORMAL)).toBe(
			'Thursday at 9:05'
		);
		expect(format('en', '2026-01-02T09:05:00', CALENDAR_NORMAL)).toBe(
			'January 2, 2026'
		);
		expect(format('en', '2026-12-08T09:05:00', CALENDAR_SHORT)).toBe('9:05');
		expect(format('en', '2026-12-07T09:05:00', CALENDAR_SHORT)).toBe(
			'Yesterday'
		);
		expect(format('en', '2026-01-02T09:05:00', CALENDAR_SHORT)).toBe(
			'Jan 2, 2026'
		);
		expect(format('en', '2026-12-08T09:05:00', CALENDAR_SHORT_DAYS)).toBe(
			'Today'
		);
	});

	it("use the language's own phrasing and dates in other languages", () => {
		expect(format('es', '2026-12-07T21:05:00', CALENDAR_NORMAL)).toBe(
			'Ayer a las 21:05'
		);
		expect(format('es', '2026-12-03T13:05:00', CALENDAR_NORMAL)).toBe(
			'El jueves pasado a las 13:05'
		);
		expect(format('es', '2026-01-02T09:05:00', CALENDAR_NORMAL)).toBe(
			'2 de enero de 2026'
		);
		expect(format('tr', '2026-12-08T09:05:00', CALENDAR_NORMAL)).toBe(
			'Bugün saat 09:05'
		);
		expect(format('tr', '2026-12-03T09:05:00', CALENDAR_SHORT)).toBe(
			'Perşembe'
		);
	});
});
