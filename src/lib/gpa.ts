import type { LedgerCourse } from '../../shared/wut'

export interface CourseGpaResult {
  value: string
  method: 'weighted' | 'average'
  counted: number
  missingCredit: number
}

/**
 * 总绩点：优先按学分加权；没有任何学分时退化为简单平均。
 * 缺少学分但填写了绩点的课程不会伪造权重，会在 missingCredit 中提示。
 */
export function calculateCourseGpa(courses: LedgerCourse[] | undefined): CourseGpaResult | null {
  const rows = (courses ?? [])
    .map((course) => ({
      gpa: Number.parseFloat(course.gpa ?? ''),
      credit: Number.parseFloat(course.credit ?? ''),
    }))
    .filter((row) => Number.isFinite(row.gpa))
  if (rows.length === 0) return null

  const weighted = rows.filter((row) => Number.isFinite(row.credit) && row.credit > 0)
  if (weighted.length > 0) {
    const totalCredits = weighted.reduce((sum, row) => sum + row.credit, 0)
    const totalPoints = weighted.reduce((sum, row) => sum + row.credit * row.gpa, 0)
    return {
      value: (totalPoints / totalCredits).toFixed(2),
      method: 'weighted',
      counted: weighted.length,
      missingCredit: rows.length - weighted.length,
    }
  }

  const average = rows.reduce((sum, row) => sum + row.gpa, 0) / rows.length
  return {
    value: average.toFixed(2),
    method: 'average',
    counted: rows.length,
    missingCredit: 0,
  }
}
