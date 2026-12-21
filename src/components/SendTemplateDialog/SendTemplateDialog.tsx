import React, { useEffect, useRef, useState } from 'react';
import SendTemplateMessage from '@src/components/SendTemplateDialog/SendTemplateMessage';
import { Alert, AlertTitle } from '@src/components/ui/alert';
import { Button } from '@src/components/ui/button';
import {
	Dialog,
	DialogBody,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@src/components/ui/dialog';
import { useTranslation } from 'react-i18next';
import { generateTemplateMessagePayload } from '@src/helpers/ChatHelper';
import PubSub from 'pubsub-js';
import {
	EVENT_TOPIC_SEND_TEMPLATE_MESSAGE_ERROR,
	EVENT_TOPIC_SENT_TEMPLATE_MESSAGE,
} from '@src/Constants';
import { Template } from '@src/types/templates';
import { CreateMessageRequest } from '@src/types/messages';
import { makeMutable } from '@src/helpers/DataHelper';
import { isMarketingTemplateBlocked } from '@src/helpers/PersonHelper';
import { Person } from '@src/types/persons';

export type Props = {
	isVisible: boolean;
	setVisible: (visible: boolean) => void;
	chosenTemplate?: Template;
	// The recipient, to warn when the template will not reach them
	person?: Person;
	onSend: (template: Template) => void;
	sendCallback?: () => void;
	selectTemplateCallback?: () => void;
};

const SendTemplateDialog: React.FC<Props> = ({
	isVisible,
	setVisible,
	chosenTemplate,
	person,
	onSend,
	sendCallback,
	selectTemplateCallback,
}) => {
	const { t } = useTranslation();

	const [isSending, setSending] = useState(false);
	const [errors, setErrors] = useState<string[]>();
	const [sentTemplateMessage, setSentTemplateMessage] = useState<Template>();

	const dialogContentRef = useRef<HTMLDivElement>(null);
	const sendButtonRef = useRef<HTMLButtonElement>();

	useEffect(() => {
		if (!isVisible) {
			setErrors(undefined);
		}
	}, [isVisible]);

	useEffect(() => {
		const onSendTemplateMessageError = function (msg: any, data: any) {
			setErrors(data);
			setSending(false);

			// Scroll to bottom
			if (dialogContentRef.current) {
				dialogContentRef.current.scrollTop =
					dialogContentRef.current.scrollHeight;
			}
		};

		const sendTemplateMessageErrorEventToken = PubSub.subscribe(
			EVENT_TOPIC_SEND_TEMPLATE_MESSAGE_ERROR,
			onSendTemplateMessageError
		);

		const onSentTemplateMessage = function (
			msg: any,
			data: CreateMessageRequest
		) {
			// Make data mutable
			data = makeMutable(data);

			// Remove injected fields
			delete data.wa_id;
			delete data.pending_message_unique_id;

			// Check if sent message is equal to current pending one
			if (
				sentTemplateMessage !== undefined &&
				JSON.stringify(data) ===
					JSON.stringify(generateTemplateMessagePayload(sentTemplateMessage))
			) {
				close();
				setSending(false);
			}
		};

		const sentTemplateMessageEventToken = PubSub.subscribe(
			EVENT_TOPIC_SENT_TEMPLATE_MESSAGE,
			onSentTemplateMessage
		);

		return () => {
			PubSub.unsubscribe(sendTemplateMessageErrorEventToken);
			PubSub.unsubscribe(sentTemplateMessageEventToken);
		};
	}, [dialogContentRef.current, sentTemplateMessage]);

	const close = () => {
		setVisible(false);
	};

	const sendByRef = () => {
		setSending(true);
		sendButtonRef.current?.click();

		selectTemplateCallback?.();
	};

	const sendAction = (template: Template) => {
		const messageToBeSent = template ?? chosenTemplate;
		setSentTemplateMessage(messageToBeSent);
		onSend(messageToBeSent);
		sendCallback?.();
	};

	if (!chosenTemplate) {
		return <></>;
	}

	return (
		<Dialog open={isVisible} onOpenChange={(isOpen) => !isOpen && close()}>
			<DialogContent aria-describedby={undefined}>
				<DialogHeader>
					<DialogTitle>{t('Send a template message')}</DialogTitle>
				</DialogHeader>
				<DialogBody ref={dialogContentRef}>
					{/* Warn only: the contact does not say whether the opt-out was
					    made in WhatsApp (Meta fails the send with 131050) or by
					    keyword (the API refuses it, and the error shows below) */}
					{isMarketingTemplateBlocked(person, chosenTemplate) && (
						<Alert
							severity="warning"
							className="mb-4"
							data-test-id="marketing-opt-out-warning"
						>
							<AlertTitle>
								{t('This customer opted out of marketing messages')}
							</AlertTitle>
							{t(
								'Marketing templates are not delivered to them. Use a utility template, or reply while the customer care window is open.'
							)}
						</Alert>
					)}

					<SendTemplateMessage
						data={chosenTemplate}
						send={(template: Template) => sendAction(template)}
						setSending={setSending}
						setErrors={setErrors}
						// @ts-ignore
						sendButtonInnerRef={sendButtonRef}
					/>

					{errors && (
						<div className="templateMessagesDialogErrors">
							{errors.map((err: any, index) => (
								<Alert key={index} severity="error" className="mb-[5px]">
									<AlertTitle>{err.title}</AlertTitle>
									{err.details}
								</Alert>
							))}
						</div>
					)}
				</DialogBody>
				<DialogFooter>
					<Button variant="ghost" color="secondary" onClick={close}>
						{t('Close')}
					</Button>
					<Button
						variant="ghost"
						color="primary"
						onClick={sendByRef}
						disabled={isSending}
						autoFocus
						data-test-id="send-template-message-button"
					>
						{t('Send')}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
};

export default SendTemplateDialog;
