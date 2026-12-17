import { renderHook } from '@testing-library/react';
import useMarkMentionsRead from '@src/hooks/useMarkMentionsRead';
import { readMention } from '@src/api/chatNotesApi';

jest.mock('@src/api/chatNotesApi', () => ({
	readMention: jest.fn(() => Promise.resolve()),
}));
jest.mock('@src/store/hooks', () => ({
	useAppSelector: (selector: (state: any) => any) =>
		selector({
			mentions: { unread: { n1: '551112345678', n2: '4915' } },
			UI: { isBlurred: false },
		}),
	useAppDispatch: () => jest.fn(),
}));

describe('useMarkMentionsRead', () => {
	it('reads the mentions of a chat opened by another form of its number', () => {
		const { rerender } = renderHook(
			({ chatWaId }: { chatWaId?: string }) =>
				useMarkMentionsRead('5511912345678', chatWaId),
			{ initialProps: {} }
		);
		expect(readMention).not.toHaveBeenCalled();
		rerender({ chatWaId: '551112345678' });
		expect(readMention).toHaveBeenCalledTimes(1);
		expect(readMention).toHaveBeenCalledWith('n1');
	});
});
