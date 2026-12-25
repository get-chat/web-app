import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Main from '@src/components/Main/Main';
import api from '@src/api/axiosInstance';
import { store } from '@src/store';
import { setState } from '@src/store/reducers/UIReducer';
import { AppConfigContext } from '@src/contexts/AppConfigContext';
import { TooltipProvider } from '@src/components/ui/tooltip';
import { initStorageType, storeToken } from '@src/helpers/StorageHelper';
import PubSub from 'pubsub-js';
import {
	EVENT_TOPIC_CATCH_UP_CHAT,
	EVENT_TOPIC_FORCE_REFRESH_CHAT_LIST,
} from '@src/Constants';

/** Events sent while the websocket is closed are not sent again. */

jest.mock('pubsub-js', () => jest.requireActual('pubsub-js'));
jest.mock('@src/helpers/StorageHelper', () =>
	jest.requireActual('@src/helpers/StorageHelper')
);
jest.mock('@src/store/hooks', () => jest.requireActual('@src/store/hooks'));
let mockSocketListeners: { [type: string]: (event: any) => void } = {};
jest.mock('reconnecting-websocket', () => ({
	__esModule: true,
	default: class {
		addEventListener(type: string, listener: (event: any) => void) {
			mockSocketListeners[type] = listener;
		}
		send() {}
		close() {}
	},
}));

jest.mock('@src/components/Main/Sidebar/Sidebar', () => () => (
	<div>The chats</div>
));
jest.mock('@src/components/Main/Chat/ChatView', () => () => null);

const server = async (config: any) => {
	const path = config.url.replace(/^\/|\/$/g, '');
	const respond = (status: number, data: any) => ({
		status,
		data,
		statusText: '',
		headers: {},
		config,
	});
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
	await screen.findByText('The chats');
	act(() => {
		store.dispatch(setState({ loadingProgress: 100 }));
	});
	await waitFor(() => expect(mockSocketListeners.open).toBeDefined());
};

describe('The websocket', () => {
	const adapter = api.defaults.adapter;

	beforeEach(() => {
		localStorage.clear();
		initStorageType();
		storeToken('token');
		jest.spyOn(console, 'log').mockImplementation(() => undefined);
		jest.spyOn(console, 'warn').mockImplementation(() => undefined);
		jest.spyOn(console, 'error').mockImplementation(() => undefined);
		api.defaults.adapter = server;
		mockSocketListeners = {};
	});

	afterEach(() => {
		api.defaults.adapter = adapter;
		jest.restoreAllMocks();
	});

	it('has what was missed loaded once it is open again, not at first', async () => {
		const refreshed = jest.fn();
		const tokens = [
			EVENT_TOPIC_CATCH_UP_CHAT,
			EVENT_TOPIC_FORCE_REFRESH_CHAT_LIST,
		].map((topic) => PubSub.subscribe(topic, () => refreshed(topic)));
		const settle = () =>
			act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));

		await open();
		act(() => mockSocketListeners.open({}));
		await settle();
		expect(refreshed).not.toHaveBeenCalled();

		act(() => mockSocketListeners.close({ code: 1006, wasClean: false }));
		act(() => mockSocketListeners.open({}));
		await settle();
		expect(refreshed.mock.calls.flat().sort()).toEqual([
			EVENT_TOPIC_CATCH_UP_CHAT,
			EVENT_TOPIC_FORCE_REFRESH_CHAT_LIST,
		]);

		tokens.forEach((token) => PubSub.unsubscribe(token));
	});

	it('counts the window as watched after a login', async () => {
		// Left while it was in the background: nothing tracked the focus since
		store.dispatch(setState({ isBlurred: true }));
		await open();
		expect(store.getState().UI.isBlurred).toBe(false);
	});
});
