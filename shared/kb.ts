import type { SourceKind } from './wut'
import type { DataFreshness, DataReleaseInfo } from './freshness'

/** 检索词长度上限；超过会超出 GET 查询串的合理长度。 */
export const KB_MAX_QUERY_LENGTH = 200

export type KbDocType =
  | 'policy'
  | 'scheme'
  | 'conditions'
  | 'retest'
  | 'list'
  | 'notice'

export interface KbDocMeta {
  docId: string
  module: '保研' | '考研'
  title: string
  collegeId: string | null
  collegeName: string
  schoolName: string
  majorId: string | null
  graduationYear: number
  docType: KbDocType
  kind: SourceKind
  url: string
  publishedAt: string
  retrievedAt: string
  verifiedAt: string
  contentHash: string
  revision: number
  archived: boolean
  note: string
  file: string
}

export interface KbChunk {
  id: string
  docId: string
  module: '保研' | '考研'
  docTitle: string
  collegeId: string | null
  majorId: string | null
  graduationYear: number
  docType: KbDocType
  kind: SourceKind
  url: string
  publishedAt: string
  retrievedAt: string
  verifiedAt: string
  archived: boolean
  sectionPath: string
  text: string
  schoolName: string
}

export interface KbIndex {
  version: number
  generatedAt: string
  docs: KbDocMeta[]
  chunks: KbChunk[]
  stats: {
    docs: number
    chunks: number
    years: number[]
    colleges: number
  }
}

export interface KbSearchHit extends KbChunk {
  score: number
  stale: boolean
  freshness: DataFreshness
}

export type KbEmptyReason =
  | 'YEAR_REQUIRED'
  | 'COLLEGE_NOT_FOUND'
  | 'NO_MATCH'
  | 'QUERY_REQUIRED'

export interface KbSearchResponse {
  hits: KbSearchHit[]
  reason?: KbEmptyReason
  total: number
  tookMs: number
  dataRelease?: DataReleaseInfo
}

export interface KbCoverageCollege {
  collegeId: string
  collegeName: string
  docs: number
  chunks: number
  years: number[]
}

export interface KbCoverageSchool {
  schoolName: string
  module: '保研' | '考研'
  docs: number
  chunks: number
  years: number[]
}

export interface KbCoverage {
  docs: number
  chunks: number
  years: number[]
  coveredColleges: number
  totalColleges: number
  colleges: KbCoverageCollege[]
  schools: KbCoverageSchool[]
  missingColleges: Array<{ collegeId: string; collegeName: string }>
  recommendationColleges: number
  missingRecommendationColleges: Array<{ collegeId: string; collegeName: string }>
  targetYears: number[]
  missingYears: number[]
  collegeGaps: Array<{ collegeId: string; collegeName: string; missingYears: number[] }>
  generatedAt: string
  dataRelease?: DataReleaseInfo
}

export interface KbDocResponse {
  doc: KbDocMeta
  chunks: KbChunk[]
  stale: boolean
  freshness: DataFreshness
  dataRelease?: DataReleaseInfo
}
