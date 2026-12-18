#!/usr/bin/env node
/**
 * 构建武理保研知识库索引。
 *
 * 用法：node scripts/build-kb-index.mjs
 * 输入：kb/wut/*.md
 * 输出：data/kb-index.json（数据包的一部分；清单由 build-data-manifest.mjs 生成）
 *
 * 规则见 docs/KB_REQUIREMENTS.md：
 * - 每份 md 一个官方文档，front matter 必填字段缺失即失败；
 * - 一个 ## 小节 = 一个切片，保留完整 sectionPath；
 * - 不按固定字数机械切分，超长按自然段拆。
 */
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(scriptDir, '..')
const corpusDir = path.join(root, 'kb')
const outputDir = path.join(root, 'data')
const outputPath = path.join(outputDir, 'kb-index.json')

const DOC_TYPES = new Set(['policy', 'scheme', 'conditions', 'retest', 'list', 'notice'])
const KINDS = new Set(['official', 'derived-official', 'unofficial-sample'])
const REQUIRED = ['docId', 'title', 'graduationYear', 'docType', 'kind', 'url', 'retrievedAt', 'revision', 'archived']
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function fail(message) {
  console.error(`\n[build-kb-index] ERROR: ${message}`)
  process.exit(1)
}

function parseScalar(value) {
  const raw = value.trim()
  if (raw === 'true') return true
  if (raw === 'false') return false
  if (/^\d+$/.test(raw)) return Number(raw)
  return raw
}

function parseFrontMatter(text, file) {
  if (!text.startsWith('---\n') && !text.startsWith('---\r\n')) {
    fail(`${file}: 缺少 front matter（必须以 --- 开头）`)
  }
  const normalized = text.replace(/\r\n/g, '\n')
  const end = normalized.indexOf('\n---\n', 4)
  if (end < 0) fail(`${file}: front matter 没有结束的 ---`)
  const header = normalized.slice(4, end)
  const body = normalized.slice(end + 5)
  const meta = {}
  for (const line of header.split('\n')) {
    if (!line.trim()) continue
    const colon = line.indexOf(':')
    if (colon <= 0) fail(`${file}: 无法解析 front matter 行：${line}`)
    const key = line.slice(0, colon).trim()
    const value = line.slice(colon + 1).trim()
    if (Object.prototype.hasOwnProperty.call(meta, key)) fail(`${file}: front matter 字段重复：${key}`)
    meta[key] = parseScalar(value)
  }
  return { meta, body }
}

function loadCatalog() {
  const dataPath = path.join(root, 'data', 'qitu-data.json')
  if (!fs.existsSync(dataPath)) fail(`数据包不存在：${dataPath}。请先准备 data/qitu-data.json。`)
  const pack = JSON.parse(fs.readFileSync(dataPath, 'utf8'))
  const catalog = pack?.modules?.['wut-catalog']
  if (!catalog || !Array.isArray(catalog.colleges) || !Array.isArray(catalog.majors)) {
    fail('data/qitu-data.json 缺少 wut-catalog 模块或院校/专业数组。')
  }
  const colleges = new Map(catalog.colleges.map((college) => [college.id, college.name]))
  return {
    collegeIds: new Set(colleges.keys()),
    colleges,
    majorIds: new Set(catalog.majors.map((major) => major.id)),
  }
}

function normalizeCollegeId(value) {
  if (!value) return null
  // 需求示例使用 cs，现有目录的规范 id 是 artificial-intelligence。
  // 这里只做检索别名，不修改 wut-catalog。
  if (value === 'cs' || value === 'computer-science') return 'artificial-intelligence'
  return value
}

function validateDoc(meta, file, catalog) {
  for (const key of REQUIRED) {
    if (meta[key] === undefined || meta[key] === '') fail(`${file}: 缺少必填字段 ${key}`)
  }
  if (typeof meta.docId !== 'string' || !/^\d{4}-[a-z0-9-]+$/.test(meta.docId)) {
    fail(`${file}: docId 格式应为 {届别}-{学院}-{类型}，当前为 ${meta.docId}`)
  }
  if (!/^\d{4}$/.test(String(meta.graduationYear))) fail(`${file}: graduationYear 必须是四位数字`)
  if (!DOC_TYPES.has(meta.docType)) fail(`${file}: docType 不在允许值内：${meta.docType}`)
  if (!KINDS.has(meta.kind)) fail(`${file}: kind 不在 SourceKind 内：${meta.kind}`)
  if (!/^https?:\/\//.test(meta.url)) fail(`${file}: url 必须是 http(s) 地址`)
  if (!DATE_RE.test(meta.retrievedAt)) fail(`${file}: retrievedAt 必须是 YYYY-MM-DD`)
  if (meta.publishedAt && !DATE_RE.test(meta.publishedAt)) fail(`${file}: publishedAt 必须是 YYYY-MM-DD`)
  if (meta.verifiedAt && !DATE_RE.test(meta.verifiedAt)) fail(`${file}: verifiedAt 必须是 YYYY-MM-DD`)
  if (!Number.isInteger(meta.revision) || meta.revision < 1) fail(`${file}: revision 必须是正整数`)
  if (typeof meta.archived !== 'boolean') fail(`${file}: archived 必须是 true/false`)

  const collegeId = normalizeCollegeId(meta.collegeId)
  if (collegeId && !catalog.collegeIds.has(collegeId)) {
    fail(`${file}: collegeId 不存在于数据包 wut-catalog：${meta.collegeId}`)
  }
  const majorId = meta.majorId ? String(meta.majorId) : null
  if (majorId && !catalog.majorIds.has(majorId)) {
    fail(`${file}: majorId 不存在于数据包 wut-catalog：${majorId}`)
  }
  return { collegeId, majorId }
}

function sectionPathFor(meta, sectionTitle, catalog) {
  const collegeName = meta.schoolName
    ? meta.schoolName
    : meta.collegeId
      ? catalog.colleges.get(normalizeCollegeId(meta.collegeId)) ?? meta.collegeId
      : '武汉理工大学'
  return [collegeName, `${meta.graduationYear} 届`, sectionTitle].join(' > ')
}

function splitLongByParagraph(title, body, pathText, doc) {
  const paragraphs = body
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean)
  if (paragraphs.length <= 1) return null
  const chunks = []
  let current = ''
  for (const paragraph of paragraphs) {
    const next = current ? `${current}\n\n${paragraph}` : paragraph
    if (next.length > 1200 && current) {
      chunks.push(current)
      current = paragraph
    } else {
      current = next
    }
  }
  if (current) chunks.push(current)
  return chunks.map((text) => ({
    ...doc,
    sectionPath: pathText,
    text: `## ${title}\n${text}`,
  }))
}

function buildChunks(meta, body, catalog) {
  const normalized = body.replace(/\r\n/g, '\n').trim()
  if (!normalized) fail(`${meta.file}: 正文为空`)
  if (!/^##\s+/m.test(normalized)) fail(`${meta.file}: 正文没有 ## 小节`)
  const parts = normalized.split(/\n(?=##\s+)/)
  const chunks = []
  let index = 0
  for (const part of parts) {
    const match = part.match(/^##\s+(.+)\n?([\s\S]*)$/)
    if (!match) continue
    const title = match[1].trim()
    const sectionBody = match[2].trim()
    if (!sectionBody) fail(`${meta.file}: 小节「${title}」没有正文`)
    const pathText = sectionPathFor(meta, title, catalog)
    const doc = {
      docId: meta.docId,
      module: meta.module,
      docTitle: meta.title,
      collegeId: meta.collegeId ? normalizeCollegeId(meta.collegeId) : null,
      majorId: meta.majorId ? String(meta.majorId) : null,
      graduationYear: meta.graduationYear,
      docType: meta.docType,
      kind: meta.kind,
      url: meta.url,
      publishedAt: meta.publishedAt ?? '',
      retrievedAt: meta.retrievedAt,
      verifiedAt: meta.verifiedAt ?? meta.retrievedAt,
      archived: meta.archived,
      sectionPath: pathText,
      text: '',
      schoolName: meta.schoolName,
    }
    const fullText = `## ${title}\n${sectionBody}`
    if (fullText.length > 1200) {
      const split = splitLongByParagraph(title, sectionBody, pathText, doc)
      if (!split) fail(`${meta.file}: 小节「${title}」超过 1200 字，但没有自然段可拆`)
      for (const piece of split) {
        index += 1
        chunks.push({ ...piece, id: `${meta.docId}#${index}` })
      }
      continue
    }
    if (fullText.length < 200) {
      // 过短小节允许和下一个短节合并；这里只在当前小节与下一节都短时处理。
      // 为保持 sectionPath 可追溯，不合并到不同标题下；短节保留并明确标注。
      // 需求允许合并，但绝不跨 ## 伪造 sectionPath。
    }
    index += 1
    chunks.push({ ...doc, id: `${meta.docId}#${index}`, text: fullText })
  }
  return chunks
}

function mergeShortChunks(chunks) {
  const byDoc = new Map()
  for (const chunk of chunks) {
    const list = byDoc.get(chunk.docId) ?? []
    list.push(chunk)
    byDoc.set(chunk.docId, list)
  }
  const result = []
  for (const [docId, list] of byDoc) {
    const merged = []
    for (let index = 0; index < list.length; index += 1) {
      const chunk = { ...list[index] }
      if (chunk.text.length < 200 && index + 1 < list.length) {
        const next = list[index + 1]
        if (chunk.text.length + next.text.length <= 1200) {
          const prefix = chunk.sectionPath.split(' > ').slice(0, 2).join(' > ')
          const suffix = [chunk.sectionPath, next.sectionPath]
            .map((pathText) => pathText.split(' > ').slice(-1)[0])
            .join(' / ')
          chunk.text = `${chunk.text}\n\n${next.text}`
          chunk.sectionPath = `${prefix} > ${suffix}`
          index += 1
        }
      }
      merged.push(chunk)
    }
    // 最后一节过短时，尝试并入前一节。
    if (merged.length > 1 && merged[merged.length - 1].text.length < 200) {
      const last = merged[merged.length - 1]
      const previous = merged[merged.length - 2]
      if (previous.text.length + last.text.length <= 1200) {
        previous.text = `${previous.text}\n\n${last.text}`
        previous.sectionPath = `${previous.sectionPath} / ${last.sectionPath.split(' > ').slice(-1)[0]}`
        merged.pop()
      }
    }
    merged.forEach((chunk, index) => {
      chunk.id = `${docId}#${index + 1}`
    })
    result.push(...merged)
  }
  return result
}

function scanPii(index) {
  const text = JSON.stringify(index)
  const patterns = [
    { name: '身份证号', re: /\b\d{17}[\dXx]\b/ },
    { name: '手机号', re: /\b1[3-9]\d{9}\b/ },
    { name: '学号字段', re: /学号\s*[:：]\s*\d+/ },
  ]
  for (const pattern of patterns) {
    if (pattern.re.test(text)) fail(`索引疑似包含${pattern.name}，构建已终止`)
  }
  const forbiddenNames = ['姓名', '身份证号', '手机号', '联系方式']
  for (const word of forbiddenNames) {
    if (text.includes(word)) fail(`索引包含敏感字段名「${word}」，请先去标识`)
  }
}

function main() {
  if (!fs.existsSync(corpusDir)) fail(`语料目录不存在：${corpusDir}`)
  const catalog = loadCatalog()
  const files = []
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('_')) continue
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.name.endsWith('.md')) files.push(full)
    }
  }
  walk(corpusDir)
  files.sort()
  if (files.length === 0) fail('kb 下没有 .md 文档')

  const docs = []
  const chunks = []
  const seenDocIds = new Set()
  for (const file of files) {
    const fullPath = file
    const relative = path.relative(corpusDir, file).split(path.sep).join('/')
    const { meta, body } = parseFrontMatter(fs.readFileSync(fullPath, 'utf8'), relative)
    meta.file = relative
    meta.module = relative.startsWith('kaoyan/') ? '考研' : '保研'
    if (!['保研', '考研'].includes(meta.module)) fail(`${relative}: 无法判断资料模块`)
    if (seenDocIds.has(meta.docId)) fail(`docId 重复：${meta.docId}`)
    seenDocIds.add(meta.docId)
    const { collegeId, majorId } = validateDoc(meta, relative, catalog)
    const schoolName = meta.schoolName || (collegeId ? catalog.colleges.get(collegeId) ?? collegeId : '武汉理工大学')
    meta.schoolName = schoolName
    const docMeta = {
      docId: meta.docId,
      module: meta.module,
      title: meta.title,
      collegeId,
      collegeName: schoolName,
      schoolName,
      majorId,
      graduationYear: meta.graduationYear,
      docType: meta.docType,
      kind: meta.kind,
      url: meta.url,
      publishedAt: meta.publishedAt ?? '',
      retrievedAt: meta.retrievedAt,
      verifiedAt: meta.verifiedAt ?? meta.retrievedAt,
      revision: meta.revision,
      archived: meta.archived,
      note: meta.note ?? '',
      file: relative,
    }
    const docChunks = buildChunks({ ...meta, collegeId, schoolName }, body, catalog)
    if (docChunks.length === 0) fail(`${relative}: 没有可索引的 ## 小节`)
    docMeta.contentHash = createHash('sha256')
      .update(docChunks.map((chunk) => chunk.text).join('\n'))
      .digest('hex')
    docs.push(docMeta)
    chunks.push(...docChunks)
  }

  const index = {
    version: 1,
    generatedAt: new Date().toISOString(),
    docs,
    chunks: mergeShortChunks(chunks),
    stats: {
      docs: docs.length,
      chunks: 0,
      years: [...new Set(docs.map((doc) => doc.graduationYear))].sort(),
      colleges: [...new Set(docs.filter((doc) => doc.collegeId).map((doc) => doc.collegeId))].length,
    },
  }
  index.stats.chunks = index.chunks.length
  scanPii(index)
  fs.mkdirSync(outputDir, { recursive: true })
  fs.writeFileSync(outputPath, JSON.stringify(index), 'utf8')
  const size = fs.statSync(outputPath).size
  if (size >= 20 * 1024 * 1024) fail(`索引体积 ${size} 字节，超过 20MB 限制`)

  console.log(`[build-kb-index] docs=${docs.length} chunks=${index.chunks.length} colleges=${index.stats.colleges} years=${index.stats.years.join(',')}`)
  console.log(`[build-kb-index] output=${path.relative(root, outputPath)} size=${(size / 1024).toFixed(1)}KB`)
  for (const doc of docs) {
    const count = index.chunks.filter((chunk) => chunk.docId === doc.docId).length
    console.log(`  - ${doc.docId}  ${doc.graduationYear}  ${doc.collegeName}  ${count} chunks  ${doc.file}`)
  }
}

main()
