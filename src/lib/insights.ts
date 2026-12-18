import type { AiContext, AppState, Milestone, Task, TrackKey } from '../../shared/types'
import { isVisibleTrack, TRACK_MAP, VISIBLE_TRACKS } from '../data/tracks'
import { compareDateAsc, daysUntil, toDateKey } from './date'

const PRIORITY_RANK: Record<Task['priority'], number> = {
  high: 0,
  medium: 1,
  low: 2,
}

export interface TrackStats {
  key: TrackKey
  total: number
  done: number
  pending: number
  progress: number
  nextMilestone?: Milestone
}

export function getTrackStats(state: AppState, key: TrackKey): TrackStats {
  const tasks = state.tasks.filter((task) => task.track === key)
  const done = tasks.filter((task) => task.done).length
  const pending = tasks.length - done
  const nextMilestone = state.milestones
    .filter((milestone) => milestone.track === key && !milestone.done)
    .sort((a, b) => compareDateAsc(a.date, b.date))
    .find((milestone) => daysUntil(milestone.date) >= 0)

  return {
    key,
    total: tasks.length,
    done,
    pending,
    progress: tasks.length === 0 ? 0 : Math.round((done / tasks.length) * 100),
    nextMilestone,
  }
}

export function getAllTrackStats(state: AppState): TrackStats[] {
  return VISIBLE_TRACKS.map((track) => getTrackStats(state, track.key))
}

export function getFocusTasks(state: AppState, limit = 4, track?: TrackKey): Task[] {
  return state.tasks
    .filter((task) => !task.done && isVisibleTrack(task.track) && (!track || task.track === track))
    .sort((a, b) => {
      const byDate = compareDateAsc(a.dueDate, b.dueDate)
      if (byDate !== 0) return byDate
      return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
    })
    .slice(0, limit)
}

export function getUpcomingMilestones(
  state: AppState,
  limit = 4,
  track?: TrackKey,
): Milestone[] {
  const today = toDateKey()
  return state.milestones
    .filter(
      (milestone) =>
        !milestone.done &&
        isVisibleTrack(milestone.track) &&
        milestone.date >= today &&
        (!track || milestone.track === track),
    )
    .sort((a, b) => compareDateAsc(a.date, b.date))
    .slice(0, limit)
}

export function getNearestMilestone(state: AppState): Milestone | undefined {
  return getUpcomingMilestones(state, 1)[0]
}

export function getOverallStats(state: AppState): {
  total: number
  done: number
  pending: number
  progress: number
  dueThisWeek: number
} {
  const total = state.tasks.filter((task) => isVisibleTrack(task.track)).length
  const done = state.tasks.filter((task) => task.done && isVisibleTrack(task.track)).length
  const today = toDateKey()
  const weekEnd = new Date()
  weekEnd.setDate(weekEnd.getDate() + 7)
  return {
    total,
    done,
    pending: total - done,
    progress: total === 0 ? 0 : Math.round((done / total) * 100),
    dueThisWeek: state.tasks.filter((task) => {
      if (task.done || !isVisibleTrack(task.track)) return false
      return task.dueDate >= today && task.dueDate <= toDateKey(weekEnd)
    }).length,
  }
}

export function buildAiContext(
  state: AppState,
  trackKey: TrackKey | 'general',
): AiContext {
  const trackName =
    trackKey === 'general' ? '全局总览' : `${TRACK_MAP[trackKey].name}赛道`
  const pendingTasks = state.tasks
    .filter((task) => !task.done && isVisibleTrack(task.track) && (trackKey === 'general' || task.track === trackKey))
    .sort((a, b) => compareDateAsc(a.dueDate, b.dueDate))
    .slice(0, 10)
    .map((task) => ({
      title: task.title,
      track: task.track,
      dueDate: task.dueDate,
      priority: task.priority,
    }))

  const upcomingMilestones = state.milestones
    .filter(
      (milestone) =>
        !milestone.done &&
        isVisibleTrack(milestone.track) &&
        milestone.date >= toDateKey() &&
        (trackKey === 'general' || milestone.track === trackKey),
    )
    .sort((a, b) => compareDateAsc(a.date, b.date))
    .slice(0, 6)
    .map((milestone) => ({
      title: milestone.title,
      track: milestone.track,
      date: milestone.date,
    }))

  return {
    trackKey,
    trackName,
    profile: state.profile,
    pendingTasks,
    upcomingMilestones,
  }
}
