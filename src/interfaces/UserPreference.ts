/** As date-fns counts weekdays; the days offered as "Start week on" */
export type WeekStartsOn = 0 | 1 | 6;

export interface UserPreference {
	filters?: {
		filterTagId?: number;
		filterAssignedToMe?: boolean;
		filterAssignedGroupId?: number;
		filterStartDate?: number;
		filterEndDate?: number;
		filterUnread?: boolean;
		filterIsGroup?: boolean;
		filterWaiting?: boolean;
	};
	dynamicFilters?: { [key: string]: any };
	weekStartsOn?: WeekStartsOn;
	updatedAt?: number;
}
