import { isSameDay, startOfDay, startOfMonth, subDays } from 'date-fns';
import {
	Analytics,
	AnalyticsFilterId,
	AnalyticsInterval,
	AnalyticsStatus,
	MessageCategory,
} from '@src/types/analytics';
import { getIntlLocale } from '@src/helpers/LocaleHelper';
import { WeekStartsOn } from '@src/interfaces/UserPreference';

export type PeriodPreset =
	| 'today'
	| 'last7'
	| 'last30'
	| 'thisMonth'
	| 'custom';

export interface DateRange {
	start: Date;
	end: Date;
}

export interface AnalyticsFilters {
	period: PeriodPreset;
	/** Only for the custom period */
	customRange?: DateRange;
	/** The interval picked, if any; see getInterval */
	interval?: AnalyticsInterval;
	user: AnalyticsFilterId[];
	group: AnalyticsFilterId[];
	tag: AnalyticsFilterId[];
	status: AnalyticsStatus;
}

export const DEFAULT_FILTERS: AnalyticsFilters = {
	period: 'last7',
	user: [],
	group: [],
	tag: [],
	status: 'all',
};

/** Drops the agent, group, tag and status filters, keeping the period and interval */
export const clearFilters = (filters: AnalyticsFilters): AnalyticsFilters => ({
	...DEFAULT_FILTERS,
	period: filters.period,
	customRange: filters.customRange,
	interval: filters.interval,
});

/** Adds the agent, group or tag to its filter, or removes it if it's there */
export const toggleFilter = (
	filters: AnalyticsFilters,
	dimension: 'user' | 'group' | 'tag',
	id: AnalyticsFilterId
): AnalyticsFilters => ({
	...filters,
	[dimension]: filters[dimension].includes(id)
		? filters[dimension].filter((item) => item !== id)
		: [...filters[dimension], id],
});

/** Presets start at midnight, so their first day is whole. They end now. */
export const getPeriodRange = ({
	period,
	customRange,
}: AnalyticsFilters): DateRange => {
	const now = new Date();
	switch (period) {
		case 'custom':
			return customRange ?? { start: subDays(startOfDay(now), 6), end: now };
		case 'today':
			return { start: startOfDay(now), end: now };
		case 'last30':
			return { start: subDays(startOfDay(now), 29), end: now };
		case 'thisMonth':
			return { start: startOfMonth(now), end: now };
		default:
			return { start: subDays(startOfDay(now), 6), end: now };
	}
};

export const toUnix = (date: Date) => Math.floor(date.getTime() / 1000);

/** The API refuses more */
const MAX_BUCKETS = 1000;

/** From finest to coarsest, with their shortest length in seconds */
const INTERVAL_SECONDS: [AnalyticsInterval, number][] = [
	['15m', 900],
	['30m', 1800],
	['hour', 3600],
	['day', 23 * 3600],
	['week', 7 * 86400 - 3600],
	['month', 28 * 86400 - 3600],
];

/** The intervals that split the range into few enough buckets for the API */
export const getAllowedIntervals = ({ start, end }: DateRange) => {
	// The API moves both ends outwards to 15-minute marks
	const seconds =
		(Math.ceil(toUnix(end) / 900) - Math.floor(toUnix(start) / 900)) * 900;
	return INTERVAL_SECONDS.filter(
		([interval, length]) =>
			// Longer intervals can be cut at both ends of the range
			Math.ceil(seconds / length) + (interval === '15m' ? 0 : 1) <= MAX_BUCKETS
	).map(([interval]) => interval);
};

/**
 * The interval picked, or the finest one allowed if that is too fine for the
 * range. Until one is picked: hours for a single day, else days.
 */
export const getInterval = (
	picked: AnalyticsInterval | undefined,
	range: DateRange
): AnalyticsInterval => {
	const allowed = getAllowedIntervals(range);
	// A day is 25 hours long when daylight saving time ends
	const isSingleDay = toUnix(range.end) - toUnix(range.start) <= 25 * 3600;
	const interval = picked ?? (isSingleDay ? 'hour' : 'day');
	return allowed.includes(interval) ? interval : allowed[0];
};

export const isWithinDay = (interval: AnalyticsInterval) =>
	interval === '15m' || interval === '30m' || interval === 'hour';

/** The API knows no weeks from Saturday: Sunday is the closest */
export const getWeekStartParam = (weekStartsOn: WeekStartsOn) =>
	weekStartsOn === 1 ? 'monday' : 'sunday';

/** Categorical slots, in a fixed order that stays colour-blind safe */
export const SERIES_COLORS = [
	'#2a78d6',
	'#eb6834',
	'#1baf7a',
	'#eda100',
	'#e87ba4',
	'#008300',
	'#4a3aa7',
	'#e34948',
];
/** Rest of the rows, folded into one series */
export const OTHER_COLOR = '#aab0bf';

export const MESSAGE_CATEGORIES: MessageCategory[] = [
	'marketing',
	'utility',
	'authentication',
	'service',
	'unknown',
];

export const MESSAGE_CATEGORY_COLORS: Record<MessageCategory, string> = {
	marketing: SERIES_COLORS[0],
	utility: SERIES_COLORS[1],
	authentication: SERIES_COLORS[2],
	service: SERIES_COLORS[3],
	unknown: OTHER_COLOR,
};

/** 45s, 4m 12s, 3h 5m, 2d 4h; an en dash when there is nothing to show */
export const formatDuration = (seconds: number | null | undefined) => {
	if (seconds === null || seconds === undefined) return '–';

	const total = Math.round(seconds);
	if (total < 60) return `${total}s`;

	const minutes = Math.floor(total / 60);
	if (minutes < 60) {
		const rest = total % 60;
		return rest ? `${minutes}m ${rest}s` : `${minutes}m`;
	}

	const hours = Math.floor(minutes / 60);
	if (hours < 24) {
		const rest = minutes % 60;
		return rest ? `${hours}h ${rest}m` : `${hours}h`;
	}

	const days = Math.floor(hours / 24);
	const rest = hours % 24;
	return rest ? `${days}d ${rest}h` : `${days}d`;
};

/** Only the largest unit, rounded: for axis ticks */
export const formatDurationShort = (seconds: number) => {
	if (seconds < 60) return `${Math.round(seconds)}s`;
	if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
	if (seconds < 86400) return `${Math.round(seconds / 3600)}h`;
	return `${Math.round(seconds / 86400)}d`;
};

export const formatNumber = (value: number | null | undefined, lang: string) =>
	value === null || value === undefined
		? '–'
		: new Intl.NumberFormat(getIntlLocale(lang)).format(value);

export const formatPercent = (share: number, lang: string) =>
	new Intl.NumberFormat(getIntlLocale(lang), {
		style: 'percent',
		maximumFractionDigits: 0,
	}).format(share);

/** The days of a week's bucket, which the period may cut short */
const formatWeek = (
	timestamp: number,
	{ buckets, end }: Analytics['period'],
	lang: string
) => {
	const next = buckets[buckets.indexOf(timestamp) + 1] ?? end;
	return formatDateRange(
		{ start: new Date(timestamp * 1000), end: new Date(next * 1000) },
		lang
	);
};

/** Formats buckets with the options for days or for times within a day */
const createBucketFormatter = (
	period: Analytics['period'],
	lang: string,
	day: Intl.DateTimeFormatOptions,
	time: Intl.DateTimeFormatOptions
): ((timestamp: number) => string) => {
	const { granularity } = period;
	if (granularity === 'week') {
		return (timestamp) => formatWeek(timestamp, period, lang);
	}

	let options = day;
	if (granularity === 'month') options = { month: 'short', year: 'numeric' };
	else if (isWithinDay(granularity)) options = time;

	const format = new Intl.DateTimeFormat(getIntlLocale(lang), options);
	return (timestamp) => format.format(timestamp * 1000);
};

/**
 * For the time axis. Make one per axis, not per label: creating it is slow,
 * and an axis formats hundreds of labels to find the ones that fit.
 */
export const getBucketFormatter = (
	period: Analytics['period'],
	lang: string
) => {
	const day = { month: 'short', day: 'numeric' } as const;
	const time = { hour: 'numeric', minute: '2-digit' } as const;
	// A time alone doesn't tell the days of a longer period apart
	const isSingleDay = isSameDay(period.start * 1000, period.end * 1000 - 1);
	return createBucketFormatter(
		period,
		lang,
		day,
		isSingleDay ? time : { ...day, ...time }
	);
};

/** The full date of a bucket, for tooltips */
export const formatBucketLabel = (
	timestamp: number,
	period: Analytics['period'],
	lang: string
) =>
	createBucketFormatter(
		period,
		lang,
		{ weekday: 'short', month: 'short', day: 'numeric' },
		{ month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }
	)(timestamp);

/** Too many buckets for outlined bars and full-size dots, which would cover
 * the data */
export const isDense = ({ buckets }: Analytics['period']) =>
	buckets.length > 60;

/** Shared look of the time axes: no lines, labels thinned out to fit */
export const getTimeAxisProps = (
	period: Analytics['period'],
	lang: string
) => ({
	dataKey: 'bucket',
	tickLine: false,
	axisLine: false,
	tickMargin: 8,
	minTickGap: 16,
	tickFormatter: getBucketFormatter(period, lang),
});

export const VALUE_AXIS_PROPS = {
	tickLine: false,
	axisLine: false,
	width: 44,
} as const;

export const formatDateRange = ({ start, end }: DateRange, lang: string) => {
	// The end is exclusive: a range up to midnight ends the day before
	const last = new Date(end.getTime() - 1);
	const format = new Intl.DateTimeFormat(getIntlLocale(lang), {
		month: 'short',
		day: 'numeric',
		year: start.getFullYear() !== last.getFullYear() ? 'numeric' : undefined,
	});
	return isSameDay(start, last)
		? format.format(start)
		: format.formatRange(start, last);
};

/** Relative change against the previous period, or null if not comparable */
export const getChange = (value: number | null, previous: number | null) =>
	value === null || !previous ? null : (value - previous) / previous;

const csvCell = (value: string | number | null | undefined) => {
	const text = value === null || value === undefined ? '' : String(value);
	return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export const toCsv = (rows: (string | number | null | undefined)[][]) =>
	rows.map((row) => row.map(csvCell).join(',')).join('\n');
