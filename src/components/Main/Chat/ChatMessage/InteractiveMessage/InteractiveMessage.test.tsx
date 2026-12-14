import React from 'react';
import { render, screen } from '@testing-library/react';
import InteractiveMessage from './InteractiveMessage';
import reportMalformedInteractive from './reportMalformedInteractive';
import { Interactive, Message, MessageType } from '@src/types/messages';
import { TestProviders } from '@src/__mocks__/test-utils';

jest.mock('./reportMalformedInteractive', () => ({
	__esModule: true,
	default: jest.fn(),
}));

const mockReport = reportMalformedInteractive as jest.MockedFunction<
	typeof reportMalformedInteractive
>;

const interactiveMessage = (interactive: Interactive): Message =>
	({
		id: 'msg-1',
		from_us: false,
		received: true,
		customer_wa_id: '1234567890',
		tags: [],
		chat_tags: [],
		is_failed: false,
		waba_payload: {
			id: 'waba-1',
			type: MessageType.interactive,
			timestamp: '1795510108',
			interactive,
		},
	} as Message);

const renderMessage = (interactive: Interactive) =>
	render(
		<TestProviders>
			<InteractiveMessage data={interactiveMessage(interactive)} />
		</TestProviders>
	);

describe('InteractiveMessage', () => {
	beforeEach(() => {
		mockReport.mockClear();
	});

	describe('list_reply', () => {
		it('displays the title and description of the selected row', () => {
			renderMessage({
				type: 'list_reply',
				list_reply: {
					id: 'row-1',
					title: 'Opening hours',
					description: 'When are you open?',
				},
			});

			expect(screen.getByText('Opening hours')).toBeInTheDocument();
			expect(screen.getByText('When are you open?')).toBeInTheDocument();
			expect(mockReport).not.toHaveBeenCalled();
		});

		it('displays the title when the row has no description', () => {
			renderMessage({
				type: 'list_reply',
				list_reply: { id: 'row-1', title: 'Opening hours' },
			});

			expect(screen.getByText('Opening hours')).toBeInTheDocument();
			expect(mockReport).not.toHaveBeenCalled();
		});

		// GETCHAT-INBOX-FRONTEND-44: a stored payload of type `list_reply`
		// without the `list_reply` object made the whole message fail to
		// render (it vanished behind ChatView's per-message ErrorBoundary).
		it('renders without a list_reply object instead of throwing', () => {
			expect(() => renderMessage({ type: 'list_reply' })).not.toThrow();

			expect(screen.getByText('Interactive message')).toBeInTheDocument();
		});

		it('renders with a null list_reply instead of throwing', () => {
			expect(() =>
				renderMessage({ type: 'list_reply', list_reply: null })
			).not.toThrow();

			expect(screen.getByText('Interactive message')).toBeInTheDocument();
		});

		it('reports a missing list_reply object once', () => {
			const { rerender } = renderMessage({ type: 'list_reply' });
			rerender(
				<TestProviders>
					<InteractiveMessage
						data={interactiveMessage({ type: 'list_reply' })}
					/>
				</TestProviders>
			);

			expect(mockReport).toHaveBeenCalledTimes(1);
			expect(mockReport).toHaveBeenCalledWith(
				'list_reply',
				'missing list_reply',
				'msg-1'
			);
		});
	});

	describe('nfm_reply', () => {
		const nfmReply = (response_json?: unknown): Interactive => ({
			type: 'nfm_reply',
			nfm_reply: { name: 'flow', body: 'Sent', response_json },
		});

		it('displays the fields of the Flow response', () => {
			renderMessage(
				nfmReply(JSON.stringify({ name: 'Jane', flow_token: 'token-1' }))
			);

			expect(screen.getByText(/Jane/)).toBeInTheDocument();
			expect(screen.getByText(/token-1/)).toBeInTheDocument();
			expect(mockReport).not.toHaveBeenCalled();
		});

		// L3-13850: the fields were hardcoded to Meta's sample Flow (name,
		// orderNumber, topicRadio, description), so any other Flow showed
		// those labels with empty values and hid its real answers
		it("lists the Flow's own fields with their answers", () => {
			renderMessage(
				nfmReply(
					JSON.stringify({
						flow_token: 'token-1',
						screen_0_Oferta_0: '0_Pack_Black_Week',
						cantidad: 3,
						acepta_condiciones: true,
						extras: ['0_Envio', '1_Montaje'],
					})
				)
			);

			const items = screen
				.getAllByRole('listitem')
				.map((item) => item.textContent);
			expect(items).toEqual([
				'screen_0_Oferta_0: 0_Pack_Black_Week',
				'cantidad: 3',
				'acepta_condiciones: true',
				'extras: 0_Envio, 1_Montaje',
				'Flow token: token-1',
			]);
			expect(screen.queryByText(/Order number:/)).not.toBeInTheDocument();
			expect(screen.queryByText(/Topic radio:/)).not.toBeInTheDocument();
		});

		it('names photo and document picker answers by their file names', () => {
			const file = (file_name?: string) => ({
				file_name,
				mime_type: 'image/jpeg',
				sha256: 'a'.repeat(64),
				id: '3841',
			});
			renderMessage(
				nfmReply(
					JSON.stringify({
						fotos: [file('IMG_1.jpg'), file('IMG_2.jpg')],
						factura: [file()],
					})
				)
			);

			const items = screen
				.getAllByRole('listitem')
				.map((item) => item.textContent);
			expect(items[0]).toBe('fotos: IMG_1.jpg, IMG_2.jpg');
			// Without a file name, the answer is still shown rather than dropped
			expect(items[1]).toContain('"id":"3841"');
		});

		it('lists a response without a flow token', () => {
			renderMessage(nfmReply(JSON.stringify({ nombre: 'Marc' })));

			expect(
				screen.getAllByRole('listitem').map((item) => item.textContent)
			).toEqual(['nombre: Marc']);
		});

		it('renders without an nfm_reply object and reports it', () => {
			expect(() => renderMessage({ type: 'nfm_reply' })).not.toThrow();

			expect(screen.getByText('Interactive message')).toBeInTheDocument();
			expect(mockReport).toHaveBeenCalledTimes(1);
			expect(mockReport).toHaveBeenCalledWith(
				'nfm_reply',
				'missing nfm_reply',
				'msg-1'
			);
		});

		it.each([
			['missing', undefined],
			['empty', ''],
			['not JSON', '{name: Jane'],
			['not an object', '"Jane"'],
		])(
			'renders the body when response_json is %s, and reports it',
			(_, responseJson) => {
				expect(() => renderMessage(nfmReply(responseJson))).not.toThrow();

				expect(screen.getByText('Sent')).toBeInTheDocument();
				expect(screen.queryByText(/Name:/)).not.toBeInTheDocument();
				expect(mockReport).toHaveBeenCalledTimes(1);
				expect(mockReport).toHaveBeenCalledWith(
					'nfm_reply',
					'unreadable response_json',
					'msg-1'
				);
			}
		);
	});

	describe('address_message', () => {
		it('renders the message once', () => {
			renderMessage({
				type: 'address_message',
				body: { text: 'Where should we deliver?' },
				action: { name: 'address_message' },
			});

			expect(screen.getAllByText('Where should we deliver?')).toHaveLength(1);
			expect(screen.getAllByText('Provide address')).toHaveLength(1);
		});
	});

	describe('list', () => {
		// No `action.button`, so the options are displayed directly
		const listMessage = (sections: any[]): Interactive => ({
			type: 'list',
			body: { text: 'Pick a topic' },
			action: { name: 'list', sections },
		});

		it('displays the sections and their rows', () => {
			renderMessage(
				listMessage([
					{
						title: 'Support',
						rows: [{ id: 'row-1', title: 'Opening hours' }],
					},
				])
			);

			expect(screen.getByText('Support')).toBeInTheDocument();
			expect(screen.getByText('Opening hours')).toBeInTheDocument();
		});

		it('renders a section without rows instead of throwing', () => {
			expect(() =>
				renderMessage(
					listMessage([
						{ title: 'Empty' },
						{ title: 'Support', rows: [{ id: 'r', title: 'Opening hours' }] },
					])
				)
			).not.toThrow();

			expect(screen.getByText('Empty')).toBeInTheDocument();
			expect(screen.getByText('Opening hours')).toBeInTheDocument();
		});

		it('renders null sections and rows instead of throwing', () => {
			expect(() =>
				renderMessage(
					listMessage([
						null,
						{
							title: 'Support',
							rows: [null, { id: 'r', title: 'Opening hours' }],
						},
					])
				)
			).not.toThrow();

			expect(screen.getByText('Opening hours')).toBeInTheDocument();
		});
	});
});
