import React, { useEffect, useMemo, useRef, useState } from 'react';
import { zoomTransition } from '@src/styles/zoomTransition';
import { cn } from '@src/lib/utils';
import ScrollToBottomButton from '@src/components/ScrollToBottomButton';
import { ClickAwayListener } from '@src/components/ui/click-away-listener';
import LoadingMoreIndicator from '@src/components/LoadingMoreIndicator';
import ChatMessage from '../ChatMessage/ChatMessage';
import ChatBodySkeleton from '@src/components/ChatBodySkeleton';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
	COMMAND_ASSIGN,
	COMMAND_ASSIGN_ALIAS,
	COMMAND_SAVED_RESPONSE,
	COMMAND_SAVED_RESPONSE_ALIAS,
	COMMAND_SAVED_RESPONSE_LEGACY,
	COMMAND_SAVED_RESPONSE_LEGACY_ALIAS,
	COMMAND_SEARCH,
	COMMAND_SEARCH_ALIAS,
	COMMAND_TEMPLATE,
	COMMAND_TEMPLATE_ALIAS,
	EVENT_TOPIC_CHAT_ASSIGNMENT,
	EVENT_TOPIC_CHAT_HANDOVER,
	EVENT_TOPIC_CHAT_DRAFT,
	EVENT_TOPIC_CHAT_NOTE,
	EVENT_TOPIC_CHAT_MESSAGE_STATUS_CHANGE,
	EVENT_TOPIC_CHAT_TAGGING,
	EVENT_TOPIC_CLEAR_TEXT_MESSAGE_INPUT,
	EVENT_TOPIC_DROPPED_FILES,
	EVENT_TOPIC_EMOJI_PICKER_VISIBILITY,
	EVENT_TOPIC_FOCUS_MESSAGE_INPUT,
	EVENT_TOPIC_INSERT_INTO_COMPOSER,
	EVENT_TOPIC_CATCH_UP_CHAT,
	EVENT_TOPIC_FORCE_REFRESH_CHAT,
	EVENT_TOPIC_GO_TO_MSG_ID,
	EVENT_TOPIC_MARKED_AS_RECEIVED,
	EVENT_TOPIC_NEW_CHAT_MESSAGES,
	EVENT_TOPIC_POST_CHAT_MESSAGE_STATUS_CHANGE,
	EVENT_TOPIC_SEND_TEMPLATE_MESSAGE_ERROR,
	EVENT_TOPIC_SENT_TEMPLATE_MESSAGE,
	EVENT_TOPIC_UPDATE_PERSON_NAME,
	EVENT_TOPIC_CONTACT_SAVED_NAME,
	EVENT_TOPIC_CONTACT_MARKETING_PREFERENCE,
	EVENT_TOPIC_WHATSAPP_GROUP_UPDATE,
} from '@src/Constants';
import TemplateListWithControls from '@src/components/TemplateListWithControls';
import usePersonUpdateEvent from '@src/hooks/usePersonUpdateEvent';
import ChatFooter from '@src/components/ChatFooter';
import ContactBlockedFooter from '@src/components/ContactBlockedFooter';
import ChatFooterNotice from '@src/components/ChatFooterNotice';
import ChatHeader from '@src/components/ChatHeader';
import useRefreshWhatsAppGroup from '@src/hooks/useRefreshWhatsAppGroup';
import {
	canSendToWhatsAppGroup,
	getWhatsAppGroupComposerNotice,
	isWhatsAppGroupReadable,
} from '@src/helpers/WhatsAppGroupHelper';
import { WhatsAppGroupUpdateEvent } from '@src/types/whatsappGroups';
import ChatMessageOptionsMenu from '../ChatMessage/ChatMessageOptionsMenu';
import moment from 'moment';
import PubSub from 'pubsub-js';
import MessageDateIndicator from '../MessageDateIndicator';
import {
	isScrollable,
	sortMessagesAsc,
	translateHTMLInputToText,
} from '@src/helpers/Helpers';
import lazyComponent from '@src/lib/lazyComponent';
import {
	getDroppedFiles,
	handleDragOver,
	prepareSelectedFiles,
} from '@src/helpers/FileHelper';
import SavedResponseList from '../../../SavedResponseList';
import { SavedResponse } from '@src/types/savedResponses';
import {
	fillVariables,
	findVariables,
	getVariableValues,
} from '@src/helpers/SavedResponseHelper';
import {
	generateTemplateMessagePayload,
	prepareSendFilePayload,
} from '@src/helpers/ChatHelper';
import { clearUserSession, generateCancelToken } from '@src/helpers/ApiHelper';
import {
	getFirstObject,
	getLastObject,
	getObjLength,
} from '@src/helpers/ObjectHelper';
import {
	fromAssignmentEvent,
	fromTaggingEvent,
	fromHandoverEvent,
	generateMessageInternalId,
	generateResendPayload,
	withoutQueuedVersions,
	getLastMessageIdsBeforeAgentHandover,
	getMessageTimestamp,
	getUniqueSender,
	prepareMessageList,
	prepareReactions,
	DIRECT_SEND_INTERACTIVE_TYPES,
} from '@src/helpers/MessageHelper';
import { isLocalHost } from '@src/helpers/URLHelper';
import {
	getFirstPendingMessageToSend,
	hasFailedPendingMessages,
} from '@src/helpers/PendingMessagesHelper';
import {
	getDisplayAssignmentAndTaggingHistory,
	isDirectSendAcknowledged,
	storeDirectSendAcknowledged,
} from '@src/helpers/StorageHelper';
import DirectSendDialog from '@src/components/DirectSendDialog';
import { useTranslation } from 'react-i18next';
import { addPlus } from '@src/helpers/PhoneNumberHelper';
import { ErrorBoundary } from '@sentry/react';
import axios, { AxiosError, CancelTokenSource } from 'axios';
import { setPreviewMediaObject } from '@src/store/reducers/previewMediaObjectReducer';
import { flushSync } from 'react-dom';
import { useAppDispatch, useAppSelector } from '@src/store/hooks';
import useIsTenantReadOnly from '@src/hooks/useIsTenantReadOnly';
import useMBAStatus from '@src/hooks/useMBAStatus';
import useTakeOverConfirmation from '@src/hooks/useTakeOverConfirmation';
import {
	getHandBackFailure,
	getHandBackFailureReason,
	HandBackFailure,
	hasPendingOutgoingMessages,
} from '@src/helpers/MBAHelper';
import TakeOverDialog from '@src/components/TakeOverDialog';
import { TenantReadOnlyFooter } from '@src/components/TenantAccessBanner';
import SendTemplateDialog from '@src/components/SendTemplateDialog';
import useChatAssignmentAPI from '@src/hooks/api/useChatAssignmentAPI';
import useUnmountTransition from '@src/hooks/useUnmountTransition';
import useChat from '@src/components/Main/Chat/ChatView/useChat';
// @ts-ignore
import decode from 'unescape';
import { setState } from '@src/store/reducers/UIReducer';
import ChatMessageList from '@src/interfaces/ChatMessageList';
import InteractiveMessageList, {
	DescribedInteractive,
} from '@src/components/InteractiveMessageList';
import SendInteractiveMessageDialog from '@src/components/SendInteractiveMessageDialog';
import QuickReactionsMenu from '@src/components/QuickReactionsMenu';
import ReactionsEmojiPicker from '@src/components/ReactionsEmojiPicker';
import ReactionDetails from '@src/components/ReactionDetails';
import ChosenFileClass from '@src/ChosenFileClass';
import ReactionList from '@src/interfaces/ReactionList';
import ChosenFileList from '@src/interfaces/ChosenFileList';
import { completePendingMessage } from '@src/store/reducers/pendingMessagesReducer';
import { Template } from '@src/types/templates';
import {
	findTemplate,
	getTemplateSendErrors,
} from '@src/helpers/TemplateMessageHelper';
import {
	fetchChat,
	fetchChatHandoverEvents,
	handoverChat,
} from '@src/api/chatsApi';
import { Chat } from '@src/types/chats';
import {
	createMessage,
	fetchMessages,
	markAsReceived,
} from '@src/api/messagesApi';
import {
	CreateMessageRequest,
	Message,
	MessageType,
	MessageWabaPayload,
	WebhookMessageStatus,
} from '@src/types/messages';
import { retrievePerson } from '@src/api/personsApi';
import {
	applyContactMarketingPreference,
	applyContactSavedName,
	canBlockPerson,
	getPersonName,
	isPersonExpired,
	mergeMessagingWindow,
} from '@src/helpers/PersonHelper';
import { useIsUserActionsRestricted } from '@src/hooks/useIsUserActionsRestricted';
import {
	ContactMarketingPreference,
	ContactSavedName,
	Person,
} from '@src/types/persons';
import { fetchChatTaggingEvents } from '@src/api/chatTaggingApi';
import { createChatNote, fetchAllChatNotes } from '@src/api/chatNotesApi';
import {
	applyChatNoteEvent,
	extractMentionedUserIds,
	fromChatNote,
	fromChatNotes,
	getMentionableUsers,
} from '@src/helpers/ChatNoteHelper';
import { getNoteRequestError } from '@src/helpers/ChatNoteErrors';
import { ChatNoteEvent } from '@src/types/chatNotes';
import ChatDraftCard from '@src/components/ChatDraftCard';
import useChatDraft from './useChatDraft';
import { ChatDraftEvent } from '@src/types/chatDrafts';
import {
	applyChatDraftEvent,
	collectChatDraftEvents,
	hasNewerMessages,
} from '@src/helpers/ChatDraftHelper';
import ComposingIndicator from '@src/components/ComposingIndicator';
import useMarkMentionsRead from '@src/hooks/useMarkMentionsRead';
import { NOTE_TEXT_MAX_LENGTH } from '@src/components/ChatNoteView/ChatNoteView';
import { fetchChatAssignmentEvents } from '@src/api/chatAssignmentApi';
import { createMedia } from '@src/api/mediaApi';
import { setCurrentChatTags } from '@src/store/reducers/currentChatTagsReducer';
import { setChatBlocked } from '@src/store/reducers/chatsReducer';

const PreviewSendMedia = lazyComponent(() => import('../PreviewSendMedia'));

// Small offset kept below the bottom edge when scrolling to the bottom
const SCROLL_OFFSET = 15;
const SCROLL_LAST_MESSAGE_VISIBILITY_OFFSET = 150;
const SCROLL_TOP_OFFSET_TO_LOAD_MORE = 2000;
const MESSAGES_PER_PAGE = 30;
// The notes of a window of messages, fetched page by page
const NOTES_PER_PAGE = 100;
// In place of the last message's id: the chat has none, so none is missing
const NO_MESSAGES = '';

interface Props {
	createSavedResponse: (value: string) => void;
	contactProvidersData: {
		[key: string]: any;
	};
	retrieveContactData: (personWaId: string, onComplete?: () => void) => void;
	displayNotification: (title: string, body: string, chatWaId: string) => void;
	isChatOnly: boolean;
	setChatTagsVisible: (value: boolean) => void;
	searchMessagesByKeyword: (keyword: string) => void;
	setMessageWithStatuses: (value?: Message) => void;
}

const ChatView: React.FC<Props> = (props) => {
	const {
		isReadOnly,
		isSendingPendingMessages,
		isTemplatesVisible,
		isSavedResponsesVisible,
		isInteractiveMessagesVisible,
		currentWhatsAppGroup,
		isBlurred,
	} = useAppSelector((state) => state.UI);
	const isTenantReadOnly = useIsTenantReadOnly();
	const isUserActionsRestricted = useIsUserActionsRestricted();
	const refreshWhatsAppGroup = useRefreshWhatsAppGroup();

	// Footer panel animations are currently turned off (isEnabled: false)
	// but stay wired; see the note on footer panels in panelTransitions.ts
	const templatesTransition = useUnmountTransition(isTemplatesVisible, {
		isEnabled: false,
	});
	const savedResponsesTransition = useUnmountTransition(
		isSavedResponsesVisible,
		{ isEnabled: false }
	);
	const interactiveMessagesTransition = useUnmountTransition(
		isInteractiveMessagesVisible,
		{ isEnabled: false }
	);

	const pendingMessages = useAppSelector(
		(state) => state.pendingMessages.value
	);

	const newMessages = useAppSelector((state) => state.newMessages.value);

	const { t } = useTranslation();

	const dispatch = useAppDispatch();
	const navigate = useNavigate();
	const location = useLocation();

	const { waId: routeWaId } = useParams();

	// Keeps the last open chat rendered while the exit fade plays; content
	// is then cleared by the [waId] effect once the transition unmounts
	const chatViewTransition = useUnmountTransition(!!routeWaId);
	const lastWaIdRef = useRef(routeWaId);
	if (routeWaId) {
		lastWaIdRef.current = routeWaId;
	}
	const waId = chatViewTransition.isExiting ? lastWaIdRef.current : routeWaId;

	const [isLoaded, setLoaded] = useState(false);
	const [isExpired, setExpired] = useState(false);
	// Direct Send: the composer writes utility messages while the window is closed
	const [isDirectSendMode, setDirectSendMode] = useState(false);
	const [isDirectSendDialogVisible, setDirectSendDialogVisible] =
		useState(false);
	// The composer writes an internal note instead of a message (GC-80)
	const [isNoteModeChosen, setNoteMode] = useState(false);
	// No reply can be sent (a read-only inbox, a blocked contact, a group
	// that takes no messages), but the team can still write notes: set from
	// the chat and the contact once they are known
	const [isNoteOnly, setNoteOnly] = useState(false);
	const isNoteMode = isNoteModeChosen || isNoteOnly;
	const currentUser = useAppSelector((state) => state.currentUser.value);
	const currentTenant = useAppSelector((state) => state.currentTenant.value);

	const handleIfUnauthorized = (error: AxiosError) => {
		if (error.response?.status === 401) {
			clearUserSession('invalidToken', undefined, navigate);
		}
	};

	const {
		users,
		templates,
		savedResponses,
		messages,
		setMessages,
		reactions,
		setReactions,
		input,
		setInput,
		isTimestampsSame,
		mergeReactionLists,
		fixedDateIndicatorText,
		prepareFixedDateIndicator,
		displayMessageInChatManually,
		sendMessage,
		queueMessage,
		resentMessages,
		resendMessage,
		handleFailedMessage,
		isRetryable,
		handleSendError,
	} = useChat({
		waId,
		isLoaded,
		setExpired,
		handleIfUnauthorized,
		MESSAGES_PER_PAGE,
		isDirectSendMode,
		isNoteMode,
	});

	const messagesRef = useRef(messages);
	messagesRef.current = messages;

	const [isLoadingMoreMessages, setLoadingMoreMessages] = useState(false);

	// Owned by the load path: set inside the same flushSync that commits
	// the first page of messages, so the skeleton starts cross-fading on
	// the exact commit the messages render (isLoaded flips later)
	const [isInitialMessagesRendered, setInitialMessagesRendered] =
		useState(false);
	const isSkeletonVisible = !!waId && !isInitialMessagesRendered;
	// Skipped (isEnabled) while no chat is open: the exit animation could
	// not run inside the mobile display:none chat pane, which would leave
	// the overlay mounted forever waiting for animationend
	const skeletonTransition = useUnmountTransition(isSkeletonVisible, {
		isEnabled: !!routeWaId,
	});

	const [person, setPerson] = useState<Person>();
	const [chat, setChat] = useState<Chat>();
	// The latest chat, for message loading that started in an earlier render
	const chatRef = useRef(chat);
	chatRef.current = chat;
	// The open chat and its composer, for a request that started before
	const waIdRef = useRef(waId);
	waIdRef.current = waId;

	const isBlurredRef = useRef(isBlurred);
	isBlurredRef.current = isBlurred;
	const isWatched = () =>
		document.visibilityState === 'visible' && !isBlurredRef.current;
	// When the last message shown while nobody was looking was sent
	const unwatchedTimestampRef = useRef<number>();
	const composerRef = useRef({ input, isNoteMode });
	composerRef.current = { input, isNoteMode };
	// The reply prepared for the chat (GC-125)
	const { offeredDraft, insertDraft, discardDraft, getSentDraft } =
		useChatDraft({ waId, chat, input, isNoteMode });

	// The chats a note is being saved in
	const savingNoteWaIdsRef = useRef(new Set<string>());

	// The open chat's notes that mention the user are read once it has loaded
	useMarkMentionsRead(isLoaded ? waId : undefined, chat?.wa_id);

	const [isScrollButtonVisible, setScrollButtonVisible] = useState(false);
	const [hasOlderMessagesToLoad, setHasOlderMessagesToLoad] = useState(true);

	const [selectedFiles, setSelectedFiles] = useState<FileList>();
	const [accept, setAccept] = useState('');

	const [isPreviewSendMediaVisible, setPreviewSendMediaVisible] =
		useState(false);
	const [previewSendMediaData, setPreviewSendMediaData] =
		useState<ChosenFileList>();

	const [currentNewMessages, setCurrentNewMessages] = useState(0);

	const [isAtBottom, setAtBottom] = useState(false);
	const isAtBottomRef = useRef(isAtBottom);
	isAtBottomRef.current = isAtBottom;

	const [lastMessageId, setLastMessageId] = useState<string>();
	const lastMessageIdRef = useRef(lastMessageId);
	lastMessageIdRef.current = lastMessageId;

	// Something may have been missed that is not loaded yet: until it is, the
	// chat does not count as at its bottom, so nothing new is put after the gap
	const [isOutdated, setOutdatedState] = useState(false);
	const isOutdatedRef = useRef(isOutdated);
	const setOutdated = (value: boolean) => {
		isOutdatedRef.current = value;
		setOutdatedState(value);
	};

	const [chosenTemplate, setChosenTemplate] = useState<Template>();
	const [isSendTemplateDialogVisible, setSendTemplateDialogVisible] =
		useState(false);

	const [chosenInteractive, setChosenInteractive] =
		useState<DescribedInteractive>();
	const [isSendInteractiveDialogVisible, setSendInteractiveDialogVisible] =
		useState(false);

	const messagesContainer = useRef<HTMLDivElement>(null);
	const abortControllerRef = useRef<AbortController | null>(null);

	const { partialUpdateChatAssignment } = useChatAssignmentAPI();

	// Meta Business Agent controls show only where the agent is live
	const mbaStatus = useMBAStatus();
	const isMBALive = Boolean(mbaStatus?.live);
	// The agent may be answering unless 360dialog said it is off or not set
	// up: `thread_controller` can still say 'mba' then. While the status is
	// loading or can't be read, act as if it may, so nothing takes a chat
	// over unasked
	const mayMBAAnswer =
		!mbaStatus || mbaStatus.live || mbaStatus.state === 'unknown';
	// For message loading that started in an earlier render
	const mayMBAAnswerRef = useRef(mayMBAAnswer);
	mayMBAAnswerRef.current = mayMBAAnswer;

	// Messages to this chat not sent yet: the agent would take the chat back
	// before the customer has them. The server checks this too (409).
	// Ticks once a minute while the hand-back is offered, so a message that
	// has been unsent for too long stops holding it in a quiet chat
	const isHandBackOffered = isMBALive && chat?.thread_controller === 'inbox';
	const [handBackClock, setHandBackClock] = useState(() => Date.now());
	// Restarted while rendering, so the first render offering it is current
	const [wasHandBackOffered, setWasHandBackOffered] =
		useState(isHandBackOffered);
	if (isHandBackOffered !== wasHandBackOffered) {
		setWasHandBackOffered(isHandBackOffered);
		if (isHandBackOffered) setHandBackClock(Date.now());
	}
	useEffect(() => {
		if (!isHandBackOffered) return;
		const interval = window.setInterval(
			() => setHandBackClock(Date.now()),
			60 * 1000
		);
		return () => window.clearInterval(interval);
	}, [isHandBackOffered]);
	const isHandBackDisabled = useMemo(
		() =>
			hasPendingOutgoingMessages(
				waId,
				pendingMessages,
				messages,
				handBackClock / 1000
			),
		[waId, pendingMessages, messages, handBackClock]
	);

	// The customer's last message before the agent handed the chat over
	const lastMessageIdsBeforeHandover = useMemo(
		() => getLastMessageIdsBeforeAgentHandover(messages),
		[messages]
	);

	const {
		isConfirmationNeeded: isTakeOverConfirmationNeeded,
		withTakeOverConfirmation,
		isConfirmationOpen: isTakeOverConfirmationOpen,
		confirm: confirmTakeOver,
		cancel: cancelTakeOver,
	} = useTakeOverConfirmation({
		waId,
		threadController: chat?.thread_controller,
		mayAgentAnswer: mayMBAAnswer,
		isDirectSendMode,
	});

	useEffect(() => {
		if (waId) {
			props.retrieveContactData(waId);
		}

		// Generate an abort controller
		abortControllerRef.current = new AbortController();

		// Scroll to bottom automatically on message
		let observer: MutationObserver | undefined;
		if (messagesContainer.current) {
			observer = new MutationObserver(persistScrollStateOnNewMessage);
			observer.observe(messagesContainer.current, {
				childList: true,
			});
		}

		// When the messages container is resized (templates, interactive
		// messages or saved responses panels toggling in the footer area),
		// restore the distance from the bottom so the visible messages stay
		// in place instead of being covered. The distance is tracked on
		// scroll and restored as an absolute position, because the browser
		// itself clamps (or anchors) scrollTop during a resize and applying
		// a relative height difference on top of that correction would move
		// the view away from where the user left it.
		let resizeObserver: ResizeObserver | undefined;
		let untrackDistanceFromBottom: (() => void) | undefined;
		if (messagesContainer.current) {
			const el = messagesContainer.current;
			let distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
			let lastKnownHeight = el.clientHeight;

			const trackDistanceFromBottom = () => {
				// Scroll events fired while the container height differs from
				// the last height handled by the resize observer are resize
				// transients: e.g. the browser clamping scrollTop when the
				// container grows. Recording those would corrupt the tracked
				// distance right before the observer restores it.
				if (el.clientHeight !== lastKnownHeight) return;
				distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
			};

			el.addEventListener('scroll', trackDistanceFromBottom);
			untrackDistanceFromBottom = () =>
				el.removeEventListener('scroll', trackDistanceFromBottom);

			resizeObserver = new ResizeObserver(() => {
				// Only react to height changes; width changes (such as the
				// scrollbar appearing when a chat is first populated) fire the
				// observer too, but restoring the scroll position for them
				// would race the initial positioning of the chat
				if (el.clientHeight === lastKnownHeight) return;

				el.scrollTop = el.scrollHeight - el.clientHeight - distanceFromBottom;
				lastKnownHeight = el.clientHeight;
			});
			resizeObserver.observe(el);
		}

		// Handle files dragged and dropped to sidebar chat
		const handleFilesDropped = function (msg: string, data: any) {
			setSelectedFiles(data);
		};

		// Listen for file drop events
		const handleFilesDroppedEventToken = PubSub.subscribe(
			EVENT_TOPIC_DROPPED_FILES,
			handleFilesDropped
		);

		// Clear input on event
		const clearInputOnEvent = function (msg: string, data: any) {
			clearInput();
		};

		// Listen for clear input events
		const clearInputEventToken = PubSub.subscribe(
			EVENT_TOPIC_CLEAR_TEXT_MESSAGE_INPUT,
			clearInputOnEvent
		);

		// Generate cancel token for verifying phone number
		// It is used when a new chat is started by URL and person does not exist
		verifyPhoneNumberCancelTokenSourceRef.current = generateCancelToken();

		return () => {
			// Cancelling ongoing requests
			abortControllerRef.current?.abort();

			// Cancel verifying phone number
			verifyPhoneNumberCancelTokenSourceRef.current?.cancel();

			// Stop observing new messages for automatic scrolling
			observer?.disconnect();

			// Stop observing container size changes
			resizeObserver?.disconnect();
			untrackDistanceFromBottom?.();

			// Unsubscribe
			PubSub.unsubscribe(handleFilesDroppedEventToken);
			PubSub.unsubscribe(clearInputEventToken);
		};
	}, []);

	useEffect(() => {
		// Log state changes
		console.log({
			isSendingPendingMessages: isSendingPendingMessages,
			pendingMessages: pendingMessages,
		});

		const sendNextPending = () => {
			const pendingMessageToSend =
				getFirstPendingMessageToSend(pendingMessages);

			if (!pendingMessageToSend) {
				console.warn('No pending messages!');
				return;
			}

			// If first message exists and not failed, start sending
			dispatch(setState({ isSendingPendingMessages: true }));

			const requestBody = pendingMessageToSend.requestBody;
			const successCallback = pendingMessageToSend.successCallback;
			// const errorCallback = pendingMessageToSend.errorCallback;

			// Prepare a custom callback to continue with queue after first one is sent
			const completeCallback = (willBeRetried?: boolean) => {
				// Run original callback of sent message
				pendingMessageToSend.completeCallback?.(willBeRetried);

				dispatch(completePendingMessage(pendingMessageToSend.id));
				dispatch(setState({ isSendingPendingMessages: false }));
			};

			// Use proper method to send message depends on its type
			if (requestBody.type === MessageType.text) {
				sendMessage(
					false,
					undefined,
					requestBody,
					successCallback,
					completeCallback
				);
			} else if (requestBody.type === MessageType.template) {
				sendTemplateMessage(
					false,
					undefined,
					requestBody,
					successCallback,
					completeCallback
				);
			} else if (requestBody.type === MessageType.interactive) {
				sendInteractiveMessage(
					false,
					undefined,
					requestBody,
					successCallback,
					completeCallback
				);
			} else if (pendingMessageToSend.chosenFile) {
				uploadMedia(
					pendingMessageToSend.chosenFile,
					requestBody,
					pendingMessageToSend.formData,
					completeCallback
				);
			} else {
				// Media sent again: it is uploaded already
				sendFile(
					undefined,
					undefined,
					undefined,
					requestBody,
					completeCallback
				);
			}
		};

		// Make sure this is the best place for it
		// If there is no failed message, update state
		// This state is used for prompting user before leaving page
		if (!hasFailedPendingMessages(pendingMessages)) {
			dispatch(setState({ hasFailedMessages: false }));
		}

		// If it is not sending currently and there are pending messages
		if (!isSendingPendingMessages && pendingMessages.length > 0) {
			sendNextPending();
		} else if (pendingMessages.length === 0) {
			dispatch(setState({ isSendingPendingMessages: false }));
		}
	}, [isSendingPendingMessages, pendingMessages]);

	useEffect(() => {
		setLoaded(false);
		setInitialMessagesRendered(false);
		unwatchedTimestampRef.current = undefined;

		// Clear values for next route
		setPerson(undefined);
		setChat(undefined);
		dispatch(setState({ currentWhatsAppGroup: undefined }));
		setMessages({});
		setLastMessageId(undefined);
		setOutdated(false);
		setReactions({});
		setHasOlderMessagesToLoad(true);
		dispatch(
			setState({ isTemplatesVisible: false, isSavedResponsesVisible: false })
		);
		setAtBottom(false);
		setScrollButtonVisible(false);

		setPreviewSendMediaVisible(false);
		setPreviewSendMediaData(undefined);

		setDirectSendMode(false);
		setDirectSendDialogVisible(false);
		setNoteMode(false);

		dispatch(setPreviewMediaObject(undefined));

		// Close emoji picker
		PubSub.publish(EVENT_TOPIC_EMOJI_PICKER_VISIBILITY, false);

		if (!waId) {
			console.log('waId is empty.');
			return;
		}

		// Load chat
		retrieveChat();

		// Load contact and messages
		doRetrievePerson(true);

		return () => {
			// Cancelling ongoing requests
			abortControllerRef.current?.abort();

			// Generate a new abort controller, because component is not destroyed
			abortControllerRef.current = new AbortController();
		};
	}, [waId]);

	useEffect(() => {
		const markUnwatched = () => {
			const timestamp = unwatchedTimestampRef.current;
			if (timestamp === undefined || !isWatched()) return;
			if (canSeeLastMessage(messagesContainer.current)) {
				doMarkAsReceived(timestamp);
			}
		};

		markUnwatched();
		document.addEventListener('visibilitychange', markUnwatched);
		return () =>
			document.removeEventListener('visibilitychange', markUnwatched);
	}, [waId, isBlurred]);

	useEffect(() => {
		dispatch(setState({ chosenContact: person }));
	}, [person]);

	// A WhatsApp group chat: its group, kept with the live participants it
	// already has, and then refreshed with them while it is active
	useEffect(() => {
		const group = chat?.is_group ? chat.whatsapp_group ?? undefined : undefined;
		const previous = currentWhatsAppGroup;
		const isSameGroup = previous?.id === group?.id;
		dispatch(
			setState({
				currentWhatsAppGroup: group
					? { ...(isSameGroup ? previous : {}), ...group }
					: undefined,
			})
		);
		// Live parts once per group opened; afterwards on its update events.
		// A suspended group is read too: that is how a lifted suspension shows.
		if (group && !isSameGroup && isWhatsAppGroupReadable(group)) {
			refreshWhatsAppGroup(group.id);
		}
		// Not on other changes of the chat, e.g. a new message: the group it was
		// loaded with may be older than what was refreshed since
	}, [chat?.whatsapp_group]);

	useEffect(() => {
		const onWhatsAppGroupUpdate = (
			msg: string,
			data: WhatsAppGroupUpdateEvent
		) => {
			if (
				waId &&
				(data.wa_id === waId || data.id === chat?.whatsapp_group?.id)
			) {
				retrieveChat();
				// The header's name is the person's: the subject may have changed
				doRetrievePerson(false);
				// Participants, join requests or the status changed
				if (chat?.whatsapp_group?.id) {
					refreshWhatsAppGroup(chat.whatsapp_group.id);
				}
			}
		};

		const token = PubSub.subscribe(
			EVENT_TOPIC_WHATSAPP_GROUP_UPDATE,
			onWhatsAppGroupUpdate
		);

		return () => {
			PubSub.unsubscribe(token);
		};
	}, [waId, chat]);

	const getNewMessagesCount = () => {
		return waId ? newMessages[waId]?.newMessages ?? 0 : 0;
	};

	useEffect(() => {
		const newMessagesCount = getNewMessagesCount();
		if (newMessagesCount > currentNewMessages) {
			setCurrentNewMessages(newMessagesCount);
		}
	}, [waId, newMessages]);

	// To detect the scroll direction across handler re-registrations
	const lastScrollTopRef = useRef<number>(0);

	useEffect(() => {
		const messagesContainerCopy = messagesContainer.current;
		const dateIndicators = messagesContainerCopy?.querySelectorAll(
			'.chat__message__outer > .chat__message__dateContainer > .chat__message__dateContainer__indicator'
		);

		// To optimize scroll event
		let debounceTimer: NodeJS.Timeout;

		// Consider replacing this with IntersectionObserver
		// Browser support should be considered: https://caniuse.com/intersectionobserver
		function handleScroll(e: Event | React.UIEvent<HTMLElement>) {
			const isScrollingUp =
				(e.target as HTMLElement).scrollTop < lastScrollTopRef.current;
			lastScrollTopRef.current = (e.target as HTMLElement).scrollTop;

			if (debounceTimer) {
				window.clearTimeout(debounceTimer);
			}

			debounceTimer = setTimeout(function () {
				const el = e.target as HTMLElement;
				// The last messages there were when something was missed are shown
				const isCatchUpDue =
					isOutdatedRef.current &&
					lastMessageIdRef.current !== undefined &&
					lastMessageIdRef.current in messages;

				if (isScrollable(el)) {
					if (!canSeeLastMessage(el)) {
						setScrollButtonVisible(true);
					} else if (isAtBottom) {
						setScrollButtonVisible(false);

						if (
							currentNewMessages > 0 ||
							unwatchedTimestampRef.current !== undefined
						) {
							const lastMessage = getLastObject(messages);
							if (lastMessage) {
								doMarkAsReceived(getMessageTimestamp(lastMessage) ?? -1);
							}
						}
					} else if (isCatchUpDue) {
						if (isLoaded && !isLoadingMoreMessages) {
							setLoadingMoreMessages(true);
							catchUp();
						}
						return;
					}

					// Approaching the top only counts when the user is scrolling
					// upwards; in a short history the bottom of the chat is also
					// within the offset, and scrolling down (or the automatic
					// scroll after sending) must not load older messages
					if (
						el.scrollTop <= SCROLL_TOP_OFFSET_TO_LOAD_MORE &&
						isScrollingUp &&
						hasOlderMessagesToLoad
					) {
						//console.log("Scrolled to top");
						if (isLoaded && !isLoadingMoreMessages) {
							setLoadingMoreMessages(true);
							listMessages(
								false,
								undefined,
								getMessageTimestamp(getFirstObject(messages))
							);
						}
					} else {
						// TODO: Make sure user scrolls
						if (
							el.scrollHeight - el.scrollTop - el.clientHeight <
							SCROLL_TOP_OFFSET_TO_LOAD_MORE
						) {
							//console.log('Scrolled to bottom');
							if (
								isLoaded &&
								!isLoadingMoreMessages &&
								!isAtBottom &&
								!isCatchUpDue
							) {
								setLoadingMoreMessages(true);
								listMessages(
									false,
									undefined,
									undefined,
									undefined,
									getMessageTimestamp(getLastObject(messages)),
									true,
									false
								);
							}
						}
					}
				}

				// Second part, to display date
				if (isLoaded) {
					prepareFixedDateIndicator(dateIndicators, el);
				}
			}, 100);
		}

		if (messagesContainer && isLoaded) {
			messagesContainerCopy?.addEventListener('scroll', handleScroll);

			// Display fixed date indicator
			prepareFixedDateIndicator(dateIndicators, messagesContainerCopy);
		}

		return () => {
			clearTimeout(debounceTimer);
			messagesContainerCopy?.removeEventListener('scroll', handleScroll);
		};
	}, [
		messages,
		isLoaded,
		isLoadingMoreMessages,
		isAtBottom,
		currentNewMessages,
		hasOlderMessagesToLoad,
	]);

	useEffect(() => {
		// New messages
		const onNewMessages = function (msg: string, data: ChatMessageList) {
			if (!data || !isLoaded) return;

			const preparedMessages: ChatMessageList = Object.fromEntries(
				Object.entries(data).filter(
					([, message]) => waId === message?.customer_wa_id
				)
			);
			const lastMessage = getLastObject(preparedMessages) as
				| Message
				| undefined;

			flushSync(() => {
				if (lastMessage) showNewMessages(preparedMessages, lastMessage);

				// Reactions
				const preparedReactions = prepareReactions(data);
				setReactions((prevState) =>
					mergeReactionLists(prevState, preparedReactions)
				);
			});
		};

		const showNewMessages = (
			preparedMessages: ChatMessageList,
			lastMessage: Message
		) => {
			// The messages shown may be older history, without this one
			setChat((prevState) =>
				prevState ? { ...prevState, last_message: lastMessage } : prevState
			);

			const lastMessageTimestamp = getMessageTimestamp(lastMessage);
			const hasAnyIncomingMsg = Object.values(preparedMessages).some(
				(message) => !message.from_us
			);

			if (hasAnyIncomingMsg) {
				setPerson(
					(prevState) =>
						mergeMessagingWindow(
							{
								...prevState,
								last_message_timestamp: lastMessageTimestamp,
							},
							lastMessage.contact
						) as Person
				);

				// Chat is not expired anymore
				setExpired(false);
			}

			// Without a last message the chat is still being opened: its latest
			// messages are the ones shown
			const willShow = isAtBottom || lastMessageIdRef.current === undefined;
			if (willShow) {
				// Replace messages displayed with internal id
				setMessages((prevState) => ({
					...withoutQueuedVersions(prevState, preparedMessages),
					...preparedMessages,
				}));

				if (!isLastMessageVisible()) displayScrollButton();

				if (hasAnyIncomingMsg) {
					// Mark new message as received if visible
					if (canSeeLastMessage(messagesContainer.current)) {
						doMarkAsReceived(lastMessageTimestamp ?? -1);
					} else {
						setCurrentNewMessages((prevState) => prevState + 1);
					}
				}
			} else if (
				Object.values(preparedMessages).some(
					({ id }) => generateMessageInternalId(id) in messagesRef.current
				)
			) {
				// Sent from here, after older history: load what is in between
				loadLatestMessages();
			} else if (
				isOutdatedRef.current &&
				canSeeLastMessage(messagesContainer.current)
			) {
				// What was missed could not be loaded: try again
				catchUp();
			} else {
				// After older history it would hide that messages in between are not
				// loaded. It loads with them, on scrolling down.
				setCurrentNewMessages((prevState) => prevState + 1);
				displayScrollButton();
			}

			// Update last message id: its key in the messages, now or once it loads
			setLastMessageId(
				lastMessage.waba_payload?.id ??
					(willShow
						? lastMessage.id
						: generateMessageInternalId(lastMessage.id))
			);
		};

		const newChatMessagesEventToken = PubSub.subscribe(
			EVENT_TOPIC_NEW_CHAT_MESSAGES,
			onNewMessages
		);

		// Status changes
		const onMessageStatusChange = function (
			msg: string,
			data: { [key: string]: WebhookMessageStatus }
		) {
			if (data && isLoaded) {
				let receivedNewErrors = false;
				const prevScrollTop = messagesContainer.current?.scrollTop;
				const prevScrollHeight = messagesContainer.current?.scrollHeight;

				flushSync(() => {
					setMessages((prevState) => {
						const newState = prevState;
						let changedAny = false;

						Object.entries(data).forEach((statusEntry) => {
							let wabaIdOrGetchatId = statusEntry[0];
							const statusObj = statusEntry[1];

							// Check if status data belongs to active chat
							if (statusObj.recipient_id !== waId) return;

							// Check if any message is displayed with internal id
							// Fix duplicated messages in this way
							const internalIdString = generateMessageInternalId(
								statusObj?.getchat_id
							);

							if (internalIdString in newState) {
								wabaIdOrGetchatId = internalIdString;
							}

							if (wabaIdOrGetchatId in newState) {
								// Making message mutable
								newState[wabaIdOrGetchatId] = {
									...newState[wabaIdOrGetchatId],
								};

								if (newState[wabaIdOrGetchatId].waba_statuses) {
									// Making waba_statuses mutable
									newState[wabaIdOrGetchatId].waba_statuses = {
										...newState[wabaIdOrGetchatId].waba_statuses,
									};
								} else {
									// Creating missing waba_statuses
									newState[wabaIdOrGetchatId].waba_statuses = {};
								}

								if (statusObj.status === 'sent') {
									changedAny = true;
									newState[wabaIdOrGetchatId].waba_statuses!.sent = parseInt(
										statusObj.timestamp
									);
								}

								if (statusObj.status === 'delivered') {
									changedAny = true;
									newState[wabaIdOrGetchatId].waba_statuses!.delivered =
										parseInt(statusObj.timestamp);
								}

								if (statusObj.status === 'read') {
									changedAny = true;
									newState[wabaIdOrGetchatId].waba_statuses!.read = parseInt(
										statusObj.timestamp
									);
								}

								if (statusObj.errors) {
									receivedNewErrors = true;
									changedAny = true;
									newState[wabaIdOrGetchatId].is_failed = true;

									// Make data mutable
									if (newState[wabaIdOrGetchatId].waba_payload) {
										newState[wabaIdOrGetchatId].waba_payload = {
											...newState[wabaIdOrGetchatId].waba_payload,
										} as MessageWabaPayload;

										// Update errors data
										newState[wabaIdOrGetchatId].waba_payload!.errors = [
											...(newState[wabaIdOrGetchatId].waba_payload!.errors ??
												[]),
											...statusObj.errors,
										];
									}
								}

								// Notify MessageStatuses component
								PubSub.publish(
									EVENT_TOPIC_POST_CHAT_MESSAGE_STATUS_CHANGE,
									newState[wabaIdOrGetchatId]
								);
							}
						});

						if (changedAny) {
							return { ...newState };
						} else {
							return prevState;
						}
					});
				});

				if (receivedNewErrors) {
					persistScrollStateFromBottom(prevScrollHeight, prevScrollTop);
				}
			}
		};

		const chatMessageStatusChangeEventToken = PubSub.subscribe(
			EVENT_TOPIC_CHAT_MESSAGE_STATUS_CHANGE,
			onMessageStatusChange
		);

		const addMessagesData = (data: ChatMessageList) => {
			if (isAtBottom) {
				const prevScrollTop = messagesContainer.current?.scrollTop;
				const prevScrollHeight = messagesContainer.current?.scrollHeight;
				const isCurrentlyLastMessageVisible = isLastMessageVisible();

				// Display as a new message
				flushSync(() => {
					setMessages((prevState) => {
						return { ...prevState, ...data };
					});
				});

				if (!isCurrentlyLastMessageVisible) {
					persistScrollStateFromBottom(prevScrollHeight, prevScrollTop);
					displayScrollButton();
				}
			} else {
				displayScrollButton();
			}
		};

		// Chat assignment
		const onChatAssignment = function (
			msg: string,
			data: { [key: string]: Message }
		) {
			// This event always has a single message
			const prepared = getFirstObject(data) as Message;
			if (waId === prepared.customer_wa_id) {
				addMessagesData(data);

				// Reload chat to update assignee information
				retrieveChat();
			}
		};

		const chatAssignmentEventToken = PubSub.subscribe(
			EVENT_TOPIC_CHAT_ASSIGNMENT,
			onChatAssignment
		);

		// Chat tagging
		const onChatAssignmentOrChatTagging = function (
			msg: string,
			data: { [key: string]: Message }
		) {
			// This event always has a single message
			const prepared = getFirstObject(data) as Message;
			if (waId === prepared.customer_wa_id) {
				addMessagesData(data);
			}
		};

		const chatTaggingEventToken = PubSub.subscribe(
			EVENT_TOPIC_CHAT_TAGGING,
			onChatAssignmentOrChatTagging
		);

		// Meta Business Agent handover: also changes who answers the chat
		const onChatHandover = function (
			msg: string,
			data: { [key: string]: Message }
		) {
			// This event always has a single message
			const prepared = getFirstObject(data) as Message;
			if (waId === prepared.customer_wa_id) {
				addMessagesData(data);

				const controller = prepared.handover_event?.controller;
				setChat((prevState) =>
					prevState
						? { ...prevState, thread_controller: controller }
						: prevState
				);
			}
		};

		const chatHandoverEventToken = PubSub.subscribe(
			EVENT_TOPIC_CHAT_HANDOVER,
			onChatHandover
		);

		// Internal notes written, edited or deleted, here or by the team
		const onChatNote = function (msg: string, event: ChatNoteEvent) {
			// The note has the chat's canonical wa_id, which may differ from
			// the one the chat was opened by
			const noteWaId = event.note.wa_id;
			if (noteWaId !== waId && noteWaId !== chatRef.current?.wa_id) return;
			if (event.action === 'created' && !event.note.deleted_at) {
				const prepared = fromChatNote(event.note);
				addMessagesData({ [prepared.id]: prepared });
			} else {
				setMessages((prevState) => applyChatNoteEvent(prevState, event));
			}
		};

		const chatNoteEventToken = PubSub.subscribe(
			EVENT_TOPIC_CHAT_NOTE,
			onChatNote
		);

		// A draft reply saved or discarded, here or by the team
		const onChatDraft = function (msg: string, event: ChatDraftEvent) {
			setChat((prevState) =>
				prevState?.wa_id === event.wa_id
					? {
							...prevState,
							draft: applyChatDraftEvent(prevState.draft, event),
					  }
					: prevState
			);
		};

		const chatDraftEventToken = PubSub.subscribe(
			EVENT_TOPIC_CHAT_DRAFT,
			onChatDraft
		);

		// Refresh chat/messages when displaying assignment and tagging history is toggled
		const onForceRefreshChat = function (msg: string, data: any) {
			if (waId) {
				// Clear existing messages
				flushSync(() => {
					setMessages({});
					setInitialMessagesRendered(false);
				});
				setLoaded(false);
				setOutdated(false);

				// This method triggers loading messages with proper callback
				doRetrievePerson(true);
			}
		};

		const forceRefreshChatEventToken = PubSub.subscribe(
			EVENT_TOPIC_FORCE_REFRESH_CHAT,
			onForceRefreshChat
		);

		const onCatchUpChat = () => {
			if (!waId) return;

			retrieveChat();
			// It may have failed to load while there was no connection
			doRetrievePerson(!isLoaded);
			if (!isLoaded) return;

			if (
				(isAtBottom ||
					isOutdatedRef.current ||
					// Its latest messages are still loading
					lastMessageIdRef.current === undefined) &&
				canSeeLastMessage(messagesContainer.current)
			) {
				catchUp();
			} else {
				// Reading older messages: they stay, and what was missed loads on
				// scrolling down
				setOutdated(true);
			}
		};

		const catchUpChatEventToken = PubSub.subscribe(
			EVENT_TOPIC_CATCH_UP_CHAT,
			onCatchUpChat
		);

		return () => {
			PubSub.unsubscribe(catchUpChatEventToken);
			PubSub.unsubscribe(newChatMessagesEventToken);
			PubSub.unsubscribe(chatMessageStatusChangeEventToken);
			PubSub.unsubscribe(chatAssignmentEventToken);
			PubSub.unsubscribe(chatTaggingEventToken);
			PubSub.unsubscribe(chatHandoverEventToken);
			PubSub.unsubscribe(chatNoteEventToken);
			PubSub.unsubscribe(chatDraftEventToken);
			PubSub.unsubscribe(forceRefreshChatEventToken);
		};
	}, [
		waId,
		isLoaded,
		/*isLoadingMoreMessages,*/ isExpired,
		isAtBottom,
		currentNewMessages,
	]);

	useEffect(() => {
		const hasNewerToLoad =
			lastMessageId === undefined ||
			(lastMessageId !== NO_MESSAGES &&
				!messages.hasOwnProperty(lastMessageId)); //(previous != null && typeof previous !== typeof undefined);
		//console.log("Has newer to load:", hasNewerToLoad);
		setAtBottom(!hasNewerToLoad && !isOutdated);
	}, [messages, lastMessageId, isOutdated]);

	useEffect(() => {
		const onUpdatePersonName = function (msg: string, data: any) {
			const name = data;
			setPerson((prevState) => {
				if (prevState) {
					return {
						...prevState,
						name: name,
					} as Person;
				} else {
					return prevState;
				}
			});
		};

		const updatePersonNameTokenEventToken = PubSub.subscribe(
			EVENT_TOPIC_UPDATE_PERSON_NAME,
			onUpdatePersonName
		);

		return () => {
			PubSub.unsubscribe(updatePersonNameTokenEventToken);
		};
	}, [person]);

	// `contact_saved_name` and `contact_marketing_preference` events about this
	// chat, applied live and to the person while it loads
	const personUpdateEvents = [
		usePersonUpdateEvent<ContactSavedName>(
			EVENT_TOPIC_CONTACT_SAVED_NAME,
			waId,
			setPerson,
			applyContactSavedName
		),
		usePersonUpdateEvent<ContactMarketingPreference>(
			EVENT_TOPIC_CONTACT_MARKETING_PREFERENCE,
			waId,
			setPerson,
			applyContactMarketingPreference
		),
	];

	const isLastMessageVisible = () => {
		const element = messagesContainer.current;
		if (!element) return false;
		return (
			element.scrollHeight - element.scrollTop - element.clientHeight <
			SCROLL_LAST_MESSAGE_VISIBILITY_OFFSET
		);
	};

	const canSeeLastMessage = (element: HTMLElement | undefined | null) => {
		if (!element) return false;
		return !(
			element.scrollHeight - element.scrollTop - element.clientHeight >
			SCROLL_LAST_MESSAGE_VISIBILITY_OFFSET
		);
	};

	const displayScrollButton = () => {
		setScrollButtonVisible(true);
	};

	const storeLastMessageId = (latestMessages: ChatMessageList) => {
		// Not a note, which may be deleted, nor an event, which gets another id
		// each time it loads: the latest messages would no longer count as loaded
		const lastMessage = Object.values(latestMessages)
			.filter(
				(message) =>
					!message.note &&
					!message.assignment_event &&
					!message.tagging_event &&
					!message.handover_event
			)
			.pop();
		setLastMessageId(
			lastMessage
				? lastMessage.waba_payload?.id ??
						generateMessageInternalId(lastMessage.id)
				: NO_MESSAGES
		);
	};

	// Replaces the messages shown with the latest ones
	const loadLatestMessages = (
		onLoaded?: (latestMessages: ChatMessageList) => void,
		isCatchUp?: boolean
	) => {
		const previousId = lastMessageIdRef.current;
		const callback = (latestMessages: ChatMessageList) => {
			// Another chat was opened in the meantime
			if (waIdRef.current !== waId) return;

			// One that arrived while these were loading was replaced by them
			const arrivedId = lastMessageIdRef.current;
			if (
				arrivedId !== undefined &&
				arrivedId !== previousId &&
				!(arrivedId in latestMessages)
			) {
				loadLatestMessages(onLoaded, isCatchUp);
				return;
			}

			storeLastMessageId(latestMessages);
			setOutdated(false);
			setScrollButtonVisible(false);
			onLoaded?.(latestMessages);
		};
		listMessages(
			false,
			callback,
			undefined,
			undefined,
			undefined,
			false,
			true,
			isCatchUp
		);
	};

	// Loads what may have been missed, unless the user scrolls up meanwhile
	const catchUp = () =>
		loadLatestMessages((latestMessages) => {
			const lastMessage = getLastObject(latestMessages);
			if (lastMessage) {
				doMarkAsReceived(getMessageTimestamp(lastMessage) ?? -1);
			}
		}, true);

	const handleScrollButtonClick = () => {
		if (isAtBottom) {
			const el = messagesContainer.current;
			el?.scroll({
				top: el.scrollHeight - el.offsetHeight - SCROLL_OFFSET,
				behavior: 'smooth',
			});
		} else {
			loadLatestMessages();
		}

		//setScrollButtonVisible(false);
	};

	const scrollToBottom = (smooth: boolean = false) => {
		const el = messagesContainer.current;
		el?.scroll({
			top: el.scrollHeight - el.offsetHeight - SCROLL_OFFSET,
			...(smooth ? { behavior: 'smooth' as const } : {}),
		});
	};

	const persistScrollStateOnNewMessage = (mutations: MutationRecord[]) => {
		const target = messagesContainer.current;
		if (!target) return;

		// Batches that remove nodes (e.g. replacing all messages when a chat
		// is loaded or a message is jumped to) manage the scroll position
		// explicitly, so they must not trigger the auto scroll
		if (mutations.some((mutation) => mutation.removedNodes.length > 0)) {
			return;
		}

		// The observer fires after new nodes are already inserted, so measuring
		// the distance to the bottom at this point includes the height of the
		// new message itself. Subtract it to know where the user was before the
		// insertion; otherwise messages taller than the visibility offset
		// (media, long texts, templates) would never trigger the auto scroll.
		let addedHeight = 0;
		let addedMessageCount = 0;
		const addedNodes = new Set<Node>();
		mutations.forEach((mutation) => {
			mutation.addedNodes.forEach((node) => {
				if (node instanceof HTMLElement) {
					addedNodes.add(node);
					addedHeight += node.offsetHeight;
					if (node.id?.startsWith('message_')) {
						addedMessageCount++;
					}
				}
			});
		});

		// Locate the last message element and count the messages in the
		// container. Static elements like the trailing spacer are ignored;
		// checking sibling positions directly would be misled by them.
		let lastMessageElement: Element | undefined;
		let totalMessageCount = 0;
		for (const child of target.children) {
			if (child.id?.startsWith('message_')) {
				totalMessageCount++;
				lastMessageElement = child;
			}
		}

		// Only new messages appended at the end may auto scroll; older
		// messages prepended while scrolling up through the history must
		// never move the view
		if (!lastMessageElement || !addedNodes.has(lastMessageElement)) {
			return;
		}

		// The initial population of a chat inserts the whole list into an
		// empty container at once; its scroll position is managed
		// explicitly by finishLoadingMessages, so it must not auto scroll
		if (addedMessageCount >= totalMessageCount) {
			return;
		}

		// The observer runs before the browser paints, so the animation
		// plays from the first frame of a newly appended message
		addedNodes.forEach((node) => {
			if (node instanceof HTMLElement && node.id?.startsWith('message_')) {
				node.classList.add('origin-bottom', 'motion-safe:animate-message-in');
			}
		});

		const wasNearBottom =
			target.scrollHeight -
				addedHeight -
				target.scrollTop -
				target.clientHeight <
			SCROLL_LAST_MESSAGE_VISIBILITY_OFFSET;

		if (wasNearBottom) {
			scrollToBottom(true);
		}
	};

	const persistScrollStateFromBottom = (
		prevScrollHeight: number | undefined,
		prevScrollTop: number | undefined
	) => {
		if (messagesContainer.current) {
			const nextScrollHeight = messagesContainer.current.scrollHeight;
			messagesContainer.current.scrollTop =
				nextScrollHeight - (prevScrollHeight ?? 0) + (prevScrollTop ?? 0);
		}
	};

	const scrollToChild = (msgId: string) => {
		setTimeout(function () {
			const child: HTMLElement | undefined | null =
				messagesContainer.current?.querySelector('#message_' + msgId);
			let _offset = 25;
			if (child) {
				let targetOffsetTop = child.offsetTop - _offset;
				if (targetOffsetTop < SCROLL_OFFSET) targetOffsetTop = SCROLL_OFFSET;
				messagesContainer.current?.scroll({
					top: targetOffsetTop,
					behavior: 'smooth',
				});

				// Dims its bubble for a moment (see ChatMessage)
				child.setAttribute('data-blink', '');

				setTimeout(function () {
					if (child) {
						child.removeAttribute('data-blink');
					}
				}, 1000);
			}
		}, 100);
	};

	const goToMessageId = (
		msgId: string | undefined | null,
		timestamp: number
	) => {
		if (messagesContainer.current) {
			if (msgId) {
				// Messages are keyed by their WhatsApp id, but contexts and
				// search results refer to messages by their getchat id
				const isLoaded =
					msgId in messages ||
					Object.values(messages).some((message) => message.id === msgId);

				if (isLoaded) {
					console.log('This message is already loaded.');
					scrollToChild(msgId);
				} else {
					console.log('This message will be loaded.');

					// TODO: Cancel other messages requests first

					// Load messages since clicked results
					setLoadingMoreMessages(true);
					const callback = () => {
						scrollToChild(msgId);
					};
					listMessages(
						false,
						callback,
						undefined,
						undefined,
						timestamp - 1, // That calculation fixes loading message
						true,
						true
					);
				}
			}
		}
	};

	useEffect(() => {
		const onGoToMessageId = function (msg: string, data: Message) {
			const msgId = data.id;
			const timestamp = getMessageTimestamp(data);

			goToMessageId(msgId, timestamp ?? -1);
		};

		// Subscribe for scrolling to message event
		const token = PubSub.subscribe(EVENT_TOPIC_GO_TO_MSG_ID, onGoToMessageId);

		return () => {
			// Unsubscribe
			PubSub.unsubscribe(token);
		};
	}, [messages, isAtBottom]);

	const handleChosenFiles = () => {
		if (selectedFiles && getObjLength(selectedFiles) > 0) {
			const preparedFiles = prepareSelectedFiles(selectedFiles);

			setPreviewSendMediaData(preparedFiles);
			setPreviewSendMediaVisible(true);
		}
	};

	// WhatsApp delivers nothing to a contact the business blocked
	const isContactBlocked = Boolean(person?.blocked) && !chat?.is_group;

	// For the contact the action was taken on: the agent may have opened
	// another chat before WhatsApp answered
	const setContactBlocked = (contactWaId: string, blocked: boolean) => {
		setPerson((prevState) =>
			prevState?.wa_id === contactWaId ? { ...prevState, blocked } : prevState
		);
		// The chat list's copy: a blocked contact's chat does not wait
		dispatch(setChatBlocked({ waId: contactWaId, blocked }));
	};

	// What was open to send from closes when the inbox becomes read-only, or
	// the contact is blocked
	const isSendingDisabled = isTenantReadOnly || isContactBlocked;

	useEffect(() => {
		if (!selectedFiles) return;
		// Files also arrive dropped on the chat in the sidebar, which no check
		// guards: nothing is sent to a read-only inbox or a blocked contact, nor
		// to the customer while a note is written
		if (isSendingDisabled || isNoteMode) {
			setSelectedFiles(undefined);
			return;
		}
		handleChosenFiles();
	}, [selectedFiles]);

	const [optionsChatMessage, setOptionsChatMessage] = useState<Message>();
	const [menuAnchorEl, setMenuAnchorEl] = useState<HTMLElement>();
	const [quickReactionAnchorEl, setQuickReactionAnchorEl] =
		useState<HTMLElement>();
	const [reactionsEmojiPickerAnchorEl, setReactionsEmojiPickerAnchorEl] =
		useState<HTMLElement>();
	const [reactionDetailsAnchorEl, setReactionDetailsAnchorEl] =
		useState<HTMLElement>();

	useEffect(() => {
		if (!isSendingDisabled) return;
		dispatch(
			setState({
				isTemplatesVisible: false,
				isSavedResponsesVisible: false,
				isInteractiveMessagesVisible: false,
			})
		);
		setSendTemplateDialogVisible(false);
		setSendInteractiveDialogVisible(false);
		setQuickReactionAnchorEl(undefined);
		setReactionsEmojiPickerAnchorEl(undefined);
		setDirectSendMode(false);
		setDirectSendDialogVisible(false);
		// Files may have been chosen before the contact loaded as blocked
		setPreviewSendMediaVisible(false);
		setPreviewSendMediaData(undefined);
		setSelectedFiles(undefined);
	}, [isSendingDisabled]);

	// A reply from the customer reopens the window: back to regular messages
	useEffect(() => {
		if (!isExpired) {
			setDirectSendMode(false);
			setDirectSendDialogVisible(false);
		}
	}, [isExpired]);

	const startDirectSend = () => {
		dispatch(setState({ isTemplatesVisible: false }));
		if (isDirectSendAcknowledged()) {
			setDirectSendMode(true);
		} else {
			// The guidelines come first, once per device
			setDirectSendDialogVisible(true);
		}
	};

	const confirmDirectSend = () => {
		storeDirectSendAcknowledged();
		setDirectSendDialogVisible(false);
		if (isExpired) {
			setDirectSendMode(true);
		}
	};

	const stopDirectSend = () => {
		setDirectSendMode(false);
		dispatch(setState({ isInteractiveMessagesVisible: false }));
	};

	const displayOptionsMenu = (
		event: React.MouseEvent<Element | MouseEvent>,
		chatMessage: Message
	) => {
		// We need to use parent because menu view gets hidden
		setMenuAnchorEl(event.currentTarget as HTMLElement);
		setOptionsChatMessage(chatMessage);
	};

	const displayQuickReactions = (
		event: React.MouseEvent<Element | MouseEvent>,
		chatMessage: Message
	) => {
		setQuickReactionAnchorEl(event.currentTarget as HTMLElement);
		setOptionsChatMessage(chatMessage);
	};

	const displayReactionDetails = (
		event: React.MouseEvent<Element | MouseEvent>,
		chatMessage: Message
	) => {
		setReactionDetailsAnchorEl(event.currentTarget as HTMLElement);
		setOptionsChatMessage(chatMessage);
	};

	const retrieveChat = async () => {
		if (!waId) return;
		const draftEvents = collectChatDraftEvents();
		try {
			const data = await fetchChat(waId);
			// Another chat was opened in the meantime
			if (waIdRef.current !== waId) return;
			setChat(draftEvents.applyTo(data));
			dispatch(setCurrentChatTags(data.tags));
		} catch (error) {
			console.error(error);
		} finally {
			draftEvents.stop();
		}
	};

	const doRetrievePerson = async (loadMessages: boolean) => {
		// The response reflects every event received until now
		personUpdateEvents.forEach((events) => events.resetPending());
		try {
			const data = await retrievePerson(
				waId ?? '',
				abortControllerRef.current?.signal
			);
			setPerson(
				personUpdateEvents.reduce(
					(prepared, events) => events.applyPending(prepared),
					data
				)
			);
			setExpired(isPersonExpired(data));

			// PersonView information is loaded, now load messages
			if (loadMessages) {
				listMessages(true, function (preparedMessages: ChatMessageList) {
					// Another chat was opened in the meantime
					if (waIdRef.current !== waId) return;
					storeLastMessageId(preparedMessages);

					// Scroll to message if goToMessageId is defined
					const goToMessage = location.state?.goToMessage as
						| Message
						| undefined;
					if (goToMessage !== undefined) {
						goToMessageId(
							goToMessage.id,
							getMessageTimestamp(goToMessage) ?? -1
						);
					}
				});
			}
		} catch (error: any | AxiosError) {
			if (error.response?.status === 404) {
				if (location.state?.person) {
					createPersonAndStartChat(
						location.state.person.name,
						location.state.person.initials
					);
				} else {
					// To prevent missing data on refresh
					//closeChat();

					createPersonAndStartChat(addPlus(waId) ?? '', waId?.[0]);
				}
			} else {
				window.displayError(error);
			}
		}
	};

	let verifyPhoneNumberCancelTokenSourceRef = useRef<CancelTokenSource>();

	const createPersonAndStartChat = (name: string, initials?: string) => {
		const preparedPerson: Person = {
			waba_payload: {
				profile: {
					name: name,
				},
				wa_id: waId ?? '',
			},
			initials: initials ?? '',
			wa_id: waId ?? '',
			last_message_timestamp: -1,
			resolved: false,
			blocked: false,
		};

		setPerson(preparedPerson);

		setExpired(true);
		setLoaded(true);
		setLoadingMoreMessages(false);
		setAtBottom(true);
		// New chat without a stored contact: listMessages is never called,
		// so dismiss the loading skeleton here
		setInitialMessagesRendered(true);
	};

	const listMessages = async (
		isInitial: boolean,
		callback?: (preparedMessages: ChatMessageList) => void,
		beforeTime?: number,
		offset?: number,
		sinceTime?: number,
		isInitialWithSinceTime?: boolean,
		replaceAll?: boolean,
		isCatchUp?: boolean
	) => {
		console.log('Loading messages...');

		if (replaceAll) {
			setHasOlderMessagesToLoad(true);
		} else {
			// If loading older messages
			if (beforeTime && getObjLength(messages) > 0) {
				// If there are messages more than MESSAGES_PER_PAGE with same timestamp
				if (isTimestampsSame()) beforeTime -= 1;
			}

			// If loading newer messages
			if (sinceTime && getObjLength(messages) >= MESSAGES_PER_PAGE) {
				// If there are messages more than MESSAGES_PER_PAGE with same timestamp
				if (isTimestampsSame(true)) sinceTime += 1;
			}
		}

		try {
			const data = await fetchMessages(
				{
					wa_id: waId ?? '',
					limit: MESSAGES_PER_PAGE,
					offset: offset ?? 0,
					before_time: beforeTime,
					since_time: sinceTime,
				},
				abortControllerRef.current?.signal
			);

			if (sinceTime && isInitialWithSinceTime === true) {
				if (data.next) {
					/*count > limit*/
					setAtBottom(false);
					await listMessages(
						false,
						callback,
						beforeTime,
						data.count - MESSAGES_PER_PAGE,
						sinceTime,
						false,
						replaceAll
					);
					return false;
				}
			}

			const preparedMessages = prepareMessageList(data.results);
			const preparedReactions = prepareReactions(preparedMessages);

			const lastMessage = getFirstObject(preparedMessages) as Message;

			// Pagination filters for events
			let beforeTimeForEvents = beforeTime;
			let sinceTimeForEvents = sinceTime;

			// A page of newer messages that has even newer ones after it ends at
			// its last message. The latest page has no end: notes and events
			// may follow the last message
			const isLatestPage = !beforeTime && !offset;
			if (isInitial) {
				beforeTimeForEvents = undefined;
			} else if (!beforeTime && !isLatestPage) {
				beforeTimeForEvents = getMessageTimestamp(lastMessage);
			}

			if (!sinceTime) {
				const firstMessage = getLastObject(preparedMessages) as Message;
				sinceTimeForEvents = getMessageTimestamp(firstMessage);
			}

			// Events depend only on the message time window
			// (beforeTimeForEvents/sinceTimeForEvents), not on each other, so
			// fetch them concurrently. Assignment and tagging history depends on
			// user choice; Meta Business Agent handovers are always shown
			const displayHistory = getDisplayAssignmentAndTaggingHistory();
			// A chat the agent never took part in has no handovers (its
			// controller is null), and gets none while the agent is off or
			// not set up. The chat loads separately from the messages, so
			// until it has, ask
			const loadedChat = chatRef.current;
			const hasNoHandovers =
				!mayMBAAnswerRef.current &&
				loadedChat !== undefined &&
				loadedChat.wa_id === waId &&
				!loadedChat.thread_controller;
			const [assignmentEvents, taggingEvents, handoverEvents, notes] =
				await Promise.all([
					displayHistory
						? listChatAssignmentEvents(beforeTimeForEvents, sinceTimeForEvents)
						: {},
					displayHistory
						? listChatTaggingEvents(beforeTimeForEvents, sinceTimeForEvents)
						: {},
					hasNoHandovers
						? {}
						: listChatHandoverEvents(beforeTimeForEvents, sinceTimeForEvents),
					// Internal notes are always shown
					listChatNotes(beforeTimeForEvents, sinceTimeForEvents),
				]);

			if (isCatchUp && !canSeeLastMessage(messagesContainer.current)) {
				// Scrolled up meanwhile: it loads on scrolling down again
				if (waIdRef.current === waId) setOutdated(true);
				setLoadingMoreMessages(false);
				return;
			}

			await finishLoadingMessages(
				{
					// Newest first from the API. Sorting keeps the order of those of
					// the same second, so it has to be the right one already
					...Object.fromEntries(Object.entries(preparedMessages).reverse()),
					...assignmentEvents,
					...taggingEvents,
					...handoverEvents,
					...notes,
				},
				preparedReactions,
				isInitial,
				callback,
				replaceAll,
				beforeTime,
				sinceTime
			);
		} catch (error: any | AxiosError) {
			setLoadingMoreMessages(false);

			if (axios.isCancel(error)) return;

			// The latest messages
			if (replaceAll && !sinceTime) {
				setOutdated(true);
				displayScrollButton();
			}
			if (isInitial || (replaceAll && !sinceTime)) {
				window.displayCustomError('Failed to load messages!');
			}
		}
	};

	// Flow: listMessages -> (assignment, tagging and handover events in parallel) -> finishLoadingMessages
	const finishLoadingMessages = async (
		preparedMessages: ChatMessageList,
		preparedReactions: ReactionList,
		isInitial: boolean,
		callback?: (messages: ChatMessageList) => void,
		replaceAll?: boolean,
		beforeTime?: number,
		sinceTime?: number
	) => {
		// Sort prepared messages
		preparedMessages = sortMessagesAsc(preparedMessages);

		if (getObjLength(preparedMessages) > 0) {
			// To persist scroll position, we store current scroll information
			const prevScrollTop = messagesContainer.current?.scrollTop;
			const prevScrollHeight = messagesContainer.current?.scrollHeight;

			flushSync(() => {
				setMessages((prevState) => {
					let nextState;
					if (replaceAll) {
						nextState = preparedMessages;
					} else {
						// One may have been sent, or retried, while these were loading
						const otherMessages = withoutQueuedVersions(
							prevState,
							preparedMessages
						);
						if (sinceTime) {
							nextState = { ...otherMessages, ...preparedMessages };
						} else {
							nextState = { ...preparedMessages, ...otherMessages };
						}
					}

					// Sort final object
					return sortMessagesAsc(nextState);
				});

				// Reactions
				setReactions((prevState) => {
					if (replaceAll) {
						return preparedReactions;
					} else {
						return mergeReactionLists(prevState, preparedReactions);
					}
				});

				// In the same commit as the messages, so the loading skeleton
				// starts cross-fading the moment they render
				setInitialMessagesRendered(true);
			});

			if (!sinceTime || replaceAll) {
				if (isInitial || replaceAll) {
					// Land at the bottom (with the small offset). This must be
					// an absolute position: computing it relative to the
					// previous scroll state would subtract the offset again on
					// every loading pass and make the view drift upwards
					scrollToBottom();
				} else {
					// Older messages prepended: preserve the current position
					persistScrollStateFromBottom(prevScrollHeight, prevScrollTop);
				}
			} else if (sinceTime) {
				if (messagesContainer.current) {
					messagesContainer.current.scrollTop = prevScrollTop ?? 0;
				}
			}
		} else {
			if (beforeTime) {
				console.log('No more items to load.');
				setHasOlderMessagesToLoad(false);
			}

			// Chat has no messages: nothing renders, dismiss the skeleton
			setInitialMessagesRendered(true);
		}

		setLoaded(true);
		setLoadingMoreMessages(false);

		if (isInitial) {
			// TODO: Check unread messages first and then decide to do it or not
			// beforeTime is not passed only for initial request
			// Mark messages as received
			const lastMessage = getLastObject(preparedMessages);
			const lastMessageTimestamp = getMessageTimestamp(lastMessage);
			doMarkAsReceived(lastMessageTimestamp ?? -1);

			// Auto focus
			PubSub.publish(EVENT_TOPIC_FOCUS_MESSAGE_INPUT);

			// Workaround to fix pagination with too many reactions in response
			// Check number of non-reaction messages loaded initially
			// if less than MESSAGES_PER_PAGE - 10
			// then load more messages
			if (
				Object.entries(preparedMessages).filter(
					(item) => item[1].waba_payload?.type !== MessageType.reaction
				).length <
				MESSAGES_PER_PAGE - 10
			) {
				setLoadingMoreMessages(true);
				await listMessages(
					false,
					undefined,
					getMessageTimestamp(getFirstObject(preparedMessages) as Message)
				);
			}
		}

		// Promise
		if (callback) {
			setTimeout(function () {
				callback(preparedMessages);
			}, 50);
		}
	};

	const listChatAssignmentEvents = async (
		beforeTimeForEvents?: number,
		sinceTimeForEvents?: number
	): Promise<ChatMessageList> => {
		try {
			const data = await fetchChatAssignmentEvents(
				{
					wa_id: waId ?? '',
					before_time: beforeTimeForEvents,
					since_time: sinceTimeForEvents,
				},
				abortControllerRef.current?.signal
			);

			const chatAssignmentEvents: ChatMessageList = {};
			data.results.forEach((assignmentEvent: any) => {
				const prepared = fromAssignmentEvent(assignmentEvent);
				chatAssignmentEvents[prepared.id] = prepared;
			});

			return chatAssignmentEvents;
		} catch (error: any | AxiosError) {
			// On cancel (chat switch) re-throw so listMessages aborts the whole
			// load instead of committing stale data. On real errors, degrade
			// gracefully: return no events so messages still render.
			if (axios.isCancel(error)) throw error;
			console.error(error);
			return {};
		}
	};

	const listChatTaggingEvents = async (
		beforeTimeForEvents?: number,
		sinceTimeForEvents?: number
	): Promise<ChatMessageList> => {
		try {
			const data = await fetchChatTaggingEvents(
				{
					wa_id: waId ?? '',
					before_time: beforeTimeForEvents,
					since_time: sinceTimeForEvents,
				},
				abortControllerRef.current?.signal
			);

			const eventMessages: ChatMessageList = {};
			data.results.forEach((taggingEvent: any) => {
				const prepared = fromTaggingEvent(taggingEvent);
				eventMessages[prepared.id] = prepared;
			});

			return eventMessages;
		} catch (error: any | AxiosError) {
			// On cancel (chat switch) re-throw so listMessages aborts the whole
			// load instead of committing stale data. On real errors, degrade
			// gracefully: return no events so messages still render.
			if (axios.isCancel(error)) throw error;
			console.error(error);
			return {};
		}
	};

	const listChatHandoverEvents = async (
		beforeTimeForEvents?: number,
		sinceTimeForEvents?: number
	): Promise<ChatMessageList> => {
		try {
			const data = await fetchChatHandoverEvents(
				{
					wa_id: waId ?? '',
					before_time: beforeTimeForEvents,
					since_time: sinceTimeForEvents,
				},
				abortControllerRef.current?.signal
			);

			const eventMessages: ChatMessageList = {};
			data.results.forEach((handoverEvent) => {
				const prepared = fromHandoverEvent(handoverEvent);
				eventMessages[prepared.id] = prepared;
			});

			return eventMessages;
		} catch (error: any | AxiosError) {
			// Same as the other event lists: abort on chat switch, otherwise
			// render the messages without these events
			if (axios.isCancel(error)) throw error;
			console.error(error);
			return {};
		}
	};

	const listChatNotes = async (
		beforeTimeForEvents?: number,
		sinceTimeForEvents?: number
	): Promise<ChatMessageList> => {
		try {
			const notes = await fetchAllChatNotes(
				waId ?? '',
				{
					before_time: beforeTimeForEvents,
					since_time: sinceTimeForEvents,
					limit: NOTES_PER_PAGE,
				},
				abortControllerRef.current?.signal
			);
			return fromChatNotes(notes);
		} catch (error: any | AxiosError) {
			// Same as the event lists: abort on chat switch, otherwise render
			// the messages without the notes
			if (axios.isCancel(error)) throw error;
			console.error(error);
			return {};
		}
	};

	// Hands the chat back to Meta Business Agent: now, or on the customer's
	// next message when the chat is idle. Errors never log the user out: the
	// endpoint answers 409 or 502, not 401.
	const handBackToAgent = async () => {
		if (!waId) return;
		try {
			const data = await handoverChat(waId);
			setChat((prevState) =>
				prevState
					? { ...prevState, thread_controller: data.thread_controller }
					: prevState
			);
		} catch (error: any | AxiosError) {
			console.error(error, getHandBackFailureReason(error));
			// The chat stays with the team; the user can try again
			const failureMessages: Record<HandBackFailure, string> = {
				unsent_messages: t(
					'Wait until your last message is sent, then try again.'
				),
				refused: t(
					'The AI agent could not take the chat back. It stays with the team.'
				),
				failed: t('The chat could not be handed back to the AI agent.'),
			};
			window.displayCustomError(failureMessages[getHandBackFailure(error)]);
		}
	};

	// Into the composer, with its variables filled in from this chat. The agent
	// reads it and sends it.
	const insertSavedResponse = (savedResponse: SavedResponse) => {
		const text = fillVariables(
			savedResponse.text,
			getVariableValues({
				// Only the chat tells whether this is a group
				person: chat ? person : undefined,
				isGroup: Boolean(chat?.is_group),
				agent: currentUser,
				tenant: currentTenant,
			})
		);
		PubSub.publish(EVENT_TOPIC_INSERT_INTO_COMPOSER, { waId, text });
	};

	const sendReaction = async (messageId: string, emoji: string | null) => {
		if (!emoji) return;

		const requestBody: CreateMessageRequest = {
			wa_id: waId,
			type: MessageType.reaction,
			reaction: {
				message_id: messageId,
				emoji: emoji,
			},
		};

		try {
			await createMessage(requestBody);
		} catch (error: any | AxiosError) {
			if (error.response) {
				const status = error.response.status;
				if (status === 453) {
					setExpired(true);
				}

				handleIfUnauthorized(error);
			}
		}
	};

	const sendTemplateMessage = async (
		willQueue: boolean,
		templateMessage?: Template,
		customPayload?: object,
		successCallback?: () => void,
		completeCallback?: () => void
	) => {
		let requestBody: any = {};

		if (customPayload) {
			requestBody = customPayload;
		} else if (templateMessage) {
			requestBody = generateTemplateMessagePayload(templateMessage);
			requestBody.wa_id = waId;
		}

		if (willQueue) {
			if (!isLoaded) {
				console.warn('Cancelled sending.');
				return;
			}

			queueMessage(requestBody, successCallback, undefined, completeCallback);

			return;
		}

		try {
			const response = await createMessage(requestBody);
			// Message is stored and will be sent later
			if (response.status === 202) {
				displayMessageInChatManually(requestBody, response.data.id);
			}
			successCallback?.();

			// Hide dialog by this event
			PubSub.publish(EVENT_TOPIC_SENT_TEMPLATE_MESSAGE, requestBody);
		} catch (error: any | AxiosError) {
			// The dialog shows why it was refused, so no toast repeats it. A
			// retry has no dialog
			handleSendError(error, requestBody, isSendTemplateDialogVisible);
			if (isRetryable(error)) {
				// Kept for a retry: close the dialog, or the user sends it twice
				PubSub.publish(EVENT_TOPIC_SENT_TEMPLATE_MESSAGE, requestBody);
			} else {
				PubSub.publish(
					EVENT_TOPIC_SEND_TEMPLATE_MESSAGE_ERROR,
					getTemplateSendErrors(error, (key) => t(key))
				);
			}
		} finally {
			completeCallback?.();
		}
	};

	const sendInteractiveMessage = async (
		willQueue: boolean,
		interactiveMessage?: object,
		customPayload?: object,
		successCallback?: () => void,
		completeCallback?: () => void
	) => {
		let requestBody: object;

		if (customPayload) {
			requestBody = customPayload;
		} else {
			requestBody = {
				wa_id: waId,
				type: MessageType.interactive,
				interactive: interactiveMessage,
				...(isDirectSendMode ? { category: 'utility' } : {}),
			};
		}

		if (willQueue) {
			if (!isLoaded) {
				console.warn('Cancelled sending.');
				return;
			}

			queueMessage(requestBody, successCallback, undefined, completeCallback);

			return;
		}

		try {
			const response = await createMessage(requestBody);
			// Message is stored and will be sent later
			if (response.status === 202) {
				displayMessageInChatManually(requestBody, response.data.id);
			}

			successCallback?.();
		} catch (error: any | AxiosError) {
			handleSendError(error, requestBody);
		} finally {
			completeCallback?.();
		}
	};

	const uploadMedia = async (
		chosenFile: ChosenFileClass,
		payload: any,
		formData: any,
		completeCallback: () => void
	) => {
		// To display a progress
		dispatch(setState({ isUploadingMedia: true }));

		try {
			const data = await createMedia(formData);
			// Convert parameters to a ChosenFile object
			await sendFile(
				payload?.wa_id,
				data.file,
				chosenFile,
				undefined,
				function () {
					completeCallback();
					dispatch(setState({ isUploadingMedia: false }));
				},
				payload?.pending_message_unique_id
			);
		} catch (error: any | AxiosError) {
			console.error(error);
			if (error?.response?.status === 413) {
				window.displayCustomError('The media file is too big to upload!');
			} else {
				window.displayError(error);
			}
			if (isRetryable(error)) handleFailedMessage(payload);

			completeCallback();
			dispatch(setState({ isUploadingMedia: false }));
		}
	};

	const sendFile = async (
		receiverWaId: string | undefined,
		fileURL: string | undefined,
		chosenFile: ChosenFileClass | undefined,
		customPayload: object | undefined,
		completeCallback?: () => void,
		pendingMessageId?: string
	) => {
		let requestBody: object = {};

		if (customPayload) {
			requestBody = customPayload;
		} else if (chosenFile) {
			requestBody = prepareSendFilePayload(chosenFile, fileURL);
			requestBody = {
				...requestBody,
				wa_id: receiverWaId,
				recipient_type: 'individual',
				to: receiverWaId,
				pending_message_unique_id: pendingMessageId,
			};
		}

		try {
			const response = await createMessage(requestBody);
			// Message is stored and will be sent later
			if (response.status === 202) {
				displayMessageInChatManually(requestBody, response.data.id);
			}

			// Send next request (or resend callback)
			completeCallback?.();
		} catch (error: any | AxiosError) {
			handleSendError(error, requestBody);

			// Send next when it fails, a retry can be considered
			completeCallback?.();
		}
	};

	const retryMessage = (message: Message) => {
		const resendPayload = generateResendPayload(message);
		if (!resendPayload) return;

		const resend = () => resendMessage(message.id, resendPayload);

		// Templates don't take the chat over from the agent, nor do utility
		// messages, whatever mode the composer is in now
		if (resendPayload.type === MessageType.template) {
			resend();
			return;
		}
		withTakeOverConfirmation(resend, {
			isUtility: resendPayload.category === 'utility',
		});
	};

	const clearInput = () => {
		setInput('');
	};

	// Returns false when nothing was queued
	const sendHandledChosenFiles = (preparedFiles: ChosenFileList) => {
		if (!isLoaded || !preparedFiles) return false;

		// Prepare and queue uploading and sending processes
		Object.entries(preparedFiles).forEach((curFile) => {
			const curChosenFile = curFile[1];
			const file = curChosenFile.file;

			const formData = new FormData();
			formData.append('file_encoded', file);

			const requestBody = {
				wa_id: waId,
			};

			queueMessage(
				requestBody,
				undefined,
				undefined,
				undefined,
				formData,
				curChosenFile
			);
		});
		return true;
	};

	// What the composer sends: text, contacts, locations and media
	const sendMessageFromComposer: typeof sendMessage = async (
		willQueue,
		e,
		customPayload,
		successCallback,
		completeCallback
	) => {
		// Sending the chat's draft discards it, once the server took the message
		const sentDraft = e ? getSentDraft() : undefined;
		const send = async () => {
			const result = await sendMessage(
				willQueue,
				e,
				customPayload,
				() => {
					sentDraft?.onSuccess();
					successCallback?.();
				},
				(willBeRetried) => {
					sentDraft?.onComplete(willBeRetried);
					completeCallback?.(willBeRetried);
				}
			);
			// Until the chat has loaded nothing is sent
			if (isLoaded && result !== false) sentDraft?.onQueued();
			return result;
		};
		if (!isTakeOverConfirmationNeeded) return send();
		// Refused there: nothing to confirm
		if (e && findVariables(translateHTMLInputToText(input)).length > 0) {
			return send();
		}
		e?.preventDefault();
		// An empty composer sends nothing: nothing to confirm
		if (e && translateHTMLInputToText(input).trim() === '') return false;
		withTakeOverConfirmation(send);
		return false;
	};

	// The members who may be mentioned in this chat's notes
	const mentionableUsers = useMemo(
		() => getMentionableUsers(users, chat, currentUser?.id),
		[users, chat, currentUser?.id]
	);

	// In note mode the composer writes an internal note: the team sees it,
	// the customer never does, and it never takes the chat over
	const sendNoteFromComposer: typeof sendMessage = async (_willQueue, e) => {
		e?.preventDefault();
		const text = decode(translateHTMLInputToText(input)).trim();
		if (!waId || text === '') return false;
		// Enter pressed again before the note is saved
		if (savingNoteWaIdsRef.current.has(waId)) return false;
		if (text.length > NOTE_TEXT_MAX_LENGTH) {
			window.displayCustomError(
				t('A note can be at most %s characters long.', NOTE_TEXT_MAX_LENGTH)
			);
			return false;
		}
		savingNoteWaIdsRef.current.add(waId);
		try {
			const note = await createChatNote(waId, {
				text,
				mentioned_user_ids: extractMentionedUserIds(text, mentionableUsers),
			}).finally(() => savingNoteWaIdsRef.current.delete(waId));
			// Another chat was opened in the meantime: the note loads with its
			// own chat
			if (waIdRef.current !== waId) return false;
			// Unless something else was typed meanwhile
			const composer = composerRef.current;
			if (composer.isNoteMode && composer.input === input) setInput('');
			if (isAtBottomRef.current) {
				const prepared = fromChatNote(note);
				flushSync(() => {
					setMessages((prevState) =>
						sortMessagesAsc({ ...prevState, [prepared.id]: prepared })
					);
				});
				scrollToBottom(true);
			} else {
				// After older history it would hide that messages in between
				// are not loaded
				await loadLatestMessages();
			}
		} catch (error: any | AxiosError) {
			if (axios.isAxiosError(error) && error.response?.status === 401) {
				handleIfUnauthorized(error);
				return false;
			}
			window.displayCustomError(
				getNoteRequestError(error) ?? t('The note could not be saved.')
			);
		}
		return false;
	};

	// The media preview and the voice recorder close once they hand the files
	// over, so a cancelled take-over reopens the preview with the files and
	// their captions instead of dropping them
	const sendHandledChosenFilesFromComposer = (preparedFiles: ChosenFileList) =>
		withTakeOverConfirmation(() => sendHandledChosenFiles(preparedFiles), {
			onCancel: () => {
				setPreviewSendMediaData(preparedFiles);
				setPreviewSendMediaVisible(true);
			},
		});

	const handleDrop = (event: React.DragEvent<HTMLElement>) => {
		if (waId && !isSendingDisabled) {
			setSelectedFiles(getDroppedFiles(event));
		} else {
			event.preventDefault();
		}
	};

	const doMarkAsReceived = async (timestamp: number) => {
		// It sends the customer a read receipt, so not while nobody is looking:
		// it is marked once somebody is back
		if (!isWatched()) {
			unwatchedTimestampRef.current = timestamp;
			return;
		}
		unwatchedTimestampRef.current = undefined;

		try {
			await markAsReceived(
				{
					customer_wa_id: waId ?? '',
					timestamp,
				},
				abortControllerRef.current?.signal
			);
			PubSub.publish(EVENT_TOPIC_MARKED_AS_RECEIVED, waId);
			setCurrentNewMessages(0);
		} catch (error: any | AxiosError) {
			console.error(error);
		}
	};

	const closeChat = () => {
		navigate(`/main${location.search}`);
	};

	const processCommand = (text: string) => {
		console.log('Command: ' + text);

		const commandArray = text.split(' ').filter((e) => e);

		const handleTemplateCommand = () => {
			const templateName = commandArray[1] ?? '';
			if (templateName) {
				console.log('Send template: ' + templateName);

				const template = findTemplate(templates, templateName);

				if (template) {
					setChosenTemplate(template);
					setSendTemplateDialogVisible(true);
				} else {
					window.displayCustomError('Template not found!');
				}
			}
		};

		const handleSavedResponseCommand = () => {
			const savedResponseId = commandArray[1]
				? parseInt(commandArray[1])
				: null;
			if (savedResponseId && savedResponseId > 0) {
				const savedResponse = Object.values(savedResponses).filter(
					(curSavedResponse) => curSavedResponse.id === savedResponseId
				)[0];

				if (savedResponse) {
					insertSavedResponse(savedResponse);
				} else {
					window.displayCustomError('Quick reply not found!');
				}
			}
		};

		const handleAssignCommand = () => {
			const assignedUsername = commandArray[1] ?? '';
			if (assignedUsername) {
				console.log('Assign to: ' + assignedUsername);

				const assignedUserId = Object.values(users).filter(
					(curUser) => curUser.username === assignedUsername
				)[0]?.id;

				if (assignedUserId) {
					partialUpdateChatAssignment(waId, assignedUserId);
				} else {
					window.displayCustomError('User not found!');
				}
			}
		};

		const handleSearchCommand = () => {
			const searchKeyword = commandArray
				.filter((item, index) => index !== 0)
				.join(' ');

			if (searchKeyword.trim().length > 0) {
				props.searchMessagesByKeyword(searchKeyword);
			} else {
				window.displayCustomError('You need to enter a keyword!');
			}
		};

		if (commandArray.length > 0) {
			switch (commandArray[0]) {
				case COMMAND_TEMPLATE:
				case COMMAND_TEMPLATE_ALIAS: {
					handleTemplateCommand();
					break;
				}
				case COMMAND_SAVED_RESPONSE:
				case COMMAND_SAVED_RESPONSE_ALIAS:
				case COMMAND_SAVED_RESPONSE_LEGACY:
				case COMMAND_SAVED_RESPONSE_LEGACY_ALIAS: {
					handleSavedResponseCommand();
					break;
				}
				case COMMAND_ASSIGN:
				case COMMAND_ASSIGN_ALIAS: {
					handleAssignCommand();
					break;
				}
				case COMMAND_SEARCH:
				case COMMAND_SEARCH_ALIAS: {
					handleSearchCommand();
					break;
				}
				default:
					window.displayCustomError('Command not recognized!');
					break;
			}
		}
	};

	// A group that is being created, suspended or deleted takes no messages
	const whatsAppGroupNotice =
		chat?.is_group && !canSendToWhatsAppGroup(chat.whatsapp_group)
			? getWhatsAppGroupComposerNotice(chat.whatsapp_group?.status, t)
			: undefined;

	const isReplyBlocked =
		isTenantReadOnly || isContactBlocked || Boolean(whatsAppGroupNotice);
	useEffect(() => {
		setNoteOnly(isReplyBlocked);
	}, [isReplyBlocked]);

	let draftBlockedReason: string | undefined;
	if (isNoteMode) {
		draftBlockedReason = t('Leave the note to use this draft.');
	} else if (isExpired && !isDirectSendMode) {
		draftBlockedReason = t(
			'The 24-hour window is closed, so this draft cannot be sent.'
		);
	}

	const { contactProvidersData, setMessageWithStatuses } = props;
	// These read the chat's latest state, which the list below is not redrawn for
	const messageActionsRef = useRef({ goToMessageId, retryMessage });
	messageActionsRef.current = { goToMessageId, retryMessage };

	// Redrawing every message is slow: only when one of these changes, and not
	// on each keystroke in the composer
	const messageList = useMemo(() => {
		let lastPrintedDate: moment.Moment | undefined;
		let lastSenderWaId: string | undefined;

		return Object.entries(messages).map((message, index) => {
			// Ignoring reaction messages
			if (message[1].waba_payload?.type === MessageType.reaction) return;

			// Message date is created here and passed to ChatMessage for a better performance
			const curMsgDate = moment.unix(getMessageTimestamp(message[1]) ?? -1);

			if (index === 0) {
				lastPrintedDate = undefined;
				lastSenderWaId = undefined;
			}

			let willDisplayDate = false;
			if (lastPrintedDate === undefined) {
				willDisplayDate = true;
				lastPrintedDate = moment.unix(getMessageTimestamp(message[1]) ?? -1);
			} else {
				if (!curMsgDate.isSame(lastPrintedDate, 'day')) {
					willDisplayDate = true;
				}

				lastPrintedDate = curMsgDate;
			}

			let willDisplaySender = false;
			const curSenderWaId = getUniqueSender(message[1]);
			if (lastSenderWaId === undefined) {
				willDisplaySender = true;
				lastSenderWaId = getUniqueSender(message[1]);
			} else {
				if (lastSenderWaId !== curSenderWaId) {
					willDisplaySender = true;
				}

				lastSenderWaId = getUniqueSender(message[1]);
			}

			return (
				<ErrorBoundary key={message[0]}>
					<ChatMessage
						data={message[1]}
						reactionsHistory={reactions[message[0]] ?? []}
						templateData={findTemplate(
							templates,
							message[1]?.waba_payload?.template?.name,
							message[1]?.waba_payload?.template?.language
						)}
						displaySender={willDisplaySender}
						displayDate={willDisplayDate}
						isExpired={isExpired}
						goToMessageId={(msgId, timestamp) =>
							messageActionsRef.current.goToMessageId(msgId, timestamp)
						}
						// A read-only inbox, or a blocked contact's chat, offers
						// nothing that sends
						retryMessage={
							isSendingDisabled || message[1].id in resentMessages
								? undefined
								: (failedMessage) =>
										messageActionsRef.current.retryMessage(failedMessage)
						}
						onOptionsClick={displayOptionsMenu}
						onQuickReactionsClick={
							isSendingDisabled ? undefined : displayQuickReactions
						}
						onReactionDetailsClick={displayReactionDetails}
						contactProvidersData={contactProvidersData}
						setMessageWithStatuses={setMessageWithStatuses}
						isActionsEnabled={true}
						isLastBeforeHandover={lastMessageIdsBeforeHandover.has(message[0])}
						mentionableUsers={mentionableUsers}
					/>
				</ErrorBoundary>
			);
		});
	}, [
		messages,
		reactions,
		templates,
		isExpired,
		isSendingDisabled,
		resentMessages,
		contactProvidersData,
		setMessageWithStatuses,
		lastMessageIdsBeforeHandover,
		mentionableUsers,
	]);

	return (
		<div
			className={cn(
				// The chat body's frame; ChatBodySkeleton mirrors it with these
				'relative flex flex-[0.7] flex-col bg-chat-bg bg-(image:--chat-bg-image) bg-repeat [--chat-body-border-start:1px_solid_rgba(0,0,45,0.05)] [--chat-body-padding:10px_20px_0_20px]',
				'max-md:absolute max-md:inset-0 max-md:[--chat-body-border-start:none] max-md:[--chat-body-padding:10px_10px_0_10px]',
				props.isChatOnly && 'flex-1',
				// Fades in when a chat is opened and out when it is closed;
				// switching chats doesn't replay it. On phones only an open
				// chat shows.
				waId ? 'motion-safe:animate-[fade-in_0.15s_ease-out]' : 'max-md:hidden',
				chatViewTransition.isExiting &&
					'pointer-events-none motion-safe:animate-[fade-out_0.15s_ease-in_forwards]'
			)}
			onDrop={(event) => handleDrop(event)}
			onDragOver={(event) => handleDragOver(event)}
			onAnimationEnd={chatViewTransition.handleAnimationEnd}
		>
			{/*<Prompt when={hasFailedMessages}
                    message={confirmationMessage} />*/}

			<ChatHeader
				chat={chat}
				person={person}
				contactProvidersData={props.contactProvidersData}
				isChatOnly={props.isChatOnly}
				setChatTagsVisible={props.setChatTagsVisible}
				closeChat={closeChat}
				waId={waId ?? ''}
				onBlockedChange={setContactBlocked}
				isMBALive={isMBALive}
				mayMBAAnswer={mayMBAAnswer}
				onHandBackToAgent={
					!isReadOnly && !isTenantReadOnly ? handBackToAgent : undefined
				}
				isHandBackDisabled={isHandBackDisabled}
			/>

			{/* FOR TESTING QUEUE */}
			{isLocalHost() && pendingMessages.length > 0 && (
				<div className="absolute top-[75px] inset-s-5 z-5 rounded-[10px] bg-white px-2.5 py-1.5 text-[12px] shadow-md">
					<div>{isSendingPendingMessages.toString()}</div>
					<div>{pendingMessages.length}</div>
				</div>
			)}

			<div
				className={cn(
					'pointer-events-none absolute top-0 inset-e-2.5 inset-s-2.5 z-8 mt-12',
					zoomTransition(
						isLoaded &&
							!isLoadingMoreMessages &&
							// Not while the loading skeleton is still cross-fading away
							// (it paints above this indicator)
							!skeletonTransition.isMounted &&
							fixedDateIndicatorText !== undefined &&
							fixedDateIndicatorText.trim().length > 0
					)
				)}
			>
				<MessageDateIndicator text={fixedDateIndicatorText} isFixed />
			</div>

			{/* Stays mounted, so it can shrink away once loading has finished */}
			<div
				className={cn(
					'absolute top-0 inset-e-0 inset-s-0 z-9 mt-[63px] flex justify-center',
					zoomTransition(isLoadingMoreMessages)
				)}
			>
				<LoadingMoreIndicator />
			</div>

			{/* The positioning context for the loading skeleton over the body */}
			<div className="relative flex min-h-0 flex-1 flex-col">
				<div
					id="chat-body"
					className={cn(
						// The stable gutter keeps message widths from jumping when a
						// scrollbar appears, and the skeleton aligned with the messages
						'relative flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto p-(--chat-body-padding) [border-inline-start:var(--chat-body-border-start)] [scrollbar-gutter:stable]',
						// Fades in under the skeleton as it fades out
						skeletonTransition.isExiting &&
							'motion-safe:animate-[fade-in_0.25s_ease-out]'
					)}
					ref={messagesContainer}
					onDrop={(event) => event.preventDefault()}
				>
					<div className="flex-auto" />

					{messageList}

					<div className="flex-[0_0_5px]" />
				</div>

				<ScrollToBottomButton
					isVisible={isScrollButtonVisible}
					newMessageCount={currentNewMessages}
					onClick={handleScrollButtonClick}
				/>

				{/* Overlays the chat body without taking layout space (so it can
			never affect the body's height or scrollbar) and cross-fades away
			once the loaded messages render underneath */}
				{skeletonTransition.isMounted && (
					<ChatBodySkeleton
						// Remount per chat: a switch mid-fade gets a freshly
						// randomized pattern instead of reusing the previous one
						key={waId}
						isExiting={skeletonTransition.isExiting}
						onAnimationEnd={skeletonTransition.handleAnimationEnd}
					/>
				)}
			</div>

			<QuickReactionsMenu
				message={optionsChatMessage}
				anchorElement={quickReactionAnchorEl}
				setAnchorElement={setQuickReactionAnchorEl}
				setEmojiPickerAnchorElement={setReactionsEmojiPickerAnchorEl}
				onReaction={sendReaction}
			/>

			<ReactionsEmojiPicker
				message={optionsChatMessage}
				anchorElement={reactionsEmojiPickerAnchorEl}
				setAnchorElement={setReactionsEmojiPickerAnchorEl}
				onReaction={sendReaction}
			/>

			<ReactionDetails
				message={optionsChatMessage}
				reactionsHistory={
					optionsChatMessage
						? reactions[
								optionsChatMessage.waba_payload?.id ?? optionsChatMessage.id
						  ] ?? []
						: []
				}
				anchorElement={reactionDetailsAnchorEl}
				setAnchorElement={setReactionDetailsAnchorEl}
			/>

			{templatesTransition.isMounted && (
				<ClickAwayListener
					onClickAway={() => dispatch(setState({ isTemplatesVisible: false }))}
				>
					<TemplateListWithControls
						onSelect={(template: Template) => {
							setChosenTemplate(template);
							setSendTemplateDialogVisible(true);
							// Close the panel as soon as a template is picked
							dispatch(setState({ isTemplatesVisible: false }));
						}}
						isExiting={templatesTransition.isExiting}
						onAnimationEnd={templatesTransition.handleAnimationEnd}
					/>
				</ClickAwayListener>
			)}

			{interactiveMessagesTransition.isMounted && (
				<InteractiveMessageList
					onSelect={(describedInteractive) => {
						setChosenInteractive(describedInteractive);
						setSendInteractiveDialogVisible(true);
						// Close the panel as soon as a message type is picked
						dispatch(setState({ isInteractiveMessagesVisible: false }));
					}}
					allowedTypes={
						isDirectSendMode ? DIRECT_SEND_INTERACTIVE_TYPES : undefined
					}
					isExiting={interactiveMessagesTransition.isExiting}
					onAnimationEnd={interactiveMessagesTransition.handleAnimationEnd}
				/>
			)}

			<SendTemplateDialog
				isVisible={isSendTemplateDialogVisible}
				setVisible={setSendTemplateDialogVisible}
				chosenTemplate={chosenTemplate}
				person={person}
				onSend={(templateMessage) => sendTemplateMessage(true, templateMessage)}
				sendCallback={() => dispatch(setState({ isTemplatesVisible: false }))}
			/>

			<SendInteractiveMessageDialog
				isVisible={isSendInteractiveDialogVisible}
				setVisible={setSendInteractiveDialogVisible}
				describedInteractive={chosenInteractive}
				onSend={(interactiveMessage) =>
					withTakeOverConfirmation(() =>
						sendInteractiveMessage(true, interactiveMessage)
					)
				}
				isDirectSend={isDirectSendMode}
			/>

			<TakeOverDialog
				open={isTakeOverConfirmationOpen}
				onConfirm={confirmTakeOver}
				onClose={cancelTakeOver}
			/>

			<DirectSendDialog
				open={isDirectSendDialogVisible}
				onCancel={() => setDirectSendDialogVisible(false)}
				onContinue={confirmDirectSend}
			/>

			{savedResponsesTransition.isMounted && (
				<SavedResponseList
					insertSavedResponse={insertSavedResponse}
					isExiting={savedResponsesTransition.isExiting}
					onAnimationEnd={savedResponsesTransition.handleAnimationEnd}
				/>
			)}

			{isTenantReadOnly && <TenantReadOnlyFooter />}

			{!isReadOnly && !isTenantReadOnly && isContactBlocked && (
				<ContactBlockedFooter
					waId={waId ?? ''}
					name={getPersonName(person) || addPlus(person?.wa_id) || ''}
					canUnblock={!isUserActionsRestricted && canBlockPerson(person)}
					onUnblocked={() => setContactBlocked(person?.wa_id ?? '', false)}
				/>
			)}

			{!isReadOnly && !isTenantReadOnly && whatsAppGroupNotice && (
				<ChatFooterNotice>{whatsAppGroupNotice}</ChatFooterNotice>
			)}

			<ComposingIndicator
				waId={waId}
				chatWaId={chat?.wa_id}
				currentUserId={currentUser?.id}
			/>

			{isLoaded && chat && offeredDraft && (
				<ChatDraftCard
					key={offeredDraft.revision}
					draft={offeredDraft}
					isOutdated={hasNewerMessages(
						messages,
						chat.last_message,
						offeredDraft
					)}
					blockedReason={draftBlockedReason}
					onUse={
						isReadOnly || isReplyBlocked
							? undefined
							: () => insertDraft(offeredDraft)
					}
					onDiscard={
						isReadOnly || isTenantReadOnly
							? undefined
							: () => discardDraft(chat.wa_id, offeredDraft.revision)
					}
				/>
			)}

			{!isReadOnly && (
				<ChatFooter
					waId={waId}
					isExpired={isExpired}
					input={input}
					setInput={setInput}
					sendMessage={
						isNoteMode ? sendNoteFromComposer : sendMessageFromComposer
					}
					setSelectedFiles={setSelectedFiles}
					accept={accept}
					sendHandledChosenFiles={sendHandledChosenFilesFromComposer}
					setAccept={setAccept}
					processCommand={processCommand}
					isDirectSendMode={isDirectSendMode}
					// Groups take text, media and templates only
					onStartDirectSend={chat?.is_group ? undefined : startDirectSend}
					onStopDirectSend={stopDirectSend}
					isWhatsAppGroup={Boolean(chat?.is_group)}
					isAgentAnswering={isTakeOverConfirmationNeeded}
					isNoteMode={isNoteMode}
					onToggleNoteMode={
						isNoteOnly
							? undefined
							: () => {
									setNoteMode((prevState) => !prevState);
									setDirectSendMode(false);
									dispatch(
										setState({
											isTemplatesVisible: false,
											isSavedResponsesVisible: false,
											isInteractiveMessagesVisible: false,
										})
									);
							  }
					}
					mentionableUsers={mentionableUsers}
				/>
			)}

			{!waId && (
				<div className="absolute inset-0 z-100 flex flex-col items-center justify-center border-s border-ink/5 bg-gray-light p-7.5">
					<h2 className="text-[40px] text-muted-foreground">{t('Hey')}</h2>
					<p className="mb-0 text-[18px] text-muted-foreground">
						{t('Choose a contact to start a conversation')}
					</p>
				</div>
			)}

			<ChatMessageOptionsMenu
				menuAnchorEl={menuAnchorEl}
				setMenuAnchorEl={setMenuAnchorEl}
				optionsChatMessage={optionsChatMessage}
				createSavedResponse={props.createSavedResponse}
			/>

			{isPreviewSendMediaVisible && (
				<PreviewSendMedia
					data={previewSendMediaData}
					setData={setPreviewSendMediaData}
					setPreviewSendMediaVisible={setPreviewSendMediaVisible}
					sendHandledChosenFiles={sendHandledChosenFilesFromComposer}
					onLoadError={() => setPreviewSendMediaVisible(false)}
				/>
			)}
		</div>
	);
};

export default ChatView;
