/** 所有日期都以本地时区的 YYYY-MM-DD 保存，避免跨时区后倒计时跳变。 */

const DAY_MS = 86_400_000

export function toDateKey(date: Date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function parseDateKey(key: string): Date {
  const [year, month, day] = key.slice(0, 10).split('-').map(Number)
  return new Date(year, (month || 1) - 1, day || 1, 12, 0, 0, 0)
}

export function addDays(days: number, base: Date = new Date()): string {
  const date = new Date(base)
  date.setHours(12, 0, 0, 0)
  date.setDate(date.getDate() + days)
  return toDateKey(date)
}

function dayNumber(key: string): number {
  const [year, month, day] = key.slice(0, 10).split('-').map(Number)
  return Date.UTC(year, (month || 1) - 1, day || 1) / DAY_MS
}

/** 目标日期 - 今天；今天为 0，未来为正，过去为负。 */
export function daysUntil(key: string): number {
  return Math.round(dayNumber(key) - dayNumber(toDateKey()))
}

export function formatMonthDay(key: string): string {
  const date = parseDateKey(key)
  return `${date.getMonth() + 1}月${date.getDate()}日`
}

export function formatFullDate(key: string): string {
  const date = parseDateKey(key)
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`
}

export function weekdayLabel(date: Date = new Date()): string {
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][date.getDay()]
}

export function longTodayLabel(date: Date = new Date()): string {
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 · ${weekdayLabel(date)}`
}

export function relativeDayLabel(key: string): string {
  const diff = daysUntil(key)
  if (diff === 0) return '今天'
  if (diff === 1) return '明天'
  if (diff === 2) return '后天'
  if (diff === -1) return '昨天'
  if (diff < 0) return `已逾期 ${Math.abs(diff)} 天`
  return `${diff} 天后`
}

export function dueTone(key: string): 'overdue' | 'today' | 'soon' | 'later' {
  const diff = daysUntil(key)
  if (diff < 0) return 'overdue'
  if (diff === 0) return 'today'
  if (diff <= 3) return 'soon'
  return 'later'
}

export function greeting(date: Date = new Date()): string {
  const hour = date.getHours()
  if (hour < 6) return '夜深了'
  if (hour < 11) return '早上好'
  if (hour < 13) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
}

export function isDueWithin(key: string, days: number): boolean {
  const diff = daysUntil(key)
  return diff >= 0 && diff <= days
}

export function compareDateAsc(a: string, b: string): number {
  return a.localeCompare(b)
}
