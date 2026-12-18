import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react'
import type {
  AgentAutomationSettings,
  AppState,
  ChatMessage,
  ClassSession,
  DataReviewItem,
  InboxMessage,
  Milestone,
  Profile,
  Task,
} from '../../shared/types'
import { createBlankState, createSeedState } from '../data/seed'
import { makeId } from '../lib/id'
import { createInitialAutomation, normalizeAgentAutomation } from '../lib/agentAutomation'
import { BrandMark } from '../components/BrandMark'
import { useAuth } from '../auth/AuthContext'

interface AddTaskInput {
  title: string
  track: Task['track']
  dueDate: string
  startTime?: string
  endTime?: string
  priority: Task['priority']
}

interface AppStoreValue {
  state: AppState
  persistError: string
  toggleTask: (taskId: string) => void
  addTask: (input: AddTaskInput) => string | null
  updateTask: (
    taskId: string,
    patch: Partial<Pick<Task, 'title' | 'dueDate' | 'startTime' | 'endTime' | 'priority' | 'done'>>,
  ) => void
  deleteTask: (taskId: string) => void
  toggleMilestone: (milestoneId: string) => void
  addMilestone: (input: Omit<Milestone, 'id' | 'done'>) => string | null
  updateMilestone: (milestoneId: string, patch: Partial<Pick<Milestone, 'title' | 'date' | 'note' | 'done'>>) => void
  deleteMilestone: (milestoneId: string) => void
  restoreTask: (task: Task) => void
  restoreMilestone: (milestone: Milestone) => void
  addClassSession: (input: Omit<ClassSession, 'id'>) => string
  replaceSchedule: (sessions: ClassSession[]) => void
  deleteClassSession: (sessionId: string) => void
  addInboxMessages: (messages: InboxMessage[]) => void
  setInboxRead: (messageId: string, read: boolean) => void
  updateInboxMessage: (
    messageId: string,
    patch: Partial<
      Pick<
        InboxMessage,
        | 'deadline'
        | 'deadlineSource'
        | 'linkedTaskId'
        | 'agentRunId'
        | 'agentSummary'
        | 'agentNeedsPlan'
        | 'agentReviewedAt'
        | 'agentError'
        | 'agentAutoAppliedCount'
        | 'read'
      >
    >,
  ) => void
  markAllInboxRead: () => void
  deleteInboxMessage: (messageId: string) => void
  appendChatMessage: (message: ChatMessage) => void
  patchChatMessage: (messageId: string, patch: Partial<Pick<ChatMessage, 'content' | 'demo'>>) => void
  clearChat: () => void
  replaceState: (nextState: AppState) => void
  resetWorkspace: () => void
  updateAgentAutomation: (patch: Partial<AgentAutomationSettings>) => void
  addAgentPreference: (text: string) => void
  deleteAgentPreference: (preferenceId: string) => void
  replaceDataReviewItems: (items: DataReviewItem[]) => void
  dismissDataReviewItem: (itemId: string) => void
}

const AppStoreContext = createContext<AppStoreValue | null>(null)

function withTimestamp(state: AppState): AppState {
  return { ...state, updatedAt: new Date().toISOString() }
}

export function AppStoreProvider({ children }: PropsWithChildren) {
  const { user } = useAuth()
  const [state, setState] = useState<AppState | null>(null)
  const [bootError, setBootError] = useState('')
  const [persistError, setPersistError] = useState('')

  useEffect(() => {
    let active = true

    async function boot() {
      try {
        if (typeof window.qitu === 'undefined') {
          throw new Error('未检测到桌面运行环境，请通过 Electron 启动启途。')
        }
        const loaded = await window.qitu.state.load(user?.id ?? null)
        if (!active) return
        if (loaded) {
          const schedule = loaded.schedule ?? []
          setState({
            ...loaded,
            schedule,
            inbox: loaded.inbox ?? [],
            agentAutomation: loaded.agentAutomation
              ? normalizeAgentAutomation(loaded.agentAutomation)
              : createInitialAutomation(schedule),
            chat: loaded.chat.filter(
              (message) => message.role === 'user' || message.content.trim().length > 0,
            ),
          })
        } else {
          const blank = createBlankState()
          setState({ ...blank, agentAutomation: createInitialAutomation(blank.schedule ?? []) })
        }
      } catch (error) {
        if (!active) return
        const rawMessage = (error as Error).message || '本地数据加载失败，请重新打开应用。'
        setBootError(
          rawMessage.replace(/^Error invoking remote method '[^']+': Error: /, '').slice(0, 1000),
        )
      }
    }

    void boot()
    return () => {
      active = false
    }
  }, [user?.id])

  useEffect(() => {
    if (!state) return
    const timer = window.setTimeout(() => {
      void window.qitu.state
        .save(state, user?.id ?? null)
        .then((result) => {
          if (!result.ok) setPersistError(result.error ?? '本地数据保存失败。')
          else setPersistError('')
        })
        .catch(() => {
          setPersistError('本地数据保存失败，请检查磁盘空间或权限。')
        })
    }, 550)

    return () => window.clearTimeout(timer)
  }, [state, user?.id])

  useEffect(() => {
    if (!user?.profile) return
    const nextProfile: Profile = {
      name: user.displayName || user.username,
      school: '武汉理工大学',
      major: user.majorName || '专业待完善',
      grade: `${user.profile.graduationYear} 届`,
      targetYear: String(user.profile.graduationYear),
    }
    setState((previous) => {
      if (!previous) return previous
      if (
        previous.profile.name === nextProfile.name &&
        previous.profile.school === nextProfile.school &&
        previous.profile.major === nextProfile.major &&
        previous.profile.grade === nextProfile.grade &&
        previous.profile.targetYear === nextProfile.targetYear
      ) {
        return previous
      }
      return withTimestamp({ ...previous, profile: nextProfile })
    })
  }, [state, user])

  const toggleTask = useCallback((taskId: string) => {
    setState((previous) =>
      previous
        ? withTimestamp({
            ...previous,
            tasks: previous.tasks.map((task) =>
              task.id === taskId
                ? {
                    ...task,
                    done: !task.done,
                    ...(task.done
                      ? { completedAt: undefined }
                      : { completedAt: new Date().toISOString() }),
                  }
                : task,
            ),
          })
        : previous,
    )
  }, [])

  const addTask = useCallback((input: AddTaskInput) => {
    const title = input.title.trim()
    if (!title) return null
    const task: Task = {
      id: makeId('task'),
      title,
      track: input.track,
      dueDate: input.dueDate,
      ...(input.startTime ? { startTime: input.startTime } : {}),
      ...(input.endTime ? { endTime: input.endTime } : {}),
      priority: input.priority,
      done: false,
      createdAt: new Date().toISOString(),
    }
    setState((previous) =>
      previous
        ? withTimestamp({
            ...previous,
            tasks: [...previous.tasks, task],
          })
        : previous,
    )
    return task.id
  }, [])

  const deleteTask = useCallback((taskId: string) => {
    setState((previous) =>
      previous
        ? withTimestamp({
            ...previous,
            tasks: previous.tasks.filter((task) => task.id !== taskId),
          })
        : previous,
    )
  }, [])

  const updateTask = useCallback(
    (
      taskId: string,
      patch: Partial<Pick<Task, 'title' | 'dueDate' | 'startTime' | 'endTime' | 'priority' | 'done'>>,
    ) => {
      setState((previous) =>
        previous
          ? withTimestamp({
              ...previous,
              tasks: previous.tasks.map((task) =>
                task.id === taskId
                  ? {
                      ...task,
                      ...(patch.title !== undefined ? { title: patch.title.trim() || task.title } : {}),
                      ...(patch.dueDate !== undefined ? { dueDate: patch.dueDate } : {}),
                      ...(patch.startTime !== undefined
                        ? { startTime: patch.startTime || undefined }
                        : {}),
                      ...(patch.endTime !== undefined ? { endTime: patch.endTime || undefined } : {}),
                      ...(patch.priority !== undefined ? { priority: patch.priority } : {}),
                      ...(patch.done !== undefined
                        ? {
                            done: patch.done,
                            completedAt: patch.done ? new Date().toISOString() : undefined,
                          }
                        : {}),
                    }
                  : task,
              ),
            })
          : previous,
      )
    },
    [],
  )

  const toggleMilestone = useCallback((milestoneId: string) => {
    setState((previous) =>
      previous
        ? withTimestamp({
            ...previous,
            milestones: previous.milestones.map((milestone) =>
              milestone.id === milestoneId
                ? { ...milestone, done: !milestone.done }
                : milestone,
            ),
          })
        : previous,
    )
  }, [])

  const addMilestone = useCallback((input: Omit<Milestone, 'id' | 'done'>) => {
    const title = input.title.trim()
    if (!title || !input.date) return null
    const milestone: Milestone = {
      ...input,
      title,
      id: makeId('milestone'),
      done: false,
    }
    setState((previous) =>
      previous
        ? withTimestamp({
            ...previous,
            milestones: [...previous.milestones, milestone],
          })
        : previous,
    )
    return milestone.id
  }, [])

  const updateMilestone = useCallback(
    (
      milestoneId: string,
      patch: Partial<Pick<Milestone, 'title' | 'date' | 'note' | 'done'>>,
    ) => {
      setState((previous) =>
        previous
          ? withTimestamp({
              ...previous,
              milestones: previous.milestones.map((milestone) =>
                milestone.id === milestoneId
                  ? {
                      ...milestone,
                      ...(patch.title !== undefined
                        ? { title: patch.title.trim() || milestone.title }
                        : {}),
                      ...(patch.date !== undefined ? { date: patch.date } : {}),
                      ...(patch.note !== undefined ? { note: patch.note } : {}),
                      ...(patch.done !== undefined ? { done: patch.done } : {}),
                    }
                  : milestone,
              ),
            })
          : previous,
      )
    },
    [],
  )

  const deleteMilestone = useCallback((milestoneId: string) => {
    setState((previous) =>
      previous
        ? withTimestamp({
            ...previous,
            milestones: previous.milestones.filter((milestone) => milestone.id !== milestoneId),
          })
        : previous,
    )
  }, [])

  const restoreTask = useCallback((task: Task) => {
    setState((previous) =>
      previous
        ? withTimestamp({
            ...previous,
            tasks: previous.tasks.some((item) => item.id === task.id)
              ? previous.tasks.map((item) => (item.id === task.id ? task : item))
              : [...previous.tasks, task],
          })
        : previous,
    )
  }, [])

  const restoreMilestone = useCallback((milestone: Milestone) => {
    setState((previous) =>
      previous
        ? withTimestamp({
            ...previous,
            milestones: previous.milestones.some((item) => item.id === milestone.id)
              ? previous.milestones.map((item) => (item.id === milestone.id ? milestone : item))
              : [...previous.milestones, milestone],
          })
        : previous,
    )
  }, [])

  const addClassSession = useCallback((input: Omit<ClassSession, 'id'>) => {
    const session: ClassSession = { ...input, id: makeId('class') }
    setState((previous) =>
      previous
        ? withTimestamp({
            ...previous,
            schedule: [...(previous.schedule ?? []), session],
          })
        : previous,
    )
    return session.id
  }, [])

  const replaceSchedule = useCallback((sessions: ClassSession[]) => {
    setState((previous) =>
      previous
        ? withTimestamp({
            ...previous,
            schedule: sessions,
          })
        : previous,
    )
  }, [])

  const deleteClassSession = useCallback((sessionId: string) => {
    setState((previous) =>
      previous
        ? withTimestamp({
            ...previous,
            schedule: (previous.schedule ?? []).filter((session) => session.id !== sessionId),
          })
        : previous,
    )
  }, [])

  const addInboxMessages = useCallback((messages: InboxMessage[]) => {
    if (messages.length === 0) return
    setState((previous) => {
      if (!previous) return previous
      const existing = new Set((previous.inbox ?? []).map((message) => message.id))
      const fresh = messages.filter((message) => !existing.has(message.id))
      if (fresh.length === 0) return previous
      return withTimestamp({
        ...previous,
        inbox: [...(previous.inbox ?? []), ...fresh],
      })
    })
  }, [])

  const setInboxRead = useCallback((messageId: string, read: boolean) => {
    setState((previous) =>
      previous
        ? withTimestamp({
            ...previous,
            inbox: (previous.inbox ?? []).map((message) =>
              message.id === messageId ? { ...message, read } : message,
            ),
          })
        : previous,
    )
  }, [])

  const updateInboxMessage = useCallback(
    (
      messageId: string,
      patch: Partial<
        Pick<
          InboxMessage,
          | 'deadline'
          | 'deadlineSource'
          | 'linkedTaskId'
          | 'agentRunId'
          | 'agentSummary'
          | 'agentNeedsPlan'
          | 'agentReviewedAt'
          | 'agentError'
          | 'agentAutoAppliedCount'
          | 'read'
        >
      >,
    ) => {
      setState((previous) =>
        previous
          ? withTimestamp({
              ...previous,
              inbox: (previous.inbox ?? []).map((message) =>
                message.id === messageId ? { ...message, ...patch } : message,
              ),
            })
          : previous,
      )
    },
    [],
  )

  const markAllInboxRead = useCallback(() => {
    setState((previous) =>
      previous
        ? withTimestamp({
            ...previous,
            inbox: (previous.inbox ?? []).map((message) => ({ ...message, read: true })),
          })
        : previous,
    )
  }, [])

  const deleteInboxMessage = useCallback((messageId: string) => {
    setState((previous) =>
      previous
        ? withTimestamp({
            ...previous,
            inbox: (previous.inbox ?? []).filter((message) => message.id !== messageId),
          })
        : previous,
    )
  }, [])

  const appendChatMessage = useCallback((message: ChatMessage) => {
    setState((previous) =>
      previous
        ? withTimestamp({
            ...previous,
            chat: [...previous.chat, message].slice(-200),
          })
        : previous,
    )
  }, [])

  const patchChatMessage = useCallback(
    (messageId: string, patch: Partial<Pick<ChatMessage, 'content' | 'demo'>>) => {
      setState((previous) =>
        previous
          ? withTimestamp({
              ...previous,
              chat: previous.chat.map((message) =>
                message.id === messageId ? { ...message, ...patch } : message,
              ),
            })
          : previous,
      )
    },
    [],
  )

  const clearChat = useCallback(() => {
    setState((previous) =>
      previous
        ? withTimestamp({
            ...previous,
            chat: [],
          })
        : previous,
    )
  }, [])

  const replaceState = useCallback((nextState: AppState) => {
    setState(
      withTimestamp({
        ...nextState,
        agentAutomation: nextState.agentAutomation
          ? normalizeAgentAutomation(nextState.agentAutomation)
          : createInitialAutomation(nextState.schedule ?? []),
      }),
    )
    setPersistError('')
  }, [])

  const resetWorkspace = useCallback(() => {
    const next = createSeedState()
    setState({ ...next, agentAutomation: createInitialAutomation(next.schedule ?? []) })
    setPersistError('')
  }, [])

  const updateAgentAutomation = useCallback((patch: Partial<AgentAutomationSettings>) => {
    setState((previous) =>
      previous
        ? withTimestamp({
            ...previous,
            agentAutomation: normalizeAgentAutomation({
              ...(previous.agentAutomation ?? {}),
              ...patch,
            }),
          })
        : previous,
    )
  }, [])

  const addAgentPreference = useCallback((text: string) => {
    const trimmed = text.trim().slice(0, 300)
    if (!trimmed) return
    setState((previous) => {
      if (!previous) return previous
      const preferences = previous.agentPreferences ?? []
      if (preferences.some((item) => item.text === trimmed)) return previous
      return withTimestamp({
        ...previous,
        agentPreferences: [
          ...preferences,
          { id: makeId('agent-pref'), text: trimmed, createdAt: new Date().toISOString() },
        ],
      })
    })
  }, [])

  const deleteAgentPreference = useCallback((preferenceId: string) => {
    setState((previous) =>
      previous
        ? withTimestamp({
            ...previous,
            agentPreferences: (previous.agentPreferences ?? []).filter(
              (item) => item.id !== preferenceId,
            ),
          })
        : previous,
    )
  }, [])

  const replaceDataReviewItems = useCallback((items: DataReviewItem[]) => {
    setState((previous) =>
      previous
        ? withTimestamp({
            ...previous,
            dataReviewItems: items.slice(0, 30),
          })
        : previous,
    )
  }, [])

  const dismissDataReviewItem = useCallback((itemId: string) => {
    setState((previous) =>
      previous
        ? withTimestamp({
            ...previous,
            dataReviewItems: (previous.dataReviewItems ?? []).filter((item) => item.id !== itemId),
          })
        : previous,
    )
  }, [])

  const value = useMemo<AppStoreValue | null>(() => {
    if (!state) return null
    return {
      state,
      persistError,
      toggleTask,
      addTask,
      updateTask,
      deleteTask,
      toggleMilestone,
      addMilestone,
      updateMilestone,
      deleteMilestone,
      restoreTask,
      restoreMilestone,
      addClassSession,
      replaceSchedule,
      deleteClassSession,
      addInboxMessages,
      setInboxRead,
      updateInboxMessage,
      markAllInboxRead,
      deleteInboxMessage,
      appendChatMessage,
      patchChatMessage,
      clearChat,
      replaceState,
      resetWorkspace,
      updateAgentAutomation,
      addAgentPreference,
      deleteAgentPreference,
      replaceDataReviewItems,
      dismissDataReviewItem,
    }
  }, [
    state,
    persistError,
    toggleTask,
    addTask,
    updateTask,
    deleteTask,
    toggleMilestone,
    addMilestone,
    updateMilestone,
    deleteMilestone,
    restoreTask,
    restoreMilestone,
    addClassSession,
    replaceSchedule,
    deleteClassSession,
    addInboxMessages,
    setInboxRead,
    updateInboxMessage,
    markAllInboxRead,
    deleteInboxMessage,
    appendChatMessage,
    patchChatMessage,
    clearChat,
    replaceState,
    resetWorkspace,
    updateAgentAutomation,
    addAgentPreference,
    deleteAgentPreference,
    replaceDataReviewItems,
    dismissDataReviewItem,
  ])

  if (!value) {
    return (
      <div className="boot-screen">
        <div className="boot-glow" />
        <BrandMark size={62} className="boot-mark" />
        <div className="boot-wordmark">启途</div>
        <p className="boot-tagline">整理方向，走好下一步</p>
        {bootError ? (
          <div className="boot-error">
            <p>{bootError}</p>
            <button type="button" onClick={() => window.location.reload()}>
              重新加载
            </button>
          </div>
        ) : (
          <div className="boot-loader" aria-label="正在加载">
            <span />
          </div>
        )}
      </div>
    )
  }

  return <AppStoreContext.Provider value={value}>{children}</AppStoreContext.Provider>
}

export function useAppStore(): AppStoreValue {
  const context = useContext(AppStoreContext)
  if (!context) throw new Error('useAppStore must be used within AppStoreProvider')
  return context
}
