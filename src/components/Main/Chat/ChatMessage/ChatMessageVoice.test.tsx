import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import ChatMessageVoice from './ChatMessageVoice';
import { Message, MessageType } from '@src/types/messages';

jest.mock('pubsub-js', () => jest.requireActual('pubsub-js'));
jest.mock('@src/components/CustomAvatar', () => () => null);

describe('ChatMessageVoice', () => {
	const renderVoice = (duration: number, seekableEnd: number) => {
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
		Object.defineProperty(audio, 'duration', {
			value: duration,
			configurable: true,
		});
		Object.defineProperty(audio, 'seekable', {
			value: { length: 1, end: () => seekableEnd },
		});
		return audio;
	};

	it('moves to the position picked on the slider', () => {
		const audio = renderVoice(60, 60);

		fireEvent.change(screen.getByRole('slider'), { target: { value: '50' } });
		expect(audio.currentTime).toBe(30);

		fireEvent.change(screen.getByRole('slider'), { target: { value: '0' } });
		expect(audio.currentTime).toBe(0);
	});

	it('loads the whole recording when the server does not send parts of it', async () => {
		const audio = renderVoice(Infinity, 0);
		global.fetch = jest.fn(async () => ({
			ok: true,
			blob: async () => new Blob(),
		})) as any;
		URL.createObjectURL = jest.fn(() => 'blob:voice');
		URL.revokeObjectURL = jest.fn();

		fireEvent.change(screen.getByRole('slider'), { target: { value: '20' } });
		await act(async () => {});
		expect(audio.src).toBe('blob:voice');
		Object.defineProperty(audio, 'duration', {
			value: NaN,
			configurable: true,
		});
		fireEvent.change(screen.getByRole('slider'), { target: { value: '50' } });
		Object.defineProperty(audio, 'duration', { value: 60 });
		await act(async () => {
			fireEvent(audio, new Event('loadedmetadata'));
		});

		expect(audio.currentTime).toBe(30);
		expect(fetch).toHaveBeenCalledTimes(1);
	});
});
