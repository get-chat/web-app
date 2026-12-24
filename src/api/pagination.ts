import { PaginatedResponse } from '@src/types/common';

/** Every page of a list, up to maxPages of them */
export const fetchAllPages = async <T>(
	fetchPage: (offset: number) => Promise<PaginatedResponse<T>>,
	maxPages = 20
) => {
	const results: T[] = [];
	for (let page = 0; page < maxPages; page++) {
		const data = await fetchPage(results.length);
		results.push(...data.results);
		if (!data.next || data.results.length === 0) break;
	}
	return results;
};
