import { useEffect, useState } from 'react';
import { fetchMBAStatus } from '@src/api/mbaApi';
import { useAppSelector } from '@src/store/hooks';
import { MBAStatus } from '@src/types/mba';

// The server caches the agent's settings for as long: MBA has no webhook for
// being turned on or off
export const MBA_STATUS_TTL_MS = 10 * 60 * 1000;
// A failed request is retried sooner
const MBA_STATUS_ERROR_TTL_MS = 60 * 1000;

interface CacheEntry {
	status?: MBAStatus;
	expiresAt: number;
	request?: Promise<MBAStatus | undefined>;
}

// Per inbox, shared by every component using the hook
const cache = new Map<string, CacheEntry>();

export const clearMBAStatusCache = () => cache.clear();

const loadMBAStatus = (key: string) => {
	const entry = cache.get(key);
	if (entry?.request) return entry.request;

	const request = fetchMBAStatus()
		.then((status) => {
			cache.set(key, { status, expiresAt: Date.now() + MBA_STATUS_TTL_MS });
			return status;
		})
		.catch((error) => {
			console.error(error);
			// Keep the last answer, if any, and ask again in a minute
			cache.set(key, {
				status: entry?.status,
				expiresAt: Date.now() + MBA_STATUS_ERROR_TTL_MS,
			});
			return entry?.status;
		});
	cache.set(key, { ...(entry ?? { expiresAt: 0 }), request });
	return request;
};

/**
 * Whether Meta Business Agent is live on this inbox's number. Fetched once
 * per inbox, and again on window focus once the answer is 10 minutes old.
 */
const useMBAStatus = (): MBAStatus | undefined => {
	const tenantId = useAppSelector((state) => state.inboxes?.currentTenantId);
	const key = tenantId ?? '';
	const [status, setStatus] = useState<MBAStatus | undefined>(
		() => cache.get(key)?.status
	);

	useEffect(() => {
		let isActive = true;

		const refresh = () => {
			const entry = cache.get(key);
			if (entry && !entry.request && Date.now() < entry.expiresAt) {
				setStatus(entry.status);
				return;
			}
			loadMBAStatus(key).then((loaded) => {
				if (isActive) setStatus(loaded);
			});
		};

		refresh();
		window.addEventListener('focus', refresh);
		return () => {
			isActive = false;
			window.removeEventListener('focus', refresh);
		};
	}, [key]);

	return status;
};

export default useMBAStatus;
