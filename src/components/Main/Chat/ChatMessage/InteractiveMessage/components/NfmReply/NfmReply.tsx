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

const NfmReply: React.FC<Props> = ({ data, messageId }) => {
	const { t } = useTranslation();
	const response = useMemo(
		() => parseResponse(data?.response_json),
		[data?.response_json]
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
						<ul style={{ paddingLeft: 15 }}>
							<li>
								{t('Name:')} {response.name}
							</li>
							<li>
								{t('Order number:')} {response.orderNumber}
							</li>
							<li>
								{t('Topic radio:')} {response.topicRadio}
							</li>
							<li>
								{t('Description:')} {response.description}
							</li>
							<li>
								{t('Flow token:')} {response.flow_token}
							</li>
						</ul>
					)}
				</>
			)}
		</>
	);
};

export default NfmReply;
