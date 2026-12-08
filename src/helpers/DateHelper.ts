import moment from 'moment';
import i18next from 'i18next';
import { getIntlLocale } from '@src/helpers/LocaleHelper';

const getUnixTimestamp = () => {
	return new Date().getTime() / 1000;
};

const getPastHoursByTimestamp = (timestamp: number) => {
	const momentDate = moment.unix(timestamp);
	const curDate = moment(new Date());
	return curDate.diff(momentDate, 'hours');
};

const isSameDay = (d1: Date, d2: Date): boolean => {
	return (
		d1.getFullYear() === d2.getFullYear() &&
		d1.getMonth() === d2.getMonth() &&
		d1.getDate() === d2.getDate()
	);
};

const formatDate = (date?: Date) => {
	return date ? moment(date).format('yyyy-MM-DD') : undefined;
};

const formatDateRangeFilters = (
	filterStartDate?: Date,
	filterEndDate?: Date
) => {
	let result = '';
	if (filterStartDate) {
		result = filterStartDate.toLocaleDateString(
			getIntlLocale(i18next.language)
		);
	}

	if (filterStartDate && filterEndDate) {
		if (isSameDay(filterStartDate, filterEndDate)) {
			return result;
		}

		result +=
			' - ' + filterEndDate.toLocaleDateString(getIntlLocale(i18next.language));
	}

	return result;
};

const convertDateToUnixTimestamp = (date: Date) => {
	return Math.floor(date.getTime() / 1000);
};

// A translated text as a literal in a moment format
const literal = (text: string) => `[${text.replace(/[[\]]/g, '')}]`;

// moment's calendar formats, in the interface language: the time of today's
// and yesterday's messages, the weekday within a week, the date before
const getCalendarNormal = () => ({
	lastDay: `${literal(i18next.t('Yesterday at'))} H:mm`,
	sameDay: `${literal(i18next.t('Today at'))} H:mm`,
	lastWeek: `dddd ${literal(i18next.t('at'))} H:mm`,
	sameElse: 'LL',
});

const getCalendarShort = () => ({
	lastDay: literal(i18next.t('Yesterday')),
	sameDay: 'H:mm',
	lastWeek: 'dddd',
	sameElse: 'll',
});

const getCalendarShortDays = () => ({
	lastDay: literal(i18next.t('Yesterday')),
	sameDay: literal(i18next.t('Today')),
	lastWeek: 'dddd',
	sameElse: 'LL',
});

export {
	getUnixTimestamp,
	getPastHoursByTimestamp,
	isSameDay,
	formatDate,
	formatDateRangeFilters,
	convertDateToUnixTimestamp,
	getCalendarNormal,
	getCalendarShort,
	getCalendarShortDays,
};
