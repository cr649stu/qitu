import type { Task } from '../../shared/types'
import { addDays, toDateKey } from './date'

export interface WeeklyCompletion {
  key: string
  label: string
  done: number
}

function startOfLocalWeek(date = new Date()): Date {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const offset = (result.getDay() + 6) % 7
  result.setDate(result.getDate() - offset)
  return result
}

export function getWeeklyCompletionTrend(tasks: Task[], weeks = 4): WeeklyCompletion[] {
  const currentStart = startOfLocalWeek()
  return Array.from({ length: weeks }, (_, index) => {
    const start = new Date(currentStart)
    start.setDate(start.getDate() - (weeks - 1 - index) * 7)
    const startKey = toDateKey(start)
    const endKey = addDays(6, start)
    const done = tasks.filter((task) => {
      if (!task.done) return false
      const completedKey = (task.completedAt ?? task.dueDate).slice(0, 10)
      return completedKey >= startKey && completedKey <= endKey
    }).length
    return {
      key: startKey,
      label: `${start.getMonth() + 1}/${start.getDate()}`,
      done,
    }
  })
}
