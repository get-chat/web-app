export const useAppSelector = jest.fn((selector) =>
	selector({
		UI: {
			isReadOnly: false,
			isSendingPendingMessages: false,
			isTemplatesVisible: false,
			isSavedResponsesVisible: false,
			isInteractiveMessagesVisible: false,
		},
		pendingMessages: { value: [] },
		newMessages: { value: {} },
		currentUser: { value: { id: 1, username: 'testuser' } },
		currentTenant: { value: undefined },
		users: { value: {} },
		templates: { value: {} },
		savedResponses: { value: {} },
		previewMediaObject: { value: null },
		inboxes: {
			tenants: [],
			currentTenantId: undefined,
			overviews: [],
			allNumbersClientId: undefined,
		},
		branding: { value: undefined },
		phoneNumber: { value: undefined },
		mentions: { unread: {} },
	})
);
export const useAppDispatch = () => jest.fn();
