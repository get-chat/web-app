import {
	ATTACHMENT_TYPE_DOCUMENT,
	ATTACHMENT_TYPE_IMAGE,
	ATTACHMENT_TYPE_VIDEO,
} from '../Constants';
import ChosenFileClass from '@src/ChosenFileClass';
import { Template } from '@src/types/templates';
import { Chat } from '@src/types/chats';
import { parseIntSafely } from '@src/helpers/IntegerHelper';
import { User } from '@src/types/users';
import { MessageType } from '@src/types/messages';
import { makeMutable } from '@src/helpers/DataHelper';
import { getTemplateLanguageCode } from '@src/helpers/TemplateMessageHelper';
import {
	getPersonName,
	isPersonExpired,
	mergeMessagingWindow,
} from '@src/helpers/PersonHelper';
import { getMessageTimestamp } from '@src/helpers/MessageHelper';

export const isChatExpired = (chat: Chat | undefined) =>
	isPersonExpired(chat?.contact);

export const getChatContactName = (chat: Chat | undefined) =>
	getPersonName(chat?.contact);

// The contact's own WhatsApp profile name, the one setChatContactName() sets
export const getChatContactProfileName = (chat: Chat | undefined) =>
	chat?.contact.waba_payload?.profile?.name;

export const setChatContactName = (
	chat: Chat | undefined,
	name: string | undefined
) => {
	if (chat && !!name) {
		// Make data mutable
		chat = makeMutable(chat);

		// Update name field
		chat.contact.waba_payload.profile.name = name;
	}

	return chat;
};

export const getLastMessageTimestamp = (chat: Chat | undefined) =>
	parseIntSafely(chat?.last_message?.waba_payload?.timestamp) ??
	chat?.contact.last_message_timestamp;

export const getLastIncomingMessageTimestamp = (chat: Chat | undefined) =>
	chat?.contact.last_message_timestamp;

// A chat as it was loaded, with the message that arrived while it was loading
export const keepNewerMessage = (
	loaded: Chat,
	current: Chat | undefined
): Chat => {
	if (!current) return loaded;
	const chat = { ...loaded };
	if (
		current.last_message &&
		(getMessageTimestamp(current.last_message) ?? 0) >=
			(getMessageTimestamp(loaded.last_message) ?? 0)
	) {
		chat.last_message = current.last_message;
	}
	if (
		current.contact.last_message_timestamp >
		loaded.contact.last_message_timestamp
	) {
		chat.contact = mergeMessagingWindow(
			{
				...loaded.contact,
				last_message_timestamp: current.contact.last_message_timestamp,
			},
			current.contact
		);
	}
	return chat;
};

export const isLastMessageOutgoing = (chat: Chat | undefined) =>
	chat?.last_message?.waba_payload?.hasOwnProperty('to') ?? false;

export const isChatAssignedToUser = (chat: Chat | undefined, user: User) =>
	chat?.assigned_to_user?.id == user.id;

export const isChatAssignedToUserAnyGroup = (
	chat: Chat | undefined,
	user: User
) => user.groups.some((group) => group.id === chat?.assigned_group?.id);

export const isChatAssignedToGroupId = (
	chat: Chat | undefined,
	groupId: number
) => chat?.assigned_group?.id == groupId;

// A chat that waits for a user to be assigned. The same rule as the `waiting`
// filter of the API
export const isChatWaiting = (chat: Chat | undefined) =>
	Boolean(chat) &&
	!chat?.contact.resolved &&
	!chat?.contact.blocked &&
	!chat?.assigned_to_user &&
	chat?.thread_controller !== 'mba';

export const isChatIncludingTagId = (chat: Chat | undefined, tagId: number) => {
	const result = chat?.tags.find((item) => item.id === tagId);
	return Boolean(result);
};

export const generateTemplateMessagePayload = (
	templateMessage: Template
): any => {
	const payload: any = {
		type: MessageType.template,
		template: {
			name: templateMessage.name,
			language: {
				code: getTemplateLanguageCode(templateMessage.language),
				policy: 'deterministic',
			},
			components: templateMessage.params,
		},
	};

	// Legacy 360dialog templates carried a namespace; Meta format ones do not
	if (templateMessage.namespace) {
		payload.template.namespace = templateMessage.namespace;
	}

	return payload;
};

export const prepareSendFilePayload = (
	chosenFile: ChosenFileClass,
	fileURL: string | undefined | null
) => {
	const { caption, attachmentType, file } = chosenFile;
	const filename = file.name;
	const mimeType = file.type;

	let requestBody: { [key: string]: any } = {
		type: attachmentType,
	};

	requestBody[attachmentType] = {
		link: fileURL,
		mime_type: mimeType,
	};

	// caption param is accepted for only images and videos
	if (
		attachmentType === ATTACHMENT_TYPE_IMAGE ||
		attachmentType === ATTACHMENT_TYPE_VIDEO
	) {
		requestBody[attachmentType]['caption'] = caption;
	}

	// filename param is accepted for documents
	if (attachmentType === ATTACHMENT_TYPE_DOCUMENT) {
		requestBody[attachmentType]['filename'] = filename;
	}

	return requestBody;
};
