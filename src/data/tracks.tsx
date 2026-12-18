import type { LucideIcon } from 'lucide-react'
import {
  BarChart3,
  BookMarked,
  Building2,
  BriefcaseBusiness,
  CalendarDays,
  ClipboardCheck,
  FileText,
  GraduationCap,
  Landmark,
  LineChart,
  ListChecks,
  Mail,
  MapPin,
  MessageSquare,
  Mic,
  Newspaper,
  NotebookPen,
  Presentation,
  Radar,
  Scale,
  Search,
  Target,
  type LucideProps,
} from 'lucide-react'
import type { TrackKey } from '../../shared/types'

export interface TrackTool {
  id: string
  name: string
  description: string
  icon: LucideIcon
  status: 'soon'
}

export interface TrackResource {
  label: string
  source: string
  note: string
}

export interface TrackConfig {
  key: TrackKey
  index: string
  name: string
  english: string
  shortLabel: string
  tagline: string
  description: string
  keywords: string[]
  accent: string
  accentSoft: string
  accentDeep: string
  accentRgb: string
  icon: LucideIcon
  tools: TrackTool[]
  resources: TrackResource[]
  quickPrompts: string[]
}

export const TRACKS: TrackConfig[] = [
  {
    key: 'baoyan',
    index: '01',
    name: '保研',
    english: 'RECOMMENDATION',
    shortLabel: '推免',
    tagline: '把三年的积累，讲成一个值得选择的故事。',
    description:
      '围绕绩点排名、科研竞赛与院校投递，把零散优势整理成一条从材料准备到系统填报的完整路线。',
    keywords: ['绩点排名', '科研竞赛', '院校投递'],
    accent: '#2f6d5a',
    accentSoft: '#e7f0ea',
    accentDeep: '#1e4a3c',
    accentRgb: '47 109 90',
    icon: GraduationCap,
    tools: [
      {
        id: 'school-compare',
        name: '院校对比台',
        description: '按专业方向、院校层次与往年去向横向比较，减少信息差。',
        icon: Scale,
        status: 'soon',
      },
      {
        id: 'email-studio',
        name: '套磁邮件工坊',
        description: '结合导师研究方向，起草克制、具体、有信息量的第一封邮件。',
        icon: Mail,
        status: 'soon',
      },
      {
        id: 'material-check',
        name: '材料核对单',
        description: '成绩单、推荐信、个人陈述与证明材料，一次查漏补缺。',
        icon: ClipboardCheck,
        status: 'soon',
      },
      {
        id: 'interview-bank',
        name: '面试素材库',
        description: '把科研经历拆成可复用的 STAR 回答，提前练习追问。',
        icon: MessageSquare,
        status: 'soon',
      },
    ],
    resources: [
      {
        label: '推免政策与时间轴',
        source: '研招网 / 本校教务',
        note: '每年 8—9 月以当年通知为准',
      },
      {
        label: '目标院系招生说明',
        source: '各校研究生院',
        note: '重点核对专业目录与导师方向',
      },
      {
        label: '往年去向参考',
        source: '学院公示 / 学长学姐',
        note: '只作参考，不替代官方信息',
      },
    ],
    quickPrompts: [
      '帮我盘点保研材料，按优先级列出还缺什么。',
      '给我一个夏令营投递的 30 天准备计划。',
      '帮我对比目标院校，并说明需要核实的信息。',
    ],
  },
  {
    key: 'kaoyan',
    index: '02',
    name: '考研',
    english: 'POSTGRAD EXAM',
    shortLabel: '统考',
    tagline: '把漫长备考，拆成今天就能完成的一页。',
    description:
      '从目标院校与考试科目出发，管理阶段计划、真题复盘与模考节奏，让每天的努力都有坐标。',
    keywords: ['目标院校', '阶段复习', '真题复盘'],
    accent: '#355c9a',
    accentSoft: '#e8eef8',
    accentDeep: '#244271',
    accentRgb: '53 92 154',
    icon: BookMarked,
    tools: [
      {
        id: 'school-intel',
        name: '院校情报卡',
        description: '汇总专业目录、复试线、报录比等关键指标，形成一页对比。',
        icon: BarChart3,
        status: 'soon',
      },
      {
        id: 'study-calendar',
        name: '备考日历',
        description: '按基础、强化、冲刺阶段自动排布复习节奏与里程碑。',
        icon: CalendarDays,
        status: 'soon',
      },
      {
        id: 'mistake-book',
        name: '错题本',
        description: '按科目与错误类型归档，定期回看真正拖后腿的题目。',
        icon: NotebookPen,
        status: 'soon',
      },
      {
        id: 'mock-review',
        name: '模考分析',
        description: '记录分数、时间分配与失分原因，让下一次模考有明确目标。',
        icon: LineChart,
        status: 'soon',
      },
    ],
    resources: [
      {
        label: '招生简章与专业目录',
        source: '目标院校研究生院',
        note: '9 月前后集中发布，注意参考书目变化',
      },
      {
        label: '历年复试线与报录比',
        source: '院校官网 / 研招网',
        note: '区分学硕与专硕，至少看近三年',
      },
      {
        label: '考试大纲',
        source: '教育部教育考试院',
        note: '公共课与专业课分别核对',
      },
    ],
    quickPrompts: [
      '根据我的进度，安排未来 7 天的复习任务。',
      '数学总是做不完，帮我调整做题节奏。',
      '帮我设计一次全真模考后的复盘流程。',
    ],
  },
  {
    key: 'jiuye',
    index: '03',
    name: '就业',
    english: 'CAREER',
    shortLabel: '求职',
    tagline: '从经历到 offer，找到属于你的叙事。',
    description:
      '把简历、投递与面试当作一个持续迭代的项目，用看板管理节奏，用复盘提高每一次成功率。',
    keywords: ['简历打磨', '投递管理', '面试复盘'],
    accent: '#b26a2e',
    accentSoft: '#f7ece0',
    accentDeep: '#7e4a20',
    accentRgb: '178 106 46',
    icon: BriefcaseBusiness,
    tools: [
      {
        id: 'resume-review',
        name: '简历诊断',
        description: '对照目标岗位 JD，找出经历表达与关键词的缺口。',
        icon: FileText,
        status: 'soon',
      },
      {
        id: 'application-board',
        name: '投递看板',
        description: '从已投递到 offer，用阶段视图管理每一家公司的进度。',
        icon: ListChecks,
        status: 'soon',
      },
      {
        id: 'star-cases',
        name: '面试案例库',
        description: '把项目与实习经历整理成可讲述、可追问的 STAR 故事。',
        icon: MessageSquare,
        status: 'soon',
      },
      {
        id: 'offer-compare',
        name: 'Offer 对比器',
        description: '从成长、薪资、城市与稳定性四个维度比较选择。',
        icon: Scale,
        status: 'soon',
      },
    ],
    resources: [
      {
        label: '目标行业岗位 JD',
        source: '招聘平台 / 企业官网',
        note: '提炼高频能力关键词，反向修改简历',
      },
      {
        label: '校园招聘日历',
        source: '学校就业中心',
        note: '关注宣讲会、网申截止与笔试时间',
      },
      {
        label: '三方协议与劳动合同',
        source: '学校就业指导中心',
        note: '签约前核对违约条款与档案去向',
      },
    ],
    quickPrompts: [
      '按我的专业，帮我给一版简历优化建议。',
      '帮我把这段经历改写成 STAR 面试案例。',
      '拿到两个 offer 时，我该按什么维度比较？',
    ],
  },
  {
    key: 'kaogong',
    index: '04',
    name: '考公',
    english: 'CIVIL SERVICE',
    shortLabel: '公务员',
    tagline: '在确定性的赛道上，做更确定的准备。',
    description:
      '从公告解读、职位筛选到行测申论训练，把庞杂的考试信息收敛成一条可执行的备考路径。',
    keywords: ['公告选岗', '行测申论', '套题冲刺'],
    accent: '#a7473b',
    accentSoft: '#f8e9e5',
    accentDeep: '#742e26',
    accentRgb: '167 71 59',
    icon: Landmark,
    tools: [
      {
        id: 'job-filter',
        name: '职位筛选器',
        description: '按专业、政治面貌、基层年限与地区过滤可报岗位。',
        icon: Search,
        status: 'soon',
      },
      {
        id: 'xingce-drill',
        name: '行测专项',
        description: '记录各模块正确率与用时，优先补最短的那块板。',
        icon: Target,
        status: 'soon',
      },
      {
        id: 'shenlun-bank',
        name: '申论素材库',
        description: '按主题积累规范表达、案例与对策，避免考前临时拼凑。',
        icon: Newspaper,
        status: 'soon',
      },
      {
        id: 'interview-room',
        name: '结构化面试',
        description: '用真题练习审题、分层与表达，建立稳定的答题框架。',
        icon: Mic,
        status: 'soon',
      },
    ],
    resources: [
      {
        label: '国考 / 省考公告',
        source: '国家公务员局 / 各省人事考试网',
        note: '报名条件与专业目录以公告附件为准',
      },
      {
        label: '职位表',
        source: '官方发布附件',
        note: '用专业、政治面貌、基层年限交叉筛选',
      },
      {
        label: '考试大纲与真题',
        source: '官方 / 正规出版物',
        note: '申论评分要求以当次考试说明为准',
      },
    ],
    quickPrompts: [
      '帮我梳理行测各模块的提分优先级。',
      '给我一个 4 周申论素材积累方法。',
      '选岗时应该重点核对哪些限制条件？',
    ],
  },
  {
    key: 'kaobian',
    index: '05',
    name: '考编',
    english: 'PUBLIC INSTITUTION',
    shortLabel: '事业编',
    tagline: '稳定不是终点，适合才是。',
    description:
      '覆盖事业单位、教师招聘等方向，跟踪公告、匹配岗位、准备笔试与面试，建立自己的巡考地图。',
    keywords: ['公告巡考', '岗位匹配', '试讲面试'],
    accent: '#6a5a8e',
    accentSoft: '#efebf6',
    accentDeep: '#473c63',
    accentRgb: '106 90 142',
    icon: Building2,
    tools: [
      {
        id: 'notice-radar',
        name: '公告雷达',
        description: '按地区与岗位类型收藏公告，避免错过报名窗口。',
        icon: Radar,
        status: 'soon',
      },
      {
        id: 'post-match',
        name: '岗位匹配',
        description: '对照学历、专业、资格证书与户籍要求，判断是否可报。',
        icon: MapPin,
        status: 'soon',
      },
      {
        id: 'jiao-zong',
        name: '教综背诵卡',
        description: '用间隔复习管理教育学、心理学与法规的高频考点。',
        icon: BookMarked,
        status: 'soon',
      },
      {
        id: 'demo-class',
        name: '试讲练习室',
        description: '按 10 分钟结构拆解导入、新授、练习与总结。',
        icon: Presentation,
        status: 'soon',
      },
    ],
    resources: [
      {
        label: '事业单位招聘公告',
        source: '各地人社局 / 人事考试网',
        note: '看清编制性质、服务期与最低学历',
      },
      {
        label: '岗位专业目录',
        source: '招考单位附件',
        note: '专业名称不确定时，务必电话确认',
      },
      {
        label: '教师招聘公告',
        source: '教育局官网',
        note: '教师资格证与普通话等级要求要提前核对',
      },
    ],
    quickPrompts: [
      '帮我制定教综 / 公基的一轮复习框架。',
      '10 分钟试讲怎么安排结构？',
      '事业单位公告里有哪些容易忽略的条件？',
    ],
  },
]

export const REMOVED_TRACK_KEYS = ['kaogong', 'kaobian'] as const

export const VISIBLE_TRACKS = TRACKS.filter(
  (track) => !REMOVED_TRACK_KEYS.includes(track.key as (typeof REMOVED_TRACK_KEYS)[number]),
)

export function isVisibleTrack(key: TrackKey): boolean {
  return !REMOVED_TRACK_KEYS.includes(key as (typeof REMOVED_TRACK_KEYS)[number])
}

export const TRACK_MAP = Object.fromEntries(TRACKS.map((track) => [track.key, track])) as Record<
  TrackKey,
  TrackConfig
>

export function getTrack(key: TrackKey): TrackConfig {
  return TRACK_MAP[key]
}

/** 便于把配置里的 Lucide 图标作为普通组件渲染。 */
export function TrackGlyph({
  icon: Icon,
  ...props
}: { icon: LucideIcon } & LucideProps) {
  return <Icon {...props} />
}
