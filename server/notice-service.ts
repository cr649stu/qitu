import { createHash } from 'node:crypto'
import type { KaoyanNotice, KaoyanNoticesResponse, KaoyanSchool } from '../shared/kaoyan'
import { getDataModule } from './data-pack'

const CACHE_TTL_MS = 30 * 60 * 1000
const FETCH_TIMEOUT_MS = 12_000
const MAX_HTML_LENGTH = 2_000_000
const MAX_NOTICES = 8

const NOTICE_KEYWORDS = [
  '推免',
  '推荐免试',
  '复试',
  '调剂',
  '录取',
  '简章',
  '通知',
  '公告',
  '报名',
  '考试',
  '夏令营',
  '硕士研究生招生',
  '博士研究生招生',
  '专业目录',
  '一览表',
  '复试线',
  '分数线',
  '章程',
  '办法',
  '说明',
  '须知',
]

interface CacheEntry {
  expiresAt: number
  result: KaoyanNoticesResponse
}

const cache = new Map<string, CacheEntry>()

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

function stripTags(value: string): string {
  return decodeEntities(value.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
}

function extractPublishedAt(text: string): string | undefined {
  const match = text.match(/(20\d{2})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})/)
  if (!match) return undefined
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return undefined
  return `${match[1]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function parseNotices(
  html: string,
  school: KaoyanSchool,
  sourceUrl: string,
  retrievedAt: string,
): KaoyanNotice[] {
  const base = new URL(sourceUrl)
  const anchorPattern = /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
  const notices: KaoyanNotice[] = []
  const seen = new Set<string>()
  let match: RegExpExecArray | null
  while ((match = anchorPattern.exec(html)) !== null) {
    const href = decodeEntities(match[1]).trim()
    const title = stripTags(match[2])
    if (!href || href.startsWith('#') || /^(javascript|mailto|tel):/i.test(href)) continue
    if (title.length < 8 || title.length > 140) continue
    if (/admission/i.test(title)) continue
    if (!NOTICE_KEYWORDS.some((keyword) => title.includes(keyword))) continue
    let url: URL
    try {
      url = new URL(href, base)
    } catch {
      continue
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') continue
    if (url.hostname !== base.hostname) continue
    url.hash = ''
    if (seen.has(url.href)) continue
    seen.add(url.href)
    const publishedAt = extractPublishedAt(`${title} ${url.pathname}`)
    notices.push({
      id: `notice-${school.id}-${createHash('sha1').update(url.href).digest('hex').slice(0, 12)}`,
      schoolId: school.id,
      schoolName: school.name,
      title,
      url: url.href,
      ...(publishedAt ? { publishedAt } : {}),
      retrievedAt,
    })
    if (notices.length >= MAX_NOTICES) break
  }
  return notices
}

async function fetchHtml(url: string): Promise<string> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'QiTu/0.2 (local desktop study planner; official-site notice check)',
        Accept: 'text/html,application/xhtml+xml',
      },
    })
    if (!response.ok) throw new Error(`官网返回 HTTP ${response.status}`)
    const contentType = response.headers.get('content-type') ?? ''
    if (contentType && !/html|xml|text/i.test(contentType)) {
      throw new Error(`官网返回了非网页内容：${contentType.split(';')[0]}`)
    }
    const buffer = Buffer.from(await response.arrayBuffer())
    const charset = /charset=([^;]+)/i.exec(contentType)?.[1]?.trim().toLowerCase() ?? ''
    if (/^(gbk|gb2312|gb18030)$/.test(charset)) {
      try {
        return new TextDecoder('gbk').decode(buffer)
      } catch {
        // 某些运行环境没有 GBK 解码器，回退到 UTF-8。
      }
    }
    return buffer.toString('utf8')
  } finally {
    clearTimeout(timer)
  }
}

export function findKaoyanSchool(schoolId: string): KaoyanSchool | null {
  const data = getDataModule<{ kaoyanSchools: KaoyanSchool[] }>('kaoyan-schools')
  return data.kaoyanSchools.find((school) => school.id === schoolId) ?? null
}

export async function fetchKaoyanNotices(
  schoolId: string,
  options: { force?: boolean } = {},
): Promise<KaoyanNoticesResponse | null> {
  const school = findKaoyanSchool(schoolId)
  if (!school) return null
  const cached = cache.get(schoolId)
  if (!options.force && cached && cached.expiresAt > Date.now()) {
    return { ...cached.result, cached: true }
  }
  if (!school.graduateUrl) {
    return {
      school,
      sourceUrl: '',
      notices: [],
      fetchedAt: new Date().toISOString(),
      cached: false,
      error: '本地目录没有该校研究生招生官网地址。',
    }
  }
  let sourceUrl: URL
  try {
    sourceUrl = new URL(school.graduateUrl)
  } catch {
    return {
      school,
      sourceUrl: '',
      notices: [],
      fetchedAt: new Date().toISOString(),
      cached: false,
      error: '本地目录中的官网地址格式不正确。',
    }
  }
  if (sourceUrl.protocol !== 'https:' && sourceUrl.protocol !== 'http:') {
    return {
      school,
      sourceUrl: '',
      notices: [],
      fetchedAt: new Date().toISOString(),
      cached: false,
      error: '官网地址不是网页地址。',
    }
  }
  const fetchedAt = new Date().toISOString()
  try {
    const html = (await fetchHtml(sourceUrl.href)).slice(0, MAX_HTML_LENGTH)
    const notices = parseNotices(html, school, sourceUrl.href, fetchedAt)
    const result: KaoyanNoticesResponse = {
      school,
      sourceUrl: sourceUrl.href,
      notices,
      fetchedAt,
      cached: false,
      ...(notices.length === 0
        ? { error: '官网首页没有解析到招生类通知；可能页面由 JavaScript 动态渲染或已改版。' }
        : {}),
    }
    cache.set(schoolId, { expiresAt: Date.now() + CACHE_TTL_MS, result })
    return result
  } catch (caught) {
    const message = (caught as Error).message || '官网抓取失败。'
    return {
      school,
      sourceUrl: sourceUrl.href,
      notices: [],
      fetchedAt,
      cached: false,
      error: /abort/i.test(message) ? '官网请求超时（12 秒）。' : message,
    }
  }
}
