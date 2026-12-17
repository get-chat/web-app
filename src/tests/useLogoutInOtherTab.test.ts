import { renderHook } from '@testing-library/react';
import { forgetTabInbox } from '@src/helpers/StorageHelper';
import * as URLHelper from '@src/helpers/URLHelper';
import useLogoutInOtherTab from '@src/hooks/useLogoutInOtherTab';

jest.mock('@src/helpers/StorageHelper');

describe('useLogoutInOtherTab', () => {
	let onNavigate: jest.SpyInstance;

	beforeEach(() => {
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

	it('goes on when another tab enters another inbox', () => {
		change('token', 'other');
		// Its token was refused
		change('token', null);
		change('drafts', null);
		expect(onNavigate).not.toHaveBeenCalled();
	});
});
