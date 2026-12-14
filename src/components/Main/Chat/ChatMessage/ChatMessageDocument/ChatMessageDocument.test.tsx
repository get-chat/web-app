import React from 'react';
import { render, screen } from '@testing-library/react';
import ChatMessageDocument from './ChatMessageDocument';
import { getHeaderFileLink } from '@src/helpers/MessageHelper';
import { Message, MessageType, MessageWabaPayload } from '@src/types/messages';
import { Template } from '@src/types/templates';

const message = (payload: Partial<MessageWabaPayload> = {}): Message =>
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
			...payload,
		},
	} as Message);

const templateMessage = (components: unknown): Message =>
	message({
		type: MessageType.template,
		template: {
			name: 'renewal_notice',
			language: { code: 'en' },
			components,
		} as Template,
	});

const headerDocument = (type = 'header', filename?: string) => ({
	type,
	parameters: [
		{
			type: 'document',
			document: { link: '/media/renewal', filename },
		},
	],
});

describe('ChatMessageDocument', () => {
	it('uses an ordinary document filename for its label and download', () => {
		render(
			<ChatMessageDocument
				data={message({
					document: {
						id: 'ordinary-file',
						link: '/media/ordinary',
						filename: 'Ordinary document.pdf',
					},
				})}
			/>
		);

		const link = screen.getByRole('link', { name: 'Ordinary document.pdf' });
		expect(link).toHaveAttribute('href', '/media/ordinary');
		expect(link).toHaveAttribute('download', 'Ordinary document.pdf');
	});

	it('preserves the download filename when an ordinary document has a caption', () => {
		render(
			<ChatMessageDocument
				data={message({
					document: {
						id: 'ordinary-file',
						link: '/media/ordinary',
						filename: 'Ordinary document.pdf',
						caption: 'Review your renewal',
					},
				})}
			/>
		);

		expect(screen.getByRole('link')).toHaveAttribute(
			'download',
			'Ordinary document.pdf'
		);
	});

	it('keeps the download action when an ordinary document has an empty filename', () => {
		const document = { id: 'file', link: '/media/ordinary', filename: '' };
		render(<ChatMessageDocument data={message({ document })} />);
		expect(screen.getByRole('link', { name: 'Document' })).toHaveAttribute(
			'download',
			''
		);
	});

	it.each(['header', 'HEADER'])(
		'uses the filename from a template %s for both its label and download',
		(type) => {
			render(
				<ChatMessageDocument
					data={templateMessage([
						headerDocument(type, 'Motor Insurance Renewal.pdf'),
					])}
				/>
			);

			const link = screen.getByRole('link', {
				name: 'Motor Insurance Renewal.pdf',
			});
			expect(link).toHaveAttribute('href', '/media/renewal');
			expect(link).toHaveAttribute('download', 'Motor Insurance Renewal.pdf');
			expect(screen.queryByText('Document')).not.toBeInTheDocument();
		}
	);

	it('selects document metadata from the header rather than unrelated parameters', () => {
		render(
			<ChatMessageDocument
				data={templateMessage([
					headerDocument('BODY', 'Body parameter.pdf'),
					{
						type: 'HEADER',
						parameters: [
							{
								type: 'image',
								image: { link: '/media/image', filename: 'Image.png' },
							},
							...headerDocument('HEADER', 'Header document.pdf').parameters,
						],
					},
				])}
			/>
		);

		const link = screen.getByRole('link', { name: 'Header document.pdf' });
		expect(link).toHaveAttribute('href', '/media/renewal');
		expect(link).toHaveAttribute('download', 'Header document.pdf');
	});

	it.each([undefined, '', '   '])(
		'uses a generic label for a blank template filename (%p)',
		(filename) => {
			render(
				<ChatMessageDocument
					data={templateMessage([headerDocument('HEADER', filename)])}
				/>
			);
			const link = screen.getByRole('link', { name: 'Document' });
			expect(link).toHaveAttribute('href', '/media/renewal');
			expect(link).not.toHaveAttribute('download');
		}
	);

	it('preserves explicit ordinary document metadata when both representations exist', () => {
		const data = templateMessage([
			headerDocument('HEADER', 'Template document.pdf'),
		]);
		data.waba_payload!.document = {
			id: 'ordinary-file',
			link: '/media/ordinary',
			filename: 'Ordinary document.pdf',
		};
		render(<ChatMessageDocument data={data} />);

		const link = screen.getByRole('link', { name: 'Ordinary document.pdf' });
		expect(link).toHaveAttribute('href', '/media/ordinary');
		expect(link).toHaveAttribute('download', 'Ordinary document.pdf');
	});

	it('renders a safe fallback when the payload is absent', () => {
		render(
			<ChatMessageDocument data={{ ...message(), waba_payload: undefined }} />
		);
		expect(screen.getByText('Document').closest('a')).not.toHaveAttribute(
			'href'
		);
		expect(screen.getByText('Document').closest('a')).not.toHaveAttribute(
			'download'
		);
	});

	it.each(['image', 'video', 'document'])(
		'preserves template %s link resolution for existing helper consumers',
		(type) => {
			const data = templateMessage([
				{
					type: 'HEADER',
					parameters: [{ type, [type]: { link: '/media/' + type } }],
				},
			]);
			expect(getHeaderFileLink(data, type)).toBe('/media/' + type);
		}
	);

	it.each([null, []])(
		'handles missing template header parameters: %p',
		(components) => {
			render(<ChatMessageDocument data={templateMessage(components)} />);
			expect(screen.getByText('Document').closest('a')).not.toHaveAttribute(
				'href'
			);
		}
	);
});
