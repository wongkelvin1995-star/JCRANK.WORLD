import type { APIRoute } from 'astro';
import { allRoutes } from '../lib/routes';
import { SITE } from '../config/site';

// 只包含可索引页面；lastmod 为真实内容修改日期（品牌资料日期 / 文章更新日期 / 页面修改日期）
export const GET: APIRoute = async () => {
  const routes = (await allRoutes()).filter((r) => r.indexable);
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${routes.map((r) => `  <url><loc>${SITE.url}${r.path}</loc><lastmod>${r.lastmod}</lastmod>${r.priority ? `<priority>${r.priority.toFixed(1)}</priority>` : ''}</url>`).join('\n')}
</urlset>
`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
