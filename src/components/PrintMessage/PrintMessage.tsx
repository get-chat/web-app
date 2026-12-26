import React from 'react';
import cn from 'classnames';
import Text from './components/Text';
import { getTextDirection } from '@src/helpers/TextDirectionHelper';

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
		{/* Keep the message direction independent of the surrounding layout. */}
		<bdi dir={getTextDirection(message) ?? 'ltr'}>
			<Text
				data={{ text: message || '', single: !smallEmoji }}
				linkify={linkify}
				highlightText={highlightText}
			/>
		</bdi>
	</Tag>
);

export default PrintMessage;
