#!/usr/bin/env node
/**
 * verify-cursor-native-guard.mjs
 * ---------------------------------------------------------------------------
 * v3.0.23：「至少一个可见光标」硬不变量闸门（nativeCursorGuard.ts）
 *
 * 验证 P0-3 动态光标修复：
 *   1. hasAuthoritativeGate：GATE_CLASS 判断（悬浮球接管时本窗允许无光标）
 *   2. isDynamicGlyphVisible：字形可见性检测（存在、未隐藏、opacity 有效、img 未失败）
 *   3. restoreNativeIfNoGlyph：无门控且无字形时解除原生压制，返回是否修正
 *   4. applyCursorNeverBlankGuard：suppress=true 时不修正；suppress=false 时自愈
 *   5. clearAllNativeSuppression：无条件解除全部原生压制
 *
 * 运行：node scripts/verify-cursor-native-guard.mjs
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

let pass = 0;
let fail = 0;
const ok = (cond, msg) => {
  if (cond) { pass++; console.log('  PASS  ' + msg); }
  else { fail++; console.log('  FAIL  ' + msg); }
};
const section = (t) => console.log('\n=== ' + t + ' ===');

// 转译并执行 nativeCursorGuard.ts（依赖 types.ts 中的类常量）
function loadNativeCursorGuard() {
  const ts = require('typescript');
  const typesSource = read('src/cursor/types.ts');
  const guardSource = read('src/cursor/nativeCursorGuard.ts');

  // 先加载 types（纯常量导出，无 DOM 依赖）
  const typesJs = ts.transpileModule(typesSource, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    fileName: 'src/cursor/types.ts',
  }).outputText;
  const typesMod = { exports: {} };
  new Function('exports', 'require', 'module', '__filename', '__dirname', typesJs)(
    typesMod.exports, (id) => require(id), typesMod, 'src/cursor/types.ts', root
  );

  const g = globalThis;
  const saved = { document: g.document };

  // 最小 DOM 桩：只需要 body.classList 和 querySelector
  class FakeClassList {
    constructor() { this.set = new Set(); }
    add(...c) { c.forEach((x) => this.set.add(x)); }
    remove(...c) { c.forEach((x) => this.set.delete(x)); }
    contains(c) { return this.set.has(c); }
  }
  class FakeStyle {
    constructor() { this._p = {}; }
    setProperty(k, v) { this._p[k] = v; }
    getPropertyValue(k) { return this._p[k] ?? ''; }
  }
  class FakeElement {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.style = new FakeStyle();
      this.classList = new FakeClassList();
      this.children = [];
    }
    querySelector() { return null; }
    getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0 }; }
    appendChild(c) { this.children.push(c); return c; }
    setAttribute() {}
    getAttribute() { return null; }
  }

  const bodyEl = new FakeElement('body');
  g.document = {
    body: bodyEl,
    createElement: (tag) => new FakeElement(tag),
    querySelector: () => null,
    addEventListener: () => {}, removeEventListener: () => {},
    elementFromPoint: () => null,
  };

  try {
    const js = ts.transpileModule(guardSource, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
      fileName: 'src/cursor/nativeCursorGuard.ts',
    }).outputText;
    const mod = { exports: {} };
    new Function('exports', 'require', 'module', '__filename', '__dirname', js)(
      mod.exports,
      (id) => (id === './types' ? typesMod.exports : require(id)),
      mod, 'src/cursor/nativeCursorGuard.ts', root
    );
    return { api: mod.exports, types: typesMod.exports, cleanup: () => { g.document = saved.document; } };
  } catch (e) {
    return { api: null, types: typesMod.exports, error: e.message, cleanup: () => { g.document = saved.document; } };
  }
}

// ============================================================================
// Section 1: 源码文件存在
// ============================================================================
section('1. 源码文件存在');
ok(existsSync(join(root, 'src/cursor/nativeCursorGuard.ts')), 'nativeCursorGuard.ts 存在');
ok(existsSync(join(root, 'src/cursor/types.ts')), 'cursor/types.ts 存在');

// ============================================================================
// Section 2: 常量导出验证
// ============================================================================
section('2. 类常量导出');
const loadResult = loadNativeCursorGuard();
if (!loadResult.api) {
  ok(false, 'nativeCursorGuard.ts 加载失败：' + (loadResult.error || '未知错误'));
  console.log('\n' + '='.repeat(60));
  console.log(`❌  ${pass} 通过 / ${fail} 失败`);
  process.exit(1);
}
const { GATE_CLASS, HIDDEN_CLASS, NATIVE_HIDDEN_CLASS } = loadResult.types;
ok(GATE_CLASS === 'cursor-gate-off', `GATE_CLASS = '${GATE_CLASS}'`);
ok(HIDDEN_CLASS === 'cursor-hidden', `HIDDEN_CLASS = '${HIDDEN_CLASS}'`);
ok(NATIVE_HIDDEN_CLASS === 'cursor-native-hidden', `NATIVE_HIDDEN_CLASS = '${NATIVE_HIDDEN_CLASS}'`);

const { hasAuthoritativeGate, isDynamicGlyphVisible, restoreNativeIfNoGlyph, applyCursorNeverBlankGuard, clearAllNativeSuppression, GLYPH_MARKER_ATTR } = loadResult.api;
loadResult.cleanup();

// ============================================================================
// Section 3: 构造带可控 querySelector 的文档桩
// ============================================================================
section('3. DOM 桩构造');
function makeDoc(classes, querySelectorFn) {
  class Cl {
    constructor() { this.set = new Set(classes || []); }
    add(...c) { c.forEach((x) => this.set.add(x)); }
    remove(...c) { c.forEach((x) => this.set.delete(x)); }
    contains(c) { return this.set.has(c); }
  }
  class St {
    constructor() { this._p = {}; }
    setProperty(k, v) { this._p[k] = v; }
    getPropertyValue(k) { return this._p[k] ?? ''; }
  }
  class El {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.style = new St();
      this.classList = new Cl();
      this.children = [];
    }
    querySelector() { return querySelectorFn ? querySelectorFn() : null; }
    getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0 }; }
    appendChild(c) { this.children.push(c); return c; }
    setAttribute() {}
    getAttribute() { return null; }
  }
  const body = new El('body');
  return {
    body,
    querySelector: querySelectorFn || (() => null),
    document: {
      body,
      createElement: () => new El('div'),
      querySelector: querySelectorFn || (() => null),
      addEventListener: () => {}, removeEventListener: () => {},
      elementFromPoint: () => null,
    },
  };
}

// ============================================================================
// Section 4: hasAuthoritativeGate
// ============================================================================
section('4. hasAuthoritativeGate');

// 4.1 body 有 GATE_CLASS → true
let doc = makeDoc([GATE_CLASS]);
ok(hasAuthoritativeGate(doc) === true, 'body 包含 GATE_CLASS → hasAuthoritativeGate 返回 true');

// 4.2 body 无 GATE_CLASS → false
doc = makeDoc([]);
ok(hasAuthoritativeGate(doc) === false, 'body 不包含 GATE_CLASS → hasAuthoritativeGate 返回 false');

// ============================================================================
// Section 5: isDynamicGlyphVisible
// ============================================================================
section('5. isDynamicGlyphVisible');

// 5.1 document 无 querySelector → false
doc = makeDoc([], undefined);
// 手动移除 querySelector
const docNoQS = { body: doc.body, querySelector: undefined };
ok(isDynamicGlyphVisible(docNoQS) === false, 'document 无 querySelector → isDynamicGlyphVisible 返回 false');

// 5.2 没有字形宿主元素 → false
doc = makeDoc([]);
ok(isDynamicGlyphVisible(doc) === false, '无 [data-ny-cursor-glyph] 元素 → 返回 false');

// 5.3 有字形宿主且可见 → true
doc = makeDoc([], () => ({
  style: { visibility: 'visible', display: 'block', opacity: '1' },
  querySelector: () => null,
}));
ok(isDynamicGlyphVisible(doc) === true, '字形宿主可见（visibility/display/opacity 均正常） → 返回 true');

// 5.4 visibility: hidden → false
doc = makeDoc([], () => ({
  style: { visibility: 'hidden', display: 'block', opacity: '1' },
  querySelector: () => null,
}));
ok(isDynamicGlyphVisible(doc) === false, 'visibility=hidden → 返回 false');

// 5.5 display: none → false
doc = makeDoc([], () => ({
  style: { visibility: 'visible', display: 'none', opacity: '1' },
  querySelector: () => null,
}));
ok(isDynamicGlyphVisible(doc) === false, 'display=none → 返回 false');

// 5.6 opacity: 0 → false
doc = makeDoc([], () => ({
  style: { visibility: 'visible', display: 'block', opacity: '0' },
  querySelector: () => null,
}));
ok(isDynamicGlyphVisible(doc) === false, 'opacity=0 → 返回 false');

// 5.7 子元素 img display: none → false
doc = makeDoc([], () => ({
  style: { visibility: 'visible', display: 'block', opacity: '1' },
  querySelector: () => ({ style: { display: 'none' } }),
}));
ok(isDynamicGlyphVisible(doc) === false, '子元素 img display=none → 返回 false');

// ============================================================================
// Section 6: restoreNativeIfNoGlyph
// ============================================================================
section('6. restoreNativeIfNoGlyph');

// 6.1 有字形可见 → 不修正（返回 false）
doc = makeDoc([]);
doc.body.classList.add(HIDDEN_CLASS);
doc.body.classList.add(NATIVE_HIDDEN_CLASS);
const ghVisible = { style: { visibility: 'visible', display: 'block', opacity: '1' }, querySelector: () => null };
doc.querySelector = () => ghVisible;
doc.document.querySelector = () => ghVisible;
const r1 = restoreNativeIfNoGlyph(doc, true);
ok(r1 === false, 'glyphVisible=true → restoreNativeIfNoGlyph 返回 false（不修正，避免双光标）');
ok(doc.body.classList.contains(HIDDEN_CLASS), 'glyphVisible=true → HIDDEN_CLASS 保留');
ok(doc.body.classList.contains(NATIVE_HIDDEN_CLASS), 'glyphVisible=true → NATIVE_HIDDEN_CLASS 保留');

// 6.2 无字形 + 有门控 → 不修正（返回 false）
doc = makeDoc([GATE_CLASS]);
doc.body.classList.add(HIDDEN_CLASS);
doc.body.classList.add(NATIVE_HIDDEN_CLASS);
doc.querySelector = () => null;
doc.document.querySelector = () => null;
const r2 = restoreNativeIfNoGlyph(doc, false);
ok(r2 === false, '无字形 + 有门控 → 返回 false（由悬浮球出光标，本窗必须无光标）');

// 6.3 无字形 + 无门控 + 有压制 → 修正（返回 true，移除两类）
doc = makeDoc([]);
doc.body.classList.add(HIDDEN_CLASS);
doc.body.classList.add(NATIVE_HIDDEN_CLASS);
doc.querySelector = () => null;
doc.document.querySelector = () => null;
const r3 = restoreNativeIfNoGlyph(doc, false);
ok(r3 === true, '无字形 + 无门控 + 有压制 → 返回 true（已修正）');
ok(!doc.body.classList.contains(HIDDEN_CLASS), '修正后 HIDDEN_CLASS 被移除');
ok(!doc.body.classList.contains(NATIVE_HIDDEN_CLASS), '修正后 NATIVE_HIDDEN_CLASS 被移除');

// 6.4 无字形 + 无门控 + 无压制 → 返回 false（无需修正）
doc = makeDoc([]);
doc.querySelector = () => null;
doc.document.querySelector = () => null;
const r4 = restoreNativeIfNoGlyph(doc, false);
ok(r4 === false, '无字形 + 无门控 + 无压制 → 返回 false（无需修正）');

// ============================================================================
// Section 7: applyCursorNeverBlankGuard
// ============================================================================
section('7. applyCursorNeverBlankGuard');

// 7.1 suppress=true → 不修正（返回 false）
doc = makeDoc([]);
doc.body.classList.add(HIDDEN_CLASS);
doc.body.classList.add(NATIVE_HIDDEN_CLASS);
doc.querySelector = () => null;
doc.document.querySelector = () => null;
const r5 = applyCursorNeverBlankGuard(doc, true);
ok(r5 === false, 'suppress=true → 返回 false（压制态由悬浮球出光标，不自愈）');

// 7.2 suppress=false + 无字形 + 无门控 + 有压制 → 修正（返回 true）
doc = makeDoc([]);
doc.body.classList.add(HIDDEN_CLASS);
doc.body.classList.add(NATIVE_HIDDEN_CLASS);
doc.querySelector = () => null;
doc.document.querySelector = () => null;
const r6 = applyCursorNeverBlankGuard(doc, false);
ok(r6 === true, 'suppress=false + 无字形 + 无门控 + 有压制 → 返回 true（自愈修正）');

// 7.3 suppress=false + 有字形 → 不修正（返回 false）
doc = makeDoc([]);
doc.body.classList.add(HIDDEN_CLASS);
doc.querySelector = () => ({ style: { visibility: 'visible', display: 'block', opacity: '1' }, querySelector: () => null });
doc.document.querySelector = () => ({ style: { visibility: 'visible', display: 'block', opacity: '1' }, querySelector: () => null });
const r7 = applyCursorNeverBlankGuard(doc, false);
ok(r7 === false, 'suppress=false + 有字形 → 返回 false（原生必须继续隐藏）');

// ============================================================================
// Section 8: clearAllNativeSuppression
// ============================================================================
section('8. clearAllNativeSuppression');

// 8.1 无条件移除两类
doc = makeDoc([]);
doc.body.classList.add(HIDDEN_CLASS);
doc.body.classList.add(NATIVE_HIDDEN_CLASS);
doc.querySelector = () => null;
doc.document.querySelector = () => null;
clearAllNativeSuppression(doc);
ok(!doc.body.classList.contains(HIDDEN_CLASS), 'clearAllNativeSuppression 移除 HIDDEN_CLASS');
ok(!doc.body.classList.contains(NATIVE_HIDDEN_CLASS), 'clearAllNativeSuppression 移除 NATIVE_HIDDEN_CLASS');

// ============================================================================
// Section 9: GLYPH_MARKER_ATTR
// ============================================================================
section('9. GLYPH_MARKER_ATTR');
ok(GLYPH_MARKER_ATTR === 'data-ny-cursor-glyph', `GLYPH_MARKER_ATTR = '${GLYPH_MARKER_ATTR}'`);

// ============================================================================
// 汇总
// ============================================================================
console.log('\n' + '='.repeat(60));
console.log(`${fail === 0 ? '✅' : '❌'}  ${pass} 通过 / ${fail} 失败（共 ${pass + fail} 条断言）`);
console.log('='.repeat(60));
process.exit(fail === 0 ? 0 : 1);
