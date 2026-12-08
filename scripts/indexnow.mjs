#!/usr/bin/env node
// IndexNow 增量提交：部署成功后运行。只提交新增、内容变化与已删除的 URL；不虚构提交结果。
// 用法：node scripts/indexnow.mjs [--dry-run] [--all] [--url https://jcrank.world/xxx/]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const HOST = 'jcrank.world';
const SITE = `https://${HOST}`;
const ENDPOINT = 'https://api.indexnow.org/indexnow';
const STATE = path.join(ROOT, '.indexnow/state.json');
const LOG = path.join(ROOT, 'logs/indexnow.log');
const args = process.argv.slice(2);
const DRY = args.includes('--dry-run');
const ALL = args.includes('--all');
const manual = args.flatMap((a, i) => (a === '--url' ? [args[i + 1]] : []));

// .env
const envFile = path.join(ROOT, '.env');
if (fs.existsSync(envFile)) for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}
const KEY = process.env.INDEXNOW_KEY?.trim();

fs.mkdirSync(path.dirname(LOG), { recursive: true });
const log = (msg) => { const line = `${new Date().toISOString()} ${msg}`; console.log('[indexnow]', msg); fs.appendFileSync(LOG, line + '\n'); };

if (!KEY) { log('未配置 INDEXNOW_KEY：已跳过提交（未向任何服务发送请求）。'); process.exit(0); }
if (!fs.existsSync(path.join(DIST, `${KEY}.txt`))) { log(`dist/${KEY}.txt 不存在：请先运行 npm run build 生成密钥验证文件。`); process.exit(1); }

const sitemap = fs.readFileSync(path.join(DIST, 'sitemap.xml'), 'utf8');
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const fileOf = (u) => path.join(DIST, new URL(u).pathname, 'index.html');
const hashOf = (u) => {
  const f = fileOf(u);
  if (!fs.existsSync(f)) return null;
  // 去除构建产生的资源哈希，避免无内容变化时误报
  const html = fs.readFileSync(f, 'utf8').replace(/\/_astro\/[^"']+/g, '');
  return crypto.createHash('sha256').update(html).digest('hex');
};

const prev = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : {};
const next = {};
const changed = [];
for (const u of urls) {
  const h = hashOf(u);
  next[u] = h;
  if (ALL || prev[u] !== h) changed.push(u);
}
const deleted = Object.keys(prev).filter((u) => !urls.includes(u)); // 已删除或转为 noindex：通知搜索引擎重新抓取
const list = [...new Set([...changed, ...deleted, ...manual])].filter((u) => u.startsWith(SITE));

if (!list.length) { log('没有新增、变化或删除的 URL，无需提交。'); process.exit(0); }
log(`待提交 ${list.length} 个 URL（变化 ${changed.length}，删除 ${deleted.length}，手动 ${manual.length}）${DRY ? '［dry-run］' : ''}`);
if (DRY) { list.forEach((u) => console.log('  ' + u)); process.exit(0); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function submit(batch) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList: batch }),
      });
      if (res.status === 200 || res.status === 202) { log(`提交成功：HTTP ${res.status}，${batch.length} 个 URL`); return true; }
      const text = await res.text().catch(() => '');
      if (res.status === 429 || res.status >= 500) { log(`HTTP ${res.status}，第 ${attempt} 次重试前等待`); await sleep(2 ** attempt * 1000); continue; }
      log(`提交失败：HTTP ${res.status} ${text.slice(0, 200)}（400 参数错误 / 403 密钥无效 / 422 URL 与 host 不匹配）`);
      return false;
    } catch (e) { log(`网络错误：${e.message}，第 ${attempt} 次重试`); await sleep(2 ** attempt * 1000); }
  }
  return false;
}

let ok = true;
for (let i = 0; i < list.length; i += 10000) ok = (await submit(list.slice(i, i + 10000))) && ok;
if (ok) {
  fs.mkdirSync(path.dirname(STATE), { recursive: true });
  fs.writeFileSync(STATE, JSON.stringify(next, null, 2));
  log('已更新提交状态记录 .indexnow/state.json');
} else { log('存在失败批次：未更新状态记录，下次运行将重新提交。'); process.exit(1); }
