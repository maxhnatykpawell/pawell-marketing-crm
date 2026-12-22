import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Card, Subtask, Comment, Attachment } from '../types';
import { useAppContext } from '../App';
import { uploadFile, reviewPlanWithAI, fetchLinkTitle } from '../api';
import { coverAfterRemoving, isImageAttachment, resolveCover } from '../lib/cardCover';
import {
  X, Calendar, AlignLeft, CheckSquare, Paperclip, Trash2,
  FolderKanban, Clock, Sparkles, Plus, Tag, Users, MessageSquare,
  Image, Image as ImageIcon, Eye, MoreHorizontal, Circle, CheckCircle2, ChevronDown,
  User as UserIcon, Check, AlertTriangle, Link2, ExternalLink, Loader2,
  GripVertical, SquarePlus, Layers, Pencil
} from 'lucide-react';
import { buildShareLink } from '../lib/deepLink';
import { selectableProjects } from '../lib/projectArchive';
import { format } from 'date-fns';
import { uk } from 'date-fns/locale';
import TagPicker from './TagPicker';
import { v4 as uuidv4 } from 'uuid';
import { detectProvider, isExternalUrl, normalizeUrl, suggestLinkName } from '../lib/links';
import { isOverdue, rangeOf, toDayKey, toLocalDate, toStoredDate, todayKey } from '../lib/gantt';
import FileTypeIcon from './FileTypeIcon';
import RichText from './RichText';
import RichTextEditor from './RichTextEditor';
import EmojiPicker from './EmojiPicker';
import MentionSuggestions from './MentionSuggestions';
import Sheet from './chat/Sheet';
import { mentionQueryAt, applyMention, suggestMentions } from '../lib/mentions';

interface Props {
  card: Card;
  onClose: () => void;
}

// Avatar initials helper
function AvatarFallback({ name, color }: { name: string; color?: string }) {
  const initials = name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
  return (
    <div
      className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0"
      style={{ backgroundColor: color || '#f59e0b' }}
    >
      {initials}
    </div>
  );
}

/**
 * Рядок вкладення.
 *
 * Тримає власний стан «файл не завантажився», бо мініатюра — єдине місце, де
 * зникле вкладення видно без кліку. Порожня іконка браузера тут гірша за ніщо:
 * вона виглядає як тимчасовий збій, тож люди перезавантажують сторінку замість
 * того щоб перезалити файл.
 */
const AttachmentRow = React.memo(function AttachmentRow({
  att, canEdit, isCover, onRemove, onSetCover,
}: {
  att: Attachment;
  canEdit: boolean;
  isCover: boolean;
  onRemove: () => void;
  onSetCover: (next: string | null) => void;
}) {
  const [broken, setBroken] = useState(false);
  const isLink = att.kind === 'link' || isExternalUrl(att.url);
  const provider = isLink ? detectProvider(att.url) : null;
  const isImage = isImageAttachment(att);

  if (isLink && provider) {
    return (
      <div className="flex items-center gap-3 p-2 rounded-xl border border-gray-200 hover:border-gray-300 bg-gray-50 hover:bg-white transition group">
        <div
          className="w-12 h-12 rounded-lg bg-white border border-gray-200 flex items-center justify-center shrink-0"
          title={provider.label}
        >
          <FileTypeIcon provider={provider} className="w-7 h-7" />
        </div>

        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-gray-800 truncate" title={att.name}>{att.name}</p>
          <p className="text-xs text-gray-400 truncate" title={att.url}>{provider.label}</p>
          <a
            href={att.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline mt-1"
          >
            <ExternalLink className="w-3 h-3" />
            Відкрити
          </a>
        </div>

        {canEdit && (
          <button
            onClick={onRemove}
            className="opacity-0 group-hover:opacity-100 transition text-gray-300 hover:text-red-500 p-1"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 p-2 rounded-xl border border-gray-200 hover:border-gray-300 bg-gray-50 hover:bg-white transition group">
      {isImage && !broken ? (
        <img
          src={att.url}
          alt={att.name}
          onError={() => setBroken(true)}
          className={`w-12 h-12 object-cover rounded-lg border ${isCover ? 'border-blue-500 ring-2 ring-blue-200' : 'border-gray-200'}`}
        />
      ) : (
        <div
          className={`w-12 h-12 rounded-lg flex items-center justify-center text-[10px] font-bold ${
            broken ? 'bg-red-50 border border-red-200 text-red-500' : 'bg-gray-200 text-gray-500'
          }`}
        >
          {broken ? <AlertTriangle className="w-5 h-5" /> : 'FILE'}
        </div>
      )}

      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gray-800 truncate" title={att.name}>{att.name}</p>
        {broken ? (
          <p className="text-xs text-red-600 mt-1">
            Файл недоступний — його немає у сховищі сервера. Перезалийте вкладення.
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <a href={att.url} target="_blank" rel="noreferrer" className="text-xs text-blue-600 hover:underline">Відкрити</a>
            <a href={att.url} download={att.name} className="text-xs text-green-600 hover:underline">Завантажити</a>
            {canEdit && isImage && (
              <button
                onClick={() => onSetCover(isCover ? null : att.id)}
                className={`inline-flex items-center gap-1 text-xs font-medium transition ${
                  isCover ? 'text-blue-700 hover:text-blue-900' : 'text-gray-400 hover:text-blue-600'
                }`}
                title={isCover ? 'Прибрати обкладинку картки' : 'Показувати це фото на картці'}
              >
                <ImageIcon className="w-3 h-3" />
                {isCover ? 'Обкладинка — прибрати' : 'Зробити обкладинкою'}
              </button>
            )}
          </div>
        )}
      </div>

      {canEdit && (
        <button
          onClick={onRemove}
          className="opacity-0 group-hover:opacity-100 transition text-gray-300 hover:text-red-500 p-1"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      )}
    </div>
  );
});

export default function CardModal({ card, onClose: onCloseProp }: Props) {
  // На телефоні картка закривається плавно: спершу виїзд (CSS .card-leaving), потім справжнє
  // закриття. На комп'ютері, де цього руху немає, закриваємо одразу, як і раніше.
  const [leaving, setLeaving] = useState(false);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onClose = useCallback(() => {
    if (!window.matchMedia('(max-width: 639px)').matches) { onCloseProp(); return; }
    if (leaving) return;
    setLeaving(true);
    leaveTimer.current = setTimeout(onCloseProp, 210);
  }, [onCloseProp, leaving]);
  useEffect(() => () => { if (leaveTimer.current) clearTimeout(leaveTimer.current); }, []);
  const { state, updateCard, deleteCard, addCard, moveCard, confirmAction, currentUser, hasEditRights } = useAppContext();
  const [cardLinkCopied, setCardLinkCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentUserRecord = state.users.find(u => u.id === currentUser?.userId) || state.users[0];

  const list = state.lists.find(l => l.id === card.listId);

  const [title, setTitle] = useState(card.title);
  const [description, setDescription] = useState(card.description);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [showSubtaskInput, setShowSubtaskInput] = useState(false);
  const [newCommentText, setNewCommentText] = useState('');
  /** Що зараз набирають після '@'; null — зараз не згадка, підказок не треба */
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const commentInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [isReviewing, setIsReviewing] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const [subtaskAssigneeOpen, setSubtaskAssigneeOpen] = useState<string | null>(null);
  /** Пункт, за ручку якого взялися: draggable вмикаємо лише на ньому, щоб текст лишався виділюваним. */
  const [subtaskDragArmed, setSubtaskDragArmed] = useState<string | null>(null);
  const [draggingSubtaskId, setDraggingSubtaskId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  /** Контекстне меню пункту: id + позиція курсора. */
  const [subtaskMenu, setSubtaskMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [subtaskDatesOpen, setSubtaskDatesOpen] = useState<string | null>(null);
  const [editingSubtaskId, setEditingSubtaskId] = useState<string | null>(null);
  const [editingSubtaskTitle, setEditingSubtaskTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkName, setLinkName] = useState('');
  const [fetchedTitle, setFetchedTitle] = useState<string | null>(null);
  const [titleState, setTitleState] = useState<'idle' | 'loading' | 'missing'>('idle');

  // Which "add" panels are open
  const [stageOpen, setStageOpen] = useState(false);
  const [openPanel, setOpenPanel] = useState<'members' | 'date' | 'checklist' | 'attachment' | 'link' | 'project' | null>(null);

  const handleReviewPlan = async () => {
    if (!card.title) return;
    setIsReviewing(true);
    try {
      const { description: aiDescription, explanation, newSubtasks, storyPoints } = await reviewPlanWithAI(card.title, card.description || '', card.subtasks || []);
      const newSubtaskObjects: Subtask[] = newSubtasks.map((st: string) => ({
        id: uuidv4(), title: st, completed: false
      }));
      const newComment: Comment = {
        id: uuidv4(),
        authorId: currentUserRecord?.id || '',
        text: `🤖 **${storyPoints} SP** — ${explanation}`,
        createdAt: new Date().toISOString()
      };
      const updates: Partial<import('../types').Card> = {
        subtasks: [...(card.subtasks || []), ...newSubtaskObjects],
        comments: [...(card.comments || []), newComment],
        storyPoints,
      };
      // Записати опис якщо картка не має його, або AI повернув покращений
      if (aiDescription && (!card.description || card.description.trim() === '')) {
        updates.description = aiDescription;
        setDescription(aiDescription);
      }
      updateCard(card.id, updates);
    } catch {
      alert('Помилка при зверненні до ШІ. Перевірте API ключ.');
    } finally {
      setIsReviewing(false);
    }
  };


  const handleUpdate = (updates: Partial<Card>) => updateCard(card.id, updates);

  const handleTitleBlur = () => {
    if (title.trim() !== card.title) {
      handleUpdate({ title: title.trim() || 'Без назви' });
      if (!title.trim()) setTitle('Без назви');
    }
  };

  const handleDescriptionBlur = () => {
    if (description !== card.description) handleUpdate({ description });
  };

  const handleAddSubtask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubtaskTitle.trim()) return;
    const newSubtask: Subtask = { id: uuidv4(), title: newSubtaskTitle.trim(), completed: false };
    const currentSubtasks = (state.cards.find(c => c.id === card.id) || card).subtasks || [];
    handleUpdate({ subtasks: [...currentSubtasks, newSubtask] });
    setNewSubtaskTitle('');
  };

  const toggleSubtask = (subtaskId: string) => {
    const currentSubtasks = (state.cards.find(c => c.id === card.id) || card).subtasks || [];
    handleUpdate({
      subtasks: currentSubtasks.map(st =>
        st.id === subtaskId ? { ...st, completed: !st.completed } : st
      )
    });
  };

  const deleteSubtask = (subtaskId: string) => {
    const currentSubtasks = (state.cards.find(c => c.id === card.id) || card).subtasks || [];
    handleUpdate({ subtasks: currentSubtasks.filter(st => st.id !== subtaskId) });
  };

  /**
   * Переставляє пункт переліку на місце іншого.
   *
   * Порядок пунктів — це порядок у масиві subtasks, окремого поля order у них
   * немає, тож переміщення — звичайний splice і запис усього масиву.
   */
  const moveSubtask = (fromId: string, toId: string) => {
    if (!hasEditRights || fromId === toId) return;
    const currentSubtasks = (state.cards.find(c => c.id === card.id) || card).subtasks || [];
    const from = currentSubtasks.findIndex(st => st.id === fromId);
    const to = currentSubtasks.findIndex(st => st.id === toId);
    if (from < 0 || to < 0 || from === to) return;
    const next = [...currentSubtasks];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    handleUpdate({ subtasks: next });
  };

  const resetSubtaskDrag = () => {
    setSubtaskDragArmed(null);
    setDraggingSubtaskId(null);
    setDropTargetId(null);
  };

  /**
   * Пункт переліку → окрема картка на дошці.
   *
   * Картки лягають у ту саму колонку, що й ця, зверху і в тому ж порядку, що
   * стояли в переліку: order рахуємо тут, бо addCard бере мінімум зі state,
   * який за один тік не встигає оновитись, і вся пачка отримала б однакове
   * значення. Виконавця пункту переносимо, самі пункти прибираємо — це
   * перенесення, а не копія.
   */
  const convertSubtasksToCards = (ids: string[]) => {
    if (!hasEditRights || ids.length === 0) return;
    const currentSubtasks = (state.cards.find(c => c.id === card.id) || card).subtasks || [];
    const moving = currentSubtasks.filter(st => ids.includes(st.id));
    if (moving.length === 0) return;

    const listCards = state.cards.filter(c => c.listId === card.listId);
    const minOrder = listCards.length > 0 ? Math.min(...listCards.map(c => c.order)) : 0;

    moving.forEach((st, i) => {
      addCard(card.listId, st.title, {
        assigneeId: st.assigneeId ?? liveCard.assigneeId ?? null,
        tagIds: liveCard.tagIds || [],
        description: `З переліку картки «${liveCard.title || 'Без назви'}»`,
        order: minOrder - moving.length + i,
      });
    });

    handleUpdate({ subtasks: currentSubtasks.filter(st => !ids.includes(st.id)) });
    setSubtaskMenu(null);
  };

  /** Строки пункту переліку — та сама пара полів, що малює смужку на Ганті. */
  const startRenameSubtask = (subtaskId: string) => {
    if (!hasEditRights) return;
    const st = (state.cards.find(c => c.id === card.id) || card).subtasks?.find(s => s.id === subtaskId);
    if (!st) return;
    setEditingSubtaskTitle(st.title);
    setEditingSubtaskId(subtaskId);
  };

  /** Порожню назву не приймаємо — лишається стара, щоб пункт не став безіменним */
  const commitRenameSubtask = () => {
    const id = editingSubtaskId;
    const title = editingSubtaskTitle.trim();
    setEditingSubtaskId(null);
    if (!id || !title) return;
    const currentSubtasks = (state.cards.find(c => c.id === card.id) || card).subtasks || [];
    const existing = currentSubtasks.find(s => s.id === id);
    if (!existing || existing.title === title) return;
    handleUpdate({ subtasks: currentSubtasks.map(s => (s.id === id ? { ...s, title } : s)) });
  };

  const updateSubtaskDates = (subtaskId: string, patch: { startDate?: string | null; deadline?: string | null }) => {
    if (!hasEditRights) return;
    const currentSubtasks = (state.cards.find(c => c.id === card.id) || card).subtasks || [];
    handleUpdate({
      subtasks: currentSubtasks.map(st => (st.id === subtaskId ? { ...st, ...patch } : st)),
    });
  };

  const updateSubtaskAssignee = (subtaskId: string, assigneeId: string | null) => {
    if (!hasEditRights) return;
    const subtask = card.subtasks?.find(st => st.id === subtaskId);
    handleUpdate({
      subtasks: (card.subtasks || []).map(st =>
        st.id === subtaskId ? { ...st, assigneeId } : st
      )
    });
    setSubtaskAssigneeOpen(null);
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentText.trim()) return;
    const newComment: Comment = {
      id: uuidv4(),
      authorId: currentUserRecord?.id || '',
      text: newCommentText.trim(),
      createdAt: new Date().toISOString()
    };
    // Згадки звідси нікуди не надсилаються: сервер сам бачить новий коментар
    // при збереженні картки й розбирає @-імена з тексту. Так сповіщення не
    // випереджає запис і не залежить від того, що надіслав браузер.
    handleUpdate({ comments: [...(card.comments || []), newComment] });
    setNewCommentText('');
    setMentionQuery(null);
  };

  /** Підказки видно лише поки згадку набирають */
  const mentionOptions = suggestMentions(state.users, mentionQuery);

  const onCommentChange = (value: string) => {
    setNewCommentText(value);
    setMentionQuery(mentionQueryAt(value));
  };

  const pickMention = (name: string) => {
    setNewCommentText(prev => applyMention(prev, name));
    setMentionQuery(null);
    commentInputRef.current?.focus();
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const attachment = await uploadFile(file);
      attachment.id = uuidv4();
      // Залите фото одразу стає обкладинкою — як у Trello. Пишемо вибір явно,
      // а не покладаємось на «найсвіжіше»: інакше фото, залите в картку, де
      // обкладинку раніше прибрали руками, не показалось би.
      handleUpdate({
        attachments: [...(card.attachments || []), attachment],
        ...(isImageAttachment(attachment) ? { coverAttachmentId: attachment.id } : {}),
      });
    } catch {
      alert('Upload failed');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  /**
   * Додає посилання як вкладення.
   *
   * Google-файли не можна (і не треба) заливати до нас: у них живе спільне
   * редагування і права доступу. Тому вони чіпляються до картки посиланням —
   * рівноправно з файлами, в одному списку вкладень.
   */
  const handleAddLink = (e: React.FormEvent) => {
    e.preventDefault();
    const url = normalizeUrl(linkUrl);
    if (!url) return;
    const attachment: Attachment = {
      id: uuidv4(),
      name: linkName.trim() || fetchedTitle || suggestLinkName(url),
      url,
      kind: 'link',
      addedAt: new Date().toISOString(),
    };
    handleUpdate({ attachments: [...(card.attachments || []), attachment] });
    closeLinkPanel();
  };

  const closeLinkPanel = () => {
    setOpenPanel(null);
    setLinkUrl('');
    setLinkName('');
    setFetchedTitle(null);
    setTitleState('idle');
  };

  /**
   * Підтягує назву документа, щойно вставили посилання.
   *
   * У Google-посиланні немає назви файлу — самий ідентифікатор, тож без цього
   * у списку вкладень стояло б «Google Таблиця» на всіх таблицях одразу.
   * Затримка — щоб не смикати сервер на кожну літеру, коли адресу вписують
   * руками; запит скасовується, якщо URL змінився або панель закрили.
   */
  useEffect(() => {
    const raw = linkUrl.trim();
    if (!raw) { setFetchedTitle(null); setTitleState('idle'); return; }

    const url = normalizeUrl(raw);
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setTitleState('loading');
      const title = await fetchLinkTitle(url, controller.signal);
      if (controller.signal.aborted) return;
      setFetchedTitle(title);
      setTitleState(title ? 'idle' : 'missing');
    }, 500);

    return () => { clearTimeout(timer); controller.abort(); };
  }, [linkUrl]);

  // Always read the LIVE card from state so updates (tags, assignee…) are reflected immediately
  const liveCard = state.cards.find(c => c.id === card.id) || card;
  const cover = resolveCover(liveCard);

  // Assignee: the main card assigneeId
  const assignees = liveCard.assigneeId ? [state.users.find(u => u.id === liveCard.assigneeId)].filter(Boolean) : [];

  // Progress — use liveCard subtasks
  const subtasks = liveCard.subtasks || [];
  const completedCount = subtasks.filter(s => s.completed).length;
  const progressPct = subtasks.length ? Math.round((completedCount / subtasks.length) * 100) : 0;

  // Sorted comments (newest last)
  const sortedComments = [...(liveCard.comments || [])].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  /**
   * Портал у body.
   *
   * Модалку відкривають із картки, а картка лежить усередині колонки, вся
   * площа якої — ручка перетягування @hello-pangea/dnd. Поки модалка була
   * нащадком колонки, будь-яке натискання в ній (перетягування пункту
   * переліку, виділення тексту) починало тягнути колонку по дошці.
   */
  return createPortal(
    <div
      className={`card-backdrop ${leaving ? 'card-leaving' : ''} fixed inset-0 z-50 flex items-start justify-center sm:p-4 sm:pt-12 bg-gray-900/50 backdrop-blur-sm overflow-y-auto`}
      onClick={onClose}
    >
      <div
        className="card-panel bg-white sm:rounded-2xl shadow-2xl w-full max-w-4xl flex flex-col sm:overflow-hidden sm:mb-8 min-h-full sm:min-h-[480px]"
        onClick={e => e.stopPropagation()}
      >
        {/* ── Top bar ── */}
        <div className="flex items-center justify-between px-4 sm:px-5 pt-3 sm:pt-4 pb-2 pt-safe sticky top-0 z-10 bg-white sm:static">
          {/* List badge */}
          <button
            onClick={() => setStageOpen(true)}
            disabled={!hasEditRights}
            aria-haspopup="dialog"
            aria-label={`Колонка: ${list?.title || 'без списку'}. Змінити`}
            className="flex items-center gap-1 min-h-[40px] sm:min-h-0 px-3 py-1.5 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 active:bg-gray-200 rounded-lg transition disabled:opacity-60 disabled:cursor-default"
          >
            {list?.title || 'Без списку'}
            <ChevronDown className="w-3.5 h-3.5 text-gray-500" />
          </button>

          {stageOpen && (
            // Обгортка не пускає клік нагору: інакше він дійшов би до підкладки картки й закрив її
            <div onClick={e => e.stopPropagation()}>
              <Sheet title="Перемістити в колонку" onClose={() => setStageOpen(false)} size="sm">
                <ul className="py-1">
                  {state.lists
                    .filter(l => l.boardId === list?.boardId)
                    .sort((a, b) => a.order - b.order)
                    .map(l => {
                      const current = l.id === card.listId;
                      return (
                        <li key={l.id}>
                          <button
                            onClick={() => {
                              // Та сама дія, що й перетягування на дошці: картка стає в кінець колонки
                              if (!current) moveCard(card.id, l.id);
                              setStageOpen(false);
                            }}
                            aria-current={current ? 'true' : undefined}
                            className={`w-full flex items-center justify-between gap-3 px-5 min-h-[52px] sm:min-h-[44px] text-left text-base sm:text-sm active:bg-gray-100 hover:bg-gray-50 ${current ? 'font-semibold text-blue-700' : 'text-gray-800'}`}
                          >
                            <span className="truncate">{l.title}</span>
                            {current && <Check className="w-4 h-4 shrink-0" />}
                          </button>
                        </li>
                      );
                    })}
                </ul>
              </Sheet>
            </div>
          )}

          <div className="flex items-center gap-1">
            <button className="hidden sm:block p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition" title="Обкладинка">
              <Image className="w-4.5 h-4.5" />
            </button>
            <button className="hidden sm:block p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition" title="Переглянути">
              <Eye className="w-4.5 h-4.5" />
            </button>
            <button className="hidden sm:block p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition" title="Більше">
              <MoreHorizontal className="w-4.5 h-4.5" />
            </button>
            <button
              onClick={async () => {
                const link = buildShareLink(window.location.origin, window.location.pathname, { view: 'board', project: card.projectId, card: card.id });
                try { await navigator.clipboard.writeText(link); } catch { window.prompt('Скопіюйте посилання:', link); return; }
                setCardLinkCopied(true);
                setTimeout(() => setCardLinkCopied(false), 2000);
              }}
              className="p-3 sm:p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition"
              title={cardLinkCopied ? 'Скопійовано' : 'Скопіювати посилання на задачу'}
            >
              {cardLinkCopied ? <Check className="w-4.5 h-4.5 text-green-600" /> : <Link2 className="w-4.5 h-4.5" />}
            </button>
            <button
              onClick={onClose}
              aria-label="Закрити картку"
              className="p-3 sm:p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition ml-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* ── Тіло: на телефоні одна колонка, від sm — дві ── */}
        <div className="flex flex-col sm:flex-row flex-1 sm:overflow-hidden">

          {/* ══ LEFT COLUMN ══ */}
          <div className="flex-1 px-4 sm:px-6 py-3 sm:overflow-y-auto hidden-scrollbar space-y-5">

            {/* Title */}
            <div className="flex items-start gap-3">
              {hasEditRights && (
                <button
                  onClick={() => handleUpdate({ isCompleted: !liveCard.isCompleted })}
                  className="mt-1 shrink-0 text-gray-300 hover:text-blue-500 transition"
                  title={liveCard.isCompleted ? 'Відмітити як невиконане' : 'Відмітити як виконане'}
                >
                  {liveCard.isCompleted
                    ? <CheckCircle2 className="w-5 h-5 text-green-500" />
                    : <Circle className="w-5 h-5" />}
                </button>
              )}
              {hasEditRights ? (
                <textarea
                  className="flex-1 text-2xl font-bold text-gray-900 bg-transparent resize-none outline-none leading-tight focus:bg-gray-50 rounded-lg px-2 py-1 -ml-2 transition min-h-[2.5rem]"
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  onBlur={handleTitleBlur}
                  rows={title.length > 40 ? 2 : 1}
                />
              ) : (
                <div className="flex-1 text-2xl font-bold text-gray-900 leading-tight px-2 py-1 -ml-2 min-h-[2.5rem] break-words">
                  {title}
                </div>
              )}
              {liveCard.storyPoints && (
                <span className="shrink-0 mt-1 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                  <Sparkles className="w-3 h-3 mr-1" />
                  {card.storyPoints} SP
                </span>
              )}
            </div>

            {/* Quick action toolbar */}
            {hasEditRights && (
              <div className="flex items-center gap-2 flex-wrap pl-8">
                <button
                  onClick={() => setOpenPanel(openPanel === 'members' ? null : 'members')}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg transition font-medium"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Додати
                </button>
                <button
                  onClick={() => setOpenPanel(openPanel === 'date' ? null : 'date')}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg transition font-medium"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  Дати
                </button>
                <button
                  onClick={() => { setOpenPanel(null); setShowSubtaskInput(true); }}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg transition font-medium"
                >
                  <CheckSquare className="w-3.5 h-3.5" />
                  Перелік
                </button>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg transition font-medium"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  Вкладення
                </button>
                <button
                  onClick={() => setOpenPanel(openPanel === 'link' ? null : 'link')}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg transition font-medium"
                  title="Прикріпити Google Doc, Sheet, Drive-файл або будь-яке посилання"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  Посилання
                </button>
                <button
                  onClick={() => setOpenPanel(openPanel === 'project' ? null : 'project')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg transition font-medium ${
                    card.projectId
                      ? 'text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200'
                      : 'text-gray-600 bg-gray-100 hover:bg-gray-200'
                  }`}
                >
                  <FolderKanban className="w-3.5 h-3.5" />
                  {card.projectId
                    ? (state.projects || []).find(p => p.id === card.projectId)?.title || 'Проєкт'
                    : 'Проєкт'}
                </button>
                <input type="file" ref={fileInputRef} onChange={handleFileUpload} className="hidden" />

                {/* AI button */}
                <button
                  onClick={handleReviewPlan}
                  disabled={isReviewing}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition font-medium disabled:opacity-50 border border-indigo-100"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {isReviewing ? 'ШІ думає…' : 'ШІ аналіз'}
                </button>
              </div>
            )}

            {/* Link quick-panel */}
            {openPanel === 'link' && (
              <form onSubmit={handleAddLink} className="ml-8 p-3 bg-gray-50 border border-gray-200 rounded-xl space-y-2">
                <div className="flex items-center gap-2">
                  {linkUrl.trim()
                    ? <FileTypeIcon provider={detectProvider(normalizeUrl(linkUrl))} className="w-4 h-4" />
                    : <Link2 className="w-4 h-4 text-gray-500" />}
                  <span className="text-sm font-medium text-gray-700">
                    {linkUrl.trim() ? detectProvider(normalizeUrl(linkUrl)).label : 'Посилання на файл'}
                  </span>
                </div>
                <input
                  autoFocus
                  type="text"
                  value={linkUrl}
                  onChange={e => setLinkUrl(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/…"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-400"
                />
                <input
                  type="text"
                  value={linkName}
                  onChange={e => setLinkName(e.target.value)}
                  placeholder={
                    fetchedTitle
                      || (linkUrl.trim() ? suggestLinkName(normalizeUrl(linkUrl)) : 'Назва (необов’язково)')
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-400"
                />

                {/* Що саме потрапить у назву вкладення, якщо поле лишити порожнім */}
                {titleState === 'loading' && (
                  <p className="text-xs text-gray-400 flex items-center gap-1.5">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    Читаю назву документа…
                  </p>
                )}
                {titleState === 'idle' && fetchedTitle && !linkName.trim() && (
                  <p className="text-xs text-green-600 flex items-center gap-1.5">
                    <Check className="w-3 h-3" />
                    Назву підтягнуто: {fetchedTitle}
                  </p>
                )}
                {titleState === 'missing' && (
                  <p className="text-xs text-gray-400">
                    Назву не вдалось прочитати — документ закритий для перегляду за посиланням. Впишіть свою.
                  </p>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={!linkUrl.trim()}
                    className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-sm font-semibold rounded-lg transition shadow-sm"
                  >
                    Прикріпити
                  </button>
                  <button
                    type="button"
                    onClick={closeLinkPanel}
                    className="px-3 py-1.5 text-sm text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition"
                  >
                    Скасувати
                  </button>
                </div>
              </form>
            )}

            {/* Date quick-panel */}
            {openPanel === 'date' && (
              <div className="ml-8 p-3 bg-gray-50 border border-gray-200 rounded-xl space-y-3">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-gray-500" />
                  <span className="text-sm font-medium text-gray-700">Строки</span>
                </div>
                {/* Дві дати — це смужка задачі на діаграмі Ганта проєкту */}
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-[11px] font-medium text-gray-500">Початок</span>
                    <input
                      type="date"
                      value={toDayKey(liveCard.startDate) || ''}
                      max={toDayKey(liveCard.deadline) || undefined}
                      onChange={e => handleUpdate({ startDate: e.target.value ? toStoredDate(e.target.value) : null })}
                      className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-400"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-medium text-gray-500">Дедлайн</span>
                    <input
                      type="date"
                      value={toDayKey(liveCard.deadline) || ''}
                      min={toDayKey(liveCard.startDate) || undefined}
                      onChange={e => handleUpdate({ deadline: e.target.value ? toStoredDate(e.target.value) : null })}
                      className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-400"
                    />
                  </label>
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <Clock className="w-4 h-4 text-gray-500" />
                  <span className="text-sm font-medium text-gray-700">Оцінка часу (хв)</span>
                </div>
                <input
                  type="number"
                  min="0"
                  placeholder="Хвилин"
                  value={card.estimatedMinutes || ''}
                  onChange={e => handleUpdate({ estimatedMinutes: e.target.value ? parseInt(e.target.value, 10) : undefined })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-400"
                />

              </div>
            )}

            {/* Project quick-panel */}
            {openPanel === 'project' && (
              <div className="ml-8 p-3 bg-gray-50 border border-gray-200 rounded-xl space-y-2">
                <div className="flex items-center gap-2">
                  <FolderKanban className="w-4 h-4 text-gray-500" />
                  <span className="text-sm font-medium text-gray-700">Проєкт</span>
                </div>
                <select
                  value={card.projectId || ''}
                  onChange={e => {
                    handleUpdate({ projectId: e.target.value || null });
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-400 bg-white"
                >
                  <option value="">Без проєкту</option>
                  {selectableProjects(state.projects || [], card.projectId).map(p => (
                    <option key={p.id} value={p.id}>{p.title}</option>
                  ))}
                </select>
                {card.projectId && (() => {
                  const proj = (state.projects || []).find(p => p.id === card.projectId);
                  if (!proj) return null;
                  const phases = (state.phases || []).filter(ph => ph.projectId === proj.id).sort((a, b) => a.order - b.order);
                  if (phases.length === 0) return null;
                  return (
                    <>
                      <div className="flex items-center gap-2 mt-1">
                        <Layers className="w-4 h-4 text-gray-500" />
                        <span className="text-sm font-medium text-gray-700">Етап</span>
                      </div>
                      <select
                        value={card.phaseId || ''}
                        onChange={e => handleUpdate({ phaseId: e.target.value || null })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-400 bg-white"
                      >
                        <option value="">Без етапу</option>
                        {phases.map(ph => (
                          <option key={ph.id} value={ph.id}>{ph.title}</option>
                        ))}
                      </select>
                    </>
                  );
                })()}
              </div>
            )}

            {/* Members panel */}
            {openPanel === 'members' && (
              <div className="ml-8 p-3 bg-gray-50 border border-gray-200 rounded-xl">
                <div className="flex items-center gap-2 mb-2">
                  <UserIcon className="w-4 h-4 text-gray-500" />
                  <span className="text-sm font-medium text-gray-700">Виконавець</span>
                </div>
                <select
                  value={card.assigneeId || ''}
                  onChange={e => {
                    const newAssigneeId = e.target.value || null;
                    handleUpdate({ assigneeId: newAssigneeId });
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-400 bg-white"
                >
                  <option value="">Не призначено</option>
                  {state.users.map(u => (
                    <option key={u.id} value={u.id}>{u.name}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Participants row */}
            {card.assigneeId && (
              <div className="pl-8">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Учасники</p>
                <div className="flex items-center gap-2">
                  {assignees.map(u => u && (
                    <React.Fragment key={u.id}>
                      {u.avatar
                        ? <img src={u.avatar} alt={u.name} className="w-8 h-8 rounded-full border-2 border-white ring-1 ring-gray-200" title={u.name} />
                        : <AvatarFallback name={u.name} />}
                    </React.Fragment>
                  ))}
                  {hasEditRights && (
                    <button
                      onClick={() => setOpenPanel('members')}
                      className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-500 transition border border-dashed border-gray-300"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Tags row — TagPicker compact renders both the tag pills AND the add button */}
            <div className="pl-8">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Мітки</p>
              <div className="flex items-center flex-wrap gap-2">
                <TagPicker cardId={card.id} selectedTagIds={liveCard.tagIds || []} compact />
              </div>
            </div>

            {/* Description */}
            <div className="pl-8">
              <div className="flex items-center gap-2 mb-2">
                <AlignLeft className="w-4 h-4 text-gray-500 -ml-6" />
                <p className="text-sm font-semibold text-gray-700">Опис</p>
              </div>

              {isEditingDescription ? (
                /* Edit mode */
                <div className="space-y-2">
                  <RichTextEditor
                    autoFocus
                    value={description}
                    onChange={setDescription}
                    placeholder="Додати детальніший опис..."
                    onSubmit={() => {
                      handleUpdate({ description });
                      setIsEditingDescription(false);
                    }}
                    onCancel={() => {
                      setDescription(liveCard.description || '');
                      setIsEditingDescription(false);
                    }}
                  />
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        handleUpdate({ description });
                        setIsEditingDescription(false);
                      }}
                      className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition shadow-sm"
                    >
                      Зберегти
                    </button>
                    <button
                      onClick={() => {
                        setDescription(liveCard.description || '');
                        setIsEditingDescription(false);
                      }}
                      className="px-3 py-1.5 text-sm text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition"
                    >
                      Скасувати
                    </button>
                  </div>
                </div>
              ) : (
                /* View mode */
                <div
                  onClick={() => { if (hasEditRights) setIsEditingDescription(true); }}
                  className={`w-full min-h-[80px] rounded-xl p-3 text-sm transition ${
                    description ? 'text-gray-700 bg-gray-50' : 'text-gray-400 bg-gray-50 italic'
                  } ${hasEditRights ? 'cursor-pointer hover:bg-gray-100' : ''}`}
                >
                  {description
                    ? <RichText text={description} className="space-y-1" />
                    : (hasEditRights ? 'Додати детальніший опис...' : 'Опис відсутній')}
                </div>
              )}
            </div>

            {/* Subtasks / Checklist */}
            {(subtasks.length > 0 || showSubtaskInput) && (
              <div className="pl-8">
                <div className="flex items-center gap-2 mb-2 -ml-6">
                  <CheckSquare className="w-4 h-4 text-gray-500" />
                  <p className="text-sm font-semibold text-gray-700 flex-1">Перелік</p>
                  {hasEditRights && (
                    <button
                      onClick={handleReviewPlan}
                      disabled={isReviewing}
                      className="flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-800 font-medium disabled:opacity-50"
                    >
                      <Sparkles className="w-3 h-3" />
                      {isReviewing ? 'Аналіз…' : 'ШІ'}
                    </button>
                  )}
                </div>

                {subtasks.length > 0 && (
                  <div className="flex items-center gap-2 mb-3">
                    <span className="text-xs text-gray-500 font-medium w-7 text-right">{progressPct}%</span>
                    <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${progressPct}%`, backgroundColor: progressPct === 100 ? '#22c55e' : '#3b82f6' }}
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  {subtasks.map((st, index) => {
                    const stAssignee = st.assigneeId ? state.users.find(u => u.id === st.assigneeId) : null;
                    const isAssigneeOpen = subtaskAssigneeOpen === st.id;
                    const isDatesOpen = subtaskDatesOpen === st.id;
                    const stRange = rangeOf(st);
                    const stRangeLabel = stRange
                      ? (stRange.start === stRange.end
                        ? format(toLocalDate(stRange.end), 'd MMM', { locale: uk })
                        : `${format(toLocalDate(stRange.start), 'd MMM', { locale: uk })} – ${format(toLocalDate(stRange.end), 'd MMM', { locale: uk })}`)
                      : null;
                    const stOverdue = stRange ? isOverdue(stRange, todayKey(), st.completed) : false;
                    const isDragging = draggingSubtaskId === st.id;
                    // Лінія показує, куди саме впаде пункт: під ціллю, якщо тягнемо
                    // згори вниз, і над нею — якщо навпаки.
                    const draggingIndex = draggingSubtaskId
                      ? subtasks.findIndex(s => s.id === draggingSubtaskId)
                      : -1;
                    const dropEdge = dropTargetId === st.id && draggingIndex >= 0 && draggingIndex !== index
                      ? (draggingIndex < index ? 'bottom' : 'top')
                      : null;
                    return (
                      <div
                        key={st.id}
                        draggable={hasEditRights && subtaskDragArmed === st.id}
                        onDragStart={e => {
                          // Колонка дошки — теж ручка перетягування, і її
                          // onDragStart скасовує нативний drag. Подія React
                          // спливає деревом компонентів навіть крізь портал,
                          // тож зупиняємо її тут.
                          e.stopPropagation();
                          setDraggingSubtaskId(st.id);
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', st.id);
                        }}
                        onDragEnd={resetSubtaskDrag}
                        onDragOver={e => {
                          if (!draggingSubtaskId || draggingSubtaskId === st.id) return;
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          setDropTargetId(st.id);
                        }}
                        onDragLeave={() => setDropTargetId(cur => (cur === st.id ? null : cur))}
                        onDrop={e => {
                          e.preventDefault();
                          if (draggingSubtaskId) moveSubtask(draggingSubtaskId, st.id);
                          resetSubtaskDrag();
                        }}
                        onContextMenu={e => {
                          if (!hasEditRights) return;
                          e.preventDefault();
                          setSubtaskAssigneeOpen(null);
                          setSubtaskMenu({ id: st.id, x: e.clientX, y: e.clientY });
                        }}
                        className={`flex items-center gap-2 py-1 px-2 rounded-lg hover:bg-gray-50 group transition relative ${
                          isDragging ? 'opacity-40' : ''
                        } ${dropEdge === 'top' ? 'border-t-2 border-blue-400' : ''} ${
                          dropEdge === 'bottom' ? 'border-b-2 border-blue-400' : ''
                        }`}
                      >
                        {hasEditRights && (
                          <span
                            // draggable вмикаємо лише поки тримають ручку — інакше
                            // браузер тягнув би рядок замість виділення тексту.
                            onMouseDown={() => setSubtaskDragArmed(st.id)}
                            onMouseUp={() => setSubtaskDragArmed(null)}
                            title="Перетягніть, щоб змінити порядок"
                            className="opacity-0 group-hover:opacity-100 transition text-gray-300 hover:text-gray-500 cursor-grab active:cursor-grabbing shrink-0 -ml-1.5"
                          >
                            <GripVertical className="w-3.5 h-3.5" />
                          </span>
                        )}
                        {hasEditRights ? (
                          <button
                            onClick={() => toggleSubtask(st.id)}
                            className="shrink-0"
                          >
                            {st.completed
                              ? <CheckSquare className="w-4 h-4 text-blue-500" />
                              : <div className="w-4 h-4 border-2 border-gray-300 rounded" />}
                          </button>
                        ) : (
                          <div className="shrink-0">
                            {st.completed
                              ? <CheckSquare className="w-4 h-4 text-gray-400" />
                              : <div className="w-4 h-4 border-2 border-gray-300 rounded opacity-50" />}
                          </div>
                        )}
                        {editingSubtaskId === st.id ? (
                          <input
                            autoFocus
                            value={editingSubtaskTitle}
                            onChange={e => setEditingSubtaskTitle(e.target.value)}
                            onBlur={commitRenameSubtask}
                            onKeyDown={e => {
                              if (e.key === 'Enter') commitRenameSubtask();
                              if (e.key === 'Escape') setEditingSubtaskId(null);
                            }}
                            className="flex-1 min-w-0 px-2 py-0.5 text-sm text-gray-800 bg-white border border-blue-400 rounded-md outline-none focus:ring-2 focus:ring-blue-500/30"
                          />
                        ) : (
                          <span
                            onClick={() => startRenameSubtask(st.id)}
                            title={hasEditRights ? 'Клікніть, щоб перейменувати' : undefined}
                            className={`text-sm flex-1 ${hasEditRights ? 'cursor-text hover:text-blue-700' : ''} ${st.completed ? 'line-through text-gray-400' : 'text-gray-700'}`}
                          >
                            {st.title}
                          </span>
                        )}

                        {/* Строки пункту: чіп, якщо дати стоять, і календарик — щоб їх поставити */}
                        <div className="relative shrink-0">
                          <button
                            onClick={e => {
                              e.stopPropagation();
                              if (!hasEditRights) return;
                              setSubtaskAssigneeOpen(null);
                              setSubtaskDatesOpen(isDatesOpen ? null : st.id);
                            }}
                            title={stRange
                              ? `Строки: ${stRangeLabel}`
                              : 'Поставити строки — задача зʼявиться на діаграмі Ганта'}
                            className={`flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] transition ${
                              stRange
                                ? (stOverdue ? 'text-red-600 bg-red-50' : 'text-gray-500 bg-gray-100')
                                : 'text-gray-300 opacity-0 group-hover:opacity-100 hover:text-blue-500'
                            } ${hasEditRights ? 'hover:ring-1 hover:ring-blue-300' : 'pointer-events-none'}`}
                          >
                            <Calendar className="w-3 h-3 shrink-0" />
                            {stRangeLabel && <span className="whitespace-nowrap">{stRangeLabel}</span>}
                          </button>

                          {hasEditRights && isDatesOpen && (
                            <>
                              <div className="fixed inset-0 z-10" onClick={() => setSubtaskDatesOpen(null)} />
                              <div className="absolute right-0 top-full mt-1 w-56 bg-white rounded-xl shadow-xl border border-gray-200 p-3 z-20 space-y-2">
                                <label className="block">
                                  <span className="text-[11px] font-medium text-gray-500">Початок</span>
                                  <input
                                    type="date"
                                    value={toDayKey(st.startDate) || ''}
                                    max={toDayKey(st.deadline) || undefined}
                                    onChange={e => updateSubtaskDates(st.id, { startDate: e.target.value ? toStoredDate(e.target.value) : null })}
                                    className="w-full mt-1 px-2 py-1.5 border border-gray-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-400"
                                  />
                                </label>
                                <label className="block">
                                  <span className="text-[11px] font-medium text-gray-500">Дедлайн</span>
                                  <input
                                    type="date"
                                    value={toDayKey(st.deadline) || ''}
                                    min={toDayKey(st.startDate) || undefined}
                                    onChange={e => updateSubtaskDates(st.id, { deadline: e.target.value ? toStoredDate(e.target.value) : null })}
                                    className="w-full mt-1 px-2 py-1.5 border border-gray-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-400"
                                  />
                                </label>
                                {stRange && (
                                  <button
                                    onClick={() => { updateSubtaskDates(st.id, { startDate: null, deadline: null }); setSubtaskDatesOpen(null); }}
                                    className="w-full text-center px-2 py-1 text-[11px] text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                                  >
                                    Прибрати строки
                                  </button>
                                )}
                              </div>
                            </>
                          )}
                        </div>

                        {/* Subtask assignee button */}
                        <div className="relative shrink-0">
                          {hasEditRights ? (
                            <button
                              onClick={(e) => { e.stopPropagation(); setSubtaskAssigneeOpen(isAssigneeOpen ? null : st.id); }}
                              className="opacity-0 group-hover:opacity-100 transition flex items-center justify-center"
                              title={stAssignee ? stAssignee.name : 'Призначити виконавця'}
                            >
                              {stAssignee ? (
                                stAssignee.avatar
                                  ? <img src={stAssignee.avatar} alt={stAssignee.name} className="w-5 h-5 rounded-full border border-gray-200 hover:ring-2 hover:ring-blue-400 transition" />
                                  : <div className="w-5 h-5 rounded-full bg-amber-400 flex items-center justify-center text-white text-[9px] font-bold hover:ring-2 hover:ring-blue-400 transition">{stAssignee.name.split(' ').map(n => n[0]).join('').slice(0,2).toUpperCase()}</div>
                              ) : (
                                <div className="w-5 h-5 rounded-full border border-dashed border-gray-300 flex items-center justify-center text-gray-400 hover:border-blue-400 hover:text-blue-500 transition">
                                  <UserIcon className="w-3 h-3" />
                                </div>
                              )}
                            </button>
                          ) : (
                            stAssignee && (
                              <div className="opacity-0 group-hover:opacity-100 transition flex items-center justify-center" title={stAssignee.name}>
                                {stAssignee.avatar
                                  ? <img src={stAssignee.avatar} alt={stAssignee.name} className="w-5 h-5 rounded-full border border-gray-200" />
                                  : <div className="w-5 h-5 rounded-full bg-amber-400 flex items-center justify-center text-white text-[9px] font-bold">{stAssignee.name.split(' ').map(n => n[0]).join('').slice(0,2).toUpperCase()}</div>}
                              </div>
                            )
                          )}

                          {/* Always show assigned avatar even without hover */}
                          {stAssignee && !isAssigneeOpen && (
                            <button
                              onClick={(e) => { e.stopPropagation(); setSubtaskAssigneeOpen(st.id); }}
                              className="absolute inset-0 opacity-100 group-hover:opacity-0 transition pointer-events-none group-hover:pointer-events-none"
                              title={stAssignee.name}
                            >
                              {stAssignee.avatar
                                ? <img src={stAssignee.avatar} alt={stAssignee.name} className="w-5 h-5 rounded-full border border-gray-200" />
                                : <div className="w-5 h-5 rounded-full bg-amber-400 flex items-center justify-center text-white text-[9px] font-bold">{stAssignee.name.split(' ').map(n => n[0]).join('').slice(0,2).toUpperCase()}</div>
                              }
                            </button>
                          )}

                          {/* Dropdown */}
                          {hasEditRights && isAssigneeOpen && (
                            <>
                              <div className="fixed inset-0 z-10" onClick={() => setSubtaskAssigneeOpen(null)} />
                              <div className="absolute right-0 top-full mt-1 w-44 bg-white rounded-xl shadow-xl border border-gray-200 py-1 z-20 overflow-hidden">
                                <button
                                  onClick={() => updateSubtaskAssignee(st.id, null)}
                                  className="w-full text-left px-3 py-1.5 text-xs text-gray-500 hover:bg-gray-50 flex items-center gap-2"
                                >
                                  <div className="w-5 h-5 rounded-full border border-dashed border-gray-300 flex items-center justify-center">
                                    <X className="w-2.5 h-2.5 text-gray-400" />
                                  </div>
                                  Не призначено
                                </button>
                                {state.users.map(u => (
                                  <button
                                    key={u.id}
                                    onClick={() => updateSubtaskAssignee(st.id, u.id)}
                                    className={`w-full text-left px-3 py-1.5 text-xs hover:bg-gray-50 flex items-center gap-2 ${
                                      st.assigneeId === u.id ? 'bg-blue-50 text-blue-700' : 'text-gray-700'
                                    }`}
                                  >
                                    {u.avatar
                                      ? <img src={u.avatar} alt={u.name} className="w-5 h-5 rounded-full border border-gray-200" />
                                      : <div className="w-5 h-5 rounded-full bg-amber-400 flex items-center justify-center text-white text-[9px] font-bold">{u.name.split(' ').map(n => n[0]).join('').slice(0,2).toUpperCase()}</div>
                                    }
                                    <span className="truncate">{u.name}</span>
                                    {st.assigneeId === u.id && <Check className="w-3 h-3 ml-auto shrink-0 text-blue-500" />}
                                  </button>
                                ))}
                              </div>
                            </>
                          )}
                        </div>

                        {hasEditRights && (
                          <button
                            onClick={() => deleteSubtask(st.id)}
                            className="opacity-0 group-hover:opacity-100 transition text-gray-300 hover:text-red-500 p-0.5 shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Контекстне меню пункту (правий клік) */}
                {hasEditRights && subtaskMenu && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setSubtaskMenu(null)}
                      onContextMenu={e => { e.preventDefault(); setSubtaskMenu(null); }}
                    />
                    <div
                      className="fixed w-60 bg-white rounded-xl shadow-xl border border-gray-200 py-1 z-50 overflow-hidden"
                      style={{
                        left: Math.min(subtaskMenu.x, window.innerWidth - 250),
                        top: Math.min(subtaskMenu.y, window.innerHeight - 140),
                      }}
                    >
                      <button
                        onClick={() => { startRenameSubtask(subtaskMenu.id); setSubtaskMenu(null); }}
                        className="w-full text-left px-3 py-2 text-xs text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                      >
                        <Pencil className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                        Перейменувати
                      </button>
                      <button
                        onClick={() => convertSubtasksToCards([subtaskMenu.id])}
                        className="w-full text-left px-3 py-2 text-xs text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                      >
                        <SquarePlus className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                        Конвертувати в задачу
                      </button>
                      {subtasks.length > 1 && (
                        <button
                          onClick={() => {
                            setSubtaskMenu(null);
                            confirmAction(
                              `Перенести всі пункти переліку (${subtasks.length}) в окремі задачі на дошці?`,
                              () => convertSubtasksToCards(subtasks.map(s => s.id)),
                            );
                          }}
                          className="w-full text-left px-3 py-2 text-xs text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                        >
                          <Layers className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                          Конвертувати весь перелік
                        </button>
                      )}
                      <div className="h-px bg-gray-100 my-1" />
                      <button
                        onClick={() => { deleteSubtask(subtaskMenu.id); setSubtaskMenu(null); }}
                        className="w-full text-left px-3 py-2 text-xs text-red-600 hover:bg-red-50 flex items-center gap-2"
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" />
                        Видалити пункт
                      </button>
                    </div>
                  </>
                )}

                {hasEditRights && (
                  showSubtaskInput ? (
                    <form onSubmit={handleAddSubtask} className="mt-2 flex gap-2">
                      <input
                        autoFocus
                        type="text"
                        placeholder="Новий пункт..."
                        value={newSubtaskTitle}
                        onChange={e => setNewSubtaskTitle(e.target.value)}
                        className="flex-1 px-3 py-1.5 text-sm border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-400"
                        onKeyDown={e => { if (e.key === 'Escape') setShowSubtaskInput(false); }}
                      />
                      <button type="submit" className="px-3 py-1.5 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition">
                        Додати
                      </button>
                      <button type="button" onClick={() => setShowSubtaskInput(false)} className="px-3 py-1.5 text-sm text-gray-500 hover:bg-gray-100 rounded-lg transition">
                        <X className="w-4 h-4" />
                      </button>
                    </form>
                  ) : (
                    <button
                      onClick={() => setShowSubtaskInput(true)}
                      className="mt-2 flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 hover:bg-gray-100 px-2 py-1 rounded-lg transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Додати пункт
                    </button>
                  )
                )}
              </div>
            )}

            {/* Attachments (if any) */}
            {liveCard.attachments && liveCard.attachments.length > 0 && (
              <div className="pl-8">
                <div className="flex items-center gap-2 mb-2 -ml-6">
                  <Paperclip className="w-4 h-4 text-gray-500" />
                  <p className="text-sm font-semibold text-gray-700 flex-1">Вкладення</p>
                  {hasEditRights && (
                    <button
                      onClick={() => setOpenPanel(openPanel === 'link' ? null : 'link')}
                      className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium"
                    >
                      <Link2 className="w-3 h-3" />
                      Посилання
                    </button>
                  )}
                </div>
                <div className="space-y-2">
                  {liveCard.attachments.map(att => (
                    <AttachmentRow
                      key={att.id}
                      att={att}
                      canEdit={hasEditRights}
                      isCover={cover?.id === att.id}
                      onSetCover={next => handleUpdate({ coverAttachmentId: next })}
                      onRemove={() => handleUpdate({
                        attachments: liveCard.attachments!.filter(a => a.id !== att.id),
                        ...coverAfterRemoving(liveCard, att.id),
                      })}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Delete card button */}
            {hasEditRights && (
              <div className="pl-8 pb-4">
                <button
                  onClick={() => confirmAction('Видалити цю картку?', () => { deleteCard(card.id); onClose(); })}
                  className="flex items-center gap-1.5 text-sm text-red-500 hover:text-red-700 hover:bg-red-50 px-2 py-1 rounded-lg transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Видалити картку
                </button>
              </div>
            )}
          </div>

          {/* ══ RIGHT COLUMN — Comments ══ */}
          <div className="w-full sm:w-72 sm:shrink-0 border-t sm:border-t-0 sm:border-l border-gray-100 bg-gray-50/60 flex flex-col sm:overflow-hidden pb-safe">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-gray-500" />
                <span className="text-sm font-semibold text-gray-700">Коментарі й активність</span>
              </div>
              <button
                onClick={() => setShowDetails(!showDetails)}
                className="text-xs text-gray-500 hover:text-gray-800 font-medium transition"
              >
                {showDetails ? 'Сховати деталі' : 'Показати деталі'}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto hidden-scrollbar px-4 py-3 space-y-4">
              {/* Comment input */}
              {hasEditRights && (
                <div className="flex gap-2">
                  {currentUserRecord?.avatar
                    ? <img src={currentUserRecord.avatar} alt="" className="w-7 h-7 rounded-full shrink-0 mt-0.5" />
                    : <AvatarFallback name={currentUserRecord?.name || 'U'} />}
                  <form onSubmit={handleAddComment} className="flex-1 min-w-0">
                    <div className="relative">
                      {/* Список під полем, а не над ним: поле коментаря стоїть
                          угорі стрічки, і місце для підказок є саме знизу. */}
                      <MentionSuggestions
                        users={mentionOptions}
                        onPick={pickMention}
                        align="top"
                      />
                      <input
                        ref={commentInputRef}
                        type="text"
                        value={newCommentText}
                        onChange={e => onCommentChange(e.target.value)}
                        onBlur={() => setMentionQuery(null)}
                        placeholder="Написати коментар… @ — щоб покликати колегу"
                        className="w-full pl-3 pr-9 py-2 text-sm border border-gray-200 bg-white rounded-lg outline-none focus:ring-2 focus:ring-blue-300 focus:border-blue-400 transition"
                      />
                      <div className="absolute right-1 top-1/2 -translate-y-1/2">
                        <EmojiPicker
                          align="right"
                          onPick={emoji => setNewCommentText(t => t + emoji)}
                          className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition"
                        />
                      </div>
                    </div>
                    {newCommentText.trim() && (
                      <button
                        type="submit"
                        className="mt-1.5 px-3 py-1 bg-blue-600 text-white text-xs font-semibold rounded-lg hover:bg-blue-700 transition"
                      >
                        Зберегти
                      </button>
                    )}
                  </form>
                </div>
              )}

              {/* Activity / comments list */}
              <div className="space-y-4">
                {/* Card creation activity */}
                {showDetails && (
                  <div className="flex gap-2 items-start">
                    {currentUserRecord?.avatar
                      ? <img src={currentUserRecord.avatar} alt="" className="w-7 h-7 rounded-full shrink-0 mt-0.5" />
                      : <AvatarFallback name={currentUserRecord?.name || 'U'} />}
                    <div>
                      <p className="text-sm text-gray-700">
                        <span className="font-semibold">{currentUserRecord?.name}</span>
                        {' додав(ла) цю картку до '}
                        <span className="font-medium">{list?.title}</span>
                      </p>
                      <p className="text-xs text-blue-500 mt-0.5 hover:underline cursor-pointer">
                        {format(new Date(card.comments?.[0]?.createdAt || new Date()), 'd MMM. yyyy р., HH:mm', { locale: uk })}
                      </p>
                    </div>
                  </div>
                )}

                {sortedComments.map(comment => {
                  const author = state.users.find(u => u.id === comment.authorId);
                  const isAI = comment.text.startsWith('🤖');
                  return (
                    <div key={comment.id} className="flex gap-2 items-start">
                      {author?.avatar
                        ? <img src={author.avatar} alt="" className="w-7 h-7 rounded-full shrink-0 mt-0.5" />
                        : <AvatarFallback name={author?.name || '?'} color={isAI ? '#6366f1' : undefined} />}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-gray-700">
                          <span className="font-semibold">{isAI ? 'ШІ Менеджер' : (author?.name || 'Unknown')}</span>
                          {' прокоментував(ла)'}
                        </p>
                        <div className={`mt-1 p-2.5 rounded-xl text-sm text-gray-700 shadow-sm border ${isAI ? 'bg-indigo-50 border-indigo-100' : 'bg-white border-gray-200'}`}>
                          <RichText
                            text={comment.text}
                            mentionUsers={state.users}
                            currentUserId={currentUserRecord?.id}
                          />
                        </div>
                        <p className="text-xs text-blue-500 mt-1 hover:underline cursor-pointer">
                          {format(new Date(comment.createdAt), 'd MMM. yyyy р., HH:mm', { locale: uk })}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>,
    document.body,
  );
}
