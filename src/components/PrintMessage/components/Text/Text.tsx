import React, { useMemo } from 'react';
import { PrintMessageComponentProps } from '@src/components/PrintMessage/components/PrintMessageComponentProps';
import Linkify from 'linkify-react';
import formatText from './formatText';

const Text: React.FC<PrintMessageComponentProps> = ({
	data: { text },
	linkify,
}) => {
	return useMemo(() => {
		const formatted = formatText(text);

		return linkify ? (
			<Linkify options={{ target: '_blank' }}>{formatted}</Linkify>
		) : (
			<>{formatted}</>
		);
	}, [text, linkify]);
};

export default Text;
