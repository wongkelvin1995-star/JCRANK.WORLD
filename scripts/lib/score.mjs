// Airport Rank Score V1.0 — 综合评分与专项排行计算
// 原则：只使用可追溯的原始记录；数据不足显示「待评估」，未知维度不计满分、平均分或零分。

export const METHOD_VERSION = 'ARS-1.0';

export const DIMENSIONS = [
  { key: 'stability', label: '网络稳定性', weight: 25, minSamples: 14, sampleUnit: '天连续可用性记录', core: true,
    rule: '至少 14 天连续可用性观测记录。按可用率、晚高峰可用率与中断次数评分，评估记录需附原始监测数据来源。' },
  { key: 'value', label: '套餐性价比', weight: 20, minSamples: 1, sampleUnit: '个价格与流量完整的套餐', core: true,
    rule: '根据公开套餐计算每 GB 月度成本中位数：0.05 元/GB 及以下记 100 分，成本每翻一倍扣 15 分，最低 0 分。' },
  { key: 'speed', label: '实际测速表现', weight: 20, minSamples: 6, sampleUnit: '条测速记录（≥3 个日期，≥2 条晚高峰）', core: true,
    rule: '取测速记录中位数：下载速度占 60%（300 Mbps 及以上满分，线性折算），延迟占 40%（50 ms 及以下满分，400 ms 及以上 0 分），中位丢包率每 1% 扣 10 分。' },
  { key: 'coverage', label: '节点及线路覆盖', weight: 10, minSamples: 1, sampleUnit: '份已核实的节点资料', core: false,
    rule: '仅在节点资料已核实或部分核实时计算：每个国家或地区 8 分，节点数量每 5 个加 1 分（上限 20 分），总分上限 100。' },
  { key: 'ipQuality', label: 'IP 质量', weight: 10, minSamples: 5, sampleUnit: '个出口 IP 检测样本', core: false,
    rule: '至少 5 个不同出口 IP 的检测记录，评估 IP 类型、地区一致性与常见服务可用性，需保存检测来源。' },
  { key: 'clients', label: '客户端兼容性', weight: 5, minSamples: 3, sampleUnit: '个客户端实际导入测试', core: false,
    rule: '至少在 3 个主流客户端完成订阅导入测试，按导入成功率与协议支持评分。' },
  { key: 'transparency', label: '售后及价格透明度', weight: 5, minSamples: 1, sampleUnit: '次政策核查', core: false,
    rule: '核查退款政策、套餐说明、价格是否公开清晰以及客服渠道可用性。' },
  { key: 'history', label: '历史运营记录', weight: 5, minSamples: 1, sampleUnit: '份运营记录核查', core: false,
    rule: '依据可公开核实的运营时间、域名记录及风险观察记录评分；未经证实的投诉不计入。' },
];

export const MIN_COMPLETENESS = 80; // 综合评分最低数据完整度（按权重计）

/** 常规套餐：周期套餐与年付小包（排除不限时流量包与独享定制） */
export const isStandard = (p) => ['cycle', 'mini'].includes(p.category ?? 'cycle') && !isLimited(p);
/** 限时 / 活动套餐：在品牌页展示，但不作为常规价格与成本排行依据 */
export const isLimited = (p) => /(?<!不)限时|活动|节假日/.test(`${p.name} ${p.note ?? ''}`); // 「不限时」流量包不是限时活动
const isCycle = (p) => (p.category ?? 'cycle') === 'cycle' && !isLimited(p);

export const median = (arr) => {
  const a = arr.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((x, y) => x - y);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};
const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const round1 = (v) => Math.round(v * 10) / 10;

/** 套餐的月度等效价格：优先实际月付，否则用长周期价格折算并标注依据 */
export function monthlyEquivalent(p) {
  if (p.priceMonthly != null) return { value: p.priceMonthly, basis: '月付' };
  if (p.priceQuarterly != null) return { value: p.priceQuarterly / 3, basis: '季付折算' };
  if (p.priceHalfYear != null) return { value: p.priceHalfYear / 6, basis: '半年付折算' };
  if (p.priceYearly != null) return { value: p.priceYearly / 12, basis: '年付折算' };
  return null;
}

/** 每 GB 月度成本：仅在流量按月重置（或未说明但标注为每月流量）时计算 */
export function costPerGB(p) {
  if (p.trafficUnlimited || !p.trafficGB) return null;
  if (p.trafficReset && /不重置|一次性|永久|不限时/.test(p.trafficReset)) return null;
  const m = monthlyEquivalent(p);
  if (!m) return null;
  return m.value / p.trafficGB;
}

function autoValue(a) {
  const costs = a.packages.filter(isStandard).map(costPerGB).filter((v) => v != null);
  if (costs.length < 1) return null;
  const c = median(costs);
  const score = c <= 0.05 ? 100 : clamp(100 - 15 * Math.log2(c / 0.05));
  return { score: round1(score), samples: costs.length, evidence: a.sourceFiles, auto: true, note: `每 GB 月度成本中位数 ${c.toFixed(3)} 元` };
}

function autoSpeed(all) {
  const tests = all.filter((t) => t.source !== '品牌方提供'); // 品牌方提供的数据不参与评分
  const dates = new Set(tests.map((t) => t.date).filter(Boolean));
  const peak = tests.filter((t) => t.peakHour === true).length;
  const usable = tests.filter((t) => t.downloadMbps != null && t.latencyMs != null);
  if (usable.length < 6 || dates.size < 3 || peak < 2) return null;
  const d = median(usable.map((t) => t.downloadMbps));
  const l = median(usable.map((t) => t.latencyMs));
  const loss = median(tests.map((t) => t.lossPct)) ?? 0;
  const dScore = clamp((d / 300) * 100);
  const lScore = l <= 50 ? 100 : l >= 400 ? 0 : 100 - ((l - 50) / 350) * 100;
  const score = clamp(dScore * 0.6 + lScore * 0.4 - loss * 10);
  return { score: round1(score), samples: usable.length, evidence: usable.map((t) => t.sourceFile), auto: true,
    note: `下载中位数 ${d} Mbps，延迟中位数 ${l} ms，丢包中位数 ${loss}%` };
}

function autoCoverage(a) {
  if (a.verification === '待核实' || !a.regions.length) return null;
  const score = clamp(a.regions.length * 8 + Math.min(20, (a.nodeCount ?? 0) / 5));
  return { score: round1(score), samples: 1, evidence: a.sourceFiles, auto: true, note: `${a.regions.length} 个国家或地区` };
}

// ---------------------------------------------------------------------------
// 资料参考分 ARS-R 1.0：只使用品牌公开资料（待核实）中可计算的四个维度，
// 不含网络稳定性、实际测速与 IP 质量，因此不是综合评分，也不进入综合评分榜。
export const REFERENCE_VERSION = 'ARS-R 1.0';
export const REFERENCE_DIMENSIONS = [
  { key: 'value', label: '套餐性价比', weight: 20, rule: '与综合评分相同：每 GB 月度成本中位数 0.05 元及以下记 100 分，成本每翻一倍扣 15 分。' },
  { key: 'coverage', label: '节点及线路覆盖', weight: 10, rule: '按品牌资料：每个国家或地区 8 分，节点数量每 5 个加 1 分（上限 20 分），总分上限 100。' },
  { key: 'clients', label: '客户端兼容性', weight: 5, rule: '按品牌资料：Windows、macOS、Android、iOS 每覆盖一个系统 15 分；支持 Clash 等第三方订阅导入 20 分；列出 3 个及以上客户端 20 分。' },
  { key: 'transparency', label: '售后及价格透明度', weight: 5, rule: '按品牌资料是否写明：退款政策 25 分；客服渠道 2 个及以上 20 分（1 个 10 分）；客服时间 15 分；付款方式 15 分；流量或计价规则 15 分；设备数量规则 10 分。' },
];
const filled = (v) => (Array.isArray(v) ? v.length > 0 : v != null && String(v).trim() !== '');

export function referenceScore(a) {
  const dims = {};
  const v = autoValue(a);
  if (v) dims.value = { score: v.score, note: v.note };
  if (a.regions?.length) {
    const s = clamp(a.regions.length * 8 + Math.min(20, (a.nodeCount ?? 0) / 5));
    dims.coverage = { score: round1(s), note: `${a.regions.length} 个国家或地区${a.nodeCount != null ? `，${a.nodeCount} 个节点` : '，节点数未注明'}` };
  }
  const sys = ['Windows', 'macOS', 'Android', 'iOS'].filter((x) => (a.systems ?? []).includes(x));
  if (sys.length || filled(a.clients)) {
    const s = sys.length * 15 + (/支持/.test(a.clashImport ?? '') ? 20 : 0) + ((a.clients ?? []).length >= 3 ? 20 : 0);
    dims.clients = { score: clamp(s), note: `覆盖 ${sys.length} 个主流系统，列出 ${(a.clients ?? []).length} 个客户端` };
  }
  const sup = (a.support ?? []).length;
  const t = (filled(a.refundPolicy) ? 25 : 0) + (sup >= 2 ? 20 : sup === 1 ? 10 : 0) + (filled(a.supportHours) ? 15 : 0)
    + (filled(a.payments) ? 15 : 0) + (filled(a.trafficRules) || filled(a.pricingNotes) ? 15 : 0) + (filled(a.deviceLimit) ? 10 : 0);
  dims.transparency = { score: clamp(t), note: '按品牌资料写明的售后与计价信息计分' };
  if (!dims.value) return null; // 没有可计算的价格时不给参考分
  const used = REFERENCE_DIMENSIONS.filter((d) => dims[d.key]);
  const w = used.reduce((s, d) => s + d.weight, 0);
  return {
    score: round1(used.reduce((s, d) => s + dims[d.key].score * d.weight, 0) / w),
    weight: w,
    version: REFERENCE_VERSION,
    dimensions: dims,
  };
}

/** 计算单个品牌的 Airport Rank Score */
export function scoreAirport(a, tests, assessment) {
  const dims = {};
  const manual = assessment?.dimensions ?? {};
  for (const d of DIMENSIONS) {
    let rec = manual[d.key] ?? null;
    if (!rec && d.key === 'value') rec = autoValue(a);
    if (!rec && d.key === 'speed') rec = autoSpeed(tests);
    if (!rec && d.key === 'coverage') rec = autoCoverage(a);
    const meetsMin = rec ? rec.samples >= d.minSamples : false;
    dims[d.key] = rec ? { ...rec, meetsMin } : null;
  }
  const valid = DIMENSIONS.filter((d) => dims[d.key]?.meetsMin);
  const completeness = valid.reduce((s, d) => s + d.weight, 0);
  const coreOk = DIMENSIONS.filter((d) => d.core).every((d) => dims[d.key]?.meetsMin);
  const qualified = coreOk && completeness >= MIN_COMPLETENESS;
  const score = qualified
    ? round1(valid.reduce((s, d) => s + dims[d.key].score * d.weight, 0) / completeness)
    : null;
  const samples = valid.reduce((s, d) => s + (dims[d.key].samples ?? 0), 0);
  return {
    score,
    qualified,
    completeness,
    samples,
    assessedAt: assessment?.assessedAt ?? null,
    scope: assessment?.scope ?? '基于本站收录的品牌资料、测速记录与评估记录',
    limitations: assessment?.limitations ?? null,
    methodVersion: METHOD_VERSION,
    dimensions: dims,
    status: qualified ? '已评分' : '待评估',
    reference: referenceScore(a),
  };
}

/** 生成全部排行榜（结果集均来自真实记录） */
export function buildRankings(airports, speedtests, assessments, previousSnapshot) {
  const prevRank = new Map((previousSnapshot?.composite ?? []).map((r) => [r.slug, r.rank]));
  const scored = airports.map((a) => {
    const tests = speedtests.filter((t) => t.brand === a.slug);
    const assessment = assessments.find((x) => x.brand === a.slug);
    const s = scoreAirport(a, tests, assessment);
    const std = a.packages.filter(isStandard);
    const entries = std.map(monthlyEquivalent).filter(Boolean);
    const entry = entries.length ? entries.reduce((m, x) => (x.value < m.value ? x : m)) : null;
    const costs = std.map(costPerGB).filter((v) => v != null);
    const traffic = a.packages.filter(isCycle).map((p) => p.trafficGB).filter((v) => v != null);
    return {
      slug: a.slug,
      nameZh: a.nameZh,
      score: s,
      entryPrice: entry ? { value: round2(entry.value), basis: entry.basis } : null,
      minMonthlyPrice: minOf(a.packages.filter(isCycle).map((p) => p.priceMonthly)),
      medianCostPerGB: costs.length ? round3(median(costs)) : null,
      maxTrafficGB: traffic.length ? Math.max(...traffic) : null,
      speedtestCount: tests.length,
    };
  });

  const composite = scored
    .filter((r) => r.score.qualified)
    .sort((x, y) => y.score.score - x.score.score)
    .map((r, i) => ({ rank: i + 1, slug: r.slug, score: r.score.score, prevRank: prevRank.get(r.slug) ?? null }));

  const rankBy = (list, key, dir = 'asc') =>
    list.filter((r) => r[key] != null).sort((a, b) => (dir === 'asc' ? a[key] - b[key] : b[key] - a[key]))
      .map((r, i) => ({ rank: i + 1, slug: r.slug, value: r[key] }));


  const stability = scored
    .filter((r) => r.score.dimensions.stability?.meetsMin)
    .sort((a, b) => b.score.dimensions.stability.score - a.score.dimensions.stability.score)
    .map((r, i) => ({ rank: i + 1, slug: r.slug, value: r.score.dimensions.stability.score }));
  // 高端研究：提供独享 / 定制线路的品牌，按独享方案月价升序
  const premium = airports
    .map((a) => ({ a, d: a.packages.filter((p) => p.category === 'dedicated' && p.priceMonthly != null) }))
    .filter((x) => x.d.length)
    .map((x) => ({ slug: x.a.slug, value: Math.min(...x.d.map((p) => p.priceMonthly)), packages: x.d.map((p) => p.name) }))
    .sort((m, n) => m.value - n.value)
    .map((r, i) => ({ rank: i + 1, ...r }));

  return {
    methodVersion: METHOD_VERSION,
    byBrand: Object.fromEntries(scored.map((r) => [r.slug, r])),
    composite,
    value: rankBy(scored, 'medianCostPerGB', 'asc'),
    price: rankBy(scored, 'minMonthlyPrice', 'asc'),
    traffic: rankBy(scored, 'maxTrafficGB', 'desc'),
    stability,
    premium,
  };
}

const round2 = (v) => Math.round(v * 100) / 100;
const round3 = (v) => Math.round(v * 1000) / 1000;
const minOf = (arr) => {
  const a = arr.filter((v) => v != null);
  return a.length ? Math.min(...a) : null;
};
