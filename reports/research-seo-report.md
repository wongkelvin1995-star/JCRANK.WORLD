# 原创研究中心升级 · 技术 SEO 与检查报告

- 报告日期：2026-12-07
- 构建命令：`npm run build`（Astro 7.4.14 静态生成）
- 结果：构建成功，65 个页面；prebuild 文章检查 0 错误 0 警告；postbuild SEO 检查 0 错误 0 警告。
- 本报告只记录实际运行过的检查。未运行的项目在第八节单独列出，不写作“已通过”。

## 一、交付内容

| 项目 | 结果 | 文件或位置 |
| --- | --- | --- |
| 原创研究文章 | 20 篇（保留并改写原有 6 篇，新增 14 篇） | `content/articles/`、`content/guides/`、`content/research/` |
| 正文字数 | 合计 31941 字，每篇 1518–1716 字 | `reports/article-wordcount-report.md` |
| 文章页面 | 20 个，全部静态生成完整正文 | `dist/{articles,guides,research}/*/index.html` |
| SEO 元数据 | 20 组，Title 与 Description 均互不重复 | 各文章 frontmatter 的 `seoTitle` 与 `description` |
| 首页模块 13 | 「机场排行 · 原创研究中心」，HTML 中直接输出 20 张卡片 | `src/pages/index.astro` |
| 全部文章索引 | `/articles/` 列出 20 篇，含 ItemList 结构化数据 | `src/pages/articles/index.astro` |
| 关键词映射 | 20 个主关键词互不重复，并与 200 词规划核对 | `reports/keyword-url-map.md`、`seo/keyword-map.csv` |
| sitemap | 61 个 URL，包含全部 20 篇文章 | `dist/sitemap.xml` |

## 二、URL 与 canonical

- 原有 6 篇保留原 URL：
  - `/articles/2026-airport-recommendation-guide/`
  - `/articles/how-airport-rankings-work/`
  - `/articles/speedtest-vs-stability/`
  - `/articles/stable-airport-eight-indicators/`
  - `/guides/airport-buying-risk-guide/`
  - `/guides/airport-price-traffic-cost/`
- 新增 14 篇使用 `/research/<slug>/`。`/research/` 目录本身没有列表页，在 `public/_redirects` 中 301 到 `/articles/`。该规则在 Cloudflare Pages 部署后生效，本地 `astro preview` 不执行 `_redirects`。
- 逐页检查了构建产物（20/20 通过）：
  - canonical 等于页面自身的绝对 URL，没有任何文章 canonical 指向首页；
  - `og:url` 与 canonical 一致；
  - 每页只有 1 个 H1；
  - 目录中的锚点全部能在页面中找到对应 id。

## 三、结构化数据

- 每篇文章包含以下 JSON-LD：
  - `Article`：标题、描述、作者「凯文」、发布与更新日期、主页面；
  - `FAQPage`：内容与页面上可见的 FAQ 一致；
  - `BreadcrumbList`：首页 › 原创研究 › 文章；
  - 全站通用的 `WebSite` 与 `Organization`。
- 没有 `aggregateRating`、`ratingValue` 或 `Review` 评分标记（逐页检查结果为 0）。

## 四、sitemap 与 robots

- `dist/sitemap.xml` 共 61 个 URL，其中 `/articles/`、`/guides/`、`/research/` 下的 20 篇文章全部在内。
- noindex 页面（4 个，无真实数据支撑，不进 sitemap）：`/404/`、`/monthly-reports/`、`/rankings/stability/`、`/risk-watch/`。
- `robots.txt`：`Allow: /`，只屏蔽 `/search-index.json`，并声明 sitemap 地址。文章路径没有被屏蔽。

## 五、IndexNow 准备

- 运行了 `npm run indexnow:dry`，输出为：未配置 `INDEXNOW_KEY`，已跳过提交，未向任何服务发送请求。
- 本次没有向 Bing 或 IndexNow 提交任何 URL，也没有收录结果。部署并配置密钥后运行 `npm run indexnow` 提交。

## 六、内部链接

| 链路 | 实现方式 |
| --- | --- |
| 首页 → 文章 | 模块 13 的 20 张卡片、「全部文章」链接 |
| 文章 → 品牌 | 文章页「相关机场资料」模块（来自 frontmatter 的 `brands`），附排行榜与对比工具链接 |
| 品牌 → 文章 | 新增品牌页第 20 节「相关原创研究」。优先列出引用该品牌资料的文章，不足 3 篇时用通用决策类研究补足；20 个品牌页都至少有 3 篇 |
| 文章 → 文章 | 每篇 3–4 篇相关研究，由检查脚本确认全部为有效站内 URL |
| 文章 → 首页 / 排行榜 | 面包屑首页链接、「返回机场排行榜」按钮；与枢纽页关键词重叠的 7 篇在正文中链接回对应枢纽页（`/rankings/`、`/2026/`、`/speedtests/`） |

构建产物死链检查（`seo-audit.mjs` 检查全部 65 个页面的站内链接）：0 个。

## 七、浏览器检查（本地预览 http://localhost:4331，构建产物）

| 检查项 | 结果 |
| --- | --- |
| 20 篇文章 HTTP 状态 | 全部 200，正文 HTML 完整（无空白页） |
| 首页卡片布局 | 360 / 390px 为 1 列，768px 为 2 列，1024 / 1280 / 1440 / 1920px 为 3 列；间距 20px，卡片圆角 12px |
| 首页模块标题 | 28px（移动端）至 36px（桌面），字重 700 |
| 卡片标题 / 摘要 | 18–19px / 700；摘要 14.5px，行高 1.8 |
| 文章页字号 | H1 30–38px；H2 26px（移动端 22px）；H3 20px（移动端 18px）；正文 17px（移动端 16px），行高 1.85；标签 12px |
| 字体栈 | "Noto Sans SC", "PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", "Source Han Sans SC", system-ui, sans-serif |
| 横向溢出 | 首页、`/articles/` 与 2 篇文章在 7 个宽度下都没有横向溢出 |
| 文章页模块顺序 | 依次为面包屑、标题、研究导读、正文、FAQ、相关机场资料、相关研究、来源与披露、返回按钮，与要求一致 |
| 控制台错误 | 首页、`/articles/`、2 篇文章页均无错误 |

检查中发现并修复的问题：

1. 模块 13 的标题原为 27px / 600，低于要求。已只针对该模块调整为 28–36px / 700，其他栏目标题不变。
2. 文章页移动端的 H2 和正文字号规则被后面的样式覆盖，没有生效。已提高选择器优先级，移动端改为 H2 22px、正文 16px。
3. 品牌页没有回链文章，内链没有形成闭环。已新增「相关原创研究」模块。
4. 关键词映射最初让文章抢占了首页、排行榜等枢纽页的商业关键词。已改为只按主关键词重定向，并跳过枢纽页；重叠的关键词在报告中单独列出。
5. SEO 检查把避坑指南中带引号、用来批评的“永不跑路”“100%解锁”当作本站自己的宣称。已改为忽略中文引号内的引用。

## 八、本次未执行或无法在本地验证的项目

- Cloudflare 部署后的线上 HTTP 状态、`_redirects` 中 `/research/` → `/articles/` 的实际跳转：需要部署后验证。
- Bing 收录与 IndexNow 提交：未执行，没有结果可报告。
- 真机（iOS / Android 实机浏览器）测试：未执行。本次移动端检查使用 iframe 模拟视口宽度。
- 导航中「研究文章」的名称没有改为「原创研究」：指令要求不得擅自更改导航，因此保留原名。
