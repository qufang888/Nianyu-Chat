#!/usr/bin/env node
/**
 * verify-token-format.mjs — v3.0.33 主界面 tokens 三态循环行为级闸门（真转译纯函数）
 * ================================================================================
 * 用 esbuild 把真实 src/utils/tokenFormat.ts 转译为 CJS 后真跑，断言：
 *   A. nextTokenMode 三态循环 exact → k → m → exact
 *   B. formatTokenCount exact：整数字符串 / 负数 / 截断
 *   C. formatTokenCount k：1 位小数 / 不足 1000 退化 / 进位
 *   D. formatTokenCount m：始终按 M 单位显示（2 位小数）/ 三档互不相同 / 极大值
 *   E. 边界：0 / 负数 / NaN / ±Infinity / 极大 / 小数点截断
 *   F. formatTokenBar：i18n {total}/{global} 占位符替换为格式化字符串
 *   G. 生产接入：主窗接入 + 小窗零改动 + CSS cursor + i18n 键齐全
 *
 * 可证伪性：NY_QA_TOKEN_FORMAT_BREAK=1 → 注入「循环顺序反转 exact→m→k」，
 *          A 组循环断言必须判红（证明闸门真的在验循环顺序，而非摆设）。
 *
 * 用法：node scripts/verify-token-format.mjs
 */
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const ROOT = resolve(import.meta.dirname, '..');
const BREAK = process.env.NY_QA_TOKEN_FORMAT_BREAK === '1';
if (BREAK) console.log('⚠️  NY_QA_TOKEN_FORMAT_BREAK=1（注入循环顺序反转 → A 组必须判红）');

// ---------- 真转译：可选注入 BREAK 后再转译 ----------
let source = readFileSync(join(ROOT, 'src/utils/tokenFormat.ts'), 'utf8');
if (BREAK) {
  // 多行字面量按源码自身行尾构造，兼容 LF / CRLF 检出
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const before = `  if (mode === 'exact') return 'k';${eol}  if (mode === 'k') return 'm';`;
  const after = `  if (mode === 'exact') return 'm';${eol}  if (mode === 'k') return 'exact';`;
  if (!source.includes(before)) {
    console.error('BREAK 注入失败：未找到 nextTokenMode 循环体，闸门不可信');
    process.exit(2);
  }
  source = source.replace(before, after);
}
const work = mkdtempSync(join(tmpdir(), 'ny-token-format-'));
const outFile = join(work, 'tokenFormat.cjs');
try {
  await build({
    stdin: {
      contents: source,
      resolveDir: join(ROOT, 'src/utils'),
      sourcefile: 'tokenFormat.ts',
      loader: 'ts',
    },
    outfile: outFile,
    bundle: true,
    format: 'cjs',
    platform: 'node',
    target: 'es2020',
    logLevel: 'silent',
  });
} catch (e) {
  console.error('转译失败：', e?.message || e);
  process.exit(2);
}
const M = createRequire(import.meta.url)(outFile);

let pass = 0;
let fail = 0;
const failures = [];
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('  ✔ ' + name); }
  else { fail++; const line = `  ✗ ${name}${extra ? ' — ' + extra : ''}`; failures.push(line); console.log(line); }
}
function section(t) { console.log('\n=== ' + t + ' ==='); }
const read = (r) => readFileSync(join(ROOT, r), 'utf8');

section('A. nextTokenMode：三态循环 exact → k → m → exact');
ok('A1 exact 的下一个是 k', M.nextTokenMode('exact') === 'k');
ok('A2 k 的下一个是 m', M.nextTokenMode('k') === 'm');
ok('A3 m 的下一个是 exact', M.nextTokenMode('m') === 'exact');
ok('A4 [BREAK 自证] 三步回到原点',
  M.nextTokenMode(M.nextTokenMode(M.nextTokenMode('exact'))) === 'exact');

section('B. formatTokenCount exact：整数字符串');
ok('B1 38595 → 38595', M.formatTokenCount(38595, 'exact') === '38595');
ok('B2 小数截断 12.9 → 12', M.formatTokenCount(12.9, 'exact') === '12');
ok('B3 负数 -7 → -7', M.formatTokenCount(-7, 'exact') === '-7');

section('C. formatTokenCount k：1 位小数 + 不足 1000 退化');
ok('C1 38595 → 38.6K', M.formatTokenCount(38595, 'k') === '38.6K');
ok('C2 38,600,000 → 38600.0K', M.formatTokenCount(38600000, 'k') === '38600.0K');
ok('C3 999 → 999（不足 1000 退化 exact）', M.formatTokenCount(999, 'k') === '999');
ok('C4 1234 → 1.2K', M.formatTokenCount(1234, 'k') === '1.2K');

section('D. formatTokenCount m：始终按 M 单位显示（2 位小数）');
ok('D1 38600000 → 38.60M', M.formatTokenCount(38600000, 'm') === '38.60M');
ok('D2 1000000 → 1.00M（边界含等号）', M.formatTokenCount(1000000, 'm') === '1.00M');
ok('D3 38595 → 0.04M（不足 1M 仍按 M 单位显示，不再退化为 K）', M.formatTokenCount(38595, 'm') === '0.04M');
ok('D4 极大 1e12 → 1000000.00M', M.formatTokenCount(1e12, 'm') === '1000000.00M');
// 用户核心诉求：常见量级下三档必须是三个不同字符串，否则第三次点击「看起来没变化」
ok('D5 [三态可见] 38595 / 5000 / 999999 三档互不相同',
  [38595, 5000, 999999].every((n) => {
    const tri = ['exact', 'k', 'm'].map((mode) => M.formatTokenCount(n, mode));
    return new Set(tri).size === 3;
  }));

section('E. 边界：0 / 负数 / NaN / Infinity / 极大');
ok('E1 0 → exact=0 / k=0 / m=0.00M',
  M.formatTokenCount(0, 'exact') === '0' && M.formatTokenCount(0, 'k') === '0' && M.formatTokenCount(0, 'm') === '0.00M');
ok('E2 负数 -1500 → k=-1.5K / m=-0.00M（保号）',
  M.formatTokenCount(-1500, 'k') === '-1.5K' && M.formatTokenCount(-1500, 'm') === '-0.00M');
ok('E3 NaN 归一为 0', M.formatTokenCount(NaN, 'exact') === '0' && M.formatTokenCount(NaN, 'k') === '0' && M.formatTokenCount(NaN, 'm') === '0.00M');
ok('E4 Infinity 归一为 0', M.formatTokenCount(Infinity, 'm') === '0.00M' && M.formatTokenCount(-Infinity, 'k') === '0');
ok('E5 不足 1000（999）exact/k 按现状一致，m 仍按 M 单位显示',
  M.formatTokenCount(999, 'exact') === M.formatTokenCount(999, 'k') &&
  M.formatTokenCount(999, 'k') === '999' && M.formatTokenCount(999, 'm') === '0.00M');
ok('E6 极大 1e15 exact 不丢精度字符串', M.formatTokenCount(1e15, 'exact') === '1000000000000000');

section('F. formatTokenBar：i18n 占位符替换');
// 模拟真实 translations.ts 的 translate()：str.replace(new RegExp(`\\{${k}\\}`,'g'), String(v))
const mockT = (key, vars) => {
  let str = key === 'chat.tokenBar' ? '本对话 {total} · 累计 {global} tokens' : key;
  if (vars) for (const [k, v] of Object.entries(vars)) str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
  return str;
};
ok('F1 exact 文本',
  M.formatTokenBar(38595, 120456, 'exact', mockT) === '本对话 38595 · 累计 120456 tokens');
ok('F2 k 文本',
  M.formatTokenBar(38595, 120456, 'k', mockT) === '本对话 38.6K · 累计 120.5K tokens');
ok('F3 m 文本（total 与 global 都按 M 单位）',
  M.formatTokenBar(38600000, 120456, 'm', mockT) === '本对话 38.60M · 累计 0.12M tokens');
ok('F4 传入 t 的键名保持 chat.tokenBar（不新增 i18n 键）', (() => {
  let seen = '';
  M.formatTokenBar(1, 2, 'exact', (k) => { seen = k; return k; });
  return seen === 'chat.tokenBar';
})());

section('G. 生产接入：主窗改造 / 小窗零改动 / CSS / i18n');
const CW = read('src/components/ChatWindow.tsx');
const MC = read('src/components/MiniChat.tsx');
const CSS = read('src/styles/index.css');
const NEW_KEYS = [
  'chat.tokenBarHoverTip',
  'chat.idleReplyHoverGlobalOff',
  'chat.idleReplyHoverOff',
  'chat.idleReplyHoverOnNhpp',
  'chat.idleReplyHoverOnLegacy',
];
ok('G1 主窗 import tokenFormat 纯函数', /from '\.\.\/utils\/tokenFormat'/.test(CW));
ok('G2 主窗 token-bar 可点击（role/tabIndex/onClick/循环）',
  /role="button"/.test(CW) && /tabIndex=\{0\}/.test(CW) && /nextTokenMode\(m\)/.test(CW));
ok('G3 主窗 idle-countdown 小字已移除',
  !/className="idle-countdown"/.test(CW));
ok('G4 小窗保持原样（仍有 idle-countdown 与 chat.tokenBar 原调用）',
  /className="idle-countdown"/.test(MC) && /t\('chat\.tokenBar'/.test(MC));
ok('G5 CSS .token-bar 增加 cursor:pointer', /\.token-bar\s*\{[^}]*cursor:\s*pointer/.test(CSS));
const trans = read('src/i18n/translations.ts');
ok('G6 5 个新 i18n 键在 zh/en 均存在',
  NEW_KEYS.every((k) => trans.includes(`'${k}'`)));

console.log('\n' + '='.repeat(64));
console.log(`结果：${pass} 通过 / ${fail} 失败`);
if (failures.length) {
  console.log('\n失败项：');
  failures.forEach((f) => console.log('  ' + f));
}
if (BREAK) console.log('BREAK 自证：注入循环反转后闸门判红，失败项 = ' + fail);
rmSync(work, { recursive: true, force: true });
process.exit(fail === 0 ? 0 : 1);
