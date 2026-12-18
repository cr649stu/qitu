import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Inbox,
  Sparkles,
} from 'lucide-react'
import type { CSSProperties } from 'react'
import type { Milestone } from '../../shared/types'
import { TaskRow } from '../components/TaskRow'
import { getTrack } from '../data/tracks'
import {
  daysUntil,
  formatMonthDay,
  greeting,
  longTodayLabel,
  parseDateKey,
  relativeDayLabel,
  toDateKey,
} from '../lib/date'
import {
  getAllTrackStats,
  getFocusTasks,
  getOverallStats,
  getUpcomingMilestones,
  type TrackStats,
} from '../lib/insights'
import { navigate } from '../lib/router'
import { sessionsOnDate } from '../lib/schedule'
import { trackLabel, usePrimaryTrack } from '../lib/primaryTrack'
import { useAppStore } from '../store/AppStore'
import { useAuth } from '../auth/AuthContext'

interface DashboardProps {
  onOpenAi: (prompt?: string) => void
}

function TrackCard({ stats }: { stats: TrackStats }) {
  const track = getTrack(stats.key)
  const Icon = track.icon
  const next = stats.nextMilestone
  const style = {
    '--track-color': track.accent,
    '--track-soft': track.accentSoft,
    '--track-deep': track.accentDeep,
  } as CSSProperties

  return (
    <button
      type="button"
      className="track-card"
      style={style}
      onClick={() => navigate(`/track/${track.key}`)}
      aria-label={`进入${track.name}赛道`}
    >
      <span className="track-card-topline" />
      <span className="track-card-head">
        <span className="track-card-index">{track.index}</span>
        <span className="track-card-icon">
          <Icon size={18} />
        </span>
      </span>
      <span className="track-card-title">
        <strong>{track.name}</strong>
        <em>{track.shortLabel}</em>
      </span>
      <span className="track-card-progress">
        <span className="track-card-bar">
          <i style={{ width: `${stats.progress}%` }} />
        </span>
        <span>
          {stats.done}/{stats.total}
        </span>
      </span>
      <span className="track-card-next">
        <CalendarDays size={13} />
        {next ? `${formatMonthDay(next.date)} · ${next.title}` : '尚未设置节点'}
      </span>
      <span className="track-card-arrow">
        <ArrowUpRight size={15} />
      </span>
    </button>
  )
}

function MiniMilestone({ milestone }: { milestone: Milestone }) {
  const track = getTrack(milestone.track)
  const date = parseDateKey(milestone.date)
  const distance = daysUntil(milestone.date)

  return (
    <div className="mini-milestone">
      <div className="mini-date">
        <strong>{date.getDate()}</strong>
        <span>{date.getMonth() + 1}月</span>
      </div>
      <span
        className="mini-milestone-dot"
        style={{ background: track.accent }}
        aria-hidden="true"
      />
      <div className="mini-milestone-copy">
        <span>{track.name}</span>
        <strong>{milestone.title}</strong>
      </div>
      <span className={`mini-relative ${distance === 0 ? 'today' : ''}`}>
        {relativeDayLabel(milestone.date)}
      </span>
    </div>
  )
}

export function Dashboard({ onOpenAi }: DashboardProps) {
  const { state, toggleTask } = useAppStore()
  const { user } = useAuth()
  const { primaryTrack } = usePrimaryTrack()
  const focusedState = primaryTrack
    ? {
        ...state,
        tasks: state.tasks.filter((task) => task.track === primaryTrack),
        milestones: state.milestones.filter((item) => item.track === primaryTrack),
      }
    : state
  const overall = getOverallStats(focusedState)
  const trackStats = getAllTrackStats(focusedState).filter(
    (item) => !primaryTrack || item.key === primaryTrack,
  )
  const focusTasks = getFocusTasks(state, 4, primaryTrack ?? undefined)
  const upcoming = getUpcomingMilestones(state, 4, primaryTrack ?? undefined)
  const nearest = upcoming[0]
  const now = new Date()
  const name = user?.displayName || user?.username || state.profile.name.trim() || '同学'
  const pendingTrackCount = new Set(focusTasks.map((task) => task.track)).size
  const todayClasses = sessionsOnDate(state.schedule ?? [], toDateKey())
  const inboxMessages = [...(state.inbox ?? [])].sort((a, b) =>
    (b.publishedAt ?? b.receivedAt).localeCompare(a.publishedAt ?? a.receivedAt),
  )
  const unreadInboxCount = inboxMessages.filter((message) => !message.read).length

  return (
    <div className="page home-page">
      <section className="home-hero">
        <div className="home-hero-copy">
          <div className="eyebrow">
            <span className="eyebrow-line" />
            {longTodayLabel(now)}
          </div>
          <h1>
            {greeting(now)}，{name}
            <br />
            <span className="serif-em">把选择，变成路径。</span>
          </h1>
          <p className="home-lead">
            {primaryTrack
              ? `当前主攻 ${trackLabel(primaryTrack)}。Agent 会读取档案、证据和课表，把目标变成可确认的下一步。`
              : '先选定一条主线，AI 会把它变成可确认、可执行的下一步。'}
          </p>
          <div className="home-hero-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() =>
                onOpenAi(
                  '请读取我的个人档案、个人台账、当前课程表和已确认计划，结合今天的时间，生成今天最值得推进的行动计划。请先检索和核对相关证据，给出 1-3 条可确认的学习任务提案，并说明为什么现在做这些。',
                )
              }
            >
              让 AI 生成今日行动计划
              <Sparkles size={16} />
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => navigate('/plan')}>
              查看已确认计划
              <ArrowRight size={16} />
            </button>
          </div>
          <div className="home-hero-meta">
            <span>
              <strong>{overall.pending}</strong> 项待办
            </span>
            <i />
            <span>
              <strong>{overall.dueThisWeek}</strong> 项本周到期
            </span>
            <i />
            <span>
              <strong>{trackStats.length}</strong> 条赛道
            </span>
          </div>
        </div>

        <div className="home-date-card">
          <span className="date-card-orbit date-card-orbit-one" />
          <span className="date-card-orbit date-card-orbit-two" />
          <div className="date-card-top">
            <span>{now.getFullYear()}</span>
            <span>今日</span>
          </div>
          <div className="date-card-day">
            {String(now.getDate()).padStart(2, '0')}
          </div>
          <div className="date-card-month">
            {now.getMonth() + 1} 月 · {['周日', '周一', '周二', '周三', '周四', '周五', '周六'][now.getDay()]}
          </div>
          <div className="date-card-divider" />
          <div className="date-card-next">
            <span className="date-card-label">距最近节点</span>
            {nearest ? (
              <>
                <strong>
                  {Math.max(0, daysUntil(nearest.date))}
                  <em>天</em>
                </strong>
                <p>{nearest.title}</p>
              </>
            ) : (
              <>
                <strong className="is-empty">—</strong>
                <p>先设置一个目标节点</p>
              </>
            )}
          </div>
        </div>
      </section>

      <div className="section-heading home-tracks-heading">
        <div>
          <span className="section-kicker">THREE PATHS</span>
          <h2>三条路，一套节奏</h2>
        </div>
        <p>把精力放在当前最重要的一条，其他路线保持可见。</p>
      </div>

      <section className="track-grid" aria-label="三大赛道">
        {trackStats.map((stats) => (
          <TrackCard key={stats.key} stats={stats} />
        ))}
      </section>

      <div className="dashboard-columns">
        <section className="panel focus-panel">
          <div className="panel-heading">
            <div>
              <span className="section-kicker">TODAY&apos;S FOCUS</span>
              <h2>今天先做这些</h2>
            </div>
            <span className="panel-heading-note">
              {pendingTrackCount > 0 ? `来自 ${pendingTrackCount} 条赛道` : '保持轻量'}
            </span>
          </div>
          {focusTasks.length > 0 ? (
            <>
              <div className="task-list">
                {focusTasks.map((task) => (
                  <TaskRow key={task.id} task={task} onToggle={toggleTask} compact />
                ))}
              </div>
              <button
                type="button"
                className="panel-link"
                onClick={() => navigate('/plan')}
              >
                查看全部计划
                <ArrowRight size={14} />
              </button>
            </>
          ) : (
            <div className="panel-empty">
              <CheckCircle2 size={26} />
              <p>今天的任务都完成了。给自己留一点空白。</p>
            </div>
          )}
        </section>

        <section className="panel timeline-panel">
          <div className="panel-heading">
            <div>
              <span className="section-kicker">UPCOMING</span>
              <h2>接下来的节点</h2>
            </div>
            <span className="panel-heading-note">
              {upcoming.length > 0 ? `最近 ${upcoming.length} 个` : '暂无'}
            </span>
          </div>
          {upcoming.length > 0 ? (
            <div className="mini-milestones">
              {upcoming.map((milestone) => (
                <MiniMilestone key={milestone.id} milestone={milestone} />
              ))}
            </div>
          ) : (
            <div className="panel-empty">
              <CalendarDays size={26} />
              <p>还没有近期节点，去赛道里看看阶段安排。</p>
            </div>
          )}
          {nearest && (
            <button
              type="button"
              className="panel-link"
              onClick={() => navigate(`/track/${nearest.track}`)}
            >
              查看「{getTrack(nearest.track).name}」路线
              <ArrowRight size={14} />
            </button>
          )}
        </section>
      </div>

      <div className="dashboard-today-grid">
        <section className="panel today-class-panel">
          <div className="panel-heading">
            <div>
              <span className="section-kicker">TODAY&apos;S CLASSES</span>
              <h2>今天课程</h2>
            </div>
            <span className="panel-heading-note">{todayClasses.length > 0 ? `${todayClasses.length} 节` : '无课'}</span>
          </div>
          {todayClasses.length > 0 ? (
            <div className="today-class-list">
              {todayClasses.map((session) => (
                <div key={session.id} className="today-class-row">
                  <span className="today-class-time">
                    {session.startTime}—{session.endTime}
                  </span>
                  <div>
                    <strong>{session.courseName}</strong>
                    <small>{[session.location, session.teacher].filter(Boolean).join(' · ') || '课程'}</small>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="panel-empty">
              <CalendarDays size={24} />
              <p>今天没有课，可以安排一段完整的学习时间。</p>
            </div>
          )}
          <button type="button" className="panel-link" onClick={() => navigate('/schedule')}>
            查看完整课表
            <ArrowRight size={14} />
          </button>
        </section>

        <section className="panel today-inbox-panel">
          <div className="panel-heading">
            <div>
              <span className="section-kicker">INBOX</span>
              <h2>收件箱</h2>
            </div>
            <span className="panel-heading-note">
              {unreadInboxCount > 0 ? `${unreadInboxCount} 条未读` : '已读完'}
            </span>
          </div>
          {inboxMessages.length > 0 ? (
            <div className="today-inbox-list">
              {inboxMessages.slice(0, 2).map((message) => (
                <button
                  key={message.id}
                  type="button"
                  className="today-inbox-row"
                  onClick={() => navigate('/inbox')}
                >
                  <Inbox size={14} />
                  <span>
                    <strong>{message.title}</strong>
                    <small>{message.sourceLabel || message.source}</small>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="panel-empty">
              <Inbox size={24} />
              <p>刷新收件箱，接收目标院校、考核标准和 CET 通知。</p>
            </div>
          )}
          <button type="button" className="panel-link" onClick={() => navigate('/inbox')}>
            打开收件箱
            <ArrowRight size={14} />
          </button>
        </section>
      </div>

      <section className="home-ai">
        <span className="home-ai-glow" />
        <div className="home-ai-mark">
          <Sparkles size={22} />
        </div>
        <div className="home-ai-copy">
          <span className="home-ai-kicker">QI TU AI · 规划副驾</span>
          <h2>把今天的任务，排成一个不费力的顺序。</h2>
          <p>它了解你的档案、任务和节点。带着一个具体问题来，会比“我该怎么办”更有用。</p>
        </div>
        <div className="home-ai-side">
          <button
            type="button"
            className="home-ai-prompt"
            onClick={() => onOpenAi('根据我当前的任务和节点，帮我安排今天接下来的 2 小时。')}
          >
            帮我安排今天的 2 小时
            <ArrowUpRight size={15} />
          </button>
          <button type="button" className="home-ai-open" onClick={() => onOpenAi()}>
             打开 Agent
            <span>
              <ArrowUpRight size={16} />
            </span>
          </button>
        </div>
      </section>
    </div>
  )
}
