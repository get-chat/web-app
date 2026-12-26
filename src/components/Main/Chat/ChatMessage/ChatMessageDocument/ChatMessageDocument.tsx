import { FC } from 'react';
import { useTranslation } from 'react-i18next';
import InsertDriveFileIcon from '@src/components/icons/Draft';

import { Message } from '@src/types/messages';
import { getHeaderDocument } from '@src/helpers/MessageHelper';

interface ChatMessageDocumentProps {
	data: Message;
}

const ChatMessageDocument: FC<ChatMessageDocumentProps> = ({ data }) => {
	const { t } = useTranslation();
	const document = data.waba_payload?.document;
	const headerDocument = getHeaderDocument(data);
	const filename = [document?.filename, headerDocument?.filename].find(
		(name) => typeof name === 'string' && name.trim()
	);

	// An empty download attribute lets the browser choose the filename.
	const download =
		filename ?? (typeof document?.filename === 'string' ? '' : undefined);

	return (
		<a
			// A grey card reaching to the bubble's edges, like the other media.
			// `!` on the text colour: the bubble colours every link light blue.
			className="-mx-1.5 -mt-px mb-1 flex rounded-[6px] bg-[rgba(0,0,45,0.05)] px-1.5 py-2.5 text-[#4a4a4a]! hover:bg-[rgba(0,0,45,0.08)]"
			href={document?.link ?? headerDocument?.link}
			download={download}
			target="_blank"
		>
			<InsertDriveFileIcon fontSize="small" />
			<span className="ms-1.25 min-w-0 wrap-anywhere" dir="auto">
				{document?.caption ?? (filename || t('Document'))}
			</span>
		</a>
	);
};

export default ChatMessageDocument;
