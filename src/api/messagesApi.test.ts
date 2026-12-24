import axios from '@src/api/axiosInstance';
import { createMessage } from '@src/api/messagesApi';
import { CreateMessageRequest } from '@src/types/messages';

// The real one, not the mock kept in src/__mocks__
jest.mock('@src/api/messagesApi', () =>
	jest.requireActual('@src/api/messagesApi')
);

const sent = jest.fn();

const text = { wa_id: '905383192532', type: 'text', text: { body: 'Hello' } };

const send = async (requestBody: object) => {
	const response = await createMessage(requestBody as CreateMessageRequest);
	const { headers, data } = sent.mock.calls[sent.mock.calls.length - 1][0];
	return {
		response,
		body: JSON.parse(data),
		key: headers.get('Idempotency-Key'),
		contentType: headers.get('Content-Type'),
	};
};

describe('createMessage', () => {
	beforeEach(() => {
		sent.mockClear();
		// The request as it leaves the app
		axios.defaults.adapter = async (config) => {
			sent(config);
			return {
				data: { id: 'stored', reason: '' },
				status: 202,
				statusText: '',
				headers: {},
				config,
			};
		};
	});

	it("sends a queued message's id as its Idempotency-Key, not in the body", async () => {
		const { response, body, key, contentType } = await send({
			...text,
			pending_message_unique_id: 'one',
		});

		expect(key).toBe('one');
		expect(body).toEqual(text);
		// Next to the headers of every request
		expect(contentType).toBe('application/json');
		expect(response).toEqual({
			status: 202,
			data: { id: 'stored', reason: '' },
		});
	});

	it('leaves the queued message as it is, for its retry', async () => {
		const queued = Object.freeze({ ...text, pending_message_unique_id: 'one' });

		expect((await send(queued)).key).toBe('one');
		expect((await send(queued)).key).toBe('one');
	});

	// A reaction, for one: the same key for all of them would swallow messages
	it('sends no key with a message that was not queued', async () => {
		const { body, key } = await send({
			...text,
			pending_message_unique_id: undefined,
		});

		expect(key).toBeUndefined();
		expect(body).toEqual(text);
		expect((await send(text)).key).toBeUndefined();
	});
});
