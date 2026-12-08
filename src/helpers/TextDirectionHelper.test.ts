import { getTextDirection } from './TextDirectionHelper';

describe('getTextDirection', () => {
	it.each([
		['مرحبا، كيف حالك؟', 'rtl'],
		['Hello there', 'ltr'],
		['123 مرحبا', 'rtl'],
		['😀 Hi مرحبا', 'ltr'],
		['«שלום»', 'rtl'],
		['Привет', 'ltr'],
	])('%p is %p', (text, direction) => {
		expect(getTextDirection(text)).toBe(direction);
	});

	it.each([['+966 50 123 4567'], ['😀👍'], [''], [undefined], [null]])(
		'%p has no direction of its own',
		(text) => {
			expect(getTextDirection(text)).toBeUndefined();
		}
	);
});
