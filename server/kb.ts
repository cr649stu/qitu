import fs from 'node:fs'
import type {
  KbChunk,
  KbCoverage,
  KbDocResponse,
  KbIndex,
  KbSearchHit,
  KbSearchResponse,
} from '../shared/kb'
import type { SourceKind } from '../shared/wut'
import { evaluateFreshness, isFreshnessStale } from '../shared/freshness'
import { getKaoyanCatalog } from './kaoyan-service'
import { getDataModule, getDataReleaseInfo, getKbIndexPath } from './data-pack'

const COLLEGE_ALIASES: Record<string, string> = {
  cs: 'artificial-intelligence',
  'computer-science': 'artificial-intelligence',
}

const TARGET_WUT_YEARS = [2026, 2027]

interface KbWutBase {
  colleges: Array<{ id: string; name: string }>
  majors: Array<{ name: string }>
}

function wutBase(): KbWutBase {
  return getDataModule<KbWutBase>('wut-catalog')
}

function queryCollegeAliases(): Array<[string, string]> {
  return [
    ...wutBase().colleges.map((college) => [college.name, college.id] as [string, string]),
    ['计算机学院', 'artificial-intelligence'],
    ['计算机与人工智能学院', 'artificial-intelligence'],
    ['计算机', 'artificial-intelligence'],
    ['人工智能学院', 'artificial-intelligence'],
    ['计科', 'artificial-intelligence'],
    ['cs', 'artificial-intelligence'],
  ]
}

// 通用词只负责“找路”，不能单独作为命中证据；至少有一个具体词命中。
const GENERIC_QUERY_TOKENS = new Set([
  '保研', '推免', '名额', '研名', '个名', '专业', '学院', '面试', '复试',
  '申请', '条件', '时间', '多少', '什么', '怎么', '如何', '哪些', '可以',
  '还能', '大概', '应该', '需要', '是否', '难不难', '大学', '学校', '方案',
  '要求', '流程', '节点', '时候', '的人', '有没', '不能', '么算', '怎样',
  '的保', '业的', '额怎',
])

function tokenWeightDictionary(): Set<string> {
  return new Set<string>([
    ...wutBase().colleges.map((college) => college.name),
    ...wutBase().majors.map((major) => major.name),
    'A类',
    'B类',
    '推免',
    '名额',
    '申请条件',
    '复试',
    '公示',
  ])
}

const MAJOR_TERMS = [
  '机械', '车辆', '材料', '计算机', '软件', '自动化', '电子信息', '通信',
  '土木', '工程管理', '金融', '会计', '财务', '法学', '临床医学', '经济学',
  '管理', '物理', '化学', '数学', '生物', '环境', '能源', '设计', '新闻',
  '教育', '心理', '马克思', '交通', '物流', '船舶', '电气', '光学', '药学',
]

let cached: KbIndex | null = null
let cachedTf: Array<Map<string, number>> = []
let cachedLengths: number[] = []
let cachedDf = new Map<string, number>()
let cachedAvgLength = 0
let cachedIndexPath = ''

export function resetKbCache(): void {
  cached = null
  cachedTf = []
  cachedLengths = []
  cachedDf = new Map()
  cachedAvgLength = 0
  cachedIndexPath = ''
}

function freshnessNow(): Date {
  const override = process.env.QITU_KB_NOW ? new Date(process.env.QITU_KB_NOW) : new Date()
  return Number.isNaN(override.getTime()) ? new Date() : override
}

function indexFile(): string {
  if (process.env.QITU_KB_INDEX) return process.env.QITU_KB_INDEX
  return getKbIndexPath()
}

function loadIndex(): KbIndex {
  const file = indexFile()
  if (cached && cachedIndexPath === file) return cached
  if (!fs.existsSync(file)) {
    throw new Error(`知识库索引不存在：${file}。请先运行 node scripts/build-kb-index.mjs。`)
  }
  const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as KbIndex
  if (!parsed || !Array.isArray(parsed.docs) || !Array.isArray(parsed.chunks)) {
    throw new Error('知识库索引格式不正确。')
  }
  cached = parsed
  cachedIndexPath = file
  buildSearchData(parsed.chunks)
  return parsed
}

function isCjk(char: string): boolean {
  return /[\u3400-\u9fff]/.test(char)
}

function tokenize(text: string): string[] {
  const normalized = text.toLowerCase().replace(/\s+/g, ' ')
  const tokens: string[] = []
  let latin = ''
  let cjk = ''
  const flushLatin = () => {
    if (latin.length >= 2) tokens.push(latin)
    latin = ''
  }
  const flushCjk = () => {
    const clean = cjk.replace(/[^\u3400-\u9fff]/g, '')
    if (clean.length === 1) tokens.push(clean)
    for (let index = 0; index + 1 < clean.length; index += 1) {
      tokens.push(clean.slice(index, index + 2))
    }
    cjk = ''
  }
  for (const char of normalized) {
    if (isCjk(char)) {
      flushLatin()
      cjk += char
      continue
    }
    if (/[a-z0-9]/.test(char)) {
      flushCjk()
      latin += char
      continue
    }
    flushLatin()
    flushCjk()
  }
  flushLatin()
  flushCjk()
  return tokens
}

function buildSearchData(chunks: KbChunk[]): void {
  cachedTf = chunks.map((chunk) => {
    const map = new Map<string, number>()
    for (const token of tokenize(`${chunk.docTitle}\n${chunk.sectionPath}\n${chunk.text}`)) {
      map.set(token, (map.get(token) ?? 0) + 1)
    }
    return map
  })
  cachedLengths = cachedTf.map((map) => [...map.values()].reduce((sum, value) => sum + value, 0))
  cachedDf = new Map()
  for (const map of cachedTf) {
    for (const token of map.keys()) cachedDf.set(token, (cachedDf.get(token) ?? 0) + 1)
  }
  cachedAvgLength = cachedLengths.length
    ? cachedLengths.reduce((sum, value) => sum + value, 0) / cachedLengths.length
    : 1
}

function searchTerms(query: string, extraSchools: string[] = []): string[] {
  const terms: string[] = []
  const push = (value: string) => {
    const item = value.trim()
    if (item && !terms.includes(item)) terms.push(item)
  }
  for (const school of getKaoyanCatalog().schools) {
    if (query.includes(school.name)) push(school.name)
  }
  for (const school of extraSchools) {
    if (query.includes(school)) push(school)
  }
  if (query.includes('武汉理工大学')) push('武汉理工大学')
  const year = query.match(/20\d{2}/)
  if (year) push(year[0])
  for (const major of MAJOR_TERMS) {
    if (query.includes(major)) push(major)
  }
  if (terms.length === 0) {
    for (const part of query.replace(/[，。？！、,?!/\\]/g, ' ').split(/\s+/)) push(part)
  }
  return terms.slice(0, 6)
}

function resolveCollegeId(input: string | undefined | null): string | null {
  const value = (input ?? '').trim()
  if (!value) return null
  return COLLEGE_ALIASES[value] ?? value
}

function collegeExists(collegeId: string): boolean {
  return wutBase().colleges.some((college) => college.id === collegeId)
}

export interface KbSearchOptions {
  q: string
  graduationYear: number
  collegeId?: string | null
  school?: string | null
  kind?: SourceKind | null
  topK?: number
}

export function searchKb(options: KbSearchOptions): KbSearchResponse {
  const started = Date.now()
  const index = loadIndex()
  const dataRelease = getDataReleaseInfo()
  const now = freshnessNow()
  const query = options.q.trim()
  if (!query) {
    return { hits: [], reason: 'QUERY_REQUIRED', total: 0, tookMs: Date.now() - started, dataRelease }
  }

  let collegeId = resolveCollegeId(options.collegeId)
  let searchQuery = query
  if (!collegeId) {
    for (const [alias, id] of queryCollegeAliases()) {
      if (query.includes(alias)) {
        collegeId = id
        break
      }
    }
  }
  if (/(^|\s)cs(\s|$)/i.test(query)) {
    if (!collegeId) collegeId = 'artificial-intelligence'
    searchQuery = query.replace(/(^|\s)cs(\s|$)/gi, '$1计算机$2')
  }
  searchQuery = searchQuery.replaceAll('计科', '计算机').replaceAll('六级', 'CET-4')
  if (collegeId && !collegeExists(collegeId)) {
    return { hits: [], reason: 'COLLEGE_NOT_FOUND', total: 0, tookMs: Date.now() - started, dataRelease }
  }

  const filtered: Array<{ chunk: KbChunk; position: number }> = []
  for (let indexPosition = 0; indexPosition < index.chunks.length; indexPosition += 1) {
    const chunk = index.chunks[indexPosition]
    if (chunk.archived) continue
    if (chunk.graduationYear !== options.graduationYear) continue
    if (options.school && chunk.schoolName !== options.school) continue
    if (collegeId && chunk.collegeId !== collegeId) continue
    if (options.kind && chunk.kind !== options.kind) continue
    filtered.push({ chunk, position: indexPosition })
  }
  if (filtered.length === 0) {
    return { hits: [], reason: 'NO_MATCH', total: 0, tookMs: Date.now() - started, dataRelease }
  }

  const terms = searchTerms(searchQuery, [...new Set(index.docs.map((doc) => doc.schoolName))])
  if (terms.length === 0) {
    return { hits: [], reason: 'NO_MATCH', total: 0, tookMs: Date.now() - started, dataRelease }
  }

  const topK = Math.max(1, Math.min(8, options.topK ?? 5))
  const queryTokens = [...new Set(tokenize(searchQuery))]
  const specificQueryTokens = queryTokens.filter((token) => !GENERIC_QUERY_TOKENS.has(token))
  const weightDictionary = tokenWeightDictionary()
  const docsById = new Map(index.docs.map((doc) => [doc.docId, doc]))
  const scored: KbSearchHit[] = []
  for (const { chunk, position } of filtered) {
    const tf = cachedTf[position]
    const length = cachedLengths[position]
    let score = 0
    let matchedSpecific = false
    for (const token of queryTokens) {
      const frequency = tf.get(token) ?? 0
      if (frequency === 0) continue
      if (!GENERIC_QUERY_TOKENS.has(token)) matchedSpecific = true
      const df = cachedDf.get(token) ?? 0
      const idf = Math.log(1 + (index.chunks.length - df + 0.5) / (df + 0.5))
      const weight = weightDictionary.has(token) ? 3 : 1
      const denominator = frequency + 1.2 * (1 - 0.75 + (0.75 * length) / cachedAvgLength)
      score += weight * idf * ((frequency * 2.2) / denominator)
    }
    if (!score) continue
    if (specificQueryTokens.length > 0 && !matchedSpecific) continue
    if (chunk.text.includes(searchQuery)) score += 2
    if (chunk.sectionPath.includes(searchQuery)) score += 1
    const doc = docsById.get(chunk.docId)
    const freshness = evaluateFreshness(
      {
        applicableYears: [chunk.graduationYear],
        ...(chunk.publishedAt ? { publishedAt: chunk.publishedAt } : {}),
        verifiedAt: chunk.verifiedAt ?? doc?.verifiedAt ?? chunk.retrievedAt,
        ...(doc?.contentHash ? { contentHash: doc.contentHash } : {}),
      },
      now,
    )
    scored.push({
      ...chunk,
      score: Number(score.toFixed(4)),
      stale: isFreshnessStale(freshness),
      freshness,
    })
  }
  if (scored.length === 0) {
    return { hits: [], reason: 'NO_MATCH', total: 0, tookMs: Date.now() - started, dataRelease }
  }
  scored.sort((a, b) => b.score - a.score || a.docId.localeCompare(b.docId) || a.id.localeCompare(b.id))
  return {
    hits: scored.slice(0, topK),
    total: scored.length,
    tookMs: Date.now() - started,
    dataRelease,
  }
}

export function getKbCoverage(): KbCoverage {
  const index = loadIndex()
  const wutColleges = wutBase().colleges
  const byCollege = new Map<string, { docs: Set<string>; chunks: number; years: Set<number> }>()
  for (const chunk of index.chunks) {
    if (!chunk.collegeId) continue
    const entry = byCollege.get(chunk.collegeId) ?? { docs: new Set(), chunks: 0, years: new Set() }
    entry.docs.add(chunk.docId)
    entry.chunks += 1
    entry.years.add(chunk.graduationYear)
    byCollege.set(chunk.collegeId, entry)
  }
  const coverageColleges = [...byCollege.entries()]
    .map(([collegeId, entry]) => ({
      collegeId,
      collegeName: wutColleges.find((college) => college.id === collegeId)?.name ?? collegeId,
      docs: entry.docs.size,
      chunks: entry.chunks,
      years: [...entry.years].sort(),
    }))
    .sort((a, b) => a.collegeName.localeCompare(b.collegeName, 'zh-CN'))
  const coveredIds = new Set(coverageColleges.map((college) => college.collegeId))
  const recommendationIds = new Set(
    index.docs
      .filter((doc) => doc.module === '保研' && doc.docType === 'scheme' && doc.collegeId)
      .map((doc) => doc.collegeId as string),
  )
  const wutYears = new Set(
    index.docs
      .filter((doc) => doc.module === '保研')
      .map((doc) => doc.graduationYear),
  )
  const missingYears = TARGET_WUT_YEARS.filter((year) => !wutYears.has(year))
  const collegeGaps = wutColleges
    .map((college) => {
      const years = new Set(
        index.docs
          .filter((doc) => doc.module === '保研' && doc.collegeId === college.id)
          .map((doc) => doc.graduationYear),
      )
      return {
        collegeId: college.id,
        collegeName: college.name,
        missingYears: TARGET_WUT_YEARS.filter((year) => !years.has(year)),
      }
    })
    .filter((item) => item.missingYears.length > 0)
  const schoolMap = new Map<string, { schoolName: string; module: '保研' | '考研'; docs: Set<string>; chunks: number; years: Set<number> }>()
  for (const doc of index.docs) {
    const key = `${doc.module}:${doc.schoolName}`
    const entry = schoolMap.get(key) ?? { schoolName: doc.schoolName, module: doc.module, docs: new Set(), chunks: 0, years: new Set() }
    if (!entry.docs.has(doc.docId)) {
      entry.docs.add(doc.docId)
      entry.chunks += index.chunks.filter((chunk) => chunk.docId === doc.docId).length
      entry.years.add(doc.graduationYear)
    }
    schoolMap.set(key, entry)
  }
  const schools = [...schoolMap.values()]
    .map((entry) => ({
      schoolName: entry.schoolName,
      module: entry.module,
      docs: entry.docs.size,
      chunks: entry.chunks,
      years: [...entry.years].sort(),
    }))
    .sort((a, b) => a.schoolName.localeCompare(b.schoolName, 'zh-CN'))
  return {
    docs: index.docs.length,
    chunks: index.chunks.length,
    years: [...new Set(index.docs.map((doc) => doc.graduationYear))].sort(),
    coveredColleges: coverageColleges.length,
    totalColleges: wutColleges.length,
    colleges: coverageColleges,
    schools,
    missingColleges: wutColleges
      .filter((college) => !coveredIds.has(college.id))
      .map((college) => ({ collegeId: college.id, collegeName: college.name })),
    recommendationColleges: recommendationIds.size,
    missingRecommendationColleges: wutColleges
      .filter((college) => !recommendationIds.has(college.id))
      .map((college) => ({ collegeId: college.id, collegeName: college.name })),
    targetYears: TARGET_WUT_YEARS,
    missingYears,
    collegeGaps,
    generatedAt: index.generatedAt,
    dataRelease: getDataReleaseInfo(),
  }
}

export function getKbDoc(docId: string): KbDocResponse | null {
  const index = loadIndex()
  const doc = index.docs.find((item) => item.docId === docId)
  if (!doc) return null
  const freshness = evaluateFreshness(
    {
      applicableYears: [doc.graduationYear],
      ...(doc.publishedAt ? { publishedAt: doc.publishedAt } : {}),
      verifiedAt: doc.verifiedAt ?? doc.retrievedAt,
      ...(doc.contentHash ? { contentHash: doc.contentHash } : {}),
    },
    freshnessNow(),
  )
  return {
    doc,
    chunks: index.chunks
      .filter((chunk) => chunk.docId === docId)
      .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true })),
    stale: isFreshnessStale(freshness),
    freshness,
    dataRelease: getDataReleaseInfo(),
  }
}
