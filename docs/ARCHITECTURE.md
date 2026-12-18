# 架构说明

## 1. 设计目标

启途 v0.2 的目标是做完整的业务工具，同时保留可长期扩展的桌面骨架：

1. 五大赛道拥有统一的数据模型，但允许独立的视觉与文案。
2. 任何页面都能通过 TopBar、计划中心、个人档案或资料库进入同一个上下文感知的 Agent。
3. 数据和密钥默认留在本机，AI 网络请求不经过渲染层。
4. 新增功能时优先扩展配置和数据，而不是复制页面。
5. 没有服务端也能完整运行，后续加同步或账号时不必重写桌面壳。

## 2. 进程与边界

```text
┌──────────────────────────── Electron 主进程 ────────────────────────────┐
│ main.ts       窗口、生命周期、单实例、导航拦截、smoke 截图               │
│ ipc.ts        IPC 路由与窗口控制                                         │
│ state-store  本地任务/节点/对话数据、JSON 备份、结构校验                  │
│ ai-config    模型配置、safeStorage 加解密                                 │
│ ai.ts         系统提示词、上下文、SSE 流、演示模式与中止                   │
│ server/api.ts 本地 HTTP API（127.0.0.1 动态端口）                         │
│ server/db.ts  SQLite 账户；auth.ts scrypt 哈希 + HMAC token               │
└───────────────▲───────────────────────────────┬─────────────────────────┘
                │ contextBridge 白名单 API       │ IPC event: ai:stream
┌───────────────┴───────────────────────────────▼─────────────────────────┐
│                          React 渲染层                                     │
│ AuthGate → AppStore (状态 + 防抖保存) → pages / components                │
│ 无 Node 权限；不能直接读文件、不能读取明文密钥、不能随意发网络请求          │
└──────────────────────────────────────────────────────────────────────────┘
```

- `contextIsolation: true`、`nodeIntegration: false`、`sandbox: true`。
- 渲染层只能调用 `window.qitu` 暴露的白名单方法（定义在 `shared/types.ts`）。
- 外部链接由 `shell.openExternal` 打开，窗口内导航被拦截。
- AI 请求由主进程发送；API Key 永远不进入渲染层。
- 目标院校官网通知也由主进程执行只读 GET：只访问本地 96 所院校目录中的官网地址，限制同站链接与 12 秒超时，失败时返回明确错误，不编造网页内容。

## 3. 目录职责

| 路径 | 职责 | 扩展建议 |
| --- | --- | --- |
| `electron/main.ts` | 创建无边框窗口、加载 dev server 或打包后的 `dist`、处理单实例 | 如需托盘、自动更新、多窗口，从这里扩展 |
| `electron/ipc.ts` | 注册所有 IPC handler | 新增能力必须同步共享类型和 preload |
| `electron/preload.ts` | 暴露最小 API surface | 不要直接把 `ipcRenderer` 交给渲染层 |
| `electron/state-store.ts` | 原子写、数据校验、导入导出 | 更改数据结构时在此实现迁移 |
| `electron/ai-config.ts` | 密钥编码、读取、验证接口地址 | 接入 OAuth / 企业网关时在此扩展 |
| `electron/ai.ts` | Prompt 拼装、SSE 解析、错误翻译、演示回复 | 新 AI 能力先在这里定义协议 |
| `server/api.ts` | 本地后端路由、鉴权、CORS、登录限流、参数校验 | 新增数据 API 从这里接入 |
| `server/db.ts` / `server/auth.ts` | SQLite 账户、scrypt 密码哈希、HMAC token | 不存明文密码，不接学校系统 |
| `server/wut-service.ts` | 学院/政策/分数/竞赛聚合、覆盖率统计 | 页面只消费 DTO，不直接读源数据 |
| `data/qitu-data.json` | 武理官方目录、政策、分数、竞赛、去向样本及考研院校数据 | 版本化数据包；每条数据必须带 `SourceRef` |
| `server/data-pack.ts` | 数据包加载、manifest 校验、用户目录覆盖与回退 | 用户数据包错误不能阻断内置快照 |
| `shared/wut.ts` | 武理 DTO 与来源类型 | 单一事实来源 |
| `src/auth/*` | 登录/注册/建档 AuthGate 与 AuthProvider | 令牌在 localStorage，账户在 SQLite |
| `shared/types.ts` | 领域类型 + IPC 契约 + 常量 | 单一事实来源 |
| `src/store/AppStore.tsx` | 应用态、乐观更新、550ms 防抖落盘 | 大量数据时可换状态库 |
| `src/data/tracks.tsx` | 五大赛道的内容与主题 | 内容编辑优先改这里 |
| `src/data/seed.ts` | 首次启动的示例数据（相对日期） | 保持“相对今天”的偏移，避免过期 |
| `src/lib/insights.ts` | 进度、下一节点、AI 上下文 | 新统计口径集中在这里 |
| `src/lib/date.ts` | 本地日期 key、倒计时、中文格式化 | 所有日期按 `YYYY-MM-DD` 本地日期处理 |
| `src/pages/*` | 四个页面级视图 | 新页面从路由和侧边栏接入 |
| `src/components/*` | 可复用 UI（Agent 入口已统一到页面/路由） | 避免在页面里重复实现交互 |

## 4. 路由

使用轻量 Hash 路由，不引入 React Router，方便 Electron `file://` 场景。

| Hash | 页面 |
| --- | --- |
| `#/` | 总览 |
| `#/track/:key` | 五大赛道详情，`key ∈ baoyan/kaoyan/jiuye/kaogong/kaobian`；`baoyan` 进入武理保研页 |
| `#/plan` | 计划中心 |
| `#/agent` | 升学冲刺 Agent（唯一规划/建议入口） |
| `#/profile` | 个人档案与个人台账 |
| `#/kb` | 升学资料库（检索 + Agent 解读入口） |
| `#/settings` | 设置 |

应用外层是 `AuthProvider → AuthGate`：未登录显示登录/注册；已登录但没有届别/学院/专业时显示建档页；完成后才挂载 `AppStoreProvider`。所有数据 API 都要求 bearer token。

AI 规划副驾抽屉与资料库内的直接模型解读已移除；规划、学习建议和资料解读统一进入 `/agent`，由 Agent 读取当前档案、任务与目标院校并生成待确认提案。

## 5. 数据模型

```ts
AppState {
  schemaVersion: 1
  profile: { name, school, major, grade, targetYear }
  tasks: Task[]           // 跨赛道行动，必有 dueDate 与 priority
  milestones: Milestone[] // 赛道阶段节点
  chat: ChatMessage[]     // 最近 200 条
  createdAt / updatedAt
}
```

- 日期统一保存为**本地时区的 `YYYY-MM-DD`**，避免 UTC 跨天导致倒计时跳变。
- 状态变更使用函数式更新；所有变更更新 `updatedAt`。
- 渲染层每 550ms 防抖保存；流式输出的 AI 文本不会每个 token 都落盘。
- 主进程 `isAppState` 做深度结构校验。导入非法 JSON 时拒绝，不会污染当前数据。
- 导入确认后整体替换工作区；模型配置独立保存，不会被导入的备份覆盖。

## 6. IPC 契约

所有 IPC 的 TypeScript 类型都位于 `shared/types.ts` 的 `QituApi` 中。

| Channel | 方向 | 用途 |
| --- | --- | --- |
| `app:get-info` | invoke | 版本与运行时信息 |
| `app:open-external` | invoke | 仅允许 http(s) 链接 |
| `backend:get-base-url` | invoke | 返回本次启动的本地 API 地址 |
| `state:load` | invoke | 读取本地工作区 |
| `state:save` | invoke | 原子写入并校验 |
| `state:export` | invoke | 保存 JSON 备份 |
| `state:import` | invoke | 选择并校验 JSON 备份 |
| `ai:get-config` | invoke | 返回脱敏配置（不返回密钥） |
| `ai:save-config` | invoke | 保存配置并加密密钥 |
| `ai:test` | invoke | 用已保存配置发起一次最小请求 |
| `ai:chat` | invoke | 发起流式对话，结束后返回完整文本 |
| `ai:abort` | invoke | 终止指定 requestId |
| `ai:stream` | main → renderer | 增量文本事件 |
| `window:minimize` / `window:toggle-maximize` / `window:close` / `window:is-maximized` | invoke | 自绘窗口控制 |
| `window:maximized` | main → renderer | 最大化状态同步 |

## 7. AI 流式链路

```text
用户点击发送
  → 渲染层添加 user + 空 assistant 消息
  → buildAiContext(state, 当前赛道)
  → window.qitu.ai.chat({ requestId, messages, context })
  → 主进程拼 system prompt
  → 没有 key：本地演示流；有 key：POST /chat/completions (stream=true)
  → 解析 SSE data:
  → webContents.send('ai:stream', { requestId, delta })
  → 渲染层按 requestId 累积到对应 assistant 消息
  → invoke resolve：校验最终文本 / aborted / error
  → 550ms 防抖写入本地
```

安全与体验约束：

- 只有主进程知道明文密钥；renderer 只看到 `hasApiKey` 和末尾 4 位提示。
- 请求上下文只包含当前赛道相关的任务和节点，最多 10 项任务 / 6 个节点。
- Prompt 明确要求不编造政策、分数线和链接，并提醒以官方通知为准。
- 上游返回 401/403/404/429/5xx 时转换为中文可操作错误。
- 流式请求使用 `AbortController`，抽屉关闭后请求可以继续；点击停止会中断。
- SSE 解析容忍分块和心跳，非 JSON data 行被忽略。

## 8. 本地存储与安全

- 工作区文件：`%APPDATA%\Qitu\qitu-data.json`
- 账户数据库：`%APPDATA%\Qitu\qitu-accounts.sqlite`
- AI 配置：`%APPDATA%\Qitu\ai-config.json`
- 认证密钥：`%APPDATA%\Qitu\auth-secret`（首次启动生成）
- 写入使用临时文件 + rename，避免断电留下半截 JSON。
- API Key 使用 `safeStorage`（Windows DPAPI）加密；若系统不支持，配置会标记为 `encryption: none` 并给出提示。
- 应用没有权限申请、遥测、远程配置或自动更新。
- `session.setPermissionRequestHandler` 默认拒绝所有 Web 权限。
- CSP 限制脚本、样式、图片和连接来源；AI 网络请求不经过渲染层。

## 8.5 本地后端与武理保研数据

```text
Electron ready
  → startApiServer(app.getPath('userData'))
  → 127.0.0.1:<动态端口> + SQLite（users 表 + 认证密钥）
  → preload 暴露 backend.getBaseUrl()
  → renderer AuthProvider 调 /api/auth/me 恢复会话
  → 登录后加载 /api/wut/catalog /policies /competitions /colleges/:id
  → 页面只渲染 DTO；来源 URL 由 shell.openExternal 打开
```

API：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 存活检查 |
| POST | `/api/auth/register` | 用户名/密码/昵称；返回 token |
| POST | `/api/auth/login` | 登录；有限流 |
| GET | `/api/auth/me` | 当前账户与档案 |
| PUT | `/api/profile` | 保存毕业届别/学院/专业 |
| GET | `/api/wut/catalog` | 27 学院、专业、覆盖率 |
| GET | `/api/wut/policies` | 校级政策与来源 |
| GET | `/api/wut/competitions` | A1/A2/A3 目录、分值、报名窗口 |
| GET | `/api/wut/colleges/:id` | 学院规则、分数参考、去向样本 |

安全边界：

- 服务只绑定 `127.0.0.1`，随机端口，随 Electron 退出关闭。
- 密码 `scrypt` + 每用户随机 salt；token 为 HMAC-SHA256，30 天有效。
- CORS 只接受 `Origin: null`（`file://`）与 localhost 端口；数据接口要求 bearer token。
- 登录限流按用户名/IP 在内存中计数；重启后重置。
- 账户数据库与工作区 JSON 分离，导入工作区不会覆盖账户。
- 不使用学校教务系统、不收集学号；账户仅用于本机数据权限。

数据分级：

| 类型 | 字段 | 约束 |
| --- | --- | --- |
| 官方原文 | `SourceRef.kind = official` | 学校/学院官网、官方 PDF |
| 据官方公示整理 | `derived-official` | 官方名单去名汇总；备注覆盖人数 |
| 非官方样本 | `unofficial-sample` / `label` | 人物报道、公众号、经验帖；不构成统计 |

缺口处理：学院没有方案时返回空规则并提示；学院没有分数/去向时返回空数组；竞赛没有报名公告时 `registration` 为空。页面不会填推测值。

## 9. 验证与截图

主进程内置开发期截图开关，用于视觉回归和自动验收：

```powershell
$env:QITU_SMOKE_OUT="C:\tmp\home.png"
$env:QITU_SMOKE_HASH="/track/kaoyan"
$env:QITU_SMOKE_TAB="roadmap"
$env:QITU_SMOKE_SCROLL="520"
$env:QITU_SMOKE_AI="1"
$env:QITU_SMOKE_AI_SEND="1"
$env:QITU_SMOKE_EVAL_FILE="C:\tmp\login.js"
$env:QITU_USER_DATA="C:\tmp\qitu-test-data"
electron .
```

应用会在渲染完成后截图并自动退出。该机制只在设置了 `QITU_SMOKE_OUT` 时启用，不影响正常使用。

已验证：

- `tsc` 渲染层与主进程 typecheck 通过；
- Vite 生产构建通过；
- Electron 44.7.0 窗口渲染与截图通过；
- 总览、赛道、路线图、计划中心、工具箱、设置、AI 空状态与 AI 流式对话均已人工截图检查；
- 登录、注册、建档、武理保研页、档案修改和退出登录已人工截图检查；
- 本地后端注册/登录/`/me`/档案/目录/学院详情/竞赛接口用 Node 脚本验证通过；未授权访问返回 401；
- 已收录官方来源 URL 逐条 HTTP 检查：110/113 通过；船海与能源动力工程学院 3 条因站点证书链异常，需忽略证书验证，已在数据备注中标注；
- NSIS 打包与免安装 ZIP 生成通过；
- 打包后的 `启途.exe` 在短路径目录中启动、截图和数据落盘通过；
- 使用本地 mock `/chat/completions` 服务验证了真实 SSE 流：请求头携带密钥、系统提示词与当前考研上下文被发送、前端逐步渲染、最终消息持久化。

## 10. 后续扩展建议

- **数据迁移器**：一旦发布 0.2 的数据结构，引入 `migrations` 数组，按 `schemaVersion` 顺序执行。
- **结构化 AI Action**：让 AI 返回受 JSON Schema 约束的动作（创建任务、调整节点），主进程校验后执行，避免模型直接写文件。
- **检索增强**：把学校/岗位/公告资料作为本地索引，AI 回答附来源；不要依赖模型记忆政策。
- **云同步**：保持本地优先，做一个可替换的 `SyncAdapter`，而不是把数据读写散落在页面中。
- **多窗口/托盘**：窗口生命周期已集中在 `main.ts`，可扩展快速记录或专注计时窗口。
- **自动更新**：electron-builder + update server；上线前必须处理代码签名与数据迁移。
