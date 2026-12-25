import { act, renderHook } from '@testing-library/react';
import useResolveContacts from '@src/hooks/useResolveContacts';
import { resolveContact } from '@src/api/contactsApi';

jest.mock('@src/helpers/StorageHelper', () => ({
	getContactProvidersData: () => ({}),
	isContactListStored: () => false,
	storeContactProvidersData: jest.fn(),
}));
const mockChats = { a: { wa_id: 'A' }, x: { wa_id: 'X' }, c: { wa_id: 'C' } };
jest.mock('@src/store/hooks', () => ({
	useAppSelector: (selector: (state: any) => any) =>
		selector({ chats: { value: mockChats } }),
}));

const answers: { [waId: string]: () => void } = {};
jest.mock('@src/api/contactsApi', () => ({ resolveContact: jest.fn() }));

describe('useResolveContacts', () => {
	it('goes on after a queued contact that was looked up meanwhile', async () => {
		jest.spyOn(console, 'log').mockImplementation(() => undefined);
		(resolveContact as jest.Mock).mockImplementation(
			(waId: string) =>
				new Promise((resolve) => {
					answers[waId] = () => resolve({ contact_provider_results: [] });
				})
		);
		const { result } = renderHook(() => useResolveContacts());

		// The chat of X is opened while the queue is at A
		act(() => {
			result.current.resolveContact('X');
		});
		await act(async () => answers.X());
		await act(async () => answers.A());

		expect(resolveContact).toHaveBeenCalledTimes(3);
		expect(resolveContact).toHaveBeenLastCalledWith('C');
	});
});
