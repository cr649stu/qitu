import type {
  CollegeDetailResponse,
  CollegeRuleDTO,
  CollegeSummary,
  CompetitionsResponse,
  CompetitionDTO,
  DestinationSampleDTO,
  MajorSummary,
  PoliciesResponse,
  ScoreReferenceDTO,
  SchoolPolicyDTO,
  SourceRef,
  WutCatalogResponse,
} from '../shared/wut'
import type { DataFreshness } from '../shared/freshness'
import { evaluateFreshness, getAdmissionCycleYear } from '../shared/freshness'
import { getDataModule, getDataReleaseInfo } from './data-pack'

interface WutCatalogModule {
  catalogSource: SourceRef
  colleges: CollegeSummary[]
  graduationYears: number[]
  majors: MajorSummary[]
}

interface WutPoliciesModule {
  schoolPolicies: SchoolPolicyDTO[]
  collegeRules: CollegeRuleDTO[]
  policySources: SourceRef[]
  scoreReferences: ScoreReferenceDTO[]
  destinationSamples: DestinationSampleDTO[]
}

interface WutCompetitionsModule {
  competitionCatalogSource: SourceRef
  competitionCoverageNote: string
  competitionMajorTags: CompetitionsResponse['majorTags']
  competitionScoringSource: SourceRef
  competitionTagNote: string
  competitions: CompetitionDTO[]
  scoringRows: CompetitionsResponse['scoringRows']
}

interface WutCollegeModule {
  extraCollegeRules: CollegeRuleDTO[]
  b2CollegeRules: CollegeRuleDTO[]
  cCollegeRules: CollegeRuleDTO[]
  dCollegeRules: CollegeRuleDTO[]
  cCollegeGapNotes: Record<string, string>
  extraDestinationSamples: DestinationSampleDTO[]
  b2DestinationSamples: DestinationSampleDTO[]
  cDestinationSamples: DestinationSampleDTO[]
  dDestinationSamples: DestinationSampleDTO[]
}

interface WutData {
  catalogSource: SourceRef
  colleges: CollegeSummary[]
  graduationYears: number[]
  majors: MajorSummary[]
  schoolPolicies: SchoolPolicyDTO[]
  policySources: SourceRef[]
  allCollegeRules: CollegeRuleDTO[]
  allScoreReferences: ScoreReferenceDTO[]
  allDestinationSamples: DestinationSampleDTO[]
  cCollegeGapNotes: Record<string, string>
  competitionCatalogSource: SourceRef
  competitionCoverageNote: string
  competitionMajorTags: CompetitionsResponse['majorTags']
  competitionScoringSource: SourceRef
  competitionTagNote: string
  competitions: CompetitionDTO[]
  scoringRows: CompetitionsResponse['scoringRows']
}

let cached: WutData | null = null

export function resetWutDataCache(): void {
  cached = null
}

function loadWutData(): WutData {
  if (cached) return cached
  const catalog = getDataModule<WutCatalogModule>('wut-catalog')
  const policies = getDataModule<WutPoliciesModule>('wut-policies')
  const competitions = getDataModule<WutCompetitionsModule>('wut-competitions')
  const extra = getDataModule<WutCollegeModule>('wut-colleges-extra')
  const b2 = getDataModule<WutCollegeModule>('wut-colleges-b2')
  const c = getDataModule<WutCollegeModule>('wut-colleges-c')
  const d = getDataModule<WutCollegeModule>('wut-colleges-d')
  const scoreModules = [
    'wut-scores-extra',
    'wut-scores-chem',
    'wut-scores-integrated',
    'wut-scores-math',
    'wut-scores-foreign',
    'wut-scores-safety',
    'wut-scores-info',
    'wut-scores-civil',
    'wut-scores-art',
    'wut-scores-law',
    'wut-scores-art-2026',
    'wut-scores-law-2026',
  ] as const
  const supplementalRules = [
    ...extra.extraCollegeRules,
    ...b2.b2CollegeRules,
    ...c.cCollegeRules,
    ...d.dCollegeRules,
  ]
  const scoreReferences = scoreModules.flatMap((moduleName) => {
    const module = getDataModule<Record<string, Record<string, unknown>>>(moduleName)
    return Object.values(module).flatMap((value) =>
      Array.isArray(value) ? (value as unknown as ScoreReferenceDTO[]) : [],
    )
  })
  cached = {
    catalogSource: catalog.catalogSource,
    colleges: catalog.colleges,
    graduationYears: catalog.graduationYears,
    majors: catalog.majors,
    schoolPolicies: policies.schoolPolicies,
    policySources: policies.policySources,
    allCollegeRules: [
      ...policies.collegeRules.filter(
        (rule) =>
          !supplementalRules.some(
            (extraRule) =>
              extraRule.collegeId === rule.collegeId &&
              extraRule.graduationYear === rule.graduationYear,
          ),
      ),
      ...supplementalRules,
    ],
    allScoreReferences: [...policies.scoreReferences, ...scoreReferences],
    allDestinationSamples: [
      ...policies.destinationSamples,
      ...extra.extraDestinationSamples,
      ...b2.b2DestinationSamples,
      ...c.cDestinationSamples,
      ...d.dDestinationSamples,
    ],
    cCollegeGapNotes: c.cCollegeGapNotes,
    competitionCatalogSource: competitions.competitionCatalogSource,
    competitionCoverageNote: competitions.competitionCoverageNote,
    competitionMajorTags: competitions.competitionMajorTags,
    competitionScoringSource: competitions.competitionScoringSource,
    competitionTagNote: competitions.competitionTagNote,
    competitions: competitions.competitions,
    scoringRows: competitions.scoringRows,
  }
  return cached
}

function uniqueSources(sources: SourceRef[]): SourceRef[] {
  const seen = new Set<string>()
  return sources.filter((source) => {
    if (seen.has(source.id)) return false
    seen.add(source.id)
    return true
  })
}

function ruleMajorCount(rules: CollegeRuleDTO[]): number {
  const names = new Set<string>()
  for (const rule of rules) {
    if (rule.majorQuotas.length === 0) continue
    for (const major of rule.majorQuotas) {
      names.add(`${rule.collegeId}:${major.majorName}`)
    }
  }
  return names.size
}

function cycleYears(cycle: string): number[] {
  const match = cycle.match(/\b(20\d{2})\b/)
  return match ? [Number(match[1])] : []
}

function ruleFreshness(rule: CollegeRuleDTO): DataFreshness {
  return evaluateFreshness({
    applicableYears: [rule.graduationYear],
    ...(rule.source.publishedAt ? { publishedAt: rule.source.publishedAt } : {}),
    verifiedAt: rule.source.retrievedAt,
  })
}

function scoreFreshness(score: ScoreReferenceDTO): DataFreshness {
  return evaluateFreshness({
    applicableYears: [score.graduationYear],
    ...(score.source.publishedAt ? { publishedAt: score.source.publishedAt } : {}),
    verifiedAt: score.source.retrievedAt,
  })
}

function policyFreshness(policy: SchoolPolicyDTO): DataFreshness {
  return evaluateFreshness({
    applicableYears: cycleYears(policy.cycle),
    ...(policy.source.publishedAt ? { publishedAt: policy.source.publishedAt } : {}),
    verifiedAt: policy.source.retrievedAt,
  })
}

export function getCatalog(): WutCatalogResponse {
  const data = loadWutData()
  const release = getDataReleaseInfo()
  const collegesWithRules = new Set(data.allCollegeRules.map((rule) => rule.collegeId)).size
  const collegesWithScores = new Set(data.allScoreReferences.map((score) => score.collegeId)).size
  return {
    colleges: data.colleges,
    majors: data.majors,
    graduationYears: data.graduationYears,
    catalogVersion: '2026 本科专业目录',
    catalogSource: data.catalogSource,
    coverage: {
      colleges: data.colleges.length,
      collegesWithRules,
      collegesWithScores,
      majors: data.majors.length,
      majorsWithRules: ruleMajorCount(data.allCollegeRules),
      ruleCount: data.allCollegeRules.length,
      scoreReferenceCount: data.allScoreReferences.length,
      destinationSampleCount: data.allDestinationSamples.length,
      competitionCount: data.competitions.length,
      lastVerifiedAt: release.verifiedAt ?? release.generatedAt.slice(0, 10),
    },
    currentCycleYear: getAdmissionCycleYear(),
    dataRelease: release,
  }
}

export function getPolicies(): PoliciesResponse {
  const data = loadWutData()
  return {
    policies: data.schoolPolicies.map((policy) => ({ ...policy, freshness: policyFreshness(policy) })),
    sources: uniqueSources(data.policySources),
    dataRelease: getDataReleaseInfo(),
  }
}

export function getCollegeDetail(collegeId: string): CollegeDetailResponse | null {
  const data = loadWutData()
  const college = data.colleges.find((item) => item.id === collegeId)
  if (!college) return null
  const rules = data.allCollegeRules
    .filter((rule) => rule.collegeId === collegeId)
    .sort((a, b) => b.graduationYear - a.graduationYear)
    .map((rule) => ({ ...rule, freshness: ruleFreshness(rule) }))
  const scores = data.allScoreReferences
    .filter((score) => score.collegeId === collegeId)
    .sort((a, b) => {
      if (b.graduationYear !== a.graduationYear) return b.graduationYear - a.graduationYear
      if (a.category !== b.category) return a.category === 'A' ? -1 : 1
      return a.majorName.localeCompare(b.majorName, 'zh-CN')
    })
    .map((score) => ({ ...score, freshness: scoreFreshness(score) }))
  const samples = data.allDestinationSamples.filter((sample) => sample.collegeId === collegeId)
  const sources = uniqueSources([
    ...rules.map((rule) => rule.source),
    ...scores.map((score) => score.source),
  ])
  const notes: string[] = []
  if (rules.length === 0) {
    notes.push(data.cCollegeGapNotes[collegeId] ?? '该学院的工作方案尚未完成官方核验。')
  }
  if (scores.length === 0) notes.push('尚未从官方公示名单中解析出可复核的最低总分。')
  if (samples.length === 0) notes.push('暂未收集到来源可核验的保研去向样本。')
  if (notes.length === 0) notes.push('数据均附来源；请结合适用届别阅读。')

  const release = getDataReleaseInfo()
  return {
    college,
    majors: data.majors.filter((major) => major.collegeId === collegeId),
    rules,
    scoreReferences: scores,
    destinationSamples: samples,
    coverageNote: notes.join(' '),
    sources,
    currentCycleYear: getAdmissionCycleYear(),
    dataRelease: release,
  }
}

export function getCompetitions(): CompetitionsResponse {
  const data = loadWutData()
  return {
    catalogVersion: '2024 版',
    catalogSource: data.competitionCatalogSource,
    scoringSource: data.competitionScoringSource,
    scoringRows: data.scoringRows,
    competitions: data.competitions,
    majorTags: data.competitionMajorTags,
    majorTagNote: data.competitionTagNote,
    coverageNote: data.competitionCoverageNote,
    dataRelease: getDataReleaseInfo(),
  }
}
