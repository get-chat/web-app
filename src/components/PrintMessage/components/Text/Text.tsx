import React, { useMemo } from 'react';
// @ts-ignore
import reactStringReplace from 'react-string-replace-recursively';
import { PrintMessageComponentProps } from '@src/components/PrintMessage/components/PrintMessageComponentProps';
import renderMessageText from '../../renderMessageText';

const Text: React.FC<PrintMessageComponentProps> = ({
	data: { text, single },
	linkify,
	highlightText,
}) => {
	return useMemo(() => {
		const boldRegex = /(?<!\w)\*(?! )(.*?)(?<! )\*(?!\w)/g;
		const italicRegex = /(?<!\w)_(?! )(.*?)(?<! )_(?!\w)/g;
		const strikeRegex = /(?<!\w)~(?! )(.*?)(?<! )~(?!\w)/g;
		const codeRegex = /```(.*?)```/gi;

		const config = {
			bold: {
				pattern: boldRegex,
				matcherFn: function (
					rawText: string,
					processed: JSX.Element,
					key: string
				) {
					return <strong key={key}>{processed}</strong>;
				},
			},
			italic: {
				pattern: italicRegex,
				matcherFn: function (
					rawText: string,
					processed: JSX.Element,
					key: string
				) {
					return <i key={key}>{processed}</i>;
				},
			},
			strike: {
				pattern: strikeRegex,
				matcherFn: function (
					rawText: string,
					processed: JSX.Element,
					key: string
				) {
					return <s key={key}>{processed}</s>;
				},
			},
			code: {
				pattern: codeRegex,
				matcherFn: function (
					rawText: string,
					processed: JSX.Element,
					key: string
				) {
					return <code key={key}>{processed}</code>;
				},
			},
		};

		return renderMessageText(reactStringReplace(config)(text), {
			linkify,
			highlightText,
			smallEmoji: !single,
		});
	}, [text, single, linkify, highlightText]);
};

export default Text;
