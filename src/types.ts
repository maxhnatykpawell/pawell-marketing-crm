import type { RfmThresholds } from './lib/clientAnalytics';
import type { RecurrenceSchedule } from './lib/recurrence';

export type { RfmThresholds };
export type { RecurrenceSchedule, RecurrenceMode } from './lib/recurrence';

export interface ScheduledAnnouncement {
  id: string;
  label: string;
  text: string;
  time: string;
  days: number[];
  enabled: boolean;
  createdAt: string;
}

// ── Автоматизації ─────────────────────────────────────────────────────────────

/**
 * Заготовка картки, яку правило створює щоразу.
 *
 * Дедлайн тут не дата, а зсув: правило живе роками, а «до 12 травня» правдиве
 * рівно один раз. «+2 дні від створення» лишається правдивим завжди.
 */
export interface TaskTemplate {
  title: string;
  description?: string;
  /** У який список дошки лягає картка */
  listId: string;
  projectId?: string | null;
  phaseId?: string | null;
  assigneeId?: string | null;
  tagIds?: string[];
  /** Через скільки днів після створення настає дедлайн; null — без дедлайну */
  deadlineOffsetDays?: number | null;
  /** Підзадачі-чеклист, що копіюються в кожну нову картку */
  subtaskTitles?: string[];
}

/** Правило «створювати таку задачу за таким розкладом» */
export interface TaskAutomation {
  id: string;
  /** Назва правила у списку — не плутати з назвою самої задачі */
  label: string;
  enabled: boolean;
  schedule: RecurrenceSchedule;
  template: TaskTemplate;
  /** Коли правило спрацювало востаннє — з цього рахуються «кожні N днів» */
  lastRunAt?: string | null;
  /** Картка з останнього запуску — щоб було куди перейти зі списку правил */
  lastCardId?: string | null;
  runCount?: number;
  createdAt: string;
  createdBy?: string | null;
}

// ── Чат ───────────────────────────────────────────────────────────────────────

/**
 * Канал і особисте листування — одна й та сама сутність, різна лише видимість.
 * Завдяки цьому вся логіка (надсилання, непрочитане, згадки) написана один раз.
 */
export type ChatConversationKind = 'channel' | 'dm';

export interface ChatConversation {
  id: string;
  kind: ChatConversationKind;
  /** Назва каналу. Для особистих порожня — показуємо ім'я співрозмовника */
  title: string;
  /** null = канал відкритий усій команді; для особистих — рівно два id */
  memberIds: string[] | null;
  createdBy: string;
  createdAt: string;
  archived?: boolean;
  /** Про що канал — показується в шапці й у «Деталях» */
  topic?: string;
  /** Оновлюються при кожному повідомленні — з них будується список розмов */
  lastMessageAt?: string;
  lastMessagePreview?: string;
  lastMessageAuthorId?: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  authorId: string;
  text: string;
  createdAt: string;
  editedAt?: string;
  /**
   * Видалене повідомлення лишається рядком-заглушкою: прибрати його зовсім
   * означало б розірвати нитку розмови там, де на нього відповідали.
   */
  deletedAt?: string;
  /** id користувачів, згаданих через @ — за ними йдуть сповіщення */
  mentions?: string[];
  /** Емодзі → id тих, хто поставив */
  reactions?: Record<string, string[]>;
  /** Відповідь на інше повідомлення: цитату зберігаємо, щоб вона жила й після видалення оригіналу */
  replyTo?: ChatReplyRef;
  attachments?: ChatAttachment[];
}

export interface ChatReplyRef {
  id: string;
  authorId: string;
  preview: string;
}

export interface ChatAttachment {
  name: string;
  /** Завжди /uploads/... — сервер інших адрес не приймає */
  url: string;
  isImage: boolean;
}

/** Що сповіщати з розмови: усе / лише згадки / нічого */
export type ChatNotifyLevel = 'all' | 'mentions' | 'none';

/** Розмова в тому вигляді, в якому її віддає сервер конкретній людині */
export interface ChatConversationView extends ChatConversation {
  unread: number;
  /** Скільки з непрочитаного — згадки саме цієї людини */
  mentionUnread: number;
  notify: ChatNotifyLevel;
  /** Для особистих — з ким саме розмова */
  peerId?: string | null;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  cardId?: string;   // for direct navigation
  link?: string;
  read: boolean;
  createdAt: string;
}

export interface NotificationTemplates {
  taskAssigned: string;      // Змінні: {{taskTitle}}, {{assigneeName}}, {{deadline}}, {{projectName}}
  taskOverdue: string;       // Змінні: {{taskTitle}}, {{deadline}}, {{daysOverdue}}
  dailyDigestHeader: string; // Шапка щоденного дайджесту
  dailyDigestItem: string;   // Рядок задачі: {{taskTitle}}, {{deadline}}
  /** Проєкт стоїть: {{projectName}}, {{days}}, {{taskCount}} */
  projectIdle?: string;
}

export interface PersonalNotificationSettings {
  enabled: boolean;
  notifyOnAssign: boolean;
  notifyOnOverdue: boolean;
  dailyDigestEnabled: boolean;
  dailyDigestTime: string;  // "HH:mm"
  /** Казати відповідальному, що проєкт давно стоїть */
  projectIdleEnabled?: boolean;
  /** Скільки діб тиші вважати занедбаністю */
  projectIdleDays?: number;
  templates: NotificationTemplates;
}

export interface AccessRights {
  canEdit: boolean;
  allowedViews: string[];
}

export interface UserGroup {
  id: string;
  name: string;
  rights: AccessRights;
}

export interface Tag {
  id: string;
  name: string;
  color: string;
}

export interface Metric {
  id: string;
  title: string;
  value: string;
  trend?: string;
  trendPositive?: boolean;
}

export interface User {
  id: string;
  name: string;
  avatar: string;
  role?: string;
  email?: string;
  operationalDuties?: string;
  weeklySchedule?: Record<string, string>;
  goals?: string;
  groupId?: string | null;
  customRights?: AccessRights | null;
  telegramChatId?: string | null;
}

export interface AuthUser {
  userId: string;
  email: string;
  role: 'admin' | 'member';
  name: string;
  avatar: string;
}

export interface Subtask {
  id: string;
  title: string;
  completed: boolean;
  assigneeId?: string | null;
  /** Початок роботи — друга межа смужки на діаграмі Ганта */
  startDate?: string | null;
  deadline?: string | null;
}

export interface Comment {
  id: string;
  authorId: string;
  text: string;
  createdAt: string;
}

export interface Attachment {
  id: string;
  name: string;
  url: string;
  /**
   * 'link' — зовнішній файл (Google Docs/Sheets/Drive…), 'file' — завантажений
   * у наше сховище. Поле необов'язкове: у старих вкладень його немає, і вони
   * читаються як 'file'.
   */
  kind?: 'file' | 'link';
  /** Коли додали посилання — для файлів це є в метаданих сховища. */
  addedAt?: string;
}

/**
 * Етап проєкту — блок задач, який планують і рухають цілком.
 *
 * Власних дат етап не має навмисно: його смужка — охоплення задач, що в ньому
 * лежать. Два джерела правди (дати етапу окремо, дати задач окремо) неминуче
 * розходяться, і тоді незрозуміло, котре з них план. Тут відповідь одна:
 * етап триває рівно стільки, скільки його задачі.
 */
export interface Phase {
  id: string;
  projectId: string;
  title: string;
  color?: string;
  /** Порядок серед незапланованих етапів; заплановані шикуються за датами */
  order: number;
  createdAt: string;
}

export interface Card {
  id: string;
  listId: string;
  title: string;
  description: string;
  /** Початок роботи; разом із deadline дає смужку на діаграмі Ганта */
  startDate?: string | null;
  deadline: string | null;
  assigneeId: string | null;
  isCompleted?: boolean;
  subtasks: Subtask[];
  comments: Comment[];
  attachments: Attachment[];
  tagIds?: string[];
  order: number;
  projectId?: string | null;
  /** Етап проєкту, до якого належить задача (див. Phase) */
  phaseId?: string | null;
  estimatedMinutes?: number;
  storyPoints?: number;
  /**
   * Обкладинка — одне з вкладень-картинок. Поля немає — беремо найсвіже фото,
   * null — обкладинку прибрали руками (див. lib/cardCover).
   */
  coverAttachmentId?: string | null;
  /**
   * Коли картку востаннє змінювали — будь-яка правка, перенос, дата чи
   * підзадача. За цим полем видно проєкти, до яких давно ніхто не торкався
   * (див. lib/projectIdle).
   */
  updatedAt?: string;
}

export interface List {
  id: string;
  title: string;
  order: number;
  boardId?: string;
  excludeFromAI?: boolean;
}

export interface ContentPlanItem {
  id: string;
  focus: string;
  channel: string;
  channels?: string[];
  description: string;
  assigneeId: string | null;
  status: string;
  tagIds?: string[];
  publishDate: string | null;
  engagement: string;
}

export interface ContentPlanColumn {
  id: string;
  title: string;
  visible: boolean;
}

export interface ContentPlanChannel {
  name: string;
  color: string;
}

export interface EventItem {
  id: string;
  title: string;
  description: string;
  startDate: string;
  endDate: string;
  assigneeIds: string[];
  websiteUrl: string;
  location?: string;
  boothInfo?: string;
  goals?: string;
  logisticsNotes?: string;
  detailedNotes?: string;
}

export interface BoardItem {
  id: string;
  title: string;
}

export type ProjectStatus = 'planning' | 'active' | 'on-hold' | 'completed';

/** Посилання на важливий документ проєкту (бриф, бренд-бук, контракт…) */
export interface ProjectInfoFile {
  id: string;
  name: string;
  url: string;
  /** 'file' — завантажено в наше сховище, 'link' — зовнішнє посилання. У старих записів поля немає. */
  kind?: 'file' | 'link';
}

export interface Project {
  id: string;
  title: string;
  description?: string;
  /** Мета проєкту — короткий рядок «навіщо це робимо» */
  goal?: string;
  /** Інфо-файли — посилання на важливі документи проєкту */
  infoFiles?: ProjectInfoFile[];
  color: string;
  /** 'completed' означає ще й «в архіві» — див. lib/projectArchive */
  status: ProjectStatus;
  /** Коли проєкт перейшов в архів. У завершених до появи архіву дати немає */
  archivedAt?: string | null;
  /** Хто веде проєкт — показується на картці проєкту й має доступ */
  managerIds: string[];
  /** Чий це проєкт: за замовчуванням той, хто створив */
  ownerId?: string | null;
  /** Коли востаннє казали, що проєкт стоїть — щоб не нагадувати щодня */
  lastIdleNotifiedAt?: string | null;
  /**
   * Кому відкрито доступ поіменно. Порожній список означає відкритий
   * проєкт — правило описане в lib/projectAccess.
   */
  memberIds?: string[];
  deadline?: string | null;
  createdAt: string;
  groupName?: string | null;
  processId?: string | null;
  currentProcessNodeId?: string | null;
  activeProcessNodeIds?: string[];
  processEntryDates?: Record<string, string>;
  completedRequirements?: Record<string, boolean>;
  /** Власний порядок колонок-етапів у цьому проєкті (id колонок). Порожньо — шаблонний порядок дошки. */
  listOrder?: string[];
  /** Колонки, прибрані з цього проєкту. На дошку й інші проєкти це не впливає. */
  hiddenListIds?: string[];
  /** Власні назви колонок у цьому проєкті: id колонки → назва. */
  listTitles?: Record<string, string>;
}

export interface ProcessRequirement {
  id: string;
  label: string;
  department?: string;
  type: 'checkbox';
}

export interface ProcessNodeData extends Record<string, unknown> {
  label: string;
  timeLimitDays?: number;
  requirements: ProcessRequirement[];
}

export interface ProcessNode {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: ProcessNodeData;
}

export interface ProcessEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
}

export interface Process {
  id: string;
  title: string;
  nodes: ProcessNode[];
  edges: ProcessEdge[];
  createdAt: string;
}

/** Документ, прикріплений до посади: регламент або посадова інструкція */
export interface OrgDoc {
  id: string;
  name: string;
  url: string;
  /** 'file' — завантажено в наше сховище, 'link' — зовнішнє посилання */
  kind: 'file' | 'link';
}

/**
 * Посада в структурі відділу. Дерево тримається на parentId: посада без
 * батька — корінь окремої гілки, тому гілок може бути кілька.
 */
export interface OrgPosition {
  id: string;
  title: string;
  /** Над ким у підпорядкуванні; null — вершина гілки */
  parentId: string | null;
  /** Хто зараз на посаді; null — вакансія */
  userId: string | null;
  /** Колір гілки; у підлеглих без власного успадковується від найближчого предка */
  color?: string;
  /** Порядок серед посад одного рівня */
  order: number;
  regulations: OrgDoc[];
  instructions: OrgDoc[];
  createdAt: string;
}

export interface Expense {
  id: string;
  title: string;
  amount: number;
  currency: 'UAH' | 'USD' | 'EUR';
  category: string;
  source?: string;     // джерело витрати (Meta Ads, Google Ads тощо)
  date: string;        // YYYY-MM-DD
  createdBy: string;   // userId
  note?: string;
  createdAt: string;
}

export interface AppState {
  users: User[];
  userGroups?: UserGroup[];
  metrics?: Metric[];
  boards?: BoardItem[];
  lists: List[];
  cards: Card[];
  tags: Tag[];
  contentPlans: ContentPlanItem[];
  contentPlanChannels?: (string | ContentPlanChannel)[];
  contentPlanStatuses?: string[];
  contentPlanColumns?: ContentPlanColumn[];
  events?: EventItem[];
  projects?: Project[];
  phases?: Phase[];
  processes?: Process[];
  orgPositions?: OrgPosition[];
  aiReportSchedule?: string;
  /** Щоденний ШІ-звіт у Telegram. Лише true вмикає його; за замовчуванням вимкнено. */
  aiReportEnabled?: boolean;
  announcements?: ScheduledAnnouncement[];
  taskAutomations?: TaskAutomation[];
  personalNotifications?: PersonalNotificationSettings;
  notifications?: NotificationItem[];
  expenses?: Expense[];
  expenseCategories?: string[];
  expenseSources?: string[];
  /**
   * Курси валют для зведення витрат до гривні (скільки грн за 1 одиницю).
   * Потрібні CAC на головній: без них витрата в $100 і в 100 ₴ важили б однаково.
   */
  currencyRates?: { USD: number; EUR: number };
  lastModified?: string;
  keepincrm?: KeepInCRMSnapshot;
  payrolls?: PayrollDocument[];
  payrollSettings?: PayrollSettings;
  /**
   * Пороги сегментації клієнтів у розширеній аналітиці.
   *
   * Живуть у спільному стані, а не в localStorage: якщо кожен матиме свої
   * пороги, на спільній зустрічі «у нас 40 чемпіонів» і «у нас 12» будуть
   * однаково правдиві, і розмову про стратегію доведеться починати з того,
   * чиї числа правильні.
   */
  rfmThresholds?: RfmThresholds;
}

// ── Payroll Integration Types ───────────────────────────────────────────────

import type { PayrollTemplate, PayrollAssignment } from './lib/payrollEngine';

export type {
  PayrollTemplate,
  PayrollAssignment,
  PayrollModule,
  PayrollModuleKind,
  PayrollModuleRole,
  PayrollSection,
  PayrollTier,
} from './lib/payrollEngine';

export type PayrollFieldType = 'fixed' | 'multiplier' | 'percentage';

export interface CustomPayrollField {
  id: string;
  label: string;
  type?: PayrollFieldType; // 'fixed' is default for backwards compatibility
  
  // For 'multiplier' type
  multiplierRate?: number;
  multiplierUnit?: string;
  
  // For 'percentage' type
  percentRate?: number;
}

export interface PayrollUserProfile {
  customBonuses: CustomPayrollField[];
  customDeductions: CustomPayrollField[];
}

export interface PayrollSettings {
  labels: {
    baseSalary: string;
    workingDaysInMonth: string;
    salaryPerDay: string;
    salaryPerHour: string;
    workedDays: string;
    paidVacationDays: string;
    overtimeHours: string;
    businessTripDays: string;
    teamBonus: string;
    additionalActivity: string;
    sum: string;
    tax: string;
    amountReceived: string;
    companyDebts: string;
    balance: string;
  };
  customBonuses: CustomPayrollField[];
  customDeductions: CustomPayrollField[];
  /** Per-user overrides for custom bonuses/deductions */
  userProfiles?: Record<string, PayrollUserProfile>;

  /**
   * Модульна система: шаблони посад. Кожна посада описує свої КПІ набором
   * модулів, тому додати нову не означає правити код.
   */
  templates?: PayrollTemplate[];
  /** userId → шаблон посади плюс індивідуальні правки поверх нього */
  assignments?: Record<string, PayrollAssignment>;
}

export interface PayrollDocument {
  id: string;
  userId: string;
  period: string; // YYYY-MM

  /** Шаблон, за яким створено документ */
  templateId?: string;
  /**
   * Знімок шаблону на момент створення документа.
   *
   * Зарплатний документ — це фінансовий факт: якщо в жовтні ставка за лід
   * була 150 ₴, зміна шаблону в грудні не має переписувати жовтневу виплату.
   * Тому документ рахується за власним знімком, а не за поточним шаблоном.
   */
  templateSnapshot?: PayrollTemplate;
  /** Введені числа за ключем модуля */
  values?: Record<string, number>;

  // ── Спадщина: документи, створені до модульної системи ─────────────────────
  // Читаються через payrollTemplates.legacyDocumentView() і лишаються
  // валідними; нові документи цих полів не заповнюють.
  baseSalary?: number;
  workingDaysInMonth?: number;
  workedDays?: number;
  paidVacationDays?: number;
  overtimeHours?: number;
  businessTripDays?: number;
  teamBonusPercent?: number;
  additionalActivity?: number;
  customBonusesValues?: Record<string, number>;
  taxPercent?: number;
  amountReceived?: number;
  companyDebts?: number;
  customDeductionsValues?: Record<string, number>;

  createdAt: string;
}


// ── KeepInCRM Integration Types ───────────────────────────────────────────────

export interface KeepInCRMSourceStat {
  source: string;   // назва джерела
  count: number;    // кількість за день
}

export interface KeepInCRMAgreementStat {
  source: string;
  count: number;
  totalSum: number;
}

export interface KeepInCRMSnapshot {
  /** Дата, за яку знято зріз (ISO-рядок, тільки дата: 2026-07-20) */
  date: string;
  /** Записи когорти, що досі лишаються лідами, по джерелах */
  leadsToday: KeepInCRMSourceStat[];
  /** Записи когорти, що вже стали клієнтами, по джерелах */
  clientsToday: KeepInCRMSourceStat[];
  /**
   * Скільки всього записів залучено цього дня (ліди + клієнти) — знаменник конверсії.
   * Відсутнє у знімках, знятих до переходу на когортну модель.
   */
  totalAcquiredToday?: number;
  /** Скільки із залучених цього дня досі лишаються лідами */
  totalLeadsToday: number;
  /** Скільки із залучених цього дня вже стали клієнтами */
  totalClientsToday: number;
  /**
   * Когортна конверсія: totalClientsToday / totalAcquiredToday (0–100 %).
   * «Яка частка залучених у цей день стала клієнтами» — станом на lastSyncedAt.
   */
  conversionRateToday: number;
  /** Угоди за поточний день по джерелах */
  agreementsToday?: KeepInCRMAgreementStat[];
  /** Загальна кількість угод за день */
  totalAgreementsToday?: number;
  /** Загальна сума угод за день */
  totalAgreementsSumToday?: number;
  /** Час останньої синхронізації */
  lastSyncedAt: string;
  /** Помилка останньої синхронізації (якщо є) */
  lastSyncError?: string;
}

/** Агреговані показники за довільний період */
export interface KeepInCRMPeriodAggregated {
  totalAcquired: number;                   // усі залучені за період (ліди + клієнти)
  totalLeads: number;                      // з них досі лишаються лідами
  totalClients: number;                    // з них стали клієнтами
  avgConversionRate: number;               // когортна конверсія: totalClients / totalAcquired
  totalAgreements?: number;
  totalAgreementsSum?: number;
  acquiredBySource: KeepInCRMSourceStat[]; // усі залучені по джерелу за період
  leadsBySource: KeepInCRMSourceStat[];    // з них досі ліди
  clientsBySource: KeepInCRMSourceStat[];  // з них конвертувались
  agreementsBySource?: KeepInCRMAgreementStat[];
}

/** Порівняння поточного і попереднього еквівалентного периоду */
export interface KeepInCRMComparison {
  totalAcquired: number;
  totalLeads: number;
  totalClients: number;
  avgConversionRate: number;
  /**
   * % зміни відносно попереднього періоду (позитивне = ріст).
   * null, коли база нульова — відсоток від нуля не визначений.
   */
  acquiredChange: number | null;
  leadsChange: number | null;
  clientsChange: number | null;
  conversionChange: number | null;
  agreementsChange?: number | null;
  agreementsSumChange?: number | null;
}

/** Відповідь /api/keepincrm/history */
export interface KeepInCRMHistoryResponse {
  entries: KeepInCRMSnapshot[];            // знімки по дням
  period: { from: string; to: string };   // YYYY-MM-DD
  aggregated: KeepInCRMPeriodAggregated;
  comparison: KeepInCRMComparison | null; // null якщо порівняння не запитувалось
}
// ── KeepInCRM Contact Activity ────────────────────────────────────────────────
//
// Частота контакту: скільки дотиків зробили сейли й наскільки свіжий останній
// дотик до кожного клієнта. Дзвінки приходять вебхуком тригера KeepInCRM,
// завдання-контакти — синхронізацією /tasks; у показниках вони вже злиті.
//
// Форми беремо з бібліотеки, де їх і рахують: два оголошення однієї відповіді
// рано чи пізно розійшлися б, і розійшлися б тихо.

export type {
  ContactActivityUser,
  ContactActivityClient,
  ContactActivityDay,
  ContactActivityTotals,
} from './lib/contactActivity';

import type {
  ContactActivityUser, ContactActivityClient, ContactActivityDay, ContactActivityTotals,
} from './lib/contactActivity';

/** Відповідь /api/keepincrm/activity */
export interface ContactActivityResponse {
  period: { from: string; to: string };
  totals: ContactActivityTotals;
  byUser: ContactActivityUser[];
  byClient: ContactActivityClient[];
  daily: ContactActivityDay[];
  /** Попередній рівний період — null, якщо порівняння не запитували */
  comparison: {
    period: { from: string; to: string };
    totals: ContactActivityTotals;
    contactsChange: number | null;
    callsChange: number | null;
    successRateChange: number | null;
    perRepPerDayChange: number | null;
    touchesPerClientChange: number | null;
  } | null;
  /** Період віддав більше подій, ніж ліміт запиту — числа неповні */
  truncated: boolean;
  /**
   * Чи заданий KEEPINCRM_WEBHOOK_SECRET. Без нього дзвінків не буде взагалі —
   * і це інша розмова, ніж «дзвінків за період не було».
   */
  webhookConfigured: boolean;
}
