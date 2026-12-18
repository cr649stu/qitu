/**
 * 招生资料的“数据保鲜”契约。
 *
 * retrievedAt 只表示资料被收录的时间，不代表政策仍然有效。是否过季、是否
 * 需要复核由适用招生年度、来源发布日期和最近核验时间共同决定。
 */

export type DataFreshnessStatus = 'current' | 'review-due' | 'historical' | 'upcoming' | 'unknown'

export interface DataFreshness {
  status: DataFreshnessStatus
  label: string
  detail: string
  applicableYears: number[]
  currentCycleYear: number
  publishedAt?: string
  verifiedAt?: string
  reviewDueAt?: string
  contentHash?: string
}

export interface DataFreshnessInput {
  applicableYears?: number[]
  publishedAt?: string
  verifiedAt?: string
  reviewDueAt?: string
  contentHash?: string
}

export interface DataReleaseInfo {
  schemaVersion: number
  dataVersion: string
  generatedAt: string
  verifiedAt?: string
  origin: 'bundled' | 'user-pack'
  currentCycleYear: number
  fallbackReason?: string
}

/** 9 月进入下一招生年度；例如 2026 年 12 月对应 2027 届/2027 招生年度。 */
export function getAdmissionCycleYear(now = new Date()): number {
  return now.getMonth() >= 8 ? now.getFullYear() + 1 : now.getFullYear()
}

function validDate(value?: string): Date | null {
  if (!value) return null
  const date = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(date.getTime()) ? null : date
}

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function cycleDueDate(year: number): string {
  return `${year}-09-30`
}

function plusMonths(date: Date, months: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + months, date.getDate())
}

export function evaluateFreshness(
  input: DataFreshnessInput,
  now = new Date(),
): DataFreshness {
  const currentCycleYear = getAdmissionCycleYear(now)
  const applicableYears = [...new Set((input.applicableYears ?? []).filter(Number.isInteger))].sort(
    (a, b) => a - b,
  )
  const publishedAt = input.publishedAt?.slice(0, 10) || undefined
  const verified = validDate(input.verifiedAt)
  const verifiedAt = verified ? dateKey(verified) : undefined

  const dueCandidates: string[] = []
  if (input.reviewDueAt) {
    const explicitDue = validDate(input.reviewDueAt)
    if (explicitDue) dueCandidates.push(dateKey(explicitDue))
  }
  if (applicableYears.length > 0) dueCandidates.push(cycleDueDate(applicableYears[applicableYears.length - 1]))
  if (verified) dueCandidates.push(dateKey(plusMonths(verified, 12)))
  const reviewDueAt = dueCandidates.sort()[0]
  const due = validDate(reviewDueAt)

  let status: DataFreshnessStatus
  if (applicableYears.length === 0) {
    status = due && due.getTime() < now.getTime() ? 'review-due' : 'unknown'
  } else if (!applicableYears.includes(currentCycleYear)) {
    status =
      applicableYears[applicableYears.length - 1] < currentCycleYear ? 'historical' : 'upcoming'
  } else {
    status = due && due.getTime() < now.getTime() ? 'review-due' : 'current'
  }

  const yearsText = applicableYears.length ? `${applicableYears.join('、')} 届` : '适用年份未注明'
  const verifiedText = verifiedAt ? `最近核对 ${verifiedAt}` : '没有核验时间'
  const publishedText = publishedAt ? `原文发布 ${publishedAt}` : '原文发布日期未注明'
  const label =
    status === 'current'
      ? '本周期适用'
      : status === 'review-due'
        ? '待复核'
        : status === 'historical'
          ? '往期资料'
          : status === 'upcoming'
            ? '下一周期资料'
            : '适用年份未注明'
  const detail =
    status === 'current'
      ? `${yearsText}适用 · ${verifiedText} · ${publishedText}`
      : status === 'review-due'
        ? `已超过复核时间 ${reviewDueAt ?? ''}，请核对当年官方最新通知`
        : status === 'historical'
          ? `仅适用于 ${yearsText}，当前招生周期为 ${currentCycleYear} 届，请勿当作最新要求`
          : status === 'upcoming'
            ? `适用于 ${yearsText}，当前招生周期为 ${currentCycleYear} 届`
            : `${publishedText} · ${verifiedText}；无法确认是否适用于当前招生年度`

  return {
    status,
    label,
    detail,
    applicableYears,
    currentCycleYear,
    ...(publishedAt ? { publishedAt } : {}),
    ...(verifiedAt ? { verifiedAt } : {}),
    ...(reviewDueAt ? { reviewDueAt } : {}),
    ...(input.contentHash ? { contentHash: input.contentHash } : {}),
  }
}

export function isFreshnessStale(freshness: DataFreshness): boolean {
  return freshness.status === 'historical' || freshness.status === 'review-due'
}
