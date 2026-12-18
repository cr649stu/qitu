import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { DataReleaseInfo } from '../shared/freshness'
import { getAdmissionCycleYear } from '../shared/freshness'

export const DATA_PACK_SCHEMA_VERSION = 1
const META_FILES = ['qitu-data.json', 'kb-index.json'] as const

export interface DataPackFileMeta {
  sha256: string
  size: number
}

export interface DataPackManifest {
  schemaVersion: number
  dataVersion: string
  generatedAt: string
  verifiedAt?: string
  files: Record<string, DataPackFileMeta>
}

export interface QituDataPack {
  schemaVersion: number
  dataVersion: string
  generatedAt: string
  modules: Record<string, Record<string, unknown>>
}

interface LoadedDataPack {
  root: string
  manifest: DataPackManifest
  origin: DataReleaseInfo['origin']
  pack: QituDataPack
}

let userPackRoot: string | null = null
let loaded: LoadedDataPack | null = null
let loadedConfigKey = ''
let fallbackReason: string | undefined
let loadFailure: Error | null = null

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isManifest(value: unknown): value is DataPackManifest {
  if (!isRecord(value)) return false
  if (value.schemaVersion !== DATA_PACK_SCHEMA_VERSION) return false
  if (typeof value.dataVersion !== 'string' || !value.dataVersion.trim()) return false
  if (typeof value.generatedAt !== 'string' || Number.isNaN(Date.parse(value.generatedAt))) return false
  if (!isRecord(value.files)) return false
  for (const name of META_FILES) {
    const entry = value.files[name]
    if (!isRecord(entry) || typeof entry.sha256 !== 'string' || typeof entry.size !== 'number') {
      return false
    }
  }
  return true
}

function builtinDataRoot(): string {
  if (process.env.QITU_DATA_ROOT) return path.resolve(process.env.QITU_DATA_ROOT)
  const base = typeof __dirname === 'string' ? __dirname : process.cwd()
  return path.resolve(base, '..', '..', 'data')
}

function readJson(file: string): unknown {
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

function fileMeta(file: string): DataPackFileMeta {
  const bytes = fs.readFileSync(file)
  return { size: bytes.byteLength, sha256: createHash('sha256').update(bytes).digest('hex') }
}

function loadFromDirectory(
  root: string,
  origin: DataReleaseInfo['origin'],
): { loaded?: LoadedDataPack; reason?: string } {
  let manifest: unknown
  try {
    manifest = readJson(path.join(root, 'manifest.json'))
  } catch {
    return { reason: '缺少可读取的 manifest.json' }
  }
  if (!isManifest(manifest)) return { reason: 'manifest.json 格式或 schemaVersion 不兼容' }
  for (const name of META_FILES) {
    const file = path.join(root, name)
    const expected = manifest.files[name]
    try {
      const actual = fileMeta(file)
      if (actual.sha256 !== expected.sha256 || actual.size !== expected.size) {
        return { reason: `${name} 校验和不匹配` }
      }
    } catch {
      return { reason: `缺少数据文件 ${name}` }
    }
  }
  let pack: unknown
  try {
    pack = readJson(path.join(root, 'qitu-data.json'))
  } catch {
    return { reason: 'qitu-data.json 无法解析' }
  }
  if (!isRecord(pack) || pack.schemaVersion !== DATA_PACK_SCHEMA_VERSION || !isRecord(pack.modules)) {
    return { reason: 'qitu-data.json 内容不符合数据包 schema' }
  }
  return {
    loaded: {
      root,
      manifest,
      origin,
      pack: pack as unknown as QituDataPack,
    },
  }
}

function loadActive(): LoadedDataPack {
  const configKey = `${userPackRoot ?? ''}\u0000${builtinDataRoot()}`
  if (loaded && loadedConfigKey === configKey) return loaded
  if (loadedConfigKey === configKey && loadFailure) throw loadFailure
  loaded = null
  fallbackReason = undefined
  loadFailure = null
  loadedConfigKey = configKey

  if (userPackRoot) {
    if (fs.existsSync(path.join(userPackRoot, 'manifest.json'))) {
      const user = loadFromDirectory(userPackRoot, 'user-pack')
      if (user.loaded) {
        loaded = user.loaded
        return loaded
      }
      fallbackReason = `用户数据包未通过校验（${user.reason ?? '格式不兼容'}），已回退到安装包内置数据。`
      console.warn(`[data-pack] ${fallbackReason}`)
    }
  }

  const bundled = loadFromDirectory(builtinDataRoot(), 'bundled')
  if (!bundled.loaded) {
    loadFailure = new Error(`内置数据包无法读取：${bundled.reason ?? '未知错误'}`)
    throw loadFailure
  }
  loaded = bundled.loaded
  return loaded
}

/** 由本地 API 启动时调用；用户覆盖目录为 <userData>/data-pack。 */
export function configureDataPack(dataDir?: string | null): void {
  const next = dataDir ? path.join(path.resolve(dataDir), 'data-pack') : null
  if (next === userPackRoot && loaded) return
  userPackRoot = next
  loaded = null
  loadFailure = null
  fallbackReason = undefined
}

/** 重新读取 manifest 和数据包文件；用于设置页“重新加载数据包”或测试覆盖。 */
export function reloadDataPack(dataDir?: string | null): void {
  userPackRoot = dataDir ? path.join(path.resolve(dataDir), 'data-pack') : null
  loaded = null
  loadedConfigKey = ''
  fallbackReason = undefined
  loadFailure = null
}

export function getDataModule<T = Record<string, unknown>>(name: string): T {
  const active = loadActive()
  const module = active.pack.modules[name]
  if (!module) throw new Error(`数据包缺少模块：${name}`)
  return module as T
}

export function getKbIndexPath(): string {
  return path.join(loadActive().root, 'kb-index.json')
}

export function getDataReleaseInfo(now = new Date()): DataReleaseInfo {
  const active = loadActive()
  return {
    schemaVersion: active.manifest.schemaVersion,
    dataVersion: active.manifest.dataVersion,
    generatedAt: active.manifest.generatedAt,
    ...(active.manifest.verifiedAt ? { verifiedAt: active.manifest.verifiedAt } : {}),
    origin: active.origin,
    currentCycleYear: getAdmissionCycleYear(now),
    ...(fallbackReason ? { fallbackReason } : {}),
  }
}

export function getDataPackPath(): string | null {
  return userPackRoot
}

export function readBundledDataExpected(): { dataVersion: string; generatedAt: string } | null {
  try {
    const manifest = readJson(path.join(builtinDataRoot(), 'manifest.json')) as DataPackManifest
    return { dataVersion: manifest.dataVersion, generatedAt: manifest.generatedAt }
  } catch {
    return null
  }
}
