import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { TestProviders } from '@src/__mocks__/test-utils';
import Analytics from '@src/components/Analytics';
import { fetchAnalytics } from '@src/api/analyticsApi';
import { getUserPreferences } from '@src/helpers/StorageHelper';

/** The interval of the analytics page (GC-88) */

const mockState = { currentUser: { value: { id: 1 } } };
jest.mock('@src/store/hooks', () => ({
	useAppSelector: (selector: (state: any) => any) => selector(mockState),
	useAppDispatch: () => jest.fn(),
}));
jest.mock('@src/helpers/StorageHelper', () => ({
	getUserPreferences: jest.fn(),
	storeUserPreference: jest.fn(),
}));
jest.mock('@src/api/analyticsApi', () => ({ fetchAnalytics: jest.fn() }));
jest.mock('@src/components/Analytics/useDimensionOptions', () => ({
	__esModule: true,
	default: () => ({
		options: { user: [], group: [], tag: [] },
		getOption: () => ({ id: 1, label: '' }),
	}),
}));
// Always open: Radix menus hang when opened in jsdom
jest.mock('@src/components/ui/dropdown-menu', () => {
	const React = jest.requireActual('react');
	const Group = React.createContext(undefined);
	const Pass = ({ children }: any) => <>{children}</>;
	return {
		DropdownMenu: Pass,
		DropdownMenuTrigger: Pass,
		DropdownMenuContent: Pass,
		DropdownMenuItem: Pass,
		DropdownMenuCheckboxItem: Pass,
		DropdownMenuSeparator: () => null,
		DropdownMenuRadioGroup: ({ children, ...group }: any) => (
			<Group.Provider value={group}>{children}</Group.Provider>
		),
		DropdownMenuRadioItem: ({ value, children }: any) => {
			const group = React.useContext(Group);
			return (
				<button
					role="menuitemradio"
					aria-checked={group.value === value}
					onClick={() => group.onValueChange(value)}
				>
					{children}
				</button>
			);
		},
	};
});
jest.mock('@src/components/DateRangeDialog', () => ({
	__esModule: true,
	default: () => null,
}));

const lastParams = () => jest.mocked(fetchAnalytics).mock.calls.slice(-1)[0][0];

const pick = (item: string) =>
	fireEvent.click(screen.getByRole('menuitemradio', { name: item }));

const renderAnalytics = () =>
	render(<Analytics onClose={jest.fn()} />, { wrapper: TestProviders });

describe('Analytics interval', () => {
	beforeEach(() => {
		// Never answers: only the requests matter here
		jest
			.mocked(fetchAnalytics)
			.mockReset()
			.mockReturnValue(new Promise(() => {}));
		jest.mocked(getUserPreferences).mockReturnValue({});
	});

	it('asks for days in the local time zone at first', () => {
		renderAnalytics();
		expect(lastParams()).toMatchObject({
			interval: 'day',
			tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
			week_start: 'monday',
		});
	});

	it('sends the week start the user picked', () => {
		jest.mocked(getUserPreferences).mockReturnValue({
			1: { weekStartsOn: 0 },
		});
		renderAnalytics();
		expect(lastParams().week_start).toBe('sunday');
	});

	it('keeps the picked interval as far as the period allows', () => {
		renderAnalytics();
		pick('Every 15 minutes');
		expect(lastParams().interval).toBe('15m');

		// 30 days are too long for 15 or 30 minutes
		pick('Last 30 days');
		expect(lastParams().interval).toBe('hour');
		expect(screen.queryByText('Every 15 minutes')).not.toBeInTheDocument();
		expect(screen.queryByText('Every 30 minutes')).not.toBeInTheDocument();
		expect(
			screen.getByRole('menuitemradio', { name: 'Hourly' })
		).toHaveAttribute('aria-checked', 'true');

		pick('Last 7 days');
		expect(lastParams().interval).toBe('15m');
	});
});
