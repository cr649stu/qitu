import type { InboxMessage, DataReviewItem, AppState } from '../../shared/types'
import type { KbCoverage } from '../../shared/kb'
import { evaluateFreshness } from '../../shared/freshness'
import { inboxApi, kbApi } from './api'
import { makeId } from './id'

export interface DataStewardResult {
  items: DataReviewItem[]
  newMessages: InboxMessage[]
  summary: string
}

export function buildDataReviewItems(input: {
  coverage?: KbCoverage
  messages?: InboxMessage[]
  existingInbox?: InboxMessage[]
  errors?: string[]
  now?: Date
}): DataReviewItem[] {
  const now = input.now ?? new Date()
  const createdAt = now.toISOString()
  const items: DataReviewItem[] = []
  const coverage = input.coverage
  if (coverage) {
    for (const year of coverage.missingYears ?? []) {
      items.push({
        id: makeId('data-review'),
        kind: 'year-gap',
        title: `资料缺口：${year} 届推免资料未覆盖`,
        detail: `本地知识库缺少 ${year} 届推免相关资料。请等待数据包更新，或打开目标学院官网核对最新通知；系统不会自动补写知识库。`,
        createdAt,
      })
    }
    if ((coverage.missingRecommendationColleges?.length ?? 0) > 0) {
      const names = coverage.missingRecommendationColleges
        .slice(0, 6)
        .map((college) => college.collegeName)
        .join('、')
      items.push({
        id: makeId('data-review'),
        kind: 'year-gap',
        title: `保研资料覆盖：${coverage.missingRecommendationColleges.length} 个学院缺推荐资料`,
        detail: `未覆盖：${names}${coverage.missingRecommendationColleges.length > 6 ? ' 等' : ''}。`,
        createdAt,
      })
    }
    const release = coverage.dataRelease
    if (release?.verifiedAt) {
      const freshness = evaluateFreshness(
        { applicableYears: [release.currentCycleYear], verifiedAt: release.verifiedAt },
        now,
      )
      if (freshness.status === 'review-due') {
        items.push({
          id: makeId('data-review'),
          kind: 'review-due',
          title: '数据包进入待复核',
          detail: `${freshness.detail}。请核对后替换数据包；系统不会自动修改本地数据包。`,
          createdAt,
        })
      }
    }
  }

  const existing = new Set((input.existingInbox ?? []).map((message) => message.id))
  const newMessages = (input.messages ?? []).filter((message) => !existing.has(message.id))
  for (const message of newMessages.slice(0, 5)) {
    items.push({
      id: makeId('data-review'),
      kind: 'notice-update',
      title: `官网新通知：${message.title.slice(0, 80)}`,
      detail: `${message.sourceLabel ?? message.source}${message.publishedAt ? ` · ${message.publishedAt}` : ''}。已收进收件箱，待你查看。`,
      ...(message.url ? { url: message.url } : {}),
      createdAt,
    })
  }
  if (newMessages.length > 5) {
    items.push({
      id: makeId('data-review'),
      kind: 'notice-update',
      title: `另有 ${newMessages.length - 5} 条官网新通知`,
      detail: '已在收件箱中，可按分类查看。',
      createdAt,
    })
  }
  const seenErrors = new Set<string>()
  for (const error of input.errors ?? []) {
    const text = error.trim()
    if (!text || seenErrors.has(text)) continue
    seenErrors.add(text)
    items.push({
      id: makeId('data-review'),
      kind: 'source-failure',
      title: '通知来源读取失败',
      detail: text.slice(0, 500),
      createdAt,
    })
  }
  return items.slice(0, 30)
}

export async function runDataStewardCheck(
  snapshot: Pick<AppState, 'inbox'>,
): Promise<DataStewardResult> {
  const errors: string[] = []
  const [coverage, refresh] = await Promise.all([
    kbApi.coverage().catch((caught: unknown) => {
      errors.push(`知识库覆盖检查失败：${(caught as Error).message || '未知错误'}`)
      return undefined
    }),
    inboxApi.refresh().catch((caught: unknown) => {
      errors.push(`收件箱刷新失败：${(caught as Error).message || '未知错误'}`)
      return undefined
    }),
  ])
  if (refresh) errors.push(...refresh.errors)
  const messages = refresh?.messages ?? []
  const newMessages = messages.filter(
    (message) => !(snapshot.inbox ?? []).some((existing) => existing.id === message.id),
  )
  const items = buildDataReviewItems({
    coverage,
    messages,
    existingInbox: snapshot.inbox,
    errors,
  })
  return {
    items,
    newMessages,
    summary:
      items.length === 0
        ? '数据管家检查完成，没有发现需要复核的数据缺口或来源异常。'
        : `数据管家复核了 ${items.length} 项：资料缺口/待复核、官网新通知和来源异常已放入数据复核清单，知识库没有被自动修改。`,
  }
}
