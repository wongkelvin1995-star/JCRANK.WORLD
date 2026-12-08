# Cloudflare Pages 部署说明

## 1. 创建项目

Cloudflare Dashboard → Workers & Pages → Create → Pages → 连接 Git 仓库（或用 `wrangler pages deploy dist` 直接上传）。

| 设置项 | 值 |
|---|---|
| Framework preset | Astro |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Root directory | `/`（仓库根目录） |
| Node 版本 | 环境变量 `NODE_VERSION=22.23.4` 或更高（Astro 7 要求 ≥ 22.23.4） |

`npm run build` 会依次运行导入、校验、构建和 SEO 自检。SEO 检查有错误时构建失败，错误页面不会被发布。

## 2. 环境变量（Settings → Environment variables，Production）

| 变量 | 用途 | 未设置时 |
|---|---|---|
| `NODE_VERSION` | 构建使用的 Node 版本 | 使用 Cloudflare 默认版本，可能低于 Astro 要求 |
| `INDEXNOW_KEY` | IndexNow 密钥（8–128 位字母、数字或 `-`）。构建时生成 `/<KEY>.txt` | 不生成密钥文件；`npm run indexnow` 跳过提交 |
| `BING_SITE_AUTH_USER` | Bing Webmaster 提供的 BingSiteAuth.xml 中的 user 值，构建时生成 `/BingSiteAuth.xml` | 不生成该文件 |
| `PUBLIC_BING_VERIFY` | 另一种验证方式：`<meta name="msvalidate.01">` 的 content 值 | 不输出该 meta |

`.env.example` 列出了这几个变量。本地使用时复制为 `.env`；`.env` 已被 `.gitignore` 排除。

## 3. 自定义域名

1. Pages 项目 → Custom domains → 添加 `jcrank.world` 和 `www.jcrank.world`。
2. www → 根域名 301：在 Cloudflare 的 Rules → Redirect Rules（或 Bulk Redirects）新建规则：
   - 条件：`http.host eq "www.jcrank.world"`
   - 动作：动态重定向到 `concat("https://jcrank.world", http.request.uri.path)`，状态码 301，保留查询字符串。
3. SSL/TLS → Edge Certificates：开启 Always Use HTTPS。
4. `*.pages.dev` 预览域名：每个页面的 canonical 都指向 `https://jcrank.world/`，不会产生重复收录问题。

## 4. 已包含的边缘配置

- `public/_headers`：安全响应头（nosniff、Referrer-Policy、X-Frame-Options、Permissions-Policy、HSTS）；`/_astro/*` 长期缓存（immutable）；`/images/*` 缓存 7 天；`/search-index.json` 设 `X-Robots-Tag: noindex`。
- `public/_redirects`：`/index.html` → `/` 等路径规范化。
- 404：`dist/404.html`，Cloudflare Pages 会自动使用。

## 5. 部署后

1. 打开 https://jcrank.world/robots.txt 和 https://jcrank.world/sitemap.xml，确认可以访问。
2. 如果配置了 `INDEXNOW_KEY`：访问 `https://jcrank.world/<KEY>.txt`，确认返回内容是密钥本身。
3. 在本地（`dist/` 与线上版本一致时）运行：
   ```powershell
   npm run indexnow:dry
   npm run indexnow
   ```
   提交结果写入 `logs/indexnow.log`。只有 HTTP 200/202 才视为成功并更新 `.indexnow/state.json`；失败时不更新状态，下次运行会重新提交。
4. Bing Webmaster Tools：添加站点 → 选择 XML 文件或 meta 验证 → 提交 sitemap `https://jcrank.world/sitemap.xml`。

## 6. 注意

- 文中提到的提交、验证和收录都要以 Bing Webmaster 后台的实际结果为准。本项目不保证收录或排名。
- 原始 MD 资料在仓库的 `data/` 中，构建时只读取，不会修改。
