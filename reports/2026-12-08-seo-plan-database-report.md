# 机场排行 SEO 内容强化与套餐数据库优化：执行报告（2026-12-08）

## 1. 修改文件

| 类型 | 文件 |
|---|---|
| 新增组件 | `src/components/BudgetCenter.astro`（预算中心）、`src/components/PlanRows.astro`（套餐行 + 展开）、`src/components/EditorialTable.astro`（首页 / 2026 编辑名单表） |
| 新增资料 | `data/editorial/verification.json`（价格已核实，其余字段待核实）、`data/editorial/brand-intros.json`（20 篇品牌简介，103–117 字） |
| 新增脚本 | `scripts/validation/plan-audit.mjs`（已接入 `postbuild`，另有 `npm run audit:plans`） |
| 数据层 | `src/lib/data.ts`（`outLink`、`entryPlan`、`monthlyPlans`、`yearlyPlans`、`brandIntro`、`VERIFY`）、`scripts/lib/score.mjs`（`isLimited` 不再误判「不限时」） |
| 页面 | `src/pages/index.astro`、`src/pages/rankings/index.astro`、`src/pages/rankings/[topic].astro`、`src/pages/2026/index.astro`、`src/pages/brands/index.astro`、`src/pages/brands/[slug].astro`、`src/pages/compare/index.astro`、`src/pages/disclosure.astro`、`src/pages/privacy.astro`、`src/pages/methodology/index.astro`（上一轮） |
| 组件 / 样式 | `src/components/RankingTable.astro`、`src/styles/global.css`、`package.json` |

未删除任何文章、品牌资料、测速档案或 URL；原始 MD 资料未改动。

## 2. SEO（Title / H1 / 结构化数据）

| 页面 | 主攻词 | H1 |
|---|---|---|
| `/` | 机场推荐、2026机场推荐 | 2026机场推荐与机场排行榜（区块 H2：2026机场推荐排行榜 TOP 20｜编辑精选机场名单） |
| `/rankings/` | 机场排行榜、机场排名 | 2026机场推荐｜机场排行榜与机场排名 |
| `/compare/` | 机场套餐对比、价格对比、性价比比较 | 2026机场套餐对比｜20家机场价格、流量与线路比较 |
| `/2026/`（预算中心） | 便宜机场、低价机场、高性价比、大流量机场 | 2026机场推荐：年度机场选择研究 |
| `/brands/{slug}/` | 品牌名 | 品牌名（原有） |

- SEO 审计结果：73 个页面，sitemap 70 个，noindex 3 个，错误 0，警告 0。plan-audit 在 70 个可索引页面中未发现重复的 Title 或 H1。
- canonical 全部指向 `https://jichangrank.world/…`；robots.txt 允许抓取并声明了 sitemap。
- 结构化数据使用 ItemList、BreadcrumbList、Organization、WebSite，全站没有 Review、AggregateRating 或 Rating。

## 3. 推广链接（按 slug 映射）

- 20 个品牌都有 https 推广链接，且互不重复。
- 构建产物中共 581 个推广按钮，分布在 29 个页面（首页、排行榜及 4 个专项榜、品牌资料库与 20 个详情页、2026 预算中心、对比页）。
  - 全部带 `target="_blank"` 和 `rel="sponsored nofollow noopener noreferrer"`。
  - 561 个「行 / 卡片」区块通过了品牌 slug 与链接一致性校验。
  - 品牌详情页没有出现其他品牌的链接。
- 链接原样输出（包括 `#/?code=` 片段与参数）。
- **文章页没有放推广按钮**，沿用研究文章不放推广链接的既有做法。如需在文章中加入，请另行确认。
- 飞V 原有的单独「官网」按钮（flyv.site）已合并为统一的「访问官网」推广按钮；官网域名仍以文字形式保留在资料表中。

## 4. 套餐分类统计

纳入：周期套餐的月付价（不含限时 / 活动）。年付分类还包括周期套餐的年付价和年付小包。

| 分类 | 数量 | 分类 | 数量 |
|---|---|---|---|
| A 入门 ≤ ¥25 | 20 | ≤ ¥20 | 8 |
| B 主流 ¥25–60 | 21 | ≤ ¥25 | 20 |
| C 高阶 > ¥60 | 36 | ≤ ¥50 | 38 |
| ≥ 300 GB/月 | 53 | ≤ ¥100 | 55 |
| ≥ 500 GB/月 | 36 | 年付优惠 | 87 |
| ≥ 1000 GB/月 | 17 | 月付套餐合计 | 77 |

- 20 个品牌都同时出现在 2 个以上的主预算档位。
- 灵动云 ¥20 / ¥50 / ¥100 三档分别落在 A / B / C 三档；暮光 ¥180 · 1500 GB 落在高阶和 ≥1000GB。
- 未进入月付分类的 73 个方案：不限时流量包、独享定制、年付小包（年付小包已计入「年付优惠」）、2 个限时 / 活动方案。完整清单可运行 `npm run audit:plans` 查看。

## 5. 计算口径校验

- 每 GB 成本 = 入门套餐月付价 ÷ 每月流量。例：灵动云 ¥20 / 100 GB = ¥0.200（校验通过）。
- 年付折月价 = 同一入门套餐的年付总额 ÷ 12。例：灵动云 ¥204 → ¥17.00。
- 表头与页脚都注明了口径，不与中位数或其他档位混用。排行榜表的「每 GB 成本」也已改为入门套餐口径。

## 6. UI 检查

检查宽度：375 / 768 / 1024 / 1280 / 1440 / 1920。

- 首页、/2026/、/brands/、/compare/、/rankings/ 都没有页面级横向溢出。编辑名单表在 1280 及以上宽度不出现内部滚动，1179 以下切换为卡片（平板 2 列、手机 1 列）。
- 预算中心三档顶部对齐、等高，每档显示 8 条，其余放在 `<details>` 中（内容在 HTML 里）。专项分类为可用键盘切换的标签页，切换功能已验证。
- 品牌卡 3 / 2 / 1 列，等高，按钮贴底。
- 字体：系统中文字体栈，未加载 Web 字体，因此不需要 `font-display`。H1 桌面 44px、移动端 28px（风险页 H1 移动端由 36px 降为 28px）。

## 7. 构建与测试

- `npm run build`：通过。依次执行 import、validate、文章审计、风险审计、astro build、SEO 审计、plan-audit。
- `engine-selftest`：全部通过。
- `indexnow:dry`：未配置 `INDEXNOW_KEY`，已跳过，没有发送任何请求。
- **未执行**：TypeScript 检查（`@astrojs/check`）和 ESLint，项目中都未安装。安装需要下载依赖，本次没有执行。

## 8. 未解决 / 需站长确认

1. **域名冲突**：本次指令写的是 jcrank.world，项目配置与全部 canonical 用的是 `jichangrank.world`。本次未修改，请确认正式域名。
2. **BingSiteAuth.xml 未生成**：未设置 `BING_SITE_AUTH_USER` 环境变量。IndexNow 同样缺少密钥。
3. **缺失资料**（未编造）：
   - 大佬云「初云·福利版」、飞V「入门方案」、光速云「极速版」三个入门套餐没有年付价格，显示「无年付」。
   - Firefly 和光速云缺少倍率资料。
   - 星岛梦、光速云、U1S1 的节点数仅有文字描述。
4. 价格核实日期记为 2026-12-08（站长确认），站点的「资料更新」日期仍为 2026-12-07，没有随构建变化。如需把价格核实写入资料更新记录，请确认后补充。
5. 本次不承诺、也无法保证任何搜索引擎的排名位置。
