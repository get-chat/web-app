import {
	clearFilters,
	DEFAULT_FILTERS,
	formatBucketLabel,
	formatDateRange,
	formatDuration,
	getAllowedIntervals,
	getBucketFormatter,
	getChange,
	getInterval,
	getPeriodRange,
	getWeekStartParam,
	toCsv,
	toggleFilter,
	toUnix,
} from '@src/components/Analytics/analyticsHelpers';
import { AnalyticsInterval } from '@src/types/analytics';

describe('formatDuration', () => {
	it('shows the two largest units', () => {
		expect(formatDuration(45)).toBe('45s');
		expect(formatDuration(252)).toBe('4m 12s');
		expect(formatDuration(3600)).toBe('1h');
		expect(formatDuration(11100)).toBe('3h 5m');
		expect(formatDuration(2667299.7)).toBe('30d 20h');
	});

	it('shows a dash when there is nothing to average', () => {
		expect(formatDuration(null)).toBe('–');
	});
});

describe('getChange', () => {
	it('is relative to the previous period', () => {
		expect(getChange(15, 10)).toBe(0.5);
		expect(getChange(5, 10)).toBe(-0.5);
	});

	it('is not comparable without a previous value', () => {
		expect(getChange(5, 0)).toBeNull();
		expect(getChange(5, null)).toBeNull();
		expect(getChange(null, 10)).toBeNull();
	});
});

describe('getPeriodRange', () => {
	it('starts presets at midnight, so day buckets match calendar days', () => {
		const { start, end } = getPeriodRange({
			...DEFAULT_FILTERS,
			period: 'last7',
		});
		expect(start.getHours()).toBe(0);
		expect(start.getMinutes()).toBe(0);
		expect(
			Math.round((end.getTime() - start.getTime()) / 864e5)
		).toBeLessThanOrEqual(7);
	});

	it('uses the custom range as given', () => {
		const customRange = {
			start: new Date(2026, 8, 1),
			end: new Date(2026, 9, 1),
		};
		expect(
			getPeriodRange({ ...DEFAULT_FILTERS, period: 'custom', customRange })
		).toBe(customRange);
	});
});

describe('formatDateRange', () => {
	// Intl puts thin spaces around the dash
	const format = (start: Date, end: Date) =>
		formatDateRange({ start, end }, 'en').replace(/\s/g, ' ');

	it('treats the end as exclusive', () => {
		expect(format(new Date(2026, 8, 1), new Date(2026, 9, 1))).toBe(
			'Sep 1 – 30'
		);
		expect(format(new Date(2026, 9, 6), new Date(2026, 9, 6, 15))).toBe(
			'Oct 6'
		);
	});
});

describe('intervals', () => {
	const range = (days: number) => ({
		start: new Date(2026, 5, 1),
		end: new Date(2026, 5, 1 + days),
	});

	it('offers those of at most 1,000 buckets', () => {
		expect(getAllowedIntervals(range(7))[0]).toBe('15m');
		expect(getAllowedIntervals(range(11))[0]).toBe('30m');
		expect(getAllowedIntervals(range(30))[0]).toBe('hour');
		expect(getAllowedIntervals(range(366))).toEqual(['day', 'week', 'month']);
	});

	it('is hours for a day and days for longer, until one is picked', () => {
		expect(getInterval(undefined, range(1))).toBe('hour');
		expect(getInterval(undefined, range(2))).toBe('day');
		expect(getInterval('month', range(1))).toBe('month');
	});

	it('is the finest one allowed if the picked one is too fine', () => {
		expect(getInterval('15m', range(30))).toBe('hour');
		expect(getInterval('15m', range(366))).toBe('day');
	});

	it('starts weeks on Sunday for Saturday, which the API does not know', () => {
		expect([0, 1, 6].map((day) => getWeekStartParam(day as 0 | 1 | 6))).toEqual(
			['sunday', 'monday', 'sunday']
		);
	});
});

describe('buckets', () => {
	const formatBucket: typeof formatBucketLabel = (timestamp, period, lang) =>
		getBucketFormatter(period, lang)(timestamp);

	const format = (
		formatter: typeof formatBucketLabel,
		granularity: AnalyticsInterval,
		dates: Date[],
		index = 0
	) => {
		const times = dates.map(toUnix);
		const period = {
			start: times[0],
			end: times[times.length - 1],
			previous_start: 0,
			granularity,
			buckets: times.slice(0, -1),
		};
		// Intl puts thin and narrow spaces into times and ranges
		return formatter(times[index], period, 'en').replace(/\s/g, ' ');
	};

	it('shows times, with the day in periods of several days', () => {
		const start = new Date(2026, 11, 6, 14, 30);
		const sameDay = [start, new Date(2026, 11, 7)];
		const longer = [start, new Date(2026, 11, 8)];
		expect(format(formatBucket, '15m', sameDay)).toBe('2:30 PM');
		expect(format(formatBucket, '30m', longer)).toBe('Dec 6, 2:30 PM');
		expect(format(formatBucketLabel, 'hour', sameDay)).toBe('Dec 6, 02:30 PM');
	});

	it('shows days and months', () => {
		const dates = [new Date(2026, 11, 6), new Date(2027, 0, 1)];
		expect(format(formatBucket, 'day', dates)).toBe('Dec 6');
		expect(format(formatBucketLabel, 'day', dates)).toBe('Sun, Dec 6');
		expect(format(formatBucket, 'month', dates)).toBe('Dec 2026');
		expect(format(formatBucketLabel, 'month', dates)).toBe('Dec 2026');
	});

	it('shows the days of a week, cut at the period', () => {
		const dates = [
			new Date(2026, 11, 4),
			new Date(2026, 11, 6),
			new Date(2026, 11, 13),
			new Date(2026, 11, 13, 15),
		];
		expect(format(formatBucket, 'week', dates, 0)).toBe('Dec 4 – 5');
		expect(format(formatBucketLabel, 'week', dates, 1)).toBe('Dec 6 – 12');
		expect(format(formatBucket, 'week', dates, 2)).toBe('Dec 13');
	});
});

describe('filters', () => {
	it('toggles an agent, group or tag', () => {
		const once = toggleFilter(DEFAULT_FILTERS, 'user', 3);
		expect(once.user).toEqual([3]);
		expect(toggleFilter(once, 'user', 'none').user).toEqual([3, 'none']);
		expect(toggleFilter(once, 'user', 3).user).toEqual([]);
	});

	it('clears everything but the period and interval', () => {
		const filters = {
			...DEFAULT_FILTERS,
			period: 'last30' as const,
			interval: 'week' as const,
			tag: [1],
			status: 'open' as const,
		};
		expect(clearFilters(filters)).toEqual({
			...DEFAULT_FILTERS,
			period: 'last30',
			interval: 'week',
		});
	});
});

describe('toCsv', () => {
	it('quotes cells that need it and leaves nulls empty', () => {
		expect(
			toCsv([
				['Date', 'Name'],
				['2026-10-06', 'Smith, "Jo"'],
				[null, 3],
			])
		).toBe('Date,Name\n2026-10-06,"Smith, ""Jo"""\n,3');
	});
});
