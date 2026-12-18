import { app, BrowserWindow, dialog } from 'electron'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { TRACK_KEYS } from '../shared/types'
import type {
  AgentAutomationSettings,
  AppState,
  ChatMessage,
  ClassSession,
  ExportResult,
  ImportResult,
  InboxMessage,
  Milestone,
  OperationResult,
  Task,
} from '../shared/types'

function legacyDataFilePath(): string {
  return path.join(app.getPath('userData'), 'qitu-data.json')
}

function safeUserSegment(userId: string): string {
  return userId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80)
}

function dataFilePath(userId?: string | null): string {
  if (!userId) return legacyDataFilePath()
  return path.join(app.getPath('userData'), `qitu-data-${safeUserSegment(userId)}.json`)
}

function localDateStamp(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`
}

async function ensureDailyBackup(userId?: string | null): Promise<void> {
  const source = dataFilePath(userId)
  const backup = `${source}.${localDateStamp()}.bak`
  try {
    await fs.access(backup)
    return
  } catch {
    // 当天还没有备份，保存前复制一份。
  }
  try {
    await fs.copyFile(source, backup)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.warn('[state] daily backup failed', error)
    }
  }
}

async function writeJsonAtomically(filePath: string, value: unknown): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true })
  const tempPath = `${filePath}.${process.pid}.tmp`
  await fs.writeFile(tempPath, JSON.stringify(value, null, 2), 'utf8')
  try {
    await fs.rename(tempPath, filePath)
  } catch {
    await fs.rm(filePath, { force: true })
    await fs.rename(tempPath, filePath)
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const TRACK_SET = new Set<string>(TRACK_KEYS)
const PRIORITY_SET = new Set(['high', 'medium', 'low'])

function isDateKey(value: unknown): boolean {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function isTask(value: unknown): value is Task {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.track === 'string' &&
    TRACK_SET.has(value.track) &&
    isDateKey(value.dueDate) &&
    (value.startTime === undefined || isTimeKey(value.startTime)) &&
    (value.endTime === undefined || isTimeKey(value.endTime)) &&
    typeof value.priority === 'string' &&
    PRIORITY_SET.has(value.priority) &&
    typeof value.done === 'boolean' &&
    (value.completedAt === undefined || typeof value.completedAt === 'string') &&
    typeof value.createdAt === 'string'
  )
}

function isMilestone(value: unknown): value is Milestone {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.track === 'string' &&
    TRACK_SET.has(value.track) &&
    isDateKey(value.date) &&
    typeof value.done === 'boolean' &&
    (value.note === undefined || typeof value.note === 'string')
  )
}

function isChatMessage(value: unknown): value is ChatMessage {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    (value.role === 'user' || value.role === 'assistant') &&
    typeof value.content === 'string' &&
    typeof value.createdAt === 'string' &&
    (value.track === undefined ||
      value.track === 'general' ||
      (typeof value.track === 'string' && TRACK_SET.has(value.track))) &&
    (value.demo === undefined || typeof value.demo === 'boolean')
  )
}

function isTimeKey(value: unknown): value is string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
}

function isClassSession(value: unknown): value is ClassSession {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.courseName === 'string' &&
    (value.teacher === undefined || typeof value.teacher === 'string') &&
    (value.location === undefined || typeof value.location === 'string') &&
    typeof value.dayOfWeek === 'number' &&
    Number.isInteger(value.dayOfWeek) &&
    value.dayOfWeek >= 1 &&
    value.dayOfWeek <= 7 &&
    isTimeKey(value.startTime) &&
    isTimeKey(value.endTime) &&
    isDateKey(value.startDate) &&
    isDateKey(value.endDate) &&
    (value.dates === undefined ||
      (Array.isArray(value.dates) && value.dates.every((date) => isDateKey(date)))) &&
    (value.source === 'chaoxing' || value.source === 'manual')
  )
}

function isInboxMessage(value: unknown): value is InboxMessage {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.body === 'string' &&
    [
      'school',
      'assessment',
      'academic',
      'competition',
      'award',
      'career',
      'cet',
      'qq',
      'manual',
    ].includes(String(value.category)) &&
    [
      'target-school',
      'wut-kb',
      'wut-jwc',
      'wut-student-affairs',
      'wut-innovation',
      'cet-official',
      'qq-group',
      'manual',
    ].includes(String(value.source)) &&
    (value.sourceLabel === undefined || typeof value.sourceLabel === 'string') &&
    (value.url === undefined || typeof value.url === 'string') &&
    (value.publishedAt === undefined || typeof value.publishedAt === 'string') &&
    (value.deadline === undefined || isDateKey(value.deadline)) &&
    (value.deadlineSource === undefined ||
      value.deadlineSource === 'auto' ||
      value.deadlineSource === 'manual') &&
    (value.linkedTaskId === undefined || typeof value.linkedTaskId === 'string') &&
    (value.agentRunId === undefined || typeof value.agentRunId === 'string') &&
    (value.agentSummary === undefined || typeof value.agentSummary === 'string') &&
    (value.agentNeedsPlan === undefined || typeof value.agentNeedsPlan === 'boolean') &&
    (value.agentReviewedAt === undefined || typeof value.agentReviewedAt === 'string') &&
    (value.agentError === undefined || typeof value.agentError === 'string') &&
    (value.agentAutoAppliedCount === undefined || typeof value.agentAutoAppliedCount === 'number') &&
    typeof value.receivedAt === 'string' &&
    typeof value.read === 'boolean'
  )
}

function isAgentAutomation(value: unknown): value is AgentAutomationSettings {
  if (!isRecord(value)) return false
  if (
    typeof value.inboxTriage !== 'boolean' ||
    typeof value.dailyCheck !== 'boolean' ||
    typeof value.weeklyReview !== 'boolean' ||
    typeof value.deadlineScan !== 'boolean' ||
    typeof value.scheduleReplan !== 'boolean' ||
    (value.dataSteward !== undefined && typeof value.dataSteward !== 'boolean') ||
    (value.autoApplyTasks !== undefined && typeof value.autoApplyTasks !== 'boolean') ||
    (value.autoApplyMilestones !== undefined && typeof value.autoApplyMilestones !== 'boolean')
  ) {
    return false
  }
  if (
    typeof value.dailyRunLimit !== 'number' ||
    !Number.isInteger(value.dailyRunLimit) ||
    value.dailyRunLimit < 1 ||
    value.dailyRunLimit > 50
  ) {
    return false
  }
  if (value.lastRuns !== undefined) {
    if (!isRecord(value.lastRuns)) return false
    if (
      !Object.entries(value.lastRuns).every(
        ([key, entry]) =>
          ['inboxTriage', 'dailyCheck', 'weeklyReview', 'deadlineScan', 'scheduleReplan', 'dataSteward'].includes(key) &&
          (typeof entry === 'string' || entry === undefined),
      )
    ) {
      return false
    }
  }
  if (value.failureCounts !== undefined) {
    if (!isRecord(value.failureCounts)) return false
    if (
      !Object.entries(value.failureCounts).every(
        ([key, entry]) =>
          ['inboxTriage', 'dailyCheck', 'weeklyReview', 'deadlineScan', 'scheduleReplan', 'dataSteward'].includes(key) &&
          (entry === undefined ||
            (typeof entry === 'number' && Number.isInteger(entry) && entry >= 0 && entry <= 100)),
      )
    ) {
      return false
    }
  }
  if (value.nextAttemptAt !== undefined) {
    if (!isRecord(value.nextAttemptAt)) return false
    if (
      !Object.entries(value.nextAttemptAt).every(
        ([key, entry]) =>
          ['inboxTriage', 'dailyCheck', 'weeklyReview', 'deadlineScan', 'scheduleReplan', 'dataSteward'].includes(key) &&
          (typeof entry === 'string' || entry === undefined),
      )
    ) {
      return false
    }
  }
  if (
    value.runTimestamps !== undefined &&
    (!Array.isArray(value.runTimestamps) || !value.runTimestamps.every((item) => typeof item === 'string'))
  ) {
    return false
  }
  if (value.scheduleSignature !== undefined && typeof value.scheduleSignature !== 'string') return false
  if (value.initializedAt !== undefined && typeof value.initializedAt !== 'string') return false
  return true
}

export function isAppState(value: unknown): value is AppState {
  if (!isRecord(value)) return false
  if (value.schemaVersion !== 1) return false
  if (!isRecord(value.profile) || !Array.isArray(value.tasks) || !Array.isArray(value.milestones)) {
    return false
  }
  if (!Array.isArray(value.chat)) return false
  if (value.schedule !== undefined) {
    if (!Array.isArray(value.schedule) || !value.schedule.every(isClassSession)) return false
  }
  if (value.inbox !== undefined) {
    if (!Array.isArray(value.inbox) || !value.inbox.every(isInboxMessage)) return false
  }
  if (value.agentAutomation !== undefined && !isAgentAutomation(value.agentAutomation)) return false
  if (
    value.agentPreferences !== undefined &&
    (!Array.isArray(value.agentPreferences) ||
      !value.agentPreferences.every(
        (item) =>
          isRecord(item) &&
          typeof item.id === 'string' &&
          typeof item.text === 'string' &&
          typeof item.createdAt === 'string',
      ))
  ) {
    return false
  }
  if (
    value.dataReviewItems !== undefined &&
    (!Array.isArray(value.dataReviewItems) ||
      !value.dataReviewItems.every(
        (item) =>
          isRecord(item) &&
          typeof item.id === 'string' &&
          ['year-gap', 'notice-update', 'source-failure', 'review-due'].includes(String(item.kind)) &&
          typeof item.title === 'string' &&
          typeof item.detail === 'string' &&
          (item.url === undefined || typeof item.url === 'string') &&
          typeof item.createdAt === 'string',
      ))
  ) {
    return false
  }
  if (typeof value.createdAt !== 'string' || typeof value.updatedAt !== 'string') return false

  const profile = value.profile as Record<string, unknown>
  const profileFields = ['name', 'school', 'major', 'grade', 'targetYear']
  if (!profileFields.every((field) => typeof profile[field] === 'string')) return false

  return (
    value.tasks.every(isTask) &&
    value.milestones.every(isMilestone) &&
    value.chat.every(isChatMessage)
  )
}

export async function loadState(userId?: string | null): Promise<AppState | null> {
  try {
    const targetPath = dataFilePath(userId)
    let raw: string
    try {
      raw = await fs.readFile(targetPath, 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT' || !userId) throw error
      // 老版本只有一个全局数据文件；升级后归到当前登录账号，并把旧文件留作备份。
      const legacyPath = legacyDataFilePath()
      let legacyRaw: string
      try {
        legacyRaw = await fs.readFile(legacyPath, 'utf8')
      } catch (legacyError) {
        if ((legacyError as NodeJS.ErrnoException).code === 'ENOENT') return null
        throw legacyError
      }
      const legacyParsed: unknown = JSON.parse(legacyRaw)
      if (!isAppState(legacyParsed)) {
        throw new Error('LEGACY_STATE_INVALID')
      }
      await writeJsonAtomically(targetPath, legacyParsed)
      try {
        await fs.rename(legacyPath, `${legacyPath}.migrated-${Date.now()}.json`)
      } catch {
        // 迁移失败时保留旧文件，但账号专属文件已经写入。
      }
      return legacyParsed
    }
    const parsed: unknown = JSON.parse(raw)
    if (!isAppState(parsed)) {
      throw new Error(
        `本地数据文件无法识别（${targetPath}）。为避免覆盖，启途没有加载空白工作区。请先备份该文件，再从每日备份恢复或修复文件后重试。`,
      )
    }
    return parsed
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    console.error('[state] failed to load data file', error)
    if (error instanceof Error && error.message.startsWith('本地数据文件')) throw error
    throw new Error(
      '读取本地数据失败。原文件没有被改动；请确认文件可读、磁盘空间正常，或从 .bak 备份恢复后重试。',
    )
  }
}

export async function saveState(state: AppState, userId?: string | null): Promise<OperationResult> {
  if (!isAppState(state)) {
    return { ok: false, error: '本地数据格式不正确，未保存。' }
  }

  try {
    await ensureDailyBackup(userId)
    await writeJsonAtomically(dataFilePath(userId), state)
    return { ok: true }
  } catch (error) {
    console.error('[state] failed to save data file', error)
    return { ok: false, error: '写入本地数据失败，请检查磁盘权限。' }
  }
}

function stampForFileName(): string {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`
}

export async function exportState(
  state: AppState,
  parent: BrowserWindow | null,
): Promise<ExportResult> {
  if (!isAppState(state)) {
    return { ok: false, error: '当前数据不完整，无法导出。' }
  }

  const dialogOptions = {
    title: '导出启途数据',
    defaultPath: `启途数据-${stampForFileName()}.json`,
    filters: [{ name: 'JSON 数据', extensions: ['json'] }],
  }
  const result = parent
    ? await dialog.showSaveDialog(parent, dialogOptions)
    : await dialog.showSaveDialog(dialogOptions)

  if (result.canceled || !result.filePath) return { ok: false, canceled: true }

  try {
    await writeJsonAtomically(result.filePath, state)
    return { ok: true, path: result.filePath }
  } catch (error) {
    console.error('[state] export failed', error)
    return { ok: false, error: '导出失败，请更换保存位置后重试。' }
  }
}

export async function importState(
  parent: BrowserWindow | null,
): Promise<ImportResult> {
  const dialogOptions = {
    title: '导入启途数据',
    properties: ['openFile' as const],
    filters: [{ name: 'JSON 数据', extensions: ['json'] }],
  }
  const result = parent
    ? await dialog.showOpenDialog(parent, dialogOptions)
    : await dialog.showOpenDialog(dialogOptions)

  if (result.canceled || result.filePaths.length === 0) {
    return { ok: false, canceled: true }
  }

  try {
    const raw = await fs.readFile(result.filePaths[0], 'utf8')
    const parsed: unknown = JSON.parse(raw)
    if (!isAppState(parsed)) {
      return { ok: false, error: '这个文件不是有效的启途数据备份。' }
    }
    return { ok: true, state: parsed }
  } catch (error) {
    console.error('[state] import failed', error)
    return { ok: false, error: '读取失败，请确认文件是完整的 JSON 备份。' }
  }
}
