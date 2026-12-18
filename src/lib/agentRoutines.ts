import type { AgentRun, AgentRunInput } from '../../shared/agent'
import type { AiContext, AiTaskContext, AppState } from '../../shared/types'
import type { PrimaryTrack } from '../../shared/wut'
import { agentApi } from './api'
import { isLearningTask, parseJsonObject } from './agentRules'
import { addDays, toDateKey } from './date'
import { makeId } from './id'
import { getWeeklyCompletionTrend } from './weekly'
import { sessionsOnDate } from './schedule'

export type AgentRoutineKind = 'dailyCheck' | 'weeklyReview' | 'scheduleReplan'

const TRACK_LABELS: Record<PrimaryTrack, string> = {
  baoyan: '保研',
  kaoyan: '考研',
  jiuye: '就业',
}

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function clip(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max)}…` : value
}

function buildScheduleText(state: AppState): string {
  return Array.from({ length: 7 }, (_, index) => {
    const dateKey = addDays(index)
    const sessions = sessionsOnDate(state.schedule ?? [], dateKey)
    return sessions.length
      ? `${dateKey}：${sessions
          .map((session) => `${session.startTime}-${session.endTime} ${session.courseName}`)
          .join('；')}`
      : ''
  })
    .filter(Boolean)
    .join('\n')
}

function buildPrompt(
  kind: AgentRoutineKind,
  state: AppState,
  track: PrimaryTrack,
  targetYear: number,
): string {
  const today = toDateKey()
  const pendingTasks = state.tasks
    .filter((task) => !task.done && task.track === track)
    .slice(0, 20)
    .map((task) => `- ${task.title}（${task.dueDate}）`)
    .join('\n')
  const milestones = state.milestones
    .filter((milestone) => !milestone.done && milestone.track === track)
    .slice(0, 10)
    .map((milestone) => `- ${milestone.title}（${milestone.date}）`)
    .join('\n')
  const trend = getWeeklyCompletionTrend(
    state.tasks.filter((task) => task.track === track),
    4,
  )
    .map((item) => `${item.label} 周完成 ${item.done} 项`)
    .join('；')
  const scheduleText = buildScheduleText(state)
  const taskLimit = kind === 'dailyCheck' ? 3 : kind === 'weeklyReview' ? 5 : 4
  const leading =
    kind === 'dailyCheck'
      ? '这是一次自动的每日计划检查。根据今天/近期完成情况、当前待办和未来 7 天课程，为明天准备具体学习任务。'
      : kind === 'weeklyReview'
        ? '这是一次自动的每周复盘。根据最近 4 周完成趋势、当前任务和课程，完成周复盘并给出下一周计划。'
        : '这是一次自动的课表变化重排。用户的课表刚刚发生变化，请根据新的未来 7 天课程重新安排学习任务。'
  return [
    '你是“启途”Agent 的自动例行任务器。只输出严格 JSON，不要输出解释。',
    leading,
    `今天：${today}`,
    `用户主攻目标：${TRACK_LABELS[track]}；目标届别：${targetYear} 届。`,
    `当前未完成学习任务：\n${pendingTasks || '暂无'}`,
    `当前长期节点：\n${milestones || '暂无'}`,
    `最近 4 周完成趋势：${trend || '暂无'}`,
    `未来 7 天课程：\n${scheduleText || '暂无'}`,
    `请给出至少 0 条、最多 ${taskLimit} 条学习任务，以及 0-2 个长期节点；没有必要时返回空数组。`,
    '规则：',
    '1. 只提出用户能自己执行的学习任务：做题、刷题、复盘错题、背诵、阅读、课程学习、编程/项目练习、实验、模考、模拟面试练习。',
    '2. 不要生成报名、填表、提交材料、发邮件、联系导师、查资料、整理证明等事务任务。',
    '3. 不要重复当前未完成任务；如果是重排，给出新增或调整后的任务，避免与已完成任务重复。',
    '4. 任务必须具体到科目/知识点/题型和动作；日期从今天起，优先未来 7 天；建议时段避开未来 7 天课程。',
    '5. 不要编造官方政策、截止日期、名额或分数；日期是建议节奏。',
    '输出格式：',
    '{"summary":"不超过120字的结论或复盘","tasks":[{"title":"具体学习任务","dueDate":"YYYY-MM-DD","startTime":"HH:mm","endTime":"HH:mm","priority":"high|medium|low","reason":"依据"}],"milestones":[{"title":"阶段目标","dueDate":"YYYY-MM-DD","reason":"依据"}]}',
  ].join('\n')
}

function parseRoutineResult(
  content: string,
  track: PrimaryTrack,
  today: string,
  taskLimit: number,
): { summary: string; proposals: AgentRunInput['proposals'] } {
  const parsed = parseJsonObject(content)
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('自动例行任务没有返回可解析的结果。')
  }
  const value = parsed as { summary?: unknown; tasks?: unknown; milestones?: unknown }
  const rawTasks = Array.isArray(value.tasks) ? value.tasks : []
  const rawMilestones = Array.isArray(value.milestones) ? value.milestones : []
  const proposals: AgentRunInput['proposals'] = []
  const addItem = (raw: unknown, kind: 'task' | 'milestone') => {
    if (!raw || typeof raw !== 'object') return
    const item = raw as Record<string, unknown>
    const title = String(item.title ?? '').trim().slice(0, 200)
    if (!title || !isLearningTask(title)) return
    const dueDate = DATE_PATTERN.test(String(item.dueDate ?? '')) ? String(item.dueDate) : today
    const priority = ['high', 'medium', 'low'].includes(String(item.priority))
      ? (String(item.priority) as 'high' | 'medium' | 'low')
      : 'medium'
    const startTime = TIME_PATTERN.test(String(item.startTime ?? '')) ? String(item.startTime) : undefined
    const endTime = TIME_PATTERN.test(String(item.endTime ?? '')) ? String(item.endTime) : undefined
    proposals.push({
      id: makeId(`routine-${kind}`),
      kind,
      title,
      track,
      dueDate,
      ...(kind === 'task' && startTime ? { startTime } : {}),
      ...(kind === 'task' && endTime ? { endTime } : {}),
      priority,
      reason: String(item.reason ?? '').trim().slice(0, 500) || '自动例行任务生成。',
      evidence: [],
    })
  }
  for (const item of rawTasks.slice(0, taskLimit)) addItem(item, 'task')
  for (const item of rawMilestones.slice(0, 2)) addItem(item, 'milestone')
  return {
    summary:
      String(value.summary ?? '').trim().slice(0, 500) ||
      (proposals.length > 0 ? '自动例行任务生成了新的学习计划提案。' : '自动例行检查完成，暂时不需要新增计划。'),
    proposals,
  }
}

export async function runAgentRoutine(
  kind: AgentRoutineKind,
  state: AppState,
  track: PrimaryTrack,
  targetYear: number,
): Promise<{ run: AgentRun; summary: string }> {
  const config = await window.qitu.ai.getConfig()
  if (!config.hasApiKey) throw new Error('请先在设置中配置模型 API Key，再启用自动例行任务。')
  const today = toDateKey()
  const pendingTasks: AiTaskContext[] = state.tasks
    .filter((task) => !task.done && task.track === track)
    .slice(0, 10)
    .map((task) => ({
      title: task.title,
      track: task.track,
      dueDate: task.dueDate,
      priority: task.priority,
    }))
  const context: AiContext = {
    trackKey: track,
    trackName: `${TRACK_LABELS[track]} · 自动例行`,
    profile: state.profile,
    pendingTasks,
    upcomingMilestones: state.milestones
      .filter((milestone) => !milestone.done && milestone.track === track)
      .slice(0, 8)
      .map((milestone) => ({ title: milestone.title, track: milestone.track, date: milestone.date })),
  }
  const response = await window.qitu.ai.chat({
    requestId: makeId('agent-routine'),
    mode: 'default',
    messages: [{ role: 'user', content: buildPrompt(kind, state, track, targetYear) }],
    context,
  })
  if (!response.ok) throw new Error(response.error || '自动例行 Agent 请求失败。')
  if (response.demo) throw new Error('当前是演示模式，请先配置模型 API Key。')
  const content = (response.content ?? '').trim()
  if (!content) throw new Error('自动例行 Agent 没有返回内容。')
  const taskLimit = kind === 'dailyCheck' ? 3 : kind === 'weeklyReview' ? 5 : 4
  const result = parseRoutineResult(content, track, today, taskLimit)
  const goal =
    kind === 'dailyCheck'
      ? `每日计划检查 · ${today}`
      : kind === 'weeklyReview'
        ? `每周复盘 · ${today}`
        : `课表变化重排 · ${today}`
  const input: AgentRunInput = {
    goal,
    targetYear,
    status: 'completed',
    answer: result.summary,
    stopReason: 'routine',
    error: '',
    model: config.model,
    steps: [
      {
        stepNo: 1,
        kind: 'answer',
        input: clip(leadingLabel(kind), 200),
        output: result.summary,
        status: 'ok',
      },
    ],
    evidence: [],
    proposals: result.proposals,
  }
  const saved = await agentApi.save(input)
  return { run: saved.run, summary: result.summary }
}

function leadingLabel(kind: AgentRoutineKind): string {
  if (kind === 'dailyCheck') return '每日计划检查'
  if (kind === 'weeklyReview') return '每周复盘'
  return '课表变化重排'
}
