import type { InboxMessage } from '../shared/types'

export function extractDeadline(text: string, now: Date): string | undefined {
  const datePattern = /(20\d{2})[年\-/.](\d{1,2})[月\-/.](\d{1,2})日?/g
  const contextKeywords = /截止|报名|提交|打印|准考证|考试|笔试|面试|确认|缴费|审核|开始|申请/
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`
  const candidates: string[] = []
  for (const match of text.matchAll(datePattern)) {
    const year = Number(match[1])
    const month = Number(match[2])
    const day = Number(match[3])
    const date = new Date(year, month - 1, day)
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) continue
    const context = text.slice(
      Math.max(0, (match.index ?? 0) - 30),
      (match.index ?? 0) + match[0].length + 30,
    )
    if (!contextKeywords.test(context)) continue
    const key = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    if (key >= todayKey) candidates.push(key)
  }
  return candidates.sort()[0]
}

export function deadlineFields(
  text: string,
  now: Date,
): Pick<InboxMessage, 'deadline' | 'deadlineSource'> {
  const deadline = extractDeadline(text, now)
  return deadline ? { deadline, deadlineSource: 'auto' } : {}
}
