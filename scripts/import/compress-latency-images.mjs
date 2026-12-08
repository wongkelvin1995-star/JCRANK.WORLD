#!/usr/bin/env node
// 将站长提供的节点延迟截图压缩为 WebP，复制到 public/images/speedtests/<slug>/。原图不修改。
// 用法：node scripts/import/compress-latency-images.mjs <截图目录>
// 文件名 → 品牌 slug 的对应关系须先人工核对截图内容后写入下表。
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = process.argv[2];
if (!SRC || !fs.existsSync(SRC)) { console.error('请提供截图目录'); process.exit(1); }

const MAP = {
  '灵动云 节点延迟图.png': 'lingdongyun',
  '暮光加速 节点延迟图.png': 'muguang',
  '飞猫云 节点延迟图.png': 'feimaoyun',
  '隐形人 节点延迟图.png': 'yinxingren',
  '梯子云 节点延迟图.png': 'tiziyun',
  'FLYV 节点延迟图.png': 'flyv',
};

for (const [file, slug] of Object.entries(MAP)) {
  const src = path.join(SRC, file);
  if (!fs.existsSync(src)) { console.warn('缺少', file); continue; }
  const dir = path.join(ROOT, 'public/images/speedtests', slug);
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, 'latency.webp');
  const info = await sharp(src).resize({ width: 1400, withoutEnlargement: true }).webp({ quality: 82 }).toFile(out);
  console.log(`${file} → public/images/speedtests/${slug}/latency.webp ${info.width}x${info.height} ${(info.size / 1024).toFixed(0)}KB`);
}
