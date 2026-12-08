// Airport MD Data Intelligence ENGINE — 统一数据结构与校验（Zod）
// 所有字段允许为 null：null 表示「暂无资料 / 待核实」，绝不以默认值填充。
import { z } from 'zod';

export const VERIFICATION = ['待核实', '部分核实', '已核实'];
export const COMMERCIAL = ['unknown', 'none', 'affiliate', 'sponsored', 'operated'];
export const COMMERCIAL_LABEL = {
  unknown: '商业关系待确认',
  none: '无商业关系',
  affiliate: '推广返佣关系',
  sponsored: '付费推广',
  operated: '本站运营或关联品牌',
};

const money = z.number().nonnegative().nullable();
const url = z.string().url().nullable();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式应为 YYYY-MM-DD').nullable();

export const PACKAGE_CATEGORY = { cycle: '周期套餐', mini: '年付小包', onetime: '不限时流量包', dedicated: '独享 / 定制线路' };

export const PackageSchema = z.object({
  name: z.string().min(1),
  category: z.enum(['cycle', 'mini', 'onetime', 'dedicated']).default('cycle'),
  priceMonthly: money,
  priceQuarterly: money,
  priceHalfYear: money,
  priceYearly: money,
  priceBiennial: money.default(null),
  priceTriennial: money.default(null),
  priceOneTime: money.default(null),
  note: z.string().nullable().default(null),
  trafficGB: z.number().nonnegative().nullable(), // 每个计费周期（通常为每月）标称流量
  trafficUnlimited: z.boolean().default(false),
  trafficReset: z.string().nullable(),
  multiplier: z.string().nullable(), // 原文保留，例如 "1x" 或 "0.5x-2x"
  devices: z.string().nullable(),
  source: z.string(),
});

export const CouponSchema = z.object({
  code: z.string().nullable(),
  description: z.string().nullable(),
  validUntil: isoDate,
  discount: z.string().nullable().default(null),
  applies: z.string().nullable().default(null),
  excludes: z.string().nullable().default(null),
  restriction: z.string().nullable().default(null),
});

const str = z.string().nullable().default(null);
const strs = z.array(z.string()).default([]);

export const LatencyTestSchema = z.object({
  brand: z.string(),
  dateText: z.string().nullable(),
  date: z.string().nullable(),
  period: z.string().nullable(),
  source: z.string(),
  peakHour: z.boolean().nullable(),
  nodes: z.string().nullable(),
  responseRate: z.number().nullable(),
  avgMs: z.number().nullable(),
  minMs: z.number().nullable(),
  maxMs: z.number().nullable(),
  regions: z.array(z.object({ region: z.string(), count: z.number(), responded: z.number().nullable(), avgMs: z.number().nullable(), range: z.string().nullable() })),
  note: z.string().nullable(),
  images: strs,
  sourceFile: z.string(),
});

export const BrandSpeedtestSchema = z.object({
  brand: z.string(),
  dateText: z.string().nullable(),
  date: z.string().nullable(),
  tool: z.string().nullable(),
  line: z.string().nullable(),
  regions: z.array(z.object({ region: z.string(), nodes: z.number(), mbps: z.number().nullable(), tlsMs: z.number() })),
  anomalies: z.string().nullable(),
  sourceFile: z.string(),
});

export const AirportSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/, 'slug 只能包含小写字母、数字和连字符'),
  nameZh: z.string().min(1),
  nameEn: z.string().nullable(),
  logo: z.string().nullable(),
  positioning: z.string().nullable(),
  website: url,
  signupUrl: url,
  brandSource: z.string().nullable(),
  packages: z.array(PackageSchema),
  nodeCount: z.number().int().nonnegative().nullable(),
  regions: z.array(z.string()),
  lineTypes: z.array(z.string()),
  protocols: z.array(z.string()),
  ipType: z.string().nullable(),
  clients: z.array(z.string()),
  thirdPartySubscription: z.string().nullable(),
  payments: z.array(z.string()),
  refundPolicy: z.string().nullable(),
  support: z.array(z.string()),
  coupons: z.array(CouponSchema),
  useCases: z.array(z.string()),
  commercialRelation: z.enum(COMMERCIAL),
  verification: z.enum(VERIFICATION),
  updatedAt: isoDate,
  firstListedAt: isoDate,
  sections: z.record(z.string(), z.string()), // 正文二级标题 → HTML
  // 资料库格式提供的扩展字段（通用 MD 可不提供）
  foundedText: str,
  highlights: str,
  audience: str,
  overviewHtml: str,
  nodeCountText: str,
  regionNodesNote: str,
  regionNodes: z.array(z.object({ region: z.string(), count: z.number() })).default([]),
  lineText: str,
  multiplier: str,
  trafficRules: strs,
  deviceLimit: str,
  systems: strs,
  systemsText: str,
  usage: str,
  clashImport: str,
  downloadChannel: str,
  streaming: strs,
  aiTools: strs,
  serviceNotes: strs,
  supportHours: str,
  trial: str,
  paymentText: str,
  purchaseSteps: strs,
  pricingNotes: strs,
  testBlocks: z.array(z.object({ kind: z.string(), source: z.string(), dateText: z.string().nullable(), lines: z.array(z.string()) })).default([]),
  sourceFiles: z.array(z.string()),
  missing: z.array(z.string()),
  conflicts: z.array(z.object({ field: z.string(), values: z.array(z.string()), files: z.array(z.string()) })),
});

export const SpeedtestSchema = z.object({
  id: z.string(),
  brand: z.string(), // slug
  date: isoDate,
  region: z.string().nullable(),
  isp: z.string().nullable(),
  device: z.string().nullable(),
  node: z.string().nullable(),
  downloadMbps: z.number().nonnegative().nullable(),
  uploadMbps: z.number().nonnegative().nullable(),
  latencyMs: z.number().nonnegative().nullable(),
  jitterMs: z.number().nonnegative().nullable(),
  lossPct: z.number().min(0).max(100).nullable(),
  tool: z.string().nullable(),
  images: z.array(z.string()),
  conditions: z.string().nullable(),
  conclusion: z.string().nullable(),
  peakHour: z.boolean().nullable(),
  source: z.string().default('本站测试'), // 本站测试 / 站长提供 / 品牌方提供
  sourceFile: z.string(),
});

export const RiskSchema = z.object({
  id: z.string(),
  brand: z.string(),
  date: isoDate,
  type: z.enum(['官网访问异常', '服务中断', '客服响应异常', '套餐政策变化', '支付或退款争议', '域名变更', '停止运营公告', '其他']),
  title: z.string(),
  source: z.string().nullable(),
  status: z.enum(['待核实', '已核实', '已澄清', '已解决']),
  followUp: z.string().nullable(),
  bodyHtml: z.string(),
  sourceFile: z.string(),
});

export const ReportSchema = z.object({
  slug: z.string().regex(/^\d{4}-\d{2}$/, '月度报告 slug 应为 YYYY-MM'),
  title: z.string(),
  period: z.string(),
  publishedAt: isoDate,
  snapshot: z.string().nullable(), // data/rankings/snapshots/xxx.json
  methodologyVersion: z.string(),
  description: z.string(),
  bodyHtml: z.string(),
  sourceFile: z.string(),
});

// 评估记录：每个维度必须附带样本数量与证据来源，方可参与综合评分。
const DimensionRecord = z.object({
  score: z.number().min(0).max(100),
  samples: z.number().int().nonnegative(),
  periodDays: z.number().int().nonnegative().nullable().optional(),
  evidence: z.array(z.string()).min(1, '每个评分维度必须至少提供一条可追溯证据'),
  note: z.string().optional(),
});

export const AssessmentSchema = z.object({
  brand: z.string(),
  assessedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  scope: z.string().optional(),
  limitations: z.string().optional(),
  dimensions: z.object({
    stability: DimensionRecord.optional(),
    value: DimensionRecord.optional(),
    speed: DimensionRecord.optional(),
    coverage: DimensionRecord.optional(),
    ipQuality: DimensionRecord.optional(),
    clients: DimensionRecord.optional(),
    transparency: DimensionRecord.optional(),
    history: DimensionRecord.optional(),
  }),
});
