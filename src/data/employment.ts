export type EmploymentJobType = 'campus'

export interface MajorCompany {
  name: string
  officialUrl: string
  careersUrl: string
  info: string
}

export interface MajorCompanyGroup {
  major: string
  intro: string
  companies: MajorCompany[]
}

export interface EmploymentJob {
  id: string
  company: string
  title: string
  type: EmploymentJobType
  city: string
  majors: string[]
  batch: string
  sourceName: string
  sourceUrl: string
  note: string
}

export interface RecruitmentMonth {
  month: number
  label: string
  phase: string
  actions: string[]
  audience: string
}

/**
 * 岗位是「方向入口」，不是冻结的实时职位快照。
 * 具体在招岗位、工作地点、截止时间以企业校招官网为准。
 */
export const employmentJobs: EmploymentJob[] = [
  {
    id: 'huawei-software',
    company: '华为',
    title: '软件开发工程师',
    type: 'campus',
    city: '深圳 / 武汉',
    majors: ['计算机', '软件', '电子', '自动化'],
    batch: '2027 届校招',
    sourceName: '华为校园招聘',
    sourceUrl: 'https://career.huawei.com/reccampportal/portal5/campus-recruitment.html',
    note: '研发类方向；具体部门、岗位与笔试安排以官网为准。',
  },
  {
    id: 'huawei-algo',
    company: '华为',
    title: '算法工程师',
    type: 'campus',
    city: '深圳 / 北京',
    majors: ['计算机', '数学', '自动化', '电子'],
    batch: '2027 届校招',
    sourceName: '华为校园招聘',
    sourceUrl: 'https://career.huawei.com/reccampportal/portal5/campus-recruitment.html',
    note: '算法/数据方向；不同产品线要求不同，投递前核对岗位 JD。',
  },
  {
    id: 'byd-battery',
    company: '比亚迪',
    title: '电池研发工程师',
    type: 'campus',
    city: '深圳 / 武汉',
    majors: ['材料', '化学', '车辆', '机械'],
    batch: '2027 届校招',
    sourceName: '比亚迪招聘',
    sourceUrl: 'https://job.byd.com/',
    note: '电池、材料与整车研发方向；以官网在招岗位为准。',
  },
  {
    id: 'ymtc-process',
    company: '长江存储',
    title: '工艺工程师',
    type: 'campus',
    city: '武汉',
    majors: ['微电子', '材料', '物理', '化学'],
    batch: '2027 届校招',
    sourceName: '长江存储招聘',
    sourceUrl: 'https://ymtc.zhiye.com/',
    note: '半导体工艺方向；武汉本地岗位，适合关注芯片制造的同学。',
  },
  {
    id: 'dongfeng-icv',
    company: '东风汽车',
    title: '智能网联研发',
    type: 'campus',
    city: '武汉',
    majors: ['车辆', '自动化', '计算机', '电子'],
    batch: '2027 届校招',
    sourceName: '东风汽车招聘',
    sourceUrl: 'https://dfmc.zhiye.com/',
    note: '智能驾驶、车联网、电子电气方向；以官网岗位为准。',
  },
  {
    id: 'xiaomi-software',
    company: '小米',
    title: '软件开发工程师',
    type: 'campus',
    city: '北京 / 武汉',
    majors: ['计算机', '软件', '通信', '自动化'],
    batch: '2027 届校招',
    sourceName: '小米校园招聘',
    sourceUrl: 'https://hr.xiaomi.com/campus',
    note: '手机、汽车、互联网业务均有研发岗位；具体在招岗位以官网为准。',
  },
  {
    id: 'cscec-cost',
    company: '中国建筑',
    title: '施工管理 / 造价工程师',
    type: 'campus',
    city: '全国',
    majors: ['土木', '工程管理', '造价', '建筑'],
    batch: '2027 届校招',
    sourceName: '中国建筑校园招聘',
    sourceUrl: 'https://campus.51job.com/cscec/',
    note: '工程局与专业公司岗位差异大，工作地点需在投递时确认。',
  },
  {
    id: 'jd-supply',
    company: '京东',
    title: '供应链管理',
    type: 'campus',
    city: '北京 / 武汉',
    majors: ['物流', '管理', '计算机', '数学'],
    batch: '2027 届校招',
    sourceName: '京东校园招聘',
    sourceUrl: 'https://campus.jd.com/',
    note: '供应链、物流、数据分析方向；以官网岗位为准。',
  },
  {
    id: 'csicc-ship',
    company: '中国船舶',
    title: '船舶 / 轮机研发与工艺',
    type: 'campus',
    city: '上海 / 大连 / 武汉',
    majors: ['船舶', '轮机', '机械', '材料', '电子信息'],
    batch: '2027 届校招',
    sourceName: '中国船舶校园招聘',
    sourceUrl: 'https://cssc.zhiye.com/campus/',
    note: '船舶设计、动力装备、智能制造方向；具体成员单位和岗位以网申系统为准。',
  },
  {
    id: 'cosco-marine',
    company: '中远海运',
    title: '航海 / 轮机 / 物流',
    type: 'campus',
    city: '全国 / 海外',
    majors: ['航海', '轮机', '物流', '交通运输', '英语'],
    batch: '2027 届校招',
    sourceName: '中远海运校园招聘',
    sourceUrl: 'https://coscoshipping.iguopin.com',
    note: '航海类、港口物流、供应链与国际业务方向；具体岗位以集团招聘页面为准。',
  },
  {
    id: 'minmetals-mining',
    company: '中国五矿',
    title: '采矿 / 冶金 / 材料 / 环境',
    type: 'campus',
    city: '全国 / 海外',
    majors: ['采矿', '矿物加工', '材料', '环境', '安全'],
    batch: '2027 届校招',
    sourceName: '中国五矿校园招聘',
    sourceUrl: 'https://zhaopin.minmetals.com.cn',
    note: '金属矿产、冶金建设、安全环保方向；工作地点和驻外安排需确认。',
  },
  {
    id: 'wuxi-chem',
    company: '药明康德',
    title: '有机合成 / 工艺 / 分析',
    type: 'campus',
    city: '上海 / 武汉 / 常州 / 天津',
    majors: ['化学', '化工', '制药', '生物', '分析'],
    batch: '2027 届校招',
    sourceName: '药明康德校园招聘',
    sourceUrl: 'https://wuxiapptec.zhiye.com/campus',
    note: '医药研发、工艺开发和分析方向；不同基地和业务板块岗位差异较大。',
  },
  {
    id: 'cmb-fintech',
    company: '招商银行',
    title: '金融科技 / 管理培训生 / 客户经理',
    type: 'campus',
    city: '全国',
    majors: ['金融', '经济', '管理', '会计', '计算机', '数学'],
    batch: '2027 届校招',
    sourceName: '招商银行校园招聘',
    sourceUrl: 'https://career.cmbchina.com/',
    note: '总行、分行及子公司岗位不同；具体项目、城市和截止时间以官方招聘为准。',
  },
  {
    id: 'anta-retail',
    company: '安踏',
    title: '零售 / 商品 / 设计',
    type: 'campus',
    city: '全国',
    majors: ['运动训练', '设计', '工商管理', '管理', '体育'],
    batch: '2027 届校招',
    sourceName: '安踏校园招聘',
    sourceUrl: 'https://campus.anta.com/',
    note: '零售、商品、视觉/产品设计等方向；岗位以安踏校招官网为准。',
  },

]

export const recruitmentMonths: RecruitmentMonth[] = [
  {
    month: 1,
    label: '1 月',
    phase: '秋招补录 / 签约',
    actions: ['盯补录与毁约释放名额', '已拿 offer 的核对三方与入职时间', '期末后补一版针对春招的简历'],
    audience: '2027 届',
  },
  {
    month: 2,
    label: '2 月',
    phase: '春招准备',
    actions: ['整理秋招复盘：卡在网申、笔试还是面试', '准备春招岗位表与投递节奏', '把项目经历改成可追问的 STAR 版本'],
    audience: '2027 届',
  },
  {
    month: 3,
    label: '3 月',
    phase: '春招网申 / 暑期实习申请',
    actions: ['春招集中网申', '暑期实习开始投递', '关注学校就业网双选会与宣讲会'],
    audience: '2027 届 / 2028 届',
  },
  {
    month: 4,
    label: '4 月',
    phase: '笔试面试 / 实习面试',
    actions: ['春招笔试与面试高峰', '实习面试与测评', '每周固定复盘一次面试问题'],
    audience: '2027 届 / 2028 届',
  },
  {
    month: 5,
    label: '5 月',
    phase: '春招收尾 / 实习 offer',
    actions: ['春招补投与补录', '确认暑期实习 offer', '准备入职材料与租房/通勤'],
    audience: '2027 届 / 2028 届',
  },
  {
    month: 6,
    label: '6 月',
    phase: '实习入职 / 秋招预热',
    actions: ['暑期实习入职', '记录实习产出与数据', '开始整理秋招目标公司清单'],
    audience: '2028 届',
  },
  {
    month: 7,
    label: '7 月',
    phase: '暑期实习 / 秋招提前批',
    actions: ['实习中争取可写进简历的成果', '关注秋招提前批', '技术岗开始刷题与项目复盘'],
    audience: '2027 届 / 2028 届',
  },
  {
    month: 8,
    label: '8 月',
    phase: '秋招提前批 / 正式批网申',
    actions: ['提前批投递', '正式批网申陆续开放', '按岗位 JD 准备关键词版本简历'],
    audience: '2027 届 / 2028 届',
  },
  {
    month: 9,
    label: '9 月',
    phase: '秋招正式批 / 宣讲会',
    actions: ['秋招网申高峰', '校园宣讲会与双选会', '笔试集中期，提前排期避免冲突'],
    audience: '2027 届 / 2028 届',
  },
  {
    month: 10,
    label: '10 月',
    phase: '笔试 / 面试高峰',
    actions: ['笔试面试密集', '按公司建投递看板', '面试后 24 小时内复盘记录'],
    audience: '2027 届 / 2028 届',
  },
  {
    month: 11,
    label: '11 月',
    phase: 'offer / 补录',
    actions: ['offer 比较与选择', '未上岸转补录与春招准备', '签约前核对三方条款'],
    audience: '2027 届 / 2028 届',
  },
  {
    month: 12,
    label: '12 月',
    phase: '秋招收尾 / 春招前准备',
    actions: ['秋招补录与签约', '整理全年投递数据', '寒假前完成春招简历与岗位表'],
    audience: '2027 届 / 2028 届',
  },
]

export const employmentSources = [
  {
    name: '武汉理工大学就业信息网',
    url: 'https://scc.whut.edu.cn/',
    note: '本校宣讲会、双选会与招聘公告的官方入口。',
  },
  {
    name: '国家大学生就业服务平台',
    url: 'https://www.ncss.cn/',
    note: '教育部主管的全国高校毕业生就业平台。',
  },
]

export const majorCompanyGroups: MajorCompanyGroup[] = [
  {
    major: '材料科学与工程 / 材料成型及控制工程 / 无机非金属材料工程 / 高分子材料与工程 / 复合材料与工程 / 新能源材料与器件 / 材料科学与工程（H）',
    intro: '武理王牌方向之一，对口电池、半导体、整车材料与新能源企业。',
    companies: [
      { name: '比亚迪', officialUrl: 'https://www.byd.com/cn', careersUrl: 'https://job.byd.com/', info: '2027 届校招 / 电池、材料、整车研发' },
      { name: '宁德时代', officialUrl: 'https://www.catl.com/', careersUrl: 'https://catl.zhiye.com/', info: '2027 届校招 / 电池、材料、化学' },
      { name: '长江存储', officialUrl: 'https://www.ymtc.com/', careersUrl: 'https://ymtc.zhiye.com/', info: '2027 届校招 / 工艺、设备、微电子' },
      { name: '岚图汽车', officialUrl: 'https://www.voyah.com.cn/', careersUrl: 'https://voyah.zhiye.com/', info: '2027 届校招 / 整车、材料、智能网联' },
    ],
  },
  {
    major: '机械工程 / 机械设计制造及其自动化 / 智能制造工程 / 测控技术与仪器 / 工业工程',
    intro: '对口汽车、装备制造、工程局与新能源制造企业。',
    companies: [
      { name: '比亚迪', officialUrl: 'https://www.byd.com/cn', careersUrl: 'https://job.byd.com/', info: '2027 届校招 / 结构、工艺、设备' },
      { name: '东风汽车', officialUrl: 'https://www.dfmc.com.cn/', careersUrl: 'https://dfmc.zhiye.com/', info: '2027 届校招 / 整车、机械、智能网联' },
      { name: '中国铁建', officialUrl: 'https://www.crcc.cn/', careersUrl: 'https://crcc.zhiye.com/', info: '2027 届校招 / 机械、土木、工程管理' },
      { name: '岚图汽车', officialUrl: 'https://www.voyah.com.cn/', careersUrl: 'https://voyah.zhiye.com/', info: '2027 届校招 / 整车、结构、制造' },
    ],
  },
  {
    major: '车辆工程 / 汽车服务工程 / 能源与动力工程（车辆） / 储能科学与工程 / 车辆工程（H）',
    intro: '武理传统强势方向，对口整车厂、新能源车企与智能驾驶团队。',
    companies: [
      { name: '比亚迪', officialUrl: 'https://www.byd.com/cn', careersUrl: 'https://job.byd.com/', info: '2027 届校招 / 整车、电池、底盘' },
      { name: '东风汽车', officialUrl: 'https://www.dfmc.com.cn/', careersUrl: 'https://dfmc.zhiye.com/', info: '2027 届校招 / 整车、智能网联' },
      { name: '小米', officialUrl: 'https://www.mi.com/', careersUrl: 'https://hr.xiaomi.com/campus', info: '2027 届校招 / 汽车、软件、硬件' },
      { name: '岚图汽车', officialUrl: 'https://www.voyah.com.cn/', careersUrl: 'https://voyah.zhiye.com/', info: '2027 届校招 / 整车、智能驾驶' },
    ],
  },
  {
    major: '交通运输 / 物流工程 / 道路桥梁与渡河工程 / 交通工程 / 交通设备与控制工程',
    intro: '对口物流、供应链、车企与基础设施建设企业。',
    companies: [
      { name: '京东', officialUrl: 'https://www.jd.com/', careersUrl: 'https://campus.jd.com/', info: '2027 届校招 / 供应链、物流、数据分析' },
      { name: '东风汽车', officialUrl: 'https://www.dfmc.com.cn/', careersUrl: 'https://dfmc.zhiye.com/', info: '2027 届校招 / 供应链、物流、整车' },
      { name: '中国铁建', officialUrl: 'https://www.crcc.cn/', careersUrl: 'https://crcc.zhiye.com/', info: '2027 届校招 / 交通工程、物流、工程管理' },
    ],
  },
  {
    major: '计算机科学与技术 / 软件工程 / 数据科学与大数据技术 / 人工智能 / 机器人工程 / 智能科学与技术 / 网络与新媒体 / 信息管理与信息系统',
    intro: '互联网、通信、智能汽车与半导体企业都需要研发和算法岗位。',
    companies: [
      { name: '华为', officialUrl: 'https://www.huawei.com/cn/', careersUrl: 'https://career.huawei.com/reccampportal/portal5/campus-recruitment.html', info: '2027 届校招 / 软件开发、算法、硬件' },
      { name: '腾讯', officialUrl: 'https://www.tencent.com/zh-cn/', careersUrl: 'https://careers.tencent.com/campus.html', info: '2027 届校招 / 后台、算法、产品' },
      { name: '字节跳动', officialUrl: 'https://www.bytedance.com/', careersUrl: 'https://jobs.bytedance.com/campus', info: '2027 届校招 / 研发、算法、产品' },
      { name: '美团', officialUrl: 'https://www.meituan.com/', careersUrl: 'https://zhaopin.meituan.com/web/campus', info: '2027 届校招 / 研发、算法、商业分析' },
      { name: '阿里巴巴', officialUrl: 'https://www.alibaba.com/', careersUrl: 'https://talent.alibaba.com/campus/', info: '2027 届校招 / 研发、算法、数据' },
      { name: '中兴通讯', officialUrl: 'https://www.zte.com.cn/china/', careersUrl: 'https://job.zte.com.cn/', info: '2027 届校招 / 研发、通信、电子' },
      { name: '小米', officialUrl: 'https://www.mi.com/', careersUrl: 'https://hr.xiaomi.com/campus', info: '2027 届校招 / 软件、汽车、硬件' },
    ],
  },
  {
    major: '自动化 / 电气工程及其自动化',
    intro: '对口汽车电子、智能制造、通信设备与新能源企业。',
    companies: [
      { name: '华为', officialUrl: 'https://www.huawei.com/cn/', careersUrl: 'https://career.huawei.com/reccampportal/portal5/campus-recruitment.html', info: '2027 届校招 / 硬件、算法、软件' },
      { name: '比亚迪', officialUrl: 'https://www.byd.com/cn', careersUrl: 'https://job.byd.com/', info: '2027 届校招 / 电气、控制、电池' },
      { name: '东风汽车', officialUrl: 'https://www.dfmc.com.cn/', careersUrl: 'https://dfmc.zhiye.com/', info: '2027 届校招 / 智能网联、电子电气' },
      { name: '中兴通讯', officialUrl: 'https://www.zte.com.cn/china/', careersUrl: 'https://job.zte.com.cn/', info: '2027 届校招 / 通信、硬件、软件' },
      { name: '岚图汽车', officialUrl: 'https://www.voyah.com.cn/', careersUrl: 'https://voyah.zhiye.com/', info: '2027 届校招 / 电控、智能驾驶' },
    ],
  },
  {
    major: '电子信息工程 / 通信工程 / 电子科学与技术 / 微电子科学与工程 / 集成电路设计与集成系统 / 光电信息科学与工程',
    intro: '对口通信设备、消费电子、半导体与智能汽车企业。',
    companies: [
      { name: '华为', officialUrl: 'https://www.huawei.com/cn/', careersUrl: 'https://career.huawei.com/reccampportal/portal5/campus-recruitment.html', info: '2027 届校招 / 通信、硬件、软件开发' },
      { name: '小米', officialUrl: 'https://www.mi.com/', careersUrl: 'https://hr.xiaomi.com/campus', info: '2027 届校招 / 硬件、通信、软件' },
      { name: '长江存储', officialUrl: 'https://www.ymtc.com/', careersUrl: 'https://ymtc.zhiye.com/', info: '2027 届校招 / 微电子、工艺、设备' },
      { name: '中兴通讯', officialUrl: 'https://www.zte.com.cn/china/', careersUrl: 'https://job.zte.com.cn/', info: '2027 届校招 / 通信、射频、软件' },
    ],
  },
  {
    major: '土木工程 / 工程管理 / 建筑环境与能源应用工程 / 给排水科学与工程 / 建筑学 / 土木工程（H）',
    intro: '对口建筑央企、基础设施建设与工程咨询单位。',
    companies: [
      { name: '中国建筑', officialUrl: 'https://www.cscec.com/', careersUrl: 'https://campus.51job.com/cscec/', info: '2027 届校招 / 施工、造价、工程管理' },
      { name: '中国铁建', officialUrl: 'https://www.crcc.cn/', careersUrl: 'https://crcc.zhiye.com/', info: '2027 届校招 / 土木、桥梁、工程管理' },
    ],
  },
  {
    major: '会计学 / 工商管理 / 人力资源管理 / 创业管理',
    intro: '对口央企财务、互联网财务管培与供应链财务岗位。',
    companies: [
      { name: '京东', officialUrl: 'https://www.jd.com/', careersUrl: 'https://campus.jd.com/', info: '2027 届校招 / 财务、供应链、数据分析' },
      { name: '中国建筑', officialUrl: 'https://www.cscec.com/', careersUrl: 'https://campus.51job.com/cscec/', info: '2027 届校招 / 财务、审计、造价' },
      { name: '中国铁建', officialUrl: 'https://www.crcc.cn/', careersUrl: 'https://crcc.zhiye.com/', info: '2027 届校招 / 财务、审计、工程经济' },
    ],
  },
  {
    major: '船舶与海洋工程 / 轮机工程 / 能源与动力工程（船舶）',
    intro: '对口船舶设计、船舶制造、动力装备与航运企业。',
    companies: [
      { name: '中国船舶', officialUrl: 'https://www.cssc.net.cn/', careersUrl: 'https://cssc.zhiye.com/campus/', info: '2027 届校招 / 船舶、轮机、机械、电子信息' },
      { name: '中远海运', officialUrl: 'https://www.coscoshipping.com/', careersUrl: 'https://coscoshipping.iguopin.com', info: '2027 届校招 / 船舶、轮机、航运、供应链' },
      { name: '比亚迪', officialUrl: 'https://www.byd.com/cn', careersUrl: 'https://job.byd.com/', info: '2027 届校招 / 动力、储能、制造' },
    ],
  },
  {
    major: '航海技术 / 海事管理 / 海事管理（海事管理+人工智能双学士学位复合型人才培养项目） / 导航工程',
    intro: '对口航运、港口、海事管理与航海技术岗位。',
    companies: [
      { name: '中远海运', officialUrl: 'https://www.coscoshipping.com/', careersUrl: 'https://coscoshipping.iguopin.com', info: '2027 届校招 / 航海、轮机、物流、航运服务' },
      { name: '中国船舶', officialUrl: 'https://www.cssc.net.cn/', careersUrl: 'https://cssc.zhiye.com/campus/', info: '2027 届校招 / 船舶、导航、电子信息' },
      { name: '招商银行', officialUrl: 'https://www.cmbchina.com/', careersUrl: 'https://career.cmbchina.com/', info: '2027 届校招 / 金融、管理、金融科技' },
    ],
  },
  {
    major: '环境工程 / 采矿工程 / 矿物加工工程 / 地理信息科学 / 安全工程 / 应急管理 / 大数据管理与应用',
    intro: '对口矿业、冶金、环保、安全应急与资源管理方向。',
    companies: [
      { name: '中国五矿', officialUrl: 'https://www.minmetals.com.cn/', careersUrl: 'https://zhaopin.minmetals.com.cn', info: '2027 届校招 / 采矿、冶金、材料、环境' },
      { name: '中国建筑', officialUrl: 'https://www.cscec.com/', careersUrl: 'https://campus.51job.com/cscec/', info: '2027 届校招 / 安全、环境、工程管理' },
      { name: '中国铁建', officialUrl: 'https://www.crcc.cn/', careersUrl: 'https://crcc.zhiye.com/', info: '2027 届校招 / 土木、安全、工程管理' },
      { name: '京东', officialUrl: 'https://www.jd.com/', careersUrl: 'https://campus.jd.com/', info: '2027 届校招 / 大数据、供应链、运营' },
    ],
  },
  {
    major: '应用化学 / 化学工程与工艺 / 生物技术 / 制药工程 / 生物技术（H） / 制药工程（H）',
    intro: '对口医药研发、化工、新能源材料与生物技术。',
    companies: [
      { name: '药明康德', officialUrl: 'https://www.wuxiapptec.com/', careersUrl: 'https://wuxiapptec.zhiye.com/campus', info: '2027 届校招 / 化学、制药、生物、分析' },
      { name: '宁德时代', officialUrl: 'https://www.catl.com/', careersUrl: 'https://catl.zhiye.com/', info: '2027 届校招 / 化学、材料、电池' },
      { name: '长江存储', officialUrl: 'https://www.ymtc.com/', careersUrl: 'https://ymtc.zhiye.com/', info: '2027 届校招 / 工艺、材料、微电子' },
      { name: '比亚迪', officialUrl: 'https://www.byd.com/cn', careersUrl: 'https://job.byd.com/', info: '2027 届校招 / 材料、化学、制造' },
    ],
  },
  {
    major: '信息与计算科学 / 统计学',
    intro: '对口数据分析、算法、量化研究、统计与商业分析。',
    companies: [
      { name: '京东', officialUrl: 'https://www.jd.com/', careersUrl: 'https://campus.jd.com/', info: '2027 届校招 / 数据分析、供应链、算法' },
      { name: '华为', officialUrl: 'https://www.huawei.com/cn/', careersUrl: 'https://career.huawei.com/reccampportal/portal5/campus-recruitment.html', info: '2027 届校招 / 算法、研发、数据' },
      { name: '美团', officialUrl: 'https://www.meituan.com/', careersUrl: 'https://zhaopin.meituan.com/web/campus', info: '2027 届校招 / 算法、商业分析、数据' },
      { name: '字节跳动', officialUrl: 'https://www.bytedance.com/', careersUrl: 'https://jobs.bytedance.com/campus', info: '2027 届校招 / 算法、数据、产品' },
    ],
  },
  {
    major: '物理学 / 工程力学',
    intro: '对口工程研发、电子硬件、结构仿真与新能源技术。',
    companies: [
      { name: '华为', officialUrl: 'https://www.huawei.com/cn/', careersUrl: 'https://career.huawei.com/reccampportal/portal5/campus-recruitment.html', info: '2027 届校招 / 硬件、研发、算法' },
      { name: '中兴通讯', officialUrl: 'https://www.zte.com.cn/china/', careersUrl: 'https://job.zte.com.cn/', info: '2027 届校招 / 通信、硬件、射频' },
      { name: '中国船舶', officialUrl: 'https://www.cssc.net.cn/', careersUrl: 'https://cssc.zhiye.com/campus/', info: '2027 届校招 / 力学、船舶、仿真' },
      { name: '比亚迪', officialUrl: 'https://www.byd.com/cn', careersUrl: 'https://job.byd.com/', info: '2027 届校招 / 结构、材料、整车' },
    ],
  },
  {
    major: '英语 / 法语',
    intro: '对口海外业务、跨境项目、翻译、国际商务与外语教育。',
    companies: [
      { name: '华为', officialUrl: 'https://www.huawei.com/cn/', careersUrl: 'https://career.huawei.com/reccampportal/portal5/campus-recruitment.html', info: '2027 届校招 / 海外业务、翻译、国际商务' },
      { name: '小米', officialUrl: 'https://www.mi.com/', careersUrl: 'https://hr.xiaomi.com/campus', info: '2027 届校招 / 海外市场、运营、品牌' },
      { name: '中国建筑', officialUrl: 'https://www.cscec.com/', careersUrl: 'https://campus.51job.com/cscec/', info: '2027 届校招 / 海外项目、商务、行政' },
    ],
  },
  {
    major: '法学 / 知识产权 / 社会工作',
    intro: '对口企业法务、知识产权、合规、公共事务与社会服务。',
    companies: [
      { name: '华为', officialUrl: 'https://www.huawei.com/cn/', careersUrl: 'https://career.huawei.com/reccampportal/portal5/campus-recruitment.html', info: '2027 届校招 / 法务、知识产权、合规' },
      { name: '腾讯', officialUrl: 'https://www.tencent.com/zh-cn/', careersUrl: 'https://careers.tencent.com/campus.html', info: '2027 届校招 / 法务、合规、公共事务' },
      { name: '中国建筑', officialUrl: 'https://www.cscec.com/', careersUrl: 'https://campus.51job.com/cscec/', info: '2027 届校招 / 法务、党建、行政' },
      { name: '小米', officialUrl: 'https://www.mi.com/', careersUrl: 'https://hr.xiaomi.com/campus', info: '2027 届校招 / 法务、知识产权、合规' },
    ],
  },
  {
    major: '动画 / 视觉传达设计 / 环境设计 / 产品设计 / 工业设计 / 产品设计（H）',
    intro: '对口产品设计、交互、视觉、动画与空间设计。',
    companies: [
      { name: '腾讯', officialUrl: 'https://www.tencent.com/zh-cn/', careersUrl: 'https://careers.tencent.com/campus.html', info: '2027 届校招 / 设计、交互、内容' },
      { name: '字节跳动', officialUrl: 'https://www.bytedance.com/', careersUrl: 'https://jobs.bytedance.com/campus', info: '2027 届校招 / 设计、视觉、产品' },
      { name: '小米', officialUrl: 'https://www.mi.com/', careersUrl: 'https://hr.xiaomi.com/campus', info: '2027 届校招 / 工业设计、交互、品牌' },
      { name: '京东', officialUrl: 'https://www.jd.com/', careersUrl: 'https://campus.jd.com/', info: '2027 届校招 / 视觉、体验、电商设计' },
    ],
  },
  {
    major: '思想政治教育 / 运动训练',
    intro: '对口国企党建、行政人力、教育培训与体育产业。',
    companies: [
      { name: '中国建筑', officialUrl: 'https://www.cscec.com/', careersUrl: 'https://campus.51job.com/cscec/', info: '2027 届校招 / 党建、行政、人力' },
      { name: '中国铁建', officialUrl: 'https://www.crcc.cn/', careersUrl: 'https://crcc.zhiye.com/', info: '2027 届校招 / 党建、行政、人力' },
      { name: '安踏', officialUrl: 'https://www.anta.cn/', careersUrl: 'https://campus.anta.com/', info: '2027 届校招 / 运动训练、零售、商品' },
    ],
  },
  {
    major: '经济学 / 金融学 / 金融学（H） / 数字经济 / 数字经济（数字经济+人工智能双学士学位复合型人才培养项目）',
    intro: '对口银行、金融科技、财务分析、行业研究与商业分析。',
    companies: [
      { name: '招商银行', officialUrl: 'https://www.cmbchina.com/', careersUrl: 'https://career.cmbchina.com/', info: '2027 届校招 / 金融、经济、管理、金融科技' },
      { name: '京东', officialUrl: 'https://www.jd.com/', careersUrl: 'https://campus.jd.com/', info: '2027 届校招 / 数据分析、供应链、运营' },
      { name: '中国建筑', officialUrl: 'https://www.cscec.com/', careersUrl: 'https://campus.51job.com/cscec/', info: '2027 届校招 / 财务、投资、商务' },
    ],
  },
]
