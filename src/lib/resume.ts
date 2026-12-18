export interface ResumeCheck {
  id: string
  label: string
  pass: boolean
  weight: number
  detail: string
}

export interface ResumeAnalysis {
  score: number
  grade: string
  checks: ResumeCheck[]
  suggestions: string[]
  matchedKeywords: string[]
}

const ROLE_KEYWORDS: Record<string, string[]> = {
  软件开发: ['Java', 'Python', 'C++', 'Go', 'SQL', '项目', '实习', '接口', '性能', '并发', '数据'],
  算法: ['Python', '模型', '训练', '数据', '算法', '论文', '竞赛', '指标', '准确率', '召回'],
  机械结构: ['SolidWorks', 'CAD', 'CATIA', '结构', '仿真', '工艺', '公差', '项目', '图纸'],
  电气自动化: ['PLC', '电路', '控制', '调试', '电气', '自动化', '项目', '现场', '故障'],
  财务审计: ['Excel', '报表', '审计', '税务', '成本', '预算', '证书', '数据', '分析'],
  供应链: ['采购', '库存', '物流', '供应商', '交付', '成本', '数据', '协调', '计划'],
  市场运营: ['用户', '增长', '活动', '转化', '数据', '内容', '渠道', '复盘', 'GMV'],
  人力资源: ['招聘', '培训', '绩效', '员工关系', '组织', '数据', '沟通', '制度'],
  材料研发: ['材料', '工艺', '实验', '表征', '电池', '仿真', '项目', '数据', '研发'],
  化工制药: ['化学', '合成', '工艺', '实验', '分析', 'GMP', '项目', '数据', '安全'],
  土木建筑: ['CAD', '施工', '结构', '图纸', 'BIM', '现场', '工程', '项目', '造价'],
  交通运输: ['运输', '物流', '调度', '路线', '数据', '项目', '现场', '协调', '成本'],
  船舶海洋: ['船舶', '轮机', '结构', '设计', '仿真', '制造', '现场', '项目', '图纸'],
  集成电路: ['Verilog', '版图', '芯片', '电路', '测试', '工艺', '仿真', '项目', '数据'],
  数据分析: ['SQL', 'Python', '数据', '指标', '分析', '可视化', '实验', '模型', '报告'],
  产品运营: ['用户', '需求', '产品', '增长', '数据', '原型', '活动', '转化', '复盘'],
  设计: ['Figma', 'PS', 'AI', '作品集', '交互', '视觉', '用户', '项目', '设计'],
  法务合规: ['合同', '合规', '知识产权', '法律', '风险', '项目', '沟通', '制度', '诉讼'],
  外语国际业务: ['英语', '法语', '翻译', '海外', '商务', '沟通', '项目', '市场', '客户'],
}

const FALLBACK_KEYWORDS = ['项目', '实习', '数据', '结果', '协作', '负责']

function keywordsFor(role: string): string[] {
  const normalized = role.trim()
  if (!normalized) return FALLBACK_KEYWORDS
  for (const [key, words] of Object.entries(ROLE_KEYWORDS)) {
    if (normalized.includes(key) || key.includes(normalized)) return words
  }
  return FALLBACK_KEYWORDS
}

export function analyzeResume(text: string, role: string): ResumeAnalysis {
  const content = text.trim()
  const keywords = keywordsFor(role)
  const lower = content.toLowerCase()
  const matchedKeywords = keywords.filter((word) => lower.includes(word.toLowerCase()))

  const checks: ResumeCheck[] = [
    {
      id: 'contact',
      label: '联系方式完整',
      pass: /1[3-9]\d{9}|[\w.+-]+@[\w-]+\.[\w.]+/.test(content),
      weight: 8,
      detail: '留下手机号和邮箱，方便 HR 直接联系。',
    },
    {
      id: 'education',
      label: '教育背景清楚',
      pass: /本科|硕士|研究生|学校|专业|GPA|排名/.test(content),
      weight: 8,
      detail: '写清学校、专业、学历、起止时间和排名/GPA。',
    },
    {
      id: 'experience',
      label: '有实习或项目经历',
      pass: /实习|项目|经历|实践|竞赛/.test(content),
      weight: 14,
      detail: '至少放 1 段实习或 1 个能讲清楚的项目。',
    },
    {
      id: 'quantified',
      label: '结果有数字',
      pass: /\d+(\.\d+)?\s*(%|％|万|千|人|个|项|次|天|小时|元|ms|QPS|qps)/.test(content) && /\d/.test(content),
      weight: 18,
      detail: '用数字说明规模、效率、增长或准确率，例如“耗时降低 30%”。',
    },
    {
      id: 'verbs',
      label: '动作动词开头',
      pass: /(负责|主导|开发|设计|搭建|优化|实现|推动|分析|落地|复现|验证)/.test(content),
      weight: 10,
      detail: '每条经历用“动词 + 事情 + 结果”开头，少用“参与了”。',
    },
    {
      id: 'keywords',
      label: `匹配「${role || '目标岗位'}」关键词`,
      pass: matchedKeywords.length >= 2,
      weight: 20,
      detail: `至少自然出现 2 个岗位关键词；当前匹配：${matchedKeywords.join('、') || '无'}。`,
    },
    {
      id: 'length',
      label: '篇幅适合一页',
      pass: content.length >= 350 && content.length <= 1800,
      weight: 10,
      detail: '应届生简历建议 1 页，中文 350—1800 字，重点前置。',
    },
    {
      id: 'empty-talk',
      label: '没有空泛自评',
      pass: content.length > 0 && !/(吃苦耐劳|性格开朗|认真负责|学习能力强|沟通能力强)/.test(content),
      weight: 12,
      detail: '删掉“吃苦耐劳/性格开朗”等空话，用事实和结果替代。',
    },
  ]

  const total = checks.reduce((sum, check) => sum + check.weight, 0)
  const earned = checks.reduce((sum, check) => sum + (check.pass ? check.weight : 0), 0)
  const score = content ? Math.round((earned / total) * 100) : 0
  const suggestions = checks.filter((check) => !check.pass).map((check) => check.detail)

  if (content && matchedKeywords.length < 3) {
    suggestions.push(`把岗位 JD 里的高频词自然嵌进经历，例如：${keywords.slice(0, 4).join('、')}。`)
  }
  if (content && !/\d/.test(content)) {
    suggestions.push('每条经历至少补一个数字：人数、规模、耗时、提升比例或业务结果。')
  }
  if (content && content.length > 1800) {
    suggestions.push('内容超过一页：先删与目标岗位无关的课程和社团，保留最强的一段经历。')
  }
  if (!content) {
    suggestions.push('先粘贴简历正文，再点“开始诊断”。')
  }

  const grade = score >= 85 ? '可以投递' : score >= 70 ? '再改一轮' : score >= 50 ? '需要重写' : '信息不足'

  return { score, grade, checks, suggestions, matchedKeywords }
}

export const resumeRolePresets = [
  '软件开发',
  '算法',
  '机械结构',
  '电气自动化',
  '财务审计',
  '供应链',
  '市场运营',
  '人力资源',
  '材料研发',
  '化工制药',
  '土木建筑',
  '交通运输',
  '船舶海洋',
  '集成电路',
  '数据分析',
  '产品运营',
  '设计',
  '法务合规',
  '外语国际业务',
]
