import { lookup } from 'node:dns/promises'
import net from 'node:net'

const FETCH_TIMEOUT_MS = 15_000
const MAX_ICS_LENGTH = 2_000_000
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

async function assertPublicDestination(rawUrl: string): Promise<string> {
  const href = unpackIcsUrl(rawUrl)
  const url = new URL(href)
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (net.isIP(host)) {
    if (isPrivateAddress(host)) throw new Error('不支持从本机或内网地址导入 ICS。')
    return href
  }
  let addresses: Array<{ address: string }>
  try {
    addresses = await lookup(host, { all: true, verbatim: true })
  } catch {
    throw new Error('无法解析 ICS 链接的域名，请检查链接或网络。')
  }
  if (addresses.length === 0 || addresses.some((item) => isPrivateAddress(item.address))) {
    throw new Error('不支持从本机或内网地址导入 ICS。')
  }
  return href
}

export function unpackIcsUrl(rawUrl: string): string {
  const value = rawUrl.trim()
  if (value.length < 8 || value.length > 2000) throw new Error('ICS 链接长度不正确。')
  let url: URL
  try {
    url = new URL(value.replace(/^webcal:\/\//i, 'https://'))
  } catch {
    throw new Error('ICS 链接格式不正确。')
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('只支持 http/https 的 ICS 订阅链接。')
  }
  if (isPrivateHostname(url.hostname)) {
    throw new Error('不支持从本机或内网地址导入 ICS。')
  }
  return url.href
}

export async function fetchIcsFromUrl(rawUrl: string): Promise<string> {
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
          'User-Agent': 'Qitu-Desktop/0.2 (+ICS timetable import)',
          Accept: 'text/calendar, application/ics, text/plain;q=0.9, */*;q=0.5',
        },
      })
      if (![301, 302, 303, 307, 308].includes(response.status)) break
      const location = response.headers.get('location')
      if (!location) throw new Error('ICS 链接返回了没有目标地址的重定向。')
      if (redirectCount === MAX_REDIRECTS) throw new Error('ICS 链接重定向次数过多。')
      url = await assertPublicDestination(new URL(location, url).href)
    }
    if (!response) throw new Error('读取 ICS 失败。')
    if (!response.ok) throw new Error(`ICS 链接返回 HTTP ${response.status}。`)
    const contentType = response.headers.get('content-type') ?? ''
    if (/text\/html/i.test(contentType)) {
      throw new Error('这个链接返回了网页而不是 ICS 文件；请使用学习通的课程表订阅/导出链接。')
    }
    const ics = await response.text()
    if (ics.length > MAX_ICS_LENGTH) throw new Error('ICS 文件过大，超过 2MB。')
    if (!/BEGIN:VCALENDAR/i.test(ics) || !/BEGIN:VEVENT/i.test(ics)) {
      throw new Error('返回内容不是有效的 ICS 课表。')
    }
    return ics
  } catch (caught) {
    const message = (caught as Error).message || '读取 ICS 失败。'
    if (/abort|timeout/i.test(message)) throw new Error('读取 ICS 超时（15 秒）。')
    throw caught
  } finally {
    clearTimeout(timer)
  }
}
