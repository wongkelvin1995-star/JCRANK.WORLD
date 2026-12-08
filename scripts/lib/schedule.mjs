// 定时排行榜引擎（构建时与浏览器共用，Node 亦可直接运行）
// 规则：UTC+8 每 6 小时一期（00/06/12/18 点）；灵动云永久置顶；其余品牌用「日期 + 期序号」生成的种子做 Fisher-Yates 洗牌。
// 同一周期内任何客户端、任何刷新得到相同顺序；不使用 Math.random。

export const SCHEDULE_VERSION = 'SR-1.0';
export const PINNED_SLUG = 'lingdongyun';
export const PERIOD_HOURS = 6;
export const TZ_OFFSET_HOURS = 8;
export const HISTORY_DAYS = 30;
/** 定时排行榜上线的第一期（UTC+8）。只展示此期及之后的榜单，不生成上线前的历史。部署后请改为实际上线所在的周期。 */
export const LAUNCH_AT = '2026-12-08T12:00:00+08:00';

const H = 3600 * 1000;
const PERIOD_MS = PERIOD_HOURS * H;
const OFFSET_MS = TZ_OFFSET_HOURS * H;

/** 全局周期序号（自 1970-01-01 00:00 UTC+8 起每 6 小时 +1） */
export const periodIndex = (ms) => Math.floor((ms + OFFSET_MS) / PERIOD_MS);
/** 周期开始时刻（UTC 毫秒） */
export const periodStart = (idx) => idx * PERIOD_MS - OFFSET_MS;
export const LAUNCH_INDEX = periodIndex(Date.parse(LAUNCH_AT));

const pad = (n) => String(n).padStart(2, '0');
/** 周期在北京时间下的日期与时段 */
export const periodInfo = (idx) => {
  const d = new Date(periodStart(idx) + OFFSET_MS); // 平移后用 UTC getter 读取北京时间
  const date = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  const slot = Math.floor(d.getUTCHours() / PERIOD_HOURS); // 0..3
  return {
    idx, date, slot,
    time: `${pad(d.getUTCHours())}:00`,
    code: `${date.replace(/-/g, '')}-${pad(slot + 1)}`,
    issue: idx - LAUNCH_INDEX + 1, // 第 N 期（上线首期 = 1）
    startMs: periodStart(idx),
    endMs: periodStart(idx + 1),
  };
};

/** 32 位 FNV-1a 字符串哈希 */
export const hash32 = (s) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
};
/** mulberry32 伪随机数发生器：相同种子得到相同序列 */
export const mulberry32 = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const seedKey = (idx) => { const p = periodInfo(idx); return `jcrank|${SCHEDULE_VERSION}|${p.date}|${p.slot}`; };

/**
 * 某一期的展示顺序。slugs 为全部收录品牌 ID（顺序无关：内部先按 ID 排序，保证新增品牌后仍可复现）。
 * 返回去重后的完整列表，置顶品牌在第一位。
 */
export const orderFor = (slugs, idx) => {
  const uniq = [...new Set(slugs)].sort();
  const rest = uniq.filter((s) => s !== PINNED_SLUG);
  const rnd = mulberry32(hash32(seedKey(idx)));
  for (let i = rest.length - 1; i > 0; i--) { // Fisher-Yates
    const j = Math.floor(rnd() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return uniq.includes(PINNED_SLUG) ? [PINNED_SLUG, ...rest] : rest;
};

/**
 * 当期榜单 + 与上一期比较的展示顺序变化。
 * delta > 0 表示比上一期靠前；首期（或上一期早于上线）时 prev 为 null。
 */
export const boardFor = (slugs, idx) => {
  const cur = orderFor(slugs, idx);
  const hasPrev = idx - 1 >= LAUNCH_INDEX;
  const prev = hasPrev ? orderFor(slugs, idx - 1) : null;
  return {
    period: periodInfo(idx),
    first: !hasPrev,
    rows: cur.map((slug, i) => {
      const p = prev ? prev.indexOf(slug) : -1;
      return { slug, pos: i + 1, prev: p >= 0 ? p + 1 : null, delta: p >= 0 ? p - i : null };
    }),
  };
};

/** 已上线且不超过 HISTORY_DAYS 天的历史期（不含当期），新到旧 */
export const historyFor = (slugs, idx) => {
  const from = Math.max(LAUNCH_INDEX, idx - HISTORY_DAYS * (24 / PERIOD_HOURS));
  const out = [];
  for (let k = idx - 1; k >= from; k--) out.push({ period: periodInfo(k), order: orderFor(slugs, k) });
  return out;
};
