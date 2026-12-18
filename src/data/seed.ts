import { APP_SCHEMA_VERSION } from '../../shared/types'
import type { AppState, Milestone, Task } from '../../shared/types'
import { addDays } from '../lib/date'

interface SeedTask {
  id: string
  title: string
  track: Task['track']
  dueOffset: number
  priority: Task['priority']
  done?: boolean
  doneOffset?: number
}

interface SeedMilestone {
  id: string
  track: Milestone['track']
  title: string
  offset: number
  note: string
  done?: boolean
}

const SEED_TASKS: SeedTask[] = [
  {
    id: 'seed-task-baoyan-1',
    title: '更新个人简历与成绩单',
    track: 'baoyan',
    dueOffset: -2,
    priority: 'medium',
    done: true,
    doneOffset: -3,
  },
  {
    id: 'seed-task-baoyan-2',
    title: '核对学院今年的推免细则',
    track: 'baoyan',
    dueOffset: -1,
    priority: 'high',
    done: true,
    doneOffset: -2,
  },
  {
    id: 'seed-task-baoyan-3',
    title: '整理科研项目的材料与成果证明',
    track: 'baoyan',
    dueOffset: 2,
    priority: 'high',
  },
  {
    id: 'seed-task-baoyan-4',
    title: '给目标导师写第一封沟通邮件',
    track: 'baoyan',
    dueOffset: 5,
    priority: 'medium',
  },
  {
    id: 'seed-task-kaoyan-1',
    title: '完成数学真题一套并计时',
    track: 'kaoyan',
    dueOffset: 0,
    priority: 'high',
  },
  {
    id: 'seed-task-kaoyan-2',
    title: '背诵英语大小作文模板',
    track: 'kaoyan',
    dueOffset: 1,
    priority: 'medium',
  },
  {
    id: 'seed-task-kaoyan-3',
    title: '复盘近一周的错题',
    track: 'kaoyan',
    dueOffset: 3,
    priority: 'high',
  },
  {
    id: 'seed-task-kaoyan-4',
    title: '完成 2015—2020 数学真题一刷',
    track: 'kaoyan',
    dueOffset: -3,
    priority: 'high',
    done: true,
    doneOffset: -4,
  },
  {
    id: 'seed-task-jiuye-1',
    title: '按目标岗位 JD 重写简历',
    track: 'jiuye',
    dueOffset: 1,
    priority: 'high',
  },
  {
    id: 'seed-task-jiuye-2',
    title: '整理秋招投递记录',
    track: 'jiuye',
    dueOffset: -3,
    priority: 'low',
    done: true,
    doneOffset: -3,
  },
  {
    id: 'seed-task-jiuye-3',
    title: '准备行为面试的 STAR 案例',
    track: 'jiuye',
    dueOffset: 4,
    priority: 'medium',
  },
  {
    id: 'seed-task-jiuye-4',
    title: '更新作品集与项目链接',
    track: 'jiuye',
    dueOffset: -5,
    priority: 'medium',
    done: true,
    doneOffset: -6,
  },
  {
    id: 'seed-task-kaogong-1',
    title: '完成行测资料分析专项',
    track: 'kaogong',
    dueOffset: 2,
    priority: 'high',
  },
  {
    id: 'seed-task-kaogong-2',
    title: '整理申论热点素材',
    track: 'kaogong',
    dueOffset: -1,
    priority: 'medium',
    done: true,
    doneOffset: -2,
  },
  {
    id: 'seed-task-kaogong-3',
    title: '筛选 3 个可报岗位并核对条件',
    track: 'kaogong',
    dueOffset: 6,
    priority: 'high',
  },
  {
    id: 'seed-task-kaogong-4',
    title: '完成一套行测全真模考',
    track: 'kaogong',
    dueOffset: -4,
    priority: 'medium',
    done: true,
    doneOffset: -5,
  },
  {
    id: 'seed-task-kaobian-1',
    title: '收集本市事业单位招聘公告',
    track: 'kaobian',
    dueOffset: 2,
    priority: 'medium',
  },
  {
    id: 'seed-task-kaobian-2',
    title: '整理教综第一章知识框架',
    track: 'kaobian',
    dueOffset: -2,
    priority: 'medium',
    done: true,
    doneOffset: -3,
  },
  {
    id: 'seed-task-kaobian-3',
    title: '准备 10 分钟试讲片段',
    track: 'kaobian',
    dueOffset: 7,
    priority: 'medium',
  },
  {
    id: 'seed-task-kaobian-4',
    title: '核对教师资格证与普通话材料',
    track: 'kaobian',
    dueOffset: -6,
    priority: 'high',
    done: true,
    doneOffset: -7,
  },
]

const SEED_MILESTONES: SeedMilestone[] = [
  {
    id: 'seed-milestone-baoyan-1',
    track: 'baoyan',
    title: '目标院校初步筛选',
    offset: -12,
    note: '完成 A / B 档院校清单',
    done: true,
  },
  {
    id: 'seed-milestone-baoyan-2',
    track: 'baoyan',
    title: '夏令营材料初稿',
    offset: 12,
    note: '个人陈述、推荐信与成绩单',
  },
  {
    id: 'seed-milestone-baoyan-3',
    track: 'baoyan',
    title: '夏令营集中投递',
    offset: 30,
    note: '按截止时间倒排，留出补材料时间',
  },
  {
    id: 'seed-milestone-baoyan-4',
    track: 'baoyan',
    title: '预推免面试冲刺',
    offset: 68,
    note: '面试表达与导师沟通',
  },
  {
    id: 'seed-milestone-baoyan-5',
    track: 'baoyan',
    title: '推免系统填报',
    offset: 88,
    note: '志愿填报与最终确认',
  },
  {
    id: 'seed-milestone-kaoyan-1',
    track: 'kaoyan',
    title: '基础阶段复盘',
    offset: -6,
    note: '完成第一轮知识框架',
    done: true,
  },
  {
    id: 'seed-milestone-kaoyan-2',
    track: 'kaoyan',
    title: '强化阶段收尾',
    offset: 9,
    note: '查漏补缺，确定冲刺重点',
  },
  {
    id: 'seed-milestone-kaoyan-3',
    track: 'kaoyan',
    title: '第一次全真模考',
    offset: 23,
    note: '按考试时间完整走一遍',
  },
  {
    id: 'seed-milestone-kaoyan-4',
    track: 'kaoyan',
    title: '网上报名确认',
    offset: 38,
    note: '核对报考点与报考信息',
  },
  {
    id: 'seed-milestone-kaoyan-5',
    track: 'kaoyan',
    title: '初试',
    offset: 88,
    note: '提前确认考场与证件',
  },
  {
    id: 'seed-milestone-jiuye-1',
    track: 'jiuye',
    title: '求职方向定位',
    offset: -8,
    note: '确定行业与岗位的主攻方向',
    done: true,
  },
  {
    id: 'seed-milestone-jiuye-2',
    track: 'jiuye',
    title: '简历定稿',
    offset: 5,
    note: '针对目标岗位准备两个版本',
  },
  {
    id: 'seed-milestone-jiuye-3',
    track: 'jiuye',
    title: '秋招补录集中投递',
    offset: 16,
    note: '每天固定投入 45 分钟',
  },
  {
    id: 'seed-milestone-jiuye-4',
    track: 'jiuye',
    title: '模拟面试',
    offset: 26,
    note: '录屏复盘表达与节奏',
  },
  {
    id: 'seed-milestone-jiuye-5',
    track: 'jiuye',
    title: 'Offer 决策',
    offset: 48,
    note: '按成长、薪资、城市综合比较',
  },
  {
    id: 'seed-milestone-kaogong-1',
    track: 'kaogong',
    title: '考试类型确认',
    offset: -10,
    note: '确定国考 / 省考主攻方向',
    done: true,
  },
  {
    id: 'seed-milestone-kaogong-2',
    track: 'kaogong',
    title: '职位筛选与报名',
    offset: 11,
    note: '逐条核对专业与限制条件',
  },
  {
    id: 'seed-milestone-kaogong-3',
    track: 'kaogong',
    title: '行测专项突破',
    offset: 25,
    note: '资料分析、判断推理优先',
  },
  {
    id: 'seed-milestone-kaogong-4',
    track: 'kaogong',
    title: '国考笔试',
    offset: 49,
    note: '考前一周按考试时间作息',
  },
  {
    id: 'seed-milestone-kaogong-5',
    track: 'kaogong',
    title: '面试准备启动',
    offset: 78,
    note: '结构化面试与热点表达',
  },
  {
    id: 'seed-milestone-kaobian-1',
    track: 'kaobian',
    title: '意向地区筛选',
    offset: -9,
    note: '确定 2—3 个优先巡考城市',
    done: true,
  },
  {
    id: 'seed-milestone-kaobian-2',
    track: 'kaobian',
    title: '公告集中梳理',
    offset: 8,
    note: '建立公告与截止时间表',
  },
  {
    id: 'seed-milestone-kaobian-3',
    track: 'kaobian',
    title: '公基 / 教综一轮',
    offset: 34,
    note: '先搭框架，再填细节',
  },
  {
    id: 'seed-milestone-kaobian-4',
    track: 'kaobian',
    title: '事业单位联考',
    offset: 63,
    note: '确认考点与准考证信息',
  },
  {
    id: 'seed-milestone-kaobian-5',
    track: 'kaobian',
    title: '试讲模拟',
    offset: 87,
    note: '完整录制并复盘一次',
  },
]

export function createSeedState(base: Date = new Date()): AppState {
  const now = base.toISOString()

  return {
    schemaVersion: APP_SCHEMA_VERSION,
    profile: {
      name: '同学',
      school: '未填写学校',
      major: '未填写专业',
      grade: '大三',
      targetYear: String(base.getFullYear() + 1),
    },
    tasks: SEED_TASKS.filter((task) => task.track !== 'kaogong' && task.track !== 'kaobian').map((task) => ({
      id: task.id,
      title: task.title,
      track: task.track,
      dueDate: addDays(task.dueOffset, base),
      priority: task.priority,
      done: Boolean(task.done),
      createdAt: new Date(
        base.getTime() + (task.doneOffset ?? task.dueOffset) * 86_400_000,
      ).toISOString(),
    })),
    milestones: SEED_MILESTONES.filter(
      (milestone) => milestone.track !== 'kaogong' && milestone.track !== 'kaobian',
    ).map((milestone) => ({
      id: milestone.id,
      track: milestone.track,
      title: milestone.title,
      date: addDays(milestone.offset, base),
      note: milestone.note,
      done: Boolean(milestone.done),
    })),
    schedule: [],
    inbox: [],
    chat: [],
    createdAt: now,
    updatedAt: now,
  }
}

export function createBlankState(base: Date = new Date()): AppState {
  const seed = createSeedState(base)
  return {
    ...seed,
    tasks: [],
    milestones: [],
    schedule: [],
    inbox: [],
    chat: [],
  }
}
