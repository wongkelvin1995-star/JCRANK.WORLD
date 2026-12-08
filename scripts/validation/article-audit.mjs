#!/usr/bin/env node
// 原创研究文章自检：字数、结构、FAQ、相关链接、重复标题与相似段落、站内链接。
// 字数口径（与 Word「字数」一致）：每个汉字与中文标点计 1；连续的英文字母/数字串计 1；
// 不计 Markdown 语法、链接 URL、frontmatter（标题、摘要、FAQ 等单独统计）。
// 用法：node scripts/validation/article-audit.mjs [--report]  （--report 写出 reports/article-wordcount-report.md）
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const COLLECTIONS = { articles: 'content/articles', guides: 'content/guides', research: 'content/research', risk: 'content/risk' };
// 两个系列分别检查数量与总字数：原创研究 20 篇；风险观察专题 8 篇（合计 12000–14400 字）
const SERIES = {
  research: { label: '原创研究', bases: ['articles', 'guides', 'research'], count: 20 },
  risk: { label: '风险观察专题', bases: ['risk'], count: 8, total: [12000, 14400] },
};
const urlOf = (base, id) => (base === 'risk' ? `/risk-watch/${id}/` : `/${base}/${id}/`);
const noOf = (p) => `${p.base === 'risk' ? 'R' : ''}${String(p.data.no ?? '?').padStart(2, '0')}`;
const MIN = 1500, MAX = 1800;
const WRITE = process.argv.includes('--report');

export function plainText(md) {
  return md
    .replace(/```[\s\S]*?```/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/gm, '')
    .replace(/^\s*[-*+]\s+(\[[ xX]\]\s+)?/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/[*_`|#]/g, ' ');
}
export function countWords(md) {
  const t = plainText(md);
  const cjk = (t.match(/[㐀-鿿豈-﫿]/g) ?? []).length;
  const punct = (t.match(/[　-〿＀-￯—‘’“”…·]/g) ?? []).length;
  const latin = (t.match(/[A-Za-z0-9][A-Za-z0-9.+%/'’-]*/g) ?? []).length;
  return { total: cjk + punct + latin, cjk, punct, latin };
}

const posts = [];
for (const [base, dir] of Object.entries(COLLECTIONS)) {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) continue;
  for (const f of fs.readdirSync(abs).filter((x) => x.endsWith('.md') && !x.startsWith('_'))) {
    const raw = fs.readFileSync(path.join(abs, f), 'utf8');
    const { data, content } = matter(raw);
    posts.push({ base, id: f.replace(/\.md$/, ''), file: `${dir}/${f}`, data, content, url: urlOf(base, f.replace(/\.md$/, '')) });
  }
}
posts.sort((a, b) => (a.base === 'risk') - (b.base === 'risk') || (a.data.no ?? 99) - (b.data.no ?? 99));

const errors = [], warns = [];
const rows = [];
const paraIndex = new Map();
for (const p of posts) {
  const d = p.data;
  const wc = countWords(p.content);
  const h2 = (p.content.match(/^##\s+/gm) ?? []).length;
  const h3 = (p.content.match(/^###\s+/gm) ?? []).length;
  const tables = (p.content.match(/^\|.*\|\s*$/gm) ?? []).length > 0;
  const lists = /^\s*([-*]|\d+\.)\s+/m.test(p.content);
  const summaryLen = d.summary ? countWords(d.summary).total : 0;
  const faq = Array.isArray(d.faq) ? d.faq.length : 0;
  const related = Array.isArray(d.related) ? d.related.length : 0;
  const tag = `${noOf(p)} ${p.url}`;
  if (!d.no) errors.push(`${tag} 缺少文章编号 no`);
  if (wc.total < MIN || wc.total > MAX) errors.push(`${tag} 正文字数 ${wc.total}，不在 ${MIN}–${MAX} 范围内`);
  if (h2 < 5 || h2 > 8) errors.push(`${tag} H2 数量 ${h2}（应为 5–8）`);
  if (/^#\s+/m.test(p.content)) errors.push(`${tag} 正文中出现 H1（H1 由页面标题生成，正文不应再写 #）`);
  if (summaryLen < 100 || summaryLen > 150) errors.push(`${tag} 研究导读 ${summaryLen} 字（应为 100–150）`);
  if (faq < 3 || faq > 5) errors.push(`${tag} FAQ ${faq} 条（应为 3–5）`);
  if (related < 3 || related > 4) errors.push(`${tag} 相关文章 ${related} 篇（应为 3–4）`);
  if (!tables && !lists) errors.push(`${tag} 缺少对比表格或清单`);
  if (!/研究结论/.test(p.content)) errors.push(`${tag} 缺少「研究结论」章节`);
  if (!/适用范围/.test(p.content)) errors.push(`${tag} 结论中缺少「适用范围」说明`);
  if (!/消费者|选择建议|决策清单/.test(p.content)) warns.push(`${tag} 未发现消费者选择建议相关章节`);
  if (!d.seoTitle && (d.title ?? '').length > 60) warns.push(`${tag} 标题偏长`);
  const descLen = (d.description ?? '').length;
  if (descLen < 60 || descLen > 160) warns.push(`${tag} Meta Description ${descLen} 字（建议 60–160）`);
  for (const r of d.related ?? []) if (!posts.some((x) => x.url === r)) errors.push(`${tag} 相关文章链接无效：${r}`);
  for (const b of d.brands ?? []) if (!fs.existsSync(path.join(ROOT, 'src/generated/airports.json')) || !JSON.parse(fs.readFileSync(path.join(ROOT, 'src/generated/airports.json'), 'utf8')).some?.((a) => a.slug === b) && !(JSON.parse(fs.readFileSync(path.join(ROOT, 'src/generated/airports.json'), 'utf8')).items ?? []).some((a) => a.slug === b)) errors.push(`${tag} 品牌 slug 不存在：${b}`);
  // 段落级相似度：同一段落（去空白后 ≥ 40 字）在不同文章中重复出现
  for (const para of p.content.split(/\n\s*\n/).map((x) => plainText(x).replace(/\s+/g, '')).filter((x) => x.length >= 40)) {
    const prev = paraIndex.get(para);
    if (prev && prev !== p.url) errors.push(`${tag} 与 ${prev} 存在完全相同的段落：「${para.slice(0, 30)}…」`);
    else paraIndex.set(para, p.url);
  }
  if (p.base === 'risk' && !(d.sources ?? []).length) errors.push(`${tag} 风险专题缺少外部资料来源 sources`);
  rows.push({ no: noOf(p), base: p.base, url: p.url, title: d.title, category: d.category, keyword: d.keyword ?? '', wc, h2, h3, faq, related, summaryLen, tables });
}
// 标题、描述、主关键词重复
const dupe = (key) => { const m = new Map(); for (const p of posts) { const v = p.data[key]; if (v) m.set(v, [...(m.get(v) ?? []), p.url]); } return [...m].filter(([, v]) => v.length > 1); };
for (const [v, us] of dupe('title')) errors.push(`标题重复「${v}」：${us.join(', ')}`);
for (const [v, us] of dupe('description')) errors.push(`描述重复：${us.join(', ')}`);
for (const [v, us] of dupe('keyword')) warns.push(`主关键词重复「${v}」：${us.join(', ')}（可能造成站内关键词竞争）`);
// 3-gram 相似度：任意两篇正文的字符 8-gram 重合率
const grams = (s, n = 8) => { const t = plainText(s).replace(/\s+/g, ''); const g = new Set(); for (let i = 0; i + n <= t.length; i++) g.add(t.slice(i, i + n)); return g; };
const G = posts.map((p) => grams(p.content));
let maxSim = { v: 0, a: '', b: '' };
for (let i = 0; i < posts.length; i++) for (let j = i + 1; j < posts.length; j++) {
  let inter = 0; for (const g of G[i]) if (G[j].has(g)) inter++;
  const sim = inter / Math.min(G[i].size, G[j].size);
  if (sim > maxSim.v) maxSim = { v: sim, a: posts[i].url, b: posts[j].url };
  if (sim > 0.08) warns.push(`正文相似度偏高（8 字片段重合 ${(sim * 100).toFixed(1)}%）：${posts[i].url} ↔ ${posts[j].url}`);
}

const total = rows.reduce((s, r) => s + r.wc.total, 0);
const seriesStats = Object.entries(SERIES).map(([k, s]) => {
  const rs = rows.filter((r) => s.bases.includes(r.base));
  const sum = rs.reduce((a, r) => a + r.wc.total, 0);
  if (rs.length !== s.count) errors.push(`${s.label}应为 ${s.count} 篇，实际 ${rs.length} 篇`);
  if (s.total && (sum < s.total[0] || sum > s.total[1])) errors.push(`${s.label}正文合计 ${sum} 字，不在 ${s.total[0]}–${s.total[1]} 范围内`);
  return { key: k, ...s, n: rs.length, sum };
});
console.log(`[article] 文章 ${posts.length} 篇（${seriesStats.map((s) => `${s.label} ${s.n} 篇 ${s.sum} 字`).join('；')}）；错误 ${errors.length}，警告 ${warns.length}；最高相似度 ${(maxSim.v * 100).toFixed(1)}%（${maxSim.a} ↔ ${maxSim.b}）`);
for (const r of rows) console.log(`  ${String(r.no).padStart(3)} ${String(r.wc.total).padStart(4)} 字  H2 ${r.h2}  FAQ ${r.faq}  相关 ${r.related}  导读 ${r.summaryLen}  ${r.url}`);
if (errors.length) console.error(errors.map((e) => '  ✗ ' + e).join('\n'));
if (warns.length) console.warn(warns.map((e) => '  ! ' + e).join('\n'));

if (WRITE) {
  const lines = [
    '# 原创研究与风险专题文章字数统计报告', '',
    `- 生成时间：${new Date().toISOString()}`,
    `- 文章数量：${posts.length}；正文合计：**${total} 字**；平均 ${Math.round(total / Math.max(1, posts.length))} 字`,
    ...seriesStats.map((s) => `- ${s.label}：${s.n} 篇（要求 ${s.count} 篇），正文合计 **${s.sum} 字**${s.total ? `（要求 ${s.total[0]}–${s.total[1]} 字）` : ''}`),
    `- 统计口径：与 Microsoft Word「字数」一致——每个汉字与中文标点计 1，连续英文字母或数字串计 1；不计 Markdown 语法、链接网址、导航、页脚、Meta、研究导读、FAQ、相关文章与披露模块。`,
    `- 目标范围：每篇 ${MIN}–${MAX} 字；研究导读 100–150 字；H2 5–8 个；FAQ 3–5 条；相关文章 3–4 篇。`,
    `- 正文相似度（任意两篇的 8 字片段重合率）最高：${(maxSim.v * 100).toFixed(1)}%（${maxSim.a} ↔ ${maxSim.b}）`,
    `- 错误：${errors.length}；警告：${warns.length}`, '',
    '| 编号 | 分类 | 标题 | URL | 正文字数 | 其中汉字 | H2 | H3 | 表格 | 导读字数 | FAQ | 相关文章 |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.no} | ${r.category} | ${r.title} | ${r.url} | ${r.wc.total} | ${r.wc.cjk} | ${r.h2} | ${r.h3} | ${r.tables ? '有' : '清单'} | ${r.summaryLen} | ${r.faq} | ${r.related} |`),
    '', '## 错误', '', errors.length ? errors.map((e) => `- ${e}`).join('\n') : '无', '',
    '## 警告', '', warns.length ? warns.map((e) => `- ${e}`).join('\n') : '无', '',
  ];
  fs.writeFileSync(path.join(ROOT, 'reports/article-wordcount-report.md'), lines.join('\n'));
  console.log('[article] → reports/article-wordcount-report.md');
}
if (errors.length) process.exit(1);
