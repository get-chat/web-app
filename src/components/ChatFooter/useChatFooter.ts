import {
	getSelectionHtml,
	sanitize,
	translateHTMLInputToText,
} from '@src/helpers/Helpers';
import { EMPTY_IMAGE_BASE64 } from '@src/Constants';
import { ClipboardEvent } from 'react';
import { replaceEmojis } from '@src/helpers/EmojiHelper';

const escape = (text: string) =>
	text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export type Props = {
	setInput: (text: string) => void;
};

const useChatFooter = ({ setInput }: Props) => {
	function insertAtCursor(el: any, html: any) {
		if (!html) return;

		// Sanitize input
		html = sanitize(html);

		// Preserving new lines
		html = html.replace(/(?:\r\n|\r|\n)/g, '<br>');

		//html = html.replace('<span', '<span contentEditable="false"');
		html = html
			.replace(/<span/g, '<img src="' + EMPTY_IMAGE_BASE64 + '"')
			.replace(/<\/span>/g, '');
		el.focus();

		let selection = window.getSelection();
		if (selection) {
			let range = selection.getRangeAt(0);
			range.deleteContents();
			let node = range.createContextualFragment(html);
			range.insertNode(node);

			// Persist cursor position
			selection.collapseToEnd();
		}

		//el.dispatchEvent(new Event('input'));
		setInput(el.innerHTML);
	}

	// Plain text at the cursor, or at the end when the cursor is elsewhere.
	// Appended, it goes on a line of its own after everything typed
	const insertText = (el: HTMLElement, text: string, isAppended = false) => {
		if (isAppended && translateHTMLInputToText(el.innerHTML).trim()) {
			text = '\n' + text;
		}
		// Asked before focusing, which puts the cursor at the start
		const selection = window.getSelection();
		const isCursorInside = Boolean(
			selection?.anchorNode && el.contains(selection.anchorNode)
		);
		el.focus();
		if (selection && (isAppended || !isCursorInside)) {
			const range = document.createRange();
			range.selectNodeContents(el);
			range.collapse(false);
			selection.removeAllRanges();
			selection.addRange(range);
		}
		insertAtCursor(el, replaceEmojis(escape(text), true));
	};

	const handleCopy = (event: ClipboardEvent) => {
		let data = getSelectionHtml();
		data = translateHTMLInputToText(data);
		event.clipboardData.setData('text', data);

		event.preventDefault();
	};

	return {
		insertAtCursor,
		insertText,
		handleCopy,
	};
};

export default useChatFooter;
