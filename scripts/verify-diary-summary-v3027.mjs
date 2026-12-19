#!/usr/bin/env node
/**
 * verify-diary-summary-v3027.mjs — AI 日记摘要纯净化闸门。
 *
 * 断言：system 不含 buildSystemPrompt / 人设 / 元指令；user 不含「便于之后在对话中快速回答」；
 *       抽样 5 篇提示词无角色自称 / 人设 / 指令复述；sanitize 仅去前缀空行不追加文字；
 *       summarizeDiary 使用常量且写游标 summarySourceStamp；门控字段集合未变。
 * 可证伪：NY_QA_SUMMARY_BREAK=1 → 内存副本把元指令塞回 user prompt，断言必红。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const ROOT = process.cwd();
const BREAK = process.env.NY_QA_SUMMARY_BREAK === '1';
let pass = 0, fail = 0;
const failures = [];
const section = (t) => console.log('\n=== ' + t + ' ===');
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; const line = `  FAIL  ${name}${extra ? ' — ' + extra : ''}`; failures.push(line); console.log(line); }
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ny-diary-summary-3027-'));
const srcPath = path.join(ROOT, 'electron/diaryPrompts.ts');
let src = fs.readFileSync(srcPath, 'utf8');
if (BREAK) {
  console.log('⚠️  NY_QA_SUMMARY_BREAK=1：内存副本把元指令塞回 user prompt（仓库文件不动）');
  src = src.replace(
    'return `请逐条总结下面这篇日记的要点：',
    'return `请总结以下日记，便于之后在对话中快速回答相关问题：'
  );
}
const outfile = path.join(work, 'prompts.mjs');
await build({
  entryPoints: [srcPath],
  outfile,
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'es2020',
  logLevel: 'silent',
  plugins: [{
    name: 'ny-diary-summary-break-plugin',
    setup(b) {
      b.onLoad({ filter: /[/\\]diaryPrompts\.ts$/ }, () => ({ contents: src, loader: 'ts' }));
    },
  }],
});
const P = await import(pathToFileURL(outfile).href + '?v=' + Date.now());

section('S1 system 纯摘要器');
ok('S1a 不含 buildSystemPrompt', !/buildSystemPrompt/.test(P.DIARY_SUMMARY_SYSTEM_PROMPT));
ok('S1b 不含人设 / 视角 / 口吻', !/保持人设|请以.*角色视角|不得提及任何角色世界|你要扮演/.test(P.DIARY_SUMMARY_SYSTEM_PROMPT));
ok('S1c 不含「便于之后」元话语', !/便于之后|快速回答/.test(P.DIARY_SUMMARY_SYSTEM_PROMPT));
ok('S1d 明确逐行、无编号前缀', /每条独占一行/.test(P.DIARY_SUMMARY_SYSTEM_PROMPT) && /不要编号/.test(P.DIARY_SUMMARY_SYSTEM_PROMPT));

section('S2 user prompt 无元指令');
const samples = [
  { title: '海边的日记', date: '2026-12-10', content: '去海边散步，灯塔后面风很大。' },
  { title: '', date: '2026-12-09', content: '今天读了本书。' },
  { title: '雨夜', date: '2026-12-08', content: '雨下了一整晚。' },
  { title: '和朋友见面', date: '2026-12-07', content: '聊了很久。' },
  { title: '工作安排', date: '2026-12-06', content: '明天交稿。' },
];
for (const [i, d] of samples.entries()) {
  const u = P.buildDiarySummaryUserPrompt(d);
  ok(`S2.${i + 1} 无元话语 / 角色自称`,
    !/便于之后|快速回答|作为.*角色|请以该角色视角|保持人设/.test(u), u.slice(0, 80));
  ok(`S2.${i + 1} 含标题 / 日期 / 正文`, u.includes(d.date) && u.includes(d.content));
}

section('S3 sanitizeSummaryText 只清洗不追加');
ok('S3a 去编号 / 项目符号 / 空行',
  P.sanitizeSummaryText(' 1. 第一条\n\n- 第二条\n• 第三条  ') === '第一条\n第二条\n第三条');
ok('S3b 不追加解释', P.sanitizeSummaryText('要点') === '要点');

section('S4 主进程接线与门控字段不回退');
const main = fs.readFileSync(path.join(ROOT, 'electron/main.ts'), 'utf8');
const diaryTs = fs.readFileSync(path.join(ROOT, 'electron/diary.ts'), 'utf8');
const start = main.indexOf('async function summarizeDiary(');
const end = main.indexOf('// ===== v3.0.24 留言回复', start);
const block = start >= 0 && end > start ? main.slice(start, end) : '';
ok('S4a 使用纯摘要 system 常量', /const system = DIARY_SUMMARY_SYSTEM_PROMPT;/.test(block));
ok('S4b 不再调用 buildSystemPrompt(role)', !/const system\s*=\s*\`?\$\{buildSystemPrompt\(role\)\}/.test(block));
ok('S4c 使用 buildDiarySummaryUserPrompt + sanitize',
  /const prompt = buildDiarySummaryUserPrompt\(d\);/.test(block) && /sanitizeSummaryText\(rawText\)/.test(block));
ok('S4d 旧元指令文案已移除', !/便于之后在对话中快速回答相关问题/.test(block));
ok('S4e 写游标改用 summarySourceStamp', /sourceUpdatedAt: summarySourceStamp\(d\)/.test(block));
for (const field of ['roleId', 'selfRoleId', 'visibleRoleIdsSnapshot', 'sourceUpdatedAt', 'revoked']) {
  ok(`S4f 门控字段 ${field} 未删`, new RegExp(`\\b${field}\\b`).test(diaryTs));
}

fs.rmSync(work, { recursive: true, force: true });
console.log('\n' + '='.repeat(70));
console.log(`${fail === 0 ? '✅' : '❌'}  ${pass} 通过 / ${fail} 失败`);
if (fail) { failures.forEach((f) => console.log('  ✗ ' + f)); process.exit(1); }
process.exit(0);
