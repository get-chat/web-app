import React from 'react';
import { act, render } from '@testing-library/react';
import PubSub from 'pubsub-js';
import { TestProviders } from '@src/__mocks__/test-utils';
import VoiceRecord from '@src/components/VoiceRecord/VoiceRecord';
import { EVENT_TOPIC_REQUEST_MIC_PERMISSION } from '@src/Constants';

const mockRecorder = {
	start: jest.fn(),
	stop: jest.fn(),
	cancel: jest.fn(),
	isRecording: () => false,
};
jest.mock('@src/VoiceRecorder', () => ({
	__esModule: true,
	default: jest.fn(() => mockRecorder),
}));
jest.mock('pubsub-js', () => jest.requireActual('pubsub-js'));

const renderRecorder = (isDisabled: boolean) => (
	<TestProviders>
		<VoiceRecord
			voiceRecordCase="chat"
			isDisabled={isDisabled}
			setRecording={jest.fn()}
			sendHandledChosenFiles={jest.fn()}
		/>
	</TestProviders>
);

describe('VoiceRecord', () => {
	it('drops the recording once disabled, also one waiting for the microphone', async () => {
		let grant: (stream: any) => void = () => undefined;
		Object.defineProperty(navigator, 'mediaDevices', {
			configurable: true,
			value: {
				getUserMedia: () => new Promise((resolve) => (grant = resolve)),
			},
		});
		const { rerender } = render(renderRecorder(false));
		act(() => {
			PubSub.publishSync(EVENT_TOPIC_REQUEST_MIC_PERMISSION, 'chat');
		});

		mockRecorder.cancel.mockClear();
		rerender(renderRecorder(true));
		expect(mockRecorder.cancel).toHaveBeenCalled();

		const track = { stop: jest.fn() };
		await act(async () => grant({ getTracks: () => [track] }));
		expect(mockRecorder.start).not.toHaveBeenCalled();
		expect(track.stop).toHaveBeenCalled();
	});
});
