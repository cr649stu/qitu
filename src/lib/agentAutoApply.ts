import type { AgentRun } from '../../shared/agent'
import type { AgentAutomationSettings, Milestone, Task } from '../../shared/types'
import { agentApi } from './api'

interface AutoApplyHandlers {
  addTask: (input: {
    title: string
    track: Task['track']
    dueDate: string
    startTime?: string
    endTime?: string
    priority: Task['priority']
  }) => string | null
  addMilestone: (input: { title: string; track: Milestone['track']; date: string; note?: string }) => string | null
  removeTask: (taskId: string) => void
  removeMilestone: (milestoneId: string) => void
}

function normalizeTitle(title: string): string {
  return title.trim().replace(/\s+/g, ' ').toLowerCase()
}

export async function autoApplyAgentRun(
  run: AgentRun,
  settings: AgentAutomationSettings,
  handlers: AutoApplyHandlers,
  existing: { tasks: Task[]; milestones: Milestone[] },
): Promise<number> {
  let applied = 0
  const tasks = [...existing.tasks]
  const milestones = [...existing.milestones]
  for (const proposal of run.proposals) {
    if (proposal.status !== 'pending') continue
    // 修改/删除现有计划永远需要用户确认，自动写入只负责新增。
    if ((proposal.operation ?? 'create') !== 'create') continue
    if (proposal.kind === 'task' && !settings.autoApplyTasks) continue
    if (proposal.kind === 'milestone' && !settings.autoApplyMilestones) continue
    const title = normalizeTitle(proposal.title)
    if (
      proposal.kind === 'milestone'
        ? milestones.some(
            (item) =>
              normalizeTitle(item.title) === title &&
              item.date === proposal.dueDate &&
              item.track === proposal.track,
          )
        : tasks.some(
            (item) =>
              normalizeTitle(item.title) === title &&
              item.dueDate === proposal.dueDate &&
              item.track === proposal.track,
          )
    ) {
      continue
    }
    const createdId =
      proposal.kind === 'milestone'
        ? handlers.addMilestone({
            title: proposal.title,
            track: proposal.track,
            date: proposal.dueDate,
            note: proposal.reason,
          })
        : handlers.addTask({
            title: proposal.title,
            track: proposal.track,
            dueDate: proposal.dueDate,
            ...(proposal.startTime ? { startTime: proposal.startTime } : {}),
            ...(proposal.endTime ? { endTime: proposal.endTime } : {}),
            priority: proposal.priority,
          })
    if (!createdId) continue
    if (proposal.kind === 'milestone') {
      milestones.push({
        id: createdId,
        title: proposal.title,
        track: proposal.track,
        date: proposal.dueDate,
        note: proposal.reason,
        done: false,
      })
    } else {
      tasks.push({
        id: createdId,
        title: proposal.title,
        track: proposal.track,
        dueDate: proposal.dueDate,
        ...(proposal.startTime ? { startTime: proposal.startTime } : {}),
        ...(proposal.endTime ? { endTime: proposal.endTime } : {}),
        priority: proposal.priority,
        done: false,
        createdAt: new Date().toISOString(),
      })
    }
    try {
      const response = await agentApi.decideProposal(proposal.id, 'confirmed', createdId, {
        title: proposal.title,
        dueDate: proposal.dueDate,
        startTime: proposal.startTime,
        endTime: proposal.endTime,
        priority: proposal.priority,
      })
      if (response.conflict) {
        if (proposal.kind === 'milestone') {
          handlers.removeMilestone(createdId)
          milestones.pop()
        } else {
          handlers.removeTask(createdId)
          tasks.pop()
        }
        continue
      }
      applied += 1
    } catch {
      if (proposal.kind === 'milestone') {
        handlers.removeMilestone(createdId)
        milestones.pop()
      } else {
        handlers.removeTask(createdId)
        tasks.pop()
      }
    }
  }
  return applied
}
