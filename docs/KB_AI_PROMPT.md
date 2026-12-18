# 给 AI 的开工提示词（知识库 P0+P1）

> 用法：整段复制，粘贴给有仓库读写权限的 AI 编码助手（Cursor / Claude Code / Codex 等），在 `qitu/` 项目根目录下执行。

---

# 任务：为「启途」桌面应用实现本地知识库（P0 + P1）

## 你的角色

你是一名资深 Electron + TypeScript 工程师。你要在一个**已经能跑**的桌面项目里新增一个独立模块，**不重构、不改动现有业务逻辑**。

## 项目位置与技术栈

- 项目根目录：`qitu/`
- Electron 44 + React 19 + TypeScript + Vite 7
- 主进程 `electron/`；本地 HTTP 后端 `server/`（与主进程同进程，监听 `127.0.0.1` 随机端口）；渲染层 `src/`
- 包管理：pnpm

## 先读这些文件，不要重复造轮子

- `shared/wut.ts` —— `SourceRef`、`SourceKind`、`CollegeSummary` 等类型
- `shared/types.ts` —— `QituApi` 的 IPC 契约
- `data/qitu-data.json` —— 已有的结构化数据（学院、政策、分数、竞赛）
- `server/wut-service.ts` —— 数据聚合层
- `server/api.ts` —— 路由注册、bearer token 鉴权、CORS
- `server/db.ts` —— `node:sqlite` 账户库
- `docs/WUT_DATA.md` —— 数据规范与来源分级
- `docs/KB_REQUIREMENTS.md` —— 本次的完整需求书（若存在，以它为准）

## 本次目标（一句话）

让用户能**搜索武理保研的条款原文**，结果带学院、届别、来源，可点回官方链接。

**本阶段不接 AI 模型**，只做「资料库 + 搜索」。

## 必须交付的 6 件事

1. 语料目录与格式：`kb/wut/*.md`，带 YAML front matter
2. 构建脚本 `scripts/build-kb-index.mjs`，产出 `data/kb-index.json`，再运行 `scripts/build-data-manifest.mjs` 生成数据包校验和
3. 检索模块 `server/kb.ts`（加载索引、硬过滤、打分）
4. 三个接口，挂在现有 `server/api.ts` 里，沿用现有鉴权与 CORS
5. 页面 `src/pages/kb/KbPage.tsx` + 路由 `#/kb` + 侧边栏入口
6. 类型定义 `shared/kb.ts`

## 数据格式（严格遵守）

每个 `.md` 文件 = 一份官方文档。文件开头是 front matter（上下各三个连字符包起来），字段如下：

    docId: 2027-cs-plan
    title: 计算机与人工智能学院 2027 届推免工作实施方案
    collegeId: cs
    majorId:
    graduationYear: 2027
    docType: scheme
    kind: official
    url: https://example.edu.cn/xxx
    publishedAt: 2026-09-10
    retrievedAt: 2026-12-12
    revision: 1
    archived: false

字段要求：

- `docId` 全局唯一，格式 `{届别}-{学院}-{类型}`
- `collegeId` 必须有值且存在于数据包 `wut-catalog` 模块；**校级文档留空**
- `graduationYear` 四位数字
- `docType` 只能是 `policy` / `scheme` / `conditions` / `retest` / `list` / `notice`
- `kind` 只能是 `official` / `derived-official` / `unofficial-sample`（复用 `shared/wut.ts` 的 `SourceKind`，不要新增枚举）
- 缺任一必填字段 → 构建脚本必须**报错并退出**，不允许静默跳过

正文规则：

- **只用 `##` 做小节边界**，不混用多级标题
- 不写导语、不写摘要、不加自己的解释，只放原文
- 超过 5 行的表格另存 `.json`，正文写「见附件 `xxx.table.json`」

## 切片规则

- 一个 `##` 小节 = 一片
- 每片 200–1200 字；超过按自然段边界拆，拆分后每片仍保留完整 `sectionPath`
- 片 id：`{docId}#{n}`
- 每片必须携带：`docId`、`sectionPath`（≥2 级，如 `计算机学院 > 2027 届方案 > 一、名额分配`）、`text`、`url`、`kind`、`graduationYear`、`docType`
- **禁止按固定字数机械切分**

## 检索规则

- `graduationYear` 必选；未传时取当前用户档案的届别
- `collegeId` 有值时**强制过滤**（是过滤，不是降权）
- 中文分词用两字 bigram（「名额分配」→ 名额 / 额分 / 分配），并加一个领域词典加权：27 个学院名、专业名、`A 类` / `B 类`
- 返回 top 5（最多 8），每条包含 `text` / `docId` / `sectionPath` / `url` / `kind` / `graduationYear` / `score`
- 过滤后为空 → 返回空数组 + reason。**禁止「空了就放开过滤再搜一遍」**
- 检索请求**不得携带用户档案等隐私字段**，不做个性化排序

## 接口

    GET /api/kb/search?q=&collegeId=&year=&kind=&topK=
    GET /api/kb/coverage
    GET /api/kb/doc/:docId

全部需要 bearer token，沿用 `server/api.ts` 里已有的鉴权和 CORS 实现。

## 技术约束（重要）

- **禁止任何 native 模块**：不能用 `better-sqlite3`、`jieba`、`faiss`、`hnswlib`
- 允许 `pnpm add minisearch`（纯 JS）；若安装失败，自己写一个简化 BM25
- 索引在**构建时**生成，不在运行时构建
- 索引随包发布：放 `data/`，确认 electron-builder 会随数据包打进安装包
- 索引体积 < 20 MB，懒加载，首次检索 < 500ms
- 断网状态下检索和浏览必须完全可用

## 示例语料

真实语料由人工后续录入。你需要自己造 **3 份示例文档**放在 `kb/wut/`，正文用明显的占位文字（如「【示例数据，非真实公告】」），确保端到端能跑通：

- 1 份校级政策（`collegeId` 为空）
- 1 份学院方案（`collegeId: cs`，`graduationYear: 2027`）
- 1 份学院方案（`collegeId: cs`，`graduationYear: 2026`）—— 用来验证届别过滤

## 页面要求

- 搜索框 + 学院/届别筛选，默认取当前用户档案
- 结果卡片显示：标题路径、命中片段、来源类型标签、届别、「打开原文」按钮（走已有的 `shell.openExternal`，只允许 http(s)）
- 空结果显示「本地库未收录该内容」，**不显示模糊结果**
- 顶部显示覆盖率（多少学院 / 多少届别已收录）

## 不要做

- 不要改 `electron/ai.ts`，不要接任何模型
- 不要改现有的 `wut-*` 数据和页面
- 不要新增数据库表
- 不要引入 UI 框架或图表库
- 不要写爬虫

## 验收（你必须自己跑一遍并给出结果）

1. `pnpm typecheck` 通过
2. `pnpm build` 通过
3. 搜「名额」能返回 3 份示例文档的匹配片段
4. 搜「cs + 2027」不返回 2026 的任何片段
5. 搜一个不存在的学院 → 返回「未收录」，而不是空列表或全库结果
6. `/api/kb/search` 不带 token → 401
7. 索引 JSON 全文扫描，不含任何学号、姓名、身份证号

## 交付

- 列出新增 / 修改的文件清单
- 贴出 `build-kb-index.mjs` 的运行输出
- 用不超过三步说明「以后怎么新增一份文档并重建索引」
