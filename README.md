# 机场排行 · Airport Rank

https://jcrank.world/ ：一个中文机场推荐与机场排行研究站点，以第三方视角整理资料。基于 Astro 静态生成，部署在 Cloudflare Pages。

- 页面内容全部来自 `data/` 中的 Markdown 原始资料。构建时由数据引擎解析、校验、评分，生成 `src/generated/*.json`。
- 不虚构数据：缺失字段显示「暂无资料」或「待核实」。样本不足的品牌显示「待评估」，不给分数。
- 四类榜单相互独立：编辑推荐榜（编辑选择）、综合评分榜（ARS-1.0 模型）、商业推荐（推广关系披露）、专项排行（性价比 / 价格 / 流量 / 稳定 / 高端）。

## 环境要求

- Node.js ≥ 22.23.4（Astro 7 的要求；本地开发使用 v26.13.0）
- npm ≥ 9.6.5

```powershell
npm install
```

## 常用命令

| 命令 | 作用 |
|---|---|
| `npm run dev` | 导入 MD 后启动开发服务器 |
| `npm run build` | 完整构建：`prebuild`（导入 MD → 数据校验 → 文章检查 → 风险档案检查 → 生成 Bing/IndexNow 验证文件）→ `astro build` → `postbuild`（SEO 自检，有错误时以非零状态退出） |
| `npm run audit:risk` | 检查风险档案 `data/risk/archive.json`（编号、状态码、来源、“跑路”定性、品牌同名），输出 `reports/risk-archive-report.md` |
| `npm run audit:articles` | 检查 20 篇原创研究与 8 篇风险研究（字数、H2、导读、FAQ、相关文章、品牌引用、重复与相似段落），输出 `reports/article-wordcount-report.md` |
| `npm run preview` | 预览 `dist/` |
| `npm run import:md` | 仅运行 MD 导入，生成 `src/generated/*.json` 与 `reports/data-check-report.md` |
| `npm run validate` | 校验生成数据（品牌、套餐、评分、索引规则） |
| `npm run test:engine` | 评分引擎自测（22 项，使用 `scripts/validation/fixtures/`） |
| `npm run snapshot` | 保存当日数据快照到 `data/history/`（不覆盖已有快照），用于形成「排名变化」历史 |
| `npm run audit:seo` | 单独运行构建产物 SEO 检查，输出 `reports/seo-audit-report.md` |
| `npm run keywords` | 重新生成 `seo/keyword-map.csv`（200 个关键词 → 目标 URL，不含虚构搜索量）与 `reports/keyword-url-map.md`（20 篇文章的关键词 ↔ URL 映射） |
| `npm run images:latency -- "<截图目录>"` | 把站长提供的节点延迟截图压缩为 WebP，放到 `public/images/speedtests/<slug>/` |
| `npm run indexnow:dry` | 列出待提交 URL，不发送请求 |
| `npm run indexnow` | 部署成功后增量提交新增 / 变化 / 删除的 URL 到 IndexNow |

## 目录结构

```
data/
  airports/                 原始品牌资料 MD（只读，引擎不修改）
    推荐机场资料库_20家_2026-12-07.md
  risk/archive.json         机场风险观察档案（历史停运事件，手工维护）
  speedtests/latency-images.json   延迟截图 ↔ 记录的人工核对映射
  rankings/editorial-order.json    编辑推荐顺序与品牌别名
  rankings/assessments/            人工评估样本（稳定性等，JSON）
  */_TEMPLATE.md                   各类资料模板（以 _ 开头的文件不会被导入）
scripts/
  lib/        schema（Zod）、MD 解析、资料库解析、评分引擎
  import/     import-md、snapshot、compress-latency-images
  validation/ validate-data、engine-selftest、seo-audit、article-audit、risk-audit
  seo/        build-keyword-map
  indexnow.mjs、bing-siteauth.mjs
src/
  generated/  构建生成的数据（勿手改）
  config/site.ts  站点名称、作者、导航
  lib/        数据访问、路由与索引规则（routes.ts）
  components/ layouts/ pages/ styles/
content/      原创研究（Markdown，共 20 篇；articles/ 与 guides/ 保留原 URL，research/ 为新增 14 篇）
              risk/ 为风险研究专题 8 篇，URL 为 /risk-watch/<slug>/
public/       静态资源、_headers、_redirects、og-default.png
seo/keyword-map.csv
reports/      数据检查、SEO 检查、UI 测试报告
docs/         部署说明
```

## 资料更新流程（新增或修改 MD 后）

1. 把新的 MD 放进 `data/` 下对应目录（品牌资料库放 `data/airports/`）。原文件不要改名，也不要覆盖旧文件，新日期的资料另存一个新文件。
2. 运行 `npm run import:md`。
3. 打开 `reports/data-check-report.md`，检查 error / warn：字段冲突、无法识别的品牌、缺失字段、共享推广域名等。
4. 新品牌如果不在编辑推荐顺序里，会排在已排序品牌之后。需要调整顺序或补充别名时，编辑 `data/rankings/editorial-order.json`。
5. 有新测速截图时，逐张核对截图里的品牌、日期、时段和节点数，确认与 MD 记录一致；把文件名 → slug 写进 `scripts/import/compress-latency-images.mjs` 的 `MAP`，再运行 `npm run images:latency -- "<目录>"`。
6. 把核对后的映射写进 `data/speedtests/latency-images.json`。
7. 有站长实测的稳定性 / 测速样本时，按 `data/rankings/assessments/_TEMPLATE.json` 补充评估文件；样本达标后，品牌会自动进入综合评分榜。
8. 运行 `npm run validate` 和 `npm run test:engine`。
9. 运行 `npm run build`，确认 SEO 检查 0 错误。
10. 运行 `npm run preview`，抽查首页、排行榜、变动品牌的页面和手机布局。
11. 运行 `npm run snapshot`，保存当日快照，用于形成排名变化历史。
12. 部署（见 `docs/deploy-cloudflare-pages.md`），部署成功后运行 `npm run indexnow`。

## 原创研究中心

- 20 篇文章分布在 `content/articles/`（4 篇）、`content/guides/`（2 篇）与 `content/research/`（14 篇）。原有 6 篇保留原 URL；`/research/` 目录本身 301 到全部文章索引页 `/articles/`。
- frontmatter 字段由 `src/content.config.ts` 校验：`no`（1–20 编号）、`title`、`seoTitle`、`description`、`summary`（研究导读）、`keyword`（唯一主关键词）、`keywords`、`category`、`publishedAt`、`updatedAt`、`sourceType`、`dataNote`、`faq`（3–5 条）、`related`（3–4 个站内 URL）、`brands`（品牌 slug）。
- 页面模板为 `src/layouts/Article.astro`：面包屑、分类、H1、作者与日期、研究导读、目录、正文、FAQ、相关机场资料、相关研究、资料来源与商业关联披露、返回排行榜。结构化数据为 Article + FAQPage + BreadcrumbList，不含评分标记。
- 首页模块 13 与 `/articles/` 直接输出全部 20 张卡片，不分页、不轮播。
- 新增或修改文章后运行 `npm run audit:articles`（构建时也会自动运行，有错误即中止构建），再运行 `npm run keywords` 更新映射报告。
- 文章中的品牌数据只能引自品牌资料库或测速记录，并注明「品牌方提供资料，待核实」；不得写入资料库中没有的测速、节点数、价格、IP 纯净度或解锁结果。

## 机场风险观察中心

- 页面：`src/pages/risk-watch/index.astro`（16 个模块），专题文章：`src/pages/risk-watch/[slug].astro` + `content/risk/`（R01–R08，与 20 篇原创研究分开统计，不出现在首页模块 13 与 `/articles/`）。
- 档案数据：`data/risk/archive.json`，由 `src/lib/risk.ts` 用 Zod 校验，统计数字全部由档案计算，不含任何实时监控、在线率或探针数据。
- 每条记录必须有：公开来源（`evidenceSources`，含检索时间）、事实状态（A–G）、核实状态（独立核实 / 交叉核对 / 部分核对 / 单一来源）、状态修改记录与读者建议。`B 失联停服`只能用于本站已独立核实的事件。
- 新增或修改记录：编辑 `archive.json` → `npm run audit:risk` → `npm run build`。状态变化时在 `statusHistory` 追加一条，不删除历史；更正或撤回写入记录说明。
- 摘要、处理状态与退款状态中不得出现“跑路”定性；历史域名只以文字展示并提示请勿访问；仿冒或导流网站的地址不公开。
- 风险页不放购买入口；商业推荐品牌与非商业品牌采用同一核实标准；未经核实的线索不影响任何品牌的评分。
- 线索提交使用 `/contact/#correction`，本站没有在线表单后端。
## 数据与评分规则要点

- **ARS-1.0**：稳定性 25、性价比 20、速度 20、覆盖 10、IP 质量 10、客户端 5、透明度 5、历史 5。稳定性、性价比、速度三项核心维度都达到最低样本标准，且数据完整度 ≥ 80%，才计算综合分。
- 性价比按每 GB 月度成本自动计算。速度只采用非品牌方来源的测速：至少 6 条，覆盖至少 3 个日期，其中至少 2 条在晚高峰。品牌方提供的测速只展示，不参与评分。
- 限时、活动、节假日套餐不参与价格排行。流量单位按 1 TB = 1000 GB 计算（与资料原文口径一致）。
- 带推广参数的链接一律标注「推广链接」，并加 `rel="sponsored nofollow noopener"`；不会被标成官网。
- 没有真实数据支撑的页面（稳定性榜、月度报告）输出 `noindex`，也不进入 sitemap。数据达标后会自动开放索引（规则在 `src/lib/routes.ts`）。

## 待站长确认的事项

- 作者署名暂用「凯文」（`src/config/site.ts` 中 `author.confirmed: false`），页面未虚构作者简介。
- 联系邮箱未设置（`SITE.email = null`），联系页显示「联系邮箱正在开通中」。
- 各品牌的官网均未核实，目前只有推广链接。
- 灵动云、暮光加速、隐形人、飞V、浪网的推广链接共用子域名前缀 `varnexa`，可能存在关联运营，需要确认后决定是否在披露页说明。
- 浪网的节点延迟资料在原文中标为「待补充」。
