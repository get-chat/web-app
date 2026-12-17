import { renderHook } from '@testing-library/react';
import useFollowLoginInOtherTab from '@src/hooks/useFollowLoginInOtherTab';

jest.mock('@src/helpers/StorageHelper', () => ({
	STORAGE_TAG_TOKEN: 'token',
	getToken: () => 'mine',
}));

describe('useFollowLoginInOtherTab', () => {
	// jsdom can't navigate and reports an attempt as an error
	let onNavigate: jest.SpyInstance;

	beforeEach(() => {
		onNavigate = jest.spyOn(console, 'error').mockImplementation();
		renderHook(() => useFollowLoginInOtherTab());
	});

	afterEach(() => onNavigate.mockRestore());

	const change = (key: string, newValue: string | null) =>
		window.dispatchEvent(new StorageEvent('storage', { key, newValue }));

	it('opens the inbox another tab has entered', () => {
		change('token', 'other');
		expect(onNavigate).toHaveBeenCalledTimes(1);
	});

	it('stays otherwise', () => {
		change('token', 'mine');
		change('token', null);
		change('drafts', 'other');
		expect(onNavigate).not.toHaveBeenCalled();
	});
});
