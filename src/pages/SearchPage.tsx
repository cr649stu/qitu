import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  FileText,
  Inbox,
  Milestone,
  Search,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { getTrack } from '../data/tracks'
import { useAuth } from '../auth/AuthContext'
import { navigate } from '../lib/router'
import { useAppStore } from '../store/AppStore'

type SearchResultKind = 'task' | 'milestone' | 'class' | 'inbox' | 'material'

interface SearchResult {
  id: string
  kind: SearchResultKind
  title: string
  meta: string
  snippet: string
  route: string
}

const KIND_LABEL: Record<SearchResultKind, string> = {
  task: '任务',
  milestone: '长期节点',
  class: '课程',
  inbox: '收件箱',
  material: '材料',
}

function match(value: string | undefined, query: string): boolean {
  return Boolean(value && value.toLowerCase().includes(query))
}

export function SearchPage() {
  const { state } = useAppStore()
  const { user } = useAuth()
  const [query, setQuery] = useState('')
  const normalized = query.trim().toLowerCase()

  const results = useMemo<SearchResult[]>(() => {
    if (!normalized) return []
    const found: SearchResult[] = []
    for (const task of state.tasks) {
      if (!match(task.title, normalized)) continue
      found.push({
        id: `task-${task.id}`,
        kind: 'task',
        title: task.title,
        meta: `${getTrack(task.track).name} · ${task.dueDate}`,
        snippet: task.startTime ? `${task.startTime}${task.endTime ? `—${task.endTime}` : ''}` : '计划任务',
        route: '/plan',
      })
    }
    for (const milestone of state.milestones) {
      if (!match(milestone.title, normalized) && !match(milestone.note, normalized)) continue
      found.push({
        id: `milestone-${milestone.id}`,
        kind: 'milestone',
        title: milestone.title,
        meta: `${getTrack(milestone.track).name} · ${milestone.date}`,
        snippet: milestone.note || '长期节点',
        route: '/plan',
      })
    }
    for (const session of state.schedule ?? []) {
      if (
        !match(session.courseName, normalized) &&
        !match(session.teacher, normalized) &&
        !match(session.location, normalized)
      ) {
        continue
      }
      found.push({
        id: `class-${session.id}`,
        kind: 'class',
        title: session.courseName,
        meta: `周${session.dayOfWeek} · ${session.startTime}—${session.endTime}`,
        snippet: [session.location, session.teacher].filter(Boolean).join(' · ') || '课程表',
        route: '/schedule',
      })
    }
    for (const message of state.inbox ?? []) {
      if (!match(message.title, normalized) && !match(message.body, normalized)) continue
      found.push({
        id: `inbox-${message.id}`,
        kind: 'inbox',
        title: message.title,
        meta: message.sourceLabel || message.source,
        snippet: message.body,
        route: '/inbox',
      })
    }
    for (const material of user?.profile?.ledger?.materials ?? []) {
      if (!match(material.name, normalized) && !match(material.text, normalized)) continue
      found.push({
        id: `material-${material.id}`,
        kind: 'material',
        title: material.name,
        meta: '个人材料',
        snippet: material.text?.slice(0, 140) || '材料库',
        route: '/materials',
      })
    }
    return found.slice(0, 80)
  }, [normalized, state.inbox, state.milestones, state.schedule, state.tasks, user])

  const grouped = useMemo(() => {
    const groups: Record<SearchResultKind, SearchResult[]> = {
      task: [],
      milestone: [],
      class: [],
      inbox: [],
      material: [],
    }
    for (const result of results) groups[result.kind].push(result)
    return groups
  }, [results])

  return (
    <div className="page search-page">
      <header className="page-header">
        <div>
          <span className="section-kicker">SEARCH</span>
          <h1>全局搜索。</h1>
          <p className="page-lead">任务、长期节点、课程、收件箱和个人材料，都能在一个地方找。</p>
        </div>
      </header>

      <div className="search-box">
        <Search size={20} />
        <input
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索任务、课程、考核标准、四六级通知、材料……"
          aria-label="全局搜索"
        />
        {query && (
          <button type="button" onClick={() => setQuery('')}>
            清空
          </button>
        )}
      </div>

      {!normalized ? (
        <div className="search-hint">
          <p>输入关键词开始搜索。也可以随时按 Ctrl + K 打开这里。</p>
        </div>
      ) : results.length === 0 ? (
        <div className="search-empty">
          <Search size={28} />
          <h2>没有找到「{query.trim()}」</h2>
          <p>换一个更短的关键词，或试试课程名、院校名、考试名称。</p>
        </div>
      ) : (
        <div className="search-results">
          {(['task', 'milestone', 'class', 'inbox', 'material'] as SearchResultKind[]).map(
            (kind) =>
              grouped[kind].length > 0 && (
                <section key={kind} className="search-group">
                  <div className="search-group-head">
                    <h2>{KIND_LABEL[kind]}</h2>
                    <span>{grouped[kind].length}</span>
                  </div>
                  <div className="search-result-list">
                    {grouped[kind].map((result) => (
                      <button
                        key={result.id}
                        type="button"
                        className="search-result"
                        onClick={() => navigate(result.route)}
                      >
                        <span className="search-result-icon">
                          {kind === 'task' ? (
                            <CheckCircle2 size={16} />
                          ) : kind === 'milestone' ? (
                            <Milestone size={16} />
                          ) : kind === 'class' ? (
                            <CalendarDays size={16} />
                          ) : kind === 'inbox' ? (
                            <Inbox size={16} />
                          ) : (
                            <FileText size={16} />
                          )}
                        </span>
                        <span className="search-result-copy">
                          <strong>{result.title}</strong>
                          <small>{result.meta}</small>
                          <p>{result.snippet}</p>
                        </span>
                        <ArrowRight size={15} />
                      </button>
                    ))}
                  </div>
                </section>
              ),
          )}
        </div>
      )}
    </div>
  )
}
