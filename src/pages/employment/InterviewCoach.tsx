import { Bot, CircleStop, RotateCcw, Send, Sparkles, UserRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { AiChatPayload } from '../../../shared/types'
import { MarkdownMessage } from '../../components/MarkdownMessage'
import { makeId } from '../../lib/id'

type TurnRole = 'interviewer' | 'candidate'

interface InterviewTurn {
  id: string
  role: TurnRole
  content: string
  demo?: boolean
}

const ROLE_PRESETS = [
  '软件开发',
  '算法',
  '数据分析',
  '机械结构',
  '车辆工程',
  '自动化',
  '电子信息',
  '集成电路',
  '材料研发',
  '化工制药',
  '土木建筑',
  '交通运输',
  '船舶海洋',
  '财务审计',
  '供应链',
  '市场运营',
  '人力资源',
  '产品运营',
  '设计',
  '法务合规',
  '外语国际业务',
]
const TYPE_PRESETS = ['校招综合面', '专业面', '行为面']

const OPENING = '你好，我是武汉理工大学校招模拟面试官。先请你用 1 分钟做一个自我介绍：重点说清你的专业、和目标岗位最相关的一段经历，以及你为什么投这个方向。'

export function InterviewCoach() {
  const [role, setRole] = useState('软件开发')
  const [interviewType, setInterviewType] = useState('校招综合面')
  const [started, setStarted] = useState(false)
  const [finished, setFinished] = useState(false)
  const [turns, setTurns] = useState<InterviewTurn[]>([])
  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [error, setError] = useState('')
  const [demo, setDemo] = useState(false)

  const activeRequestRef = useRef<string | null>(null)
  const activeAssistantIdRef = useRef<string | null>(null)
  const accumulatedRef = useRef('')
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const unsubscribe = window.qitu.ai.onEvent((event) => {
      if (event.requestId !== activeRequestRef.current) return
      const id = activeAssistantIdRef.current
      if (!id) return
      accumulatedRef.current += event.content
      setTurns((current) =>
        current.map((turn) => (turn.id === id ? { ...turn, content: accumulatedRef.current } : turn)),
      )
    })
    return unsubscribe
  }, [])

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const element = scrollRef.current
      if (element) element.scrollTop = element.scrollHeight
    })
    return () => window.cancelAnimationFrame(frame)
  }, [turns, streaming])

  const start = () => {
    setStarted(true)
    setFinished(false)
    setDemo(false)
    setError('')
    setInput('')
    setTurns([{ id: makeId('interview'), role: 'interviewer', content: OPENING }])
  }

  const ask = (history: InterviewTurn[], candidateAnswer: string) => {
    if (streaming) return
    const requestId = makeId('interview-ai')
    const assistantId = makeId('interviewer')
    const placeholder: InterviewTurn = {
      id: assistantId,
      role: 'interviewer',
      content: '',
    }

    const messages = [
      ...history
        .filter((turn) => turn.content.trim())
        .slice(-14)
        .map((turn) => ({
          role: turn.role === 'interviewer' ? ('assistant' as const) : ('user' as const),
          content: turn.content,
        })),
      { role: 'user' as const, content: candidateAnswer },
    ]

    const context = {
      trackKey: 'jiuye' as const,
      trackName: '就业 · AI 模拟面试',
      profile: {
        name: '',
        school: '武汉理工大学',
        major: role,
        grade: '2027 届',
        targetYear: '2027',
      },
      pendingTasks: [],
      upcomingMilestones: [],
    }

    const payload: AiChatPayload = {
      requestId,
      messages,
      context,
      mode: 'interview',
    }

    setTurns((current) => [...current, placeholder])
    setStreaming(true)
    setError('')
    activeRequestRef.current = requestId
    activeAssistantIdRef.current = assistantId
    accumulatedRef.current = ''

    void window.qitu.ai
      .chat(payload)
      .then((result) => {
        if (activeRequestRef.current !== requestId) return
        if (result.ok) {
          const content = result.content || accumulatedRef.current || '（面试官没有返回内容）'
          accumulatedRef.current = content
          setTurns((current) =>
            current.map((turn) =>
              turn.id === assistantId ? { ...turn, content, demo: result.demo } : turn,
            ),
          )
          setDemo(result.demo === true)
          return
        }
        if (result.aborted) {
          setTurns((current) =>
            current.map((turn) =>
              turn.id === assistantId ? { ...turn, content: accumulatedRef.current || '_已停止。_' } : turn,
            ),
          )
          return
        }
        setError(result.error || 'AI 面试官暂时没有回应。')
        setTurns((current) =>
          current.map((turn) =>
            turn.id === assistantId
              ? { ...turn, content: accumulatedRef.current || '（没有收到回复，可以再试一次）' }
              : turn,
          ),
        )
      })
      .catch(() => {
        if (activeRequestRef.current !== requestId) return
        setError('桌面进程暂时没有响应，请稍后再试。')
        setTurns((current) =>
          current.map((turn) =>
            turn.id === assistantId
              ? { ...turn, content: accumulatedRef.current || '（连接中断，可以再试一次）' }
              : turn,
          ),
        )
      })
      .finally(() => {
        if (activeRequestRef.current === requestId) {
          activeRequestRef.current = null
          activeAssistantIdRef.current = null
          setStreaming(false)
        }
      })
  }

  const send = () => {
    const text = input.trim()
    if (!text || !started || streaming || finished) return
    const candidate: InterviewTurn = { id: makeId('candidate'), role: 'candidate', content: text }
    const history = [...turns, candidate]
    setTurns(history)
    setInput('')
    ask(history, text)
  }

  const finish = () => {
    if (streaming) return
    setFinished(true)
    const requestId = makeId('interview-ai')
    const assistantId = makeId('interviewer')
    const history = [
      ...turns,
      { id: makeId('candidate'), role: 'candidate' as const, content: '结束面试，请给出 3 条具体改进建议和 1 个下一步练习。' },
    ]
    setTurns([...history, { id: assistantId, role: 'interviewer', content: '' }])
    setStreaming(true)
    setError('')
    activeRequestRef.current = requestId
    activeAssistantIdRef.current = assistantId
    accumulatedRef.current = ''

    void window.qitu.ai
      .chat({
        requestId,
        mode: 'interview',
        context: {
          trackKey: 'jiuye',
          trackName: '就业 · AI 模拟面试复盘',
          profile: { name: '', school: '武汉理工大学', major: role, grade: '2027 届', targetYear: '2027' },
          pendingTasks: [],
          upcomingMilestones: [],
        },
        messages: history.map((turn) => ({
          role: turn.role === 'interviewer' ? 'assistant' : 'user',
          content: turn.content,
        })),
      })
      .then((result) => {
        if (activeRequestRef.current !== requestId) return
        if (result.ok) {
          const content = result.content || accumulatedRef.current
          accumulatedRef.current = content
          setTurns((current) =>
            current.map((turn) => (turn.id === assistantId ? { ...turn, content, demo: result.demo } : turn)),
          )
          setDemo(result.demo === true)
        } else {
          setError(result.error || '复盘生成失败。')
          setTurns((current) =>
            current.map((turn) =>
              turn.id === assistantId
                ? { ...turn, content: accumulatedRef.current || '复盘生成失败，可以重新开始一次。' }
                : turn,
            ),
          )
        }
      })
      .catch(() => setError('复盘生成失败，请稍后再试。'))
      .finally(() => {
        if (activeRequestRef.current === requestId) {
          activeRequestRef.current = null
          activeAssistantIdRef.current = null
          setStreaming(false)
        }
      })
  }

  const stop = () => {
    if (activeRequestRef.current) void window.qitu.ai.abort(activeRequestRef.current)
  }

  return (
    <section className="employment-board interview-board">
      <div className="employment-board-head">
        <div>
          <span className="section-kicker">AI INTERVIEW · WUT</span>
          <h2>和 AI 面试官对话</h2>
          <p className="employment-caution">
            面向武汉理工大学校招的模拟面试。AI 一次只问一个问题，根据你的回答追问；涉及公司流程、录用结果等未知信息时不会替你编造。
          </p>
        </div>
        <div className="interview-ai-badge">
          <Bot size={14} />
          AI 面试官
          <span>·</span>
          {demo ? '演示模式' : '本地会话'}
        </div>
      </div>

      <div className="interview-layout">
        <aside className="interview-setup">
          <div className="interview-setup-block">
            <span>目标岗位</span>
            <div className="interview-chip-grid">
              {ROLE_PRESETS.map((item) => (
                <button key={item} type="button" className={role === item ? 'active' : ''} onClick={() => setRole(item)} disabled={started && !finished}>
                  {item}
                </button>
              ))}
            </div>
          </div>
          <div className="interview-setup-block">
            <span>面试类型</span>
            <div className="interview-chip-grid">
              {TYPE_PRESETS.map((item) => (
                <button key={item} type="button" className={interviewType === item ? 'active' : ''} onClick={() => setInterviewType(item)} disabled={started && !finished}>
                  {item}
                </button>
              ))}
            </div>
          </div>
          <button type="button" className="employment-primary-btn interview-start" onClick={start}>
            {started ? <RotateCcw size={14} /> : <Sparkles size={14} />}
            {started ? '重新开始' : '开始模拟面试'}
          </button>
          <div className="interview-tips">
            <strong>怎么练更有效</strong>
            <p>先按真实面试回答，不要先写稿。每轮控制 1—2 分钟，结束后看复盘再重练。</p>
            <p>AI 可能出错；公司流程、岗位要求以企业官方信息为准。</p>
          </div>
        </aside>

        <div className="interview-stage">
          <div className="interview-stage-head">
            <span><Bot size={14} />武汉理工大学 · {role} · {interviewType}</span>
            {started && !finished && (
              <button type="button" onClick={finish} disabled={streaming}>
                结束并复盘
              </button>
            )}
          </div>

          <div className="interview-messages" ref={scrollRef}>
            {!started && (
              <div className="interview-empty">
                <Bot size={30} />
                <h3>选好岗位，开始一场模拟面试</h3>
                <p>面试官会先让你自我介绍，再根据回答追问项目、专业基础和行为问题。</p>
              </div>
            )}
            {started &&
              turns.map((turn) => (
                <div key={turn.id} className={`interview-turn ${turn.role}`}>
                  <div className="interview-avatar">
                    {turn.role === 'interviewer' ? <Bot size={15} /> : <UserRound size={15} />}
                  </div>
                  <div className="interview-bubble">
                    <span>{turn.role === 'interviewer' ? 'AI 面试官' : '我'}{turn.demo ? ' · 演示模式' : ''}</span>
                    {turn.role === 'interviewer' ? (
                      <MarkdownMessage content={turn.content || '正在输入…'} />
                    ) : (
                      <p>{turn.content}</p>
                    )}
                  </div>
                </div>
              ))}
            {streaming && (
              <div className="interview-typing">
                <span /><span /><span />
                面试官正在追问
              </div>
            )}
            {error && <div className="interview-error">{error}</div>}
          </div>

          <div className="interview-composer">
            <textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault()
                  send()
                }
              }}
              placeholder={finished ? '面试已结束，点“重新开始”再练一次。' : '输入你的回答，Enter 发送，Shift+Enter 换行'}
              disabled={!started || finished || streaming}
              rows={2}
            />
            <div className="interview-composer-actions">
              <span>{streaming ? 'AI 正在回答…' : finished ? '已结束' : '一次只问一个问题'}</span>
              {streaming ? (
                <button type="button" className="interview-stop" onClick={stop}>
                  <CircleStop size={14} />
                  停止
                </button>
              ) : (
                <button type="button" className="employment-primary-btn" onClick={send} disabled={!input.trim() || !started || finished}>
                  <Send size={14} />
                  发送回答
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
