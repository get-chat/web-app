import { replaceEmojis } from './EmojiHelper';
// @ts-ignore
import { sanitize } from 'dompurify';
import i18next from 'i18next';
import ChatMessageList from '@src/interfaces/ChatMessageList';
import {
	ChatTagging,
	CreateMessageRequest,
	Message,
	MessageEchoOrigin,
	MessageStatus,
	MessageType,
	MessageWabaPayload,
} from '@src/types/messages';
import { parseIntSafely } from '@src/helpers/IntegerHelper';
import ReactionList from '@src/interfaces/ReactionList';
import { generateUniqueID } from '@src/helpers/Helpers';
import { getPersonName } from '@src/helpers/PersonHelper';
import { getCurrentTenantId } from '@src/helpers/StorageHelper';
import { getUnixTimestamp } from '@src/helpers/DateHelper';
import { Template } from '@src/types/templates';
import { ChatAssignmentEvent } from '@src/types/chatAssignment';
import { ChatHandoverEvent } from '@src/types/chatHandover';

// WhatsApp renders a link preview only for URLs starting with http:// or
// https:// (and only for the first URL in the body)
export const containsPreviewableURL = (text: string): boolean => {
	return /https?:\/\/\S+/i.test(text);
};

export const prepareMessageList = (
	messages: Message[],
	existingMessages: ChatMessageList = {}
) => {
	const result: ChatMessageList = {};
	messages.forEach((message) => {
		// Ignore messages without timestamp
		// Ignore messages that are already loaded
		if (
			(parseIntSafely(message.waba_payload?.timestamp) ?? -1) > 0 &&
			!(message.waba_payload && message.waba_payload.id in existingMessages)
		) {
			// Consider switching to getchat id only
			const messageKey =
				message.waba_payload?.id ?? generateMessageInternalId(message.id);
			// is_failed is client-side only (set by the websocket status
			// handler); REST responses carry the errors in waba_payload
			// instead, so derive it — otherwise failed messages regress from
			// the error icon to the pending clock icon after a page refresh.
			// Outgoing only, mirroring the websocket path: status events (and
			// with them is_failed) exist only for business-sent messages.
			const isFailed =
				message.is_failed ||
				(message.from_us && (message.waba_payload?.errors?.length ?? 0) > 0);
			result[messageKey] = isFailed ? { ...message, is_failed: true } : message;
		}
	});

	return result;
};

export const prepareReactions = (messages: ChatMessageList) => {
	let reactions: ReactionList = {};
	Object.values(messages)
		.filter((item) => item.waba_payload?.type === MessageType.reaction)
		.forEach((item) => {
			const message = item;
			const parentMessageId = message.waba_payload?.reaction?.message_id;
			if (parentMessageId) {
				if (!reactions[parentMessageId]) {
					reactions[parentMessageId] = [message];
				} else {
					reactions[parentMessageId].push(message);
				}
			}
		});

	return reactions;
};

export const generateEmptyMessage = () => {
	const message: Message = {
		id: '',
		customer_wa_id: '',
		from_us: true,
		received: true,
		tags: [],
		chat_tags: [],
		is_failed: false,
		waba_payload: {
			id: '',
			type: MessageType.none,
			timestamp: '-1',
		},
	};
	return message;
};

export const fromIncomingMessageWabaPayload = (
	wabaPayload: MessageWabaPayload
): Message => {
	return {
		waba_payload: wabaPayload,
		id: wabaPayload.id,
		customer_wa_id:
			wabaPayload.from ?? wabaPayload.from_user_id ?? wabaPayload.wa_id ?? '',
		from_us: false,
		received: true,
		tags: [],
		chat_tags: [],
		is_failed: false,
	} as Message;
};

export const fromAssignmentEvent = (
	assignmentEvent: ChatAssignmentEvent
): Message => {
	const id =
		'assignmentEvent_' + assignmentEvent.timestamp + '_' + generateUniqueID();
	return {
		...generateEmptyMessage(),
		id,
		customer_wa_id: assignmentEvent.wa_id,
		assignment_event: assignmentEvent,
		waba_payload: {
			id,
			type: MessageType.none,
			timestamp: assignmentEvent.timestamp?.toString(),
		},
	};
};

export const fromTemplate = (template: Template): Message => {
	return {
		...generateEmptyMessage(),
		waba_payload: {
			id: generateUniqueID(),
			type: MessageType.interactive,
			template: template,
			timestamp: getUnixTimestamp().toString(),
		},
	};
};

export const fromInteractive = (interactive: any): Message => {
	return {
		...generateEmptyMessage(),
		waba_payload: {
			id: generateUniqueID(),
			type: MessageType.interactive,
			interactive: interactive,
			timestamp: getUnixTimestamp().toString(),
		},
	};
};

export const fromTaggingEvent = (taggingEvent: ChatTagging): Message => {
	const id =
		'taggingEvent_' + taggingEvent.timestamp + '_' + generateUniqueID();
	return {
		...generateEmptyMessage(),
		id,
		customer_wa_id: taggingEvent.chat,
		tagging_event: taggingEvent,
		waba_payload: {
			id,
			type: MessageType.none,
			timestamp: taggingEvent.timestamp?.toString(),
		},
	};
};

export const fromHandoverEvent = (
	handoverEvent: ChatHandoverEvent
): Message => {
	const id =
		'handoverEvent_' + handoverEvent.timestamp + '_' + generateUniqueID();
	return {
		...generateEmptyMessage(),
		id,
		customer_wa_id: handoverEvent.wa_id,
		handover_event: handoverEvent,
		waba_payload: {
			id,
			type: MessageType.none,
			timestamp: handoverEvent.timestamp?.toString(),
		},
	};
};

export const getMessageTimestamp = (message: Message | undefined) =>
	message ? parseIntSafely(message.waba_payload?.timestamp) : undefined;

export const getSenderName = (message: Message) => {
	if (message.sender) {
		const firstName = message.sender.first_name;
		const lastName = message.sender.last_name;

		if (firstName || lastName) {
			return firstName + (lastName ? ' ' + lastName : '');
		} else {
			return message.sender?.username;
		}
	}

	return !message.from_us ? getPersonName(message.contact) : i18next.t('Us');
};

// echo_origin only exists on messages delivered via echo webhook events; a
// REST fetch of the same message carries only the is_echo marker in its
// stored payload (API echoes only — the backend does not persist the origin
// of SMB echoes), so fall back to it to keep the label after a page refresh
export const getMessageEchoOrigin = (
	message: Message
): MessageEchoOrigin | undefined =>
	message.echo_origin ??
	(message.waba_payload?.is_echo ? MessageEchoOrigin.api : undefined);

// Direct Send (L3-13364): a Utility message sent without a template
export const isDirectSendMessage = (message: Message) =>
	message.waba_payload?.category === 'utility';

// The interactive messages Direct Send supports
export const DIRECT_SEND_INTERACTIVE_TYPES = ['button', 'cta_url'];

// Untranslated label; callers are expected to pass it through t()
export const getEchoOriginLabel = (message: Message) => {
	const echoOrigin = getMessageEchoOrigin(message);
	if (!echoOrigin) return undefined;
	return echoOrigin === MessageEchoOrigin.smb
		? 'via WhatsApp Business App'
		: 'via API';
};

export const getUniqueSender = (message: Message) => {
	// Meta Business Agent's messages are a sender group of their own
	if (message.from_us && message.sent_by_mba) return 'agent:mba';
	const echoOrigin = getMessageEchoOrigin(message);
	return (
		message.sender?.username ??
		// ':' cannot appear in usernames, so echo groups can never collide with one
		(echoOrigin
			? 'echo:' + echoOrigin
			: message.waba_payload?.from ?? message.group_participant?.user_id)
	);
};

export const generateMessageInternalId = (getChatId: string) => {
	return 'getchatId_' + getChatId;
};

const KNOWN_MESSAGE_TYPES = new Set<string>(Object.values(MessageType));

export const isUnsupportedMessageType = (type: string | undefined) =>
	type !== undefined && !KNOWN_MESSAGE_TYPES.has(type);

export const hasAnyStatus = (message: Message) => {
	return (
		(message.waba_statuses?.sent ?? 0) > 0 ||
		(message.waba_statuses?.delivered ?? 0) > 0 ||
		(message.waba_statuses?.read ?? 0) > 0
	);
};

export const getStatus = (message: Message) => {
	if (message.waba_statuses?.read) {
		return MessageStatus.read;
	}

	if (message.waba_statuses?.delivered) {
		return MessageStatus.delivered;
	}

	if (message?.waba_statuses?.sent) {
		return MessageStatus.sent;
	}

	return MessageStatus.pending;
};

export const isRead = (message: Message) =>
	getStatus(message) === MessageStatus.read;

export const isPending = (message: Message) =>
	getStatus(message) === MessageStatus.pending;

export const isJustSent = (message: Message) =>
	getStatus(message) === MessageStatus.sent;

export const isDeliveredOrRead = (message: Message) => {
	const status = getStatus(message);
	return status === MessageStatus.delivered || status === MessageStatus.read;
};

export const getMessageCaption = (message: Message | undefined) => {
	if (message) {
		const caption =
			message.waba_payload?.image?.caption ??
			message.waba_payload?.video?.caption ??
			message.waba_payload?.audio?.caption ??
			message.waba_payload?.document?.caption;
		return caption ? sanitize(caption) : undefined;
	}
};

export const getMessageMimeType = (message: Message) => {
	const payload = message.waba_payload;
	if (payload) {
		return (
			payload.image?.mime_type ??
			payload.video?.mime_type ??
			payload.audio?.mime_type ??
			payload.voice?.mime_type ??
			payload.document?.mime_type
		);
	}
};

export const hasAnyAudio = (message: Message) => {
	return (
		message.waba_payload?.voice?.id !== undefined ||
		message.waba_payload?.audio?.id !== undefined
	);
};

export const hasMediaToPreview = (message: Message) => {
	return (
		message.waba_payload?.image !== undefined ||
		message.waba_payload?.video !== undefined ||
		getHeaderFileLink(message, 'image') ||
		getHeaderFileLink(message, 'video')
	);
};

const getHeaderFile = (message: Message, type: string) => {
	try {
		if (message.waba_payload?.type === MessageType.template) {
			if (message.waba_payload?.template?.components) {
				for (
					let i = 0;
					i < message.waba_payload.template.components.length;
					i++
				) {
					const component = message.waba_payload.template.components[i];

					if (
						component &&
						component.type.toLowerCase() === 'header' &&
						component.parameters?.length
					) {
						for (let j = 0; j < component.parameters.length; j++) {
							const param = component.parameters[j];

							if (param.type === type) {
								return param[type];
							}
						}
					}
				}
			}
		}
	} catch (error) {
		console.error(error);
	}

	return undefined;
};

export const getHeaderDocument = (
	message: Message
): { link?: string; filename?: string } | undefined =>
	getHeaderFile(message, 'document');

export const getHeaderFileLink = (message: Message, type: string) =>
	getHeaderFile(message, type)?.link;

export const generateReferralImageLink = (message: Message) => {
	if (message.waba_payload?.referral?.image) {
		return (
			message.waba_payload.referral.image.link ??
			generateMediaLink(message.waba_payload.referral.image.id)
		);
	} else if (message.waba_payload?.referral?.image_url) {
		return message.waba_payload?.referral.image_url;
	}
};

export const generateReferralVideoLink = (message: Message) => {
	if (message.waba_payload?.referral?.video) {
		return (
			message.waba_payload.referral.video.link ??
			generateMediaLink(message.waba_payload.referral?.video?.id)
		);
	} else if (message.waba_payload?.referral?.video_url) {
		return message.waba_payload.referral.video_url;
	}
};

// An <img> sends no token: on an instance whose inboxes share one host, the
// link names the inbox the media belongs to (MT 3.7)
const generateMediaLink = (id: string | number | undefined) => {
	if (!id) return undefined;
	const tenantId = getCurrentTenantId();
	return (
		`${window.config.API_BASE_URL}media/${id}` +
		(tenantId ? `?tenant=${encodeURIComponent(tenantId)}` : '')
	);
};

export const generateImageLink = (
	message: Message,
	includeTemplateHeader = false
) => {
	return (
		message.waba_payload?.image?.link ??
		generateMediaLink(message.waba_payload?.image?.id) ??
		(includeTemplateHeader ? getHeaderFileLink(message, 'image') : undefined)
	);
};

export const generateVideoLink = (
	message: Message,
	includeTemplateHeaderOrReferral = false
) => {
	return (
		message.waba_payload?.video?.link ??
		generateMediaLink(message.waba_payload?.video?.id) ??
		(includeTemplateHeaderOrReferral
			? getHeaderFileLink(message, 'video') ??
			  generateReferralVideoLink(message)
			: undefined)
	);
};

export const generateAudioLink = (message: Message) => {
	return (
		message.waba_payload?.audio?.link ??
		generateMediaLink(message.waba_payload?.audio?.id)
	);
};

export const generateDocumentLink = (message: Message) => {
	return (
		message.waba_payload?.document?.link ??
		generateMediaLink(message.waba_payload?.document?.id)
	);
};

export const generateVoiceLink = (message: Message) => {
	return (
		message.waba_payload?.voice?.link ??
		generateMediaLink(message.waba_payload?.voice?.id)
	);
};

export const generateStickerLink = (message: Message) => {
	return (
		message.waba_payload?.sticker?.link ??
		generateMediaLink(message.waba_payload?.sticker?.id)
	);
};

const RESENDABLE_MEDIA_TYPES = [
	MessageType.audio,
	MessageType.document,
	MessageType.image,
	MessageType.video,
] as const;

const RESENDABLE_TYPES = [
	MessageType.text,
	MessageType.template,
	MessageType.interactive,
	...RESENDABLE_MEDIA_TYPES,
] as const;

// The request that sends the content of a failed message again
export const generateResendPayload = (
	message: Message
): CreateMessageRequest | undefined => {
	const payload = message.waba_payload;
	const type = RESENDABLE_TYPES.find((item) => item === payload?.type);
	if (!payload || !type || !payload[type]) return undefined;

	// The API takes media by link only. One sent by other software may have none
	const mediaType = RESENDABLE_MEDIA_TYPES.find((item) => item === type);
	if (mediaType && !payload[mediaType]?.link) return undefined;

	return {
		wa_id: message.customer_wa_id,
		type,
		[type]: payload[type],
		// Direct Send
		category: payload.category,
		ttl_seconds: payload.ttl_seconds,
		direct_send_config: payload.direct_send_config,
	};
};

export const canRetry = (message: Message) => {
	let result = false;

	if (!generateResendPayload(message)) return false;

	if (
		message.waba_payload?.errors &&
		Array.isArray(message.waba_payload.errors)
	) {
		for (let i = 0; i < message.waba_payload.errors.length; i++) {
			if (
				ERR_CODES_FOR_RETRY.includes(
					message.waba_payload.errors[i]?.['code'] ?? 0
				)
			) {
				result = true;
				break;
			}
		}
	}

	return result;
};

export const formatMessage = (message: string | undefined) => {
	if (!message) return;

	let formatted: string | undefined = message.replaceAll('\n', '<br/>');
	formatted = sanitize(formatted);
	formatted = replaceEmojis(formatted ?? '');

	return formatted;
};

export const generateMessagePreview = (payload: any) => {
	const messageType = payload?.type;
	if (messageType === 'text') {
		return payload?.text?.body ?? '';
	} else if (messageType === 'template') {
		return 'Template: ' + (payload?.template?.name ?? '');
	} else {
		return messageType;
	}
};

export const ERR_CODES_FOR_RETRY = [
	400, 410, 429, 430, 432, 433, 470, 471, 500, 1000, 1005, 1011, 1015, 1016,
	1018, 1023, 1024, 1026, 1031,
];

// Meta Business Agent handing the chat to the team: its handover webhook, or
// the inbox seeing the customer's messages routed to it
export const isAgentHandoverToTeam = (event: ChatHandoverEvent | undefined) =>
	event?.controller === 'inbox' &&
	(event.initiator === 'handover_webhook' || event.initiator === 'inferred');

/**
 * Ids of the customer's last message before each hand-over from Meta
 * Business Agent to the team: the latest inbound message sent no later than
 * the hand-over.
 */
export const getLastMessageIdsBeforeAgentHandover = (
	messages: ChatMessageList
) => {
	const handoverTimestamps: number[] = [];
	const inbound: [string, number][] = [];
	Object.entries(messages).forEach(([id, message]) => {
		if (isAgentHandoverToTeam(message.handover_event)) {
			handoverTimestamps.push(message.handover_event?.timestamp ?? 0);
			return;
		}
		const timestamp = getMessageTimestamp(message);
		if (
			!message.from_us &&
			message.waba_payload?.type !== MessageType.reaction &&
			timestamp !== undefined
		) {
			inbound.push([id, timestamp]);
		}
	});

	const ids = new Set<string>();
	handoverTimestamps.forEach((handoverTimestamp) => {
		let lastId: string | undefined;
		let lastTimestamp = -Infinity;
		inbound.forEach(([id, timestamp]) => {
			if (timestamp <= handoverTimestamp && timestamp >= lastTimestamp) {
				lastId = id;
				lastTimestamp = timestamp;
			}
		});
		if (lastId) ids.add(lastId);
	});
	return ids;
};

/**
 * The messages without those shown under their internal id, as queued, that
 * are among the loaded ones: a loaded message may have WhatsApp's id as its key
 */
export const withoutQueuedVersions = (
	messages: ChatMessageList,
	loadedMessages: ChatMessageList
): ChatMessageList => {
	const result = { ...messages };
	Object.values(loadedMessages).forEach(({ id }) => {
		delete result[generateMessageInternalId(id)];
	});
	return result;
};
