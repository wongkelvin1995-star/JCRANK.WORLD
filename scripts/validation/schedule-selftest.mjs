// 定时排行榜引擎自检：node scripts/validation/schedule-selftest.mjs
import fs from 'node:fs';
import path from 'node:path';
import {
  periodIndex, periodInfo, orderFor, boardFor, historyFor, PINNED_SLUG, LAUNCH_INDEX, HISTORY_DAYS,
} from '../lib/schedule.mjs';

const airports = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'src/generated/airports.json'), 'utf8'));
const slugs = airports.map((a) => a.slug);
let fail = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) fail++; };
const bj = (s) => Date.parse(`${s}+08:00`);

// 1. 周期边界（北京时间 00/06/12/18）
const p = periodInfo(periodIndex(bj('2026-12-08T12:00:00')));
ok(p.date === '2026-12-08' && p.time === '12:00' && p.slot === 2, `12:00 整点进入第 3 时段（${p.code}）`);
ok(periodIndex(bj('2026-12-08T17:59:59.999')) === periodIndex(bj('2026-12-08T12:00:00')), '17:59:59 仍属 12:00 周期');
ok(periodIndex(bj('2026-12-08T18:00:00')) === periodIndex(bj('2026-12-08T12:00:00')) + 1, '18:00 进入下一周期');
ok(periodInfo(periodIndex(bj('2026-12-09T00:00:00'))).date === '2026-12-09' && periodInfo(periodIndex(bj('2026-12-08T23:59:00'))).time === '18:00', '跨日边界按北京时间计算');
ok(periodInfo(periodIndex(bj('2026-12-08T13:00:00'))).endMs === bj('2026-12-08T18:00:00'), '下一次更新时间 = 18:00');

// 2. 置顶、去重、无遗漏（检查 2000 期）
const now = periodIndex(Date.now());
let pinnedOk = true; let setOk = true; let detOk = true;
for (let k = now - 1000; k < now + 1000; k++) {
  const o = orderFor(slugs, k);
  if (o[0] !== PINNED_SLUG) pinnedOk = false;
  if (o.length !== slugs.length || new Set(o).size !== slugs.length || !slugs.every((s) => o.includes(s))) setOk = false;
  if (o.join() !== orderFor([...slugs].reverse(), k).join()) detOk = false;
}
ok(pinnedOk, '2000 期中灵动云始终第 1');
ok(setOk, '每期 20 家、无重复、无遗漏');
ok(detOk, '输入顺序不同（模拟不同客户端 / 页面）结果一致');

// 3. 同周期内确定、跨周期轮换
const a = orderFor(slugs, periodIndex(bj('2026-12-08T12:00:01')));
const b = orderFor(slugs, periodIndex(bj('2026-12-08T17:30:00')));
ok(a.join() === b.join(), '同一周期内任意时刻顺序相同（刷新不变）');
let rotated = 0; for (let k = now; k < now + 40; k++) if (orderFor(slugs, k).join() !== orderFor(slugs, k + 1).join()) rotated++;
ok(rotated === 40, `相邻 40 期均发生轮换（${rotated}/40）`);
const firstPos = {}; for (let k = now; k < now + 400; k++) { const s = orderFor(slugs, k)[1]; firstPos[s] = (firstPos[s] ?? 0) + 1; }
ok(Object.keys(firstPos).length === slugs.length - 1, `400 期内第 2 位覆盖全部 ${slugs.length - 1} 个非置顶品牌`);

// 4. 新增品牌自动适配
const more = orderFor([...slugs, 'zz-new-brand'], now);
ok(more.length === slugs.length + 1 && more[0] === PINNED_SLUG && more.includes('zz-new-brand'), '新增品牌自动加入轮换');

// 5. 变化计算与首期
const first = boardFor(slugs, LAUNCH_INDEX);
ok(first.first && first.rows.every((r) => r.prev == null && r.delta == null), '上线首期不显示历史变化（首期推荐）');
const nb = boardFor(slugs, LAUNCH_INDEX + 1);
const prevOrder = orderFor(slugs, LAUNCH_INDEX);
ok(nb.rows.every((r) => r.prev === prevOrder.indexOf(r.slug) + 1 && r.delta === r.prev - r.pos), '上一期顺序与变化值按真实上一期榜单计算');
ok(nb.rows[0].delta === 0, '置顶品牌变化值为 0（灰色横线）');

// 6. 历史：不早于上线、不超过 30 天
const h = historyFor(slugs, LAUNCH_INDEX + 500);
ok(h.length === HISTORY_DAYS * 4 && h.every((x) => x.period.idx >= LAUNCH_INDEX), `历史最多保留 ${HISTORY_DAYS} 天（${h.length} 期）`);
ok(historyFor(slugs, LAUNCH_INDEX).length === 0, '首期没有任何历史记录');

console.log(`\n当前周期：${periodInfo(now).code}（第 ${periodInfo(now).issue} 期），本期顺序：${orderFor(slugs, now).join(' > ')}`);
if (fail) { console.error(`\n${fail} 项失败`); process.exit(1); }
console.log('\n全部通过');
