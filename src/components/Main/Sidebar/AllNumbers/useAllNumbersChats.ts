import { useCallback, useEffect, useRef, useState } from 'react';
import { AxiosError } from 'axios';
import {
	fetchOverviewChats,
	fetchOverviewNumbers,
	fetchOverviews,
} from '@src/api/overviewApi';
import {
	getCachedAllNumbersChats,
	storeCachedAllNumbersChats,
} from '@src/helpers/StorageHelper';
import {
	FetchOverviewChatsParams,
	OverviewChat,
	OverviewEntry,
	OverviewNumber,
} from '@src/types/overview';

export const PAGE_SIZE = 30;
// The list is refreshed this often while the tab is visible, and whenever it
// becomes visible again
export const REFRESH_INTERVAL_MS = 10_000;
// A refresh reloads what is shown, up to this many chats; the rest stay
const MAX_REFRESH_SIZE = 200;
// The first load is tried again this often after a network error or a server
// error, until it gets an answer
const RETRY_INTERVAL_MS = 5_000;

// loading: until the view is known. unavailable: no such view for this
// account (anymore). sessionEnded: the backend session the view reads with is
// gone.
export type AllNumbersStatus =
	| 'loading'
	| 'ready'
	| 'unavailable'
	| 'sessionEnded';

export interface AllNumbersFilters {
	search: string;
	tenant?: string;
	waiting: boolean;
	assignedToMe: boolean;
}

export const getChatKey = (chat: OverviewChat) =>
	`${chat.tenant.id}:${chat.wa_id}`;

const statusOf = (error: any | AxiosError) => error?.response?.status;

// What an error of the view's own calls means for the list, if anything
const getStatusForError = (error: any): AllNumbersStatus | undefined => {
	const status = statusOf(error);
	if (status === 401 || status === 403) return 'sessionEnded';
	if (status === 404) return 'unavailable';
	return undefined;
};

const isUnfiltered = (filters: AllNumbersFilters) =>
	!filters.search.trim() &&
	!filters.tenant &&
	!filters.waiting &&
	!filters.assignedToMe;

const toParams = (filters: AllNumbersFilters): FetchOverviewChatsParams => ({
	search: filters.search.trim() || undefined,
	tenant: filters.tenant,
	waiting: filters.waiting || undefined,
	assigned_to_me: filters.assignedToMe || undefined,
});

// `reloaded`, the first chats of the list again, followed by those of
// `current` after the last of them
const keepRest = (current: OverviewChat[], reloaded: OverviewChat[]) => {
	if (current.length <= reloaded.length) return reloaded;
	const keys = new Set(reloaded.map(getChatKey));
	const lastKey = getChatKey(reloaded[reloaded.length - 1]);
	const lastIndex = current.findIndex((chat) => getChatKey(chat) === lastKey);
	const rest = current.slice(lastIndex >= 0 ? lastIndex + 1 : reloaded.length);
	return [...reloaded, ...rest.filter((chat) => !keys.has(getChatKey(chat)))];
};

/*
 * The chats of all numbers of one client (PTSS-588), read with the backend
 * session, for the sidebar of the all-numbers mode. Used only when the session
 * is of `username`, the account this tab is logged in as.
 */
const useAllNumbersChats = (
	clientId: string,
	username: string,
	filters: AllNumbersFilters
) => {
	const [status, setStatus] = useState<AllNumbersStatus>('loading');
	const [entry, setEntry] = useState<OverviewEntry>();
	const [numbers, setNumbers] = useState<OverviewNumber[]>([]);
	// Shown at once: the first chats as the last page listed them
	const [chats, setChats] = useState<OverviewChat[]>(() =>
		getCachedAllNumbersChats<OverviewChat>(clientId, username)
	);
	const [count, setCount] = useState(0);
	const [isLoadingChats, setLoadingChats] = useState(false);
	const [isLoadingMore, setLoadingMore] = useState(false);

	const chatsRef = useRef(chats);
	chatsRef.current = chats;
	// Answers to a request older than the last one are dropped: the filters
	// may have changed in between
	const requestRef = useRef(0);
	// Bumped by each reload that replaces the list (not by a quiet refresh): a
	// page of more chats asked for before it is dropped
	const listRef = useRef(0);
	const abortRef = useRef<AbortController>();

	const fail = (error: any) => {
		const next = getStatusForError(error);
		if (next) {
			setStatus(next);
		} else {
			console.error(error);
		}
	};

	// 1. Whether the session may open this view, and its numbers
	useEffect(() => {
		if (!username) return;
		let isCancelled = false;
		let retry: number | undefined;
		setStatus('loading');
		const load = async () => {
			try {
				const [overviews, view] = await Promise.all([
					fetchOverviews(),
					fetchOverviewNumbers(clientId),
				]);
				if (isCancelled) return;
				const found = overviews.views.find(
					(candidate) => candidate.client_id === clientId
				);
				// The session of another account, e.g. a colleague's admin panel
				// login on a shared machine
				if (overviews.username !== username || !found) {
					setStatus('unavailable');
					return;
				}
				setEntry(found);
				setNumbers(view.numbers);
				setStatus('ready');
			} catch (error) {
				if (isCancelled) return;
				const next = getStatusForError(error);
				if (next) {
					setStatus(next);
					return;
				}
				// A dropped connection or a server error: still loading
				console.error(error);
				retry = window.setTimeout(load, RETRY_INTERVAL_MS);
			}
		};
		load();
		return () => {
			isCancelled = true;
			window.clearTimeout(retry);
		};
	}, [clientId, username]);

	// Loads the first `limit` chats for the filters, replacing the list
	const reload = useCallback(
		async (limit: number, isQuiet: boolean) => {
			const request = ++requestRef.current;
			if (!isQuiet) ++listRef.current;
			abortRef.current?.abort();
			const controller = new AbortController();
			abortRef.current = controller;
			if (!isQuiet) setLoadingChats(true);
			try {
				const page = await fetchOverviewChats(
					clientId,
					{ ...toParams(filters), limit, offset: 0 },
					controller.signal
				);
				if (request !== requestRef.current) return;
				// A refresh of a longer list than it reloads keeps the rest: the
				// rows after the last one reloaded, until the filters change
				if (isQuiet && page.results.length >= limit) {
					setChats((current) => keepRest(current, page.results));
				} else {
					setChats(page.results);
				}
				setCount(page.count);
				if (isUnfiltered(filters)) {
					storeCachedAllNumbersChats(
						clientId,
						username,
						page.results.slice(0, PAGE_SIZE)
					);
				}
			} catch (error: any) {
				if (request !== requestRef.current || error?.name === 'CanceledError')
					return;
				fail(error);
			} finally {
				if (request === requestRef.current) setLoadingChats(false);
			}
		},
		[clientId, username, filters]
	);

	// Reloads what is shown, quietly
	const refresh = useCallback(() => {
		const size = Math.min(
			Math.max(PAGE_SIZE, chatsRef.current.length),
			MAX_REFRESH_SIZE
		);
		reload(size, true);
	}, [reload]);

	// 2. The chats, again whenever the filters change
	useEffect(() => {
		if (status !== 'ready') return;
		reload(PAGE_SIZE, false);
	}, [status, reload]);

	// 3. Kept fresh: every few seconds while visible, and on coming back
	useEffect(() => {
		if (status !== 'ready') return;
		const refreshIfVisible = () => {
			if (document.visibilityState === 'visible') refresh();
		};
		const interval = window.setInterval(refreshIfVisible, REFRESH_INTERVAL_MS);
		document.addEventListener('visibilitychange', refreshIfVisible);
		window.addEventListener('focus', refreshIfVisible);
		return () => {
			window.clearInterval(interval);
			document.removeEventListener('visibilitychange', refreshIfVisible);
			window.removeEventListener('focus', refreshIfVisible);
		};
	}, [status, refresh]);

	useEffect(() => () => abortRef.current?.abort(), []);

	const loadMore = async () => {
		if (isLoadingMore || chats.length >= count) return;
		const list = listRef.current;
		setLoadingMore(true);
		try {
			const page = await fetchOverviewChats(clientId, {
				...toParams(filters),
				limit: PAGE_SIZE,
				offset: chats.length,
			});
			if (list !== listRef.current) return;
			// A chat that moved up meanwhile is in the list already
			setChats((current) => {
				const shown = new Set(current.map(getChatKey));
				return [
					...current,
					...page.results.filter((chat) => !shown.has(getChatKey(chat))),
				];
			});
			setCount(page.count);
		} catch (error) {
			fail(error);
		} finally {
			setLoadingMore(false);
		}
	};

	return {
		status,
		setStatus,
		entry,
		numbers,
		chats,
		count,
		isLoadingChats,
		isLoadingMore,
		loadMore,
		refresh,
	};
};

export default useAllNumbersChats;
