import type {
  KaoyanCatalogResponse,
  KaoyanNoticesResponse,
  KaoyanSchoolDetailResponse,
} from '../../shared/kaoyan'
import type { KbCoverage, KbDocResponse, KbSearchResponse } from '../../shared/kb'
import type { AgentPendingProposal, AgentProposal, AgentRun, AgentRunInput } from '../../shared/agent'
import type { SourceKind } from '../../shared/wut'
import type { WebOpenResponse, WebSearchResponse } from '../../shared/web'
import type { DataReleaseInfo } from '../../shared/freshness'
import type { InboxRefreshResponse } from '../../shared/types'
import type {
  AuthResponse,
  AuthUser,
  CollegeDetailResponse,
  CompetitionsResponse,
  PoliciesResponse,
  ProfileInput,
  WutCatalogResponse,
} from '../../shared/wut'

const TOKEN_KEY = 'qitu.auth.token'
let baseUrlPromise: Promise<string> | null = null

export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

function getBaseUrl(): Promise<string> {
  if (!baseUrlPromise) {
    baseUrlPromise = window.qitu.backend.getBaseUrl().catch((error) => {
      baseUrlPromise = null
      throw error
    })
  }
  return baseUrlPromise
}

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setAuthToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token)
}

export function clearAuthToken(): void {
  localStorage.removeItem(TOKEN_KEY)
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const baseUrl = await getBaseUrl()
  const token = getAuthToken()
  const headers = new Headers(options.headers)
  if (options.body !== undefined) headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)

  let response: Response
  try {
    response = await fetch(`${baseUrl}${path}`, { ...options, headers })
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', '本地数据服务无法连接，请重新打开应用。')
  }

  let rawText = ''
  try {
    rawText = await response.text()
  } catch {
    rawText = ''
  }
  let payload: unknown = null
  if (rawText) {
    try {
      payload = JSON.parse(rawText)
    } catch {
      // 非 JSON 响应（例如 Node 直接把 431 用纯文本返回）按状态码处理。
      payload = null
    }
  }

  if (!response.ok) {
    const errorBody =
      payload && typeof payload === 'object' && 'error' in payload
        ? (payload as { error?: { code?: string; message?: string } }).error
        : undefined
    if (response.status === 401) {
      clearAuthToken()
      window.dispatchEvent(new CustomEvent('qitu:unauthorized'))
    }
    throw new ApiError(
      response.status,
      errorBody?.code ?? 'REQUEST_FAILED',
      errorBody?.message ?? statusMessage(response.status),
    )
  }

  return payload as T
}

function statusMessage(status: number): string {
  if (status === 431) return '检索内容太长，本地服务拒绝了这次请求，请把关键词缩短到 200 字以内。'
  if (status === 413) return '请求内容过大，请减少输入后重试。'
  if (status === 404) return '接口不存在，应用版本可能不匹配，请重新安装。'
  if (status >= 500) return '本地服务出现错误，请稍后重试。'
  return '请求失败，请稍后再试。'
}

function jsonBody(value: unknown): string {
  return JSON.stringify(value)
}

export const kbApi = {
  coverage: () => request<KbCoverage>('/api/kb/coverage'),
  search: (input: {
    q: string
    year: number
    collegeId?: string
    school?: string
    kind?: SourceKind
    topK?: number
  }) => {
    const params = new URLSearchParams({
      q: input.q,
      year: String(input.year),
      topK: String(input.topK ?? 5),
    })
    if (input.collegeId) params.set('collegeId', input.collegeId)
    if (input.school) params.set('school', input.school)
    if (input.kind) params.set('kind', input.kind)
    return request<KbSearchResponse>(`/api/kb/search?${params.toString()}`)
  },
  doc: (docId: string) =>
    request<KbDocResponse>(`/api/kb/doc/${encodeURIComponent(docId)}`),
}

export const agentApi = {
  list: (limit = 30) => request<{ runs: AgentRun[] }>(`/api/agent/runs?limit=${limit}`),
  pending: (limit = 50) =>
    request<{ proposals: AgentPendingProposal[] }>(`/api/agent/proposals?limit=${limit}`),
  get: (runId: string) =>
    request<{ run: AgentRun }>(`/api/agent/runs/${encodeURIComponent(runId)}`),
  save: (input: AgentRunInput) =>
    request<{ run: AgentRun }>('/api/agent/runs', {
      method: 'POST',
      body: jsonBody(input),
    }),
  decideProposal: (
    proposalId: string,
    status: 'confirmed' | 'rejected' | 'undone',
    taskId = '',
    patch?: {
      title?: string
      dueDate?: string
      startTime?: string
      endTime?: string
      priority?: 'high' | 'medium' | 'low'
    },
  ) =>
    request<{ proposal: AgentProposal; conflict: boolean }>(
      `/api/agent/proposals/${encodeURIComponent(proposalId)}`,
      {
        method: 'PATCH',
        body: jsonBody({ status, taskId, ...patch }),
      },
    ),
}

export const authApi = {  register: (username: string, password: string, displayName: string) =>
    request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: jsonBody({ username, password, displayName }),
    }),

  login: (username: string, password: string) =>
    request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: jsonBody({ username, password }),
    }),

  me: () => request<{ user: AuthUser }>('/api/auth/me'),

  updateProfile: (profile: ProfileInput) =>
    request<{ user: AuthUser }>('/api/profile', {
      method: 'PUT',
      body: jsonBody(profile),
    }),
}

export const wutApi = {
  catalog: () => request<WutCatalogResponse>('/api/wut/catalog'),
  policies: () => request<PoliciesResponse>('/api/wut/policies'),
  competitions: () => request<CompetitionsResponse>('/api/wut/competitions'),
  college: (collegeId: string) =>
    request<CollegeDetailResponse>(`/api/wut/colleges/${encodeURIComponent(collegeId)}`),
}

export const kaoyanApi = {
  catalog: () => request<KaoyanCatalogResponse>('/api/kaoyan/catalog'),
  school: (schoolId: string) =>
    request<KaoyanSchoolDetailResponse>(`/api/kaoyan/schools/${encodeURIComponent(schoolId)}`),
  notices: (schoolId: string) =>
    request<KaoyanNoticesResponse>(`/api/kaoyan/schools/${encodeURIComponent(schoolId)}/notices`),
}

export const webApi = {
  search: (query: string) =>
    request<WebSearchResponse>(`/api/web/search?q=${encodeURIComponent(query)}`),
  openPage: (url: string) =>
    request<WebOpenResponse>(`/api/web/open?url=${encodeURIComponent(url)}`),
}

export const scheduleApi = {
  importIcs: (url: string) =>
    request<{ ics: string }>(`/api/schedule/ics?url=${encodeURIComponent(url)}`),
}

export const inboxApi = {
  refresh: () => request<InboxRefreshResponse>('/api/inbox/refresh'),
}

export const dataApi = {
  status: () =>
    request<{ release: DataReleaseInfo; userPackPath: string | null }>('/api/data/status'),
  reload: () =>
    request<{ release: DataReleaseInfo; userPackPath: string | null }>('/api/data/reload', {
      method: 'POST',
    }),
}
