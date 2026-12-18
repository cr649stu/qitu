/**
 * 核验已收录的官方来源链接是否可访问。
 * 先运行 `pnpm build:main`，再运行 `pnpm check:sources`。
 */
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { getCatalog, getCollegeDetail, getCompetitions } = require('../dist-electron/server/wut-service.js')

const sources = new Map()

function addSource(source) {
  if (!source?.url) return
  sources.set(source.id, source)
}

const catalog = getCatalog()
for (const college of catalog.colleges) {
  const detail = getCollegeDetail(college.id)
  if (!detail) continue
  detail.rules.forEach((rule) => {
    addSource(rule.source)
    if (rule.candidateListUrl) {
      addSource({
        id: `${rule.collegeId}-${rule.graduationYear}-list`,
        title: `${rule.collegeId} ${rule.graduationYear} 公示名单`,
        url: rule.candidateListUrl,
        publisher: '学院公示名单',
        kind: 'official',
      })
    }
  })
  detail.scoreReferences.forEach((score) => addSource(score.source))
  detail.destinationSamples.forEach((sample) => {
    addSource({
      id: `destination-${sample.id}`,
      title: sample.title,
      url: sample.url,
      publisher: sample.publisher,
      kind: 'unofficial-sample',
    })
  })
}

const competitionData = getCompetitions()
competitionData.competitions.forEach((competition) => {
  if (competition.registration?.sourceUrl) {
    addSource({
      id: `competition-${competition.id}`,
      title: competition.name,
      url: competition.registration.sourceUrl,
      publisher: '赛事报名来源',
      kind: 'official',
    })
  }
})

const entries = [...sources.values()]
const failures = []

for (const source of entries) {
  try {
    const response = await fetch(source.url, {
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/152 Safari/537.36',
        Accept: 'text/html,application/pdf,*/*',
      },
      signal: AbortSignal.timeout(15000),
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    console.log(`OK   ${source.id} → ${response.status}`)
  } catch (error) {
    failures.push({ source, error })
    console.error(`FAIL ${source.id} → ${error.message}`)
    console.error(`     ${source.url}`)
  }
}

console.log(`\n${entries.length - failures.length}/${entries.length} sources reachable`)
if (failures.length > 0) process.exitCode = 1
