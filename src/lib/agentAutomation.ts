import type { AgentAutomationKey, AgentAutomationSettings, ClassSession } from '../../shared/types'
import { toDateKey } from './date'

export const DEFAULT_AGENT_AUTOMATION: AgentAutomationSettings = {
  inboxTriage: true,
  dailyCheck: true,
  weeklyReview: true,
  deadlineScan: true,
  scheduleReplan: true,
  dataSteward: true,
  autoApplyTasks: false,
  autoApplyMilestones: false,
  dailyRunLimit: 6,
  lastRuns: {},
  runTimestamps: [],
  failureCounts: {},
  nextAttemptAt: {},
}

export function normalizeAgentAutomation(
  value?: Partial<AgentAutomationSettings>,
): AgentAutomationSettings {
  return {
    ...DEFAULT_AGENT_AUTOMATION,
    ...value,
    lastRuns: { ...(value?.lastRuns ?? {}) },
    runTimestamps: [...(value?.runTimestamps ?? [])],
    failureCounts: { ...(value?.failureCounts ?? {}) },
    nextAttemptAt: { ...(value?.nextAttemptAt ?? {}) },
  }
}

export function scheduleSignature(sessions: ClassSession[]): string {
  return JSON.stringify(
    sessions
      .map((session) => ({
        id: session.id,
        courseName: session.courseName,
        teacher: session.teacher ?? '',
        location: session.location ?? '',
        dayOfWeek: session.dayOfWeek,
        startTime: session.startTime,
        endTime: session.endTime,
        startDate: session.startDate,
        endDate: session.endDate,
        dates: session.dates ?? [],
        source: session.source,
      }))
      .sort((a, b) => `${a.id}-${a.startDate}-${a.startTime}`.localeCompare(`${b.id}-${b.startDate}-${b.startTime}`)),
  )
}

export function createInitialAutomation(
  sessions: ClassSession[],
  now = new Date(),
): AgentAutomationSettings {
  const stamp = now.toISOString()
  const lastRuns: Partial<Record<AgentAutomationKey, string>> = {}
  for (const key of [
    'inboxTriage',
    'dailyCheck',
    'weeklyReview',
    'deadlineScan',
    'scheduleReplan',
    'dataSteward',
  ] as AgentAutomationKey[]) {
    lastRuns[key] = stamp
  }
  return {
    ...DEFAULT_AGENT_AUTOMATION,
    lastRuns,
    initializedAt: stamp,
    scheduleSignature: scheduleSignature(sessions),
  }
}

export function automatedRunsToday(
  settings: AgentAutomationSettings,
  now = new Date(),
): number {
  const today = toDateKey(now)
  return (settings.runTimestamps ?? []).filter((timestamp) => {
    const date = new Date(timestamp)
    return !Number.isNaN(date.getTime()) && toDateKey(date) === today
  }).length
}

export function hasAutomationCapacity(
  settings: AgentAutomationSettings,
  now = new Date(),
): boolean {
  return automatedRunsToday(settings, now) < settings.dailyRunLimit
}

export function isDailyCheckDue(
  settings: AgentAutomationSettings,
  now = new Date(),
): boolean {
  if (!settings.dailyCheck) return false
  if (now.getHours() < 18) return false
  const last = settings.lastRuns?.dailyCheck
  if (!last) return true
  const lastDate = new Date(last)
  if (Number.isNaN(lastDate.getTime())) return true
  return toDateKey(lastDate) !== toDateKey(now)
}

function mostRecentWeeklySlot(now: Date): Date {
  const slot = new Date(now)
  slot.setHours(18, 0, 0, 0)
  const day = slot.getDay()
  let daysSinceSunday = day
  if (day === 0 && now.getTime() < slot.getTime()) daysSinceSunday = 7
  slot.setDate(slot.getDate() - daysSinceSunday)
  return slot
}

export function isWeeklyReviewDue(
  settings: AgentAutomationSettings,
  now = new Date(),
): boolean {
  if (!settings.weeklyReview) return false
  const slot = mostRecentWeeklySlot(now)
  const last = settings.lastRuns?.weeklyReview
  if (!last) return now.getTime() >= slot.getTime()
  const lastDate = new Date(last)
  if (Number.isNaN(lastDate.getTime())) return true
  return lastDate.getTime() < slot.getTime()
}

export function isDataStewardDue(
  settings: AgentAutomationSettings,
  now = new Date(),
): boolean {
  if (!settings.dataSteward) return false
  const slot = mostRecentWeeklySlot(now)
  const last = settings.lastRuns?.dataSteward
  if (!last) return now.getTime() >= slot.getTime()
  const lastDate = new Date(last)
  if (Number.isNaN(lastDate.getTime())) return true
  return lastDate.getTime() < slot.getTime()
}

export function isRoutineBackoffActive(
  settings: AgentAutomationSettings,
  key: AgentAutomationKey,
  now = new Date(),
): boolean {
  const next = settings.nextAttemptAt?.[key]
  if (!next) return false
  const time = new Date(next)
  return !Number.isNaN(time.getTime()) && time.getTime() > now.getTime()
}

export function recordAutomationSuccess(
  settings: AgentAutomationSettings,
  key: AgentAutomationKey,
  now = new Date(),
): AgentAutomationSettings {
  const stamp = now.toISOString()
  const failureCounts = { ...(settings.failureCounts ?? {}) }
  const nextAttemptAt = { ...(settings.nextAttemptAt ?? {}) }
  delete failureCounts[key]
  delete nextAttemptAt[key]
  return {
    ...settings,
    lastRuns: { ...(settings.lastRuns ?? {}), [key]: stamp },
    runTimestamps: [...(settings.runTimestamps ?? []), stamp].slice(-100),
    failureCounts,
    nextAttemptAt,
  }
}

export function recordAutomationFailure(
  settings: AgentAutomationSettings,
  key: AgentAutomationKey,
  now = new Date(),
): AgentAutomationSettings {
  const failures = (settings.failureCounts?.[key] ?? 0) + 1
  const delayMs = Math.min(6 * 60 * 60 * 1000, 60_000 * 2 ** Math.min(failures - 1, 8))
  return {
    ...settings,
    failureCounts: { ...(settings.failureCounts ?? {}), [key]: failures },
    nextAttemptAt: {
      ...(settings.nextAttemptAt ?? {}),
      [key]: new Date(now.getTime() + delayMs).toISOString(),
    },
  }
}
