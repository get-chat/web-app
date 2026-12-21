import type { HubLink } from '@src/helpers/StorageHelper';

export const isLocalHost = () => {
	return ['localhost', '127.0.0.1', '10.0.2.2'].includes(
		window.location.hostname
	);
};

/**
 * Extracts the base domain (protocol + host) from an API URL.
 * Removes any `/api/...` or trailing slash at the end.
 *
 * Examples:
 *   "https://example.com/api/v1/"  -> "https://example.com"
 *   "https://sub.domain.com/api"   -> "https://sub.domain.com"
 *   "http://localhost:8000/"       -> "http://localhost:8000"
 */
export function getBaseDomain(apiURL: string): string {
	try {
		const url = new URL(apiURL);

		// Rebuild only origin (protocol + host + port if present)
		return url.origin;
	} catch (e) {
		console.error('Invalid API URL:', apiURL, e);
		return apiURL;
	}
}

export const getHubURL = (apiBaseURL: string) => {
	return apiBaseURL.replace('/api/v1', '/hub');
};

/**
 * URL of the backend login page that starts the "Login with 360dialog" SSO
 * flow right away (?sso=360dialog) and sends the user back to redirectUrl
 * with a refresh_token query parameter appended after a successful login.
 * With switchAccount, the current 360dialog session is logged out first so
 * that 360dialog offers picking an account instead of silently reusing it.
 * hubLink, from the link that brought the user here: partnerId makes 360dialog
 * log in as that partner, and channelId opens that channel's inbox instead of
 * the one used last; the backend still decides whether the account may enter.
 */
export const get360dialogLoginPageURL = (
	apiBaseURL: string,
	redirectUrl: string,
	switchAccount = false,
	{ partnerId, channelId }: HubLink = {}
) => {
	// apiBaseURL can be relative (same-origin deployments, e.g. "/api/v1/")
	const origin = new URL(apiBaseURL, window.location.origin).origin;
	return `${origin}/api/v1/auth/login/?sso=360dialog&next=${encodeURIComponent(
		redirectUrl
	)}${switchAccount ? '&sso_switch=1' : ''}${
		partnerId ? `&partner_id=${encodeURIComponent(partnerId)}` : ''
	}${channelId ? `&channel_id=${encodeURIComponent(channelId)}` : ''}`;
};

export const getBaseURL = () => {
	const windowLocation = window.location;
	return windowLocation.protocol + '//' + windowLocation.host + '/';
};

export const getWebSocketURL = (apiBaseURL: string) => {
	if (
		!apiBaseURL ||
		apiBaseURL === '/' ||
		apiBaseURL === '/api/v1/' ||
		apiBaseURL === '/api/v2/'
	) {
		const baseURL = getBaseURL();
		return prepareWebSocketURL(baseURL);
	} else {
		return prepareWebSocketURL(apiBaseURL);
	}
};

const prepareWebSocketURL = (url: string) => {
	return url
		.replace('https://', 'wss://websockets-')
		.replace('http://', 'wss://websockets-')
		.replace('api/v1/', '')
		.replace('api/v2/', '');
};

export const getURLParams = () => new URLSearchParams(window.location.search);

// Where get.chat runs inboxes
const INBOX_DOMAINS = [
	'.inbox.getchat.360dialog.io',
	'.inbox.platform.get.chat',
];

/**
 * Whether the app may talk to an API at this URL. Every request carries the
 * user's token, and the login form sends the password there, so a link or the
 * browser's storage must not be able to name just any server: only the one the
 * app is configured for or served by, and get.chat's inboxes.
 */
export const isInboxURL = (url: string) => {
	try {
		const { origin, protocol, hostname } = new URL(url, window.location.origin);
		const configured = new URL(
			window.config?.API_BASE_URL || '/',
			window.location.origin
		);
		return (
			origin === window.location.origin ||
			origin === configured.origin ||
			(protocol === 'https:' &&
				INBOX_DOMAINS.some((domain) => hostname.endsWith(domain)))
		);
	} catch (e) {
		return false;
	}
};

// The API a link asks for, if the app may talk to it
export const getIntegrationApiBaseURL = () => {
	const url = prepareApiBaseURL(getURLParams().get('integration_api_base_url'));
	if (url && !isInboxURL(url)) {
		console.error('Ignored integration_api_base_url: not an inbox', url);
		return;
	}
	return url;
};

export const prepareApiBaseURL = (url: string | null) => {
	if (!url) return;

	if (url.startsWith('http:')) {
		url = url.replace('http:', 'https:');
	}

	if (!url.startsWith('https://')) {
		url = 'https://' + url;
	}

	try {
		const result = new URL(url);
		return result.origin + '/api/v1/';
	} catch (e) {
		console.error(e);
	}
};

export const prepareURLForDisplay = (url: string) => {
	if (['/api/v1/', '/api/v2/'].includes(url)) {
		return 'localhost';
	}

	return url
		.replace('http://', '')
		.replace('https://', '')
		.replace('/api/v1/', '')
		.replace('/api/v2/', '');
};

// What a link to the app carries for its first page only
const ONE_TIME_PARAMS = [
	'refresh_token',
	'keep_refresh_token',
	'invite',
	'set_password',
	'username',
	'account_activated',
];

// The path without those; the view's options (chatonly, maximize...) stay
export const withoutOneTimeParams = (path: string) => {
	const { pathname, searchParams } = new URL(path, window.location.origin);
	ONE_TIME_PARAMS.forEach((name) => searchParams.delete(name));
	const search = searchParams.toString();
	return search ? `${pathname}?${search}` : pathname;
};

// Takes the refresh token out of the address bar and this page's history entry
// once it is read: a login credential must not stay in the browser's history or
// travel with a copied link. The view's other options stay.
export const dropRefreshTokenFromAddress = () => {
	const url = new URL(window.location.href);
	if (!url.searchParams.has('refresh_token')) return;
	url.searchParams.delete('refresh_token');
	url.searchParams.delete('keep_refresh_token');
	window.history.replaceState(
		window.history.state,
		'',
		url.pathname + url.search + url.hash
	);
};

// Leaves the app for another page (a separate function, so tests can stub it)
export const navigateTo = (url: string) => {
	window.location.href = url;
};
