import React from 'react';
import { render } from '@testing-library/react';
import PrintMessage from '@src/components/PrintMessage';

describe('message search text', () => {
	test('retains newlines when a phone search does not match the message body', () => {
		const message = 'Thanks for your message.\n\nWe will reply soon.';
		const { container } = render(
			<PrintMessage message={message} highlightText="6580000000" />
		);
		expect(container.textContent).toBe(message);
		expect(container.querySelector('br, mark')).toBeNull();
	});

	test('highlights a match without turning surrounding newlines into HTML', () => {
		const message = 'First line\nRenewal is due.\nLast line';
		const { container } = render(
			<PrintMessage message={message} highlightText="renewal" />
		);
		expect(container.textContent).toBe(message);
		expect(container.querySelector('mark')).toHaveTextContent('Renewal');
		expect(container.querySelector('br')).toBeNull();
	});

	test.each(['\n', '\r\n'])(
		'preserves repeated %j line breaks between matches',
		(newline) => {
			const message = `Renewal first${newline}${newline}second RENEWAL.`;
			const { container } = render(
				<PrintMessage message={message} highlightText="renewal" />
			);
			expect(container.textContent).toBe(message);
			expect(
				Array.from(
					container.querySelectorAll('mark'),
					(node) => node.textContent
				)
			).toEqual(['Renewal', 'RENEWAL']);
			expect(container.querySelector('br')).toBeNull();
		}
	);

	test('keeps a literal HTML tag as message text beside a search match', () => {
		const message = 'Use <br /> literally.\nNext line';
		const { container } = render(
			<PrintMessage message={message} highlightText="Next" />
		);
		expect(container.textContent).toBe(message);
		expect(container.querySelector('br')).toBeNull();
		expect(container.querySelector('mark')).toHaveTextContent('Next');
	});

	test('does not interpret unmatched message HTML', () => {
		const message = 'Before\n<img src=x onerror=alert(1)>\nAfter';
		const { container } = render(
			<PrintMessage message={message} highlightText="6580000000" />
		);
		expect(container.textContent).toBe(message);
		expect(container.querySelector('img, br')).toBeNull();
	});

	test('preserves ordinary formatting on separate lines during search', () => {
		const { container } = render(
			<PrintMessage
				message={'*bold*\n_italic_\n~strike~'}
				highlightText="6580000000"
			/>
		);
		expect(container.textContent).toBe('bold\nitalic\nstrike');
		expect(container.querySelector('strong')).toHaveTextContent('bold');
		expect(container.querySelector('i')).toHaveTextContent('italic');
		expect(container.querySelector('s')).toHaveTextContent('strike');
	});

	test('retains emoji rendering alongside a newline and highlighted text', () => {
		const { container } = render(
			<PrintMessage message={'Hello 🙂\nNext line'} highlightText="Next" />
		);
		expect(container.querySelector('.emoji-mart-emoji')).not.toBeNull();
		expect(container.querySelector('mark')).toHaveTextContent('Next');
		expect(container.textContent).toContain('\nNext line');
		expect(container.textContent).not.toContain('<br');
		expect(container.querySelector('br')).toBeNull();
	});
});
