// 机场 MD 解析：YAML Frontmatter（中英文键名均可）+ 正文「键：值」行 + 套餐 Markdown 表格。
// 解析结果只代表「品牌资料中写了什么」，不代表已核实的实际表现。
import matter from 'gray-matter';
import { marked } from 'marked';

// 字段别名（全部转为小写、去空格后匹配）
const ALIASES = {
  nameZh: ['name', 'namezh', 'brand', '名称', '品牌', '品牌名称', '品牌中文名称', '中文名', '中文名称', '机场名称'],
  nameEn: ['nameen', 'englishname', '英文名', '英文名称', '品牌英文名称'],
  slug: ['slug', '别名', 'url别名'],
  logo: ['logo', '品牌logo', '标志'],
  positioning: ['positioning', '定位', '品牌定位'],
  website: ['website', 'officialsite', '官网', '官网地址', '官方网站', '官网链接'],
  signupUrl: ['signup', 'signupurl', 'affiliate', '注册链接', '购买链接', '注册及购买链接', '推广链接', '邀请链接', '注册地址'],
  brandSource: ['brandsource', '品牌来源', '资料来源', '来源'],
  nodeCount: ['nodecount', 'nodes', '节点数量', '节点数', '节点总数'],
  regions: ['regions', '地区', '国家及地区', '节点地区', '覆盖地区'],
  lineTypes: ['linetypes', 'lines', '线路', '线路类型'],
  protocols: ['protocols', '协议', '网络协议'],
  ipType: ['iptype', 'ip属性', 'ip类型'],
  clients: ['clients', '客户端', '客户端支持', '支持客户端'],
  thirdPartySubscription: ['thirdparty', 'thirdpartysubscription', '第三方订阅', '第三方订阅条件'],
  payments: ['payments', '支付方式', '付款方式'],
  refundPolicy: ['refund', 'refundpolicy', '退款', '退款政策'],
  support: ['support', '客服', '客服渠道'],
  couponCode: ['coupon', 'couponcode', '优惠码'],
  couponDescription: ['coupondescription', '优惠活动', '优惠说明'],
  couponValidUntil: ['couponvaliduntil', '优惠有效期', '优惠截止'],
  useCases: ['usecases', '适用场景', '使用场景'],
  commercialRelation: ['commercial', 'commercialrelation', '商业关系'],
  verification: ['verification', '核实状态', '资料核实状态'],
  updatedAt: ['updated', 'updatedat', '更新日期', '最近更新', '最近更新日期', '更新时间'],
  firstListedAt: ['listed', 'firstlistedat', '收录日期'],
  multiplier: ['multiplier', '倍率', '流量倍率'],
  trafficReset: ['trafficreset', '流量重置', '流量重置规则'],
  devices: ['devices', '设备数量', '设备限制', '设备数量限制'],
  type: ['type', '类型'],
};
const KEY_LOOKUP = new Map();
for (const [field, list] of Object.entries(ALIASES)) for (const k of list) KEY_LOOKUP.set(norm(k), field);

function norm(k) {
  return String(k).toLowerCase().replace(/[\s_\-*`]/g, '');
}

export function fieldOf(key) {
  return KEY_LOOKUP.get(norm(key)) ?? null;
}

const COMMERCIAL_MAP = [
  [/运营|关联|自营/, 'operated'],
  [/付费|赞助|广告|sponsor/i, 'sponsored'],
  [/返佣|推广|affiliate|邀请/i, 'affiliate'],
  [/^无|none|没有/i, 'none'],
];
export function toCommercial(v) {
  if (!v) return 'unknown';
  const s = String(v);
  if (['unknown', 'none', 'affiliate', 'sponsored', 'operated'].includes(s)) return s;
  for (const [re, val] of COMMERCIAL_MAP) if (re.test(s)) return val;
  return 'unknown';
}
export function toVerification(v) {
  const s = String(v ?? '');
  if (/已核实|verified/i.test(s) && !/部分|未/.test(s)) return '已核实';
  if (/部分/.test(s)) return '部分核实';
  return '待核实';
}

export function toList(v) {
  if (v == null || v === '') return [];
  if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean);
  return String(v).split(/[、,，/;；|]/).map((x) => x.trim()).filter(Boolean);
}

export function toNumber(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return v;
  const m = String(v).replace(/,/g, '').match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
}

/** 流量文本 → GB。"1TB" → 1024；"不限" → unlimited */
export function toTraffic(v) {
  if (v == null || v === '') return { gb: null, unlimited: false };
  const s = String(v);
  if (/不限|无限|unlimited/i.test(s)) return { gb: null, unlimited: true };
  const n = toNumber(s);
  if (n == null) return { gb: null, unlimited: false };
  if (/tb/i.test(s)) return { gb: n * 1000, unlimited: false };
  if (/mb/i.test(s) && !/gb/i.test(s)) return { gb: n / 1000, unlimited: false };
  return { gb: n, unlimited: false };
}

export function toDate(v) {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const m = String(v).match(/(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
  if (!m) return null;
  return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
}

const PKG_COLS = {
  name: ['套餐', '套餐名称', '名称', 'plan', 'name'],
  priceMonthly: ['月付', '月付价格', '月价', '价格', '月付(元)', 'monthly'],
  priceQuarterly: ['季付', '季付价格', 'quarterly'],
  priceHalfYear: ['半年付', '半年付价格', 'halfyear'],
  priceYearly: ['年付', '年付价格', 'yearly'],
  traffic: ['流量', '套餐流量', '每月流量', '月流量', 'traffic'],
  trafficReset: ['重置', '流量重置', 'reset'],
  multiplier: ['倍率', 'multiplier'],
  devices: ['设备', '设备数量', '设备限制', 'devices'],
};
function pkgCol(h) {
  const n = norm(h).replace(/[（(].*?[)）]/g, '');
  for (const [k, list] of Object.entries(PKG_COLS)) if (list.some((x) => norm(x) === n)) return k;
  return null;
}

export function packageFrom(obj, source) {
  const t = toTraffic(obj.traffic ?? obj.trafficGB ?? obj['流量']);
  return {
    name: String(obj.name ?? obj['套餐'] ?? '未命名套餐'),
    priceMonthly: toNumber(obj.priceMonthly ?? obj['月付']),
    priceQuarterly: toNumber(obj.priceQuarterly ?? obj['季付']),
    priceHalfYear: toNumber(obj.priceHalfYear ?? obj['半年付']),
    priceYearly: toNumber(obj.priceYearly ?? obj['年付']),
    trafficGB: t.gb,
    trafficUnlimited: t.unlimited,
    trafficReset: obj.trafficReset ?? obj['流量重置'] ?? null,
    multiplier: obj.multiplier != null ? String(obj.multiplier) : null,
    devices: obj.devices != null ? String(obj.devices) : null,
    source,
  };
}

/** 从正文中提取 Markdown 表格形式的套餐 */
export function extractPackageTables(body, source) {
  const out = [];
  const lines = body.split(/\r?\n/);
  for (let i = 0; i < lines.length - 1; i++) {
    if (!/^\s*\|/.test(lines[i]) || !/^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) continue;
    const headers = splitRow(lines[i]);
    const cols = headers.map(pkgCol);
    if (!cols.includes('name') || !cols.some((c) => c && c.startsWith('price'))) continue;
    for (let j = i + 2; j < lines.length && /^\s*\|/.test(lines[j]); j++) {
      const cells = splitRow(lines[j]);
      const obj = {};
      cols.forEach((c, idx) => { if (c && cells[idx] && !/^[-—/]$/.test(cells[idx])) obj[c] = cells[idx]; });
      if (obj.name) out.push(packageFrom(obj, source));
    }
  }
  return out;
}
function splitRow(line) {
  return line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
}

/** 正文「键：值」行（例如 "- **官网**：https://…"） */
export function extractKeyValues(body) {
  const out = [];
  for (const line of body.split(/\r?\n/)) {
    const m = line.match(/^\s*(?:[-*+]\s*)?\**([^:：*|#]{1,16}?)\**\s*[:：]\s*(.+?)\s*$/);
    if (!m) continue;
    const field = fieldOf(m[1]);
    if (field) out.push({ field, value: m[2].replace(/\*\*/g, '').trim() });
  }
  return out;
}

/** 按二级标题切分正文，生成品牌页可用的段落 HTML */
export function extractSections(body) {
  const sections = {};
  const parts = body.split(/^##\s+/m);
  for (const part of parts.slice(1)) {
    const [title, ...rest] = part.split(/\r?\n/);
    const md = rest.join('\n').trim();
    if (md) sections[title.trim()] = marked.parse(md, { async: false });
  }
  return sections;
}

/** 读取一个 MD 文件：返回 frontmatter 字段、正文字段与套餐 */
export function parseMarkdown(raw, file) {
  const { data, content } = matter(raw);
  const fm = {};
  for (const [k, v] of Object.entries(data)) {
    const f = fieldOf(k) ?? (k === 'packages' || k === '套餐' ? 'packages' : null);
    if (f) fm[f] = v;
    else fm[`__unknown:${k}`] = v;
  }
  return {
    frontmatter: fm,
    body: content,
    keyValues: extractKeyValues(content),
    tablePackages: extractPackageTables(content, file),
    sections: extractSections(content),
  };
}
