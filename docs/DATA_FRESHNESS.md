# 数据保鲜与数据包

## 数据保鲜

招生资料不再以“收录后超过一年”作为唯一过期判断。当前使用以下元数据：

- `applicableYears`：该资料适用的招生年度/毕业届别。
- `publishedAt`：官方原文发布日期；没有记录时保持为空，不伪造。
- `verifiedAt`：最后一次收录/核对时间（KB 索引中的 `retrievedAt` 或上游显式核验时间）。
- `reviewDueAt`：建议复核时间，取适用年度当年 9 月 30 日和核验时间 + 12 个月中的较早者。
- `contentHash`：KB 文档正文切片的内容哈希；数据包文件另有 SHA-256 校验和。
- `status`：
  - `current`：适用当前招生年度。
  - `review-due`：已超过复核时间，需要核对最新官方通知。
  - `historical`：只适用于往期，仅作趋势参考。
  - `upcoming`：下一招生周期资料。
  - `unknown`：适用年份未注明。

当前招生周期在 9 月切换到下一年度：例如 2026 年 12 月对应 2027 届/2027 招生年度。

页面上的数据包版本、当前招生周期、缺失当前周期警告，以及每条 KB/考研/武理规则的
“本周期适用 / 待复核 / 往期资料”徽标来自由 `server/data-pack.ts` 提供的同一套判定。
Agent 证据也会保存并展示 `freshness`，提示词中带有同样的保鲜说明。

## 数据包结构

`data/` 是运行时数据包：

```text
data/
  manifest.json      # schemaVersion、dataVersion、generatedAt、verifiedAt、文件 SHA-256
  qitu-data.json     # 院校、政策、分数、复试、学院方案、竞赛等结构化数据
  kb-index.json      # KB 文档元数据、切片、内容哈希
```

`qitu-data.json` 是结构化院校数据的 canonical JSON，`modules` 的键保持原服务模块名
（例如 `kaoyan-schools`、`wut-catalog`）。`kb/` 下保留 Markdown 原稿；运行
`pnpm build:kb` 会重建 `data/kb-index.json` 并重写 `data/manifest.json`。

## 用户数据包覆盖与回退

启途启动时会依次检查：

1. `<userData>/data-pack/` 中的用户数据包；
2. 安装包内置的 `data/` 快照。

用户数据包需要同时放入 `manifest.json`、`qitu-data.json`、`kb-index.json`，
文件名、大小和 SHA-256 必须与 manifest 一致，且 schemaVersion 必须兼容。
校验失败、缺文件或 JSON 无法解析时自动回退内置包，并在接口状态/设置页展示原因。
设置页“关于”区域显示当前用户数据包目录；替换文件后点击“重新加载数据包”，
服务端会重新校验 manifest、重建院校/KB 缓存并刷新页面，不需要重新安装应用。

`GET /api/data/status` 返回当前生效的数据版本、来源、当前招生周期、回退原因和用户数据包目录。
`POST /api/data/reload`（需登录）重新读取数据包并清空院校/KB 缓存，设置页的“重新加载数据包”按钮调用它。
