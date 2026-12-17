import React, { PropsWithChildren, useLayoutEffect, useRef } from 'react';
import {
	Routes,
	useLocation,
	useNavigate,
	useNavigationType,
} from 'react-router-dom';
import {
	getToken,
	isPageOfOtherInbox,
	isPageUnmarked,
	markPageWithInbox,
} from '@src/helpers/StorageHelper';

// The app's routes, with each page of the browser's history in its own inbox:
// the Back button shows the chat list instead of a chat of another inbox, whose
// reply would go out from the wrong number. Going back does not always load a
// new page; when it does, useAppInit does the same.
const InboxRoutes: React.FC<PropsWithChildren> = ({ children }) => {
	const navigate = useNavigate();
	const location = useLocation();
	// Not a click on a "#" link, which is a 'POP' too: its new page has no state
	const isWentBackTo =
		useNavigationType() === 'POP' && window.history.state !== null;
	const loadedLocation = useRef(location).current;

	const isOfOtherInbox =
		!!getToken() &&
		location !== loadedLocation &&
		location.pathname.startsWith('/main/chat/') &&
		(isPageOfOtherInbox() || (isWentBackTo && isPageUnmarked()));

	useLayoutEffect(() => {
		if (isOfOtherInbox) {
			navigate('/main' + location.search, { replace: true });
		} else if (
			// Not if the user has gone on to another page already
			(window.history.state?.key ?? 'default') === location.key
		) {
			markPageWithInbox();
		}
	}, [location]);

	return (
		<Routes
			// Never renders the chat, not even until the navigation is done
			location={isOfOtherInbox ? { ...location, pathname: '/main' } : location}
		>
			{children}
		</Routes>
	);
};

export default InboxRoutes;
