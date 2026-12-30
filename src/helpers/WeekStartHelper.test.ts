import { getDefaultWeekStartsOn, getWeekStartsOn } from './WeekStartHelper';
import { getUserPreferences } from '@src/helpers/StorageHelper';

jest.mock('@src/helpers/StorageHelper', () => ({
	getUserPreferences: jest.fn(),
}));

describe('week start', () => {
	beforeEach(() => jest.mocked(getUserPreferences).mockReturnValue({}));

	it('is Sunday in Arabic and Monday in the other languages', () => {
		expect(getDefaultWeekStartsOn('ar')).toBe(0);
		expect(getDefaultWeekStartsOn('ar-SA')).toBe(0);
		expect(getDefaultWeekStartsOn('en')).toBe(1);
		expect(getDefaultWeekStartsOn(undefined)).toBe(1);
	});

	it('is the day the user picked, if any', () => {
		jest.mocked(getUserPreferences).mockReturnValue({
			1: { weekStartsOn: 0 },
			2: { weekStartsOn: 1 },
		});
		expect(getWeekStartsOn(1, 'en')).toBe(0);
		expect(getWeekStartsOn(2, 'ar')).toBe(1);
		expect(getWeekStartsOn(3, 'ar')).toBe(0);
	});
});
