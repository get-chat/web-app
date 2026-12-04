import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { TestProviders } from '@src/__mocks__/test-utils';
import ChatHeader from './ChatHeader';
import { Chat } from '@src/types/chats';
import { Person } from '@src/types/persons';
import { ThreadController } from '@src/types/chatHandover';

jest.mock('@src/store/hooks');
jest.mock('@src/api/chatsApi');
// Both read store slices the hooks mock does not provide
jest.mock('@src/components/TagsChip', () => () => null);
jest.mock('@src/components/AssigneeChip', () => () => null);
// Radix menus don't open in jsdom; render the items inline instead
jest.mock('@src/components/ui/dropdown-menu', () => ({
	DropdownMenu: ({ children }: any) => <>{children}</>,
	DropdownMenuTrigger: ({ children }: any) => <>{children}</>,
	DropdownMenuContent: ({ children }: any) => <div>{children}</div>,
	DropdownMenuSeparator: () => <hr />,
	DropdownMenuItem: ({ children, onSelect, disabled, title, ...rest }: any) => (
		<button
			onClick={onSelect}
			disabled={disabled}
			title={title}
			data-testid={rest['data-testid']}
		>
			{children}
		</button>
	),
}));

const person = {
	wa_id: '48123123123',
	waba_payload: { profile: { name: 'Customer' } },
	initials: 'C',
	last_message_timestamp: 0,
	resolved: false,
} as unknown as Person;

const chat = (threadController: ThreadController | null) =>
	({
		wa_id: '48123123123',
		contact: person,
		tags: [],
		assigned_group: null,
		new_messages: 0,
		thread_controller: threadController,
	} as unknown as Chat);

const renderHeader = (
	threadController: ThreadController | null,
	options: {
		isMBALive?: boolean;
		mayMBAAnswer?: boolean;
		onHandBackToAgent?: (() => void) | undefined;
		isHandBackDisabled?: boolean;
	} = {}
) => {
	const {
		isMBALive = true,
		mayMBAAnswer = isMBALive,
		isHandBackDisabled = false,
	} = options;
	// An explicit undefined means the inbox cannot act on chats
	const onHandBackToAgent =
		'onHandBackToAgent' in options ? options.onHandBackToAgent : jest.fn();
	return render(
		<TestProviders>
			<ChatHeader
				chat={chat(threadController)}
				person={person}
				contactProvidersData={{}}
				isChatOnly={false}
				setChatTagsVisible={jest.fn()}
				closeChat={jest.fn()}
				waId="48123123123"
				onBlockedChange={jest.fn()}
				isMBALive={isMBALive}
				mayMBAAnswer={mayMBAAnswer}
				onHandBackToAgent={onHandBackToAgent}
				isHandBackDisabled={isHandBackDisabled}
			/>
		</TestProviders>
	);
};

describe('ChatHeader with Meta Business Agent', () => {
	it('marks a chat the AI agent is answering', () => {
		renderHeader('mba');

		expect(screen.getByText('AI agent')).toBeInTheDocument();
	});

	it('does not mark chats the AI agent is not answering', () => {
		renderHeader('inbox');

		expect(screen.queryByText('AI agent')).not.toBeInTheDocument();
	});

	it('hands a chat the team holds back to the AI agent', () => {
		const onHandBackToAgent = jest.fn();
		renderHeader('inbox', { onHandBackToAgent });

		fireEvent.click(screen.getByText('Hand back to AI agent'));

		expect(onHandBackToAgent).toHaveBeenCalledTimes(1);
	});

	it('disables the hand-back while messages are still being sent', () => {
		const onHandBackToAgent = jest.fn();
		renderHeader('inbox', { onHandBackToAgent, isHandBackDisabled: true });

		const item = screen.getByTestId('hand-back-menu-item');
		expect(item).toBeDisabled();
		// Shown in the item: a disabled item gets no hover for a tooltip
		expect(screen.getByTestId('hand-back-disabled-reason')).toHaveTextContent(
			'Wait until your messages are sent, then hand the chat back.'
		);
		fireEvent.click(item);
		expect(onHandBackToAgent).not.toHaveBeenCalled();
	});

	it.each([
		['the AI agent already answers', 'mba' as ThreadController, {}],
		['the agent was never involved', null, {}],
		[
			'the inbox cannot act on chats',
			'inbox' as ThreadController,
			{ onHandBackToAgent: undefined },
		],
		[
			'the AI agent is not live on this number',
			'inbox' as ThreadController,
			{ isMBALive: false },
		],
	])('offers no hand-back when %s', (_, threadController, options) => {
		renderHeader(threadController, options);

		expect(screen.getByText('Contact details')).toBeInTheDocument();
		expect(screen.queryByText('Hand back to AI agent')).not.toBeInTheDocument();
	});

	it('marks a chat the AI agent holds while its status is unknown', () => {
		renderHeader('mba', { isMBALive: false, mayMBAAnswer: true });

		expect(screen.getByText('AI agent')).toBeInTheDocument();
	});

	it('shows no AI agent mark once the agent is off or not set up', () => {
		renderHeader('mba', { isMBALive: false, mayMBAAnswer: false });

		expect(screen.queryByText('AI agent')).not.toBeInTheDocument();
	});
});
