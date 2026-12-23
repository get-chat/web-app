import React from 'react';
import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { CanceledError } from 'axios';
import { toast } from 'sonner';
import { TestProviders } from '@src/__mocks__/test-utils';
import { initStorageType } from '@src/helpers/StorageHelper';
import { store } from '@src/store';
import Main from '@src/components/Main/Main';
import '@src/i18n';

/** The toast of `window.displayError`, which Main provides (GC-120) */

jest.mock('@src/store/hooks', () => jest.requireActual('@src/store/hooks'));
jest.mock('@src/helpers/StorageHelper', () =>
	jest.requireActual('@src/helpers/StorageHelper')
);
// The real one: i18next must leave the {{variables}} of a message alone
jest.mock('react-i18next', () => jest.requireActual('react-i18next'));
jest.mock('sonner', () => ({ toast: { error: jest.fn() } }));
jest.mock('@src/components/Main/Sidebar/Sidebar', () => () => null);
jest.mock('@src/components/Main/Chat/ChatView', () => () => null);

const GENERAL = 'An error has occurred.';

const refused = (status: number, data: unknown) =>
	({ isAxiosError: true, response: { status, data } } as any);

beforeEach(() => {
	jest.clearAllMocks();
	// Without a session Main only registers its window functions
	window.sessionStorage.clear();
	window.localStorage.clear();
	initStorageType();
	render(
		<Provider store={store}>
			<TestProviders>
				<Main />
			</TestProviders>
		</Provider>
	);
});

const expectToast = (message: string) => {
	expect(toast.error).toHaveBeenCalledTimes(1);
	expect(toast.error).toHaveBeenCalledWith(message, expect.anything());
};

describe('window.displayError', () => {
	it("shows the reason of the message gateway's refusal", () => {
		const reason = 'New chat can be started only with a template message.';
		window.displayError(refused(400, JSON.stringify({ reason })));
		expectToast(reason);
	});

	it('shows the reason of any other refusal', () => {
		window.displayError(refused(403, { reason: 'inbox_read_only' }));
		expectToast('inbox_read_only');
	});

	it('shows a general error for an answer without a reason', () => {
		window.displayError(refused(413, '<html></html>'));
		expectToast(GENERAL);
	});

	it('shows the curly braces of a message', () => {
		window.displayCustomError('Fill in before sending: {{contact.name}}');
		expectToast('Fill in before sending: {{contact.name}}');
	});

	it('shows nothing for a cancelled request', () => {
		window.displayError(new CanceledError() as any);
		expect(toast.error).not.toHaveBeenCalled();
	});
});
