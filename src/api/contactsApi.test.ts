import axios from '@src/api/axiosInstance';
import { blockContact, unblockContact } from '@src/api/contactsApi';

jest.mock('@src/api/axiosInstance', () => ({
	__esModule: true,
	default: { post: jest.fn(() => Promise.resolve({ data: {} })) },
}));

describe('contact block API', () => {
	beforeEach(() => jest.clearAllMocks());

	// The API answers 400 "This field may not be blank." to an empty reason
	it('sends no reason when there is none', async () => {
		await blockContact('905383192532');
		expect(axios.post).toHaveBeenCalledWith('/contacts/905383192532/block', {});
	});

	it('sends a given reason', async () => {
		await blockContact('905383192532', 'spam');
		expect(axios.post).toHaveBeenCalledWith('/contacts/905383192532/block', {
			reason: 'spam',
		});
	});

	it('unblocks', async () => {
		await unblockContact('905383192532');
		expect(axios.post).toHaveBeenCalledWith('/contacts/905383192532/unblock');
	});
});
