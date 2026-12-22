export const fetchMessages = jest.fn(() => Promise.resolve({ results: [] }));
export const fetchMessage = jest.fn();
export const markAsReceived = jest.fn(() => Promise.resolve());
export const createMessage = jest.fn();
