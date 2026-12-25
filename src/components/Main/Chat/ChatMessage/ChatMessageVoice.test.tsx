import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import ChatMessageVoice from './ChatMessageVoice';
import { Message, MessageType } from '@src/types/messages';

jest.mock('pubsub-js', () => jest.requireActual('pubsub-js'));
jest.mock('@src/components/CustomAvatar', () => () => null);

describe('ChatMessageVoice', () => {
	it('moves to the position picked on the slider', () => {
		window.config = { API_BASE_URL: '/api/v1/' } as any;
		const message = {
			id: 'msg-1',
			from_us: false,
			customer_wa_id: '49151',
			waba_payload: {
				id: 'waba-1',
				type: MessageType.voice,
				voice: { id: 'media-1' },
			},
		} as Message;
		const { container } = render(<ChatMessageVoice data={message} />);
		const audio = container.querySelector('audio') as HTMLAudioElement;
		Object.defineProperty(audio, 'duration', { value: 60 });

		fireEvent.change(screen.getByRole('slider'), { target: { value: '50' } });
		expect(audio.currentTime).toBe(30);

		fireEvent.change(screen.getByRole('slider'), { target: { value: '0' } });
		expect(audio.currentTime).toBe(0);
	});
});
