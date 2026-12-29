import React, { useEffect, useRef, useState } from 'react';
import ChatMessageList from '@src/interfaces/ChatMessageList';
import { useAppDispatch, useAppSelector } from '@src/store/hooks';
import ReactionList from '@src/interfaces/ReactionList';
import {
	containsPreviewableURL,
	generateMessageInternalId,
	getMessageTimestamp,
	prepareMessageList,
	withoutQueuedVersions,
} from '@src/helpers/MessageHelper';
import {
	CreateMessageRequest,
	Message,
	MessageType,
} from '@src/types/messages';
import {
	generateUniqueID,
	hasInternetConnection,
	sortMessagesAsc,
	translateHTMLInputToText,
} from '@src/helpers/Helpers';
import { createMessage, fetchMessage } from '@src/api/messagesApi';
import { AxiosError, isAxiosError } from 'axios';
import PubSub from 'pubsub-js';
import { EVENT_TOPIC_EMOJI_PICKER_VISIBILITY } from '@src/Constants';
// @ts-ignore
import decode from 'unescape';
import ChosenFileClass from '@src/ChosenFileClass';
import { getErrorBody, getErrorReason } from '@src/helpers/ErrorHelper';
import {
	addPendingMessage,
	setPendingMessageFailed,
} from '@src/store/reducers/pendingMessagesReducer';
import PendingMessage from '@src/interfaces/PendingMessage';
import { flushSync } from 'react-dom';
import { getUnixTimestamp } from '@src/helpers/DateHelper';
import { setState } from '@src/store/reducers/UIReducer';
import {
	getMessageDraft,
	removeMessageDraft,
	storeMessageDraft,
} from '@src/helpers/StorageHelper';
import { useTranslation } from 'react-i18next';
import {
	findVariables,
	formatVariable,
} from '@src/helpers/SavedResponseHelper';

// Meta's limit for a Direct Send message body (regular texts allow 4,096)
const DIRECT_SEND_MAX_BODY_LENGTH = 1024;

interface Props {
	waId: string | undefined;
	isLoaded: boolean;
	setExpired: (value: boolean) => void;
	handleIfUnauthorized: (error: AxiosError) => void;
	MESSAGES_PER_PAGE: number;
	// The composer sends utility messages (Direct Send)
	isDirectSendMode?: boolean;
	// The composer writes an internal note: its text is never kept as the
	// chat's reply draft, so it can never be sent to the customer
	isNoteMode?: boolean;
}

const useChat = ({
	waId,
	isLoaded,
	setExpired,
	handleIfUnauthorized,
	MESSAGES_PER_PAGE,
	isDirectSendMode = false,
	isNoteMode = false,
}: Props) => {
	const { t } = useTranslation();
	const currentUser = useAppSelector((state) => state.currentUser.value);
	const users = useAppSelector((state) => state.users.value);
	const templates = useAppSelector((state) => state.templates.value);
	const savedResponses = useAppSelector((state) => state.savedResponses.value);

	const [messages, setMessages] = useState<ChatMessageList>({});
	const [reactions, setReactions] = useState<ReactionList>({});

	// A note starts empty; a reply starts with what was left unsent in the chat
	const getInitialInput = () =>
		waId && !isNoteMode ? getMessageDraft(waId) ?? '' : '';
	const [input, setInputState] = useState(getInitialInput);
	// What 'input' is being written as, and for which chat
	const [composer, setComposer] = useState({ waId, isNoteMode });

	const draftSaveTimeoutRef = useRef<NodeJS.Timeout>();

	const cancelPendingDraftSave = () => {
		clearTimeout(draftSaveTimeoutRef.current);
		draftSaveTimeoutRef.current = undefined;
	};

	const setInput = (value: string) => {
		setInputState(value);

		if (waId && !isNoteMode) {
			cancelPendingDraftSave();
			draftSaveTimeoutRef.current = setTimeout(() => {
				storeMessageDraft(waId, value);
			}, 300);
		}
	};

	// Swapped in the same render as the chat or the mode: the composer never
	// shows, or sends, text written for another chat or as the other kind
	if (composer.waId !== waId || composer.isNoteMode !== isNoteMode) {
		cancelPendingDraftSave();

		if (composer.waId && !composer.isNoteMode) {
			// 'input' still holds the reply typed there at this render
			storeMessageDraft(composer.waId, input);
		}

		setComposer({ waId, isNoteMode });
		setInputState(getInitialInput());
	}

	useEffect(() => cancelPendingDraftSave, []);

	const [fixedDateIndicatorText, setFixedDateIndicatorText] =
		useState<string>();

	const pendingMessages = useAppSelector(
		(state) => state.pendingMessages.value
	);

	const dispatch = useAppDispatch();

	const waIdRef = useRef(waId);
	waIdRef.current = waId;

	// The failed messages sent again, by id, and what they are queued as. The
	// ref for a second click before the next render
	const [resentMessages, setResentMessages] = useState<{
		[messageId: string]: string;
	}>({});
	const resentMessagesRef = useRef(resentMessages);
	const updateResentMessages = (nextState: typeof resentMessages) => {
		resentMessagesRef.current = nextState;
		setResentMessages(nextState);
	};

	const sendMessage = async (
		willQueue: boolean,
		e?: Event | React.KeyboardEvent | React.MouseEvent,
		customPayload?: CreateMessageRequest,
		successCallback?: () => void,
		completeCallback?: PendingMessage['completeCallback']
	) => {
		e?.preventDefault();

		// Check if there is internet connection
		if (!hasInternetConnection()) {
			window.displayCustomError('Check your internet connection.');
			// One from the queue waits for a retry, and the next is tried
			if (customPayload?.pending_message_unique_id && !willQueue) {
				handleFailedMessage(customPayload);
				completeCallback?.(true);
			}
			return false;
		}

		// A queued one names its recipient: the user may have left the chat since
		if (!waId && !customPayload) return false;

		let requestBody: CreateMessageRequest = {};

		if (e) {
			const preparedInput = decode(translateHTMLInputToText(input).trim());

			if (preparedInput === '') {
				return false;
			}

			// The customer would read {{contact.name}}
			const variables = findVariables(preparedInput);
			if (variables.length > 0) {
				window.displayCustomError(
					t(
						'Fill in before sending: %s',
						variables.map(formatVariable).join(', ')
					)
				);
				return false;
			}

			// Direct Send bodies are capped by Meta; checked before queueing
			// clears the composer, as the refusal would only come later
			if (
				isDirectSendMode &&
				preparedInput.length > DIRECT_SEND_MAX_BODY_LENGTH
			) {
				window.displayCustomError(
					t('Utility messages can be up to %s characters long.', {
						postProcess: 'sprintf',
						sprintf: [DIRECT_SEND_MAX_BODY_LENGTH],
					})
				);
				return false;
			}

			console.log('You typed: ', preparedInput);

			requestBody = isDirectSendMode
				? {
						wa_id: waId,
						type: MessageType.text,
						// Direct Send renders no link previews
						text: { body: preparedInput },
						category: 'utility',
				  }
				: {
						wa_id: waId,
						type: MessageType.text,
						text: {
							body: preparedInput,
							// Render a link preview on the recipient's device
							...(containsPreviewableURL(preparedInput)
								? { preview_url: true }
								: {}),
						},
				  };
		} else if (customPayload) {
			// Resend payload is being sent
			requestBody = customPayload;
		}

		// Queue message
		if (willQueue) {
			if (!isLoaded) {
				console.warn('Cancelled sending.');
				return;
			}

			queueMessage(requestBody, successCallback, undefined, completeCallback);

			// Cancel the pending debounced save so it can't resurrect the
			// just-sent text as a draft after we clear it below.
			cancelPendingDraftSave();

			setInputState('');
			if (waId) {
				removeMessageDraft(waId);
			}
			return;
		}

		let willBeRetried = false;
		try {
			const response = await createMessage(requestBody);
			// Message is stored and will be sent later
			if (response.status === 202) {
				displayMessageInChatManually(requestBody, response.data.id);
			}
			successCallback?.();
		} catch (error: any | AxiosError) {
			willBeRetried = isRetryable(error);
			handleSendError(error, requestBody);
		} finally {
			completeCallback?.(willBeRetried);
		}

		// Close emoji picker
		PubSub.publish(EVENT_TOPIC_EMOJI_PICKER_VISIBILITY, false);
	};

	// A refused utility message would otherwise vanish without a word: its
	// text left the composer when it was queued
	const handleRefusedDirectSend = (status: number, error: AxiosError) => {
		if (status === 453) {
			// Backends without Direct Send ignore `category`
			window.displayCustomError(
				t('Utility messages are not available on this inbox yet.')
			);
		} else if (status >= 400 && status < 500 && status !== 401) {
			const reason =
				getErrorReason(error) ??
				Object.values(getErrorBody(error) ?? {})
					.flat()
					.find((value) => typeof value === 'string');
			window.displayCustomError(
				reason
					? t('The utility message was not sent: %s', t(reason))
					: t('The utility message was not sent.')
			);
		}
	};

	// Whether a message that was not sent can be retried: the server did not
	// answer, or could not take it right now (423: too many wait to be sent)
	const isRetryable = (error: unknown) => {
		// Anything else went wrong after it was sent
		if (!isAxiosError(error)) return false;
		const status = error.response?.status;
		return !status || [408, 423, 429].includes(status) || status >= 500;
	};

	// Keeps a message that was not sent for a retry, or tells why it was refused
	const handleSendError = (
		error: unknown,
		requestBody: CreateMessageRequest,
		// The caller shows the refusal itself, as the template dialog does
		isRefusalShown = false
	) => {
		if (isRetryable(error)) {
			handleFailedMessage(requestBody);
			return;
		}
		if (!isAxiosError(error) || !error.response) {
			console.error(error);
			return;
		}

		// Refused, so nothing was sent: the failed message can be retried again
		updateResentMessages(
			Object.fromEntries(
				Object.entries(resentMessagesRef.current).filter(
					([, queuedId]) => queuedId !== requestBody.pending_message_unique_id
				)
			)
		);

		const { status } = error.response;
		const isOfOpenChat =
			!requestBody.wa_id || requestBody.wa_id === waIdRef.current;
		if (status === 453 && isOfOpenChat) {
			setExpired(true);
		}

		if (status === 401) {
			handleIfUnauthorized(error);
		} else if (requestBody.category) {
			handleRefusedDirectSend(status, error);
		} else if (!isRefusalShown) {
			window.displayError(error);
		}
	};

	const handleFailedMessage = (requestBody: CreateMessageRequest) => {
		const pendingMessageId = requestBody.pending_message_unique_id;
		if (!pendingMessageId) {
			// Sent without the queue, from a dialog that stays open when it fails
			window.displayCustomError('An error has occurred.');
			return;
		}

		// Mark message in queue as failed
		dispatch(setPendingMessageFailed(pendingMessageId));

		// This will be used to display a warning before refreshing
		dispatch(setState({ hasFailedMessages: true }));

		// Last attempt at
		dispatch(setState({ lastSendAttemptAt: new Date() }));
	};

	const displayMessageInChatManually = (
		requestBody: CreateMessageRequest,
		messageId: string
	) => {
		// The user may have opened another chat since it was queued
		if (requestBody.wa_id && requestBody.wa_id !== waIdRef.current) return;

		flushSync(() => {
			setMessages((prevState) => {
				// A retry is answered with the first send's message, which the chat
				// may have loaded since, under its WhatsApp id
				if (Object.values(prevState).some(({ id }) => id === messageId)) {
					return prevState;
				}

				const message: Message = {
					id: messageId,
					from_us: true,
					received: false,
					customer_wa_id: requestBody.wa_id ?? '',
					tags: [],
					chat_tags: [],
					is_failed: false,
					sender: currentUser,
					waba_payload: {
						id: messageId,
						timestamp: getUnixTimestamp().toString(),
						...requestBody,
						type: requestBody.type ?? MessageType.none,
					},
				};
				prevState[generateMessageInternalId(message.id)] = message;
				return { ...prevState };
			});
		});

		const isRetry = pendingMessages.some(
			({ id, isFailed }) =>
				isFailed && id === requestBody.pending_message_unique_id
		);
		if (isRetry) showStoredMessage(messageId);
	};

	// The server may have taken a retried message the first time, and WhatsApp
	// sent or refused it since: the chat may never be told of that again
	const showStoredMessage = async (messageId: string) => {
		const chatWaId = waIdRef.current;

		try {
			const loaded = prepareMessageList([await fetchMessage(messageId)]);
			const [entry] = Object.entries(loaded);
			if (!entry || chatWaId !== waIdRef.current) return;

			const [key, stored] = entry;
			setMessages((prevState) => {
				const queued = prevState[generateMessageInternalId(messageId)];
				// Told of it meanwhile: what the chat shows is newer
				if (!queued || queued.is_failed) return prevState;

				return sortMessagesAsc({
					...withoutQueuedVersions(prevState, loaded),
					[key]: {
						...stored,
						waba_statuses: {
							...stored.waba_statuses,
							...queued.waba_statuses,
						},
					},
				});
			});
		} catch (error) {
			// It stays as it was queued
			console.error(error);
		}
	};

	const queueMessage = (
		requestBody: CreateMessageRequest,
		successCallback?: () => void,
		errorCallback?: () => void,
		completeCallback?: PendingMessage['completeCallback'],
		formData?: any,
		chosenFile?: ChosenFileClass
	) => {
		const uniqueID = generateUniqueID();

		// Inject id into a copy: the store freezes what it is given
		requestBody = { ...requestBody, pending_message_unique_id: uniqueID };

		dispatch(
			addPendingMessage({
				id: uniqueID,
				requestBody: requestBody,
				successCallback: successCallback,
				errorCallback: errorCallback,
				completeCallback: completeCallback,
				formData: formData,
				chosenFile: chosenFile,
				isFailed: false,
				willRetry: false,
			})
		);
		return uniqueID;
	};

	// Sends the content of a failed message again, once: each time it is queued
	// it gets another key, and the customer would get it again
	const resendMessage = (
		messageId: string,
		requestBody: CreateMessageRequest
	) => {
		if (messageId in resentMessagesRef.current) return;
		updateResentMessages({
			...resentMessagesRef.current,
			[messageId]: queueMessage(requestBody),
		});
	};

	const isTimestampsSame = (checkInReverse: boolean = false): boolean => {
		const messagesArray = Object.values(messages);
		if (checkInReverse) messagesArray.reverse();
		let previousTimestamp = -1;
		let isSame = true;
		for (let i = 0; i < MESSAGES_PER_PAGE; i++) {
			const message = messagesArray[i];
			if (!message) {
				isSame = false;
				break;
			}

			if (i === 0) {
				previousTimestamp = getMessageTimestamp(message) ?? -1;
			} else {
				if (getMessageTimestamp(message) !== previousTimestamp) {
					isSame = false;
					break;
				}

				previousTimestamp = getMessageTimestamp(message) ?? -1;
			}
		}

		return isSame;
	};

	function mergeReactionLists(
		prevState: ReactionList,
		preparedReactions: ReactionList
	): ReactionList {
		const mergedReactions: ReactionList = { ...prevState };

		for (const key in preparedReactions) {
			if (preparedReactions.hasOwnProperty(key)) {
				if (mergedReactions[key]) {
					// Merge arrays for the same key
					mergedReactions[key] = [
						...mergedReactions[key],
						...preparedReactions[key],
					];
				} else {
					// Add the new key-value pair if it doesn't exist
					mergedReactions[key] = preparedReactions[key];
				}
			}
		}

		return mergedReactions;
	}

	const prepareFixedDateIndicator = (
		dateIndicators: NodeListOf<Element> | undefined,
		el: HTMLElement | null
	) => {
		if (!dateIndicators || !el) return;

		const curScrollTop = el.scrollTop;
		let indicatorToShow;

		for (let i = 0; i < dateIndicators.length; i++) {
			const indicator = dateIndicators[i] as HTMLElement;
			if (
				indicatorToShow === undefined ||
				indicator.offsetTop <= curScrollTop
			) {
				indicatorToShow = indicator;
			} else {
				break;
			}
		}

		if (indicatorToShow) {
			setFixedDateIndicatorText(indicatorToShow.innerHTML);
		}
	};

	return {
		currentUser,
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
	};
};

export default useChat;
