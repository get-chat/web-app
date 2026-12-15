export const fetchChatNotes = jest.fn(() => Promise.resolve({ results: [] }));
export const createChatNote = jest.fn();
export const updateChatNote = jest.fn();
export const deleteChatNote = jest.fn(() => Promise.resolve());
export const fetchMentions = jest.fn(() => Promise.resolve({ results: [] }));
export const readMention = jest.fn(() => Promise.resolve({}));
