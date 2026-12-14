import React from 'react';

type Delimiter = '*' | '_' | '~';
type Frame = {
	delimiter: Delimiter;
	start: number;
	children: React.ReactNode[];
};

const tags = { '*': 'strong', _: 'i', '~': 's' } as const;
const isWord = (character: string | undefined) => /\w/.test(character ?? '');
const isLineBreak = (character: string) => /[\r\n\u2028\u2029]/.test(character);

// Match emphasis in text order so an inner format cannot split its outer delimiters.
export default function formatText(text: string = ''): React.ReactNode[] {
	const result: React.ReactNode[] = [];
	const stack: Frame[] = [];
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
