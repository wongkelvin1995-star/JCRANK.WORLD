#!/usr/bin/env node
// 风险档案自检（data/risk/archive.json）：来源、状态、品牌混淆、无证据定性、相关文章链接。
// 用法：node scripts/validation/risk-audit.mjs [--report]   （--report 写出 reports/risk-archive-report.md）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WRITE = process.argv.includes('--report');
const { records } = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/risk/archive.json'), 'utf8'));
const airports = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/generated/airports.json'), 'utf8'));
const riskArticles = fs.existsSync(path.join(ROOT, 'content/risk')) ? fs.readdirSync(path.join(ROOT, 'content/risk')).filter((f) => f.endsWith('.md') && !f.startsWith('_')).map((f) => `/risk-watch/${f.replace(/\.md$/, '')}/`) : [];

const STATUS = { A: '公告停运', B: '失联停服', C: '社区报告停服', D: '高风险观察', E: '待核实反馈', F: '已恢复运营', G: '已处理或已澄清' };
const VERIFY = { independently_verified: '本站已独立核实', cross_checked: '公开资料已交叉核对', partial: '部分核对', single_source: '单一来源' };
const errors = [], warns = [];
const ids = new Set();
const libNames = airports.flatMap((a) => [a.slug, a.nameZh, a.nameEn].filter(Boolean).map((x) => String(x).toLowerCase()));

for (const r of records) {
  const t = `${r.id} ${r.brandName}`;
  if (ids.has(r.id)) errors.push(`${t} 编号重复`); ids.add(r.id);
  if (!STATUS[r.eventType]) errors.push(`${t} 事件类别无效：${r.eventType}`);
  if (!VERIFY[r.verificationStatus]) errors.push(`${t} 核实状态无效：${r.verificationStatus}`);
  if (!r.evidenceSources?.length) errors.push(`${t} 没有资料来源`);
  for (const s of r.evidenceSources ?? []) {
    if (!/^https:\/\//.test(s.url)) errors.push(`${t} 来源不是 https 链接：${s.url}`);
    if (!s.retrievedAt) errors.push(`${t} 来源缺少检索日期：${s.url}`);
  }
  // 失联停服（B）需要本站独立核实；其他情况不得写成本站核实
  if (r.eventType === 'B' && r.verificationStatus !== 'independently_verified') errors.push(`${t} 标为“失联停服”但未经本站独立核实`);
  // 无证据定性：摘要与处理状态中不得出现“跑路”断言
  for (const k of ['eventSummary', 'resolutionStatus', 'refundStatus']) if (/跑路/.test(r[k] ?? '')) errors.push(`${t} ${k} 中出现“跑路”定性`);
  // 不得虚构实测：摘要中不应出现“本站实测/本站测试”
  if (/本站(实测|测试|测得)/.test(r.eventSummary)) errors.push(`${t} 摘要中出现本站实测表述`);
  // 品牌混淆：与品牌资料库同名或别名相同
  for (const n of [r.brandName, ...(r.aliases ?? [])]) if (libNames.includes(String(n).toLowerCase())) errors.push(`${t} 名称“${n}”与品牌资料库中的品牌相同，请核对身份`);
  const similar = airports.filter((a) => a.nameZh && r.brandName.length >= 2 && a.nameZh !== r.brandName && a.nameZh[0] === r.brandName[0] && a.nameZh.slice(-1) === r.brandName.slice(-1));
  for (const a of similar) if (!(r.identityNote ?? '').includes(a.nameZh)) warns.push(`${t} 与资料库品牌“${a.nameZh}”名称相近，identityNote 中应说明二者不同`);
  if (!r.statusHistory?.length) errors.push(`${t} 缺少状态修改记录`);
  if (!r.consumerAdvice?.length) errors.push(`${t} 缺少消费者建议`);
  for (const u of r.relatedArticles ?? []) if (!riskArticles.includes(u)) errors.push(`${t} 相关文章不存在：${u}`);
  if (!/^\d{4}/.test(r.eventDate)) errors.push(`${t} 事件时间格式错误`);
}
const byYear = records.reduce((m, r) => ((m[r.eventDate.slice(0, 4)] = (m[r.eventDate.slice(0, 4)] ?? 0) + 1), m), {});
console.log(`[risk] 风险档案 ${records.length} 条（${Object.entries(byYear).sort().reverse().map(([y, n]) => `${y}年 ${n}`).join('、')}）；来源 ${new Set(records.flatMap((r) => r.evidenceSources.map((s) => s.url))).size} 个；错误 ${errors.length}，警告 ${warns.length}`);
if (errors.length) console.error(errors.map((e) => '  ✗ ' + e).join('\n'));
if (warns.length) console.warn(warns.map((e) => '  ! ' + e).join('\n'));

if (WRITE) {
  const lines = [
    '# 机场风险档案核实报告', '',
    `- 生成时间：${new Date().toISOString().slice(0, 10)}（\`node scripts/validation/risk-audit.mjs --report\`）`,
    `- 档案数量：${records.length}；按年份：${Object.entries(byYear).sort().reverse().map(([y, n]) => `${y} 年 ${n} 条`).join('，')}`,
    `- 自动检查：错误 ${errors.length}，警告 ${warns.length}`,
    '- 核实方式：2026-12-07 逐一打开每条记录的公开来源页面，核对品牌名称、别名、历史域名、事件日期、事件经过与退款/迁移说明；同时打开第三方停运档案中同一品牌的详情页交叉比对。本站没有对任何一起事件进行独立的访问测试，也没有联系到任何运营方，因此没有一条记录标为“本站已独立核实”。', '',
    '| 编号 | 品牌 | 事件时间 | 事实状态 | 核实状态 | 来源数 | 退款/迁移 |',
    '|---|---|---|---|---|---|---|',
    ...records.map((r) => `| ${r.id} | ${r.brandName}${r.aliases.length ? `（${r.aliases.join('、')}）` : ''} | ${r.eventDateText} | ${r.eventType} ${STATUS[r.eventType]} | ${VERIFY[r.verificationStatus]} | ${r.evidenceSources.length} | ${r.refundStatus ?? '待核实'} |`),
    '', '## 逐条核对说明', '',
    ...records.flatMap((r) => [
      `### ${r.id} ${r.brandName}`, '',
      `- 来源：${r.evidenceSources.map((s) => `[${s.title}](${s.url})（${s.kind}，检索 ${s.retrievedAt}${s.note ? `；${s.note}` : ''}）`).join('；')}`,
      `- 身份核对：${r.identityNote ?? '无特别说明'}`,
      `- 历史域名：${r.historicalDomain.length ? r.historicalDomain.map((d) => `${d.domain}（${d.basis}）`).join('、') : '来源未给出可核对的域名，记为空'}`,
      `- 状态依据：${r.statusHistory.at(-1).note}`, '',
    ]),
    '## 错误', '', errors.length ? errors.map((e) => `- ${e}`).join('\n') : '无', '',
    '## 警告', '', warns.length ? warns.map((e) => `- ${e}`).join('\n') : '无', '',
  ];
  fs.writeFileSync(path.join(ROOT, 'reports/risk-archive-report.md'), lines.join('\n'));
  console.log('[risk] → reports/risk-archive-report.md');
}
if (errors.length) process.exit(1);
