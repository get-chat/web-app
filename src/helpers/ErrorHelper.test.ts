import { getErrorBody, getErrorReason } from './ErrorHelper';

const refused = (status: number, data?: unknown) => ({
	response: { status, data },
});

// What `POST /messages/` answers: the gateway's body, encoded once more
const GATEWAY_REASONS: [number, string][] = [
	[400, 'New chat can be started only with a template message.'],
	[400, 'Unknown WhatsApp group.'],
	[453, 'Customer care messaging window expired.'],
];

describe('getErrorBody', () => {
	it('decodes a body sent as a JSON string', () => {
		expect(getErrorBody(refused(400, '{"text": ["Too long."]}'))).toEqual({
			text: ['Too long.'],
		});
	});

	it('gives an object as it is', () => {
		const data = { reason: 'inbox_read_only' };
		expect(getErrorBody(refused(403, data))).toBe(data);
	});

	it.each([
		['plain text', 'Invalid API key'],
		['HTML', '<html></html>'],
		['an empty body', ''],
		['no body', undefined],
		['a JSON null', 'null'],
		['a JSON string of text', '"text"'],
	])('gives nothing for %s', (_name, data) => {
		expect(getErrorBody(refused(400, data))).toBeUndefined();
	});

	it('gives nothing for an error without an answer', () => {
		expect(getErrorBody(new TypeError('x'))).toBeUndefined();
		expect(getErrorBody(undefined)).toBeUndefined();
	});
});

describe('getErrorReason', () => {
	it.each(GATEWAY_REASONS)(
		"reads the gateway's refusal (%i): %s",
		(status, reason) => {
			expect(getErrorReason(refused(status, JSON.stringify({ reason })))).toBe(
				reason
			);
		}
	);

	it('reads the reason of an object, else its detail', () => {
		expect(getErrorReason(refused(403, { reason: 'a', detail: 'b' }))).toBe(
			'a'
		);
		expect(getErrorReason(refused(404, { detail: 'Not found.' }))).toBe(
			'Not found.'
		);
		expect(getErrorReason(refused(404, { reason: '', detail: 'b' }))).toBe('b');
	});

	it('reads a field error on `reason`', () => {
		expect(getErrorReason(refused(400, { reason: ['Too long.'] }))).toBe(
			'Too long.'
		);
	});

	it('gives nothing when the answer has none', () => {
		expect(getErrorReason(refused(400, { text: ['x'] }))).toBeUndefined();
		expect(getErrorReason(refused(413, '<html>'))).toBeUndefined();
		expect(getErrorReason(new TypeError('x'))).toBeUndefined();
	});
});
