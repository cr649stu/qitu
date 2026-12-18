#!/usr/bin/env node
/**
 * 生成 data/manifest.json：数据包版本、核验时间和文件校验和。
 * qitu-data.json 是 canonical 数据源；kb-index.json 由 build-kb-index.mjs 生成。
 */
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dataDir = path.join(root, 'data')
const qituPath = path.join(dataDir, 'qitu-data.json')
const kbPath = path.join(dataDir, 'kb-index.json')
const manifestPath = path.join(dataDir, 'manifest.json')

function fail(message) {
  console.error(`\n[build-data-manifest] ERROR: ${message}`)
  process.exit(1)
}

if (!fs.existsSync(qituPath)) fail('缺少 data/qitu-data.json')
if (!fs.existsSync(kbPath)) fail('缺少 data/kb-index.json，请先运行 build-kb-index.mjs')

let qitu
try {
  qitu = JSON.parse(fs.readFileSync(qituPath, 'utf8'))
} catch {
  fail('data/qitu-data.json 不是有效 JSON')
}
if (
  !qitu ||
  qitu.schemaVersion !== 1 ||
  typeof qitu.dataVersion !== 'string' ||
  !qitu.dataVersion ||
  !qitu.modules
) {
  fail('data/qitu-data.json 缺少 schemaVersion/dataVersion/modules')
}

const files = {}
for (const name of ['qitu-data.json', 'kb-index.json']) {
  const bytes = fs.readFileSync(path.join(dataDir, name))
  files[name] = {
    size: bytes.byteLength,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  }
}

const manifest = {
  schemaVersion: 1,
  dataVersion: qitu.dataVersion,
  generatedAt: new Date().toISOString(),
  ...(qitu.verifiedAt ? { verifiedAt: qitu.verifiedAt } : {}),
  files,
}
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8')
console.log(
  `[build-data-manifest] dataVersion=${manifest.dataVersion} generatedAt=${manifest.generatedAt} verifiedAt=${manifest.verifiedAt ?? 'unknown'}`,
)
for (const [name, meta] of Object.entries(files)) {
  console.log(`  - ${name} ${(meta.size / 1024).toFixed(1)}KB sha256=${meta.sha256.slice(0, 12)}…`)
}
