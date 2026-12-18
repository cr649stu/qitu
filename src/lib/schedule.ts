import ICAL from 'ical.js'
import type { ChaoxingSchedule, ClassSession } from '../../shared/types'
import { addDays, toDateKey } from './date'
import { makeId } from './id'

const MAX_OCCURRENCES_PER_EVENT = 500
const MAX_IMPORTED_SESSIONS = 160

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function timeKey(hour: number, minute: number): string {
  return `${pad(hour)}:${pad(minute)}`
}

interface LocalDateParts {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  isDate: boolean
}

function localDateParts(time: { toJSDate(): Date; isDate: boolean }): LocalDateParts {
  const local = time.toJSDate()
  return {
    year: local.getFullYear(),
    month: local.getMonth() + 1,
    day: local.getDate(),
    hour: local.getHours(),
    minute: local.getMinutes(),
    isDate: time.isDate,
  }
}

function dateKeyFromParts(time: LocalDateParts): string {
  return `${time.year}-${pad(time.month)}-${pad(time.day)}`
}

function weekdayFromDateKey(dateKey: string): number {
  const [year, month, day] = dateKey.split('-').map(Number)
  const dayOfWeek = new Date(year, month - 1, day).getDay()
  return dayOfWeek === 0 ? 7 : dayOfWeek
}

function stripHtml(value: string): string {
  return value
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

function extractTeacher(description: string): string {
  const clean = stripHtml(description)
  const match = clean.match(/(?:授课教师|任课教师|教师|老师)\s*[:：]\s*([^\n；;，,]+)/)
  return match?.[1]?.trim().slice(0, 60) ?? ''
}

function sessionGroupKey(
  courseName: string,
  dayOfWeek: number,
  startTime: string,
  endTime: string,
  teacher: string,
  location: string,
): string {
  return [courseName, dayOfWeek, startTime, endTime, teacher, location].join('|')
}

export function parseIcsToSchedule(ics: string, now = new Date()): ClassSession[] {
  const root = new ICAL.Component(ICAL.parse(ics))
  const vevents = root.getAllSubcomponents('vevent')
  if (vevents.length === 0) throw new Error('这个文件里没有课表事件。')

  const rangeStartDate = new Date(now.getFullYear(), now.getMonth() - 6, 1)
  const rangeEndDate = new Date(now.getFullYear(), now.getMonth() + 13, 0)
  const rangeStartKey = toDateKey(rangeStartDate)
  const rangeEndKey = toDateKey(rangeEndDate)
  const groups = new Map<
    string,
    {
      courseName: string
      teacher: string
      location: string
      dayOfWeek: number
      startTime: string
      endTime: string
      dates: Set<string>
    }
  >()

  const addOccurrence = (
    courseName: string,
    teacher: string,
    location: string,
    start: LocalDateParts,
    end: LocalDateParts | null,
  ) => {
    if (start.isDate) return
    const dateKey = dateKeyFromParts(start)
    if (dateKey < rangeStartKey || dateKey > rangeEndKey) return
    const dayOfWeek = weekdayFromDateKey(dateKey)
    const startTime = timeKey(start.hour, start.minute)
    const endTime = end
      ? timeKey(end.hour, end.minute)
      : timeKey(Math.min(23, start.hour + 1), start.minute)
    const key = sessionGroupKey(courseName, dayOfWeek, startTime, endTime, teacher, location)
    const group = groups.get(key) ?? {
      courseName,
      teacher,
      location,
      dayOfWeek,
      startTime,
      endTime,
      dates: new Set<string>(),
    }
    group.dates.add(dateKey)
    groups.set(key, group)
  }

  for (const vevent of vevents) {
    const event = new ICAL.Event(vevent)
    if (event.isRecurrenceException()) continue
    const courseName = (event.summary || '未命名课程').trim().slice(0, 120)
    const teacher = extractTeacher(event.description || '')
    const location = (event.location || '').trim().slice(0, 120)

    if (event.isRecurring()) {
      const iterator = event.iterator()
      let occurrence = iterator.next()
      let count = 0
      while (occurrence && count < MAX_OCCURRENCES_PER_EVENT) {
        count += 1
        const details = event.getOccurrenceDetails(occurrence)
        const start = localDateParts(details.startDate)
        const end = localDateParts(details.endDate)
        const dateKey = dateKeyFromParts(start)
        if (dateKey > rangeEndKey) break
        addOccurrence(courseName, teacher, location, start, end)
        occurrence = iterator.next()
      }
    } else {
      addOccurrence(
        courseName,
        teacher,
        location,
        localDateParts(event.startDate),
        localDateParts(event.endDate),
      )
    }
  }

  const sessions: ClassSession[] = [...groups.values()]
    .map((group) => {
      const dates = [...group.dates].sort()
      return {
        id: makeId('class'),
        courseName: group.courseName,
        teacher: group.teacher || undefined,
        location: group.location || undefined,
        dayOfWeek: group.dayOfWeek,
        startTime: group.startTime,
        endTime: group.endTime,
        startDate: dates[0],
        endDate: dates[dates.length - 1],
        dates,
        source: 'chaoxing' as const,
      }
    })
    .sort(
      (a, b) =>
        a.dayOfWeek - b.dayOfWeek ||
        a.startTime.localeCompare(b.startTime) ||
        a.courseName.localeCompare(b.courseName, 'zh-CN'),
    )

  if (sessions.length === 0) throw new Error('课表里没有可导入的上课时间。')
  if (sessions.length > MAX_IMPORTED_SESSIONS) {
    throw new Error(`课表包含 ${sessions.length} 个时段，超过一次导入上限；请先确认导入的 ICS 是否包含过多日程。`)
  }
  return sessions
}

export function sessionsOnDate(sessions: ClassSession[], dateKey: string): ClassSession[] {
  return sessions
    .filter((session) => {
      if (session.dates) return session.dates.includes(dateKey)
      return (
        dateKey >= session.startDate &&
        dateKey <= session.endDate &&
        weekdayFromDateKey(dateKey) === session.dayOfWeek
      )
    })
    .sort((a, b) => a.startTime.localeCompare(b.startTime) || a.courseName.localeCompare(b.courseName, 'zh-CN'))
}

export function startOfWeek(date = new Date()): Date {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const offset = (result.getDay() + 6) % 7
  result.setDate(result.getDate() - offset)
  return result
}

export function weekDateKeys(weekStart: Date): string[] {
  return Array.from({ length: 7 }, (_, index) => addDays(index, weekStart))
}

function expandWeeks(value: string | undefined): number[] {
  const weeks: number[] = []
  for (const part of String(value ?? '').split(',')) {
    const token = part.trim()
    if (!token) continue
    if (token.includes('-')) {
      const [start, end] = token.split('-').map(Number)
      if (Number.isInteger(start) && Number.isInteger(end) && start <= end) {
        for (let week = start; week <= end && week - start < 40; week += 1) weeks.push(week)
      }
    } else {
      const week = Number(token)
      if (Number.isInteger(week)) weeks.push(week)
    }
  }
  return [...new Set(weeks)].sort((a, b) => a - b)
}

function dateKeyFromUtcDate(date: Date): string {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}

export function chaoxingScheduleToSessions(schedule: ChaoxingSchedule): ClassSession[] {
  const curriculum = schedule.curriculum ?? {}
  const firstWeekRaw = curriculum.firstWeekDate ?? curriculum.firstWeekDateReal
  const firstWeekMs = Number(firstWeekRaw)
  if (!Number.isFinite(firstWeekMs) || firstWeekMs <= 0) {
    throw new Error('学习通课表缺少学期起始日期，暂时无法转换。')
  }
  const firstWeekBeijing = new Date(firstWeekMs + 8 * 60 * 60 * 1000)
  const firstYear = firstWeekBeijing.getUTCFullYear()
  const firstMonth = firstWeekBeijing.getUTCMonth() + 1
  const firstDay = firstWeekBeijing.getUTCDate()

  const sectionTimes = (curriculum.lessonTimeConfigArray ?? [])
    .map((item) => {
      const match = String(item).match(/^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})/)
      if (!match) return null
      return {
        start: `${pad(Number(match[1]))}:${match[2]}`,
        end: `${pad(Number(match[3]))}:${match[4]}`,
      }
    })
    .filter((item): item is { start: string; end: string } => Boolean(item))
  if (sectionTimes.length === 0) {
    throw new Error('学习通课表缺少节次时间表，暂时无法转换。')
  }

  const groups = new Map<
    string,
    {
      courseName: string
      teacher: string
      location: string
      dayOfWeek: number
      startTime: string
      endTime: string
      dates: Set<string>
    }
  >()

  for (const lesson of schedule.lessons ?? []) {
    const courseName = String(lesson.name ?? lesson.displayCourseName ?? '课程').trim().slice(0, 120)
    const teacher = String(lesson.teacherName ?? '').trim().slice(0, 60)
    const location = String(lesson.location ?? lesson.onlineLocation ?? '').trim().slice(0, 120)
    const dayOfWeek = Number(lesson.dayOfWeek)
    const beginNumber = Number(lesson.beginNumber)
    const length = Number(lesson.length)
    if (!courseName || !Number.isInteger(dayOfWeek) || dayOfWeek < 1 || dayOfWeek > 7) continue
    if (!Number.isInteger(beginNumber) || beginNumber < 1 || beginNumber > sectionTimes.length) continue
    const safeLength = Number.isInteger(length) && length > 0 ? length : 1
    const startTime = sectionTimes[beginNumber - 1].start
    const endTime = sectionTimes[Math.min(beginNumber + safeLength - 2, sectionTimes.length - 1)].end
    for (const week of expandWeeks(lesson.weeks)) {
      const date = new Date(Date.UTC(firstYear, firstMonth - 1, firstDay + (week - 1) * 7 + dayOfWeek - 1))
      const dateKey = dateKeyFromUtcDate(date)
      const key = sessionGroupKey(courseName, dayOfWeek, startTime, endTime, teacher, location)
      const group = groups.get(key) ?? {
        courseName,
        teacher,
        location,
        dayOfWeek,
        startTime,
        endTime,
        dates: new Set<string>(),
      }
      group.dates.add(dateKey)
      groups.set(key, group)
    }
  }

  const sessions: ClassSession[] = [...groups.values()]
    .map((group) => {
      const dates = [...group.dates].sort()
      return {
        id: makeId('class'),
        courseName: group.courseName,
        teacher: group.teacher || undefined,
        location: group.location || undefined,
        dayOfWeek: group.dayOfWeek,
        startTime: group.startTime,
        endTime: group.endTime,
        startDate: dates[0],
        endDate: dates[dates.length - 1],
        dates,
        source: 'chaoxing' as const,
      }
    })
    .sort(
      (a, b) =>
        a.dayOfWeek - b.dayOfWeek ||
        a.startTime.localeCompare(b.startTime) ||
        a.courseName.localeCompare(b.courseName, 'zh-CN'),
    )

  if (sessions.length === 0) throw new Error('学习通没有返回本学期可用的上课时间。')
  if (sessions.length > MAX_IMPORTED_SESSIONS) {
    throw new Error(`学习通课表包含 ${sessions.length} 个时段，超过导入上限。`)
  }
  return sessions
}
