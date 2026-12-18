import type {
  KaoyanCatalogResponse,
  KaoyanCoverage,
  KaoyanPolicy,
  KaoyanRetest,
  KaoyanSchool,
  KaoyanSchoolDetailResponse,
  KaoyanSchoolStat,
  KaoyanScoreLine,
  KaoyanSource,
} from '../shared/kaoyan'
import type { DataFreshness } from '../shared/freshness'
import { evaluateFreshness, getAdmissionCycleYear } from '../shared/freshness'
import { getDataModule, getDataReleaseInfo } from './data-pack'

interface KaoyanSchoolModule {
  kaoyanCatalogSource: KaoyanSource
  kaoyanYears: number[]
  kaoyanSchools: KaoyanSchool[]
}

interface KaoyanPolicyModule {
  kaoyanPolicies: KaoyanPolicy[]
}

interface KaoyanRetestModule {
  kaoyanRetests: KaoyanRetest[]
}

interface KaoyanScoreModule {
  kaoyanScores: KaoyanScoreLine[]
}

interface KaoyanExtraModule {
  extraKaoyanScores: KaoyanScoreLine[]
  extraKaoyanPolicies: KaoyanPolicy[]
  extraKaoyanRetests: KaoyanRetest[]
  extraKaoyanGapNotes: Record<string, string>
}

interface KaoyanLateModule {
  lateKaoyanScores: KaoyanScoreLine[]
  lateKaoyanPolicies: KaoyanPolicy[]
  lateKaoyanRetests: KaoyanRetest[]
  lateKaoyanGapNotes: Record<string, string>
}

interface KaoyanLate2Module {
  nenuPolicy: KaoyanPolicy
  nenuRetest: KaoyanRetest
}

interface KaoyanData {
  catalogSource: KaoyanSource
  years: number[]
  schools: KaoyanSchool[]
  scores: KaoyanScoreLine[]
  policies: KaoyanPolicy[]
  retests: KaoyanRetest[]
  gapNotes: Record<string, string>
}

let cached: KaoyanData | null = null

export function resetKaoyanDataCache(): void {
  cached = null
}

function loadKaoyanData(): KaoyanData {
  if (cached) return cached
  const schools = getDataModule<KaoyanSchoolModule>('kaoyan-schools')
  const policies = getDataModule<KaoyanPolicyModule>('kaoyan-policies')
  const retests = getDataModule<KaoyanRetestModule>('kaoyan-retests')
  const scores = getDataModule<KaoyanScoreModule>('kaoyan-scores')
  const extra = getDataModule<KaoyanExtraModule>('kaoyan-extra')
  const late = getDataModule<KaoyanLateModule>('kaoyan-late')
  const late2 = getDataModule<KaoyanLate2Module>('kaoyan-late2')
  cached = {
    catalogSource: schools.kaoyanCatalogSource,
    years: schools.kaoyanYears,
    schools: schools.kaoyanSchools,
    scores: [...scores.kaoyanScores, ...extra.extraKaoyanScores, ...late.lateKaoyanScores],
    policies: [
      ...policies.kaoyanPolicies,
      ...extra.extraKaoyanPolicies,
      ...late.lateKaoyanPolicies,
      late2.nenuPolicy,
    ],
    retests: [
      ...retests.kaoyanRetests,
      ...extra.extraKaoyanRetests,
      ...late.lateKaoyanRetests,
      late2.nenuRetest,
    ],
    gapNotes: {
      ...extra.extraKaoyanGapNotes,
      ...late.lateKaoyanGapNotes,
    },
  }
  return cached
}

const schoolGapNotes: Record<string, string> = {
  s096: '已收录 2024/2026 复试政策、2025/2026 分数线原文；分数线原图为图片，尚未逐专业结构化。',
  s094: '已收录 2024—2026 学术学位门类校线；专业学位、专项计划、院线和学院复试细则尚未录入。',
  s093: '已收录 2026 学校复试办法；2024—2026 分数线为 HTML/PDF 表格，尚未可靠结构化，未填数字。',
}

function latestDate(values: Array<string | undefined>): string | undefined {
  return values.filter((value): value is string => Boolean(value)).sort().at(-1)
}

function recordYears(records: Array<{ year: number }>): number[] {
  return [...new Set(records.map((item) => item.year))].sort((a, b) => a - b)
}

function coverage(data: KaoyanData): KaoyanCoverage {
  const release = getDataReleaseInfo()
  return {
    schools: data.schools.length,
    schoolsWithScores: new Set(data.scores.map((item) => item.schoolId)).size,
    schoolsWithPolicies: new Set(data.policies.map((item) => item.schoolId)).size,
    schoolsWithRetests: new Set(data.retests.map((item) => item.schoolId)).size,
    scoreCount: data.scores.length,
    policyCount: data.policies.length,
    retestCount: data.retests.length,
    lastVerifiedAt: release.verifiedAt ?? release.generatedAt.slice(0, 10),
  }
}

function uniqueSources(sources: KaoyanSource[]): KaoyanSource[] {
  const seen = new Set<string>()
  return sources.filter((source) => {
    if (seen.has(source.id)) return false
    seen.add(source.id)
    return true
  })
}

function withFreshness<T extends { year: number }>(
  item: T,
  verifiedAt: string | undefined,
  publishedAt?: string,
): T & { freshness: DataFreshness } {
  return {
    ...item,
    freshness: evaluateFreshness({
      applicableYears: [item.year],
      ...(publishedAt ? { publishedAt } : {}),
      ...(verifiedAt ? { verifiedAt } : {}),
    }),
  }
}

function schoolFreshness(
  years: number[],
  verifiedAt: string | undefined,
): DataFreshness {
  return evaluateFreshness({
    applicableYears: years,
    ...(verifiedAt ? { verifiedAt } : {}),
  })
}

function schoolStatsFor(
  data: KaoyanData,
  schoolId: string,
): Omit<KaoyanSchoolStat, 'schoolId'> {
  const scores = data.scores.filter((item) => item.schoolId === schoolId)
  const policies = data.policies.filter((item) => item.schoolId === schoolId)
  const retests = data.retests.filter((item) => item.schoolId === schoolId)
  const years = recordYears([...scores, ...policies, ...retests])
  const verifiedAt = latestDate([
    ...policies.map((item) => item.verifiedAt),
    ...retests.map((item) => item.verifiedAt),
    ...scores.map((item) => item.source.retrievedAt),
    ...policies.map((item) => item.source.retrievedAt),
    ...retests.map((item) => item.source.retrievedAt),
  ])
  return {
    scores: scores.length,
    policies: policies.length,
    retests: retests.length,
    ...(years.length ? { latestYear: years[years.length - 1] } : {}),
    freshness: schoolFreshness(years, verifiedAt),
  }
}

export function getKaoyanCatalog(): KaoyanCatalogResponse {
  const data = loadKaoyanData()
  const currentCycleYear = getAdmissionCycleYear()
  return {
    schools: data.schools,
    years: data.years,
    coverage: coverage(data),
    schoolStats: data.schools.map((school) => ({
      schoolId: school.id,
      ...schoolStatsFor(data, school.id),
    })),
    catalogSource: data.catalogSource,
    sourceNote:
      '院校目录来自教育部“双一流”名单；只保留 95 所有官方分数/政策/复试数据的院校。分数、政策和复试内容只录入能打开原文的官方材料；图片版分数线在完成逐项核对前不填数字，缺口会明确显示。每条记录会标注适用年份和最近核验时间。',
    currentCycleYear,
    dataRelease: getDataReleaseInfo(),
  }
}

export function getKaoyanSchoolDetail(schoolId: string): KaoyanSchoolDetailResponse | null {
  const data = loadKaoyanData()
  const school = data.schools.find((item) => item.id === schoolId)
  if (!school) return null
  const scores = data.scores
    .filter((item) => item.schoolId === schoolId)
    .sort((a, b) => {
      if (b.year !== a.year) return b.year - a.year
      return a.scope.localeCompare(b.scope, 'zh-CN')
    })
    .map((item) => withFreshness(item, item.source.retrievedAt, item.source.publishedAt))
  const policies = data.policies
    .filter((item) => item.schoolId === schoolId)
    .sort((a, b) => b.year - a.year)
    .map((item) => withFreshness(item, item.verifiedAt, item.source.publishedAt))
  const retests = data.retests
    .filter((item) => item.schoolId === schoolId)
    .sort((a, b) => b.year - a.year)
    .map((item) => withFreshness(item, item.verifiedAt, item.source.publishedAt))
  const notes: string[] = []
  const gapNote = schoolGapNotes[schoolId] ?? data.gapNotes[schoolId]
  if (gapNote) notes.push(gapNote)
  if (scores.length === 0) notes.push('尚未录入经逐项核对的官方分数行。')
  if (policies.length === 0) notes.push('尚未录入该校官方招生/复试政策。')
  if (retests.length === 0) notes.push('尚未录入该校官方复试内容。')
  if (notes.length === 0) notes.push('所有记录均附官方来源；请以当年最新公告为准。')

  const stats = schoolStatsFor(data, schoolId)
  return {
    school,
    scores,
    policies,
    retests,
    coverageNote: notes.join(' '),
    sources: uniqueSources([
      ...scores.map((item) => item.source),
      ...policies.map((item) => item.source),
      ...retests.map((item) => item.source),
    ]),
    currentCycleYear: getAdmissionCycleYear(),
    schoolFreshness: stats.freshness!,
    dataRelease: getDataReleaseInfo(),
  }
}
