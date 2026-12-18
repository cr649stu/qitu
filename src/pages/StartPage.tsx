import {
  ArrowLeft,
  ArrowRight,
  BookMarked,
  BriefcaseBusiness,
  Check,
  GraduationCap,
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import type {
  LedgerCourse,
  PrimaryTrack,
  StudentLedger,
  StudentMaterial,
  TargetSchoolItem,
} from '../../shared/wut'
import { useAuth } from '../auth/AuthContext'
import { calculateCourseGpa } from '../lib/gpa'
import { makeId } from '../lib/id'
import { extractMaterialText, guessMaterialCategory } from '../lib/materialImport'
import { PRIMARY_TRACKS, writePrimaryTrack } from '../lib/primaryTrack'
import { navigate } from '../lib/router'

const TRACK_ICONS: Record<PrimaryTrack, typeof GraduationCap> = {
  baoyan: GraduationCap,
  kaoyan: BookMarked,
  jiuye: BriefcaseBusiness,
}

function parseEnglish(value: string): { cet4: string; cet6: string; ielts: string } {
  const find = (pattern: RegExp) => value.match(pattern)?.[1] ?? ''
  return {
    cet4: find(/CET-?4\s*[:：]?\s*(\d{3})/i),
    cet6: find(/CET-?6\s*[:：]?\s*(\d{3})/i),
    ielts: find(/IELTS\s*[:：]?\s*(\d(?:\.\d)?)/i),
  }
}

function initialTargets(targets?: TargetSchoolItem[]): TargetSchoolItem[] {
  return targets && targets.length > 0 ? targets : [{ schoolName: '', major: '', tier: '稳' }]
}

export function StartPage() {
  const { user, saveProfile } = useAuth()
  const [step, setStep] = useState(0)
  const [track, setTrack] = useState<PrimaryTrack | null>(user?.profile?.primaryTrack ?? null)
  const ledger = user?.profile?.ledger ?? {}
  const initialEnglish = parseEnglish(ledger.english ?? '')
  const [cet4, setCet4] = useState(initialEnglish.cet4)
  const [cet6, setCet6] = useState(initialEnglish.cet6)
  const [ielts, setIelts] = useState(initialEnglish.ielts)
  const [courses, setCourses] = useState<LedgerCourse[]>(
    ledger.courses && ledger.courses.length > 0
      ? ledger.courses
      : [{ name: '', credit: '', grade: '', gpa: '' }],
  )
  const [rankPercent, setRankPercent] = useState(ledger.rankPercent ?? '')
  const [awards, setAwards] = useState(ledger.awards ?? '')
  const [research, setResearch] = useState(ledger.research ?? '')
  const [internships, setInternships] = useState(ledger.internships ?? '')
  const [targetJob, setTargetJob] = useState(ledger.targetJob ?? '')
  const [targetSchools, setTargetSchools] = useState<TargetSchoolItem[]>(
    initialTargets(ledger.targetSchoolsList),
  )
  const [recognizedMaterials, setRecognizedMaterials] = useState<StudentMaterial[]>([])
  const [ocrBusy, setOcrBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const imageInputRef = useRef<HTMLInputElement>(null)

  const courseGpa = useMemo(() => calculateCourseGpa(courses), [courses])

  const updateCourse = (index: number, field: keyof LedgerCourse, value: string) => {
    setCourses((current) =>
      current.map((course, courseIndex) =>
        courseIndex === index ? { ...course, [field]: value } : course,
      ),
    )
    setError('')
  }

  const addCourse = () => {
    setCourses((current) => [...current, { name: '', credit: '', grade: '', gpa: '' }])
  }

  const removeCourse = (index: number) => {
    setCourses((current) =>
      current.length <= 1 ? current : current.filter((_, courseIndex) => courseIndex !== index),
    )
    setError('')
  }

  const updateTarget = (index: number, field: 'schoolName' | 'major' | 'tier', value: string) => {
    setTargetSchools((current) =>
      current.map((item, itemIndex) =>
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
    )
    setError('')
  }

  const addTarget = () => {
    setTargetSchools((current) => [...current, { schoolName: '', major: '', tier: '稳' }])
  }

  const removeTarget = (index: number) => {
    setTargetSchools((current) =>
      current.length <= 1 ? current : current.filter((_, itemIndex) => itemIndex !== index),
    )
    setError('')
  }

  const recognizeImages = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return
    setOcrBusy(true)
    setError('')
    const next = [...recognizedMaterials]
    const problems: string[] = []
    for (const file of Array.from(fileList)) {
      if (next.length >= 6) {
        problems.push('图片识别一次最多保留 6 份。')
        break
      }
      try {
        const extracted = await extractMaterialText(file)
        if (!extracted.text) {
          problems.push(`${file.name}：${extracted.note}`)
          continue
        }
        const parsed = parseEnglish(extracted.text)
        if (parsed.cet4 && !cet4) setCet4(parsed.cet4)
        if (parsed.cet6 && !cet6) setCet6(parsed.cet6)
        if (parsed.ielts && !ielts) setIelts(parsed.ielts)
        next.push({
          id: makeId('material'),
          name: file.name,
          category: guessMaterialCategory(file.name),
          mime: file.type || 'image/*',
          size: file.size,
          text: extracted.text,
          importedAt: new Date().toISOString(),
        })
      } catch (caught) {
        problems.push(`${file.name}：${(caught as Error).message || '识别失败'}`)
      }
    }
    setRecognizedMaterials(next)
    setOcrBusy(false)
    if (problems.length > 0) setError(problems.join('；'))
    if (imageInputRef.current) imageInputRef.current.value = ''
  }

  const canGoNext = () => {
    if (step === 0) return Boolean(track)
    if (step === 2) {
      if (!track) return false
      if (track === 'jiuye') return Boolean(targetJob.trim())
      return targetSchools.some((item) => Boolean(item.schoolName?.trim()))
    }
    return true
  }

  const goNext = () => {
    if (!canGoNext()) {
      if (step === 2) {
        setError(
          track === 'jiuye'
            ? '请填写你想要的工作或岗位方向。'
            : '请至少填写一所目标院校。',
        )
      } else {
        setError('请先选择一个主攻目标。')
      }
      return
    }
    setError('')
    setStep((current) => Math.min(2, current + 1))
  }

  const saveAndRun = async () => {
    if (!user?.profile) {
      setError('请先完成账户与武理档案。')
      return
    }
    if (!track) {
      setError('请先选择主攻目标。')
      return
    }
    if (track === 'jiuye' && !targetJob.trim()) {
      setError('请填写你想要的工作或岗位方向。')
      return
    }
    if (track !== 'jiuye' && !targetSchools.some((item) => item.schoolName?.trim())) {
      setError('请至少填写一所目标院校。')
      return
    }
    setSaving(true)
    setError('')
    try {
      const cleanedCourses = courses.filter(
        (course) =>
          Boolean(course.name?.trim()) ||
          Boolean(course.credit?.trim()) ||
          Boolean(course.grade?.trim()) ||
          Boolean(course.gpa?.trim()),
      )
      const englishParts = [
        cet4.trim() ? `CET-4 ${cet4.trim()}` : '',
        cet6.trim() ? `CET-6 ${cet6.trim()}` : '',
        ielts.trim() ? `IELTS ${ielts.trim()}` : '',
      ].filter(Boolean)
      const nextTargetSchools = targetSchools
        .map((item) => ({
          schoolName: item.schoolName?.trim() ?? '',
          major: item.major?.trim() ?? '',
          tier: item.tier,
        }))
        .filter((item) => item.schoolName || item.major)
      const nextLedger: StudentLedger = {
        ...ledger,
        gpa: courseGpa?.value ?? ledger.gpa,
        autoGpa: ledger.autoGpa ?? true,
        courses: cleanedCourses,
        english: englishParts.length > 0 ? englishParts.join('；') : ledger.english,
        rankPercent: rankPercent.trim(),
        awards: awards.trim(),
        research: research.trim(),
        internships: internships.trim(),
        targetJob: targetJob.trim(),
        targetSchoolsList: track === 'jiuye' ? ledger.targetSchoolsList : nextTargetSchools,
        targetSchools:
          track === 'jiuye'
            ? ledger.targetSchools
            : nextTargetSchools
                .map((item) => item.schoolName)
                .filter(Boolean)
                .join('、'),
        materials: [...(ledger.materials ?? []), ...recognizedMaterials].slice(0, 12),
      }
      await saveProfile({
        graduationYear: user.profile.graduationYear,
        collegeId: user.profile.collegeId,
        majorId: user.profile.majorId,
        ledger: nextLedger,
        primaryTrack: track,
      })
      writePrimaryTrack(track)
      const targetPart =
        track === 'jiuye'
          ? `目标工作是${targetJob.trim()}`
          : `目标院校和专业是${nextTargetSchools
              .filter((item) => item.schoolName)
              .map((item) => `${item.schoolName}${item.major ? ` / ${item.major}` : ''}`)
              .join('、')}`
      const goal = `我刚在开始规划页完成了个人信息填写。我的主攻目标是${PRIMARY_TRACKS.find((item) => item.key === track)?.label ?? track}，${targetPart}。请结合我的个人档案、台账、材料、当前时间和目标，先生成一份阶段学习计划，并给出 1-3 条接下来两周的任务提案。请先查看目标院校官网最新通知（如适用）并核对本地资料；时间线日期只能作为参考，不是官方截止日期。未确认前不要写入计划。`
      sessionStorage.setItem('qitu.agent.prefill', goal)
      let autoRun = true
      try {
        autoRun = (await window.qitu.ai.getConfig()).hasApiKey
      } catch {
        autoRun = false
      }
      if (autoRun) {
        sessionStorage.setItem('qitu.agent.auto', '1')
      } else {
        sessionStorage.removeItem('qitu.agent.auto')
      }
      window.dispatchEvent(new Event('qitu:agent-prefill'))
      navigate('/agent')
    } catch (caught) {
      setError((caught as Error).message || '保存失败，请稍后再试。')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="page start-page">
      <header className="page-header">
        <div>
          <span className="section-kicker">START HERE</span>
          <h1>先把你自己，讲清楚。</h1>
          <p className="page-lead">
            先选一条主攻路线，再填写成绩、英语、竞赛和目标；保存后 Agent 会接手，生成第一版学习计划。
          </p>
        </div>
        <span className="start-account">
          {user?.displayName || user?.username} · {user?.profile ? `${user.profile.graduationYear} 届` : '未建档'}
        </span>
      </header>

      <div className="start-progress" aria-label="规划步骤">
        {['主攻目标', '个人信息', '目标与生成'].map((label, index) => (
          <div key={label} className={`start-progress-item ${step === index ? 'is-current' : step > index ? 'is-done' : ''}`}>
            <span>{step > index ? <Check size={13} /> : index + 1}</span>
            <strong>{label}</strong>
          </div>
        ))}
      </div>

      <div className="settings-stack">
        {step === 0 && (
          <section className="settings-card start-step-card">
            <div className="settings-card-head">
              <span className="settings-icon is-ai">
                <GraduationCap size={19} />
              </span>
              <div>
                <span className="section-kicker">01 · PRIMARY GOAL</span>
                <h2>这一阶段，主攻什么？</h2>
                <p>只选一个。Agent 的检索、风险评估和任务提案都会围绕这条路线。</p>
              </div>
            </div>
            <div className="start-track-grid">
              {PRIMARY_TRACKS.map((item) => {
                const Icon = TRACK_ICONS[item.key]
                return (
                  <button
                    key={item.key}
                    type="button"
                    className={`start-track-option ${track === item.key ? 'is-active' : ''}`}
                    onClick={() => {
                      setTrack(item.key)
                      setError('')
                    }}
                    aria-pressed={track === item.key}
                  >
                    <span className="start-track-icon"><Icon size={22} /></span>
                    <strong>{item.label}</strong>
                    <p>{item.note}</p>
                    <em>{track === item.key ? '已选择' : '选择这条路线'}</em>
                  </button>
                )
              })}
            </div>
          </section>
        )}

        {step === 1 && (
          <>
            <section className="settings-card start-step-card">
              <div className="settings-card-head">
                <span className="settings-icon">
                  <GraduationCap size={19} />
                </span>
                <div>
                  <span className="section-kicker">02 · PERSONAL INFO</span>
                  <h2>你的学业底子</h2>
                  <p>宁可不填，也不要为了好看而编。没有的内容留给 Agent 追问和后续补充。</p>
                </div>
              </div>

              <div className="start-ocr-block">
                <div className="start-info-head">
                  <div>
                    <strong>图片导入（可选）</strong>
                    <small>上传成绩单、证书或竞赛截图，本机 OCR 识别；结果先核对再保存。</small>
                  </div>
                  <input
                    ref={imageInputRef}
                    type="file"
                    className="materials-file-input"
                    accept="image/*"
                    multiple
                    onChange={(event) => void recognizeImages(event.target.files)}
                  />
                  <button
                    type="button"
                    className="ledger-add-school"
                    onClick={() => imageInputRef.current?.click()}
                    disabled={ocrBusy}
                  >
                    {ocrBusy ? <Loader2 size={13} className="is-spinning" /> : <ImagePlus size={13} />}
                    {ocrBusy ? '识别中…' : '上传图片识别'}
                  </button>
                </div>
                {recognizedMaterials.length > 0 && (
                  <div className="start-ocr-list">
                    {recognizedMaterials.map((item) => (
                      <div key={item.id} className="start-ocr-item">
                        <span>
                          <strong>{item.name}</strong>
                          <small>{item.text?.slice(0, 180)}{(item.text?.length ?? 0) > 180 ? '…' : ''}</small>
                        </span>
                        <button
                          type="button"
                          className="ledger-remove-course"
                          onClick={() =>
                            setRecognizedMaterials((current) => current.filter((material) => material.id !== item.id))
                          }
                          aria-label={`删除识别结果 ${item.name}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="start-section-label">
                <span>成绩与英语</span>
                <em>手动填写，或先用上面的图片识别</em>
              </div>
              <div className="start-info-block">
                <div className="start-info-head">
                  <div>
                    <strong>课程成绩</strong>
                    <small>填写课程名、学分、成绩和对应绩点；不填的课程不会算入总绩点。</small>
                  </div>
                  <button type="button" className="ledger-add-school" onClick={addCourse}>
                    <Plus size={13} />
                    添加课程
                  </button>
                </div>
                <div className="start-course-list">
                  <div className="start-course-row is-head">
                    <span>课程名称</span>
                    <span>学分</span>
                    <span>成绩</span>
                    <span>绩点</span>
                    <span />
                  </div>
                  {courses.map((course, index) => (
                    <div className="start-course-row" key={index}>
                      <input
                        value={course.name ?? ''}
                        onChange={(event) => updateCourse(index, 'name', event.target.value)}
                        placeholder="例如：微观经济学"
                        maxLength={120}
                        aria-label={`第 ${index + 1} 门课程名称`}
                      />
                      <input
                        value={course.credit ?? ''}
                        onChange={(event) => updateCourse(index, 'credit', event.target.value)}
                        placeholder="学分"
                        maxLength={20}
                        aria-label={`第 ${index + 1} 门课程学分`}
                      />
                      <input
                        value={course.grade ?? ''}
                        onChange={(event) => updateCourse(index, 'grade', event.target.value)}
                        placeholder="90 / A"
                        maxLength={40}
                        aria-label={`第 ${index + 1} 门课程成绩`}
                      />
                      <input
                        value={course.gpa ?? ''}
                        onChange={(event) => updateCourse(index, 'gpa', event.target.value)}
                        placeholder="4.0"
                        maxLength={20}
                        aria-label={`第 ${index + 1} 门课程绩点`}
                      />
                      <button
                        type="button"
                        className="ledger-remove-course"
                        onClick={() => removeCourse(index)}
                        aria-label={`删除第 ${index + 1} 门课程`}
                        disabled={courses.length <= 1}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
                <p className="start-gpa-preview">
                  {courseGpa
                    ? `按已填课程估算：${courseGpa.value}（${courseGpa.method === 'weighted' ? '学分加权' : '简单平均'}）`
                    : '还没有足够的课程绩点，可稍后在个人档案里补充。'}
                </p>
              </div>

              <div className="form-grid">
                <label className="field">
                  <span>英语四级</span>
                  <input value={cet4} onChange={(event) => setCet4(event.target.value)} placeholder="例如：560" maxLength={20} />
                </label>
                <label className="field">
                  <span>英语六级</span>
                  <input value={cet6} onChange={(event) => setCet6(event.target.value)} placeholder="例如：520" maxLength={20} />
                </label>
                <label className="field">
                  <span>雅思（可选）</span>
                  <input value={ielts} onChange={(event) => setIelts(event.target.value)} placeholder="例如：6.5" maxLength={20} />
                </label>
                <label className="field">
                  <span>专业排名 / 百分比（可选）</span>
                  <input value={rankPercent} onChange={(event) => setRankPercent(event.target.value)} placeholder="例如：前 8% 或 12/150" maxLength={80} />
                </label>
              </div>

              <div className="start-section-label">
                <span>竞赛、科研与实习</span>
                <em>选填；填了才会进入计划判断</em>
              </div>
              <label className="field">
                <span>竞赛、获奖和荣誉</span>
                <textarea
                  value={awards}
                  onChange={(event) => setAwards(event.target.value)}
                  rows={3}
                  maxLength={1200}
                  placeholder="例如：全国大学生数学建模竞赛省一、互联网+省二；没有就留空"
                />
              </label>
              <details className="start-extra-details" open={Boolean(research || internships)}>
                <summary>补充：科研 / 实习经历（可选）</summary>
                <div className="form-grid">
                  <label className="field">
                    <span>科研经历</span>
                    <textarea value={research} onChange={(event) => setResearch(event.target.value)} rows={3} maxLength={1200} placeholder="项目、论文、专利、实验室经历" />
                  </label>
                  <label className="field">
                    <span>实习经历</span>
                    <textarea value={internships} onChange={(event) => setInternships(event.target.value)} rows={3} maxLength={1200} placeholder="公司、岗位、时间、产出" />
                  </label>
                </div>
              </details>
              <p className="settings-hint">没有填写的信息不会由 Agent 编造；它会把缺口留到回答或提案里。</p>
            </section>
          </>
        )}

        {step === 2 && track && (
          <section className="settings-card start-step-card">
            <div className="settings-card-head">
              <span className="settings-icon is-ai">
                <BriefcaseBusiness size={19} />
              </span>
              <div>
                <span className="section-kicker">03 · TARGET</span>
                <h2>{track === 'jiuye' ? '你想做什么工作？' : '你想去哪里？'}</h2>
                <p>
                  {track === 'jiuye'
                    ? '写清楚岗位方向即可；具体企业和投递计划交给 Agent 根据你的材料生成。'
                    : '目标院校和专业是你和 Agent 核对条件的坐标；不确定就写你想核实的方向。'}
                </p>
              </div>
            </div>

            {track === 'jiuye' ? (
              <label className="field">
                <span>目标工作 / 岗位方向</span>
                <input
                  value={targetJob}
                  onChange={(event) => {
                    setTargetJob(event.target.value)
                    setError('')
                  }}
                  placeholder="例如：软件开发工程师、数据分析、产品经理"
                  maxLength={160}
                />
              </label>
            ) : (
              <div className="start-target-block">
                <div className="start-info-head">
                  <div>
                    <strong>目标院校和专业</strong>
                    <small>学校 + 专业方向；冲/稳/保用于后续计划节奏，不会替你做报考决定。</small>
                  </div>
                  <button type="button" className="ledger-add-school" onClick={addTarget}>
                    <Plus size={13} />
                    添加院校
                  </button>
                </div>
                <div className="start-target-list">
                  {targetSchools.map((item, index) => (
                    <div className="start-target-row" key={index}>
                      <input
                        value={item.schoolName ?? ''}
                        onChange={(event) => updateTarget(index, 'schoolName', event.target.value)}
                        placeholder="目标院校"
                        maxLength={120}
                        aria-label={`第 ${index + 1} 所目标院校`}
                      />
                      <input
                        value={item.major ?? ''}
                        onChange={(event) => updateTarget(index, 'major', event.target.value)}
                        placeholder="目标专业 / 方向"
                        maxLength={120}
                        aria-label={`第 ${index + 1} 所目标专业`}
                      />
                      <select
                        value={item.tier ?? ''}
                        onChange={(event) => updateTarget(index, 'tier', event.target.value)}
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
                        onClick={() => removeTarget(index)}
                        aria-label={`删除第 ${index + 1} 所目标院校`}
                        disabled={targetSchools.length <= 1}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="start-review">
              <div>
                <span>主攻目标</span>
                <strong>{PRIMARY_TRACKS.find((item) => item.key === track)?.label}</strong>
              </div>
              <div>
                <span>成绩信息</span>
                <strong>{courses.filter((item) => item.name?.trim()).length} 门课程</strong>
              </div>
              <div>
                <span>英语与竞赛</span>
                <strong>{[cet4, cet6, ielts].filter(Boolean).length} 项英语 / {awards.trim() ? '有竞赛信息' : '竞赛未填'}</strong>
              </div>
              <div>
                <span>下一步</span>
                <strong>{track === 'jiuye' ? targetJob.trim() || '未填' : `${targetSchools.filter((item) => item.schoolName?.trim()).length} 所目标院校`}</strong>
              </div>
            </div>
            <p className="settings-hint">
              保存后会进入 Agent，自动提交一次规划请求；Agent 给出的任务提案仍需你确认后才会写入计划。
            </p>
          </section>
        )}

        {error && (
          <div className="agent-warning">
            <span>{error}</span>
          </div>
        )}

        <div className="start-footer">
          {step > 0 ? (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setError('')
                setStep((current) => Math.max(0, current - 1))
              }}
              disabled={saving}
            >
              <ArrowLeft size={15} />
              上一步
            </button>
          ) : (
            <button type="button" className="btn btn-ghost" onClick={() => navigate('/agent')}>
              跳过，直接进入 Agent
            </button>
          )}
          {step < 2 ? (
            <button type="button" className="btn btn-primary" onClick={goNext}>
              下一步
              <ArrowRight size={15} />
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={() => void saveAndRun()} disabled={saving}>
              {saving ? <Loader2 size={15} className="is-spinning" /> : <GraduationCap size={15} />}
              {saving ? '保存并启动 Agent…' : '保存并让 Agent 生成计划'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
