import React from 'react';
import { render, screen } from '@testing-library/react';
import ChatMessageDocument from './ChatMessageDocument';
import { Document, Message, MessageType } from '@src/types/messages';

const message = (document: Document): Message =>
	({
		id: 'document-message',
		from_us: true,
		received: true,
		customer_wa_id: '1234567890',
		tags: [],
		chat_tags: [],
		is_failed: false,
		waba_payload: {
			id: 'document-message',
			type: MessageType.document,
			timestamp: '1796193463',
			document,
		},
	} as Message);

describe('document attachment labels', () => {
	it.each([undefined, 'Please review the attached document.'])(
		'uses the filename for the card and download with caption %p',
		(caption) => {
			render(
				<ChatMessageDocument
					data={message({
						id: 'document-file',
						link: '/media/document',
						filename: 'Policy.pdf',
						caption,
					})}
				/>
			);

			const link = screen.getByRole('link', { name: 'Policy.pdf' });
			expect(link).toHaveAttribute('href', '/media/document');
			expect(link).toHaveAttribute('download', 'Policy.pdf');
			if (caption) expect(screen.queryByText(caption)).not.toBeInTheDocument();
		}
	);

	it.each([undefined, '', '   '])(
		'uses the generic label instead of a caption when the filename is %p',
		(filename) => {
			const caption = 'Please review the attached document.';
			render(
				<ChatMessageDocument
					data={message({
						id: 'document-file',
						link: '/media/document',
						filename,
						caption,
					})}
				/>
			);

			const link = screen.getByRole('link', { name: 'Document' });
			expect(link).toHaveAttribute('href', '/media/document');
			expect(link.getAttribute('download')).toBe(
				filename === undefined ? null : ''
			);
			expect(screen.queryByText(caption)).not.toBeInTheDocument();
		}
	);
});
