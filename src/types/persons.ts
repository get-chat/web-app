import { ContactWabaPayload, PhoneNumberDescribed } from '@src/types/contacts';

export interface Person {
	wa_id: string;
	// Business-Scoped User ID, set when the contact hides their phone number.
	bsuid?: string | null;
	// Null for username-only (BSUID) contacts.
	phone_number?: string | null;
	waba_payload: ContactWabaPayload;
	// The name the business saved for this number in the WhatsApp Business app
	// address book (Coexistence). Read-only; null when it saved none.
	// Read it via getPersonName() rather than the profile name directly.
	saved_name?: string | null;
	// Of the name getPersonName() shows: the API computes them from the saved
	// name when there is one
	initials: string;
	last_message_timestamp: number;
	// POSIX timestamp (seconds) after which a non-template message is rejected
	// with HTTP 453. The effective customer care messaging window as computed by
	// the API: never null there.
	// Read it via getMessagingWindowExpiresAt() instead of assuming a duration.
	messaging_window_expires_at?: number;
	// What opened the conversation, as reported by Meta alongside the window:
	// `service`, `marketing`, `utility`, `authentication`, or
	// `referral_conversion` for a Click-to-WhatsApp (CTWA) ad. Null when unknown.
	messaging_window_origin?: string | null;
	resolved: boolean;
	// The customer opted out of marketing messages from this business: in
	// WhatsApp (or a marketing template to them failed with 131050), or by
	// writing an opt-out keyword of the chat settings. Read-only. MARKETING
	// templates do not reach them (WhatsApp drops them, or the API refuses them
	// for a keyword opt-out); everything else still does.
	marketing_opt_out?: boolean;
	// The business blocked this customer from messaging it (WhatsApp's
	// /block_users). Read-only: change it with blockContact() / unblockContact().
	blocked: boolean;
}

// What changed a customer's marketing opt-out: Meta's `user_preferences`
// webhook (stop or resume in WhatsApp), a marketing template that failed with
// 131050, or an opt-out or opt-in keyword they wrote
export type MarketingPreferenceSource =
	| 'user_preferences'
	| 'error_131050'
	| 'keyword';

// A chat whose customer opted out of marketing messages, or back in
export interface ContactMarketingPreference {
	wa_id: string;
	// Set when the customer hides their number; `wa_id` is then the BSUID too
	bsuid: string | null;
	marketing_opt_out: boolean;
	source: MarketingPreferenceSource;
	// POSIX seconds
	timestamp: number;
}

// A chat whose saved name the WhatsApp Business app address book (Coexistence)
// changed. A null `saved_name` means the business removed the entry.
export interface ContactSavedName {
	wa_id: string;
	saved_name: string | null;
	// What the API now shows for the contact (`/contacts/` `name`), and its
	// initials: the profile name's again once the saved name is gone
	name: string;
	initials: string;
}

export interface FetchPersonsRequest {
	limit?: number;
	offset?: number;
	search?: string;
}

export interface Recipient {
	name?: string;
	initials?: string;
	avatar?: string;
	phone_numbers: PhoneNumberDescribed[];
	provider?: string;
}

export type PersonList = {
	[key: string]: Person;
};
