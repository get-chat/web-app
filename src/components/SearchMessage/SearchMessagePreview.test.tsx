import React from 'react';
import { fireEvent, render } from '@testing-library/react';

import SearchMessageBubble from '@src/components/SearchMessage/SearchMessageBubble';
import SearchMessageResult from '@src/components/SearchMessageResult';
import { Document, Message, MessageType } from '@src/types/messages';

const documentMessage = (document: Document): Message => ({
	id: 'message-id',
	from_us: false,
	received: true,
	customer_wa_id: '6580000000',
	tags: [],
	chat_tags: [],
	is_failed: false,
	waba_payload: {
		id: 'message-id',
		type: MessageType.document,
		timestamp: '1795300000',
		document,
	},
});

const views = [
	{
		name: 'in-conversation search',
		view: (
			message: Message,
			keyword: string,
			onClick: (message: Message) => void
		) => (
			<SearchMessageBubble
				message={message}
				keyword={keyword}
				onClick={onClick}
			/>
		),
	},
	{
		name: 'global message search',
		view: (
			message: Message,
			keyword: string,
			onClick: (message: Message) => void
		) => (
			<SearchMessageResult
				messageData={message}
				keyword={keyword}
				onClick={onClick}
				displaySender={false}
			/>
		),
	},
];

describe.each(views)('$name', ({ view }) => {
	test.each(['quote.pdf', 'Friday'])(
		'shows both fields and highlights %s',
		(keyword) => {
			const message = documentMessage({
				id: 'media',
				filename: 'quote.pdf',
				caption: 'Renewal due Friday',
			});
			const onClick = jest.fn();
			const { container, getByRole } = render(view(message, keyword, onClick));

			expect(container).toHaveTextContent('quote.pdf');
			expect(container).toHaveTextContent('Renewal due Friday');
			expect(container.querySelectorAll('mark')).toHaveLength(1);
			expect(container.querySelector('mark')).toHaveTextContent(keyword);
			fireEvent.click(getByRole('button'));
			expect(onClick).toHaveBeenCalledWith(message);
		}
	);

	it('highlights a filename literally when the caption is empty', () => {
		const filename = 'Quote [Q1] <br />.pdf';
		const message = documentMessage({ id: 'media', filename, caption: '' });
		const { container } = render(view(message, '[q1]', jest.fn()));

		expect(container).toHaveTextContent(filename);
		expect(container.querySelector('mark')?.textContent).toBe('[Q1]');
		expect(container.querySelector('br')).toBeNull();
	});

	it('continues to show a caption when no filename was provided', () => {
		const message = documentMessage({
			id: 'media',
			caption: 'Renewal due Friday',
		});
		const { container } = render(view(message, 'Friday', jest.fn()));

		expect(container).toHaveTextContent('Renewal due Friday');
		expect(container.querySelector('mark')).toHaveTextContent('Friday');
	});

	it('keeps the document caption when the body repeats the filename', () => {
		const filename = 'Quote _signed_ [Q1].pdf';
		const message = documentMessage({
			id: 'media',
			filename,
			caption: 'Please review',
		});
		message.waba_payload!.text = { body: filename };
		const { container } = render(view(message, 'review', jest.fn()));
		expect(container).toHaveTextContent(filename);
		expect(container.querySelector('mark')).toHaveTextContent('review');
		expect(container.querySelector('i')).toBeNull();
	});

	it('highlights repeated matches in both fields and opens the result from the keyboard', () => {
		const message = documentMessage({
			id: 'media',
			filename: 'Quote [Q1].pdf',
			caption: 'Compare [Q1] with last year’s [Q1]',
		});
		const onClick = jest.fn();
		const { container, getByRole } = render(view(message, '[Q1]', onClick));
		expect(
			Array.from(container.querySelectorAll('mark'), (node) => node.textContent)
		).toEqual(['[Q1]', '[Q1]', '[Q1]']);
		fireEvent.keyDown(getByRole('button'), { key: 'Enter' });
		expect(onClick).toHaveBeenCalledWith(message);
	});

	it('does not repeat an identical caption', () => {
		const message = documentMessage({
			id: 'media',
			filename: 'quote.pdf',
			caption: 'quote.pdf',
		});
		const { container } = render(view(message, 'quote.pdf', jest.fn()));

		expect(container.querySelectorAll('mark')).toHaveLength(1);
		expect(container.querySelector('mark')).toHaveTextContent('quote.pdf');
	});
});
