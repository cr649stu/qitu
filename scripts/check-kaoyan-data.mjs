import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const service = require('../dist-electron/server/kaoyan-service.js')
const catalog = service.getKaoyanCatalog()
const ids = new Set()
const errors = []
let scores = 0
let policies = 0
let retests = 0
const scopes = new Map()

for (const school of catalog.schools) {
  const detail = service.getKaoyanSchoolDetail(school.id)
  if (!detail) {
    errors.push(`missing detail ${school.id}`)
    continue
  }
  for (const score of detail.scores) {
    scores += 1
    scopes.set(score.scope, (scopes.get(score.scope) ?? 0) + 1)
    if (ids.has(score.id)) errors.push(`duplicate score id ${score.id}`)
    ids.add(score.id)
    if (!score.source?.url?.startsWith('http')) errors.push(`bad score source ${score.id}`)
    if (![2024, 2025, 2026].includes(score.year)) errors.push(`bad year ${score.id}`)
  }
  for (const policy of detail.policies) {
    policies += 1
    if (ids.has(policy.id)) errors.push(`duplicate policy id ${policy.id}`)
    ids.add(policy.id)
    if (!policy.source?.url?.startsWith('http')) errors.push(`bad policy source ${policy.id}`)
  }
  for (const retest of detail.retests) {
    retests += 1
    if (ids.has(retest.id)) errors.push(`duplicate retest id ${retest.id}`)
    ids.add(retest.id)
    if (!retest.source?.url?.startsWith('http')) errors.push(`bad retest source ${retest.id}`)
  }
}

console.log({
  schools: catalog.schools.length,
  scores,
  policies,
  retests,
  scopeCounts: Object.fromEntries(scopes),
  errors: errors.length,
})
if (errors.length > 0) {
  console.log(errors.slice(0, 20))
  process.exitCode = 1
}
