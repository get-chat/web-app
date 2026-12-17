import React from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TestProviders } from '@src/__mocks__/test-utils';
import UserListView from '@src/components/UserListView';
import {
	fetchUsers,
	updateUser,
	updateUserAvailability,
} from '@src/api/usersApi';

/** Each member's open chats, and their own maximum of them (GC-82) */

const mockState = {
	currentUser: { value: { id: 1, profile: { role: 'admin' } } },
	UI: { isReadOnly: false },
	isUserAvailabilityFeatureEnabled: { value: true },
};

jest.mock('@src/store/hooks', () => ({
	useAppSelector: (selector: (state: any) => any) => selector(mockState),
	useAppDispatch: () => jest.fn(),
}));

jest.mock('@src/api/usersApi', () => ({
	fetchUsers: jest.fn(),
	updateUser: jest.fn(),
	updateUserAvailability: jest.fn(),
}));

const buildUser = (
	id: number,
	username: string,
	role: string,
	ownMaximum: number | null,
	openChats: number,
	effectiveMaximum: number | null
) => ({
	id,
	username,
	email: '',
	groups: [],
	profile: { role, is_available: true, max_open_chats: ownMaximum },
	open_chats: openChats,
	effective_max_open_chats: effectiveMaximum,
});

const ANN = buildUser(2, 'ann', 'user', 7, 3, 7);
// The inbox's default applies
const BOB = buildUser(3, 'bob', 'admin', null, 5, 20);

const EDIT = 'Change maximum of open chats';
const FIELD = 'Maximum of open chats';

describe('UserListView: open chats', () => {
	const user = userEvent.setup();

	beforeEach(() => {
		jest.clearAllMocks();
		mockState.currentUser.value.profile.role = 'admin';
		mockState.UI.isReadOnly = false;
		mockState.isUserAvailabilityFeatureEnabled.value = true;
		jest.mocked(fetchUsers).mockResolvedValue({ results: [ANN, BOB] } as any);
		jest.mocked(updateUser).mockResolvedValue({} as any);
	});

	const renderList = async () => {
		render(
			<TestProviders>
				<UserListView onHide={jest.fn()} isExiting={false} />
			</TestProviders>
		);
		await screen.findByText('ann');
	};

	// The users are sorted by name: ann, then bob
	const openDialog = async (index: number) => {
		await renderList();
		await user.click(screen.getAllByRole('button', { name: EDIT })[index]);
		return within(await screen.findByRole('dialog'));
	};

	it('shows the open chats and the maximum that applies', async () => {
		await renderList();

		expect(fetchUsers).toHaveBeenCalledWith(1000, true);
		expect(screen.getByText('3 / 7')).toHaveAttribute('dir', 'ltr');
		expect(screen.getByText('5 / 20')).toBeInTheDocument();
	});

	it('saves a maximum with the role, which the API requires', async () => {
		const dialog = await openDialog(0);
		const field = dialog.getByLabelText(FIELD);
		expect(field).toHaveValue(7);

		await user.clear(field);
		await user.type(field, '12');
		await user.click(dialog.getByRole('button', { name: 'Save' }));

		await waitFor(() =>
			expect(updateUser).toHaveBeenCalledWith(2, {
				profile: { role: 'user', max_open_chats: 12 },
			})
		);
	});

	it('goes back to the default of the inbox when the field is emptied', async () => {
		const dialog = await openDialog(0);

		await user.clear(dialog.getByLabelText(FIELD));
		await user.click(dialog.getByRole('button', { name: 'Save' }));

		await waitFor(() =>
			expect(updateUser).toHaveBeenCalledWith(2, {
				profile: { role: 'user', max_open_chats: null },
			})
		);
	});

	it('accepts 0, which stops automatic assignment', async () => {
		const dialog = await openDialog(1);
		// No maximum of their own
		expect(dialog.getByLabelText(FIELD)).toHaveValue(null);

		await user.type(dialog.getByLabelText(FIELD), '0');
		await user.click(dialog.getByRole('button', { name: 'Save' }));

		await waitFor(() =>
			expect(updateUser).toHaveBeenCalledWith(3, {
				profile: { role: 'admin', max_open_chats: 0 },
			})
		);
	});

	it.each(['-1', '1.5'])('does not send %s', async (value) => {
		const dialog = await openDialog(0);

		await user.clear(dialog.getByLabelText(FIELD));
		await user.type(dialog.getByLabelText(FIELD), value);
		await user.click(dialog.getByRole('button', { name: 'Save' }));

		expect(updateUser).not.toHaveBeenCalled();
		expect(dialog.getByLabelText(FIELD)).toBeInvalid();
	});

	// A higher maximum hands over waiting chats at once
	it('loads the new counts after saving, without hiding the list', async () => {
		const dialog = await openDialog(0);
		let finishLoading: (value: any) => void = () => {};
		jest.mocked(fetchUsers).mockReturnValueOnce(
			new Promise((resolve) => {
				finishLoading = resolve;
			})
		);

		await user.clear(dialog.getByLabelText(FIELD));
		await user.type(dialog.getByLabelText(FIELD), '12');
		await user.click(dialog.getByRole('button', { name: 'Save' }));

		await waitFor(() => expect(fetchUsers).toHaveBeenCalledTimes(2));
		expect(screen.getByText('ann')).toBeInTheDocument();

		finishLoading({
			results: [buildUser(2, 'ann', 'user', 12, 12, 12), BOB],
		});
		expect(await screen.findByText('12 / 12')).toBeInTheDocument();
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});

	it('stays open with a message when saving fails', async () => {
		const consoleError = jest.spyOn(console, 'error').mockImplementation();
		jest.mocked(updateUser).mockRejectedValue(new Error('Network Error'));
		const dialog = await openDialog(0);

		await user.click(dialog.getByRole('button', { name: 'Save' }));

		expect(await dialog.findByRole('alert')).toBeInTheDocument();
		expect(fetchUsers).toHaveBeenCalledTimes(1);
		consoleError.mockRestore();
	});

	it('links to the default of the inbox in the admin panel', async () => {
		const dialog = await openDialog(0);

		const link = dialog.getByRole('link');
		expect(link.getAttribute('href')).toMatch(
			/main\/useravailabilitysettings\/$/
		);
		expect(link).toHaveAttribute('target', '_blank');
	});

	it('shows the counts to other users, but lets only admins edit', async () => {
		mockState.currentUser.value.profile.role = 'user';
		await renderList();

		expect(screen.getByText('3 / 7')).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: EDIT })).toBeNull();
	});

	it('cannot be edited in read-only mode', async () => {
		mockState.UI.isReadOnly = true;
		await renderList();

		expect(screen.getByText('3 / 7')).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: EDIT })).toBeNull();
	});

	// No maximum applies then
	it('is hidden while the user availability features are off', async () => {
		mockState.isUserAvailabilityFeatureEnabled.value = false;
		jest.mocked(fetchUsers).mockResolvedValue({
			results: [{ ...ANN, effective_max_open_chats: null }],
		} as any);
		await renderList();

		expect(screen.queryByText(/^3/)).toBeNull();
		expect(screen.queryByRole('button', { name: EDIT })).toBeNull();
	});

	it('ignores a refresh that a later one has overtaken', async () => {
		await renderList();
		const finishLoading: ((value: any) => void)[] = [];
		jest
			.mocked(fetchUsers)
			.mockImplementation(
				() => new Promise((resolve) => finishLoading.push(resolve))
			);
		jest
			.mocked(updateUserAvailability)
			.mockResolvedValue({ is_available: false });
		const deactivate = (item: typeof ANN) => ({
			...item,
			profile: { ...item.profile, is_available: false },
		});

		await user.click(screen.getAllByRole('switch')[0]);
		await waitFor(() => expect(finishLoading).toHaveLength(1));
		await user.click(screen.getAllByRole('switch')[1]);
		await waitFor(() => expect(finishLoading).toHaveLength(2));

		await act(async () =>
			finishLoading[1]({ results: [deactivate(ANN), deactivate(BOB)] })
		);
		// From before bob was switched off
		await act(async () =>
			finishLoading[0]({ results: [deactivate(ANN), BOB] })
		);

		expect(screen.getAllByText('Inactive')).toHaveLength(2);
	});
});
