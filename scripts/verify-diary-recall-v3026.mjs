#!/usr/bin/env node
/**
 * verify-diary-recall-v3026.mjs — v3.0.26 Bug 4「聊天按需回忆日记」行为门。
 *
 * 用 esbuild 执行**真实的** electron/diary.ts，构造日记 + 摘要 + 留言：
 *   R1 明确提及（标题 / 这篇 / 日记里说到 / 刚才那篇 / 日记写了什么）→ 命中
 *   R2 命中时 prompt 块含 AI 摘要 / 有界兜底摘要，但**绝不含 diary.content 全文**
 *   R3 不提及时块为空串（prompt 零字节增量）
 *   R4 跨身份册 / 未授权角色不泄漏
 *   R5 群聊口径不变（buildGroupMessages 仍走旧的 buildDiaryContextBlock）
 *
 * 可证伪：NY_QA_DIARY_BREAK=1 → 临时副本把触发正则改成永不命中 → R1/R2 必红。
 * 用法：node scripts/verify-diary-recall-v3026.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const ROOT = process.cwd();
const BREAK = process.env.NY_QA_DIARY_BREAK === '1';
const section = (t) => console.log('\n=== ' + t + ' ===');
let pass = 0, fail = 0;
const failures = [];
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; const line = `  FAIL  ${name}${extra ? ' — ' + extra : ''}`; failures.push(line); console.log(line); }
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ny-diary-recall-3026-'));
const diaryPath = path.join(ROOT, 'electron/diary.ts');
let diarySrc = fs.readFileSync(diaryPath, 'utf8');
if (BREAK) {
  console.log('⚠️  NY_QA_DIARY_BREAK 已启用：内存副本禁用提及识别（闸门应红，仓库文件不动）');
  diarySrc = diarySrc.replace(/const explicit = \/[^\n]+\/;/, 'const explicit = /(?!)ness/;');
}
const outfile = path.join(work, 'diary.mjs');
await build({
  stdin: {
    contents: `export * from ${JSON.stringify(diaryPath)};
export * from ${JSON.stringify(path.join(ROOT, 'electron/diaryTone.ts'))};
export * as secure from ${JSON.stringify(path.join(ROOT, 'electron/secureStore.ts'))};`,
    loader: 'ts', resolveDir: ROOT,
  },
  plugins: [{
    name: 'ny-diary-break-or-passthrough',
    setup(b) {
      b.onLoad({ filter: /[/\\]diary\.ts$/ }, () => ({ contents: diarySrc, loader: 'ts' }));
    },
  }],
  outfile, bundle: true, format: 'esm', platform: 'node', target: 'es2020', logLevel: 'silent',
});
const D = await import(pathToFileURL(outfile).href + '?v=' + Date.now());
D.secure.initSecureStore(path.join(work, 'nianyu-master.key'));
D.resetDiaryStore();
const store = D.getDiaryStore();
const dataDir = path.join(work, 'data');
fs.mkdirSync(dataDir, { recursive: true });
store.init(dataDir);

const BODY = '正文永不入 prompt：海边散步的秘密地点是灯塔后面，风很大。';
const d = store.createDiary({ selfRoleId: 'self1', date: '2026-12-10', title: '海边的日记', content: BODY });
// createDiary 刻意最保守（allowAi=false / 名单空），需显式打开可见范围再建摘要
d.allowAi = true;
d.visibleRoleIds = ['A'];
store.save();
store.addSummary({
  id: 's1', diaryId: d.id, roleId: 'A', selfRoleId: 'self1', visibleRoleIdsSnapshot: ['A'],
  text: 'AI摘要：去海边看灯塔', sourceUpdatedAt: d.updated_at, revoked: false,
  created_at: new Date().toISOString(),
});

section('R1 自然语言提及命中');
const mentions = ['海边的日记里写了什么', '这篇日记里说到什么', '刚才那篇日记', '日记里写了什么', '日记中提到的地方', '上次日记说了啥'];
for (const text of mentions) {
  ok(`R1 ${text}`, D.resolveMentionedDiary(text, store.diaries, 'self1')?.id === d.id);
}
section('R2 命中块含摘要、不含正文全文');
const block = D.buildDiaryRecallBlock('这篇日记里说到什么', 'A', 'self1');
ok('R2a 含 AI 摘要', block.includes('AI摘要：去海边看灯塔'), block);
ok('R2b 不含 diary.content 全文', !block.includes(BODY), block);
ok('R2c 块头标明摘要优先且正文不可见', /摘要优先，正文不可见/.test(block));

section('R2d 无 AI 产物时的有界摘要兜底');
const d2 = store.createDiary({ selfRoleId: 'self1', date: '2026-12-11', title: '雨天的日记', content: BODY });
d2.allowAi = true;
d2.visibleRoleIds = ['A'];
store.save();
const brief = D.buildDiaryRecallBlock('雨天的日记里写了什么', 'A', 'self1');
ok('R2e 兜底摘要存在且带 [摘要]', /\[摘要\]/.test(brief) && /雨天/.test(brief), brief);
ok('R2f 兜底摘要不是全文', !brief.includes(BODY), brief);
ok('R2g buildDiaryBrief 有界（≤80 字片段）', D.buildDiaryBrief(d2).length <= 100);

section('R3 不提及零注入');
for (const text of ['今天天气不错', '帮我写一首诗', '日记功能怎么用']) {
  ok(`R3 ${text}`, D.buildDiaryRecallBlock(text, 'A', 'self1') === '');
}

section('R4 身份册 / 角色门控');
ok('R4a 跨身份册不命中', D.resolveMentionedDiary('海边的日记', store.diaries, 'other') === null);
ok('R4b 跨身份册回忆块为空', D.buildDiaryRecallBlock('海边的日记里写了什么', 'A', 'other') === '');
ok('R4c 未授权角色看不到留言/回复产物',
  !D.buildDiaryRecallBlock('海边的日记里写了什么', 'B', 'self1').includes('AI摘要'));
ok('R4d 未授权角色看不到兜底摘要',
  !D.buildDiaryRecallBlock('雨天的日记里写了什么', 'B', 'self1').includes('灯塔'));

section('R5 群聊口径 / 主进程调用点');
const mainSrc = fs.readFileSync(path.join(ROOT, 'electron/main.ts'), 'utf8');
ok('R5a 单聊仅在明确提及时注入回忆块',
  /buildDiaryRecallBlock\(content, role\.id, selfRole\?\.id \|\| 'none'\)/.test(mainSrc) &&
  /if \(diaryRecall\) parts\.push\(diaryRecall\)/.test(mainSrc));
// v3.0.27 显式继承升级：主理人裁定群聊纳入按需回忆，原「群聊口径不变」断言升级为
// 「未提及零 token」核心断言保留 + 按成员 roleId 门控注入（详见 verify-diary-recall-v3027.mjs R5b）。
ok('R5b 群聊口径 v3.0.27 升级：按成员 roleId 门控注入；未提及仍零 token',
  /buildSystemPrompt\(\{ \.\.\.role, affinity: affinityTotal \}, freezeMemory, groupId, selfRole\?\.id \|\| 'none'\)/.test(mainSrc) &&
  /buildDiaryRecallBlock\(userText, role\.id, selfRole\?\.id \|\| 'none'\)/.test(mainSrc));
ok('R5c 回忆函数源码不直接读取 diary.content', !/diary\.content/.test(D.buildDiaryRecallBlock.toString()));

console.log('\n' + '='.repeat(70));
console.log(`${fail === 0 ? '✅' : '❌'}  ${pass} 通过 / ${fail} 失败`);
if (fail) { failures.forEach((f) => console.log('  ✗ ' + f)); process.exit(1); }
process.exit(0);
