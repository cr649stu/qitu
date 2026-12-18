import { useCallback, useEffect, useRef } from 'react'
import type { TrackKey } from '../shared/types'
import { Sidebar } from './components/Sidebar'
import { TopBar } from './components/TopBar'
import { isVisibleTrack, TRACK_MAP } from './data/tracks'
import { navigate, useHashRoute } from './lib/router'
import { Dashboard } from './pages/Dashboard'
import { PlanPage } from './pages/PlanPage'
import { SettingsPage } from './pages/SettingsPage'
import { ProfilePage } from './pages/ProfilePage'
import { MaterialsPage } from './pages/MaterialsPage'
import { StartPage } from './pages/StartPage'
import { TrackPage } from './pages/TrackPage'
import { WutBaoyanPage } from './pages/baoyan/WutBaoyanPage'
import { KaoyanPage } from './pages/kaoyan/KaoyanPage'
import { EmploymentPage } from './pages/employment/EmploymentPage'
import { KbPage } from './pages/kb/KbPage'
import { AgentPage } from './pages/agent/AgentPage'
import { SchedulePage } from './pages/SchedulePage'
import { InboxPage } from './pages/InboxPage'
import { SearchPage } from './pages/SearchPage'
import { useAppStore } from './store/AppStore'
import { useAuth } from './auth/AuthContext'
import { daysUntil, toDateKey } from './lib/date'
import { usePrimaryTrack } from './lib/primaryTrack'
import { inboxApi } from './lib/api'
import { reviewInboxMessages } from './lib/inboxAgent'
import { runAgentRoutine, type AgentRoutineKind } from './lib/agentRoutines'
import { autoApplyAgentRun } from './lib/agentAutoApply'
import { runDataStewardCheck } from './lib/dataSteward'
import {
  hasAutomationCapacity,
  isDailyCheckDue,
  isDataStewardDue,
  isRoutineBackoffActive,
  isWeeklyReviewDue,
  normalizeAgentAutomation,
  recordAutomationFailure,
  recordAutomationSuccess,
  scheduleSignature,
} from './lib/agentAutomation'

interface PageMeta {
  title: string
  section: string
}

function resolvePageMeta(route: string): PageMeta {
  if (route === '/') return { title: 'AI 规划总览', section: 'AI 核心' }
  if (route === '/plan') return { title: '已确认计划', section: '执行视图' }
  if (route === '/schedule') return { title: '课程表', section: '执行视图' }
  if (route === '/inbox') return { title: '收件箱', section: '证据与资料' }
  if (route === '/search') return { title: '全局搜索', section: '执行视图' }
  if (route === '/start') return { title: 'AI 规划建档', section: 'AI 核心' }
  if (route === '/settings') return { title: '设置', section: '偏好' }
  if (route === '/kb') return { title: '证据资料库', section: '证据与资料' }
  if (route === '/agent') return { title: 'AI 规划工作台', section: 'AI 核心' }
  if (route === '/profile') return { title: '个人档案', section: '我的' }
  if (route === '/materials') return { title: '材料库', section: '我的' }
  if (route.startsWith('/track/')) {
    const key = route.split('/')[2] as TrackKey
    const track = TRACK_MAP[key]
    if (track && isVisibleTrack(key)) return { title: track.name, section: '三大赛道' }
    if (track) return { title: '总览', section: '工作台' }
  }
  return { title: '页面未找到', section: '启途' }
}

export default function App() {
  const route = useHashRoute()
  const {
    state,
    persistError,
    addInboxMessages,
    updateInboxMessage,
    updateAgentAutomation,
    replaceDataReviewItems,
    addTask,
    addMilestone,
    deleteTask,
    deleteMilestone,
  } = useAppStore()
  const { user } = useAuth()
  const { primaryTrack } = usePrimaryTrack()
  const landedRef = useRef(false)
  const inboxIdsRef = useRef<Set<string>>(new Set())
  const stateRef = useRef(state)
  const inboxTriageBusyRef = useRef(false)
  const meta = resolvePageMeta(route)
  const trackKey = route.startsWith('/track/')
    ? (route.split('/')[2] as TrackKey)
    : null
  const validTrack = trackKey && TRACK_MAP[trackKey] && isVisibleTrack(trackKey) ? trackKey : null

  useEffect(() => {
    if (!landedRef.current && route === '/' && user) {
      landedRef.current = true
      navigate(primaryTrack ? '/agent' : '/start')
    }
  }, [primaryTrack, route, user])

  useEffect(() => {
    if (!primaryTrack || !user) return
    if (!normalizeAgentAutomation(state.agentAutomation).deadlineScan) return
    const due = state.tasks
      .filter((task) => !task.done && task.track === primaryTrack)
      .filter((task) => {
        const days = daysUntil(task.dueDate)
        return days >= 0 && days <= 3
      })
    const dueIds = due.map((task) => task.id)
    if (dueIds.length === 0) return
    const today = toDateKey()
    try {
      const raw = localStorage.getItem('qitu.notifications.sent')
      const sent = raw ? (JSON.parse(raw) as Record<string, string[]>) : {}
      const already = sent[today] ?? []
      if (dueIds.every((id) => already.includes(id))) return
      sent[today] = [...new Set([...already, ...dueIds])]
      localStorage.setItem('qitu.notifications.sent', JSON.stringify(sent))
    } catch {
      // 无法记录去重时仍提示一次；不阻断应用。
    }
    const titles = due
      .slice(0, 3)
      .map((task) => task.title)
      .join('、')
    void window.qitu.app.notify(
      '启途 · 截止提醒',
      `${due.length} 项任务将在 3 天内到期：${titles}${due.length > 3 ? ' 等' : ''}`,
    )
  }, [primaryTrack, state.agentAutomation, state.tasks, user])

  useEffect(() => {
    stateRef.current = state
  }, [state])

  useEffect(() => {
    inboxIdsRef.current = new Set((state.inbox ?? []).map((message) => message.id))
  }, [state.inbox])

  useEffect(() => {
    if (!user) return
    let active = true
    async function checkInbox() {
      try {
        const response = await inboxApi.refresh()
        if (!active) return
        const fresh = response.messages.filter((message) => !inboxIdsRef.current.has(message.id))
        for (const message of response.messages) inboxIdsRef.current.add(message.id)
        addInboxMessages(response.messages)
        if (fresh.length > 0) {
          const preview = fresh
            .slice(0, 2)
            .map((message) => message.title)
            .join('、')
          void window.qitu.app.notify(
            '启途 · 收件箱',
            `收到 ${fresh.length} 条新消息：${preview}${fresh.length > 2 ? ' 等' : ''}`,
          )
          if (primaryTrack && normalizeAgentAutomation(stateRef.current.agentAutomation).inboxTriage) {
            void (async () => {
              if (inboxTriageBusyRef.current) return
              const initialSettings = normalizeAgentAutomation(stateRef.current.agentAutomation)
              if (!hasAutomationCapacity(initialSettings)) return
              inboxTriageBusyRef.current = true
              try {
                const config = await window.qitu.ai.getConfig()
                if (!config.hasApiKey) return
                const targetYear =
                  user?.profile?.graduationYear ??
                  (Number(stateRef.current.profile.targetYear) || new Date().getFullYear())
                const review = await reviewInboxMessages(
                  fresh,
                  stateRef.current,
                  primaryTrack,
                  targetYear,
                )
                const reviewedAt = new Date().toISOString()
                for (const message of fresh) {
                  updateInboxMessage(message.id, {
                    agentRunId: review.run.id,
                    agentSummary: review.summary,
                    agentNeedsPlan: review.needsPlan,
                    agentReviewedAt: reviewedAt,
                    agentError: undefined,
                    agentAutoAppliedCount: undefined,
                  })
                }
                const latestSettings = normalizeAgentAutomation(stateRef.current.agentAutomation)
                const nextSettings = recordAutomationSuccess(
                  latestSettings,
                  'inboxTriage',
                  new Date(),
                )
                updateAgentAutomation({
                  lastRuns: nextSettings.lastRuns,
                  runTimestamps: nextSettings.runTimestamps,
                })
                if (review.needsPlan) {
                  void window.qitu.app.notify(
                    '启途 · Agent 判断',
                    `收件箱有新消息，Agent 建议新增 ${review.run.proposals.length} 项学习计划，请到收件箱查看。`,
                  )
                }
                window.dispatchEvent(new Event('qitu:agent-run-created'))
              } catch (caught) {
                const messageText = (caught as Error).message || 'Agent 判断失败。'
                for (const message of fresh) {
                  updateInboxMessage(message.id, { agentError: messageText })
                }
              } finally {
                inboxTriageBusyRef.current = false
              }
            })()
          }
        }
      } catch {
        // 后台检查失败不打断使用；用户仍可在收件箱手动刷新。
      }
    }
    void checkInbox()
    const timer = window.setInterval(() => void checkInbox(), 30 * 60 * 1000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [
    addInboxMessages,
    addMilestone,
    addTask,
    deleteMilestone,
    deleteTask,
    primaryTrack,
    updateInboxMessage,
    user?.id,
  ])

  useEffect(() => {
    if (!user || !primaryTrack) return
    const track = primaryTrack
    let active = true
    let busy = false

    async function runAutomationTick() {
      if (!active || busy) return
      const snapshot = stateRef.current
      const rawSettings = normalizeAgentAutomation(snapshot.agentAutomation)
      const now = new Date()
      const currentScheduleSignature = scheduleSignature(snapshot.schedule ?? [])
      let settings = rawSettings
      if (
        !settings.scheduleReplan &&
        settings.scheduleSignature !== currentScheduleSignature
      ) {
        settings = { ...settings, scheduleSignature: currentScheduleSignature }
        updateAgentAutomation({ scheduleSignature: currentScheduleSignature })
      }

      let kind: AgentRoutineKind | 'dataSteward' | null = null
      if (
        isDailyCheckDue(settings, now) &&
        !isRoutineBackoffActive(settings, 'dailyCheck', now)
      ) {
        kind = 'dailyCheck'
      } else if (
        isWeeklyReviewDue(settings, now) &&
        !isRoutineBackoffActive(settings, 'weeklyReview', now)
      ) {
        kind = 'weeklyReview'
      } else if (
        isDataStewardDue(settings, now) &&
        !isRoutineBackoffActive(settings, 'dataSteward', now)
      ) {
        kind = 'dataSteward'
      } else if (
        settings.scheduleReplan &&
        settings.scheduleSignature !== currentScheduleSignature &&
        !isRoutineBackoffActive(settings, 'scheduleReplan', now)
      ) {
        kind = 'scheduleReplan'
      }
      if (!kind || !hasAutomationCapacity(settings, now)) return

      busy = true
      const runningKind = kind
      try {
        if (runningKind === 'dataSteward') {
          const result = await runDataStewardCheck(snapshot)
          if (!active) return
          const latestSettings = normalizeAgentAutomation(stateRef.current.agentAutomation)
          const nextSettings = recordAutomationSuccess(latestSettings, 'dataSteward', new Date())
          updateAgentAutomation({
            lastRuns: nextSettings.lastRuns,
            runTimestamps: nextSettings.runTimestamps,
            failureCounts: nextSettings.failureCounts,
            nextAttemptAt: nextSettings.nextAttemptAt,
          })
          addInboxMessages(result.newMessages)
          replaceDataReviewItems(result.items)
          window.dispatchEvent(new Event('qitu:data-review-updated'))
          if (result.items.length > 0) {
            void window.qitu.app.notify('启途 · 数据管家', result.summary)
          }
          return
        }
        const config = await window.qitu.ai.getConfig()
        if (!config.hasApiKey) return
        const targetYear =
          user?.profile?.graduationYear ??
          (Number(snapshot.profile.targetYear) || new Date().getFullYear())
        const result = await runAgentRoutine(runningKind, snapshot, track, targetYear)
        if (!active) return
        const latestSettings = normalizeAgentAutomation(stateRef.current.agentAutomation)
        const nextSettings = recordAutomationSuccess(latestSettings, runningKind, new Date())
        updateAgentAutomation({
          lastRuns: nextSettings.lastRuns,
          runTimestamps: nextSettings.runTimestamps,
          failureCounts: nextSettings.failureCounts,
          nextAttemptAt: nextSettings.nextAttemptAt,
          ...(runningKind === 'scheduleReplan'
            ? { scheduleSignature: currentScheduleSignature }
            : {}),
        })
        const currentState = stateRef.current
        const applied = await autoApplyAgentRun(
          result.run,
          nextSettings,
          {
            addTask,
            addMilestone,
            removeTask: deleteTask,
            removeMilestone: deleteMilestone,
          },
          { tasks: currentState.tasks, milestones: currentState.milestones },
        )
        const pendingAfterApply = result.run.proposals.length - applied
        window.dispatchEvent(new Event('qitu:agent-run-created'))
        if (applied > 0) {
          void window.qitu.app.notify(
            '启途 · 自动例行',
            `Agent 已自动写入 ${applied} 项学习计划${pendingAfterApply > 0 ? `，另有 ${pendingAfterApply} 项待确认` : ''}。`,
          )
        } else if (pendingAfterApply > 0) {
          const label =
            runningKind === 'dailyCheck'
              ? '每日计划检查'
              : runningKind === 'weeklyReview'
                ? '每周复盘'
                : '课表变化重排'
          void window.qitu.app.notify(
            `启途 · ${label}`,
            `Agent 生成了 ${result.run.proposals.length} 项待确认学习计划，请到 Agent 工作台查看。`,
          )
        }
      } catch {
        const latestSettings = normalizeAgentAutomation(stateRef.current.agentAutomation)
        const failedSettings = recordAutomationFailure(latestSettings, runningKind, new Date())
        updateAgentAutomation({
          failureCounts: failedSettings.failureCounts,
          nextAttemptAt: failedSettings.nextAttemptAt,
        })
      } finally {
        busy = false
      }
    }

    const initialTimer = window.setTimeout(() => void runAutomationTick(), 4000)
    const timer = window.setInterval(() => void runAutomationTick(), 5 * 60 * 1000)
    return () => {
      active = false
      window.clearTimeout(initialTimer)
      window.clearInterval(timer)
    }
  }, [
    addMilestone,
    addTask,
    deleteMilestone,
    deleteTask,
    addInboxMessages,
    replaceDataReviewItems,
    primaryTrack,
    updateAgentAutomation,
    user?.id,
  ])

  const openAi = useCallback((prompt?: string) => {
    if (prompt) {
      try {
        sessionStorage.setItem('qitu.agent.prefill', prompt)
      } catch {
        // 存储不可用时仍进入 Agent。
      }
    }
    window.dispatchEvent(new Event('qitu:agent-prefill'))
    navigate('/agent')
  }, [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'j') {
        event.preventDefault()
        openAi()
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        navigate('/search')
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [openAi])

  useEffect(() => {
    const content = document.querySelector('.app-content')
    content?.scrollTo({ top: 0 })
  }, [route])

  let page
  if (route === '/' || (trackKey && !validTrack)) {
    page = <Dashboard onOpenAi={openAi} />
  } else if (validTrack === 'baoyan') {
    page = <WutBaoyanPage key="wut-baoyan" onOpenAi={openAi} />
  } else if (validTrack === 'kaoyan') {
    page = <KaoyanPage key="kaoyan" />
  } else if (validTrack === 'jiuye') {
    page = <EmploymentPage key="employment" onOpenAi={openAi} />
  } else if (validTrack) {
    page = <TrackPage key={validTrack} trackKey={validTrack} onOpenAi={openAi} />
  } else if (route === '/plan') {
    page = <PlanPage />
  } else if (route === '/schedule') {
    page = <SchedulePage />
  } else if (route === '/inbox') {
    page = <InboxPage />
  } else if (route === '/search') {
    page = <SearchPage />
  } else if (route === '/start') {
    page = <StartPage />
  } else if (route === '/kb') {
    page = <KbPage />
  } else if (route === '/agent') {
    page = <AgentPage />
  } else if (route === '/profile') {
    page = <ProfilePage />
  } else if (route === '/materials') {
    page = <MaterialsPage />
  } else if (route === '/settings') {
    page = <SettingsPage />
  } else {
    page = (
      <div className="page not-found">
        <span className="section-kicker">404 · LOST</span>
        <h1>这一步没有对应的页面。</h1>
        <p>回到总览，重新看看现在的方向。</p>
        <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>
          返回总览
        </button>
      </div>
    )
  }

  return (
    <div className="app-shell">
      <Sidebar route={route} />
      <div className="app-main">
        <TopBar
          title={meta.title}
          section={meta.section}
          profile={state.profile}
          onOpenAi={openAi}
        />
        {persistError && (
          <div className="persist-error" role="alert">
            {persistError}
          </div>
        )}
        <main className="app-content" key={route}>
          {page}
        </main>
      </div>
    </div>
  )
}
