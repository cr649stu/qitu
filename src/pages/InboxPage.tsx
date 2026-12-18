import {
  Bot,
  CheckCheck,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Inbox,
  Loader2,
  ListPlus,
  Mail,
  MailOpen,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { InboxCategory, InboxMessage } from '../../shared/types'
import { useAuth } from '../auth/AuthContext'
import { inboxApi } from '../lib/api'
import { makeId } from '../lib/id'
import { usePrimaryTrack } from '../lib/primaryTrack'
import { navigate } from '../lib/router'
import { reviewInboxMessages } from '../lib/inboxAgent'
import {
  hasAutomationCapacity,
  normalizeAgentAutomation,
  recordAutomationSuccess,
} from '../lib/agentAutomation'
import { useAppStore } from '../store/AppStore'

type InboxFilter = 'all' | 'unread' | InboxCategory

const CATEGORY_LABELS: Record<InboxCategory, string> = {
  school: '目标院校',
  assessment: '考核标准',
  academic: '教务课程',
  competition: '竞赛项目',
  award: '奖助评优',
  career: '就业公招',
  cet: '语言考试',
  qq: 'QQ 课程群',
  manual: '手动',
}

const FILTERS: Array<{ key: InboxFilter; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'unread', label: '未读' },
  { key: 'academic', label: '教务课程' },
  { key: 'school', label: '目标院校' },
  { key: 'competition', label: '竞赛项目' },
  { key: 'award', label: '奖助评优' },
  { key: 'career', label: '就业公招' },
  { key: 'cet', label: '语言考试' },
  { key: 'assessment', label: '考核标准' },
  { key: 'qq', label: 'QQ 课程群' },
  { key: 'manual', label: '手动' },
]

function formatTime(value: string | undefined): string {
  if (!value) return ''
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10)
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value.slice(0, 16)
  return `${date.getMonth() + 1}/${date.getDate()} ${String(date.getHours()).padStart(2, '0')}:${String(
    date.getMinutes(),
  ).padStart(2, '0')}`
}

function sourceLabel(message: InboxMessage): string {
  return message.sourceLabel || message.source
}

export function InboxPage() {
  const {
    state,
    addInboxMessages,
    addTask,
    setInboxRead,
    markAllInboxRead,
    deleteInboxMessage,
    updateInboxMessage,
    updateAgentAutomation,
  } = useAppStore()
  const { primaryTrack } = usePrimaryTrack()
  const { user } = useAuth()
  const messages = state.inbox ?? []
  const [filter, setFilter] = useState<InboxFilter>('all')
  const [query, setQuery] = useState('')
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({})
  const [refreshing, setRefreshing] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [refreshErrors, setRefreshErrors] = useState<string[]>([])
  const [composerOpen, setComposerOpen] = useState(false)
  const [editingDeadlineId, setEditingDeadlineId] = useState<string | null>(null)
  const [deadlineDraft, setDeadlineDraft] = useState('')
  const [agentBusy, setAgentBusy] = useState(false)
  const [draft, setDraft] = useState({
    title: '',
    body: '',
    category: 'manual' as InboxCategory,
    url: '',
    deadline: '',
  })
  const autoRefreshed = useRef(false)

  const unreadCount = messages.filter((message) => !message.read).length
  const visibleMessages = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    let filtered =
      filter === 'all'
        ? messages
        : filter === 'unread'
          ? messages.filter((message) => !message.read)
          : messages.filter((message) => message.category === filter)
    if (normalizedQuery) {
      filtered = filtered.filter((message) =>
        `${message.title} ${message.body} ${sourceLabel(message)}`.toLowerCase().includes(normalizedQuery),
      )
    }
    return [...filtered].sort((a, b) =>
      (b.publishedAt ?? b.receivedAt).localeCompare(a.publishedAt ?? a.receivedAt),
    )
  }, [filter, messages, query])

  const counts = useMemo(() => {
    const result: Record<InboxFilter, number> = {
      all: messages.length,
      unread: 0,
      school: 0,
      assessment: 0,
      academic: 0,
      competition: 0,
      award: 0,
      career: 0,
      cet: 0,
      qq: 0,
      manual: 0,
    }
    for (const message of messages) result[message.category] += 1
    result.unread = messages.filter((message) => !message.read).length
    return result
  }, [messages])
  const targetYear =
    user?.profile?.graduationYear ?? (Number(state.profile.targetYear) || new Date().getFullYear())
  const pendingAgentMessages = messages.filter(
    (message) => !message.agentReviewedAt || message.agentError,
  )

  function applyAgentReview(
    targets: InboxMessage[],
    review: Awaited<ReturnType<typeof reviewInboxMessages>>,
  ) {
    const reviewedAt = new Date().toISOString()
    for (const message of targets) {
      updateInboxMessage(message.id, {
        agentRunId: review.run.id,
        agentSummary: review.summary,
        agentNeedsPlan: review.needsPlan,
        agentReviewedAt: reviewedAt,
        agentError: undefined,
        agentAutoAppliedCount: undefined,
      })
    }
    window.dispatchEvent(new Event('qitu:agent-run-created'))
  }

  async function judgeMessages(targets: InboxMessage[], silent = false): Promise<boolean> {
    if (targets.length === 0 || agentBusy) return false
    if (!primaryTrack) {
      if (!silent) setError('请先在 Agent 页选择主攻目标，再让它判断收件箱。')
      return false
    }
    setAgentBusy(true)
    if (!silent) setStatus(`Agent 正在判断 ${targets.length} 条消息…`)
    try {
      const review = await reviewInboxMessages(targets, state, primaryTrack, targetYear)
      applyAgentReview(targets, review)
      window.dispatchEvent(new Event('qitu:agent-run-created'))
      setError('')
      setStatus(
        review.needsPlan
          ? `Agent 判断：建议新增 ${review.run.proposals.length} 项学习计划，可打开 Agent 查看并确认。`
          : 'Agent 判断：这些消息暂时不需要新增学习计划。',
      )
      return true
    } catch (caught) {
      const messageText = (caught as Error).message || 'Agent 判断失败。'
      for (const message of targets) {
        updateInboxMessage(message.id, { agentError: messageText })
      }
      if (!silent) setError(messageText)
      return false
    } finally {
      setAgentBusy(false)
    }
  }

  async function maybeJudgeFresh(targets: InboxMessage[], silent = false) {
    if (targets.length === 0) return
    const settings = normalizeAgentAutomation(state.agentAutomation)
    if (!settings.inboxTriage || !hasAutomationCapacity(settings)) return
    try {
      const config = await window.qitu.ai.getConfig()
      if (!config.hasApiKey) return
    } catch {
      return
    }
    const succeeded = await judgeMessages(targets, silent)
    if (!succeeded) return
    const nextSettings = recordAutomationSuccess(
      normalizeAgentAutomation(state.agentAutomation),
      'inboxTriage',
      new Date(),
    )
    updateAgentAutomation({
      lastRuns: nextSettings.lastRuns,
      runTimestamps: nextSettings.runTimestamps,
    })
  }

  function openComposerFor(category: InboxCategory) {
    setDraft((previous) => ({ ...previous, category }))
    setComposerOpen(true)
    setError('')
  }

  async function refreshInbox() {
    setRefreshing(true)
    setError('')
    setRefreshErrors([])
    setStatus('正在检查目标院校官网、本科生院、学工部、创业学院、校内知识库和 CET 考试动态…')
    try {
      const response = await inboxApi.refresh()
      const existing = new Set(messages.map((message) => message.id))
      const freshMessages = response.messages.filter((message) => !existing.has(message.id))
      const newCount = freshMessages.length
      addInboxMessages(response.messages)
      setRefreshErrors(response.errors.slice(0, 4))
      setStatus(
        newCount > 0
          ? `已更新：新增 ${newCount} 条消息，当前共 ${existing.size + newCount} 条。`
          : '检查完成，目前没有新消息。',
      )
      void maybeJudgeFresh(freshMessages, true)
    } catch (caught) {
      setError((caught as Error).message || '刷新收件箱失败。')
    } finally {
      setRefreshing(false)
    }
  }

  useEffect(() => {
    if (autoRefreshed.current) return
    autoRefreshed.current = true
    if (messages.length === 0) void refreshInbox()
    // 只在首次打开空收件箱时自动检查；之后由用户点击刷新。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function openMessage(message: InboxMessage) {
    setInboxRead(message.id, true)
    if (message.url) void window.qitu.app.openExternal(message.url)
  }

  function startDeadlineEdit(message: InboxMessage) {
    setEditingDeadlineId(message.id)
    setDeadlineDraft(message.deadline ?? '')
    setError('')
  }

  function saveDeadline(message: InboxMessage) {
    updateInboxMessage(message.id, {
      deadline: deadlineDraft || undefined,
      deadlineSource: deadlineDraft ? 'manual' : undefined,
    })
    setEditingDeadlineId(null)
    setStatus(deadlineDraft ? `已设置截止时间：${deadlineDraft}` : '已清除截止时间。')
  }

  function addMessageToPlan(message: InboxMessage) {
    if (!message.deadline) {
      setError('先为这条消息设置截止时间，再加入计划。')
      return
    }
    const taskId = addTask({
      title: message.title.slice(0, 120),
      track: primaryTrack ?? 'baoyan',
      dueDate: message.deadline,
      priority: 'high',
    })
    if (!taskId) {
      setError('加入计划失败，请重试。')
      return
    }
    updateInboxMessage(message.id, { linkedTaskId: taskId, read: true })
    setError('')
    setStatus('已把这条消息加入计划中心，截止日期已带入任务。')
  }

  function addManualMessage() {
    const title = draft.title.trim() || draft.body.trim().split(/\r?\n/)[0]?.trim().slice(0, 80) || ''
    const body = draft.body.trim()
    if (!title) {
      setError('写一句标题，或粘贴一段消息正文。')
      return
    }
    setError('')
    const message: InboxMessage = {
      id: makeId('inbox'),
      title: title.slice(0, 200),
      body: body.slice(0, 4000),
      category: draft.category,
      source: draft.category === 'qq' ? 'qq-group' : 'manual',
      sourceLabel: draft.category === 'qq' ? 'QQ 课程群（手动粘贴）' : '手动添加',
      ...(draft.url.trim() ? { url: draft.url.trim() } : {}),
      ...(draft.deadline ? { deadline: draft.deadline, deadlineSource: 'manual' as const } : {}),
      receivedAt: new Date().toISOString(),
      read: false,
    }
    addInboxMessages([message])
    setDraft({ title: '', body: '', category: 'manual', url: '', deadline: '' })
    setComposerOpen(false)
    setStatus('消息已收进收件箱。')
    void maybeJudgeFresh([message])
  }

  return (
    <div className="page inbox-page">
      <header className="page-header">
        <div>
          <span className="section-kicker">INBOX</span>
          <h1>该知道的事，会自己来。</h1>
          <p className="page-lead">
            目标院校、教务课程、竞赛项目、奖助评优和语言考试动态会集中收在这里；就业公招、QQ 课程群和老师通知可以手动粘贴。
          </p>
        </div>
        <div className="inbox-header-actions">
          <button type="button" className="btn btn-ghost" onClick={() => setComposerOpen((value) => !value)}>
            <Plus size={15} />
            写消息
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void refreshInbox()}
            disabled={refreshing}
          >
            {refreshing ? <Loader2 size={15} className="is-spinning" /> : <RefreshCw size={15} />}
            刷新收件箱
          </button>
        </div>
      </header>

      <div className="inbox-overview">
        <div className="inbox-overview-count">
          <span className="section-kicker">UNREAD</span>
          <strong>{unreadCount}</strong>
          <span>条未读</span>
        </div>
        <div className="inbox-overview-copy">
          <strong>消息来源</strong>
          <p>
            目标院校研究生招生官网 · 武汉理工大学本科生院 / 学工部 / 创业学院通知 · 本地知识库考核参考 ·
            中国教育考试网 CET · 就业与 QQ 信息手动补充
          </p>
        </div>
        <div className="inbox-overview-sources">
          <span>目标院校</span>
          <span>教务课程</span>
          <span>竞赛项目</span>
          <span>奖助评优</span>
          <span>就业公招</span>
          <span>语言考试</span>
          <span>考核标准</span>
          <span>QQ 群</span>
        </div>
      </div>

      <div className="inbox-qq-note">
        <div>
          <strong>关于 QQ 课程群</strong>
          <p>
            暂不自动读取 QQ 群消息：QQ 没有公开的群消息读取接口，直接登录或抓取也会有账号风险。
            可以把群通知复制到右上角「写消息」里，分类选择「QQ 课程群」。
          </p>
        </div>
        <button type="button" className="inbox-qq-action" onClick={() => openComposerFor('qq')}>
          <Plus size={13} />
          粘贴群通知
        </button>
      </div>

      <div className="inbox-qq-note">
        <div>
          <strong>关于就业与公招</strong>
          <p>
            学校就业信息网需要校内登录态，启途不保存就业网站账号。可以把校招、公招、考编通知复制到「写消息」，
            分类选择「就业公招」；AI 会判断它是否影响当前计划。
          </p>
        </div>
        <button type="button" className="inbox-qq-action" onClick={() => openComposerFor('career')}>
          <Plus size={13} />
          添加就业信息
        </button>
      </div>

      {composerOpen && (
        <section className="panel inbox-composer">
          <div className="inbox-composer-head">
            <div>
              <span className="section-kicker">NEW MESSAGE</span>
              <h2>收一条消息</h2>
            </div>
            <button type="button" className="btn btn-ghost" onClick={() => setComposerOpen(false)}>
              收起
            </button>
          </div>
          <form
            className="inbox-form"
            onSubmit={(event) => {
              event.preventDefault()
              addManualMessage()
            }}
          >
            <div className="form-row">
              <label className="field">
                <span>标题</span>
                <input
                  value={draft.title}
                  onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                  placeholder="例如：经济学院推免考核补充说明，或一条校招通知"
                  maxLength={200}
                />
              </label>
              <label className="field">
                <span>分类</span>
                <select
                  value={draft.category}
                  onChange={(event) =>
                    setDraft({ ...draft, category: event.target.value as InboxCategory })
                  }
                >
                  {FILTERS.filter((item) => item.key !== 'all' && item.key !== 'unread').map((item) => (
                    <option key={item.key} value={item.key}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="field">
              <span>正文</span>
              <textarea
                rows={4}
                value={draft.body}
                onChange={(event) => setDraft({ ...draft, body: event.target.value })}
                placeholder="把 QQ 课程群通知、就业信息或老师发的信息粘贴到这里。"
                maxLength={4000}
              />
            </label>
            <div className="form-row">
              <label className="field">
                <span>原文链接（选填）</span>
                <input
                  type="url"
                  value={draft.url}
                  onChange={(event) => setDraft({ ...draft, url: event.target.value })}
                  placeholder="https://..."
                />
              </label>
              <label className="field">
                <span>截止日期（选填）</span>
                <input
                  type="date"
                  value={draft.deadline}
                  onChange={(event) => setDraft({ ...draft, deadline: event.target.value })}
                />
              </label>
            </div>
            <div className="inbox-form-actions">
              <span>
                {draft.category === 'qq'
                  ? '保存后来源会标记为 QQ 课程群（手动粘贴）。'
                  : draft.category === 'career'
                    ? '保存后来源会标记为手动添加；就业公招信息不自动抓取。'
                  : '保存后会进入对应分类。'}
              </span>
              <button type="submit" className="btn btn-primary">
                收进收件箱
              </button>
            </div>
          </form>
        </section>
      )}

      {(status || error || refreshErrors.length > 0) && (
        <div className="inbox-feedback">
          {status && <p>{status}</p>}
          {error && <p className="is-error">{error}</p>}
          {refreshErrors.length > 0 && (
            <p className="is-warning">
              部分来源未更新：{refreshErrors.join('；')}
            </p>
          )}
        </div>
      )}

      <section className="inbox-agent-review">
        <span className="inbox-agent-review-icon">
          <Bot size={17} />
        </span>
        <div className="inbox-agent-review-copy">
          <strong>让 Agent 判断这些消息是否需要加入学习计划</strong>
          <p>
            收到新消息时会自动判断；收件箱触发的提案始终需要你确认，不会自动写入计划。
          </p>
        </div>
        <button
          type="button"
          className="btn btn-soft"
          onClick={() => void judgeMessages(pendingAgentMessages)}
          disabled={agentBusy || pendingAgentMessages.length === 0}
        >
          {agentBusy ? <Loader2 size={14} className="is-spinning" /> : <Bot size={14} />}
          {pendingAgentMessages.length > 0
            ? `判断 ${pendingAgentMessages.length} 条消息`
            : '消息已判断'}
        </button>
      </section>

      <div className="inbox-toolbar">
        <div className="inbox-filters" role="tablist" aria-label="消息分类">
          {FILTERS.map((item) => (
            <button
              key={item.key}
              type="button"
              className={filter === item.key ? 'is-active' : ''}
              onClick={() => setFilter(item.key)}
              role="tab"
              aria-selected={filter === item.key}
            >
              {item.label}
              <span>{counts[item.key]}</span>
            </button>
          ))}
        </div>
        <div className="inbox-toolbar-right">
          <label className="inbox-search">
            <Search size={14} />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索标题、正文或来源"
              aria-label="搜索收件箱"
            />
          </label>
          <button
            type="button"
            className="inbox-mark-all"
            onClick={markAllInboxRead}
            disabled={unreadCount === 0}
          >
            <CheckCheck size={14} />
            全部已读
          </button>
        </div>
      </div>

      {visibleMessages.length === 0 ? (
        <div className="inbox-empty">
          <Inbox size={30} />
          <h2>{messages.length === 0 ? '收件箱还是空的。' : '这个分类还没有消息。'}</h2>
          <p>
            {messages.length === 0
              ? '刷新一次，读取目标院校、校内教务、竞赛、奖助、语言考试动态；也可以手动粘贴通知。'
              : '切换其他分类，或者用「写消息」添加一条。'}
          </p>
          {messages.length === 0 && (
            <button
              type="button"
              className="btn btn-soft"
              onClick={() => void refreshInbox()}
              disabled={refreshing}
            >
              {refreshing ? <Loader2 size={14} className="is-spinning" /> : <RefreshCw size={14} />}
              刷新收件箱
            </button>
          )}
        </div>
      ) : (
        <div className="inbox-list">
          {visibleMessages.map((message) => (
            <article
              key={message.id}
              className={`inbox-message ${message.read ? '' : 'is-unread'} is-${message.category}`}
            >
              <header className="inbox-message-head">
                <div className="inbox-message-meta">
                  {!message.read && <i className="inbox-unread-dot" />}
                  <span className={`inbox-category is-${message.category}`}>
                    {CATEGORY_LABELS[message.category]}
                  </span>
                  <span>{sourceLabel(message)}</span>
                  {message.deadline && (
                    <span className={`inbox-deadline ${message.deadlineSource === 'auto' ? 'is-auto' : ''}`}>
                      <CalendarClock size={12} />
                      截止 {message.deadline}
                      {message.deadlineSource === 'auto' ? '（自动识别）' : ''}
                    </span>
                  )}
                  {message.agentReviewedAt && (
                    <span
                      className={`inbox-agent-badge ${message.agentNeedsPlan ? 'is-plan' : ''}`}
                      title={message.agentSummary}
                    >
                      <Bot size={12} />
                      {message.agentAutoAppliedCount
                        ? `Agent：已自动写入 ${message.agentAutoAppliedCount} 项`
                        : message.agentNeedsPlan
                          ? 'Agent：建议新增计划'
                          : 'Agent：无需新增'}
                    </span>
                  )}
                  {message.agentError && (
                    <span className="inbox-agent-badge is-error" title={message.agentError}>
                      Agent 判断失败
                    </span>
                  )}
                </div>
                <time>{formatTime(message.publishedAt ?? message.receivedAt)}</time>
              </header>
              <h2>{message.title}</h2>
              {message.body && (
                <p className={message.body.length > 180 && !expandedIds[message.id] ? 'is-clamped' : ''}>
                  {message.body}
                </p>
              )}
              {editingDeadlineId === message.id && (
                <div className="inbox-deadline-editor">
                  <input
                    type="date"
                    value={deadlineDraft}
                    onChange={(event) => setDeadlineDraft(event.target.value)}
                    aria-label="设置消息截止日期"
                  />
                  <button type="button" className="btn btn-soft" onClick={() => saveDeadline(message)}>
                    保存截止日期
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => setEditingDeadlineId(null)}>
                    取消
                  </button>
                </div>
              )}
              <footer className="inbox-message-actions">
                {message.agentRunId && (
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        sessionStorage.setItem('qitu.agent.runId', message.agentRunId ?? '')
                      } catch {
                        // 存储不可用时仍进入 Agent 页面。
                      }
                      navigate('/agent')
                    }}
                  >
                    <Bot size={13} />
                    {message.agentNeedsPlan ? '查看 Agent 建议' : '查看判断'}
                  </button>
                )}
                {message.url && (
                  <button type="button" onClick={() => openMessage(message)}>
                    <ExternalLink size={13} />
                    打开原文
                  </button>
                )}
                {message.body.length > 180 && (
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedIds((previous) => ({
                        ...previous,
                        [message.id]: !previous[message.id],
                      }))
                    }
                  >
                    {expandedIds[message.id] ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    {expandedIds[message.id] ? '收起正文' : '展开全文'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => startDeadlineEdit(message)}
                >
                  <CalendarClock size={13} />
                  {message.deadline ? '改截止' : '设截止'}
                </button>
                {message.linkedTaskId ? (
                  <span className="inbox-linked">
                    <ListPlus size={13} />
                    已加入计划
                  </span>
                ) : (
                  message.deadline && (
                    <button type="button" onClick={() => addMessageToPlan(message)}>
                      <ListPlus size={13} />
                      加入计划
                    </button>
                  )
                )}
                <button
                  type="button"
                  onClick={() => setInboxRead(message.id, !message.read)}
                >
                  {message.read ? <Mail size={13} /> : <MailOpen size={13} />}
                  {message.read ? '标为未读' : '标为已读'}
                </button>
                <button
                  type="button"
                  className="is-danger"
                  onClick={() => deleteInboxMessage(message.id)}
                >
                  <Trash2 size={13} />
                  删除
                </button>
              </footer>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
