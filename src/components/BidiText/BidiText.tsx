import React from 'react';
import { getTextDirection } from '@src/helpers/TextDirectionHelper';

/**
 * A name or other text in its own direction, isolated from the text around
 * it (an English name in the Arabic interface, and the other way round). Text
 * without letters, such as a phone number standing in for a name, reads left
 * to right.
 */
const BidiText: React.FC<{ children?: string | null }> = ({ children }) => (
	<bdi dir={getTextDirection(children) ?? 'ltr'}>{children}</bdi>
);

export default BidiText;
