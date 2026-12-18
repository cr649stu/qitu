import {
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronRight,
  CircleAlert,
  FileText,
  GraduationCap,
  Loader2,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { KbCoverage, KbDocResponse, KbSearchHit, KbSearchResponse } from '../../../shared/kb'
import { KB_MAX_QUERY_LENGTH } from '../../../shared/kb'
import type { SourceKind } from '../../../shared/wut'
import { useAuth } from '../../auth/AuthContext'
import { Modal } from '../../components/Modal'
import { DataReleaseBanner } from '../../components/DataReleaseBanner'
import { FreshnessBadge } from '../../components/FreshnessBadge'
import { kbApi } from '../../lib/api'
import { navigate } from '../../lib/router'

const KIND_LABELS: Record<SourceKind, string> = {
  official: '官方原文',
  'derived-official': '官方整理',
  'unofficial-sample': '示例/非官方',
}

function kindLabel(kind: string): string {
  return KIND_LABELS[kind as SourceKind] ?? kind
}

function reasonText(reason?: string): string {
  switch (reason) {
    case 'COLLEGE_NOT_FOUND':
      return '该学院未收录。'
    case 'YEAR_REQUIRED':
      return '请选择毕业届别。'
    case 'QUERY_REQUIRED':
      return '请输入检索词。'
    case 'QUERY_TOO_LONG':
      return `检索词最多 ${KB_MAX_QUERY_LENGTH} 字。`
    default:
      return '本地库未收录该内容。'
  }
}

export function KbPage() {
  const { user } = useAuth()
  const [coverage, setCoverage] = useState<KbCoverage | null>(null)
  const [q, setQ] = useState('')
  const [year, setYear] = useState(user?.profile?.graduationYear ?? 2027)
  const [collegeId, setCollegeId] = useState(user?.profile?.collegeId ?? '')
  const [school, setSchool] = useState('')
  const [kind, setKind] = useState<SourceKind | ''>('')
  const [result, setResult] = useState<KbSearchResponse | null>(null)
  const [doc, setDoc] = useState<KbDocResponse | null>(null)
  const [docLoading, setDocLoading] = useState(false)
  const [docError, setDocError] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [searched, setSearched] = useState(false)

  useEffect(() => {
    void kbApi
      .coverage()
      .then((data) => {
        setCoverage(data)
        const profileYear = user?.profile?.graduationYear
        const profileCollege = user?.profile?.collegeId
        const coveredCollege = profileCollege
          ? data.colleges.find((college) => college.collegeId === profileCollege)
          : undefined
        if (coveredCollege) {
          setCollegeId(coveredCollege.collegeId)
          const collegeYear =
            profileYear && coveredCollege.years.includes(profileYear)
              ? profileYear
              : coveredCollege.years[coveredCollege.years.length - 1]
          setYear(collegeYear)
        } else {
          setCollegeId('')
          if (profileYear && data.years.includes(profileYear)) {
            setYear(profileYear)
          } else if (data.years.length > 0) {
            setYear(data.years[data.years.length - 1])
          }
        }
      })
      .catch((caught) => setError((caught as Error).message))
  }, [user?.profile?.collegeId, user?.profile?.graduationYear])

  const years = useMemo(() => {
    const values = new Set<number>([year, ...(coverage?.years ?? [])])
    return [...values].sort((a, b) => b - a)
  }, [coverage?.years, year])

  const search = async () => {
    if (!q.trim() || loading) return
    if (q.trim().length > KB_MAX_QUERY_LENGTH) {
      setSearched(false)
      setResult(null)
      setError(`检索词最多 ${KB_MAX_QUERY_LENGTH} 字，当前 ${q.trim().length} 字，请缩短后重试。`)
      return
    }
    setLoading(true)
    setError('')
    setSearched(true)
    try {
      const response = await kbApi.search({
        q: q.trim(),
        year,
        collegeId: school ? undefined : collegeId || undefined,
        school: school || undefined,
        kind: kind || undefined,
        topK: 5,
      })
      setResult(response)
    } catch (caught) {
      setError((caught as Error).message || '检索失败，请稍后再试。')
      setResult(null)
    } finally {
      setLoading(false)
    }
  }

  const openSource = (hit: KbSearchHit) => {
    if (!/^https?:\/\//.test(hit.url)) return
    void window.qitu.app.openExternal(hit.url)
  }

  const explainWithAgent = () => {
    if (!result || result.hits.length === 0) return
    const snippets = result.hits
      .slice(0, 3)
      .map(
        (hit, index) =>
          `[${index + 1}] ${hit.docTitle} / ${hit.sectionPath}：${hit.text.slice(0, 180)}（${hit.url}；${hit.freshness?.detail ?? '适用年份未注明'}）`,
      )
      .join('\n')
    const prompt = `请解读本地升学资料库中的以下检索结果，并结合个人档案判断与我相关的部分。

用户问题：${q.trim()}
筛选：${year} 届${school ? `，${school}` : ''}${!school && collegeId ? '，当前学院' : ''}
本地命中：
${snippets}

要求：
- 只依据本地资料和我的档案；证据后用 [1]…[n] 引用。
- 本地未收录就明确说“本地库未收录”，不要编造。
- 给出 1-3 条下一步行动或任务提案；未确认前不要写入计划。`
    try {
      sessionStorage.setItem('qitu.agent.prefill', prompt)
    } catch {
      // 存储不可用时仍进入 Agent。
    }
    window.dispatchEvent(new Event('qitu:agent-prefill'))
    navigate('/agent')
  }

  const openDoc = async (docId: string) => {
    setDocLoading(true)
    setDocError('')
    try {
      setDoc(await kbApi.doc(docId))
    } catch (caught) {
      setDocError((caught as Error).message || '文档读取失败。')
    } finally {
      setDocLoading(false)
    }
  }

  return (
    <div className="page kb-page">
      <div className="page-breadcrumb">
        <button type="button" onClick={() => (window.location.hash = '#/')}>
          总览
        </button>
        <ChevronRight size={12} />
        <span>智能工具</span>
        <ChevronRight size={12} />
        <strong>升学资料库</strong>
      </div>

      <section className="kb-hero">
        <div className="kb-hero-main">
          <span className="kb-hero-icon"><BookOpen size={24} /></span>
          <div>
            <span className="section-kicker">WUT · LOCAL KNOWLEDGE BASE</span>
            <h1>查条款，回到原文。</h1>
            <p>检索武汉理工大学保研方案与考研分数线：按学院、届别硬过滤，结果带来源和原文链接；没收录就明确说没有。</p>
          </div>
        </div>
        <div className="kb-coverage">
          <div><strong>{coverage?.docs ?? '—'}</strong><span>文档</span></div>
          <div><strong>{coverage?.chunks ?? '—'}</strong><span>切片</span></div>
          <div><strong>{coverage?.coveredColleges ?? '—'}</strong><span>已收录学院</span></div>
          <div><strong>{coverage?.years.length ?? '—'}</strong><span>届别</span></div>
        </div>
      </section>

      <DataReleaseBanner
        release={coverage?.dataRelease}
        missingCurrentCycle={Boolean(
          coverage?.dataRelease &&
            !coverage.years.includes(coverage.dataRelease.currentCycleYear),
        )}
      />

      <div className="kb-notice">
        <ShieldCheck size={14} />
        <span>本地索引，断网可用。示例语料已在文档中标注，不能作为政策依据。</span>
        <span>覆盖 {coverage?.coveredColleges ?? 0}/{coverage?.totalColleges ?? 0} 个学院</span>
        {coverage && coverage.missingColleges.length > 0 && (
          <details className="kb-gaps">
            <summary>未收录 {coverage.missingColleges.length} 个学院</summary>
            <p>{coverage.missingColleges.map((college) => college.collegeName).join('、')}</p>
          </details>
        )}
        {coverage && coverage.missingRecommendationColleges.length > 0 && (
          <details className="kb-gaps">
            <summary>
              推荐方案缺口：{coverage.missingRecommendationColleges.length} 个学院（有官方招生信息，无本校推荐方案）
            </summary>
            <p>{coverage.missingRecommendationColleges.map((college) => college.collegeName).join('、')}</p>
          </details>
        )}
        {coverage && (coverage.missingYears.length > 0 || coverage.collegeGaps.length > 0) && (
          <details className="kb-gaps">
            <summary>
              届别缺口：目标 {coverage.targetYears.join('、')} 届
              {coverage.missingYears.length > 0
                ? `，全局缺 ${coverage.missingYears.join('、')} 届`
                : `，${coverage.collegeGaps.length} 个学院有缺届`}
            </summary>
            <p>
              {coverage.missingYears.length > 0 && `全局未收录：${coverage.missingYears.join('、')} 届。`}
              {coverage.collegeGaps
                .map((item) => `${item.collegeName}（缺 ${item.missingYears.join('、')} 届）`)
                .join('；')}
            </p>
          </details>
        )}
      </div>

      <section className="kb-search-panel">
        <div className="kb-search-row">
          <div className="kb-search-input">
            <Search size={17} />
            <input
              value={q}
              maxLength={KB_MAX_QUERY_LENGTH}
              onChange={(event) => setQ(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void search()
              }}
              placeholder="搜索学院方案、名额分配、申请条件…"
              disabled={loading}
            />
          </div>
          <button type="button" className="kb-search-btn" onClick={() => void search()} disabled={!q.trim() || loading}>
            {loading ? <Loader2 size={15} className="is-spinning" /> : <Search size={15} />}
            {loading ? '检索中' : '检索'}
          </button>
        </div>

        <div className="kb-filters">
          <label>
            <span>届别</span>
            <select value={year} onChange={(event) => setYear(Number(event.target.value))}>
              {years.map((item) => <option key={item} value={item}>{item} 届</option>)}
            </select>
          </label>
          <label>
            <span>学校</span>
            <select value={school} onChange={(event) => setSchool(event.target.value)}>
              <option value="">全部学校</option>
              {(coverage?.schools ?? []).map((item) => (
                <option key={`${item.module}-${item.schoolName}`} value={item.schoolName}>
                  {item.schoolName}（{item.module} · {item.docs} 份）
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>学院</span>
            <select value={collegeId} onChange={(event) => setCollegeId(event.target.value)} disabled={Boolean(school)}>
              <option value="">全部收录学院</option>
              {(coverage?.colleges ?? []).map((college) => (
                <option key={college.collegeId} value={college.collegeId}>
                  {college.collegeName}（{college.docs} 份）
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>来源</span>
            <select value={kind} onChange={(event) => setKind(event.target.value as SourceKind | '')}>
              <option value="">全部来源</option>
              <option value="official">官方原文</option>
              <option value="derived-official">官方整理</option>
              <option value="unofficial-sample">示例/非官方</option>
            </select>
          </label>
        </div>

        <div className="kb-search-hints">
          <span>当前范围：{year} 届{collegeId ? ' · 指定学院' : ' · 全部学院'}</span>
          <span>届别和学院是硬过滤，不会自动放宽。</span>
          <span className={q.length >= KB_MAX_QUERY_LENGTH ? 'kb-count is-full' : 'kb-count'}>
            检索词 {q.trim().length}/{KB_MAX_QUERY_LENGTH}
          </span>
        </div>
      </section>

      {error && (
        <div className="kb-error"><CircleAlert size={14} />{error}</div>
      )}

      {searched && !loading && result && (
        <section className="kb-results">
          <div className="kb-results-head">
            <div>
              <span className="section-kicker">LOCAL MATCHES</span>
              <h2>{result.hits.length > 0 ? `找到 ${result.hits.length} 条条款` : '本地库未收录该内容'}</h2>
            </div>
            <div className="kb-results-actions">
              <span>{result.tookMs} ms · 最多返回 5 条</span>
              {result.hits.length > 0 && (
                <button type="button" className="kb-ai-btn" onClick={explainWithAgent}>
                  <Sparkles size={13} />
                  让 Agent 解读这些条款
                </button>
              )}
            </div>
          </div>

          {result.hits.length === 0 ? (
            <div className="kb-empty">
              <FileText size={26} />
              <h3>{reasonText(result.reason)}</h3>
              <p>没有回退到全库模糊搜索。可以换一个已收录的学院、届别或更短的关键词。</p>
            </div>
          ) : (
            <div className="kb-hit-list">
              {result.hits.map((hit, index) => (
                <article className="kb-hit" key={hit.id}>
                  <div className="kb-hit-top">
                    <span className="kb-hit-index">[{index + 1}]</span>
                    <span className={`kb-kind ${hit.kind}`}>{kindLabel(hit.kind)}</span>
                    <span className="kb-module-tag">{hit.module}</span>
                    <span className="kb-hit-year"><GraduationCap size={11} />{hit.graduationYear} 届</span>
                    <span className="kb-hit-college">{hit.collegeId ? (coverage?.colleges.find((item) => item.collegeId === hit.collegeId)?.collegeName ?? hit.collegeId) : hit.schoolName}</span>
                    <FreshnessBadge freshness={hit.freshness} />
                  </div>
                  <h3>{hit.docTitle}</h3>
                  <p className="kb-hit-path">{hit.sectionPath}</p>
                  <p className="kb-hit-text">{hit.text}</p>
                  <div className="kb-hit-footer">
                    <span><Check size={12} />命中条款</span>
                    <div className="kb-hit-actions">
                      <button type="button" onClick={() => void openDoc(hit.docId)}>
                        查看全文
                      </button>
                      <button type="button" onClick={() => openSource(hit)}>
                        打开原文
                        <ArrowUpRight size={13} />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {!searched && (
        <div className="kb-welcome">
          <FileText size={26} />
          <h2>从一个具体问题开始</h2>
          <p>例如：计算机与人工智能学院 2027 届名额怎么分配？</p>
          <div className="kb-welcome-tags">
            <span>名额分配</span>
            <span>申请条件</span>
            <span>A 类 / B 类</span>
          </div>
        </div>
      )}

      {(doc || docLoading || docError) && (
        <Modal
          title={doc?.doc.title ?? '读取文档'}
          description={doc ? `${doc.doc.graduationYear} 届 · ${doc.doc.collegeName} · ${doc.doc.docType}` : '正在读取本地索引…'}
          icon={<FileText size={18} />}
          size="md"
          onClose={() => {
            setDoc(null)
            setDocError('')
          }}
        >
          {docLoading && <div className="kb-doc-loading"><Loader2 size={16} className="is-spinning" />正在读取全文…</div>}
          {docError && <div className="kb-error"><CircleAlert size={14} />{docError}</div>}
          {doc && (
            <div className="kb-doc">
              <div className="kb-doc-meta">
                <span>{doc.doc.docId}</span>
                <span>原文发布：{doc.doc.publishedAt || '未注明'}</span>
                <span>最近核对：{doc.freshness.verifiedAt ?? doc.doc.retrievedAt}</span>
                <span>{kindLabel(doc.doc.kind)}</span>
                <FreshnessBadge freshness={doc.freshness} />
              </div>
              {doc.chunks.map((chunk) => (
                <section key={chunk.id} className="kb-doc-chunk">
                  <h3>{chunk.sectionPath.split(' > ').slice(-1)[0]}</h3>
                  <p>{chunk.text.replace(/^##\s+[^\n]+\n?/, '')}</p>
                </section>
              ))}
              <button type="button" className="kb-doc-source" onClick={() => void window.qitu.app.openExternal(doc.doc.url)}>
                打开官方原文
                <ArrowUpRight size={13} />
              </button>
            </div>
          )}
        </Modal>
      )}
    </div>
  )
}
