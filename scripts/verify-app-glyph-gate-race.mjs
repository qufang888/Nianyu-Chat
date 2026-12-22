#!/usr/bin/env node
/**
 * verify-app-glyph-gate-race.mjs — v3.0.34 导入备份重启首帧「字形+原生双光标」竞态闸门。
 *
 * 行为级验证（零 Electron / 零 React 依赖）：
 *   1. 用 typescript 真执行 src/cursor/nativeCursorGuard.ts（不修改其函数体）；
 *   2. 从 src/App.tsx 抠出真实的 syncNativeCursorHidden 函数体，注入 DOM 桩与 ref 真执行；
 *   3. 断言：字形可见→补 NATIVE_HIDDEN_CLASS；字形不可见且无 covered→不误加；
 *      covered / dragging→加上；以及「guard 先摘 → 字形挂载 → sync 补回」的竞态时序。
 *   4. 静态锁定 App.tsx 只在本地门控初始化点加判定 + guard 后补 sync（guard 模块零改动）。
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const ts = require('typescript');

let pass = 0;
let fail = 0;
const ok = (cond, msg, extra = '') => {
  if (cond) {
    pass++;
    console.log('  PASS  ' + msg);
  } else {
    fail++;
    console.log('  FAIL  ' + msg + (extra ? '  <<< ' + extra : ''));
  }
};
const section = (t) => console.log('\n=== ' + t + ' ===');

/** 转译并执行零依赖 TS 模块（relative require 可用桩替换） */
function loadTs(rel, stubs = {}) {
  const js = ts.transpileModule(read(rel), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    fileName: rel,
  }).outputText;
  const mod = { exports: {} };
  const req = (id) => (Object.prototype.hasOwnProperty.call(stubs, id) ? stubs[id] : require(id));
  // eslint-disable-next-line no-new-func
  new Function('exports', 'require', 'module', '__filename', '__dirname', js)(
    mod.exports, req, mod, rel, root
  );
  return mod.exports;
}

const T = loadTs('src/cursor/types.ts');
const G = loadTs('src/cursor/nativeCursorGuard.ts', { './types': T });
const app = read('src/App.tsx');

const syncStart = app.indexOf('function syncNativeCursorHidden(): void {');
const effectStart = app.indexOf('  useEffect(() => {', syncStart);
const tail = '}, [settings?.customCursor?.enabled]);';
const effectEnd = app.indexOf(tail, effectStart);
if (syncStart < 0 || effectStart < 0 || effectEnd < 0) {
  throw new Error('未能从 App.tsx 抠出 syncNativeCursorHidden / enabled effect');
}
const syncSrc = app.slice(syncStart, effectStart);
const effectSrc = app.slice(effectStart, effectEnd + tail.length);
const syncJs = ts.transpileModule(syncSrc, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  fileName: 'App.syncNativeCursorHidden.snippet.ts',
}).outputText;

/** 注入 ref / DOM / 守卫依赖，执行真实 syncNativeCursorHidden */
const syncFactory = new Function(
  'document', 'cursorEnabledRef', 'coveredRef', 'ballDraggingRef',
  'isDynamicGlyphVisible', 'NATIVE_HIDDEN_CLASS',
  syncJs + '\nreturn syncNativeCursorHidden;'
);
function makeDoc(glyph = 'visible') {
  const classes = new Set();
  let host = {
    style: { visibility: 'visible', display: 'block', opacity: '1' },
    querySelector: () => ({ style: { display: 'block' } }),
  };
  const setGlyph = (state) => {
    if (state === 'absent') {
      host = null;
      return;
    }
    host = {
      style: { visibility: state === 'hidden' ? 'hidden' : 'visible', display: 'block', opacity: '1' },
      querySelector: () => ({ style: { display: 'block' } }),
    };
  };
  setGlyph(glyph);
  return {
    body: {
      classList: {
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c),
        contains: (c) => classes.has(c),
      },
    },
    querySelector: () => host,
    classes,
    setGlyph,
  };
}
function sync(doc, enabled, covered, dragging) {
  syncFactory(
    doc,
    { current: enabled },
    { current: covered },
    { current: dragging },
    G.isDynamicGlyphVisible,
    T.NATIVE_HIDDEN_CLASS
  )();
}

section('1. 真实守卫模块仍遵守「至少一个可见光标」不变量');
for (const [name, doc] of [
  ['无字形', makeDoc('absent')],
  ['字形 visibility:hidden', makeDoc('hidden')],
]) {
  doc.body.classList.add(T.NATIVE_HIDDEN_CLASS);
  ok(G.applyCursorNeverBlankGuard(doc, false) === true,
    `${name} + 无门控 → guard 主动摘除陈旧压制`);
  ok(!doc.body.classList.contains(T.NATIVE_HIDDEN_CLASS), `${name} → 原生光标恢复`);
}
{
  const doc = makeDoc('visible');
  doc.body.classList.add(T.NATIVE_HIDDEN_CLASS);
  ok(G.applyCursorNeverBlankGuard(doc, false) === false &&
     doc.body.classList.contains(T.NATIVE_HIDDEN_CLASS),
  '字形可见 → guard 不摘压制（否则双光标）');
}

section('2. 真实 syncNativeCursorHidden：只加不减的加固');
{
  const doc = makeDoc('visible');
  sync(doc, true, false, false);
  ok(doc.body.classList.contains(T.NATIVE_HIDDEN_CLASS),
    '字形可见 + covered=false → 加上 NATIVE_HIDDEN_CLASS（修复目标）');
}
{
  const doc = makeDoc('hidden');
  doc.body.classList.add(T.NATIVE_HIDDEN_CLASS);
  sync(doc, true, false, false);
  ok(!doc.body.classList.contains(T.NATIVE_HIDDEN_CLASS),
    '字形不可见 + 无 covered → 不误加（由 guard 负责露出原生光标）');
}
{
  const doc = makeDoc('absent');
  sync(doc, true, false, false);
  ok(!doc.body.classList.contains(T.NATIVE_HIDDEN_CLASS),
    '字形宿主未挂载 → 不误加 NATIVE_HIDDEN_CLASS');
}
{
  const doc = makeDoc('hidden');
  sync(doc, true, true, false);
  ok(doc.body.classList.contains(T.NATIVE_HIDDEN_CLASS),
    'covered=true → 仍按原语义加上（门控由球窗出光标）');
}
{
  const doc = makeDoc('hidden');
  sync(doc, true, false, true);
  ok(doc.body.classList.contains(T.NATIVE_HIDDEN_CLASS),
    'dragging=true → 仍按原语义加上（拖拽期不闪双光标）');
}
{
  const doc = makeDoc('visible');
  sync(doc, false, false, false);
  ok(!doc.body.classList.contains(T.NATIVE_HIDDEN_CLASS),
    '动态光标关闭 → 两层压制解除，原生光标照常');
}

section('3. 重启首帧竞态时序：guard 先摘 → 字形挂载 → sync 补回');
{
  const doc = makeDoc('hidden');
  // 首帧：covered=false 且字形尚未可见
  sync(doc, true, false, false);
  G.applyCursorNeverBlankGuard(doc, false);
  sync(doc, true, false, false);
  ok(!doc.body.classList.contains(T.NATIVE_HIDDEN_CLASS),
    '首帧无字形 → guard 摘除两层压制，不会出现无光标');
  // 随后字形挂载变可见（引擎加 HIDDEN_CLASS，NATIVE_HIDDEN_CLASS 需补回）
  doc.setGlyph('visible');
  doc.body.classList.add(T.HIDDEN_CLASS);
  G.applyCursorNeverBlankGuard(doc, false);
  sync(doc, true, false, false);
  ok(doc.body.classList.contains(T.NATIVE_HIDDEN_CLASS),
    '字形变可见 → guard 之后 sync 补回原生压制（不再双光标）');
  ok(doc.body.classList.contains(T.HIDDEN_CLASS),
    '引擎 HIDDEN_CLASS 保持，字形仍是唯一可见光标');
}

section('4. 静态锁定：仅 App.tsx 本地门控点改动，guard 模块零改动');
ok(app.includes('isDynamicGlyphVisible,') && /from '\.\/cursor\/nativeCursorGuard'/.test(app),
  'App.tsx 从 nativeCursorGuard 导入 isDynamicGlyphVisible');
ok(syncSrc.includes('coveredRef.current || ballDraggingRef.current || isDynamicGlyphVisible(document)'),
  'syncNativeCursorHidden 把「本窗有可绘制字形」纳入压制条件');
{
  const iGuard = effectSrc.indexOf('applyCursorNeverBlankGuard(document,');
  const iSync = effectSrc.indexOf('syncNativeCursorHidden();', iGuard + 1);
  ok(iGuard > 0 && iSync > iGuard,
    'enabled effect 中 guard 在前、sync 在后（先摘陈旧压制再补回）');
}
ok(!/function applyCursorNeverBlankGuard[\s\S]{0,400}isDynamicGlyphVisible\(document\)/.test(
  read('src/cursor/nativeCursorGuard.ts')),
'guard 模块未被改写（单光标仲裁共享基础设施保持原样）');

console.log('\n' + '='.repeat(60));
console.log(`结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
