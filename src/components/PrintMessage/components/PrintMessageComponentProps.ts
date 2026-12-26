export interface PrintMessageComponentProps {
	data: {
		text?: string;
		single: boolean;
	};
	linkify: boolean;
	highlightText?: string;
}
