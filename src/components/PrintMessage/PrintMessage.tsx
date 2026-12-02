import React from 'react';
import cn from 'classnames';
import Text from './components/Text';

interface PrintMessageProps {
	message: string;
	as?: string;
	linkify?: boolean;
	smallEmoji?: boolean;
	highlightText?: string;
	className?: string;
}

const PrintMessage: React.FC<PrintMessageProps> = ({
	message,
	as: Tag = 'span',
	linkify = false,
	smallEmoji = false,
	highlightText,
	className,
}) => (
	// @ts-ignore
	<Tag className={cn('printMessage', className)}>
		<Text
			data={{ text: message || '', single: !smallEmoji }}
			linkify={linkify}
			highlightText={highlightText}
		/>
	</Tag>
);

export default PrintMessage;
