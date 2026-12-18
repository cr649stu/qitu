import { createHash } from 'node:crypto'
import type { AuthUser } from '../shared/wut'
import type { InboxMessage, InboxRefreshResponse } from '../shared/types'
import { getKbCoverage, searchKb } from './kb'
import { getDataModule } from './data-pack'
import type { KaoyanSchool } from '../shared/kaoyan'
import { fetchKaoyanNotices } from './notice-service'
import { deadlineFields } from './deadline'
import { fetchWutInboxNotices } from './wut-inbox'

const CET_NOTICE_URL = 'https://cet.neea.edu.cn/html1/category/16093/1124-1.htm'
const FETCH_TIMEOUT_MS = 15_000
const MAX_TARGET_SCHOOLS = 2
const MAX_TARGET_NOTICES = 3
const MAX_CET_NOTICES = 5
const SCHOOL_RELEVANT =
  /推免|推荐免试|复试|调剂|录取|招生|专业目录|招生简章|分数线|考试大纲|参考书目|夏令营|考核|工作方案|实施办法|初试|硕士|博士/
const SCHOOL_NOISE =
  /创新创业|项目申报|奖学金|实习|留学|招聘|人事|本科教学|竞赛|活动|会议|培训|评审|申报/

export interface CetNotice {
  title: string
  url: string
  publishedAt?: string
}

export function parseCetNoticesHtml(html: string): CetNotice[] {
  const listMatch = html.match(/<ul[^>]*id=['"]first_data['"][^>]*>[\s\S]*?<\/ul>/i)
  const items = listMatch
    ? [...listMatch[0].matchAll(/<li[^>]*>[\s\S]*?<\/li>/gi)].map((match) => match[0])
    : []
  const notices: CetNotice[] = []
  const seen = new Set<string>()
  for (const item of items) {
    if (notices.length >= MAX_CET_NOTICES) break
    const hrefMatch = item.match(/\bhref=['"]([^'"]+)['"]/i)
    const titleAttr = item.match(/\btitle=(?:"([^"]*)"|'([^']*)')/i)
    const dateMatch = item.match(/id=['"]ReportIDIssueTime['"][^>]*>([\s\S]*?)<\/span>/i)
    if (!hrefMatch) continue
    const title = stripHtml(titleAttr?.[1] ?? titleAttr?.[2] ?? '')
    if (!title || title.length < 4) continue
    let url: URL
    try {
      url = new URL(hrefMatch[1], CET_NOTICE_URL)
    } catch {
      continue
    }
    if (!/^https?:$/.test(url.protocol) || seen.has(url.href)) continue
    seen.add(url.href)
    notices.push({
      title: title.slice(0, 180),
      url: url.href,
      publishedAt: dateMatch ? stripHtml(dateMatch[1]).slice(0, 40) || undefined : undefined,
    })
  }
  return notices
}

let cetCache: { expiresAt: number; notices: CetNotice[]; error?: string } | null = null

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&ensp;/gi, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number.parseInt(dec, 10)))
}

function stripHtml(value: string): string {
  return decodeEntities(value)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function noticeId(prefix: string, value: string): string {
  return `${prefix}-${createHash('sha1').update(value).digest('hex').slice(0, 14)}`
}

async function fetchCetNotices(): Promise<{ notices: CetNotice[]; error?: string }> {
  if (cetCache && cetCache.expiresAt > Date.now()) {
    return { notices: cetCache.notices, error: cetCache.error }
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const response = await fetch(CET_NOTICE_URL, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Qitu/0.2 (local study inbox; official CET notice check)',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'zh-CN,zh;q=0.9',
      },
    })
    if (!response.ok) throw new Error(`CET 官网返回 HTTP ${response.status}。`)
    const html = await response.text()
    const notices = parseCetNoticesHtml(html)
    if (notices.length === 0) {
      const error = 'CET 官网页面没有解析到考试动态；可能页面已改版。'
      cetCache = { expiresAt: Date.now() + 10 * 60 * 1000, notices: [], error }
      return { notices: [], error }
    }
    cetCache = { expiresAt: Date.now() + 30 * 60 * 1000, notices }
    return { notices }
  } catch (caught) {
    const message = (caught as Error).message || '读取 CET 官网失败。'
    const error = /abort|timeout/i.test(message) ? 'CET 官网请求超时（15 秒）。' : message
    cetCache = { expiresAt: Date.now() + 60 * 1000, notices: [], error }
    return { notices: [], error }
  } finally {
    clearTimeout(timer)
  }
}

function targetSchoolNames(user: AuthUser): string[] {
  const profile = user.profile
  if (!profile || profile.primaryTrack === 'jiuye') return []
  const list = (profile.ledger?.targetSchoolsList ?? [])
    .map((item) => item.schoolName?.trim() ?? '')
    .filter(Boolean)
  if (list.length > 0) return list.slice(0, MAX_TARGET_SCHOOLS)
  return (profile.ledger?.targetSchools ?? '')
    .split(/[、,，;；\s]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, MAX_TARGET_SCHOOLS)
}

async function targetSchoolMessages(user: AuthUser, now: string): Promise<{ messages: InboxMessage[]; errors: string[] }> {
  const messages: InboxMessage[] = []
  const errors: string[] = []
  const { kaoyanSchools } = getDataModule<{ kaoyanSchools: KaoyanSchool[] }>('kaoyan-schools')
  for (const name of targetSchoolNames(user)) {
    const school =
      kaoyanSchools.find((item) => item.name === name) ??
      kaoyanSchools.find((item) => item.name.includes(name) || name.includes(item.name))
    if (!school) {
      errors.push(`目标院校「${name}」不在本地院校目录，未抓取官网通知。`)
      continue
    }
    try {
      const response = await fetchKaoyanNotices(school.id)
      if (!response) {
        errors.push(`${name}：没有官网地址可用于抓取通知。`)
        continue
      }
      if (response.error && response.notices.length === 0) {
        errors.push(`${name}：${response.error}`)
        continue
      }
      for (const notice of response.notices.filter((item) => {
        return SCHOOL_RELEVANT.test(item.title) && !SCHOOL_NOISE.test(item.title)
      }).slice(0, MAX_TARGET_NOTICES)) {
        const deadline = deadlineFields(
          `${notice.title}。来自${school.name}研究生招生官网首页的最新通知。`,
          new Date(now),
        ).deadline
        messages.push({
          id: `inbox-notice-${notice.id}`,
          title: `${school.name}：${notice.title}`.slice(0, 220),
          body: `来自${school.name}研究生招生官网首页的最新通知。${
            notice.publishedAt ? `页面日期：${notice.publishedAt}。` : '页面未提供明确日期。'
          }请打开原文核对；收件箱不替官方解释政策。`,
          category: 'school',
          source: 'target-school',
          sourceLabel: `${school.name}研究生招生官网`,
          url: notice.url,
          publishedAt: notice.publishedAt,
          ...(deadline ? { deadline, deadlineSource: 'auto' as const } : {}),
          receivedAt: now,
          read: false,
        })
      }
    } catch (caught) {
      errors.push(`${name}：${(caught as Error).message || '官网通知抓取失败。'}`)
    }
  }
  return { messages, errors }
}

function wutAssessmentMessages(user: AuthUser, now: string): InboxMessage[] {
  const profile = user.profile
  if (!profile || profile.primaryTrack !== 'baoyan' || !profile.collegeId) return []
  const targetYear = profile.graduationYear
  const years = getKbCoverage()
    .years.filter((year) => year <= targetYear)
    .sort((a, b) => b - a)
    .slice(0, 2)
  for (const year of years) {
    const result = searchKb({
      q: `${user.collegeName ?? ''} 推免 工作方案 考核标准`,
      graduationYear: year,
      collegeId: profile.collegeId,
      topK: 6,
    })
    if (result.hits.length === 0) continue
    const seen = new Set<string>()
    const messages: InboxMessage[] = []
    for (const hit of result.hits) {
      if (seen.has(hit.docId)) continue
      seen.add(hit.docId)
      messages.push({
        id: noticeId('inbox-kb', `${hit.docId}-${hit.id}`),
        title: `${user.collegeName || '本校'}推免考核参考：${hit.docTitle}`.slice(0, 220),
        body: `${year === targetYear ? '目标届别资料' : '往年参考，不是目标届官方要求'}。${hit.text
          .replace(/\s+/g, ' ')
          .slice(0, 360)}`,
        category: 'assessment',
        source: 'wut-kb',
        sourceLabel: '武汉理工大学本地知识库',
        url: hit.url,
        ...deadlineFields(hit.text, new Date(now)),
        receivedAt: now,
        read: false,
      })
      if (messages.length >= 2) break
    }
    if (messages.length > 0) return messages
  }
  return []
}

export async function refreshInbox(user: AuthUser): Promise<InboxRefreshResponse> {
  const now = new Date().toISOString()
  const errors: string[] = []
  const nowDate = new Date(now)
  const [target, cet, wut] = await Promise.all([
    targetSchoolMessages(user, now),
    fetchCetNotices(),
    fetchWutInboxNotices(nowDate),
  ])
  errors.push(...target.errors)
  if (cet.error) errors.push(`四六级通知：${cet.error}`)
  errors.push(...wut.errors)

  const messages: InboxMessage[] = [
    ...target.messages,
    ...wutAssessmentMessages(user, now),
    ...wut.notices.map((notice) => ({
      id: noticeId('inbox-wut', notice.url),
      title: notice.title,
      body: `来自${notice.sourceLabel}。请打开原文核对；收件箱不替官方解释政策。`,
      category: notice.category,
      source: notice.source,
      sourceLabel: notice.sourceLabel,
      url: notice.url,
      ...(notice.publishedAt ? { publishedAt: notice.publishedAt } : {}),
      ...deadlineFields(notice.title, nowDate),
      receivedAt: now,
      read: false,
    })),
    ...cet.notices.map((notice) => ({
      id: noticeId('inbox-cet', notice.url),
      title: notice.title,
      body: '来自中国教育考试网 CET 考试动态。请打开原文核对报名、考试和成绩安排。',
      category: 'cet' as const,
      source: 'cet-official' as const,
      sourceLabel: '中国教育考试网 · CET 考试动态',
      url: notice.url,
      publishedAt: notice.publishedAt,
      receivedAt: now,
      read: false,
    })),
  ]
  messages.sort((a, b) => (b.publishedAt ?? b.receivedAt).localeCompare(a.publishedAt ?? a.receivedAt))
  return { messages, errors, fetchedAt: now }
}
