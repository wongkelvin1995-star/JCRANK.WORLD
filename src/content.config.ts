import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// 原创研究文章（articles / guides / research 三个目录共用同一结构；URL 前缀由目录决定，已有 URL 保持不变）
const article = z.object({
  no: z.number().int().min(1).max(99),            // 研究编号（首页与列表排序）
  title: z.string(),                              // H1 标题
  seoTitle: z.string().optional(),                // 独立 SEO Title（缺省时使用 title）
  description: z.string(),                        // Meta Description
  summary: z.string(),                            // 研究导读（100–150 字），同时用于卡片摘要
  keyword: z.string(),                            // 本文主要搜索意图关键词（避免站内关键词竞争）
  publishedAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  category: z.string(),
  keywords: z.array(z.string()).default([]),
  sourceType: z.string().default('一般知识分析'),
  sources: z.array(z.object({ title: z.string(), url: z.string().url() })).default([]),
  dataNote: z.string().optional(),                // 本文引用的站内资料说明
  faq: z.array(z.object({ q: z.string(), a: z.string() })).min(3).max(5),
  related: z.array(z.string()).min(3).max(4),     // 相关研究文章 URL
  brands: z.array(z.string()).default([]),        // 相关机场资料（品牌 slug）
  draft: z.boolean().default(false),
});

const load = (base: string) => glob({ pattern: '**/[^_]*.md', base });
export const collections = {
  articles: defineCollection({ loader: load('./content/articles'), schema: article }),
  guides: defineCollection({ loader: load('./content/guides'), schema: article }),
  research: defineCollection({ loader: load('./content/research'), schema: article }),
  // 风险观察专题研究（8 篇，URL：/risk-watch/<slug>/；编号独立，显示为 R01–R08）
  risk: defineCollection({ loader: load('./content/risk'), schema: article }),
};
