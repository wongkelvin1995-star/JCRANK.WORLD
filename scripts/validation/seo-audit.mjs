#!/usr/bin/env node
// AI Website Self-Audit & Self-Healing ENGINE — 构建产物 SEO / 链接 / 结构化数据检查
// 检查 dist/ 中全部 HTML：Title、Description、H1、Canonical、robots、JSON-LD、内部链接、图片 alt、推广链接 rel、sitemap 一致性。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DIST = path.join(ROOT, 'dist');
const SITE = 'https://jcrank.world';
if (!fs.existsSync(DIST)) { console.error('[seo] 未找到 dist/，请先构建'); process.exit(1); }

const files = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith('.html')) files.push(p); } })(DIST);

const errors = []; const warns = [];
const pages = [];
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const urlPath = (f) => '/' + path.relative(DIST, f).split(path.sep).join('/').replace(/index\.html$/, '').replace(/\.html$/, '/');

for (const f of files) {
  const html = fs.readFileSync(f, 'utf8');
  const p = urlPath(f);
  const get = (re) => (html.match(re)?.[1] ?? null);
  const page = {
    path: p,
    title: get(/<title>([^<]*)<\/title>/),
    desc: get(/<meta name="description" content="([^"]*)"/),
    canonical: get(/<link rel="canonical" href="([^"]*)"/),
    robots: get(/<meta name="robots" content="([^"]*)"/) ?? '',
    h1: (html.match(/<h1[\s>]/g) ?? []).length,
  };
  pages.push(page);
  const is404 = p === '/404/';
  if (!page.title) errors.push(`${p} 缺少 <title>`);
  if (!page.desc) errors.push(`${p} 缺少 meta description`);
  else if (decode(page.desc).length > 170) warns.push(`${p} description 偏长（${decode(page.desc).length} 字）`);
  if (page.h1 !== 1) errors.push(`${p} H1 数量为 ${page.h1}（应为 1）`);
  if (!is404 && page.canonical !== SITE + p) errors.push(`${p} canonical 不一致：${page.canonical}`);
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      const j = JSON.parse(m[1]);
      const s = JSON.stringify(j);
      if (/aggregateRating|"Review"/.test(s)) errors.push(`${p} 含评分/评论结构化数据（禁止虚假评分）`);
    } catch (e) { errors.push(`${p} JSON-LD 语法错误：${e.message}`); }
  }
  for (const m of html.matchAll(/<img\b[^>]*>/g)) if (!/\balt="/.test(m[0])) errors.push(`${p} 图片缺少 alt：${m[0].slice(0, 80)}`);
  for (const m of html.matchAll(/<a\b[^>]*href="(https?:\/\/[^"]+)"[^>]*>/g)) {
    const tag = m[0]; const href = decode(m[1]);
    if (href.startsWith(SITE)) continue;
    if (/[?&#].*(code|aff|ref|invite)=/i.test(href) && !/rel="[^"]*sponsored/.test(tag)) errors.push(`${p} 推广链接缺少 rel="sponsored"：${href}`);
  }
  for (const m of html.matchAll(/\bhref="(\/[^"]*)"/g)) {
    const href = decode(m[1]).split('#')[0].split('?')[0];
    if (!href || href.startsWith('//') || href.includes('${')) continue;
    const target = path.join(DIST, href);
    const ok = fs.existsSync(target) && fs.statSync(target).isFile() || fs.existsSync(path.join(target, 'index.html'));
    if (!ok) errors.push(`${p} 死链：${href}`);
    if (!/\.[a-z]+$/i.test(href) && !href.endsWith('/')) warns.push(`${p} 内部链接缺少结尾斜杠：${href}`);
  }
  // 加引号的表述是在引用、批评这类说法（例如避坑指南中的“永不跑路”警示表），不视为本站自己的宣称
  if (/全网第一|绝对稳定|永不跑路|100% ?解锁|保证匿名/.test(html.replace(/“(全网第一|绝对稳定|永不跑路|100% ?解锁|保证匿名)”/g, '').replace(/<li><b>「全网第一」[^<]*<\/b>|「全网第一」「绝对稳定」「永不跑路」「100% 解锁」「保证匿名」/g, ''))) warns.push(`${p} 出现禁止的绝对化表述，请人工确认是否为引用说明`);
}

// 重复检查
const dup = (key) => { const m = new Map(); for (const pg of pages) if (pg[key] && pg.path !== '/404/') m.set(pg[key], [...(m.get(pg[key]) ?? []), pg.path]); return [...m.entries()].filter(([, v]) => v.length > 1); };
for (const [t, ps] of dup('title')) errors.push(`Title 重复「${t}」：${ps.join(', ')}`);
for (const [t, ps] of dup('desc')) errors.push(`Description 重复：${ps.join(', ')}`);

// sitemap 一致性
const sm = fs.existsSync(path.join(DIST, 'sitemap.xml')) ? fs.readFileSync(path.join(DIST, 'sitemap.xml'), 'utf8') : '';
const smUrls = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(SITE, ''));
if (!smUrls.length) errors.push('sitemap.xml 为空或不存在');
for (const u of smUrls) {
  const pg = pages.find((x) => x.path === u);
  if (!pg) errors.push(`sitemap 包含不存在的页面：${u}`);
  else if (/noindex/.test(pg.robots)) errors.push(`sitemap 包含 noindex 页面：${u}`);
}
const noindex = pages.filter((x) => /noindex/.test(x.robots)).map((x) => x.path);
for (const pg of pages) if (!/noindex/.test(pg.robots) && !smUrls.includes(pg.path) && pg.path !== '/404/') warns.push(`可索引页面未进入 sitemap：${pg.path}`);
const robots = fs.existsSync(path.join(DIST, 'robots.txt')) ? fs.readFileSync(path.join(DIST, 'robots.txt'), 'utf8') : '';
if (!/Sitemap: https:\/\/jcrank\.world\/sitemap\.xml/.test(robots)) errors.push('robots.txt 缺少 Sitemap 声明');
if (/Disallow:\s*\/\s*$/m.test(robots)) errors.push('robots.txt 屏蔽了整站');

const report = [
  '# SEO 检查报告（构建产物自动检查）', '',
  `- 检查时间：${new Date().toISOString()}`,
  `- HTML 页面：${pages.length}；sitemap URL：${smUrls.length}；noindex 页面：${noindex.length}`,
  `- 错误：${errors.length}；警告：${warns.length}`, '',
  '## noindex 页面（无真实数据支持，暂不开放索引）', '', noindex.length ? noindex.map((x) => `- ${x}`).join('\n') : '无', '',
  '## 错误', '', errors.length ? errors.map((e) => `- ${e}`).join('\n') : '无', '',
  '## 警告', '', warns.length ? warns.map((e) => `- ${e}`).join('\n') : '无', '',
  '## 页面清单', '', '| 路径 | Title | robots |', '|---|---|---|',
  ...pages.sort((a, b) => a.path.localeCompare(b.path)).map((x) => `| ${x.path} | ${decode(x.title ?? '')} | ${x.robots} |`), '',
];
fs.mkdirSync(path.join(ROOT, 'reports'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'reports/seo-audit-report.md'), report.join('\n'));
console.log(`[seo] 页面 ${pages.length}，sitemap ${smUrls.length}，noindex ${noindex.length}，错误 ${errors.length}，警告 ${warns.length} → reports/seo-audit-report.md`);
if (errors.length) { console.error(errors.slice(0, 30).map((e) => '  - ' + e).join('\n')); process.exit(1); }
