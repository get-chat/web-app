import React from 'react';
import { render } from '@testing-library/react';
import PrintMessage from '@src/components/PrintMessage';
import Text from '@src/components/PrintMessage/components/Text/Text';

const message = (text: string, linkify = false) => (
	<Text data={{ text, single: false }} linkify={linkify} />
);

// These boundaries come from the links in a sent WhatsApp Web message.
const urlCases = [
	{ text: 'https://example.org/_quote_/', path: '/_quote_/' },
	{ text: '_https://example.org/_quote_/_', path: '/_quote_/_' },
	{ text: 'https://example.org/my_quote_2026/', path: '/my_quote_2026/' },
	{ text: '_https://example.org/quote/_', path: '/quote/', italic: true },
	{ text: '_See *https://example.org/_quote_/* here_', path: '/_quote_/' },
	{ text: 'https://example.org/_quote_', path: '/_quote' },
];

describe('message text formatting', () => {
	test('renders bold inside an italic sentence', () => {
		const { container } = render(
			message('_Your renewal is due within *30 days*._')
		);
		expect(container.querySelector('i')?.textContent).toBe(
			'Your renewal is due within 30 days.'
		);
		expect(container.querySelector('i > strong')).toHaveTextContent('30 days');
		expect(container.textContent).not.toContain('_');
	});

	test.each([
		['*outer _inner_ end*', 'strong > i'],
		['_outer *inner* end_', 'i > strong'],
		['*outer ~inner~ end*', 'strong > s'],
		['~outer *inner* end~', 's > strong'],
		['_outer ~inner~ end_', 'i > s'],
		['~outer _inner_ end~', 's > i'],
		['*_~inner~_*', 'strong > i > s'],
		['_~*inner*~_', 'i > s > strong'],
		['~*_inner_*~', 's > strong > i'],
	])('preserves nesting in %s', (text, selector) => {
		const { container } = render(message(text));
		expect(container.querySelector(selector)).toHaveTextContent('inner');
		expect(container.textContent).not.toMatch(/[*_~]/);
	});

	test('keeps sibling formatting and adjacent emoji', () => {
		const { container } = render(message('🙂 *bold* _italic_ ~strike~ ✅'));
		expect(container.querySelector('strong')).toHaveTextContent('bold');
		expect(container.querySelector('i')).toHaveTextContent('italic');
		expect(container.querySelector('s')).toHaveTextContent('strike');
		expect(container.textContent).toBe(' bold italic strike ');
		expect(container.querySelectorAll('.emoji-mart-emoji')).toHaveLength(2);
	});

	test.each([
		'word_with_underscores',
		'part*of*word',
		'_ leading space_',
		'_trailing space _',
		'*unclosed',
		'closing_',
		'_line one\nline two_',
	])('preserves literal markers in %s', (text) => {
		const { container } = render(message(text));
		expect(container.textContent).toBe(text);
		expect(container.querySelector('strong, i, s')).toBeNull();
	});

	test('preserves unmatched outer markers without dropping formatted children', () => {
		const { container } = render(message('_unfinished *bold*'));
		expect(container.textContent).toBe('_unfinished bold');
		expect(container.querySelector('strong')).toHaveTextContent('bold');
	});

	test.each([
		['*before _unclosed after*', 'strong', 'before _unclosed after'],
		['_before *unclosed after_', 'i', 'before *unclosed after'],
		['*before ~unclosed after*', 'strong', 'before ~unclosed after'],
		['~before *unclosed after~', 's', 'before *unclosed after'],
		['_before ~unclosed after_', 'i', 'before ~unclosed after'],
		['~before _unclosed after~', 's', 'before _unclosed after'],
	])(
		'preserves outer formatting with unmatched inner markers in %s',
		(text, selector, expected) => {
			const { container } = render(message(text));
			expect(container.querySelector(selector)?.textContent).toBe(expected);
			expect(container.querySelectorAll('strong, i, s')).toHaveLength(1);
		}
	);

	test('keeps unclosed nested markers literal across a line break', () => {
		const text = '*first _unfinished\nlast*';
		const { container } = render(message(text));
		expect(container.textContent).toBe(text);
		expect(container.querySelector('strong, i, s')).toBeNull();
	});

	test('preserves completed children when an unclosed outer format reaches a line break', () => {
		const { container } = render(message('*first _italic_ unfinished\nlast*'));
		expect(container.textContent).toBe('*first italic unfinished\nlast*');
		expect(container.querySelector('i')).toHaveTextContent('italic');
		expect(container.querySelector('strong')).toBeNull();
	});

	test('treats code spans as literal text, including markers that would close an outer format', () => {
		const { container } = render(
			message('*before ```literal* _code_ ~text~``` after*')
		);
		expect(container.querySelector('strong > code')).toHaveTextContent(
			'literal* _code_ ~text~'
		);
		expect(container.querySelector('code i, code s')).toBeNull();
		expect(container.querySelector('strong')?.textContent).toBe(
			'before literal* _code_ ~text~ after'
		);
	});

	test('keeps message HTML as escaped text inside formatting', () => {
		const { container } = render(
			message('_<img src=x onerror=alert(1)> *safe*_')
		);
		expect(container.querySelector('img')).toBeNull();
		expect(container.querySelector('i')?.textContent).toBe(
			'<img src=x onerror=alert(1)> safe'
		);
		expect(container.querySelector('i > strong')).toHaveTextContent('safe');
	});

	test('preserves links with underscores inside nested formatting', () => {
		const { container } = render(
			message('_See *https://example.com/my_page?some_key=value*._', true)
		);
		const link = container.querySelector('i > strong a');
		expect(link).toHaveAttribute(
			'href',
			'https://example.com/my_page?some_key=value'
		);
		expect(link).toHaveAttribute('target', '_blank');
	});

	test.each(urlCases)(
		'keeps the WhatsApp link boundary in $text',
		({ text, path, italic }) => {
			const { container } = render(message(text, true));
			const href = 'https://example.org' + path;
			expect(container.textContent).toBe(italic ? href : text);
			expect(container.querySelectorAll('strong, i, s')).toHaveLength(
				italic ? 1 : 0
			);
			const link = container.querySelector(italic ? 'i a' : 'a');
			expect(container.querySelectorAll('a')).toHaveLength(1);
			expect(link).toHaveAttribute('href', href);
			expect(link?.textContent).toBe(href);
		}
	);

	test.each([true, false])(
		'highlights URL text without changing message formatting (linkify=%s)',
		(linkify) => {
			const text = urlCases.map(({ text }) => text).join('\n');
			const visible = urlCases
				.map(({ text, path, italic }) =>
					italic ? 'https://example.org' + path : text
				)
				.join('\n');
			const { container } = render(
				<PrintMessage message={text} highlightText="quote" linkify={linkify} />
			);
			expect(container.textContent).toBe(visible);
			expect(container.querySelectorAll('strong, i, s')).toHaveLength(1);
			expect(container.querySelector('i mark')).toHaveTextContent('quote');
			expect(
				Array.from(
					container.querySelectorAll('mark'),
					(mark) => mark.textContent
				)
			).toEqual(urlCases.map(() => 'quote'));
			const links = container.querySelectorAll('a');
			expect(Array.from(links, (link) => link.getAttribute('href'))).toEqual(
				linkify ? urlCases.map(({ path }) => 'https://example.org' + path) : []
			);
			for (const link of links) {
				expect(link.textContent).toBe(link.getAttribute('href'));
				expect(link.querySelector('mark')).toHaveTextContent('quote');
			}
		}
	);

	test('keeps separate links apart from their closing punctuation', () => {
		const { container } = render(
			message(
				'_https://example.org/_private/file.pdf_ and _See *https://example.org/_quote_/*._ and *next*',
				true
			)
		);
		expect(container.querySelector('strong')?.textContent).toBe('next');
		expect(container.querySelector('i a')).toHaveAttribute(
			'href',
			'https://example.org/_private/file.pdf'
		);
		expect(container.querySelectorAll('a')[1]).toHaveAttribute(
			'href',
			'https://example.org/_quote_/'
		);
		expect(container.textContent).toBe(
			'https://example.org/_private/file.pdf and _See *https://example.org/_quote_/*._ and next'
		);
	});

	test.each([
		['*See ~https://example.org/_quote_/~*', 'strong s', '/_quote_/'],
		['~See *https://example.org/_quote_/*~', 's strong', '/_quote_/'],
		['*See _https://example.org/_draft.pdf_*', 'strong i', '/_draft.pdf'],
		['*See _https://example.org/_quote__*', 'strong i', '/_quote_'],
		[
			'*Open (_https://example.org/_next/static/app.js_).*',
			'strong i',
			'/_next/static/app.js',
		],
		[
			'*See (~https://example.org/_quote_/(car)~)*',
			'strong s',
			'/_quote_/(car)',
		],
		[
			'_See *https://example.org/_next/static/app.js*._',
			'i strong',
			'/_next/static/app.js',
		],
		[
			'*See _https://example.org/search?_query=invoice_*',
			'strong i',
			'/search?_query=invoice',
		],
	])(
		'keeps nested closing markers out of the link in %s',
		(text, selector, path) => {
			const { container } = render(message(text, true));
			const link = container.querySelector(selector + ' a');
			expect(link).toHaveAttribute('href', 'https://example.org' + path);
			expect(link?.textContent).toBe('https://example.org' + path);
			expect(container.textContent).not.toMatch(/[*~]/);
		}
	);

	test('ends the link before an adjacent code span', () => {
		const { container } = render(
			message('https://example.org/_quote_/```some code```', true)
		);
		expect(container.querySelector('a')).toHaveAttribute(
			'href',
			'https://example.org/_quote_/'
		);
		expect(container.querySelector('code')?.textContent).toBe('some code');
	});

	test('keeps adjacent emphasis and code separate from URL paths', () => {
		const { container } = render(
			message(
				'```https://example.org/_code_/``` *before* (https://example.org/_quote_/). _after_',
				true
			)
		);
		expect(container.querySelector('code')).toHaveTextContent(
			'https://example.org/_code_/'
		);
		expect(container.querySelector('strong')).toHaveTextContent('before');
		expect(container.querySelectorAll('a')[1]).toHaveAttribute(
			'href',
			'https://example.org/_quote_/'
		);
		expect(container.querySelector('i')).toHaveTextContent('after');
	});

	test('updates links when linkify changes without changing the text', () => {
		const text = '_*https://example.com*_';
		const { container, rerender } = render(message(text, false));
		expect(container.querySelector('a')).toBeNull();
		rerender(message(text, true));
		expect(container.querySelector('i > strong a')).toHaveAttribute(
			'href',
			'https://example.com'
		);
	});

	test('handles many adjacent spans without recursive sibling traversal', () => {
		const { container } = render(message('*a* '.repeat(2000)));
		expect(container.querySelectorAll('strong')).toHaveLength(2000);
		expect(container.textContent).toBe('a '.repeat(2000));
	});
});
