import React from 'react';

import PrintMessage from '@src/components/PrintMessage';
import { getMessageCaption } from '@src/helpers/MessageHelper';
import { getTextDirection } from '@src/helpers/TextDirectionHelper';
import { cn } from '@src/lib/utils';
import { Message, MessageType } from '@src/types/messages';

interface Props {
	message: Message;
	keyword: string;
	className?: string;
}

const SearchMessagePreview: React.FC<Props> = ({
	message,
	keyword,
	className,
}) => {
	const payload = message.waba_payload;
	const document =
		payload?.type === MessageType.document ? payload.document : undefined;
	const text = document
		? getMessageCaption(message) ?? payload?.text?.body
		: payload?.text?.body ?? getMessageCaption(message);
	const filename = document?.filename;
	if (typeof filename !== 'string' || !filename.trim()) {
		return text ? (
			<PrintMessage
				className={className}
				message={text}
				highlightText={keyword}
			/>
		) : null;
	}

	// A filename can contain WhatsApp formatting characters such as underscores.
	const parts = keyword
		? filename.split(
				new RegExp(
					'(' + keyword.replace(/[.*+?^{}$()|[\]\\]/g, '\\$&') + ')',
					'gi'
				)
		  )
		: [filename];
	return (
		<>
			<bdi dir={getTextDirection(filename) ?? 'ltr'} className={className}>
				{parts.map((part, index) =>
					index % 2 === 0 ? (
						part
					) : (
						<mark className="highlight" key={index}>
							{part}
						</mark>
					)
				)}
			</bdi>
			{text?.trim() && text.trim() !== filename.trim() && (
				<PrintMessage
					className={cn('block', className)}
					message={text}
					highlightText={keyword}
				/>
			)}
		</>
	);
};

export default SearchMessagePreview;
