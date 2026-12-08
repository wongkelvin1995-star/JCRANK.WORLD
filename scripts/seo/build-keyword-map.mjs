#!/usr/bin/env node
// 生成 /seo/keyword-map.csv：001–200 关键词主题规划（不含搜索量、竞争度与排名等无法核实的数据）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const airports = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/generated/airports.json'), 'utf8'));

// [关键词, 搜索意图, 目标URL, 页面类型, 内容差异化说明]；同组空字段沿用组默认值
const G = [
  { name: '机场推荐核心词', d: ['商业调查', '/', '首页'], k: [
    ['机场推荐', '', '', '', '首页核心词：编辑推荐 + 排行榜 TOP20 + 研究概览'],
    ['机场推荐2026', '', '/2026/', '年度专题', '指向年度页，避免与首页蚕食'],
    ['好用的机场推荐', '', '', '', '首页编辑推荐模块承接'],
    ['稳定机场推荐', '', '/articles/stable-airport-eight-indicators/', '研究文章', '以八项指标文章承接，非排名页'],
    ['便宜机场推荐', '', '/rankings/price/', '专项排行', '价格排行按最低实际月付排序'],
    ['高性价比机场推荐', '', '/rankings/value/', '专项排行', '按每GB月度成本排序'],
    ['大流量机场推荐', '', '/rankings/traffic/', '专项排行', '按周期套餐最高月流量排序'],
    ['专线机场推荐', '', '/rankings/premium/', '专项排行', '独享/定制线路研究'],
    ['IEPL机场推荐', '', '/rankings/', '排行榜', '排行榜线路筛选 IEPL'],
    ['IPLC机场推荐', '', '/rankings/', '排行榜', '排行榜线路筛选 IPLC'],
    ['新手机场推荐', '信息', '/2026/', '年度专题', '年度页选购方法步骤'],
    ['学生机场推荐', '', '/2026/', '年度专题', '年度页入门预算分层'],
    ['机场推荐 知乎', '信息', '/', '首页', '首页研究方法说明承接对比型阅读需求'],
    ['靠谱机场推荐', '', '/guides/airport-buying-risk-guide/', '选购指南', '从风险识别角度回答"靠谱"'],
    ['不跑路的机场推荐', '信息', '/risk-watch/', '风险观察', '说明无法保证"不跑路"，提供风险核查方法'],
    ['机场推荐 Clash', '', '/rankings/', '排行榜', '排行榜第三方客户端筛选'],
    ['机场推荐 小火箭', '', '/rankings/', '排行榜', '客户端筛选 Shadowrocket'],
    ['不限设备机场推荐', '', '/compare/', '对比工具', '对比表设备数量字段'],
    ['月付机场推荐', '', '/rankings/price/', '专项排行', '最低实际月付排序'],
    ['机场推荐网站', '导航', '/about/', '关于页', '说明本站定位与研究方法'],
  ] },
  { name: '机场排行与排行榜', d: ['商业调查', '/rankings/', '排行榜'], k: [
    ['机场排行', '', '/', '首页', '品牌词同名，首页承接'],
    ['机场排行榜', '', '', '', '核心：完整可筛选排行榜'],
    ['机场排名', '', '', '', '核心：同页承接，不另建重复页'],
    ['机场排行榜2026', '', '/2026/', '年度专题', '年度页编辑推荐名单'],
    ['机场综合排名', '', '', '', '综合评分榜模块'],
    ['机场排行榜前十', '', '', '', '排行榜默认 TOP 列表'],
    ['机场排名前三', '', '', '', '金银铜视觉区分'],
    ['机场评分', '信息', '/methodology/', '方法页', 'Airport Rank Score 规则'],
    ['机场性价比排行', '', '/rankings/value/', '专项排行', '每GB成本'],
    ['机场价格排行榜', '', '/rankings/price/', '专项排行', '最低实际月付'],
    ['机场流量排行', '', '/rankings/traffic/', '专项排行', '最高月流量'],
    ['稳定机场排行榜', '', '/rankings/stability/', '专项排行', '样本达标后开放索引'],
    ['高端机场排行', '', '/rankings/premium/', '专项排行', '独享方案月价'],
    ['机场排行榜怎么看', '信息', '/articles/how-airport-rankings-work/', '研究文章', '解释四类榜单区别'],
    ['机场排名标准', '信息', '/methodology/', '方法页', '权重与样本标准'],
    ['机场排行榜 更新', '信息', '/changelog/', '更新记录', '真实修改日期'],
    ['机场排名变化', '', '', '', '排名变化监测模块（历史形成后）'],
    ['机场榜单', '', '', '', '同义词，排行榜页承接'],
    ['机场排行 网站', '导航', '/', '首页', '品牌导航'],
    ['机场天梯图', '信息', '/rankings/', '排行榜', '以可排序表格替代主观天梯'],
  ] },
  { name: '2026机场推荐与年度研究', d: ['商业调查', '/2026/', '年度专题'], k: [
    ['2026机场推荐', '', '', '', '核心：年度页主关键词'],
    ['2026年机场推荐', '', '', '', '同义，年度页承接'],
    ['2026机场排行榜', '', '', '', '年度编辑推荐名单'],
    ['2026好用的机场', '', '', '', '按预算分层名单'],
    ['2026稳定机场', '', '/articles/stable-airport-eight-indicators/', '研究文章', '稳定性判断方法'],
    ['2026便宜机场', '', '/rankings/price/', '专项排行', '价格排行'],
    ['2026机场怎么选', '信息', '/articles/2026-airport-recommendation-guide/', '研究文章', '年度选购研究文章'],
    ['2026机场选购指南', '信息', '/articles/2026-airport-recommendation-guide/', '研究文章', '同上，文章承接'],
    ['2026年度机场推荐名单', '', '', '', '年度页表格'],
    ['2026机场推荐 学生', '', '', '', '入门预算分层'],
    ['2026机场推荐 AI', '', '/rankings/', '排行榜', 'AI 场景筛选 ?ai=1'],
    ['2026机场推荐 Netflix', '', '/rankings/', '排行榜', '影音场景筛选，注明解锁不保证'],
    ['2026机场推荐 大流量', '', '/rankings/traffic/', '专项排行', '流量排行'],
    ['2026新机场', '', '/brands/', '品牌库', '新收录品牌'],
    ['2026年12月机场推荐', '', '/monthly-reports/', '月度报告', '首期月报（12月结束后发布）'],
    ['机场月度报告', '信息', '/monthly-reports/', '月度报告', '月度变化档案'],
    ['机场年度报告', '信息', '', '', '年度归档'],
    ['机场推荐 年度', '', '', '', '年度归档说明'],
    ['2027机场推荐', '', '/2026/', '年度专题', '2027 页面待有真实内容后发布，当前不建页'],
    ['机场推荐 最新', '', '/changelog/', '更新记录', '以真实更新记录回应"最新"'],
  ] },
  { name: '机场稳定性与网络表现', d: ['信息', '/articles/stable-airport-eight-indicators/', '研究文章'], k: [
    ['稳定的机场', '商业调查', '', '', '八项指标'],
    ['机场稳定性', '', '', '', '稳定性定义与判断'],
    ['机场晚高峰', '', '/speedtests/', '测速档案', '晚高峰观察表'],
    ['机场晚高峰卡顿', '', '/articles/speedtest-vs-stability/', '研究文章', '晚高峰原因解释'],
    ['机场延迟高', '', '/articles/speedtest-vs-stability/', '研究文章', '延迟与抖动'],
    ['机场丢包', '', '/articles/speedtest-vs-stability/', '研究文章', '丢包率解读'],
    ['机场节点超时', '', '/speedtests/', '测速档案', '响应率数据'],
    ['机场掉线', '', '', '', '可用率与中断记录'],
    ['机场可用率', '', '/methodology/', '方法页', '稳定性评分规则'],
    ['IEPL是什么', '', '/guides/', '知识库', 'FAQ：IEPL 与 IPLC'],
    ['IPLC是什么', '', '/guides/', '知识库', 'FAQ'],
    ['IEPL和IPLC区别', '', '/guides/', '知识库', 'FAQ'],
    ['专线机场和中转机场区别', '', '', '', '线路类型指标'],
    ['BGP机场', '', '', '', '线路类型说明'],
    ['机场线路类型', '', '', '', '线路类型指标'],
    ['机场稳定性测试方法', '', '', '', '重复测试方法'],
    ['长期稳定机场', '商业调查', '/rankings/stability/', '专项排行', '14天样本标准'],
    ['机场网络波动', '', '/articles/speedtest-vs-stability/', '研究文章', '波动解释'],
    ['机场抖动', '', '/articles/speedtest-vs-stability/', '研究文章', '抖动指标'],
    ['机场 稳定性排行', '商业调查', '/rankings/stability/', '专项排行', '稳定性排行'],
  ] },
  { name: '机场性价比与低价机场', d: ['商业调查', '/rankings/value/', '专项排行'], k: [
    ['性价比机场', '', '', '', '每GB成本排序'],
    ['高性价比机场', '', '', '', '同上'],
    ['便宜机场', '', '/rankings/price/', '专项排行', '最低月付排序'],
    ['便宜机场值得买吗', '信息', '/guides/airport-price-traffic-cost/', '选购指南', '价格研究文章'],
    ['低价机场', '', '/rankings/price/', '专项排行', '价格排行'],
    ['10元机场', '', '/rankings/price/', '专项排行', '以真实最低价回应，不虚构低价'],
    ['20元机场', '', '/rankings/price/', '专项排行', '预算筛选 ≤20'],
    ['月付20元机场', '', '/rankings/', '排行榜', '筛选 budget=20'],
    ['平价机场', '', '/rankings/price/', '专项排行', '同义'],
    ['白菜价机场', '', '/guides/airport-buying-risk-guide/', '选购指南', '提示异常低价风险'],
    ['年付便宜机场', '', '/tools/', '工具', '月付与年付对比工具'],
    ['机场年付小包', '', '/compare/', '对比工具', '年付小包对比'],
    ['低频使用机场', '', '/compare/', '对比工具', '年付小包与不限时流量包'],
    ['不限时流量机场', '', '/compare/', '对比工具', '不限时流量包'],
    ['机场每GB价格', '', '/tools/', '工具', '每GB成本计算器'],
    ['最划算的机场', '', '', '', '每GB成本'],
    ['机场性价比怎么算', '信息', '/guides/airport-price-traffic-cost/', '选购指南', '公式与示例'],
    ['便宜稳定机场', '', '/2026/', '年度专题', '预算分层 + 风险提示'],
    ['学生党机场', '', '/2026/', '年度专题', '入门预算'],
    ['机场性价比排行榜', '', '', '', '核心专项页'],
  ] },
  { name: '机场套餐价格及流量对比', d: ['商业调查', '/compare/', '对比工具'], k: [
    ['机场套餐对比', '', '', '', '多品牌对比'],
    ['机场价格对比', '', '', '', '价格字段'],
    ['机场流量对比', '', '', '', '流量字段'],
    ['机场套餐价格', '', '/rankings/price/', '专项排行', '价格排行'],
    ['机场月付价格', '', '/rankings/price/', '专项排行', '实际月付'],
    ['机场年付价格', '', '/tools/', '工具', '年付折算'],
    ['机场流量倍率', '信息', '/tools/', '工具', '倍率计算器'],
    ['机场倍率是什么', '信息', '/guides/', '知识库', 'FAQ 倍率'],
    ['机场流量怎么算', '信息', '/guides/airport-price-traffic-cost/', '选购指南', '流量成本'],
    ['机场流量够用吗', '信息', '/tools/', '工具', '流量需求估算器'],
    ['一个月需要多少流量', '信息', '/tools/', '工具', '流量需求估算器'],
    ['100G流量够用吗', '信息', '/tools/', '工具', '估算器'],
    ['机场流量重置', '信息', '/guides/airport-price-traffic-cost/', '选购指南', '重置周期'],
    ['月付和年付哪个划算', '信息', '/tools/', '工具', '月付年付对比'],
    ['机场优惠码', '', '/brands/', '品牌库', '各品牌优惠资料（以结算页为准）'],
    ['机场套餐怎么选', '信息', '/articles/2026-airport-recommendation-guide/', '研究文章', '选购逻辑'],
    ['机场独享IP', '', '/rankings/premium/', '专项排行', '独享方案'],
    ['机场定制线路', '', '/rankings/premium/', '专项排行', '定制方案'],
    ['机场设备数量限制', '', '', '', '设备字段'],
    ['机场退款政策', '', '', '', '退款字段'],
  ] },
  { name: '机场测速及节点表现', d: ['信息', '/speedtests/', '测速档案'], k: [
    ['机场测速', '', '', '', '测速档案主页'],
    ['机场测速怎么看', '', '/articles/speedtest-vs-stability/', '研究文章', '测速解读'],
    ['机场实测', '', '/reviews/', '测评汇总', '证据覆盖情况'],
    ['机场测评', '', '/reviews/', '测评汇总', '同上'],
    ['机场节点延迟', '', '', '', '节点延迟观察'],
    ['机场节点数量', '', '/compare/', '对比工具', '节点数字段'],
    ['节点越多越好吗', '', '/guides/', '知识库', 'FAQ'],
    ['机场节点地区', '', '/brands/', '品牌库', '地区覆盖'],
    ['香港节点机场', '商业调查', '/rankings/', '排行榜', '地区筛选 香港'],
    ['日本节点机场', '商业调查', '/rankings/', '排行榜', '地区筛选 日本'],
    ['新加坡节点机场', '商业调查', '/rankings/', '排行榜', '地区筛选'],
    ['美国节点机场', '商业调查', '/rankings/', '排行榜', '地区筛选'],
    ['台湾节点机场', '商业调查', '/rankings/', '排行榜', '地区筛选'],
    ['欧洲节点机场', '商业调查', '/rankings/', '排行榜', '地区筛选（覆盖品牌较少）'],
    ['机场下载速度', '', '', '', '站长测速表'],
    ['机场 speedtest', '', '', '', '测速工具说明'],
    ['机场测速截图', '', '', '', '截图档案（含来源）'],
    ['机场晚高峰测速', '', '', '', '晚高峰标记'],
    ['机场测速不准', '', '/articles/speedtest-vs-stability/', '研究文章', '测速局限'],
    ['品牌方测速', '', '', '', '品牌方测速单列不计分'],
  ] },
  { name: 'AI、影音与办公使用场景', d: ['商业调查', '/rankings/', '排行榜'], k: [
    ['ChatGPT机场推荐', '', '', '', '筛选 ai=1，注明可用性以实测为准'],
    ['Claude机场推荐', '', '', '', '同上'],
    ['AI机场推荐', '', '', '', '同上'],
    ['Gemini 机场', '', '', '', '同上'],
    ['Netflix机场推荐', '', '', '', '筛选 media=1，解锁不保证'],
    ['奈飞机场', '', '', '', '同上'],
    ['YouTube机场推荐', '', '', '', '影音场景'],
    ['4K机场推荐', '', '/tools/', '工具', '流量需求估算 4K'],
    ['Disney+机场', '', '', '', '影音场景'],
    ['TikTok机场', '', '/rankings/premium/', '专项排行', '独享/定制方案'],
    ['跨境电商机场', '', '/rankings/premium/', '专项排行', '独享 IP 方案'],
    ['远程办公机场', '', '', '', '办公场景'],
    ['外贸机场推荐', '', '', '', '办公场景'],
    ['视频会议机场', '信息', '/articles/speedtest-vs-stability/', '研究文章', '抖动与丢包'],
    ['游戏机场', '信息', '/articles/speedtest-vs-stability/', '研究文章', '延迟指标说明'],
    ['原生IP机场', '', '/brands/', '品牌库', 'IP 属性字段（品牌声明）'],
    ['住宅IP机场', '', '/brands/', '品牌库', '同上'],
    ['流媒体解锁机场', '', '', '', '影音筛选'],
    ['机场解锁检测', '信息', '/methodology/', '方法页', 'IP 质量维度'],
    ['多设备机场', '', '/compare/', '对比工具', '设备数量'],
  ] },
  { name: '机场品牌测评及品牌资料', d: ['商业调查', '/brands/', '品牌页'], k:
    airports.slice(0, 20).map((a) => [`${a.nameZh}机场怎么样`, '', `/brands/${a.slug}/`, '品牌页', `基于 ${a.nameZh} 品牌资料的独立研究页`]) },
  { name: '机场购买、风险及选择指南', d: ['信息', '/guides/airport-buying-risk-guide/', '选购指南'], k: [
    ['机场购买', '交易', '', '', '购买前检查清单'],
    ['机场怎么买', '', '', '', '购买流程'],
    ['机场避坑', '', '', '', '避坑指南主词'],
    ['机场跑路', '', '/risk-watch/', '风险观察', '风险记录与核实流程'],
    ['机场跑路怎么办', '', '/risk-watch/', '风险观察', '处理建议'],
    ['如何判断机场会不会跑路', '', '/risk-watch/how-to-tell-airport-closure/', '风险研究', '风险研究 R02 承接：八大运营异常信号'],
    ['机场官网真假', '', '/risk-watch/fake-airport-website/', '风险研究', '风险研究 R05 承接：官网核对方法'],
    ['机场钓鱼网站', '', '/risk-watch/fake-airport-website/', '风险研究', '风险研究 R05 承接：钓鱼站识别'],
    ['机场退款', '', '', '', '退款政策阅读'],
    ['机场年付风险', '', '/guides/airport-price-traffic-cost/', '选购指南', '长期预付风险'],
    ['机场是什么', '', '/guides/', '知识库', 'FAQ'],
    ['机场和VPN区别', '', '/guides/', '知识库', 'FAQ'],
    ['机场订阅链接', '', '/guides/', '知识库', 'FAQ Clash 支持'],
    ['Clash订阅导入', '', '/guides/', '知识库', 'FAQ 第三方客户端'],
    ['机场选择方法', '', '/articles/2026-airport-recommendation-guide/', '研究文章', '选择步骤'],
    ['机场选购工具', '工具', '/tools/', '工具', '八个计算工具'],
    ['机场风险', '', '/risk-watch/', '风险观察', '风险类型'],
    ['机场商业推广', '', '/disclosure/', '披露页', '商业关系说明'],
    ['机场排行榜靠谱吗', '', '/methodology/', '方法页', '评分透明度'],
    ['机场纠错', '导航', '/contact/', '联系页', '纠错流程'],
  ] },
];

// 原创研究中心：从 20 篇文章的 frontmatter 读取主关键词与辅助关键词，精确命中的关键词改指向对应文章
const SITE = 'https://jcrank.world';
const articles = [];
for (const base of ['articles', 'guides', 'research', 'risk']) {
  const dir = path.join(ROOT, 'content', base);
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.md'))) {
    const fm = (fs.readFileSync(path.join(dir, f), 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/) || [])[1] || '';
    const get = (k) => (fm.match(new RegExp(`^${k}:\\s*"?(.*?)"?\\s*$`, 'm')) || [])[1];
    if (/^draft:\s*true/m.test(fm)) continue;
    const kws = (fm.match(/^keywords:\s*\[(.*)\]/m) || [])[1] || '';
    articles.push({
      no: Number(get('no')), title: get('title'), keyword: get('keyword'), category: get('category'),
      keywords: [...kws.matchAll(/"([^"]+)"/g)].map((m) => m[1]),
      base, url: base === 'risk' ? `/risk-watch/${f.replace(/\.md$/, '')}/` : `/${base}/${f.replace(/\.md$/, '')}/`,
    });
  }
}
articles.sort((a, b) => (a.base === 'risk') - (b.base === 'risk') || a.no - b.no);
const label = (a) => `${a.base === 'risk' ? 'R' : ''}${String(a.no).padStart(2, '0')}`;
// 风险观察中心（/risk-watch/）是风险主题的枢纽页：承接名单、导航与综合型查询；8 篇风险研究承接各自的深度问题
const RISK_HUB_KEYWORDS = ['跑路机场名单', '2026跑路机场', '机场跑路', '机场跑路预警', '机场黑名单', '机场风险观察', '机场停运名单', '机场购买避坑', '如何判断机场跑路', '机场跑路怎么办', '机场退款', '机场虚假官网', '机场运营风险', '机场年付风险', '机场服务异常'];
const primary = new Map(articles.map((a) => [a.keyword, a]));
if (primary.size !== articles.length) throw new Error('文章主关键词存在重复');
// 首页、排行榜、测速档案与年度页是商业/导航型关键词的枢纽页，不被文章抢占，避免内部竞争
const isHub = (u, kw) => u === '/' || u.startsWith('/rankings/') || u === '/speedtests/' || /2026/.test(kw);

const rows = [['编号', '关键词', '分组', '搜索意图', '目标URL', '页面类型', '内容差异化说明']];
const retargeted = [];
const kept = [];
let n = 0;
for (const g of G) {
  if (g.k.length !== 20) throw new Error(`${g.name} 应为 20 个关键词，实际 ${g.k.length}`);
  for (const [kw, intent, url0, type0, note0] of g.k) {
    n++;
    let url = url0 || g.d[1], type = type0 || g.d[2], note = note0;
    const hit = primary.get(kw);
    if (hit && hit.url !== url) {
      if (isHub(url, kw)) kept.push({ kw, hub: url, article: hit.url, no: hit.no });
      else {
        retargeted.push({ kw, from: url, to: hit.url, no: hit.no });
        url = hit.url; type = hit.base === 'risk' ? '风险研究' : '原创研究';
        note = `文章 ${label(hit)}《${hit.title}》主关键词`;
      }
    }
    rows.push([String(n).padStart(3, '0'), kw, g.name, intent || g.d[0], `${SITE}${url}`, type, note]);
  }
}
if (n !== 200) throw new Error(`关键词总数应为 200，实际 ${n}`);
const mapped = new Set(rows.slice(1).map((r) => r[1]));

// 关键词 ↔ URL 映射报告
const md = [
  '# 原创研究中心关键词 ↔ URL 映射报告',
  '',
  `生成时间：${new Date().toISOString().slice(0, 10)}（由 \`scripts/seo/build-keyword-map.mjs\` 生成，随 \`npm run keywords\` 更新）`,
  '',
  '说明：每篇文章只有一个主关键词，且主关键词互不重复；辅助关键词用于标题、导读与小标题的自然表达，不重复堆砌。本报告不包含搜索量、竞争度或排名数据，这些数据本站无法核实。',
  '',
  `## 一、${articles.length} 篇文章主关键词与 URL（原创研究 ${articles.filter((a) => a.base !== 'risk').length} 篇 + 风险研究 ${articles.filter((a) => a.base === 'risk').length} 篇）`,
  '',
  '| 编号 | 分类 | 主关键词 | 辅助关键词 | URL | 是否在 200 词规划中 |',
  '| --- | --- | --- | --- | --- | --- |',
  ...articles.map((a) => `| ${label(a)} | ${a.category} | ${a.keyword} | ${a.keywords.filter((k) => k !== a.keyword).join('、')} | ${a.url} | ${mapped.has(a.keyword) ? '是' : '否（文章专属长尾词）'} |`),
  '',
  '## 二、200 词规划中改指向原创研究文章的关键词',
  '',
  retargeted.length ? '| 关键词 | 原目标 | 新目标 | 文章编号 |\n| --- | --- | --- | --- |\n' + retargeted.map((r) => `| ${r.kw} | ${r.from} | ${r.to} | ${String(r.no).padStart(2, '0')} |`).join('\n') : '无。',
  '',
  '## 三、与枢纽页重叠、保留枢纽页的关键词',
  '',
  '这些关键词带有商业或导航意图，继续由首页、排行榜、测速档案或年度页承接；对应文章承接同一主题下的信息型意图（“为什么”“怎么判断”），并从正文链接回枢纽页，避免两个页面竞争同一查询。',
  '',
  kept.length ? '| 关键词 | 保留目标（枢纽页） | 相关文章 | 文章编号 |\n| --- | --- | --- | --- |\n' + kept.map((r) => `| ${r.kw} | ${r.hub} | ${r.article} | ${String(r.no).padStart(2, '0')} |`).join('\n') : '无。',
  '',
  '## 四、风险观察中心核心关键词分工',
  '',
  '风险观察中心（/risk-watch/）的 SEO 标题以“跑路机场名单”为主词，页面以模块形式概括下列全部主题，并链接到对应的风险研究文章。与某篇文章主关键词完全相同的查询，由文章作为深度答案承接，枢纽页只提供摘要与入口；其余名单型、导航型查询由枢纽页承接。',
  '',
  '| 关键词 | 主要承接页面 | 说明 |',
  '| --- | --- | --- |',
  ...RISK_HUB_KEYWORDS.map((k) => { const a = primary.get(k); return `| ${k} | ${a ? a.url : '/risk-watch/'} | ${a ? `风险研究 ${label(a)} 主关键词；枢纽页对应模块链接至该文` : '枢纽页承接（名单、档案与综合入口）'} |`; }),
  '',
  '## 五、检查结果',
  '',
  `- 风险观察中心核心关键词与文章主关键词完全重复的：${RISK_HUB_KEYWORDS.filter((k) => primary.has(k)).length} 个（均已按上表分工）；“跑路机场名单”“2026跑路机场”仅由枢纽页承接：${['跑路机场名单', '2026跑路机场'].every((k) => !primary.has(k)) ? '是' : '否'}`,
  `- 文章数：${articles.length}；主关键词去重后：${primary.size}（无重复）`,
  `- 200 词规划总数：${n}；改指向原创研究的关键词：${retargeted.length}；保留枢纽页的重叠关键词：${kept.length}`,
  '- 每个 URL 均为文章自身的 canonical 地址，不指向首页。',
  '',
];
fs.mkdirSync(path.join(ROOT, 'reports'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'reports/keyword-url-map.md'), md.join('\n'));
const csv = rows.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\r\n');
fs.mkdirSync(path.join(ROOT, 'seo'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'seo/keyword-map.csv'), '﻿' + csv + '\r\n');
console.log(`[keywords] 已生成 seo/keyword-map.csv（${n} 个关键词）`);
