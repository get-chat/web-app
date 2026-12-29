import React, {
	Suspense,
	lazy,
	useContext,
	useEffect,
	useRef,
	useState,
} from 'react';
import Sidebar from './Sidebar/Sidebar';
import ChatView from './Chat/ChatView';
import { toast } from 'sonner';
import PubSub from 'pubsub-js';
import axios, { AxiosError } from 'axios';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import SearchMessage from '../SearchMessage';
import ContactDetails from './ContactDetails';
import LoadingScreen from './LoadingScreen';
import 'url-search-params-polyfill';
import {
	CONTACTS_TEMP_LIMIT,
	EVENT_TOPIC_CHAT_DRAFT,
	EVENT_TOPIC_CHAT_ASSIGNMENT,
	EVENT_TOPIC_CHAT_HANDOVER,
	EVENT_TOPIC_CHAT_MESSAGE_STATUS_CHANGE,
	EVENT_TOPIC_CHAT_TAGGING,
	EVENT_TOPIC_DISPLAY_ERROR,
	EVENT_TOPIC_CATCH_UP_CHAT,
	EVENT_TOPIC_FORCE_REFRESH_CHAT_LIST,
	EVENT_TOPIC_MARKED_AS_RECEIVED,
	EVENT_TOPIC_NEW_CHAT_MESSAGES,
	EVENT_TOPIC_UNSUPPORTED_FILE,
	EVENT_TOPIC_USER_AVAILABILITY,
	EVENT_TOPIC_CONTACT_SAVED_NAME,
	EVENT_TOPIC_CONTACT_MARKETING_PREFERENCE,
	EVENT_TOPIC_WHATSAPP_GROUP_UPDATE,
	WS_EVENT_TYPE_GETCHAT,
	WS_EVENT_TYPE_WABA,
} from '@src/Constants';
import PreviewMedia from './PreviewMedia';
import { getAllNumbersMode, getToken } from '@src/helpers/StorageHelper';
import { loadOverviews, loadTenants } from '@src/helpers/InboxHelper';
import {
	setAllNumbersClientId,
	setOverviews,
	setTenants,
} from '@src/store/reducers/inboxesReducer';
import AcceptInviteDialog from '@src/components/InboxSwitcher/AcceptInviteDialog';
import ChatAssignment from './ChatAssignment';
import ChatTags from './ChatTags';
import ChatTagsList from './ChatTagsList';
import DownloadUnsupportedFile from '../DownloadUnsupportedFile';
import moment from 'moment';
import { clearUserSession } from '@src/helpers/ApiHelper';
import { getErrorBody, getErrorReason } from '@src/helpers/ErrorHelper';
import { logout } from '@src/api/authApi';
import { getWebSocketURL } from '@src/helpers/URLHelper';
import { isIPad13, isMobileOnly } from 'react-device-detect';
import UploadMediaIndicator from './Sidebar/UploadMediaIndicator';
import { useTranslation } from 'react-i18next';
import { AppConfigContext } from '@src/contexts/AppConfigContext';
import { setTemplates } from '@src/store/reducers/templatesReducer';
import { setCurrentUser } from '@src/store/reducers/currentUserReducer';
import { setCurrentTenant } from '@src/store/reducers/currentTenantReducer';
import { fetchCurrentTenant } from '@src/api/tenantsApi';
import TenantAccessBanner from '@src/components/TenantAccessBanner';
import { setTags } from '@src/store/reducers/tagsReducer';
import {
	applyContactSavedNamesToProviders,
	prepareContactProvidersData,
} from '@src/helpers/ContactProvidersHelper';
import { useAppDispatch, useAppSelector } from '@src/store/hooks';
import { setUsers } from '@src/store/reducers/usersReducer';
import { setSavedResponses } from '@src/store/reducers/savedResponsesReducer';
import {
	setChatAssignment,
	setChatResolved,
	setChatSavedNames,
	setChatTagging,
	setChatDraft,
	setChatThreadController,
} from '@src/store/reducers/chatsReducer';
import { setGroups } from '@src/store/reducers/groupsReducer';
import useResolveContacts from '@src/hooks/useResolveContacts';
import useUnmountTransition from '@src/hooks/useUnmountTransition';
import useLoadBranding from '@src/hooks/useLoadBranding';
import useLogoutInOtherTab from '@src/hooks/useLogoutInOtherTab';
import { getLogoUrl } from '@src/helpers/BrandingHelper';
import { cn } from '@src/lib/utils';
import MessageStatuses from '@src/components/MessageStatuses';
import {
	advanceLoadingProgress,
	setSearchMessagesVisible,
	setState,
} from '@src/store/reducers/UIReducer';
import ChatMessageList from '@src/interfaces/ChatMessageList';
import { setNewMessages } from '@src/store/reducers/newMessagesReducer';
import {
	createSavedResponse,
	fetchAllSavedResponses,
} from '@src/api/savedResponsesApi';
import { fetchCurrentUser, fetchUsers } from '@src/api/usersApi';
import { User, UserList } from '@src/types/users';
import { fetchTags } from '@src/api/tagsApi';
import { fetchGroups } from '@src/api/groupsApi';
import { GroupList } from '@src/types/groups';
import { fetchTemplates } from '@src/api/templatesApi';
import { TemplateList } from '@src/types/templates';
import {
	generateTemplateKey,
	isTemplateApproved,
} from '@src/helpers/TemplateMessageHelper';
import {
	Message,
	MessageWabaPayload,
	LegacyWabaWebhook,
} from '@src/types/messages';
import {
	fromAssignmentEvent,
	fromTaggingEvent,
	fromHandoverEvent,
} from '@src/helpers/MessageHelper';
import { processCloudApiWebhookPayload } from '@src/helpers/CloudApiWebhookHelper';
import { getChatPath } from '@src/helpers/RouteHelper';
import { getPersonName } from '@src/helpers/PersonHelper';
import { setLiveSocket } from '@src/lib/liveSocket';
import { fetchAllMentions } from '@src/api/chatNotesApi';
import {
	addUnreadMention,
	removeUnreadMention,
	setUnreadMentions,
	startUnreadMentionsRequest,
} from '@src/store/reducers/mentionsReducer';
import { getUserDisplayName } from '@src/helpers/ChatNoteHelper';
import { handleChatNoteEvents } from '@src/helpers/ChatNoteEvents';
import { fetchContacts } from '@src/api/contactsApi';
import api from '@src/api/axiosInstance';
import { setWaId } from '@src/store/reducers/waIdReducer';
import * as Sentry from '@sentry/browser';
import ReconnectingWebSocket from 'reconnecting-websocket';
import { setIsUserAvailable } from '@src/store/reducers/isUserAvailableReducer';
import { setIsUserAvailabilityFeatureEnabled } from '@src/store/reducers/isUserAvailabilityFeatureEnabledReducer';
import { fetchUserAvailabilitySettings } from '@src/api/settingsApi';
import { WabaWebhookWabaPayload } from '@src/types/webhook';
import GroupInfo from '@src/components/WhatsAppGroups/GroupInfo';
import { preloadLazyComponents } from '@src/lib/lazyComponent';

// Loaded on first open: its charting library isn't needed for the inbox
const Analytics = lazy(() => import('@src/components/Analytics'));

function useQuery() {
	return new URLSearchParams(useLocation().search);
}

const Main: React.FC = () => {
	const config = useContext(AppConfigContext);

	useLogoutInOtherTab();

	const {
		loadingProgress,
		isBlurred,
		isUploadingMedia,
		isTemplatesFailed,
		// selectedTags,
		// selectedChats,
		isChatAssignmentVisible,
		isMessageStatusesVisible,
		isContactDetailsVisible,
		isSearchMessagesVisible,
		isAnalyticsVisible,
		activationCode,
		currentWhatsAppGroup,
		chosenContact,
	} = useAppSelector((state) => state.UI);
	const previewMediaObject = useAppSelector(
		(state) => state.previewMediaObject.value
	);
	const newMessages = useAppSelector((state) => state.newMessages.value);
	const currentUser = useAppSelector((state) => state.currentUser.value);
	// Read by the websocket handler, which outlives renders
	const currentUserRef = useRef(currentUser);
	currentUserRef.current = currentUser;

	// The active inbox's branding: Main mounts afresh for every inbox
	useLoadBranding();
	const branding = useAppSelector((state) => state.branding.value);
	// Read when a notification shows: the websocket handler outlives renders
	const brandingRef = useRef(branding);
	brandingRef.current = branding;

	const dispatch = useAppDispatch();

	const { t } = useTranslation();

	const { waId } = useParams();

	// The chat the user is looking at, for the websocket handler: a mention
	// in it needs no notification. The contact has the canonical wa_id, which
	// may differ from the one the chat was opened by
	const focusedWaIdsRef = useRef<(string | undefined)[]>([]);
	focusedWaIdsRef.current =
		isBlurred || !waId ? [] : [waId, chosenContact?.wa_id];

	const [isTemplatesReady, setTemplatesReady] = useState(false);
	const [isChatTagsVisible, setChatTagsVisible] = useState(false);
	const [isChatTagsListVisible, setChatTagsListVisible] = useState(false);
	const [isDownloadUnsupportedFileVisible, setDownloadUnsupportedFileVisible] =
		useState(false);

	const [searchMessagesInitialKeyword, setSearchMessagesInitialKeyword] =
		useState('');

	const [unsupportedFile, setUnsupportedFile] = useState();

	const [messageWithStatuses, setMessageWithStatuses] = useState<Message>();

	const [, setNotificationHistory] = useState<{
		[key: string]: string[];
	}>({});

	const {
		resolveContact,
		contactProvidersData,
		setContactProvidersData,
		isContactListLoaded,
		setContactListLoaded,
	} = useResolveContacts();

	const searchMessagesTransition = useUnmountTransition(
		isSearchMessagesVisible
	);
	const contactDetailsTransition = useUnmountTransition(
		isContactDetailsVisible
	);
	const messageStatusesTransition = useUnmountTransition(
		isMessageStatusesVisible
	);
	const loadingScreenTransition = useUnmountTransition(loadingProgress < 100);
	const analyticsTransition = useUnmountTransition(isAnalyticsVisible);
	const navigate = useNavigate();
	const location = useLocation();

	const query = useQuery();

	const hasUnsentMessages = useAppSelector(
		(state) => state.pendingMessages.value.length > 0
	);
	const confirmationMessage = t(
		'There are unsent messages in the chat. If you continue, they will be deleted. Are you sure you want to continue?'
	);

	const checkIsChatOnly = () => {
		return (query.get('chatonly') || query.get('chat_only')) === '1';
	};

	const [isChatOnly] = useState(checkIsChatOnly());
	const [isHideLogo] = useState(query.get('hide_logo') === '1');
	const [isMaximize] = useState(query.get('maximize') === '1');

	const setProgress = (value: number) => {
		dispatch(advanceLoadingProgress(value));
	};

	const logOutForActivation = async () => {
		try {
			await logout();
		} catch (error: any | AxiosError) {
			// Best effort, as on the regular logout: there may be no session
			console.error(error);
		}

		clearUserSession(undefined, undefined, undefined);
		navigate('/main/login');
	};

	const setLoadingComponent = (value: string) => {
		dispatch(setState({ loadingComponent: value }));
	};

	// Fixed ids: like the single Snackbar of each kind before, a new message
	// replaces the one on screen instead of stacking
	const displaySuccess = (message: string) => {
		toast.success(t(message), {
			id: 'main-success',
			duration: 6000,
			position: 'bottom-right',
		});
	};

	const displayInfo = (
		message: string,
		onClickInfo: (() => void) | null = null
	) => {
		toast.info(t(message), {
			id: 'main-info',
			duration: 6000,
			position: 'bottom-right',
			action: onClickInfo
				? {
						label: t('Display'),
						onClick: (event) => {
							// Keep the toast open, as the Snackbar stayed open
							event.preventDefault();
							onClickInfo();
						},
				  }
				: undefined,
		});
	};

	const displayCustomError = (error: string) => {
		// A {{variable}} of a quick reply in it is text, not one of i18next's
		toast.error(t(error, { skipInterpolation: true }), {
			id: 'main-error',
			duration: 6000,
			position: 'bottom-left',
		});
	};

	const displayError = (error: AxiosError | any) => {
		if (!axios.isCancel(error)) {
			displayCustomError(getErrorReason(error) ?? 'An error has occurred.');
		}
	};

	const loadMissedEvents = () => {
		PubSub.publish(EVENT_TOPIC_FORCE_REFRESH_CHAT_LIST, true);
		PubSub.publish(EVENT_TOPIC_CATCH_UP_CHAT, true);
	};

	const goToChatByWaId = (_waId: string) => {
		navigate(`${getChatPath(_waId)}${location.search}`);
	};

	const displayNotification = (
		title: string,
		body: string,
		chatWaId: string
	) => {
		if (isChatOnly) return;

		// Android web app interface
		if (window.AndroidWebInterface) {
			window.AndroidWebInterface.displayNotification(title, body, chatWaId);
		}

		function displayNtf() {
			const timeString = moment().seconds(0).milliseconds(0).toISOString();

			setNotificationHistory((prevState) => {
				// Notification limit per minute
				if (
					(prevState[timeString]?.length ?? 0) >=
					(config?.APP_NOTIFICATIONS_LIMIT_PER_MINUTE
						? parseInt(config.APP_NOTIFICATIONS_LIMIT_PER_MINUTE)
						: null ?? 8)
				) {
					console.info('Cancelled a notification.');
					return prevState;
				}

				// TODO: Use ServiceWorkerRegistration instead to fix notifications on Android
				try {
					// eslint-disable-next-line no-unused-vars
					const notification = new Notification(title, {
						body: body,
						icon: getLogoUrl(brandingRef.current),
						tag: chatWaId + timeString,
					});

					notification.onclick = function () {
						window.focus();

						if (waId) {
							goToChatByWaId(chatWaId);
						}
					};
				} catch (e) {
					console.log(e);
				}

				if (!prevState.hasOwnProperty(timeString)) {
					prevState[timeString] = [];
				}

				prevState[timeString].push(chatWaId);

				// Clear older elements to prevent growing
				const nextState: { [key: string]: string[] } = {};
				nextState[timeString] = prevState[timeString];

				return { ...nextState };
			});
		}

		if (!window.Notification) {
			console.log('Browser does not support notifications.');
		} else {
			// Check if permission is already granted
			if (Notification.permission === 'granted') {
				displayNtf();
			} else {
				// Request permission from user, handling both Promise and non-Promise versions
				try {
					const permissionResult = Notification.requestPermission();

					if (permissionResult instanceof Promise) {
						permissionResult
							.then(function (p) {
								if (p === 'granted') {
									displayNtf();
								} else {
									console.log('User blocked notifications.');
								}
							})
							.catch(function (err) {
								console.error('Notification permission error:', err);
							});
					} else {
						// Some browsers return a string directly
						if (permissionResult === 'granted') {
							displayNtf();
						} else {
							console.log('User blocked notifications.');
						}
					}
				} catch (err) {
					console.error('Notification permission exception:', err);
				}
			}
		}
	};

	const onDisplayError = function (msg: string, data: any) {
		displayCustomError(data);
	};

	useEffect(() => {
		// Reset initial-load state so the loading screen shows on every mount.
		// Without this, a logout→login cycle in the same tab (no page reload)
		// remounts Main with loadingProgress still at 100 from the previous
		// session, so the loading screen (gated by loadingProgress < 100) never
		// appears and the empty view shows until resources finish loading.
		dispatch(
			setState({
				loadingProgress: 0,
				loadingComponent: '',
				isInitialResourceFailed: false,
				// The focus of the login page was not tracked
				isBlurred: false,
			})
		);

		// Display custom errors in any component
		window.displayCustomError = displayCustomError;

		// Display success in any component
		window.displaySuccess = displaySuccess;

		// Display Axios errors in any component
		window.displayError = displayError;

		// We assign this method to window, to be able to call it from outside (eg: mobile app)
		window.goToChatByWaId = goToChatByWaId;

		if (!getToken()) {
			// Plain /main is the default entry point, reaching it without a
			// session is expected; deep links redirect with an error instead
			if (location.pathname.replace(/\/+$/, '') === '/main') {
				clearUserSession(undefined, undefined, undefined);
				navigate('/main/login', {
					state: { nextPath: location.pathname, search: location.search },
				});
			} else {
				clearUserSession('notLoggedIn', location, navigate);
			}
		} else if (activationCode) {
			// An activation link opened where somebody else is still logged in:
			// the link wins, otherwise its new user could not finish on a shared
			// machine. Log out - the backend session too, or the login card
			// would offer to continue as that person - and let the login card
			// show the password form.
			logOutForActivation();
		} else {
			// Reaching the app consumes the activation notice shown on the login
			// page. Without this it would come back on a later logout, which
			// keeps the page (and the store) alive.
			dispatch(
				setState({ isAccountActivated: false, activatedUsername: undefined })
			);

			// Retrieve current user, this will trigger other requests
			retrieveCurrentUser();
		}

		const handleBrowserOffline = () => {
			dispatch(setState({ isBrowserOffline: true }));
		};

		const handleBrowserOnline = () => {
			dispatch(setState({ isBrowserOffline: false }));
			loadMissedEvents();
		};

		// A missed websocket event must not keep a stale access mode
		const handleVisibilityChange = () => {
			if (document.visibilityState === 'visible') retrieveCurrentTenant();
		};

		window.addEventListener('offline', handleBrowserOffline);
		window.addEventListener('online', handleBrowserOnline);
		document.addEventListener('visibilitychange', handleVisibilityChange);

		const onUnsupportedFileEvent = function (msg: string, data: any) {
			setUnsupportedFile(data);
			setDownloadUnsupportedFileVisible(true);
		};

		// EventBus
		const displayErrorEventToken = PubSub.subscribe(
			EVENT_TOPIC_DISPLAY_ERROR,
			onDisplayError
		);
		const unsupportedFileEventToken = PubSub.subscribe(
			EVENT_TOPIC_UNSUPPORTED_FILE,
			onUnsupportedFileEvent
		);

		return () => {
			window.removeEventListener('offline', handleBrowserOffline);
			window.removeEventListener('online', handleBrowserOnline);
			document.removeEventListener('visibilitychange', handleVisibilityChange);
			PubSub.unsubscribe(displayErrorEventToken);
			PubSub.unsubscribe(unsupportedFileEventToken);
		};
	}, []);

	useEffect(() => {
		// Whether the user availability feature set is enabled is a backend
		// setting (toggleable by clients), checked once per app load
		const checkUserAvailabilityFeature = async () => {
			try {
				const data = await fetchUserAvailabilitySettings();
				dispatch(setIsUserAvailabilityFeatureEnabled(data.feature_set_enabled));
			} catch (error) {
				console.error('Error fetching user availability settings', error);
			}
		};

		if (getToken()) {
			checkUserAvailabilityFeature();
		}
	}, []);

	useEffect(() => {
		if (loadingProgress >= 100) preloadLazyComponents();
	}, [loadingProgress]);

	useEffect(() => {
		const CODE_NORMAL = 1000;
		const CODE_GOING_AWAY = 1001;
		let ws: ReconnectingWebSocket | null = null;

		let socketClosedAt: Date | undefined;
		let hasConnectedOnce = false;
		let isHandledConnectionError = false;

		// Create spans
		let wsSpan: any = undefined;
		let disconnectSpan: any = undefined;

		const connect = () => {
			if (loadingProgress < 100) {
				return;
			}

			console.log('Connecting to websocket server...');

			// Start a Sentry span for the WS connection lifecycle
			Sentry.startSpan(
				{
					name: 'websocket.connect',
					op: 'websocket.connect',
				},
				(span) => {
					wsSpan = span;
					return wsSpan;
				}
			);

			// WebSocket, consider a separate env variable for ws address
			ws = new ReconnectingWebSocket(
				getWebSocketURL(api.defaults.baseURL ?? ''),
				undefined,
				{
					debug: false,
				}
			);
			// The composer sends "someone is replying" over it
			setLiveSocket(ws);

			ws.addEventListener('open', () => {
				console.log('Connected to websocket server.');

				// Breadcrumb for visibility in Sentry issues
				Sentry.addBreadcrumb({
					category: 'websocket',
					message: 'Connected to websocket server.',
					level: 'info',
				});

				// Mark connection attribute
				wsSpan?.setAttribute('connection_status', 'opened');
				wsSpan?.setAttribute('connected_at', new Date().toISOString());

				const isReconnected = hasConnectedOnce;
				hasConnectedOnce = true;

				// Update state
				dispatch(setState({ isWebSocketDisconnected: false }));

				ws?.send(JSON.stringify({ token: getToken() }));

				// Mentions missed while the socket was closed
				loadUnreadMentions();

				if (socketClosedAt) {
					const now = new Date();
					const differenceInMinutes =
						Math.abs(now.getTime() - socketClosedAt.getTime()) / 1000 / 60;

					// E.g. the computer was asleep: load the whole app again
					if (differenceInMinutes >= 5) {
						window.location.reload();
						return;
					}

					socketClosedAt = undefined;
				}

				// The events sent while it was closed are not sent again
				if (isReconnected) loadMissedEvents();
			});

			ws.addEventListener('close', (event) => {
				// Start a short-lived span for the disconnect event
				Sentry.startSpan(
					{
						name: 'websocket.disconnect',
						op: 'websocket.disconnect',
					},
					(span) => {
						disconnectSpan = span;
						return disconnectSpan;
					}
				);

				// Add breadcrumb with close details
				Sentry.addBreadcrumb({
					category: 'websocket',
					message: `WebSocket connection closed`,
					data: {
						code: event.code,
						reason: event.reason,
						wasClean: event.wasClean,
					},
					level: event.wasClean ? 'info' : 'warning',
				});

				// Attach attributes to both spans for better searchable context
				disconnectSpan?.setAttributes({
					close_code: event.code,
					reason: event.reason,
					was_clean: event.wasClean,
				});
				wsSpan?.setAttribute('close_code', event.code);
				wsSpan?.setAttribute('close_reason', event.reason);
				wsSpan?.setAttribute('was_clean', event.wasClean);

				if (event.code !== CODE_GOING_AWAY) {
					// Update state if not caused by page unload or URL change (Firefox)
					dispatch(
						setState({
							isWebSocketDisconnected: true,
							webSocketDisconnectionCode: event.code,
						})
					);
				}

				switch (event.code) {
					case CODE_NORMAL:
						console.log('WebSocket closed normally.');
						break;
					case CODE_GOING_AWAY:
						console.log(
							'WebSocket closed: going away (tab navigated or closed).'
						);
						break;
					default:
						console.warn(
							`WebSocket closed unexpectedly with code: ${event.code}`
						);
				}

				if (event.code !== CODE_NORMAL) {
					// Report the error to Sentry if caused by server
					if (
						[1002, 1003, 1006, 1009, 1011, 1012, 1013, 1015].includes(
							event.code
						)
					) {
						Sentry.captureException(
							new Error(
								`WebSocket closed unexpectedly with code: ${event.code}`
							),
							{
								fingerprint: ['websocket-error', ws?.url ?? ''],
								extra: {
									event,
								},
							}
						);
					}

					socketClosedAt = new Date();
				} else {
					console.log('WebSocket closed and it will re-connect automatically.');
				}

				// Set span statuses and finish spans
				if (event.wasClean) {
					disconnectSpan?.setStatus?.('ok');
				} else {
					disconnectSpan?.setStatus?.('internal_error');
				}
				disconnectSpan?.end();

				// End the lifecycle span if still open
				wsSpan?.end();
			});

			ws.addEventListener('error', (event) => {
				// Check if connection error is already reported
				if (!hasConnectedOnce && isHandledConnectionError) {
					return;
				}

				// Mark as connection error is reported
				if (!hasConnectedOnce && !isHandledConnectionError) {
					isHandledConnectionError = true;
				}

				// Breadcrumb + capture
				Sentry.addBreadcrumb({
					category: 'websocket',
					message: 'WebSocket error occurred',
					data: { event },
					level: 'error',
				});

				// Report error to Sentry
				Sentry.captureException(new Error('WebSocket error occurred.'), {
					extra: {
						event,
					},
				});

				// Annotate the lifecycle span
				wsSpan?.setAttribute('error', JSON.stringify(event));
				wsSpan?.setStatus?.('internal_error');
			});

			ws.addEventListener('message', (event) => {
				handleWSIncomingMessage(event);
			});
		};

		connect();

		return () => {
			ws?.close(CODE_NORMAL);
			setLiveSocket(null);
			// Ensure any lifecycle span is ended on unmount
			wsSpan?.end?.();
			ws = null;
		};
	}, [loadingProgress]);

	// The notes that mention the current user and that they have not read
	const mentionsRequestRef = useRef({ started: 0, applied: 0 });
	const loadUnreadMentions = async () => {
		const requests = mentionsRequestRef.current;
		const request = ++requests.started;
		dispatch(startUnreadMentionsRequest());
		try {
			const mentions = await fetchAllMentions({ unread: true, limit: 100 });
			// A reconnection asked again, and was answered first
			if (request < requests.applied) return;
			requests.applied = request;
			dispatch(setUnreadMentions(mentions));
		} catch (error) {
			console.error('Error fetching unread mentions', error);
		}
	};

	const handleWSIncomingMessage = (event: MessageEvent<any>) => {
		try {
			const data = JSON.parse(event.data) as LegacyWabaWebhook;
			console.log(data);

			// Breadcrumb for each message
			Sentry.addBreadcrumb({
				category: 'websocket',
				message: 'WebSocket message received',
				level: 'info',
			});

			if (data.type === WS_EVENT_TYPE_WABA) {
				// Cloud API WABA events: incoming messages and status updates
				const { messages, statuses } = processCloudApiWebhookPayload(
					data.waba_payload as WabaWebhookWabaPayload
				);

				if (Object.keys(messages).length > 0) {
					PubSub.publish(EVENT_TOPIC_NEW_CHAT_MESSAGES, messages);
				}

				if (Object.keys(statuses).length > 0) {
					PubSub.publish(EVENT_TOPIC_CHAT_MESSAGE_STATUS_CHANGE, statuses);
				}
			} else if (data.type === WS_EVENT_TYPE_GETCHAT) {
				// GetChat custom events: flat payload format
				const wabaPayload = data.waba_payload;

				// Outgoing messages
				const outgoingMessages = wabaPayload?.outgoing_messages;

				if (outgoingMessages) {
					const preparedMessages: ChatMessageList = {};

					outgoingMessages.forEach((message: Message) => {
						preparedMessages[message.waba_payload?.id ?? message.id] = message;
					});

					PubSub.publish(EVENT_TOPIC_NEW_CHAT_MESSAGES, preparedMessages);
				}

				// Resolved
				const chatResolved = wabaPayload?.chat_resolved;

				if (chatResolved) {
					// Update chats with delay not to break EventBus
					setTimeout(function () {
						dispatch(
							setChatResolved({
								waId: chatResolved.wa_id,
								resolvedEvent: chatResolved,
							})
						);
					}, 100);
				}

				// Chat assignment
				const chatAssignment = wabaPayload?.chat_assignment;

				if (chatAssignment) {
					const preparedMessages: ChatMessageList = {};
					const prepared = fromAssignmentEvent(chatAssignment);
					preparedMessages[prepared.id] = prepared;

					// Display a notification when a chat is assigned to current user by another user
					if (
						prepared.assignment_event?.assigned_to_user_set?.id ==
							currentUser?.id &&
						prepared.assignment_event?.done_by?.id !== currentUser?.id
					) {
						displayNotification(
							t('New assignment'),
							t('A new chat has been assigned to you!'),
							prepared.customer_wa_id
						);
						displayInfo(
							t(
								'A new chat has been assigned to you: %s',
								getPersonName(prepared.contact) || prepared.customer_wa_id
							),
							() => {
								navigate(getChatPath(prepared.customer_wa_id));
							}
						);
					}

					PubSub.publish(EVENT_TOPIC_CHAT_ASSIGNMENT, preparedMessages);

					setTimeout(function () {
						dispatch(
							setChatAssignment({
								waId: prepared.customer_wa_id,
								assignmentEvent: prepared.assignment_event,
							})
						);
					}, 100);
				}

				// Chat tagging
				const chatTagging = wabaPayload?.chat_tagging;

				if (chatTagging) {
					const preparedMessages: ChatMessageList = {};
					const prepared = fromTaggingEvent(chatTagging);
					preparedMessages[prepared.id] = prepared;

					PubSub.publish(EVENT_TOPIC_CHAT_TAGGING, preparedMessages);

					setTimeout(function () {
						dispatch(
							setChatTagging({
								waId: prepared.customer_wa_id,
								taggingEvent: prepared.tagging_event,
							})
						);
					}, 100);
				}

				// Meta Business Agent handover
				const chatHandover = wabaPayload?.chat_handover;

				if (chatHandover) {
					const preparedMessages: ChatMessageList = {};
					const prepared = fromHandoverEvent(chatHandover);
					preparedMessages[prepared.id] = prepared;

					PubSub.publish(EVENT_TOPIC_CHAT_HANDOVER, preparedMessages);

					setTimeout(function () {
						dispatch(
							setChatThreadController({
								waId: prepared.customer_wa_id,
								threadController: chatHandover.controller,
							})
						);
					}, 100);
				}

				// Internal notes, mentions and "someone is replying" (GC-80)
				handleChatNoteEvents(wabaPayload, {
					publish: (topic, eventData) => PubSub.publish(topic, eventData),
					addUnreadMention: (mention) => dispatch(addUnreadMention(mention)),
					removeUnreadMention: (noteId) =>
						dispatch(removeUnreadMention(noteId)),
					notifyMention: (mention) =>
						displayNotification(
							t('New mention'),
							t(
								'%s mentioned you in a note',
								getUserDisplayName(mention.note.author)
							),
							mention.note.wa_id
						),
					currentUserId: currentUserRef.current?.id,
					focusedWaIds: focusedWaIdsRef.current,
				});

				// A draft reply was saved or discarded (GC-125)
				const chatDraft = wabaPayload?.chat_draft;

				if (chatDraft) {
					dispatch(setChatDraft(chatDraft));
					// Now: whoever loads chats must know of it before the answer
					PubSub.publishSync(EVENT_TOPIC_CHAT_DRAFT, chatDraft);
				}

				// User availability
				const userAvailability = wabaPayload?.user_availability;

				if (userAvailability) {
					if (userAvailability.user.id == currentUser?.id) {
						dispatch(setIsUserAvailable(userAvailability.is_available));
					}

					PubSub.publish(EVENT_TOPIC_USER_AVAILABILITY, userAvailability);
				}

				// The WhatsApp Business app address book (Coexistence) changed the
				// saved name of chats
				const contactSavedNames = wabaPayload?.contact_saved_name;

				if (contactSavedNames) {
					dispatch(setChatSavedNames(contactSavedNames));
					setContactProvidersData((prevState: { [key: string]: any }) =>
						applyContactSavedNamesToProviders(prevState, contactSavedNames)
					);
					PubSub.publish(EVENT_TOPIC_CONTACT_SAVED_NAME, contactSavedNames);
				}

				// Customers stopped or resumed marketing messages
				const marketingPreferences = wabaPayload?.contact_marketing_preference;

				if (marketingPreferences) {
					PubSub.publish(
						EVENT_TOPIC_CONTACT_MARKETING_PREFERENCE,
						marketingPreferences
					);
				}

				// The inbox became read-only, or full again
				if (wabaPayload?.tenant_access) {
					retrieveCurrentTenant();
				}

				// A WhatsApp group was created, changed, suspended or deleted: the
				// chat list, the open chat and its group info panel refresh it
				const whatsAppGroupUpdate = wabaPayload?.whatsapp_group_update;

				if (whatsAppGroupUpdate) {
					PubSub.publish(
						EVENT_TOPIC_WHATSAPP_GROUP_UPDATE,
						whatsAppGroupUpdate
					);
				}
			}
		} catch (error) {
			console.error(error);
			console.log(event.data);
		}
	};

	useEffect(() => {
		// Window close event
		window.addEventListener('beforeunload', alertUser);
		return () => {
			window.removeEventListener('beforeunload', alertUser);
		};
	}, [hasUnsentMessages]);

	const alertUser = (e: BeforeUnloadEvent) => {
		if (hasUnsentMessages) {
			if (!window.confirm(confirmationMessage)) {
				e.preventDefault();
				e.returnValue = '';
			}
		}
	};

	useEffect(() => {
		let tryLoadingTemplatesTimeoutId:
			| string
			| number
			| NodeJS.Timeout
			| undefined;
		if (isTemplatesFailed) {
			let timeout = 10000;
			const delay = () => {
				timeout += 1000;
				return timeout;
			};

			let retryTask = () => {
				tryLoadingTemplatesTimeoutId = setTimeout(() => {
					listTemplates(true);
					retryTask();
				}, delay());
			};

			retryTask();
		}

		return () => {
			clearTimeout(tryLoadingTemplatesTimeoutId);
		};
	}, [isTemplatesFailed]);

	useEffect(() => {
		function onBlur() {
			dispatch(setState({ isBlurred: true }));
		}

		function onFocus() {
			dispatch(setState({ isBlurred: false }));
		}

		window.addEventListener('blur', onBlur);
		window.addEventListener('focus', onFocus);

		return () => {
			window.removeEventListener('blur', onBlur);
			window.removeEventListener('focus', onFocus);
		};
	}, [isBlurred]);

	useEffect(() => {
		dispatch(setWaId(waId));

		return () => {
			// Hide search messages, contact details, message statuses and chat assignment
			dispatch(
				setState({
					isSearchMessagesVisible: false,
					isContactDetailsVisible: false,
					isMessageStatusesVisible: false,
					isChatAssignmentVisible: false,
				})
			);
		};
	}, [waId]);

	useEffect(() => {
		const onMarkedAsReceived = function (msg: string, data: any) {
			const relatedWaId = data;

			const newMessagesNextState = { ...newMessages };
			delete newMessagesNextState[relatedWaId];

			dispatch(setNewMessages(newMessagesNextState));
		};

		const markedAsReceivedEventToken = PubSub.subscribe(
			EVENT_TOPIC_MARKED_AS_RECEIVED,
			onMarkedAsReceived
		);

		return () => {
			PubSub.unsubscribe(markedAsReceivedEventToken);
		};
	}, [newMessages]);

	// The inbox's access mode (GC-72); refetched whenever it may have changed
	const retrieveCurrentTenant = async () => {
		try {
			dispatch(setCurrentTenant(await fetchCurrentTenant()));
		} catch (error) {
			// Backends before GC-72 have no such endpoint: full access then
			console.error('Error in retrieveCurrentTenant', error);
		}
	};

	const retrieveTenants = async (username: string) => {
		try {
			const inboxes = await loadTenants(username);
			dispatch(setTenants(inboxes));
			// A multi-number view needs two numbers or more (PTSS-588)
			if (inboxes.tenants.length > 1) {
				const overviews = await loadOverviews(username);
				dispatch(setOverviews(overviews));
				// This tab's all-numbers mode, if the account still has that view.
				// Kept otherwise: the views may only have failed to load.
				const allNumbersClientId = getAllNumbersMode();
				if (overviews.some((entry) => entry.client_id === allNumbersClientId)) {
					dispatch(setAllNumbersClientId(allNumbersClientId));
				}
			}
		} catch (error) {
			// Backends before MT 3.6 have no inbox list: no switcher then
			console.error('Error in retrieveTenants', error);
		}
	};

	// ** 2 **
	const listUsers = async () => {
		setLoadingComponent('Users');

		try {
			const data = await fetchUsers(5000);
			const userList: UserList = {};
			data.results.forEach((user: User) => {
				userList[user.id] = user;
			});
			dispatch(setUsers(userList));
		} catch (error) {
			console.error('Error in listUsers', error);
			dispatch(setState({ isInitialResourceFailed: true }));
		} finally {
			setProgress(15);
			await listGroups();
		}
	};

	// ** 3 **
	const listGroups = async () => {
		setLoadingComponent('Groups');

		try {
			const data = await fetchGroups();
			const preparedGroups: GroupList = {};
			data.results.forEach((item) => (preparedGroups[item.id] = item));
			dispatch(setGroups(preparedGroups));
		} catch (error) {
			console.error('Error in listGroups', error);
			dispatch(setState({ isInitialResourceFailed: true }));
		} finally {
			setProgress(25);

			// Trigger next request
			listContacts();
		}
	};

	// ** 1 **
	const retrieveCurrentUser = async () => {
		setLoadingComponent('Current User');

		try {
			const data = await fetchCurrentUser();
			dispatch(setCurrentUser(data));
			dispatch(setIsUserAvailable(data.profile?.is_available ?? false));

			// In the background: the inbox switcher, for accounts in several
			retrieveTenants(data.username);
			retrieveCurrentTenant();

			const role = data.profile?.role;

			// Only admins and users can access
			if (role !== 'admin' && role !== 'user') {
				clearUserSession('incorrectRole', location, navigate);
				return;
			}
		} catch (error: any | AxiosError) {
			console.error('Error retrieving current user', error);

			// If not 404 (prevents false alarm when logged in as superadmin)
			if (error?.response?.status !== 404) {
				dispatch(setState({ isInitialResourceFailed: true }));
			}

			// Exceptional handling for invalid token
			if ([401, 403].includes(error?.response?.status)) {
				clearUserSession('invalidToken', undefined, navigate);
				return;
			}
		}

		setProgress(10);

		// Trigger next request
		await listUsers();
	};

	// ** 6 **
	const listTemplates = async (isRetry: boolean) => {
		setLoadingComponent('Templates');

		const completeCallback = () => {
			dispatch(setState({ isLoadingTemplates: false }));
			setTemplatesReady(true);

			setProgress(70);

			// Trigger next request
			listTags();
		};

		try {
			const data = await fetchTemplates();
			const templateList: TemplateList = {};
			data.results
				.filter(isTemplateApproved)
				.forEach((item) => (templateList[generateTemplateKey(item)] = item));
			dispatch(setTemplates(templateList));

			if (!isRetry) {
				completeCallback();
			}

			dispatch(setState({ isTemplatesFailed: false }));
		} catch (error: any | AxiosError) {
			if (!isRetry) {
				window.displayError(error);

				// Start without them, and retry periodically
				completeCallback();
				dispatch(
					setState({ isTemplatesFailed: true, isInitialResourceFailed: true })
				);
			} else {
				console.error(error);
			}
		}
	};

	// ** 5 **
	const loadSavedResponses = async () => {
		dispatch(setSavedResponses(await fetchAllSavedResponses()));
	};

	const handleFetchSavedResponses = async () => {
		try {
			await loadSavedResponses();
		} catch (error) {
			console.error('Failed to fetch responses:', error);
			dispatch(setState({ isInitialResourceFailed: true }));
		} finally {
			setProgress(50);
			await listTemplates(false);
		}
	};

	const handleCreateSavedResponse = async (text: string) => {
		try {
			await createSavedResponse({ text });

			// Display a success message
			displaySuccess('Saved as quick reply successfully!');

			await loadSavedResponses().catch(console.error);
		} catch (error) {
			console.error(error);
			// E.g. a text with curly braces that are not closed
			const reason = getErrorBody(error)?.text?.[0];
			displayCustomError(
				typeof reason === 'string' ? reason : 'An error has occurred.'
			);
		}
	};

	// ** 4 **
	const listContacts = async () => {
		setLoadingComponent('Contacts');

		// Check if it needs to be loaded
		if (isContactListLoaded) {
			setProgress(35);
			setLoadingComponent('Quick Replies');
			await handleFetchSavedResponses();
			return;
		}

		let mergedResults: any[] = [];
		const makeRequest = async (pages?: string | undefined | null) => {
			const data = await fetchContacts({
				limit: CONTACTS_TEMP_LIMIT,
				pages: pages,
			});

			mergedResults = mergedResults.concat(data.results);
			if (data.next && mergedResults.length < data.count) {
				const nextURL = new URL(data.next);
				await makeRequest(nextURL.searchParams.get('pages'));
			}
		};

		try {
			await makeRequest();
			setContactProvidersData(prepareContactProvidersData(mergedResults));
			setContactListLoaded(true);
		} catch (error: any | AxiosError) {
			// Not with those loaded so far: they would be stored as all of them.
			// The contact of each chat is looked up instead
			console.error(error);
			dispatch(setState({ isInitialResourceFailed: true }));
		} finally {
			setProgress(35);
			setLoadingComponent('Quick Replies');

			// Trigger next request
			handleFetchSavedResponses();
		}
	};

	// ** 7 **
	const listTags = async () => {
		try {
			const data = await fetchTags();
			dispatch(setTags(data.results));
		} catch (error) {
			console.error('Error in listTags', error);
		}
	};

	const searchMessagesByKeyword = (_keyword: string) => {
		setSearchMessagesInitialKeyword(_keyword);
		dispatch(setSearchMessagesVisible(true));
	};

	return (
		<div
			className={cn(
				// A floating window over the page background; it fills the
				// screen below 1500px, and on phones lays out as a grid
				'z-1 flex flex-col h-[calc(100vh-40px)] w-[90vw] max-w-[1500px] animate-fade-in overflow-hidden rounded-(--wrapper-border-radius) bg-gray-light shadow-lg outline outline-[rgba(255,255,255,0.75)]',
				'max-2xl:h-screen max-2xl:w-screen max-2xl:max-w-none max-md:rounded-none',
				isMaximize &&
					'h-screen w-screen max-w-none rounded-none shadow-none outline-none',
				// Analytics covers the window only. Not always: the loading screen
				// and the media preview are meant to cover the whole page. (Before
				// the iPad classes, whose absolute positioning works for it too.)
				analyticsTransition.isMounted && 'relative',
				isIPad13 && 'absolute! inset-0! size-full!'
			)}
		>
			<TenantAccessBanner />

			{/* The window's columns; the panels cover them on phones */}
			<div className="relative flex min-h-0 flex-1">
				{isTemplatesReady && (
					<Sidebar
						isLoaded={loadingProgress >= 100}
						displayNotification={displayNotification}
						contactProvidersData={contactProvidersData}
						isChatOnly={isChatOnly}
						setChatTagsListVisible={setChatTagsListVisible}
					/>
				)}

				{isTemplatesReady && (
					<ChatView
						createSavedResponse={handleCreateSavedResponse}
						contactProvidersData={contactProvidersData}
						retrieveContactData={resolveContact}
						displayNotification={displayNotification}
						isChatOnly={isChatOnly}
						setChatTagsVisible={setChatTagsVisible}
						searchMessagesByKeyword={searchMessagesByKeyword}
						setMessageWithStatuses={setMessageWithStatuses}
					/>
				)}

				{searchMessagesTransition.isMounted && (
					<SearchMessage
						initialKeyword={searchMessagesInitialKeyword}
						setInitialKeyword={setSearchMessagesInitialKeyword}
						contactProvidersData={contactProvidersData}
						isExiting={searchMessagesTransition.isExiting}
						onAnimationEnd={searchMessagesTransition.handleAnimationEnd}
					/>
				)}

				{contactDetailsTransition.isMounted &&
					(currentWhatsAppGroup ? (
						<GroupInfo
							isExiting={contactDetailsTransition.isExiting}
							onAnimationEnd={contactDetailsTransition.handleAnimationEnd}
						/>
					) : (
						<ContactDetails
							contactProvidersData={contactProvidersData}
							retrieveContactData={resolveContact}
							isExiting={contactDetailsTransition.isExiting}
							onAnimationEnd={contactDetailsTransition.handleAnimationEnd}
						/>
					))}

				{messageStatusesTransition.isMounted && (
					<MessageStatuses
						message={messageWithStatuses}
						isExiting={messageStatusesTransition.isExiting}
						onAnimationEnd={messageStatusesTransition.handleAnimationEnd}
					/>
				)}
			</div>

			{isChatAssignmentVisible && (
				<ChatAssignment
					waId={waId ?? ''}
					open={isChatAssignmentVisible}
					setOpen={(value: boolean) =>
						dispatch(setState({ isChatAssignmentVisible: value }))
					}
				/>
			)}

			{isChatTagsVisible && (
				<ChatTags
					waId={waId}
					open={isChatTagsVisible}
					setOpen={setChatTagsVisible}
				/>
			)}

			{isChatTagsListVisible && (
				<ChatTagsList
					open={isChatTagsListVisible}
					setOpen={setChatTagsListVisible}
				/>
			)}

			{analyticsTransition.isMounted && (
				<Suspense>
					<Analytics
						onClose={() => dispatch(setState({ isAnalyticsVisible: false }))}
						isExiting={analyticsTransition.isExiting}
						onAnimationEnd={analyticsTransition.handleAnimationEnd}
					/>
				</Suspense>
			)}

			{previewMediaObject && <PreviewMedia data={previewMediaObject} />}

			{/* An invite link opened while logged in, once the app has loaded.
			    Mounted without one too: it still owns the password step after
			    the invite is done */}
			{loadingProgress >= 100 && <AcceptInviteDialog />}

			{isDownloadUnsupportedFileVisible && (
				<DownloadUnsupportedFile
					open={isDownloadUnsupportedFileVisible}
					setOpen={setDownloadUnsupportedFileVisible}
					data={unsupportedFile}
				/>
			)}

			{loadingScreenTransition.isMounted && (
				<div
					className={cn(
						'loadingScreenOuter',
						loadingScreenTransition.isExiting
							? 'animate-[fade-out_1s_cubic-bezier(0.4,0,0.2,1)_forwards]'
							: 'animate-fade-in'
					)}
					onAnimationEnd={loadingScreenTransition.handleAnimationEnd}
				>
					<LoadingScreen isHideLogo={isHideLogo} />
				</div>
			)}

			{isUploadingMedia && isMobileOnly && (
				<UploadMediaIndicator isMobile={true} />
			)}
		</div>
	);
};

export default Main;
