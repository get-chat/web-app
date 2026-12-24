import { SavedResponse } from '@src/types/savedResponses';
import { Person } from '@src/types/persons';
import { CurrentTenant } from '@src/types/tenants';
import { User } from '@src/types/users';
import { getPersonName } from '@src/helpers/PersonHelper';
import { isPhoneNumber, prepareWaId } from '@src/helpers/PhoneNumberHelper';
import { getUserDisplayName } from '@src/helpers/ChatNoteHelper';

// A variable of a quick reply, e.g. {{contact.name}}. {{1}} is not one.
const VARIABLE_PATTERN = /\{\{\s*([a-z][a-z0-9_.]*)\s*\}\}/g;

// What must not be sent: any other text in double braces too, as it may be a
// mistyped variable, e.g. {{Contact name}}
const UNFILLED_PATTERN = /\{\{\s*(?!\d+\s*\}\})([^{}\s][^{}]*?)\s*\}\}/g;

/** The variables that are filled in when a quick reply is inserted */
export const SAVED_RESPONSE_VARIABLES = [
	'contact.name',
	'contact.first_name',
	'agent.name',
	'inbox.name',
] as const;

export type VariableValues = { [name: string]: string | undefined };

export const formatVariable = (name: string) => `{{${name}}}`;

/** The names of the variables left in the text, each once */
export const findVariables = (text: string): string[] => [
	...new Set([...text.matchAll(UNFILLED_PATTERN)].map((match) => match[1])),
];

/** Where the variables left in the text are */
export const findVariableRanges = (text: string) =>
	[...text.matchAll(UNFILLED_PATTERN)].map((match) => ({
		start: match.index ?? 0,
		end: (match.index ?? 0) + match[0].length,
	}));

/** The text with its variables filled in: one without a value stays as it is */
export const fillVariables = (text: string, values: VariableValues) =>
	text.replace(
		VARIABLE_PATTERN,
		(variable, name: string) => values[name] || variable
	);

// The API gives an inbox without a name its phone number, or its id
const getInboxName = (tenant: CurrentTenant | undefined) =>
	tenant && tenant.name !== tenant.phone_number && tenant.name !== tenant.id
		? tenant.name
		: undefined;

// The API gives a contact without a name their phone number, or their BSUID
const getContactName = (person: Partial<Person> | undefined) => {
	const name = getPersonName(person)?.trim();
	return isPhoneNumber(prepareWaId(name)) ||
		name === person?.wa_id ||
		name === person?.bsuid
		? undefined
		: name;
};

export const getVariableValues = ({
	person,
	isGroup,
	agent,
	tenant,
}: {
	person: Partial<Person> | undefined;
	isGroup: boolean;
	agent: User | undefined;
	tenant: CurrentTenant | undefined;
}): VariableValues => {
	// A group is no person to greet by name
	const contactName = isGroup ? undefined : getContactName(person);
	return {
		'contact.name': contactName,
		'contact.first_name': contactName?.split(/\s+/)[0],
		'agent.name': getUserDisplayName(agent),
		'inbox.name': getInboxName(tenant),
	};
};

/**
 * Whether every {{ is closed by a }} before the next {{, and every }} has a {{
 * before it. The API refuses any other text.
 */
export const hasBalancedBraces = (text: string) => {
	let isOpen = false;
	for (const [braces] of text.matchAll(/\{\{|\}\}/g)) {
		if (isOpen === (braces === '{{')) return false;
		isOpen = !isOpen;
	}
	return !isOpen;
};

const includes = (value: string | null | undefined, needle: string) =>
	Boolean(value?.toLowerCase().includes(needle));

/** Whether the title or the text contains `query` */
export const matchesTitleOrText = (
	savedResponse: SavedResponse,
	query: string
) => {
	const needle = query.trim().toLowerCase();
	return (
		includes(savedResponse.title, needle) ||
		includes(savedResponse.text, needle)
	);
};

/** The search of the quick replies panel; "/greet" finds the shortcut too */
export const searchSavedResponses = (
	savedResponses: SavedResponse[],
	search: string
) => {
	const needle = search.trim().toLowerCase();
	return savedResponses.filter(
		(savedResponse) =>
			matchesTitleOrText(savedResponse, needle) ||
			includes(savedResponse.shortcut, needle.replace(/^\//, '')) ||
			includes(savedResponse.category, needle)
	);
};

export interface SavedResponseGroup {
	// None for the replies without a category
	category: string | undefined;
	savedResponses: SavedResponse[];
}

/**
 * The quick replies by category, in alphabetical order, those without one
 * last. In each, the replies in `language` come first, then the ones that name
 * no language, and otherwise the order stays.
 */
export const groupSavedResponses = (
	savedResponses: SavedResponse[],
	language: string
): SavedResponseGroup[] => {
	const rank = (savedResponse: SavedResponse) => {
		if (savedResponse.language === language) return 0;
		return savedResponse.language ? 2 : 1;
	};
	const groups = new Map<string, SavedResponse[]>();
	savedResponses.forEach((savedResponse) => {
		const category = savedResponse.category ?? '';
		groups.set(category, [...(groups.get(category) ?? []), savedResponse]);
	});
	return [...groups.entries()]
		.sort(([a], [b]) => {
			if (!a || !b) return a ? -1 : 1;
			return a.localeCompare(b, language);
		})
		.map(([category, items]) => ({
			category: category || undefined,
			savedResponses: items.sort((a, b) => rank(a) - rank(b)),
		}));
};

/** The categories in use, in alphabetical order */
export const getCategories = (savedResponses: SavedResponse[]) =>
	[
		...new Set(savedResponses.map(({ category }) => category).filter(Boolean)),
	].sort() as string[];
