import React from 'react';
import { render } from '@testing-library/react';
import PrintMessage from '@src/components/PrintMessage';
import {
	generateEmptyMessage,
	getMessageCaption,
} from '@src/helpers/MessageHelper';
import { MessageType } from '@src/types/messages';

describe('message search text', () => {
	test('keeps angle brackets and ampersands in a document caption', () => {
		const caption = 'Contact <billing@example.test> & accounts';
		const message = generateEmptyMessage();
		message.waba_payload = {
			id: 'attachment',
			type: MessageType.document,
			timestamp: '1700000000',
			document: { id: 'file', caption },
		};
		const { container } = render(
			<PrintMessage
				message={getMessageCaption(message) ?? ''}
				highlightText="billing"
			/>
		);
		expect(container.textContent).toBe(caption);
		expect(container.querySelector('mark')).toHaveTextContent('billing');
	});

	test('preserves right-to-left direction when highlighting a match', () => {
		const keyword = '\u0645\u0631\u062d\u0628\u0627';
		const { container } = render(
			<PrintMessage message={keyword} highlightText={keyword} />
		);
		expect(container.querySelector('bdi')?.getAttribute('dir')).toBe('rtl');
		expect(container.querySelector('bdi mark')?.textContent).toBe(keyword);
	});

	test.each([undefined, null])(
		'retains an empty render for absent payload text: %s',
		(message) => {
			const { container } = render(
				<PrintMessage
					message={message as unknown as string}
					highlightText="Match"
				/>
			);
			expect(container.querySelector('.printMessage')?.textContent).toBe('');
		}
	);

	test.each([
		'Match <br /> Match',
		'Match <b>literal</b> &amp; <img src=x onerror=alert(1)> Match',
	])('keeps literal markup between repeated matches: %s', (message) => {
		const { container } = render(
			<PrintMessage message={message} highlightText="match" />
		);
		expect(container.textContent).toBe(message);
		expect(container.querySelector('br, b, img')).toBeNull();
		expect(
			Array.from(container.querySelectorAll('mark'), (node) => node.textContent)
		).toEqual(['Match', 'Match']);
	});

	test.each([undefined, 'absent', 'highlight'])(
		'never trusts user-written highlight markup with query %s',
		(highlightText) => {
			const message = '<mark class="highlight">literal</mark> &amp; <br />';
			const { container } = render(
				<PrintMessage message={message} highlightText={highlightText} />
			);
			expect(container.textContent).toBe(message);
			expect(container.querySelector('br')).toBeNull();
			expect(container.querySelectorAll('mark')).toHaveLength(
				highlightText === 'highlight' ? 1 : 0
			);
		}
	);

	test.each(['<br />', '&amp;', '[a+b]'])(
		'highlights literal query %s as text',
		(query) => {
			const message = `${query} before ${query}`;
			const { container } = render(
				<PrintMessage message={message} highlightText={query} />
			);
			expect(container.textContent).toBe(message);
			expect(
				Array.from(
					container.querySelectorAll('mark'),
					(node) => node.textContent
				)
			).toEqual([query, query]);
			expect(container.querySelector('br')).toBeNull();
		}
	);

	test('retains emphasis around repeated matches', () => {
		const { container } = render(
			<PrintMessage
				message="*Match bold Match* and _Match italic Match_"
				highlightText="match"
			/>
		);
		expect(container.textContent).toBe(
			'Match bold Match and Match italic Match'
		);
		expect(container.querySelector('strong')).toHaveTextContent(
			'Match bold Match'
		);
		expect(container.querySelector('i')).toHaveTextContent(
			'Match italic Match'
		);
		expect(container.querySelectorAll('strong mark, i mark')).toHaveLength(4);
	});

	test('highlights across formatting boundaries without removing formatting', () => {
		const { container } = render(
			<PrintMessage
				message="before *bold* after"
				highlightText="before bold after"
			/>
		);
		expect(container.textContent).toBe('before bold after');
		expect(container.querySelector('strong mark')).toHaveTextContent('bold');
		expect(
			Array.from(
				container.querySelectorAll('mark'),
				(node) => node.textContent
			).join('')
		).toBe('before bold after');
	});

	test('preserves a link when its label is highlighted', () => {
		const { container } = render(
			<PrintMessage
				message="See https://example.test/path?x=1"
				highlightText="example"
				linkify
			/>
		);
		const link = container.querySelector('a');
		expect(link).toHaveAttribute('href', 'https://example.test/path?x=1');
		expect(link).toHaveAttribute('target', '_blank');
		expect(link?.querySelector('mark')).toHaveTextContent('example');
	});

	test('keeps emoji rendering inside a match crossing emoji and newline boundaries', () => {
		const { container } = render(
			<PrintMessage
				message={'Before 🙂\nAfter'}
				highlightText={'Before 🙂\nAfter'}
			/>
		);
		expect(container.querySelector('mark .emoji-mart-emoji')).not.toBeNull();
		expect(container.textContent).toContain('\nAfter');
		expect(container.textContent).not.toContain('<mark');
		expect(container.querySelectorAll('mark').length).toBeGreaterThan(0);
	});

	test('retains native single and small emoji sizing', () => {
		const { container, rerender } = render(<PrintMessage message="🙂" />);
		expect(container.querySelector('.emoji-mart-emoji')).toHaveStyle({
			width: '44px',
			height: '44px',
		});
		rerender(<PrintMessage message="🙂" smallEmoji highlightText="🙂" />);
		expect(container.querySelector('mark .emoji-mart-emoji')).toHaveStyle({
			width: '22px',
			height: '22px',
		});
		rerender(<PrintMessage message="Hi 🙂" />);
		expect(container.querySelector('.emoji-mart-emoji')).toHaveStyle({
			width: '22px',
			height: '22px',
		});
	});

	test('retains ordinary URL and email links when highlighting changes', () => {
		const message = 'Visit www.example.com or mail test@example.com.';
		const { container, rerender } = render(
			<PrintMessage message={message} linkify />
		);
		expect(
			Array.from(container.querySelectorAll('a'), (node) =>
				node.getAttribute('href')
			)
		).toEqual(['http://www.example.com', 'mailto:test@example.com']);
		rerender(
			<PrintMessage message={message} highlightText="example" linkify />
		);
		expect(container.querySelectorAll('a mark')).toHaveLength(2);
		expect(container.textContent).toBe(message);
		rerender(<PrintMessage message={message} highlightText="example" />);
		expect(container.querySelector('a')).toBeNull();
		expect(container.querySelectorAll('mark')).toHaveLength(2);
	});

	test('retains empty messages and treats an empty query as no highlight', () => {
		const { container, rerender } = render(
			<PrintMessage message="" highlightText="Match" />
		);
		expect(container.querySelector('.printMessage')?.textContent).toBe('');
		rerender(<PrintMessage message="*Match*" highlightText="" />);
		expect(container.querySelector('strong')).toHaveTextContent('Match');
		expect(container.querySelector('mark')).toBeNull();
	});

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
