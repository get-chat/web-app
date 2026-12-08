import i18next from 'i18next';
import moment, { CalendarSpec, CalendarSpecVal, Moment } from 'moment';

export const BreakException = {};
export const InvalidTemplateParamException = {};

export const CHAT_KEY_PREFIX = 'chat_';

export const CHAT_FILTER_PREFIX = 'cf_';

export const EVENT_TOPIC_FORCE_LOGOUT = 'force_logout';
export const EVENT_TOPIC_CHAT_MESSAGE = 'chat_message';
export const EVENT_TOPIC_GO_TO_MSG_ID = 'go_to_msg_id';
export const EVENT_TOPIC_EMOJI_PICKER_VISIBILITY = 'emoji_picker_visibility';
export const EVENT_TOPIC_DROPPED_FILES = 'dropped_files';
export const EVENT_TOPIC_RELOAD_PREVIEW = 'reload_preview';
export const EVENT_TOPIC_NEW_CHAT_MESSAGES = 'new_chat_messages';
export const EVENT_TOPIC_CHAT_MESSAGE_STATUS_CHANGE =
	'chat_message_status_change';
export const EVENT_TOPIC_POST_CHAT_MESSAGE_STATUS_CHANGE =
	'post_chat_message_status_change';
export const EVENT_TOPIC_MARKED_AS_RECEIVED = 'marked_as_received';
export const EVENT_TOPIC_REQUEST_MIC_PERMISSION = 'request_mic_permission';
export const EVENT_TOPIC_DISPLAY_ERROR = 'display_error';
export const EVENT_TOPIC_SEND_TEMPLATE_MESSAGE_ERROR =
	'send_template_message_error';
export const EVENT_TOPIC_SENT_TEMPLATE_MESSAGE = 'sent_template_message';
export const EVENT_TOPIC_UPDATE_PERSON_NAME = 'update_person_name';
export const EVENT_TOPIC_CHAT_ASSIGNMENT = 'chat_assignment';
export const EVENT_TOPIC_CHAT_TAGGING = 'chat_tagging';
export const EVENT_TOPIC_CHAT_HANDOVER = 'chat_handover';
export const EVENT_TOPIC_UNSUPPORTED_FILE = 'unsupported_file';
export const EVENT_TOPIC_CLEAR_TEXT_MESSAGE_INPUT = 'clear_text_message_input';
export const EVENT_TOPIC_FORCE_REFRESH_CHAT = 'force_refresh_chat';
export const EVENT_TOPIC_FORCE_REFRESH_CHAT_LIST = 'force_refresh_chat_list';
export const EVENT_TOPIC_VOICE_RECORD_STARTING = 'voice_record_starting';
export const EVENT_TOPIC_FOCUS_MESSAGE_INPUT = 'focus_message_input';
export const EVENT_TOPIC_RELOAD_BUSINESS_PROFILE_PHOTO =
	'reload_business_profile_photo';
export const EVENT_TOPIC_USER_AVAILABILITY = 'user_availability';
export const EVENT_TOPIC_CONTACT_SAVED_NAME = 'contact_saved_name';
export const EVENT_TOPIC_CONTACT_MARKETING_PREFERENCE =
	'contact_marketing_preference';
export const EVENT_TOPIC_WHATSAPP_GROUP_UPDATE = 'whatsapp_group_update';

export const WS_EVENT_TYPE_WABA = 'waba_webhook';
export const WS_EVENT_TYPE_GETCHAT = 'getchat_webhook';

// Cloud API webhook change fields for outbound message echoes
export const WEBHOOK_FIELD_MESSAGE_ECHOES = 'message_echoes';
export const WEBHOOK_FIELD_SMB_MESSAGE_ECHOES = 'smb_message_echoes';

export const EMOJI_SET = 'facebook';
export const EMOJI_SHEET_SIZE = 64;

export const ATTACHMENT_TYPE_IMAGE = 'image';
export const ATTACHMENT_TYPE_VIDEO = 'video';
export const ATTACHMENT_TYPE_AUDIO = 'audio';
export const ATTACHMENT_TYPE_DOCUMENT = 'document';

export const EMPTY_IMAGE_BASE64 =
	'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/*
 * Calendar formats for moment (and react-moment's `calendar` prop). Moment
 * calls the functions when it formats, so they follow the interface language
 * (i18n.ts keeps moment's locale in step with it). "ll" and "LL" are each
 * locale's own "Jan 2, 2026" and "January 2, 2026".
 */

// "Yesterday" or "Today" in the interface language, as moment literal text
const calendarWord = (word: string) => () =>
	`[${i18next.isInitialized ? String(i18next.t(word)) : word}]`;

// Our English wording, with a 24-hour clock. In other languages moment's own
// phrasing for the language ("hoy a las 15:45", "dün 15:45"), whose grammar a
// translated "at" could not follow, starting with a capital as ours does.
// Moment calls these with the date as `this` (Spanish picks "a la" or "a las"
// by its hour), which its CalendarSpec type leaves out.
const calendarPhrase = (
	key: 'sameDay' | 'lastDay' | 'lastWeek',
	english: string
): CalendarSpecVal =>
	function (this: Moment, now?: Moment) {
		const locale = this.locale();
		if (locale === 'en') {
			return english;
		}
		return this.localeData()
			.calendar(key, this, now ?? moment())
			.replace(
				/^\[(.)/,
				(_match, first: string) => '[' + first.toLocaleUpperCase(locale)
			);
	} as unknown as CalendarSpecVal;

export const CALENDAR_NORMAL: CalendarSpec = {
	lastDay: calendarPhrase('lastDay', '[Yesterday at] H:mm'),
	sameDay: calendarPhrase('sameDay', '[Today at] H:mm'),
	lastWeek: calendarPhrase('lastWeek', 'dddd [at] H:mm'),
	sameElse: 'LL',
};

export const CALENDAR_SHORT: CalendarSpec = {
	lastDay: calendarWord('Yesterday'),
	sameDay: 'H:mm',
	lastWeek: 'dddd',
	sameElse: 'll',
};

export const CALENDAR_SHORT_DAYS: CalendarSpec = {
	lastDay: calendarWord('Yesterday'),
	sameDay: calendarWord('Today'),
	lastWeek: 'dddd',
	sameElse: 'LL',
};

export const AXIOS_ERROR_CODE_TIMEOUT = 'ECONNABORTED';

export const CONTACTS_TEMP_LIMIT = 100;

export const FORM_VALIDATION_ERROR = 'FORM_VALIDATION_ERROR';

export const COMMAND_SAVED_RESPONSE = '/quickreply';
export const COMMAND_SAVED_RESPONSE_ALIAS = '/q';

// Previous naming, still accepted so existing users are not broken,
// but no longer suggested in the quick actions menu
export const COMMAND_SAVED_RESPONSE_LEGACY = '/response';
export const COMMAND_SAVED_RESPONSE_LEGACY_ALIAS = '/r';

export const COMMAND_TEMPLATE = '/template';
export const COMMAND_TEMPLATE_ALIAS = '/t';

export const COMMAND_ASSIGN = '/assign';
export const COMMAND_ASSIGN_ALIAS = '/a';

export const COMMAND_SEARCH = '/search';
export const COMMAND_SEARCH_ALIAS = '/s';
