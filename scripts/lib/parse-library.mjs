// 「多品牌资料库」格式解析器（例如 推荐机场资料库_20家_YYYY-MM-DD.md）
// 结构：<品牌> 品牌资料 / ===== / 简介 / 一、基本信息 ----- / … / 十、节点测速与实测
// 只做结构化提取：品牌方宣传语保留为「品牌方资料」，测试记录区分来源（站长实测 / 品牌方提供）。
import { marked } from 'marked';
import { toDate } from './parse-md.mjs';

export function isLibrary(raw) {
  return (raw.match(/^.+品牌资料\s*\r?\n=+\s*$/gm) ?? []).length >= 1;
}

const PROTOCOLS = ['Shadowsocks', 'ShadowsocksR', 'VLESS', 'VMess', 'Trojan', 'Hysteria2', 'Hysteria', 'TUIC', 'AnyTLS', 'WireGuard', 'Snell'];
const CLIENTS = [['Clash Verge', /clash\s*verge/i], ['Clash', /clash(?!\s*verge)/i], ['Mihomo', /mihomo/i], ['Shadowrocket', /shadowrocket|小火箭/i], ['sing-box', /sing-?box/i], ['v2rayN', /v2rayn/i], ['v2rayNG', /v2rayng/i], ['Quantumult X', /quantumult/i], ['Surge', /surge/i], ['Stash', /stash/i], ['Hiddify', /hiddify/i], ['NekoBox', /nekobox/i], ['Loon', /\bloon\b/i], ['Nextin', /nextin/i]];
const SYSTEMS = [['Windows', /windows/i], ['macOS', /macos|mac\b/i], ['Linux', /linux/i], ['Android', /android|安卓/i], ['iOS', /ios|iphone/i], ['HarmonyOS', /鸿蒙|harmony/i]];
const PAYMENTS = [['支付宝', /支付宝/], ['微信支付', /微信/], ['USDT', /usdt/i], ['PayPal', /paypal/i], ['银行卡', /银行卡|信用卡/]];

const pick = (text, list) => list.filter(([, re]) => re.test(text ?? '')).map(([n]) => n);
// 「欧洲（英国、德国、法国）」：括号内为列表时展开为「欧洲、英国、德国、法国」；其他括号说明去除
const splitList = (v) => (v ?? '')
  .replace(/[（(]([^）)]*[、,，][^）)]*)[）)]/g, '、$1')
  .split(/[、,，/]/)
  .map((x) => x.replace(/等$|（.*?）|\(.*?\)/g, '').trim())
  .filter(Boolean);
const num = (s) => (s == null ? null : Number(String(s).replace(/,/g, '')));

function lineTags(text) {
  const tags = [];
  for (const [t, re] of [['IEPL', /iepl/i], ['IPLC', /iplc/i], ['BGP', /bgp/i], ['中转', /中转/], ['直连', /直连/], ['企业级专线', /企业级专线/]]) if (re.test(text)) tags.push(t);
  return tags;
}

/** 解析 "  名称：150 GB/月，月付 ¥25｜季付 ¥67｜年付 ¥240（备注）" */
export function parsePackageLine(line, heading, source) {
  const m = line.match(/^\s*(.+?)：\s*(.+)$/);
  if (!m) return null;
  const [, name, rest] = m;
  const t = rest.match(/([\d.]+)\s*(GB|TB|G)\b/i);
  if (!t) return null;
  const gb = Number(t[1]) * (/t/i.test(t[2]) ? 1000 : 1);
  const perMonth = /\/\s*月/.test(rest.slice(t.index, t.index + t[0].length + 4));
  const price = (re) => { const x = rest.match(re); return x ? Number(x[1]) : null; };
  const p = {
    priceMonthly: price(/月付\s*¥\s*([\d.]+)/),
    priceQuarterly: price(/季付\s*¥\s*([\d.]+)/),
    priceHalfYear: price(/半年付\s*¥\s*([\d.]+)/),
    priceYearly: price(/(?<![半两三])年付\s*¥\s*([\d.]+)/),
    priceBiennial: price(/两年付\s*¥\s*([\d.]+)/),
    priceTriennial: price(/三年付\s*¥\s*([\d.]+)/),
    priceOneTime: null,
  };
  const labelled = Object.values(p).some((v) => v != null);
  if (!labelled) {
    p.priceMonthly = price(/¥\s*([\d.]+)\s*\/\s*月/);
    p.priceYearly = price(/¥\s*([\d.]+)\s*\/\s*年/);
    if (p.priceMonthly == null && p.priceYearly == null) p.priceOneTime = price(/¥\s*([\d.]+)/);
  }
  const noteMatch = rest.match(/[（(]([^（）()]*)[)）]\s*$/) ?? rest.match(/¥[\d.]+(?:\/[月年])?\s*[，,]\s*(.+)$/);
  const note = noteMatch ? noteMatch[1].trim() : null;
  const h = heading ?? '';
  let category;
  if (/不限时|流量包/.test(h) || (!perMonth && p.priceOneTime != null)) category = 'onetime';
  else if (/独享|定制|专线/.test(h)) category = 'dedicated';
  else if (/年付小包|小包/.test(h) || (perMonth && p.priceYearly != null && p.priceMonthly == null && p.priceQuarterly == null)) category = 'mini';
  else category = 'cycle';
  const reset = {
    cycle: '每月重置',
    mini: note && /刷新|重置/.test(note) ? note : '按月刷新（以账户显示为准）',
    onetime: '不限时，流量不过期，用完为止',
    dedicated: '每月',
  }[category];
  const devices = note?.match(/限\s*(\d+)\s*台设备/)?.[0] ?? null;
  return {
    name: name.trim(),
    category,
    ...p,
    trafficGB: gb,
    trafficUnlimited: false,
    trafficReset: reset,
    multiplier: null,
    devices,
    note,
    source,
  };
}

/** 把一个区块按「一、xxx / -----」切成小节 */
function sectionize(lines) {
  const out = { intro: [] };
  let cur = 'intro';
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^([一二三四五六七八九十]+)、(.+?)\s*$/);
    if (m && /^-{5,}/.test(lines[i + 1] ?? '')) { cur = m[2].trim(); out[cur] = []; i++; continue; }
    out[cur].push(lines[i]);
  }
  return out;
}

/** 「键：值」行，支持无值键收集后续续行 */
function keyValues(lines) {
  const kv = {};
  const order = [];
  let last = null;
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '');
    if (!line.trim()) continue;
    const m = line.match(/^(\S[^：:]{0,31})[：:]\s*(.*)$/);
    if (m && !/^https?$/i.test(m[1]) && !/^\s/.test(line)) {
      last = m[1];
      kv[last] = m[2].trim();
      order.push(last);
    } else if (last) {
      kv[last] = (kv[last] ? kv[last] + '\n' : '') + line.trim();
    }
  }
  return { kv, order };
}

const HYPE = /^(推荐主力时段|适合人群|使用建议)[：:]/;

function parseTests(lines, slug, file) {
  const blocks = [];
  let cur = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const h = line.match(/^【(.+?)】\s*(.*)$/);
    if (h) { cur = { kind: h[1], header: h[2], lines: [] }; blocks.push(cur); continue; }
    if (cur) cur.lines.push(line);
  }
  const speedtests = [];
  const latencyTests = [];
  const brandSpeedtests = [];
  const testBlocks = [];
  blocks.forEach((b, bi) => {
    const sourceLine = b.lines.find((l) => l.startsWith('数据来源：'));
    const source = /品牌方/.test(b.kind) ? '品牌方提供' : /站长/.test(b.kind + (sourceLine ?? '')) ? '站长提供' : '待确认';
    const dates = [...b.header.matchAll(/\d{4}-\d{2}-\d{2}/g)].map((x) => x[0]);
    const date = dates[0] ?? null;
    const dateText = b.header || null;
    const hour = Number(b.header.match(/(\d{1,2}):\d{2}/)?.[1] ?? NaN);
    const peak = /晚高峰/.test(b.header) || (hour >= 20 && hour <= 23) ? true : Number.isNaN(hour) ? null : false;
    const kv = Object.fromEntries(b.lines.map((l) => l.match(/^([^：]{1,10})：\s*(.*)$/)).filter(Boolean).map((m) => [m[1], m[2]]));
    testBlocks.push({ kind: b.kind, source, dateText, lines: b.lines.filter((l) => !HYPE.test(l)) });

    // 站长实测：单节点测速
    for (const l of b.lines) {
      const s = l.match(/下载\s*([\d.]+)\s*Mbps\s*[｜|]\s*上传\s*([\d.]+)\s*Mbps\s*[｜|]\s*延迟\s*([\d.]+)\s*ms\s*[｜|]\s*抖动\s*([\d.]+)\s*ms/);
      if (s) speedtests.push(rec({ node: kv['测试节点'] ?? null, d: s[1], u: s[2], lat: s[3], jit: s[4], tool: kv['测试工具'] ?? null }));
      const r = l.match(/^(\S+?)：下载\s*([\d.]+)\s*Mbps\s*\/\s*上传\s*([\d.]+)\s*Mbps[，,]\s*延迟\s*([\d.]+)\s*ms[，,]\s*抖动\s*([\d.]+)\s*ms/);
      if (r) speedtests.push(rec({ node: r[1], d: r[2], u: r[3], lat: r[4], jit: r[5], tool: kv['测试工具'] ?? null }));
    }
    function rec({ node, d, u, lat, jit, tool }) {
      return {
        id: `${slug}-${bi + 1}-${speedtests.length + 1}`,
        brand: slug, date, region: null, isp: kv['测试网络'] ?? null, device: null, node,
        downloadMbps: num(d), uploadMbps: num(u), latencyMs: num(lat), jitterMs: num(jit), lossPct: null,
        tool, images: [], conditions: dateText, conclusion: kv['结论'] ?? null, peakHour: peak, source, sourceFile: file,
      };
    }

    // 节点延迟图（客户端延迟）
    const summary = b.lines.find((l) => /平均延迟/.test(l) && /最低/.test(l));
    if (summary) {
      const regions = [];
      for (const l of b.lines) {
        const r = l.match(/^(\S+?)（(\d+)\s*个(?:[，,]\s*(\d+)\s*个响应)?）：\s*(?:平均\s*)?([\d.]+)\s*ms(?:（([\d–-]+)\s*ms）)?/);
        if (r) regions.push({ region: r[1], count: Number(r[2]), responded: r[3] ? Number(r[3]) : null, avgMs: Number(r[4]), range: r[5] ?? null });
        const t = l.match(/^(\S+?)（(\d+)\s*个[，,]\s*0\s*个响应）：\s*超时/);
        if (t) regions.push({ region: t[1], count: Number(t[2]), responded: 0, avgMs: null, range: null });
      }
      const rate = summary.match(/响应率\s*([\d.]+)%/)?.[1] ?? (/全部(有效)?响应|100%/.test(summary) ? '100' : null);
      latencyTests.push({
        brand: slug, dateText, date, period: kv['网络时段'] ?? null, source, peakHour: peak,
        nodes: summary.match(/^节点：\s*([^｜]+)/)?.[1]?.trim() ?? null,
        responseRate: rate != null ? Number(rate) : null,
        avgMs: num(summary.match(/平均延迟\s*([\d.]+)/)?.[1]),
        minMs: num(summary.match(/最低\s*([\d.]+)/)?.[1]),
        maxMs: num(summary.match(/最高\s*([\d.]+)/)?.[1]),
        regions,
        note: b.lines.find((l) => l.startsWith('说明：'))?.slice(3) ?? null,
        sourceFile: file,
      });
    }

    // 品牌方提供：测速机器人带宽读数
    const bRegions = [];
    for (const l of b.lines) {
      const r = l.match(/^(\S+?)（(\d+)\s*个节点）：平均速度中位数\s*([\d.]+)\s*MB\/s（约\s*([\d,]+)\s*Mbps）[，,]\s*TLS\s*延迟中位数\s*(\d+)\s*ms/);
      if (r) bRegions.push({ region: r[1], nodes: Number(r[2]), mbps: num(r[4]), tlsMs: Number(r[5]) });
    }
    if (bRegions.length) brandSpeedtests.push({ brand: slug, dateText, date, tool: kv['测试工具'] ?? null, line: kv['测试线路'] ?? null, regions: bRegions, anomalies: kv['异常节点'] ?? null, sourceFile: file });
  });
  return { speedtests, latencyTests, brandSpeedtests, testBlocks };
}

/** 主入口：返回品牌草稿数组（字段名与 AirportSchema 对齐） */
export function parseLibrary(raw, file, resolveSlug) {
  const text = raw.replace(/\r\n/g, '\n');
  const fileDate = toDate(text.match(/更新日期[：:]\s*(\S+)/)?.[1]);
  const headers = [...text.matchAll(/^(.+?)\s*品牌资料\s*\n=+\s*$/gm)];
  const brands = [];
  const unparsed = [];
  headers.forEach((h, idx) => {
    const start = h.index + h[0].length;
    const end = idx + 1 < headers.length ? headers[idx + 1].index : text.length;
    const lines = text.slice(start, end).split('\n');
    const sec = sectionize(lines);
    const basic = keyValues(sec['基本信息'] ?? []).kv;
    const headerName = h[1].replace(/（[^）]*）\s*$/, '').trim();
    const nameZh = (basic['中文名'] ?? headerName).trim();
    const nameEn = (basic['英文名'] ?? basic['英文品牌'] ?? h[1].match(/（([A-Za-z][^）]*)）\s*$/)?.[1] ?? null)?.trim() || null;
    const slug = resolveSlug({ nameZh, nameEn, headerName });
    const nodes = keyValues(sec['线路与节点'] ?? []).kv;
    const dev = keyValues(sec['设备与客户端'] ?? []).kv;
    const media = keyValues(sec['流媒体与 AI'] ?? sec['流媒体与AI'] ?? []);
    const coupon = keyValues(sec['优惠码'] ?? []).kv;
    const svc = keyValues(sec['客服与防骗'] ?? []).kv;

    // 套餐
    const packages = [];
    const pricingNotes = [];
    let heading = null;
    for (const l of sec['套餐与价格'] ?? []) {
      if (!l.trim()) continue;
      const hm = l.match(/^(\S[^：]*)：\s*$/);
      if (hm) { heading = hm[1]; continue; }
      const p = parsePackageLine(l, heading, file);
      if (p) packages.push(p);
      else pricingNotes.push((heading && /长周期/.test(heading) ? '长周期：' : '') + l.trim());
    }

    const regionText = nodes['节点地区'] ?? '';
    const regions = splitList(regionText.split(/[，,]\s*共/)[0]);
    const nodeM = regionText.match(/(\d+)(\+?)\s*个节点/);
    const nodeCount = nodeM && !nodeM[2] ? num(nodeM[1]) : null;
    const nodeCountText = nodeM ? nodeM[1] + nodeM[2] : null;
    const regionKey = Object.keys(nodes).find((k) => k.startsWith('各地区节点数'));
    const regionNodes = [...(regionKey ? nodes[regionKey] : '').matchAll(/([^\s、，,（(]+?)\s*(\d+)(?=[、，,（(\s]|$)/g)].map((m) => ({ region: m[1], count: Number(m[2]) }));
    const lineKey = Object.keys(nodes).find((k) => k.startsWith('线路类型')) ?? Object.keys(nodes).find((k) => /线路类型/.test(k));
    const lineText = lineKey ? (nodes[lineKey] || null) : null;

    // 介绍文字（品牌方资料）
    const introMd = lines.slice(0, lines.findIndex((l) => /^一、/.test(l)) >= 0 ? lines.findIndex((l) => /^一、/.test(l)) : 0)
      .map((l) => l.replace(/^【(.+?)】\s*$/, '**$1**'))
      .join('\n').trim();

    const ipLines = media.order.length ? [] : [];
    for (const l of sec['流媒体与 AI'] ?? []) if (l.trim() && !/[：:]/.test(l) && /IP/i.test(l)) ipLines.push(l.trim());
    const tests = parseTests(sec['节点测速与实测'] ?? [], slug, file);
    const steps = (sec['购买流程'] ?? []).map((l) => l.trim()).filter((l) => /^\d+\./.test(l)).map((l) => l.replace(/^\d+\.\s*/, ''));

    const knownSections = ['intro', '基本信息', '线路与节点', '套餐与价格', '流量规则', '设备与客户端', '流媒体与 AI', '优惠码', '客服与防骗', '购买流程', '节点测速与实测'];
    for (const k of Object.keys(sec)) if (!knownSections.includes(k)) unparsed.push(`「${nameZh}」未识别的小节：${k}`);

    brands.push({
      slug,
      fields: {
        nameZh,
        nameEn,
        positioning: basic['品牌定位'] ?? null,
        signupUrl: basic['推广链接'] ?? null,
        website: basic['官网'] ?? basic['官网地址'] ?? null,
        brandSource: '项目负责人提供的品牌资料库（品牌方资料与站长测试整理）',
        foundedText: basic['成立时间'] ?? null,
        highlights: basic['最大优势'] ?? null,
        audience: basic['适合人群'] ?? null,
        overviewHtml: introMd ? marked.parse(introMd, { async: false }) : null,
        nodeCount,
        nodeCountText,
        regionNodesNote: regionKey && regionKey !== '各地区节点数' ? regionKey.replace(/^各地区节点数/, '').replace(/^[（(]|[)）]$/g, '') : null,
        regions,
        regionNodes,
        lineTypes: lineTags(lineText ?? ''),
        lineText,
        protocols: PROTOCOLS.filter((p) => new RegExp(`\\b${p}\\b`, 'i').test(nodes['协议'] ?? '')),
        multiplier: nodes['倍率'] ?? null,
        ipType: ipLines.join('；') || null,
        trafficRules: (sec['流量规则'] ?? []).map((l) => l.trim()).filter(Boolean),
        deviceLimit: dev['设备数'] ?? null,
        systems: pick(dev['支持系统'], SYSTEMS),
        systemsText: dev['支持系统'] ?? null,
        usage: dev['使用方式'] ?? null,
        clashImport: dev['可导入 Clash'] ?? dev['可导入Clash'] ?? null,
        clients: [...new Set([...(/(官方客户端)/.test(dev['使用方式'] ?? '') ? ['官方客户端'] : []), ...pick(`${dev['第三方客户端'] ?? ''} ${dev['订阅链接获取'] ?? ''} ${dev['支持系统'] ?? ''}`, CLIENTS)])],
        thirdPartySubscription: dev['订阅链接获取'] ?? null,
        downloadChannel: dev['下载渠道'] ?? null,
        streaming: splitList(media.kv['流媒体']),
        aiTools: splitList(media.kv['AI 工具'] ?? media.kv['AI工具']),
        serviceNotes: media.order.filter((k) => !['流媒体', 'AI 工具', 'AI工具'].includes(k)).map((k) => `${k}：${media.kv[k]}`),
        coupon: coupon['优惠码'] ? { code: coupon['优惠码'], discount: coupon['折扣'] ?? null, applies: coupon['适用套餐'] ?? null, excludes: coupon['不适用'] ?? null, restriction: coupon['使用限制'] ?? null } : null,
        support: splitList(svc['客服渠道']),
        supportHours: svc['客服时间'] ?? null,
        refundPolicy: svc['退款'] ?? null,
        trial: svc['试用'] ?? null,
        payments: pick(svc['付款方式'], PAYMENTS),
        paymentText: svc['付款方式'] ?? null,
        purchaseSteps: steps,
        pricingNotes,
        updatedAt: fileDate,
        firstListedAt: fileDate,
        useCases: [
          ...(splitList(media.kv['AI 工具']).length ? ['AI 工具'] : []),
          ...(splitList(media.kv['流媒体']).length ? ['海外影音'] : []),
          ...(/跨境|办公/.test(`${basic['适合人群'] ?? ''}${media.kv['跨境 / 社交'] ?? ''}`) ? ['跨境办公'] : []),
        ],
      },
      packages,
      ...tests,
    });
  });
  return { brands, unparsed, fileDate };
}
