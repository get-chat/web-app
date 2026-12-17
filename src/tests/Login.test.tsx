import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { TestProviders } from '@src/__mocks__/test-utils';
import { AppConfigContext } from '@src/contexts/AppConfigContext';
import { TooltipProvider } from '@src/components/ui/tooltip';
import * as URLHelper from '@src/helpers/URLHelper';
import Login from '@src/modules/Login';

jest.mock('@src/api/authApi');
jest.mock('@src/helpers/StorageHelper');
jest.mock('@src/api/tenantsApi');
jest.mock('@src/api/healthApi');
jest.mock('@src/api/settingsApi');
jest.mock('@src/api/usersApi');

describe('Login Component - Successful Login', () => {
	const user = userEvent.setup();

	beforeEach(() => {
		// Clear all mocks before each test
		jest.clearAllMocks();

		// Setup default mock implementations
		require('@src/api/authApi').login.mockResolvedValue({
			token: 'test-token-123',
		});
	});

	it('successfully logs in and stores token', async () => {
		render(
			<TestProviders>
				<Login />
			</TestProviders>
		);

		// Get form elements
		const usernameInput = screen.getByLabelText(/Username/i);
		const passwordInput = screen.getByLabelText(/Password/i);
		const submitButton = screen.getByRole('button', { name: /Log in/i });

		// Fill out and submit form
		await user.type(usernameInput, 'testuser');
		await user.type(passwordInput, 'testpass');
		await user.click(submitButton);

		// Verify API call
		await waitFor(() => {
			expect(require('@src/api/authApi').login).toHaveBeenCalledWith({
				username: 'testuser',
				password: 'testpass',
			});
		});

		// Verify token storage
		await waitFor(() => {
			expect(
				require('@src/helpers/StorageHelper').storeInboxForNextPage
			).toHaveBeenCalledWith('test-token-123', undefined);
		});
	});
});

describe('Login Component - Login with 360dialog', () => {
	afterEach(() => sessionStorage.clear());

	const renderWithConfig = (config: object, initialEntries = ['/']) =>
		render(
			<TooltipProvider>
				<AppConfigContext.Provider
					// @ts-ignore
					value={config}
				>
					<MemoryRouter initialEntries={initialEntries}>
						<Login />
					</MemoryRouter>
				</AppConfigContext.Provider>
			</TooltipProvider>
		);

	it('is visible by default (enabled unless explicitly disabled)', () => {
		// Covers an absent key and the empty value that config.json gets when
		// the backend env var is unset
		renderWithConfig({ API_BASE_URL: 'http://test-api.com' });
		expect(screen.getByTestId('login-with-360dialog')).toBeInTheDocument();

		renderWithConfig({
			API_BASE_URL: 'http://test-api.com',
			APP_IS_360DIALOG_LOGIN_ENABLED: '',
		});
		expect(
			screen.getAllByTestId('login-with-360dialog').length
		).toBeGreaterThan(0);
	});

	it('is hidden only when explicitly disabled', () => {
		renderWithConfig({
			API_BASE_URL: 'http://test-api.com',
			APP_IS_360DIALOG_LOGIN_ENABLED: 'false',
		});

		expect(
			screen.queryByTestId('login-with-360dialog')
		).not.toBeInTheDocument();
	});

	it('is visible when enabled via config', () => {
		renderWithConfig({
			API_BASE_URL: 'http://test-api.com',
			APP_IS_360DIALOG_LOGIN_ENABLED: 'true',
		});

		expect(screen.getByTestId('login-with-360dialog')).toBeInTheDocument();
	});

	it('auto-starts the flow when opened with ?sso=360dialog', () => {
		const spy = jest
			.spyOn(URLHelper, 'get360dialogLoginPageURL')
			.mockReturnValue('http://backend/api/v1/auth/login/?sso=360dialog');

		renderWithConfig(
			{
				API_BASE_URL: 'http://test-api.com',
				APP_IS_360DIALOG_LOGIN_ENABLED: 'true',
			},
			['/?sso=360dialog']
		);

		expect(spy).toHaveBeenCalled();

		spy.mockRestore();
	});

	it("passes the Hub link's partner_id on to the SSO flow", () => {
		const spy = jest
			.spyOn(URLHelper, 'get360dialogLoginPageURL')
			.mockReturnValue('http://backend/api/v1/auth/login/?sso=360dialog');

		renderWithConfig(
			{
				API_BASE_URL: 'http://test-api.com',
				APP_IS_360DIALOG_LOGIN_ENABLED: 'true',
			},
			['/?sso=360dialog&partner_id=NXRdnAPA']
		);

		expect(spy).toHaveBeenCalledWith(
			expect.any(String),
			expect.any(String),
			false,
			{ partnerId: 'NXRdnAPA' }
		);

		spy.mockRestore();
	});

	it('keeps the partner for the retry after a failed 360dialog login', async () => {
		// The Hub link stored it; the failed login comes back without it
		sessionStorage.setItem('hub_link', '{"partnerId":"NXRdnAPA"}');
		const spy = jest
			.spyOn(URLHelper, 'get360dialogLoginPageURL')
			.mockReturnValue('http://backend/api/v1/auth/login/?sso=360dialog');

		renderWithConfig(
			{
				API_BASE_URL: 'http://test-api.com',
				APP_IS_360DIALOG_LOGIN_ENABLED: 'true',
			},
			['/?360dialog_login_error=unauthorized']
		);
		expect(spy).not.toHaveBeenCalled();

		await userEvent.click(screen.getByTestId('login-with-360dialog'));

		expect(spy).toHaveBeenCalledWith(
			expect.any(String),
			expect.any(String),
			false,
			{ partnerId: 'NXRdnAPA' }
		);

		spy.mockRestore();
	});

	it("a client's Hub link forgets a partner from an earlier link", () => {
		sessionStorage.setItem('hub_link', '{"partnerId":"NXRdnAPA"}');
		const spy = jest
			.spyOn(URLHelper, 'get360dialogLoginPageURL')
			.mockReturnValue('http://backend/api/v1/auth/login/?sso=360dialog');

		renderWithConfig(
			{
				API_BASE_URL: 'http://test-api.com',
				APP_IS_360DIALOG_LOGIN_ENABLED: 'true',
			},
			['/?sso=360dialog&client_id=13OuzorkCL']
		);

		expect(spy).toHaveBeenCalledWith(
			expect.any(String),
			expect.any(String),
			false,
			{}
		);
		expect(sessionStorage.getItem('hub_link')).toBe('{}');

		spy.mockRestore();
	});

	describe('with a link to one inbox (channel_id)', () => {
		const CONFIG = {
			API_BASE_URL: 'http://test-api.com',
			APP_IS_360DIALOG_LOGIN_ENABLED: 'true',
		};
		const LINK = '/?sso=360dialog&channel_id=sAnDbCH';
		const STORED_LINK = '{"channelId":"sAnDbCH"}';
		const storage = require('@src/helpers/StorageHelper');
		const { fetchCurrentTenant } = require('@src/api/tenantsApi');
		const { fetchBase } = require('@src/api/healthApi');
		const { fetchUserAvailabilitySettings } = require('@src/api/settingsApi');
		const users = require('@src/api/usersApi');
		const { login } = require('@src/api/authApi');
		let spy: jest.SpyInstance;

		beforeEach(() => {
			spy = jest
				.spyOn(URLHelper, 'get360dialogLoginPageURL')
				.mockReturnValue('http://backend/api/v1/auth/login/?sso=360dialog');
			fetchCurrentTenant.mockReset();
			fetchBase.mockReset().mockResolvedValue({});
			fetchUserAvailabilitySettings
				.mockReset()
				.mockResolvedValue({ feature_set_enabled: true });
			users.fetchCurrentUser.mockReset().mockRejectedValue(new Error());
			users.updateUserAvailability.mockReset().mockResolvedValue({});
			login.mockReset().mockResolvedValue({ token: 'new' });
			storage.storeInboxForNextPage.mockClear();
			storage.clearRefusedToken.mockClear();
		});

		afterEach(() => {
			storage.getToken.mockReset();
			spy.mockRestore();
		});

		const logInToAnotherInbox = (channelId: string | null = 'oThErCH') => {
			storage.getToken.mockReturnValue('token');
			fetchCurrentTenant.mockResolvedValue({ id: 'b', channel_id: channelId });
			users.fetchCurrentUser.mockResolvedValue({
				id: 7,
				username: 'agent',
				profile: { is_available: true },
			});
		};

		const expectLoginToTheInbox = () =>
			waitFor(() =>
				expect(spy).toHaveBeenLastCalledWith(
					expect.any(String),
					expect.any(String),
					expect.any(Boolean),
					expect.objectContaining({ channelId: 'sAnDbCH' })
				)
			);

		const logInWithPassword = async () => {
			await userEvent.type(screen.getByLabelText(/Username/i), 'agent');
			await userEvent.type(screen.getByLabelText(/Password/i), 'secret');
			await userEvent.click(screen.getByRole('button', { name: /^Log in$/i }));
		};

		it('logs in to that inbox', async () => {
			renderWithConfig(CONFIG, [LINK]);

			await expectLoginToTheInbox();
			expect(fetchCurrentTenant).not.toHaveBeenCalled();
		});

		it.each(['oThErCH', null])(
			'logs in to it when logged in to another inbox (channel %s)',
			async (channelId) => {
				logInToAnotherInbox(channelId);

				renderWithConfig(CONFIG, [LINK]);

				await expectLoginToTheInbox();
				// The other inbox is left only once that has worked
				expect(storage.clearRefusedToken).not.toHaveBeenCalled();
				expect(users.updateUserAvailability).not.toHaveBeenCalled();
			}
		);

		it('logs in to it when the stored token is not valid anymore', async () => {
			storage.getToken.mockReturnValue('token');
			fetchCurrentTenant.mockRejectedValue({ response: { status: 401 } });

			renderWithConfig(CONFIG, [LINK]);

			await expectLoginToTheInbox();
			expect(storage.clearRefusedToken).toHaveBeenCalled();
		});

		it('stays logged in when logged in to it already', async () => {
			storage.getToken.mockReturnValue('token');
			fetchCurrentTenant.mockResolvedValue({ id: 'a', channel_id: 'sAnDbCH' });

			renderWithConfig(CONFIG, [LINK]);

			await waitFor(() => expect(fetchBase).toHaveBeenCalled());
			expect(spy).not.toHaveBeenCalled();
		});

		it('logs in to it when the inbox logged in to can not be told', async () => {
			storage.getToken.mockReturnValue('token');
			fetchCurrentTenant
				// A backend that does not name the channel
				.mockResolvedValueOnce({ id: 'a' })
				.mockRejectedValueOnce(new Error('Network Error'));

			renderWithConfig(CONFIG, [LINK]);
			await expectLoginToTheInbox();

			spy.mockClear();
			renderWithConfig(CONFIG, [LINK]);
			await expectLoginToTheInbox();
			expect(storage.clearRefusedToken).not.toHaveBeenCalled();
		});

		it('offers the inbox logged in to after a refusal, but does not open it', async () => {
			sessionStorage.setItem('hub_link', STORED_LINK);
			logInToAnotherInbox();

			renderWithConfig(CONFIG, ['/?360dialog_login_error=unauthorized']);

			expect(
				screen.getByText(/does not have access to this inbox/)
			).toBeInTheDocument();
			expect(
				await screen.findByTestId('continue-with-session')
			).toBeInTheDocument();
			expect(fetchBase).not.toHaveBeenCalled();

			// Another account is tried for the link's inbox
			await userEvent.click(screen.getByTestId('login-with-360dialog'));
			await expectLoginToTheInbox();
			expect(sessionStorage.getItem('hub_link')).toBe(STORED_LINK);
		});

		it('forgets a refused link when the login page is opened again', () => {
			sessionStorage.setItem('hub_link', STORED_LINK);

			renderWithConfig(CONFIG, ['/?360dialog_login_error=unauthorized']);

			expect(sessionStorage.getItem('hub_link')).toBeNull();
		});

		it('logs in to it with a password, leaving the other inbox', async () => {
			logInToAnotherInbox();

			renderWithConfig({ ...CONFIG, APP_IS_360DIALOG_LOGIN_ENABLED: 'false' }, [
				LINK,
			]);
			await screen.findByTestId('continue-with-session');
			await logInWithPassword();

			await waitFor(() =>
				expect(storage.storeInboxForNextPage).toHaveBeenCalledWith(
					'new',
					undefined
				)
			);
			expect(login).toHaveBeenCalledWith({
				username: 'agent',
				password: 'secret',
				tenant: 'sAnDbCH',
			});
			expect(users.updateUserAvailability).toHaveBeenCalledWith(
				7,
				{ is_available: false },
				undefined
			);
		});

		it('tells why a password does not open it, then opens the own inbox', async () => {
			sessionStorage.setItem('hub_link', STORED_LINK);
			login.mockRejectedValueOnce({
				response: { status: 403, data: { reason: 'No access to it.' } },
			});

			renderWithConfig(CONFIG, ['/?360dialog_login_error=failed']);
			await logInWithPassword();
			expect(await screen.findByText('No access to it.')).toBeInTheDocument();

			await userEvent.click(screen.getByRole('button', { name: /^Log in$/i }));
			await waitFor(() =>
				expect(login).toHaveBeenLastCalledWith({
					username: 'agent',
					password: 'secret',
				})
			);

			// "Login with 360dialog" is still for the link
			await userEvent.click(screen.getByTestId('login-with-360dialog'));
			await expectLoginToTheInbox();
		});
	});

	it('does not auto-start the flow without the query param', () => {
		const spy = jest.spyOn(URLHelper, 'get360dialogLoginPageURL');

		renderWithConfig({
			API_BASE_URL: 'http://test-api.com',
			APP_IS_360DIALOG_LOGIN_ENABLED: 'true',
		});

		expect(spy).not.toHaveBeenCalled();

		spy.mockRestore();
	});

	it('displays the error reported by the SSO flow', () => {
		renderWithConfig(
			{
				API_BASE_URL: 'http://test-api.com',
				APP_IS_360DIALOG_LOGIN_ENABLED: 'true',
			},
			['/?360dialog_login_error=unauthorized']
		);

		expect(
			screen.getByText(
				'Your 360dialog account does not have access to this inbox. Please try again with another account.'
			)
		).toBeInTheDocument();
	});
});
