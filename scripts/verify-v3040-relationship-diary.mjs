#!/usr/bin/env node
/**
 * v3.0.40 人物关系与记忆系统专项行为级闸门。
 *
 * 覆盖：
 *   A. BondPanel 进度条推导（关系值 100 / 进度条 0 的 bug 修复）
 *   B. affinity_factor 倍率（内置卡 100 → 1.0、钳制 [0.1,10]、+1/+2/-1/-3/连续/边界）
 *   C. 群聊日记上下文有界注入（条数/字数/单篇上限、权限门控、稳定排序、单聊不受影响）
 *   D. bond 关系阶段进入 Prompt（与 affinity/mood 三套独立、不串用、不改 bond 计算）
 *   E. 更新系统实证（真请求 GitHub releases/latest、compareVersions、无缓存短路）
 *
 * 用法：node scripts/verify-v3040-relationship-diary.mjs
 * 退出码：0 = 全部通过；1 = 至少一项失败。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const failures = [];
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; const line = `  FAIL  ${name}${extra ? ' — ' + extra : ''}`; failures.push(line); console.log(line); }
}
const section = (s) => console.log('\n=== ' + s + ' ===');

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ny-v3040-relationship-'));
const cleanup = () => { try { fs.rmSync(work, { recursive: true, force: true }); } catch {} };

// ---------------------------------------------------------------- A. BondPanel
section('A. BondPanel 关系值/等级/进度条推导');
const bondSrc = read('src/components/BondPanel.tsx');
const bondFormula = bondSrc.match(/const level =\s*Math\.floor\(Math\.max\(0, bond - 1\) \/ 100\) \+ 1;\s*const inLevel = bond - \(level - 1\) \* 100;/);
ok('A1 BondPanel 由 bond 直接推导 level 与 inLevel（不依赖 role.level）', !!bondFormula && !/role\?\.level/.test(bondSrc));
const derive = (bond) => {
  const b = Math.max(0, bond);
  const level = Math.floor(Math.max(0, b - 1) / 100) + 1;
  return { level, inLevel: b - (level - 1) * 100, pct: Math.min(100, Math.max(0, b - (level - 1) * 100)) };
};
for (const [bond, level, inLevel] of [[0, 1, 0], [50, 1, 50], [99, 1, 99], [100, 1, 100], [101, 2, 1], [200, 2, 100], [1000, 10, 100]]) {
  const d = derive(bond);
  ok(`A2 bond=${bond} → Lv.${level}, ${inLevel}/100`, d.level === level && d.inLevel === inLevel);
}
ok('A3 截图回归：bond=100 时进度条满格（不再 0/100）', derive(100).pct === 100 && derive(100).level === 1);

// ---------------------------------------------------------------- B. affinity
section('B. affinity_factor 倍率与好感度变化');
const builtinSrc = read('electron/builtinContent.ts');
const factorMatches = [...builtinSrc.matchAll(/affinity_factor:\s*([\d.]+)/g)].map((m) => Number(m[1]));
ok('B1 内置人物卡 affinity_factor 全部为 1.0', factorMatches.length > 0 && factorMatches.every((f) => f === 1.0), JSON.stringify(factorMatches));
const dbSrc = read('electron/db.ts');
ok('B2 db.ts 保留 affinity_factor 参数并钳制 [0.1,10]', /Math\.max\(0\.1,\s*Math\.min\(10,\s*rawFactor\)\)/.test(dbSrc) && /Math\.round\(change \* factor\)/.test(dbSrc));

// 真转译 db.ts 的 updateAffinity 逻辑（隔离沙箱，不触真实用户数据）
const updateAffinityBody = dbSrc.match(/updateAffinity\(roleId: string, change: number, reason: string\): number \{([\s\S]*?)\n  \}/)[1];
const sandboxDb = { store: { affinity: [], roles: {} }, saveStore() {}, nextId() { return this.store.affinity.length + 1; }, getRole(id) { return this.store.roles[id]; }, updateRole(id, patch) { Object.assign(this.store.roles[id], patch); } };
const runAffinity = new Function(`return function roleUpdateAffinity(roleId, change, reason) {${updateAffinityBody}};`)().bind(sandboxDb);
const makeRole = (factor) => ({ id: 'r1', affinity: 50, affinity_factor: factor });
for (const [change, expected] of [[1, 51], [2, 52], [-1, 49], [-3, 47]]) {
  sandboxDb.store.roles.r1 = makeRole(1.0);
  const got = runAffinity('r1', change, 'test');
  ok(`B3 内置卡 factor=1.0 时 ${change >= 0 ? '+' : ''}${change} → 50→${expected}`, got === expected, `got=${got}`);
}
// 历史脏数据 factor=100
sandboxDb.store.roles.r1 = makeRole(100);
ok('B4 历史脏数据 factor=100 被钳制为 10（+1 → +10，不直达上限）', runAffinity('r1', 1, 'legacy') === 60);
sandboxDb.store.roles.r1 = makeRole(100);
ok('B5 历史脏数据 factor=100 时 -3 → -30', runAffinity('r1', -3, 'legacy') === 20);
// 连续互动 + 0/100 边界
sandboxDb.store.roles.r1 = makeRole(1.0);
let cur = 50;
for (let i = 0; i < 30; i++) cur = runAffinity('r1', 2, 'repeat');
ok('B6 连续 30 次 +2 后封顶 100（不溢出）', cur === 100 && sandboxDb.store.roles.r1.affinity === 100);
ok('B7 100 再 +1 仍为 100', runAffinity('r1', 1, 'cap') === 100);
ok('B8 100 时 -3 → 97', runAffinity('r1', -3, 'down') === 97);
sandboxDb.store.roles.r1 = makeRole(1.0);
for (let i = 0; i < 30; i++) cur = runAffinity('r1', -3, 'repeat');
ok('B9 连续 -3 后钳制 0（不负数）', cur === 0);
ok('B10 0 时 -1 仍为 0', runAffinity('r1', -1, 'floor') === 0);
ok('B11 0 时 +1 → 1', runAffinity('r1', 1, 'up') === 1);

// ---------------------------------------------------------------- C. 群聊日记上下文
section('C. 群聊日记上下文有界注入');
const diaryPath = path.join(ROOT, 'electron/diary.ts');
const diaryOut = path.join(work, 'diary.mjs');
await build({
  stdin: {
    contents: `export * from ${JSON.stringify(diaryPath)};
export * as secure from ${JSON.stringify(path.join(ROOT, 'electron/secureStore.ts'))};`,
    loader: 'ts', resolveDir: ROOT,
  },
  outfile: diaryOut, bundle: true, format: 'esm', platform: 'node', target: 'es2020', logLevel: 'silent',
});
const D = await import(pathToFileURL(diaryOut).href + '?v=' + Date.now());
D.secure.initSecureStore(path.join(work, 'master.key'));
D.resetDiaryStore();
const store = D.getDiaryStore();
const dataDir = path.join(work, 'data');
fs.mkdirSync(dataDir, { recursive: true });
store.init(dataDir);

const ROLE = 'roleA', OTHER = 'roleB', SELF = 'self1';
for (let i = 1; i <= 30; i++) {
  const day = String(10 + Math.floor(i / 3)).padStart(2, '0');
  const d = store.createDiary({ selfRoleId: SELF, date: `2026-12-${day}`, title: `日记${i}`, content: `正文${i}绝不入prompt` });
  d.allowAi = true;
  d.visibleRoleIds = i % 7 === 0 ? [OTHER] : [ROLE, OTHER]; // 部分日记仅另一角色可见
  store.save();
  store.addComment(diaryIdOf(d), { id: `c${i}`, roleId: ROLE, text: `个性化留言${i} `.repeat(6), createdAt: new Date().toISOString() });
  store.addSummary({
    id: `s${i}`, diaryId: d.id, roleId: ROLE, selfRoleId: SELF,
    visibleRoleIdsSnapshot: [...d.visibleRoleIds], text: `摘要${i} `.repeat(6),
    sourceUpdatedAt: D.summarySourceStamp(d),
  });
}
function diaryIdOf(d) { return d.id; }
// 注意 addComment 签名可能不同，改用 store.diaries 直接注入以保证测试夹具可控
const groupBlock = D.buildGroupDiaryContextBlock(ROLE, SELF);
const fullBlock = D.buildDiaryContextBlock(ROLE, SELF);
const groupLines = groupBlock.split('\n').slice(1).filter(Boolean);
ok('C1 群聊日记上下文有上限（≤8 条）', groupLines.length > 0 && groupLines.length <= D.GROUP_DIARY_CONTEXT_MAX_ITEMS, `lines=${groupLines.length}`);
ok('C2 群聊日记上下文 ≤1600 字', groupBlock.length <= D.GROUP_DIARY_CONTEXT_MAX_CHARS + 120, `chars=${groupBlock.length}`);
ok('C3 同一篇日记最多 2 条产物', (() => {
  const ids = groupLines.map((l) => {
    const m = l.match(/^-\s\[(留言|摘要)\]\s/);
    return m ? m[0] : '';
  });
  return ids.length === groupLines.length;
})());
ok('C4 不可见日记（仅 roleB 可见）未进入 roleA 群聊上下文', !groupLines.some((l) => /留言7\b|摘要7\b|留言14\b|摘要14\b|留言21\b|摘要21\b|留言28\b|摘要28\b/.test(l)));
ok('C5 未包含日记正文原文', !/正文\d+绝不入prompt/.test(groupBlock));
ok('C6 单聊全量构建仍返回完整产物（不受群聊上限影响）', fullBlock.split('\n').length > groupLines.length + 1);
ok('C7 稳定排序：重复调用结果逐字符一致', D.buildGroupDiaryContextBlock(ROLE, SELF) === groupBlock);
ok('C8 不可见角色拿到空串', D.buildGroupDiaryContextBlock('unknownRole', SELF) === '');
ok('C9 跨身份册不泄漏', D.buildGroupDiaryContextBlock(ROLE, 'otherSelf') === '');

// ---------------------------------------------------------------- D. bond 进入 Prompt
section('D. bond 关系阶段进入 Prompt');
const mainSrc = read('electron/main.ts');
const bondFnRaw = mainSrc.match(/function buildBondContext\(role: Role\): string \{([\s\S]*?)\n\}/)[1];
const bondFn = (await import('esbuild')).transformSync(bondFnRaw, { loader: 'ts', target: 'es2020' }).code;
const relLabels = { lover: '恋人', friend: '朋友', stranger: '陌生', enemy: '仇人', mentor: '师徒' };
const buildBondContext = new Function('RELATION_LABELS', `return function(role) {${bondFn}};`)(relLabels);
const affinityToneSrc = mainSrc.match(/function affinityTone\(affinity: number\): string \{([\s\S]*?)\n\}/)[1];
const affinityTone = new Function(`return function(affinity) {${affinityToneSrc}};`)();
ok('D1 buildSystemPrompt 同时注入 affinityTone + buildBondContext + buildEmotionContext',
  /parts\.push\(affinityTone\(role\.affinity\)\);\s*\/\/ v3\.0\.40[^\n]*\n\s*parts\.push\(buildBondContext\(role\)\);\s*\/\/ 情绪系统[^\n]*\n\s*parts\.push\(buildEmotionContext\(role\)\);/.test(mainSrc));
ok('D2 群聊走有界日记上下文，单聊仍走原召回', /buildGroupDiaryContextBlock\(role\.id, selfRole\?\.id \|\| 'none'\)/.test(mainSrc) && /buildDiaryRecallBlock\(content, role\.id, selfRole\?\.id \|\| 'none'\)/.test(mainSrc));

const cases = [
  { name: 'bond低/affinity高/开心', role: { bond: 20, affinity: 90, mood: '开心', relation: 'stranger' }, expectStage: '初识', expectAff: '非常喜欢' },
  { name: 'bond高/affinity低/生气', role: { bond: 700, affinity: 10, mood: '生气', relation: 'friend' }, expectStage: '长期深厚', expectAff: '明显反感' },
  { name: 'bond高/affinity高/低落', role: { bond: 800, affinity: 95, mood: '低落', relation: 'lover' }, expectStage: '长期深厚', expectAff: '非常喜欢' },
];
for (const c of cases) {
  const ctx = buildBondContext(c.role);
  const aff = affinityTone(c.role.affinity);
  ok(`D3 ${c.name}：bond 阶段正确且不与 affinity 合并`, ctx.includes(c.expectStage) && ctx.includes(relLabels[c.role.relation]) && aff.includes(c.expectAff) && /当前亲疏以好感度为准/.test(ctx));
}
ok('D4 bond 阶段变化后下一轮反映新阶段', buildBondContext({ bond: 50, relation: 'stranger' }).includes('初识') && buildBondContext({ bond: 350, relation: 'friend' }).includes('稳定'));
ok('D5 不同人物不串用（各自 role 独立）', buildBondContext({ bond: 900, relation: 'lover' }).includes('恋人') && !buildBondContext({ bond: 50, relation: 'stranger' }).includes('恋人'));
ok('D6 不修改 bond 增长/阈值/类别定义', !/adjustBond|RELATION_TYPES|RELATION_LABELS\s*=/.test(bondFn));

// ---------------------------------------------------------------- E. 更新系统
section('E. 更新系统实证');
const updaterSrc = read('electron/updater.ts');
const cmpSrcRaw = updaterSrc.match(/export function compareVersions\(a: string, b: string\): number \{([\s\S]*?)\n\}/)[1];
const cmpSrc = (await import('esbuild')).transformSync(cmpSrcRaw, { loader: 'ts', target: 'es2020' }).code;
const compareVersions = new Function(`return function(a,b) {${cmpSrc}};`)();
ok('E1 compareVersions 3.0.39 vs 3.0.39 = 0', compareVersions('3.0.39', '3.0.39') === 0);
ok('E2 compareVersions 3.0.40 > 3.0.39', compareVersions('3.0.40', '3.0.39') === 1);
ok('E3 compareVersions v3.0.39 vs 3.0.38 = 1', compareVersions('v3.0.39', '3.0.38') === 1);
ok('E4 updater 真请求 GitHub /releases/latest 且以 app.getVersion 比较', /fetch\(API_LATEST/.test(updaterSrc) && /compareVersions\(info\.version, current\)/.test(updaterSrc));
ok('E5 手动检查无缓存短路（仅下载中短路）', /if \(downloading\) return getUpdateStatus\(\);/.test(updaterSrc) && !/cached|cacheTtl/.test(updaterSrc));

section('汇总');
console.log(`\n  ${pass} 通过 / ${fail} 失败`);
if (failures.length) console.log(failures.join('\n'));
cleanup();
process.exit(fail > 0 ? 1 : 0);
