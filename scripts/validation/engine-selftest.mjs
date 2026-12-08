#!/usr/bin/env node
// MD 引擎与评分引擎自测：使用 fixtures 中的虚构数据，输出到临时目录，不影响网站数据。
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { monthlyEquivalent, costPerGB, scoreAirport } from '../lib/score.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jcr-selftest-'));
execFileSync(process.execPath, [path.join(here, '../import/import-md.mjs'), '--root', path.join(here, 'fixtures'), '--out', tmp, '--report', path.join(tmp, 'report.md'), '--quiet']);

let failed = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) failed++; };
const read = (f) => JSON.parse(fs.readFileSync(path.join(tmp, f), 'utf8'));
const airports = read('airports.json');
const alpha = airports.find((a) => a.slug === 'fixture-alpha');
const beta = airports.find((a) => a.slug === 'fixture-beta');
const report = fs.readFileSync(path.join(tmp, 'report.md'), 'utf8');

ok(alpha, '识别标准目录中的品牌 MD');
ok(beta, '递归识别非标准目录、无 Frontmatter 的品牌 MD');
ok(alpha?.nodeCount === 40, 'Frontmatter 优先于正文（节点数量 40）');
ok(report.includes('Frontmatter 值（40）与正文值（45）不一致'), '记录同一文件内的字段冲突');
ok(alpha?.packages.length === 2, '解析套餐表格并按名称去重');
ok(alpha?.packages[0].priceMonthly === 10 && alpha.packages[0].priceYearly === 96, '解析人民币价格 ¥10 / ¥96');
ok(alpha?.packages[1].trafficGB === 1000, '1TB 按品牌资料惯例折算为 1000 GB');
ok(alpha?.packages[1].priceYearly === null, '「—」保留为暂无资料（null），不填充默认值');
ok(alpha?.conflicts.some((c) => c.field.includes('入门')), '跨文件套餐价格冲突被记录');
ok(alpha?.regions.length === 3, '中文顿号分隔的地区列表');
ok(alpha?.updatedAt === '2026-11-30', '日期规范化为 YYYY-MM-DD');
ok(alpha?.commercialRelation === 'affiliate', '商业关系识别为推广返佣');
ok(alpha?.website === 'https://alpha.invalid/' && alpha.signupUrl.includes('code='), '官网与推广链接分别保存');
ok(alpha?.sections['主要优势']?.includes('<p>'), '二级标题段落转换为 HTML');
ok(alpha?.missing.includes('网络协议'), '缺失字段进入 missing 列表');
const editorial = read('editorial.json');
ok(editorial.list.find((e) => e.slug === 'fixture-missing')?.listed === false, '未提交 MD 的编辑推荐品牌标记为未收录');

// 计算规则
ok(monthlyEquivalent({ priceMonthly: null, priceQuarterly: null, priceHalfYear: null, priceYearly: 120 }).value === 10, '年付折算月价 = 年付 ÷ 12');
ok(costPerGB({ priceMonthly: 10, trafficGB: 100, trafficUnlimited: false, trafficReset: '每月重置' }) === 0.1, '每 GB 成本 = 支付金额 ÷ 流量');
ok(costPerGB({ priceMonthly: 10, trafficGB: 100, trafficUnlimited: false, trafficReset: '一次性不重置' }) === null, '不重置流量包不计算月度 GB 成本');
const s = scoreAirport(alpha, [], undefined);
ok(s.qualified === false && s.score === null && s.status === '待评估', '缺少稳定性与测速样本时不进入综合评分');
ok(s.dimensions.value?.meetsMin === true, '性价比维度可由真实套餐资料计算');
ok(s.dimensions.stability === null, '未知维度保持 null，不计满分/平均分/零分');

fs.rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `\n${failed} 项失败` : '\n全部通过');
process.exit(failed ? 1 : 0);
