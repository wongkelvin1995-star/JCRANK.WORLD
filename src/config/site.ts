// 站点配置。作者资料：项目中暂无作者档案，按指令暂以「凯文」作为待确认的作者署名，不虚构任何个人履历。
export const SITE = {
  name: '机场排行',
  nameEn: 'Airport Rank',
  brand: '机场排行 · Airport Rank',
  url: 'https://jcrank.world',
  slogan: '用数据了解机场，用对比辅助选择。',
  lang: 'zh-CN',
  launchDate: '2026-12-07',
  author: { name: '凯文', confirmed: false },
  email: null as string | null, // 待项目负责人提供联系邮箱；未提供前联系页只显示纠错流程
  bingVerify: import.meta.env.PUBLIC_BING_VERIFY ?? '',
  ogImage: '/og-default.png',
};

export const NAV_PRIMARY = [
  { href: '/rankings/', label: '机场排行榜' },
  { href: '/2026/', label: '2026机场推荐' },
  { href: '/brands/', label: '品牌资料库' },
  { href: '/compare/', label: '套餐对比' },
  { href: '/speedtests/', label: '测速研究' },
  { href: '/tools/', label: '选购工具' },
  { href: '/articles/', label: '研究文章' },
];
export const NAV_MORE = [
  { href: '/methodology/', label: '排名评估方法' },
  { href: '/monthly-reports/', label: '月度报告' },
  { href: '/risk-watch/', label: '风险观察' },
  { href: '/reviews/', label: '机场测评' },
  { href: '/guides/', label: '知识与指南' },
  { href: '/changelog/', label: '资料更新记录' },
  { href: '/disclosure/', label: '商业关系披露' },
];
