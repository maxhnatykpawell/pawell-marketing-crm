import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import { resyncPush } from './lib/pushClient';
import { AppState, AuthUser, Card, List, User, Tag, ContentPlanItem, EventItem, Project, Phase, Process, OrgPosition, UserGroup, AccessRights, NotificationItem, Expense } from './types';
import { fetchStateMerged, onWriteError, syncState, getMe, estimateTaskTime, createEntity, updateEntity, deleteEntity, processOfflineQueue, sendCardAssignedNotification } from './api';
import { v4 as uuidv4 } from 'uuid';
import Board from './components/Board';
import ContentPlanView from './components/ContentPlanView';
import TeamManager from './components/TeamManager';
import EventCalendarView from './components/EventCalendarView';
import MasterCalendarView from './components/MasterCalendarView';
import EventPageView from './components/EventPageView';
import TeamRegulationsView from './components/TeamRegulationsView';
import DashboardView from './components/DashboardView';
import AnalyticsView from './components/AnalyticsView';
import MyProfileView from './components/MyProfileView';
import LoginPage from './components/LoginPage';
import InvitePage from './components/InvitePage';
import ProjectsView from './components/ProjectsView';
import ProjectGanttView from './components/ProjectGanttView';
import ProcessTreeView from './components/ProcessTreeView';
import OrgStructureView from './components/OrgStructureView';
import ExpensesView from './components/ExpensesView';
import AutomationsView from './components/AutomationsView';
import ExpenseModal from './components/ExpenseModal';
import Celebration from './components/Celebration';
import { celebrate } from './lib/celebrate';
import AssistantPanel from './components/AssistantPanel';
import ChatView from './components/ChatView';
import MobileShell, { MobileVersionPill } from './components/mobile/MobileShell';
import { useIsMobile } from './hooks/useIsMobile';
import { useChat } from './hooks/useChat';
import type { AssistantAction } from './api';
import { canViewSection, ALL_VIEW_IDS, DEFAULT_ALLOWED_VIEWS } from './lib/views';
import { canAccessProject, scopeStateToUser } from './lib/projectAccess';
import { withArchiveDate } from './lib/projectArchive';
import { parseDeepLink, applyDeepLink } from './lib/deepLink';
import PawellLogo, { PawellBadge } from './components/brand/PawellLogo';
import { Loader2, Users, Kanban, Calendar, CalendarDays, LayoutGrid, BookOpen, BarChart, User as UserIcon, LogOut, FolderKanban, GitMerge, Bell, Check, Receipt, MessageSquare, Gem, Bot, Network } from 'lucide-react';
import { reparentOnDelete } from './lib/orgStructure';

// 'gantt' і 'event-details' — не вкладки меню, а сторінки всередині «Проєктів»
// і «Подій»: відкриваються з картки розділу й живуть на його правах.
// 'analytics' — вкладка меню, але право на неї теж успадковане, від «Головної».
type ActiveView = 'dashboard' | 'analytics' | 'projects' | 'gantt' | 'processes' | 'board' | 'content' | 'events' | 'calendar' | 'event-details' | 'regulations' | 'structure' | 'automations' | 'profile' | 'expenses' | 'payroll' | 'chat';

interface AppContextType {
  state: AppState;
  currentUser: AuthUser | null;
  hasEditRights: boolean;
  /** Чи доступний розділ поточному користувачу (враховує роль і видані права) */
  canView: (view: string) => boolean;
  logout: () => void;
  moveCard: (cardId: string, toListId: string, targetCardId?: string) => void;
  addCard: (listId: string, title: string, initialValues?: { assigneeId?: string | null; tagIds?: string[]; description?: string; startDate?: string | null; deadline?: string | null; phaseId?: string | null; order?: number }) => void;
  updateCard: (cardId: string, updates: Partial<Card>) => void;
  deleteCard: (cardId: string) => void;
  clearList: (listId: string) => void;
  addList: (title: string) => void;
  deleteList: (listId: string) => void;
  updateList: (listId: string, updates: Partial<List>) => void;
  moveList: (draggedListId: string, targetListId: string) => void;
  addTag: (tag: Omit<Tag, 'id'>) => void;
  deleteTag: (tagId: string) => void;
  updateTag: (tagId: string, updates: Partial<Tag>) => void;
  addUser: (name: string, avatar?: string) => void;
  updateUser: (userId: string, updates: Partial<User>) => void;
  deleteUser: (userId: string) => void;
  addContentPlan: (item: Omit<ContentPlanItem, 'id'>) => void;
  updateContentPlan: (id: string, updates: Partial<ContentPlanItem>) => void;
  deleteContentPlan: (id: string) => void;
  importContentPlans: (plans: Omit<ContentPlanItem, 'id'>[]) => void;
  addUserGroup: (group: Omit<UserGroup, 'id'>) => string | undefined;
  updateUserGroup: (id: string, updates: Partial<UserGroup>) => void;
  deleteUserGroup: (id: string) => void;
  updateSettings: (updates: Partial<Pick<AppState, 'contentPlanChannels' | 'contentPlanStatuses' | 'contentPlanColumns' | 'aiReportSchedule' | 'aiReportEnabled' | 'expenseCategories' | 'expenseSources' | 'rfmThresholds' | 'currencyRates'>>) => void;
  addEvent: (item: Omit<EventItem, 'id'>) => void;
  updateEvent: (id: string, updates: Partial<EventItem>) => void;
  deleteEvent: (id: string) => void;
  addProject: (project: Omit<Project, 'id' | 'createdAt'>) => void;
  updateProject: (id: string, updates: Partial<Project>) => void;
  deleteProject: (id: string) => void;
  /** Повертає створений етап: викликач одразу пропонує дати йому назву */
  addPhase: (phase: Omit<Phase, 'id' | 'createdAt'>) => Phase;
  updatePhase: (id: string, updates: Partial<Phase>) => void;
  deletePhase: (id: string) => void;
  addProcess: (process: Omit<Process, 'id' | 'createdAt'>) => void;
  updateProcess: (id: string, updates: Partial<Process>) => void;
  deleteProcess: (id: string) => void;
  /** Повертає створену посаду: викликач одразу відкриває її для редагування */
  addOrgPosition: (position: Omit<OrgPosition, 'id' | 'createdAt'>) => OrgPosition;
  updateOrgPosition: (id: string, updates: Partial<OrgPosition>) => void;
  /** Підлеглі видаленої посади піднімаються на рівень вище */
  deleteOrgPosition: (id: string) => void;
  addBoard: (title: string) => void;
  deleteBoard: (id: string) => void;
  activeBoardId: string | null;
  setActiveBoardId: (id: string | null) => void;
  activeEventId: string | null;
  setActiveEventId: (id: string | null) => void;
  activeProjectId: string | null;
  setActiveProjectId: (id: string | null) => void;
  activeView: ActiveView;
  setActiveView: (view: ActiveView) => void;

  importTrelloBoard: (trelloJson: string) => void;
  confirmAction: (message: string, onConfirm: () => void) => void;
  createNotification: (notification: NotificationItem) => void;
  markNotificationAsRead: (id: string) => void;
  openCardId: string | null;
  setOpenCardId: (id: string | null) => void;
  addExpense: (expense: Omit<Expense, 'id'>) => void;
  updateExpense: (id: string, updates: Partial<Expense>) => void;
  deleteExpense: (id: string) => void;
  addPayroll: (payroll: Omit<any, 'id' | 'createdAt'>) => void;
  updatePayroll: (id: string, updates: Partial<any>) => void;
  deletePayroll: (id: string) => void;
  updatePayrollSettings: (settings: any) => void;
}

export const AppContext = createContext<AppContextType | null>(null);

export const useAppContext = () => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppContext must be used within AppProvider');
  return ctx;
};

// ── Loading Screen ────────────────────────────────────────────────────────────

function LoadingScreen() {
  return (
    // Той самий темний фон і логотип, що в заставці: перехід із неї без стрибка
    <div className="min-h-screen flex flex-col items-center justify-center" style={{ backgroundColor: 'var(--brand-ink)' }}>
      <PawellLogo height={52} tone="yellow" className="mb-8" />
      <Loader2 className="w-5 h-5 animate-spin" style={{ color: 'var(--brand-yellow)' }} />
      <p className="text-gray-500 text-sm mt-3">Завантаження...</p>
    </div>
  );
}

// ── Main App ──────────────────────────────────────────────────────────────────

export default function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isTeamManagerOpen, setIsTeamManagerOpen] = useState(false);
  const [activeView, setActiveView] = useState<ActiveView>('profile');
  const [activeBoardId, setActiveBoardId] = useState<string | null>(null);
  const [activeEventId, setActiveEventId] = useState<string | null>(null);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{ message: string, onConfirm: () => void } | null>(null);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  // Записи, які сервер не прийняв: показуємо людині, а не ховаємо в консолі
  const [writeErrors, setWriteErrors] = useState<{ id: string; message: string }[]>([]);
  // Примусове оновлення стану з сервера (після офлайн-черги); виставляє ефект опитування
  const reloadFromServerRef = React.useRef<null | (() => Promise<void>)>(null);
  useEffect(() => {
    if (writeErrors.length === 0) return;
    const t = setTimeout(() => setWriteErrors(prev => prev.slice(1)), 10000);
    return () => clearTimeout(t);
  }, [writeErrors]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [openCardId, setOpenCardId] = useState<string | null>(null);
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  // Телефон → окрема спрощена версія (задачі, чат, кабінет); інакше повний інтерфейс
  const isMobile = useIsMobile();

  // Use a ref so callbacks always have the latest currentUser without re-creating on every render
  const currentUserRef = React.useRef<AuthUser | null>(null);
  React.useEffect(() => { currentUserRef.current = currentUser; }, [currentUser]);

  const confirmAction = useCallback((message: string, onConfirm: () => void) => {
    setConfirmDialog({ message, onConfirm });
  }, []);

  // createNotification: stable ref, no stale closure issues
  const createNotification = useCallback((notification: NotificationItem) => {
    setState(prev => prev ? { ...prev, notifications: [...(prev.notifications || []), notification] } : prev);
    createEntity('notifications', notification).catch(console.error);
  }, []); // no deps — uses setState functional form which is always safe

  const markNotificationAsRead = useCallback((id: string) => {
    setState(prev => prev ? {
      ...prev,
      notifications: (prev.notifications || []).map(n => n.id === id ? { ...n, read: true } : n)
    } : prev);
    updateEntity('notifications', id, { read: true }).catch(console.error);
  }, []); // no deps

  // ── Network listeners ────────────────────────────────────────────────────────
  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      processOfflineQueue()
        .then(sent => { if (sent > 0) void reloadFromServerRef.current?.(); })
        .catch(console.error);
    };
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    if (navigator.onLine) {
      processOfflineQueue()
        .then(sent => { if (sent > 0) void reloadFromServerRef.current?.(); })
        .catch(console.error);
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!state || !currentUser) return;
    
    const userRecord = state.users.find(u => u.id === currentUser.userId);
    const userGroup = state.userGroups?.find(g => g.id === userRecord?.groupId);
    
    const currentRights = currentUser.role === 'admin'
      ? { allowedViews: [...ALL_VIEW_IDS] }
      : (userRecord?.customRights || userGroup?.rights || { allowedViews: [...DEFAULT_ALLOWED_VIEWS] });

    const isAllowed = canViewSection(activeView, currentRights.allowedViews, currentUser.role);

    if (!isAllowed) {
      if (currentRights.allowedViews.length > 0) {
        setActiveView(currentRights.allowedViews[0] as ActiveView);
      } else {
        setActiveView('profile');
      }
    }
  }, [activeView, state, currentUser]);

  // ── Глибокі посилання ────────────────────────────────────────────────────────
  // 1) Після завантаження даних один раз застосовуємо ціль з адреси (?view=…&project=…&card=…).
  const deepLinkAppliedRef = React.useRef(false);
  useEffect(() => {
    if (deepLinkAppliedRef.current || !state || !currentUser) return;
    deepLinkAppliedRef.current = true;
    const t = parseDeepLink(window.location.search);
    if (t.board && (state.boards || []).some(b => b.id === t.board)) setActiveBoardId(t.board);
    if (t.project && (state.projects || []).some(p => p.id === t.project)) setActiveProjectId(t.project);
    if (t.event && (state.events || []).some(e => e.id === t.event)) setActiveEventId(t.event);
    if (t.view) setActiveView(t.view as ActiveView); // недоступний розділ відсікає ефект прав вище
    if (t.card) {
      setActiveView('board');
      setOpenCardId(t.card);
    }
  }, [state, currentUser]);

  // 2) Далі адреса постійно відображає поточне місце — її можна копіювати просто з рядка браузера.
  useEffect(() => {
    if (!deepLinkAppliedRef.current || !currentUser) return;
    const next = applyDeepLink(window.location.search, {
      view: activeView,
      project: activeView === 'board' || activeView === 'gantt' ? activeProjectId : null,
      board: activeView === 'board' ? activeBoardId : null,
      event: activeView === 'event-details' ? activeEventId : null,
      card: null,
    });
    if (next !== window.location.search) {
      window.history.replaceState(null, '', `${window.location.pathname}${next}${window.location.hash}`);
    }
  }, [activeView, activeProjectId, activeBoardId, activeEventId, currentUser]);

  const logout = useCallback(() => {
    localStorage.removeItem('auth_token');
    setCurrentUser(null);
    setState(null);
    setAuthChecked(true);
    setLoading(false);
  }, []);

  // ── Auth check on startup ──────────────────────────────────────────────────
  useEffect(() => {
    const token = localStorage.getItem('auth_token');
    if (!token) {
      setAuthChecked(true);
      setLoading(false);
      return;
    }
    getMe()
      .then(user => {
        setCurrentUser(user);
        // true: перше завантаження не відкладаємо; записи з офлайн-черги накладаються поверх
        return fetchStateMerged(true);
      })
      .then(data => {
        if (!data) throw new Error('Порожній стан');
        const stateWithDefaults = {
          ...data,
        };
        setState(stateWithDefaults);
        if (stateWithDefaults.boards && stateWithDefaults.boards.length > 0) {
          setActiveBoardId(stateWithDefaults.boards[0].id);
        }
        setLoading(false);
        setAuthChecked(true);
      })
      .catch(() => {
        localStorage.removeItem('auth_token');
        setLoading(false);
        setAuthChecked(true);
      });
  }, []);

  // ── Real-time sync: poll for remote changes every 30s ─────────────────────
  useEffect(() => {
    if (!currentUser) return;

    const lastModifiedRef = { current: '' };
    let stopped = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let running = false;
    // Запит на опитування прийшов, поки йде інше (наприклад, відкат після помилки запису)
    let rerun = false;
    // Примусове оновлення навіть без зміни мітки (відкат після невдалого запису)
    let force = false;

    /**
     * Підтягнути чужі зміни.
     *
     * Відповідь сервера не підміняє локальний стан «наосліп»: поверх неї
     * накладаються наші записи, яких сервер міг ще не бачити (інакше щойно
     * створена задача зникала б, а потім з'являлась після рефрешу).
     *
     * Мітку lastModified запам'ятовуємо лише ПІСЛЯ успішного застосування: раніше
     * вона ставилась до завантаження, і невдале завантаження більше не повторювалось,
     * доки хтось не змінить дані ще раз.
     */
    const poll = async () => {
      if (running) { rerun = true; return; } // не накладаємо кілька опитувань одне на одне
      running = true;
      const forced = force;
      force = false;
      try {
        const res = await fetch('/api/status', { headers: { Authorization: `Bearer ${localStorage.getItem('auth_token')}` } });
        if (!res.ok) return;
        const data = await res.json();
        const newTs = data.lastModified;
        if (!newTs || (newTs === lastModifiedRef.current && !forced)) return;

        const merged = await fetchStateMerged();
        if (stopped) return;
        if (merged) {
          lastModifiedRef.current = newTs;
          setState(merged);
        } else if (!retryTimer) {
          // Поки вантажився стан, завершилась повна синхронізація — відповідь застаріла
          retryTimer = setTimeout(() => { retryTimer = null; force = forced || force; poll(); }, 2000);
        }
      } catch { /* silent - don't interrupt user on poll error */ }
      finally {
        running = false;
        if (rerun && !stopped) { rerun = false; void poll(); }
      }
    };

    // Невдалий запис → відкат: локальна зміна більше не накладається, тож свіжий стан її прибирає
    const offWriteError = onWriteError(e => {
      setWriteErrors(prev => [...prev, { id: uuidv4(), message: e.message }].slice(-3));
      force = true;
      void poll();
    });
    reloadFromServerRef.current = () => { force = true; return poll(); };

    const interval = setInterval(poll, 30000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') poll();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      stopped = true;
      if (retryTimer) clearTimeout(retryTimer);
      reloadFromServerRef.current = null;
      offWriteError();
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [currentUser]);

  // ── Handle login from LoginPage ────────────────────────────────────────────
  const handleLogin = useCallback((user: AuthUser, _token: string) => {
    setCurrentUser(user);
    setLoading(true);
    fetchStateMerged(true)
      .then(data => {
        if (!data) return;
        const stateWithDefaults = {
          ...data,
        };
        setState(stateWithDefaults);
        if (stateWithDefaults.boards && stateWithDefaults.boards.length > 0) {
          setActiveBoardId(stateWithDefaults.boards[0].id);
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const saveState = useCallback((newState: AppState) => {
    setState(newState);
    syncState(newState).catch(console.error);
  }, []);

  /**
   * Стан очима цієї людини: закриті проєкти та їхні картки не доходять до
   * жодного екрана.
   *
   * Фільтр стоїть тут, на межі контексту, а не в кожному списку окремо. Так
   * закритий проєкт зникає одразу звідусіль — з проєктів, дошки, діаграми,
   * календаря, головної, — і новий екран не доведеться згадувати руками.
   *
   * Мутації нижче працюють із повним state, а не з цим: інакше збереження
   * стану звичайним учасником затерло б у базі чужі проєкти, яких він просто
   * не бачив.
   */
  const visibleState = useMemo(
    () => (state && currentUser ? scopeStateToUser(state, currentUser) : state),
    [state, currentUser],
  );

  // Доступ до відкритого проєкту могли щойно забрати — не тримаємо на екрані
  // проєкт, якого для цієї людини вже немає.
  useEffect(() => {
    if (!activeProjectId || !state || !currentUser) return;
    const project = (state.projects || []).find(p => p.id === activeProjectId);
    if (project && !canAccessProject(project, currentUser)) setActiveProjectId(null);
  }, [activeProjectId, state, currentUser]);

  // ── State mutations ────────────────────────────────────────────────────────

  const moveCard = useCallback((cardId: string, toListId: string, targetCardId?: string) => {
    if (!state) return;
    
    setState(prev => {
      if (!prev) return prev;
      let cards = [...prev.cards];
      const draggedCardIdx = cards.findIndex(c => c.id === cardId);
      if (draggedCardIdx === -1) return prev;
      
      const draggedCard = { ...cards[draggedCardIdx], listId: toListId };
      
      const targetListCards = cards.filter(c => c.listId === toListId && c.id !== cardId).sort((a, b) => a.order - b.order);
      
      if (targetCardId) {
        const targetIdx = targetListCards.findIndex(c => c.id === targetCardId);
        if (targetIdx !== -1) {
          targetListCards.splice(targetIdx, 0, draggedCard);
        } else {
          targetListCards.push(draggedCard);
        }
      } else {
        targetListCards.push(draggedCard);
      }
      
      targetListCards.forEach((c, idx) => {
        c.order = idx;
      });
      
      const updatedCardsMap = new Map(targetListCards.map(c => [c.id, c]));
      cards = cards.map(c => updatedCardsMap.has(c.id) ? updatedCardsMap.get(c.id)! : c);
      
      // Update in background
      targetListCards.forEach(c => {
        updateEntity('cards', c.id, { listId: c.listId, order: c.order }).catch(console.error);
      });
      
      return { ...prev, cards };
    });
  }, [state]);

  const updateCardAsync = useCallback((cardId: string, updates: Partial<Card>) => {
    setState(prev => {
      if (!prev) return prev;
      return { ...prev, cards: prev.cards.map(c => c.id === cardId ? { ...c, ...updates } : c) };
    });
    updateEntity('cards', cardId, updates).catch(console.error);
  }, []);

  const addCard = useCallback((listId: string, title: string, initialValues?: { assigneeId?: string | null; tagIds?: string[]; description?: string; startDate?: string | null; deadline?: string | null; phaseId?: string | null; order?: number }) => {
    if (!state) return;
    const listCards = state.cards.filter(c => c.listId === listId);
    const minOrder = listCards.length > 0 ? Math.min(...listCards.map(c => c.order)) : 0;
    const newCard: Card = {
      id: uuidv4(), listId, title,
      description: initialValues?.description ?? '',
      startDate: initialValues?.startDate ?? null,
      deadline: initialValues?.deadline ?? null,
      assigneeId: initialValues?.assigneeId ?? null,
      tagIds: initialValues?.tagIds ?? [],
      subtasks: [], comments: [], attachments: [],
      // Явний order потрібен, коли кілька карток створюють одним махом:
      // state ще не встиг оновитись, тож усі отримали б однаковий minOrder - 1.
      order: initialValues?.order ?? minOrder - 1,
      updatedAt: new Date().toISOString(),
      projectId: activeProjectId,
      phaseId: initialValues?.phaseId ?? null
    };
    setState(prev => prev ? { ...prev, cards: [...prev.cards, newCard] } : prev);
    const cardSaved = createEntity('cards', newCard);
    cardSaved.catch(console.error);

    // Auto-estimate time using AI — лише ПІСЛЯ того, як картку збережено. Раніше оцінка
    // стартувала одразу, і її PUT міг обігнати створення: тоді в базі виникала
    // «картка-привид» з єдиним полем estimatedMinutes. Якщо збереження не вдалось,
    // оцінка не потрібна взагалі.
    cardSaved
      .then(() => estimateTaskTime(title, ''))
      .then(estimatedMinutes => updateCardAsync(newCard.id, { estimatedMinutes }))
      .catch(() => { /* помилку збереження вже показано користувачу */ });

    // Notify assignee if assigned on creation
    if (newCard.assigneeId && newCard.assigneeId !== currentUser?.userId) {
      const assigneeId = newCard.assigneeId;
      createNotification({
        id: uuidv4(),
        userId: assigneeId,
        title: 'Нове завдання',
        message: `Вам призначено завдання: "${newCard.title}"`,
        cardId: newCard.id,
        read: false,
        createdAt: new Date().toISOString()
      });
      // Telegram — тільки після того, як картка реально збережена на сервері:
      // notifyCardAssigned читає її з БД, щоб узяти дедлайн і проєкт.
      cardSaved
        .then(() => sendCardAssignedNotification(newCard.id, assigneeId))
        .catch(() => { /* помилку збереження вже залоговано вище */ });
    }
  }, [state, activeProjectId, updateCardAsync, currentUser, createNotification]);

  const updateCard = useCallback((cardId: string, updates: Partial<Card>) => {
    // Будь-яка правка — це увага до задачі: за цим слідом видно проєкти, які
    // стоять (lib/projectIdle). Ставимо тут, бо через updateCard проходить усе,
    // що робить людина, — і рука, і асистент, який діє її руками.
    updates = { ...updates, updatedAt: new Date().toISOString() };

    // Присвоюється нижче, одразу після setState. Telegram-сповіщення чекає на цю
    // обіцянку, бо сервер читає картку з БД — інакше візьме застарілі дані.
    let cardSaved: Promise<void> = Promise.resolve();

    setState(prev => {
      if (!prev) return prev;
      const prevCard = prev.cards.find(c => c.id === cardId);

      // Свято лише на перехід «не виконано → виконано»: зняття галочки нічого
      // не святкує, а повторне збереження вже закритої картки — тим більше.
      if (updates.isCompleted === true && prevCard && !prevCard.isCompleted) {
        celebrate();
      }

      // Trigger in-app notification if assignee changed
      if (updates.assigneeId && updates.assigneeId !== prevCard?.assigneeId) {
        const cu = currentUserRef.current;
        if (updates.assigneeId !== cu?.userId) {
          const assigneeId = updates.assigneeId;
          const notif: NotificationItem = {
            id: uuidv4(),
            userId: assigneeId,
            title: 'Нове завдання',
            message: `Вам призначено завдання: "${updates.title || prevCard?.title || 'Без назви'}"`,
            cardId,
            read: false,
            createdAt: new Date().toISOString()
          };
          // fire-and-forget outside setState to avoid nested state updates
          setTimeout(() => {
            setState(p => p ? { ...p, notifications: [...(p.notifications || []), notif] } : p);
            createEntity('notifications', notif).catch(console.error);
            // Telegram — після збереження картки, щоб сервер прочитав свіжий дедлайн
            cardSaved
              .then(() => sendCardAssignedNotification(cardId, assigneeId))
              .catch(() => { /* помилку збереження вже залоговано нижче */ });
          }, 0);
        }
      }

      // Subtask assignee changes
      if (updates.subtasks && prevCard?.subtasks) {
        const cu = currentUserRef.current;
        updates.subtasks.forEach(newSt => {
          const oldSt = prevCard.subtasks?.find(s => s.id === newSt.id);
          if (newSt.assigneeId && newSt.assigneeId !== oldSt?.assigneeId && newSt.assigneeId !== cu?.userId) {
            const notif: NotificationItem = {
              id: uuidv4(),
              userId: newSt.assigneeId,
              title: 'Нова підзадача',
              message: `Вам призначено підзадачу "${newSt.title}" у картці "${updates.title || prevCard.title || 'Без назви'}"`,
              cardId,
              read: false,
              createdAt: new Date().toISOString()
            };
            setTimeout(() => {
              setState(p => p ? { ...p, notifications: [...(p.notifications || []), notif] } : p);
              createEntity('notifications', notif).catch(console.error);
            }, 0);
          }
        });
      }

      return { ...prev, cards: prev.cards.map(c => c.id === cardId ? { ...c, ...updates } : c) };
    });
    cardSaved = updateEntity('cards', cardId, updates);
    cardSaved.catch(console.error);
  }, []); // stable — reads state via setState functional form, user via ref

  const deleteCard = useCallback((cardId: string) => {
    if (!state) return;
    setState(prev => prev ? { ...prev, cards: prev.cards.filter(c => c.id !== cardId) } : prev);
    deleteEntity('cards', cardId).catch(console.error);
  }, [state]);

  const clearList = useCallback((listId: string) => {
    if (!state) return;
    const cardsToDelete = state.cards.filter(c => c.listId === listId);
    setState(prev => prev ? { ...prev, cards: prev.cards.filter(c => c.listId !== listId) } : prev);
    cardsToDelete.forEach(c => deleteEntity('cards', c.id).catch(console.error));
  }, [state]);

  const addList = useCallback((title: string) => {
    if (!state) return;
    const targetBoardId = activeBoardId || (state.boards && state.boards.length > 0 ? state.boards[0].id : undefined);
    const newList: List = { id: uuidv4(), title, order: state.lists.filter(l => l.boardId === targetBoardId).length, boardId: targetBoardId };
    setState(prev => prev ? { ...prev, lists: [...prev.lists, newList] } : prev);
    createEntity('lists', newList).catch(console.error);
  }, [state, activeBoardId]);

  const deleteList = useCallback((listId: string) => {
    if (!state) return;
    setState(prev => prev ? { ...prev, lists: prev.lists.filter(l => l.id !== listId), cards: prev.cards.filter(c => c.listId !== listId) } : prev);
    deleteEntity('lists', listId).catch(console.error);
    // Also delete associated cards optimally via API if needed, but for now we delete the list.
    state.cards.filter(c => c.listId === listId).forEach(c => deleteEntity('cards', c.id).catch(console.error));
  }, [state]);

  const updateList = useCallback((listId: string, updates: Partial<List>) => {
    if (!state) return;
    setState(prev => prev ? { ...prev, lists: prev.lists.map(l => l.id === listId ? { ...l, ...updates } : l) } : prev);
    updateEntity('lists', listId, updates).catch(console.error);
  }, [state]);

  const moveList = useCallback((draggedListId: string, targetListId: string) => {
    if (!state) return;
    
    const draggedList = state.lists.find(l => l.id === draggedListId);
    if (!draggedList) return;
    const boardId = draggedList.boardId;
    
    let boardLists = state.lists.filter(l => l.boardId === boardId).sort((a, b) => a.order - b.order);
    
    const dragIdx = boardLists.findIndex(l => l.id === draggedListId);
    const dropIdx = boardLists.findIndex(l => l.id === targetListId);
    if (dragIdx === -1 || dropIdx === -1 || dragIdx === dropIdx) return;
    
    const [removed] = boardLists.splice(dragIdx, 1);
    boardLists.splice(dropIdx, 0, removed);
    
    const updatedLists = boardLists.map((l, idx) => ({ ...l, order: idx }));
    
    setState(prev => {
      if (!prev) return prev;
      const otherLists = prev.lists.filter(l => l.boardId !== boardId);
      return { ...prev, lists: [...otherLists, ...updatedLists] };
    });
    
    updatedLists.forEach(l => {
      updateEntity('lists', l.id, { order: l.order }).catch(console.error);
    });
  }, [state]);

  const addTag = useCallback((tag: Omit<Tag, 'id'>) => {
    if (!state) return;
    const newTag = { ...tag, id: uuidv4() };
    setState(prev => prev ? { ...prev, tags: [...(prev.tags || []), newTag] } : prev);
    createEntity('tags', newTag).catch(console.error);
  }, [state]);

  const deleteTag = useCallback((tagId: string) => {
    if (!state) return;
    setState(prev => prev ? {
      ...prev,
      tags: prev.tags?.filter(t => t.id !== tagId) || [],
      cards: prev.cards.map(c => ({ ...c, tagIds: c.tagIds?.filter(tId => tId !== tagId) || [] }))
    } : prev);
    deleteEntity('tags', tagId).catch(console.error);
    // update associated cards
    state.cards.filter(c => c.tagIds?.includes(tagId)).forEach(c => {
      updateEntity('cards', c.id, { tagIds: c.tagIds?.filter(tId => tId !== tagId) || [] }).catch(console.error);
    });
  }, [state]);

  const updateTag = useCallback((tagId: string, updates: Partial<Tag>) => {
    if (!state) return;
    setState(prev => prev ? { ...prev, tags: prev.tags?.map(t => t.id === tagId ? { ...t, ...updates } : t) || [] } : prev);
    updateEntity('tags', tagId, updates).catch(console.error);
  }, [state]);

  const addUser = useCallback((name: string, avatar?: string) => {
    if (!state) return;
    const newUser: User = { id: uuidv4(), name, avatar: avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=random` };
    setState(prev => prev ? { ...prev, users: [...prev.users, newUser] } : prev);
    createEntity('users', newUser).catch(console.error);
  }, [state]);

  const updateUser = useCallback((userId: string, updates: Partial<User>) => {
    if (!state) return;
    setState(prev => prev ? { ...prev, users: prev.users.map(u => u.id === userId ? { ...u, ...updates } : u) } : prev);
    updateEntity('users', userId, updates).catch(console.error);
    // Refresh currentUser if updating own profile
    if (currentUser && userId === currentUser.userId) {
      if (updates.name) setCurrentUser(prev => prev ? { ...prev, name: updates.name! } : prev);
      if (updates.avatar) setCurrentUser(prev => prev ? { ...prev, avatar: updates.avatar! } : prev);
    }
  }, [state, currentUser]);

  const deleteUser = useCallback((userId: string) => {
    if (!state) return;
    setState(prev => prev ? {
      ...prev,
      users: (prev.users || []).filter(u => u.id !== userId),
      cards: (prev.cards || []).map(c => ({ ...c, assigneeId: c.assigneeId === userId ? null : c.assigneeId, subtasks: (c.subtasks || []).map(st => ({ ...st, assigneeId: st.assigneeId === userId ? null : st.assigneeId })) })),
      contentPlans: (prev.contentPlans || []).map(cp => ({ ...cp, assigneeId: cp.assigneeId === userId ? null : cp.assigneeId })),
      events: (prev.events || []).map(e => ({ ...e, assigneeIds: (e.assigneeIds || []).filter(id => id !== userId) }))
    } : prev);
    deleteEntity('users', userId).catch(console.error);
  }, [state]);

  const addContentPlan = useCallback((item: Omit<ContentPlanItem, 'id'>) => {
    if (!state) return;
    const newCp = { ...item, id: uuidv4() };
    setState(prev => prev ? { ...prev, contentPlans: [...(prev.contentPlans || []), newCp] } : prev);
    createEntity('contentPlans', newCp).catch(console.error);
  }, [state]);

  const updateContentPlan = useCallback((id: string, updates: Partial<ContentPlanItem>) => {
    if (!state) return;
    setState(prev => prev ? { ...prev, contentPlans: (prev.contentPlans || []).map(cp => cp.id === id ? { ...cp, ...updates } : cp) } : prev);
    updateEntity('contentPlans', id, updates).catch(console.error);
  }, [state]);

  const deleteContentPlan = useCallback((id: string) => {
    if (!state) return;
    setState(prev => prev ? { ...prev, contentPlans: prev.contentPlans?.filter(cp => cp.id !== id) || [] } : prev);
    deleteEntity('contentPlans', id).catch(console.error);
  }, [state]);

  const importContentPlans = useCallback((plans: Omit<ContentPlanItem, 'id'>[]) => {
    if (!state) return;
    const newItems = plans.map(p => ({ ...p, id: uuidv4() }));
    setState(prev => prev ? { ...prev, contentPlans: [...(prev.contentPlans || []), ...newItems] } : prev);
    newItems.forEach(item => {
      createEntity('contentPlans', item).catch(console.error);
    });
  }, [state]);

  const addUserGroup = useCallback((group: Omit<UserGroup, 'id'>) => {
    if (!state) return undefined;
    const newGroup = { ...group, id: uuidv4() };
    setState(prev => prev ? { ...prev, userGroups: [...(prev.userGroups || []), newGroup] } : prev);
    createEntity('userGroups', newGroup).catch(console.error);
    return newGroup.id;
  }, [state]);

  const updateUserGroup = useCallback((id: string, updates: Partial<UserGroup>) => {
    if (!state) return;
    setState(prev => prev ? { ...prev, userGroups: (prev.userGroups || []).map(g => g.id === id ? { ...g, ...updates } : g) } : prev);
    updateEntity('userGroups', id, updates).catch(console.error);
  }, [state]);

  const deleteUserGroup = useCallback((id: string) => {
    if (!state) return;
    setState(prev => prev ? { 
      ...prev, 
      userGroups: (prev.userGroups || []).filter(g => g.id !== id),
      users: prev.users.map(u => u.groupId === id ? { ...u, groupId: null } : u)
    } : prev);
    deleteEntity('userGroups', id).catch(console.error);
  }, [state]);

  const updateSettings = useCallback((updates: Partial<Pick<AppState, 'contentPlanChannels' | 'contentPlanStatuses' | 'contentPlanColumns' | 'aiReportSchedule' | 'aiReportEnabled' | 'expenseCategories' | 'expenseSources' | 'rfmThresholds' | 'currencyRates'>>) => {
    if (!state) return;
    saveState({ ...state, ...updates });
  }, [state, saveState]);

  const addEvent = useCallback((item: Omit<EventItem, 'id'>) => {
    if (!state) return;
    const newEvent = { ...item, id: uuidv4() };
    setState(prev => prev ? { ...prev, events: [...(prev.events || []), newEvent] } : prev);
    createEntity('events', newEvent).catch(console.error);
  }, [state]);

  const updateEvent = useCallback((id: string, updates: Partial<EventItem>) => {
    if (!state) return;
    setState(prev => prev ? { ...prev, events: (prev.events || []).map(e => e.id === id ? { ...e, ...updates } : e) } : prev);
    updateEntity('events', id, updates).catch(console.error);
  }, [state]);

  const deleteEvent = useCallback((id: string) => {
    if (!state) return;
    setState(prev => prev ? { ...prev, events: (prev.events || []).filter(e => e.id !== id) } : prev);
    deleteEntity('events', id).catch(console.error);
  }, [state]);

  const addProject = useCallback((project: Omit<Project, 'id' | 'createdAt'>) => {
    if (!state) return;
    const nowIso = new Date().toISOString();
    const newProject: Project = {
      ...project,
      ...withArchiveDate(undefined, { status: project.status }, nowIso),
      // Власник за замовчуванням — той, хто створив: проєкт без власника ніхто,
      // крім адміна, потім не закриє й не відкриє.
      ownerId: project.ownerId ?? currentUser?.userId ?? null,
      id: uuidv4(),
      createdAt: nowIso,
    };
    setState(prev => prev ? { ...prev, projects: [...(prev.projects || []), newProject] } : prev);
    createEntity('projects', newProject).catch(console.error);
  }, [state, currentUser]);

  const updateProject = useCallback((id: string, changes: Partial<Project>) => {
    if (!state) return;
    const before = (state.projects || []).find(p => p.id === id);
    const updates = withArchiveDate(before, changes, new Date().toISOString());
    setState(prev => prev ? { ...prev, projects: (prev.projects || []).map(p => p.id === id ? { ...p, ...updates } : p) } : prev);
    updateEntity('projects', id, updates).catch(console.error);
  }, [state]);

  const deleteProject = useCallback((id: string) => {
    if (!state) return;
    setState(prev => prev ? { 
      ...prev, 
      projects: (prev.projects || []).filter(p => p.id !== id),
      cards: prev.cards.map(c => c.projectId === id ? { ...c, projectId: null } : c)
    } : prev);
    deleteEntity('projects', id).catch(console.error);
    if (activeProjectId === id) setActiveProjectId(null);
  }, [state, activeProjectId]);

  /* ───────────────────────────── етапи ───────────────────────────── */

  const addPhase = useCallback((phase: Omit<Phase, 'id' | 'createdAt'>): Phase => {
    const newPhase: Phase = { ...phase, id: uuidv4(), createdAt: new Date().toISOString() };
    setState(prev => prev ? { ...prev, phases: [...(prev.phases || []), newPhase] } : prev);
    createEntity('phases', newPhase).catch(console.error);
    return newPhase;
  }, []);

  const updatePhase = useCallback((id: string, updates: Partial<Phase>) => {
    if (!state) return;
    setState(prev => prev ? { ...prev, phases: (prev.phases || []).map(p => p.id === id ? { ...p, ...updates } : p) } : prev);
    updateEntity('phases', id, updates).catch(console.error);
  }, [state]);

  /**
   * Етап зникає, задачі лишаються.
   *
   * Видалити етап — це передумати про групування, а не про роботу. Тому
   * картки не чіпаємо, лише знімаємо з них позначку етапу: вони повертаються
   * у «Без етапу» з усіма своїми датами.
   */
  const deletePhase = useCallback((id: string) => {
    if (!state) return;
    const orphans = state.cards.filter(c => c.phaseId === id);
    setState(prev => prev ? {
      ...prev,
      phases: (prev.phases || []).filter(p => p.id !== id),
      cards: prev.cards.map(c => c.phaseId === id ? { ...c, phaseId: null } : c),
    } : prev);
    deleteEntity('phases', id).catch(console.error);
    orphans.forEach(c => updateEntity('cards', c.id, { phaseId: null }).catch(console.error));
  }, [state]);

  const addProcess = useCallback((process: Omit<Process, 'id' | 'createdAt'>) => {
    if (!state) return;
    const newProcess: Process = { ...process, id: uuidv4(), createdAt: new Date().toISOString() };
    setState(prev => prev ? { ...prev, processes: [...(prev.processes || []), newProcess] } : prev);
    createEntity('processes', newProcess).catch(console.error);
  }, [state]);

  const updateProcess = useCallback((id: string, updates: Partial<Process>) => {
    if (!state) return;
    setState(prev => prev ? { ...prev, processes: (prev.processes || []).map(p => p.id === id ? { ...p, ...updates } : p) } : prev);
    updateEntity('processes', id, updates).catch(console.error);
  }, [state]);

  const deleteProcess = useCallback((id: string) => {
    if (!state) return;
    setState(prev => prev ? { ...prev, processes: (prev.processes || []).filter(p => p.id !== id) } : prev);
    deleteEntity('processes', id).catch(console.error);
  }, [state]);

  const addOrgPosition = useCallback((position: Omit<OrgPosition, 'id' | 'createdAt'>): OrgPosition => {
    const created: OrgPosition = { ...position, id: uuidv4(), createdAt: new Date().toISOString() };
    setState(prev => prev ? { ...prev, orgPositions: [...(prev.orgPositions || []), created] } : prev);
    createEntity('orgPositions', created).catch(console.error);
    return created;
  }, []);

  const updateOrgPosition = useCallback((id: string, updates: Partial<OrgPosition>) => {
    setState(prev => prev ? { ...prev, orgPositions: (prev.orgPositions || []).map(p => p.id === id ? { ...p, ...updates } : p) } : prev);
    updateEntity('orgPositions', id, updates).catch(console.error);
  }, []);

  const deleteOrgPosition = useCallback((id: string) => {
    if (!state) return;
    const all = state.orgPositions || [];
    const moves = reparentOnDelete(all, id);
    const moved = new Map(moves.map(m => [m.id, m]));
    setState(prev => prev ? {
      ...prev,
      orgPositions: (prev.orgPositions || [])
        .filter(p => p.id !== id)
        .map(p => moved.has(p.id) ? { ...p, parentId: moved.get(p.id)!.parentId, order: moved.get(p.id)!.order } : p),
    } : prev);
    deleteEntity('orgPositions', id).catch(console.error);
    moves.forEach(m => updateEntity('orgPositions', m.id, { parentId: m.parentId, order: m.order }).catch(console.error));
  }, [state]);

  const addBoard = useCallback((title: string) => {
    if (!state) return;
    const newBoard = { id: uuidv4(), title };
    setState(prev => prev ? { ...prev, boards: [...(prev.boards || []), newBoard] } : prev);
    createEntity('boards', newBoard).catch(console.error);
    setActiveBoardId(newBoard.id);
  }, [state]);

  const deleteBoard = useCallback((id: string) => {
    if (!state) return;
    setState(prev => {
      if (!prev) return prev;
      const remainingBoards = (prev.boards || []).filter(b => b.id !== id);
      const listsToRemove = prev.lists.filter(l => l.boardId === id).map(l => l.id);
      return { ...prev, boards: remainingBoards, lists: prev.lists.filter(l => l.boardId !== id), cards: prev.cards.filter(c => !listsToRemove.includes(c.listId)) };
    });
    deleteEntity('boards', id).catch(console.error);
    if (activeBoardId === id) {
      const remainingBoards = (state.boards || []).filter(b => b.id !== id);
      setActiveBoardId(remainingBoards.length > 0 ? remainingBoards[0].id : null);
    }
  }, [state, activeBoardId]);



  const addExpense = useCallback((expense: Omit<Expense, 'id'>) => {
    const newExpense: Expense = { ...expense, id: uuidv4() };
    setState(prev => prev ? { ...prev, expenses: [...(prev.expenses || []), newExpense] } : prev);
    createEntity('expenses', newExpense).catch(console.error);
  }, []);

  const updateExpense = useCallback((id: string, updates: Partial<Expense>) => {
    setState(prev => prev ? { ...prev, expenses: (prev.expenses || []).map(e => e.id === id ? { ...e, ...updates } : e) } : prev);
    updateEntity('expenses', id, updates).catch(console.error);
  }, []);

  const deleteExpense = useCallback((id: string) => {
    setState(prev => prev ? { ...prev, expenses: (prev.expenses || []).filter(e => e.id !== id) } : prev);
    deleteEntity('expenses', id).catch(console.error);
  }, []);

  const addPayroll = useCallback((payroll: Omit<any, 'id' | 'createdAt'>) => {
    const newPayroll = { ...payroll, id: uuidv4(), createdAt: new Date().toISOString() };
    setState(prev => prev ? { ...prev, payrolls: [...(prev.payrolls || []), newPayroll] } : prev);
    createEntity('payrolls', newPayroll).catch(console.error);
  }, []);

  const updatePayroll = useCallback((id: string, updates: Partial<any>) => {
    setState(prev => prev ? { ...prev, payrolls: (prev.payrolls || []).map(p => p.id === id ? { ...p, ...updates } : p) } : prev);
    updateEntity('payrolls', id, updates).catch(console.error);
  }, []);

  const deletePayroll = useCallback((id: string) => {
    setState(prev => prev ? { ...prev, payrolls: (prev.payrolls || []).filter(p => p.id !== id) } : prev);
    deleteEntity('payrolls', id).catch(console.error);
  }, []);

  const updatePayrollSettings = useCallback((settings: any) => {
    if (!state) return;
    const newState = { ...state, payrollSettings: settings };
    setState(newState);
    syncState(newState).catch(console.error);
  }, [state]);


  const importTrelloBoard = useCallback((trelloJson: string) => {
    if (!state) return;
    try {
      const data = JSON.parse(trelloJson);
      if (!data.name || !data.lists || !data.cards) { alert('Некоректний формат Trello JSON.'); return; }
      const boardId = uuidv4();
      const newBoard = { id: boardId, title: data.name || 'Імпорт з Trello' };
      const listIdMap: Record<string, string> = {};
      const newLists: List[] = data.lists.map((l: any, i: number) => { const id = uuidv4(); listIdMap[l.id] = id; return { id, title: l.name, order: i, boardId }; });
      const trelloMemberMap: Record<string, string> = {};
      const newUsers: User[] = [];
      const existingUsers = state.users || [];
      if (data.members) {
        data.members.forEach((m: any) => {
          const userMatch = existingUsers.find(u => (u.name.toLowerCase() === m.fullName?.toLowerCase()) || (u.name.toLowerCase() === m.username?.toLowerCase()));
          if (userMatch) { trelloMemberMap[m.id] = userMatch.id; }
          else { const newId = uuidv4(); trelloMemberMap[m.id] = newId; newUsers.push({ id: newId, name: m.fullName || m.username || 'Невідомий користувач', avatar: m.avatarUrl ? `${m.avatarUrl}/170.png` : `https://ui-avatars.com/api/?name=${encodeURIComponent(m.fullName || m.username || 'U')}&background=random` }); }
        });
      }
      const trelloColorToHex: Record<string, string> = { blue: '#3b82f6', green: '#22c55e', orange: '#f97316', red: '#ef4444', yellow: '#eab308', purple: '#a855f7', pink: '#ec4899', sky: '#0ea5e9', lime: '#84cc16', black: '#1f2937' };
      const trelloLabelMap: Record<string, string> = {};
      const newTags: Tag[] = [];
      const existingTags = state.tags || [];
      if (data.labels) {
        data.labels.forEach((l: any) => {
          if (!l.name && !l.color) return;
          const labelName = l.name || (l.color ? `Тег: ${l.color}` : 'Тег');
          const tagMatch = existingTags.find(t => t.name.toLowerCase() === labelName.toLowerCase());
          if (tagMatch) { trelloLabelMap[l.id] = tagMatch.id; }
          else { const newId = uuidv4(); trelloLabelMap[l.id] = newId; newTags.push({ id: newId, name: labelName, color: l.color ? (trelloColorToHex[l.color] || '#3b82f6') : '#3b82f6' }); }
        });
      }
      const checklistsByCard: Record<string, any[]> = {};
      if (data.checklists) {
        data.checklists.forEach((cl: any) => {
          if (!checklistsByCard[cl.idCard]) checklistsByCard[cl.idCard] = [];
          if (cl.checkItems) {
            checklistsByCard[cl.idCard].push(...cl.checkItems.map((item: any) => ({
              id: uuidv4(),
              title: item.name,
              completed: item.state === 'complete'
            })));
          }
        });
      }
      const newCards: Card[] = data.cards.filter((c: any) => !c.closed && listIdMap[c.idList]).map((c: any, i: number) => ({
        id: uuidv4(), listId: listIdMap[c.idList], title: c.name, description: c.desc || '',
        deadline: c.due ? new Date(c.due).toISOString().split('T')[0] : null,
        assigneeId: (c.idMembers && c.idMembers.length > 0) ? (trelloMemberMap[c.idMembers[0]] || null) : null,
        tagIds: (c.idLabels && c.idLabels.length > 0) ? c.idLabels.map((idL: string) => trelloLabelMap[idL]).filter(Boolean) : [],
        subtasks: checklistsByCard[c.id] || [], comments: [], attachments: [], order: i,
      }));
      saveState({ ...state, users: [...existingUsers, ...newUsers], tags: [...existingTags, ...newTags], boards: [...(state.boards || []), newBoard], lists: [...state.lists, ...newLists], cards: [...state.cards, ...newCards] });
      setActiveBoardId(boardId);
      alert('Дошку успішно імпортовано!');
    } catch (e) { console.error(e); alert('Помилка імпорту. Перевірте формат JSON.'); }
  }, [state, saveState]);

  /**
   * Чат тримає власне живе з'єднання із сервером — окремо від 30-секундного
   * опитування стану. Хук стоїть тут, до перших return-ів: правила хуків не
   * дозволяють викликати його за умовою, а сам він нічого не робить, поки
   * currentUser порожній.
   */
  const chat = useChat(currentUser?.userId ?? null);

  // Після входу закріплюємо пуш-підписку цього пристрою за поточним користувачем (дозвіл не питаємо)
  useEffect(() => { if (currentUser?.userId) void resyncPush(); }, [currentUser?.userId]);

  // ── Render ─────────────────────────────────────────────────────────────────

  if (!authChecked || loading) return <LoadingScreen />;
  
  const urlParams = new URLSearchParams(window.location.search);
  const inviteToken = urlParams.get('invite');
  
  if (!currentUser) {
    if (inviteToken) {
      return <InvitePage token={inviteToken} onSuccess={handleLogin} />;
    }
    return <LoginPage onLogin={handleLogin} />;
  }
  
  if (!state) return <LoadingScreen />;

  const userRecord = state.users.find(u => u.id === currentUser.userId);
  const userGroup = state.userGroups?.find(g => g.id === userRecord?.groupId);
  
  const currentRights: AccessRights = currentUser.role === 'admin'
    ? { canEdit: true, allowedViews: [...ALL_VIEW_IDS] }
    : (userRecord?.customRights || userGroup?.rights || { canEdit: true, allowedViews: [...DEFAULT_ALLOWED_VIEWS] });

  const hasEditRights = currentRights.canEdit;

  /** Чи доступний розділ цій людині — те саме правило, що й у меню, і в асистента */
  const canView = (view: string) => canViewSection(view, currentRights.allowedViews, currentUser.role);

  let allNavItems: { view: ActiveView; label: string; Icon: any }[] = [
    { view: 'dashboard', label: 'Головна', Icon: BarChart },
    { view: 'analytics', label: 'Аналітика', Icon: Gem },
    { view: 'projects', label: 'Проєкти', Icon: FolderKanban },
    { view: 'processes', label: 'Процеси', Icon: GitMerge },
    { view: 'board', label: 'Дошка', Icon: Kanban },
    { view: 'content', label: 'Контент-план', Icon: Calendar },
    { view: 'events', label: 'Події', Icon: CalendarDays },
    { view: 'calendar', label: 'Календар', Icon: LayoutGrid },
    { view: 'regulations', label: 'Регламенти', Icon: BookOpen },
    { view: 'structure', label: 'Структура', Icon: Network },
    { view: 'automations', label: 'Автоматизації', Icon: Bot },
    { view: 'expenses', label: 'Витрати', Icon: Receipt },
    { view: 'chat', label: 'Чат', Icon: MessageSquare },
  ];

  const navItems = allNavItems.filter(item => canView(item.view));
  /** Кабінет і його підсторінка «Зарплатні документи» підсвічують одну кнопку профілю */
  const isCabinetView = activeView === 'profile' || activeView === 'payroll';

  const myNotifications = (state.notifications || []).filter(n => n.userId === currentUser.userId).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const unreadCount = myNotifications.filter(n => !n.read).length;

  return (
    <AppContext.Provider value={{
      state: visibleState || state, currentUser, hasEditRights, canView, logout,
      moveCard, addCard, updateCard, deleteCard, clearList, addList, deleteList, updateList, moveList,
      addTag, deleteTag, updateTag, addUser, updateUser, deleteUser,
      addContentPlan, updateContentPlan, deleteContentPlan, importContentPlans, 
      addUserGroup, updateUserGroup, deleteUserGroup, updateSettings,
      addEvent, updateEvent, deleteEvent, addProject, updateProject, deleteProject,
      addPhase, updatePhase, deletePhase,
      addProcess, updateProcess, deleteProcess, addOrgPosition, updateOrgPosition, deleteOrgPosition, addBoard, deleteBoard,
      activeBoardId, setActiveBoardId, activeEventId, setActiveEventId, activeProjectId, setActiveProjectId,
      activeView, setActiveView, importTrelloBoard, confirmAction,
      createNotification, markNotificationAsRead,
      openCardId, setOpenCardId,
      addExpense, updateExpense, deleteExpense,
      addPayroll, updatePayroll, deletePayroll, updatePayrollSettings
    }}>
      {/* Полотно для конфеті — поверх усього, але кліки крізь себе пропускає */}
      <Celebration />

      {/*
        Асистент. Дію, яку він запропонував, застосовуємо тут — тими самими
        addCard/updateCard, якими користується інтерфейс. Окремого шляху запису
        не існує навмисно: усе, що вміє асистент, обмежене тим, що вміє людина.
      */}
      {!isMobile && <AssistantPanel
        onApplyAction={(action: AssistantAction) => {
          if (!hasEditRights) return 'Дію не застосовано: немає прав на редагування.';

          if (action.tool === 'propose_create_card') {
            const { title, listId, description, assigneeId, deadline } = action.payload;
            addCard(listId, title, { assigneeId: assigneeId ?? null, description, deadline });
            return `Готово: створено «${title}».`;
          }

          if (action.tool === 'propose_update_card') {
            updateCard(action.payload.cardId, action.payload.updates);
            return 'Готово: зміни застосовано.';
          }

          return 'Невідома дія — нічого не змінено.';
        }}
      />}

      <div className="min-h-screen bg-blue-50/50 flex flex-col font-sans text-gray-900">
        {isMobile ? (
          <MobileShell chat={chat} notifications={myNotifications} unreadCount={unreadCount} isOffline={isOffline} />
        ) : (<>
        <MobileVersionPill />
        {/* Header */}
        <header className="bg-white border-b border-gray-200 px-4 py-2.5 flex items-center justify-between sticky top-0 z-10 w-full print:hidden">
          {/* Left: logo + nav */}
          <div className="flex items-center gap-4">
            {/* Logo: темним контуром прямо на білому — жовтий на білому не читається */}
            <PawellBadge size="sm" />

            {/* Nav */}
            <nav className="flex items-center gap-0.5 pl-3 border-l border-gray-200">
              {navItems.map(({ view, label, Icon }) => {
                const isActive = activeView === view;
                return (
                  <button
                    key={view}
                    onClick={() => setActiveView(view)}
                    title={label}
                    className={`relative group flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm font-medium transition-all ${
                      isActive
                        ? 'bg-blue-50 text-blue-700'
                        : 'text-gray-500 hover:text-gray-800 hover:bg-gray-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {/* Непрочитані в чаті видно з будь-якої вкладки — інакше про
                        повідомлення дізнаєшся, лише зайшовши в чат */}
                    {view === 'chat' && chat.totalUnread > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center border-2 border-white">
                        {chat.totalUnread > 99 ? '99+' : chat.totalUnread}
                      </span>
                    )}
                    {/* Label: always visible on active; revealed on hover for others */}
                    <span className={`text-xs whitespace-nowrap transition-all duration-150 overflow-hidden ${
                      isActive ? 'max-w-[80px] opacity-100' : 'max-w-0 opacity-0 group-hover:max-w-[80px] group-hover:opacity-100'
                    }`}>
                      {label}
                    </span>
                    {/* Active underline dot */}
                    {isActive && <span className="absolute -bottom-[9px] left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-blue-600" />}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Right side */}
          <div className="flex items-center gap-1.5">
            {/* Offline */}
            {isOffline && (
              <div className="flex items-center px-2 py-1 bg-yellow-100 text-yellow-800 rounded-lg text-xs font-medium border border-yellow-200 animate-pulse">
                <span className="w-1.5 h-1.5 rounded-full bg-yellow-500 mr-1.5" />
                Офлайн
              </div>
            )}

            {/* Add Expense — icon only */}
            <button
              onClick={() => setIsExpenseModalOpen(true)}
              className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-lg transition border border-transparent hover:border-emerald-200"
              title="Внести витрату"
            >
              <Receipt className="w-4 h-4" />
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => setNotificationsOpen(!notificationsOpen)}
                className="relative p-2 text-gray-500 hover:bg-gray-100 rounded-lg transition"
                title="Сповіщення"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full border-2 border-white" />
                )}
              </button>
              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-gray-200 rounded-xl shadow-lg z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                    <h3 className="font-semibold text-gray-800 text-sm">Сповіщення</h3>
                    {unreadCount > 0 && <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded-full">{unreadCount} нових</span>}
                  </div>
                  <div className="max-h-96 overflow-y-auto">
                    {myNotifications.length === 0 ? (
                      <div className="p-6 text-center text-sm text-gray-500">Немає сповіщень</div>
                    ) : (
                      myNotifications.map(notif => (
                        <div
                          key={notif.id}
                          className={`p-4 border-b border-gray-50 transition flex gap-3 ${notif.read ? 'opacity-60' : 'bg-blue-50/30'} ${notif.cardId ? 'cursor-pointer hover:bg-blue-50' : 'hover:bg-gray-50'}`}
                          onClick={() => {
                            if (notif.cardId) {
                              markNotificationAsRead(notif.id);
                              setNotificationsOpen(false);
                              setActiveView('board');
                              setOpenCardId(notif.cardId);
                            }
                          }}
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 mb-0.5">
                              <p className="text-sm font-semibold text-gray-900">{notif.title}</p>
                              {notif.cardId && <span className="text-xs text-blue-500 font-medium">→ відкрити</span>}
                            </div>
                            <p className="text-sm text-gray-600 mt-0.5 break-words">{notif.message}</p>
                            <span className="text-xs text-gray-400 mt-2 block">{new Date(notif.createdAt).toLocaleString('uk-UA')}</span>
                          </div>
                          {!notif.read && (
                            <button
                              onClick={e => { e.stopPropagation(); markNotificationAsRead(notif.id); }}
                              className="shrink-0 p-1.5 h-fit text-blue-600 hover:bg-blue-100 rounded-lg transition"
                              title="Позначити прочитаним"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Team — icon only */}
            <button
              onClick={() => setIsTeamManagerOpen(true)}
              className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg transition"
              title="Управління командою"
            >
              <Users className="w-4 h-4" />
            </button>

            {/* Divider */}
            <div className="w-px h-6 bg-gray-200 mx-1" />

            {/* Profile */}
            <button
              onClick={() => setActiveView('profile')}
              className={`flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-lg transition ${isCabinetView ? 'bg-blue-50 ring-1 ring-blue-200' : 'hover:bg-gray-100'}`}
              title={currentUser.name}
            >
              <img
                src={state.users.find(u => u.id === currentUser.userId)?.avatar || ''}
                alt={currentUser.name}
                className="w-6 h-6 rounded-full border border-gray-200 object-cover"
              />
              <span className={`text-xs font-semibold hidden sm:block ${isCabinetView ? 'text-blue-700' : 'text-gray-700'}`}>
                {currentUser.name.split(' ')[0]}
              </span>
              {currentUser.role === 'admin' && (
                <span className="hidden sm:block text-[9px] font-bold px-1 py-0.5 bg-purple-100 text-purple-700 rounded-full leading-none">ADM</span>
              )}
            </button>
          </div>
        </header>

        {/* Main */}
        <main className={`flex-1 p-6 h-[calc(100vh-73px)] print:h-auto print:overflow-visible print:p-0 flex flex-col ${['board', 'processes', 'structure', 'chat'].includes(activeView) ? 'overflow-hidden' : 'overflow-auto hidden-scrollbar'}`}>
          {activeView === 'dashboard' && <DashboardView />}
          {activeView === 'analytics' && canView('analytics') && <AnalyticsView />}
          {activeView === 'projects' && <ProjectsView />}
          {activeView === 'gantt' && <ProjectGanttView />}
          {activeView === 'processes' && <ProcessTreeView />}
          {activeView === 'board' && <Board />}
          {activeView === 'content' && <ContentPlanView />}
          {activeView === 'events' && <EventCalendarView />}
          {activeView === 'calendar' && <MasterCalendarView />}
          {activeView === 'event-details' && <EventPageView />}
          {activeView === 'regulations' && <TeamRegulationsView />}
          {activeView === 'structure' && canView('structure') && <OrgStructureView />}
          {activeView === 'automations' && canView('automations') && <AutomationsView />}
          {(activeView === 'profile' || activeView === 'payroll') && <MyProfileView />}
          {activeView === 'expenses' && canView('expenses') && <ExpensesView />}
          {activeView === 'chat' && <ChatView chat={chat} />}
        </main>
        </>)}

        {/* Modals */}
        {isTeamManagerOpen && <TeamManager onClose={() => setIsTeamManagerOpen(false)} />}
        {isExpenseModalOpen && (
          <ExpenseModal onClose={() => setIsExpenseModalOpen(false)} />
        )}

        {writeErrors.length > 0 && (
          <div
            role="alert"
            className="fixed z-[110] left-3 right-3 bottom-24 md:left-auto md:right-6 md:bottom-6 md:w-96 space-y-2 print:hidden"
          >
            {writeErrors.map(e => (
              <div key={e.id} className="flex items-start gap-3 bg-red-600 text-white text-sm rounded-xl shadow-lg px-4 py-3">
                <span className="flex-1 min-w-0">{e.message}</span>
                <button
                  onClick={() => setWriteErrors(prev => prev.filter(x => x.id !== e.id))}
                  aria-label="Закрити"
                  className="shrink-0 -mr-1 px-2 py-0.5 rounded-lg hover:bg-red-700 text-base leading-none"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}

        {confirmDialog && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <div className="bg-white rounded-xl shadow-xl max-w-sm w-full p-6">
              <h3 className="text-lg font-bold text-gray-900 mb-2">Підтвердження дії</h3>
              <p className="text-gray-600 mb-6">{confirmDialog.message}</p>
              <div className="flex justify-end space-x-3">
                <button onClick={() => setConfirmDialog(null)} className="px-4 py-3 sm:py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded-lg transition">
                  Скасувати
                </button>
                <button
                  onClick={() => { confirmDialog.onConfirm(); setConfirmDialog(null); }}
                  className="px-4 py-3 sm:py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded-lg transition"
                >
                  Підтвердити
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppContext.Provider>
  );
}
