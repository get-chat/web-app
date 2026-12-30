import { getUserPreferences } from '@src/helpers/StorageHelper';
import { WeekStartsOn } from '@src/interfaces/UserPreference';

/** Sunday in Arabic, as in Saudi Arabia; Monday in the other languages */
export const getDefaultWeekStartsOn = (
	language: string | undefined
): WeekStartsOn => (language?.split('-')[0] === 'ar' ? 0 : 1);

/** The day the user picked in the date range dialog, else their language's */
export const getWeekStartsOn = (
	userId: number | undefined,
	language: string | undefined
): WeekStartsOn =>
	getUserPreferences()?.[userId ?? 0]?.weekStartsOn ??
	getDefaultWeekStartsOn(language);
