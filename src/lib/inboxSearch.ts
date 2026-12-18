import type { InboxCategory, InboxMessage } from '../../shared/types'

export const INBOX_CATEGORY_LABELS: Record<InboxCategory, string> = {
  school: '目标院校',
  assessment: '考核标准',
  academic: '教务课程',
  competition: '竞赛项目',
  award: '奖助评优',
  career: '就业公招',
  cet: '语言考试',
  qq: 'QQ 课程群',
  manual: '手动',
}

const CATEGORY_TERMS: Array<{ label: RegExp; category: InboxCategory }> = [
  { label: /目标院校|院校通知/, category: 'school' },
  { label: /考核标准|保研.*标准/, category: 'assessment' },
  { label: /教务|课程|选课|考试/, category: 'academic' },
  { label: /竞赛|项目|比赛|大赛/, category: 'competition' },
  { label: /奖助|奖学金|助学金|评优|评先/, category: 'award' },
  { label: /就业|招聘|校招|公招|考公|考编/, category: 'career' },
  { label: /四六级|CET|语言考试|外语/i, category: 'cet' },
  { label: /QQ|课程群/i, category: 'qq' },
]

/**
 * 收件箱关键词检索：先看标题，再看正文/来源/分类。
 * 中文查询通常没有空格，所以整句命中时权重最高；有空格时按词叠加。
 */
export function searchInboxMessages(
  messages: InboxMessage[],
  queries: string[],
  limit = 6,
): InboxMessage[] {
  const normalizedQueries = queries.map((query) => query.trim().toLowerCase()).filter(Boolean)
  if (normalizedQueries.length === 0) return []
  const requestedCategories = new Set(
    normalizedQueries.flatMap((query) =>
      CATEGORY_TERMS.filter((item) => item.label.test(query)).map((item) => item.category),
    ),
  )
  const scored: Array<{ message: InboxMessage; score: number }> = []
  for (const message of messages) {
    const title = message.title.toLowerCase()
    const body = message.body.toLowerCase()
    const source = `${message.sourceLabel ?? message.source} ${INBOX_CATEGORY_LABELS[message.category]}`.toLowerCase()
    let score = 0
    for (const query of normalizedQueries) {
      if (title.includes(query)) score += 8
      else if (body.includes(query) || source.includes(query)) score += 3
      const tokens = query.split(/\s+/).filter((token) => token.length >= 2)
      for (const token of tokens) {
        if (title.includes(token)) score += 4
        else if (body.includes(token)) score += 2
        else if (source.includes(token)) score += 1
      }
    }
    if (score === 0) continue
    if (requestedCategories.size > 0 && requestedCategories.has(message.category)) score += 3
    scored.push({ message, score })
  }
  return scored
    .sort(
      (a, b) =>
        b.score - a.score ||
        (b.message.publishedAt ?? b.message.receivedAt).localeCompare(
          a.message.publishedAt ?? a.message.receivedAt,
        ),
    )
    .slice(0, limit)
    .map((item) => item.message)
}
