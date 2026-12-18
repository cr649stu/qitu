import { BrowserWindow, session } from 'electron'
import type { ChaoxingLesson, ChaoxingSchedule, ChaoxingSyncResult, OperationResult } from '../shared/types'

const PARTITION = 'persist:chaoxing'
const LOGIN_URL = 'https://passport2.chaoxing.com/login?fid=&refer=https%3A%2F%2Fi.chaoxing.com'
const SCHEDULE_URL = 'https://kb.chaoxing.com/pc/curriculum/getMyLessons'
const LOGIN_WAIT_MS = 10 * 60 * 1000
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.0.0 Safari/537.36'

function chaoxingSession() {
  const ses = session.fromPartition(PARTITION)
  ses.setUserAgent(USER_AGENT)
  return ses
}

async function hasLoginCookie(): Promise<boolean> {
  const cookies = await chaoxingSession().cookies.get({})
  return cookies.some((cookie) => cookie.name === '_uid' || cookie.name === 'UID')
}

async function clearChaoxingCookies(): Promise<void> {
  await chaoxingSession().clearStorageData({
    storages: ['cookies', 'localstorage', 'indexdb', 'serviceworkers', 'cachestorage'],
  })
}

function openLoginWindow(parent: BrowserWindow | null): Promise<void> {
  return new Promise((resolve, reject) => {
    const ses = chaoxingSession()
    let settled = false
    let loginDetected = false
    const win = new BrowserWindow({
      parent: parent ?? undefined,
      modal: Boolean(parent),
      width: 1040,
      height: 780,
      minWidth: 760,
      minHeight: 560,
      title: '登录学习通（登录后自动同步课表）',
      autoHideMenuBar: true,
      backgroundColor: '#f4f0e7',
      webPreferences: {
        partition: PARTITION,
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
      },
    })
    let timer: NodeJS.Timeout | null = null
    let timeout: NodeJS.Timeout | null = null

    const cleanup = () => {
      if (timer) clearInterval(timer)
      if (timeout) clearTimeout(timeout)
      timer = null
      timeout = null
    }

    const finish = (error?: Error) => {
      if (settled) return
      settled = true
      cleanup()
      if (!win.isDestroyed()) win.close()
      if (error) reject(error)
      else resolve()
    }

    win.on('closed', () => {
      if (!settled) {
        settled = true
        cleanup()
        reject(new Error('已取消学习通登录。'))
      }
    })

    timer = setInterval(() => {
      if (settled) return
      void ses.cookies
        .get({})
        .then((cookies) => {
          if (
            !loginDetected &&
            cookies.some((cookie) => cookie.name === '_uid' || cookie.name === 'UID')
          ) {
            loginDetected = true
            // 等登录页完成最后一次跳转和 Cookie 写入，再关闭窗口并读取课表。
            setTimeout(() => finish(), 900)
          }
        })
        .catch(() => undefined)
    }, 1200)
    timeout = setTimeout(() => finish(new Error('等待学习通登录超时，请重试。')), LOGIN_WAIT_MS)

    void win.loadURL(LOGIN_URL).catch(() => undefined)
  })
}

async function fetchScheduleWeek(
  week?: number,
): Promise<{ curriculum: Record<string, unknown>; lessons: ChaoxingLesson[] }> {
  const body = week ? `week=${encodeURIComponent(String(week))}` : ''
  const response = await chaoxingSession().fetch(SCHEDULE_URL, {
    method: 'POST',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json, text/plain, */*',
      'Accept-Language': 'zh-CN,zh;q=0.9',
      'User-Agent': USER_AGENT,
      Referer: 'https://kb.chaoxing.com/',
      Origin: 'https://kb.chaoxing.com',
    },
    body,
    credentials: 'include',
  })
  const text = await response.text()
  if (!response.ok) throw new Error(`学习通课表接口返回 HTTP ${response.status}。`)
  let parsed: {
    result?: unknown
    msg?: string
    data?: { curriculum?: Record<string, unknown>; lessonArray?: ChaoxingLesson[] }
  }
  try {
    parsed = JSON.parse(text) as typeof parsed
  } catch {
    throw new Error('学习通课表接口返回了非 JSON 内容，登录态可能已失效。')
  }
  if (Number(parsed.result) !== 1) {
    const message = String(parsed.msg || '').trim()
    if (/登录|登录态|请重新/.test(message)) throw new Error(message)
    throw new Error(`学习通课表接口失败：${message || '未知错误'}`)
  }
  return {
    curriculum: parsed.data?.curriculum ?? {},
    lessons: Array.isArray(parsed.data?.lessonArray) ? parsed.data.lessonArray : [],
  }
}

function compressWeeks(weeks: number[]): string {
  const sorted = [...new Set(weeks)].sort((a, b) => a - b)
  const parts: string[] = []
  for (let index = 0; index < sorted.length; index += 1) {
    const start = sorted[index]
    let end = start
    while (index + 1 < sorted.length && sorted[index + 1] === end + 1) {
      end = sorted[index + 1]
      index += 1
    }
    parts.push(start === end ? String(start) : `${start}-${end}`)
  }
  return parts.join(',')
}

function lessonKey(lesson: ChaoxingLesson): string {
  return [
    lesson.lessonId ?? '',
    lesson.dayOfWeek ?? '',
    lesson.beginNumber ?? '',
    lesson.length ?? '',
    lesson.location ?? lesson.onlineLocation ?? '',
    lesson.teacherName ?? '',
    lesson.name ?? lesson.displayCourseName ?? '',
  ].join('|')
}

async function fetchFullSchedule(): Promise<ChaoxingSchedule> {
  const current = await fetchScheduleWeek()
  const curriculum = current.curriculum
  const maxWeek = Math.min(Math.max(Number(curriculum.maxWeek) || 25, 1), 30)
  const merged = new Map<string, ChaoxingLesson & { _weeks: number[] }>()
  let emptyStreak = 0

  for (let week = 1; week <= maxWeek; week += 1) {
    if (week > 1) await new Promise((resolve) => setTimeout(resolve, 120))
    const result = await fetchScheduleWeek(week)
    if (result.lessons.length === 0) {
      emptyStreak += 1
      if (emptyStreak >= 4) break
      continue
    }
    emptyStreak = 0
    for (const lesson of result.lessons) {
      const key = lessonKey(lesson)
      const existing = merged.get(key)
      if (existing) {
        existing._weeks.push(week)
      } else {
        merged.set(key, { ...lesson, _weeks: [week] })
      }
    }
  }

  const lessons = [...merged.values()].map(({ _weeks, ...lesson }) => ({
    ...lesson,
    weeks: compressWeeks(_weeks),
  }))
  return { curriculum, lessons }
}

export async function chaoxingStatus(): Promise<{ loggedIn: boolean }> {
  return { loggedIn: await hasLoginCookie() }
}

export async function chaoxingLogout(): Promise<OperationResult> {
  const ses = chaoxingSession()
  await clearChaoxingCookies()
  await ses.clearCache()
  return { ok: true }
}

export async function chaoxingSync(parent: BrowserWindow | null): Promise<ChaoxingSyncResult> {
  let loggedIn = await hasLoginCookie()
  if (loggedIn) {
    try {
      return { ok: true, schedule: await fetchFullSchedule(), loggedIn: true }
    } catch (caught) {
      const message = (caught as Error).message || ''
      if (!/登录|passport|非 JSON/i.test(message)) {
        return { ok: false, error: message, loggedIn: true }
      }
    }
  }

  await clearChaoxingCookies()
  try {
    await openLoginWindow(parent)
  } catch (caught) {
    return { ok: false, error: (caught as Error).message || '学习通登录未完成。', loggedIn: false }
  }

  try {
    return { ok: true, schedule: await fetchFullSchedule(), loggedIn: true }
  } catch (caught) {
    return { ok: false, error: (caught as Error).message || '读取学习通课表失败。', loggedIn: true }
  }
}
