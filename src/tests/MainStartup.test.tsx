import React from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Main from '@src/components/Main/Main';
import api from '@src/api/axiosInstance';
import { store } from '@src/store';
import { setChats } from '@src/store/reducers/chatsReducer';
import { AppConfigContext } from '@src/contexts/AppConfigContext';
import { TooltipProvider } from '@src/components/ui/tooltip';
import {
	getContactProvidersData,
	initStorageType,
	storeToken,
} from '@src/helpers/StorageHelper';
import { AxiosError } from 'axios';

/** A request that fails at startup must not keep the inbox from opening. */

jest.mock('pubsub-js', () => jest.requireActual('pubsub-js'));
jest.mock('@src/helpers/StorageHelper', () =>
	jest.requireActual('@src/helpers/StorageHelper')
);
jest.mock('@src/store/hooks', () => jest.requireActual('@src/store/hooks'));
jest.mock('reconnecting-websocket', () => ({
	__esModule: true,
	default: class {
		addEventListener() {}
		close() {}
	},
}));

let mockCreateSavedResponse: (text: string) => Promise<void>;
jest.mock('@src/components/Main/Sidebar/Sidebar', () => () => (
	<div>The chats</div>
));
jest.mock('@src/components/Main/Chat/ChatView', () => (props: any) => {
	mockCreateSavedResponse = props.createSavedResponse;
	return null;
});

// The statuses of the requests that fail, by path
let failures: { [path: string]: number };
let requests: string[];
let contactPages: any[] | undefined;

const server = async (config: any) => {
	const path = config.url.replace(/^\/|\/$/g, '');
	requests.push(config.method + ' ' + path);
	const respond = (status: number, data: any) => ({
		status,
		data,
		statusText: '',
		headers: {},
		config,
	});
	if (failures[path]) {
		throw new AxiosError(
			'Refused',
			AxiosError.ERR_BAD_RESPONSE,
			config,
			undefined,
			respond(failures[path], {}) as any
		);
	}
	if (path === 'contacts' && contactPages) {
		const page = contactPages[Number(config.params.pages ?? 1) - 1];
		if (!page) throw new AxiosError('No answer');
		return respond(200, page);
	}
	if (path === 'contacts/4915') {
		return respond(200, { contact_provider_results: [{ name: 'Bea' }] });
	}
	if (path === 'users/current') {
		return respond(200, {
			id: 1,
			username: 'ann',
			groups: [],
			permissions: {},
			profile: { role: 'user' },
		});
	}
	return respond(200, { count: 0, next: null, results: [] });
};

const open = async () => {
	render(
		<Provider store={store}>
			<TooltipProvider>
				<AppConfigContext.Provider
					value={{ API_BASE_URL: 'http://localhost/api/v1/' } as any}
				>
					<MemoryRouter initialEntries={['/main']}>
						<Routes>
							<Route path="/main" element={<Main />} />
							<Route path="/main/login/error/:error" element={<p>Log in</p>} />
						</Routes>
					</MemoryRouter>
				</AppConfigContext.Provider>
			</TooltipProvider>
		</Provider>
	);
	await waitFor(() => expect(requests).toContain('get users/current'));
};

describe('Startup', () => {
	const adapter = api.defaults.adapter;

	beforeEach(() => {
		localStorage.clear();
		initStorageType();
		storeToken('token');
		jest.spyOn(console, 'log').mockImplementation(() => undefined);
		jest.spyOn(console, 'warn').mockImplementation(() => undefined);
		jest.spyOn(console, 'error').mockImplementation(() => undefined);
		api.defaults.adapter = server;
		failures = {};
		requests = [];
		contactPages = undefined;
	});

	afterEach(() => {
		api.defaults.adapter = adapter;
		cleanup();
		store.dispatch(setChats({}));
		jest.restoreAllMocks();
	});

	it.each([
		['contacts', 500],
		['templates', 400],
		['templates', 503],
		['saved_responses', 500],
	])('goes on when /%s/ answers %d', async (path, status) => {
		failures = { [path]: status };
		await open();
		expect(await screen.findByText('The chats')).toBeInTheDocument();
		expect(requests.some((request) => request.endsWith(' ' + path))).toBe(true);
		await waitFor(() => expect(requests).toContain('get tags'));
	});

	it.each([401, 403])(
		'loads nothing else once the session is refused with %d',
		async (status) => {
			failures = { 'users/current': status };
			await open();
			await screen.findByText('Log in');
			await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
			expect(requests).not.toContain('get users');
			expect(requests).not.toContain('get templates');
		}
	);

	it('does not store the contacts when some of them did not load', async () => {
		contactPages = [
			{
				count: 2,
				next: 'http://localhost/api/v1/contacts/?pages=2',
				results: [{ name: 'Bea', phone_numbers: [{ phone_number: '4915' }] }],
			},
		];
		await open();
		await screen.findByText('The chats');
		expect(getContactProvidersData()).toEqual({});
	});

	it('loads the full list again after it failed, though a chat has its contact', async () => {
		failures = { contacts: 500 };
		await open();
		await screen.findByText('The chats');
		act(() => {
			store.dispatch(setChats({ 'chat:4915': { wa_id: '4915' } } as any));
		});
		await waitFor(() =>
			expect(getContactProvidersData()).toEqual({ 4915: [{ name: 'Bea' }] })
		);

		// Loaded once, it is stored
		failures = {};
		for (const isRequested of [true, false]) {
			cleanup();
			requests = [];
			await open();
			await waitFor(() => expect(requests).toContain('get tags'));
			expect(requests.includes('get contacts')).toBe(isRequested);
		}
	});

	it('loads only the quick replies again after one is added', async () => {
		await open();
		await screen.findByText('The chats');
		await waitFor(() => expect(requests).toContain('get tags'));
		requests = [];

		await act(() => mockCreateSavedResponse('Hello'));

		expect(requests).toEqual(['post saved_responses', 'get saved_responses']);
	});
});
