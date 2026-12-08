#!/usr/bin/env node
// 生成真实数据快照：data/rankings/snapshots/YYYY-MM-DD.json（已存在则拒绝覆盖，保留历史）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const G = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'src/generated', f), 'utf8'));
const date = process.argv[2] ?? new Date().toISOString().slice(0, 10);
const file = path.join(ROOT, 'data/rankings/snapshots', `${date}.json`);
if (fs.existsSync(file)) { console.error(`快照 ${date} 已存在，历史快照不可覆盖。`); process.exit(1); }

const airports = G('airports.json');
const rankings = G('rankings.json');
if (!airports.length) { console.error('尚无品牌资料，不生成空快照。'); process.exit(1); }

const snapshot = {
  methodVersion: rankings.methodVersion,
  createdAt: new Date().toISOString(),
  composite: rankings.composite.map(({ rank, slug, score }) => ({ rank, slug, score })),
  brands: airports.map((a) => ({
    slug: a.slug,
    nameZh: a.nameZh,
    updatedAt: a.updatedAt,
    verification: a.verification,
    nodeCount: a.nodeCount,
    packages: a.packages.map(({ name, priceMonthly, priceQuarterly, priceHalfYear, priceYearly, trafficGB }) => ({ name, priceMonthly, priceQuarterly, priceHalfYear, priceYearly, trafficGB })),
    score: rankings.byBrand[a.slug]?.score ?? null,
  })),
};
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify(snapshot, null, 2) + '\n');
console.log(`已生成快照 ${path.relative(ROOT, file)}（${airports.length} 个品牌）`);
