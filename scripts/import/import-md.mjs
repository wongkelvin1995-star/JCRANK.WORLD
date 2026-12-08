#!/usr/bin/env node
// Airport MD Data Intelligence ENGINE — 递归扫描 MD → 结构化 JSON → 校验 → 排行计算 → 资料检查报告
// 原始 MD 只读，绝不修改。用法：node scripts/import/import-md.mjs [--root <dir>] [--out <dir>] [--quiet]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import matter from 'gray-matter';
import { marked } from 'marked';
import { AirportSchema, SpeedtestSchema, RiskSchema, ReportSchema, AssessmentSchema } from '../lib/schema.mjs';
import { parseMarkdown, toList, toNumber, toDate, toCommercial, toVerification, packageFrom } from '../lib/parse-md.mjs';
import { buildRankings, METHOD_VERSION } from '../lib/score.mjs';
import { isLibrary, parseLibrary } from '../lib/parse-library.mjs';
import { LatencyTestSchema, BrandSpeedtestSchema } from '../lib/schema.mjs';

const args = process.argv.slice(2);
const arg = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const ROOT = path.resolve(arg('--root', path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')));
const OUT = path.resolve(arg('--out', path.join(ROOT, 'src/generated')));
const REPORT = path.resolve(arg('--report', path.join(ROOT, 'reports/data-check-report.md')));
const QUIET = args.includes('--quiet');

const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');
const exists = (p) => fs.existsSync(p);
const log = (...m) => { if (!QUIET) console.log('[import]', ...m); };

// ---------- 1. 递归扫描 ----------
const SKIP_DIRS = new Set(['node_modules', 'dist', '.astro', '.git', '.claude', 'src', 'scripts', 'reports', 'seo', 'public', 'docs', 'logs', '.indexnow', 'content']);
const SKIP_FILES = new Set(['readme.md', 'claude.md', 'deployment.md', 'changelog.md', 'license.md']);

function walk(dir, out = [], depth = 0) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (depth === 0 && SKIP_DIRS.has(ent.name)) continue;
      if (ent.name === 'node_modules' || ent.name.startsWith('.')) continue;
      walk(p, out, depth + 1);
    } else if (/\.(md|markdown)$/i.test(ent.name)) {
      if (ent.name.startsWith('_')) continue; // 模板与草稿
      if (depth === 0 && SKIP_FILES.has(ent.name.toLowerCase())) continue;
      out.push(p);
    }
  }
  return out;
}

function classify(file, parsed) {
  const t = String(parsed.frontmatter.type ?? '').toLowerCase();
  if (['airport', 'brand', '机场', '品牌'].includes(t)) return 'airport';
  if (['package', 'packages', '套餐'].includes(t)) return 'package';
  if (['speedtest', '测速'].includes(t)) return 'speedtest';
  if (['risk', '风险'].includes(t)) return 'risk';
  if (['report', 'monthly-report', '月报'].includes(t)) return 'report';
  const r = rel(file);
  if (r.startsWith('data/airports/')) return 'airport';
  if (r.startsWith('data/packages/')) return 'package';
  if (r.startsWith('data/speedtests/')) return 'speedtest';
  if (r.startsWith('data/risk/')) return 'risk';
  if (r.startsWith('data/reports/')) return 'report';
  if (r.startsWith('data/sources/')) return 'source';
  // 其他位置的 MD：若能识别出品牌名称且含套餐/官网/节点信息，则视为机场资料
  const hasName = parsed.frontmatter.nameZh || parsed.keyValues.some((k) => k.field === 'nameZh');
  const hasData = parsed.tablePackages.length || parsed.keyValues.some((k) => ['website', 'nodeCount', 'signupUrl'].includes(k.field)) || parsed.frontmatter.packages;
  if (hasName && hasData) return 'airport';
  return 'unclassified';
}

// ---------- 2. 工具 ----------
const editorial = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/rankings/editorial-order.json'), 'utf8'));
editorial.extra ??= [];
const slugByName = new Map();
for (const e of [...editorial.order, ...editorial.extra]) for (const n of [e.nameZh, ...(e.aliases ?? [])]) slugByName.set(n.toLowerCase(), e.slug);
function resolveSlug(fields) {
  if (fields.slug) return String(fields.slug).toLowerCase().trim();
  for (const n of [fields.nameZh, fields.headerName, fields.nameEn]) {
    const hit = n && slugByName.get(String(n).toLowerCase().trim());
    if (hit) return hit;
  }
  if (fields.nameEn) return String(fields.nameEn).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (fields.nameZh && /^[a-z0-9 -]+$/i.test(fields.nameZh)) return String(fields.nameZh).toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return null;
}
const validUrl = (v) => { try { const u = new URL(String(v).trim()); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; } };
function findImage(dir, slug) {
  for (const ext of ['svg', 'png', 'webp', 'jpg', 'jpeg', 'avif']) {
    const p = path.join(ROOT, 'public/images', dir, `${slug}.${ext}`);
    if (exists(p)) return `/images/${dir}/${slug}.${ext}`;
  }
  return null;
}

const issues = []; // { level, file, message }
const issue = (level, file, message) => issues.push({ level, file, message });

// ---------- 3. 读取与分类 ----------
const files = walk(ROOT);
const buckets = { library: [], airport: [], package: [], speedtest: [], risk: [], report: [], source: [], unclassified: [] };
for (const f of files) {
  let parsed;
  const raw = fs.readFileSync(f, 'utf8');
  if (isLibrary(raw)) {
    try { buckets.library.push({ file: rel(f), ...parseLibrary(raw, rel(f), resolveSlug) }); }
    catch (e) { issue('error', rel(f), `资料库解析失败：${e.message}`); }
    continue;
  }
  try { parsed = parseMarkdown(raw, rel(f)); }
  catch (e) { issue('error', rel(f), `无法解析 Frontmatter：${e.message}`); continue; }
  buckets[classify(f, parsed)].push({ file: rel(f), parsed });
}
log(`扫描到 ${files.length} 个 MD 文件`);

// ---------- 4. 机场品牌合并 ----------
const SCALAR = ['nameZh', 'nameEn', 'positioning', 'website', 'signupUrl', 'brandSource', 'nodeCount', 'ipType', 'thirdPartySubscription', 'refundPolicy', 'commercialRelation', 'verification', 'updatedAt', 'firstListedAt', 'logo', 'couponCode', 'couponDescription', 'couponValidUntil'];
const LIST = ['regions', 'lineTypes', 'protocols', 'clients', 'payments', 'support', 'useCases'];
const draft = new Map(); // slug → { values: {field: [{value, file}]}, packages, sections, files }

function collect(entry, defaults = {}) {
  const { parsed, file } = entry;
  const fields = { ...defaults };
  for (const kv of parsed.keyValues) if (fields[kv.field] == null) fields[kv.field] = kv.value;
  Object.assign(fields, Object.fromEntries(Object.entries(parsed.frontmatter).filter(([k]) => !k.startsWith('__'))));
  for (const k of Object.keys(parsed.frontmatter)) if (k.startsWith('__unknown:')) issue('info', file, `未识别的 Frontmatter 字段「${k.slice(10)}」，已保留在原文件中但未导入`);
  // 正文出现、Frontmatter 也出现且不同 → 文件内冲突
  for (const kv of parsed.keyValues) {
    const fmv = parsed.frontmatter[kv.field];
    if (fmv != null && String(fmv).trim() !== kv.value && !Array.isArray(fmv)) issue('warn', file, `字段「${kv.field}」Frontmatter 值（${fmv}）与正文值（${kv.value}）不一致，采用 Frontmatter 值`);
  }
  const slug = resolveSlug(fields);
  if (!slug) { issue('error', file, '无法确定品牌 slug：请在 Frontmatter 中提供 slug 或英文名称'); return null; }
  if (!draft.has(slug)) draft.set(slug, { values: {}, packages: [], sections: {}, files: [] });
  const d = draft.get(slug);
  d.files.push(file);
  for (const f of [...SCALAR, ...LIST]) {
    if (fields[f] == null || fields[f] === '') continue;
    (d.values[f] ??= []).push({ value: fields[f], file });
  }
  if (Array.isArray(fields.packages)) for (const p of fields.packages) d.packages.push(packageFrom(p, file));
  d.packages.push(...parsed.tablePackages);
  for (const [k, v] of Object.entries(parsed.sections)) d.sections[k] = v;
  return slug;
}

for (const e of buckets.airport) collect(e);
for (const e of buckets.package) {
  const brand = e.parsed.frontmatter.slug ?? e.parsed.frontmatter.nameZh ?? e.parsed.frontmatter['__unknown:brand'];
  if (!brand) { issue('error', e.file, '套餐文件缺少 brand / slug / 名称 字段，无法关联品牌'); continue; }
  collect(e);
}

const airports = [];
const conflicts = [];
const today = new Date().toISOString().slice(0, 10);
for (const [slug, d] of draft) {
  const conf = [];
  const pick = (f) => {
    const vals = d.values[f];
    if (!vals?.length) return null;
    const distinct = [...new Set(vals.map((v) => JSON.stringify(v.value)))];
    if (distinct.length > 1) conf.push({ field: f, values: distinct.map((x) => JSON.parse(x)).map(String), files: [...new Set(vals.map((v) => v.file))] });
    return vals[0].value;
  };
  const list = (f) => [...new Set((d.values[f] ?? []).flatMap((v) => toList(v.value)))];

  const websiteRaw = pick('website');
  const signupRaw = pick('signupUrl');
  const website = websiteRaw ? validUrl(websiteRaw) : null;
  const signupUrl = signupRaw ? validUrl(signupRaw) : null;
  if (websiteRaw && !website) issue('warn', d.files[0], `官网地址格式无效：${websiteRaw}`);
  if (signupRaw && !signupUrl) issue('warn', d.files[0], `注册链接格式无效：${signupRaw}`);
  if (website && signupUrl && website === signupUrl) issue('warn', d.files[0], '官网地址与注册链接相同：请确认该地址不是推广链接，避免将推广链接标注为唯一官网');
  if (website && /[?&](code|aff|ref|invite|inviter)=/i.test(website)) issue('warn', d.files[0], `官网地址包含推广参数（${website}），已改为待核实，建议分别填写官网与推广链接`);

  // 套餐去重：同名套餐价格不同 → 冲突
  const pkgByName = new Map();
  for (const p of d.packages) {
    const prev = pkgByName.get(p.name);
    if (prev) {
      for (const k of ['priceMonthly', 'priceQuarterly', 'priceHalfYear', 'priceYearly', 'trafficGB']) {
        if (prev[k] != null && p[k] != null && prev[k] !== p[k]) conf.push({ field: `套餐「${p.name}」${k}`, values: [String(prev[k]), String(p[k])], files: [prev.source, p.source] });
      }
      continue;
    }
    pkgByName.set(p.name, p);
  }

  const coupon = pick('couponCode') || pick('couponDescription')
    ? [{ code: pick('couponCode') ? String(pick('couponCode')) : null, description: pick('couponDescription') ? String(pick('couponDescription')) : null, validUntil: toDate(pick('couponValidUntil')) }]
    : [];
  const logo = pick('logo') ?? findImage('brands', slug);

  const rec = {
    slug,
    nameZh: String(pick('nameZh') ?? slug),
    nameEn: pick('nameEn') ? String(pick('nameEn')) : null,
    logo: logo ? String(logo) : null,
    positioning: pick('positioning') ? String(pick('positioning')) : null,
    website: website && !/[?&](code|aff|ref|invite|inviter)=/i.test(website) ? website : null,
    signupUrl,
    brandSource: pick('brandSource') ? String(pick('brandSource')) : null,
    packages: [...pkgByName.values()],
    nodeCount: toNumber(pick('nodeCount')),
    regions: list('regions'),
    lineTypes: list('lineTypes'),
    protocols: list('protocols'),
    ipType: pick('ipType') ? String(pick('ipType')) : null,
    clients: list('clients'),
    thirdPartySubscription: pick('thirdPartySubscription') ? String(pick('thirdPartySubscription')) : null,
    payments: list('payments'),
    refundPolicy: pick('refundPolicy') ? String(pick('refundPolicy')) : null,
    support: list('support'),
    coupons: coupon,
    useCases: list('useCases'),
    commercialRelation: toCommercial(pick('commercialRelation')),
    verification: toVerification(pick('verification')),
    updatedAt: toDate(pick('updatedAt')),
    firstListedAt: toDate(pick('firstListedAt')),
    sections: d.sections,
    sourceFiles: d.files,
    missing: [],
    conflicts: conf,
  };
  finalize(rec, d.files);
}

// ---------- 4b. 多品牌资料库 ----------
const libSpeedtests = [];
const latencyTests = [];
const brandSpeedtests = [];
for (const lib of buckets.library) {
  for (const u of lib.unparsed) issue('warn', lib.file, u);
  for (const b of lib.brands) {
    if (!b.slug) { issue('error', lib.file, `「${b.fields.nameZh}」无法确定 slug：请在 data/rankings/editorial-order.json 的 order 或 extra 中登记`); continue; }
    if (airports.some((a) => a.slug === b.slug)) { issue('warn', lib.file, `「${b.fields.nameZh}」已由其他 MD 收录，资料库中的同名品牌未重复导入，请人工核对差异`); continue; }
    const f = b.fields;
    const signupUrl = f.signupUrl ? validUrl(f.signupUrl) : null;
    const website = f.website ? validUrl(f.website) : null;
    const isAffiliate = signupUrl && /[?&#].*(code|aff|ref|invite)=/i.test(signupUrl);
    const rec = {
      slug: b.slug,
      nameZh: f.nameZh,
      nameEn: f.nameEn,
      logo: findImage('brands', b.slug),
      positioning: f.positioning,
      website: website && !/(code|aff|ref|invite)=/i.test(website) ? website : null,
      signupUrl,
      brandSource: f.brandSource,
      packages: b.packages,
      nodeCount: f.nodeCount,
      regions: f.regions,
      lineTypes: f.lineTypes,
      protocols: f.protocols,
      ipType: f.ipType,
      clients: f.clients,
      thirdPartySubscription: f.thirdPartySubscription,
      payments: f.payments,
      refundPolicy: f.refundPolicy,
      support: f.support,
      coupons: f.coupon ? [{ code: f.coupon.code, description: null, validUntil: null, discount: f.coupon.discount, applies: f.coupon.applies, excludes: f.coupon.excludes, restriction: f.coupon.restriction }] : [],
      useCases: f.useCases,
      commercialRelation: isAffiliate ? 'affiliate' : 'unknown',
      verification: '待核实',
      updatedAt: f.updatedAt,
      firstListedAt: f.firstListedAt,
      sections: {},
      foundedText: f.foundedText, highlights: f.highlights, audience: f.audience, overviewHtml: f.overviewHtml,
      regionNodes: f.regionNodes, nodeCountText: f.nodeCountText, regionNodesNote: f.regionNodesNote, lineText: f.lineText, multiplier: f.multiplier, trafficRules: f.trafficRules,
      deviceLimit: f.deviceLimit, systems: f.systems, systemsText: f.systemsText, usage: f.usage, clashImport: f.clashImport,
      downloadChannel: f.downloadChannel, streaming: f.streaming, aiTools: f.aiTools, serviceNotes: f.serviceNotes,
      supportHours: f.supportHours, trial: f.trial, paymentText: f.paymentText, purchaseSteps: f.purchaseSteps,
      pricingNotes: f.pricingNotes, testBlocks: b.testBlocks,
      sourceFiles: [lib.file],
      missing: [],
      conflicts: [],
    };
    if (!rec.website) issue('info', lib.file, `「${rec.nameZh}」资料仅提供推广链接，官网地址显示为「待核实」`);
    if (finalize(rec, [lib.file])) {
      libSpeedtests.push(...b.speedtests);
      latencyTests.push(...b.latencyTests);
      brandSpeedtests.push(...b.brandSpeedtests);
    }
  }
  // 推广域名共用子域前缀 → 可能存在关联运营，需人工确认后在商业披露中说明
  const byPrefix = new Map();
  for (const a of airports) {
    if (!a.signupUrl) continue;
    const host = new URL(a.signupUrl).hostname.split('.')[0];
    if (!byPrefix.has(host)) byPrefix.set(host, []);
    byPrefix.get(host).push(a.nameZh);
  }
  for (const [prefix, names] of byPrefix) if (names.length > 1 && !/^(www|vip\d*)$/.test(prefix)) issue('warn', lib.file, `推广链接共用子域前缀「${prefix}」：${names.join('、')}。是否存在关联运营需项目负责人确认，并在商业关系披露中说明`);
}

function finalize(rec, files) {
  const REQUIRED = { website: '官网地址', packages: '套餐资料', nodeCount: '节点数量', regions: '节点地区', lineTypes: '线路类型', protocols: '网络协议', clients: '客户端支持', payments: '支付方式', refundPolicy: '退款政策', support: '客服渠道', updatedAt: '资料更新日期' };
  for (const [k, label] of Object.entries(REQUIRED)) {
    const v = rec[k];
    if (v == null || (Array.isArray(v) && !v.length)) rec.missing.push(label);
  }
  if (!rec.updatedAt) issue('warn', files[0], `「${rec.nameZh}」缺少资料更新日期，品牌页将显示「待核实」`);
  if (rec.commercialRelation === 'unknown') issue('warn', files[0], `「${rec.nameZh}」未声明商业关系：页面将显示「商业关系待确认」，推广链接一律加 rel="sponsored nofollow"`);
  if (!rec.logo) issue('info', files[0], `「${rec.nameZh}」未找到 LOGO（public/images/brands/${rec.slug}.svg|png|webp），页面使用文字标识`);
  for (const p of rec.packages) {
    if ([p.priceMonthly, p.priceQuarterly, p.priceHalfYear, p.priceYearly, p.priceOneTime].every((x) => x == null)) issue('warn', p.source, `「${rec.nameZh}」套餐「${p.name}」缺少价格`);
    if (p.trafficGB == null && !p.trafficUnlimited) issue('warn', p.source, `「${rec.nameZh}」套餐「${p.name}」缺少流量`);
  }
  conflicts.push(...rec.conflicts.map((c) => ({ brand: rec.nameZh, ...c })));
  const v = AirportSchema.safeParse(rec);
  if (!v.success) { for (const e of v.error.issues) issue('error', files[0], `「${rec.nameZh}」字段 ${e.path.join('.')}：${e.message}`); return false; }
  airports.push(v.data);
  return true;
}

// ---------- 5. 测速、风险、月报 ----------
function simpleRecords(bucket, build, schema, label) {
  const out = [];
  for (const e of bucket) {
    const raw = fs.readFileSync(path.join(ROOT, e.file), 'utf8');
    const { data, content } = matter(raw);
    let rec;
    try { rec = build(data, content, e.file); } catch (err) { issue('error', e.file, `${label}解析失败：${err.message}`); continue; }
    const v = schema.safeParse(rec);
    if (!v.success) { for (const x of v.error.issues) issue('error', e.file, `${label}字段 ${x.path.join('.')}：${x.message}`); continue; }
    out.push(v.data);
  }
  return out;
}
const slugOf = (b) => resolveSlug({ slug: undefined, nameZh: b }) ?? String(b ?? '').toLowerCase();
const nullable = (v) => (v == null || v === '' ? null : String(v));
const bool = (v) => (v == null || v === '' ? null : /true|是|晚高峰|yes/i.test(String(v)));

const speedtests = simpleRecords(buckets.speedtest, (d, c, file) => ({
  id: path.basename(file).replace(/\.\w+$/, ''),
  brand: d.slug ?? slugOf(d.brand ?? d['机场品牌'] ?? d['品牌']),
  date: toDate(d.date ?? d['测试日期']),
  region: nullable(d.region ?? d['测试地区']),
  isp: nullable(d.isp ?? d['网络运营商'] ?? d['运营商']),
  device: nullable(d.device ?? d['测试设备']),
  node: nullable(d.node ?? d['测试节点']),
  downloadMbps: toNumber(d.download ?? d['下载速度']),
  uploadMbps: toNumber(d.upload ?? d['上传速度']),
  latencyMs: toNumber(d.latency ?? d['延迟']),
  jitterMs: toNumber(d.jitter ?? d['抖动']),
  lossPct: toNumber(d.loss ?? d['丢包率']),
  tool: nullable(d.tool ?? d['测试工具']),
  images: toList(d.images ?? d.image ?? d['原始截图']),
  conditions: nullable(d.conditions ?? d['测试条件']),
  conclusion: nullable(d.conclusion ?? d['研究结论']) ?? (c.trim() ? c.trim() : null),
  peakHour: bool(d.peakHour ?? d['晚高峰']),
  sourceFile: file,
}), SpeedtestSchema, '测速记录');

// JSON 形式的测速记录（data/speedtests/*.json，数组或单条；latency-images.json 是截图映射，不是测速记录）
for (const f of fs.existsSync(path.join(ROOT, 'data/speedtests')) ? fs.readdirSync(path.join(ROOT, 'data/speedtests')).filter((x) => x.endsWith('.json') && !x.startsWith('_') && x !== 'latency-images.json') : []) {
  const file = `data/speedtests/${f}`;
  try {
    const arr = [].concat(JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8')));
    arr.forEach((r, i) => {
      const v = SpeedtestSchema.safeParse({ images: [], conditions: null, conclusion: null, peakHour: null, ...r, id: r.id ?? `${f}-${i}`, sourceFile: file });
      if (v.success) speedtests.push(v.data); else v.error.issues.forEach((x) => issue('error', file, `测速记录[${i}] ${x.path.join('.')}：${x.message}`));
    });
  } catch (e) { issue('error', file, `JSON 解析失败：${e.message}`); }
}
for (const t of libSpeedtests) {
  const v = SpeedtestSchema.safeParse(t);
  if (v.success) speedtests.push(v.data); else v.error.issues.forEach((x) => issue('error', t.sourceFile, `测速记录 ${t.id} ${x.path.join('.')}：${x.message}`));
}
const latency = latencyTests.map((t) => LatencyTestSchema.safeParse(t)).filter((r) => r.success || (issue('error', 'latency', r.error.message), false)).map((r) => r.data);
const brandTests = brandSpeedtests.map((t) => BrandSpeedtestSchema.safeParse(t)).filter((r) => r.success || (issue('error', 'brand-speedtest', r.error.message), false)).map((r) => r.data);
// 节点延迟截图：data/speedtests/latency-images.json 记录「品牌 slug + 测试时间文本 → 图片」的人工核对映射
const imgMapFile = path.join(ROOT, 'data/speedtests/latency-images.json');
if (exists(imgMapFile)) {
  for (const m of JSON.parse(fs.readFileSync(imgMapFile, 'utf8')).items ?? []) {
    const t = latency.find((x) => x.brand === m.brand && (!m.dateText || x.dateText === m.dateText));
    if (!t) { issue('warn', 'data/speedtests/latency-images.json', `截图映射未找到对应记录：${m.brand} ${m.dateText ?? ''}`); continue; }
    if (!exists(path.join(ROOT, 'public', m.image))) { issue('warn', 'data/speedtests/latency-images.json', `截图不存在：public${m.image}`); continue; }
    t.images.push(m.image);
  }
}
for (const t of latency) if (!t.date) issue('info', t.sourceFile, `「${t.brand}」节点延迟记录未注明测试日期（${t.dateText ?? '无'}），页面显示日期未知`);
for (const t of speedtests) {
  if (!airports.some((a) => a.slug === t.brand)) issue('warn', t.sourceFile, `测速记录关联的品牌「${t.brand}」没有品牌资料，记录已保留但不会显示在品牌页`);
  for (const k of ['date', 'region', 'isp', 'tool']) if (t[k] == null) issue('info', t.sourceFile, `测速记录缺少「${k}」，页面显示为未知`);
  for (const img of t.images) if (!exists(path.join(ROOT, 'public', img))) issue('warn', t.sourceFile, `测速截图不存在：public${img}`);
}
// 未整理的测速截图
const referenced = new Set([...speedtests.flatMap((t) => t.images), ...latency.flatMap((t) => t.images)]);
const unprocessedShots = [];
(function scanShots(dir) {
  if (!exists(dir)) return;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) scanShots(p);
    else if (/\.(png|jpe?g|webp|avif)$/i.test(ent.name)) {
      const url = '/' + path.relative(path.join(ROOT, 'public'), p).split(path.sep).join('/');
      if (!referenced.has(url)) unprocessedShots.push(url);
    }
  }
})(path.join(ROOT, 'public/images/speedtests'));
for (const s of unprocessedShots) issue('info', `public${s}`, '测速截图尚无配套记录：需人工或由 Claude Code 读取截图后在 data/speedtests/ 建立记录（无法确认的字段保持未知）');

const risks = simpleRecords(buckets.risk, (d, c, file) => ({
  id: path.basename(file).replace(/\.\w+$/, ''),
  brand: d.slug ?? slugOf(d.brand ?? d['品牌']),
  date: toDate(d.date ?? d['事件时间']),
  type: d.type ?? d['类型'] ?? '其他',
  title: String(d.title ?? d['标题'] ?? '未命名事件'),
  source: nullable(d.source ?? d['信息来源']),
  status: d.status ?? d['核实状态'] ?? '待核实',
  followUp: nullable(d.followUp ?? d['后续处理']),
  bodyHtml: marked.parse(c, { async: false }),
  sourceFile: file,
}), RiskSchema, '风险记录');
for (const r of risks) if (!r.source) issue('warn', r.sourceFile, '风险记录缺少信息来源：页面将标注「来源待补充」且不会给出结论');

const reports = simpleRecords(buckets.report, (d, c, file) => ({
  slug: String(d.slug ?? path.basename(file).replace(/\.\w+$/, '')),
  title: String(d.title ?? d['标题']),
  period: String(d.period ?? d['统计周期'] ?? ''),
  publishedAt: toDate(d.publishedAt ?? d.date ?? d['发布日期']),
  snapshot: nullable(d.snapshot ?? d['数据快照']),
  methodologyVersion: String(d.methodologyVersion ?? METHOD_VERSION),
  description: String(d.description ?? d['摘要'] ?? ''),
  bodyHtml: marked.parse(c, { async: false }),
  sourceFile: file,
}), ReportSchema, '月度报告');
for (const r of reports) if (!r.snapshot || !exists(path.join(ROOT, r.snapshot))) issue('warn', r.sourceFile, '月度报告没有对应的真实数据快照文件：请先运行 npm run snapshot');

// ---------- 6. 评估记录与排行 ----------
const assessments = [];
const assessDir = path.join(ROOT, 'data/rankings/assessments');
for (const f of exists(assessDir) ? fs.readdirSync(assessDir).filter((x) => x.endsWith('.json') && !x.startsWith('_')) : []) {
  const file = `data/rankings/assessments/${f}`;
  try {
    const v = AssessmentSchema.safeParse(JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8')));
    if (v.success) assessments.push(v.data); else v.error.issues.forEach((x) => issue('error', file, `评估记录 ${x.path.join('.')}：${x.message}`));
  } catch (e) { issue('error', file, `JSON 解析失败：${e.message}`); }
}
const snapDir = path.join(ROOT, 'data/rankings/snapshots');
const snapshots = exists(snapDir) ? fs.readdirSync(snapDir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort() : [];
const snapshotData = snapshots.map((f) => ({ date: f.slice(0, 10), ...JSON.parse(fs.readFileSync(path.join(snapDir, f), 'utf8')) }));
const rankings = buildRankings(airports, speedtests, assessments, snapshotData.at(-1));

// ---------- 7. 编辑推荐榜 ----------
const editorialList = editorial.order.map((e, i) => ({ position: i + 1, nameZh: e.nameZh, slug: e.slug, listed: airports.some((a) => a.slug === e.slug) }));
// 指定顺序之外的已收录品牌：按资料出现顺序排在后面
const extraListed = airports.filter((a) => !editorial.order.some((e) => e.slug === a.slug)).map((a) => a.slug);

// ---------- 8. 写出 ----------
fs.mkdirSync(OUT, { recursive: true });
const write = (name, data) => fs.writeFileSync(path.join(OUT, name), JSON.stringify(data, null, 2) + '\n');
write('airports.json', airports);
write('speedtests.json', speedtests);
write('latency.json', latency);
write('brand-speedtests.json', brandTests);
write('risks.json', risks);
write('reports.json', reports);
write('rankings.json', rankings);
write('history.json', snapshotData.map((s) => ({ date: s.date, methodVersion: s.methodVersion, composite: s.composite ?? [] })));
write('editorial.json', { updatedAt: editorial.updatedAt, list: editorialList, extraListed });
write('meta.json', {
  methodVersion: METHOD_VERSION,
  counts: { airports: airports.length, packages: airports.reduce((s, a) => s + a.packages.length, 0), speedtests: speedtests.length, latencyTests: latency.length, brandSpeedtests: brandTests.length, risks: risks.length, reports: reports.length, scored: rankings.composite.length, snapshots: snapshots.length },
  lastDataUpdate: [...airports.map((a) => a.updatedAt), ...speedtests.map((t) => t.date), ...latency.map((t) => t.date)].filter(Boolean).sort().at(-1) ?? null,
});

// ---------- 9. 资料检查报告 ----------
const lvl = { error: '错误', warn: '警告', info: '提示' };
const lines = [
  '# 资料检查报告（Airport MD Data Intelligence ENGINE）',
  '',
  `- 生成日期：${today}`,
  `- 排名规则版本：${METHOD_VERSION}`,
  `- 扫描 MD 文件：${files.length}（资料库 ${buckets.library.length} / 机场 ${buckets.airport.length} / 套餐 ${buckets.package.length} / 测速 ${buckets.speedtest.length} / 风险 ${buckets.risk.length} / 月报 ${buckets.report.length} / 来源 ${buckets.source.length} / 未分类 ${buckets.unclassified.length}）`,
  `- 导入品牌：${airports.length}；套餐：${airports.reduce((s, a) => s + a.packages.length, 0)}；测速记录：${speedtests.length}；节点延迟记录：${latency.length}；品牌方测速：${brandTests.length}；风险记录：${risks.length}；月度报告：${reports.length}`,
  `- 进入综合评分榜：${rankings.composite.length}（其余品牌显示「待评估」）`,
  `- 未整理测速截图：${unprocessedShots.length}`,
  `- 历史数据快照：${snapshots.length}`,
  '',
  '## 编辑推荐榜收录状态',
  '',
  '| 顺序 | 品牌 | slug | 资料状态 |',
  '|---|---|---|---|',
  ...editorialList.map((e) => `| ${e.position} | ${e.nameZh} | ${e.slug} | ${e.listed ? '已收录' : '待提交 MD'} |`),
  '',
  '## 品牌资料完整度',
  '',
  airports.length ? '| 品牌 | 核实状态 | 商业关系 | 缺失字段 | 冲突 |\n|---|---|---|---|---|\n' + airports.map((a) => `| ${a.nameZh} | ${a.verification} | ${a.commercialRelation} | ${a.missing.join('、') || '无'} | ${a.conflicts.length} |`).join('\n') : '暂无品牌资料。将品牌 MD 放入 `data/airports/` 后重新运行 `npm run import:md`。',
  '',
  '## 数据冲突',
  '',
  conflicts.length ? conflicts.map((c) => `- **${c.brand}** · ${c.field}：${c.values.join(' ≠ ')}（${c.files.join('、')}）`).join('\n') : '未发现冲突。',
  '',
  '## 未分类 MD',
  '',
  buckets.unclassified.length ? buckets.unclassified.map((e) => `- ${e.file}：无法识别类型，请在 Frontmatter 添加 \`type: airport|package|speedtest|risk|report\``).join('\n') : '无。',
  '',
  '## 问题清单',
  '',
  issues.length ? issues.map((i) => `- [${lvl[i.level]}] \`${i.file}\` ${i.message}`).join('\n') : '未发现问题。',
  '',
];
fs.mkdirSync(path.dirname(REPORT), { recursive: true });
fs.writeFileSync(REPORT, lines.join('\n'));

const errors = issues.filter((i) => i.level === 'error').length;
log(`品牌 ${airports.length}，测速 ${speedtests.length}，风险 ${risks.length}，月报 ${reports.length}，综合评分 ${rankings.composite.length}`);
log(`问题：错误 ${errors}，警告 ${issues.filter((i) => i.level === 'warn').length}，提示 ${issues.filter((i) => i.level === 'info').length}，报告 → ${rel(REPORT)}`);
export const result = { airports, speedtests, risks, reports, rankings, issues, buckets };
