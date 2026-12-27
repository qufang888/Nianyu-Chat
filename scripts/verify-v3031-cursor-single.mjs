#!/usr/bin/env node
/**
 * T13 行为级闸门：动态光标单光标不变量。
 *
 * 真转译执行 src/cursor/cursorEngine.ts 与 nativeCursorGuard.ts，使用 DOM 桩驱动
 * 焦点淡入、covered 切换、快速移动、球窗 owned level、设置开关乱序、拖拽收尾，
 * 断言任何采样点「双光标窗口数」= 0。
 *
 * 用法：node scripts/verify-v3031-cursor-single.mjs
 * 退出码：0 = 全绿；1 = 至少一项失败。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);

const ROOT = process.cwd();
const S = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let passed = 0;
let failed = 0;
function ok(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  PASS  ${name}`); }
  else { failed++; console.log(`  FAIL  ${name}${extra ? `  <<< ${extra}` : ''}`); }
}
function section(t) { console.log(`\n=== ${t} ===`); }

/** 最小 classList 桩。 */
function makeClassList(initial = []) {
  const set = new Set(initial);
  return {
    add(...names) { for (const n of names) set.add(n); },
    remove(...names) { for (const n of names) set.delete(n); },
    contains(name) { return set.has(name); },
    toggle(name, force) {
      const on = force === undefined ? !set.has(name) : !!force;
      if (on) set.add(name); else set.delete(name);
      return on;
    },
    get size() { return set.size; },
  };
}

/** 最小元素桩：只实现被测代码实际触碰的属性。 */
function makeElement(tag = 'div') {
  const el = {
    tagName: tag.toUpperCase(),
    style: {
      visibility: 'hidden', opacity: '0', display: 'block', transform: '',
      setProperty() {}, removeProperty() {},
    },
    classList: makeClassList(),
    dataset: {},
    children: [],
    appendChild(child) { this.children.push(child); return child; },
    querySelector(sel) {
      if (sel === 'img') return this.children.find((c) => c.tagName === 'IMG') || null;
      return null;
    },
    addEventListener() {}, removeEventListener() {},
    hasAttribute() { return false; },
    getAttribute() { return null; },
    closest() { return null; },
  };
  return el;
}

const bodyClasses = makeClassList();
const glyph = makeElement('div');
const glyphImg = makeElement('img');
glyph.appendChild(glyphImg);
const body = {
  classList: bodyClasses,
  style: { setProperty() {}, removeProperty() {} },
  appendChild() {},
  querySelector(sel) { return sel.includes('data-ny-cursor-glyph') ? glyph : null; },
};
const documentStub = {
  body,
  documentElement: { classList: makeClassList(), style: { setProperty() {} } },
  hidden: false,
  createElement(tag) { return makeElement(tag); },
  addEventListener() {}, removeEventListener() {},
  querySelector(sel) { return sel.includes('data-ny-cursor-glyph') ? glyph : null; },
  dispatchEvent() {},
  elementFromPoint() { return null; },
};
const windowStub = {
  innerWidth: 1920,
  innerHeight: 1080,
  devicePixelRatio: 1,
  addEventListener() {}, removeEventListener() {},
  matchMedia() { return { addEventListener() {}, removeEventListener() {} }; },
  setInterval, clearInterval, setTimeout, clearTimeout,
};
globalThis.document = documentStub;
globalThis.window = windowStub;
globalThis.getComputedStyle = () => ({ cursor: 'default' });
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};
globalThis.ResizeObserver = class { observe() {} disconnect() {} };

const outfile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ny-t13-')), 'cursor.mjs');
await build({
  stdin: {
    contents:
      `export * as E from ${JSON.stringify(path.join(ROOT, 'src/cursor/cursorEngine.ts'))};\n` +
      `export * as G from ${JSON.stringify(path.join(ROOT, 'src/cursor/nativeCursorGuard.ts'))};\n` +
      `export * as T from ${JSON.stringify(path.join(ROOT, 'src/cursor/types.ts'))};`,
    loader: 'ts', resolveDir: ROOT,
  },
  outfile, bundle: true, format: 'esm', platform: 'node', target: 'es2020', logLevel: 'silent',
});
const B = await import(pathToFileURL(outfile).href + '?v=' + Date.now());
const { E, G, T } = B;

/** 当前 DOM 快照。 */
function snap() {
  return {
    gate: bodyClasses.contains(T.GATE_CLASS),
    nativeHidden: bodyClasses.contains(T.NATIVE_HIDDEN_CLASS),
    hidden: bodyClasses.contains(T.HIDDEN_CLASS),
    glyphVisible: G.isDynamicGlyphVisible(documentStub),
  };
}

/** 同一窗口是否原生与动态字形同时可见（双光标窗口）。 */
function isDoubleCursor(s = snap()) {
  return s.glyphVisible && !s.hidden && !s.nativeHidden && !s.gate;
}

function freshEngine() {
  bodyClasses.remove(T.GATE_CLASS, T.NATIVE_HIDDEN_CLASS, T.HIDDEN_CLASS);
  glyph.style.visibility = 'hidden';
  glyph.style.opacity = '0';
  const engine = new E.CursorEngine({
    config: { enabled: true, animEnabled: true, animSpeed: 1 },
    builtinImageUrl: '',
  });
  engine.elements = { glyphHost: glyph, fxCanvas: null };
  engine.glyphEl = glyph;
  engine.running = true; // 跳过 rAF 启动，仅验证状态机
  engine.hidden = true;
  engine.pointerX = 600;
  engine.pointerY = 300;
  engine.opacity = 1;
  engine.fadeState = 'none';
  engine.edgeNative = false;
  engine.imgFailed = false;
  return engine;
}

console.log('T13 cursor single-pointer verification');

section('A. 焦点淡入：守卫不得在淡入期摘类');
{
  const engine = freshEngine();
  bodyClasses.add(T.HIDDEN_CLASS);
  bodyClasses.add(T.NATIVE_HIDDEN_CLASS);
  engine['ensureVisible'](false); // 淡入：hidden=false, opacity=0, fadeState='in'
  ok('淡入被判为有字形', engine['hasRenderableGlyph']() === true);
  engine['enforceNativeCursorFallback']();
  let s = snap();
  ok('淡入期守卫不摘 HIDDEN_CLASS', s.hidden === true, JSON.stringify(s));
  ok('淡入期守卫不摘 NATIVE_HIDDEN_CLASS', s.nativeHidden === true, JSON.stringify(s));
  // 淡入完成
  engine.fadeState = 'none';
  engine.opacity = 1;
  engine['refreshGlyphVisibility']();
  engine['onMouseMove']({ clientX: 700, clientY: 320 });
  s = snap();
  ok('淡入后字形可见', s.glyphVisible === true, JSON.stringify(s));
  ok('淡入后双光标窗口数=0', isDoubleCursor(s) === false, JSON.stringify(s));
  ok('mousemove 幂等补回 HIDDEN_CLASS', s.hidden === true, JSON.stringify(s));
}

section('B. covered 切换 + 快速移动 5000px/s');
{
  const engine = freshEngine();
  // covered=true：权威门控 + 强制隐藏
  bodyClasses.add(T.GATE_CLASS);
  bodyClasses.add(T.NATIVE_HIDDEN_CLASS);
  engine['hideCursorImmediate']();
  ok('covered=true 时字形隐藏', snap().glyphVisible === false);
  // covered=false：门控解除，守卫自愈
  bodyClasses.remove(T.GATE_CLASS);
  G.applyCursorNeverBlankGuard(documentStub, false);
  let doubles = 0;
  for (let i = 0; i < 100; i++) {
    engine['onMouseMove']({ clientX: 100 + i * 50, clientY: 200 + i * 10 });
    if (isDoubleCursor()) doubles++;
  }
  ok('快速移动 100 帧双光标窗口数=0', doubles === 0, `doubles=${doubles}`);
  ok('快速移动后字形坐标跟手', engine.pointerX === 5050 && engine.pointerY === 1190,
    `${engine.pointerX},${engine.pointerY}`);
  ok('字形 transform 无 lerp/缓动', /translate3d\(/.test(glyph.style.transform), glyph.style.transform);
}

section('C. 球窗 owned false→true level 恢复');
{
  const engine = freshEngine();
  let s = G.applyBallCursorLevel(documentStub, { enabled: true, owned: false, dragging: false });
  ok('owned=false 门控开启', s.gate === true && s.nativeHidden === false, JSON.stringify(s));
  engine['hideCursorImmediate']();
  s = G.applyBallCursorLevel(documentStub, { enabled: true, owned: true, dragging: false });
  ok('owned=true 门控解除', s.gate === false, JSON.stringify(s));
  ok('owned=true 原生压制恢复', s.nativeHidden === true, JSON.stringify(s));
  s = G.applyBallCursorLevel(documentStub, { enabled: true, owned: true, dragging: false });
  ok('重复 true level 幂等', s.gate === false && s.nativeHidden === true, JSON.stringify(s));
  engine['onMouseMove']({ clientX: 34, clientY: 34 });
  ok('球窗 owned 后双光标窗口数=0', isDoubleCursor() === false, JSON.stringify(snap()));
}

section('D. 设置开关 off→on 乱序回包');
{
  const engine = freshEngine();
  engine.updateConfig({ enabled: false }); // 引擎随总开关卸载语义：hidden=true
  const off = G.applyBallCursorLevel(documentStub, { enabled: false, owned: true, dragging: false });
  G.clearAllNativeSuppression(documentStub);
  ok('关闭后无任何压制', off.gate === false && off.nativeHidden === false && !snap().hidden,
    JSON.stringify(snap()));
  // 异步旧回包在穿透态到达：不得错误补压制
  const stale = G.applyBallCursorLevel(documentStub, { enabled: false, owned: false, dragging: false });
  ok('乱序关闭回包不补压制', stale.nativeHidden === false && stale.gate === false, JSON.stringify(stale));
  engine.updateConfig({ enabled: true });
  const on = G.applyBallCursorLevel(documentStub, { enabled: true, owned: true, dragging: false });
  ok('重新开启后压制成对建立', on.nativeHidden === true && snap().hidden === true, JSON.stringify(snap()));
  ok('开关切换后双光标窗口数=0', isDoubleCursor() === false, JSON.stringify(snap()));
}

section('E. 桌宠 / 球拖拽 start→end 状态一致');
{
  const engine = freshEngine();
  const start = G.applyBallCursorLevel(documentStub, { enabled: true, owned: true, dragging: true });
  engine['onMouseMove']({ clientX: 40, clientY: 40 });
  ok('拖拽开始字形可见且压制在', start.gate === false && start.nativeHidden === true && snap().glyphVisible,
    JSON.stringify(snap()));
  const end = G.applyBallCursorLevel(documentStub, { enabled: true, owned: false, dragging: false });
  engine['hideCursorImmediate']();
  ok('拖拽结束门控与压制成对收紧', end.gate === true && end.nativeHidden === false, JSON.stringify(end));
  ok('拖拽结束后双光标窗口数=0', isDoubleCursor() === false, JSON.stringify(snap()));
}

section('F. 源码红线');
{
  const engineSrc = S('src/cursor/cursorEngine.ts');
  const ballSrc = S('src/floating-ball.ts');
  const guardSrc = S('src/cursor/nativeCursorGuard.ts');
  const all = engineSrc + ballSrc + guardSrc;
  ok('无 getCursorScreenPoint', !all.includes('getCursorScreenPoint'));
  ok('无 window-drag-start/end', !/window-drag-(start|end)/.test(all));
  ok('hasRenderableGlyph 淡入视为有字形', /fadeState === 'in' \|\| \(this\.fadeState === 'none'/.test(engineSrc));
  ok('ensureVisible 幂等重断言', /if \(!this\.edgeNative && !this\.isGated\(\)\) document\.body\.classList\.add\(HIDDEN_CLASS\)/.test(engineSrc));
  ok('球窗 level true 不再 no-op', !/onBallCursorWindow\(\(inside[\s\S]{0,120}if \(inside\) return/.test(ballSrc));
  ok('共用纯函数 applyBallCursorLevel', /export function applyBallCursorLevel/.test(guardSrc) &&
    (ballSrc.match(/applyBallCursorLevel\(/g) || []).length >= 5);
  ok('covered 真源 cursorCoverState.ts 未改', gitDiffClean('electron/cursorCoverState.ts'));
  ok('floatingBall.ts 光标仲裁/轮询/覆盖关系/拖拽门区域与 HEAD 完全一致（仅弹出布局变更）',
    cursorArbitrationUnchanged('electron/floatingBall.ts'));
}

function gitDiffClean(rel) {
  try {
    const cp = require('node:child_process');
    return cp.execFileSync('git', ['diff', '--', rel], { cwd: ROOT, encoding: 'utf8' }).trim() === '';
  } catch { return false; }
}

/** v3.0.62：允许面板/菜单弹出布局区域变更；光标仲裁/轮询/覆盖关系/拖拽门必须与 HEAD 完全一致 */
function cursorArbitrationUnchanged(rel) {
  try {
    const cp = require('node:child_process');
    const head = cp.execFileSync('git', ['show', `HEAD:${rel}`], { cwd: ROOT, encoding: 'utf8' }).replace(/\r\n/g, '\n');
    const cur = S(rel).replace(/\r\n/g, '\n');
    const spans = [
      ['// ===== hover 协调状态机（主进程权威）=====', '// 展开/重弹面板的唯一入口'],
      ['// 收起执行：推送 panel:hide', '// ===== 菜单窗（球右键应用菜单）====='],
      ['function scheduleCollapse(): void {', '// ===== 面板弹出方向（四向边界检测）====='],
      ['// ===== 面板弹出方向（四向边界检测）=====', '// ===== 光标轮询（双重职责）====='],
      ['// ===== 光标轮询（双重职责）=====', 'export function getBallWindowBounds()'],
      ["ipcMain.on('ball:drag-start'", '// 面板窗跟随：'],
    ];
    return spans.every(([a, b]) => {
      const slice = (s) => {
        const i = s.indexOf(a), j = s.indexOf(b, i);
        return i >= 0 && j > i ? s.slice(i, j) : null;
      };
      const x = slice(head), y = slice(cur);
      return x !== null && x === y;
    });
  } catch { return false; }
}

console.log('');
console.log(`SUMMARY: ${passed}/${passed + failed} passed`);
if (failed > 0) {
  console.error('CURSOR_SINGLE_VERIFY=FAIL');
  process.exitCode = 1;
} else {
  console.log('CURSOR_SINGLE_VERIFY=PASS');
}
