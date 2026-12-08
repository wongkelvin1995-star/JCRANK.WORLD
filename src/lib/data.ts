// 生成数据的类型化访问层（数据来源：npm run import:md 生成的 src/generated/*.json）
import airportsJson from '../generated/airports.json';
import rankingsJson from '../generated/rankings.json';
import speedtestsJson from '../generated/speedtests.json';
import latencyJson from '../generated/latency.json';
import brandTestsJson from '../generated/brand-speedtests.json';
import risksJson from '../generated/risks.json';
import reportsJson from '../generated/reports.json';
import historyJson from '../generated/history.json';
import editorialJson from '../generated/editorial.json';
import metaJson from '../generated/meta.json';
import introsJson from '../../data/editorial/brand-intros.json';
import verifyJson from '../../data/editorial/verification.json';
// @ts-ignore — 共享的 JS 评分模块
import { DIMENSIONS, REFERENCE_DIMENSIONS, REFERENCE_VERSION, METHOD_VERSION, MIN_COMPLETENESS, monthlyEquivalent, costPerGB, isStandard, isLimited } from '../../scripts/lib/score.mjs';
// @ts-ignore
import { COMMERCIAL_LABEL, PACKAGE_CATEGORY } from '../../scripts/lib/schema.mjs';

export type Pkg = {
  name: string; category: 'cycle' | 'mini' | 'onetime' | 'dedicated';
  priceMonthly: number | null; priceQuarterly: number | null; priceHalfYear: number | null; priceYearly: number | null;
  priceBiennial: number | null; priceTriennial: number | null; priceOneTime: number | null;
  trafficGB: number | null; trafficUnlimited: boolean; trafficReset: string | null; multiplier: string | null;
  devices: string | null; note: string | null; source: string;
};
export type Airport = (typeof airportsJson)[number] & { packages: Pkg[] };
export type RefScore = { score: number; weight: number; version: string; dimensions: Record<string, { score: number; note: string }> } | null;
export type ScoreDim = { score: number; samples: number; evidence: string[]; meetsMin: boolean; note?: string; auto?: boolean } | null;
export type BrandRanking = {
  slug: string; nameZh: string;
  score: { score: number | null; qualified: boolean; completeness: number; samples: number; assessedAt: string | null; scope: string; limitations: string | null; methodVersion: string; status: string; dimensions: Record<string, ScoreDim>; reference: RefScore };
  entryPrice: { value: number; basis: string } | null; minMonthlyPrice: number | null; medianCostPerGB: number | null; maxTrafficGB: number | null; speedtestCount: number;
};

export const airports = airportsJson as unknown as Airport[];
export const rankings = rankingsJson as unknown as {
  methodVersion: string; byBrand: Record<string, BrandRanking>;
  composite: { rank: number; slug: string; score: number; prevRank: number | null }[];
  value: { rank: number; slug: string; value: number }[]; price: { rank: number; slug: string; value: number }[];
  traffic: { rank: number; slug: string; value: number }[]; stability: { rank: number; slug: string; value: number }[];
  premium: { rank: number; slug: string; value: number; packages: string[] }[];
};
export const speedtests = speedtestsJson as any[];
export const latencyTests = latencyJson as any[];
export const brandSpeedtests = brandTestsJson as any[];
export const risks = risksJson as any[];
export const reports = reportsJson as any[];
export const history = historyJson as { date: string; methodVersion: string; composite: { rank: number; slug: string; score: number }[] }[];
export const editorial = editorialJson as { updatedAt: string; list: { position: number; nameZh: string; slug: string; listed: boolean }[]; extraListed: string[] };
export const meta = metaJson as any;
export { DIMENSIONS, REFERENCE_DIMENSIONS, REFERENCE_VERSION, METHOD_VERSION, MIN_COMPLETENESS, monthlyEquivalent, costPerGB, isStandard, isLimited, COMMERCIAL_LABEL, PACKAGE_CATEGORY };

export const bySlug = (slug: string) => airports.find((a) => a.slug === slug);
export const rankOf = (slug: string) => rankings.byBrand[slug];

/** 编辑推荐顺序：指定 15 家 + 其余已收录品牌（资料出现顺序） */
export const editorialOrder = (): Airport[] => {
  const ordered = editorial.list.filter((e) => e.listed).map((e) => bySlug(e.slug)!).filter(Boolean);
  const extra = editorial.extraListed.map((s) => bySlug(s)!).filter(Boolean);
  return [...ordered, ...extra];
};

// ---------- 格式化 ----------
export const yuan = (v: number | null | undefined, digits = 2) =>
  v == null ? null : `¥${Number(v.toFixed(digits)).toString()}`;
export const gb = (v: number | null | undefined) =>
  v == null ? null : v >= 1000 && v % 100 === 0 ? `${v / 1000} TB` : `${v} GB`;
export const perGB = (v: number | null | undefined) => (v == null ? null : `¥${v.toFixed(3)}/GB`);
export const dateZh = (d: string | null | undefined) => {
  if (!d) return null;
  const [y, m, day] = d.split('-');
  return `${y}年${Number(m)}月${Number(day)}日`;
};
export const PENDING = '暂无资料';

export const relFor = (a: Pick<Airport, 'commercialRelation'>) =>
  a.commercialRelation === 'none' ? 'nofollow noopener noreferrer' : 'sponsored nofollow noopener noreferrer';

// ---------- 官网入口（唯一来源：品牌资料中的推广链接，按品牌 slug 绑定） ----------
/** 品牌官网按钮的链接属性；全部组件必须通过此函数取得，不得各自维护链接 */
export const outLink = (a: Airport) =>
  a.signupUrl && /^https:\/\//.test(a.signupUrl)
    ? { href: a.signupUrl, rel: relFor(a), target: '_blank' as const, title: `访问 ${a.nameZh} 官网（推广链接，新窗口打开）` }
    : null;

// ---------- 编辑资料：品牌介绍与分字段核实状态 ----------
export const brandIntro = (slug: string): string | null => (introsJson.intros as Record<string, string>)[slug] ?? null;
export const VERIFY = verifyJson as {
  prices: { status: string; confirmedAt: string; by: string; scope: string; note: string };
  fields: Record<string, { label: string; status: string }>;
};

// ---------- 套餐档位（预算中心、编辑推荐表、对比页共用） ----------
export type PlanItem = {
  slug: string; brand: string; plan: string; kind: 'monthly' | 'yearly';
  price: number; cycle: '月付' | '年付'; trafficGB: number | null; trafficNote: string | null;
  perGB: number | null; monthlyEq: number; lines: string[];
  yearlyFromMonthly: number | null; // 同一套餐 12 个月月付总额（年付优惠对比用）
};
const r3 = (v: number) => Math.round(v * 1000) / 1000;
/** 常规月付套餐：周期套餐、非限时、有月付价（每 GB 成本 = 月付价 ÷ 每月流量） */
export const monthlyPlans = (): PlanItem[] =>
  airports.flatMap((a) => a.packages.filter((p) => p.category === 'cycle' && !isLimited(p) && p.priceMonthly != null).map((p) => ({
    slug: a.slug, brand: a.nameZh, plan: p.name, kind: 'monthly' as const, price: p.priceMonthly!, cycle: '月付' as const,
    trafficGB: p.trafficGB, trafficNote: p.trafficReset, perGB: p.trafficGB ? r3(p.priceMonthly! / p.trafficGB) : null,
    monthlyEq: p.priceMonthly!, lines: a.lineTypes, yearlyFromMonthly: null,
  })));
/** 年付套餐：周期套餐的年付价与年付小包（年付折月价 = 年付总额 ÷ 12） */
export const yearlyPlans = (): PlanItem[] =>
  airports.flatMap((a) => a.packages.filter((p) => (p.category === 'cycle' || p.category === 'mini') && !isLimited(p) && p.priceYearly != null).map((p) => ({
    slug: a.slug, brand: a.nameZh, plan: p.name, kind: 'yearly' as const, price: p.priceYearly!, cycle: '年付' as const,
    trafficGB: p.trafficGB, trafficNote: p.trafficReset, perGB: p.trafficGB ? r3(p.priceYearly! / 12 / p.trafficGB) : null,
    monthlyEq: Math.round((p.priceYearly! / 12) * 100) / 100, lines: a.lineTypes,
    yearlyFromMonthly: p.priceMonthly != null ? Math.round(p.priceMonthly * 12 * 100) / 100 : null,
  })));
/** 入门档：最低实际月付套餐，以及同一套餐的年付价与折月价、每 GB 成本（同一计费周期口径） */
export const entryPlan = (a: Airport) => {
  const c = cheapestCycle(a);
  if (!c) return null;
  return {
    pkg: c, price: c.priceMonthly!, trafficGB: c.trafficGB,
    perGB: c.trafficGB ? r3(c.priceMonthly! / c.trafficGB) : null,
    yearly: c.priceYearly ?? null, yearlyMonthly: c.priceYearly != null ? Math.round((c.priceYearly / 12) * 100) / 100 : null,
  };
};

/** 品牌页可索引条件：至少有套餐资料与一个可访问入口 */
export const brandIndexable = (a: Airport) => a.packages.length > 0 && Boolean(a.website || a.signupUrl);

export const standardPackages = (a: Airport) => a.packages.filter((p) => isStandard(p));
/**
 * 品牌优势要点：直接摘自资料中的「品牌优势」原文，不改写、不补充。
 * 编号列表取每条标题；单段文字按逗号/分号切分，去掉括号说明与「适合…」类人群描述。
 */
export const brandStrengths = (a: Airport, n = 3): string[] => {
  const raw = (a.highlights ?? '').trim();
  if (!raw) return [];
  const numbered = [...raw.matchAll(/^\s*\d+[.、]\s*(.+)$/gm)].map((m) => m[1].trim());
  const parts = numbered.length
    ? numbered
    : raw.replace(/（[^）]*）|\([^)]*\)/g, '').split(/[，；;。\n]/).map((s) => s.trim().replace(/^(以及|并且|并|且)/, ''));
  // 与其他品牌比较的说法（「之一」「最广」「第一」等）本站未核实，不放进优势要点；原始资料不受影响
  const comparative = /之一|最广|最全|最强|最快|最好|最稳|最佳|第一|领先|顶级/;
  return parts.filter((s) => s && !/^(适合|适用)/.test(s) && !comparative.test(s)).slice(0, n);
};

export const cheapestCycle = (a: Airport) => {
  const c = a.packages.filter((p) => p.category === 'cycle' && !isLimited(p) && p.priceMonthly != null);
  return c.length ? c.reduce((m, p) => (p.priceMonthly! < m.priceMonthly! ? p : m)) : null;
};
export const minYearlyEquivalent = (a: Airport) => {
  const ys = standardPackages(a).filter((p) => p.priceYearly != null).map((p) => p.priceYearly! / 12);
  return ys.length ? Math.min(...ys) : null;
};
export const initials = (name: string) => name.replace(/[（(].*$/, '').slice(0, /^[A-Za-z]/.test(name) ? 2 : 1);
