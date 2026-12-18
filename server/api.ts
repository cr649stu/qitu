import http, { type IncomingMessage, type ServerResponse } from 'node:http'
import type {
  AuthResponse,
  AuthUser,
  CollegeSummary,
  MajorSummary,
  ProfileInput,
  StudentLedger,
} from '../shared/wut'
import { createToken, verifyToken } from './auth'
import { AuthDatabase, UsernameTakenError } from './db'
import {
  configureDataPack,
  getDataModule,
  getDataPackPath,
  getDataReleaseInfo,
  reloadDataPack,
} from './data-pack'
import {
  getCatalog,
  getCollegeDetail,
  getCompetitions,
  getPolicies,
  resetWutDataCache,
} from './wut-service'
import { getKaoyanCatalog, getKaoyanSchoolDetail, resetKaoyanDataCache } from './kaoyan-service'
import { fetchKaoyanNotices } from './notice-service'
import { searchWeb } from './web-search'
import { openWebPage } from './web-open'
import { fetchIcsFromUrl } from './ics-import'
import { refreshInbox } from './inbox-service'
import { getKbCoverage, getKbDoc, resetKbCache, searchKb } from './kb'
import { KB_MAX_QUERY_LENGTH } from '../shared/kb'
import type { AgentRunInput, AgentRunStatus, AgentStepKind } from '../shared/agent'

const MAX_BODY_BYTES = 1_000_000
const MAX_LOGIN_ATTEMPTS = 10
const LOGIN_WINDOW_MS = 15 * 60 * 1000
const ALLOWED_ORIGIN_PATTERN = /^http:\/\/(127\.0\.0\.1|localhost):\d+$/

interface WutCatalogModule {
  colleges: CollegeSummary[]
  majors: MajorSummary[]
  graduationYears: number[]
}

function wutCatalogBase(): WutCatalogModule {
  return getDataModule<WutCatalogModule>('wut-catalog')
}

interface ApiServer {
  baseUrl: string
  close: () => Promise<void>
}

interface ErrorBody {
  error: {
    code: string
    message: string
  }
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  res.end(payload)
}

function fail(res: ServerResponse, status: number, code: string, message: string): void {
  const body: ErrorBody = { error: { code, message } }
  sendJson(res, status, body)
}

function applyCors(req: IncomingMessage, res: ServerResponse): boolean {
  const origin = req.headers.origin
  if (!origin) return true
  // Packaged Electron loads the renderer from file:// and sends Origin: null.
  // Keep that origin working; every protected endpoint still requires the bearer token.
  if (origin === 'null' || ALLOWED_ORIGIN_PATTERN.test(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
    res.setHeader('Access-Control-Max-Age', '600')
    return true
  }
  return false
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new Error('BODY_TOO_LARGE'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({})
        return
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        reject(new Error('INVALID_JSON'))
      }
    })
    req.on('error', reject)
  })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function bearerToken(req: IncomingMessage): string | null {
  const header = req.headers.authorization
  if (!header || !header.startsWith('Bearer ')) return null
  return header.slice(7).trim() || null
}

function validateUsername(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const normalized = value.normalize('NFKC').trim()
  if (normalized.length < 3 || normalized.length > 32) return null
  if (!/^[\p{L}\p{N}_.-]+$/u.test(normalized)) return null
  return normalized
}

function validatePassword(value: unknown): string | null {
  if (typeof value !== 'string') return null
  if (value.length < 8 || value.length > 128) return null
  return value
}

function validateDisplayName(value: unknown): string {
  if (typeof value !== 'string') return ''
  return value.trim().slice(0, 40)
}

function sanitizeLedger(value: unknown): StudentLedger | undefined {
  if (!isRecord(value)) return undefined
  const keys = ['gpa', 'rankPercent', 'english', 'awards', 'research', 'internships', 'targetSchools'] as const
  const result: StudentLedger = {}
  for (const key of keys) {
    if (typeof value[key] === 'string') {
      const text = value[key].trim().slice(0, 4000)
      if (text) result[key] = text
    }
  }
  const courses = Array.isArray(value.courses)
    ? value.courses
        .filter(isRecord)
        .slice(0, 60)
        .map((course) => ({
          name: typeof course.name === 'string' ? course.name.trim().slice(0, 120) : '',
          credit: typeof course.credit === 'string' ? course.credit.trim().slice(0, 30) : '',
          grade: typeof course.grade === 'string' ? course.grade.trim().slice(0, 60) : '',
          gpa: typeof course.gpa === 'string' ? course.gpa.trim().slice(0, 20) : '',
        }))
        .filter((course) => course.name || course.gpa || course.grade || course.credit)
    : []
  if (courses.length > 0) result.courses = courses
  if (typeof value.autoGpa === 'boolean') result.autoGpa = value.autoGpa
  const targetSchoolsList = Array.isArray(value.targetSchoolsList)
    ? value.targetSchoolsList
        .filter(isRecord)
        .slice(0, 20)
        .map((item) => ({
          schoolName: typeof item.schoolName === 'string' ? item.schoolName.trim().slice(0, 120) : '',
          major: typeof item.major === 'string' ? item.major.trim().slice(0, 120) : '',
          tier: ['冲', '稳', '保'].includes(String(item.tier)) ? (String(item.tier) as '冲' | '稳' | '保') : undefined,
        }))
        .filter((item) => item.schoolName || item.major)
    : []
  if (targetSchoolsList.length > 0) result.targetSchoolsList = targetSchoolsList
  if (typeof value.targetJob === 'string') result.targetJob = value.targetJob.trim().slice(0, 160)
  const materials = Array.isArray(value.materials)
    ? value.materials
        .filter(isRecord)
        .slice(0, 12)
        .map((item) => ({
          id: typeof item.id === 'string' ? item.id.slice(0, 80) : '',
          name: typeof item.name === 'string' ? item.name.trim().slice(0, 180) : '',
          category: ['transcript', 'resume', 'certificate', 'competition', 'other'].includes(
            String(item.category),
          )
            ? (String(item.category) as 'transcript' | 'resume' | 'certificate' | 'competition' | 'other')
            : ('other' as const),
          mime: typeof item.mime === 'string' ? item.mime.slice(0, 100) : '',
          size: typeof item.size === 'number' && Number.isFinite(item.size) ? Math.max(0, item.size) : 0,
          text: typeof item.text === 'string' ? item.text.slice(0, 30_000) : '',
          importedAt:
            typeof item.importedAt === 'string'
              ? item.importedAt.slice(0, 40)
              : new Date().toISOString(),
        }))
        .filter((item) => item.name || item.text)
    : []
  if (materials.length > 0) result.materials = materials
  return Object.keys(result).length > 0 ? result : {}
}

export async function startApiServer(dataDir: string): Promise<ApiServer> {
  configureDataPack(dataDir)
  const database = new AuthDatabase(dataDir)
  const loginAttempts = new Map<string, { count: number; resetAt: number }>()

  function authUser(req: IncomingMessage): AuthUser | null {
    const token = bearerToken(req)
    if (!token) return null
    const userId = verifyToken(token, database.secret)
    if (!userId) return null
    const user = database.getUser(userId)
    return user ? enrichUser(user) : null
  }

  function enrichUser(user: AuthUser): AuthUser {
    if (!user.profile) return { ...user, collegeName: null, majorName: null }
    const { colleges, majors } = wutCatalogBase()
    const college = colleges.find((item) => item.id === user.profile?.collegeId)
    const major = majors.find((item) => item.id === user.profile?.majorId)
    return {
      ...user,
      collegeName: college?.name ?? null,
      majorName: major?.name ?? null,
    }
  }

  function issueToken(user: AuthUser): AuthResponse {
    return { token: createToken(user.id, database.secret), user: enrichUser(user) }
  }

  function rateLimited(key: string): boolean {
    const entry = loginAttempts.get(key)
    if (!entry) return false
    if (entry.resetAt < Date.now()) {
      loginAttempts.delete(key)
      return false
    }
    return entry.count >= MAX_LOGIN_ATTEMPTS
  }

  function recordFailure(key: string): void {
    const now = Date.now()
    const entry = loginAttempts.get(key)
    if (!entry || entry.resetAt < now) {
      loginAttempts.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS })
      return
    }
    entry.count += 1
  }

  const server = http.createServer(async (req, res) => {
    if (!applyCors(req, res)) {
      fail(res, 403, 'ORIGIN_NOT_ALLOWED', '该来源不能访问本地服务。')
      return
    }

    if (req.method === 'OPTIONS') {
      res.writeHead(204)
      res.end()
      return
    }

    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    const pathname = url.pathname

    try {
      if (req.method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, { ok: true, time: new Date().toISOString() })
        return
      }

      if (req.method === 'GET' && pathname === '/api/data/status') {
        sendJson(res, 200, { release: getDataReleaseInfo(), userPackPath: getDataPackPath() })
        return
      }

      if (req.method === 'POST' && pathname === '/api/data/reload') {
        const user = authUser(req)
        if (!user) {
          fail(res, 401, 'UNAUTHORIZED', '登录已过期，请重新登录。')
          return
        }
        reloadDataPack(dataDir)
        resetKaoyanDataCache()
        resetWutDataCache()
        resetKbCache()
        sendJson(res, 200, { release: getDataReleaseInfo(), userPackPath: getDataPackPath() })
        return
      }

      if (req.method === 'GET' && pathname === '/api/schedule/ics') {
        const user = authUser(req)
        if (!user) {
          fail(res, 401, 'UNAUTHORIZED', '登录已过期，请重新登录。')
          return
        }
        const rawUrl = (url.searchParams.get('url') ?? '').trim()
        try {
          const ics = await fetchIcsFromUrl(rawUrl)
          sendJson(res, 200, { ics })
        } catch (caught) {
          fail(res, 400, 'ICS_IMPORT_FAILED', (caught as Error).message || '读取 ICS 失败。')
        }
        return
      }

      if (req.method === 'GET' && pathname === '/api/inbox/refresh') {
        const user = authUser(req)
        if (!user) {
          fail(res, 401, 'UNAUTHORIZED', '登录已过期，请重新登录。')
          return
        }
        sendJson(res, 200, await refreshInbox(user))
        return
      }

      if (req.method === 'GET' && pathname === '/api/kb/coverage') {
        const user = authUser(req)
        if (!user) {
          fail(res, 401, 'UNAUTHORIZED', '登录已过期，请重新登录。')
          return
        }
        sendJson(res, 200, getKbCoverage())
        return
      }

      if (req.method === 'GET' && pathname === '/api/kb/search') {
        const user = authUser(req)
        if (!user) {
          fail(res, 401, 'UNAUTHORIZED', '登录已过期，请重新登录。')
          return
        }
        const q = (url.searchParams.get('q') ?? '').trim()
        if (q.length > KB_MAX_QUERY_LENGTH) {
          fail(
            res,
            400,
            'QUERY_TOO_LONG',
            `检索词最多 ${KB_MAX_QUERY_LENGTH} 字，请缩短后再试。`,
          )
          return
        }
        const yearParam = url.searchParams.get('year')
        const year = yearParam ? Number(yearParam) : user.profile?.graduationYear
        if (!year || !Number.isInteger(year) || year < 2000 || year > 2100) {
          fail(res, 400, 'YEAR_REQUIRED', '请提供毕业届别。')
          return
        }
        const kindParam = (url.searchParams.get('kind') ?? '').trim()
        if (kindParam && !['official', 'derived-official', 'unofficial-sample'].includes(kindParam)) {
          fail(res, 400, 'INVALID_KIND', '来源类型不正确。')
          return
        }
        const topK = Number(url.searchParams.get('topK') ?? '5')
        const result = searchKb({
          q,
          graduationYear: year,
          collegeId: url.searchParams.get('collegeId'),
          school: url.searchParams.get('school'),
          kind: kindParam ? (kindParam as 'official' | 'derived-official' | 'unofficial-sample') : null,
          topK: Number.isFinite(topK) ? topK : 5,
        })
        sendJson(res, 200, result)
        return
      }

      if (req.method === 'GET' && pathname === '/api/web/search') {
        const user = authUser(req)
        if (!user) {
          fail(res, 401, 'UNAUTHORIZED', '登录已过期，请重新登录。')
          return
        }
        const q = (url.searchParams.get('q') ?? '').trim()
        if (q.length < 2) {
          fail(res, 400, 'QUERY_REQUIRED', '请输入至少 2 个字的搜索内容。')
          return
        }
        if (q.length > 160) {
          fail(res, 400, 'QUERY_TOO_LONG', '搜索内容最多 160 字。')
          return
        }
        sendJson(res, 200, await searchWeb(q))
        return
      }

      if (req.method === 'GET' && pathname === '/api/web/open') {
        const user = authUser(req)
        if (!user) {
          fail(res, 401, 'UNAUTHORIZED', '登录已过期，请重新登录。')
          return
        }
        const target = (url.searchParams.get('url') ?? '').trim()
        try {
          sendJson(res, 200, await openWebPage(target))
        } catch (caught) {
          fail(res, 400, 'WEB_OPEN_FAILED', (caught as Error).message || '读取网页失败。')
        }
        return
      }

      const kbDocMatch = pathname.match(/^\/api\/kb\/doc\/(.+)$/)
      if (req.method === 'GET' && kbDocMatch) {
        const user = authUser(req)
        if (!user) {
          fail(res, 401, 'UNAUTHORIZED', '登录已过期，请重新登录。')
          return
        }
        let docId = kbDocMatch[1]
        try {
          docId = decodeURIComponent(docId)
        } catch {
          fail(res, 400, 'INVALID_DOC_ID', '文档编号格式不正确。')
          return
        }
        const doc = getKbDoc(docId)
        if (!doc) {
          fail(res, 404, 'DOC_NOT_FOUND', '本地库未收录该文档。')
          return
        }
        sendJson(res, 200, doc)
        return
      }

      if (req.method === 'POST' && pathname === '/api/auth/register') {
        const body = await readJsonBody(req)
        if (!isRecord(body)) {
          fail(res, 400, 'INVALID_BODY', '注册信息格式不正确。')
          return
        }
        const username = validateUsername(body.username)
        if (!username) {
          fail(res, 400, 'INVALID_USERNAME', '用户名需为 3-32 个字符，只能包含中英文、数字、下划线、点或短横线。')
          return
        }
        const password = validatePassword(body.password)
        if (!password) {
          fail(res, 400, 'INVALID_PASSWORD', '密码至少 8 位，最多 128 位。')
          return
        }
        const displayName = validateDisplayName(body.displayName)
        try {
          const user = database.register(username, password, displayName)
          sendJson(res, 201, issueToken(user))
        } catch (error) {
          if (error instanceof UsernameTakenError) {
            fail(res, 409, 'USERNAME_TAKEN', error.message)
            return
          }
          throw error
        }
        return
      }

      if (req.method === 'POST' && pathname === '/api/auth/login') {
        const body = await readJsonBody(req)
        if (!isRecord(body)) {
          fail(res, 400, 'INVALID_BODY', '登录信息格式不正确。')
          return
        }
        const username = validateUsername(body.username)
        const password = validatePassword(body.password)
        if (!username || !password) {
          fail(res, 400, 'INVALID_CREDENTIALS', '用户名或密码格式不正确。')
          return
        }
        const key = `${req.socket.remoteAddress ?? 'local'}:${username.toLowerCase()}`
        if (rateLimited(key)) {
          fail(res, 429, 'TOO_MANY_ATTEMPTS', '尝试次数过多，请 15 分钟后再试。')
          return
        }
        const user = database.authenticate(username, password)
        if (!user) {
          recordFailure(key)
          fail(res, 401, 'INVALID_CREDENTIALS', '用户名或密码不正确。')
          return
        }
        loginAttempts.delete(key)
        sendJson(res, 200, issueToken(user))
        return
      }

      if (req.method === 'GET' && pathname === '/api/auth/me') {
        const user = authUser(req)
        if (!user) {
          fail(res, 401, 'UNAUTHORIZED', '登录已过期，请重新登录。')
          return
        }
        sendJson(res, 200, { user })
        return
      }

      if (req.method === 'PUT' && pathname === '/api/profile') {
        const user = authUser(req)
        if (!user) {
          fail(res, 401, 'UNAUTHORIZED', '登录已过期，请重新登录。')
          return
        }
        const body = await readJsonBody(req)
        if (!isRecord(body)) {
          fail(res, 400, 'INVALID_BODY', '档案信息格式不正确。')
          return
        }
        const { colleges, majors, graduationYears } = wutCatalogBase()
        const graduationYear = Number(body.graduationYear)
        if (!graduationYears.includes(graduationYear)) {
          fail(res, 400, 'INVALID_YEAR', '请选择有效的毕业届别。')
          return
        }
        const collegeId = typeof body.collegeId === 'string' ? body.collegeId : ''
        const majorId = typeof body.majorId === 'string' ? body.majorId : ''
        if (!colleges.some((college) => college.id === collegeId)) {
          fail(res, 400, 'INVALID_COLLEGE', '请选择有效的学院。')
          return
        }
        const major = majors.find((item) => item.id === majorId)
        if (!major || major.collegeId !== collegeId) {
          fail(res, 400, 'INVALID_MAJOR', '所选专业不属于该学院。')
          return
        }
        const hasLedger = Object.prototype.hasOwnProperty.call(body, 'ledger')
        const ledger = hasLedger
          ? sanitizeLedger(body.ledger)
          : user.profile?.ledger
        const profile: ProfileInput = { graduationYear, collegeId, majorId, ledger }
        if (Object.prototype.hasOwnProperty.call(body, 'primaryTrack')) {
          if (!['baoyan', 'kaoyan', 'jiuye', undefined].includes(body.primaryTrack as never)) {
            fail(res, 400, 'INVALID_PRIMARY_TRACK', '主攻目标不正确。')
            return
          }
          profile.primaryTrack = body.primaryTrack as 'baoyan' | 'kaoyan' | 'jiuye' | undefined
        } else if (user.profile?.primaryTrack) {
          profile.primaryTrack = user.profile.primaryTrack
        }
        const updated = database.updateProfile(user.id, profile)
        if (!updated) {
          fail(res, 404, 'USER_NOT_FOUND', '账户不存在。')
          return
        }
        sendJson(res, 200, { user: enrichUser(updated) })
        return
      }

      if (pathname.startsWith('/api/wut/')) {
        const user = authUser(req)
        if (!user) {
          fail(res, 401, 'UNAUTHORIZED', '请先登录后再查看资料。')
          return
        }

        if (req.method === 'GET' && pathname === '/api/wut/catalog') {
          sendJson(res, 200, getCatalog())
          return
        }

        if (req.method === 'GET' && pathname === '/api/wut/policies') {
          sendJson(res, 200, getPolicies())
          return
        }

        if (req.method === 'GET' && pathname === '/api/wut/competitions') {
          sendJson(res, 200, getCompetitions())
          return
        }

        const collegeMatch = pathname.match(/^\/api\/wut\/colleges\/([a-z0-9-]+)$/)
        if (req.method === 'GET' && collegeMatch) {
          const detail = getCollegeDetail(collegeMatch[1])
          if (!detail) {
            fail(res, 404, 'COLLEGE_NOT_FOUND', '学院不存在。')
            return
          }
          sendJson(res, 200, detail)
          return
        }
      }

      if (
        pathname === '/api/agent/runs' ||
        pathname.startsWith('/api/agent/runs/') ||
        pathname === '/api/agent/proposals' ||
        pathname.startsWith('/api/agent/proposals/')
      ) {
        const user = authUser(req)
        if (!user) {
          fail(res, 401, 'UNAUTHORIZED', '登录已过期，请重新登录。')
          return
        }

        if (req.method === 'GET' && pathname === '/api/agent/runs') {
          const limit = Number(url.searchParams.get('limit') ?? '30')
          sendJson(res, 200, {
            runs: database.listAgentRuns(user.id, Number.isFinite(limit) ? limit : 30),
          })
          return
        }

        if (req.method === 'GET' && pathname === '/api/agent/proposals') {
          const limit = Number(url.searchParams.get('limit') ?? '50')
          sendJson(res, 200, {
            proposals: database.listPendingProposals(user.id, Number.isFinite(limit) ? limit : 50),
          })
          return
        }

        const runMatch = pathname.match(/^\/api\/agent\/runs\/([a-f0-9-]+)$/i)
        if (req.method === 'GET' && runMatch) {
          const run = database.getAgentRun(user.id, runMatch[1])
          if (!run) {
            fail(res, 404, 'AGENT_RUN_NOT_FOUND', '没有找到这次运行记录。')
            return
          }
          sendJson(res, 200, { run })
          return
        }

        if (req.method === 'POST' && pathname === '/api/agent/runs') {
          const body = await readJsonBody(req)
          if (!isRecord(body)) {
            fail(res, 400, 'INVALID_BODY', 'Agent 运行记录格式不正确。')
            return
          }
          const goal = typeof body.goal === 'string' ? body.goal.trim() : ''
          const targetYear = Number(body.targetYear)
          const status = typeof body.status === 'string' ? body.status : ''
          if (!goal || goal.length > 2000) {
            fail(res, 400, 'INVALID_GOAL', '目标需要 1-2000 个字符。')
            return
          }
          if (!Number.isInteger(targetYear) || targetYear < 2000 || targetYear > 2100) {
            fail(res, 400, 'INVALID_YEAR', '目标届别不正确。')
            return
          }
          if (!['running', 'completed', 'needs_user', 'failed'].includes(status)) {
            fail(res, 400, 'INVALID_STATUS', 'Agent 运行状态不正确。')
            return
          }
          const answer = typeof body.answer === 'string' ? body.answer.slice(0, 20_000) : ''
          const error = typeof body.error === 'string' ? body.error.slice(0, 2_000) : ''
          const stopReason = typeof body.stopReason === 'string' ? body.stopReason.slice(0, 500) : ''
          const model = typeof body.model === 'string' ? body.model.slice(0, 100) : ''
          const steps = (Array.isArray(body.steps) ? body.steps : [])
            .filter(isRecord)
            .slice(0, 20)
            .map((step, index) => ({
              stepNo: Number.isFinite(Number(step.stepNo)) ? Number(step.stepNo) : index + 1,
              kind: (['plan', 'tool', 'answer', 'error'].includes(String(step.kind))
                ? String(step.kind)
                : 'plan') as AgentStepKind,
              toolName: typeof step.toolName === 'string' ? step.toolName.slice(0, 100) : undefined,
              input: typeof step.input === 'string' ? step.input.slice(0, 4_000) : undefined,
              output: typeof step.output === 'string' ? step.output.slice(0, 8_000) : undefined,
              status: (step.status === 'error' ? 'error' : 'ok') as 'ok' | 'error',
              latencyMs: Number.isFinite(Number(step.latencyMs)) ? Number(step.latencyMs) : undefined,
            }))
          const evidence = (Array.isArray(body.evidence) ? body.evidence : [])
            .filter(isRecord)
            .slice(0, 40)
            .map((item) => ({
              chunkId: String(item.chunkId ?? '').slice(0, 200),
              docId: String(item.docId ?? '').slice(0, 200),
              title: String(item.title ?? '').slice(0, 500),
              url: String(item.url ?? '').slice(0, 2_000),
              sectionPath: String(item.sectionPath ?? '').slice(0, 1_000),
              graduationYear: Number.isFinite(Number(item.graduationYear))
                ? Number(item.graduationYear)
                : targetYear,
              kind: String(item.kind ?? '').slice(0, 100),
              stale: Boolean(item.stale),
            }))
          const proposals = (Array.isArray(body.proposals) ? body.proposals : [])
            .filter(isRecord)
            .slice(0, 12)
            .map((item) => ({
              kind: item.kind === 'milestone' ? ('milestone' as const) : ('task' as const),
              title: String(item.title ?? '').slice(0, 200),
              track: ['baoyan', 'kaoyan', 'jiuye'].includes(String(item.track))
                ? (String(item.track) as 'baoyan' | 'kaoyan' | 'jiuye')
                : 'baoyan',
              dueDate: /^\d{4}-\d{2}-\d{2}$/.test(String(item.dueDate ?? ''))
                ? String(item.dueDate)
                : new Date().toISOString().slice(0, 10),
              startTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(String(item.startTime ?? ''))
                ? String(item.startTime)
                : undefined,
              endTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(String(item.endTime ?? ''))
                ? String(item.endTime)
                : undefined,
              priority: ['high', 'medium', 'low'].includes(String(item.priority))
                ? (String(item.priority) as 'high' | 'medium' | 'low')
                : 'medium',
              reason: String(item.reason ?? '').slice(0, 500),
              evidence: Array.isArray(item.evidence)
                ? item.evidence
                    .map((value) => Number(value))
                    .filter((value) => Number.isInteger(value) && value > 0)
                    .slice(0, 8)
                : [],
            }))
          const input: AgentRunInput = {
            goal,
            targetYear,
            status: status as AgentRunStatus,
            answer,
            stopReason,
            error,
            model,
            steps,
            evidence,
            proposals,
          }
          const run = database.saveAgentRun(user.id, input)
          sendJson(res, 201, { run })
          return
        }

        const proposalMatch = pathname.match(/^\/api\/agent\/proposals\/([a-f0-9-]+)$/i)
        if (req.method === 'PATCH' && proposalMatch) {
          const body = await readJsonBody(req)
          if (!isRecord(body) || !['confirmed', 'rejected', 'undone'].includes(String(body.status))) {
            fail(res, 400, 'INVALID_PROPOSAL_STATUS', '提案状态不正确。')
            return
          }
          const decision = database.decideAgentProposal(
            user.id,
            proposalMatch[1],
            String(body.status) as 'confirmed' | 'rejected' | 'undone',
            typeof body.taskId === 'string' ? body.taskId.slice(0, 200) : '',
            {
              title: typeof body.title === 'string' ? body.title.trim().slice(0, 200) : undefined,
                dueDate:
                typeof body.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dueDate)
                  ? body.dueDate
                  : undefined,
              startTime:
                typeof body.startTime === 'string' &&
                /^([01]\d|2[0-3]):[0-5]\d$/.test(body.startTime)
                  ? body.startTime
                  : undefined,
              endTime:
                typeof body.endTime === 'string' &&
                /^([01]\d|2[0-3]):[0-5]\d$/.test(body.endTime)
                  ? body.endTime
                  : undefined,
              priority: ['high', 'medium', 'low'].includes(String(body.priority))
                ? (String(body.priority) as 'high' | 'medium' | 'low')
                : undefined,
            },
          )
          if (!decision.proposal) {
            fail(res, 404, 'AGENT_PROPOSAL_NOT_FOUND', '没有找到这条任务提案。')
            return
          }
          sendJson(res, 200, { proposal: decision.proposal, conflict: decision.conflict })
          return
        }
      }

      if (pathname.startsWith('/api/kaoyan/')) {
        const user = authUser(req)
        if (!user) {
          fail(res, 401, 'UNAUTHORIZED', '请先登录后再查看资料。')
          return
        }

        if (req.method === 'GET' && pathname === '/api/kaoyan/catalog') {
          sendJson(res, 200, getKaoyanCatalog())
          return
        }

        const schoolMatch = pathname.match(/^\/api\/kaoyan\/schools\/(s\d{3})$/)
        if (req.method === 'GET' && schoolMatch) {
          const detail = getKaoyanSchoolDetail(schoolMatch[1])
          if (!detail) {
            fail(res, 404, 'SCHOOL_NOT_FOUND', '院校不存在。')
            return
          }
          sendJson(res, 200, detail)
          return
        }

        const noticesMatch = pathname.match(/^\/api\/kaoyan\/schools\/(s\d{3})\/notices$/)
        if (req.method === 'GET' && noticesMatch) {
          const notices = await fetchKaoyanNotices(noticesMatch[1])
          if (!notices) {
            fail(res, 404, 'SCHOOL_NOT_FOUND', '院校不存在。')
            return
          }
          sendJson(res, 200, notices)
          return
        }
      }

      fail(res, 404, 'NOT_FOUND', '接口不存在。')
    } catch (error) {
      const message = (error as Error).message
      if (message === 'INVALID_JSON') {
        fail(res, 400, 'INVALID_JSON', '请求内容不是有效的 JSON。')
        return
      }
      if (message === 'BODY_TOO_LARGE') {
        fail(res, 413, 'BODY_TOO_LARGE', '请求内容过大。')
        return
      }
      console.error('[api] unhandled error', error)
      fail(res, 500, 'INTERNAL_ERROR', '本地服务出现错误，请稍后重试。')
    }
  })

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve())
  })

  const address = server.address()
  if (!address || typeof address === 'string') {
    server.close()
    throw new Error('无法启动本地数据服务。')
  }

  const baseUrl = `http://127.0.0.1:${address.port}`
  console.log(`[api] local backend listening at ${baseUrl}`)

  return {
    baseUrl,
    close: async () => {
      await new Promise<void>((resolve) => {
        server.close(() => resolve())
        server.closeAllConnections()
      })
      database.close()
    },
  }
}
