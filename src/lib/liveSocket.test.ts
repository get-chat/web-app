import {
	COMPOSING_SEND_INTERVAL_MS,
	sendComposing,
	setLiveSocket,
} from '@src/lib/liveSocket';

describe('sendComposing', () => {
	const socket = { readyState: 1, send: jest.fn() };

	beforeEach(() => {
		socket.send.mockClear();
		socket.readyState = 1;
		setLiveSocket(socket);
	});

	afterAll(() => setLiveSocket(null));

	it('sends at most one message per chat every interval', () => {
		expect(sendComposing('4915', 1000)).toBe(true);
		expect(socket.send).toHaveBeenCalledWith(
			JSON.stringify({ type: 'composing', wa_id: '4915' })
		);
		expect(sendComposing('4915', 1000 + COMPOSING_SEND_INTERVAL_MS - 1)).toBe(
			false
		);
		expect(sendComposing('4915', 1000 + COMPOSING_SEND_INTERVAL_MS)).toBe(true);
		expect(socket.send).toHaveBeenCalledTimes(2);
	});

	it('sends at once for another chat', () => {
		sendComposing('4915', 1000);
		expect(sendComposing('4916', 1001)).toBe(true);
	});

	it('sends nothing without an open socket or a chat', () => {
		socket.readyState = 0;
		expect(sendComposing('4915', 1000)).toBe(false);
		setLiveSocket(null);
		expect(sendComposing('4915', 1000)).toBe(false);
		expect(sendComposing(undefined, 1000)).toBe(false);
		expect(socket.send).not.toHaveBeenCalled();
	});
});
