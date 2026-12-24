import { RefObject, useEffect } from 'react';
import { findVariableRanges } from '@src/helpers/SavedResponseHelper';

// Styled by ::highlight(unfilled-variable) in tailwind.css
const HIGHLIGHT_NAME = 'unfilled-variable';

/**
 * Marks the variables in the composer. A CSS highlight changes nothing in the
 * text, so the cursor and undo keep working; browsers without it show the hint
 * above the composer only.
 */
const useVariableHighlight = (
	editable: RefObject<HTMLElement>,
	hasVariables: boolean,
	input: string
) => {
	useEffect(() => {
		// Not in the DOM types of our TypeScript version yet
		const highlights = (window.CSS as any)?.highlights;
		const Highlight = (window as any).Highlight;
		if (!highlights || !Highlight || !hasVariables || !editable.current) return;

		const ranges: Range[] = [];
		const walker = document.createTreeWalker(
			editable.current,
			NodeFilter.SHOW_TEXT
		);
		while (walker.nextNode()) {
			const node = walker.currentNode;
			for (const { start, end } of findVariableRanges(node.nodeValue ?? '')) {
				const range = document.createRange();
				range.setStart(node, start);
				range.setEnd(node, end);
				ranges.push(range);
			}
		}
		highlights.set(HIGHLIGHT_NAME, new Highlight(...ranges));
		return () => {
			highlights.delete(HIGHLIGHT_NAME);
		};
	}, [hasVariables, input]);
};

export default useVariableHighlight;
