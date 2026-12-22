#!/usr/bin/env node
/**
 * verify-v3036-ball-cursor-coupling.mjs — v3.0.36 悬浮球「悬浮态双光标」修复闸门。
 *
 * 回归背景（v3.0.32 引入）：
 *   `src/floating-ball.ts` 的 onBallCursorWindow 处理器在 `lastBallOwnedInside === inside`
 *   时走「幂等重断言」分支，只调 applyBallCursorLevel（摘 GATE + 加 NATIVE_HIDDEN），
 *   却**不恢复可交互态（穿透关闭）**——ignoreFn 只在 setInteractive 里发。
 *   主进程每 200ms 都会重推 ball:cursor-window 电平（不只变化沿），于是球窗一旦因
 *   mouseleave 切到穿透态而 owner 仍为 ball，就会停在
 *   「穿透 + GATE 已摘 + 动态字形在画」= 下层窗口原生光标 + 本窗动态字形 = 双光标。
 *
 * 修复（仅 src/floating-ball.ts）：
 *   F1 模块级 `ballInteractive` 镜像；F2 setInteractive 包装（镜像可交互态）；
 *   F3 inside=true 幂等分支补齐 setInteractive(true)；F4 setupCursorEnabled 取 owned&&interactive；
 *   F5 onUp 收尾取 owned&&interactive。
 *
 * 本脚本两部分：
 *   A. 源码级断言（含「其它区域/其它文件未被改动」的红线）
 *   B. 行为级 harness：真实转译执行 `src/floating-ball.ts`（role=ball 挂载真实 mountBall）、
 *      `src/cursor/nativeCursorGuard.ts`、`src/cursor/cursorEngine.ts`（DOM 桩驱动），
 *      在「主进程 200ms 重配电平 + hover 进出」序列的**每个采样点**断言不变量
 *      ``!(窗穿透 && 动态字形可见)``（穿透态下本窗 cursor:none 对 OS 无效 → 必现双光标）。
 *
 * 用法：node scripts/verify-v3036-ball-cursor-coupling.mjs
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
const git = (args) => require('node:child_process').execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' });

let passed = 0;
let failed = 0;
function ok(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  PASS  ${name}`); }
  else { failed++; console.log(`  FAIL  ${name}${extra ? `  <<< ${extra}` : ''}`); }
}
function section(t) { console.log(`\n=== ${t} ===`); }

console.log('v3.0.36 悬浮球悬停双光标（可交互态 × GATE 成对）验证');

// ============================================================================
// A. 源码级断言
// ============================================================================
section('A. 源码级断言（src/floating-ball.ts）');
const ballSrc = S('src/floating-ball.ts');

ok('F1 定义模块级 ballInteractive 镜像（初始 false）',
  /let ballInteractive = false;/.test(ballSrc));
ok('F2 setInteractive 包装镜像可交互态（ballInteractive = !!on;）',
  /const setInteractiveRaw = makeInteractive\(api\?\.ballSetIgnore\);/.test(ballSrc) &&
  /const setInteractive = \(on: boolean\): void => \{\s*ballInteractive = !!on;\s*setInteractiveRaw\(on\);/.test(ballSrc));
ok('F3 幂等重断言分支存在 inside && !ballInteractive → setInteractive(true) 耦合',
  /if \(inside && !ballInteractive\) \{\s*setInteractive\(true\);[\s\S]{0,80}?return;\s*\}/.test(ballSrc));
ok('F3 既有幂等重断言 applyBallCursorLevel 仍在耦合分支之后',
  /if \(inside && !ballInteractive\) \{[\s\S]{0,240}?applyBallCursorLevel\(document, \{ enabled: dynCursorEnabled, owned: inside, dragging: false \}\);/.test(ballSrc));
ok('F4 setupCursorEnabled 结算取 owned && interactive',
  /setupCursorEnabled\(\(\) => ballOwnedInside && ballInteractive\);/.test(ballSrc));
ok('F5 onUp 收尾取 owned && interactive',
  /applyBallCursorLevel\(document, \{ enabled: dynCursorEnabled, owned: ballOwnedInside && ballInteractive, dragging: false \}\);/.test(ballSrc));
ok('setupCursorEnabled 本体（:61 设置回包 applyBallCursorLevel）未被改',
  /applyBallCursorLevel\(document, \{ enabled: dynCursorEnabled, owned: getOwned\(\) \}\);/.test(ballSrc));

/** 从源码中切出某个顶层函数体（按 `function <name>(` 到下一个顶层 `\n}` 收尾）。 */
function sliceFunction(src, name) {
  const normalized = src.replace(/\r\n/g, '\n');
  const start = normalized.indexOf(`function ${name}(`);
  if (start < 0) return null;
  const end = normalized.indexOf('\n}\n', start);
  if (end < 0) return null;
  return normalized.slice(start, end + 3);
}
const headSrc = git(['show', 'HEAD:src/floating-ball.ts']);

ok('红线：makeInteractive 本体与 HEAD 完全一致（只包装、不改本体）',
  sliceFunction(ballSrc, 'makeInteractive') !== null &&
  sliceFunction(ballSrc, 'makeInteractive') === sliceFunction(headSrc, 'makeInteractive'));
ok('红线：mountPanel 与 HEAD 完全一致',
  sliceFunction(ballSrc, 'mountPanel') !== null &&
  sliceFunction(ballSrc, 'mountPanel') === sliceFunction(headSrc, 'mountPanel'));
ok('红线：mountMenu 与 HEAD 完全一致',
  sliceFunction(ballSrc, 'mountMenu') !== null &&
  sliceFunction(ballSrc, 'mountMenu') === sliceFunction(headSrc, 'mountMenu'));
ok('红线：本窗 mountCursor 与 HEAD 完全一致',
  sliceFunction(ballSrc, 'mountCursor') !== null &&
  sliceFunction(ballSrc, 'mountCursor') === sliceFunction(headSrc, 'mountCursor'));

// 发版后工作区干净时 git diff 为空属正常，不能用「文件在未提交 diff 中」当红线（会假红）。
// 改为校验「修复确实存在于当前文件 + 非球窗区域与 HEAD 逐字一致」：
// 一旦有人回退 ballInteractive 成对修复、或改了 makeInteractive/mountPanel/mountMenu/mountCursor，仍必然变红。
ok('红线：悬浮球双光标修复存在于当前文件且非球窗区域与 HEAD 逐字一致（发版后干净工作区同样通过）',
  /let ballInteractive = false;/.test(ballSrc) &&
  /if \(inside && !ballInteractive\)/.test(ballSrc) &&
  /ballOwnedInside && ballInteractive/.test(ballSrc) &&
  sliceFunction(ballSrc, 'makeInteractive') === sliceFunction(headSrc, 'makeInteractive') &&
  sliceFunction(ballSrc, 'mountPanel') === sliceFunction(headSrc, 'mountPanel') &&
  sliceFunction(ballSrc, 'mountMenu') === sliceFunction(headSrc, 'mountMenu') &&
  sliceFunction(ballSrc, 'mountCursor') === sliceFunction(headSrc, 'mountCursor'));

// ============================================================================
// B. 行为级 harness（真实模块 + DOM 桩）
// ============================================================================
section('B. 行为级 harness（真实 floating-ball.ts + nativeCursorGuard.ts + cursorEngine.ts）');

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

/** 最小元素桩：只实现被测代码实际触碰的能力。 */
function makeElement(tag = 'div') {
  return {
    tagName: tag.toUpperCase(),
    nodeType: 1,
    style: {
      visibility: 'hidden', opacity: '0', display: 'block', transform: '', cursor: '',
      setProperty() {}, removeProperty() {},
    },
    classList: makeClassList(),
    dataset: {},
    children: [],
    textContent: '',
    innerHTML: '',
    title: '',
    offsetWidth: 0,
    _listeners: {},
    appendChild(child) { this.children.push(child); return child; },
    removeChild() {},
    remove() {},
    addEventListener(type, fn) { (this._listeners[type] ||= []).push(fn); },
    removeEventListener(type, fn) {
      const list = this._listeners[type] || [];
      const i = list.indexOf(fn);
      if (i >= 0) list.splice(i, 1);
    },
    /** 触发本地监听（测试驱动用）。 */
    fire(type, ev = {}) { for (const fn of [...(this._listeners[type] || [])]) fn(ev); },
    hasAttribute() { return false; },
    getAttribute() { return null; },
    setAttribute() {},
    removeAttribute() {},
    closest() { return null; },
    querySelector(sel) {
      if (sel === 'img') return this.children.find((c) => c.tagName === 'IMG') || null;
      return null;
    },
    querySelectorAll() { return []; },
    contains() { return false; },
  };
}

/** 全局 document / window / 环境桩。 */
const bodyClasses = makeClassList();
const glyph = makeElement('div');
const glyphImg = makeElement('img');
glyph.appendChild(glyphImg);
glyph.style.visibility = 'hidden';
glyph.style.opacity = '0';

const dispatched = [];
let engineOnMouseOut = null;   // 合成 mouseout → 引擎反应（见 wireEngine）
let engineOnForceHide = null;  // 强制隐藏事件 → 引擎反应

const headStub = makeElement('head');
const rootStub = makeElement('div');
const bodyEl = makeElement('body');
bodyEl.classList = bodyClasses;

const documentStub = {
  body: bodyEl,
  head: headStub,
  documentElement: {
    classList: makeClassList(),
    style: { setProperty() {}, removeProperty() {} },
    setAttribute() {},
    removeAttribute() {},
  },
  hidden: false,
  createElement(tag) { return makeElement(tag); },
  getElementById(id) { return id === 'root' ? rootStub : null; },
  addEventListener() {},
  removeEventListener() {},
  dispatchEvent(ev) { dispatched.push(ev && ev.type); return true; },
  querySelector(sel) {
    if (typeof sel === 'string' && sel.includes('data-ny-cursor-glyph')) return glyph;
    return null;
  },
  elementFromPoint() { return null; },
};
// 合成事件由「document.dispatchEvent」直达引擎（真实运行时走 DOM 事件派发）
const rawBodyAppend = documentStub.body.appendChild.bind(documentStub.body);

const windowStub = {
  innerWidth: 1920,
  innerHeight: 1080,
  devicePixelRatio: 1,
  addEventListener() {}, removeEventListener() {},
  matchMedia() { return { addEventListener() {}, removeEventListener() {} }; },
  setTimeout() { return 0; }, clearTimeout() {},
  setInterval() { return 0; }, clearInterval() {},
};
globalThis.document = documentStub;
globalThis.window = windowStub;
globalThis.location = { search: '?role=ball' };
globalThis.getComputedStyle = () => ({ cursor: 'default' });
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};
globalThis.ResizeObserver = class { observe() {} disconnect() {} };
globalThis.MouseEvent = class { constructor(type, init = {}) { this.type = type; Object.assign(this, init); } };
globalThis.Event = globalThis.Event || class { constructor(type) { this.type = type; } };

// ---- 主进程 ipc 桩（只有球窗真实使用的通道）----
const ignoreCalls = [true];   // 主进程建窗即 setIgnoreMouseEvents(true,{forward:true}) → 初始穿透态
let cursorWindowCb = null;     // api.onBallCursorWindow 注册的处理器（被测对象）
let rafScheduled = false;
const api = {
  listVoices: () => Promise.resolve([]), // src/ipc.ts 模块级 bind，必须存在
  getSettings: () => Promise.resolve({ customCursor: { enabled: true }, theme: 'galaxy', lang: 'zh' }),
  getImage: () => Promise.resolve(null),
  ballSetIgnore: (ignore) => { ignoreCalls.push(!!ignore); },
  ballGetUnread: () => Promise.resolve({ count: 0, items: [] }),
  onBallUnread: () => {},
  onBallVideoProgress: () => {},
  onBallCursorWindow: (cb) => { cursorWindowCb = cb; },
  onBallMenuOpen: () => {},
  onBallBlur: () => {},
  onBallDragForceEnd: () => {},
  ballHoverBall: () => {},
  ballDragStart: () => {},
  ballDragEnd: () => Promise.resolve(false),
  ballActivate: () => {},
  ballCollapse: () => {},
  ballCtxMenu: () => {},
};
windowStub.api = api;

const { build: esbuild } = { build };
const outfile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ny-v3036-')), 'harness.mjs');
/**
 * 被测面只有 floating-ball.ts / nativeCursorGuard.ts / cursorEngine.ts。
 * React 渲染层（DynamicCursor / ThemeContext / react-dom）与样式表在本 harness 中被桩掉：
 * mountCursor 的 React 挂载在无真实 DOM 环境本就必定失败（真实代码自带 try/catch）。
 */
const stubReactPlugin = {
  name: 'stub-react-layer',
  setup(b) {
    b.onResolve({ filter: /(DynamicCursor|ThemeContext|react-dom\/client|variables\.css)$/ }, (args) => ({
      path: args.path, namespace: 'stub',
    }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, (args) => {
      let contents = '';
      if (args.path.includes('react-dom')) contents = 'export function createRoot(){ throw new Error("harness: no react-dom"); }';
      else if (args.path.includes('DynamicCursor')) contents = 'export default function DynamicCursor(){ return null; }';
      else if (args.path.includes('ThemeContext')) contents = 'export const ThemeProvider = ({ children }) => children ?? null;';
      return { contents, loader: 'js' };
    });
  },
};
await esbuild({
  stdin: {
    contents:
      `export * as E from ${JSON.stringify(path.join(ROOT, 'src/cursor/cursorEngine.ts'))};\n` +
      `export * as G from ${JSON.stringify(path.join(ROOT, 'src/cursor/nativeCursorGuard.ts'))};\n` +
      `export * as T from ${JSON.stringify(path.join(ROOT, 'src/cursor/types.ts'))};\n` +
      `import ${JSON.stringify(path.join(ROOT, 'src/floating-ball.ts'))};\n`,
    loader: 'ts', resolveDir: ROOT,
  },
  outfile,
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'es2020',
  jsx: 'automatic',
  logLevel: 'silent',
  plugins: [stubReactPlugin],
});

// mountCursor 的 React 挂载在桩环境必然抛错（被其 try/catch 吞掉并 console.error）→ 静音
const realError = console.error;
console.error = () => {};
const B = await import(pathToFileURL(outfile).href + '?v=' + Date.now());
console.error = realError;
const { E, G, T } = B;

ok('真实 mountBall 已执行并注册 onBallCursorWindow 处理器（行为桩生效）',
  typeof cursorWindowCb === 'function', String(typeof cursorWindowCb));

// 球元素（mountBall 内 createElement('div') 第 1 个带 class fb-ball）
function findBall() {
  for (const c of rootStub.children) if (c.className === 'fb-ball') return c;
  const c = rootStub.children.find((el) => el.classList && el.classList.contains('fb-ball'));
  return c || null;
}
// className 是普通字符串时 classList 不会同步；mountBall 直接赋 className → 直接按顺序找第一个 div
const ballEl = rootStub.children[0];
ok('球元素桩已挂到 #root', !!ballEl && !!ballEl._listeners);

// 等 getSettings 的微任务（dynCursorEnabled 镜像）落定
await new Promise((r) => setTimeout(r, 10));

// ---- 真实 CursorEngine（球窗动态字形），按 verify-v3031 的手法直接注入内部状态 ----
function freshEngine() {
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
const engine = freshEngine();
// 把「document.dispatchEvent(合成 mouseout / 强制隐藏)」接到真实引擎响应
const origDispatch = documentStub.dispatchEvent;
documentStub.dispatchEvent = (ev) => {
  dispatched.push(ev && ev.type);
  if (ev && ev.type === 'mouseout') engine['onMouseOut']({ relatedTarget: null });
  if (ev && ev.type === T.CURSOR_FORCE_HIDE_EVENT) engine['onForceHide']();
  return true;
};
void origDispatch;

/** 穿透态判定：最后一次 ballSetIgnore(ignore=true) 即穿透（窗口不吃事件）。 */
function isPassive() {
  return ignoreCalls.length > 0 && ignoreCalls[ignoreCalls.length - 1] === true;
}

const samples = [];
let violations = 0;
/** 采样：穿透 && 动态字形可见 → 双光标（OS 原生光标画在下层窗口，本窗字形照样绘制）。 */
function sample(tag) {
  const glyphVisible = G.isDynamicGlyphVisible(documentStub);
  const s = {
    tag,
    passive: isPassive(),
    glyphVisible,
    gate: bodyClasses.contains(T.GATE_CLASS),
    nativeHidden: bodyClasses.contains(T.NATIVE_HIDDEN_CLASS),
    hidden: bodyClasses.contains(T.HIDDEN_CLASS),
  };
  s.doubleCursor = s.passive && s.glyphVisible;
  if (s.doubleCursor) violations++;
  samples.push(s);
  return s;
}
/** 模拟主进程 forward 到本窗的一次指针移动（穿透态下主进程仍转发 mousemove）。 */
function forwardMouseMove(x = 34, y = 34) {
  engine['onMouseMove']({ clientX: x, clientY: y });
}
/** 主进程 200ms 轮询重推的 ball:cursor-window 电平。 */
function pushCursorWindow(inside) {
  cursorWindowCb(inside);
}

// ---- 初始态：「穿透 + owner=ball」----
// 主进程建窗即整体穿透，渲染端 mountCursor 已挂 cursor-gate-off；owner 电平尚未推过。
sample('init: 穿透 + 未推电平');
const initS = samples[samples.length - 1];
ok('初始态：窗口穿透 + GATE 已在（mountCursor 与设置回包一致）',
  initS.passive === true && initS.gate === true, JSON.stringify(initS));
forwardMouseMove(34, 34); // 穿透期转发移动：必须因门控而不出字形
ok('初始穿透态转发 mousemove 不出字形（门控生效）',
  sample('init+mousemove').glyphVisible === false,
  JSON.stringify(samples[samples.length - 1]));

// ---- 1) 光标进入球（owned 变化沿 true）----
pushCursorWindow(true);
let s = sample('level(true) 首推');
ok('首推 level(true)：可交互态恢复（穿透关闭）+ 门控解除',
  s.passive === false && s.gate === false && s.nativeHidden === true, JSON.stringify(s));
forwardMouseMove(34, 34);
s = sample('hover+mousemove');
ok('悬停态动态字形可见且非穿透（无宿主原生光标）',
  s.glyphVisible === true && s.passive === false && s.doubleCursor === false, JSON.stringify(s));

// ---- 2) 鼠标离开球 → mouseleave：切回穿透 ----
ballEl.fire('mouseleave', {});
forwardMouseMove(34, 34);
s = sample('mouseleave');
ok('mouseleave 后：切回穿透 + GATE 加上 + 不画字形',
  s.passive === true && s.gate === true && s.glyphVisible === false, JSON.stringify(s));

// ---- 3) 关键回归点：主进程 200ms 仍判 owner=ball（幂等重断言 true）----
pushCursorWindow(true);
s = sample('idempotent level(true)');
ok('幂等 level(true) 必须补齐可交互态（穿透关闭），不得留「穿透 + GATE 已摘」',
  s.passive === false && s.gate === false, JSON.stringify(s));
forwardMouseMove(36, 36);
s = sample('idempotent + mousemove');
ok('幂等 level(true) 后转发 mousemove：字形可见但不穿透（不变量成立）',
  s.glyphVisible === true && s.passive === false && s.doubleCursor === false, JSON.stringify(s));

// ---- 4) 反复「离开 → 主进程重推 true」序列（200ms 节拍 + 25 轮）----
for (let i = 0; i < 25; i++) {
  ballEl.fire('mouseleave', {});
  sample(`loop#${i} leave`);
  forwardMouseMove(30 + i, 30 + i);
  sample(`loop#${i} leave+mousemove`);
  // 主进程每 200ms 重推电平：owner 仍为 ball
  pushCursorWindow(true);
  sample(`loop#${i} push(true)`);
  forwardMouseMove(30 + i, 31 + i);
  sample(`loop#${i} push(true)+mousemove`);
}
ok('25 轮「mouseleave → 主进程重推 owner=ball」全过程不变量零违规',
  violations === 0, `violations=${violations}`);

// ---- 5) owner 交给下层窗口（false）：门控 + 穿透，且不画字形 ----
pushCursorWindow(false);
forwardMouseMove(40, 40);
s = sample('level(false)');
ok('level(false)：穿透 + GATE + 不画字形',
  s.passive === true && s.gate === true && s.glyphVisible === false && s.doubleCursor === false,
  JSON.stringify(s));
pushCursorWindow(false); // 幂等 false
s = sample('idempotent level(false)');
ok('幂等 level(false)：仍穿透 + GATE（不越权恢复可交互态）',
  s.passive === true && s.gate === true, JSON.stringify(s));

// ---- 6) mouseenter 重回球上（owned 仍 false 但本窗可交互）→ 再交还 owner ----
ballEl.fire('mouseenter', {});
sample('mouseenter');
pushCursorWindow(true);
forwardMouseMove(44, 44);
s = sample('re-enter + level(true)');
ok('重新进入 + level(true)：非穿透且字形可见',
  s.passive === false && s.glyphVisible === true && s.doubleCursor === false, JSON.stringify(s));

// ---- 7) 拖拽 mousedown（可交互态恒 true，三条 applyBallCursorLevel 路径不破不变量）----
ballEl.fire('mousedown', { button: 0, clientX: 44, clientY: 44, preventDefault() {} });
sample('mousedown drag start');
forwardMouseMove(46, 46);
s = sample('drag mousemove');
ok('拖拽起点后：非穿透（可交互）+ 字形可见',
  s.passive === false && s.glyphVisible === true && s.doubleCursor === false, JSON.stringify(s));

ok('全序列不变量扫描：任何采样点都无「穿透 && 动态字形可见」',
  violations === 0, `violations=${violations} / samples=${samples.length}`);

console.log('');
console.log(`SUMMARY: ${passed}/${passed + failed} passed (samples=${samples.length}, violations=${violations})`);
if (failed > 0) {
  console.error('BALL_CURSOR_COUPLING_VERIFY=FAIL');
  process.exitCode = 1;
} else {
  console.log('BALL_CURSOR_COUPLING_VERIFY=PASS');
}
