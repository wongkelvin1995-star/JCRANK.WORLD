#!/usr/bin/env node
// 构建前数据一致性校验：生成数据必须通过 Schema，排行引用必须指向已收录品牌。失败时中止构建。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { AirportSchema, SpeedtestSchema, RiskSchema, ReportSchema } from '../lib/schema.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const G = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'src/generated', f), 'utf8'));
const errors = [];

const check = (name, schema, data) => {
  const r = z.array(schema).safeParse(data);
  if (!r.success) r.error.issues.forEach((i) => errors.push(`${name}[${i.path.join('.')}] ${i.message}`));
};
const airports = G('airports.json');
check('airports', AirportSchema, airports);
check('speedtests', SpeedtestSchema, G('speedtests.json'));
check('risks', RiskSchema, G('risks.json'));
check('reports', ReportSchema, G('reports.json'));

const slugs = new Set();
for (const a of airports) { if (slugs.has(a.slug)) errors.push(`重复的品牌 slug：${a.slug}`); slugs.add(a.slug); }
const rankings = G('rankings.json');
for (const key of ['composite', 'value', 'price', 'traffic', 'stability', 'premium']) {
  for (const r of rankings[key]) if (!slugs.has(r.slug)) errors.push(`排行榜 ${key} 引用了未收录品牌：${r.slug}`);
}
for (const r of rankings.composite) {
  const s = rankings.byBrand[r.slug]?.score;
  if (!s?.qualified || s.score == null) errors.push(`综合评分榜包含未达标品牌：${r.slug}`);
}
const reportSlugs = new Set();
for (const r of G('reports.json')) { if (reportSlugs.has(r.slug)) errors.push(`重复的月报 slug：${r.slug}`); reportSlugs.add(r.slug); }

if (errors.length) {
  console.error('[validate] 数据校验失败：\n' + errors.map((e) => '  - ' + e).join('\n'));
  process.exit(1);
}
console.log(`[validate] 数据校验通过：品牌 ${airports.length}，综合评分 ${rankings.composite.length}`);
