import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import {
	BrowserRouter,
	Route,
	useLocation,
	useNavigate,
} from 'react-router-dom';
import InboxRoutes from '@src/components/InboxRoutes';

let mockToken: string | null;

jest.mock('@src/helpers/StorageHelper', () => ({
	getToken: () => mockToken,
	isPageOfOtherInbox: () =>
		!!window.history.state?.inbox && window.history.state.inbox !== mockToken,
	isPageUnmarked: () => !!mockToken && !window.history.state?.inbox,
	markPageWithInbox: () =>
		mockToken &&
		window.history.replaceState(
			{ ...window.history.state, inbox: mockToken },
			''
		),
}));

describe('InboxRoutes', () => {
	let navigate: ReturnType<typeof useNavigate>;
	let rendered: string[];

	const Page = () => {
		navigate = useNavigate();
		const { pathname, search } = useLocation();
		rendered.push(pathname);
		return <div data-testid="page">{pathname + search}</div>;
	};

	const isAt = (page: string) =>
		waitFor(() => {
			expect(screen.getByTestId('page').textContent).toBe(page);
			expect(window.location.pathname + window.location.search).toBe(page);
		});
	const open = (path: string) => act(() => navigate(path));
	// The browser goes there later, and the page may look the same before
	const go = (delta: number) =>
		act(async () => {
			const isThere = new Promise((resolve) =>
				window.addEventListener('popstate', resolve, { once: true })
			);
			window.history.go(delta);
			await isThere;
		});
	const goBack = () => go(-1);

	const load = (path: string) => {
		window.history.pushState(null, '', path);
		render(
			<BrowserRouter>
				<InboxRoutes>
					<Route path="*" element={<Page />} />
				</InboxRoutes>
			</BrowserRouter>
		);
	};

	const enterSales = () => {
		mockToken = 'sales';
		open('/main');
		rendered = [];
	};

	beforeEach(() => {
		mockToken = 'support';
		rendered = [];
	});

	it('renders no chat of another inbox, however far the user goes back', async () => {
		// The first page has no key of its own
		load('/main/chat/111?chatonly=1');
		open('/main/chat/222');
		enterSales();

		await goBack();
		await isAt('/main');
		await goBack();
		await isAt('/main?chatonly=1');
		await go(1);
		await isAt('/main');

		expect(rendered.filter((path) => path.includes('chat'))).toEqual([]);
	});

	it('goes from one reset page to a chat of the first load', async () => {
		load('/main/chat/111');
		// What useAppInit leaves after going back loaded a page
		act(() => {
			window.history.pushState(null, '', '/main');
			window.dispatchEvent(new PopStateEvent('popstate'));
		});
		await isAt('/main');
		mockToken = 'sales';
		rendered = [];

		await goBack();
		await isAt('/main');
		expect(rendered).not.toContain('/main/chat/111');
	});

	it('opens no chat whose inbox is not known', async () => {
		load('/main');
		open('/main/chat/111');
		// Left before it was shown
		window.history.replaceState({ key: 'a', idx: 1 }, '');
		enterSales();

		await goBack();
		await isAt('/main');
		expect(rendered).not.toContain('/main/chat/111');
	});

	it('stays in the chat when a "#" link is clicked', async () => {
		load('/main');
		open('/main/chat/111');
		act(() => {
			window.history.pushState(null, '', '#');
			window.dispatchEvent(new PopStateEvent('popstate'));
		});

		await isAt('/main/chat/111');
		expect(window.history.state.inbox).toBe('support');
	});

	it('goes back to a chat of the same inbox', async () => {
		load('/main/chat/111');
		open('/main/chat/222');
		open('/main');

		await goBack();
		await isAt('/main/chat/222');
		await goBack();
		await isAt('/main/chat/111');
	});

	it('leaves the mark for the login when logged out', async () => {
		load('/main/chat/111');
		open('/main/chat/222');
		mockToken = null;

		await goBack();
		await isAt('/main/chat/111');
		expect(window.history.state.inbox).toBe('support');
	});
});
