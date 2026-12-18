import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronRight,
  CircleDot,
  Clock3,
  Sparkles,
  Wrench,
} from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import type { TrackKey } from '../../shared/types'
import { ComingSoonDialog } from '../components/ComingSoonDialog'
import { ProgressRing } from '../components/ProgressRing'
import { TaskRow } from '../components/TaskRow'
import { TRACK_MAP, type TrackTool } from '../data/tracks'
import {
  daysUntil,
  formatFullDate,
  parseDateKey,
  relativeDayLabel,
  toDateKey,
} from '../lib/date'
import { getFocusTasks, getTrackStats, getUpcomingMilestones } from '../lib/insights'
import { navigate } from '../lib/router'
import { useAppStore } from '../store/AppStore'

interface TrackPageProps {
  trackKey: TrackKey
  onOpenAi: (prompt?: string) => void
}

type TabKey = 'overview' | 'roadmap' | 'toolbox'

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'overview', label: '赛道总览' },
  { key: 'roadmap', label: '阶段路线' },
  { key: 'toolbox', label: '专属工具' },
]

export function TrackPage({ trackKey, onOpenAi }: TrackPageProps) {
  const { state, toggleTask, toggleMilestone } = useAppStore()
  const track = TRACK_MAP[trackKey]
  const stats = getTrackStats(state, trackKey)
  const pendingTasks = getFocusTasks(state, 99, trackKey)
  const upcoming = getUpcomingMilestones(state, 4, trackKey)
  const next = upcoming[0]
  const allMilestones = state.milestones
    .filter((milestone) => milestone.track === trackKey)
    .sort((a, b) => a.date.localeCompare(b.date))
  const completedMilestones = allMilestones.filter((milestone) => milestone.done).length

  const [tab, setTab] = useState<TabKey>('overview')
  const [selectedTool, setSelectedTool] = useState<TrackTool | null>(null)

  const style = {
    '--track-color': track.accent,
    '--track-soft': track.accentSoft,
    '--track-deep': track.accentDeep,
    '--track-rgb': track.accentRgb,
  } as CSSProperties

  const primaryTask = pendingTasks[0]
  const aiTipPrompt = primaryTask
    ? `帮我把「${primaryTask.title}」拆成今天 25 分钟能开始的一步。`
    : '帮我梳理这个赛道接下来最重要的三件事。'

  return (
    <div className="page track-page" style={style}>
      <div className="page-breadcrumb">
        <button type="button" onClick={() => navigate('/')}>
          总览
        </button>
        <ChevronRight size={12} />
        <span>三大赛道</span>
        <ChevronRight size={12} />
        <strong>{track.name}</strong>
      </div>

      <section className="track-hero">
        <div className="track-hero-main">
          <span className="track-hero-number">{track.index}</span>
          <div className="track-hero-copy">
            <span className="track-en">{track.english}</span>
            <h1>
              {track.name}
              <em>{track.shortLabel}</em>
            </h1>
            <p className="track-tagline">{track.tagline}</p>
            <p className="track-description">{track.description}</p>
            <div className="track-keywords">
              {track.keywords.map((keyword) => (
                <span key={keyword}>{keyword}</span>
              ))}
            </div>
          </div>
        </div>
        <div className="track-hero-side">
          <ProgressRing value={stats.progress} color={track.accent} size={112} />
          <div className="track-hero-side-copy">
            <span>已完成的行动</span>
            <strong>
              {stats.done}
              <em> / {stats.total}</em>
            </strong>
            <p>{stats.pending > 0 ? `${stats.pending} 项等待推进` : '当前任务已清空'}</p>
          </div>
        </div>
      </section>

      <div className="track-meta-strip">
        <div className="track-meta-item">
          <CalendarDays size={16} />
          <span>
            <em>下一节点</em>
            <strong>{next ? next.title : '还没有近期节点'}</strong>
          </span>
          <small>{next ? `${formatFullDate(next.date)} · ${relativeDayLabel(next.date)}` : '在路线图里查看阶段安排'}</small>
        </div>
        <div className="track-meta-divider" />
        <div className="track-meta-item">
          <Clock3 size={16} />
          <span>
            <em>最近一项待办</em>
            <strong>{primaryTask ? primaryTask.title : '暂时没有待办'}</strong>
          </span>
          <small>{primaryTask ? `${relativeDayLabel(primaryTask.dueDate)}到期` : '保持一点余量'}</small>
        </div>
        <div className="track-meta-divider" />
        <div className="track-meta-item">
          <CircleDot size={16} />
          <span>
            <em>路线完成度</em>
            <strong>
              {completedMilestones} / {allMilestones.length} 个节点
            </strong>
          </span>
          <button type="button" onClick={() => setTab('roadmap')}>
            查看路线
            <ArrowRight size={13} />
          </button>
        </div>
      </div>

      <div className="track-tabs" role="tablist" aria-label={`${track.name}页面切换`}>
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            className={tab === item.key ? 'active' : ''}
            onClick={() => setTab(item.key)}
            data-tab={item.key}
          >
            {item.label}
            {item.key === 'overview' && <span>{pendingTasks.length}</span>}
            {item.key === 'roadmap' && <span>{allMilestones.length}</span>}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="track-overview">
          <section className="panel track-actions-panel">
            <div className="panel-heading">
              <div>
                <span className="section-kicker">NEXT ACTIONS</span>
                <h2>当前行动</h2>
              </div>
              <button type="button" className="panel-text-button" onClick={() => navigate('/plan')}>
                计划中心
                <ArrowRight size={13} />
              </button>
            </div>
            {pendingTasks.length > 0 ? (
              <div className="task-list">
                {pendingTasks.slice(0, 6).map((task) => (
                  <TaskRow key={task.id} task={task} onToggle={toggleTask} />
                ))}
              </div>
            ) : (
              <div className="panel-empty">
                <Check size={24} />
                <p>这条赛道的待办已经清空，去路线图看看下一个节点。</p>
              </div>
            )}
          </section>

          <div className="track-side">
            <section className="next-node-card">
              <span className="next-node-label">
                <CalendarDays size={13} />
                NEXT MILESTONE
              </span>
              {next ? (
                <>
                  <div className="next-node-date">
                    {String(parseDateKey(next.date).getDate()).padStart(2, '0')}
                    <span>
                      {parseDateKey(next.date).getMonth() + 1}月
                      <br />
                      {relativeDayLabel(next.date)}
                    </span>
                  </div>
                  <h3>{next.title}</h3>
                  {next.note && <p>{next.note}</p>}
                  <button type="button" onClick={() => setTab('roadmap')}>
                    查看完整路线
                    <ArrowRight size={14} />
                  </button>
                </>
              ) : (
                <>
                  <div className="next-node-empty">—</div>
                  <h3>近期还没有节点</h3>
                  <p>去路线图看看更远的安排，或先在计划中心补一项行动。</p>
                </>
              )}
            </section>

            <section className="panel ai-tip-card">
              <span className="ai-tip-icon">
                <Sparkles size={17} />
              </span>
              <span className="section-kicker">AI COACH</span>
              <h3>不知道从哪开始？</h3>
              <p>
                {primaryTask
                  ? `先把「${primaryTask.title}」变成今天能完成的一小步。`
                  : '让 AI 帮你检查这条赛道接下来的优先级。'}
              </p>
              <button type="button" className="ai-tip-button" onClick={() => onOpenAi(aiTipPrompt)}>
                让 AI 拆解
                <ArrowUpRight size={15} />
              </button>
            </section>
          </div>

          <section className="resource-section">
            <div className="section-heading resource-heading">
              <div>
                <span className="section-kicker">SOURCES</span>
                <h2>信息源与提醒</h2>
              </div>
              <p>信息只作索引，具体条件和时间请回到官方通知核对。</p>
            </div>
            <div className="resource-grid">
              {track.resources.map((resource) => (
                <div className="resource-card" key={resource.label}>
                  <span className="resource-source">{resource.source}</span>
                  <h3>{resource.label}</h3>
                  <p>{resource.note}</p>
                  <span className="resource-foot">以官方最新发布为准</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === 'roadmap' && (
        <section className="panel roadmap-panel">
          <div className="panel-heading">
            <div>
              <span className="section-kicker">ROADMAP</span>
              <h2>阶段路线</h2>
            </div>
            <span className="panel-heading-note">
              已完成 {completedMilestones} / {allMilestones.length} 个节点
            </span>
          </div>
          <p className="roadmap-hint">勾选节点可更新完成状态；新增与编辑节点会在后续版本开放。</p>
          <div className="roadmap-list">
            {allMilestones.map((milestone) => {
              const date = parseDateKey(milestone.date)
              const distance = daysUntil(milestone.date)
              const overdue = !milestone.done && milestone.date < toDateKey()
              return (
                <div
                  key={milestone.id}
                  className={`roadmap-item ${milestone.done ? 'is-done' : ''} ${overdue ? 'is-overdue' : ''}`}
                >
                  <div className="roadmap-date">
                    <strong>{String(date.getDate()).padStart(2, '0')}</strong>
                    <span>{date.getMonth() + 1}月</span>
                  </div>
                  <div className="roadmap-rail">
                    <span className="roadmap-dot">
                      {milestone.done && <Check size={12} strokeWidth={3} />}
                    </span>
                  </div>
                  <div className="roadmap-content">
                    <span className="roadmap-status">
                      {milestone.done
                        ? '已完成'
                        : overdue
                          ? '已过期'
                          : distance === 0
                            ? '今天'
                            : `${distance} 天后`}
                    </span>
                    <h3>{milestone.title}</h3>
                    {milestone.note && <p>{milestone.note}</p>}
                  </div>
                  <button
                    type="button"
                    className={`roadmap-toggle ${milestone.done ? 'is-done' : ''}`}
                    onClick={() => toggleMilestone(milestone.id)}
                  >
                    {milestone.done ? '恢复未完成' : '标记完成'}
                  </button>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {tab === 'toolbox' && (
        <div className="toolbox">
          <div className="toolbox-intro">
            <div>
              <span className="section-kicker">TOOLBOX</span>
              <h2>{track.name}专属工具</h2>
              <p>
                当前版本先把数据和导航框架搭好。工具会随版本逐个点亮，现在可以先让 AI 帮你走一遍思路。
              </p>
            </div>
            <button
              type="button"
              className="toolbox-ai-card"
              onClick={() => onOpenAi(aiTipPrompt)}
            >
              <span className="toolbox-ai-icon">
                <Sparkles size={20} />
              </span>
              <span className="toolbox-ai-copy">
                <em>现在可用</em>
                <strong>升学冲刺 Agent</strong>
                <span>结合档案、时间与目标院校给出下一步</span>
              </span>
              <ArrowUpRight size={18} />
            </button>
          </div>

          <div className="tool-grid">
            {track.tools.map((tool) => {
              const Icon = tool.icon
              return (
                <button
                  key={tool.id}
                  type="button"
                  className="tool-card"
                  onClick={() => setSelectedTool(tool)}
                >
                  <span className="tool-card-top">
                    <span className="tool-card-icon">
                      <Icon size={20} />
                    </span>
                    <span className="tool-soon">
                      <Wrench size={11} />
                      即将开放
                    </span>
                  </span>
                  <h3>{tool.name}</h3>
                  <p>{tool.description}</p>
                  <span className="tool-card-link">
                    查看规划
                    <ArrowUpRight size={14} />
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {selectedTool && (
        <ComingSoonDialog
          tool={selectedTool}
          track={track}
          onAskAi={onOpenAi}
          onClose={() => setSelectedTool(null)}
        />
      )}
    </div>
  )
}
