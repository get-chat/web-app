import React, { useEffect, useMemo, useState } from 'react';
import { Button } from '@src/components/ui/button';
import { ClickAwayListener } from '@src/components/ui/click-away-listener';
import {
	Dialog,
	DialogBody,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@src/components/ui/dialog';
import { SimpleTooltip } from '@src/components/ui/tooltip';
import AddIcon from '@src/components/icons/Add';
import EditIcon from '@src/components/icons/Edit';
import ReplyIcon from '@src/components/icons/Reply';
import DeleteOutlineIcon from '@src/components/icons/Delete';
import { useTranslation } from 'react-i18next';
import { useAppDispatch, useAppSelector } from '@src/store/hooks';
import { setState } from '@src/store/reducers/UIReducer';
import useSavedResponses from '@src/components/SavedResponseList/useSavedResponses';
import { cn } from '@src/lib/utils';
import {
	footerPanelBoxClassName,
	footerPanelBubbleClassName,
	footerPanelClassName,
	footerPanelEmptyClassName,
	footerPanelItemClassName,
	footerPanelListClassName,
} from '@src/styles/footerPanelClassNames';
import { messageBubbleClassName } from '@src/components/Main/Chat/ChatMessage/messageBubble';
import { MessageType } from '@src/types/messages';
import MessageActionButton from '@src/components/MessageActionButton';
import SearchBar from '@src/components/SearchBar';
import { Badge } from '@src/components/ui/badge';
import SavedResponseDialog from '@src/components/SavedResponseList/SavedResponseDialog';
import { getCurrentLanguage } from '@src/helpers/LanguageHelper';
import {
	getCategories,
	groupSavedResponses,
	searchSavedResponses,
} from '@src/helpers/SavedResponseHelper';
import { SavedResponse } from '@src/types/savedResponses';
import { PanelTransitionProps } from '@src/styles/panelTransitions';

export type Props = {
	/** Puts the quick reply into the composer: the agent sends it */
	insertSavedResponse: (savedResponse: SavedResponse) => void;
} & PanelTransitionProps;

const SavedResponseList: React.FC<Props> = ({
	insertSavedResponse,
	onAnimationEnd,
}) => {
	const { t, i18n } = useTranslation();
	const dispatch = useAppDispatch();

	const [deleteId, setDeleteId] = useState<number>();
	const [open, setOpen] = useState(false);
	// The one being edited, or a new one
	const [edited, setEdited] = useState<SavedResponse | 'new'>();

	const closePanel = () =>
		dispatch(setState({ isSavedResponsesVisible: false }));

	const [search, setSearch] = useState<string>('');

	const savedResponses = useAppSelector((state) => state.savedResponses.value);
	const { listSavedResponses, deleteSavedResponse } = useSavedResponses();

	// What others changed since the app was loaded
	useEffect(() => {
		listSavedResponses();
	}, []);

	const groups = useMemo(
		() =>
			groupSavedResponses(
				searchSavedResponses(savedResponses, search),
				getCurrentLanguage(i18n.resolvedLanguage).code
			),
		[savedResponses, search, i18n.resolvedLanguage]
	);
	const hasCategories = groups.some(({ category }) => category);

	const handleClose = () => {
		setOpen(false);
	};

	const attemptToDelete = (id: number) => {
		setDeleteId(id);
		setOpen(true);
	};

	const handleDeleteSavedResponse = async () => {
		setOpen(false);
		if (deleteId) {
			await deleteSavedResponse(deleteId);
		}
	};

	return (
		<ClickAwayListener
			onClickAway={() => {
				// Not while a dialog is open: it is portaled outside the panel, so
				// its clicks would close both
				if (!open && !edited) closePanel();
			}}
		>
			<div className={footerPanelClassName} onAnimationEnd={onAnimationEnd}>
				<div className={footerPanelBoxClassName}>
					{/* The search sits on the chat background, without its own */}
					<div className="flex items-center pe-2.5 [&_.app-icon]:text-chat-icon! [&_.searchBar\_\_inputContainer]:bg-transparent [&_input::placeholder]:text-chat-icon!">
						<SearchBar
							className="flex-1"
							value={search}
							onChange={setSearch}
							placeholder={t('Search quick replies')}
							isFocusStyleEnabled={false}
						/>
						<SimpleTooltip title={t('New quick reply')}>
							<MessageActionButton
								className="ms-0"
								aria-label={t('New quick reply')}
								onClick={() => setEdited('new')}
							>
								<AddIcon />
							</MessageActionButton>
						</SimpleTooltip>
					</div>
					<div className={footerPanelListClassName}>
						{groups.length === 0 && (
							<div className={footerPanelEmptyClassName}>
								{search
									? t('No quick reply found.')
									: t('No quick replies have been saved yet.')}
							</div>
						)}

						{groups.map(({ category, savedResponses: items }) => (
							<section
								key={category ?? ''}
								className="mb-3.75 last:mb-0"
								aria-label={category}
							>
								{hasCategories && (
									<h3 className="mb-1.5 text-[13px] text-chat-icon-dark">
										{category ? <bdi>{category}</bdi> : t('No category')}
									</h3>
								)}
								{items.map((savedResponse) => (
									<div
										key={savedResponse.id}
										className={footerPanelItemClassName}
										data-testid="saved-response"
									>
										<div
											className={cn(
												messageBubbleClassName({
													type: MessageType.text,
													isOutgoing: true,
												}),
												footerPanelBubbleClassName
											)}
										>
											{(savedResponse.title ||
												savedResponse.shortcut ||
												savedResponse.language) && (
												<div className="mb-0.5 flex flex-wrap items-center gap-1.5">
													{savedResponse.title && (
														<bdi className="font-semibold">
															{savedResponse.title}
														</bdi>
													)}
													{savedResponse.shortcut && (
														<Badge size="sm">
															<bdi>/{savedResponse.shortcut}</bdi>
														</Badge>
													)}
													{savedResponse.language && (
														<Badge size="sm" variant="outline">
															{savedResponse.language.toUpperCase()}
														</Badge>
													)}
												</div>
											)}
											<div
												className="[overflow-wrap:anywhere] whitespace-pre-line"
												dir="auto"
											>
												{savedResponse.text}
											</div>
										</div>

										<SimpleTooltip title={t('Insert')}>
											<MessageActionButton
												aria-label={t('Insert')}
												onClick={() => {
													insertSavedResponse(savedResponse);
													closePanel();
												}}
											>
												<ReplyIcon />
											</MessageActionButton>
										</SimpleTooltip>
										<SimpleTooltip title={t('Edit')}>
											<MessageActionButton
												aria-label={t('Edit')}
												onClick={() => setEdited(savedResponse)}
											>
												<EditIcon />
											</MessageActionButton>
										</SimpleTooltip>
										<SimpleTooltip title={t('Delete')}>
											<MessageActionButton
												tone="delete"
												aria-label={t('Delete')}
												onClick={() => attemptToDelete(savedResponse.id)}
											>
												<DeleteOutlineIcon />
											</MessageActionButton>
										</SimpleTooltip>
									</div>
								))}
							</section>
						))}
					</div>
				</div>

				{edited && (
					<SavedResponseDialog
						savedResponse={edited === 'new' ? undefined : edited}
						categories={getCategories(savedResponses)}
						onClose={() => setEdited(undefined)}
						onSaved={listSavedResponses}
					/>
				)}

				<Dialog open={open} onOpenChange={(isOpen) => !isOpen && handleClose()}>
					<DialogContent>
						<DialogHeader>
							<DialogTitle>{t('Oops!')}</DialogTitle>
						</DialogHeader>
						<DialogBody>
							<DialogDescription>
								{t('Are you sure you want to delete this quick reply?')}
							</DialogDescription>
						</DialogBody>
						<DialogFooter>
							<Button variant="ghost" color="secondary" onClick={handleClose}>
								{t('No')}
							</Button>
							<Button
								variant="ghost"
								color="primary"
								onClick={handleDeleteSavedResponse}
								autoFocus
							>
								{t('Yes')}
							</Button>
						</DialogFooter>
					</DialogContent>
				</Dialog>
			</div>
		</ClickAwayListener>
	);
};

export default SavedResponseList;
