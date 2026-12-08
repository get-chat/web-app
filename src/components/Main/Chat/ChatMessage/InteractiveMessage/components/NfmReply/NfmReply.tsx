import PrintMessage from '@src/components/PrintMessage';
import React, { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import reportMalformedInteractive from '@src/components/Main/Chat/ChatMessage/InteractiveMessage/reportMalformedInteractive';

interface Props {
	data?: any;
	messageId?: string;
}

// The Flow's response, or undefined when it is missing or not a JSON object
const parseResponse = (responseJson: unknown) => {
	if (typeof responseJson !== 'string') return undefined;
	try {
		const response = JSON.parse(responseJson);
		return response && typeof response === 'object' ? response : undefined;
	} catch {
		return undefined;
	}
};

// A Flow answer as text: checkbox groups arrive as arrays, photo and document
// picker answers as file objects (named by their file name), other nested
// values as objects
const formatValue = (value: unknown): string => {
	if (value === null || value === undefined) return '';
	if (Array.isArray(value)) return value.map(formatValue).join(', ');
	if (typeof value === 'object') {
		const { file_name } = value as { file_name?: unknown };
		if (typeof file_name === 'string' && file_name) return file_name;
		return JSON.stringify(value);
	}
	return String(value);
};

const NfmReply: React.FC<Props> = ({ data, messageId }) => {
	const { t } = useTranslation();
	const response = useMemo(
		() => parseResponse(data?.response_json),
		[data?.response_json]
	);

	// Each Flow defines its own fields, so list whatever it answered, with the
	// flow token (which every response carries) last
	const fields = useMemo(
		() =>
			response
				? Object.entries(response).filter(([key]) => key !== 'flow_token')
				: [],
		[response]
	);

	// A missing nfm_reply itself is reported by InteractiveMessage
	const isResponseMalformed = Boolean(data) && !response;
	useEffect(() => {
		if (isResponseMalformed) {
			reportMalformedInteractive(
				'nfm_reply',
				'unreadable response_json',
				messageId
			);
		}
	}, [isResponseMalformed, messageId]);

	return (
		<>
			{data && (
				<>
					{data.body && (
						<h5>
							<PrintMessage linkify message={data.body} />
						</h5>
					)}

					{response && (
						<ul
							className="[word-break:break-word]"
							style={{ paddingInlineStart: 15 }}
						>
							{fields.map(([key, value]) => (
								<li key={key}>
									{key}: {formatValue(value)}
								</li>
							))}
							{response.flow_token !== undefined && (
								<li>
									{t('Flow token:')} {formatValue(response.flow_token)}
								</li>
							)}
						</ul>
					)}
				</>
			)}
		</>
	);
};

export default NfmReply;
