/**
 * 渲染进程与主进程共享的领域类型 / IPC 契约。
 * 新增功能时优先在这里扩展数据模型，避免主进程和界面各写一套。
 */

import type { StudentLedger } from './wut'

export const APP_SCHEMA_VERSION = 1

export const TRACK_KEYS = ['baoyan', 'kaoyan', 'jiuye', 'kaogong', 'kaobian'] as const
export type TrackKey = (typeof TRACK_KEYS)[number]

export type TaskPriority = 'high' | 'medium' | 'low'

export interface Profile {
  name: string
  school: string
  major: string
  grade: string
  targetYear: string
}

export interface Task {
  id: string
  title: string
  track: TrackKey
  dueDate: string
  startTime?: string
  endTime?: string
  priority: TaskPriority
  done: boolean
  completedAt?: string
  createdAt: string
}

export interface Milestone {
  id: string
  track: TrackKey
  title: string
  date: string
  note?: string
  done: boolean
}

export interface ClassSession {
  id: string
  courseName: string
  teacher?: string
  location?: string
  dayOfWeek: number
  startTime: string
  endTime: string
  startDate: string
  endDate: string
  dates?: string[]
  source: 'chaoxing' | 'manual'
}

export interface ChaoxingCurriculum {
  firstWeekDate?: number | string
  firstWeekDateReal?: number | string
  lessonTimeConfigArray?: string[]
  maxWeek?: number | string
  schoolYear?: string
  semester?: string
}

export interface ChaoxingLesson {
  lessonId?: string | number
  name?: string
  displayCourseName?: string
  location?: string
  onlineLocation?: string
  teacherName?: string
  beginNumber?: number | string
  length?: number | string
  dayOfWeek?: number | string
  weeks?: string
}

export interface ChaoxingSchedule {
  curriculum: ChaoxingCurriculum
  lessons: ChaoxingLesson[]
}

export interface ChaoxingSyncResult {
  ok: boolean
  schedule?: ChaoxingSchedule
  loggedIn?: boolean
  error?: string
}

export type InboxCategory =
  | 'school'
  | 'assessment'
  | 'academic'
  | 'competition'
  | 'award'
  | 'career'
  | 'cet'
  | 'qq'
  | 'manual'

export type InboxSource =
  | 'target-school'
  | 'wut-kb'
  | 'wut-jwc'
  | 'wut-student-affairs'
  | 'wut-innovation'
  | 'cet-official'
  | 'qq-group'
  | 'manual'

export interface InboxMessage {
  id: string
  title: string
  body: string
  category: InboxCategory
  source: InboxSource
  sourceLabel?: string
  url?: string
  publishedAt?: string
  deadline?: string
  deadlineSource?: 'auto' | 'manual'
  linkedTaskId?: string
  agentRunId?: string
  agentSummary?: string
  agentNeedsPlan?: boolean
  agentReviewedAt?: string
  agentError?: string
  agentAutoAppliedCount?: number
  receivedAt: string
  read: boolean
}

export interface InboxRefreshResponse {
  messages: InboxMessage[]
  errors: string[]
  fetchedAt: string
}

export interface AgentPreference {
  id: string
  text: string
  createdAt: string
}

export interface DataReviewItem {
  id: string
  kind: 'year-gap' | 'notice-update' | 'source-failure' | 'review-due'
  title: string
  detail: string
  url?: string
  createdAt: string
}

export type AgentAutomationKey =
  | 'inboxTriage'
  | 'dailyCheck'
  | 'weeklyReview'
  | 'deadlineScan'
  | 'scheduleReplan'
  | 'dataSteward'

export interface AgentAutomationSettings {
  inboxTriage: boolean
  dailyCheck: boolean
  weeklyReview: boolean
  deadlineScan: boolean
  scheduleReplan: boolean
  dataSteward: boolean
  autoApplyTasks: boolean
  autoApplyMilestones: boolean
  dailyRunLimit: number
  lastRuns?: Partial<Record<AgentAutomationKey, string>>
  runTimestamps?: string[]
  failureCounts?: Partial<Record<AgentAutomationKey, number>>
  nextAttemptAt?: Partial<Record<AgentAutomationKey, string>>
  scheduleSignature?: string
  initializedAt?: string
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  createdAt: string
  track?: TrackKey | 'general'
  demo?: boolean
}

export interface AppState {
  schemaVersion: number
  profile: Profile
  tasks: Task[]
  milestones: Milestone[]
  schedule?: ClassSession[]
  inbox?: InboxMessage[]
  agentAutomation?: AgentAutomationSettings
  agentPreferences?: AgentPreference[]
  dataReviewItems?: DataReviewItem[]
  chat: ChatMessage[]
  createdAt: string
  updatedAt: string
}

export type AiProvider = 'deepseek' | 'openai' | 'custom'

export interface AiConfigPublic {
  provider: AiProvider
  baseUrl: string
  model: string
  hasApiKey: boolean
  keyHint: string
  encryption: 'os' | 'none'
}

export interface SaveAiConfigInput {
  provider: AiProvider
  baseUrl: string
  model: string
  /** 留空表示保留原有密钥。 */
  apiKey?: string
  clearApiKey?: boolean
}

export interface AiTaskContext {
  title: string
  track: TrackKey
  dueDate: string
  priority: TaskPriority
}

export interface AiMilestoneContext {
  title: string
  track: TrackKey
  date: string
}

export interface AiContext {
  trackKey: TrackKey | 'general'
  trackName: string
  profile: Profile
  pendingTasks: AiTaskContext[]
  upcomingMilestones: AiMilestoneContext[]
  ledger?: StudentLedger
}

export type AiChatMode = 'default' | 'interview' | 'knowledge'

export interface AiChatPayload {
  requestId: string
  messages: Array<Pick<ChatMessage, 'role' | 'content'>>
  context: AiContext
  mode?: AiChatMode
}

export interface AiChatResponse {
  ok: boolean
  content?: string
  error?: string
  aborted?: boolean
  demo?: boolean
}

export type AiStreamEvent = {
  requestId: string
  type: 'delta'
  content: string
}

export interface AppInfo {
  name: string
  version: string
  platform: string
  electron: string
  node: string
}

export interface OperationResult {
  ok: boolean
  error?: string
}

export interface ExportResult extends OperationResult {
  canceled?: boolean
  path?: string
}

export interface ImportResult extends OperationResult {
  canceled?: boolean
  state?: AppState
}

export interface QituApi {
  app: {
    info: () => Promise<AppInfo>
    openExternal: (url: string) => Promise<OperationResult>
    notify: (title: string, body: string) => Promise<OperationResult>
    ocrImage: (base64: string, mime: string) => Promise<ImageOcrResult>
  }
  state: {
    load: (userId?: string | null) => Promise<AppState | null>
    save: (state: AppState, userId?: string | null) => Promise<OperationResult>
    export: (state: AppState) => Promise<ExportResult>
    import: () => Promise<ImportResult>
  }
  ai: {
    getConfig: () => Promise<AiConfigPublic>
    saveConfig: (input: SaveAiConfigInput) => Promise<AiConfigPublic>
    test: () => Promise<{ ok: boolean; message: string }>
    chat: (payload: AiChatPayload) => Promise<AiChatResponse>
    abort: (requestId: string) => Promise<void>
    onEvent: (listener: (event: AiStreamEvent) => void) => () => void
  }
  window: {
    minimize: () => Promise<void>
    toggleMaximize: () => Promise<boolean>
    close: () => Promise<void>
    isMaximized: () => Promise<boolean>
    onMaximized: (listener: (maximized: boolean) => void) => () => void
  }
  backend: {
    getBaseUrl: () => Promise<string>
  }
  chaoxing: {
    status: () => Promise<{ loggedIn: boolean }>
    sync: () => Promise<ChaoxingSyncResult>
    logout: () => Promise<OperationResult>
  }
}

export interface ImageOcrResult {
  ok: boolean
  text?: string
  error?: string
}
