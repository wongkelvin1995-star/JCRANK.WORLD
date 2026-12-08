// 套餐数据库与推广链接审计（构建后运行：node scripts/validation/plan-audit.mjs [--report]）
// 检查：品牌数量与推广链接（https、按 slug 唯一）、预算分类统计、每 GB 成本与年付折月价、
// 编辑推荐顺序、价格核实状态、dist 中所有推广按钮的 slug 映射 / target / rel、Title 与 H1 重复。
import fs from 'node:fs';
import path from 'node:path';
import { isLimited } from '../lib/score.mjs';

const ROOT = process.cwd();
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const airports = read('src/generated/airports.json');
const editorial = read('src/generated/editorial.json');
const verify = read('data/editorial/verification.json');
const REPORT = process.argv.includes('--report');
const REL = 'sponsored nofollow noopener noreferrer';
const errors = []; const warns = []; const info = [];
const r3 = (n) => Math.round(n * 1000) / 1000;

// 1. 品牌与推广链接
const bySlug = new Map(airports.map((a) => [a.slug, a]));
if (airports.length !== 20) errors.push(`品牌数量为 ${airports.length}，预期 20`);
const linkOwner = new Map();
for (const a of airports) {
  if (!a.signupUrl) { errors.push(`${a.slug} 缺少推广链接`); continue; }
  if (!/^https:\/\//.test(a.signupUrl)) errors.push(`${a.slug} 推广链接不是 https：${a.signupUrl}`);
  if (linkOwner.has(a.signupUrl)) errors.push(`${a.slug} 与 ${linkOwner.get(a.signupUrl)} 使用相同推广链接`);
  linkOwner.set(a.signupUrl, a.slug);
}
if (bySlug.get('firefly')?.nameEn && !/^Firefly$/i.test(bySlug.get('firefly').nameEn)) errors.push(`Firefly 英文名被改为 ${bySlug.get('firefly').nameEn}`);

// 2. 预算分类（与 src/lib/data.ts monthlyPlans / yearlyPlans 同口径）
const monthly = airports.flatMap((a) => a.packages.filter((p) => p.category === 'cycle' && !isLimited(p) && p.priceMonthly != null).map((p) => ({ slug: a.slug, plan: p.name, price: p.priceMonthly, gb: p.trafficGB })));
const yearly = airports.flatMap((a) => a.packages.filter((p) => (p.category === 'cycle' || p.category === 'mini') && !isLimited(p) && p.priceYearly != null).map((p) => ({ slug: a.slug, plan: p.name, price: p.priceYearly, gb: p.trafficGB })));
const excluded = airports.flatMap((a) => a.packages.filter((p) => p.category !== 'cycle' || isLimited(p)).map((p) => `${a.nameZh}·${p.name}（${p.category}${isLimited(p) ? '·限时' : ''}）`));
const count = (f) => monthly.filter(f).length;
const cats = {
  'A 入门 ≤25': count((p) => p.price <= 25), 'B 主流 25<x≤60': count((p) => p.price > 25 && p.price <= 60), 'C 高阶 >60': count((p) => p.price > 60),
  '≤20': count((p) => p.price <= 20), '≤25': count((p) => p.price <= 25), '≤50': count((p) => p.price <= 50), '≤100': count((p) => p.price <= 100),
  '≥300GB': count((p) => (p.gb ?? 0) >= 300), '≥500GB': count((p) => (p.gb ?? 0) >= 500), '≥1000GB': count((p) => (p.gb ?? 0) >= 1000), '年付': yearly.length,
};
if (cats['A 入门 ≤25'] + cats['B 主流 25<x≤60'] + cats['C 高阶 >60'] !== monthly.length) errors.push('三档主分类之和不等于月付套餐总数');
// 简报示例：灵动云 20/50/100 分属三档；暮光 ¥180 1500GB 属高阶且 ≥1000GB
const ld = monthly.filter((p) => p.slug === 'lingdongyun').map((p) => p.price);
if (!(ld.includes(20) && ld.includes(50) && ld.includes(100))) errors.push(`灵动云月付档位异常：${ld.join('/')}`);
const mg = monthly.find((p) => p.slug === 'muguang' && p.price === 180);
if (!mg || mg.gb < 1000) errors.push('暮光加速 ¥180 档位未进入高阶 / ≥1000GB 分类');
const multiTier = [...new Set(monthly.map((p) => p.slug))].filter((s) => new Set(monthly.filter((p) => p.slug === s).map((p) => (p.price <= 25 ? 'A' : p.price <= 60 ? 'B' : 'C'))).size > 1);
info.push(`同时出现在多个主预算档位的品牌：${multiTier.length} 个`);

// 3. 计算校验
const entry = (a) => { const c = a.packages.filter((p) => p.category === 'cycle' && !isLimited(p) && p.priceMonthly != null); return c.length ? c.reduce((m, p) => (p.priceMonthly < m.priceMonthly ? p : m)) : null; };
const calc = airports.map((a) => { const e = entry(a); return { slug: a.slug, name: a.nameZh, plan: e?.name, price: e?.priceMonthly, gb: e?.trafficGB, perGB: e?.trafficGB ? r3(e.priceMonthly / e.trafficGB) : null, yearly: e?.priceYearly ?? null, yearlyMonthly: e?.priceYearly != null ? Math.round(e.priceYearly / 12 * 100) / 100 : null }; });
const ldc = calc.find((c) => c.slug === 'lingdongyun');
if (!(ldc.price === 20 && ldc.gb === 100 && ldc.perGB === 0.2)) errors.push(`灵动云每 GB 成本校验失败：${JSON.stringify(ldc)}`);
for (const c of calc) if (c.yearly == null) warns.push(`${c.name} 入门套餐「${c.plan}」无年付价格（年付折月价显示「无年付」）`);

// 4. 编辑顺序与核实状态
const order = editorial.list.filter((e) => e.listed).map((e) => e.slug);
const EXPECT = ['lingdongyun', 'muguang', 'weifeng', 'feimaoyun', 'dalaoyun', 'flyv', 'langwang', 'yinxingren', 'tiziyun', 'wuyou', 'firefly'];
EXPECT.forEach((s, i) => { if (order[i] !== s) errors.push(`编辑顺序第 ${i + 1} 位应为 ${s}，实际 ${order[i]}`); });
if (verify.prices.status !== '已核实') errors.push('价格核实状态不是「已核实」');
for (const [k, f] of Object.entries(verify.fields)) if (f.status === '已核实') warns.push(`字段 ${k} 标为已核实，请确认是否有核实依据`);

// 5. dist：推广按钮映射、target、rel；Title / H1 重复
const DIST = path.join(ROOT, 'dist');
const pages = [];
const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (f.name === 'index.html') pages.push(p); } };
if (fs.existsSync(DIST)) walk(DIST); else errors.push('dist 不存在，请先构建');
const titles = new Map(); const h1s = new Map();
let sponsored = 0; let checkedBlocks = 0;
const coverage = {};
for (const file of pages) {
  const html = fs.readFileSync(file, 'utf8');
  const url = '/' + path.relative(DIST, path.dirname(file)).split(path.sep).join('/') + '/';
  const u = url.replace('//', '/');
  if (!/<meta name="robots" content="noindex/.test(html)) {
    const t = html.match(/<title>([^<]*)<\/title>/)?.[1]; if (t) titles.set(t, [...(titles.get(t) ?? []), u]);
    const h = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]?.replace(/<[^>]+>/g, '').trim(); if (h) h1s.set(h, [...(h1s.get(h) ?? []), u]);
  }
  for (const m of html.matchAll(/<a\b[^>]*\bhref="(https:[^"]+)"[^>]*>/g)) {
    const tag = m[0]; const href = m[1].replace(/&amp;/g, '&');
    if (!linkOwner.has(href)) continue;
    sponsored++;
    coverage[u] = (coverage[u] ?? 0) + 1;
    const rel = tag.match(/\brel="([^"]+)"/)?.[1];
    if (rel !== REL && !(bySlug.get(linkOwner.get(href))?.commercialRelation === 'none')) errors.push(`${u} 推广链接 rel 异常：${rel}`);
    if (!/\btarget="_blank"/.test(tag)) errors.push(`${u} 推广链接缺少 target="_blank"：${href}`);
  }
  // 行级映射：同一行/卡片内的站内品牌链接与推广链接必须属于同一 slug
  for (const blk of html.matchAll(/<(tr|li|article)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
    const inner = blk[2];
    const brands = [...new Set([...inner.matchAll(/href="\/brands\/([a-z0-9-]+)\/"/g)].map((x) => x[1]))];
    const outs = [...inner.matchAll(/href="(https:[^"]+)"/g)].map((x) => x[1].replace(/&amp;/g, '&')).filter((h) => linkOwner.has(h));
    if (brands.length !== 1 || !outs.length) continue;
    checkedBlocks++;
    for (const h of outs) if (linkOwner.get(h) !== brands[0]) errors.push(`${u} 品牌 ${brands[0]} 的官网按钮指向 ${linkOwner.get(h)} 的链接`);
  }
  // 品牌详情页：页面内所有推广链接都必须属于该品牌
  const bm = u.match(/^\/brands\/([a-z0-9-]+)\/$/);
  if (bm && bySlug.has(bm[1])) for (const m of html.matchAll(/href="(https:[^"]+)"/g)) { const h = m[1].replace(/&amp;/g, '&'); if (linkOwner.has(h) && linkOwner.get(h) !== bm[1]) errors.push(`${u} 出现其他品牌推广链接（${linkOwner.get(h)}）`); }
}
for (const [t, us] of titles) if (us.length > 1) errors.push(`重复 Title「${t}」：${us.join(', ')}`);
for (const [h, us] of h1s) if (us.length > 1) errors.push(`重复 H1「${h}」：${us.join(', ')}`);
// 首页编辑名单顺序
const home = fs.existsSync(path.join(DIST, 'index.html')) ? fs.readFileSync(path.join(DIST, 'index.html'), 'utf8') : '';
const edBlock = home.match(/<table class="data ed-table">[\s\S]*?<\/table>/)?.[0] ?? '';
const homeOrder = [...edBlock.matchAll(/<td class="ed-brand"><a class="brand" href="\/brands\/([a-z0-9-]+)\/"/g)].map((x) => x[1]);
if (homeOrder.length !== 20) errors.push(`首页编辑名单行数 ${homeOrder.length}，预期 20`);
homeOrder.forEach((s, i) => { if (order[i] && s !== order[i]) errors.push(`首页编辑名单第 ${i + 1} 位为 ${s}，应为 ${order[i]}`); });

const out = {
  brands: airports.length, monthlyPlans: monthly.length, yearlyPlans: yearly.length, categories: cats,
  excludedFromCategories: excluded.length, sponsoredLinks: sponsored, rowBlocksChecked: checkedBlocks,
  pagesWithSponsoredLinks: Object.keys(coverage).length, indexablePages: titles.size,
};
console.log(`[plan-audit] ${JSON.stringify(out)}`);
if (REPORT) {
  console.log('\n入门套餐计算（每 GB = 月付价 ÷ 每月流量；年付折月 = 年付 ÷ 12）：');
  for (const c of calc) console.log(`  ${c.name.padEnd(6, '　')} ${c.plan} ¥${c.price} / ${c.gb}GB → ¥${c.perGB}/GB；年付 ${c.yearly ?? '—'} → ${c.yearlyMonthly ?? '—'}/月`);
  console.log(`\n未纳入预算分类的套餐（${excluded.length}）：\n  ${excluded.join('\n  ')}`);
  console.log('\n各页面推广链接数：'); for (const [u, n] of Object.entries(coverage).sort()) if (!u.startsWith('/brands/') || u === '/brands/') console.log(`  ${u} ${n}`);
  info.forEach((x) => console.log(`[info] ${x}`));
}
warns.forEach((w) => console.warn(`[warn] ${w}`));
if (errors.length) { errors.forEach((e) => console.error(`[error] ${e}`)); process.exit(1); }
console.log('[plan-audit] 通过');
