import React, { useContext, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { updateUser } from '@src/api/usersApi';
import { AppConfigContext } from '@src/contexts/AppConfigContext';
import { getHubURL } from '@src/helpers/URLHelper';
import { User, UserRole } from '@src/types/users';
import BidiText from '@src/components/BidiText';
import { Alert } from '@src/components/ui/alert';
import { Button } from '@src/components/ui/button';
import {
	Dialog,
	DialogBody,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@src/components/ui/dialog';
import {
	Field,
	FieldDescription,
	FieldError,
	FieldLabel,
} from '@src/components/ui/field';
import { Input } from '@src/components/ui/input';

interface Props {
	user: User;
	onClose: () => void;
	onSaved: () => void;
}

/**
 * A user's own maximum of open chats, for admins. The default of the inbox is
 * changed in the admin panel only: the API has no field for it.
 */
const MaxOpenChatsDialog: React.FC<Props> = ({ user, onClose, onSaved }) => {
	const { t } = useTranslation();
	const config = useContext(AppConfigContext);
	const id = useId();

	const inputRef = useRef<HTMLInputElement>(null);
	const [value, setValue] = useState(
		user.profile.max_open_chats?.toString() ?? ''
	);
	const [isInvalid, setInvalid] = useState(false);
	const [hasFailed, setFailed] = useState(false);
	const [isRequesting, setRequesting] = useState(false);

	const save = async () => {
		if (isRequesting) return;

		// The browser reports text that is no number as an empty value, which
		// would remove the maximum
		const isNumber = !inputRef.current?.validity.badInput;
		if (!isNumber || !/^\d*$/.test(value)) {
			setInvalid(true);
			return;
		}

		setFailed(false);
		setRequesting(true);

		try {
			await updateUser(user.id, {
				profile: {
					role: user.profile.role as UserRole,
					max_open_chats: value === '' ? null : parseInt(value),
				},
			});
		} catch (error) {
			console.error(error);
			setFailed(true);
			setRequesting(false);
			return;
		}

		onSaved();
		onClose();
	};

	return (
		<Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
			<DialogContent size="xs">
				<DialogHeader>
					<DialogTitle>{t('Change maximum of open chats')}</DialogTitle>
				</DialogHeader>
				<DialogBody>
					<DialogDescription className="mb-3.75">
						<BidiText>{user.username}</BidiText>
					</DialogDescription>
					<Field className="gap-1.5" data-invalid={isInvalid || undefined}>
						<FieldLabel htmlFor={`${id}-maximum`}>
							{t('Maximum of open chats')}
						</FieldLabel>
						<Input
							ref={inputRef}
							id={`${id}-maximum`}
							type="number"
							min={0}
							step={1}
							value={value}
							placeholder={t('Inbox default')}
							onChange={(event) => {
								setValue(event.target.value);
								setInvalid(false);
							}}
							onKeyDown={(event) => event.key === 'Enter' && save()}
							aria-invalid={isInvalid || undefined}
							autoFocus
						/>
						{isInvalid && (
							<FieldError>
								{t('Enter a whole number, or leave the field empty.')}
							</FieldError>
						)}
						<FieldDescription>
							{t(
								'Automatic assignment skips this user once they have this many open chats. Leave it empty to use the default of the inbox, or enter 0 for no automatic chats.'
							)}
						</FieldDescription>
						<FieldDescription>
							<a
								href={
									getHubURL(config?.API_BASE_URL ?? '') +
									'main/useravailabilitysettings/'
								}
								target="_blank"
							>
								{t('Change the default of the inbox')}
							</a>
						</FieldDescription>
					</Field>
					{hasFailed && (
						<Alert className="mt-2.5" severity="error">
							{t('An error has occurred.')}
						</Alert>
					)}
				</DialogBody>
				<DialogFooter>
					<Button variant="ghost" color="secondary" onClick={onClose}>
						{t('Cancel')}
					</Button>
					<Button
						variant="ghost"
						color="primary"
						onClick={save}
						disabled={isRequesting}
					>
						{t('Save')}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
};

export default MaxOpenChatsDialog;
