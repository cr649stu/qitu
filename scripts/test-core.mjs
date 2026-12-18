#!/usr/bin/env node
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outfile = path.join(root, '.tmp', 'core-test-api.mjs')
process.env.QITU_DATA_ROOT = path.join(root, 'data')

await fs.mkdir(path.dirname(outfile), { recursive: true })
await build({
  stdin: {
    contents: [
      "export { parseIcsToSchedule, sessionsOnDate, chaoxingScheduleToSessions } from './src/lib/schedule'",
      "export { getWeeklyCompletionTrend } from './src/lib/weekly'",
      "export { extractDeadline, deadlineFields } from './server/deadline'",
      "export { createBlankState } from './src/data/seed'",
      "export { isLearningTask, parseJsonObject, isPlanningGoal, buildWebFallbackQueries, sanitizeCitations } from './src/lib/agentRules'",
      "export { isDailyCheckDue, isWeeklyReviewDue, isDataStewardDue, automatedRunsToday, hasAutomationCapacity, createInitialAutomation, scheduleSignature, recordAutomationFailure, recordAutomationSuccess, isRoutineBackoffActive } from './src/lib/agentAutomation'",
      "export { searchInboxMessages } from './src/lib/inboxSearch'",
      "export { buildDataReviewItems } from './src/lib/dataSteward'",
      "export { normalizePublicWebUrl, extractReadableWebPage } from './server/web-open'",
      "export { AuthDatabase } from './server/db'",
      "export { parseNotices as parseKaoyanNotices } from './server/notice-service'",
      "export { unpackIcsUrl } from './server/ics-import'",
      "export { parseCetNoticesHtml } from './server/inbox-service'",
      "export { parseHits as parseWebSearchHits } from './server/web-search'",
      "export { parseWutNoticeList, classifyWutNotice } from './server/wut-inbox'",
      "export { evaluateFreshness, getAdmissionCycleYear, isFreshnessStale } from './shared/freshness'",
      "export { configureDataPack, reloadDataPack, getDataReleaseInfo, getDataModule, getKbIndexPath, getDataPackPath } from './server/data-pack'",
      "export { getKaoyanCatalog, getKaoyanSchoolDetail } from './server/kaoyan-service'",
      "export { searchKb, getKbCoverage, getKbDoc } from './server/kb'",
    ].join('\n'),
    resolveDir: root,
    loader: 'ts',
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile,
  logLevel: 'silent',
})

const core = await import(`${pathToFileURL(outfile).href}?t=${Date.now()}`)

test('新账号初始化：空白工作区不携带示例任务和节点', () => {
  const blank = core.createBlankState(new Date(2026, 11, 16))
  assert.ok(blank.schemaVersion >= 1)
  assert.deepEqual(blank.tasks, [])
  assert.deepEqual(blank.milestones, [])
  assert.deepEqual(blank.schedule, [])
  assert.deepEqual(blank.inbox, [])
  assert.deepEqual(blank.chat, [])
  assert.equal(blank.profile.targetYear, '2027')
})

function icsEvent(start, end, extra = '') {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Qitu//Core Test//CN',
    'BEGIN:VEVENT',
    `UID:${start}`,
    'DTSTART:' + start,
    'DTEND:' + end,
    'SUMMARY:高等数学',
    'LOCATION:1-101',
    'DESCRIPTION:教师:张老师',
    extra,
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n')
}

test('ICS 导入：单次课程保留时间、地点和日期', () => {
  const sessions = core.parseIcsToSchedule(
    icsEvent('20261217T080000', '20261217T093000'),
    new Date(2026, 11, 16, 12),
  )
  assert.equal(sessions.length, 1)
  assert.equal(sessions[0].courseName, '高等数学')
  assert.equal(sessions[0].startTime, '08:00')
  assert.equal(sessions[0].endTime, '09:30')
  assert.equal(sessions[0].location, '1-101')
  assert.deepEqual(sessions[0].dates, ['2026-12-17'])
  assert.equal(core.sessionsOnDate(sessions, '2026-12-17').length, 1)
  assert.equal(core.sessionsOnDate(sessions, '2026-12-18').length, 0)
})

test('ICS 导入：重复课程展开为多个上课日期', () => {
  const sessions = core.parseIcsToSchedule(
    icsEvent(
      '20261217T080000',
      '20261217T093000',
      'RRULE:FREQ=WEEKLY;COUNT=3',
    ),
    new Date(2026, 11, 16, 12),
  )
  assert.equal(sessions.length, 1)
  assert.deepEqual(sessions[0].dates, ['2026-12-17', '2026-12-24', '2026-12-31'])
})

test('学习通课表转换：按周次展开并保留节次时间', () => {
  const sessions = core.chaoxingScheduleToSessions({
    curriculum: {
      firstWeekDate: Date.UTC(2026, 1, 23, 0, 0, 0),
      lessonTimeConfigArray: ['08:00-08:45', '08:50-09:35'],
      maxWeek: 2,
    },
    lessons: [
      {
        lessonId: 'lesson-1',
        name: '线性代数',
        teacherName: '李老师',
        location: '2-202',
        dayOfWeek: 1,
        beginNumber: 1,
        length: 2,
        weeks: '1-2',
      },
    ],
  })
  assert.equal(sessions.length, 1)
  assert.equal(sessions[0].courseName, '线性代数')
  assert.equal(sessions[0].startTime, '08:00')
  assert.equal(sessions[0].endTime, '09:35')
  assert.deepEqual(sessions[0].dates, ['2026-02-23', '2026-03-02'])
  assert.equal(core.sessionsOnDate(sessions, '2026-02-24').length, 0)
})

test('收件箱截止日期：只接受有截止语境的未来日期', () => {
  const now = new Date(2026, 11, 16, 12)
  assert.equal(core.extractDeadline('请于2026年12月31日前完成报名并提交材料。', now), '2026-12-31')
  assert.deepEqual(core.deadlineFields('请于2026年12月31日前提交材料。', now), {
    deadline: '2026-12-31',
    deadlineSource: 'auto',
  })
  assert.equal(core.extractDeadline('页面日期：2026年12月15日。', now), undefined)
  assert.equal(core.extractDeadline('请于2026年1月1日前提交材料。', now), undefined)
  assert.equal(core.extractDeadline('请于2026年2月30日前提交材料。', now), undefined)
})

test('Agent 学习任务过滤和 JSON 提取', () => {
  assert.equal(core.isLearningTask('完成高数二重积分 10 道题'), true)
  assert.equal(core.isLearningTask('查资料'), false)
  assert.equal(core.isLearningTask('查阅目标院校官网通知'), false)
  assert.deepEqual(core.parseJsonObject('```json\n{"needsPlan":true}\n```'), { needsPlan: true })
  assert.equal(core.parseJsonObject('没有 JSON'), null)
})

test('自动例行：每日检查在 18 点后触发，每周复盘按周日晚触发', () => {
  const daily = core.createInitialAutomation([], new Date(2026, 11, 14, 10, 0))
  daily.lastRuns = { ...daily.lastRuns, dailyCheck: new Date(2026, 11, 13, 19, 0).toISOString() }
  assert.equal(core.isDailyCheckDue(daily, new Date(2026, 11, 14, 17, 59)), false)
  assert.equal(core.isDailyCheckDue(daily, new Date(2026, 11, 14, 18, 1)), true)
  assert.equal(core.isDailyCheckDue(daily, new Date(2026, 11, 15, 10, 0)), false)

  const weekly = core.createInitialAutomation([], new Date(2026, 11, 14, 10, 0))
  weekly.lastRuns = { ...weekly.lastRuns, weeklyReview: new Date(2026, 11, 14, 10, 0).toISOString() }
  assert.equal(core.isWeeklyReviewDue(weekly, new Date(2026, 11, 20, 17, 59)), false)
  assert.equal(core.isWeeklyReviewDue(weekly, new Date(2026, 11, 20, 18, 1)), true)

  const scheduled = {
    ...daily,
    dailyRunLimit: 2,
    runTimestamps: [new Date().toISOString(), new Date().toISOString()],
  }
  assert.equal(core.automatedRunsToday(scheduled), 2)
  assert.equal(core.hasAutomationCapacity(scheduled), false)
})

test('自动例行：课表签名变化能触发重排判断，自动写入默认关闭', () => {
  const session = {
    id: 'class-1',
    courseName: '高等数学',
    teacher: '张老师',
    location: '1-101',
    dayOfWeek: 1,
    startTime: '08:00',
    endTime: '09:40',
    startDate: '2026-02-23',
    endDate: '2026-06-22',
    dates: ['2026-02-23'],
    source: 'chaoxing',
  }
  const automation = core.createInitialAutomation([session], new Date(2026, 11, 16, 12))
  assert.equal(automation.autoApplyTasks, false)
  assert.equal(automation.autoApplyMilestones, false)
  assert.equal(automation.scheduleSignature, core.scheduleSignature([session]))
  assert.notEqual(
    core.scheduleSignature([session]),
    core.scheduleSignature([{ ...session, startTime: '10:00' }]),
  )
})

test('提案写入：重复确认幂等，撤销从 confirmed 迁移到 undone', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'qitu-write-test-'))
  try {
    const db = new core.AuthDatabase(dir)
    try {
      const user = db.register('write-test-user', 'password123', 'Write Test')
      const run = db.saveAgentRun(user.id, {
        goal: '写入测试',
        targetYear: 2027,
        status: 'completed',
        answer: '测试',
        stopReason: 'test',
        error: '',
        model: 'test',
        steps: [],
        evidence: [
          {
            chunkId: 'test#1',
            docId: 'test',
            title: '测试证据',
            url: 'https://example.edu.cn/test',
            sectionPath: '示例 > 资料',
            graduationYear: 2027,
            kind: 'official',
            stale: false,
            freshness: core.evaluateFreshness(
              { applicableYears: [2027], verifiedAt: '2026-12-12' },
              new Date(2026, 11, 16),
            ),
            text: '证据正文',
          },
        ],
        proposals: [
          {
            kind: 'task',
            title: '做一组测试题',
            track: 'kaoyan',
            dueDate: '2026-12-20',
            priority: 'medium',
            reason: '测试',
            evidence: [],
          },
        ],
      })
      const proposal = run.proposals[0]
      assert.equal(db.getAgentRun(user.id, run.id)?.evidence[0]?.freshness?.label, '本周期适用')
      const first = db.decideAgentProposal(user.id, proposal.id, 'confirmed', 'task-1')
      assert.equal(first.conflict, false)
      assert.equal(first.proposal?.status, 'confirmed')
      const second = db.decideAgentProposal(user.id, proposal.id, 'confirmed', 'task-2')
      assert.equal(second.conflict, true)
      assert.equal(second.proposal?.taskId, 'task-1')
      const undone = db.decideAgentProposal(user.id, proposal.id, 'undone', '')
      assert.equal(undone.conflict, false)
      assert.equal(undone.proposal?.status, 'undone')
      const repeatedUndo = db.decideAgentProposal(user.id, proposal.id, 'undone', '')
      assert.equal(repeatedUndo.conflict, true)

      const limited = db.saveAgentRun(user.id, {
        goal: '提案上限测试',
        targetYear: 2027,
        status: 'completed',
        answer: '',
        stopReason: 'test',
        error: '',
        model: 'test',
        steps: [],
        evidence: [],
        proposals: Array.from({ length: 12 }, (_, index) => ({
          kind: 'task',
          title: `上限测试任务 ${index + 1}`,
          track: 'kaoyan',
          dueDate: '2026-12-20',
          priority: 'medium',
          reason: '测试',
          evidence: [],
        })),
      })
      assert.equal(limited.proposals.length, 12)
    } finally {
      db.close()
    }
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
})

test('自动例行失败：不消费 lastRuns，设置退避；成功后清除退避', () => {
  const base = core.createInitialAutomation([], new Date(2026, 11, 16, 10, 0))
  const before = base.lastRuns.dailyCheck
  const failed = core.recordAutomationFailure(base, 'dailyCheck', new Date(2026, 11, 16, 19, 0))
  assert.equal(failed.lastRuns.dailyCheck, before)
  assert.equal(failed.failureCounts.dailyCheck, 1)
  assert.equal(core.isRoutineBackoffActive(failed, 'dailyCheck', new Date(2026, 11, 16, 19, 0, 30)), true)
  assert.equal(core.isRoutineBackoffActive(failed, 'dailyCheck', new Date(2026, 11, 16, 19, 2, 0)), false)
  const recovered = core.recordAutomationSuccess(failed, 'dailyCheck', new Date(2026, 11, 16, 20, 0))
  assert.equal(recovered.failureCounts.dailyCheck, undefined)
  assert.equal(recovered.nextAttemptAt.dailyCheck, undefined)
  assert.equal(recovered.runTimestamps.length, base.runTimestamps.length + 1)
})

test('联网搜索兜底：找通知时不被当成纯学习计划，并生成具体查询', () => {
  assert.equal(core.isPlanningGoal('帮我制定一份学习计划'), true)
  assert.equal(core.isPlanningGoal('找到数字经济相关的通知，加入到计划中'), false)
  assert.equal(core.isPlanningGoal('根据数字经济通知给我做一份学习计划'), false)
  assert.deepEqual(
    core.buildWebFallbackQueries('找到数字经济相关的通知，加入到计划中', {
      targetSchools: ['天津大学'],
    }),
    ['天津大学 数字经济 通知 官网'],
  )
  assert.deepEqual(core.buildWebFallbackQueries('帮我查最新招生简章', { schoolName: '武汉理工大学' }), [
    '武汉理工大学 最新招生简章 通知 官网',
  ])
})

test('武理收件箱分类：教务、竞赛、奖助、语言考试与结果噪声', () => {
  assert.equal(
    core.classifyWutNotice('【本科生院】关于2026年秋季学期本科教学开课相关事宜的通知'),
    'academic',
  )
  assert.equal(
    core.classifyWutNotice('【本科生院】关于组织2027年全国大学生节能减排社会实践与科技竞赛立项选题的通知'),
    'competition',
  )
  assert.equal(
    core.classifyWutNotice('关于开展第九届感恩中国近现代科学家奖助学金评选工作的通知'),
    'award',
  )
  assert.equal(
    core.classifyWutNotice('关于2026年上半年全国大学英语四、六级考试成绩查询的通知'),
    'cet',
  )
  assert.equal(core.classifyWutNotice('武汉理工大学第九届感恩中国近现代科学家奖助学金评选结果公示'), null)
  assert.equal(core.classifyWutNotice('【本科生院】关于举办第七届教师教学创新大赛现场赛的通知'), null)
})

test('武理收件箱解析：绝对/相对链接、日期和来源分类', () => {
  const html = [
    '<a class="news-row" href="http://jwc.whut.edu.cn/tzgg/202611/t20261127_1432494.shtml"><span class="date">11-27</span><span class="news-title">【本科生院】关于2026年秋季学期本科教学开课相关事宜的通知</span></a>',
    '<a href="./202611/t20261116_1432287.shtml">【本科生院】关于组织第十五届全国大学生光电设计竞赛校赛的通知</a>',
    '<a class="news-row" href="http://jwc.whut.edu.cn/tzgg/202611/t20261126_1432306.shtml"><span class="date">10-22</span><span class="news-title">【本科生院】关于2026-2027学年第一学期9-13周考试安排的通知</span></a>',
    '<a href="https://other.example.edu.cn/notice">全国大学生数学建模竞赛校赛通知</a>',
    '<a href="javascript:void(0)">全国大学生数学建模竞赛校赛通知</a>',
  ].join('')
  const notices = core.parseWutNoticeList(
    html,
    'http://jwc.whut.edu.cn/tzgg/index_1.shtml',
    'wut-jwc',
    '武汉理工大学本科生院 · 通知公告',
  )
  assert.equal(notices.length, 3)
  assert.deepEqual(notices.map((item) => item.category), ['academic', 'competition', 'academic'])
  assert.equal(notices[0].publishedAt, '2026-11-27')
  assert.equal(notices[0].title, '【本科生院】关于2026年秋季学期本科教学开课相关事宜的通知')
  assert.equal(notices[1].publishedAt, '2026-11-16')
  assert.equal(notices[1].source, 'wut-jwc')
  assert.equal(notices[2].publishedAt, '2026-10-22')
  const sen = core.parseWutNoticeList(
    '<a href="./202612/t20261216_1441873.shtml">关于组织2026年“创新杯”创新创业竞赛的通知</a><span>2026-11-20</span>',
    'http://sen.whut.edu.cn/tzgg/index.shtml',
    'wut-innovation',
    '武汉理工大学创业学院 · 通知公告',
  )
  assert.equal(sen[0]?.publishedAt, '2026-11-20')
})

test('官网通知解析：只保留同站招生类链接并去重', () => {
  const html = [
    '<a href="/info/2027/1.htm">2027年硕士研究生招生简章</a>',
    '<a href="/info/2027/1.htm">2027年硕士研究生招生简章</a>',
    '<a href="/info/2027/2.htm">创新创业项目申报</a>',
    '<a href="https://other.example/notice">硕士研究生招生公告</a>',
    '<a href="/info/2027/3.htm">2027年硕士研究生招生专业目录</a>',
  ].join('')
  const notices = core.parseKaoyanNotices(
    html,
    { id: 's999', name: '测试大学' },
    'https://example.edu.cn/index.htm',
    '2026-12-16T00:00:00.000Z',
  )
  assert.equal(notices.length, 2)
  assert.deepEqual(notices.map((item) => item.title), ['2027年硕士研究生招生简章', '2027年硕士研究生招生专业目录'])
  assert.ok(notices.every((item) => item.url.startsWith('https://example.edu.cn/')))
})

test('ICS 链接：拒绝内网地址并转换 webcal', () => {
  assert.throws(() => core.unpackIcsUrl('http://127.0.0.1/calendar.ics'), /本机或内网/)
  assert.equal(
    core.unpackIcsUrl('webcal://example.edu.cn/calendar.ics'),
    'https://example.edu.cn/calendar.ics',
  )
})

test('CET 通知解析：保留标题、原文链接和发布日期', () => {
  const html = [
    '<ul id="first_data">',
    '<li><a href="/html1/report/2609/1-1.htm" title="2026年下半年全国大学英语四、六级考试报名工作启动">详情</a>',
    '<span id="ReportIDIssueTime">2026-09-02</span></li>',
    '<li><a href="javascript:void(0)" title="无效链接">无效</a></li>',
    '<li><a href="/html1/report/2608/6-1.htm" title="2026年上半年全国大学英语四、六级考试成绩查询安排">详情</a></li>',
    '</ul>',
  ].join('')
  const notices = core.parseCetNoticesHtml(html)
  assert.equal(notices.length, 2)
  assert.equal(notices[0].title, '2026年下半年全国大学英语四、六级考试报名工作启动')
  assert.equal(notices[0].publishedAt, '2026-09-02')
  assert.match(notices[0].url, /^https:\/\//)
  assert.equal(notices[1].publishedAt, undefined)
})

test('网页搜索解析：去重、提取摘要并优先官方域名', () => {
  const html = [
    '<li class="res-list" data-result-type="normal"><h3 class="res-title"><a data-mdurl="https://blog.example.com/post">普通经验帖</a></h3><p class="res-desc">个人整理</p></li>',
    '<li class="res-list" data-result-type="normal"><h3 class="res-title"><a data-mdurl="https://admission.example.edu.cn/notice">2027年硕士研究生招生简章</a></h3><p class="res-desc">官方通知</p></li>',
    '<li class="res-list" data-result-type="normal"><h3 class="res-title"><a data-mdurl="https://admission.example.edu.cn/notice">重复结果</a></h3></li>',
  ].join('')
  const hits = core.parseWebSearchHits(html)
  assert.equal(hits.length, 2)
  assert.equal(hits[0].url, 'https://admission.example.edu.cn/notice')
  assert.equal(hits[0].official, true)
  assert.equal(hits[1].official, false)
})

function task(id, patch) {
  return {
    id,
    title: id,
    track: 'baoyan',
    dueDate: '2026-12-16',
    priority: 'medium',
    done: false,
    createdAt: new Date().toISOString(),
    ...patch,
  }
}

test('完成趋势：按完成时间统计最近 4 周并兼容旧数据', () => {
  const now = new Date()
  const localKey = (date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  const old = new Date(now)
  old.setDate(old.getDate() - 40)
  const todayKey = localKey(now)
  const oldKey = localKey(old)
  const tasks = [
    task('recent-completed', { done: true, completedAt: new Date().toISOString(), dueDate: todayKey }),
    task('legacy-done', { done: true, dueDate: todayKey }),
    task('old-done', { done: true, dueDate: oldKey }),
    task('pending', { done: false, dueDate: todayKey }),
  ]
  const trend = core.getWeeklyCompletionTrend(tasks, 4)
  assert.equal(trend.length, 4)
  assert.equal(trend[3].done, 2)
  assert.equal(
    trend.reduce((sum, item) => sum + item.done, 0),
    2,
  )
})

test('数据保鲜：当前周期、往期、下一周期和待复核判定', () => {
  const now = new Date(2026, 11, 16)
  const current = core.evaluateFreshness(
    { applicableYears: [2027], verifiedAt: '2026-12-12', publishedAt: '2026-09-01' },
    now,
  )
  assert.equal(current.status, 'current')
  assert.equal(current.reviewDueAt, '2027-09-30')
  assert.equal(core.evaluateFreshness({ applicableYears: [2026], verifiedAt: '2026-12-12' }, now).status, 'historical')
  assert.equal(core.evaluateFreshness({ applicableYears: [2028], verifiedAt: '2026-12-12' }, now).status, 'upcoming')
  assert.equal(core.evaluateFreshness({ applicableYears: [2027], verifiedAt: '2024-01-01' }, now).status, 'review-due')
  assert.equal(core.evaluateFreshness({ verifiedAt: '2026-12-12' }, now).status, 'unknown')
  assert.equal(core.getAdmissionCycleYear(new Date(2026, 8, 1)), 2027)
})

test('数据包：版本、KB 索引、考研院校元数据从 JSON 数据包加载', () => {
  const release = core.getDataReleaseInfo(new Date(2026, 11, 16))
  assert.equal(release.schemaVersion, 1)
  assert.match(release.dataVersion, /^2026\./)
  assert.equal(release.currentCycleYear, 2027)
  assert.ok(core.getKbIndexPath().endsWith(path.join('data', 'kb-index.json')))
  const catalog = core.getKaoyanCatalog()
  assert.equal(catalog.schools.length, 95)
  assert.equal(catalog.dataRelease.dataVersion, release.dataVersion)
  assert.equal(catalog.currentCycleYear, 2027)
  const stat = catalog.schoolStats.find((item) => item.schoolId === 's096')
  assert.ok(stat?.freshness?.applicableYears.length)
  const scored = catalog.schoolStats.find((item) => item.scores > 0)
  const detail = scored ? core.getKaoyanSchoolDetail(scored.schoolId) : null
  assert.ok(detail?.scores.length)
  assert.equal(detail?.scores[0]?.freshness?.applicableYears[0], detail?.scores[0]?.year)
  const coverage = core.getKbCoverage()
  assert.equal(coverage.dataRelease?.dataVersion, release.dataVersion)
  assert.ok(coverage.years.includes(2027))
})

test('数据包：用户目录有效覆盖生效，校验失败回退内置包', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'qitu-data-pack-test-'))
  try {
    const goodUserData = path.join(dir, 'good-user-data')
    await fs.mkdir(goodUserData, { recursive: true })
    await fs.cp(path.join(root, 'data'), path.join(goodUserData, 'data-pack'), { recursive: true })
    core.configureDataPack(goodUserData)
    assert.equal(core.getDataReleaseInfo().origin, 'user-pack')
    assert.match(core.getDataPackPath(), /data-pack$/)
    core.reloadDataPack(goodUserData)
    assert.equal(core.getDataReleaseInfo().origin, 'user-pack')
    core.configureDataPack(undefined)
    assert.equal(core.getDataReleaseInfo().origin, 'bundled')

    const badUserData = path.join(dir, 'bad-user-data')
    const badPack = path.join(badUserData, 'data-pack')
    await fs.mkdir(badPack, { recursive: true })
    await fs.writeFile(path.join(badPack, 'manifest.json'), '{}', 'utf8')
    core.configureDataPack(badUserData)
    const fallback = core.getDataReleaseInfo()
    assert.equal(fallback.origin, 'bundled')
    assert.match(fallback.fallbackReason ?? '', /回退/)
    core.configureDataPack(undefined)
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
})

test('收件箱检索：关键词命中、分类过滤与 Top 排序', () => {
  const messages = [
    { id: 'm1', title: '关于数字经济竞赛的通知', body: '竞赛报名信息', category: 'competition', source: 'wut-jwc', sourceLabel: '本科生院', receivedAt: '2026-12-18T00:00:00Z', read: false },
    { id: 'm2', title: '2027 国家助学金评定', body: '请查看通知', category: 'award', source: 'wut-student-affairs', sourceLabel: '学工部', receivedAt: '2026-12-17T00:00:00Z', read: false },
    { id: 'm3', title: '关于数字经济课程的通知', body: '无关正文', category: 'award', source: 'wut-jwc', sourceLabel: '本科生院', receivedAt: '2026-12-16T00:00:00Z', read: false },
  ]
  const hits = core.searchInboxMessages(messages, ['奖助评优 数字经济'], 2)
  assert.equal(hits[0].id, 'm3')
  assert.equal(core.searchInboxMessages(messages, ['数字经济'], 5).length, 2)
})

test('引用校验：移除不存在的证据编号并保留有效引用', () => {
  const result = core.sanitizeCitations('结论[1]，推测[3]，再引用[0]。', 2)
  assert.equal(result.content, '结论[1]，推测，再引用。')
  assert.deepEqual(result.removed, [3, 0])
})

test('网页正文读取：拒绝本机地址并剥离脚本和样式', () => {
  assert.equal(core.normalizePublicWebUrl('https://example.com/a'), 'https://example.com/a')
  assert.throws(() => core.normalizePublicWebUrl('http://127.0.0.1/secret'), /本机|内网/)
  assert.throws(() => core.normalizePublicWebUrl('file:///C:/秘密.txt'), /http/)
  const page = core.extractReadableWebPage('<html><head><title>示例通知</title><script>alert(1)</script></head><body><h1>通知</h1><p>正文&nbsp;内容</p><style>.x{}</style></body></html>')
  assert.equal(page.title, '示例通知')
  assert.match(page.text, /正文 内容/)
  assert.doesNotMatch(page.text, /alert|\.x/)
})

test('数据管家：缺口、新通知和来源失败进入复核清单', () => {
  const now = new Date('2026-12-18T12:00:00+08:00')
  const old = [{ id: 'old', title: '旧通知', body: '', category: 'cet', source: 'cet-official', receivedAt: '2026-12-01T00:00:00Z', read: false }]
  const fresh = [{ id: 'new', title: '2027 学院推免通知', body: '', category: 'school', source: 'target-school', sourceLabel: 'XX大学研招网', url: 'https://example.com/n', receivedAt: '2026-12-18T00:00:00Z', read: false }]
  const coverage = {
    missingYears: [2027],
    missingRecommendationColleges: [{ collegeId: 'c1', collegeName: '数字学院' }],
    dataRelease: { verifiedAt: '2025-01-01', currentCycleYear: 2027 },
  }
  const items = core.buildDataReviewItems({ coverage, messages: [...old, ...fresh], existingInbox: old, errors: ['XX大学官网解析失败'], now })
  assert.ok(items.some((item) => item.kind === 'year-gap' && item.title.includes('2027')))
  assert.ok(items.some((item) => item.kind === 'notice-update' && item.title.includes('学院推免')))
  assert.equal(items.some((item) => item.kind === 'notice-update' && item.title.includes('旧通知')), false)
  assert.ok(items.some((item) => item.kind === 'source-failure' && item.detail === 'XX大学官网解析失败'))
})

test('数据管家：每周检查计划与默认自动化开关', () => {
  const initial = core.createInitialAutomation([], new Date(2026, 11, 16, 10))
  assert.equal(initial.dataSteward, true)
  assert.equal(core.isDataStewardDue(initial, new Date(2026, 11, 16, 20)), false)
  assert.equal(core.isDataStewardDue({ ...initial, lastRuns: {} }, new Date(2026, 11, 16, 20)), true)
})

test('变更提案：operation、targetId、before 快照在数据库中往返', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'qitu-change-test-'))
  try {
    const db = new core.AuthDatabase(dir)
    try {
      const user = db.register('change-test-user', 'password123', 'Change Test')
      const before = { id: 'task-old', title: '旧任务', track: 'kaoyan', dueDate: '2026-12-20', priority: 'medium', done: false, createdAt: '2026-12-01T00:00:00Z' }
      const run = db.saveAgentRun(user.id, {
        goal: '调整测试', targetYear: 2027, status: 'completed', answer: '', stopReason: 'test', error: '', model: 'test', steps: [], evidence: [],
        proposals: [{ kind: 'task', operation: 'update', targetId: 'task-old', before, title: '新任务', track: 'kaoyan', dueDate: '2026-12-22', priority: 'high', reason: '依据', evidence: [1] }],
      })
      assert.equal(run.proposals[0].operation, 'update')
      assert.equal(run.proposals[0].targetId, 'task-old')
      assert.equal(run.proposals[0].before.title, '旧任务')
      assert.equal(db.listPendingProposals(user.id)[0].targetId, 'task-old')
      const decided = db.decideAgentProposal(user.id, run.proposals[0].id, 'confirmed', 'task-old')
      assert.equal(decided.conflict, false)
      assert.equal(decided.proposal?.operation, 'update')
    } finally { db.close() }
  } finally { await fs.rm(dir, { recursive: true, force: true }) }
})
