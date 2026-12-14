import React, { useMemo } from 'react';
import { PrintMessageComponentProps } from '@src/components/PrintMessage/components/PrintMessageComponentProps';
import formatText from './formatText';
import renderMessageText from '../../renderMessageText';

const Text: React.FC<PrintMessageComponentProps> = ({
	data: { text, single },
	linkify,
	highlightText,
}) => {
	return useMemo(() => {
		return renderMessageText(formatText(text), {
			linkify,
			highlightText,
			smallEmoji: !single,
		});
	}, [text, single, linkify, highlightText]);
};

export default Text;
