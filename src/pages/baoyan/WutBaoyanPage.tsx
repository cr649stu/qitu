import {
  ArrowUpRight,
  BookOpenCheck,
  CalendarCheck2,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Database,
  ExternalLink,
  GraduationCap,
  Loader2,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserRound,
} from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { DataReleaseBanner } from '../../components/DataReleaseBanner'
import { FreshnessBadge } from '../../components/FreshnessBadge'
import type {
  CollegeDetailResponse,
  CompetitionsResponse,
  PoliciesResponse,
  SourceKind,
  SourceRef,
  WutCatalogResponse,
} from '../../../shared/wut'
import { Modal } from '../../components/Modal'
import { ChoiceDialog } from '../../components/ChoiceDialog'
import { useAuth } from '../../auth/AuthContext'
import { wutApi } from '../../lib/api'
import { getTrack } from '../../data/tracks'
import { navigate } from '../../lib/router'

interface WutBaoyanPageProps {
  onOpenAi: (prompt?: string) => void
}

type TabKey = 'college' | 'policy' | 'competition' | 'calendar' | 'destination'

const TABS: Array<{ key: TabKey; label: string; icon: typeof GraduationCap }> = [
  { key: 'college', label: '我的学院', icon: GraduationCap },
  { key: 'policy', label: '政策与规则', icon: BookOpenCheck },
  { key: 'competition', label: '竞赛加分', icon: Trophy },
  { key: 'calendar', label: '竞赛日历', icon: CalendarDays },
  { key: 'destination', label: '去向样本', icon: MapPin },
]

const SOURCE_LABEL: Record<SourceKind, string> = {
  official: '官方原文',
  'derived-official': '据官方公示整理',
  'unofficial-sample': '非官方样本',
}

function openSource(url: string): void {
  if (!url) return
  void window.qitu.app.openExternal(url)
}

function SourceBadge({ kind }: { kind: SourceKind }) {
  return <span className={`wut-source-badge is-${kind}`}>{SOURCE_LABEL[kind]}</span>
}

function SourceLink({ source }: { source: SourceRef }) {
  return (
    <button
      type="button"
      className="wut-source-link"
      onClick={() => openSource(source.url)}
      title={source.title}
    >
      <SourceBadge kind={source.kind} />
      <span>{source.publisher}</span>
      {source.publishedAt && <em>{source.publishedAt}</em>}
      <ExternalLink size={11} />
    </button>
  )
}

function EmptyState({
  title,
  children,
  action,
}: {
  title: string
  children: string
  action?: { label: string; onClick: () => void }
}) {
  return (
    <div className="wut-empty">
      <span className="wut-empty-icon">
        <Database size={20} />
      </span>
      <strong>{title}</strong>
      <p>{children}</p>
      {action && (
        <button type="button" className="wut-text-button" onClick={action.onClick}>
          {action.label}
          <ArrowUpRight size={13} />
        </button>
      )}
    </div>
  )
}

function ProfileCard({
  catalog,
  detail,
  onEdit,
}: {
  catalog: WutCatalogResponse
  detail: CollegeDetailResponse | null
  onEdit: () => void
}) {
  const { user } = useAuth()
  const profile = user?.profile
  if (!profile) return null
  const college = catalog.colleges.find((item) => item.id === profile.collegeId)
  const major = catalog.majors.find((item) => item.id === profile.majorId)
  const rule = detail?.rules.find((item) => item.graduationYear === profile.graduationYear)

  return (
    <section className="wut-profile-card">
      <div className="wut-profile-card-head">
        <span className="wut-profile-avatar">
          <UserRound size={18} />
        </span>
        <div>
          <span className="section-kicker">MY BAOYAN PROFILE</span>
          <h2>{user?.displayName || user?.username}</h2>
        </div>
        <button type="button" className="wut-text-button" onClick={onEdit}>
          修改
        </button>
      </div>
      <div className="wut-profile-facts">
        <div>
          <span>毕业届别</span>
          <strong>{profile.graduationYear} 届</strong>
        </div>
        <div>
          <span>学院</span>
          <strong>{college?.name ?? '未匹配'}</strong>
        </div>
        <div>
          <span>专业</span>
          <strong>{major?.name ?? '未匹配'}</strong>
        </div>
      </div>
      <div className={`wut-profile-status ${rule ? 'is-ready' : ''}`}>
        <span>
          {rule ? <CheckCircle2 size={13} /> : <Database size={13} />}
          {rule
            ? `已收录你所在学院 ${profile.graduationYear} 届方案`
            : `${profile.graduationYear} 届学院方案尚未完成核验`}
        </span>
        {!rule && (
          <button type="button" onClick={onEdit}>
            检查档案
          </button>
        )}
      </div>
    </section>
  )
}

function ProfileEditDialog({
  catalog,
  onClose,
  onSaved,
}: {
  catalog: WutCatalogResponse
  onClose: () => void
  onSaved: (year: number, collegeId: string, majorId: string) => void
}) {
  const { user, saveProfile } = useAuth()
  const profile = user?.profile
  const [year, setYear] = useState(profile ? String(profile.graduationYear) : '')
  const [collegeId, setCollegeId] = useState(profile?.collegeId ?? '')
  const [majorId, setMajorId] = useState(profile?.majorId ?? '')
  const [picker, setPicker] = useState<'college' | 'major' | null>(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  const majors = useMemo(
    () =>
      catalog.majors
        .filter((major) => major.collegeId === collegeId && major.status !== 'stopped')
        .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN')),
    [catalog.majors, collegeId],
  )
  const selectedCollege = catalog.colleges.find((college) => college.id === collegeId)
  const selectedMajor = majors.find((major) => major.id === majorId)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!year || !collegeId || !majorId) {
      setError('请选择完整的届别、学院和专业。')
      return
    }
    setPending(true)
    setError('')
    try {
      await saveProfile({
        graduationYear: Number(year),
        collegeId,
        majorId,
      })
      onSaved(Number(year), collegeId, majorId)
      onClose()
    } catch (caught) {
      setError((caught as Error).message || '保存失败，请稍后重试。')
    } finally {
      setPending(false)
    }
  }

  return (
    <Modal
      title="更新保研档案"
      description="档案用于优先展示你所在学院和专业的数据，不会限制你查看其他学院。"
      icon={<GraduationCap size={18} />}
      size="sm"
      onClose={onClose}
    >
      <form className="auth-form" onSubmit={(event) => void submit(event)}>
        <div className="auth-field">
          <span>毕业届别</span>
          <div className="auth-choice-chips" role="group" aria-label="选择毕业届别">
            {catalog.graduationYears.map((item) => (
              <button
                key={item}
                type="button"
                className={year === String(item) ? 'active' : ''}
                onClick={() => {
                  setYear(String(item))
                  setError('')
                }}
              >
                {item} 届
              </button>
            ))}
          </div>
        </div>
        <div className="auth-field">
          <span>学院</span>
          <button
            type="button"
            className={`auth-picker ${selectedCollege ? '' : 'is-placeholder'}`}
            onClick={() => setPicker('college')}
          >
            <BookOpenCheck size={16} />
            <span>{selectedCollege?.name ?? '点击选择学院'}</span>
            <ChevronDown size={15} />
          </button>
        </div>
        <div className="auth-field">
          <span>专业</span>
          <button
            type="button"
            className={`auth-picker ${selectedMajor ? '' : 'is-placeholder'}`}
            onClick={() => {
              if (collegeId) setPicker('major')
            }}
            disabled={!collegeId}
          >
            <MapPin size={16} />
            <span>{selectedMajor?.name ?? (collegeId ? '点击选择专业' : '请先选择学院')}</span>
            <ChevronDown size={15} />
          </button>
        </div>
        {error && <p className="auth-error">{error}</p>}
        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            取消
          </button>
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {pending ? <Loader2 size={15} className="spin" /> : <CheckCircle2 size={15} />}
            保存档案
          </button>
        </div>
      </form>
      {picker === 'college' && (
        <ChoiceDialog
          title="选择学院"
          description="点击学院即可切换，学院决定可选专业。"
          icon={<BookOpenCheck size={18} />}
          options={catalog.colleges.map((college) => ({
            id: college.id,
            label: college.name,
            hint: college.site.replace(/^https?:\/\//, '').replace(/\/$/, ''),
          }))}
          selectedId={collegeId}
          searchPlaceholder="搜索学院名称"
          onSelect={(id) => {
            setCollegeId(id)
            setMajorId('')
            setPicker(null)
            setError('')
          }}
          onClose={() => setPicker(null)}
        />
      )}
      {picker === 'major' && (
        <ChoiceDialog
          title="选择专业"
          description={selectedCollege ? `${selectedCollege.name} · ${majors.length} 个专业` : undefined}
          icon={<MapPin size={18} />}
          options={majors.map((major) => ({
            id: major.id,
            label: major.name,
            badge: major.status === 'new' ? '2026 新设' : undefined,
          }))}
          selectedId={majorId}
          searchPlaceholder="搜索专业名称"
          onSelect={(id) => {
            setMajorId(id)
            setPicker(null)
            setError('')
          }}
          onClose={() => setPicker(null)}
        />
      )}
    </Modal>
  )
}

function YearChips({
  years,
  value,
  onChange,
}: {
  years: number[]
  value: number
  onChange: (year: number) => void
}) {
  return (
    <div className="wut-year-chips" role="group" aria-label="选择届别">
      {years.map((year) => (
        <button
          key={year}
          type="button"
          className={value === year ? 'active' : ''}
          onClick={() => onChange(year)}
        >
          {year} 届
        </button>
      ))}
    </div>
  )
}

function CollegeDataTab({
  catalog,
  policies,
  detail,
  selectedYear,
  setSelectedYear,
  selectedCollegeId,
  setSelectedCollegeId,
  loading,
  onEditProfile,
  onOpenAi,
}: {
  catalog: WutCatalogResponse
  policies: PoliciesResponse
  detail: CollegeDetailResponse | null
  selectedYear: number
  setSelectedYear: (year: number) => void
  selectedCollegeId: string
  setSelectedCollegeId: (id: string) => void
  loading: boolean
  onEditProfile: () => void
  onOpenAi: (prompt?: string) => void
}) {
  const rule = detail?.rules.find((item) => item.graduationYear === selectedYear)
  const policy = policies.policies.find((item) => item.cycle === String(selectedYear))
  const sources = detail?.sources ?? []
  const selectedCollege = catalog.colleges.find((item) => item.id === selectedCollegeId)
  const [collegePickerOpen, setCollegePickerOpen] = useState(false)
  const yearOptions = useMemo(() => {
    const years = new Set<number>(catalog.graduationYears)
    detail?.rules.forEach((item) => years.add(item.graduationYear))
    detail?.scoreReferences.forEach((item) => years.add(item.graduationYear))
    years.add(selectedYear)
    return [...years].sort((a, b) => b - a)
  }, [catalog.graduationYears, detail, selectedYear])

  return (
    <div className="wut-college-layout">
      <div className="wut-college-main">
        <div className="wut-filter-bar">
          <div className="wut-filter">
            <span>学院</span>
            <button
              type="button"
              className="wut-picker-trigger"
              onClick={() => setCollegePickerOpen(true)}
              aria-haspopup="dialog"
            >
              {selectedCollege?.name ?? '点击选择学院'}
              <ChevronDown size={14} />
            </button>
          </div>
          <YearChips
            years={yearOptions}
            value={selectedYear}
            onChange={setSelectedYear}
          />
        </div>

        <div className="wut-note-bar">
          <ShieldCheck size={14} />
          <span>{detail?.coverageNote ?? '正在读取该学院数据…'}</span>
          <button type="button" onClick={onEditProfile}>
            我的档案
          </button>
        </div>

        {loading ? (
          <div className="wut-loading">
            <Loader2 size={18} className="spin" />
            正在读取 {detail?.college.name ?? '学院'} 资料…
          </div>
        ) : (
          <>
            <section className="wut-rule-card">
              <div className="wut-card-heading">
                <div>
                  <span className="section-kicker">ELIGIBILITY & QUOTAS</span>
                  <h2>{detail?.college.name ?? '学院'} · {selectedYear} 届</h2>
                </div>
                {rule ? <SourceBadge kind={rule.source.kind} /> : <span className="wut-unknown">未核验</span>}
                {rule && <FreshnessBadge freshness={rule.freshness} />}
              </div>

              {rule ? (
                <>
                  <div className="wut-quota-strip">
                    <div>
                      <span>A 类名额</span>
                      <strong>{rule.aQuota ?? '—'}</strong>
                    </div>
                    <div>
                      <span>B 类名额</span>
                      <strong>{rule.bQuota ?? '—'}</strong>
                    </div>
                    <div>
                      <span>适用届别</span>
                      <strong>{rule.graduationYear} 届</strong>
                    </div>
                  </div>

                  <div className="wut-rule-columns">
                    <div>
                      <h3>学院资格门槛</h3>
                      <ul className="wut-check-list">
                        {rule.thresholds.map((threshold) => (
                          <li key={threshold}>{threshold}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h3>专业名额分配</h3>
                      {rule.majorQuotas.length > 0 ? (
                        <div className="wut-quota-list">
                          {rule.majorQuotas.map((quota) => (
                            <div key={`${quota.majorName}-${quota.aQuota}-${quota.bQuota}`}>
                              <span>{quota.majorName}</span>
                              <strong>
                                A {quota.aQuota ?? '—'} / B {quota.bQuota ?? '—'}
                              </strong>
                              {quota.note && <em>{quota.note}</em>}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="wut-muted">
                          学院方案未在正文中给出可机读的专业名额表，暂不录入推测数字。
                        </p>
                      )}
                    </div>
                  </div>

                  {rule.note && <p className="wut-card-note">{rule.note}</p>}
                  <div className="wut-source-row">
                    <div className="wut-source-inline">
                      <SourceLink source={rule.source} />
                      {rule.candidateListUrl && (
                        <button
                          type="button"
                          className="wut-text-button"
                          onClick={() => openSource(rule.candidateListUrl)}
                        >
                          查看学院公示名单
                          {rule.candidateListHasTotalScore && <em>含总分</em>}
                          <ArrowUpRight size={12} />
                        </button>
                      )}
                    </div>
                    <span className="wut-verified">核验于 {rule.source.retrievedAt}</span>
                  </div>
                </>
              ) : (
                <EmptyState
                  title="这一届的学院方案还没有核验入库"
                  action={
                    detail
                      ? {
                          label: '去学院官网查看通知',
                          onClick: () => openSource(detail.college.site),
                        }
                      : undefined
                  }
                >
                  我们不会用“差不多”的数字填空。已收录的规则见下方的来源区；新方案公开后会补充。
                </EmptyState>
              )}
            </section>

            <section className="wut-data-card">
              <div className="wut-card-heading">
                <div>
                  <span className="section-kicker">SCORE REFERENCE</span>
                  <h2>最低综合分参考</h2>
                </div>
                <span className="wut-derived-badge">据官方公示整理</span>
              </div>
              <p className="wut-card-intro">
                只从官方公示名单中，按“正选”记录和专业汇总最低总分；不是学校划定的分数线，也不代表下一届会相同。姓名、学号不会展示。
              </p>
              {detail && detail.scoreReferences.filter((item) => item.graduationYear === selectedYear).length > 0 ? (
                <div className="wut-table-wrap">
                  <table className="wut-table">
                    <thead>
                      <tr>
                        <th>专业</th>
                        <th>类别</th>
                        <th>最低总分</th>
                        <th>正选 / 候选</th>
                        <th>来源</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.scoreReferences
                        .filter((item) => item.graduationYear === selectedYear)
                        .map((item) => (
                          <tr key={`${item.majorName}-${item.category}`}>
                            <td>{item.majorName}</td>
                            <td>
                              <span className={`wut-category is-${item.category.toLowerCase()}`}>
                                {item.category} 类
                              </span>
                            </td>
                            <td className="wut-score">
                              {item.minTotal === null ? '—' : item.minTotal.toFixed(2)}
                            </td>
                            <td>
                              {item.selectedCount ?? '—'} / {item.candidateCount ?? '—'}
                            </td>
                            <td>
                              <button
                                type="button"
                                className="wut-table-source"
                                onClick={() => openSource(item.source.url)}
                              >
                                {item.source.publisher}
                                <ExternalLink size={10} />
                              </button>
                              <FreshnessBadge freshness={item.freshness} compact />
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState title="尚未解析出可复核的最低分">
                  部分学院会公示带总分的汇总表 PDF。我们只录入能够完整识别“正选”与专业的数据；尚未处理完的不会填入估算值。
                </EmptyState>
              )}
            </section>

            <section className="wut-data-card">
              <div className="wut-card-heading">
                <div>
                  <span className="section-kicker">DESTINATION SAMPLES</span>
                  <h2>去向样本</h2>
                </div>
                <span className="wut-unofficial-badge">非官方样本</span>
              </div>
              {detail && detail.destinationSamples.length > 0 ? (
                <div className="wut-destination-mini-list">
                  {detail.destinationSamples.slice(0, 3).map((sample) => (
                    <button
                      key={sample.id}
                      type="button"
                      className="wut-destination-mini"
                      onClick={() => openSource(sample.url)}
                    >
                      <span>
                        <strong>{sample.title}</strong>
                        <em>{sample.year} · {sample.publisher}</em>
                      </span>
                      <ArrowUpRight size={14} />
                    </button>
                  ))}
                </div>
              ) : (
                <EmptyState title="暂未收集到可靠去向样本">
                  去向不是学校统一公开的数据。我们只接收能打开原文、能核对学院/专业/年份的公众号、新闻网或经验帖，并逐条标注“非官方样本”。
                </EmptyState>
              )}
            </section>

            {sources.length > 0 && (
              <section className="wut-source-section">
                <div className="wut-card-heading">
                  <div>
                    <span className="section-kicker">SOURCES</span>
                    <h2>本页来源</h2>
                  </div>
                </div>
                <div className="wut-source-list">
                  {sources.map((source) => (
                    <SourceLink key={source.id} source={source} />
                  ))}
                  {policy && <SourceLink source={policy.source} />}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      <aside className="wut-college-side">
        <ProfileCard catalog={catalog} detail={detail} onEdit={onEditProfile} />
        <section className="wut-legend-card">
          <span className="section-kicker">HOW TO READ</span>
          <h2>数据分级</h2>
          <div className="wut-legend-row">
            <SourceBadge kind="official" />
            <p>学校或学院官网原文。政策、名额、门槛以此为准。</p>
          </div>
          <div className="wut-legend-row">
            <SourceBadge kind="derived-official" />
            <p>从官方公示名单中去名整理出的最低总分，不是官方划线。</p>
          </div>
          <div className="wut-legend-row">
            <SourceBadge kind="unofficial-sample" />
            <p>公众号、新闻网或经验帖，只代表样本，不构成统计。</p>
          </div>
        </section>
        <section className="wut-ai-card">
          <span className="wut-ai-icon">
            <Sparkles size={17} />
          </span>
          <span className="section-kicker">AI COACH</span>
          <h2>用你的档案问 AI</h2>
          <p>把你的届别、专业和目标告诉 AI，让它基于已收录的规则给你拆一条准备路径。</p>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() =>
              onOpenAi(
                `我是武汉理工大学${selectedYear}届学生，想了解保研。请根据我当前档案和已收录的官方规则，帮我梳理下一步。`,
              )
            }
          >
            让 AI 梳理
            <ArrowUpRight size={14} />
          </button>
        </section>
      </aside>
      {collegePickerOpen && (
        <ChoiceDialog
          title="选择学院"
          description="27 个学院，点击即切换；不会隐藏任何学院。"
          icon={<BookOpenCheck size={18} />}
          options={catalog.colleges.map((college) => ({
            id: college.id,
            label: college.name,
            hint: college.site.replace(/^https?:\/\//, '').replace(/\/$/, ''),
          }))}
          selectedId={selectedCollegeId}
          searchPlaceholder="搜索学院名称"
          onSelect={(id) => {
            setSelectedCollegeId(id)
            setCollegePickerOpen(false)
          }}
          onClose={() => setCollegePickerOpen(false)}
        />
      )}
    </div>
  )
}

function PolicyTab({ policies }: { policies: PoliciesResponse }) {
  if (policies.policies.length === 0) {
    return (
      <EmptyState title="暂无已核验的校级政策">
        等待官方文件入库后会按届别展示。
      </EmptyState>
    )
  }

  return (
    <div className="wut-policy-stack">
      <div className="wut-policy-gap">
        <Database size={14} />
        <p>
          校级 2026、2025 届通知目前没有检索到可打开的官方原文，因此不展示推测的校级总名额；
          下方学院级方案中可核验的历史年份仍会正常展示。后续找到原文会补充。
        </p>
      </div>
      {policies.policies.map((policy) => (
        <section key={policy.cycle} className="wut-policy-card">
          <div className="wut-policy-head">
            <div>
              <span className="section-kicker">SCHOOL POLICY · {policy.cycle}</span>
              <h2>{policy.title}</h2>
            </div>
            <SourceBadge kind={policy.source.kind} />
            <FreshnessBadge freshness={policy.freshness} />
          </div>

          <div className="wut-policy-categories">
            {policy.categories.map((category) => (
              <div key={category.name}>
                <strong>{category.name}</strong>
                <p>{category.description}</p>
              </div>
            ))}
          </div>

          <div className="wut-quota-strip policy">
            {policy.totalQuotas.map((quota) => (
              <div key={quota.category}>
                <span>{quota.category}</span>
                <strong>{quota.count ?? '—'}</strong>
                <em>{quota.note}</em>
              </div>
            ))}
          </div>

          <div className="wut-policy-columns">
            <div>
              <h3>关键规则</h3>
              <ul className="wut-check-list">
                {policy.keyRules.map((rule) => (
                  <li key={rule}>{rule}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3>综合成绩与加分</h3>
              <ul className="wut-check-list">
                {policy.scoringRules.map((rule) => (
                  <li key={rule}>{rule}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="wut-source-row">
            <SourceLink source={policy.source} />
            <span className="wut-verified">适用届别 {policy.cycle}</span>
          </div>
        </section>
      ))}
    </div>
  )
}

function dateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function parseLocalDate(value?: string): Date | null {
  if (!value) return null
  const parts = value.split('-').map(Number)
  if (parts.length !== 3 || parts.some((part) => Number.isNaN(part))) return null
  return new Date(parts[0], parts[1] - 1, parts[2])
}

function formatShortDate(value: string): string {
  const date = parseLocalDate(value)
  if (!date) return value
  return `${date.getMonth() + 1}月${date.getDate()}日`
}

type CalendarEventKind = '报名开始' | '报名截止' | '比赛开始' | '比赛结束' | '比赛'

interface CompetitionCalendarEvent {
  id: string
  competitionId: string
  title: string
  level: string
  date: string
  kind: CalendarEventKind
  durationDays?: number
  sourceUrl?: string
  note?: string
}

function competitionScheduleDates(competition: CompetitionsResponse['competitions'][number]): string[] {
  const schedule = competition.schedule
  if (!schedule) return []
  return [
    schedule.registrationStart,
    schedule.registrationEnd,
    schedule.eventStart,
    schedule.eventEnd,
  ].filter((value): value is string => Boolean(value))
}

function hasCompetitionSchedule(competition: CompetitionsResponse['competitions'][number]): boolean {
  return competitionScheduleDates(competition).length > 0
}

function competitionEvents(
  competition: CompetitionsResponse['competitions'][number],
): CompetitionCalendarEvent[] {
  const schedule = competition.schedule
  if (!schedule) return []
  const events: CompetitionCalendarEvent[] = []
  const sourceUrl = competition.registration?.sourceUrl ?? competition.officialUrl
  const push = (date: string | undefined, kind: CalendarEventKind, extra?: { durationDays?: number; note?: string }) => {
    if (!date) return
    events.push({
      id: `${competition.id}-${kind}-${date}`,
      competitionId: competition.id,
      title: competition.name,
      level: competition.level,
      date,
      kind,
      sourceUrl,
      ...extra,
    })
  }
  push(schedule.registrationStart, '报名开始')
  push(schedule.registrationEnd, '报名截止')
  if (schedule.eventStart) {
    const singleDay = !schedule.eventEnd || schedule.eventEnd === schedule.eventStart
    push(schedule.eventStart, singleDay ? '比赛' : '比赛开始', {
      durationDays: schedule.durationDays,
      note: singleDay ? schedule.note : undefined,
    })
    if (!singleDay) push(schedule.eventEnd, '比赛结束', { note: schedule.note })
  }
  return events
}

function formatCompetitionSchedule(competition: CompetitionsResponse['competitions'][number]): string {
  if (!competition.schedule) {
    return competition.registration?.latestWindow ?? '日期待核验'
  }
  const parts: string[] = []
  if (competition.schedule.registrationEnd) parts.push(`报名截止 ${formatShortDate(competition.schedule.registrationEnd)}`)
  if (competition.schedule.eventStart) {
    parts.push(
      competition.schedule.eventEnd && competition.schedule.eventEnd !== competition.schedule.eventStart
        ? `比赛 ${formatShortDate(competition.schedule.eventStart)}—${formatShortDate(competition.schedule.eventEnd)}`
        : `比赛 ${formatShortDate(competition.schedule.eventStart)}`,
    )
  }
  return parts.join(' · ') || competition.registration?.latestWindow || '日期待核验'
}

function monthCells(year: number, month: number): Date[] {
  const first = new Date(year, month, 1)
  const mondayOffset = (first.getDay() + 6) % 7
  const start = new Date(year, month, 1 - mondayOffset)
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start)
    date.setDate(start.getDate() + index)
    return date
  })
}

function CalendarTab({
  data,
  calendarIds,
  onRemoveFromCalendar,
  onOpenCompetitions,
}: {
  data: CompetitionsResponse
  calendarIds: string[]
  onRemoveFromCalendar: (id: string) => void
  onOpenCompetitions: () => void
}) {
  const today = new Date()
  const todayKey = dateKey(today)
  const selected = data.competitions.filter((competition) => calendarIds.includes(competition.id))
  const events = selected.flatMap(competitionEvents)
  const futureEvent = events
    .filter((event) => event.date >= todayKey)
    .sort((a, b) => a.date.localeCompare(b.date))[0]
  const firstEvent = futureEvent ?? [...events].sort((a, b) => b.date.localeCompare(a.date))[0]
  const firstEventDate = parseLocalDate(firstEvent?.date)
  const [viewDate, setViewDate] = useState(() =>
    firstEventDate
      ? new Date(firstEventDate.getFullYear(), firstEventDate.getMonth(), 1)
      : new Date(today.getFullYear(), today.getMonth(), 1),
  )
  const [selectedDate, setSelectedDate] = useState(() =>
    firstEventDate ? dateKey(firstEventDate) : todayKey,
  )
  const pending = selected.filter((competition) => !hasCompetitionSchedule(competition))
  const eventMap = new Map<string, CompetitionCalendarEvent[]>()
  for (const event of events) {
    const current = eventMap.get(event.date) ?? []
    current.push(event)
    eventMap.set(event.date, current)
  }
  const cells = monthCells(viewDate.getFullYear(), viewDate.getMonth())
  const selectedEvents = (eventMap.get(selectedDate) ?? []).sort((a, b) => a.kind.localeCompare(b.kind))
  const monthLabel = `${viewDate.getFullYear()} 年 ${viewDate.getMonth() + 1} 月`

  const moveMonth = (offset: number) => {
    const next = new Date(viewDate.getFullYear(), viewDate.getMonth() + offset, 1)
    setViewDate(next)
    setSelectedDate(dateKey(next))
  }

  return (
    <div className="wut-calendar-layout">
      <section className="wut-calendar-main">
        <div className="wut-calendar-heading">
          <div>
            <span className="section-kicker">COMPETITION CALENDAR</span>
            <h2>{monthLabel}</h2>
          </div>
          <div className="wut-calendar-nav">
            <button type="button" onClick={() => moveMonth(-1)} aria-label="上个月">
              <ChevronLeft size={16} />
            </button>
            <button type="button" className="is-today" onClick={() => {
              const now = new Date()
              setViewDate(new Date(now.getFullYear(), now.getMonth(), 1))
              setSelectedDate(dateKey(now))
            }}>
              回到本月
            </button>
            <button type="button" onClick={() => moveMonth(1)} aria-label="下个月">
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        <div className="wut-calendar-summary">
          <span><CalendarCheck2 size={14} /> 已加入 {selected.length} 项竞赛</span>
          <span><Clock3 size={14} /> 有明确日期 {selected.length - pending.length} 项</span>
          {calendarIds.length > selected.length && <span>有 {calendarIds.length - selected.length} 项已不在目录中</span>}
        </div>

        <div className="wut-calendar-weekdays" aria-hidden="true">
          {['一', '二', '三', '四', '五', '六', '日'].map((day) => <span key={day}>周{day}</span>)}
        </div>
        <div className="wut-calendar-grid">
          {cells.map((date) => {
            const key = dateKey(date)
            const dayEvents = eventMap.get(key) ?? []
            const outside = date.getMonth() !== viewDate.getMonth()
            return (
              <button
                key={key}
                type="button"
                className={`wut-calendar-cell ${outside ? 'is-outside' : ''} ${key === dateKey(today) ? 'is-today' : ''} ${key === selectedDate ? 'is-selected' : ''} ${dayEvents.length > 0 ? 'has-events' : ''}`}
                onClick={() => setSelectedDate(key)}
              >
                <span className="wut-calendar-day">{date.getDate()}</span>
                <span className="wut-calendar-events">
                  {dayEvents.slice(0, 2).map((event) => (
                    <em key={event.id} className={event.kind.startsWith('报名') ? 'is-registration' : 'is-contest'}>
                      {event.kind} · {event.title}
                    </em>
                  ))}
                  {dayEvents.length > 2 && <em className="is-more">+{dayEvents.length - 2} 项</em>}
                </span>
              </button>
            )
          })}
        </div>
        <p className="wut-calendar-hint">
          日历只显示你点过“加入日历”的竞赛。日期来自官方公告；没有核实到日期的竞赛放在右侧待定区。
        </p>
      </section>

      <aside className="wut-calendar-side">
        <section className="wut-calendar-day-card">
          <div className="wut-card-heading">
            <div>
              <span className="section-kicker">SELECTED DAY</span>
              <h2>{formatShortDate(selectedDate)}</h2>
            </div>
            <span className="wut-calendar-count">{selectedEvents.length} 项</span>
          </div>
          {selectedEvents.length > 0 ? (
            <div className="wut-calendar-event-list">
              {selectedEvents.map((event) => (
                <div key={event.id} className="wut-calendar-event">
                  <span className={`wut-level is-${event.level.toLowerCase()}`}>{event.level}</span>
                  <div>
                    <strong>{event.title}</strong>
                    <em>{event.kind}{event.durationDays ? ` · 赛程 ${event.durationDays} 天` : ''}</em>
                    {event.note && <p>{event.note}</p>}
                    <div className="wut-calendar-event-actions">
                      {event.sourceUrl && (
                        <button type="button" className="wut-text-button" onClick={() => openSource(event.sourceUrl as string)}>
                          查看来源
                          <ExternalLink size={11} />
                        </button>
                      )}
                      <button type="button" className="wut-text-button" onClick={() => onRemoveFromCalendar(event.competitionId)}>
                        移出日历
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="wut-calendar-empty-day">这一天没有已加入的赛事。点击日历中的其他日期，或去竞赛列表添加。</p>
          )}
        </section>

        <section className="wut-calendar-pending">
          <div className="wut-card-heading">
            <div>
              <span className="section-kicker">DATE PENDING</span>
              <h2>日期待定</h2>
            </div>
            <span className="wut-calendar-count">{pending.length} 项</span>
          </div>
          {pending.length > 0 ? (
            <div className="wut-pending-list">
              {pending.map((competition) => (
                <div key={competition.id} className="wut-pending-row">
                  <span className={`wut-level is-${competition.level.toLowerCase()}`}>{competition.level}</span>
                  <div>
                    <strong>{competition.name}</strong>
                    <em>{competition.registration?.latestWindow ?? '官方日期尚未核实'}</em>
                  </div>
                  <button
                    type="button"
                    className="wut-text-button"
                    onClick={() => onRemoveFromCalendar(competition.id)}
                    aria-label={`移出 ${competition.name}`}
                  >
                    移出
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="wut-calendar-empty-day">已加入的竞赛都有明确日期。</p>
          )}
        </section>

        <button type="button" className="btn btn-primary btn-sm wut-calendar-add" onClick={onOpenCompetitions}>
          <CalendarPlus size={14} />
          去竞赛列表添加
        </button>
      </aside>
    </div>
  )
}

function CompetitionTab({
  data,
  calendarIds,
  onToggleCalendar,
  onOpenCalendar,
}: {
  data: CompetitionsResponse
  calendarIds: string[]
  onToggleCalendar: (id: string) => void
  onOpenCalendar: () => void
}) {
  const [level, setLevel] = useState<'全部' | 'A1' | 'A2' | 'A3'>('全部')
  const [query, setQuery] = useState('')
  const [majorTag, setMajorTag] = useState('全部')
  const [dateFilter, setDateFilter] = useState('全部')
  const [durationFilter, setDurationFilter] = useState('全部')
  const [showScoring, setShowScoring] = useState(false)

  const filtered = data.competitions.filter((item) => {
    if (level !== '全部' && item.level !== level) return false
    if (query && !item.name.includes(query.trim())) return false
    if (majorTag !== '全部' && !(item.majorTags as string[]).includes(majorTag)) return false
    const dates = competitionScheduleDates(item)
    if (dateFilter === '待核验' && dates.length > 0) return false
    if (dateFilter === '2026 年' && !dates.some((date) => date.startsWith('2026-'))) return false
    if (dateFilter === '2027 年' && !dates.some((date) => date.startsWith('2027-'))) return false
    if (durationFilter === '待核验' && item.schedule?.durationDays) return false
    if (durationFilter === '1 天' && item.schedule?.durationDays !== 1) return false
    if (durationFilter === '2—3 天' && (!item.schedule?.durationDays || item.schedule.durationDays < 2 || item.schedule.durationDays > 3)) return false
    if (durationFilter === '4—7 天' && (!item.schedule?.durationDays || item.schedule.durationDays < 4 || item.schedule.durationDays > 7)) return false
    if (durationFilter === '7 天以上' && (!item.schedule?.durationDays || item.schedule.durationDays <= 7)) return false
    return true
  })

  const resetFilters = () => {
    setLevel('全部')
    setQuery('')
    setMajorTag('全部')
    setDateFilter('全部')
    setDurationFilter('全部')
  }
  const hasFilters = level !== '全部' || query.length > 0 || majorTag !== '全部' || dateFilter !== '全部' || durationFilter !== '全部'

  return (
    <div className="wut-competition-layout">
      <section className="wut-data-card">
        <div className="wut-card-heading">
          <div>
            <span className="section-kicker">COMPETITION CATALOG · {data.catalogVersion}</span>
            <h2>A1 / A2 / A3 竞赛目录</h2>
          </div>
          <button type="button" className="wut-calendar-jump" onClick={onOpenCalendar}>
            <CalendarDays size={14} />
            竞赛日历 {calendarIds.length > 0 ? `（${calendarIds.length}）` : ''}
          </button>
        </div>
        <p className="wut-card-intro">{data.coverageNote}</p>
        <p className="wut-card-tag-note">{data.majorTagNote}</p>

        <div className="wut-competition-toolbar">
          <div className="wut-level-pills">
            {(['全部', 'A1', 'A2', 'A3'] as const).map((item) => (
              <button
                key={item}
                type="button"
                className={level === item ? 'active' : ''}
                onClick={() => setLevel(item)}
              >
                {item}
                <span>
                  {item === '全部'
                    ? data.competitions.length
                    : data.competitions.filter((competition) => competition.level === item).length}
                </span>
              </button>
            ))}
          </div>
          <label className="wut-search">
            <Search size={14} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索竞赛名称"
            />
          </label>
        </div>

        <div className="wut-competition-filters">
          <div className="wut-filter-line">
            <span>专业方向</span>
            <div className="wut-filter-pills">
              {['全部', ...data.majorTags].map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className={majorTag === tag ? 'active' : ''}
                  onClick={() => setMajorTag(tag)}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>
          <div className="wut-filter-line">
            <span>日期</span>
            <div className="wut-filter-pills">
              {['全部', '2026 年', '2027 年', '待核验'].map((item) => (
                <button
                  key={item}
                  type="button"
                  className={dateFilter === item ? 'active' : ''}
                  onClick={() => setDateFilter(item)}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
          <div className="wut-filter-line">
            <span>持续时间</span>
            <div className="wut-filter-pills">
              {['全部', '1 天', '2—3 天', '4—7 天', '7 天以上', '待核验'].map((item) => (
                <button
                  key={item}
                  type="button"
                  className={durationFilter === item ? 'active' : ''}
                  onClick={() => setDurationFilter(item)}
                >
                  {item}
                </button>
              ))}
            </div>
            {hasFilters && (
              <button type="button" className="wut-clear-filter" onClick={resetFilters}>
                清除筛选
              </button>
            )}
          </div>
        </div>

        <div className="wut-competition-list">
          {filtered.map((competition) => {
            const added = calendarIds.includes(competition.id)
            return (
              <div key={competition.id} className="wut-competition-row">
                <span className={`wut-level is-${competition.level.toLowerCase()}`}>
                  {competition.level}
                </span>
                <div className="wut-competition-name">
                  <strong>{competition.name}</strong>
                  <div className="wut-major-tags">
                    {competition.majorTags.map((tag) => <em key={tag}>{tag}</em>)}
                  </div>
                  {competition.note && <p>{competition.note}</p>}
                </div>
                <div className="wut-competition-dates">
                  <CalendarDays size={12} />
                  <span>{formatCompetitionSchedule(competition)}</span>
                  {competition.schedule?.durationDays && (
                    <em>赛程 {competition.schedule.durationDays} 天</em>
                  )}
                </div>
                <div className="wut-competition-actions">
                  {competition.officialUrl ? (
                    <button
                      type="button"
                      className="wut-icon-link"
                      onClick={() => openSource(competition.officialUrl as string)}
                      title="打开赛事官网"
                    >
                      <ExternalLink size={14} />
                    </button>
                  ) : (
                    <span className="wut-icon-placeholder">—</span>
                  )}
                  <button
                    type="button"
                    className={`wut-calendar-toggle ${added ? 'is-added' : ''}`}
                    onClick={() => onToggleCalendar(competition.id)}
                    title={added ? '移出竞赛日历' : '加入竞赛日历'}
                  >
                    {added ? <CalendarCheck2 size={13} /> : <CalendarPlus size={13} />}
                    {added ? '已加入' : '加日历'}
                  </button>
                </div>
              </div>
            )
          })}
          {filtered.length === 0 && (
            <EmptyState title="没有匹配的竞赛">试试其他关键词、方向或日期筛选。</EmptyState>
          )}
        </div>

        <div className="wut-source-row">
          <SourceLink source={data.catalogSource} />
          <SourceLink source={data.scoringSource} />
        </div>
      </section>

      <aside className="wut-competition-side">
        <section className="wut-scoring-card">
          <div className="wut-card-heading">
            <div>
              <span className="section-kicker">SCORING</span>
              <h2>保研加分分值</h2>
            </div>
            <button type="button" className="wut-text-button" onClick={() => setShowScoring((v) => !v)}>
              {showScoring ? '收起' : '展开'}
            </button>
          </div>
          <p className="wut-card-intro">
            2027 届奖励分值细则。A/B 类附加分总上限分别为 5 分、15 分；同一方面多项奖励原则上只取最高一项。
          </p>
          {showScoring && (
            <div className="wut-scoring-list">
              {data.scoringRows.map((row) => (
                <div key={`${row.level}-${row.award}`}>
                  <span>{row.level}</span>
                  <strong>{row.award}</strong>
                  <p>{row.points}</p>
                </div>
              ))}
            </div>
          )}
          <SourceLink source={data.scoringSource} />
        </section>
        <section className="wut-legend-card">
          <span className="section-kicker">NOTICE</span>
          <h2>日期与时长说明</h2>
          <p>
            只有打开过官方公告的日期才会填入；持续时间按已核实的比赛起止日期计算。
            没有日期的赛事仍可加入日历，会进入“日期待定”区，不会伪造日期。
          </p>
        </section>
      </aside>
    </div>
  )
}

function DestinationTab({
  catalog,
  detail,
  selectedCollegeId,
}: {
  catalog: WutCatalogResponse
  detail: CollegeDetailResponse | null
  selectedCollegeId: string
}) {
  const college = catalog.colleges.find((item) => item.id === selectedCollegeId)
  return (
    <section className="wut-data-card">
      <div className="wut-card-heading">
        <div>
          <span className="section-kicker">DESTINATION SAMPLES</span>
          <h2>{college?.name ?? '学院'} · 去向样本</h2>
        </div>
        <span className="wut-unofficial-badge">非官方样本</span>
      </div>
      <p className="wut-card-intro">
        去向不是学校统一发布的官方统计。这里只收录能打开原文、能核对学院/专业/年份的公开内容；
        每一条都标注非官方样本，不应当作完整升学率或保研率。
      </p>
      {detail && detail.destinationSamples.length > 0 ? (
        <div className="wut-destination-grid">
          {detail.destinationSamples.map((sample) => (
            <button
              key={sample.id}
              type="button"
              className="wut-destination-card"
              onClick={() => openSource(sample.url)}
            >
              <div className="wut-destination-top">
                <span className="wut-unofficial-badge">非官方样本</span>
                <span>{sample.year}</span>
              </div>
              <h3>{sample.title}</h3>
              <p>{sample.summary}</p>
              <div className="wut-destination-meta">
                <span>{sample.publisher}</span>
                <span>{sample.majorNames.join(' / ') || '专业未注明'}</span>
              </div>
              <span className="wut-destination-open">
                查看原文
                <ArrowUpRight size={14} />
              </span>
            </button>
          ))}
        </div>
      ) : (
        <EmptyState title="暂无来源可核对的本院去向样本">
          我们不把“听说某学长去了某校”当作数据。后续会继续从学院公众号、新闻网和经验帖中逐条采集并标注来源。
        </EmptyState>
      )}
    </section>
  )
}

export function WutBaoyanPage({ onOpenAi }: WutBaoyanPageProps) {
  const { user } = useAuth()
  const track = getTrack('baoyan')
  const [catalog, setCatalog] = useState<WutCatalogResponse | null>(null)
  const [policies, setPolicies] = useState<PoliciesResponse | null>(null)
  const [competitionData, setCompetitionData] = useState<CompetitionsResponse | null>(null)
  const [detail, setDetail] = useState<CollegeDetailResponse | null>(null)
  const [error, setError] = useState('')
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [tab, setTab] = useState<TabKey>('college')
  const [selectedYear, setSelectedYear] = useState<number>(user?.profile?.graduationYear ?? 2027)
  const [selectedCollegeId, setSelectedCollegeId] = useState(user?.profile?.collegeId ?? '')
  const [profileDialogOpen, setProfileDialogOpen] = useState(false)
  const calendarStorageKey = `qitu.wut.calendar.v1:${user?.id ?? 'anonymous'}`
  const [calendarIds, setCalendarIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(calendarStorageKey)
      const parsed: unknown = raw ? JSON.parse(raw) : []
      return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
    } catch {
      return []
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem(calendarStorageKey, JSON.stringify(calendarIds))
    } catch {
      // localStorage 不可用时，日历只保留当前会话。
    }
  }, [calendarIds, calendarStorageKey])

  const toggleCalendar = (id: string) => {
    setCalendarIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    )
  }

  useEffect(() => {
    let active = true
    void Promise.all([wutApi.catalog(), wutApi.policies(), wutApi.competitions()])
      .then(([catalogData, policyData, competitionResult]) => {
        if (!active) return
        setCatalog(catalogData)
        setPolicies(policyData)
        setCompetitionData(competitionResult)
        if (!selectedCollegeId) {
          const fallback =
            catalogData.colleges.find((college) => college.id === user?.profile?.collegeId)?.id ??
            catalogData.colleges[0]?.id ??
            ''
          setSelectedCollegeId(fallback)
        }
      })
      .catch((caught) => {
        if (active) setError((caught as Error).message || '读取武理保研资料失败。')
      })
    return () => {
      active = false
    }
    // selectedCollegeId 仅作为初始默认值，避免重复加载; 依赖 user 可能变化。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!selectedCollegeId) return
    let active = true
    setLoadingDetail(true)
    void wutApi
      .college(selectedCollegeId)
      .then((result) => {
        if (active) setDetail(result)
      })
      .catch((caught) => {
        if (active) setError((caught as Error).message || '读取学院资料失败。')
      })
      .finally(() => {
        if (active) setLoadingDetail(false)
      })
    return () => {
      active = false
    }
  }, [selectedCollegeId])

  const handleProfileSaved = (year: number, collegeId: string) => {
    setSelectedYear(year)
    setSelectedCollegeId(collegeId)
  }

  if (error && !catalog) {
    return (
      <div className="page wut-page">
        <div className="wut-fatal">
          <Database size={28} />
          <h1>保研资料暂时没有加载成功</h1>
          <p>{error}</p>
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            重新加载
          </button>
        </div>
      </div>
    )
  }

  if (!catalog || !policies || !competitionData) {
    return (
      <div className="page wut-page">
        <div className="wut-page-loading">
          <Loader2 size={22} className="spin" />
          <span>正在加载武汉理工保研资料库…</span>
        </div>
      </div>
    )
  }

  const coverage = catalog.coverage
  const activeTabLabel = TABS.find((item) => item.key === tab)?.label ?? ''

  return (
    <div className="page wut-page">
      <div className="page-breadcrumb">
        <button type="button" onClick={() => navigate('/')}>
          总览
        </button>
        <span>›</span>
        <span>三大赛道</span>
        <span>›</span>
        <strong>{track.name} · 武理</strong>
      </div>

      <section className="wut-hero">
        <span className="wut-hero-orbit one" />
        <span className="wut-hero-orbit two" />
        <div className="wut-hero-copy">
          <div className="wut-hero-kicker">
            <span>WUT · 武汉理工大学</span>
            <i />
            <span>BAOYAN INTELLIGENCE</span>
          </div>
          <h1>
            保研，不该靠猜。
            <br />
            <em>把依据找齐，再做选择。</em>
          </h1>
          <p>
            面向武汉理工大学学生的保研资料库：校级政策、各学院资格门槛、官方公示分数参考、
            竞赛加分与去向样本。所有信息都带来源分级。
          </p>
          <div className="wut-hero-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setTab('college')}
            >
              查看我的学院
              <ArrowRightIcon />
            </button>
            <button type="button" className="btn btn-ghost on-dark" onClick={() => onOpenAi()}>
              问 AI
              <Sparkles size={15} />
            </button>
          </div>
        </div>
        <div className="wut-hero-stats">
          <div>
            <strong>{coverage.colleges}</strong>
            <span>学院</span>
          </div>
          <div>
            <strong>{coverage.majors}</strong>
            <span>专业</span>
          </div>
          <div>
            <strong>{coverage.ruleCount}</strong>
            <span>已核验规则</span>
          </div>
          <div>
            <strong>{coverage.competitionCount}</strong>
            <span>A 类竞赛</span>
          </div>
          <p>
            <ShieldCheck size={12} /> 数据核验于 {coverage.lastVerifiedAt}
          </p>
          <small>
            规则 {coverage.collegesWithRules}/{coverage.colleges} 学院 · 分数 {coverage.collegesWithScores}/{coverage.colleges} 学院（{coverage.scoreReferenceCount} 条）
          </small>
        </div>
      </section>

      <DataReleaseBanner release={catalog.dataRelease} currentCycleYear={catalog.currentCycleYear} />

      <div className="wut-tabs">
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
        <span className="wut-tabs-context">{activeTabLabel}</span>
      </div>

      <div className="wut-disclaimer">
        <ShieldCheck size={14} />
        <p>
          所有信息都会标注来源等级。政策每年会调整，请以学校和学院当年最新通知为准；
          AI 只基于已录入库的数据回答，不会补造缺失数据。
        </p>
      </div>

      {tab === 'college' && (
        <CollegeDataTab
          catalog={catalog}
          policies={policies}
          detail={detail}
          selectedYear={selectedYear}
          setSelectedYear={setSelectedYear}
          selectedCollegeId={selectedCollegeId}
          setSelectedCollegeId={setSelectedCollegeId}
          loading={loadingDetail}
          onEditProfile={() => setProfileDialogOpen(true)}
          onOpenAi={onOpenAi}
        />
      )}
      {tab === 'policy' && <PolicyTab policies={policies} />}
      {tab === 'competition' && (
        <CompetitionTab
          data={competitionData}
          calendarIds={calendarIds}
          onToggleCalendar={toggleCalendar}
          onOpenCalendar={() => setTab('calendar')}
        />
      )}
      {tab === 'calendar' && (
        <CalendarTab
          data={competitionData}
          calendarIds={calendarIds}
          onRemoveFromCalendar={toggleCalendar}
          onOpenCompetitions={() => setTab('competition')}
        />
      )}
      {tab === 'destination' && (
        <DestinationTab
          catalog={catalog}
          detail={detail}
          selectedCollegeId={selectedCollegeId}
        />
      )}

      {profileDialogOpen && (
        <ProfileEditDialog
          catalog={catalog}
          onClose={() => setProfileDialogOpen(false)}
          onSaved={handleProfileSaved}
        />
      )}
    </div>
  )
}

function ArrowRightIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M3 8h9M8.5 3.5L13 8l-4.5 4.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
