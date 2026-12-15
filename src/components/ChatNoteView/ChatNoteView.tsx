import React, { useMemo, useState } from 'react';
import Moment from 'react-moment';
import PubSub from 'pubsub-js';
import { useTranslation } from 'react-i18next';
import { ChatNote } from '@src/types/chatNotes';
import { User } from '@src/types/users';
import { useAppSelector } from '@src/store/hooks';
import StickyNoteIcon from '@src/components/icons/StickyNote2';
import EditIcon from '@src/components/icons/Edit';
import DeleteIcon from '@src/components/icons/Delete';
import { Button } from '@src/components/ui/button';
import { Textarea } from '@src/components/ui/textarea';
import NotePaper, { NotePaperText } from '@src/components/NotePaper';
import { SimpleTooltip } from '@src/components/ui/tooltip';
import {
	Dialog,
	DialogBody,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@src/components/ui/dialog';
import { deleteChatNote, updateChatNote } from '@src/api/chatNotesApi';
import { EVENT_TOPIC_CHAT_NOTE } from '@src/Constants';
import {
	extractMentionedUserIds,
	getUserDisplayName,
	isComposingText,
} from '@src/helpers/ChatNoteHelper';
import { getNoteRequestError } from '@src/helpers/ChatNoteErrors';

export const NOTE_TEXT_MAX_LENGTH = 4096;

interface Props {
	data: ChatNote;
	// The chat's readers, apart from the current user
	mentionableUsers?: User[];
}

/** Splits the text so that the @usernames of mentioned users stand out */
export const splitMentions = (text: string, usernames: string[]) =>
	usernames.length === 0
		? [text]
		: text.split(/(@[^\s]+)/).filter((part) => part !== '');

export const isMentionPart = (part: string, usernames: string[]) => {
	if (!part.startsWith('@')) return false;
	const username = part.slice(1).replace(/[.,!?;:)]+$/, '');
	return usernames.some(
		(name) => name.toLowerCase() === username.toLowerCase()
	);
};

/** An internal note in the chat's timeline: the team sees it, the customer never does */
const ChatNoteView: React.FC<Props> = ({ data, mentionableUsers = [] }) => {
	const { t } = useTranslation();
	const currentUser = useAppSelector((state) => state.currentUser.value);
	const users = useAppSelector((state) => state.users.value);
	const isReadOnly = useAppSelector((state) => state.UI.isReadOnly);

	const [isEditing, setEditing] = useState(false);
	const [draft, setDraft] = useState(data.text);
	const [isSaving, setSaving] = useState(false);
	const [isDeleteDialogVisible, setDeleteDialogVisible] = useState(false);

	const isAuthor = !!currentUser && data.author?.id === currentUser.id;
	const isAdmin = currentUser?.profile?.role === 'admin';

	const mentionedUsernames = useMemo(
		() =>
			data.mentioned_user_ids
				.map((id) => users[id]?.username)
				.filter((username): username is string => !!username),
		[data.mentioned_user_ids, users]
	);

	const authorName = data.author
		? getUserDisplayName(data.author)
		: t('Deleted user');

	const save = async () => {
		const text = draft.trim();
		if (!text || isSaving) return;
		setSaving(true);
		try {
			// Whom the note mentions follows the @usernames left in its text:
			// the chat's readers, and those it mentions already (kept even
			// when they no longer read the chat)
			const candidates = new Map(
				mentionableUsers.map((user) => [user.id, user])
			);
			data.mentioned_user_ids.forEach((id) => {
				const user = users[id];
				if (user && user.id !== currentUser?.id) candidates.set(id, user);
			});
			const mentionedUserIds = extractMentionedUserIds(text, [
				...candidates.values(),
			]);
			const note = await updateChatNote(data.id, {
				text,
				mentioned_user_ids: mentionedUserIds,
			});
			PubSub.publish(EVENT_TOPIC_CHAT_NOTE, { action: 'edited', note });
			setEditing(false);
		} catch (error) {
			window.displayCustomError(
				getNoteRequestError(error) ?? t('The note could not be saved.')
			);
		} finally {
			setSaving(false);
		}
	};

	const remove = async () => {
		setDeleteDialogVisible(false);
		try {
			await deleteChatNote(data.id);
			PubSub.publish(EVENT_TOPIC_CHAT_NOTE, {
				action: 'deleted',
				note: { ...data, text: '', mentioned_user_ids: [] },
			});
		} catch (error) {
			window.displayCustomError(
				getNoteRequestError(error) ?? t('The note could not be deleted.')
			);
		}
	};

	return (
		<div className="mb-4 flex justify-center px-2.5" data-testid="chat-note">
			<NotePaper
				label={t('Internal note')}
				className="group/note w-full max-w-[min(440px,85%)]"
				paperClassName="px-3 pt-2 pb-3 text-[13px]"
			>
				<div className="mb-1 flex items-center gap-1.5 text-[11px]">
					<StickyNoteIcon className="size-3.5! shrink-0 text-warning!" />
					<span className="font-semibold text-warning">
						{t('Internal note')}
					</span>
					<span className="truncate font-semibold text-ink/70">
						{authorName}
					</span>
					<span className="shrink-0 text-ink/50">
						<Moment date={data.created_at} format="H:mm" unix />
						{data.edited_at && (
							<span className="ms-1" data-testid="chat-note-edited">
								{t('(edited)')}
							</span>
						)}
					</span>

					{!isReadOnly && !isEditing && (isAuthor || isAdmin) && (
						<div className="ms-auto flex shrink-0 gap-0.5 opacity-0 transition-opacity group-focus-within/note:opacity-100 group-hover/note:opacity-100 max-md:opacity-100">
							{isAuthor && (
								<SimpleTooltip title={t('Edit')} side="top">
									<Button
										type="button"
										variant="ghost"
										color="neutral"
										size="icon-xs"
										className="rounded-full"
										aria-label={t('Edit note')}
										onClick={() => {
											setDraft(data.text);
											setEditing(true);
										}}
									>
										<EditIcon className="size-3.5!" />
									</Button>
								</SimpleTooltip>
							)}
							<SimpleTooltip title={t('Delete')} side="top">
								<Button
									type="button"
									variant="ghost"
									color="neutral"
									size="icon-xs"
									className="rounded-full"
									aria-label={t('Delete note')}
									onClick={() => setDeleteDialogVisible(true)}
								>
									<DeleteIcon className="size-3.5!" />
								</Button>
							</SimpleTooltip>
						</div>
					)}
				</div>

				{isEditing ? (
					<div className="flex flex-col gap-1.5">
						<Textarea
							value={draft}
							maxLength={NOTE_TEXT_MAX_LENGTH}
							onChange={(event) => setDraft(event.target.value)}
							onKeyDown={(event) => {
								if (isComposingText(event)) return;
								if (event.key === 'Enter' && !event.shiftKey) {
									event.preventDefault();
									save();
								} else if (event.key === 'Escape') {
									setEditing(false);
								}
							}}
							autoFocus
							dir="auto"
							aria-label={t('Edit note')}
						/>
						<div className="flex justify-end gap-1.5">
							<Button
								type="button"
								variant="ghost"
								color="secondary"
								size="sm"
								onClick={() => setEditing(false)}
							>
								{t('Cancel')}
							</Button>
							<Button
								type="button"
								color="primary"
								size="sm"
								disabled={!draft.trim() || isSaving}
								onClick={save}
							>
								{t('Save')}
							</Button>
						</div>
					</div>
				) : (
					<NotePaperText>
						{splitMentions(data.text, mentionedUsernames).map((part, index) =>
							isMentionPart(part, mentionedUsernames) ? (
								<span key={index} className="font-semibold text-warning">
									{part}
								</span>
							) : (
								<React.Fragment key={index}>{part}</React.Fragment>
							)
						)}
					</NotePaperText>
				)}
			</NotePaper>

			<Dialog
				open={isDeleteDialogVisible}
				onOpenChange={(isOpen) => !isOpen && setDeleteDialogVisible(false)}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>{t('Delete note')}</DialogTitle>
					</DialogHeader>
					<DialogBody>
						<DialogDescription>
							{t('Are you sure you want to delete this note?')}
						</DialogDescription>
					</DialogBody>
					<DialogFooter>
						<Button
							variant="ghost"
							color="secondary"
							onClick={() => setDeleteDialogVisible(false)}
						>
							{t('No')}
						</Button>
						<Button variant="ghost" color="primary" onClick={remove} autoFocus>
							{t('Yes')}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
};

export default ChatNoteView;
