import { useEffect, useRef, useState } from 'react';
import { AppConfig } from '@src/config/application';
import { isPageOfOtherInbox, isPageUnmarked } from '@src/helpers/StorageHelper';
import { getURLParams } from '@src/helpers/URLHelper';
import useRefreshToken from '@src/hooks/init/useRefreshToken';
import useIntegrationApiBaseURL from '@src/hooks/init/useIntegrationApiBaseURL';

const useAppInit = () => {
	const [isLoading, setLoading] = useState(true);
	const configRef = useRef<AppConfig | null>(null);

	const { handle: handleIntegrationApiBaseURL } = useIntegrationApiBaseURL();
	const { handle: handleRefreshToken } = useRefreshToken();

	useEffect(() => {
		initApp();
	}, []);

	const initApp = async () => {
		configRef.current = window.config;
		await initRest();
	};

	const initRest = async () => {
		// A link that logs in names the inbox itself. Read before useRefreshToken
		// takes the token out of the address bar
		const isInboxNamed = getURLParams().has('refresh_token');
		try {
			// Task 1
			await handleIntegrationApiBaseURL(configRef.current!!, () => {
				// Task 2
				handleRefreshToken(() => {
					leaveOtherInboxChat(isInboxNamed);
					// Finish loading
					setLoading(false);
				});
			});
		} catch (error) {
			console.error(error);
		}
	};

	// The Back or Forward button loaded this page
	const isWentBackTo = () => {
		const [load] = window.performance?.getEntriesByType?.('navigation') ?? [];
		return (load as PerformanceNavigationTiming)?.type === 'back_forward';
	};

	const leaveOtherInboxChat = (isInboxNamed: boolean) => {
		const { pathname, search } = window.location;
		if (
			pathname.startsWith('/main/chat/') &&
			!isInboxNamed &&
			(isPageOfOtherInbox() || (isWentBackTo() && isPageUnmarked()))
		) {
			window.history.replaceState(null, '', '/main' + search);
		}
	};

	return {
		isLoading,
		config: configRef.current,
	};
};

export default useAppInit;
