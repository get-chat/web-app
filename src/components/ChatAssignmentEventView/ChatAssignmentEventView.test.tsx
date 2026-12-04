import React from 'react';
import { render, screen } from '@testing-library/react';
import ChatAssignmentEventView from './ChatAssignmentEventView';
import { ChatAssignmentEvent } from '@src/types/chatAssignment';

/**
 * Bots and agents can say why they changed an assignment; the chat shows it
 * under the event, as text.
 */

jest.mock('react-i18next', () => ({
	useTranslation: () => ({ t: (key: string) => key }),
	Trans: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const buildEvent = (description?: string | null): ChatAssignmentEvent => ({
	timestamp: 1764000000,
	wa_id: '905383192532',
	assigned_to_user_was_cleared: false,
	assigned_group_was_cleared: true,
	description,
});

describe('ChatAssignmentEventView description', () => {
	it('shows the reason given for the change', () => {
		render(
			<ChatAssignmentEventView
				data={buildEvent('Customer asked for a human')}
			/>
		);

		expect(screen.getByText('Reason:')).toBeInTheDocument();
		expect(screen.getByText(/Customer asked for a human/)).toBeInTheDocument();
	});

	it('renders markup in the reason as text', () => {
		const { container } = render(
			<ChatAssignmentEventView data={buildEvent('<1>bold</1> <img src=x>')} />
		);

		expect(screen.getByText(/<1>bold<\/1> <img src=x>/)).toBeInTheDocument();
		expect(container.querySelector('img')).toBeNull();
	});

	it.each([undefined, null, ''])(
		'shows no reason when there is none (%p)',
		(description) => {
			render(<ChatAssignmentEventView data={buildEvent(description)} />);

			expect(screen.queryByText('Reason:')).not.toBeInTheDocument();
		}
	);
});
