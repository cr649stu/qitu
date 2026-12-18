# 升学资料库验收记录

日期：2026-12-14  
范围：武理保研 P0/P1 + 考研知识库 + P2 AI 解读。

## 当前数据

- 文档：**437 份**
  - 武理保研：38 份
  - 考研：399 份
- 武理保研覆盖：**27 / 27 个学院有官方文档**
- 其中含本校推荐方案：**20 / 27 个学院**
- 考研学校：**96 所**
- 届别：**2024、2025、2026、2027**
- 切片：**1651 个**
- 索引：**5020.7 KB**
- `publishedAt` 缺失：**435 份**

## 本次变更

- 删除 3 份示例文档：`kb/wut/2026-cs-plan.md`、`kb/wut/2027-cs-plan.md`、`kb/wut/2027-school-policy.md`。
- 新增 2 份 2026/2027 校级官方通知：`2026-school-policy-official.md`、`2027-school-policy-official.md`。
- 新增 2 份 2027 本校推荐方案：
  - 集成电路学院；
  - 新能源与电气工程学院。
- 新增 3 份 2027 接收推免招生简章：
  - 船海与能源动力工程学院；
  - 未来医学科学与技术学院（艾克斯马赛学院）；
  - 数字学院。
- 新增 4 份此前已有的接收推免简章不计入“推荐方案”，当前推荐方案缺口为 7 个学院。
- `/api/kb/coverage` 新增 `targetYears`、`missingYears`、`collegeGaps`、`recommendationColleges`、`missingRecommendationColleges`；页面动态展示未收录学院、推荐方案缺口和缺届。
- 检索默认排除 `archived`；`retrievedAt` 超过 12 个月标记 `stale`，结果与 AI 上下文带时效提示。
- 新增 `pnpm test:kb`。

## 构建与类型检查

```bash
pnpm typecheck
pnpm build
```

结果：均通过。

```text
[build-kb-index] docs=437 chunks=1651 colleges=27 years=2024,2025,2026,2027
[build-kb-index] output=kb\_index\kb-index.json size=5020.7KB
vite v7.3.8 building client environment for production...
✓ built in 2.25s
```

## 自动验收

```bash
pnpm test:kb
```

当前结果：

```text
KB TEST: total=29 passed=16 failed=0 pending=13 passRate=100%
```

失败明细：无。

PENDING 为需要人工核对真实片段/来源的 A 组、B3、B4、F 组，以及受“接收简章”范围影响的 D1、D3；没有伪造答案。

## 其他实测

- 无 token → 401
- 不存在学院 → `COLLEGE_NOT_FOUND`
- `cs + 2027` 只返回 2027 相关文档
- 北师大 2025 返回官方分数线，可打开官方原文
- `school=北京师范大学` 只返回北师大相关文档
- `QITU_KB_NOW=2028-12-14` 时检索结果 `stale=true`
- 临时把一条切片标为 `archived=true` 后，检索结果不再返回该切片
- PII 扫描通过

## 仍需人工补齐

- 缺少本校推荐方案的 7 个学院：
  - 船海与能源动力工程学院（仅有接收简章）
  - 汽车工程学院（仅有接收简章）
  - 机电工程学院（仅有接收简章）
  - 未来医学科学与技术学院（仅有接收简章）
  - 数字学院 / 数字出版研究院（仅有接收简章）
  - 管理学院（仅有接收简章）
  - 马克思主义学院（仅有接收简章）
- 考研 22 所院校
- 435 份文档的 `publishedAt`（两份校级通知已有发布日期）

## 新增/修改文件

- 删除：`kb/wut/2026-cs-plan.md`、`kb/wut/2027-cs-plan.md`、`kb/wut/2027-school-policy.md`
- 新增：`kb/wut/2027-integrated-circuits-plan.md`、`kb/wut/2027-new-energy-plan.md`、`kb/wut/2027-naval-admission.md`、`kb/wut/2027-future-medicine-admission.md`、`kb/wut/2027-digital-admission.md`
- 新增：`scripts/test-kb.mjs`
- 修改：`server/kb.ts`、`server/api.ts`、`shared/kb.ts`
- 修改：`src/pages/kb/KbPage.tsx`、`src/lib/api.ts`、`src/styles/kb.css`
- 修改：`electron/ai.ts`
- 修改：`package.json`、`README.md`、`docs/CHANGELOG.md`、`docs/KB_ACCEPTANCE.md`
- 生成：`docs/KB_TEST_RESULTS.json`
