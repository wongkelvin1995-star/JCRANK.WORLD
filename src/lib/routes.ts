// 页面注册表：可索引性与 sitemap 共用同一套规则，确保「无真实数据的专题不开放索引」。
import { getCollection } from 'astro:content';
import { airports, rankings, speedtests, latencyTests, reports, risks, meta, brandIndexable } from './data';
import { riskRecords, riskStats } from './risk';

export const LAUNCH = '2026-12-07'; // 首发内容真实修改日期；修改静态页面时同步更新对应条目
const dataDate = meta.lastDataUpdate ?? LAUNCH;

// 页面内容的真实修改日期（与资料日期取较晚者）。只在页面内容确实改动时更新；定时排行榜的 6 小时轮换不计入。
// 2026-12-08：价格核实、预算中心、编辑名单表、品牌卡、套餐对比、推广入口与披露更新。
const PAGE_UPDATES: [RegExp, string][] = [
  [/^\/$/, '2026-12-08'],
  [/^\/rankings\/([a-z]+\/)?$/, '2026-12-08'],
  [/^\/2026\/$/, '2026-12-08'],
  [/^\/brands\/([a-z0-9-]+\/)?$/, '2026-12-08'],
  [/^\/compare\/$/, '2026-12-08'],
  [/^\/(disclosure|privacy|methodology)\/$/, '2026-12-08'],
];
const pageUpdated = (path: string) => PAGE_UPDATES.find(([re]) => re.test(path))?.[1];

export const RANK_TOPICS = {
  value: { title: '性价比机场排行榜', h1: '性价比机场排行榜：按每 GB 月度成本排序', list: rankings.value },
  stability: { title: '稳定机场排行榜', h1: '稳定机场排行榜：按长期可用性记录排序', list: rankings.stability },
  price: { title: '机场价格排行榜', h1: '机场价格排行榜：按最低实际月付价格排序', list: rankings.price },
  traffic: { title: '大流量机场排行', h1: '大流量机场排行：按周期套餐最高月流量排序', list: rankings.traffic },
  premium: { title: '高端机场推荐研究', h1: '高端机场研究：独享与定制线路方案对比', list: rankings.premium },
} as const;
export type RankTopic = keyof typeof RANK_TOPICS;
export const topicIndexable = (t: RankTopic) => RANK_TOPICS[t].list.length >= 3;

export const INDEXABLE = {
  rankings: airports.length >= 3,
  brands: airports.length >= 1,
  compare: airports.length >= 2,
  speedtests: speedtests.length + latencyTests.length > 0,
  reviews: speedtests.length > 0,
  monthlyReports: reports.length > 0,
  riskWatch: risks.length + riskRecords.length > 0, // 历史风险档案有真实来源记录后开放索引
};

type Entry = { path: string; lastmod: string; indexable: boolean; priority?: number };

export async function allRoutes(): Promise<Entry[]> {
  const out: Entry[] = [
    { path: '/', lastmod: dataDate, indexable: true, priority: 1 },
    { path: '/rankings/', lastmod: dataDate, indexable: INDEXABLE.rankings, priority: 0.9 },
    ...(Object.keys(RANK_TOPICS) as RankTopic[]).map((t) => ({ path: `/rankings/${t}/`, lastmod: dataDate, indexable: topicIndexable(t), priority: 0.8 })),
    { path: '/2026/', lastmod: dataDate, indexable: true, priority: 0.9 },
    { path: '/brands/', lastmod: dataDate, indexable: INDEXABLE.brands, priority: 0.8 },
    ...airports.map((a) => ({ path: `/brands/${a.slug}/`, lastmod: a.updatedAt ?? dataDate, indexable: brandIndexable(a), priority: 0.7 })),
    { path: '/reviews/', lastmod: dataDate, indexable: INDEXABLE.reviews },
    { path: '/compare/', lastmod: dataDate, indexable: INDEXABLE.compare },
    { path: '/speedtests/', lastmod: dataDate, indexable: INDEXABLE.speedtests },
    { path: '/monthly-reports/', lastmod: reports.map((r: any) => r.publishedAt).sort().at(-1) ?? LAUNCH, indexable: INDEXABLE.monthlyReports },
    ...reports.map((r: any) => ({ path: `/monthly-reports/${r.slug}/`, lastmod: r.publishedAt ?? LAUNCH, indexable: true })),
    { path: '/risk-watch/', lastmod: [...risks.map((r: any) => r.date), riskStats.lastReviewedAt].filter(Boolean).sort().at(-1) ?? LAUNCH, indexable: INDEXABLE.riskWatch, priority: 0.7 },
    { path: '/methodology/', lastmod: LAUNCH, indexable: true, priority: 0.7 },
    { path: '/tools/', lastmod: LAUNCH, indexable: true, priority: 0.7 },
    { path: '/guides/', lastmod: LAUNCH, indexable: true },
    { path: '/articles/', lastmod: LAUNCH, indexable: true },
    { path: '/changelog/', lastmod: dataDate, indexable: true, priority: 0.3 },
    { path: '/disclosure/', lastmod: LAUNCH, indexable: true, priority: 0.3 },
    { path: '/editorial-policy/', lastmod: LAUNCH, indexable: true, priority: 0.3 },
    { path: '/about/', lastmod: LAUNCH, indexable: true, priority: 0.3 },
    { path: '/contact/', lastmod: LAUNCH, indexable: true, priority: 0.2 },
    { path: '/privacy/', lastmod: LAUNCH, indexable: true, priority: 0.2 },
  ];
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  for (const a of await getCollection('articles', (e) => !e.data.draft)) out.push({ path: `/articles/${a.id}/`, lastmod: iso(a.data.updatedAt), indexable: true, priority: 0.7 });
  for (const g of await getCollection('guides', (e) => !e.data.draft)) out.push({ path: `/guides/${g.id}/`, lastmod: iso(g.data.updatedAt), indexable: true, priority: 0.7 });
  for (const r of await getCollection('research', (e) => !e.data.draft)) out.push({ path: `/research/${r.id}/`, lastmod: iso(r.data.updatedAt), indexable: true, priority: 0.7 });
  for (const r of await getCollection('risk', (e) => !e.data.draft)) out.push({ path: `/risk-watch/${r.id}/`, lastmod: iso(r.data.updatedAt), indexable: true, priority: 0.6 });
  return out.map((e) => { const d = pageUpdated(e.path); return d && d > e.lastmod ? { ...e, lastmod: d } : e; });
}
