// 机场风险观察 · 历史风险事件档案（data/risk/archive.json）
// 统计数字全部由档案实时计算；不包含任何实时监控、在线率或探针数据。
import { z } from 'astro/zod';
import raw from '../../data/risk/archive.json';

export const RISK_STATUS = {
  A: { code: 'A', label: '公告停运', desc: '存在可验证的运营方停运或暂停公告（含经第三方档案转述的公告）。', tone: 'risk' },
  B: { code: 'B', label: '失联停服', desc: '服务长期不可用且多个联系渠道异常，并经本站独立核实，证据充分。', tone: 'risk' },
  C: { code: 'C', label: '社区报告停服', desc: '存在多份公开反馈或第三方整理，但本站尚未完成独立核实。', tone: 'warn' },
  D: { code: 'D', label: '高风险观察', desc: '存在多项异常信号，尚不能判断是否停运，需要持续核查。', tone: 'warn' },
  E: { code: 'E', label: '待核实反馈', desc: '只有单一投诉或证据不完整，暂不作任何定性。', tone: 'neutral' },
  F: { code: 'F', label: '已恢复运营', desc: '后续证据显示服务已经恢复；历史记录保留。', tone: 'ok' },
  G: { code: 'G', label: '已处理或已澄清', desc: '运营方提供了有效回应，或相关问题已处理完毕。', tone: 'ok' },
} as const;
export type RiskStatusCode = keyof typeof RISK_STATUS;

export const VERIFICATION = {
  independently_verified: { label: '本站已独立核实', desc: '本站通过可复现的访问测试、运营方回应或原始材料完成核实。', tone: 'ok' },
  cross_checked: { label: '公开资料已交叉核对', desc: '两个以上相互独立的公开来源描述一致；本站未独立核实。', tone: 'neutral' },
  partial: { label: '部分核对', desc: '来源之间存在差异或名称混淆，部分内容无法确认。', tone: 'warn' },
  single_source: { label: '单一来源', desc: '目前只找到一个公开来源，等待更多独立材料。', tone: 'warn' },
} as const;
export type VerificationCode = keyof typeof VERIFICATION;

const Source = z.object({ title: z.string(), url: z.string().url(), publisher: z.string(), kind: z.string(), retrievedAt: z.string(), note: z.string().optional() });
const Domain = z.object({ domain: z.string(), basis: z.string(), note: z.string() });
export const RiskRecord = z.object({
  id: z.string().regex(/^RW-\d{4}-\d{3}$/),
  brandName: z.string(),
  aliases: z.array(z.string()),
  historicalDomain: z.array(Domain),
  identityNote: z.string().nullable(),
  eventDate: z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/),
  eventDatePrecision: z.enum(['day', 'month', 'range', 'year']),
  eventDateText: z.string(),
  eventType: z.enum(['A', 'B', 'C', 'D', 'E', 'F', 'G']),
  eventSummary: z.string(),
  evidenceType: z.array(z.string()).min(1),
  evidenceSources: z.array(Source).min(1),
  verificationStatus: z.enum(['independently_verified', 'cross_checked', 'partial', 'single_source']),
  refundStatus: z.string().nullable(),
  operatorResponse: z.string().nullable(),
  lastReviewedAt: z.string(),
  resolutionStatus: z.string().nullable(),
  statusHistory: z.array(z.object({ date: z.string(), status: z.enum(['A', 'B', 'C', 'D', 'E', 'F', 'G']), note: z.string() })).min(1),
  timeline: z.array(z.object({ date: z.string(), text: z.string() })).default([]),
  consumerAdvice: z.array(z.string()),
  relatedArticles: z.array(z.string()),
});
export type RiskRecord = z.infer<typeof RiskRecord>;

export const riskArchive = z.object({ version: z.number(), note: z.string(), records: z.array(RiskRecord) }).parse(raw);
export const riskRecords: RiskRecord[] = [...riskArchive.records].sort((a, b) => b.eventDate.localeCompare(a.eventDate));
export const riskYear = (r: RiskRecord) => Number(r.eventDate.slice(0, 4));

const count = (f: (r: RiskRecord) => boolean) => riskRecords.filter(f).length;
export const riskStats = {
  total: riskRecords.length,
  byYear: Object.fromEntries([...new Set(riskRecords.map(riskYear))].sort((a, b) => b - a).map((y) => [y, count((r) => riskYear(r) === y)])) as Record<number, number>,
  announced: count((r) => r.eventType === 'A'),
  confirmedLost: count((r) => r.eventType === 'B'),
  community: count((r) => r.eventType === 'C'),
  watch: count((r) => r.eventType === 'D'),
  pendingFeedback: count((r) => r.eventType === 'E'),
  resolved: count((r) => r.eventType === 'F' || r.eventType === 'G'),
  notCrossChecked: count((r) => r.verificationStatus === 'single_source' || r.verificationStatus === 'partial'),
  independentlyVerified: count((r) => r.verificationStatus === 'independently_verified'),
  refundPending: count((r) => /待核实/.test(r.refundStatus ?? '待核实')),
  sources: new Set(riskRecords.flatMap((r) => r.evidenceSources.map((s) => s.url))).size,
  lastReviewedAt: riskRecords.map((r) => r.lastReviewedAt).sort().at(-1) ?? null,
};
