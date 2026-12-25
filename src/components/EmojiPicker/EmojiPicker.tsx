import React from 'react';
// @ts-ignore
import { NimblePicker } from 'emoji-mart';
import data from 'emoji-mart/data/facebook.json';
import { EMOJI_SET, EMOJI_SHEET_SIZE } from '@src/Constants';

interface Props {
	onSelect: (emoji: any) => void;
}

const EmojiPicker: React.FC<Props> = ({ onSelect }) => (
	<NimblePicker
		set={EMOJI_SET}
		sheetSize={EMOJI_SHEET_SIZE}
		data={data}
		showPreview={false}
		emojiSize={32}
		onSelect={onSelect}
	/>
);

export default EmojiPicker;
