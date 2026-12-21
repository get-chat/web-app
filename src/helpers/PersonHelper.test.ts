import {
	applyContactMarketingPreference,
	canBlockPerson,
	getBlockErrorMessage,
	applyContactSavedName,
	applyContactSavedNames,
	getPersonName,
	isMarketingTemplateBlocked,
	isPersonExpired,
	mergeMessagingWindow,
} from '@src/helpers/PersonHelper';
import { ContactMarketingPreference, Person } from '@src/types/persons';

/**
 * `isPersonExpired` drives the chat header (greyed-out avatar and the
 * "Expired" indicator) from a person payload rather than a chat one, but it is
 * the same messaging window: `PersonSerializer` is what `ChatSerializer`
 * embeds, so both carry `messaging_window_expires_at`.
 *
 * See the note in ChatHelper.test.ts for the contract.
 */

const HOUR = 60 * 60;
const DAY = 24 * HOUR;

const nowInSeconds = () => Math.floor(Date.now() / 1000);

interface PersonWindow {
	last_message_timestamp: number;
	messaging_window_expires_at?: number;
	messaging_window_origin?: string | null;
}

const buildPerson = (window: PersonWindow): Person =>
	({
		wa_id: '905383192532',
		waba_payload: {
			profile: { name: 'Konrad' },
			wa_id: '905383192532',
		},
		initials: 'K',
		resolved: false,
		...window,
	} as unknown as Person);

describe('isPersonExpired', () => {
	it('keeps the person open while the API window is in the future', () => {
		const person = buildPerson({
			last_message_timestamp: nowInSeconds() - 3 * DAY,
			messaging_window_expires_at: nowInSeconds() + 4 * DAY,
			messaging_window_origin: 'referral_conversion',
		});

		expect(isPersonExpired(person)).toBe(false);
	});

	it('is still open at the exact expiry second, like the backend 453 check', () => {
		const person = buildPerson({
			last_message_timestamp: nowInSeconds() - 3 * DAY,
			messaging_window_expires_at: nowInSeconds(),
		});

		expect(isPersonExpired(person)).toBe(false);
	});

	it('is expired once the window has passed', () => {
		const person = buildPerson({
			last_message_timestamp: nowInSeconds() - 8 * DAY,
			messaging_window_expires_at: nowInSeconds() - 1 * HOUR,
		});

		expect(isPersonExpired(person)).toBe(true);
	});

	it('treats a payload without the window as closed', () => {
		expect(
			isPersonExpired(
				buildPerson({ last_message_timestamp: nowInSeconds() - 2 * HOUR })
			)
		).toBe(true);
	});

	it('treats a missing person as expired', () => {
		expect(isPersonExpired(undefined)).toBe(true);
	});
});

describe('mergeMessagingWindow', () => {
	const contactWithWindow = {
		wa_id: '905383192532',
		messaging_window_expires_at: nowInSeconds() + 4 * DAY,
		messaging_window_origin: 'referral_conversion',
	} as unknown as Person;

	it('reopens a stale contact from the window a message brought with it', () => {
		// What the WebSocket delivers: an incoming message whose embedded
		// contact carries the window the backend has just recomputed.
		const stale = buildPerson({
			last_message_timestamp: nowInSeconds() - 3 * DAY,
			messaging_window_expires_at: nowInSeconds() - 2 * DAY,
		});
		expect(isPersonExpired(stale)).toBe(true);

		const merged = mergeMessagingWindow(stale, contactWithWindow);

		expect(merged.messaging_window_expires_at).toBe(
			contactWithWindow.messaging_window_expires_at
		);
		expect(merged.messaging_window_origin).toBe('referral_conversion');
		expect(isPersonExpired(merged)).toBe(false);
	});

	it('keeps every other field of the target', () => {
		const person = buildPerson({
			last_message_timestamp: nowInSeconds() - 3 * DAY,
		});

		const merged = mergeMessagingWindow(person, contactWithWindow);

		expect(merged.wa_id).toBe(person.wa_id);
		expect(merged.initials).toBe(person.initials);
		expect(merged.last_message_timestamp).toBe(person.last_message_timestamp);
	});

	it('leaves the target untouched when the payload carries no window', () => {
		const person = buildPerson({
			last_message_timestamp: nowInSeconds() - 3 * DAY,
			messaging_window_expires_at: nowInSeconds() + 1 * HOUR,
		});

		// An envelope-derived message has no contact at all, and an older
		// Inbox sends one without the window fields
		expect(mergeMessagingWindow(person, undefined)).toBe(person);
		expect(
			mergeMessagingWindow(person, { wa_id: '905383192532' } as Person)
		).toBe(person);
	});

	it('clears a stale origin when the new window has none', () => {
		const person = buildPerson({
			last_message_timestamp: nowInSeconds() - 3 * DAY,
			messaging_window_expires_at: nowInSeconds() - 2 * DAY,
			messaging_window_origin: 'referral_conversion',
		});

		const merged = mergeMessagingWindow(person, {
			messaging_window_expires_at: nowInSeconds() + 1 * HOUR,
		} as Person);

		expect(merged.messaging_window_origin).toBeNull();
	});
});

/**
 * A Coexistence inbox receives the WhatsApp Business app address book, and a
 * chat shows the name the business saved for the number over the one the
 * contact picked for their own profile.
 */
describe('getPersonName', () => {
	const person = buildPerson({ last_message_timestamp: nowInSeconds() });

	it('prefers the saved name', () => {
		expect(getPersonName({ ...person, saved_name: 'Konrad (Supplier)' })).toBe(
			'Konrad (Supplier)'
		);
	});

	it('falls back to the profile name without a saved name', () => {
		expect(getPersonName(person)).toBe('Konrad');
		expect(getPersonName({ ...person, saved_name: null })).toBe('Konrad');
		expect(getPersonName({ ...person, saved_name: '' })).toBe('Konrad');
	});

	it('tolerates a missing person', () => {
		expect(getPersonName(undefined)).toBeUndefined();
	});
});

describe('applyContactSavedName', () => {
	const person = buildPerson({ last_message_timestamp: nowInSeconds() });

	it('applies the saved name and initials of an event about the contact', () => {
		expect(
			applyContactSavedName(person, [
				{
					wa_id: '905383192532',
					saved_name: 'Jane Doe',
					name: 'Jane Doe',
					initials: 'JD',
				},
			])
		).toEqual({
			...person,
			saved_name: 'Jane Doe',
			initials: 'JD',
		});
	});

	it('returns the contact itself for an event about other contacts', () => {
		expect(
			applyContactSavedName(person, [
				{
					wa_id: '491711234567',
					saved_name: 'Jane Doe',
					name: 'Jane Doe',
					initials: 'JD',
				},
			])
		).toBe(person);
	});
});

describe('applyContactSavedNames', () => {
	const persons = {
		'0': buildPerson({ last_message_timestamp: nowInSeconds() }),
	};

	it('updates the matching contact of a list', () => {
		const next = applyContactSavedNames(persons, [
			{
				wa_id: '905383192532',
				saved_name: 'Jane Doe',
				name: 'Jane Doe',
				initials: 'JD',
			},
		]);

		expect(next['0'].saved_name).toBe('Jane Doe');
		expect(next['0'].initials).toBe('JD');
	});

	it('returns the list itself when nothing in it changed', () => {
		expect(
			applyContactSavedNames(persons, [
				{
					wa_id: '491711234567',
					saved_name: 'Jane Doe',
					name: 'Jane Doe',
					initials: 'JD',
				},
			])
		).toBe(persons);
	});
});

/**
 * `contact_marketing_preference` WebSocket events: the customer opted out of
 * marketing messages or back in, in WhatsApp or by keyword, and the chat
 * header and the template dialog follow live.
 */
describe('applyContactMarketingPreference', () => {
	const person = { wa_id: '905383192532', marketing_opt_out: false };
	const change = (
		fields: Partial<ContactMarketingPreference>
	): ContactMarketingPreference => ({
		wa_id: '905383192532',
		bsuid: null,
		marketing_opt_out: true,
		source: 'user_preferences',
		timestamp: 1766300000,
		...fields,
	});

	it('applies a stop to the contact it concerns', () => {
		expect(applyContactMarketingPreference(person, [change({})])).toEqual({
			wa_id: '905383192532',
			marketing_opt_out: true,
		});
	});

	it('applies a keyword opt-out like one made in WhatsApp', () => {
		expect(
			applyContactMarketingPreference(person, [change({ source: 'keyword' })])
		).toEqual({ wa_id: '905383192532', marketing_opt_out: true });
	});

	it('finds a contact who hides their number by its BSUID', () => {
		const bsuid = 'TR.1234567890123456';
		expect(
			applyContactMarketingPreference({ ...person, wa_id: bsuid }, [
				change({ wa_id: bsuid, bsuid, source: 'keyword' }),
			])
		).toEqual({ wa_id: bsuid, marketing_opt_out: true });
	});

	it('returns the contact itself when the event changes nothing', () => {
		expect(
			applyContactMarketingPreference(person, [
				change({ wa_id: '491711234567' }),
			])
		).toBe(person);
		expect(
			applyContactMarketingPreference(person, [
				change({ marketing_opt_out: false }),
			])
		).toBe(person);
	});
});

describe('isMarketingTemplateBlocked', () => {
	const optedOut = { marketing_opt_out: true };

	it('blocks marketing templates to opted-out contacts', () => {
		expect(
			isMarketingTemplateBlocked(optedOut, { category: 'MARKETING' })
		).toBe(true);
		expect(
			isMarketingTemplateBlocked(optedOut, { category: 'marketing' })
		).toBe(true);
	});

	it('lets other categories and other contacts through', () => {
		expect(isMarketingTemplateBlocked(optedOut, { category: 'UTILITY' })).toBe(
			false
		);
		expect(
			isMarketingTemplateBlocked(
				{ marketing_opt_out: false },
				{
					category: 'MARKETING',
				}
			)
		).toBe(false);
		// Backends without the field
		expect(isMarketingTemplateBlocked({}, { category: 'MARKETING' })).toBe(
			false
		);
		expect(isMarketingTemplateBlocked(optedOut, undefined)).toBe(false);
	});
});

describe('canBlockPerson', () => {
	it('allows a contact with a phone number', () => {
		expect(
			canBlockPerson({ wa_id: '905383192532', phone_number: '905383192532' })
		).toBe(true);
	});

	it('allows a legacy contact whose wa_id is its phone number', () => {
		expect(canBlockPerson({ wa_id: '905383192532', phone_number: null })).toBe(
			true
		);
	});

	it('refuses a username-only (BSUID) contact', () => {
		expect(
			canBlockPerson({ wa_id: 'US.13491208655302741918', phone_number: null })
		).toBe(false);
	});

	it('refuses a WhatsApp group and a missing contact', () => {
		expect(
			canBlockPerson(
				{ wa_id: '905383192532', phone_number: '905383192532' },
				true
			)
		).toBe(false);
		expect(canBlockPerson(undefined)).toBe(false);
	});
});

describe('getBlockErrorMessage', () => {
	const axiosError = (data: any) => ({ response: { data } });

	it("prefers WhatsApp's reason for the contact", () => {
		const error = axiosError({
			block_users: {
				failed_users: [
					{
						input: '48123123122',
						errors: [
							{
								code: 139100,
								message: 'Failed to block/unblock users',
								error_data: {
									details:
										"This contact hasn't engaged with you in the last 24 hours.",
								},
							},
						],
					},
				],
			},
			error: { code: 139100, message: 'Failed to block/unblock users' },
		});
		expect(getBlockErrorMessage(error, 'fallback')).toBe(
			"This contact hasn't engaged with you in the last 24 hours."
		);
	});

	it("uses the API's own reason", () => {
		expect(
			getBlockErrorMessage(
				axiosError({
					reason: 'Block requires a contact with a known phone number.',
				}),
				'fallback'
			)
		).toBe('Block requires a contact with a known phone number.');
	});

	it('uses the first field error on the reason', () => {
		expect(
			getBlockErrorMessage(
				axiosError({ reason: ['This field may not be blank.'] }),
				'fallback'
			)
		).toBe('This field may not be blank.');
	});

	it('skips an empty reason for the next one', () => {
		expect(
			getBlockErrorMessage(
				axiosError({
					block_users: {
						failed_users: [{ errors: [{ error_data: { details: '' } }] }],
					},
					detail: 'Not found.',
				}),
				'fallback'
			)
		).toBe('Not found.');
	});

	it('falls back when there is no reason', () => {
		expect(
			getBlockErrorMessage(axiosError({ error: 'Bad request' }), 'fallback')
		).toBe('fallback');
		expect(getBlockErrorMessage(new Error('Network Error'), 'fallback')).toBe(
			'fallback'
		);
	});
});
