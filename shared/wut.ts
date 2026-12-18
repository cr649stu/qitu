/**
 * 武汉理工大学保研模块的共享契约。
 * 该模块的原则：任何展示数据都必须能追溯到来源；缺口明确显示，不做推断填充。
 */

import type { DataFreshness, DataReleaseInfo } from './freshness'

export type SourceKind = 'official' | 'derived-official' | 'unofficial-sample'

export interface SourceRef {
  id: string
  title: string
  publisher: string
  url: string
  publishedAt?: string
  retrievedAt: string
  kind: SourceKind
  note?: string
}

export interface CollegeSummary {
  id: string
  name: string
  site: string
  aliases?: string[]
}

export type MajorStatus = 'active' | 'stopped' | 'new'

export interface MajorSummary {
  id: string
  collegeId: string
  name: string
  code: string
  status: MajorStatus
  note?: string
}

export interface StudentProfile {
  graduationYear: number
  collegeId: string
  majorId: string
  ledger?: StudentLedger
  primaryTrack?: PrimaryTrack
}

export type PrimaryTrack = 'baoyan' | 'kaoyan' | 'jiuye'

export interface StudentLedger {
  gpa?: string
  autoGpa?: boolean
  courses?: LedgerCourse[]
  rankPercent?: string
  english?: string
  awards?: string
  research?: string
  internships?: string
  targetSchools?: string
  targetSchoolsList?: TargetSchoolItem[]
  targetJob?: string
  materials?: StudentMaterial[]
}

export interface LedgerCourse {
  name?: string
  credit?: string
  grade?: string
  gpa?: string
}

export interface TargetSchoolItem {
  schoolName?: string
  major?: string
  tier?: '冲' | '稳' | '保'
}

export type MaterialCategory = 'transcript' | 'resume' | 'certificate' | 'competition' | 'other'

export interface StudentMaterial {
  id: string
  name: string
  category: MaterialCategory
  mime: string
  size: number
  text?: string
  importedAt: string
}

export interface AuthUser {
  id: string
  username: string
  displayName: string
  profile: StudentProfile | null
  collegeName?: string | null
  majorName?: string | null
  createdAt: string
}

export interface AuthResponse {
  token: string
  user: AuthUser
}

export interface SchoolPolicyDTO {
  cycle: string
  title: string
  categories: Array<{ name: string; description: string }>
  totalQuotas: Array<{ category: string; count: number | null; note: string }>
  keyRules: string[]
  scoringRules: string[]
  source: SourceRef
  freshness?: DataFreshness
}

export interface MajorQuotaDTO {
  majorName: string
  aQuota: number | null
  bQuota: number | null
  note?: string
}

export interface CollegeRuleDTO {
  collegeId: string
  graduationYear: number
  aQuota: number | null
  bQuota: number | null
  thresholds: string[]
  majorQuotas: MajorQuotaDTO[]
  candidateListUrl: string
  candidateListHasTotalScore: boolean
  source: SourceRef
  note?: string
  freshness?: DataFreshness
}

export interface ScoreReferenceDTO {
  collegeId: string
  majorName: string
  graduationYear: number
  category: 'A' | 'B'
  minTotal: number | null
  selectedCount: number | null
  candidateCount: number | null
  source: SourceRef
  note: string
  freshness?: DataFreshness
}

export interface DestinationSampleDTO {
  id: string
  collegeId: string
  majorNames: string[]
  year: string
  title: string
  publisher: string
  url: string
  summary: string
  label: '非官方样本'
  retrievedAt: string
}

export type CompetitionMajorTag =
  | '信息/计算机'
  | '机械/制造'
  | '土木/建筑'
  | '经管/商科'
  | '设计/传媒'
  | '外语'
  | '生命/医药'
  | '数理'
  | '能源/材料'
  | '综合/创新'
  | '未标注'

export interface CompetitionSchedule {
  registrationStart?: string
  registrationEnd?: string
  eventStart?: string
  eventEnd?: string
  durationDays?: number
  note?: string
}

export interface CompetitionDTO {
  id: string
  name: string
  level: 'A1' | 'A2' | 'A3'
  note?: string
  officialUrl?: string
  majorTags: CompetitionMajorTag[]
  schedule?: CompetitionSchedule
  registration?: {
    latestWindow?: string
    sourceUrl?: string
    note: string
  }
}

export interface ScoringRow {
  level: string
  award: string
  points: string
}

export interface WutCatalogResponse {
  colleges: CollegeSummary[]
  majors: MajorSummary[]
  graduationYears: number[]
  catalogVersion: string
  catalogSource: SourceRef
  coverage: {
    colleges: number
    collegesWithRules: number
    collegesWithScores: number
    majors: number
    majorsWithRules: number
    ruleCount: number
    scoreReferenceCount: number
    destinationSampleCount: number
    competitionCount: number
    lastVerifiedAt: string
  }
  currentCycleYear?: number
  dataRelease?: DataReleaseInfo
}

export interface CollegeDetailResponse {
  college: CollegeSummary
  majors: MajorSummary[]
  rules: CollegeRuleDTO[]
  scoreReferences: ScoreReferenceDTO[]
  destinationSamples: DestinationSampleDTO[]
  coverageNote: string
  sources: SourceRef[]
  currentCycleYear?: number
  dataRelease?: DataReleaseInfo
}

export interface PoliciesResponse {
  policies: SchoolPolicyDTO[]
  sources: SourceRef[]
  dataRelease?: DataReleaseInfo
}

export interface CompetitionsResponse {
  catalogVersion: string
  catalogSource: SourceRef
  scoringSource: SourceRef
  scoringRows: ScoringRow[]
  competitions: CompetitionDTO[]
  majorTags: CompetitionMajorTag[]
  majorTagNote: string
  coverageNote: string
  dataRelease?: DataReleaseInfo
}

export interface ProfileInput {
  graduationYear: number
  collegeId: string
  majorId: string
  ledger?: StudentLedger
  primaryTrack?: PrimaryTrack
}
