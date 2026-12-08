// @ts-check
import { defineConfig } from 'astro/config';

// 机场排行 · Airport Rank
// 全站静态生成（SSG），兼容 Cloudflare Pages。
export default defineConfig({
  site: 'https://jcrank.world',
  trailingSlash: 'always',
  output: 'static',
  build: {
    format: 'directory',
    inlineStylesheets: 'auto',
  },
  compressHTML: true,
  prefetch: false,
});
