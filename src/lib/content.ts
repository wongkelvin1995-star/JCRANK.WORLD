import { getCollection, type CollectionEntry } from 'astro:content';

export type PostBase = 'articles' | 'guides' | 'research' | 'risk';
export type Post = { e: CollectionEntry<PostBase>; base: PostBase };

/** 全部原创研究文章（20 篇，不含风险专题），按研究编号排序 */
export async function allPosts(): Promise<Post[]> {
  const out: Post[] = [];
  for (const base of ['articles', 'guides', 'research'] as const) {
    for (const e of await getCollection(base, (x) => !x.data.draft)) out.push({ e, base });
  }
  return out.sort((x, y) => x.e.data.no - y.e.data.no);
}
/** 风险观察专题研究（8 篇），按专题编号排序 */
export async function riskPosts(): Promise<Post[]> {
  return (await getCollection('risk', (x) => !x.data.draft)).map((e) => ({ e, base: 'risk' as const })).sort((x, y) => x.e.data.no - y.e.data.no);
}
/** 原创研究 + 风险专题，用于解析相关文章链接 */
export async function everyPost(): Promise<Post[]> {
  return [...(await allPosts()), ...(await riskPosts())];
}
export const postUrl = (x: Post) => (x.base === 'risk' ? `/risk-watch/${x.e.id}/` : `/${x.base}/${x.e.id}/`);
export const postNo = (x: Post) => `${x.base === 'risk' ? 'R' : ''}${String(x.e.data.no).padStart(2, '0')}`;
export const card = (x: Post) => ({
  href: postUrl(x), title: x.e.data.title, description: x.e.data.summary, category: x.e.data.category,
  date: x.e.data.publishedAt, no: x.e.data.no, noLabel: postNo(x),
});
