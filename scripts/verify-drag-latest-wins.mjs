#!/usr/bin/env node
/**
 * verify-drag-latest-wins.mjs — v3.0.55 建立、v3.0.57 强化的拖拽链路防回归行为闸门。
 *
 * 直接从 electron/main.ts 提取真实 window-drag-to 合帧代码，注入确定性假时钟与桩运行时执行，
 * 证明「渲染层 1:1 直发 + 主进程 latest-wins ＋ 稳态 ~60Hz 节流」契约成立：
 *   1. 同一事件循环批次内 N 条 IPC → 只写一次 setPosition，且为最后一次坐标；
 *   2. 绝不逐条执行旧坐标（排除 IPC 队列积压造成的拖拽延迟）；
 *   3. 首条消息以 setImmediate 调度（零 rAF 额外帧等待），首帧立即写位（零输入延迟）；
 *   4. 连续拖动稳态节流到 ~60Hz（16ms），且末尾补写保证最终坐标必达；
 *   5. 重复坐标跳过、小窗 workArea 一次拖动内缓存（拖动开始/换屏才重算）；
 *   6. miniSnapping / computeMiniSnap / miniDragAt 守护完整保留；
 *   7. 非法坐标（NaN / undefined / 非数字）整帧跳过；
 *   8. CustomTitleBar.tsx 不得重新引入渲染层 rAF 合帧。
 * （v3.0.71 起提取范围扩至轮询接管与基准仪器段——它们写位复用同一 latest-wins 单槽，
 *   铁律契约不变；v3.0.71 会话生命周期/心跳护栏由 verify-v3071-drag-poll.mjs 专检。）
 *
 * 全部时间由假时钟推进（advance(ms)），不依赖真实 sleep。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const mainSrc = readFileSync(resolve(ROOT, 'electron/main.ts'), 'utf8');
const titleSrc = readFileSync(resolve(ROOT, 'src/components/CustomTitleBar.tsx'), 'utf8');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};

// 提取真实代码块（从 v3.0.57 稳态节流状态声明到 window-drag-to handler 结束）
const start = mainSrc.indexOf('  const DRAG_STEADY_INTERVAL_MS = 16;');
const end = mainSrc.indexOf('  // ---------- 确认对话框', start);
if (start < 0 || end < 0) {
  console.error('无法定位 electron/main.ts 的 window-drag-to 合帧代码块');
  process.exit(2);
}
const block = mainSrc.slice(start, end)
  .replace('let pendingDrag: { win: BrowserWindow; x: number; y: number } | null = null;', 'let pendingDrag = null;')
  .replace('const flushDragTo = (): void => {', 'const flushDragTo = () => {')
  .replace('(_e, x: number, y: number) => {', '(_e, x, y) => {')
  .replace('let lastDragWin: BrowserWindow | null = null;', 'let lastDragWin = null;')
  .replace('let dragTrailTimer: NodeJS.Timeout | null = null;', 'let dragTrailTimer = null;')
  .replace('let miniDragDisplay: Electron.Display | null = null;', 'let miniDragDisplay = null;')
  // v3.0.71：提取窗口扩至「window-drag-to handler + 轮询接管 + 基准仪器」整段，
  // 其中心跳/打点引用的状态变量已在 handler 内使用，须一并声明并剥类型标注。
  .replace('let pollSession: { win: BrowserWindow; offsetX: number; offsetY: number } | null = null;', 'let pollSession = null;')
  .replace('let pollTimer: NodeJS.Timeout | null = null;', 'let pollTimer = null;')
  .replace('let dragBenchTimer: NodeJS.Timeout | null = null;', 'let dragBenchTimer = null;')
  .replace('let dragBenchWin: BrowserWindow | null = null;', 'let dragBenchWin = null;')
  .replace('const dragBenchTicks: number[] = [];', 'const dragBenchTicks = [];')
  .replace('const dragBenchWrites: number[] = [];', 'const dragBenchWrites = [];')
  .replace('const dragBenchEvents: Array<{ t: number; tag: string }> = [];', 'const dragBenchEvents = [];')
  .replace("ipcMain.handle('drag-bench:arm', (_e, target?: string) => {", "ipcMain.handle('drag-bench:arm', (_e, target) => {")
  .replace("ipcMain.handle('drag-bench:place', (_e, req?: { target?: 'main' | 'mini'; bounds?: { x: number; y: number; width: number; height: number } }) => {", "ipcMain.handle('drag-bench:place', (_e, req) => {")
  .replace("if (ok) win.setBounds({ x: Math.round(b!.x), y: Math.round(b!.y), width: Math.round(b!.width), height: Math.round(b!.height) });", "if (ok) win.setBounds({ x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) });")
  .replace('let dragBenchSamples: Array<{ t: number; wx: number; wy: number; ww: number; wh: number; cx: number; cy: number }> = [];', 'let dragBenchSamples = [];')
  .replace('const dragBenchIpc: Array<{ t: number; x: number; y: number }> = [];', 'const dragBenchIpc = [];')
  .replace("ipcMain.on('window-drag-start', (e, offsetX: number, offsetY: number) => {", "ipcMain.on('window-drag-start', (e, offsetX, offsetY) => {")
  .replace('const endWindowDragSession = (): void => {', 'const endWindowDragSession = () => {')
  .replace('const startWindowDragSession = (win: BrowserWindow, offsetX: number, offsetY: number): void => {', 'const startWindowDragSession = (win, offsetX, offsetY) => {')
  // v3.0.71 极限速度调优：turbo 状态与 pollTick 的类型标注剥除（行为断言保持零改动）
  .replace('let pollLastCursor: { x: number; y: number; t: number } | null = null;', 'let pollLastCursor = null;')
  .replace('const pollTick = (): void => {', 'const pollTick = () => {');

console.log('=== A. 真实主进程 latest-wins + 稳态节流行为（确定性假时钟） ===');
let fakeNow = 1000000;
const fakeDate = { now: () => fakeNow };
const timers = new Map();
let nextTimerId = 1;
const fakeSetTimeout = (fn, ms) => {
  const id = nextTimerId++;
  timers.set(id, { fn, at: fakeNow + (ms || 0) });
  return id;
};
const fakeClearTimeout = (id) => timers.delete(id);
const advance = (ms) => {
  const target = fakeNow + ms;
  while (true) {
    let next = null;
    for (const [id, t] of timers) {
      if (t.at <= target && (!next || t.at < next.at)) next = { id, ...t };
    }
    if (!next) break;
    timers.delete(next.id);
    fakeNow = next.at;
    next.fn();
  }
  fakeNow = target;
};
const immediateQueue = [];
const fakeSetImmediate = (fn) => immediateQueue.push(fn);
const drainImmediates = () => {
  let count = 0;
  while (immediateQueue.length) { immediateQueue.shift()(); count++; }
  return count;
};

const writes = [];
const fakeWin = {
  isDestroyed: () => false,
  getBounds: () => ({ x: 0, y: 0, width: 340, height: 520 }),
};
const fakeMini = {
  isDestroyed: () => false,
  getBounds: () => ({ x: 0, y: 0, width: 340, height: 520 }),
};
const fakeBrowserWindow = { fromWebContents: (sender) => sender.win };
const displayCalls = [];
let currentDisplayIndex = 0;
const displays = [
  { bounds: { x: 0, y: 0, width: 2560, height: 1440 }, workArea: { x: 0, y: 0, width: 2560, height: 1400 } },
  { bounds: { x: 2560, y: 0, width: 1920, height: 1080 }, workArea: { x: 2560, y: 0, width: 1920, height: 1040 } },
];
const fakeScreen = {
  getDisplayMatching: (probe) => {
    displayCalls.push(probe);
    return displays[currentDisplayIndex];
  },
};
const safeSetPosition = (win, x, y) => writes.push([win === fakeMini ? 'mini' : 'main', x, y, fakeNow]);
const computeMiniSnap = (b, wa) => ({ x: b.x, y: b.y, tag: wa.width }); // 恒等桩，专注验证合帧次数与 workArea 缓存
const ipcHandlers = {};
const ipcMain = {
  on: (ch, fn) => { ipcHandlers[ch] = fn; },
  // v3.0.71：基准仪器走 invoke handler，桩注册即可（测试不触发）
  handle: (ch, fn) => { ipcHandlers[ch] = fn; },
};

const run = new Function(
  'BrowserWindow', 'miniWindow', 'screen', 'computeMiniSnap', 'safeSetPosition',
  'setImmediate', 'setTimeout', 'clearTimeout', 'Date', 'ipcMain', 'miniDragAt', 'miniSnapping',
  `${block}\nreturn { getMiniDragAt: () => miniDragAt, getMiniSnapping: () => miniSnapping };`
)(
  fakeBrowserWindow, fakeMini, fakeScreen, computeMiniSnap, safeSetPosition,
  fakeSetImmediate, fakeSetTimeout, fakeClearTimeout, fakeDate, ipcMain, 0, false
);
ok('已注册 window-drag-to 处理器', typeof ipcHandlers['window-drag-to'] === 'function');
ok('代码使用 setImmediate 调度（零 rAF 额外帧等待）', block.includes('setImmediate(flushDragTo)'));
ok('代码保留 latest-wins 单槽 pendingDrag', block.includes('pendingDrag = { win, x, y }'));
ok('代码保留 miniSnapping / computeMiniSnap / miniDragAt 守护',
  block.includes('miniSnapping = true') && block.includes('computeMiniSnap(') && block.includes('miniDragAt = Date.now()'));

const send = (x, y, win = fakeWin) => ipcHandlers['window-drag-to']({ sender: { win } }, x, y);

// 1) 主线程繁忙期间积压 50 条坐标（100..149）
for (let i = 100; i < 150; i++) send(i, i * 2);
ok('50 条积压消息只调度了 1 次 flush', immediateQueue.length === 1, `queued=${immediateQueue.length}`);
ok('flush 前零次原生 setPosition（无旧坐标逐条执行）', writes.length === 0, `writes=${writes.length}`);
drainImmediates();
ok('首帧立即写位且只写 1 次 setPosition', writes.length === 1 && writes[0][3] === fakeNow,
  `writes=${writes.length}`);
ok('写入的是最后到达坐标 (149, 298)', writes[0][1] === 149 && writes[0][2] === 298, JSON.stringify(writes[0]));

// 2) 两个独立批次（间隔 ≥16ms，模拟 60Hz 独立帧）
advance(20);
send(200, 400); send(201, 402); drainImmediates();
advance(20);
send(300, 600); drainImmediates();
ok('两个独立批次分别写最新坐标', writes.length === 3 && writes[1][1] === 201 && writes[2][1] === 300,
  JSON.stringify(writes.map((w) => w.slice(1, 3))));

// 3) 非法坐标
send(NaN, 10); send(10, Infinity); send(undefined, 10); send('10', 20);
ok('非法坐标整帧跳过（无调度、无写入）', immediateQueue.length === 0 && writes.length === 3,
  `queued=${immediateQueue.length} writes=${writes.length}`);

// 4) 稳态节流：首帧写位后 10ms 内高频回报 5 次 → 不逐条 SetWindowPos，末尾补写到最新坐标
advance(250); // 空闲 >200ms → 新会话
send(10, 20); drainImmediates();
const baseCount = writes.length;
const baseTime = fakeNow;
let prevDt = 0;
for (const dt of [2, 4, 6, 8, 10]) {
  advance(dt - prevDt);
  prevDt = dt;
  send(100 + dt, 200 + dt * 2);
  drainImmediates();
}
ok('高频回报期间不逐条写位（稳态节流 ≤60Hz）', writes.length === baseCount && timers.size === 1,
  `writes=${writes.length - baseCount} timers=${timers.size}`);
ok('首帧写位时刻零延迟（本会话第一次 flush 即写）', writes[baseCount - 1][3] === baseTime);
advance(6); // 到 baseTime + 16ms，末尾补写触发
ok('末尾补写保证最终坐标必达 (110, 220)',
  writes.length === baseCount + 1 && writes[baseCount][1] === 110 && writes[baseCount][2] === 220,
  JSON.stringify(writes[baseCount]));

// 5) 重复坐标跳过
advance(20);
send(110, 220); drainImmediates();
ok('重复坐标不触发额外 setPosition', writes.length === baseCount + 1,
  `writes=${writes.length - baseCount}`);

// 6) 小窗吸附路径 + workArea 缓存
advance(250); // 新会话 → 缓存清空
displayCalls.length = 0;
currentDisplayIndex = 0;
send(55, 66, fakeMini); drainImmediates();
const miniFirstWrites = writes.length;
ok('小窗走 mini 吸附路径且恢复 miniSnapping=false',
  writes[miniFirstWrites - 1][0] === 'mini' && writes[miniFirstWrites - 1][1] === 55 &&
  writes[miniFirstWrites - 1][2] === 66 &&
  run.getMiniSnapping() === false && run.getMiniDragAt() > 0,
  JSON.stringify(writes[miniFirstWrites - 1]) + ' snapping=' + run.getMiniSnapping());
ok('小窗首次拖动查询 1 次 getDisplayMatching', displayCalls.length === 1, `calls=${displayCalls.length}`);
advance(20); send(56, 67, fakeMini); drainImmediates();
advance(20); send(57, 68, fakeMini); drainImmediates();
ok('一次拖动内连续帧复用 workArea 缓存（不重复 getDisplayMatching）',
  displayCalls.length === 1 && writes.length === miniFirstWrites + 2,
  `calls=${displayCalls.length} writes=${writes.length - miniFirstWrites}`);
currentDisplayIndex = 1;
advance(20); send(2600, 100, fakeMini); drainImmediates();
ok('窗口换屏时重算 getDisplayMatching', displayCalls.length === 2, `calls=${displayCalls.length}`);
advance(250); // 新拖动会话
send(2610, 110, fakeMini); drainImmediates();
ok('新拖动会话重建 workArea 缓存', displayCalls.length === 3, `calls=${displayCalls.length}`);

console.log('\n=== B. 渲染层 1:1 直发铁律 ===');
const onMoveStart = titleSrc.indexOf('const onMouseMove = async');
const onMoveEnd = titleSrc.indexOf('const onMouseUp = () => {', onMoveStart);
const onMove = titleSrc.slice(onMoveStart, onMoveEnd);
ok('渲染层 onMouseMove 直接调用 api.windowDragTo', onMove.includes('api.windowDragTo!('));
ok('渲染层无 requestAnimationFrame 合帧', !/requestAnimationFrame/.test(onMove));
ok('渲染层保留 e.buttons===0 与 restoringRef 守卫', onMove.includes('e.buttons === 0') && onMove.includes('restoringRef.current'));
ok('源码固化拖拽链路铁律注释', mainSrc.includes('拖拽链路铁律') && titleSrc.includes('拖拽链路铁律'));

console.log('\n============================================================');
console.log(`断言：${pass} 通过 / ${fail} 失败`);
if (fail) process.exitCode = 1;
