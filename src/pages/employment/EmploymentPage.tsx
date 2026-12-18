import {
  ArrowUpRight,
  BriefcaseBusiness,
  Building2,
  Check,
  ChevronRight,
  CircleAlert,
  Clock3,
  ExternalLink,
  FileText,
  Globe2,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  Wand2,
} from 'lucide-react'
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import {
  employmentJobs,
  employmentSources,
  majorCompanyGroups,
  recruitmentMonths,
  type EmploymentJob,
} from '../../data/employment'
import { analyzeResume, resumeRolePresets, type ResumeAnalysis } from '../../lib/resume'
import { InterviewCoach } from './InterviewCoach'

interface EmploymentPageProps {
  onOpenAi: (prompt?: string) => void
}

type EmploymentTab = 'calendar' | 'campus' | 'majors' | 'interview' | 'resume'

const TABS: Array<{ key: EmploymentTab; label: string; hint: string }> = [
  { key: 'calendar', label: '校招时间', hint: '武理 12 个月节奏' },
  { key: 'campus', label: '校招岗位', hint: '秋招 / 春招方向' },
  { key: 'majors', label: '专业对口', hint: '重要专业 × 公司官网' },
  { key: 'interview', label: '面试对话', hint: 'AI 面试官 · 一问一答' },
  { key: 'resume', label: '简历优化', hint: '本地诊断 + 改写建议' },
]

function uniqueValues(values: string[]): string[] {
  return ['全部', ...Array.from(new Set(values)).filter(Boolean)]
}

function JobCard({ job }: { job: EmploymentJob }) {
  return (
    <article className="employment-job-card">
      <div className="employment-job-top">
        <div className="employment-company-logo">{job.company.slice(0, 1)}</div>
        <div className="employment-job-title">
          <span>{job.company}</span>
          <h3>{job.title}</h3>
        </div>
        <span className="employment-badge campus">校招</span>
      </div>
      <div className="employment-job-meta">
        <span><MapPin size={12} />{job.city}</span>
        <span><Clock3 size={12} />{job.batch}</span>
      </div>
      <div className="employment-job-tags">
        {job.majors.map((major) => <span key={major}>{major}</span>)}
      </div>
      <p className="employment-job-note">{job.note}</p>
      <div className="employment-job-footer">
        <span>截止：以官网为准</span>
        <a href="https://scc.whut.edu.cn/" target="_blank" rel="noreferrer">
          武理就业网
          <ArrowUpRight size={13} />
        </a>
        <a href={job.sourceUrl} target="_blank" rel="noreferrer">
          企业官网
          <ArrowUpRight size={13} />
        </a>
      </div>
    </article>
  )
}

function JobsBoard({ onOpenAi }: { onOpenAi: (prompt?: string) => void }) {
  const [city, setCity] = useState('全部')
  const [major, setMajor] = useState('全部')
  const [query, setQuery] = useState('')
  const source = employmentJobs
  const cities = uniqueValues(source.flatMap((job) => job.city.split(' / ')))
  const majors = uniqueValues(source.flatMap((job) => job.majors))
  const jobs = source.filter((job) => {
    if (city !== '全部' && !job.city.includes(city)) return false
    if (major !== '全部' && !job.majors.includes(major)) return false
    if (query && !`${job.company}${job.title}${job.city}${job.majors.join('')}`.includes(query.trim())) return false
    return true
  })

  return (
    <section className="employment-board">
      <div className="employment-board-head">
        <div>
          <span className="section-kicker">WUT CAMPUS RECRUITING</span>
          <h2>武汉理工大学 · 校招岗位方向</h2>
          <p className="employment-caution">
            以下岗位方向面向武汉理工大学学生；武理就业网用于核对本校宣讲会/双选会，企业官网用于核对具体在招岗位、地点和截止时间。
          </p>
          <a
            className="employment-live-link"
            href="https://scc.whut.edu.cn/#/recruitmentInformation/position/positionList?type=jobtype"
            target="_blank"
            rel="noreferrer"
          >
            去武理就业网看实时岗位
            <ArrowUpRight size={12} />
          </a>
        </div>
        <div className="employment-filter-search">
          <Search size={14} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索公司 / 岗位 / 专业"
          />
        </div>
      </div>

      <div className="employment-filters">
        <div className="employment-filter-row">
          <span>城市</span>
          {cities.map((item) => (
            <button key={item} type="button" className={city === item ? 'active' : ''} onClick={() => setCity(item)}>
              {item}
            </button>
          ))}
        </div>
        <div className="employment-filter-row">
          <span>专业</span>
          {majors.map((item) => (
            <button key={item} type="button" className={major === item ? 'active' : ''} onClick={() => setMajor(item)}>
              {item}
            </button>
          ))}
        </div>
      </div>

      <div className="employment-result-line">
        <span>{jobs.length} 个校招岗位方向</span>
        <button type="button" onClick={() => onOpenAi(`我是武汉理工大学学生，想找校招，目标城市 ${city === '全部' ? '不限' : city}，专业方向 ${major === '全部' ? '不限' : major}。帮我做一个 2 周投递计划。`)}>
          <Sparkles size={13} />
          让 AI 排投递计划
        </button>
      </div>

      <div className="employment-job-grid">
        {jobs.map((job) => <JobCard key={job.id} job={job} />)}
      </div>
      {jobs.length === 0 && <div className="employment-empty">没有符合筛选的岗位方向，换个城市或专业试试。</div>}
    </section>
  )
}

function MajorCompanies() {
  const [major, setMajor] = useState('全部')
  const [query, setQuery] = useState('')
  const majors = useMemo(
    () => [
      '全部',
      ...new Set(
        majorCompanyGroups.flatMap((group) =>
          group.major.split(' / ').map((item) => item.trim()).filter(Boolean),
        ),
      ),
    ],
    [],
  )
  const groups = majorCompanyGroups
    .filter((group) => major === '全部' || group.major.split(' / ').includes(major))
    .map((group) => {
      const keyword = query.trim()
      const groupMatches = Boolean(keyword) && group.major.includes(keyword)
      return {
        ...group,
        companies:
          groupMatches || !keyword
            ? group.companies
            : group.companies.filter((company) => `${company.name}${company.info}`.includes(keyword)),
      }
    })
    .filter((group) => group.companies.length > 0)
  const companyCount = new Set(
    majorCompanyGroups.flatMap((group) => group.companies.map((company) => company.name)),
  ).size

  return (
    <section className="employment-board">
      <div className="employment-board-head">
        <div>
          <span className="section-kicker">MAJOR × INDUSTRY</span>
          <h2>武汉理工大学 · 专业对口公司</h2>
          <p className="employment-caution">
            覆盖武理本科专业目录，按专业选择对口企业；每个公司给“官网”和“招聘官网”两个入口，招聘岗位、批次和截止时间以企业招聘官网为准。
          </p>
        </div>
        <div className="employment-filter-search">
          <Search size={14} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索公司 / 招聘方向 / 专业" />
        </div>
      </div>

      <div className="employment-filters">
        <div className="employment-filter-row">
          <span>专业</span>
          <select
            value={major}
            onChange={(event) => setMajor(event.target.value)}
            aria-label="选择专业"
          >
            {majors.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          {major !== '全部' && (
            <button type="button" onClick={() => setMajor('全部')}>
              清除
            </button>
          )}
        </div>
      </div>

      <div className="employment-result-line">
        <span>
          {major === '全部' ? `${majors.length - 1} 个专业` : major} · {groups.length} 个方向 ·{' '}
          {companyCount} 家对口公司
        </span>
        <span>官网 / 招聘官网均来自企业官方站点</span>
      </div>

      <div className="employment-major-grid">
        {groups.map((group) => (
          <article key={group.major} className="employment-major-card">
            <div className="employment-major-head">
              <div className="employment-major-icon"><Building2 size={16} /></div>
              <div>
                <h3>{group.major}</h3>
                <p>{group.intro}</p>
              </div>
            </div>
            <div className="employment-company-list">
              {group.companies.map((company) => (
                <div key={`${group.major}-${company.name}`} className="employment-company-row">
                  <span className="employment-company-mark">{company.name.slice(0, 1)}</span>
                  <div className="employment-company-copy">
                    <strong>{company.name}</strong>
                    <em>{company.info}</em>
                  </div>
                  <div className="employment-company-links">
                    <a href={company.officialUrl} target="_blank" rel="noreferrer" title={`${company.name}官网`}>
                      <Globe2 size={12} />
                      官网
                    </a>
                    <a href={company.careersUrl} target="_blank" rel="noreferrer" title={`${company.name}招聘官网`}>
                      <BriefcaseBusiness size={12} />
                      招聘
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </article>
        ))}
      </div>
      {groups.length === 0 && <div className="employment-empty">没有匹配的公司，换个专业或关键词试试。</div>}
    </section>
  )
}

function RecruitmentCalendar() {
  const [activeMonth, setActiveMonth] = useState(3)
  const active = recruitmentMonths.find((month) => month.month === activeMonth) ?? recruitmentMonths[0]

  return (
    <section className="employment-board">
      <div className="employment-board-head">
        <div>
          <span className="section-kicker">WUT CAMPUS RECRUITING CALENDAR · 2027</span>
          <h2>武汉理工大学 2027 届校招时间轴</h2>
          <p className="employment-caution">
            这是面向武理学生的应届生通用节奏，用于排期；学校双选会、宣讲会与具体企业截止日期以武汉理工大学就业信息网和企业官网为准。
          </p>
        </div>
        <a className="employment-source-link" href="https://scc.whut.edu.cn/" target="_blank" rel="noreferrer">
          武汉理工就业信息网
          <ArrowUpRight size={13} />
        </a>
      </div>

      <div className="employment-month-strip">
        {recruitmentMonths.map((month) => (
          <button
            key={month.month}
            type="button"
            className={activeMonth === month.month ? 'active' : ''}
            onClick={() => setActiveMonth(month.month)}
          >
            <b>{month.month}</b>
            <span>{month.phase.split(' / ')[0]}</span>
          </button>
        ))}
      </div>

      <div className="employment-calendar-layout">
        <div className="employment-calendar-detail">
          <span className="employment-calendar-label">2027 · {active.label}</span>
          <h3>{active.phase}</h3>
          <p className="employment-calendar-audience">适用：{active.audience}</p>
          <ul>
            {active.actions.map((action) => (
              <li key={action}><Check size={13} />{action}</li>
            ))}
          </ul>
        </div>
        <div className="employment-calendar-list">
          {recruitmentMonths.map((month) => (
            <button
              key={month.month}
              type="button"
              className={activeMonth === month.month ? 'active' : ''}
              onClick={() => setActiveMonth(month.month)}
            >
              <span>{month.label}</span>
              <strong>{month.phase}</strong>
              <em>{month.audience}</em>
            </button>
          ))}
        </div>
      </div>

      <div className="employment-timeline-note">
        <CircleAlert size={14} />
        <p>
          本校节点：2027 届秋季双选会已于 2026-09-13 举行；2027 届春季双选会与宣讲会以武汉理工大学就业信息网后续通知为准。
          通用节奏：3—4 月春招与暑期实习申请，8—10 月秋招正式批，11—12 月 offer 与补录。
        </p>
      </div>
    </section>
  )
}

function ResumeOptimizer({ onOpenAi }: { onOpenAi: (prompt?: string) => void }) {
  const [role, setRole] = useState('软件开发')
  const [resume, setResume] = useState('')
  const [analysis, setAnalysis] = useState<ResumeAnalysis | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    const stored = window.localStorage.getItem('qitu-employment-resume')
    if (stored) setResume(stored)
  }, [])

  useEffect(() => {
    window.localStorage.setItem('qitu-employment-resume', resume)
  }, [resume])

  const run = () => {
    setAnalysis(analyzeResume(resume, role))
    setSaved(false)
  }

  const askAi = () => {
    onOpenAi(
      `请按「${role}」岗位优化下面这份简历。要求：保留真实经历，不编造；用 STAR 改写项目/实习；补充可量化结果；输出一版可粘贴的简历。\n\n${resume}`,
    )
  }

  return (
    <section className="employment-resume">
      <div className="employment-board-head">
        <div>
          <span className="section-kicker">RESUME LAB</span>
          <h2>简历优化</h2>
          <p className="employment-caution">
            本地规则诊断，不上传简历；针对目标岗位检查结构、数字、动作动词和关键词。AI 改写只基于你粘贴的真实内容。
          </p>
        </div>
        <div className="employment-resume-role">
          <span>目标岗位</span>
          <input value={role} onChange={(event) => setRole(event.target.value)} placeholder="例如：软件开发" />
        </div>
      </div>

      <div className="employment-role-presets">
        {resumeRolePresets.map((preset) => (
          <button key={preset} type="button" className={role === preset ? 'active' : ''} onClick={() => setRole(preset)}>
            {preset}
          </button>
        ))}
      </div>

      <div className="employment-resume-grid">
        <div className="employment-resume-editor">
          <div className="employment-editor-head">
            <span><FileText size={14} />简历正文</span>
            <em>{resume.length} 字</em>
          </div>
          <textarea
            value={resume}
            onChange={(event) => setResume(event.target.value)}
            placeholder="粘贴简历正文：教育背景、实习/项目、技能、奖项。不要写身份证号等敏感信息。"
            spellCheck={false}
          />
          <div className="employment-editor-actions">
            <button type="button" className="employment-primary-btn" onClick={run}>
              <Wand2 size={14} />
              开始诊断
            </button>
            <button type="button" className="employment-ghost-btn" onClick={askAi} disabled={!resume.trim()}>
              <Sparkles size={14} />
              用 AI 改写
            </button>
          </div>
          <p className="employment-privacy"><ShieldCheck size={12} /> 简历只保存在本机 localStorage，不上传服务器。</p>
        </div>

        <div className="employment-resume-result">
          {analysis ? (
            <>
              <div className="employment-score-card">
                <div className="employment-score-ring" style={{ '--score': `${analysis.score * 3.6}deg` } as CSSProperties}>
                  <strong>{analysis.score}</strong>
                  <span>/ 100</span>
                </div>
                <div>
                  <span className="section-kicker">DIAGNOSIS</span>
                  <h3>{analysis.grade}</h3>
                  <p>{analysis.suggestions.length} 条可执行建议，优先改未通过的检查项。</p>
                </div>
              </div>

              <div className="employment-checks">
                {analysis.checks.map((check) => (
                  <div key={check.id} className={check.pass ? 'pass' : 'warn'}>
                    <span>{check.pass ? <Check size={13} /> : <CircleAlert size={13} />}</span>
                    <div>
                      <strong>{check.label}</strong>
                      <p>{check.detail}</p>
                    </div>
                  </div>
                ))}
              </div>

              {analysis.suggestions.length > 0 && (
                <div className="employment-suggestions">
                  <div className="employment-suggestions-head">
                    <Target size={15} />
                    <strong>下一步怎么改</strong>
                  </div>
                  <ol>
                    {analysis.suggestions.slice(0, 5).map((suggestion) => <li key={suggestion}>{suggestion}</li>)}
                  </ol>
                </div>
              )}
            </>
          ) : (
            <div className="employment-result-empty">
              <FileText size={28} />
              <h3>简历诊断结果会显示在这里</h3>
              <p>先粘贴简历，选择目标岗位，再点“开始诊断”。</p>
              <button type="button" onClick={() => setSaved(true)}>
                {saved ? '草稿已保存' : '简历草稿自动保存'}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

export function EmploymentPage({ onOpenAi }: EmploymentPageProps) {
  const [tab, setTab] = useState<EmploymentTab>('majors')
  const counts = useMemo(() => ({
    campus: employmentJobs.length,
    majors: new Set(
      majorCompanyGroups.flatMap((group) =>
        group.major.split(' / ').map((item) => item.trim()).filter(Boolean),
      ),
    ).size,
    companies: new Set(majorCompanyGroups.flatMap((group) => group.companies.map((company) => company.name))).size,
  }), [])

  return (
    <div className="page employment-page">
      <div className="page-breadcrumb">
        <button type="button" onClick={() => (window.location.hash = '#/')}>
          总览
        </button>
        <ChevronRight size={12} />
        <span>三大赛道</span>
        <ChevronRight size={12} />
        <strong>就业</strong>
      </div>

      <section className="employment-hero">
        <div>
          <span className="employment-hero-kicker">WUHAN UNIVERSITY OF TECHNOLOGY · 2027</span>
          <h1>武理人的校招，<br /><em>从第一份简历开始。</em></h1>
          <p>只服务武汉理工大学学生：本校就业网的校招活动入口、2027 届校招节奏、重要专业对口公司官网与招聘入口，以及一份可以本地诊断的简历。</p>
          <div className="employment-hero-actions">
            <button type="button" onClick={() => setTab('majors')}>
              <BriefcaseBusiness size={15} />
              看专业对口
            </button>
            <button type="button" onClick={() => setTab('resume')}>
              <FileText size={15} />
              优化简历
            </button>
          </div>
        </div>
        <div className="employment-hero-side">
          <div><strong>{counts.campus}</strong><span>校招方向</span></div>
          <div><strong>{counts.majors}</strong><span>覆盖专业</span></div>
          <div><strong>{counts.companies}</strong><span>对口公司</span></div>
          <div><strong>12</strong><span>个月节奏</span></div>
        </div>
      </section>

      <div className="employment-source-bar">
        <ShieldCheck size={14} />
        <span>校招口径：武汉理工大学 · 2027 届。本校宣讲会/双选会看武理就业网，具体岗位以企业官网为准。</span>
        {employmentSources.map((source) => (
          <a key={source.name} href={source.url} target="_blank" rel="noreferrer">
            {source.name}
            <ExternalLink size={11} />
          </a>
        ))}
      </div>

      <div className="employment-tabs" role="tablist">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            className={tab === item.key ? 'active' : ''}
            onClick={() => setTab(item.key)}
          >
            <span>{item.label}</span>
            <em>{item.hint}</em>
          </button>
        ))}
      </div>

      <div className="employment-content">
        {tab === 'campus' && <JobsBoard key="campus" onOpenAi={onOpenAi} />}
        {tab === 'majors' && <MajorCompanies />}
        {tab === 'calendar' && <RecruitmentCalendar />}
        {tab === 'interview' && <InterviewCoach />}
        {tab === 'resume' && <ResumeOptimizer onOpenAi={onOpenAi} />}
      </div>
    </div>
  )
}
