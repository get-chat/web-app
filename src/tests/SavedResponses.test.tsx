import React, { useState } from 'react';
import {
	act,
	fireEvent,
	render,
	renderHook,
	screen,
	waitFor,
} from '@testing-library/react';
import PubSub from 'pubsub-js';
import { TestProviders } from '@src/__mocks__/test-utils';
import api from '@src/api/axiosInstance';
import { createMessage } from '@src/api/messagesApi';
import {
	fetchAllSavedResponses,
	updateSavedResponse,
} from '@src/api/savedResponsesApi';
import ChatFooter from '@src/components/ChatFooter';
import useChat from '@src/components/Main/Chat/ChatView/useChat';
import useQuickActionsMenu from '@src/components/QuickActionsMenu/useQuickActionsMenu';
import SavedResponseList from '@src/components/SavedResponseList';
import SavedResponseDialog from '@src/components/SavedResponseList/SavedResponseDialog';
import { EVENT_TOPIC_INSERT_INTO_COMPOSER } from '@src/Constants';
import {
	fillVariables,
	findVariables,
	getVariableValues,
	groupSavedResponses,
	hasBalancedBraces,
	searchSavedResponses,
} from '@src/helpers/SavedResponseHelper';
import { SavedResponse } from '@src/types/savedResponses';
import '@src/i18n';

/** Quick replies: shortcuts, categories, languages and variables (GC-83) */

jest.mock('pubsub-js', () => jest.requireActual('pubsub-js'));
// The real one: i18next must leave the {{variables}} alone
jest.mock('react-i18next', () => jest.requireActual('react-i18next'));
const mockState: any = {};
const mockDraft: { current?: string } = {};
jest.mock('@src/store/hooks', () => ({
	useAppSelector: (selector: (state: any) => unknown) => selector(mockState),
	useAppDispatch: () => jest.fn(),
}));
jest.mock('@src/helpers/StorageHelper', () => ({
	getMessageDraft: () => mockDraft.current,
	storeMessageDraft: jest.fn(),
	removeMessageDraft: jest.fn(),
}));
jest.mock('@src/api/axiosInstance', () => ({
	__esModule: true,
	default: {
		get: jest.fn(),
		post: jest.fn(),
		patch: jest.fn(),
		delete: jest.fn(),
	},
}));
jest.mock('@src/api/messagesApi', () => ({ createMessage: jest.fn() }));
jest.mock('@src/hooks/useIsUserActionsRestricted', () => ({
	useIsUserActionsRestricted: () => false,
}));
jest.mock('@src/hooks/useIsDirectSendEnabled', () => ({
	useIsDirectSendEnabled: () => false,
}));
jest.mock('emoji-mart', () => ({
	Emoji: () => '',
	NimblePicker: () => null,
	getEmojiDataFromNative: () => null,
}));
jest.mock('@src/components/ContactsModal', () => () => null);
jest.mock('@src/components/LocationModal', () => () => null);
jest.mock('@src/components/VoiceRecord', () => () => null);
jest.mock('@src/components/QuickActionsMenu', () => (props: any) => (
	<div data-testid="quick-actions-menu">{props.typedCommand}</div>
));

const reply = (id: number, fields: Partial<SavedResponse>): SavedResponse => ({
	id,
	text: `Text ${id}`,
	created_by: 1,
	timestamp: 1000 - id,
	title: null,
	shortcut: null,
	category: null,
	language: null,
	updated_at: null,
	...fields,
});

const WA_ID = '905383192532';

beforeEach(() => {
	jest.clearAllMocks();
	mockDraft.current = undefined;
	Object.assign(mockState, {
		UI: {},
		savedResponses: { value: [] },
		templates: { value: {} },
		users: { value: {} },
		pendingMessages: { value: [] },
		currentUser: { value: { id: 1, username: 'sara' } },
		currentTenant: { value: undefined },
		groups: { value: {} },
	});
	window.displayCustomError = jest.fn();
	window.displaySuccess = jest.fn();
});

describe('Variables', () => {
	const values = (person: any, tenant?: any, isGroup = false) =>
		getVariableValues({
			person,
			isGroup,
			agent: { username: 'sara', first_name: 'Sara', last_name: 'Ali' } as any,
			tenant,
		});
	const person = { waba_payload: { profile: { name: 'Omar Said Hadi' } } };
	const TEXT =
		'{{contact.name}}|{{ contact.first_name }}|{{agent.name}}|{{inbox.name}}|{{1}}|{{order.id}}';

	it('fills in what the chat knows and leaves the rest', () => {
		const tenant = { id: 'abc', name: 'Petrol', phone_number: '4930' };
		expect(fillVariables(TEXT, values(person, tenant))).toBe(
			'Omar Said Hadi|Omar|Sara Ali|Petrol|{{1}}|{{order.id}}'
		);
	});

	it('prefers the name saved for the contact', () => {
		expect(
			fillVariables(
				'{{contact.name}}',
				values({ ...person, saved_name: 'Mr. Hadi' })
			)
		).toBe('Mr. Hadi');
	});

	it.each([
		['a contact without a name', values({ wa_id: WA_ID }), 'contact.name'],
		[
			'a contact named after their number',
			values({
				wa_id: WA_ID,
				waba_payload: { profile: { name: `+${WA_ID}` } },
			}),
			'contact.name',
		],
		[
			'a contact saved under a formatted number',
			values({ ...person, saved_name: '+90 (538) 319-25-32' }),
			'contact.first_name',
		],
		[
			'a contact named after their BSUID',
			values({
				wa_id: WA_ID,
				bsuid: 'US.13491208655302741918',
				waba_payload: { profile: { name: 'US.13491208655302741918' } },
			}),
			'contact.name',
		],
		['a WhatsApp group', values(person, undefined, true), 'contact.first_name'],
		[
			'an inbox named after its number',
			values(person, { id: 'abc', name: '4930', phone_number: '4930' }),
			'inbox.name',
		],
		[
			'an inbox named after its id',
			values(person, { id: 'abc', name: 'abc', phone_number: '' }),
			'inbox.name',
		],
	])('keeps the variable for %s', (_name, variableValues, variable) => {
		expect(fillVariables(`{{${variable}}}`, variableValues)).toBe(
			`{{${variable}}}`
		);
	});

	it('inserts a name with $ characters as it is', () => {
		expect(
			fillVariables('{{contact.name}}', { 'contact.name': "A$&B$'" })
		).toBe("A$&B$'");
	});

	it('finds each variable once', () => {
		expect(findVariables('{{a}} {{ a }} {{b.c}} {{1}} {{ }} {x}')).toEqual([
			'a',
			'b.c',
		]);
	});

	it('finds mistyped ones', () => {
		expect(findVariables('{{Contact.name}} {{ first name }}')).toEqual([
			'Contact.name',
			'first name',
		]);
	});

	it.each([
		['Hi {{contact.name}}', true],
		['No braces } {', true],
		['{{contact.name', false],
		['contact.name}}', false],
		['{{a {{b}}', false],
		['}}{{', false],
	])('checks the braces of %s', (text, isBalanced) => {
		expect(hasBalancedBraces(text)).toBe(isBalanced);
	});
});

describe('Lists', () => {
	const replies = [
		reply(1, { category: 'Orders' }),
		reply(2, { category: 'Greetings', language: 'es', title: 'Hola' }),
		reply(3, { category: 'Greetings', shortcut: 'greet' }),
		reply(4, { category: 'Greetings', language: 'ar' }),
		reply(5, {}),
	];

	it('groups by category with the language of the agent first', () => {
		expect(
			groupSavedResponses(replies, 'ar').map(({ category, savedResponses }) => [
				category,
				savedResponses.map(({ id }) => id),
			])
		).toEqual([
			['Greetings', [4, 3, 2]],
			['Orders', [1]],
			[undefined, [5]],
		]);
	});

	it.each([
		['hola', [2]],
		['/greet', [3]],
		['orders', [1]],
		['text 5', [5]],
	])('searches %s', (search, ids) => {
		expect(searchSavedResponses(replies, search).map(({ id }) => id)).toEqual(
			ids
		);
	});

	it('loads more than the first 100', async () => {
		const all = Array.from({ length: 250 }, (_, index) => reply(index + 1, {}));
		(api.get as jest.Mock).mockImplementation(
			async (_url: string, { params: { limit, offset } }: any) => ({
				data: {
					count: all.length,
					next: offset + limit < all.length ? 'next' : null,
					results: all.slice(offset, offset + limit),
				},
			})
		);
		expect(await fetchAllSavedResponses()).toEqual(all);
		expect(api.get).toHaveBeenCalledTimes(3);
	});
});

describe('Picker', () => {
	const commands = (input: string) =>
		renderHook(() =>
			useQuickActionsMenu({ input, isExpired: false })
		).result.current.data.map(
			(item) => item.customActionCommand ?? item.command
		);

	it('orders by shortcut, commands, templates, then title and text', () => {
		mockState.savedResponses.value = [
			reply(1, { text: 'We assign you to a colleague' }),
			reply(2, { shortcut: 'assignment' }),
			reply(3, { shortcut: 'other', title: 'Assigned' }),
		];
		mockState.templates.value = {
			a: { name: 'assigned_agent', components: [], language: 'en' },
		};
		const found = commands('assign');
		expect(found[0]).toBe('/assign');
		expect(found.slice(-4)).toEqual([
			'/quickreply 2',
			'/template assigned_agent',
			'/quickreply 1',
			'/quickreply 3',
		]);
	});

	it('takes the start of a shortcut, not a command with its last letters', () => {
		mockState.savedResponses.value = [reply(1, { shortcut: 'greet' })];
		expect(commands('gre')).toEqual(['/quickreply 1']);
	});

	it('puts the exact shortcut first, so Enter takes it', () => {
		mockState.savedResponses.value = [
			reply(1, { shortcut: 'greeting' }),
			reply(2, { text: 'We greet you' }),
			reply(3, { shortcut: 'greet' }),
		];
		expect(commands('greet')).toEqual([
			'/quickreply 3',
			'/quickreply 1',
			'/quickreply 2',
		]);
	});
});

describe('Composer', () => {
	const Harness: React.FC = () => {
		const [, setCount] = useState(0);
		const { input, setInput, sendMessage } = useChat({
			waId: WA_ID,
			isLoaded: true,
			setExpired: jest.fn(),
			handleIfUnauthorized: jest.fn(),
			MESSAGES_PER_PAGE: 30,
		} as any);
		return (
			<TestProviders>
				<ChatFooter
					waId={WA_ID}
					isExpired={false}
					input={input}
					setInput={setInput}
					sendMessage={async (_willQueue: boolean, e: any) => {
						await sendMessage(false, e);
						setCount((count) => count + 1);
					}}
					setSelectedFiles={jest.fn()}
					accept=""
					setAccept={jest.fn()}
					sendHandledChosenFiles={jest.fn()}
					processCommand={jest.fn()}
					isNoteMode={false}
				/>
			</TestProviders>
		);
	};

	const box = () => document.getElementById('typeBox__editable')!;
	const insert = (text: string, waId = WA_ID) =>
		act(() => {
			PubSub.publishSync(EVENT_TOPIC_INSERT_INTO_COMPOSER, { waId, text });
		});
	const pressEnter = async (init = {}) => {
		await act(async () => {
			fireEvent.keyDown(box(), { key: 'Enter', keyCode: 13, ...init });
		});
	};

	beforeEach(() => {
		(createMessage as jest.Mock).mockResolvedValue({ data: { id: '1' } });
	});

	it('takes the quick reply without sending it, then sends it on Enter', async () => {
		render(<Harness />);
		insert('Hello Omar,\nwelcome <b>');
		expect(box().innerHTML).toBe('Hello Omar,<br>welcome &lt;b&gt;');
		await pressEnter({ repeat: true });
		expect(createMessage).not.toHaveBeenCalled();
		await pressEnter();
		expect(createMessage).toHaveBeenCalledWith(
			expect.objectContaining({ text: { body: 'Hello Omar,\nwelcome <b>' } })
		);
	});

	it('does not send a variable that is not filled in, and names it', async () => {
		render(<Harness />);
		insert('Hello {{contact.name}}, order {{order.id}}');
		expect(screen.getByTestId('unfilled-variables')).toHaveTextContent(
			'Fill in before sending: {{contact.name}}, {{order.id}}'
		);
		expect(
			document.querySelector('[data-test-id="send-message-button"]')
		).toBeDisabled();
		await pressEnter();
		expect(createMessage).not.toHaveBeenCalled();
		expect(window.displayCustomError).toHaveBeenCalledWith(
			'Fill in before sending: {{contact.name}}, {{order.id}}'
		);
	});

	it('leaves the composer of another chat alone', () => {
		render(<Harness />);
		insert('Hello', '491511234567');
		expect(box().innerHTML).toBe('');
	});

	it('goes after what was typed when the cursor is elsewhere', () => {
		render(<Harness />);
		insert('One moment. ');
		// As Chrome does: focusing the composer puts the cursor at its start
		window.getSelection()!.removeAllRanges();
		const focus = jest.spyOn(box(), 'focus').mockImplementation(() => {
			const selection = window.getSelection()!;
			if (selection.anchorNode && box().contains(selection.anchorNode)) return;
			selection.collapse(box(), 0);
		});
		insert('Hello');
		focus.mockRestore();
		expect(box()).toHaveTextContent('One moment. Hello');
	});

	it('opens the menu for a typed slash and takes it out', async () => {
		render(<Harness />);
		box().innerHTML = '/gr';
		fireEvent.input(box());
		expect(await screen.findByTestId('quick-actions-menu')).toHaveTextContent(
			'gr'
		);
		expect(box().innerHTML).toBe('');
	});

	it('opens the menu for a command typed over such a quick reply', async () => {
		render(<Harness />);
		insert('/start is our bot command');
		box().innerHTML = '/';
		fireEvent.input(box());
		expect(await screen.findByTestId('quick-actions-menu')).toBeInTheDocument();
	});

	it('keeps a draft that begins with a slash', () => {
		mockDraft.current = '/start is our bot command';
		render(<Harness />);
		expect(screen.queryByTestId('quick-actions-menu')).toBeNull();
		expect(box()).toHaveTextContent('/start is our bot command');
	});

	it('keeps a quick reply that begins with a slash', () => {
		render(<Harness />);
		insert('/start is our bot command');
		expect(screen.queryByTestId('quick-actions-menu')).toBeNull();
		insert(' now');
		expect(screen.queryByTestId('quick-actions-menu')).toBeNull();
		expect(box()).toHaveTextContent('/start is our bot command now');
	});
});

describe('Panel', () => {
	it('inserts the quick reply', async () => {
		const greeting = reply(1, { title: 'Greeting', shortcut: 'greet' });
		mockState.savedResponses.value = [greeting];
		(api.get as jest.Mock).mockResolvedValue({
			data: { next: null, results: [] },
		});
		const insertSavedResponse = jest.fn();
		await act(async () => {
			render(
				<TestProviders>
					<SavedResponseList
						insertSavedResponse={insertSavedResponse}
						isExiting={false}
						onAnimationEnd={jest.fn()}
					/>
				</TestProviders>
			);
		});
		expect(screen.getByText('/greet')).toBeInTheDocument();
		fireEvent.click(screen.getByLabelText('Insert'));
		expect(insertSavedResponse).toHaveBeenCalledWith(greeting);
	});
});

describe('Dialog', () => {
	const saved = reply(7, { text: 'Hi', title: 'Greeting', shortcut: 'greet' });
	const open = (savedResponse?: SavedResponse) => {
		const props = { onClose: jest.fn(), onSaved: jest.fn() };
		render(
			<TestProviders>
				<SavedResponseDialog
					savedResponse={savedResponse}
					categories={['Orders']}
					{...props}
				/>
			</TestProviders>
		);
		return props;
	};
	const change = (label: string, value: string) =>
		fireEvent.change(screen.getByLabelText(label), { target: { value } });
	const save = () => fireEvent.click(screen.getByText('Save'));

	it('sends only the changed fields, and null for a cleared one', async () => {
		(api.patch as jest.Mock).mockResolvedValue({ data: saved });
		const { onSaved, onClose } = open(saved);
		change('Shortcut', '/Hello');
		change('Title', '');
		save();
		await waitFor(() => expect(onClose).toHaveBeenCalled());
		expect(api.patch).toHaveBeenCalledWith('/saved_responses/7/', {
			shortcut: 'hello',
			title: null,
		});
		expect(onSaved).toHaveBeenCalled();
	});

	it('creates one', async () => {
		(api.post as jest.Mock).mockResolvedValue({ data: saved });
		const { onSaved } = open();
		change('Text', 'Hi {{contact.name}}');
		change('Category', 'Orders');
		save();
		await waitFor(() => expect(onSaved).toHaveBeenCalled());
		expect(api.post).toHaveBeenCalledWith('/saved_responses/', {
			text: 'Hi {{contact.name}}',
			category: 'Orders',
		});
	});

	it('inserts a variable at the cursor of a text with CRLF', async () => {
		(api.patch as jest.Mock).mockResolvedValue({ data: saved });
		const { onClose } = open(
			reply(7, { text: 'Hello\r\nyour order\r\nis ready' })
		);
		const textarea = screen.getByLabelText('Text') as HTMLTextAreaElement;
		textarea.setSelectionRange(textarea.value.length, textarea.value.length);
		fireEvent.click(screen.getByText('{{agent.name}}'));
		save();
		await waitFor(() => expect(onClose).toHaveBeenCalled());
		expect(api.patch).toHaveBeenCalledWith('/saved_responses/7/', {
			text: 'Hello\nyour order\nis ready{{agent.name}}',
		});
	});

	it('keeps the cursor after a variable inserted mid-text', () => {
		open(reply(7, { text: 'Hello , your order is ready' }));
		const textarea = screen.getByLabelText('Text') as HTMLTextAreaElement;
		textarea.setSelectionRange(6, 6);
		fireEvent.click(screen.getByText('{{contact.first_name}}'));
		fireEvent.click(screen.getByText('{{agent.name}}'));
		const inserted = 'Hello {{contact.first_name}}{{agent.name}}';
		expect(textarea.value).toBe(`${inserted}, your order is ready`);
		expect(textarea.selectionStart).toBe(inserted.length);
		expect(textarea.selectionEnd).toBe(inserted.length);
	});

	it('stays open until it is saved', async () => {
		let finish: (value: unknown) => void = () => undefined;
		(api.patch as jest.Mock).mockReturnValue(
			new Promise((resolve) => (finish = resolve))
		);
		const { onClose } = open(saved);
		change('Title', 'Welcome');
		save();
		fireEvent.click(screen.getByText('Cancel'));
		fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
		expect(onClose).not.toHaveBeenCalled();
		await act(async () => finish({ data: saved }));
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	it('refuses braces that are not closed', () => {
		open(saved);
		change('Text', 'Hi {{contact.name');
		save();
		expect(
			screen.getByText('Write a variable with two curly braces on each side.')
		).toBeInTheDocument();
		expect(api.patch).not.toHaveBeenCalled();
	});

	it('shows why the API refused a field', async () => {
		const reason = 'Another saved response already uses this shortcut.';
		(api.patch as jest.Mock).mockRejectedValue({
			response: { status: 400, data: { shortcut: [reason] } },
		});
		jest.spyOn(console, 'error').mockImplementation(() => undefined);
		const { onClose } = open(saved);
		change('Shortcut', 'orders');
		save();
		expect(await screen.findByText(reason)).toBeInTheDocument();
		expect(onClose).not.toHaveBeenCalled();
	});

	it('updates through PATCH', async () => {
		(api.patch as jest.Mock).mockResolvedValue({ data: saved });
		expect(await updateSavedResponse(7, { title: 'x' })).toEqual(saved);
	});
});
