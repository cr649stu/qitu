import {
  ChevronLeft,
  ChevronRight,
  Link2,
  Loader2,
  LogIn,
  LogOut,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { ClassSession } from '../../shared/types'
import { scheduleApi } from '../lib/api'
import { addDays, formatMonthDay, parseDateKey, toDateKey } from '../lib/date'
import {
  chaoxingScheduleToSessions,
  parseIcsToSchedule,
  sessionsOnDate,
  startOfWeek,
  weekDateKeys,
} from '../lib/schedule'
import { useAppStore } from '../store/AppStore'

const WEEKDAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

function currentWeekday(): number {
  const day = new Date().getDay()
  return day === 0 ? 7 : day
}

function weekRangeLabel(weekStart: Date): string {
  const end = addDays(6, weekStart)
  return `${formatMonthDay(toDateKey(weekStart))} — ${formatMonthDay(end)}`
}

function sourceLabel(source: ClassSession['source']): string {
  return source === 'chaoxing' ? '学习通' : '手动'
}

export function SchedulePage() {
  const { state, addClassSession, deleteClassSession, replaceSchedule } = useAppStore()
  const sessions = state.schedule ?? []
  const todayKey = toDateKey()
  const [weekStart, setWeekStart] = useState(() => startOfWeek())
  const [icsUrl, setIcsUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [preview, setPreview] = useState<ClassSession[] | null>(null)
  const [chaoxingLoggedIn, setChaoxingLoggedIn] = useState(false)
  const [chaoxingChecking, setChaoxingChecking] = useState(true)
  const [showAllCourses, setShowAllCourses] = useState(false)
  const [manualOpen, setManualOpen] = useState(false)
  const [manual, setManual] = useState({
    courseName: '',
    teacher: '',
    location: '',
    dayOfWeek: String(currentWeekday()),
    startTime: '08:00',
    endTime: '09:40',
    startDate: toDateKey(startOfWeek()),
    endDate: addDays(112, startOfWeek()),
  })

  const weekKeysForDisplay = useMemo(() => weekDateKeys(weekStart), [weekStart])
  const isCurrentWeek = toDateKey(startOfWeek()) === toDateKey(weekStart)
  const daySessions = weekKeysForDisplay.map((dateKey) => ({
    dateKey,
    items: sessionsOnDate(sessions, dateKey),
  }))
  const courseCount = new Set(sessions.map((session) => session.courseName)).size
  const currentWeekCount = daySessions.reduce((sum, day) => sum + day.items.length, 0)

  useEffect(() => {
    let active = true
    window.qitu.chaoxing
      .status()
      .then((result) => {
        if (active) setChaoxingLoggedIn(result.loggedIn)
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setChaoxingChecking(false)
      })
    return () => {
      active = false
    }
  }, [])

  function shiftWeek(delta: number) {
    setWeekStart((previous) => {
      const next = parseDateKey(toDateKey(previous))
      next.setDate(next.getDate() + delta * 7)
      return new Date(next.getFullYear(), next.getMonth(), next.getDate())
    })
  }

  async function readUrl() {
    const value = icsUrl.trim()
    if (!value) {
      setError('先粘贴学习通提供的 ICS 订阅链接。')
      return
    }
    setBusy(true)
    setError('')
    setStatus('')
    try {
      const response = await scheduleApi.importIcs(value)
      const parsed = parseIcsToSchedule(response.ics)
      setPreview(parsed)
      setStatus(`已读取 ${parsed.length} 个课程时段，请确认是否替换当前课表。`)
    } catch (caught) {
      setPreview(null)
      setError((caught as Error).message || '读取学习通课表失败。')
    } finally {
      setBusy(false)
    }
  }

  async function syncChaoxing() {
    setBusy(true)
    setError('')
    setStatus('正在打开学习通登录窗口。扫码或完成手机验证后，会自动读取课表。')
    try {
      const result = await window.qitu.chaoxing.sync()
      if (!result.ok) throw new Error(result.error || '学习通同步失败。')
      if (!result.schedule) throw new Error('学习通没有返回课表数据。')
      const parsed = chaoxingScheduleToSessions(result.schedule)
      setPreview(parsed)
      setChaoxingLoggedIn(true)
      setStatus(`学习通已登录，读取到 ${parsed.length} 个课程时段，请确认是否替换当前课表。`)
    } catch (caught) {
      setPreview(null)
      setChaoxingLoggedIn(false)
      setError((caught as Error).message || '学习通登录或同步失败。')
    } finally {
      setBusy(false)
    }
  }

  async function logoutChaoxing() {
    setBusy(true)
    setError('')
    try {
      await window.qitu.chaoxing.logout()
      setChaoxingLoggedIn(false)
      setStatus('已退出学习通登录，课表数据仍保留在本机。')
    } catch (caught) {
      setError((caught as Error).message || '退出学习通登录失败。')
    } finally {
      setBusy(false)
    }
  }

  async function readFile(file: File | undefined) {
    if (!file) return
    if (file.size > 2_000_000) {
      setError('ICS 文件超过 2MB，请换一个课表文件。')
      return
    }
    setBusy(true)
    setError('')
    setStatus('')
    try {
      const text = await file.text()
      const parsed = parseIcsToSchedule(text)
      setPreview(parsed)
      setStatus(`已读取 ${parsed.length} 个课程时段，请确认是否替换当前课表。`)
    } catch (caught) {
      setPreview(null)
      setError((caught as Error).message || '读取 ICS 文件失败。')
    } finally {
      setBusy(false)
    }
  }

  function confirmImport() {
    if (!preview) return
    replaceSchedule(preview)
    setStatus(`已导入 ${preview.length} 个课程时段，课表已更新。`)
    setPreview(null)
    setIcsUrl('')
  }

  function addManualSession() {
    const courseName = manual.courseName.trim()
    if (!courseName) {
      setError('请填写课程名称。')
      return
    }
    const dayOfWeek = Number(manual.dayOfWeek)
    if (!Number.isInteger(dayOfWeek) || dayOfWeek < 1 || dayOfWeek > 7) {
      setError('请选择正确的星期。')
      return
    }
    if (!manual.startTime || !manual.endTime || manual.startTime >= manual.endTime) {
      setError('结束时间要晚于开始时间。')
      return
    }
    if (!manual.startDate || !manual.endDate || manual.startDate > manual.endDate) {
      setError('课程结束日期要晚于开始日期。')
      return
    }
    addClassSession({
      courseName,
      teacher: manual.teacher.trim() || undefined,
      location: manual.location.trim() || undefined,
      dayOfWeek,
      startTime: manual.startTime,
      endTime: manual.endTime,
      startDate: manual.startDate,
      endDate: manual.endDate,
      source: 'manual',
    })
    setManual((previous) => ({ ...previous, courseName: '', teacher: '', location: '' }))
    setError('')
    setStatus('已手动添加课程。')
    setManualOpen(false)
  }

  function clearSchedule() {
    if (sessions.length === 0) return
    replaceSchedule([])
    setPreview(null)
    setStatus('已清空课程表。')
  }

  return (
    <div className="page schedule-page">
      <header className="page-header">
        <div>
          <span className="section-kicker">TIMETABLE</span>
          <h1>把课表接进来。</h1>
          <p className="page-lead">
            可以直接用学习通官方登录页登录并同步课表，也可以导入学习通 ICS 订阅或手动添加课程。学习通密码不会保存在应用里。
          </p>
        </div>
        <div className="schedule-header-stats">
          <strong>{courseCount}</strong>
          <span>门课程</span>
          <i />
          <strong>{currentWeekCount}</strong>
          <span>节本周课程</span>
        </div>
      </header>

      <section className="panel schedule-import-card">
        <div className="schedule-section-head">
          <div>
            <span className="section-kicker">CHAOXING</span>
            <h2>接入学习通课表</h2>
          </div>
          <span className="schedule-source-badge">
            <LogIn size={13} />
            官方登录页
          </span>
        </div>
        <div className="schedule-direct-login">
          <div className="schedule-direct-copy">
            <div className="schedule-direct-title">
              <strong>直接用学习通登录</strong>
              <span className={`schedule-login-state ${chaoxingLoggedIn ? 'is-on' : ''}`}>
                {chaoxingChecking ? '检查登录状态…' : chaoxingLoggedIn ? '已登录' : '未登录'}
              </span>
            </div>
            <p>
              点击后打开学习通官方登录页，使用扫码或手机验证完成登录。登录成功后自动读取本学期课表，不保存账号和密码。
            </p>
          </div>
          <div className="schedule-direct-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void syncChaoxing()}
              disabled={busy || chaoxingChecking}
            >
              {busy ? <Loader2 size={15} className="is-spinning" /> : <LogIn size={15} />}
              {chaoxingLoggedIn ? '同步学习通课表' : '登录学习通并同步'}
            </button>
            {chaoxingLoggedIn && (
              <button type="button" className="btn btn-ghost" onClick={() => void logoutChaoxing()} disabled={busy}>
                <LogOut size={14} />
                退出学习通登录
              </button>
            )}
          </div>
        </div>
        <div className="schedule-divider">
          <span>或者使用 ICS 订阅链接 / 文件</span>
        </div>
        <p className="schedule-import-lead">
          也可以在学习通课程表页找到“订阅课程表”或“导出课表”的 ICS 链接，粘贴到下面，或者选择一个
          <code>.ics</code> 文件。
        </p>
        <div className="schedule-import-row">
          <input
            type="url"
            value={icsUrl}
            onChange={(event) => {
              setIcsUrl(event.target.value)
              setError('')
            }}
            placeholder="粘贴学习通课表 ICS 订阅链接（https://...）"
            disabled={busy}
            aria-label="学习通 ICS 订阅链接"
          />
          <button type="button" className="btn btn-primary" onClick={() => void readUrl()} disabled={busy}>
            {busy ? <Loader2 size={15} className="is-spinning" /> : <Link2 size={15} />}
            读取课表
          </button>
          <label className="btn btn-ghost schedule-file-button">
            <Upload size={15} />
            选择 .ics 文件
            <input
              type="file"
              accept=".ics,text/calendar"
              onChange={(event) => {
                void readFile(event.target.files?.[0])
                event.target.value = ''
              }}
              disabled={busy}
            />
          </label>
        </div>
        <details className="schedule-help">
          <summary>学习通里的入口在哪里？</summary>
          <p>
            打开学习通 App，进入「我的 → 课程表」，在课程表页面的设置/更多菜单里找「订阅课程表」或「导出 ICS」。
            复制带有 <code>ics</code> 或 <code>calendar</code> 的订阅链接；不要在网页里输入学习通密码。
          </p>
        </details>
        {error && <p className="schedule-message is-error">{error}</p>}
        {status && <p className="schedule-message">{status}</p>}
        {preview && (
          <div className="schedule-preview">
            <div>
              <strong>已解析 {preview.length} 个课程时段</strong>
              <span>
                课程：{new Set(preview.map((item) => item.courseName)).size} 门。确认后会替换当前课表
                {sessions.length > 0 ? `（现有 ${sessions.length} 个时段）` : ''}。
              </span>
            </div>
            <div className="schedule-preview-actions">
              <button type="button" className="btn btn-primary" onClick={confirmImport}>
                确认替换课表
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setPreview(null)
                  setStatus('已取消导入。')
                }}
              >
                取消
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="schedule-week-card panel">
        <div className="schedule-week-head">
          <div>
            <span className="section-kicker">WEEKLY VIEW</span>
            <h2>{isCurrentWeek ? '本周课表' : '周课表'}</h2>
            <p>{weekRangeLabel(weekStart)}</p>
          </div>
          <div className="schedule-week-nav">
            <button type="button" onClick={() => shiftWeek(-1)} aria-label="上一周">
              <ChevronLeft size={16} />
            </button>
            <button type="button" onClick={() => setWeekStart(startOfWeek())} disabled={isCurrentWeek}>
              回到本周
            </button>
            <button type="button" onClick={() => shiftWeek(1)} aria-label="下一周">
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
        <div className="schedule-weekdays">
          {WEEKDAY_LABELS.map((label, index) => (
            <div key={label} className={weekKeysForDisplay[index] === todayKey ? 'is-today' : ''}>
              <span>{label}</span>
              <strong>{weekKeysForDisplay[index]?.slice(5).replace('-', '/')}</strong>
            </div>
          ))}
        </div>
        <div className="schedule-grid">
          {daySessions.map((day, index) => (
            <div key={day.dateKey} className="schedule-day-column">
              <span className="schedule-day-mobile">{WEEKDAY_LABELS[index]}</span>
              {day.items.length === 0 ? (
                <span className="schedule-day-empty">无课</span>
              ) : (
                day.items.map((session) => (
                  <article key={`${day.dateKey}-${session.id}`} className="schedule-session">
                    <div className="schedule-session-time">
                      {session.startTime}—{session.endTime}
                    </div>
                    <strong>{session.courseName}</strong>
                    {session.location && <span>{session.location}</span>}
                    {session.teacher && <small>{session.teacher}</small>}
                    <footer>
                      <em>{sourceLabel(session.source)}</em>
                      <button
                        type="button"
                        onClick={() => deleteClassSession(session.id)}
                        aria-label={`删除课程 ${session.courseName}`}
                        title="删除这个课程时段"
                      >
                        <Trash2 size={12} />
                      </button>
                    </footer>
                  </article>
                ))
              )}
            </div>
          ))}
        </div>
        {sessions.length > 0 && (
          <div className="schedule-week-footer">
            <span>只显示所选周有课的日期；没有课的时间可以放心安排学习。</span>
            <button type="button" className="schedule-clear" onClick={clearSchedule}>
              <RefreshCw size={13} />
              清空课表
            </button>
          </div>
        )}
      </section>

      <div className="schedule-bottom-grid">
        <section className="panel schedule-manual-card">
          <div className="schedule-section-head">
            <div>
              <span className="section-kicker">MANUAL</span>
              <h2>手动添加课程</h2>
            </div>
            <button type="button" className="btn btn-soft" onClick={() => setManualOpen((value) => !value)}>
              <Plus size={14} />
              {manualOpen ? '收起' : '添加课程'}
            </button>
          </div>
          {manualOpen ? (
            <form
              className="schedule-form"
              onSubmit={(event) => {
                event.preventDefault()
                addManualSession()
              }}
            >
              <div className="form-row">
                <label className="field">
                  <span>课程名称</span>
                  <input
                    autoFocus
                    value={manual.courseName}
                    onChange={(event) => setManual({ ...manual, courseName: event.target.value })}
                    placeholder="例如：高等数学"
                  />
                </label>
                <label className="field">
                  <span>星期</span>
                  <select
                    value={manual.dayOfWeek}
                    onChange={(event) => setManual({ ...manual, dayOfWeek: event.target.value })}
                  >
                    {WEEKDAY_LABELS.map((label, index) => (
                      <option key={label} value={String(index + 1)}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="form-row">
                <label className="field">
                  <span>开始时间</span>
                  <input
                    type="time"
                    value={manual.startTime}
                    onChange={(event) => setManual({ ...manual, startTime: event.target.value })}
                  />
                </label>
                <label className="field">
                  <span>结束时间</span>
                  <input
                    type="time"
                    value={manual.endTime}
                    onChange={(event) => setManual({ ...manual, endTime: event.target.value })}
                  />
                </label>
              </div>
              <div className="form-row">
                <label className="field">
                  <span>地点</span>
                  <input
                    value={manual.location}
                    onChange={(event) => setManual({ ...manual, location: event.target.value })}
                    placeholder="例如：南湖校区 教1-101"
                  />
                </label>
                <label className="field">
                  <span>教师</span>
                  <input
                    value={manual.teacher}
                    onChange={(event) => setManual({ ...manual, teacher: event.target.value })}
                    placeholder="选填"
                  />
                </label>
              </div>
              <div className="form-row">
                <label className="field">
                  <span>开始日期</span>
                  <input
                    type="date"
                    value={manual.startDate}
                    onChange={(event) => setManual({ ...manual, startDate: event.target.value })}
                  />
                </label>
                <label className="field">
                  <span>结束日期</span>
                  <input
                    type="date"
                    value={manual.endDate}
                    onChange={(event) => setManual({ ...manual, endDate: event.target.value })}
                  />
                </label>
              </div>
              <div className="schedule-form-actions">
                <span>会按周重复到结束日期。</span>
                <button type="submit" className="btn btn-primary">
                  <Plus size={14} />
                  添加课程
                </button>
              </div>
            </form>
          ) : (
            <p className="schedule-muted">
              没有找到 ICS 链接时，也可以在这里手动录入。
            </p>
          )}
        </section>

        <section className="panel schedule-list-card">
          <div className="schedule-section-head">
            <div>
              <span className="section-kicker">COURSES</span>
              <h2>全部课程时段</h2>
            </div>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setShowAllCourses((value) => !value)}
              disabled={sessions.length === 0}
            >
              {showAllCourses ? '收起' : `查看 ${sessions.length}`}
            </button>
          </div>
          {sessions.length === 0 ? (
            <p className="schedule-muted">还没有课程。导入学习通课表或手动添加后，会出现在这里。</p>
          ) : showAllCourses ? (
            <div className="schedule-course-list">
              {sessions.map((session) => (
                <div key={session.id} className="schedule-course-row">
                  <div>
                    <strong>{session.courseName}</strong>
                    <span>
                      周{WEEKDAY_LABELS[session.dayOfWeek - 1]} · {session.startTime}—{session.endTime}
                      {session.location ? ` · ${session.location}` : ''}
                    </span>
                    <small>
                      {session.startDate} 至 {session.endDate} · {sourceLabel(session.source)}
                    </small>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteClassSession(session.id)}
                    aria-label={`删除课程 ${session.courseName}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="schedule-muted">
              {courseCount} 门课程，{sessions.length} 个上课时段。展开可以查看日期范围和删除。
            </p>
          )}
        </section>
      </div>
    </div>
  )
}
