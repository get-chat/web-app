// The modules themselves, not their mocks
jest.mock('@src/helpers/StorageHelper', () =>
	jest.requireActual('@src/helpers/StorageHelper')
);

const SUPPORT = 'aaaa1111';
const SALES = 'bbbb2222';

describe('Tabs of one browser', () => {
	// A tab: modules of its own, its sessionStorage, and the localStorage they all
	// share. Reloading one opens it again with its sessionStorage.
	const openTab = (session: { [key: string]: string } = {}) => {
		let tab: any;
		const use = () => {
			window.sessionStorage.clear();
			Object.entries(session).forEach(([key, value]) =>
				window.sessionStorage.setItem(key, value)
			);
		};
		const leave = () => {
			session = { ...window.sessionStorage };
		};
		const inTab =
			(run: any) =>
			async (...args: any[]) => {
				use();
				const result = await run(...args);
				leave();
				return result;
			};
		use();
		jest.isolateModules(() => {
			const storage = require('@src/helpers/StorageHelper');
			const api = require('@src/api/axiosInstance').default;
			const navigateTo = jest
				.spyOn(require('@src/helpers/URLHelper'), 'navigateTo')
				.mockImplementation(() => undefined);
			storage.initStorageType();
			api.defaults.adapter = async (config: any) => ({
				// No availability feature
				data: { sentAs: config.headers.Authorization },
				status: 200,
				statusText: 'OK',
				headers: {},
				config,
			});
			tab = {
				storage,
				navigateTo,
				openInbox: inTab(require('@src/helpers/InboxHelper').openInbox),
				sendAs: inTab(
					async () => (await api.post('/messages/', {})).data.sentAs as string
				),
				logOut: inTab(async () => storage.clearToken()),
				refuseToken: inTab(async () => storage.clearRefusedToken()),
				reload: () => openTab(session),
			};
			// Read by the first request a page sends
			storage.getToken();
		});
		leave();
		return tab;
	};

	beforeEach(() => {
		window.localStorage.clear();
		window.localStorage.setItem('token', 'support-token');
		window.localStorage.setItem('current_tenant', SUPPORT);
	});

	it('each send as the inbox they were loaded with', async () => {
		const tab = openTab();
		const other = openTab();
		expect(await tab.sendAs()).toBe('Token support-token');

		await other.openInbox('sales-token', SALES, '/main?chatonly=1&invite=c');

		// The page it happens on ends with its own inbox, too
		expect(await other.sendAs()).toBe('Token support-token');
		expect(other.navigateTo).toHaveBeenCalledWith('/main?chatonly=1');
		const next = openTab();
		expect(await next.sendAs()).toBe('Token sales-token');
		expect(next.storage.getCurrentTenantId()).toBe(SALES);

		// And the tab that was not touched goes on with its own
		expect(await tab.sendAs()).toBe('Token support-token');
		expect(tab.storage.getCurrentTenantId()).toBe(SUPPORT);
	});

	it('keep their inbox over a reload', async () => {
		const tab = openTab();
		const other = openTab();
		await other.openInbox('sales-token', SALES);

		const reloaded = tab.reload();
		expect(await reloaded.sendAs()).toBe('Token support-token');
		expect(reloaded.storage.getCurrentTenantId()).toBe(SUPPORT);

		// The tab that entered the other one is in that
		expect(await other.reload().sendAs()).toBe('Token sales-token');
	});

	it('do not log another inbox out when theirs is refused', async () => {
		const tab = openTab();
		const other = openTab();
		await other.openInbox('sales-token', SALES);

		await tab.refuseToken();

		expect(await tab.sendAs()).toBeUndefined();
		expect(await other.reload().sendAs()).toBe('Token sales-token');
	});

	it('log the browser out together', async () => {
		const tab = openTab();
		const other = openTab();
		await other.openInbox('sales-token', SALES);

		await tab.logOut();

		expect(await tab.reload().sendAs()).toBeUndefined();
		expect(await other.reload().sendAs()).toBeUndefined();
		expect(await openTab().sendAs()).toBeUndefined();
	});

	it('stay logged in when the inbox entered last is refused', async () => {
		const tab = openTab();
		const other = openTab();
		await other.openInbox('sales-token', SALES);
		const inSales = other.reload();

		await inSales.refuseToken();

		expect(await tab.reload().sendAs()).toBe('Token support-token');
		expect(await inSales.reload().sendAs()).toBeUndefined();
	});

	it('do not go back to the inbox of an earlier login', async () => {
		const asleep = openTab();
		const tab = openTab();
		await tab.logOut();
		await tab.openInbox('sales-token', SALES);

		expect(await asleep.reload().sendAs()).toBe('Token sales-token');
	});

	it('never reopen a chat in another inbox', async () => {
		const tab = openTab();
		window.history.pushState(null, '', '/main/chat/49123');
		tab.storage.markPageWithInbox();
		expect(tab.reload().storage.isPageOfOtherInbox()).toBe(false);
		const chatOfSupport = window.history.state;

		// The Back button after a switch, also when the same customer's chat was
		// opened in the other inbox meanwhile
		await tab.openInbox('sales-token', SALES);
		const switched = tab.reload();
		window.history.pushState(null, '', '/main/chat/49123');
		switched.storage.markPageWithInbox();
		expect(switched.storage.isPageOfOtherInbox()).toBe(false);
		window.history.replaceState(chatOfSupport, '');
		expect(switched.storage.isPageOfOtherInbox()).toBe(true);

		// Logged out, the page still knows: a login may go to another inbox
		await switched.logOut();
		switched.storage.markPageWithInbox();
		const inbox = switched.storage.getInboxOfPage();
		const { isPageOfOtherInbox } = switched.storage;
		expect(isPageOfOtherInbox(inbox, 'sales-token')).toBe(true);
		expect(isPageOfOtherInbox(inbox, 'support-token')).toBe(false);
	});

	it("open the same customer's chat in another inbox", async () => {
		const tab = openTab();
		window.history.pushState({ key: 'chat' }, '', '/main/chat/49123');
		tab.storage.markPageWithInbox();

		// Loading its own address again keeps the page's state
		await tab.openInbox('sales-token', SALES, '/main/chat/49123');
		expect(tab.navigateTo).toHaveBeenCalledWith('/main/chat/49123');
		const switched = tab.reload();
		expect(switched.storage.isPageOfOtherInbox()).toBe(false);
		expect(window.history.state.key).toBe('chat');
	});

	it('start a new chat only in the inbox it was picked for', () => {
		const tab = openTab();

		// The page opened another inbox than the one picked: not started there
		tab.storage.storePendingNewChat(SALES);
		expect(tab.storage.takePendingNewChat(SUPPORT)).toBe(false);
		expect(tab.storage.takePendingNewChat(SALES)).toBe(false);

		tab.storage.storePendingNewChat(SALES);
		expect(tab.storage.takePendingNewChat(SALES)).toBe(true);
	});

	it('keep the mark of a page left for another address', async () => {
		const tab = openTab();
		window.history.pushState(null, '', '/main/chat/49123');
		tab.storage.markPageWithInbox();
		const chatOfSupport = window.history.state;

		await tab.openInbox('sales-token', SALES, '/main/chat/49777');

		// Back to it, after the switch, is guarded
		expect(window.history.state).toEqual(chatOfSupport);
		expect(tab.reload().storage.isPageOfOtherInbox()).toBe(true);
	});
});

export {};
