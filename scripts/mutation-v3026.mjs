#!/usr/bin/env node
/**
 * mutation-v3026.mjs — v3.0.26 四组变异测试（可证伪 + 逐字节还原）。
 *
 * 每组：备份真实源文件 → 注入一处「把修复改坏」的变异 → 跑对应闸门（必须红）
 *       → 用备份逐字节还原 → sha256 必须与变异前一致（否则整轮判失败）。
 * 任一组「闸门没红」或「还原后哈希不一致」立即退出 1，不会把变异留在仓库里。
 *
 * 用法：node scripts/mutation-v3026.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

const ROOT = process.cwd();
const abs = (r) => path.join(ROOT, r);
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const run = (script) => {
  const r = spawnSync(process.execPath, [abs(script)], { cwd: ROOT, encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 });
  return { code: r.status ?? -1, out: `${r.stdout || ''}${r.stderr || ''}` };
};

const MUTATIONS = [
  {
    name: 'M1 深色对比度：搜索承载面回退浅色硬编码',
    file: 'src/theme/variables.css',
    gate: 'scripts/verify-contrast-dark-v3026.mjs',
    from: '--color-search-surface: color-mix(in srgb, var(--color-primary) 14%, var(--color-panel));',
    to: '--color-search-surface: #e8f3ff;',
  },
  {
    name: 'M2 全局单实例：去掉切换目标时的旧目标清理',
    file: 'src/utils/flash.ts',
    gate: 'scripts/verify-flash-single-v3026.mjs',
    from: "  clearFlash();\n  // ② 新目标自身也做一次完整清理",
    to: "  /* MUTATION: clearFlash() removed */\n  // ② 新目标自身也做一次完整清理",
  },
  {
    name: 'M3 身份昵称：称呼指令退回固定旧称呼',
    file: 'electron/main.ts',
    gate: 'scripts/verify-identity-nickname-v3026.mjs',
    from: '请以「${selfRole.name}」称呼用户；',
    to: '请以「旧主人」称呼用户；',
  },
  {
    name: 'M4 日记按需回忆：提及识别改为永不命中',
    file: 'electron/diary.ts',
    gate: 'scripts/verify-diary-recall-v3026.mjs',
    // v3.0.27 显式继承升级：触发正则新增「讲了 / 写了啥」，锚点同步更新（变异语义不变）。
    from: "const explicit = /(这|那|刚才|刚刚|之前|上次|昨天|前天|提到|说过|写过|写的那)\\s*(篇|本|条)?\\s*日记|日记\\s*(里|中|内|内容|正文|说的|写的|写了|提到|说到|记着|记载|讲了|写了啥)/;",
    to: 'const explicit = /(?!)never/;',
  },
  {
    name: 'M5 QA Round 1：dark 搜索时间退回通用 secondary',
    file: 'src/styles/index.css',
    gate: 'scripts/verify-contrast-dark-v3026.mjs',
    from: '.msg-search-meta {\n  display: flex;\n  justify-content: space-between;\n  font-size: 12px;\n  /* v3.0.26 QA Round 1：时间标签在 dark 主题原为 4.076:1，改用搜索面专用派生令牌 */\n  color: var(--color-search-secondary);\n}',
    to: '.msg-search-meta {\n  display: flex;\n  justify-content: space-between;\n  font-size: 12px;\n  color: var(--color-text-secondary, #888);\n}',
  },
  {
    name: 'M6 QA Round 1：aura 搜索计数退回通用 secondary',
    file: 'src/styles/index.css',
    gate: 'scripts/verify-contrast-dark-v3026.mjs',
    from: '.msg-search-count {\n  font-size: 12px;\n  /* v3.0.26 QA Round 1：aura 下通用 secondary 只有 4.322:1，改走搜索面专用派生令牌 */\n  color: var(--color-search-secondary);\n  white-space: nowrap;\n}',
    to: '.msg-search-count {\n  font-size: 12px;\n  color: var(--color-text-secondary, #888);\n  white-space: nowrap;\n}',
  },
  {
    name: 'M7 QA Round 1：候选选中行退回裸主色底 + primary-text',
    file: 'src/styles/index.css',
    gate: 'scripts/verify-contrast-dark-v3026.mjs',
    from: '  background: var(--color-search-active-bg);\n  color: var(--color-search-active-text);',
    to: '  background: var(--color-primary);\n  color: var(--color-primary-text);',
  },
  {
    name: 'M8 QA Round 2：候选选中行主色比例 30% → 42%（cyber 回退）',
    file: 'src/theme/variables.css',
    gate: 'scripts/verify-contrast-dark-v3026.mjs',
    from: '--color-search-active-bg: color-mix(in srgb, var(--color-primary) 30%, var(--color-panel));',
    to: '--color-search-active-bg: color-mix(in srgb, var(--color-primary) 42%, var(--color-panel));',
  },
  {
    name: 'M9 QA Round 2：删除 oklab 解析（假绿闸门复现）',
    file: 'scripts/verify-contrast-dark-v3026.mjs',
    gate: 'scripts/verify-contrast-dark-v3026.mjs',
    from: 'const PARSE_OKLAB = true;',
    to: 'const PARSE_OKLAB = false;',
  },
];

let pass = 0, fail = 0;
for (const m of MUTATIONS) {
  console.log('\n=== ' + m.name + ' ===');
  const p = abs(m.file);
  const original = fs.readFileSync(p);
  const before = sha(p);
  // 仓库文件在 Windows 上可能是 CRLF；匹配锚点统一按 LF 归一化，写回时恢复原 EOL。
  const eol = original.includes(Buffer.from('\r\n')) ? '\r\n' : '\n';
  const text = original.toString('utf8').replace(/\r\n/g, '\n');
  if (!text.includes(m.from)) {
    console.log('  FAIL  变异锚点未命中（闸门形同虚设）'); fail++; continue;
  }
  let restored = false;
  try {
    fs.writeFileSync(p, text.replace(m.from, m.to).split('\n').join(eol), 'utf8');
    const gated = run(m.gate);
    const killed = gated.code !== 0;
    if (killed) { pass++; console.log('  PASS  闸门被变异杀死（exit ' + gated.code + '）'); }
    else { fail++; console.log('  FAIL  闸门未检出变异（假绿）'); }
    const lines = gated.out.split(/\r?\n/).filter((l) => /FAIL|失败/.test(l)).slice(-3);
    if (lines.length) console.log('        ' + lines.join(' | '));
  } finally {
    fs.writeFileSync(p, original);
    restored = true;
  }
  const after = sha(p);
  if (!restored || before !== after) {
    fail++; console.log(`  FAIL  还原不是逐字节一致：${before} → ${after}`);
  } else {
    console.log('  PASS  源码逐字节还原（sha256 ' + after.slice(0, 12) + '）');
  }
}

console.log('\n' + '='.repeat(70));
console.log(`${fail === 0 ? '✅' : '❌'}  变异测试 ${pass}/${MUTATIONS.length} 组杀死；还原差异 ${fail} 处`);
process.exit(fail === 0 ? 0 : 1);
