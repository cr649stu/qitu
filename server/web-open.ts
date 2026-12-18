import { lookup } from 'node:dns/promises'
import net from 'node:net'
import type { WebOpenResponse } from '../shared/web'

const FETCH_TIMEOUT_MS = 15_000
const MAX_HTML_BYTES = 2_500_000
const MAX_REDIRECTS = 3

function isPrivateHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  return (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  )
}

function isPrivateAddress(address: string): boolean {
  const host = address.toLowerCase().replace(/^\[|\]$/g, '')
  if (net.isIPv4(host)) {
    const [a, b] = host.split('.').map(Number)
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      a >= 224
    )
  }
  if (!net.isIPv6(host)) return false
  if (host === '::' || host === '::1') return true
  if (host.startsWith('::ffff:')) return isPrivateAddress(host.slice('::ffff:'.length))
  return /^(fc|fd|fe8|fe9|fea|feb)/.test(host)
}

export function normalizePublicWebUrl(rawUrl: string): string {
  const value = rawUrl.trim()
  if (value.length < 8 || value.length > 2000) throw new Error('网页链接长度不正确。')
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error('网页链接格式不正确。')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('只支持打开 http/https 的公开网页。')
  }
  if (isPrivateHostname(url.hostname)) {
    throw new Error('不支持打开本机或内网地址。')
  }
  return url.href
}

async function assertPublicDestination(rawUrl: string): Promise<string> {
  const href = normalizePublicWebUrl(rawUrl)
  const url = new URL(href)
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (net.isIP(host)) {
    if (isPrivateAddress(host)) throw new Error('不支持打开本机或内网地址。')
    return href
  }
  let addresses: Array<{ address: string }>
  try {
    addresses = await lookup(host, { all: true, verbatim: true })
  } catch {
    throw new Error('无法解析网页域名，请检查链接或网络。')
  }
  if (addresses.length === 0 || addresses.some((item) => isPrivateAddress(item.address))) {
    throw new Error('不支持打开本机或内网地址。')
  }
  return href
}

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

export function extractReadableWebPage(html: string): { title: string; text: string } {
  const titleMatch =
    html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i) ?? html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)
  const title = titleMatch
    ? decodeEntities(titleMatch[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim().slice(0, 180)
    : ''
  const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)
  const readable = (mainMatch?.[1] ?? html)
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|canvas|template)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article|br)\s*>/gi, '\n')
    .replace(/<(br|hr)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
  const text = decodeEntities(readable)
    .replace(/\r/g, '')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return { title, text: text.slice(0, 20_000) }
}

export async function openWebPage(rawUrl: string): Promise<WebOpenResponse> {
  let url = await assertPublicDestination(rawUrl)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    let response: Response | null = null
    for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount += 1) {
      response = await fetch(url, {
        signal: controller.signal,
        redirect: 'manual',
        headers: {
          'User-Agent': 'Qitu-Desktop/0.2 (+local study agent; public page reader)',
          Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.3',
          'Accept-Language': 'zh-CN,zh;q=0.9',
        },
      })
      if (![301, 302, 303, 307, 308].includes(response.status)) break
      const location = response.headers.get('location')
      if (!location) throw new Error('网页返回了没有目标地址的重定向。')
      if (redirectCount === MAX_REDIRECTS) throw new Error('网页重定向次数过多。')
      url = await assertPublicDestination(new URL(location, url).href)
    }
    if (!response) throw new Error('读取网页失败。')
    if (!response.ok) throw new Error(`网页返回 HTTP ${response.status}。`)
    const contentType = (response.headers.get('content-type') ?? '').toLowerCase()
    if (contentType && !/text\/html|application\/xhtml|text\/plain/.test(contentType)) {
      throw new Error('暂只支持读取 HTML/文本网页，不支持 PDF 或附件。')
    }
    const buffer = await response.arrayBuffer()
    if (buffer.byteLength > MAX_HTML_BYTES) throw new Error('网页内容过大，超过 2.5MB。')
    const charset = contentType.match(/charset=([^;]+)/)?.[1]?.trim()
    let html = ''
    try {
      html = charset ? new TextDecoder(charset).decode(buffer) : new TextDecoder('utf-8').decode(buffer)
    } catch {
      html = new TextDecoder('utf-8').decode(buffer)
    }
    const { title, text } = extractReadableWebPage(html)
    if (text.length < 20) throw new Error('网页正文为空或需要 JavaScript 渲染，暂时无法读取。')
    return {
      url: rawUrl.trim(),
      finalUrl: url,
      title: title || new URL(url).hostname,
      text,
      fetchedAt: new Date().toISOString(),
    }
  } catch (caught) {
    const message = (caught as Error).message || '读取网页失败。'
    if (/abort|timeout/i.test(message)) throw new Error('读取网页超时（15 秒）。')
    throw caught
  } finally {
    clearTimeout(timer)
  }
}
