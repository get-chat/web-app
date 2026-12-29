import ChosenFileClass from '@src/ChosenFileClass';

interface PendingMessage {
	id: string;
	requestBody: any;
	successCallback?: () => void;
	errorCallback?: () => void;
	// Sent, refused, or kept in the queue for a retry (`willBeRetried`)
	completeCallback?: (willBeRetried?: boolean) => void;
	formData: any;
	chosenFile?: ChosenFileClass | undefined;
	isFailed: boolean;
	willRetry: boolean;
}

export default PendingMessage;
