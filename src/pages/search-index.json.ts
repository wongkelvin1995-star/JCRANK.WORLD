import type { APIRoute } from 'astro';
import { airports, cheapestCycle, yuan, gb } from '../lib/data';
import { allPosts, riskPosts, postUrl } from '../lib/content';
import { riskRecords, RISK_STATUS, VERIFICATION } from '../lib/risk';
import { FAQ } from '../data/faq';
import { NAV_PRIMARY, NAV_MORE } from '../config/site';
import { RANK_TOPICS, type RankTopic } from '../lib/routes';

export const GET: APIRoute = async () => {
  const items = [
    ...airports.map((a) => {
      const c = cheapestCycle(a);
      return { t: `${a.nameZh}${a.nameEn ? ` ${a.nameEn}` : ''}`, u: `/brands/${a.slug}/`, d: `品牌资料 · ${c ? `月付 ${yuan(c.priceMonthly)} 起（${gb(c.trafficGB)}）· ` : ''}${a.lineTypes.join('/')}`, k: [a.positioning, a.regions.join(' '), a.protocols.join(' '), a.clients.join(' ')].join(' ') };
    }),
    ...(await allPosts()).map((p) => ({ t: p.e.data.title, u: `/${p.base}/${p.e.id}/`, d: `${p.e.data.category} · ${p.e.data.description}`, k: p.e.data.keywords.join(' ') })),
    ...(await riskPosts()).map((p) => ({ t: p.e.data.title, u: postUrl(p), d: `风险研究 · ${p.e.data.description}`, k: p.e.data.keywords.join(' ') })),
    ...riskRecords.map((r) => ({ t: `${r.brandName} · ${RISK_STATUS[r.eventType].label}`, u: `/risk-watch/#${r.id}`, d: `风险档案 ${r.id} · ${r.eventDateText} · ${VERIFICATION[r.verificationStatus].label}`, k: [...r.aliases, ...r.historicalDomain.map((d) => d.domain), '停运 风险观察'].join(' ') })),
    ...FAQ.map((f) => ({ t: f.q, u: '/guides/#faq', d: f.a.slice(0, 60) + '…', k: '' })),
    ...(Object.keys(RANK_TOPICS) as RankTopic[]).map((k) => ({ t: RANK_TOPICS[k].title, u: `/rankings/${k}/`, d: `专项排行 · ${RANK_TOPICS[k].h1}`, k: '排行 排名 榜单' })),
    ...[...NAV_PRIMARY, ...NAV_MORE].map((n) => ({ t: n.label, u: n.href, d: '栏目页面', k: n.href === '/tools/' ? '计算器 每GB成本 年付折算 预算 流量估算 工具' : '' })),
  ];
  return new Response(JSON.stringify(items), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
