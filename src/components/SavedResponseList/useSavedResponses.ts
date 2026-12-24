import { setSavedResponses } from '@src/store/reducers/savedResponsesReducer';
import { useAppDispatch } from '@src/store/hooks';
import {
	deleteSavedResponse,
	fetchAllSavedResponses,
} from '@src/api/savedResponsesApi';

const useSavedResponses = () => {
	const dispatch = useAppDispatch();

	const handleFetchSavedResponses = async () => {
		try {
			dispatch(setSavedResponses(await fetchAllSavedResponses()));
		} catch (error) {
			console.error('Failed to fetch responses:', error);
		}
	};

	const handleDeleteSavedResponse = async (id: number) => {
		try {
			await deleteSavedResponse(id);
			window.displaySuccess('Deleted quick reply successfully!');
			await handleFetchSavedResponses();
		} catch (error) {
			console.error(error);
		}
	};

	return {
		listSavedResponses: handleFetchSavedResponses,
		deleteSavedResponse: handleDeleteSavedResponse,
	};
};

export default useSavedResponses;
