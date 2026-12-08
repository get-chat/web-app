import React, { useEffect, useState } from 'react';
import { Provider } from 'react-redux';
import i18next from 'i18next';
import { Direction } from 'radix-ui';
import { store } from './store';
import AppBody from '@src/AppBody';
import { TooltipProvider } from '@src/components/ui/tooltip';
import { Toaster } from '@src/components/ui/sonner';

// The interface language's direction: Radix positions selects and moves
// through menus with the arrow keys by it
const useLayoutDirection = () => {
	const [direction, setDirection] = useState(() =>
		i18next.dir(i18next.language)
	);
	useEffect(() => {
		const update = (language: string) => setDirection(i18next.dir(language));
		i18next.on('languageChanged', update);
		return () => i18next.off('languageChanged', update);
	}, []);
	return direction;
};

const App: React.FC = () => {
	const direction = useLayoutDirection();
	return (
		<Provider store={store}>
			<Direction.Provider dir={direction}>
				<TooltipProvider>
					<AppBody />
					<Toaster />
				</TooltipProvider>
			</Direction.Provider>
		</Provider>
	);
};

export default App;
