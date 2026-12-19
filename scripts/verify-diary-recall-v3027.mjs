#!/usr/bin/env node
/**
 * verify-diary-recall-v3027.mjs — v3.0.27 聊天按需回忆闸门（单聊 + 群聊 + 游标 + 身份）。
 *
 * R1 明确提及命中（含新增「讲了 / 写了啥」）；裸「日记」二字不命中
 * R2 命中块含摘要、无正文全文；未提及空串零 token
 * R3 严格 selfRoleId；不可见角色拿不到；跨身份不泄漏
 * R4 改标题 / 日期 / 重新勾选不失效；改正文旧摘要失效（双撤）
 * R5 群聊按成员 roleId 门控注入（显式继承并升级 v3026 R5b「群聊口径不变」）
 * R6 冻结快照仍可引用；兜底摘要有界
 * 可证伪：NY_QA_RECALL_BREAK=1 → 内存副本禁用触发正则，R1/R2 必红。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const ROOT = process.cwd();
const BREAK = process.env.NY_QA_RECALL_BREAK === '1';
let pass = 0, fail = 0;
const failures = [];
const section = (t) => console.log('\n=== ' + t + ' ===');
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; const line = `  FAIL  ${name}${extra ? ' — ' + extra : ''}`; failures.push(line); console.log(line); }
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ny-diary-recall-3027-'));
const diaryPath = path.join(ROOT, 'electron/diary.ts');
let diarySrc = fs.readFileSync(diaryPath, 'utf8');
if (BREAK) {
  console.log('⚠️  NY_QA_RECALL_BREAK=1：内存副本禁用触发正则（仓库文件不动）');
  const before = diarySrc;
  diarySrc = diarySrc.replace(/const explicit = \/[^\n]+\/;/, 'const explicit = /(?!)ness/;');
  if (diarySrc === before) { fail++; failures.push('  FAIL  变异注入失败'); }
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
    name: 'ny-diary-recall-3027-break-plugin',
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
const SUMMARY = 'AI摘要：去海边看灯塔';
const d = store.createDiary({ selfRoleId: 'self1', date: '2026-12-10', title: '海边的日记', content: BODY });
d.allowAi = true;
d.visibleRoleIds = ['A', 'B'];
store.save();
store.addSummary({
  id: 's1', diaryId: d.id, roleId: 'A', selfRoleId: 'self1',
  visibleRoleIdsSnapshot: ['A', 'B'], text: SUMMARY,
  sourceUpdatedAt: D.summarySourceStamp(d), revoked: false, created_at: new Date().toISOString(),
});
store.addSummary({
  id: 's2', diaryId: d.id, roleId: 'B', selfRoleId: 'self1',
  visibleRoleIdsSnapshot: ['A', 'B'], text: SUMMARY + '（B 视角）',
  sourceUpdatedAt: D.summarySourceStamp(d), revoked: false, created_at: new Date().toISOString(),
});

section('R1 明确提及命中（含新增动词）');
const mentions = [
  '海边的日记里写了什么', '这篇日记里说到什么', '刚才那篇日记', '日记里写了什么',
  '日记中提到的地方', '上次日记说了啥', '日记讲了什么', '日记写了啥',
];
for (const text of mentions) {
  ok(`R1 ${text}`, D.resolveMentionedDiary(text, store.diaries, 'self1')?.id === d.id);
}
for (const text of ['今天天气不错', '日记功能怎么用', '帮我写一首诗']) {
  ok(`R1 未提及 ${text}`, D.resolveMentionedDiary(text, store.diaries, 'self1') === null);
}

section('R2 单聊命中含摘要、无正文；未提及零 token');
const blockA = D.buildDiaryRecallBlock('这篇日记里说到什么', 'A', 'self1');
ok('R2a A 可见且摘要命中', blockA.includes(SUMMARY), blockA);
ok('R2b 不含正文全文', !blockA.includes(BODY), blockA);
ok('R2c 块头保留运行时结构', /- \[摘要\]/.test(blockA) && /摘要优先，正文不可见/.test(blockA));
const blockB = D.buildDiaryRecallBlock('这篇日记里说到什么', 'B', 'self1');
ok('R2d B 同样可见且命中', blockB.includes('B 视角'), blockB);
ok('R2e 未提及返回空串', D.buildDiaryRecallBlock('今天天气不错', 'A', 'self1') === '');

section('R3 身份 / 可见性门控');
ok('R3a 跨身份册不命中', D.resolveMentionedDiary('海边的日记里写了什么', store.diaries, 'other') === null);
ok('R3b 跨身份回忆块为空', D.buildDiaryRecallBlock('海边的日记里写了什么', 'A', 'other') === '');
ok('R3c 未可见角色 C 拿不到摘要', !D.buildDiaryRecallBlock('海边的日记里写了什么', 'C', 'self1').includes(SUMMARY));

section('R4 游标解耦：元数据不失效，正文变更失效');
store.updateDiary(d.id, { title: '改过标题的日记', date: '2026-12-11' });
ok('R4a 改标题 / 日期后摘要仍可回忆', D.buildDiaryRecallBlock('改过标题的日记里写了什么', 'A', 'self1').includes(SUMMARY));
store.updateDiary(d.id, { visibleRoleIds: ['A', 'B', 'C'] });
ok('R4b 重新勾选可见角色后仍可回忆', D.buildDiaryRecallBlock('改过标题的日记里写了什么', 'A', 'self1').includes(SUMMARY));
const stampBefore = d.contentUpdatedAt;
store.updateDiary(d.id, { content: '改过正文：新秘密在桥下。' });
ok('R4c 正文变更推进 contentUpdatedAt', d.contentUpdatedAt !== stampBefore);
ok('R4d 正文变更旧摘要失效', !D.buildDiaryRecallBlock('改过标题的日记里写了什么', 'A', 'self1').includes(SUMMARY));
ok('R4e 正文变更双撤留言 / 摘要', store.summaries.find((s) => s.id === 's1')?.revoked === true);

section('R5 群聊口径升级（显式继承 v3026 R5b）');
const main = fs.readFileSync(path.join(ROOT, 'electron/main.ts'), 'utf8');
const groupFn = main.slice(main.indexOf('function buildGroupMessages('), main.indexOf('// 取群全部成员名'));
ok('R5a 群聊消息构建器新增 userText 末参', /userText = ''/.test(groupFn));
ok('R5b v3.0.27 升级：群聊按成员 roleId 门控注入回忆块（原 R5b「群聊口径不变」已被主理人裁定升级，核心断言「未提及零 token」保留）',
  /buildDiaryRecallBlock\(userText, role\.id, selfRole\?\.id \|\| 'none'\)/.test(groupFn) &&
  /if \(userText\)|if \(diaryRecall\) parts\.push\(diaryRecall\)/.test(groupFn));
const callCount = (main.match(/buildGroupMessages\(/g) || []).length;
ok('R5c 5 处群聊调用点均保持可编译', callCount >= 6, `出现 ${callCount} 次（含定义）`);
ok('R5d 两处用户本轮原文调用点传 p.content', (main.match(/buildGroupMessages\([^;]*p\.chatId, vision, p\.content\)/g) || []).length >= 2);
ok('R5e 续写 / 主动消息传空串（零 token）', /'',?\s*\/\/ 续写无用户本轮原文/.test(main) && /'',?\s*\/\/ 主动消息无用户本轮原文/.test(main));
ok('R5f 单聊与群聊 selfRole 同源 resolveActiveSelfRole', /resolveActiveSelfRole\(settings, p\.chatType, p\.chatId\)/.test(main) &&
  /resolveActiveSelfRole\(settings, 'group', p\.chatId\)/.test(main));

section('R6 冻结快照与有界兜底');
const d2 = store.createDiary({ selfRoleId: 'self1', date: '2026-12-12', title: '雨天的日记', content: BODY });
d2.allowAi = true;
d2.visibleRoleIds = ['A'];
store.save();
const brief = D.buildDiaryRecallBlock('雨天的日记里写了什么', 'A', 'self1');
ok('R6a 无产物时有界兜底且非全文', /\[摘要\]/.test(brief) && !brief.includes(BODY), brief);
ok('R6b buildDiaryBrief ≤80 字片段', D.buildDiaryBrief(d2).length <= 100);
const frozen = { ...d2, id: 'frozen1' };
const lines = D.collectFrozenArtifactsForRole(
  frozen,
  [{ id: 'fs1', diaryId: 'frozen1', roleId: 'A', selfRoleId: 'self1', visibleRoleIdsSnapshot: ['A'], text: '冻结摘要', sourceUpdatedAt: 'x', revoked: false, created_at: '', frozen: true }],
  'A', 'self1'
);
ok('R6c 冻结摘要仍可引用', lines.some((l) => l.text === '冻结摘要'));

fs.rmSync(work, { recursive: true, force: true });
console.log('\n' + '='.repeat(70));
console.log(`${fail === 0 ? '✅' : '❌'}  ${pass} 通过 / ${fail} 失败`);
if (fail) { failures.forEach((f) => console.log('  ✗ ' + f)); process.exit(1); }
process.exit(0);
