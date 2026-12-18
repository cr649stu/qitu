import {
  Bot,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronDown,
  ChevronRight,
  Milestone as MilestoneIcon,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import type { ClassSession, Milestone, Task } from '../../shared/types'
import { EditTaskDialog } from '../components/EditTaskDialog'
import { ProgressRing } from '../components/ProgressRing'
import { TaskRow } from '../components/TaskRow'
import { MilestoneDialog } from '../components/MilestoneDialog'
import { isVisibleTrack } from '../data/tracks'
import { addDays, formatMonthDay, toDateKey } from '../lib/date'
import { getOverallStats } from '../lib/insights'
import { getWeeklyCompletionTrend } from '../lib/weekly'
import { sessionsOnDate } from '../lib/schedule'
import { navigate } from '../lib/router'
import { PRIMARY_TRACKS, trackLabel, usePrimaryTrack } from '../lib/primaryTrack'
import { useAuth } from '../auth/AuthContext'
import { useAppStore } from '../store/AppStore'

type GroupTone = 'overdue' | 'today' | 'week' | 'later'

interface TaskGroup {
  key: GroupTone
  label: string
  caption: string
  items: Task[]
}

const WEEKDAY_LABELS = ['一', '二', '三', '四', '五', '六', '日']

function buildMonthCells(cursor: Date): Array<{ key: string; day: number; outside: boolean }> {
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1)
  const offset = (first.getDay() + 6) % 7
  const start = new Date(cursor.getFullYear(), cursor.getMonth(), 1 - offset)
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index)
    return {
      key: toDateKey(date),
      day: date.getDate(),
      outside: date.getMonth() !== cursor.getMonth(),
    }
  })
}

function monthLabel(cursor: Date): string {
  return `${cursor.getFullYear()} 年 ${cursor.getMonth() + 1} 月`
}

export function PlanPage() {
  const {
    state,
    updateTask,
    toggleTask,
    toggleMilestone,
    deleteTask,
    addMilestone,
    updateMilestone,
    deleteMilestone,
  } = useAppStore()
  const { primaryTrack, setPrimaryTrack } = usePrimaryTrack()
  const { user } = useAuth()
  const [showCompleted, setShowCompleted] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [milestoneOpen, setMilestoneOpen] = useState(false)
  const [editingMilestone, setEditingMilestone] = useState<Milestone | null>(null)
  const [calendarCursor, setCalendarCursor] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })
  const [selectedDate, setSelectedDate] = useState(() => toDateKey())
  const schedule = state.schedule ?? []
  const focusedState = useMemo(
    () => ({
      ...state,
      tasks: primaryTrack ? state.tasks.filter((task) => task.track === primaryTrack) : [],
      milestones: primaryTrack
        ? state.milestones.filter((item) => item.track === primaryTrack)
        : [],
    }),
    [state, primaryTrack],
  )
  const overall = getOverallStats(focusedState)

  const filteredTasks = useMemo(() => {
    const visibleTasks = state.tasks.filter((task) => isVisibleTrack(task.track))
    return primaryTrack
      ? visibleTasks.filter((task) => task.track === primaryTrack)
      : []
  }, [state.tasks, primaryTrack])
  const weeklyTrend = useMemo(() => getWeeklyCompletionTrend(filteredTasks, 4), [filteredTasks])
  const weeklyMax = Math.max(1, ...weeklyTrend.map((item) => item.done))

  const focusedMilestones = useMemo(
    () => focusedState.milestones.slice().sort((a, b) => a.date.localeCompare(b.date)),
    [focusedState.milestones],
  )

  const pending = filteredTasks
    .filter((task) => !task.done)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  const completed = filteredTasks
    .filter((task) => task.done)
    .sort((a, b) => b.dueDate.localeCompare(a.dueDate))

  const todayKey = toDateKey()
  const weekEnd = addDays(7)
  const groups: TaskGroup[] = [
    {
      key: 'overdue',
      label: '已逾期',
      caption: '先处理，或重新安排时间',
      items: pending.filter((task) => task.dueDate < todayKey),
    },
    {
      key: 'today',
      label: '今天',
      caption: '今天的专注清单',
      items: pending.filter((task) => task.dueDate === todayKey),
    },
    {
      key: 'week',
      label: '未来 7 天',
      caption: '给接下来的节奏留出空间',
      items: pending.filter((task) => task.dueDate > todayKey && task.dueDate <= weekEnd),
    },
    {
      key: 'later',
      label: '之后',
      caption: '远一点，但不要忘记',
      items: pending.filter((task) => task.dueDate > weekEnd),
    },
  ]

  const defaultTrack = primaryTrack ?? 'baoyan'

  const monthCells = useMemo(() => buildMonthCells(calendarCursor), [calendarCursor])
  const eventsForDate = (
    dateKey: string,
  ): { tasks: Task[]; milestones: Milestone[]; classes: ClassSession[] } => ({
    tasks: filteredTasks.filter((task) => task.dueDate === dateKey),
    milestones: focusedMilestones.filter((milestone) => milestone.date === dateKey),
    classes: sessionsOnDate(schedule, dateKey),
  })
  const selectedEvents = eventsForDate(selectedDate)
  const overdueCount = pending.filter((task) => task.dueDate < todayKey).length
  const completionRate =
    filteredTasks.length > 0 ? Math.round((completed.length / filteredTasks.length) * 100) : 0
  const adjustTip =
    filteredTasks.length === 0
      ? '还没有任务。先让 Agent 生成一份学习计划。'
      : overdueCount > 0
        ? `有 ${overdueCount} 项已逾期。建议先补最关键的一项；如果完成率偏低，Agent 会把后续任务减量并重排。`
        : completionRate >= 70
          ? `完成率 ${completionRate}%。节奏不错，可以让 Agent 适度提高难度或增加下一阶段任务。`
          : `已完成 ${completed.length}/${filteredTasks.length} 项。可以先保持每日最小任务，再让 Agent 按完成情况调整。`
  const longTermTarget =
    primaryTrack === 'jiuye'
      ? user?.profile?.ledger?.targetJob || '目标工作未填写'
      : user?.profile?.ledger?.targetSchoolsList?.length
        ? user.profile.ledger.targetSchoolsList
            .map((item) => `${item.schoolName ?? '院校未填'}${item.major ? ` / ${item.major}` : ''}`)
            .join('、')
        : user?.profile?.ledger?.targetSchools || '目标院校未填写'

  function openAgentPlanning() {
    const goal = `请结合我的个人档案、当前时间和当前计划，给我一份学习计划：今天和未来7天要具体到日期、科目、知识点/题型、题量或时长，再给出接下来几个月的长期计划，并根据我当前的完成情况给出调整建议。当前主攻目标是${trackLabel(primaryTrack ?? 'baoyan')}。`
    try {
      sessionStorage.setItem('qitu.agent.prefill', goal)
    } catch {
      // 存储不可用时仍进入 Agent。
    }
    navigate('/agent')
  }

  function openAgentAdjustment() {
    const completedTitles = completed.slice(0, 5).map((task) => task.title).join('；') || '暂无'
    const pendingTitles = pending.slice(0, 6).map((task) => `${task.title}（${task.dueDate}）`).join('；') || '暂无'
    const goal = [
      '请根据我的计划完成情况，调整我的学习计划。',
      `当前进度：已完成 ${completed.length} 项，待办 ${pending.length} 项，逾期 ${overdueCount} 项，完成率 ${completionRate}%。`,
      `已完成：${completedTitles}`,
      `未完成：${pendingTitles}`,
      '要求：保留合理节奏，减少过载，优先补齐逾期；不要重复已完成任务；给出今天和未来7天具体到日期、科目、知识点/题型、题量的学习任务，并给出长期计划调整建议。',
    ].join('\n')
    try {
      sessionStorage.setItem('qitu.agent.prefill', goal)
      sessionStorage.setItem('qitu.agent.auto', '1')
    } catch {
      // 存储不可用时仍进入 Agent。
    }
    navigate('/agent')
  }

  function openWeeklyReview() {
    const trendText = weeklyTrend.map((item) => `${item.label} 周完成 ${item.done} 项`).join('；')
    const goal = [
      '请根据我的计划完成情况做一次周复盘。',
      `最近 4 周完成趋势：${trendText}。`,
      `当前待办 ${pending.length} 项，其中逾期 ${overdueCount} 项，本周还有 ${overall.dueThisWeek} 项到期。`,
      '请总结执行情况，指出需要保持、减量或补漏的部分，并给出今天和未来 7 天的学习任务提案；如果长期计划需要调整，也请给出建议。',
    ].join('\n')
    try {
      sessionStorage.setItem('qitu.agent.prefill', goal)
      sessionStorage.setItem('qitu.agent.auto', '1')
    } catch {
      // 存储不可用时仍进入 Agent。
    }
    navigate('/agent')
  }

  if (!primaryTrack) {
    return (
      <div className="page plan-page">
        <header className="page-header">
          <div>
            <span className="section-kicker">PLAN CENTER</span>
            <h1>先定一个主攻目标。</h1>
            <p className="page-lead">
              计划中心不再同时摊开保研、考研、就业。先选定这一阶段唯一的重点，其他赛道的任务会暂时隐藏，不会删除。
            </p>
          </div>
        </header>
        <section className="agent-target-card plan-target-card">
          <div>
            <span className="section-kicker">PRIMARY GOAL</span>
            <h2>这学期主要走哪条路？</h2>
            <p>选完后，计划中心只显示这一条主线的任务和节点；之后可以在 Agent 页面切换目标。</p>
          </div>
          <div className="agent-target-options">
            {PRIMARY_TRACKS.map((item) => (
              <button
                key={item.key}
                type="button"
                className="agent-target-option"
                onClick={() => setPrimaryTrack(item.key)}
              >
                <strong>{item.label}</strong>
                <span>{item.note}</span>
              </button>
            ))}
          </div>
        </section>
      </div>
    )
  }

  return (
    <div className="page plan-page">
      <header className="page-header">
        <div>
          <span className="section-kicker">AI-GENERATED PLAN</span>
          <h1>AI 生成计划，你确认执行。</h1>
          <p className="page-lead">
            完整计划由 AI 规划工作台生成；确认后的任务进入这里。你可以调整时间、标记完成和复盘，不再需要从零手工拆计划。
          </p>
        </div>
        <div className="plan-header-actions">
          <button type="button" className="btn btn-primary" onClick={openAgentPlanning}>
            <Bot size={16} />
            让 AI 规划 / 重排计划
          </button>
        </div>
      </header>

      <div className="plan-toolbar">
        <div className="plan-primary-focus">
          <span className="plan-primary-label">当前主攻</span>
          <strong>{trackLabel(primaryTrack)}</strong>
          <span className="plan-primary-count">
            {pending.length} 项待办
          </span>
          <button type="button" onClick={() => navigate('/agent')}>
            切换目标
          </button>
        </div>
        <div className="plan-toolbar-note">
          <CalendarDays size={14} />
          本周还有 {overall.dueThisWeek} 项到期
        </div>
      </div>

      <div className="plan-layout">
        <div className="plan-main">
          <section className="plan-calendar-view">
            <div className="plan-calendar-head">
              <div>
                <span className="section-kicker">MONTHLY CALENDAR</span>
                <h2>{monthLabel(calendarCursor)}</h2>
              </div>
              <div className="plan-calendar-nav">
                <button
                  type="button"
                  onClick={() =>
                    setCalendarCursor(
                      (current) => new Date(current.getFullYear(), current.getMonth() - 1, 1),
                    )
                  }
                  aria-label="上个月"
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const now = new Date()
                    setCalendarCursor(new Date(now.getFullYear(), now.getMonth(), 1))
                    setSelectedDate(toDateKey())
                  }}
                >
                  今天
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCalendarCursor(
                      (current) => new Date(current.getFullYear(), current.getMonth() + 1, 1),
                    )
                  }
                  aria-label="下个月"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
            <div className="plan-calendar-legend">
              <span><i className="is-task" /> 任务</span>
              <span><i className="is-milestone" /> 长期节点</span>
              <span><i className="is-class" /> 课程</span>
              <span><i className="is-done" /> 已完成</span>
            </div>
            <div className="plan-calendar-weekdays">
              {WEEKDAY_LABELS.map((label) => (
                <span key={label}>{label}</span>
              ))}
            </div>
            <div className="plan-calendar-grid">
              {monthCells.map((cell) => {
                const events = eventsForDate(cell.key)
                const total = events.tasks.length + events.milestones.length + events.classes.length
                return (
                  <button
                    key={cell.key}
                    type="button"
                    className={`plan-calendar-cell ${cell.outside ? 'is-outside' : ''} ${
                      cell.key === toDateKey() ? 'is-today' : ''
                    } ${cell.key === selectedDate ? 'is-selected' : ''}`}
                    onClick={() => setSelectedDate(cell.key)}
                  >
                    <span className="plan-calendar-day">{cell.day}</span>
                    <span className="plan-calendar-marks">
                      {events.tasks.some((task) => !task.done) && <i className="is-task" />}
                      {events.tasks.some((task) => task.done) && <i className="is-done" />}
                      {events.milestones.length > 0 && <i className="is-milestone" />}
                      {events.classes.length > 0 && <i className="is-class" />}
                    </span>
                    {total > 0 && (
                      <small>
                        {events.classes[0]?.courseName ||
                          events.tasks[0]?.title ||
                          events.milestones[0]?.title}
                        {total > 1 ? ` +${total - 1}` : ''}
                      </small>
                    )}
                  </button>
                )
              })}
            </div>
            <div className="plan-calendar-detail">
              <div className="plan-calendar-detail-head">
                <strong>{selectedDate}</strong>
                <span>
                  {selectedEvents.tasks.length + selectedEvents.milestones.length + selectedEvents.classes.length}{' '}
                  项安排
                </span>
              </div>
              {selectedEvents.tasks.length + selectedEvents.milestones.length + selectedEvents.classes.length === 0 ? (
                <p className="plan-calendar-empty">这一天没有安排。让 AI 规划工作台读取当前目标、课表和待办，补一版可确认的计划。</p>
              ) : (
                <div className="plan-calendar-event-list">
                  {selectedEvents.classes.map((session) => (
                    <div key={session.id} className="plan-calendar-event is-class">
                      <CalendarDays size={13} />
                      <span>
                        {session.startTime}—{session.endTime} · {session.courseName}
                        {session.location ? ` · ${session.location}` : ''}
                      </span>
                      <em>课程</em>
                    </div>
                  ))}
                  {selectedEvents.milestones.map((milestone) => (
                    <div key={milestone.id} className={`plan-calendar-event is-milestone ${milestone.done ? 'is-done' : ''}`}>
                      <button
                        type="button"
                        className={`task-check ${milestone.done ? 'checked' : ''}`}
                        onClick={() => toggleMilestone(milestone.id)}
                        aria-label={milestone.done ? `将「${milestone.title}」标记为未完成` : `完成「${milestone.title}」`}
                        aria-pressed={milestone.done}
                      >
                        {milestone.done && <CheckCircle2 size={12} strokeWidth={3} />}
                      </button>
                      <span>{milestone.title}</span>
                      <em>{milestone.done ? '已完成' : '长期节点'}</em>
                    </div>
                  ))}
                  {selectedEvents.tasks.map((task) => (
                    <div key={task.id} className={`plan-calendar-event ${task.done ? 'is-done' : ''}`}>
                      <button
                        type="button"
                        className={`task-check ${task.done ? 'checked' : ''}`}
                        onClick={() => toggleTask(task.id)}
                        aria-label={task.done ? `将「${task.title}」标记为未完成` : `完成「${task.title}」`}
                        aria-pressed={task.done}
                      >
                        {task.done && <CheckCircle2 size={12} strokeWidth={3} />}
                      </button>
                      <span>
                        {task.startTime ? `${task.startTime}${task.endTime ? `—${task.endTime}` : ''} · ` : ''}
                        {task.title}
                      </span>
                      <em>{task.done ? '已完成' : task.priority === 'high' ? '高优先' : '任务'}</em>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          <div className="plan-calendar-sections">
            <section className="plan-agenda-panel">
              <div className="plan-panel-heading">
                <div>
                  <span className="section-kicker">TASK LIST</span>
                  <h2>任务清单</h2>
                </div>
              </div>
              {groups.map((group) =>
                group.items.length === 0 ? null : (
                  <div className="plan-agenda-group" key={group.key}>
                    <div className="plan-group-heading">
                      <span className={`plan-group-dot ${group.key}`} />
                      <h2>{group.label}</h2>
                      <span>{group.items.length}</span>
                      <em>{group.caption}</em>
                    </div>
                    <div className="task-list plan-task-list">
                      {group.items.map((task) => (
                        <TaskRow
                          key={task.id}
                          task={task}
                          compact
                          onToggle={toggleTask}
                          onDelete={deleteTask}
                          onEdit={(taskId) =>
                            setEditingTask(state.tasks.find((item) => item.id === taskId) ?? null)
                          }
                        />
                      ))}
                    </div>
                  </div>
                ),
              )}
              {pending.length === 0 && (
                <div className="plan-calendar-empty-block">
                  <CheckCircle2 size={24} />
                  <p>还没有待办。让 AI 规划工作台先做一版计划；你确认后，任务才会出现在这里。</p>
                  <button type="button" className="btn btn-soft" onClick={openAgentPlanning}>
                    <Bot size={14} />
                    让 Agent 规划
                  </button>
                </div>
              )}
              {completed.length > 0 && (
                <div className="plan-completed">
                  <button
                    type="button"
                    className="plan-completed-toggle"
                    onClick={() => setShowCompleted((value) => !value)}
                    aria-expanded={showCompleted}
                  >
                    {showCompleted ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                    <CheckCircle2 size={14} />
                    已完成
                    <span>{completed.length}</span>
                  </button>
                  {showCompleted && (
                    <div className="task-list plan-task-list is-completed">
                      {completed.map((task) => (
                        <TaskRow
                          key={task.id}
                          task={task}
                          compact
                          onToggle={toggleTask}
                          onDelete={deleteTask}
                          onEdit={(taskId) =>
                            setEditingTask(state.tasks.find((item) => item.id === taskId) ?? null)
                          }
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>

            <section className="plan-long-panel">
              <div className="plan-long-target">
                <span className="section-kicker">LONG-TERM TARGET</span>
                <h2>{longTermTarget}</h2>
                <p>{user?.profile ? `${user.profile.graduationYear} 届 · ${trackLabel(primaryTrack)}` : trackLabel(primaryTrack)}</p>
                <div className="plan-long-actions">
                  <button type="button" className="btn btn-soft" onClick={openAgentPlanning}>
                    <Bot size={14} />
                    让 Agent 调整长期计划
                  </button>
                </div>
              </div>
              <div className="plan-milestone-panel">
                <div className="plan-milestone-heading">
                  <div>
                    <span className="section-kicker">MILESTONES</span>
                    <h2>长期节点</h2>
                  </div>
                  <span>{focusedMilestones.filter((item) => item.done).length}/{focusedMilestones.length} 已完成</span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm plan-milestone-add"
                    onClick={() => setMilestoneOpen(true)}
                  >
                    <Plus size={13} />
                    新建节点
                  </button>
                </div>
                {focusedMilestones.length === 0 ? (
                  <div className="plan-long-empty">
                    <MilestoneIcon size={24} />
                    <p>还没有长期节点。可以先让 Agent 规划，再回来补充阶段性的长期目标。</p>
                  </div>
                ) : (
                  <div className="plan-milestone-list">
                    {focusedMilestones.map((milestone) => (
                      <div key={milestone.id} className={`plan-milestone-row ${milestone.done ? 'is-done' : ''}`}>
                        <button
                          type="button"
                          className={`task-check ${milestone.done ? 'checked' : ''}`}
                          onClick={() => toggleMilestone(milestone.id)}
                          aria-label={milestone.done ? `将「${milestone.title}」标记为未完成` : `完成「${milestone.title}」`}
                          aria-pressed={milestone.done}
                        >
                          {milestone.done && <CheckCircle2 size={12} strokeWidth={3} />}
                        </button>
                        <div>
                          <span>{formatMonthDay(milestone.date)}</span>
                          <strong>{milestone.title}</strong>
                          {milestone.note && <p>{milestone.note}</p>}
                        </div>
                        <div className="plan-milestone-actions">
                          <button
                            type="button"
                            onClick={() => setEditingMilestone(milestone)}
                            aria-label={`编辑长期节点「${milestone.title}」`}
                            title="编辑长期节点"
                          >
                            <Pencil size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteMilestone(milestone.id)}
                            aria-label={`删除长期节点「${milestone.title}」`}
                            title="删除长期节点"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>

        <aside className="plan-side">
          <section className="panel plan-agent-panel">
            <span className="section-kicker">AGENT</span>
            <h2>让 Agent 检查这份计划</h2>
            <p>它会读取档案、时间、目标院校和当前任务，生成调整建议与待确认任务。</p>
            <button type="button" className="btn btn-soft" onClick={openAgentPlanning}>
              <Bot size={14} />
              让 Agent 规划
            </button>
          </section>

          <section className="panel plan-summary">
            <span className="section-kicker">THIS WEEK</span>
            <h2>本周节奏</h2>
            <div className="plan-summary-ring">
              <ProgressRing value={overall.progress} color="#b08d4f" size={104} label="全部完成" />
            </div>
            <div className="plan-summary-grid">
              <div>
                <strong>{overall.pending}</strong>
                <span>待办</span>
              </div>
              <div>
                <strong>{overall.dueThisWeek}</strong>
                <span>本周到期</span>
              </div>
              <div>
                <strong>{overall.done}</strong>
                <span>已完成</span>
              </div>
            </div>
            <p className="plan-summary-note">
              {overall.pending === 0
                ? '清单已经清空，可以安排一次复盘。'
                : `先完成到期最近的一项，再决定要不要加量。`}
            </p>
          </section>

          <section className="panel plan-adjust-panel">
            <span className="section-kicker">ADJUST</span>
            <h2>根据完成情况调整</h2>
            <p>{adjustTip}</p>
            <button type="button" className="btn btn-soft" onClick={openAgentAdjustment}>
              <Sparkles size={14} />
              让 Agent 调整学习计划
            </button>
          </section>

          <section className="panel plan-weekly-review-panel">
            <span className="section-kicker">WEEKLY REVIEW</span>
            <h2>近 4 周完成趋势</h2>
            <div className="plan-week-bars">
              {weeklyTrend.map((item) => (
                <div key={item.key} className="plan-week-bar-item">
                  <strong>{item.done}</strong>
                  <span>
                    <i style={{ height: `${Math.max(8, Math.round((item.done / weeklyMax) * 100))}%` }} />
                  </span>
                  <small>{item.label}</small>
                </div>
              ))}
            </div>
            <p>
              本周完成 {weeklyTrend[weeklyTrend.length - 1]?.done ?? 0} 项，当前还有 {pending.length} 项待办。
              历史任务没有完成时间时，按原定日期估算。
            </p>
            <button type="button" className="btn btn-soft" onClick={openWeeklyReview}>
              <Sparkles size={14} />
              让 Agent 做周复盘
            </button>
          </section>

          <section className="panel plan-focus-panel">
            <span className="section-kicker">PRIMARY FOCUS</span>
            <h2>{trackLabel(primaryTrack)}</h2>
            <p>计划中心只显示这条主线的任务和节点；其他赛道暂时隐藏，不会删除。</p>
            <button type="button" className="btn btn-soft" onClick={() => navigate('/agent')}>
              切换主攻目标
            </button>
          </section>

          <section className="plan-quote">
            <span>{formatMonthDay(toDateKey())}</span>
            <p>“把注意力放回今天，焦虑就会小一点。”</p>
          </section>
        </aside>
      </div>

      {editingTask && (
        <EditTaskDialog
          task={editingTask}
          onSave={(patch) => updateTask(editingTask.id, patch)}
          onClose={() => setEditingTask(null)}
        />
      )}
      {(milestoneOpen || editingMilestone) && (
        <MilestoneDialog
          milestone={editingMilestone ?? undefined}
          defaultTrack={defaultTrack}
          onSave={(input) => {
            if (editingMilestone) {
              updateMilestone(editingMilestone.id, input)
            } else {
              addMilestone({
                title: input.title,
                date: input.date,
                note: input.note,
                track: defaultTrack,
              })
            }
            setEditingMilestone(null)
            setMilestoneOpen(false)
          }}
          onClose={() => {
            setMilestoneOpen(false)
            setEditingMilestone(null)
          }}
        />
      )}
    </div>
  )
}
