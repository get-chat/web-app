import React, { useState } from 'react';
import { act, render, screen } from '@testing-library/react';
import lazyComponent, { preloadLazyComponents } from './lazyComponent';

const Hello = ({ name }: { name: string }) => <p>Hello {name}</p>;

describe('lazyComponent', () => {
	beforeEach(() => {
		window.displayError = jest.fn();
		jest.spyOn(console, 'error').mockImplementation(() => {});
		jest.spyOn(console, 'warn').mockImplementation(() => {});
	});
	afterEach(() => jest.restoreAllMocks());

	it('loads when it is first shown', async () => {
		const load = jest.fn(async () => ({ default: Hello }));
		const Lazy = lazyComponent(load);
		expect(load).not.toHaveBeenCalled();

		render(<Lazy name="Anna" />);
		expect(await screen.findByText('Hello Anna')).toBeInTheDocument();
	});

	it('renders at once after the preload', async () => {
		const Lazy = lazyComponent(async () => ({ default: Hello }));
		await act(async () => preloadLazyComponents());

		render(<Lazy name="Anna" />);
		expect(screen.getByText('Hello Anna')).toBeInTheDocument();
	});

	it('shows an error if it cannot load, and tries again the next time', async () => {
		const load = jest
			.fn(async () => ({ default: Hello }))
			.mockRejectedValueOnce(new Error('ChunkLoadError'));
		const Lazy = lazyComponent(load);

		const Inbox = () => {
			const [isVisible, setVisible] = useState(false);
			return (
				<>
					<button onClick={() => setVisible(true)}>Open</button>
					{isVisible && (
						<Lazy name="Anna" onLoadError={() => setVisible(false)} />
					)}
				</>
			);
		};
		render(<Inbox />);
		await act(async () => screen.getByText('Open').click());
		expect(window.displayError).toHaveBeenCalledTimes(1);

		await act(async () => screen.getByText('Open').click());
		expect(await screen.findByText('Hello Anna')).toBeInTheDocument();
	});
});
