import React from 'react';
import { find } from 'linkifyjs';

type Delimiter = '*' | '_' | '~';
type Frame = {
	delimiter: Delimiter;
	start: number;
	children: React.ReactNode[];
};

const tags = { '*': 'strong', _: 'i', '~': 's' } as const;
const isWord = (character: string | undefined) => /\w/.test(character ?? '');
const isLineBreak = (character: string) => /[\r\n\u2028\u2029]/.test(character);

type UnderscoredUrl = { url: string; closing: number };

function findUnderscoredUrls(text: string) {
	const urls = new Map<number, UnderscoredUrl>();
	if (!/\W_/.test(text)) return urls;

	for (const { start, value } of find(text, 'url')) {
		// Linkify may include the start of the next code span.
		const [url] = value.split('```', 1);
		const opening = url.search(/\W_/);
		if (opening === -1) continue;
		// Check the word boundary before peeling off emphasis. In /_quote__ the two underscores touch.
		const from = opening + 2;
		const offset = url.slice(from).search(/_(?!\w)/);
		if (offset !== -1) urls.set(start, { url, closing: from + offset });
	}
	return urls;
}

function splitUrl({ url, closing }: UnderscoredUrl, stack: Frame[]) {
	// Match closing markers from the outside in, keeping balanced punctuation in the URL.
	let end = url.length;
	let italic = -1;
	let resume = end;
	for (const [depth, { delimiter }] of stack.entries()) {
		if (delimiter === '_') {
			italic = depth;
			resume = end;
		}
		if (url[end - 1] !== delimiter) continue;
		end--;
		end = find(url.slice(0, end), 'url')[0]?.end ?? end;
	}
	if (closing >= end) return;

	// WhatsApp links /_quote_/ and /_quote_/_ in full, but leaves the final underscore of /_quote_ outside.
	if (closing === url.length - 1) end--;
	else if (url[end] === '_') end++;

	return {
		link: url.slice(0, end),
		literal: italic === -1 ? '' : url.slice(end, resume),
		italic,
	};
}

// Match emphasis in text order so an inner format cannot split its outer delimiters.
export default function formatText(text: string = ''): React.ReactNode[] {
	const result: React.ReactNode[] = [];
	const stack: Frame[] = [];
	const urls = findUnderscoredUrls(text);
	let lastDelimiter = -1;
	const children = () => stack[stack.length - 1]?.children ?? result;
	const append = (value: React.ReactNode) => {
		const target = children();
		const previous = target[target.length - 1];
		if (typeof previous === 'string' && typeof value === 'string') {
			target[target.length - 1] = previous + value;
		} else {
			target.push(value);
		}
	};
	const preserveUnclosed = (depth = 0) => {
		while (stack.length > depth) {
			const frame = stack.pop()!;
			append(frame.delimiter);
			frame.children.forEach(append);
		}
	};
	const canClose = (index: number, depth: number): boolean => {
		if (text[index] !== stack[depth]?.delimiter || text[index - 1] === ' ') {
			return false;
		}
		// An underscore closing the parent is syntax, not a word character.
		return (
			!isWord(text[index + 1]) || (depth > 0 && canClose(index + 1, depth - 1))
		);
	};

	for (let index = 0; index < text.length; index++) {
		const url = urls.get(index);
		const span = url && splitUrl(url, stack);
		if (span) {
			// A path delimiter conflicts with surrounding italics. Keep both sides of that formatting literal.
			if (span.italic !== -1) preserveUnclosed(span.italic);
			append(<React.Fragment key={index}>{span.link}</React.Fragment>);
			if (span.literal) append(span.literal);
			index += span.link.length + span.literal.length - 1;
			continue;
		}

		const character = text[index];
		if (isLineBreak(character)) {
			preserveUnclosed();
		} else if (text.startsWith('```', index)) {
			const end = text.indexOf('```', index + 3);
			const content = end === -1 ? '' : text.slice(index + 3, end);
			if (end !== -1 && !/[\r\n\u2028\u2029]/.test(content)) {
				append(<code key={index}>{content}</code>);
				index = end + 2;
				continue;
			}
		} else if (character === '*' || character === '_' || character === '~') {
			const depth = stack.findIndex((frame) => frame.delimiter === character);
			if (depth !== -1 && canClose(index, depth)) {
				// Unmatched inner markers must not prevent an outer format closing.
				preserveUnclosed(depth + 1);
				const frame = stack.pop()!;
				append(
					React.createElement(
						tags[character],
						{ key: frame.start },
						frame.children
					)
				);
				lastDelimiter = index;
				continue;
			}
			if (
				(!isWord(text[index - 1]) || lastDelimiter === index - 1) &&
				text[index + 1] !== ' ' &&
				depth === -1
			) {
				stack.push({ delimiter: character, start: index, children: [] });
				lastDelimiter = index;
				continue;
			}
		}
		append(character);
	}
	preserveUnclosed();
	return result;
}
