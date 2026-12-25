import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Main from '@src/components/Main/Main';
import api from '@src/api/axiosInstance';
import { store } from '@src/store';
import { AppConfigContext } from '@src/contexts/AppConfigContext';
import { TooltipProvider } from '@src/components/ui/tooltip';
import { initStorageType, storeToken } from '@src/helpers/StorageHelper';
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
	});

	afterEach(() => {
		api.defaults.adapter = adapter;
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

	it('loads only the quick replies again after one is added', async () => {
		await open();
		await screen.findByText('The chats');
		await waitFor(() => expect(requests).toContain('get tags'));
		requests = [];

		await act(() => mockCreateSavedResponse('Hello'));

		expect(requests).toEqual(['post saved_responses', 'get saved_responses']);
	});
});
