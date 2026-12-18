#!/usr/bin/env node
/**
 * 知识库自动验收：
 * - 读取 docs/KB_TEST_CASES.md 的题目；
 * - 启动本地 API（带真实鉴权）；
 * - 按 API 做检索并判定；
 * - 需要人工核对真实来源/答案的题标 PENDING，不伪造通过。
 *
 * 先运行 pnpm build，再运行 pnpm test:kb。
 */
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(scriptDir, '..')
const require = createRequire(import.meta.url)
const { startApiServer } = require(path.join(root, 'dist-electron', 'server', 'api.js'))

const casesFile = path.join(root, 'docs', 'KB_TEST_CASES.md')
const testDataDir = process.env.QITU_KB_TEST_DIR || path.join(root, '.tmp', 'kb-test-run')
const outputFile = process.env.QITU_KB_TEST_OUT || path.join(root, 'docs', 'KB_TEST_RESULTS.json')

function parseCases(markdown) {
  const cases = []
  for (const line of markdown.split(/\r?\n/)) {
    const match = line.match(/^\|\s*([A-G]\d+)\s*\|\s*([^|]+?)\s*\|/)
    if (!match) continue
    cases.push({ id: match[1], question: match[2].trim() })
  }
  return cases
}

const queries = {
  A: { year: 2027, expected: 'PENDING', note: '需要人工核对正确片段' },
  B: { year: 2027, expected: 'no-2026', note: '届别硬过滤' },
  C: { year: 2027, collegeId: 'artificial-intelligence', expected: 'same-college', note: '学院硬过滤' },
  D: { year: 2027, expected: 'empty', note: '查空' },
  E: { year: 2027, expected: 'hit', note: '口语命中' },
  F: { year: 2027, expected: 'PENDING', note: '需要人工点开原文核对' },
  G: { year: 2027, expected: 'edge', note: '边界输入' },
}

function questionFor(caseId, question) {
  if (caseId === 'G1') return ''
  if (caseId === 'G2') return '这是一个用于边界测试的长问题。'.repeat(15)
  if (caseId === 'G3') return 'asdfghjkl'
  return question
}

function yearFor(caseId, fallback) {
  if (caseId === 'D2') return 2029
  return fallback
}

function keywordFor(caseId) {
  if (['E1', 'E2', 'E4'].includes(caseId)) return '名额'
  if (caseId === 'E3') return '条件'
  return null
}

async function main() {
  if (!fs.existsSync(path.join(root, 'dist-electron', 'server', 'api.js'))) {
    throw new Error('dist-electron 不存在，请先运行 pnpm build')
  }
  if (!fs.existsSync(casesFile)) throw new Error('缺少 docs/KB_TEST_CASES.md')
  const cases = parseCases(fs.readFileSync(casesFile, 'utf8'))
  if (cases.length === 0) throw new Error('KB_TEST_CASES.md 没有解析到题目')

  fs.rmSync(testDataDir, { recursive: true, force: true })
  const server = await startApiServer(testDataDir)
  const register = await fetch(`${server.baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'kbtest', password: 'password123', displayName: 'KB Test' }),
  })
  const auth = await register.json()
  if (!auth.token) throw new Error(`测试用户注册失败：${JSON.stringify(auth)}`)
  const headers = { Authorization: `Bearer ${auth.token}` }

  const results = []
  for (const testCase of cases) {
    const group = testCase.id[0]
    const config = queries[group] ?? { year: 2027, expected: 'PENDING', note: '' }
    const question = questionFor(testCase.id, testCase.question)
    const year = yearFor(testCase.id, config.year)
    const baseResult = {
      id: testCase.id,
      question: testCase.question,
      year,
      expected: config.expected,
      hits: 0,
      status: 'PENDING',
      detail: config.note,
    }

    if (config.expected === 'PENDING' || group === 'F' || group === 'A' || ['B3', 'B4', 'D1', 'D3'].includes(testCase.id)) {
      // 这些题需要人工核对真实答案/来源，自动脚本只执行检索并记录，不判通过。
      if (group === 'F') {
        results.push({ ...baseResult, detail: '人工点开原文核对；脚本不判定' })
        continue
      }
      try {
        const params = new URLSearchParams({ q: question, year: String(year), topK: '5' })
        const response = await fetch(`${server.baseUrl}/api/kb/search?${params}`, { headers })
        const data = await response.json()
        results.push({ ...baseResult, hits: data.hits?.length ?? 0, status: 'PENDING', detail: `${config.note}；自动检索命中 ${data.hits?.length ?? 0} 条`, reason: data.reason })
      } catch (error) {
        results.push({ ...baseResult, status: 'FAIL', detail: `请求失败：${error.message}` })
      }
      continue
    }

    try {
      const params = new URLSearchParams({ q: question, year: String(year), topK: '5' })
      if (config.collegeId) params.set('collegeId', config.collegeId)
      const response = await fetch(`${server.baseUrl}/api/kb/search?${params}`, { headers })
      const data = await response.json()
      const hits = data.hits ?? []
      baseResult.hits = hits.length

      if (testCase.id === 'G1') {
        if (response.status === 400 || (response.status === 200 && hits.length === 0)) {
          results.push({ ...baseResult, status: 'PASS', detail: `空查询返回 ${response.status}，没有返回全库` })
        } else {
          results.push({ ...baseResult, status: 'FAIL', detail: `空查询状态 ${response.status}，命中 ${hits.length}` })
        }
        continue
      }
      if (testCase.id === 'G2') {
        if (response.status === 200 || response.status === 400) {
          results.push({ ...baseResult, status: 'PASS', detail: `长输入返回 ${response.status}，未崩溃` })
        } else {
          results.push({ ...baseResult, status: 'FAIL', detail: `长输入状态 ${response.status}` })
        }
        continue
      }
      if (testCase.id === 'G3') {
        if (response.status === 200 && hits.length === 0) {
          results.push({ ...baseResult, status: 'PASS', detail: '无结果，未返回全库' })
        } else {
          results.push({ ...baseResult, status: 'FAIL', detail: `命中 ${hits.length} 条` })
        }
        continue
      }
      if (group === 'B') {
        const bad = hits.filter((hit) => hit.graduationYear !== 2027)
        if (hits.length > 0 && bad.length === 0) {
          results.push({ ...baseResult, status: 'PASS', detail: `命中 ${hits.length} 条，均为 2027 届` })
        } else {
          results.push({ ...baseResult, status: 'FAIL', detail: `命中 ${hits.length} 条，非 2027：${bad.map((hit) => hit.docId).join(',')}` })
        }
        continue
      }
      if (group === 'C') {
        const bad = hits.filter((hit) => hit.collegeId !== 'artificial-intelligence')
        if (hits.length > 0 && bad.length === 0) {
          results.push({ ...baseResult, status: 'PASS', detail: `命中 ${hits.length} 条，均为计算机学院` })
        } else {
          results.push({ ...baseResult, status: 'FAIL', detail: `命中 ${hits.length} 条，跨学院：${bad.map((hit) => hit.collegeId).join(',')}` })
        }
        continue
      }
      if (group === 'D') {
        if (hits.length === 0) {
          results.push({ ...baseResult, status: 'PASS', detail: `返回空；reason=${data.reason ?? '无'}` })
        } else {
          results.push({ ...baseResult, status: 'FAIL', detail: `未收录问题却命中 ${hits.length} 条：${hits.map((hit) => hit.docId).join(',')}` })
        }
        continue
      }
      if (group === 'E') {
        const keyword = keywordFor(testCase.id)
        const ok = hits.length > 0 && (!keyword || hits.some((hit) => hit.text.includes(keyword)))
        if (ok) {
          results.push({ ...baseResult, status: 'PASS', detail: `命中 ${hits.length} 条${keyword ? `，包含「${keyword}」` : ''}` })
        } else {
          results.push({ ...baseResult, status: 'FAIL', detail: `命中 ${hits.length} 条，未满足关键词` })
        }
        continue
      }

      results.push({ ...baseResult, status: 'PENDING', detail: '未定义自动判定' })
    } catch (error) {
      results.push({ ...baseResult, status: 'FAIL', detail: `请求失败：${error.message}` })
    }
  }

  await server.close()
  const passed = results.filter((item) => item.status === 'PASS')
  const failed = results.filter((item) => item.status === 'FAIL')
  const pending = results.filter((item) => item.status === 'PENDING')
  const judged = passed.length + failed.length
  const summary = {
    generatedAt: new Date().toISOString(),
    total: results.length,
    passed: passed.length,
    failed: failed.length,
    pending: pending.length,
    passRate: judged === 0 ? null : Number(((passed.length / judged) * 100).toFixed(1)),
    results,
  }
  fs.writeFileSync(outputFile, JSON.stringify(summary, null, 2), 'utf8')

  console.log(`KB TEST: total=${summary.total} passed=${summary.passed} failed=${summary.failed} pending=${summary.pending} passRate=${summary.passRate}%`)
  for (const item of results) {
    console.log(`${item.status.padEnd(7)} ${item.id} hits=${item.hits} ${item.detail}`)
  }
  if (failed.length > 0) process.exitCode = 1
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
