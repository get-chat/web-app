import { useMemo } from 'react';
import { QuickActionType } from '../QuickActionItem/QuickActionType';
import {
	COMMAND_ASSIGN,
	COMMAND_ASSIGN_ALIAS,
	COMMAND_SAVED_RESPONSE,
	COMMAND_SAVED_RESPONSE_ALIAS,
	COMMAND_SEARCH,
	COMMAND_SEARCH_ALIAS,
	COMMAND_TEMPLATE,
	COMMAND_TEMPLATE_ALIAS,
} from '@src/Constants';
import { sortTemplateComponents } from '@src/helpers/TemplateMessageHelper';
import { useAppSelector } from '@src/store/hooks';
import { useTranslation } from 'react-i18next';
import { useIsUserActionsRestricted } from '@src/hooks/useIsUserActionsRestricted';
import { User } from '@src/types/users';
import { SavedResponse } from '@src/types/savedResponses';
import { matchesTitleOrText } from '@src/helpers/SavedResponseHelper';

export type Props = {
	input: string;
	isExpired: boolean;
};

const useQuickActionsMenu = ({ input, isExpired }: Props) => {
	const savedResponses = useAppSelector((state) => state.savedResponses.value);
	const templates = useAppSelector((state) => state.templates.value);
	const users = useAppSelector((state) => state.users.value);

	const isUserActionsRestricted = useIsUserActionsRestricted();

	const { t } = useTranslation();

	const generateCommandString = (item: QuickActionType) => {
		let commandString = item.command;
		if (item.parameters && item.parameters?.length > 0) {
			commandString = commandString + ' ' + item.parameters.join(' ');
		}
		return commandString;
	};

	const startsWithCommand = (command: string, alias: string): boolean => {
		return (
			input.startsWith(command.substring(1)) ||
			input.startsWith(alias.substring(1) + ' ') ||
			input.startsWith(command) ||
			input.startsWith(alias + ' ')
		);
	};

	const data = useMemo(() => {
		const items: QuickActionType[] = [
			...(!isExpired
				? [
						{
							command: COMMAND_SAVED_RESPONSE,
							isStatic: true,
							parameterHint: '<id>',
							description: [
								t('Insert a quick reply'),
								'Alias: ' + COMMAND_SAVED_RESPONSE_ALIAS,
							].join('\n'),
						},
				  ]
				: []),
			{
				command: COMMAND_TEMPLATE,
				isStatic: true,
				parameterHint: '<name>',
				description: [
					t('Send a template message'),
					'Alias: ' + COMMAND_TEMPLATE_ALIAS,
				].join('\n'),
			},
			{
				command: COMMAND_ASSIGN,
				isStatic: true,
				parameterHint: '<name>',
				description: [
					t('Assign this chat'),
					'Alias: ' + COMMAND_ASSIGN_ALIAS,
				].join('\n'),
			},
			{
				command: COMMAND_SEARCH,
				isStatic: true,
				parameterHint: '<message>',
				description: [
					t('Search for a message'),
					'Alias: ' + COMMAND_SEARCH_ALIAS,
				].join('\n'),
			},
		];

		const inputArray = input?.split(' ').filter((e) => e);

		// Templates are stored per name and language; commands are name-based
		const templatesByName = Object.values(templates).filter(
			(template, index, all) =>
				all.findIndex((item) => item.name === template.name) === index
		);

		if (
			!isExpired &&
			startsWithCommand(COMMAND_SAVED_RESPONSE, COMMAND_SAVED_RESPONSE_ALIAS)
		) {
			Object.values(savedResponses).forEach((savedResponse: any) => {
				items.push({
					command: COMMAND_SAVED_RESPONSE,
					isStatic: true,
					parameters: [savedResponse.id?.toString() ?? 'undefined'],
					description: savedResponse.text,
					runCommand: true,
				});
			});
		}

		if (startsWithCommand(COMMAND_TEMPLATE, COMMAND_TEMPLATE_ALIAS)) {
			templatesByName.forEach((template: any) => {
				const descriptionArray = sortTemplateComponents(
					template.components
				).map(
					(comp: any) =>
						comp.type?.toLowerCase() +
						': ' +
						(comp.text ?? comp.format ?? JSON.stringify(comp.buttons))
				);

				items.push({
					command: COMMAND_TEMPLATE,
					isStatic: true,
					parameters: [template.name?.toLowerCase()],
					description: descriptionArray.join('\n'),
					runCommand: true,
				});
			});
		}

		if (startsWithCommand(COMMAND_ASSIGN, COMMAND_ASSIGN_ALIAS)) {
			Object.values(users).forEach((user: User) => {
				items.push({
					command: COMMAND_ASSIGN,
					isStatic: true,
					parameters: [user.username],
					description: [
						'Assign this chat to ' + user.username,
						'User role: ' + user.profile.role,
					].join('\n'),
					runCommand: true,
				});
			});
		}

		if (startsWithCommand(COMMAND_SEARCH, COMMAND_SEARCH_ALIAS)) {
			const searchKeyword = inputArray
				.filter((item, index) => index !== 0)
				.join(' ');
			if (searchKeyword) {
				// Display search option with input key
				items.push({
					command: COMMAND_SEARCH,
					isStatic: true,
					parameters: searchKeyword.split(' '),
					description: t('Search for a message'),
					runCommand: true,
				});
			}
		}

		const query = input.trim().replace(/^\//, '').toLowerCase();

		const isAllowed = (item: QuickActionType) =>
			!isUserActionsRestricted ||
			(item.command !== COMMAND_TEMPLATE &&
				!item.customActionCommand?.startsWith(COMMAND_TEMPLATE + ' '));

		const matchesInput = (item: QuickActionType) =>
			inputArray.every((inputWord, index) => {
				// Check if a word matches
				if (index === 0) {
					return item.command.includes(inputWord);
				}
				return item.parameters?.[index - 1]?.includes(inputWord);
			}) || item.command.includes(query);

		// Dynamic commands: templates
		const templateItems: QuickActionType[] = templatesByName.map(
			(template) => ({
				command: '/' + template.name?.toLowerCase(),
				isStatic: false,
				parameters: [],
				description: t('Send this template'),
				runCommand: true,
				customActionCommand: COMMAND_TEMPLATE + ' ' + template.name,
			})
		);

		// Dynamic commands: saved responses
		const exactShortcut: SavedResponse[] = [];
		const startingShortcuts: SavedResponse[] = [];
		const otherReplies: SavedResponse[] = [];
		if (!isExpired) {
			savedResponses.forEach((savedResponse) => {
				const { shortcut } = savedResponse;
				if (shortcut && shortcut === query) {
					exactShortcut.push(savedResponse);
				} else if (shortcut?.startsWith(query)) {
					startingShortcuts.push(savedResponse);
				} else if (matchesTitleOrText(savedResponse, query)) {
					otherReplies.push(savedResponse);
				}
			});
		}
		const toItem = (savedResponse: SavedResponse): QuickActionType => {
			const { shortcut, title, text } = savedResponse;
			return {
				command: '/' + (shortcut || title || text),
				isStatic: false,
				parameters: [],
				description:
					[shortcut && title, (shortcut || title) && text]
						.filter(Boolean)
						.join('\n') || t('Insert this quick reply'),
				runCommand: true,
				customActionCommand: COMMAND_SAVED_RESPONSE + ' ' + savedResponse.id,
			};
		};

		// The first one runs on Enter
		return [
			...exactShortcut.map(toItem),
			...items.filter(matchesInput),
			...startingShortcuts.map(toItem),
			...templateItems.filter(matchesInput),
			...otherReplies.map(toItem),
		]
			.filter(isAllowed)
			.map((item) => {
				// Two items can have the same name, e.g. a template and a reply
				item.id = [generateCommandString(item), item.customActionCommand]
					.filter(Boolean)
					.join('|');
				return item;
			});
	}, [
		input,
		isExpired,
		isUserActionsRestricted,
		savedResponses,
		templates,
		users,
	]);

	return { data, generateCommandString };
};

export default useQuickActionsMenu;
