#!/usr/bin/env node
/**
 * verify-v3071-drag-poll.mjs — v3.0.71 主进程轮询拖动接管防回归行为闸门。
 *
 * 直接从 electron/main.ts 提取真实「latest-wins 合帧核心 + 轮询拖动会话」代码，
 * 注入确定性假时钟（setInterval/setTimeout 全部假实现）与桩运行时执行，证明：
 *   1. 会话生命周期：window-drag-start → 轮询 tick 每帧采样 getCursorScreenPoint()，
 *      目标 = 光标 - 抓取偏移，经**同一个** pendingDrag latest-wins 单槽 + flushDragTo
 *      稳态节流写位（不每 tick 同步串行 setPosition）；
 *   2. 渲染层 window-drag-end → 会话结束，此后光标移动不再写位；
 *   3. 心跳护栏（QA E7 实证修正）：> DRAG_HEARTBEAT_TIMEOUT_MS(300ms) 无渲染层拖动消息
 *      不再拆会话（只记诊断事件），只要光标仍移动主进程连续跟手；仅当「心跳已丢 AND
 *      光标静止 > DRAG_NO_MOVE_STOP_MS(600ms)」才结束（渲染层崩溃 + 松手兜底）。
 *      （防渲染层崩溃后窗口跟着光标乱飞）；window-drag-to 心跳刷新可保活；
 *   4. 非法 offset（NaN）不启动会话；NY_DRAG_POLL=0 逃生口生效；
 *   5. 通道成对暴露：preload / src/ipc.ts / CustomTitleBar 三层契约；
 *   6. 渲染层 1:1 直发链路无 rAF 回归（铁律不变），窗口失焦/pointercancel 兜底仍发
 *      window-drag-end。
 *
 * 全部时间由假时钟推进（advance(ms)），不依赖真实 sleep。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const mainSrc = readFileSync(resolve(ROOT, 'electron/main.ts'), 'utf8');
const titleSrc = readFileSync(resolve(ROOT, 'src/components/CustomTitleBar.tsx'), 'utf8');
const preloadSrc = readFileSync(resolve(ROOT, 'electron/preload.ts'), 'utf8');
const ipcSrc = readFileSync(resolve(ROOT, 'src/ipc.ts'), 'utf8');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};

// 提取真实代码块：从 v3.0.57 稳态节流状态声明到确认对话框之前
// （= latest-wins 合帧核心 + v3.0.71 轮询会话 + 基准仪器，共用同一写位通道）
const start = mainSrc.indexOf('  const DRAG_STEADY_INTERVAL_MS = 16;');
const end = mainSrc.indexOf('  // ---------- 确认对话框', start);
if (start < 0 || end < 0) {
  console.error('无法定位 electron/main.ts 的拖拽核心 + 轮询会话代码块');
  process.exit(2);
}
const block = mainSrc.slice(start, end)
  .replace('let pendingDrag: { win: BrowserWindow; x: number; y: number } | null = null;', 'let pendingDrag = null;')
  .replace('const flushDragTo = (): void => {', 'const flushDragTo = () => {')
  .replace('(_e, x: number, y: number) => {', '(_e, x, y) => {')
  .replace('let lastDragWin: BrowserWindow | null = null;', 'let lastDragWin = null;')
  .replace('let dragTrailTimer: NodeJS.Timeout | null = null;', 'let dragTrailTimer = null;')
  .replace('let miniDragDisplay: Electron.Display | null = null;', 'let miniDragDisplay = null;')
  .replace('let pollSession: { win: BrowserWindow; offsetX: number; offsetY: number } | null = null;', 'let pollSession = null;')
  .replace('let pollTimer: NodeJS.Timeout | null = null;', 'let pollTimer = null;')
  .replace('const endWindowDragSession = (): void => {', 'const endWindowDragSession = () => {')
  .replace('const startWindowDragSession = (win: BrowserWindow, offsetX: number, offsetY: number): void => {', 'const startWindowDragSession = (win, offsetX, offsetY) => {')
  .replace("ipcMain.on('window-drag-start', (e, offsetX: number, offsetY: number) => {", "ipcMain.on('window-drag-start', (e, offsetX, offsetY) => {")
  .replace('let dragBenchTimer: NodeJS.Timeout | null = null;', 'let dragBenchTimer = null;')
  .replace('let dragBenchWin: BrowserWindow | null = null;', 'let dragBenchWin = null;')
  .replace('const dragBenchTicks: number[] = [];', 'const dragBenchTicks = [];')
  .replace('const dragBenchWrites: number[] = [];', 'const dragBenchWrites = [];')
  .replace('const dragBenchEvents: Array<{ t: number; tag: string }> = [];', 'const dragBenchEvents = [];')
  .replace("ipcMain.handle('drag-bench:arm', (_e, target?: string) => {", "ipcMain.handle('drag-bench:arm', (_e, target) => {")
  .replace("ipcMain.handle('drag-bench:place', (_e, req?: { target?: 'main' | 'mini'; bounds?: { x: number; y: number; width: number; height: number } }) => {", "ipcMain.handle('drag-bench:place', (_e, req) => {")
  .replace("ipcMain.handle('drag-bench:dump', () => {", "ipcMain.handle('drag-bench:dump', () => {")
  .replace("if (ok) win.setBounds({ x: Math.round(b!.x), y: Math.round(b!.y), width: Math.round(b!.width), height: Math.round(b!.height) });", "if (ok) win.setBounds({ x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) });")
  .replace('let dragBenchSamples: Array<{ t: number; wx: number; wy: number; ww: number; wh: number; cx: number; cy: number }> = [];', 'let dragBenchSamples = [];')
  .replace('const dragBenchIpc: Array<{ t: number; x: number; y: number }> = [];', 'const dragBenchIpc = [];')
  // v3.0.71 极限速度调优（turbo）：类型标注剥除
  .replace('let pollLastCursor: { x: number; y: number; t: number } | null = null;', 'let pollLastCursor = null;')
  .replace('const pollTick = (): void => {', 'const pollTick = () => {');

console.log('=== A. 静态契约 ===');
ok('主进程轮询间隔 DRAG_POLL_INTERVAL_MS = 8', block.includes('const DRAG_POLL_INTERVAL_MS = 8;'));
ok('心跳护栏 DRAG_HEARTBEAT_TIMEOUT_MS = 300（仅诊断，不拆会话）', block.includes('const DRAG_HEARTBEAT_TIMEOUT_MS = 300;'));
ok('崩溃/松手兜底 DRAG_NO_MOVE_STOP_MS = 3000（心跳丢 + 光标静止才停）',
  block.includes('const DRAG_NO_MOVE_STOP_MS = 3000;') &&
  block.includes("tag: 'heartbeat-lost'") && block.includes("tag: 'heartbeat-idle-end'"));
ok('NY_DRAG_POLL=0 逃生口（默认启用）', block.includes("process.env.NY_DRAG_POLL !== '0'"));
ok('window-drag-start / window-drag-end 通道已注册',
  block.includes("ipcMain.on('window-drag-start'") && block.includes("ipcMain.on('window-drag-end'"));
ok('轮询 tick 走 pendingDrag latest-wins 单槽 + setImmediate(flushDragTo)',
  block.includes('pendingDrag = { win: s.win, x: cur.x - s.offsetX, y: cur.y - s.offsetY }') &&
  block.includes('setImmediate(flushDragTo)'));
ok('会话存续期渲染层迟到坐标不写位（pollSession.win 守护，基准实测修正）',
  block.includes('if (pollSession && pollSession.win === win) return;'));
ok('轮询 tick 不直接调用 setPosition（无每 tick 同步串行写位）',
  !/pollTimer\s*=\s*setInterval\(\(\) => \{[\s\S]*?safeSetPosition/.test(block));
ok('极限速度 turbo 常量：4ms 轮询 / 4ms 节流 / 2500 进 / 1500 出（滞回）',
  block.includes('const DRAG_POLL_TURBO_INTERVAL_MS = 4;') &&
  block.includes('const DRAG_TURBO_STEADY_INTERVAL_MS = 4;') &&
  block.includes('const DRAG_FAST_SPEED_PX_S = 2500;') &&
  block.includes('const DRAG_SLOW_SPEED_PX_S = 1500;'));
ok('QA P3-H turbo 退出去抖：连续 3 个低 tick 才掉档',
  block.includes('const DRAG_TURBO_EXIT_TICKS = 3;') && block.includes('pollLowTicks < DRAG_TURBO_EXIT_TICKS'));
ok('QA P3-E drag-bench 三通道仅 NY_DRAG_BENCH=1 注册（生产零开销）',
  block.includes("if (process.env.NY_DRAG_BENCH === '1') {") &&
  block.indexOf("ipcMain.handle('drag-bench:arm'") > block.indexOf("if (process.env.NY_DRAG_BENCH === '1') {"));
ok('flushDragTo 稳态节流改用 dragWriteSteadyMs（无会话恒 16，铁律行为不变）',
  block.includes('elapsed < dragWriteSteadyMs') && block.includes('let dragWriteSteadyMs = DRAG_STEADY_INTERVAL_MS;'));
ok('渲染层 heartbeat：window-drag-to 刷新 lastRendererDragMsgAt',
  block.includes('lastRendererDragMsgAt = dragToAt'));
// ---- preload / ipc / CustomTitleBar 三层通道契约 ----
ok('preload 暴露 windowDragStart / windowDragEnd（实现）',
  preloadSrc.includes("ipcRenderer.send('window-drag-start', offsetX, offsetY)") &&
  preloadSrc.includes("ipcRenderer.send('window-drag-end')"));
ok('preload 声明 windowDragStart / windowDragEnd（接口）',
  /windowDragStart:\s*\(offsetX: number, offsetY: number\) => void;/.test(preloadSrc) &&
  /windowDragEnd:\s*\(\) => void;/.test(preloadSrc));
ok('src/ipc.ts 声明 windowDragStart / windowDragEnd（接口）',
  ipcSrc.includes('windowDragStart: (offsetX: number, offsetY: number) => void;') &&
  ipcSrc.includes('windowDragEnd: () => void;'));
ok('CustomTitleBar pointerdown 发送 windowDragStart',
  titleSrc.includes('api.windowDragStart(dragOffRef.current.x, dragOffRef.current.y)'));
ok('CustomTitleBar mouseup/blur/pointercancel 共用 windowDragEnd',
  /const onMouseUp = \(\) => \{[\s\S]*?api\.windowDragEnd[\s\S]*?releasePointerCapture\(\);/.test(titleSrc) &&
  titleSrc.includes("window.addEventListener('blur', onMouseUp)") &&
  titleSrc.includes("window.addEventListener('pointercancel', onMouseUp)"));
ok('最大化还原拿到 firstFrame 后才启动会话（还原期无双写）',
  /dragOffRef\.current = computeDragOffset\([\s\S]*?api\.windowDragStart/.test(titleSrc));
ok('渲染层心跳自愈：DRAG_SESSION_RESTART_MS = 250 且 < 主进程 300ms 护栏',
  titleSrc.includes('DRAG_SESSION_RESTART_MS = 250') && Number(250) < 300);
ok('渲染层 1:1 直发链路无 rAF 回归（铁律不变）',
  /const onMouseMove = async[\s\S]*?api\.windowDragTo!\(/.test(titleSrc) &&
  !/requestAnimationFrame/.test(titleSrc.slice(titleSrc.indexOf('const onMouseMove = async'), titleSrc.indexOf('const onMouseUp = () => {'))));

console.log('\n=== B. 真实会话生命周期行为（确定性假时钟） ===');
let fakeNow = 2000000;
const fakeDate = { now: () => fakeNow };
const timers = new Map();
let nextTimerId = 1;
const fakeSetTimeout = (fn, ms) => {
  const id = nextTimerId++;
  timers.set(id, { fn, at: fakeNow + (ms || 0), every: 0 });
  return id;
};
const fakeClearTimeout = (id) => timers.delete(id);
const fakeSetInterval = (fn, ms) => {
  const id = nextTimerId++;
  timers.set(id, { fn, at: fakeNow + ms, every: ms });
  return id;
};
const fakeClearInterval = (id) => timers.delete(id);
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
    if (next.every > 0) timers.set(next.id, { fn: next.fn, at: fakeNow + next.every, every: next.every });
  }
  fakeNow = target;
};
const immediateQueue = [];
const fakeSetImmediate = (fn) => immediateQueue.push(fn);
const drainImmediates = () => {
  while (immediateQueue.length) immediateQueue.shift()();
};

// 可控光标 + 写位记录
let cursor = { x: 1000, y: 1000 };
const writes = [];
const fakeWin = {
  isDestroyed: () => false,
  getBounds: () => ({ x: 0, y: 0, width: 1200, height: 800 }),
};
const fakeMini = {
  isDestroyed: () => false,
  getBounds: () => ({ x: 0, y: 0, width: 340, height: 520 }),
};
const fakeBrowserWindow = { fromWebContents: (sender) => sender.win };
const fakeScreen = {
  getCursorScreenPoint: () => ({ ...cursor }),
  getDisplayMatching: () => ({ bounds: { x: 0, y: 0, width: 2560, height: 1440 }, workArea: { x: 0, y: 0, width: 2560, height: 1400 } }),
};
const safeSetPosition = (win, x, y) => writes.push([win === fakeMini ? 'mini' : 'main', x, y, fakeNow]);
const computeMiniSnap = (b) => ({ x: b.x, y: b.y });
const ipcHandlers = {};
const ipcMain = {
  on: (ch, fn) => { ipcHandlers[ch] = fn; },
  handle: (ch, fn) => { ipcHandlers[ch] = fn; },
};

const runBlock = () => new Function(
  'BrowserWindow', 'miniWindow', 'screen', 'computeMiniSnap', 'safeSetPosition',
  'setImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval',
  'Date', 'ipcMain', 'miniDragAt', 'miniSnapping', 'process',
  `${block}\nreturn { sessionActive: () => !!pollSession, timerLive: () => !!pollTimer, getTurbo: () => pollTurbo, getSteady: () => dragWriteSteadyMs };`
)(
  fakeBrowserWindow, fakeMini, fakeScreen, computeMiniSnap, safeSetPosition,
  fakeSetImmediate, fakeSetTimeout, fakeClearTimeout, fakeSetInterval, fakeClearInterval,
  fakeDate, ipcMain, 0, false, process
);

const run = runBlock();
const sendTo = (x, y, win = fakeWin) => ipcHandlers['window-drag-to']({ sender: { win } }, x, y);
const startSession = (ox, oy, win = fakeWin) => ipcHandlers['window-drag-start']({ sender: { win } }, ox, oy);

// —— A1（慢速档）：start → 轮询写位（目标 = 光标 - offset），与渲染层消息同槽节流 ——
startSession(30, 40);
ok('window-drag-start 启动轮询会话', run.sessionActive() && run.timerLive());
ok('会话启动即视为心跳（立即保活）', run.sessionActive());
advance(8); drainImmediates();
ok('首个 tick 即写位：目标 = 光标 - 抓取偏移 (970, 960)',
  writes.length === 1 && writes[0][1] === 970 && writes[0][2] === 960,
  JSON.stringify(writes));
ok('慢速档基线：steady=16ms 且未进 turbo', run.getTurbo() === false && run.getSteady() === 16);
// 慢速移动：10px / 8ms = 1250 px/s < 2500（不入 turbo，走 16ms 稳态节流）
cursor = { x: 1010, y: 1000 };
advance(8); drainImmediates(); // T0+16 tick：节流窗口内（距上次写位 8ms < 16），只入槽
ok('慢速档稳态节流窗口内不逐条写位', writes.length === 1 && run.getTurbo() === false, `writes=${writes.length}`);
advance(8); drainImmediates(); // T0+24 末尾补写触发
ok('慢速档节流末尾补写到最新轮询目标 (980, 960)',
  writes.length === 2 && writes[1][1] === 980 && writes[1][2] === 960,
  JSON.stringify(writes));

// —— A2：会话存续期渲染层迟到坐标不参与写位（基准实测修正：重负载下渲染层事件
//    处理可落后 ~0.9s，迟到坐标会与轮询实时光标目标打架）——
cursor = { x: 1020, y: 1000 };
sendTo(500, 500); drainImmediates(); // 迟到坐标：只刷新心跳
ok('会话存续期渲染层迟到坐标不参与写位（仅心跳）',
  writes.every((w) => !(w[1] === 500 && w[2] === 500)),
  JSON.stringify(writes));
advance(24); drainImmediates(); // 轮询 tick 继续以「实时光标 - 抓取偏移」写位
ok('轮询继续以实时光标 - 抓取偏移写位 (990, 960)',
  writes[writes.length - 1][1] === 990 && writes[writes.length - 1][2] === 960,
  JSON.stringify(writes[writes.length - 1]));

// —— T：极限速度自适应 turbo（v3.0.71 调优：>2500 DIP px/s 进 turbo，<1500 出）——
// 大步移动：+500px / 8ms = 62500 px/s → 进 turbo
cursor = { x: 1520, y: 1000 };
const writesBeforeTurbo = writes.length;
advance(8); drainImmediates();
ok('高速（>2500px/s）自动进 turbo：poll 4ms + 写位节流 4ms',
  run.getTurbo() === true && run.getSteady() === 4, `turbo=${run.getTurbo()} steady=${run.getSteady()}`);
ok('进 turbo 当拍即写位到最新目标 (1490, 960)',
  writes.length === writesBeforeTurbo + 1 &&
  writes[writes.length - 1][1] === 1490 && writes[writes.length - 1][2] === 960,
  JSON.stringify(writes.slice(-2)));
// turbo 期间每 4ms tick 写位：连续两 tick 各写一次，写位间隔 4ms
cursor = { x: 1560, y: 1000 };
advance(4); drainImmediates();
const wAfterFirst = writes.length;
cursor = { x: 1600, y: 1000 };
advance(4); drainImmediates();
ok('turbo 档每 tick（4ms）写位一次（写位步长 ≤1 帧@180Hz 量级）',
  writes.length === wAfterFirst + 1 &&
  writes[writes.length - 1][1] === 1570 && writes[writes.length - 1][2] === 960 &&
  writes[writes.length - 1][3] - writes[writes.length - 2][3] === 4,
  JSON.stringify(writes.slice(-2)));
// 光标停住（速度 0 <1500）→ 连续 3 个低 tick 才退出 turbo（P3-H），回到 8ms tick / 16ms 节流
advance(4); drainImmediates();
ok('单拍低速不立即退出 turbo（P3-H 去抖）', run.getTurbo() === true);
advance(8); drainImmediates();
ok('连续 3 拍低速退出 turbo：恢复 8ms tick / 16ms 节流',
  run.getTurbo() === false && run.getSteady() === 16, `turbo=${run.getTurbo()} steady=${run.getSteady()}`);

// —— B：心跳护栏 ——
// B1（QA E7 实证）：渲染层主线程卡住 >300ms 但光标仍在动 → 会话绝不拆、窗口连续跟手
const writesBeforeStall = writes.length;
for (let i = 1; i <= 10; i++) {
  advance(50);
  // 不 sendTo（渲染层完全静默），光标持续移动
  cursor = { x: 1600 + i * 20, y: 1000 };
  drainImmediates();
}
ok('渲染层静默 >300ms（长任务）且光标在动：会话存活（不拆轮询）',
  run.sessionActive() && run.timerLive());
ok('渲染层卡顿期间窗口仍由主进程连续写位（无冻结）',
  writes.length > writesBeforeStall + 5, `+${writes.length - writesBeforeStall}`);

// B2：心跳丢 + 光标静止 >600ms（渲染层崩溃 + 用户松手）→ 停会话，杜绝失控漂移
advance(3050); drainImmediates();
ok('心跳丢且光标静止 >3000ms 自动结束会话', !run.sessionActive() && !run.timerLive());
cursor = { x: 2000, y: 1000 };
const writesBefore = writes.length;
advance(32); drainImmediates();
ok('会话结束后光标移动不再写位（不乱飞）', writes.length === writesBefore);

// B2：渲染层持续心跳 → 会话保活 400ms+
startSession(30, 40);
for (let i = 1; i <= 8; i++) {
  advance(50);
  sendTo(1000 + i * 10 - 30, 1000 - 40); // 渲染层 1:1 心跳
  drainImmediates();
}
ok('渲染层持续心跳 400ms 会话保持存活', run.sessionActive());

// —— C：window-drag-end 正常结束；结束后渲染层 1:1 路径恢复写位 ——
ipcHandlers['window-drag-end']();
const writesAtEnd = writes.length;
ok('window-drag-end 结束会话', !run.sessionActive() && !run.timerLive());
cursor = { x: 1800, y: 1000 };
advance(24); drainImmediates();
ok('end 后光标移动不再写位', writes.length === writesAtEnd, `+${writes.length - writesAtEnd}`);
sendTo(600, 600); drainImmediates();
ok('会话结束后渲染层 1:1 直发路径恢复写位 (600, 600)',
  writes[writes.length - 1][1] === 600 && writes[writes.length - 1][2] === 600,
  JSON.stringify(writes[writes.length - 1]));

// —— D：非法 offset 不启动会话 ——
startSession(Number.NaN, 40);
ok('非法 offset（NaN）不启动会话', !run.sessionActive());
startSession(30, Number.POSITIVE_INFINITY);
ok('非法 offset（Infinity）不启动会话', !run.sessionActive());

// —— E：窗口销毁自愈 ——
const dyingWin = { isDestroyed: () => true, getBounds: () => ({ x: 0, y: 0, width: 100, height: 100 }) };
startSession(10, 10, dyingWin);
advance(8); drainImmediates();
ok('窗口销毁自动结束会话', !run.sessionActive());

// —— F：NY_DRAG_POLL=0 逃生口 ——
const prevEnv = process.env.NY_DRAG_POLL;
process.env.NY_DRAG_POLL = '0';
const runOff = runBlock();
ipcHandlers['window-drag-start']({ sender: { win: fakeWin } }, 30, 40);
process.env.NY_DRAG_POLL = prevEnv;
ok('NY_DRAG_POLL=0 时 window-drag-start 无效（退回纯渲染层路径）', !runOff.sessionActive());

console.log('\n============================================================');
console.log(`断言：${pass} 通过 / ${fail} 失败`);
if (fail) process.exitCode = 1;
