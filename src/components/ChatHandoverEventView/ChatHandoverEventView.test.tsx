import React from 'react';
import { render, screen } from '@testing-library/react';
import ChatHandoverEventView, {
	humanizeHandoverReason,
} from './ChatHandoverEventView';
import { ChatHandoverEvent } from '@src/types/chatHandover';
import { User } from '@src/types/users';

// The global mock has no Trans; render its children as they are
jest.mock('react-i18next', () => ({
	useTranslation: () => ({ t: (key: string) => key }),
	Trans: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const event = (overrides: Partial<ChatHandoverEvent>): ChatHandoverEvent => ({
	timestamp: 1700000000,
	wa_id: '48123123123',
	controller: 'mba',
	initiator: 'handover_webhook',
	done_by: null,
	reason: null,
	summary: null,
	...overrides,
});

const agent = { id: 1, username: 'alice' } as User;

describe('ChatHandoverEventView', () => {
	it.each([
		[{ controller: 'mba' }, 'The AI agent took over the chat.'],
		[
			{ controller: 'mba', initiator: 'api', done_by: agent },
			'handed the chat over to the AI agent.',
		],
		[{ controller: 'inbox' }, 'The AI agent handed the chat over to the team.'],
		[
			{ controller: 'inbox', initiator: 'message_sent', done_by: agent },
			'took over the chat from the AI agent.',
		],
	] as [Partial<ChatHandoverEvent>, string][])(
		'describes %o',
		(overrides, text) => {
			const { container } = render(
				<ChatHandoverEventView data={event(overrides)} />
			);

			expect(container).toHaveTextContent(text);
		}
	);

	it('shows why the AI agent handed the chat over, and its summary', () => {
		render(
			<ChatHandoverEventView
				data={event({
					controller: 'inbox',
					reason: 'customer_request',
					summary: '* Wants a refund\n* Order 1234 arrived damaged',
				})}
			/>
		);

		expect(screen.getByTestId('handover-reason')).toHaveTextContent(
			'Customer request'
		);
		const summary = screen.getByTestId('handover-summary');
		expect(summary).toHaveTextContent('Summary');
		// The agent's '* ' bullets become a list
		expect(
			Array.from(summary.querySelectorAll('li')).map((li) => li.textContent)
		).toEqual(['Wants a refund', 'Order 1234 arrived damaged']);
	});

	it('keeps a summary without bullets as written', () => {
		render(
			<ChatHandoverEventView
				data={event({
					controller: 'inbox',
					summary: 'Wants a refund.\nOrder 1234 arrived damaged.',
				})}
			/>
		);

		const summary = screen.getByTestId('handover-summary');
		expect(summary.querySelector('li')).toBeNull();
		expect(summary.querySelector('.whitespace-pre-line')?.textContent).toBe(
			'Wants a refund.\nOrder 1234 arrived damaged.'
		);
	});

	it.each([
		['the AI agent took the chat', { controller: 'mba' as const }],
		[
			'a team member took the chat',
			{
				controller: 'inbox' as const,
				initiator: 'message_sent' as const,
				done_by: agent,
			},
		],
	])('shows no reason or summary when %s', (_, overrides) => {
		render(
			<ChatHandoverEventView
				data={event({ ...overrides, reason: 'other', summary: '* Note' })}
			/>
		);

		expect(screen.queryByTestId('handover-reason')).not.toBeInTheDocument();
		expect(screen.queryByTestId('handover-summary')).not.toBeInTheDocument();
	});

	it('shows nothing extra for a hand-over without reason or summary', () => {
		render(
			<ChatHandoverEventView
				data={event({ controller: 'inbox', reason: null, summary: '  ' })}
			/>
		);

		expect(screen.queryByTestId('handover-reason')).not.toBeInTheDocument();
		expect(screen.queryByTestId('handover-summary')).not.toBeInTheDocument();
	});
});

describe('humanizeHandoverReason', () => {
	it.each([
		['customer_request', 'Customer request'],
		['out_of_scope_topic', 'Out of scope topic'],
		['Other', 'Other'],
	])('%s -> %s', (reason, text) => {
		expect(humanizeHandoverReason(reason)).toBe(text);
	});
});
