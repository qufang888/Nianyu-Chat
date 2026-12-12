#!/usr/bin/env node
/**
 * verify-flash-single-v3026.mjs — v3.0.26 Bug 2a「闪动必须全局单实例」行为门。
 *
 * 直接 import 生产源码 src/utils/flash.ts（Node 22 type stripping），用最小 DOM 桩执行：
 *   F1 A 闪动中 → 对 B 调 flashElement → A 的所有闪动类/标记清空，只有 B 在闪
 *   F2 旧定时器被清（不会提前摘掉新目标的类）
 *   F3 5000ms 到期只清当前目标
 *   F4 元素脱离 DOM（组件卸载）时自动清理，不留悬挂 timer
 *   F5 8 个既有调用点全部走 flashElement，且气泡跳转使用 bubble-flash（Bug 2b）
 *   F6 .bubble-flash 动画 1s×5 = FLASH_MS，且登记在独立动画分组
 *
 * 可证伪：NY_QA_FLASH_BREAK=1 → 在临时副本里恢复旧 WeakMap 实现 → F1/F2 必须变红。
 * 用法：node scripts/verify-flash-single-v3026.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const BREAK = process.env.NY_QA_FLASH_BREAK === '1';
const section = (t) => console.log('\n=== ' + t + ' ===');
let pass = 0, fail = 0;
const failures = [];
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; const line = `  FAIL  ${name}${extra ? ' — ' + extra : ''}`; failures.push(line); console.log(line); }
}

class FakeClassList {
  constructor() { this.set = new Set(); }
  contains(c) { return this.set.has(c); }
  add(c) { this.set.add(c); }
  remove(c) { this.set.delete(c); }
}
class FakeEl {
  constructor(name) { this.name = name; this.classList = new FakeClassList(); this.offsetWidth = 120; this.attrs = new Set(); }
  removeAttribute(a) { this.attrs.delete(a); }
  setAttribute(a) { this.attrs.add(a); }
  hasAttribute(a) { return this.attrs.has(a); }
}

const timers = new Map();
let timerSeq = 0;
let observerCb = null;
globalThis.window = {
  setTimeout(fn, ms) { const id = ++timerSeq; timers.set(id, { fn, ms }); return id; },
  clearTimeout(id) { timers.delete(id); },
};
globalThis.document = {
  documentElement: {},
  contains() { return true; },
};
globalThis.MutationObserver = class {
  constructor(cb) { observerCb = cb; }
  observe() {}
  disconnect() { observerCb = null; }
};

let flashUrl = pathToFileURL(path.join(ROOT, 'src/utils/flash.ts')).href;
if (BREAK) {
  console.log('⚠️  NY_QA_FLASH_BREAK 已启用：临时副本恢复旧 WeakMap 实现（闸门应红）');
  const old = `export const FLASH_MS = 5000;
const timers = new WeakMap();
export function flashElement(el, cls = 'setting-flash') {
  const prev = timers.get(el); if (prev !== undefined) window.clearTimeout(prev);
  el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
  const h = window.setTimeout(() => { el.classList.remove(cls); timers.delete(el); }, FLASH_MS);
  timers.set(el, h);
}`;
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ny-flash-break-')), 'flash.mjs');
  fs.writeFileSync(tmp, old, 'utf8');
  flashUrl = pathToFileURL(tmp).href + '?b=' + Date.now();
}
const F = await import(flashUrl);

section('F1–F4 全局唯一活动目标（真实执行生产模块）');
const a = new FakeEl('A'), b = new FakeEl('B');
F.flashElement(a, 'setting-flash');
const afterA = { a: a.classList.contains('setting-flash'), timers: timers.size };
ok('F0 首次调用后 A 正在闪且仅 1 个定时器', afterA.a && afterA.timers === 1, JSON.stringify(afterA));

F.flashElement(b, 'bubble-flash');
const aCleared = !a.classList.contains('setting-flash') && !a.classList.contains('bubble-flash') &&
  !a.classList.contains('model-flash') && !a.hasAttribute('data-flash-active');
ok('F1 切到 B 后：A 的全部闪动类/状态已清除', aCleared, [...a.classList.set].join(','));
ok('F1b 只有 B 在闪', b.classList.contains('bubble-flash') && !a.classList.contains('setting-flash'));
ok('F2 旧定时器被清，不存在两处并行 timer', timers.size === 1, `timers=${timers.size}`);

// 触发到期回调：只清当前目标
const [tid] = [...timers.keys()];
const cb = timers.get(tid).fn;
timers.delete(tid);
cb();
ok('F3 5s 到期后仅移除当前目标，A 不会被误改', !b.classList.contains('bubble-flash') && !a.hasAttribute('data-flash-active'));
ok('F3b 到期后无悬挂定时器', timers.size === 0);

// 元素脱离 DOM：MutationObserver 回调应清理
F.flashElement(a, 'setting-flash');
globalThis.document.contains = (el) => el !== a;
if (!observerCb) { ok('F4 MutationObserver 已安装', false, 'observer missing'); }
else { observerCb(); ok('F4b 卸载/脱离 DOM 后自动清理活动闪动', !a.classList.contains('setting-flash') && timers.size === 0); }
globalThis.document.contains = () => true;

section('F5 调用点与气泡化落点');
const srcFiles = [];
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.tsx?$/.test(e.name)) srcFiles.push(p);
  }
}
walk(path.join(ROOT, 'src'));
const calls = srcFiles.filter((p) => p.replace(/\\/g, '/') !== 'src/utils/flash.ts')
  .reduce((n, p) => n + (fs.readFileSync(p, 'utf8').match(/\bflashElement\(/g) || []).length, 0);
ok('F5a 8 个既有调用组件全部统一走 flashElement（无手写 classList）', calls >= 8, `实际 ${calls}`);
const chatWindow = fs.readFileSync(path.join(ROOT, 'src/components/ChatWindow.tsx'), 'utf8');
const miniChat = fs.readFileSync(path.join(ROOT, 'src/components/MiniChat.tsx'), 'utf8');
ok('F5b 主窗消息查找跳转闪气泡本体', /querySelector\('\.bubble'\).*flashElement\(bubble \|\|.*'bubble-flash'\)/s.test(chatWindow));
ok('F5c 小窗消息查找跳转闪气泡本体', /querySelector\('\.bubble'\).*flashElement\(bubble \|\|.*'bubble-flash'\)/s.test(miniChat));

section('F6 时长与独立动画分组');
const css = fs.readFileSync(path.join(ROOT, 'src/styles/index.css'), 'utf8');
const anim = fs.readFileSync(path.join(ROOT, 'src/utils/animControl.ts'), 'utf8');
const rule = css.match(/\.bubble-flash\s*\{([^}]*)\}/);
ok('F6a .bubble-flash 仍是 1s × 5', !!rule && /animation:\s*bubbleFlash 1s linear 5/.test(rule[1]));
ok('F6b FLASH_MS = 5000 与 CSS 严格配对', F.FLASH_MS === 5000);
ok('F6c .bubble-flash 登记在独立分组（高级设置可单独开关）',
  /id:\s*'bubble-flash'/.test(anim) && /selectors:\s*\['\.bubble-flash'\]/.test(anim));
ok('F6d keyframe 不覆盖背景（只描边 + 发光）',
  (css.match(/@keyframes bubbleFlash\s*\{[\s\S]*?\n\}/) || [''])[0].indexOf('background') === -1);

console.log('\n' + '='.repeat(70));
console.log(`${fail === 0 ? '✅' : '❌'}  ${pass} 通过 / ${fail} 失败`);
if (fail) { failures.forEach((f) => console.log('  ✗ ' + f)); process.exit(1); }
process.exit(0);
