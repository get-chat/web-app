import React from 'react';
import { find } from 'linkifyjs';
// @ts-ignore
import emojiTree from 'emoji-tree';
import Emoji from './components/Emoji';

interface TextOptions {
	highlightText?: string;
	linkify?: boolean;
	smallEmoji?: boolean;
}

const splitEmojis = (text: string): Array<{ text: string; type: string }> => {
	const nodes: Array<{ text: string; type: string }> = [];
	for (const node of emojiTree(text)) {
		const previous = nodes[nodes.length - 1];
		if (node.type !== 'emoji' && previous?.type === 'text') {
			previous.text += node.text;
		} else {
			nodes.push({
				text: node.text,
				type: node.type === 'emoji' ? 'emoji' : 'text',
			});
		}
	}
	return nodes;
};

const getText = (nodes: React.ReactNode): string =>
	React.Children.toArray(nodes)
		.map((node) => {
			if (typeof node === 'string' || typeof node === 'number')
				return String(node);
			return React.isValidElement<{ children?: React.ReactNode }>(node)
				? getText(node.props.children)
				: '';
		})
		.join('');

// Highlight rendered text, never HTML strings, while retaining formatting and complete links.
export default function renderMessageText(
	nodes: React.ReactNode,
	{ highlightText, linkify = false, smallEmoji = false }: TextOptions
): React.ReactNode {
	const text = getText(nodes);
	const ranges: Array<{ start: number; end: number }> = [];
	if (highlightText) {
		const pattern = new RegExp(
			highlightText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
			'gi'
		);
		for (const match of text.matchAll(pattern)) {
			ranges.push({ start: match.index!, end: match.index! + match[0].length });
		}
	}
	const emojiNodes = splitEmojis(text);
	const singleEmoji =
		!smallEmoji && emojiNodes.length === 1 && emojiNodes[0].type === 'emoji';
	let key = 0;
	let offset = 0;
	let rangeIndex = 0;

	const marked = (content: React.ReactNode) => (
		<mark className="highlight" key={key++}>
			{content}
		</mark>
	);

	const renderPlain = (value: string, start: number): React.ReactNode[] => {
		const result: React.ReactNode[] = [];
		let cursor = start;
		for (const item of splitEmojis(value)) {
			const end = cursor + item.text.length;
			while (rangeIndex < ranges.length && ranges[rangeIndex].end <= cursor) {
				rangeIndex++;
			}
			if (item.type === 'emoji') {
				const emoji = (
					<Emoji
						data={{ text: item.text, single: singleEmoji }}
						linkify={false}
						key={key++}
					/>
				);
				result.push(ranges[rangeIndex]?.start < end ? marked(emoji) : emoji);
			} else {
				let position = cursor;
				for (let i = rangeIndex; i < ranges.length; i++) {
					const range = ranges[i];
					if (range.start >= end) break;
					const matchStart = Math.max(range.start, cursor);
					const matchEnd = Math.min(range.end, end);
					result.push(item.text.slice(position - cursor, matchStart - cursor));
					result.push(
						marked(item.text.slice(matchStart - cursor, matchEnd - cursor))
					);
					position = matchEnd;
				}
				result.push(item.text.slice(position - cursor));
			}
			cursor = end;
		}
		return result;
	};

	const renderString = (value: string, start: number): React.ReactNode[] => {
		if (!linkify) return renderPlain(value, start);
		const result: React.ReactNode[] = [];
		let cursor = 0;
		for (const link of find(value)) {
			result.push(
				...renderPlain(value.slice(cursor, link.start), start + cursor)
			);
			result.push(
				<a
					href={link.href}
					target="_blank"
					rel="noopener noreferrer"
					key={key++}
				>
					{renderPlain(link.value, start + link.start)}
				</a>
			);
			cursor = link.end;
		}
		result.push(...renderPlain(value.slice(cursor), start + cursor));
		return result;
	};

	const visit = (children: React.ReactNode): React.ReactNode =>
		React.Children.map(children, (node) => {
			if (typeof node === 'string' || typeof node === 'number') {
				const value = String(node);
				const result = renderString(value, offset);
				offset += value.length;
				return result;
			}
			return React.isValidElement<{ children?: React.ReactNode }>(node)
				? React.cloneElement(node, undefined, visit(node.props.children))
				: node;
		});

	return visit(nodes);
}
