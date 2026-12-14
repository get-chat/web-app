export const fetchChat = jest.fn(() =>
	Promise.resolve({
		id: 'chat-123',
		wa_id: '1234567890',
		status: 'active',
	})
);

export const handoverChat = jest.fn(() =>
	Promise.resolve({ thread_controller: 'mba' })
);

export const fetchChatHandoverEvents = jest.fn(() =>
	Promise.resolve({ results: [] })
);
