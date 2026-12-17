import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import useChatFilters from './useChatFilters';
import {
	getUserPreferences,
	storeUserPreference,
} from '@src/helpers/StorageHelper';

/** The waiting filter (GC-82): in the URL, in the preferences, and its rule */

const mockState = {
	currentUser: { value: { id: 1 } },
	filterTagId: { value: undefined },
};
const mockDispatch = jest.fn();

jest.mock('@src/store/hooks', () => ({
	useAppSelector: (selector: (state: any) => any) => selector(mockState),
	useAppDispatch: () => mockDispatch,
}));

jest.mock('@src/helpers/StorageHelper', () => ({
	getUserPreferences: jest.fn(),
	storeUserPreference: jest.fn(),
}));

const renderFilters = (url = '/main') =>
	renderHook(() => ({ ...useChatFilters(), search: useLocation().search }), {
		wrapper: ({ children }: { children: React.ReactNode }) => (
			<MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>
		),
	}).result;

describe('useChatFilters: waiting', () => {
	beforeEach(() => {
		jest.mocked(storeUserPreference).mockClear();
		jest.mocked(getUserPreferences).mockReturnValue({});
	});

	it('is off by default', () => {
		expect(renderFilters().current.filterWaiting).toBe(false);
	});

	it('is read from the URL, and is no unknown filter there', async () => {
		const result = renderFilters('/main?cf_waiting=1');

		await waitFor(() => expect(result.current.filterWaiting).toBe(true));
		expect(result.current.dynamicFilters).toEqual({});
	});

	it('is restored from the preferences', () => {
		jest.mocked(getUserPreferences).mockReturnValue({
			1: { filters: { filterWaiting: true } },
		} as any);

		expect(renderFilters().current.filterWaiting).toBe(true);
	});

	it('is written to the URL and the preferences', async () => {
		const result = renderFilters();

		act(() => result.current.setFilterWaiting(true));

		await waitFor(() =>
			expect(result.current.search).toContain('cf_waiting=1')
		);
		expect(storeUserPreference).toHaveBeenLastCalledWith(
			1,
			expect.objectContaining({
				filters: expect.objectContaining({ filterWaiting: true }),
			})
		);

		act(() => result.current.setFilterWaiting(false));

		await waitFor(() =>
			expect(result.current.search).not.toContain('cf_waiting')
		);
	});

	// No chat is both
	it('replaces "Assigned to me", and the other way round', () => {
		const result = renderFilters();

		act(() => result.current.setFilterAssignedToMe(true));
		act(() => result.current.setFilterWaiting(true));
		expect(result.current.filterWaiting).toBe(true);
		expect(result.current.filterAssignedToMe).toBe(false);

		act(() => result.current.setFilterAssignedToMe(true));
		expect(result.current.filterAssignedToMe).toBe(true);
		expect(result.current.filterWaiting).toBe(false);
	});

	it('keeps the chosen group', () => {
		const result = renderFilters();

		act(() => result.current.setFilterAssignedGroupId(5));
		act(() => result.current.setFilterWaiting(true));

		expect(result.current.filterAssignedGroupId).toBe(5);
	});
});
