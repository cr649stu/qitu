import { app, safeStorage } from 'electron'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type {
  AiConfigPublic,
  AiProvider,
  SaveAiConfigInput,
} from '../shared/types'

export interface AiRuntimeConfig {
  provider: AiProvider
  baseUrl: string
  model: string
  apiKey: string | null
}

interface StoredAiConfig {
  provider: AiProvider
  baseUrl: string
  model: string
  keyPayload?: string
  keyHint: string
  updatedAt: string
}

const DEFAULTS: Omit<StoredAiConfig, 'updatedAt'> = {
  provider: 'deepseek',
  baseUrl: 'https://api.deepseek.com',
  model: 'deepseek-chat',
  keyHint: '',
}

const PROVIDERS: AiProvider[] = ['deepseek', 'openai', 'custom']

function configPath(): string {
  return path.join(app.getPath('userData'), 'ai-config.json')
}

function encryptionAvailable(): boolean {
  try {
    return safeStorage.isEncryptionAvailable()
  } catch {
    return false
  }
}

function encodeSecret(secret: string): string {
  if (encryptionAvailable()) {
    return `os:${safeStorage.encryptString(secret).toString('base64')}`
  }
  // 密钥仍然只保存在本机，但此环境没有系统级加密能力，只做编码而非加密。
  return `plain:${Buffer.from(secret, 'utf8').toString('base64')}`
}

function decodeSecret(payload: string | undefined): string | null {
  if (!payload) return null
  try {
    if (payload.startsWith('os:')) {
      if (!encryptionAvailable()) return null
      return safeStorage.decryptString(Buffer.from(payload.slice(3), 'base64'))
    }
    if (payload.startsWith('plain:')) {
      return Buffer.from(payload.slice(6), 'base64').toString('utf8')
    }
    return null
  } catch (error) {
    console.error('[ai-config] failed to decrypt API key', error)
    return null
  }
}

function isProvider(value: unknown): value is AiProvider {
  return typeof value === 'string' && PROVIDERS.includes(value as AiProvider)
}

function normalizeBaseUrl(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, '')
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error('接口地址格式不正确，请填写完整的 http(s) 地址。')
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('接口地址只支持 http / https。')
  }
  return trimmed
}

async function readStoredConfig(): Promise<StoredAiConfig> {
  try {
    const raw = await fs.readFile(configPath(), 'utf8')
    const parsed = JSON.parse(raw) as Partial<StoredAiConfig>
    return {
      provider: isProvider(parsed.provider) ? parsed.provider : DEFAULTS.provider,
      baseUrl: typeof parsed.baseUrl === 'string' ? parsed.baseUrl : DEFAULTS.baseUrl,
      model: typeof parsed.model === 'string' ? parsed.model : DEFAULTS.model,
      keyPayload: typeof parsed.keyPayload === 'string' ? parsed.keyPayload : undefined,
      keyHint: typeof parsed.keyHint === 'string' ? parsed.keyHint : '',
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.error('[ai-config] failed to read config', error)
    }
    return { ...DEFAULTS, updatedAt: new Date().toISOString() }
  }
}

async function writeStoredConfig(config: StoredAiConfig): Promise<void> {
  const filePath = configPath()
  await fs.mkdir(path.dirname(filePath), { recursive: true })
  const tempPath = `${filePath}.${process.pid}.tmp`
  await fs.writeFile(tempPath, JSON.stringify(config, null, 2), 'utf8')
  try {
    await fs.rename(tempPath, filePath)
  } catch {
    await fs.rm(filePath, { force: true })
    await fs.rename(tempPath, filePath)
  }
}

export async function getPublicAiConfig(): Promise<AiConfigPublic> {
  const stored = await readStoredConfig()
  return {
    provider: stored.provider,
    baseUrl: stored.baseUrl,
    model: stored.model,
    hasApiKey: Boolean(stored.keyPayload),
    keyHint: stored.keyHint,
    encryption: stored.keyPayload
      ? stored.keyPayload.startsWith('os:')
        ? 'os'
        : 'none'
      : encryptionAvailable()
        ? 'os'
        : 'none',
  }
}

export async function saveAiConfig(input: SaveAiConfigInput): Promise<AiConfigPublic> {
  const current = await readStoredConfig()
  if (!isProvider(input.provider)) throw new Error('不支持这个模型服务商。')
  const baseUrl = normalizeBaseUrl(input.baseUrl)
  const model = input.model.trim()
  if (!model) throw new Error('请填写模型名称。')
  if (model.length > 120) throw new Error('模型名称过长。')

  let keyPayload = current.keyPayload
  let keyHint = current.keyHint

  if (input.clearApiKey) {
    keyPayload = undefined
    keyHint = ''
  } else if (typeof input.apiKey === 'string' && input.apiKey.trim()) {
    const secret = input.apiKey.trim()
    if (secret.length > 500) throw new Error('API Key 长度异常。')
    keyPayload = encodeSecret(secret)
    keyHint = secret.length > 4 ? secret.slice(-4) : secret
  }

  await writeStoredConfig({
    provider: input.provider,
    baseUrl,
    model,
    keyPayload,
    keyHint,
    updatedAt: new Date().toISOString(),
  })

  return getPublicAiConfig()
}

export async function getAiRuntimeConfig(): Promise<AiRuntimeConfig> {
  const stored = await readStoredConfig()
  return {
    provider: stored.provider,
    baseUrl: stored.baseUrl,
    model: stored.model,
    apiKey: decodeSecret(stored.keyPayload),
  }
}
