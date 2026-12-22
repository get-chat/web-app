import fs from 'fs';
import path from 'path';

/**
 * The refusals of `POST /messages/` an agent can run into, word for word as
 * the inbox sends them: they are the translation keys (GC-120)
 */
const REASONS = [
	'Customer care messaging window expired.',
	'New chat can be started only with a template message.',
	'You have no permission to send messages to this Chat.',
	'Unknown WhatsApp group.',
	'WhatsApp groups support only text, image, video, audio, document and template messages.',
];

describe.each(['ar', 'es', 'pl', 'pt', 'tr'])('Refusals in %s', (language) => {
	const translations = JSON.parse(
		fs.readFileSync(
			path.join(__dirname, `../locales/${language}/translation.json`),
			'utf8'
		)
	);

	it.each(REASONS)('translates: %s', (reason) => {
		expect(translations[reason]).toBeTruthy();
		expect(translations[reason]).not.toBe(reason);
	});
});
