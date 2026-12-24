import React, { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
	createSavedResponse,
	updateSavedResponse,
} from '@src/api/savedResponsesApi';
import { Alert } from '@src/components/ui/alert';
import { Badge } from '@src/components/ui/badge';
import { Button } from '@src/components/ui/button';
import {
	Dialog,
	DialogBody,
	DialogContent,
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
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@src/components/ui/select';
import { Textarea } from '@src/components/ui/textarea';
import { getErrorBody, getErrorReason } from '@src/helpers/ErrorHelper';
import { APP_LANGUAGES } from '@src/helpers/LanguageHelper';
import {
	formatVariable,
	hasBalancedBraces,
	SAVED_RESPONSE_VARIABLES,
} from '@src/helpers/SavedResponseHelper';
import {
	SavedResponse,
	UpdateSavedResponseRequest,
} from '@src/types/savedResponses';

// The limits of the API
const TITLE_MAX_LENGTH = 100;
const CATEGORY_MAX_LENGTH = 50;
const SHORTCUT_MAX_LENGTH = 32;

// Radix has no item with an empty value
const NO_LANGUAGE = 'none';

const FIELDS = ['text', 'title', 'shortcut', 'category', 'language'] as const;
type FieldName = typeof FIELDS[number];
type Values = Record<FieldName, string>;

const getValues = (savedResponse?: SavedResponse): Values => ({
	// A text saved in the Hub may have CRLF, which a textarea counts as one
	// character: a variable would be inserted at the wrong place
	text: savedResponse?.text.replace(/\r\n/g, '\n') ?? '',
	title: savedResponse?.title ?? '',
	shortcut: savedResponse?.shortcut ?? '',
	category: savedResponse?.category ?? '',
	language: savedResponse?.language ?? '',
});

interface Props {
	/** The one to edit; none creates one */
	savedResponse?: SavedResponse;
	/** Offered while typing a category */
	categories: string[];
	onClose: () => void;
	onSaved: () => void;
}

const SavedResponseDialog: React.FC<Props> = ({
	savedResponse,
	categories,
	onClose,
	onSaved,
}) => {
	const { t } = useTranslation();
	const id = useId();
	const textRef = useRef<HTMLTextAreaElement>(null);

	const [initialValues] = useState(() => getValues(savedResponse));
	const [values, setValues] = useState(initialValues);
	const [errors, setErrors] = useState<Partial<Values>>({});
	const [failure, setFailure] = useState<string>();
	const [isRequesting, setRequesting] = useState(false);

	const setValue = (name: FieldName, value: string) => {
		setValues((prevState) => ({ ...prevState, [name]: value }));
		setErrors((prevState) => ({ ...prevState, [name]: undefined }));
	};

	const insertVariable = (name: string) => {
		const textarea = textRef.current;
		const start = textarea?.selectionStart ?? values.text.length;
		const end = textarea?.selectionEnd ?? start;
		const variable = formatVariable(name);
		const cursor = start + variable.length;
		// The browser moves the cursor to the end when the new text is rendered
		flushSync(() =>
			setValue(
				'text',
				values.text.slice(0, start) + variable + values.text.slice(end)
			)
		);
		textarea?.focus();
		textarea?.setSelectionRange(cursor, cursor);
	};

	const save = async () => {
		if (isRequesting) return;

		// Only what was changed: the API checks a text again when it is sent
		const changes: UpdateSavedResponseRequest = {};
		FIELDS.forEach((name) => {
			if (values[name] === initialValues[name]) return;
			if (name === 'text') changes.text = values.text;
			else changes[name] = values[name].trim() || null;
		});

		if (values.text.trim() === '') {
			setErrors({ text: t('Enter a text.') });
			return;
		}
		if (changes.text && !hasBalancedBraces(changes.text)) {
			setErrors({
				text: t('Write a variable with two curly braces on each side.'),
			});
			return;
		}
		if (Object.keys(changes).length === 0) {
			onClose();
			return;
		}

		setErrors({});
		setFailure(undefined);
		setRequesting(true);
		try {
			if (savedResponse) {
				await updateSavedResponse(savedResponse.id, changes);
			} else {
				await createSavedResponse({ ...changes, text: values.text });
			}
		} catch (error) {
			console.error(error);
			const body = getErrorBody(error);
			const fieldErrors: Partial<Values> = {};
			FIELDS.forEach((name) => {
				const message = body?.[name]?.[0];
				if (typeof message === 'string')
					// Its curly braces are text, not i18next's
					fieldErrors[name] = t(message, { skipInterpolation: true });
			});
			setErrors(fieldErrors);
			if (Object.keys(fieldErrors).length === 0) {
				setFailure(t(getErrorReason(error) ?? 'An error has occurred.'));
			}
			setRequesting(false);
			return;
		}
		onSaved();
		onClose();
	};

	const field = (name: FieldName) => ({
		id: `${id}-${name}`,
		'aria-invalid': errors[name] ? true : undefined,
	});

	// One set through the API may not be a language of the web app
	const languages = [
		...APP_LANGUAGES.map(({ code, nativeName }) => ({ code, nativeName })),
		...(initialValues.language &&
		!APP_LANGUAGES.some(({ code }) => code === initialValues.language)
			? [
					{
						code: initialValues.language,
						nativeName: initialValues.language.toUpperCase(),
					},
			  ]
			: []),
	];

	// Not while saving: the end of it would close whatever was opened next
	const close = () => {
		if (!isRequesting) onClose();
	};

	return (
		<Dialog open onOpenChange={(isOpen) => !isOpen && close()}>
			<DialogContent aria-describedby={undefined}>
				<DialogHeader>
					<DialogTitle>
						{savedResponse ? t('Edit quick reply') : t('New quick reply')}
					</DialogTitle>
				</DialogHeader>
				<DialogBody className="flex flex-col gap-3.75">
					<Field
						className="gap-1.5"
						data-invalid={errors.text ? true : undefined}
					>
						<FieldLabel htmlFor={`${id}-text`}>{t('Text')}</FieldLabel>
						<Textarea
							{...field('text')}
							ref={textRef}
							dir="auto"
							className="max-h-60"
							value={values.text}
							onChange={(event) => setValue('text', event.target.value)}
							autoFocus
						/>
						{errors.text && <FieldError>{errors.text}</FieldError>}
						<div className="flex flex-wrap gap-1.5">
							{SAVED_RESPONSE_VARIABLES.map((name) => (
								<Badge key={name} asChild>
									<button type="button" onClick={() => insertVariable(name)}>
										<bdi>{formatVariable(name)}</bdi>
									</button>
								</Badge>
							))}
						</div>
						<FieldDescription>
							{t(
								'Variables are filled in when you insert the quick reply into a chat.'
							)}
						</FieldDescription>
					</Field>
					<Field
						className="gap-1.5"
						data-invalid={errors.title ? true : undefined}
					>
						<FieldLabel htmlFor={`${id}-title`}>{t('Title')}</FieldLabel>
						<Input
							{...field('title')}
							dir="auto"
							maxLength={TITLE_MAX_LENGTH}
							value={values.title}
							onChange={(event) => setValue('title', event.target.value)}
						/>
						{errors.title && <FieldError>{errors.title}</FieldError>}
					</Field>
					<Field
						className="gap-1.5"
						data-invalid={errors.shortcut ? true : undefined}
					>
						<FieldLabel htmlFor={`${id}-shortcut`}>{t('Shortcut')}</FieldLabel>
						<Input
							{...field('shortcut')}
							dir="ltr"
							maxLength={SHORTCUT_MAX_LENGTH}
							autoCapitalize="none"
							autoCorrect="off"
							spellCheck={false}
							value={values.shortcut}
							onChange={(event) =>
								setValue(
									'shortcut',
									event.target.value.toLowerCase().replace(/^\//, '')
								)
							}
						/>
						{errors.shortcut && <FieldError>{errors.shortcut}</FieldError>}
						<FieldDescription>
							{t('Type / and the shortcut in a chat to find it.')}
						</FieldDescription>
					</Field>
					<Field
						className="gap-1.5"
						data-invalid={errors.category ? true : undefined}
					>
						<FieldLabel htmlFor={`${id}-category`}>{t('Category')}</FieldLabel>
						<Input
							{...field('category')}
							dir="auto"
							maxLength={CATEGORY_MAX_LENGTH}
							list={`${id}-categories`}
							value={values.category}
							onChange={(event) => setValue('category', event.target.value)}
						/>
						<datalist id={`${id}-categories`}>
							{categories.map((category) => (
								<option key={category} value={category} />
							))}
						</datalist>
						{errors.category && <FieldError>{errors.category}</FieldError>}
					</Field>
					<Field
						className="gap-1.5"
						data-invalid={errors.language ? true : undefined}
					>
						<FieldLabel htmlFor={`${id}-language`}>{t('Language')}</FieldLabel>
						<Select
							value={values.language || NO_LANGUAGE}
							onValueChange={(value) =>
								setValue('language', value === NO_LANGUAGE ? '' : value)
							}
						>
							<SelectTrigger {...field('language')} className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value={NO_LANGUAGE}>{t('Not set')}</SelectItem>
								{languages.map(({ code, nativeName }) => (
									<SelectItem key={code} value={code}>
										{nativeName}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						{errors.language && <FieldError>{errors.language}</FieldError>}
					</Field>
					{failure && <Alert severity="error">{failure}</Alert>}
				</DialogBody>
				<DialogFooter>
					<Button
						variant="ghost"
						color="secondary"
						onClick={close}
						disabled={isRequesting}
					>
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

export default SavedResponseDialog;
