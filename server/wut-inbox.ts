import type { InboxCategory, InboxSource } from '../shared/types'

export type WutInboxCategory = Extract<InboxCategory, 'academic' | 'competition' | 'award' | 'cet'>
export type WutInboxSource = Extract<InboxSource, 'wut-jwc' | 'wut-student-affairs' | 'wut-innovation'>

export interface WutInboxNotice {
  title: string
  url: string
  publishedAt?: string
  category: WutInboxCategory
  source: WutInboxSource
  sourceLabel: string
}

interface NoticeSourceConfig {
  source: WutInboxSource
  sourceLabel: string
  errorLabel: string
  baseUrl: string
  pages: number
}

const NOTICE_SOURCES: NoticeSourceConfig[] = [
  {
    source: 'wut-jwc',
    sourceLabel: '武汉理工大学本科生院 · 通知公告',
    errorLabel: '本科生院通知',
    baseUrl: 'http://jwc.whut.edu.cn/tzgg/',
    pages: 4,
  },
  {
    source: 'wut-student-affairs',
    sourceLabel: '武汉理工大学学生工作部 · 通知公告',
    errorLabel: '学工部通知',
    baseUrl: 'http://stuplaza.whut.edu.cn/tzgg/',
    pages: 5,
  },
  {
    source: 'wut-innovation',
    sourceLabel: '武汉理工大学创业学院 · 通知公告',
    errorLabel: '创业学院通知',
    baseUrl: 'http://sen.whut.edu.cn/tzgg/',
    pages: 3,
  },
]

const FETCH_TIMEOUT_MS = 15_000
const CACHE_TTL_MS = 30 * 60 * 1000
const MAX_AGE_DAYS = 365
const MAX_PER_CATEGORY = 5

const NOISE =
  /采购|招标|询价|成交|中标|竞价|磋商|单一来源|服务项目|修缮|改造工程|维修工程|教职工|教师教学|教师体验|辅导员|班主任|巡察|干部|培训|听课|评价服务|培养质量评价|合唱团|教学成果奖/
const RESULT_ONLY =
  /获奖结果|获奖名单|评选结果|评审结果|初评名单|结果公示|拟获评|拟推荐|名单公示|考核结果|认定结果|复试成绩|复试名单|录取名单|资格审核结果/
const COMPETITION =
  /竞赛|大赛|选拔赛|挑战杯|创新创业|创新大赛|创业大赛|互联网[+＋]|创新杯|科技文化节|创新训练|创业训练|创业计划|大创|节能减排|程序设计|机器人.*大赛|交通科技大赛|能源经济|商业精英|光电设计|外语能力大赛|数学建模|职业规划大赛|项目立项|立项选题|创新创业系列/
const LANGUAGE =
  /四六级|CET|大学英语|雅思|托福|外语考试|语言考试|出国语言考试|英语成绩|英语考试/
const AWARD =
  /奖学金|助学金|奖助|评优|评先|优秀学生|优秀毕业生|优秀毕业研究生|先进班集体|标兵|困难认定|家庭经济困难|勤工助学|无息借款|资助/
const ACADEMIC =
  /选课|开课|停课|调课|补课|补考|缓考|重修|考试安排|考试时间|成绩|学籍|注册|转专业|辅修|微专业|学分|学业预警|毕业论文|毕业设计|推免|推荐免试|研究生招生|暑期学校|国际交流|交流项目|交换|教学计划|培养方案|期末考试|开学|新生|网络课堂|自习教室|暑期卓越学堂|课程项目|入学考试|考纲|复试名单|复试成绩/

let cache: { expiresAt: number; notices: WutInboxNotice[]; errors: string[] } | null = null

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number.parseInt(dec, 10)))
}

function stripHtml(value: string): string {
  return decodeEntities(value.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
}

function dateFromUrl(url: URL): string | undefined {
  const match = url.pathname.match(/\/t(20\d{2})(\d{2})(\d{2})_/)
  if (!match) return undefined
  return `${match[1]}-${match[2]}-${match[3]}`
}

function normalizedDate(year: string | number, month: string | number, day: string | number): string | undefined {
  const y = Number(year)
  const m = Number(month)
  const d = Number(day)
  if (!Number.isInteger(y) || y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return undefined
  const date = new Date(y, m - 1, d)
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return undefined
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function publishedAtForNotice(
  rawText: string,
  adjacentSpan: string | undefined,
  url: URL,
): { title: string; publishedAt?: string } {
  const title = rawText.replace(/^\d{1,2}-\d{1,2}\s*/, '').replace(/\s+/g, ' ').trim()
  const prefix = rawText.match(/^(\d{1,2})-(\d{1,2})\s+/)
  if (prefix) {
    const year = url.pathname.match(/\/(20\d{2})\d{2}\//)?.[1]
    const date = year ? normalizedDate(year, prefix[1], prefix[2]) : undefined
    if (date) return { title, publishedAt: date }
  }
  const adjacent = adjacentSpan ? stripHtml(adjacentSpan) : ''
  const adjacentDate = adjacent.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (adjacentDate) {
    const date = normalizedDate(adjacentDate[1], adjacentDate[2], adjacentDate[3])
    if (date) return { title, publishedAt: date }
  }
  return { title, ...(dateFromUrl(url) ? { publishedAt: dateFromUrl(url) } : {}) }
}

export function classifyWutNotice(title: string): WutInboxCategory | null {
  if (NOISE.test(title) || RESULT_ONLY.test(title)) return null
  if (COMPETITION.test(title)) return 'competition'
  if (LANGUAGE.test(title)) return 'cet'
  if (AWARD.test(title)) return 'award'
  if (ACADEMIC.test(title)) return 'academic'
  return null
}

export function parseWutNoticeList(
  html: string,
  pageUrl: string,
  source: WutInboxSource,
  sourceLabel: string,
): WutInboxNotice[] {
  const notices: WutInboxNotice[] = []
  const anchorPattern = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>(?:\s*<span[^>]*>([\s\S]*?)<\/span>)?/gi
  let match: RegExpExecArray | null
  while ((match = anchorPattern.exec(html)) !== null) {
    let url: URL
    try {
      url = new URL(decodeEntities(match[1].trim()), pageUrl)
    } catch {
      continue
    }
    if (!/^https?:$/.test(url.protocol)) continue
    if (!/\/t20\d{6}_\d+\.shtml$/.test(url.pathname)) continue
    const rawText = stripHtml(match[2])
    const parsed = publishedAtForNotice(rawText, match[3], url)
    const title = parsed.title.slice(0, 220)
    if (title.length < 6 || title === '查看更多') continue
    const category = classifyWutNotice(title)
    if (!category) continue
    notices.push({
      title,
      url: url.href,
      ...(parsed.publishedAt ? { publishedAt: parsed.publishedAt } : {}),
      category,
      source,
      sourceLabel,
    })
  }
  return notices
}

async function fetchPage(url: string): Promise<string> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Qitu/0.2 (local study inbox; official WUT notice check)',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'zh-CN,zh;q=0.9',
      },
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return await response.text()
  } finally {
    clearTimeout(timer)
  }
}

export async function fetchWutInboxNotices(
  now = new Date(),
): Promise<{ notices: WutInboxNotice[]; errors: string[] }> {
  if (cache && cache.expiresAt > Date.now()) {
    return { notices: cache.notices, errors: cache.errors }
  }
  const errors: string[] = []
  const all: WutInboxNotice[] = []
  await Promise.all(
    NOTICE_SOURCES.flatMap((config) =>
      Array.from({ length: config.pages }, (_, pageIndex) => {
        const pageUrl = `${config.baseUrl}${pageIndex === 0 ? 'index' : `index_${pageIndex}`}.shtml`
        return (async () => {
          try {
            const html = await fetchPage(pageUrl)
            all.push(...parseWutNoticeList(html, pageUrl, config.source, config.sourceLabel))
          } catch (caught) {
            const message = (caught as Error).message || '读取失败'
            errors.push(`${config.errorLabel}第 ${pageIndex + 1} 页：${/abort|timeout/i.test(message) ? '请求超时' : message}`)
          }
        })()
      }),
    ),
  )

  const cutoff = new Date(now)
  cutoff.setDate(cutoff.getDate() - MAX_AGE_DAYS)
  const cutoffKey = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(cutoff.getDate()).padStart(2, '0')}`
  const deduped = new Map<string, WutInboxNotice>()
  for (const notice of all) {
    if (notice.publishedAt && notice.publishedAt < cutoffKey) continue
    if (!deduped.has(notice.url)) deduped.set(notice.url, notice)
  }

  const sorted = [...deduped.values()].sort(
    (a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '') || a.title.localeCompare(b.title, 'zh-CN'),
  )
  const counts = new Map<WutInboxCategory, number>()
  const notices: WutInboxNotice[] = []
  for (const notice of sorted) {
    const count = counts.get(notice.category) ?? 0
    if (count >= MAX_PER_CATEGORY) continue
    counts.set(notice.category, count + 1)
    notices.push(notice)
  }

  cache = {
    expiresAt: Date.now() + (errors.length > 0 ? 5 * 60 * 1000 : CACHE_TTL_MS),
    notices,
    errors,
  }
  return { notices, errors }
}
