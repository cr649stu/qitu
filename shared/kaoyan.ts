import type { DataFreshness, DataReleaseInfo } from './freshness'

export type KaoyanTag = '985' | '211' | '双一流' | 'WUT'

export interface KaoyanSchool {
  id: string
  name: string
  tags: KaoyanTag[]
  province?: string
  graduateUrl?: string
}

export type KaoyanSourceKind = 'official' | 'derived-official'

export interface KaoyanSource {
  id: string
  title: string
  publisher: string
  url: string
  publishedAt?: string
  retrievedAt: string
  kind: KaoyanSourceKind
  note?: string
}

export type KaoyanScoreScope = '校线' | '院线' | '专业线' | '国家线'
export type KaoyanDegreeType = '学术学位' | '专业学位' | '不分'

export interface KaoyanScoreLine {
  id: string
  schoolId: string
  year: number
  scope: KaoyanScoreScope
  department?: string
  majorCode?: string
  majorName?: string
  degreeType?: KaoyanDegreeType
  total: number
  politics?: number
  foreign?: number
  subject1?: number
  subject2?: number
  note?: string
  source: KaoyanSource
  freshness?: DataFreshness
}

export type KaoyanPolicyCategory =
  | '招生简章'
  | '复试录取办法'
  | '调剂办法'
  | '推免'
  | '其他'

export interface KaoyanPolicy {
  id: string
  schoolId: string
  year: number
  category: KaoyanPolicyCategory
  title: string
  summary: string
  source: KaoyanSource
  verifiedAt: string
  freshness?: DataFreshness
}

export interface KaoyanRetest {
  id: string
  schoolId: string
  year: number
  department?: string
  majorName?: string
  degreeType?: KaoyanDegreeType
  form?: string
  written?: string[]
  interview?: string[]
  referenceBooks?: string[]
  weights?: string[]
  note?: string
  source: KaoyanSource
  verifiedAt: string
  freshness?: DataFreshness
}

export interface KaoyanCoverage {
  schools: number
  schoolsWithScores: number
  schoolsWithPolicies: number
  schoolsWithRetests: number
  scoreCount: number
  policyCount: number
  retestCount: number
  lastVerifiedAt: string
}

export interface KaoyanSchoolStat {
  schoolId: string
  scores: number
  policies: number
  retests: number
  latestYear?: number
  freshness?: DataFreshness
}

export interface KaoyanCatalogResponse {
  schools: KaoyanSchool[]
  years: number[]
  coverage: KaoyanCoverage
  schoolStats: KaoyanSchoolStat[]
  catalogSource: KaoyanSource
  sourceNote: string
  currentCycleYear: number
  dataRelease: DataReleaseInfo
}

export interface KaoyanSchoolDetailResponse {
  school: KaoyanSchool
  scores: KaoyanScoreLine[]
  policies: KaoyanPolicy[]
  retests: KaoyanRetest[]
  coverageNote: string
  sources: KaoyanSource[]
  currentCycleYear: number
  schoolFreshness: DataFreshness
  dataRelease: DataReleaseInfo
}

export interface KaoyanNotice {
  id: string
  schoolId: string
  schoolName: string
  title: string
  url: string
  publishedAt?: string
  retrievedAt: string
}

export interface KaoyanNoticesResponse {
  school: KaoyanSchool
  sourceUrl: string
  notices: KaoyanNotice[]
  fetchedAt: string
  cached: boolean
  error?: string
}
