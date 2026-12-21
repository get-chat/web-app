import { renderHook } from '@testing-library/react';
import {
	clearAllNumbersMode,
	forgetTabInbox,
} from '@src/helpers/StorageHelper';
import * as URLHelper from '@src/helpers/URLHelper';
import useLogoutInOtherTab from '@src/hooks/useLogoutInOtherTab';
import { clearPendingMessages } from '@src/store/reducers/pendingMessagesReducer';

jest.mock('@src/helpers/StorageHelper');

const mockDispatch = jest.fn();
jest.mock('@src/store/hooks', () => ({
	useAppDispatch: () => mockDispatch,
}));

describe('useLogoutInOtherTab', () => {
	let onNavigate: jest.SpyInstance;

	beforeEach(() => {
		jest.clearAllMocks();
		onNavigate = jest.spyOn(URLHelper, 'navigateTo').mockImplementation();
		renderHook(() => useLogoutInOtherTab());
	});

	afterEach(() => onNavigate.mockRestore());

	const change = (key: string, newValue: string | null) =>
		window.dispatchEvent(new StorageEvent('storage', { key, newValue }));

	it('logs out too, and leaves the chat', () => {
		change('login_id', null);
		expect(forgetTabInbox).toHaveBeenCalled();
		expect(onNavigate).toHaveBeenCalledWith('/main');
	});

	it('ends the all-numbers mode, for whoever logs in next (PTSS-588)', () => {
		change('login_id', null);
		expect(clearAllNumbersMode).toHaveBeenCalled();
	});

	it('drops unsent messages before it leaves, so that nothing holds it', () => {
		change('login_id', null);
		expect(mockDispatch).toHaveBeenCalledWith(clearPendingMessages());
		expect(mockDispatch.mock.invocationCallOrder[0]).toBeLessThan(
			onNavigate.mock.invocationCallOrder[0]
		);
	});

	it('goes on when another tab enters another inbox', () => {
		change('token', 'other');
		// Its token was refused
		change('token', null);
		change('drafts', null);
		expect(onNavigate).not.toHaveBeenCalled();
		expect(mockDispatch).not.toHaveBeenCalled();
		expect(clearAllNumbersMode).not.toHaveBeenCalled();
	});
});
