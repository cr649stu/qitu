import type { WebSearchHit, WebSearchResponse } from '../shared/web'

const CACHE_TTL_MS = 10 * 60 * 1000
const FETCH_TIMEOUT_MS = 12_000
const MAX_RESULTS = 8

interface CacheEntry {
  expiresAt: number
  result: WebSearchResponse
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

function isOfficialHost(url: URL): boolean {
  const host = url.hostname.toLowerCase()
  return /(\.edu\.cn|\.gov\.cn|\.edu|\.gov)$/.test(host) || host.endsWith('.whut.edu.cn')
}

async function fetchSearchHtml(query: string): Promise<string> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const response = await fetch(`https://www.so.com/s?q=${encodeURIComponent(query)}`, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept-Language': 'zh-CN,zh;q=0.9',
        Accept: 'text/html,application/xhtml+xml',
      },
    })
    if (!response.ok) throw new Error(`网页搜索返回 HTTP ${response.status}`)
    return (await response.text()).slice(0, 2_500_000)
  } finally {
    clearTimeout(timer)
  }
}

export function parseHits(html: string): WebSearchHit[] {
  const blocks = html.match(/<li class="res-list" data-result-type="normal"[\s\S]*?<\/li>/g) ?? []
  const hits: WebSearchHit[] = []
  const seen = new Set<string>()
  for (const block of blocks) {
    const titleMatch = block.match(
      /<h3[^>]*class="res-title[^"]*"[^>]*>[\s\S]*?<a[^>]*data-mdurl="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<\/h3>/,
    )
    if (!titleMatch) continue
    const title = stripTags(titleMatch[2])
    if (!title || title.length < 3) continue
    let url: URL
    try {
      url = new URL(decodeEntities(titleMatch[1]))
    } catch {
      continue
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') continue
    if (seen.has(url.href)) continue
    seen.add(url.href)
    const snippetMatch = block.match(/<p class="res-desc"[^>]*>([\s\S]*?)<\/p>/)
    const snippet = stripTags(snippetMatch?.[1] ?? '').slice(0, 500)
    hits.push({
      title: title.slice(0, 160),
      url: url.href,
      snippet,
      official: isOfficialHost(url),
    })
  }
  return hits
    .sort((a, b) => Number(b.official) - Number(a.official))
    .slice(0, MAX_RESULTS)
}

export async function searchWeb(query: string): Promise<WebSearchResponse> {
  const normalized = query.trim().slice(0, 160)
  const fetchedAt = new Date().toISOString()
  const cached = cache.get(normalized)
  if (cached && cached.expiresAt > Date.now()) return cached.result
  try {
    const html = await fetchSearchHtml(normalized)
    const hits = parseHits(html)
    const result: WebSearchResponse = {
      query: normalized,
      hits,
      fetchedAt,
      ...(hits.length === 0 ? { error: '网页搜索没有解析到结果；可能是搜索页改版或网络受限。' } : {}),
    }
    cache.set(normalized, { expiresAt: Date.now() + CACHE_TTL_MS, result })
    return result
  } catch (caught) {
    const message = (caught as Error).message || '网页搜索失败。'
    const timeout = /abort|timeout/i.test(message)
    const result: WebSearchResponse = {
      query: normalized,
      hits: [],
      fetchedAt,
      error: timeout ? '网页搜索请求超时（12 秒）。' : message.slice(0, 300),
    }
    // 失败结果只短暂缓存，避免频繁重试打满请求。
    cache.set(normalized, { expiresAt: Date.now() + 60_000, result })
    return result
  }
}
