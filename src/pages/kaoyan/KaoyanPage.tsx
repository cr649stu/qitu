import {
  ArrowUpRight,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  Database,
  ExternalLink,
  GraduationCap,
  Loader2,
  Scale,
  Search,
  ShieldCheck,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type {
  KaoyanCatalogResponse,
  KaoyanPolicy,
  KaoyanRetest,
  KaoyanSchool,
  KaoyanSchoolDetailResponse,
  KaoyanScoreLine,
  KaoyanScoreScope,
  KaoyanSource,
} from '../../../shared/kaoyan'
import { ChoiceDialog } from '../../components/ChoiceDialog'
import { DataReleaseBanner } from '../../components/DataReleaseBanner'
import { FreshnessBadge } from '../../components/FreshnessBadge'
import { getTrack } from '../../data/tracks'
import { kaoyanApi } from '../../lib/api'
import { navigate } from '../../lib/router'

const SCOPE_OPTIONS: Array<'全部' | KaoyanScoreScope> = [
  '全部',
  '校线',
  '院线',
  '专业线',
  '国家线',
]

const TABS = [
  { key: 'scores' as const, label: '院校分数', icon: Scale },
  { key: 'policies' as const, label: '招生政策', icon: BookOpenCheck },
  { key: 'retests' as const, label: '复试内容', icon: GraduationCap },
  { key: 'overview' as const, label: '院校总览', icon: Database },
]

type TabKey = (typeof TABS)[number]['key']

function openSource(url: string): void {
  if (url) void window.qitu.app.openExternal(url)
}

function SourceLink({ source }: { source: KaoyanSource }) {
  return (
    <button type="button" className="ky-source-link" onClick={() => openSource(source.url)}>
      <span className={`ky-source-kind is-${source.kind}`}>
        {source.kind === 'official' ? '官方原文' : '据官方整理'}
      </span>
      <span>{source.publisher}</span>
      {source.publishedAt && <em>{source.publishedAt}</em>}
      <ExternalLink size={11} />
    </button>
  )
}

function EmptyState({ title, children }: { title: string; children: string }) {
  return (
    <div className="ky-empty">
      <span className="ky-empty-icon">
        <Database size={20} />
      </span>
      <strong>{title}</strong>
      <p>{children}</p>
    </div>
  )
}

function SchoolTags({ school }: { school: KaoyanSchool }) {
  return (
    <span className="ky-school-tags">
      {school.tags.map((tag) => (
        <em key={tag} className={`is-${tag.toLowerCase()}`}>
          {tag === 'WUT' ? '武理' : tag}
        </em>
      ))}
    </span>
  )
}

function SchoolOverview({
  catalog,
  onSelect,
}: {
  catalog: KaoyanCatalogResponse
  onSelect: (schoolId: string) => void
}) {
  const [query, setQuery] = useState('')
  const [level, setLevel] = useState<'全部' | '有数据' | '985' | '211' | '双一流' | '非211双一流'>('全部')
  const stats = new Map(catalog.schoolStats.map((stat) => [stat.schoolId, stat]))
  const count985 = catalog.schools.filter((school) => school.tags.includes('985')).length
  const count211 = catalog.schools.filter((school) => school.tags.includes('211')).length
  const countNon211Double = catalog.schools.filter(
    (school) => !school.tags.includes('211') && school.tags.includes('双一流'),
  ).length
  const schools = catalog.schools.filter((school) => {
    if (query && !school.name.includes(query.trim())) return false
    const stat = stats.get(school.id)
    if (level === '有数据' && (!stat || stat.scores + stat.policies + stat.retests === 0)) return false
    if (level === '985' && !school.tags.includes('985')) return false
    if (level === '211' && !school.tags.includes('211')) return false
    if (level === '双一流' && !school.tags.includes('双一流')) return false
    if (level === '非211双一流' && (school.tags.includes('211') || !school.tags.includes('双一流'))) return false
    return true
  })

  return (
    <section className="ky-card ky-overview-card">
      <div className="ky-card-heading">
        <div>
          <span className="section-kicker">SCHOOL DIRECTORY · {catalog.schools.length}</span>
          <h2>院校总览</h2>
        </div>
        <span className="ky-count">{schools.length} 所</span>
      </div>
      <p className="ky-card-intro">
        按你的要求，只保留 95 所有官方数据的院校（78 所有分数 + 17 所只有政策/复试）；无数据院校已移除。
      </p>
      <p className="ky-level-summary">
        <span><b>{count985}</b> 所 985</span>
        <span><b>{count211}</b> 所 211</span>
        <span><b>{catalog.schools.length}</b> 所双一流</span>
        <span><b>{countNon211Double}</b> 所非 211 双一流</span>
      </p>
      <div className="ky-overview-tools">
        <div className="ky-level-chips">
          {(['全部', '有数据', '985', '211', '双一流', '非211双一流'] as const).map((item) => (
            <button
              key={item}
              type="button"
              className={level === item ? 'active' : ''}
              onClick={() => setLevel(item)}
            >
              {item}
            </button>
          ))}
        </div>
        <label className="ky-overview-search">
          <Search size={13} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索 147 所院校"
          />
        </label>
      </div>
      <div className="ky-table-wrap">
        <table className="ky-table ky-overview-table">
          <thead>
            <tr>
              <th>院校</th>
              <th>层次</th>
              <th>分数行</th>
              <th>政策</th>
              <th>复试</th>
              <th>状态</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {schools.map((school) => {
              const stat = stats.get(school.id)
              const total = (stat?.scores ?? 0) + (stat?.policies ?? 0) + (stat?.retests ?? 0)
              return (
                <tr key={school.id}>
                  <td><strong>{school.name}</strong></td>
                  <td><SchoolTags school={school} /></td>
                  <td className={stat?.scores ? 'ky-overview-has' : ''}>{stat?.scores ?? 0}</td>
                  <td className={stat?.policies ? 'ky-overview-has' : ''}>{stat?.policies ?? 0}</td>
                  <td className={stat?.retests ? 'ky-overview-has' : ''}>{stat?.retests ?? 0}</td>
                  <td>
                    <span className={`ky-overview-status ${total > 0 ? 'is-ready' : ''}`}>
                      {total > 0 ? '已录入' : '待补'}
                    </span>
                    <FreshnessBadge freshness={stat?.freshness} compact />
                  </td>
                  <td>
                    <button type="button" className="wut-text-button" onClick={() => onSelect(school.id)}>
                      查看
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {schools.length === 0 && <EmptyState title="没有匹配院校">换一个关键词或层次。</EmptyState>}
    </section>
  )
}

function ScoreTable({
  scores,
  scoreNotice,
}: {
  scores: KaoyanScoreLine[]
  scoreNotice?: KaoyanSource
}) {
  if (scores.length === 0) {
    return (
      <>
        <EmptyState title="这所学校还没有可逐项核对的分数行">
          官方图片版或尚未公开的分数线不会被估算成数字。招生政策与复试办法仍可查看；
          分数线原文如果有链接，会在下方保留。
        </EmptyState>
        {scoreNotice && (
          <div className="ky-score-notice">
            <span>该校分数线原图/原文</span>
            <SourceLink source={scoreNotice} />
          </div>
        )}
      </>
    )
  }
  return (
    <div className="ky-table-wrap">
      <table className="ky-table">
        <thead>
          <tr>
            <th>年份</th>
            <th>口径</th>
            <th>院系 / 专业</th>
            <th>学位</th>
            <th>总分</th>
            <th>政治</th>
            <th>外语</th>
            <th>业务课一</th>
            <th>业务课二</th>
            <th>来源</th>
          </tr>
        </thead>
        <tbody>
          {scores.map((score) => (
            <tr key={score.id}>
              <td>
                {score.year}
                <FreshnessBadge freshness={score.freshness} compact />
              </td>
              <td>
                <span className="ky-scope">{score.scope}</span>
              </td>
              <td>
                <strong>{score.majorName ?? score.department ?? '学校总体'}</strong>
                {score.department && score.majorName && <em>{score.department}</em>}
                {score.note && <p>{score.note}</p>}
              </td>
              <td>{score.degreeType ?? '—'}</td>
              <td className="ky-score-total">{score.total}</td>
              <td>{score.politics ?? '—'}</td>
              <td>{score.foreign ?? '—'}</td>
              <td>{score.subject1 ?? '—'}</td>
              <td>{score.subject2 ?? '—'}</td>
              <td>
                <button
                  type="button"
                  className="ky-table-source"
                  onClick={() => openSource(score.source.url)}
                >
                  {score.source.publisher}
                  <ExternalLink size={10} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function ScoreRequirements({ policies }: { policies: KaoyanPolicy[] }) {
  const relevant = policies.filter((policy) => policy.category === '复试录取办法')
  if (relevant.length === 0) return null
  return (
    <div className="ky-requirement-list">
      {relevant.slice(0, 2).map((policy) => (
        <div key={policy.id} className="ky-requirement">
          <span>{policy.year} 届</span>
          <p>{policy.summary}</p>
          <SourceLink source={policy.source} />
        </div>
      ))}
    </div>
  )
}

function PolicyCard({ policy }: { policy: KaoyanPolicy }) {
  return (
    <article className="ky-policy-card">
      <div className="ky-policy-head">
        <span className="ky-year-badge">{policy.year}</span>
        <span className="ky-category">{policy.category}</span>
        <FreshnessBadge freshness={policy.freshness} />
        <span className="ky-verified">
          <CheckCircle2 size={12} /> 官方来源
        </span>
      </div>
      <h3>{policy.title}</h3>
      <p>{policy.summary}</p>
      <div className="ky-policy-footer">
        <SourceLink source={policy.source} />
        <span>核验于 {policy.verifiedAt}</span>
      </div>
    </article>
  )
}

function RetestCard({ retest }: { retest: KaoyanRetest }) {
  return (
    <article className="ky-retest-card">
      <div className="ky-policy-head">
        <span className="ky-year-badge">{retest.year}</span>
        <span className="ky-category">{retest.department ?? '学校复试办法'}</span>
        <FreshnessBadge freshness={retest.freshness} />
      </div>
      <h3>{retest.majorName ?? retest.department ?? '学校复试内容'}</h3>
      {retest.form && (
        <div className="ky-retest-block">
          <span>复试形式</span>
          <p>{retest.form}</p>
        </div>
      )}
      {retest.written && retest.written.length > 0 && (
        <div className="ky-retest-block">
          <span>笔试 / 实践</span>
          <ul>
            {retest.written.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </div>
      )}
      {retest.interview && retest.interview.length > 0 && (
        <div className="ky-retest-block">
          <span>面试 / 综合考核</span>
          <ul>
            {retest.interview.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </div>
      )}
      {retest.referenceBooks && retest.referenceBooks.length > 0 && (
        <div className="ky-retest-block">
          <span>参考书目</span>
          <ul>
            {retest.referenceBooks.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </div>
      )}
      {retest.weights && retest.weights.length > 0 && (
        <div className="ky-retest-block">
          <span>成绩计算 / 权重</span>
          <ul>
            {retest.weights.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </div>
      )}
      {retest.note && <p className="ky-retest-note">{retest.note}</p>}
      <div className="ky-policy-footer">
        <SourceLink source={retest.source} />
        <span>核验于 {retest.verifiedAt}</span>
      </div>
    </article>
  )
}

export function KaoyanPage() {
  const track = getTrack('kaoyan')
  const [catalog, setCatalog] = useState<KaoyanCatalogResponse | null>(null)
  const [detail, setDetail] = useState<KaoyanSchoolDetailResponse | null>(null)
  const [selectedSchoolId, setSelectedSchoolId] = useState('s096')
  const [tab, setTab] = useState<TabKey>('scores')
  const [year, setYear] = useState(2026)
  const [scope, setScope] = useState<'全部' | KaoyanScoreScope>('全部')
  const [majorFilter, setMajorFilter] = useState('全部')
  const [majorPickerOpen, setMajorPickerOpen] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    void kaoyanApi
      .catalog()
      .then((data) => {
        if (active) setCatalog(data)
      })
      .catch((caught) => {
        if (active) setError((caught as Error).message || '读取考研院校库失败。')
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    setLoading(true)
    void kaoyanApi
      .school(selectedSchoolId)
      .then((data) => {
        if (active) {
          setDetail(data)
          setError('')
        }
      })
      .catch((caught) => {
        if (active) setError((caught as Error).message || '读取院校资料失败。')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [selectedSchoolId])

  const selectedSchool = catalog?.schools.find((school) => school.id === selectedSchoolId)
  const majorOptions = useMemo(() => {
    const counts = new Map<string, number>()
    for (const score of detail?.scores ?? []) {
      if (score.year !== year) continue
      counts.set(score.majorName ?? '未注明', (counts.get(score.majorName ?? '未注明') ?? 0) + 1)
    }
    return [
      { id: '全部', label: '全部专业', hint: `${year} 届全部` },
      ...[...counts.entries()]
        .sort((a, b) => a[0].localeCompare(b[0], 'zh-CN'))
        .map(([name, count]) => ({ id: name, label: name, hint: `${count} 条分数` })),
    ]
  }, [detail, year])

  useEffect(() => {
    setMajorFilter('全部')
  }, [selectedSchoolId, year])

  const filteredScores = useMemo(
    () =>
      detail?.scores.filter((score) => {
        if (score.year !== year) return false
        if (scope !== '全部' && score.scope !== scope) return false
        if (majorFilter !== '全部' && (score.majorName ?? '未注明') !== majorFilter) return false
        return true
      }) ?? [],
    [detail, majorFilter, scope, year],
  )
  const policies = detail?.policies.filter((policy) => policy.year === year) ?? []
  const retests = detail?.retests.filter((retest) => retest.year === year) ?? []
  const scoreNotice = detail?.policies.find(
    (policy) => policy.year === year && policy.title.includes('分数线'),
  )?.source
  const yearPolicies = detail?.policies ?? []
  const yearRetests = detail?.retests ?? []
  const coveredSchools = (catalog?.schoolStats ?? [])
    .filter((stat) => stat.scores > 0)
    .map((stat) => ({
      stat,
      school: catalog?.schools.find((school) => school.id === stat.schoolId),
    }))
    .filter((item) => item.school)
    .sort((a, b) => b.stat.scores - a.stat.scores)
    .slice(0, 6)
  const pickerOptions = useMemo(
    () =>
      (catalog?.schools ?? []).map((school) => {
        const stat = catalog?.schoolStats.find((item) => item.schoolId === school.id)
        const tags = school.tags.map((tag) => (tag === 'WUT' ? '武理' : tag)).join(' · ')
        const coverage = stat && stat.scores > 0 ? ` · 已录入 ${stat.scores} 条分数` : ''
        return {
          id: school.id,
          label: school.name,
          hint: `${tags}${coverage}`,
        }
      }),
    [catalog],
  )

  if (error && !catalog) {
    return (
      <div className="page ky-page">
        <div className="ky-fatal">
          <Database size={26} />
          <h1>考研院校库没有加载成功</h1>
          <p>{error}</p>
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            重新加载
          </button>
        </div>
      </div>
    )
  }

  if (!catalog) {
    return (
      <div className="page ky-page">
        <div className="ky-loading">
          <Loader2 size={20} className="spin" />
          正在加载 147 所院校目录…
        </div>
      </div>
    )
  }

  return (
    <div className="page ky-page">
      <div className="page-breadcrumb">
        <button type="button" onClick={() => navigate('/')}>总览</button>
        <span>›</span>
        <span>三大赛道</span>
        <span>›</span>
        <strong>{track.name}</strong>
      </div>

      <section className="ky-hero">
        <div className="ky-hero-copy">
          <span className="ky-kicker">POSTGRADUATE ADMISSION INTELLIGENCE</span>
          <h1>
            考研，不只看国家线。
            <br />
            <em>要看学校、学院和专业。</em>
          </h1>
          <p>
            按你的要求保留 95 所有官方数据的院校：78 所有结构化分数，17 所只有政策/复试。
            每条可追溯，查不到就标缺口。
          </p>
          <div className="ky-hero-actions">
            <button type="button" className="btn btn-primary" onClick={() => setPickerOpen(true)}>
              选择院校
              <ChevronDown size={15} />
            </button>
            <button type="button" className="btn btn-ghost on-dark" onClick={() => navigate('/track/baoyan')}>
              去看保研
              <ArrowUpRight size={14} />
            </button>
          </div>
        </div>
        <div className="ky-hero-stats">
          <div>
            <strong>{catalog.coverage.schools}</strong>
            <span>院校</span>
          </div>
          <div>
            <strong>{catalog.coverage.scoreCount}</strong>
            <span>分数行</span>
          </div>
          <div>
            <strong>{catalog.coverage.policyCount}</strong>
            <span>政策</span>
          </div>
          <div>
            <strong>{catalog.coverage.retestCount}</strong>
            <span>复试内容</span>
          </div>
          <p><ShieldCheck size={12} /> 只录官方来源 · 核验于 {catalog.coverage.lastVerifiedAt}</p>
        </div>
      </section>

      <DataReleaseBanner
        release={catalog.dataRelease}
        currentCycleYear={catalog.currentCycleYear}
        missingCurrentCycle={!catalog.years.includes(catalog.currentCycleYear)}
      />

      <div className="ky-tabs">
        {TABS.map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.key}
              type="button"
              className={tab === item.key ? 'active' : ''}
              onClick={() => setTab(item.key)}
            >
              <Icon size={15} />
              {item.label}
            </button>
          )
        })}
        <span className="ky-tabs-note">
          {catalog.years.length > 0 ? `${catalog.years[0]}—${catalog.years[catalog.years.length - 1]} 年` : '暂无年份'}
        </span>
      </div>

      <div className="ky-note">
        <ShieldCheck size={14} />
        <p>
          分数只来自学校研究生院/学院官方公告；图片版未完成逐行核对时不填数字。政策与复试内容只做摘要，最终以原文为准。
        </p>
      </div>

      <div className={`ky-layout ${tab === 'overview' ? 'is-overview' : ''}`}>
        <main className="ky-main">
          <div className="ky-school-bar">
            <button type="button" className="ky-school-trigger" onClick={() => setPickerOpen(true)}>
              <span className="ky-school-icon"><GraduationCap size={17} /></span>
              <span>
                <strong>{selectedSchool?.name ?? '选择院校'}</strong>
                {selectedSchool && <em>{selectedSchool.tags.map((tag) => (tag === 'WUT' ? '武理' : tag)).join(' · ')}</em>}
              </span>
              <ChevronDown size={16} />
            </button>
            <div className="ky-school-filters">
              <div className="ky-year-chips" role="group" aria-label="选择年份">
                {catalog.years.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={year === item ? 'active' : ''}
                    onClick={() => setYear(item)}
                  >
                    {item} 届
                  </button>
                ))}
              </div>
              <button
                type="button"
                className={`ky-major-trigger ${majorFilter !== '全部' ? 'is-active' : ''}`}
                onClick={() => setMajorPickerOpen(true)}
                title="选择专业查看分数线"
              >
                <Search size={12} />
                <span>{majorFilter === '全部' ? '全部专业' : majorFilter}</span>
                <ChevronDown size={13} />
              </button>
            </div>
          </div>

          {loading ? (
            <div className="ky-loading"><Loader2 size={18} className="spin" /> 正在读取院校资料…</div>
          ) : tab === 'scores' ? (
            <section className="ky-card">
              <div className="ky-card-heading">
                <div>
                  <span className="section-kicker">SCORE LINES · {year}</span>
                  <h2>复试分数线</h2>
                </div>
                <div className="ky-scope-chips">
                  {SCOPE_OPTIONS.map((item) => (
                    <button
                      key={item}
                      type="button"
                      className={scope === item ? 'active' : ''}
                      onClick={() => setScope(item)}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>
              <p className="ky-card-intro">
                {selectedSchool?.name} · {year} 届 · {majorFilter === '全部' ? '全部专业' : majorFilter}。
                只展示可打开原文逐项核对的分数；校线、院线、专业线分开标注。
              </p>
              <ScoreTable scores={filteredScores} scoreNotice={scoreNotice} />
              {detail && <ScoreRequirements policies={yearPolicies} />}
              {detail && detail.policies.length > 0 && (
                <div className="ky-source-row">
                  <SourceLink source={detail.policies[0].source} />
                  <span>完整政策见“招生政策”</span>
                </div>
              )}
            </section>
          ) : tab === 'policies' ? (
            <section className="ky-card">
              <div className="ky-card-heading">
                <div>
                  <span className="section-kicker">POLICIES · {year}</span>
                  <h2>招生与复试政策</h2>
                </div>
                <span className="ky-count">{policies.length} 条</span>
              </div>
              {policies.length > 0 ? (
                <div className="ky-card-list">
                  {policies.map((policy) => <PolicyCard key={policy.id} policy={policy} />)}
                </div>
              ) : (
                <EmptyState title={`${year} 届政策尚未录入`}>
                  只录入能打开原文的官方通知；没有找到就不补“据说”。可切换年份或选择其他院校。
                </EmptyState>
              )}
            </section>
          ) : tab === 'retests' ? (
            <section className="ky-card">
              <div className="ky-card-heading">
                <div>
                  <span className="section-kicker">RETEST · {year}</span>
                  <h2>复试内容</h2>
                </div>
                <span className="ky-count">{retests.length} 条</span>
              </div>
              {retests.length > 0 ? (
                <div className="ky-card-list">
                  {retests.map((retest) => <RetestCard key={retest.id} retest={retest} />)}
                </div>
              ) : (
                <EmptyState title={`${year} 届复试内容尚未录入`}>
                  学校级复试办法和学院专业笔试/面试内容会分开收录；图片或附件无法核对的不会转述成确定信息。
                </EmptyState>
              )}
            </section>
          ) : (
            <SchoolOverview
              catalog={catalog}
              onSelect={(schoolId) => {
                setSelectedSchoolId(schoolId)
                setTab('scores')
              }}
            />
          )}
        </main>

        <aside className="ky-side">
          <section className="ky-side-card">
            <span className="section-kicker">SCHOOL PROFILE</span>
            <h2>{selectedSchool?.name ?? '院校'}</h2>
            {selectedSchool && <SchoolTags school={selectedSchool} />}
            <FreshnessBadge freshness={detail?.schoolFreshness} />
            <div className="ky-school-meta">
              <div>
                <span>
                  {catalog.years.length > 0
                    ? `${catalog.years[0]}—${catalog.years[catalog.years.length - 1]}`
                    : '暂无年份'}
                </span>
                <strong>{yearPolicies.length + yearRetests.length > 0 ? '有政策/复试记录' : '待补'}</strong>
              </div>
              <div>
                <span>分数行</span>
                <strong>{detail?.scores.length ?? 0}</strong>
              </div>
              <div>
                <span>覆盖说明</span>
                <p>{detail?.coverageNote ?? '正在读取…'}</p>
              </div>
            </div>
            {selectedSchool?.graduateUrl && (
              <button
                type="button"
                className="btn btn-ghost btn-sm ky-school-link"
                onClick={() => openSource(selectedSchool.graduateUrl as string)}
              >
                打开研究生院
                <ExternalLink size={13} />
              </button>
            )}
          </section>

          <section className="ky-side-card ky-source-card">
            <span className="section-kicker">SOURCE POLICY</span>
            <h2>数据口径</h2>
            <div className="ky-source-legend">
              <span className="ky-source-kind is-official">官方原文</span>
              <p>学校研究生院/学院公告。分数、政策、复试内容均以此为准。</p>
            </div>
            <div className="ky-source-legend">
              <span className="ky-source-kind is-derived-official">据官方整理</span>
              <p>仅用于把官方附件汇总成结构化行；不改变原文数值。</p>
            </div>
            <p className="ky-source-note">{catalog.sourceNote}</p>
          </section>

          <section className="ky-side-card ky-gap-card">
            <span className="section-kicker">COVERAGE</span>
            <h2>当前覆盖</h2>
            <div className="ky-coverage-list">
              <div><span>有分数</span><strong>{catalog.coverage.schoolsWithScores} / {catalog.coverage.schools}</strong></div>
              <div><span>有政策</span><strong>{catalog.coverage.schoolsWithPolicies} / {catalog.coverage.schools}</strong></div>
              <div><span>有复试</span><strong>{catalog.coverage.schoolsWithRetests} / {catalog.coverage.schools}</strong></div>
            </div>
            <p>覆盖率会随批次补全；缺口不隐藏，也不拿机构文章凑数。</p>
          </section>

          {coveredSchools.length > 0 && (
            <section className="ky-side-card">
              <span className="section-kicker">AVAILABLE NOW</span>
              <h2>已录入分数</h2>
              <div className="ky-covered-list">
                {coveredSchools.map(({ stat, school }) => (
                  <button
                    key={stat.schoolId}
                    type="button"
                    onClick={() => {
                      setSelectedSchoolId(stat.schoolId)
                      setTab('scores')
                    }}
                  >
                    <span>{school?.name}</span>
                    <em>{stat.scores} 条</em>
                  </button>
                ))}
              </div>
            </section>
          )}
        </aside>
      </div>

      {majorPickerOpen && (
        <ChoiceDialog
          title="选择专业"
          description={`${selectedSchool?.name ?? ''} · ${year} 届。选择专业后，分数表只显示该专业。`}
          icon={<Search size={18} />}
          options={majorOptions}
          selectedId={majorFilter}
          searchPlaceholder="搜索专业名称或代码"
          onSelect={(id) => {
            setMajorFilter(id)
            setMajorPickerOpen(false)
          }}
          onClose={() => setMajorPickerOpen(false)}
        />
      )}

      {pickerOpen && (
        <ChoiceDialog
          title="选择院校"
          description={`${catalog.schools.length} 所：仅保留有官方分数/政策/复试数据的院校。可搜索学校名。`}
          icon={<Search size={18} />}
          options={pickerOptions}
          selectedId={selectedSchoolId}
          searchPlaceholder="搜索院校名称"
          onSelect={(id) => {
            setSelectedSchoolId(id)
            setPickerOpen(false)
          }}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </div>
  )
}
