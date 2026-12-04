import axios from '@src/api/axiosInstance';
import { MBAStatus } from '@src/types/mba';

export const fetchMBAStatus = async () => {
	const response = await axios.get<MBAStatus>('/mba/status/');
	return response.data;
};
