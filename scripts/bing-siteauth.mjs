#!/usr/bin/env node
// 根据环境变量生成 Bing 验证文件与 IndexNow 密钥文件。未配置时不生成任何占位文件。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// 读取 .env（不依赖第三方库）
const envFile = path.join(ROOT, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const pub = path.join(ROOT, 'public');

const bingUser = process.env.BING_SITE_AUTH_USER?.trim();
if (bingUser) {
  fs.writeFileSync(path.join(pub, 'BingSiteAuth.xml'), `<?xml version="1.0"?>\n<users>\n\t<user>${bingUser}</user>\n</users>\n`);
  console.log('[bing] 已生成 public/BingSiteAuth.xml');
} else console.log('[bing] 未配置 BING_SITE_AUTH_USER，跳过 BingSiteAuth.xml');

const key = process.env.INDEXNOW_KEY?.trim();
if (key) {
  if (!/^[a-zA-Z0-9-]{8,128}$/.test(key)) { console.error('[indexnow] INDEXNOW_KEY 格式无效（8–128 位字母数字或连字符）'); process.exit(1); }
  fs.writeFileSync(path.join(pub, `${key}.txt`), key);
  console.log(`[indexnow] 已生成 public/${key}.txt`);
} else console.log('[indexnow] 未配置 INDEXNOW_KEY，跳过密钥文件');
