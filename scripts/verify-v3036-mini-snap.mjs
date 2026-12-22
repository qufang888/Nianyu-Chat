#!/usr/bin/env node
/**
 * verify-v3036-mini-snap.mjs — v3.0.36 小窗边缘吸附「拖动期单写」行为级闸门。
 *
 * ── 修的是什么 ──────────────────────────────────────────────────────────────
 * 小窗原先有两处都写位置：
 *   ① 拖动链 `window-drag-to`（每帧一次原生 setPosition，60Hz 级）；
 *   ② `miniWindow.on('moved')` 里的边缘吸附（贴边时再 setPosition 一次）。
 * 贴边拖动时两者互相覆盖（moved 把窗口拉回吸附位、下一帧 drag-to 又按鼠标写入），
 * 表现为「贴边粘手 / 回弹 / 延迟」。
 *
 * ── 修法（方案 1，不废掉吸附）───────────────────────────────────────────────
 *   · 抽出纯函数 `computeMiniSnap()`（12px 阈值沿用原值）；
 *   · `window-drag-to` 遇到小窗时**先吸附再单次 setPosition**，并记 `miniDragAt`；
 *   · `moved` 处理器在拖动期（`Date.now() - miniDragAt < 150ms`）与自吸附重入期
 *     （`miniSnapping`）让路——非拖动来源（代码移动小窗/系统磁吸/多屏切换）仍走 moved 吸附。
 *
 * ── 本脚本做什么 ────────────────────────────────────────────────────────────
 *   A. 从 electron/main.ts 抽取真实的 `computeMiniSnap`、`miniWindow.on('moved')` 箭头、
 *      `ipcMain.on('window-drag-to')` 箭头，转译后在 vm 沙箱里用假窗口/假 screen/假 timer 实跑；
 *   B. 断言：吸附几何（四边/角/阈值外/多屏偏移/负坐标）；
 *            moved 在拖动期让路、150ms 后恢复吸附、自身重入被拦住（只写一次）；
 *            window-drag-to 对小窗先吸附且一次调用只写一次位置；非小窗窗口行为与旧版一致。
 *
 * 诚实标注：vm 假窗口模拟，非真机拖动；真机「贴边拖动是否还粘手」需人工确认。
 *
 * 用法：node scripts/verify-v3036-mini-snap.mjs
 * 退出码：0 = 全绿；1 = 至少一项失败。
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { transformSync } from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mainSrc = fs.readFileSync(path.join(ROOT, 'electron/main.ts'), 'utf8');

let passed = 0;
let failed = 0;
function ok(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  PASS  ${name}`); }
  else { failed++; console.log(`  FAIL  ${name}${extra ? `  <<< ${extra}` : ''}`); }
}
function section(t) { console.log(`\n=== ${t} ===`); }

/** 从 `header` 起按括号配对切出完整语句（含结尾分号）。 */
function extractStatement(src, header, endSuffix = ';') {
  const start = src.indexOf(header);
  if (start < 0) throw new Error(`无法定位: ${header}`);
  // 找「语句体的 {」：该行 `{` 之后只剩空白（跳过参数/返回值里的类型字面量 `{ x: number; … }`）
  let open = -1;
  for (let i = start; i < src.length; i++) {
    if (src[i] !== '{') continue;
    const eol = src.indexOf('\n', i);
    if (/^\s*$/.test(src.slice(i + 1, eol < 0 ? src.length : eol))) { open = i; break; }
  }
  if (open < 0) throw new Error(`未找到语句体 { : ${header}`);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) {
        let end = i + 1;
        const tail = src.slice(end, end + 8);
        const idx = endSuffix ? tail.indexOf(endSuffix) : 0;
        if (endSuffix && idx < 0) throw new Error(`尾部未找到 ${endSuffix}: ${header}`);
        if (idx >= 0) end += idx + endSuffix.length;
        return src.slice(start, end);
      }
    }
  }
  throw new Error(`括号不平衡: ${header}`);
}
const ts2js = (code) => transformSync(code, { loader: 'ts', target: 'es2020' }).code;

const movedHeader = "miniWindow.on('moved', ";
const dragHeader = "ipcMain.on('window-drag-to', ";
const movedSnippet = ts2js(extractStatement(mainSrc, movedHeader, ');'));
const dragSnippet = ts2js(extractStatement(mainSrc, dragHeader, ');'));
const fnSnippet = ts2js(extractStatement(mainSrc, 'function computeMiniSnap(', ''));

// 常量与模块级状态（从源码原样抽取，改值/改名即失配）
const constDecls = ['MINI_SNAP_PX', 'MINI_DRAG_SNAP_IDLE_MS', 'miniDragAt', 'miniSnapping']
  .map((name) => {
    const m = mainSrc.match(new RegExp(`^(?:const|let) ${name}[^;]*;`, 'm'));
    if (!m) throw new Error(`缺少模块级声明: ${name}`);
    return m[0];
  })
  .join('\n');

// ---------- 源码级：接线与模块级声明 ----------
section('A. 源码级接线（拖动期统一吸附 / moved 让路 / 非拖动仍吸附）');
ok('模块级声明齐全（MINI_SNAP_PX / MINI_DRAG_SNAP_IDLE_MS / miniDragAt / miniSnapping）',
  /^const MINI_SNAP_PX = 12;$/m.test(mainSrc) && /^const MINI_DRAG_SNAP_IDLE_MS = 150;$/m.test(mainSrc));
ok('moved 处理器：miniSnapping 重入让路 + 拖动期（< MINI_DRAG_SNAP_IDLE_MS）让路',
  /if \(miniSnapping\) return;/.test(movedSnippet) &&
  /if \(Date\.now\(\) - miniDragAt < MINI_DRAG_SNAP_IDLE_MS\) return;/.test(movedSnippet));
ok('moved 处理器改用 computeMiniSnap（旧内联 SNAP=12 已移除）',
  /computeMiniSnap\(b, wa\)/.test(movedSnippet) && !/const SNAP = 12/.test(mainSrc));
ok('window-drag-to：仅小窗分支做吸附 + 记 miniDragAt + 单次 safeSetPosition',
  /if \(win === miniWindow\) \{/.test(dragSnippet) &&
  /miniDragAt = Date\.now\(\);/.test(dragSnippet) &&
  /computeMiniSnap\(\{ x: nx, y: ny, width: b\.width, height: b\.height \}, wa\)/.test(dragSnippet) &&
  (dragSnippet.match(/safeSetPosition\(/g) || []).length === 2);
ok('window-drag-to：非数值/非有限数校验保留（v3.0.15+ 护栏未被绕过）',
  /typeof x !== ['"]number['"]/.test(dragSnippet) && /Number\.isFinite\(x\)/.test(dragSnippet) &&
  /safeSetPosition\(win, Math\.round\(x\), Math\.round\(y\)\);/.test(dragSnippet));
ok('miniWindow / 状态变量为模块级（不在 createMiniWindow 局部作用域内偷存）', (() => {
  const declIdx = mainSrc.search(/^let miniDragAt = 0;$/m);
  const fnIdx = mainSrc.indexOf('function createMiniWindow(');
  return declIdx > 0 && declIdx < fnIdx;
})());

// ---------- 沙箱实跑 ----------
section('B. 行为级实跑（真实源码片段 + 假窗口 / 假 screen / 假时钟）');
let nowMs = 1_000_000;
let setPosCalls = [];
let movedCb = null;
let dragCb = null;

const makeWin = (x, y, w = 240, h = 160, id = 'mini') => ({
  id,
  bounds: { x, y, width: w, height: h },
  isDestroyed: () => false,
  getBounds() { return { ...this.bounds }; },
  setPosition(nx, ny) { this.bounds = { ...this.bounds, x: nx, y: ny }; },
  on(ev, cb) { if (ev === 'moved') movedCb = cb; },
});
const miniWin = makeWin(100, 100);
const otherWin = makeWin(300, 300, 500, 400, 'main');
const workAreas = { mini: { x: 0, y: 0, width: 1920, height: 1080 } };
const safeSetPosition = (win, x, y) => {
  if (!win || win.isDestroyed()) return;
  setPosCalls.push({ id: win.id, x, y });
  win.setPosition(x, y);
  // 模拟 Electron：setPosition 会触发该窗口的 'moved'。这里同步触发，检验重入保护。
  if (win === miniWin && movedCb) movedCb();
};
const ctx = {
  miniWindow: miniWin,
  screen: { getDisplayMatching: (rect) => ({ workArea: workAreas[rect && rect.x >= 0 ? 'mini' : 'mini'] }) },
  safeSetPosition,
  BrowserWindow: { fromWebContents: (sender) => (sender && sender.__win) || null },
  ipcMain: { on: (channel, cb) => { if (channel === 'window-drag-to') dragCb = cb; } },
  Date: { now: () => nowMs },
  console,
};
vm.createContext(ctx);
vm.runInContext([constDecls, fnSnippet, movedSnippet, dragSnippet].join('\n'), ctx);
const computeMiniSnap = ctx.computeMiniSnap;

ok('真实 computeMiniSnap 可从源码抽出并执行', typeof computeMiniSnap === 'function');
ok('真实 moved / window-drag-to 处理器已注册', typeof movedCb === 'function' && typeof dragCb === 'function');

const wa = { x: 0, y: 0, width: 1920, height: 1080 };
const snap = (b, w = wa) => computeMiniSnap(b, w);
const eq = (a, b) => a.x === b.x && a.y === b.y;
ok('左边缘 <12px 吸附到 wa.x', eq(snap({ x: 5, y: 400, width: 240, height: 160 }), { x: 0, y: 400 }));
ok('右边缘 <12px 吸附到 wa 右沿', eq(snap({ x: 1920 - 246, y: 400, width: 240, height: 160 }), { x: 1680, y: 400 }));
ok('上边缘 <12px 吸附到 wa.y', eq(snap({ x: 800, y: 3, width: 240, height: 160 }), { x: 800, y: 0 }));
ok('下边缘 <12px 吸附到 wa 下沿', eq(snap({ x: 800, y: 911, width: 240, height: 160 }), { x: 800, y: 920 }));
ok('离边 ≥12px 不动（含恰好 12px 边界）', eq(snap({ x: 12, y: 12, width: 240, height: 160 }), { x: 12, y: 12 }));
ok('角部双轴同时吸附', eq(snap({ x: 4, y: 915, width: 240, height: 160 }), { x: 0, y: 920 }));
ok('多屏偏移工作区按 wa 坐标吸附（不假设原点 0,0）',
  eq(computeMiniSnap({ x: 1920 + 6, y: 200, width: 240, height: 160 }, { x: 1920, y: 0, width: 1280, height: 900 }),
    { x: 1920, y: 200 }));
ok('wa 大于窗口时四边吸附量正确（贴右 = wa.x+wa.width-b.width）', (() => {
  const r = computeMiniSnap({ x: 1280 - 240 - 3, y: 100, width: 240, height: 160 }, { x: 0, y: 0, width: 1280, height: 900 });
  return r.x === 1040 && r.y === 100;
})());

// --- moved 处理器：非拖动来源仍吸附 ---
setPosCalls = [];
miniWin.bounds = { x: 5, y: 400, width: 240, height: 160 };
movedCb();
ok('非拖动来源 moved（代码移动/系统磁吸）：吸附并只写一次（重入被 miniSnapping 拦住）',
  setPosCalls.length === 1 && setPosCalls[0].x === 0 && setPosCalls[0].y === 400,
  JSON.stringify(setPosCalls));

// --- moved 处理器：离边 ≥12px 不写 ---
setPosCalls = [];
miniWin.bounds = { x: 300, y: 300, width: 240, height: 160 };
movedCb();
ok('非拖动来源 moved：离边 ≥12px 零 setPosition', setPosCalls.length === 0, JSON.stringify(setPosCalls));

// --- 拖动期：window-drag-to 先吸附、只写一次；期间 moved 让路 ---
setPosCalls = [];
nowMs += 1000;
miniWin.bounds = { x: 300, y: 300, width: 240, height: 160 };
dragCb({ sender: { __win: miniWin } }, 5, 401);
ok('拖动写入小窗：先吸附再单次 setPosition（5,401 → 0,401）',
  setPosCalls.length === 1 && setPosCalls[0].id === 'mini' && setPosCalls[0].x === 0 && setPosCalls[0].y === 401,
  JSON.stringify(setPosCalls));

// 拖动后 150ms 内：moved 事件即使发生也不二次写位（关键回归点）
setPosCalls = [];
miniWin.bounds = { x: 5, y: 401, width: 240, height: 160 }; // 假设又被外部挪到边缘
nowMs += 149;
movedCb();
ok('拖动后 149ms 内 moved 让路（不二次 setPosition，避免与每帧拖动写位争抢）',
  setPosCalls.length === 0, JSON.stringify(setPosCalls));

// 持续拖动中每帧都只写一次
setPosCalls = [];
for (let i = 0; i < 10; i++) {
  nowMs += 16;
  dragCb({ sender: { __win: miniWin } }, 4 + i, 401);
}
ok('连续 10 帧拖动 = 10 次 setPosition（每帧恰好一次，无 moved 追加）',
  setPosCalls.length === 10, `calls=${setPosCalls.length}`);

// 拖动停止 150ms 后：moved 恢复吸附（吸附能力未被废掉）
setPosCalls = [];
nowMs += 150;
miniWin.bounds = { x: 7, y: 401, width: 240, height: 160 };
movedCb();
ok('拖动停止 ≥150ms 后 moved 恢复吸附（贴边能力保留）',
  setPosCalls.length === 1 && setPosCalls[0].x === 0 && setPosCalls[0].y === 401,
  JSON.stringify(setPosCalls));

// --- window-drag-to：非小窗（主窗）行为与旧版一致：不吸附、按传入坐标直写 ---
setPosCalls = [];
nowMs += 160;
dragCb({ sender: { __win: otherWin } }, 5, 401);
ok('主窗 window-drag-to 不吸附（5,401 原样写入），与旧版一致',
  setPosCalls.length === 1 && setPosCalls[0].id === 'main' && setPosCalls[0].x === 5 && setPosCalls[0].y === 401,
  JSON.stringify(setPosCalls));
ok('主窗拖动不改写 miniDragAt（拖动期判定不被主窗污染）', (() => {
  // 先让小窗处于「拖动已过期」状态，再用主窗拖动，若主窗误写 miniDragAt 则 moved 会被错误拦下
  nowMs += 500;
  miniWin.bounds = { x: 5, y: 500, width: 240, height: 160 };
  setPosCalls = [];
  dragCb({ sender: { __win: otherWin } }, 20, 20);
  setPosCalls = [];
  movedCb(); // 小窗无拖动，应正常吸附
  return setPosCalls.length === 1 && setPosCalls[0].x === 0 && setPosCalls[0].y === 500;
})());

// --- 护栏：非法坐标整帧跳过（不进入吸附分支） ---
setPosCalls = [];
dragCb({ sender: { __win: miniWin } }, NaN, 10);
dragCb({ sender: { __win: miniWin } }, '5', 10);
dragCb({ sender: { __win: null } }, 5, 10);
ok('非法载荷（NaN / 字符串 / 无窗口）整帧跳过，零 setPosition',
  setPosCalls.length === 0, JSON.stringify(setPosCalls));

console.log('');
console.log(`SUMMARY: ${passed}/${passed + failed} passed`);
if (failed > 0) {
  console.error('MINI_SNAP_VERIFY=FAIL');
  process.exitCode = 1;
} else {
  console.log('MINI_SNAP_VERIFY=PASS');
}
