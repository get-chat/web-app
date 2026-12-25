import React, { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { TestProviders } from '@src/__mocks__/test-utils';
import ReactionsEmojiPicker from '@src/components/ReactionsEmojiPicker';
import ChatFooter from '@src/components/ChatFooter/ChatFooter';
import { getAttachmentTypeByFile } from '@src/helpers/FileHelper';

/** Code that is loaded later and cannot be, as without a connection. */

const mockLoadError = new Error('ChunkLoadError');
jest.mock('@src/components/EmojiPicker/EmojiPicker', () => {
	throw mockLoadError;
});
jest.mock('music-metadata-browser', () => {
	throw mockLoadError;
});

const mockState = {
	users: { value: {} },
	savedResponses: { value: {} },
	templates: { value: {} },
	UI: {},
	phoneNumber: { value: '' },
	waId: { value: '' },
};
jest.mock('@src/store/hooks', () => ({
	useAppSelector: (selector: (state: any) => any) => selector(mockState),
	useAppDispatch: () => jest.fn(),
}));
jest.mock('@src/hooks/useIsUserActionsRestricted', () => ({
	useIsUserActionsRestricted: () => false,
}));
jest.mock('@src/components/ContactsModal', () => () => null);
jest.mock('@src/components/LocationModal', () => () => null);
jest.mock('@src/components/VoiceRecord', () => () => null);

const settle = () =>
	act(() => new Promise((resolve) => setTimeout(resolve, 50)));

describe('Code that cannot be loaded', () => {
	beforeEach(() => {
		window.displayError = jest.fn();
		jest.spyOn(console, 'error').mockImplementation(() => undefined);
	});
	afterEach(() => jest.restoreAllMocks());

	it('is told when an audio file cannot be checked', async () => {
		const callback = jest.fn();
		getAttachmentTypeByFile(
			new File([], 'voice.ogg', { type: 'audio/ogg' }),
			callback
		);
		await settle();
		expect(window.displayError).toHaveBeenCalledTimes(1);
		expect(callback).not.toHaveBeenCalled();
	});

	it('leaves no empty box of the reactions', async () => {
		const Picker = () => {
			const [anchor, setAnchor] = useState<HTMLElement | undefined>(
				document.body
			);
			return (
				<>
					<output>{anchor ? 'open' : 'closed'}</output>
					<ReactionsEmojiPicker
						message={undefined}
						anchorElement={anchor}
						setAnchorElement={setAnchor}
						onReaction={jest.fn()}
					/>
				</>
			);
		};
		render(<Picker />);
		await settle();
		expect(window.displayError).toHaveBeenCalledTimes(1);
		expect(screen.getByText('closed')).toBeInTheDocument();
	});

	it('is tried again on the next click on the emoji button', async () => {
		render(
			<TestProviders>
				<ChatFooter
					{...({
						waId: '4915',
						isExpired: false,
						input: '',
						setInput: jest.fn(),
						sendMessage: jest.fn(),
						setSelectedFiles: jest.fn(),
						accept: '',
						setAccept: jest.fn(),
						sendHandledChosenFiles: jest.fn(),
						processCommand: jest.fn(),
					} as any)}
				/>
			</TestProviders>
		);
		for (const times of [1, 2]) {
			fireEvent.click(screen.getByTestId('MoodIcon'));
			await settle();
			expect(window.displayError).toHaveBeenCalledTimes(times);
		}
	});
});
