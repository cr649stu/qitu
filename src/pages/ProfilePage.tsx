import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Info,
  LogOut,
  Plus,
  Sparkles,
  Trash2,
  UserRound,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { StudentLedger } from '../../shared/wut'
import { useAuth } from '../auth/AuthContext'
import { calculateCourseGpa } from '../lib/gpa'
import { trackLabel, usePrimaryTrack } from '../lib/primaryTrack'
import { navigate } from '../lib/router'

type StatusTone = 'ok' | 'error' | 'info'
interface StatusState {
  tone: StatusTone
  text: string
}

function StatusLine({ status }: { status: StatusState }) {
  const Icon = status.tone === 'ok' ? CheckCircle2 : status.tone === 'error' ? AlertCircle : Info
  return (
    <div className={`inline-status ${status.tone}`} role="status">
      <Icon size={15} />
      <span>{status.text}</span>
    </div>
  )
}

function normalizeLedger(value: StudentLedger): StudentLedger {
  if (value.targetSchoolsList?.length) return value
  const names = (value.targetSchools ?? '')
    .split(/[、,，;；\n]/)
    .map((item) => item.trim())
    .filter(Boolean)
  return names.length > 0
    ? { ...value, targetSchoolsList: names.map((schoolName) => ({ schoolName, major: '', tier: undefined })) }
    : value
}

export function ProfilePage() {
  const { user, logout, saveProfile: saveAccountProfile } = useAuth()
  const { primaryTrack } = usePrimaryTrack()
  const [ledger, setLedger] = useState<StudentLedger>(normalizeLedger(user?.profile?.ledger ?? {}))
  const [autoGpa, setAutoGpa] = useState(user?.profile?.ledger?.autoGpa ?? true)
  const [status, setStatus] = useState<StatusState | null>(null)

  useEffect(() => {
    setLedger(normalizeLedger(user?.profile?.ledger ?? {}))
    setAutoGpa(user?.profile?.ledger?.autoGpa ?? true)
  }, [user?.profile?.ledger])

  const courseGpa = useMemo(() => calculateCourseGpa(ledger.courses), [ledger.courses])

  useEffect(() => {
    if (!autoGpa || !courseGpa) return
    setLedger((previous) =>
      previous.gpa === courseGpa.value ? previous : { ...previous, gpa: courseGpa.value },
    )
  }, [autoGpa, courseGpa])

  const updateLedgerField = (field: keyof StudentLedger, value: string) => {
    setLedger((previous) => ({ ...previous, [field]: value }))
    setStatus(null)
  }

  const updateCourseField = (
    index: number,
    field: 'name' | 'credit' | 'grade' | 'gpa',
    value: string,
  ) => {
    setLedger((previous) => ({
      ...previous,
      courses: (previous.courses ?? []).map((course, courseIndex) =>
        courseIndex === index ? { ...course, [field]: value } : course,
      ),
    }))
    setStatus(null)
  }

  const addCourse = () => {
    setLedger((previous) => ({
      ...previous,
      courses: [...(previous.courses ?? []), { name: '', credit: '', grade: '', gpa: '' }],
    }))
    setStatus(null)
  }

  const removeCourse = (index: number) => {
    setLedger((previous) => ({
      ...previous,
      courses: (previous.courses ?? []).filter((_, courseIndex) => courseIndex !== index),
    }))
    setStatus(null)
  }

  const updateTargetSchool = (
    index: number,
    field: 'schoolName' | 'major' | 'tier',
    value: string,
  ) => {
    setLedger((previous) => ({
      ...previous,
      targetSchoolsList: (previous.targetSchoolsList ?? []).map((item, itemIndex) =>
        itemIndex === index
          ? {
              ...item,
              [field]: field === 'tier'
                ? value === '冲' || value === '稳' || value === '保'
                  ? value
                  : undefined
                : value,
            }
          : item,
      ),
    }))
    setStatus(null)
  }

  const addTargetSchool = () => {
    setLedger((previous) => ({
      ...previous,
      targetSchoolsList: [...(previous.targetSchoolsList ?? []), { schoolName: '', major: '', tier: '稳' }],
    }))
    setStatus(null)
  }

  const removeTargetSchool = (index: number) => {
    setLedger((previous) => ({
      ...previous,
      targetSchoolsList: (previous.targetSchoolsList ?? []).filter((_, itemIndex) => itemIndex !== index),
    }))
    setStatus(null)
  }

  async function saveLedger() {
    if (!user?.profile) {
      setStatus({ tone: 'error', text: '请先完成账户与武理档案。' })
      return
    }
    try {
      const targetSchoolsList = (ledger.targetSchoolsList ?? []).filter(
        (item) => Boolean(item.schoolName?.trim()) || Boolean(item.major?.trim()),
      )
      const cleanedLedger: StudentLedger = {
        ...ledger,
        gpa: autoGpa && courseGpa ? courseGpa.value : ledger.gpa,
        autoGpa,
        targetSchools: targetSchoolsList
          .map((item) => item.schoolName?.trim())
          .filter(Boolean)
          .join('、'),
        targetSchoolsList,
        courses: (ledger.courses ?? []).filter(
          (course) =>
            Boolean(course.name?.trim()) ||
            Boolean(course.gpa?.trim()) ||
            Boolean(course.grade?.trim()) ||
            Boolean(course.credit?.trim()),
        ),
      }
      await saveAccountProfile({
        graduationYear: user.profile.graduationYear,
        collegeId: user.profile.collegeId,
        majorId: user.profile.majorId,
        ledger: cleanedLedger,
      })
      setStatus({ tone: 'ok', text: '个人台账已保存到本机账户。' })
    } catch (caught) {
      setStatus({ tone: 'error', text: (caught as Error).message || '个人台账保存失败。' })
    }
  }

  function openAgentAdvice() {
    try {
      sessionStorage.setItem(
        'qitu.agent.prefill',
        '请结合我的个人档案、个人台账、当前时间、主攻目标和目标院校，生成一份学习建议，并给出 1-3 条接下来两周的任务提案。请先查看目标院校研究生招生官网的最新通知，再查本地院校库能核实的内容；无法核实的明确写需要查官方。未确认前不要写入计划。',
      )
    } catch {
      // 忽略存储不可用；仍可进入 Agent。
    }
    navigate('/agent')
  }

  return (
    <div className="page settings-page profile-page">
      <header className="page-header">
        <div>
          <span className="section-kicker">PERSONAL PROFILE</span>
          <h1>把地基，写扎实。</h1>
          <p className="page-lead">
            个人档案和个人台账是所有判断的地基；它们只保存在本机，Agent 会据此核对条件、找缺口。
          </p>
        </div>
        <span className="settings-local-badge">
          <CheckCircle2 size={15} />
          本地优先
        </span>
      </header>

      <div className="settings-stack">
        <section className="settings-card account-settings-card">
          <div className="settings-card-head">
            <span className="settings-icon">
              <UserRound size={19} />
            </span>
            <div>
              <span className="section-kicker">00 · PROFILE</span>
              <h2>个人档案</h2>
              <p>账户、届别、学院和专业统一放在这里；不再重复显示第二套档案。</p>
            </div>
            <span className="settings-mode is-live">
              <i />
              已登录
            </span>
          </div>
          <div className="account-overview">
            <div>
              <span>用户名</span>
              <strong>{user?.username ?? '—'}</strong>
            </div>
            <div>
              <span>称呼</span>
              <strong>{user?.displayName ?? '—'}</strong>
            </div>
            <div>
              <span>毕业届别</span>
              <strong>{user?.profile ? `${user.profile.graduationYear} 届` : '未设置'}</strong>
            </div>
            <div>
              <span>学院 / 专业</span>
              <strong>
                {user?.collegeName ?? '—'} · {user?.majorName ?? '—'}
              </strong>
            </div>
          </div>
          <div className="settings-actions">
            <span className="settings-hint">退出后本机账户仍然保留，下次可继续登录。</span>
            <div className="account-actions">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => navigate('/start')}
              >
                重新填写规划
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => navigate('/agent')}
              >
                返回升学冲刺 Agent
              </button>
              <button type="button" className="btn btn-ghost btn-sm is-danger" onClick={logout}>
                <LogOut size={14} />
                退出登录
              </button>
            </div>
          </div>
        </section>

        <section className="settings-card ledger-settings-card">
          <div className="settings-card-head">
            <span className="settings-icon">
              <UserRound size={19} />
            </span>
            <div>
              <span className="section-kicker">01 · PERSONAL LEDGER</span>
              <h2>个人台账</h2>
              <p>绩点、课程、排名、英语、竞赛、科研、实习和目标院校；不填写就不会替你猜。</p>
            </div>
          </div>
          <form
            className="settings-form"
            onSubmit={(event) => {
              event.preventDefault()
              void saveLedger()
            }}
          >
            <div className="form-grid">
              <label className="field">
                <span>绩点 / GPA</span>
                <input
                  value={autoGpa && courseGpa ? courseGpa.value : ledger.gpa ?? ''}
                  onChange={(event) => {
                    setAutoGpa(false)
                    updateLedgerField('gpa', event.target.value)
                  }}
                  readOnly={autoGpa && Boolean(courseGpa)}
                  placeholder="例如：3.72 / 4.0"
                  maxLength={60}
                />
                {courseGpa ? (
                  <small>
                    课程{courseGpa.method === 'weighted' ? '学分加权' : '简单平均'}：
                    {courseGpa.value}
                    {courseGpa.missingCredit > 0
                      ? ` · ${courseGpa.missingCredit} 门缺学分未计入加权`
                      : ''}
                    {autoGpa ? ' · 已同步到总绩点' : ' · 当前为手动总绩点'}
                  </small>
                ) : null}
              </label>
              <label className="field">
                <span>专业排名 / 百分比</span>
                <input
                  value={ledger.rankPercent ?? ''}
                  onChange={(event) => updateLedgerField('rankPercent', event.target.value)}
                  placeholder="例如：12/150 或 前 8%"
                  maxLength={80}
                />
              </label>
              <label className="field">
                <span>英语：四六级 / 雅思</span>
                <input
                  value={ledger.english ?? ''}
                  onChange={(event) => updateLedgerField('english', event.target.value)}
                  placeholder="例如：CET-4 560，CET-6 520，IELTS 6.5"
                  maxLength={120}
                />
              </label>
            </div>
            <div className="ledger-target-schools">
              <div className="ledger-courses-head">
                <div>
                  <span>目标院校清单</span>
                  <small>填写学校、目标专业和冲/稳/保；学习建议会据此查本地院校库。</small>
                </div>
                <button type="button" className="ledger-add-school" onClick={addTargetSchool}>
                  <Plus size={13} />
                  添加院校
                </button>
              </div>
              {ledger.targetSchoolsList && ledger.targetSchoolsList.length > 0 ? (
                <div className="ledger-school-list">
                  {ledger.targetSchoolsList.map((item, index) => (
                    <div className="ledger-school-row" key={index}>
                      <input
                        value={item.schoolName ?? ''}
                        onChange={(event) => updateTargetSchool(index, 'schoolName', event.target.value)}
                        placeholder="学校，例如：北京师范大学"
                        maxLength={120}
                        aria-label={`第 ${index + 1} 所目标学校`}
                      />
                      <input
                        value={item.major ?? ''}
                        onChange={(event) => updateTargetSchool(index, 'major', event.target.value)}
                        placeholder="专业 / 方向"
                        maxLength={120}
                        aria-label={`第 ${index + 1} 所目标专业`}
                      />
                      <select
                        value={item.tier ?? ''}
                        onChange={(event) => updateTargetSchool(index, 'tier', event.target.value)}
                        aria-label={`第 ${index + 1} 所目标档位`}
                      >
                        <option value="">未分档</option>
                        <option value="冲">冲</option>
                        <option value="稳">稳</option>
                        <option value="保">保</option>
                      </select>
                      <button
                        type="button"
                        className="ledger-remove-course"
                        onClick={() => removeTargetSchool(index)}
                        aria-label={`删除第 ${index + 1} 所目标学校`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="ledger-courses-empty">还没有目标院校。添加后学习建议会逐校提示需核对的要求。</p>
              )}
            </div>
            <label className="field">
              <span>目标工作（就业路线）</span>
              <input
                value={ledger.targetJob ?? ''}
                onChange={(event) => updateLedgerField('targetJob', event.target.value)}
                placeholder="例如：软件开发工程师 / 数据分析师"
                maxLength={160}
              />
            </label>
            <div className="ledger-courses">
              <div className="ledger-courses-head">
                <div>
                  <span>课程与对应绩点</span>
                  <small>填课程绩点和学分后，会按学分加权自动同步总绩点；也可关闭自动同步后手动填写。</small>
                </div>
                <div className="ledger-course-actions">
                  <label className="ledger-auto-gpa">
                    <input
                      type="checkbox"
                      checked={autoGpa}
                      onChange={(event) => setAutoGpa(event.target.checked)}
                    />
                    自动同步总绩点
                  </label>
                  <button type="button" className="ledger-add-course" onClick={addCourse}>
                    <Plus size={13} />
                    添加课程
                  </button>
                </div>
              </div>
              {ledger.courses && ledger.courses.length > 0 ? (
                <div className="ledger-course-list">
                  <div className="ledger-course-row is-head">
                    <span>课程名称</span>
                    <span>学分</span>
                    <span>成绩 / 等级</span>
                    <span>对应绩点</span>
                    <span />
                  </div>
                  {ledger.courses.map((course, index) => (
                    <div className="ledger-course-row" key={index}>
                      <input
                        value={course.name ?? ''}
                        onChange={(event) => updateCourseField(index, 'name', event.target.value)}
                        placeholder="例如：高等数学"
                        maxLength={120}
                        aria-label={`第 ${index + 1} 门课程名称`}
                      />
                      <input
                        value={course.credit ?? ''}
                        onChange={(event) => updateCourseField(index, 'credit', event.target.value)}
                        placeholder="学分"
                        maxLength={20}
                        aria-label={`第 ${index + 1} 门课程学分`}
                      />
                      <input
                        value={course.grade ?? ''}
                        onChange={(event) => updateCourseField(index, 'grade', event.target.value)}
                        placeholder="92 / A"
                        maxLength={40}
                        aria-label={`第 ${index + 1} 门课程成绩`}
                      />
                      <input
                        value={course.gpa ?? ''}
                        onChange={(event) => updateCourseField(index, 'gpa', event.target.value)}
                        placeholder="4.0"
                        maxLength={20}
                        aria-label={`第 ${index + 1} 门课程绩点`}
                      />
                      <button
                        type="button"
                        className="ledger-remove-course"
                        onClick={() => removeCourse(index)}
                        aria-label={`删除第 ${index + 1} 门课程`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="ledger-courses-empty">还没有课程。添加后可以记录不同课程对应的绩点。</p>
              )}
            </div>
            <label className="field">
              <span>竞赛获奖</span>
              <textarea
                value={ledger.awards ?? ''}
                onChange={(event) => updateLedgerField('awards', event.target.value)}
                placeholder="例如：全国大学生数学建模竞赛省一、互联网+省二；没有就留空"
                rows={3}
                maxLength={1200}
              />
            </label>
            <label className="field">
              <span>科研经历</span>
              <textarea
                value={ledger.research ?? ''}
                onChange={(event) => updateLedgerField('research', event.target.value)}
                placeholder="项目、论文、专利、实验室经历；没有就留空"
                rows={3}
                maxLength={1200}
              />
            </label>
            <label className="field">
              <span>实习经历</span>
              <textarea
                value={ledger.internships ?? ''}
                onChange={(event) => updateLedgerField('internships', event.target.value)}
                placeholder="公司、岗位、时间、产出；没有就留空"
                rows={3}
                maxLength={1200}
              />
            </label>
            <div className="settings-actions">
              {status ? (
                <StatusLine status={status} />
              ) : (
                <span className="settings-hint">台账只保存在本机账户，不会上传到学校系统。</span>
              )}
              <button type="submit" className="btn btn-soft">
                保存台账
              </button>
            </div>
          </form>
        </section>

        <section className="settings-card profile-advice-card">
          <div className="settings-card-head">
            <span className="settings-icon is-ai">
              <Sparkles size={19} />
            </span>
            <div>
              <span className="section-kicker">02 · STUDY ADVICE</span>
              <h2>学习建议</h2>
              <p>把个人台账、当前时间、主攻目标和目标院校放在一起，给出分阶段行动建议。</p>
            </div>
          </div>
          <div className="profile-advice-meta">
            <span>当前时间：{new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date())}</span>
            <span>目标届别：{user?.profile ? `${user.profile.graduationYear} 届` : '未设置'}</span>
            <span>主攻目标：{primaryTrack ? trackLabel(primaryTrack) : '未设定'}</span>
            <span>
              目标院校：
              {ledger.targetSchoolsList?.length
                ? ledger.targetSchoolsList
                    .map((item) => item.schoolName?.trim())
                    .filter(Boolean)
                    .join('、')
                : ledger.targetSchools || '未填写'}
            </span>
          </div>
          <div className="profile-advice-actions">
            <span className="settings-hint">
              学习建议已统一由 Agent 生成，它会联网查看目标院校最新通知、查证本地资料、生成任务提案，但不会自动写入计划。
            </span>
            <div className="profile-advice-buttons">
              <button type="button" className="btn btn-soft" onClick={openAgentAdvice}>
                <Bot size={14} />
                让 Agent 生成学习建议
              </button>
            </div>
          </div>
          <div className="profile-advice-empty">
            <Sparkles size={20} />
            <p>
              Agent 会读取台账、当前时间、目标院校，先查本地资料，再给出建议和任务提案。学校具体要求仍以官方通知为准。
            </p>
          </div>
        </section>
      </div>
    </div>
  )
}
