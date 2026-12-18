const RESEARCH_TASK_TARGET =
  /官网|通知|公告|简章|章程|政策|细则|目录|分数线|报录比|研招网|专栏|原文|链接|招生信息|复试要求|复试细则|考试科目|参考书目|考试大纲|推免信息|学院信息|院校信息|目标院校|目标学校|学院官网/
const RESEARCH_TASK_VERB = /查阅|查询|查找|查看|查|检索|搜索|搜集|收集|整理|核对|确认|核实|关注|调研|了解|研究|浏览|寻找|找/
const NON_LEARNING_TASK_PATTERN =
  /查资料|查阅|查询|检索|查找|搜索|发邮件|邮件|联系导师|报名|投递|申请材料|证明材料|个人陈述|简历|作品集|收集信息|调研|整理.{0,8}(?:证明|材料|通知|政策|简章|目录)/

export function isResearchOnlyTask(title: string): boolean {
  return RESEARCH_TASK_TARGET.test(title) && RESEARCH_TASK_VERB.test(title)
}

export function isLearningTask(title: string): boolean {
  return !NON_LEARNING_TASK_PATTERN.test(title) && !isResearchOnlyTask(title)
}

export function isPlanningGoal(value: string): boolean {
  if (
    !/学习计划|学习安排|复习计划|每日计划|今天学|今日学|接下来.{0,8}(?:天|周)|行动清单|计划调整|调整.{0,4}计划|完成情况|怎么学|长期计划|学习任务/.test(
      value,
    )
  ) {
    return false
  }
  // “根据通知/官网/招生信息做计划”仍要先查外部证据，不能当作纯学习规划。
  return !/通知|公告|简章|政策|分数线|官网|消息|资料|检索|搜索|查找|查一下|查一查|找一下|找找|有哪些|是什么|多少/.test(
    value,
  )
}

export function buildWebFallbackQueries(
  goal: string,
  context: { targetSchools?: string[]; schoolName?: string } = {},
): string[] {
  const topic = goal
    .replace(/帮我|请|帮忙|想要|想|需要|找到|寻找|查找|查询|搜索|检索|收集|整理|找|查|相关的|相关|有关|关于/g, ' ')
    .replace(/加入到计划中|加入到计划|加入计划|加入|计划中|计划里|计划|里面|然后|并且|并/g, ' ')
    .replace(/的通知|通知|公告|信息|内容|资料/g, ' ')
    .replace(/的/g, ' ')
    .replace(/[，。！？!?；;、,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const cleaned = topic.slice(0, 60)
  const schools = [...new Set((context.targetSchools ?? []).map((item) => item.trim()).filter(Boolean))]
  if (schools.length === 0 && context.schoolName?.trim()) schools.push(context.schoolName.trim())
  const queries: string[] = []
  for (const school of schools.slice(0, 2)) {
    const prefix = cleaned.includes(school) ? '' : `${school} `
    queries.push(`${prefix}${cleaned || '最新'} 通知 官网`.slice(0, 140))
  }
  if (queries.length === 0) {
    queries.push(`${cleaned || goal.slice(0, 60)} 通知 官网`.slice(0, 140))
  }
  return [...new Set(queries)].slice(0, 2)
}

export function sanitizeCitations(
  content: string,
  evidenceCount: number,
): { content: string; removed: number[] } {
  const removed: number[] = []
  const cleaned = content.replace(/\[(\d+)\]/g, (marker, rawIndex: string) => {
    const index = Number(rawIndex)
    if (index >= 1 && index <= evidenceCount) return marker
    removed.push(index)
    return ''
  })
  return { content: cleaned, removed }
}

export function parseJsonObject(content: string): unknown {
  const start = content.indexOf('{')
  const end = content.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    return JSON.parse(content.slice(start, end + 1))
  } catch {
    return null
  }
}
