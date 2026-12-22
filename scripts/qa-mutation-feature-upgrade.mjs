#!/usr/bin/env node
/**
 * qa-mutation-feature-upgrade.mjs — QA 独立源码变异自证（非 BREAK 环境变量）
 * ============================================================================
 * 对 3 处核心安全/语义判定直接改写源码，验证：
 *   - QA 独立验收脚本 qa-independent-feature-upgrade.mjs 必须判红
 *   - 对应工程师闸门 verify-*.mjs 必须判红
 * 每处变异在 finally 中逐字节还原，并以 SHA256 + git diff 双重确认还原干净。
 *
 * 用法：node scripts/qa-mutation-feature-upgrade.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const run = (args) => spawnSync('node', args, { cwd: ROOT, encoding: 'utf8', timeout: 120000 });

const MUTATIONS = [
  {
    id: 'M1 · chatTime 阈值边界（>= 改为 >）',
    file: 'src/utils/chatTime.ts',
    find: 'return Math.abs(cur - prev) >= threshold;',
    replace: 'return Math.abs(cur - prev) > threshold;',
    gates: ['scripts/qa-independent-feature-upgrade.mjs', 'scripts/verify-chat-time.mjs'],
    expectFailContains: ['T4/T5/T6', 'B3'],
  },
  {
    id: 'M2 · goutou scope 隔离（双重防线同时破坏：倒排 scope 前缀 + chunkById 作用域过滤）',
    file: 'electron/goutouKnowledge.ts',
    // 注：单独破坏第 1 道防线时 verify-goutou-knowledge 判红，但 QA 端到端断言仍绿，
    // 因为 chunkById 作用域过滤构成独立第 2 道防线；此处同时破坏两道以验证端到端隔离闸门。
    find: 'const hits = index[`${cleanScope}::${token}`] || [];',
    replace: 'const hits = index[`global::${token}`] || [];',
    extra: [
      {
        find: 'if (normalizeKnowledgeScope(doc.scope) !== cleanScope) continue;',
        replace: 'if (false) continue;',
      },
    ],
    gates: ['scripts/qa-independent-feature-upgrade.mjs', 'scripts/verify-goutou-knowledge.mjs'],
    expectFailContains: ['G-B11', 'scope'],
  },
  {
    id: 'M3 · plugin JS 权限判定（放行 jsEntry）',
    file: 'electron/pluginRuntime.ts',
    find: 'if ((plugin as any).jsEntry) {',
    replace: 'if (false && (plugin as any).jsEntry) {',
    gates: ['scripts/qa-independent-feature-upgrade.mjs', 'scripts/verify-plugin-runtime.mjs'],
    expectFailContains: ['P4a', 'js'],
  },
];

const before = new Map();
for (const m of MUTATIONS) before.set(m.file, { text: readFileSync(resolve(ROOT, m.file), 'utf8'), hash: sha(resolve(ROOT, m.file)) });

let allRed = true;
const evidence = [];
try {
  for (const m of MUTATIONS) {
    const abs = resolve(ROOT, m.file);
    const orig = before.get(m.file);
    let mutated = orig.text;
    for (const step of [{ find: m.find, replace: m.replace }, ...(m.extra || [])]) {
      const occurrences = mutated.split(step.find).length - 1;
      if (occurrences !== 1) throw new Error(`${m.id}: 目标片段出现 ${occurrences} 次，无法唯一定位：${step.find}`);
      mutated = mutated.replace(step.find, step.replace);
    }
    writeFileSync(abs, mutated, 'utf8');
    const gateResults = [];
    try {
      for (const g of m.gates) {
        const r = run([g]);
        const output = (r.stdout || '') + (r.stderr || '');
        const red = r.status !== 0;
        if (!red) allRed = false;
        const hit = m.expectFailContains.some(s => output.toLowerCase().includes(s.toLowerCase()));
        gateResults.push({ gate: g, exit: r.status, red, hit });
      }
    } finally {
      writeFileSync(abs, orig.text, 'utf8'); // 逐字节还原
    }
    const restored = sha(abs) === orig.hash;
    if (!restored) throw new Error(`${m.id}: 还原后 SHA256 不一致`);
    evidence.push({ id: m.id, file: m.file, gateResults, restored });
    console.log(`\n=== ${m.id} ===`);
    console.log(`  目标文件：${m.file}`);
    console.log(`  变异：${m.find}  ==>  ${m.replace}`);
    for (const g of gateResults) console.log(`  ${g.red ? '判红✔' : '未判红✘'} ${g.gate} exit=${g.exit} 命中预期失败断言=${g.hit}`);
    console.log(`  还原：SHA256 一致 ✔`);
  }
} finally {
  for (const [file, orig] of before) {
    const abs = resolve(ROOT, file);
    if (sha(abs) !== orig.hash) writeFileSync(abs, orig.text, 'utf8');
  }
}

const gitDiff = spawnSync('git', ['diff', '--name-only'], { cwd: ROOT, encoding: 'utf8' });
console.log('\n============================================================');
console.log(`变异自证总结果：${allRed ? '全部判红 PASS' : '存在未判红 FAIL'}`);
console.log(`还原后 git diff --name-only：${gitDiff.stdout.trim() || '(空，工作区干净)'}`);
console.log('============================================================');
process.exit(allRed && !gitDiff.stdout.trim() ? 0 : 1);
