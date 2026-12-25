import React, { ComponentType, lazy, Suspense, useState } from 'react';
import { ErrorBoundary } from '@sentry/react';

const preloads: (() => Promise<unknown>)[] = [];

/** Has preloadLazyComponents load this too */
export const addPreload = <T,>(load: () => Promise<T>) => {
	preloads.push(load);
	return load;
};

interface LazyProps {
	/** To unmount it: only a new one tries again */
	onLoadError?: () => void;
}

/**
 * A component whose code is not part of the first load. It is loaded by
 * preloadLazyComponents, or when it is first shown if that is earlier.
 */
const lazyComponent = <P extends object>(
	load: () => Promise<{ default: ComponentType<P> }>
) => {
	let Loaded: ComponentType<P> | undefined;
	const loadAndKeep = addPreload(async () => {
		const module = await load();
		Loaded = module.default;
		return module;
	});

	let Lazy = lazy(loadAndKeep);

	const LazyComponent: React.FC<P & LazyProps> = ({
		onLoadError,
		...props
	}) => {
		// Once loaded it renders at once, without the empty moment of Suspense
		const [Component] = useState<ComponentType<any>>(() => Loaded ?? Lazy);

		return (
			<ErrorBoundary
				onError={(error: any) => {
					// React keeps a failed load: start over the next time it is shown
					Lazy = lazy(loadAndKeep);
					window.displayError(error);
					onLoadError?.();
				}}
			>
				<Suspense>
					<Component {...props} />
				</Suspense>
			</ErrorBoundary>
		);
	};
	return LazyComponent;
};

/**
 * Loads them in the background, so that they open without a delay, and also
 * after a release has replaced the files on the server.
 */
export const preloadLazyComponents = () =>
	preloads.forEach((preload) => preload().catch(console.warn));

export default lazyComponent;
