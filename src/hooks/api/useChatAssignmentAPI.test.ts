import useChatAssignmentAPI from '@src/hooks/api/useChatAssignmentAPI';
import { partialUpdateChatAssignment } from '@src/api/chatAssignmentApi';

jest.mock('@src/api/chatAssignmentApi', () => ({
	partialUpdateChatAssignment: jest.fn(),
}));

describe('useChatAssignmentAPI', () => {
	beforeEach(() => {
		jest.spyOn(console, 'error').mockImplementation(() => {});
		window.displayError = jest.fn();
	});

	it.each([403, 500])('shows why an assignment failed (%d)', async (status) => {
		const error = { response: { status } };
		jest.mocked(partialUpdateChatAssignment).mockRejectedValue(error);
		const onSuccess = jest.fn();
		const onError = jest.fn();

		await useChatAssignmentAPI().partialUpdateChatAssignment('49151', 1, null, {
			onSuccess,
			onError,
		});

		expect(window.displayError).toHaveBeenCalledWith(error);
		expect(onError).toHaveBeenCalledWith(error);
		expect(onSuccess).not.toHaveBeenCalled();
	});

	it('hands over the assignment, not a promise of it', async () => {
		const assignment = { wa_id: '49151' };
		jest
			.mocked(partialUpdateChatAssignment)
			.mockResolvedValue(assignment as any);
		const onSuccess = jest.fn();

		await useChatAssignmentAPI().partialUpdateChatAssignment('49151', 1, null, {
			onSuccess,
		});

		expect(onSuccess).toHaveBeenCalledWith(assignment);
		expect(window.displayError).not.toHaveBeenCalled();
	});
});
