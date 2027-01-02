#!/usr/bin/env node
/**
 * verify-v3071-drag-edge.mjs — QA（严过关）独立编写的 v3.0.71 拖拽边界对抗闸门。
 *
 * 不复用 verify-v3071-drag-poll.mjs 的提取/桩逻辑，独立从 electron/main.ts 抽取
 * 「latest-wins 合帧核心 + 轮询拖动会话」真实代码，注入确定性假时钟，专打边界：
 *   E1. window-drag-start 幂等：重复 start（自愈重发）不泄漏 setInterval；
 *   E2. 心跳内（<300ms）自愈重启：旧 interval 必须被清掉，只剩 1 条；
 *   E3. 会话结束（end / 心跳丢+光标静止兜底 / 窗口销毁）后 turbo 与稳态节流必须复位（不粘滞）；
 *   E4. turbo 滞回边界：恰 2500 不进、2501 进；turbo 内恰 1500 出、1501 留；
 *   E5. 速度在死区内抖动（1800~2400）不反复切换（setInterval 重建次数为 0）；
 *   E6. 会话结束瞬间无「幽灵写位」追尾（end 后不得再写位，含已排程 setImmediate）；
 *   E7. 渲染层 0 心跳（大 DOM 长任务 / 崩溃）但光标仍动 → 会话绝不拆、窗口连续跟手；
 *       仅当「心跳已丢 AND 光标静止 >3000ms」才兜底停轮询（防渲染层崩溃+松手漂移）；
 *   E8. 会话期渲染层迟到坐标不写位，但心跳仍刷新（保活）；
 *   E9. 小窗吸附（computeMiniSnap）+ miniDragAt 在轮询路径下仍生效；
 *   E10. 无会话时稳态节流恒 16ms（v3.0.57 行为不变）；
 *   E11. 生产零开销：NY_DRAG_BENCH 未开启时不产生任何采样写盘/计时器；
 *   E12. 最大化还原路径：window-drag-start 发出前必须已确认 dragRef 仍为 true。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const mainSrc = readFileSync(resolve(ROOT, 'electron/main.ts'), 'utf8');
const titleSrc = readFileSync(resolve(ROOT, 'src/components/CustomTitleBar.tsx'), 'utf8');

let pass = 0;
let fail = 0;
const findings = [];
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};
const note = (name, cond, extra = '') => {
  // 记录但不计入失败（P2/P3 存疑项）
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { findings.push(name + (extra ? '  <<< ' + extra : '')); console.log('  NOTE  ' + name + (extra ? '  <<< ' + extra : '')); }
};

// ---------- 独立提取真实代码块 ----------
const start = mainSrc.indexOf('  const DRAG_STEADY_INTERVAL_MS = 16;');
const end = mainSrc.indexOf('  // ---------- 确认对话框', start);
if (start < 0 || end < 0) {
  console.error('提取失败：无法定位拖拽代码块');
  process.exit(2);
}
const raw = mainSrc.slice(start, end);

// 独立剥类型标注（与工程师脚本无关的等价替换集，仅剥类型不动行为）
const stripTypes = (src) => src
  .replace(/let pendingDrag: \{[^}]*\} \| null = null;/, 'let pendingDrag = null;')
  .replace(/const flushDragTo = \(\): void => \{/, 'const flushDragTo = () => {')
  .replace(/\(_e, x: number, y: number\) => \{/, '(_e, x, y) => {')
  .replace(/let lastDragWin: BrowserWindow \| null = null;/, 'let lastDragWin = null;')
  .replace(/let dragTrailTimer: NodeJS\.Timeout \| null = null;/, 'let dragTrailTimer = null;')
  .replace(/let miniDragDisplay: Electron\.Display \| null = null;/, 'let miniDragDisplay = null;')
  .replace(/let pollSession: \{[^}]*\} \| null = null;/, 'let pollSession = null;')
  .replace(/let pollTimer: NodeJS\.Timeout \| null = null;/, 'let pollTimer = null;')
  .replace(/let pollLastCursor: \{[^}]*\} \| null = null;/, 'let pollLastCursor = null;')
  .replace(/const endWindowDragSession = \(\): void => \{/, 'const endWindowDragSession = () => {')
  .replace(/const startWindowDragSession = \(win: BrowserWindow, offsetX: number, offsetY: number\): void => \{/,
    'const startWindowDragSession = (win, offsetX, offsetY) => {')
  .replace(/const pollTick = \(\): void => \{/, 'const pollTick = () => {')
  .replace(/\(e, offsetX: number, offsetY: number\) => \{/, '(e, offsetX, offsetY) => {')
  .replace(/let dragBenchTimer: NodeJS\.Timeout \| null = null;/, 'let dragBenchTimer = null;')
  .replace(/let dragBenchWin: BrowserWindow \| null = null;/, 'let dragBenchWin = null;')
  .replace(/let dragBenchSamples: Array<[^>]*> = \[\];/, 'let dragBenchSamples = [];')
  .replace(/const dragBenchEvents: Array<\{[^}]*\}> = \[\];/, 'const dragBenchEvents = [];')
  .replace(/const dragBenchIpc: Array<\{[^}]*\}> = \[\];/, 'const dragBenchIpc = [];')
  .replace(/const dragBenchTicks: number\[\] = \[\];/, 'const dragBenchTicks = [];')
  .replace(/const dragBenchWrites: number\[\] = \[\];/, 'const dragBenchWrites = [];')
  .replace(/\(_e, target\?: string\) => \{/, '(_e, target) => {')
  .replace(/\(_e, req\?: .*\) => \{/, '(_e, req) => {')
  .replace(/\bb!\./g, 'b.');

const block = stripTypes(raw);
if (/\bnumber\b\s*[),=]|:\s*(void|string|boolean)\b/.test(block.replace(/\/\/[^\n]*/g, ''))) {
  console.log('  [warn] 提取块中可能仍有 TS 语法残留（仅提示，若 new Function 成功则不影响）');
}

// ---------- 假时钟 / 桩 ----------
let fakeNow = 5000000;
const timers = new Map();
let nextTimerId = 1;
let setIntervalCalls = 0;
let setTimeoutCalls = 0;
const fakeSetTimeout = (fn, ms) => { setTimeoutCalls++; const id = nextTimerId++; timers.set(id, { fn, at: fakeNow + (ms || 0), every: 0 }); return id; };
const fakeSetInterval = (fn, ms) => { setIntervalCalls++; const id = nextTimerId++; timers.set(id, { fn, at: fakeNow + ms, every: ms }); return id; };
const fakeClear = (id) => { timers.delete(id); };
const advance = (ms) => {
  const target = fakeNow + ms;
  for (;;) {
    let next = null;
    for (const [id, t] of timers) if (t.at <= target && (!next || t.at < next.at)) next = { id, ...t };
    if (!next) break;
    timers.delete(next.id);
    fakeNow = next.at;
    // 先按事件循环语义重排下一次触发，再执行回调；回调内 clearInterval 会真正删掉它
    if (next.every > 0) timers.set(next.id, { fn: next.fn, at: next.at + next.every, every: next.every });
    next.fn();
  }
  fakeNow = target;
};
const liveIntervals = () => [...timers.values()].filter((t) => t.every > 0).length;
const liveTimeouts = () => [...timers.values()].filter((t) => t.every === 0).length;
const immediateQueue = [];
const fakeSetImmediate = (fn) => immediateQueue.push(fn);
const drainImmediates = () => { let n = 0; while (immediateQueue.length) { immediateQueue.shift()(); n++; } return n; };

let cursor = { x: 1000, y: 900 };
const writes = [];
const myNow = () => fakeNow;
const fakeWin = { isDestroyed: () => false, getBounds: () => ({ x: 0, y: 0, width: 1200, height: 800 }) };
const fakeMini = { isDestroyed: () => false, getBounds: () => ({ x: 0, y: 0, width: 340, height: 520 }) };
let miniSnapCalls = 0;
const computeMiniSnap = (b) => { miniSnapCalls++; return { x: b.x, y: b.y }; };
const safeSetPosition = (win, x, y) => writes.push([win === fakeMini ? 'mini' : 'main', x, y, fakeNow]);
const perWindow = new Map();
const fakeBrowserWindow = { fromWebContents: (sender) => sender.win };
const fakeScreen = {
  getCursorScreenPoint: () => ({ ...cursor }),
  getDisplayMatching: () => ({ bounds: { x: 0, y: 0, width: 2560, height: 1440 }, workArea: { x: 0, y: 0, width: 2560, height: 1400 } }),
};
const ipcHandlers = {};
const ipcMain = { on: (ch, fn) => { ipcHandlers[ch] = fn; }, handle: (ch, fn) => { ipcHandlers[ch] = fn; } };

const mk = () => new Function(
  'BrowserWindow', 'miniWindow', 'screen', 'computeMiniSnap', 'safeSetPosition',
  'setImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval',
  'Date', 'ipcMain', 'miniDragAt', 'miniSnapping', 'process', 'mainWindow',
  `${block}
   return {
     sessionActive: () => !!pollSession, timerLive: () => !!pollTimer,
     turbo: () => pollTurbo, steady: () => dragWriteSteadyMs,
     pending: () => pendingDrag, benchOn: () => dragBenchOn,
     benchSamples: () => dragBenchSamples.length, benchIpc: () => dragBenchIpc.length,
   };`
)(
  fakeBrowserWindow, fakeMini, fakeScreen, computeMiniSnap, safeSetPosition,
  fakeSetImmediate, fakeSetTimeout, fakeClear, fakeSetInterval, fakeClear,
  { now: myNow }, ipcMain, 0, false, process, fakeWin
);
const run = mk();
const send = (x, y, win = fakeWin) => ipcHandlers['window-drag-to']({ sender: { win } }, x, y);
const startS = (ox, oy, win = fakeWin) => ipcHandlers['window-drag-start']({ sender: { win } }, ox, oy);
const endS = () => ipcHandlers['window-drag-end']();

console.log('=== E1. start 幂等（自愈重发不泄漏 interval） ===');
startS(30, 40);
ok('首次 start 建立会话（1 条轮询 interval）', run.sessionActive() && liveIntervals() === 1, `intervals=${liveIntervals()}`);
startS(30, 40); startS(30, 40); startS(30, 40);
ok('连续 4 次 start 只保留 1 条轮询 interval（无泄漏）', liveIntervals() === 1, `intervals=${liveIntervals()}`);
ok('重复 start 不产生多余 setTimeout 拖尾', liveTimeouts() === 0, `timeouts=${liveTimeouts()}`);

console.log('\n=== E2. 心跳窗内（<300ms）自愈重启 ===');
cursor = { x: 1004, y: 900 };
advance(8); drainImmediates();
const w1 = writes.length;
ok('会话中正常写位', w1 >= 1, `writes=${w1}`);
advance(280);            // 距上次写位 288ms，仍未喂心跳（<300 未超时）
ok('288ms 无心跳但未超时：会话仍活', run.sessionActive());
startS(30, 40);          // 渲染层恢复后重发自愈
drainImmediates();
ok('自愈 start 后仍只有 1 条 interval（旧 interval 已清）', liveIntervals() === 1, `intervals=${liveIntervals()}`);
ok('自愈后仍只有 1 个轮询定时器（timerLive 且 intervals==1）', run.timerLive() && liveIntervals() === 1);

console.log('\n=== E3. 会话结束必须复位 turbo / 稳态节流 ===');
endS();
cursor = { x: 4004, y: 900 };
startS(30, 40);
advance(8); drainImmediates();           // 第 1 拍：仅建立测速基准
cursor = { x: 9004, y: 900 };
advance(8); drainImmediates();           // 第 2 拍：5000px/8ms → 进 turbo
ok('高速进 turbo（steady 4ms / turbo=true）', run.turbo() === true && run.steady() === 4,
  `turbo=${run.turbo()} steady=${run.steady()}`);
cursor = { x: 9024, y: 900 };
advance(4); drainImmediates();
endS();
ok('window-drag-end 后会话结束', !run.sessionActive() && !run.timerLive());
ok('end 后 turbo 复位且稳态节流回 16ms', run.turbo() === false && run.steady() === 16,
  `turbo=${run.turbo()} steady=${run.steady()}`);
ok('end 后无残留 interval', liveIntervals() === 0, `intervals=${liveIntervals()}`);
// 心跳丢失 + 光标静止 >3000ms 兜底结束时同样复位（仅心跳超时不拆会话）
startS(30, 40);
cursor = { x: 4004, y: 900 };
advance(8); drainImmediates();
cursor = { x: 9004, y: 900 };
advance(8); drainImmediates();
const turboAfter = run.turbo();
advance(3050); drainImmediates();
ok('心跳丢且光标静止 3050ms 结束会话', !run.sessionActive() && liveIntervals() === 0, `intervals=${liveIntervals()}`);
ok('心跳丢+静止兜底结束后 turbo / steady 同样复位', run.turbo() === false && run.steady() === 16,
  `turbo=${run.turbo()} steady=${run.steady()} (进入时 turbo=${turboAfter})`);
// 窗口销毁结束时同样复位
startS(30, 40);
advance(8); drainImmediates();
const dyingWin = { isDestroyed: () => true, getBounds: () => ({ x: 0, y: 0, width: 100, height: 100 }) };
endS();
startS(10, 10, dyingWin);
advance(8); drainImmediates();
ok('窗口销毁结束会话且不残留 interval', !run.sessionActive() && liveIntervals() === 0, `intervals=${liveIntervals()}`);
ok('销毁结束后 turbo / steady 复位', run.turbo() === false && run.steady() === 16);

console.log('\n=== E4. turbo 滞回边界 ===');
// 重置到一个干净会话
endS(); cursor = { x: 2000, y: 900 };
writes.length = 0;
startS(30, 40);
advance(8); drainImmediates();          // t0 tick：pollLastCursor = (2000,900) @T
// 恰 2500 px/s：8ms 内位移 20px
cursor = { x: 2020, y: 900 };
advance(8); drainImmediates();          // 速度 = 20/8*1000 = 2500 → 不进
ok('恰 2500 px/s 不进 turbo（严格大于）', run.turbo() === false, `turbo=${run.turbo()}`);
// 2501+: 8ms 位移 21px → 2625
cursor = { x: 2041, y: 900 };
advance(8); drainImmediates();
ok('>2500 px/s 进 turbo', run.turbo() === true && run.steady() === 4, `turbo=${run.turbo()} steady=${run.steady()}`);
// QA P3-H：turbo 内 4ms 位移 6px → 1500，单拍低不立即退出（连续 3 拍才退）
cursor = { x: 2047, y: 900 };
advance(4); drainImmediates();
ok('turbo 内恰 1500 px/s 单拍不立即退出（P3-H 去抖）', run.turbo() === true, `turbo=${run.turbo()}`);
cursor = { x: 2053, y: 900 }; advance(4); drainImmediates();
ok('turbo 内第 2 拍低速仍未退出', run.turbo() === true, `turbo=${run.turbo()}`);
cursor = { x: 2059, y: 900 }; advance(4); drainImmediates();
ok('turbo 内连续 3 拍 ≤1500 px/s 才退出（严格大于）', run.turbo() === false, `turbo=${run.turbo()}`);
// 再次进 turbo 后测 1501 以上保持
cursor = { x: 2100, y: 900 };            // 8ms 位移 41 → 5125
advance(8); drainImmediates();
ok('再次进入 turbo', run.turbo() === true);
cursor = { x: 2106, y: 900 }; advance(4); drainImmediates();
cursor = { x: 2112, y: 900 }; advance(4); drainImmediates();
cursor = { x: 2118, y: 900 }; advance(4); drainImmediates();
ok('turbo 内连续 3 拍 1500 边界退出（确认）', run.turbo() === false, `turbo=${run.turbo()}`);
cursor = { x: 2180, y: 900 };
advance(8); drainImmediates();
ok('重新进 turbo（第三轮）', run.turbo() === true);
cursor = { x: 2187, y: 900 };            // 4ms/7px = 1750 > 1500 → 保持
advance(4); drainImmediates();
ok('turbo 内 1750 px/s 保持 turbo', run.turbo() === true, `turbo=${run.turbo()}`);

console.log('\n=== E5. 死区抖动不反复重建 interval ===');
endS();
cursor = { x: 3000, y: 900 };
startS(30, 40);
advance(8); drainImmediates();
const siBefore = setIntervalCalls;
// 速度在 1800~2400 之间抖动（死区 1500~2500，抬不到 2500、落不到 1500）
for (let i = 0; i < 30; i++) {
  cursor = { x: cursor.x + (i % 2 === 0 ? 16 : 19), y: 900 };  // 8ms 位移 16/19px → 2000/2375 px/s
  advance(8); drainImmediates();
}
ok('死区内抖动 30 拍不重建 setInterval（无写位节奏振荡）', setIntervalCalls === siBefore,
  `setInterval 新增=${setIntervalCalls - siBefore}`);
ok('死区内抖动不误入 turbo', run.turbo() === false, `turbo=${run.turbo()}`);

console.log('\n=== E6. 会话结束瞬间无幽灵写位 ===');
endS();
cursor = { x: 5000, y: 700 };
startS(30, 40);
advance(8); drainImmediates();       // tick：pendingDrag 建立并 flush
const wBeforeEnd = writes.length;
// 让 tick 只把坐标写进槽但未 flush（节流窗口内），然后立刻 end
cursor = { x: 5010, y: 700 };
advance(8); drainImmediates();       // 距上次写位 8ms < 16 → 只入槽 + 排 dragTrailTimer
endS();
const wAtEnd = writes.length;
advance(40); drainImmediates();
note('end 后 dragTrailTimer 补写（末尾坐标追尾）至多 1 次且为最后目标',
  writes.length - wAtEnd <= 1,
  `end 后新增写位=${writes.length - wAtEnd} ${JSON.stringify(writes.slice(wAtEnd))}`);
note('end 后不再有连续写位（无每 tick 追尾）',
  writes.length - wAtEnd <= 1 && writes.every((w) => w[1] !== undefined));
ok('end 后轮询确已停止（无 interval 残留）', liveIntervals() === 0, `intervals=${liveIntervals()}`);

console.log('\n=== E7. 渲染层 0 心跳（长任务 / 崩溃）但光标仍动 → 会话不拆、连续跟手；静止兜底停 ===');
endS();
writes.length = 0;
cursor = { x: 100, y: 100 };
startS(20, 20);
advance(8); drainImmediates();
const wStart = writes.length;
ok('会话起始写位 1 次', wStart === 1, `writes=${wStart}`);
// 渲染层从此彻底失联（无 drag-to / 无 end），光标继续跑：会话不可拆，窗口必须连续跟手
for (let i = 0; i < 22; i++) { cursor = { x: 100 + i * 60, y: 100 + i * 30 }; advance(20); drainImmediates(); }
ok('渲染层静默 >300ms 且光标仍在动：轮询会话保持存活（不冻结）',
  run.sessionActive() && liveIntervals() === 1, `intervals=${liveIntervals()}`);
ok('渲染层静默期间窗口仍连续跟手（writes 持续增长）', writes.length > wStart + 10,
  `writes=${writes.length - wStart}`);
// 光标静止 >3000ms（渲染层崩溃 + 用户已松手）→ 兜底停轮询，防失控漂移
advance(3050); drainImmediates();
ok('心跳已丢且光标静止 >3000ms 后轮询兜底停止', !run.sessionActive() && liveIntervals() === 0, `intervals=${liveIntervals()}`);
const wStopped = writes.length;
for (let i = 0; i < 10; i++) { cursor = { x: 900 + i * 90, y: 400 + i * 40 }; advance(30); drainImmediates(); }
ok('停轮询后光标再乱跑窗口不再移动（不乱飞）', writes.length === wStopped,
  `+${writes.length - wStopped} writes`);
ok('停轮询后无 pendingDrag 残留', run.pending() === null, JSON.stringify(run.pending()));

console.log('\n=== E8. 会话期渲染层迟到坐标不写位但心跳保活 ===');
endS();
writes.length = 0;
cursor = { x: 1000, y: 1000 };
startS(30, 40);
advance(8); drainImmediates();
send(42, 42);                        // 迟到坐标（重负载下渲染层滞后）
drainImmediates();
ok('会话期渲染层迟到坐标不参与写位 (42,42)', writes.every((w) => !(w[1] === 42 && w[2] === 42)),
  JSON.stringify(writes));
ok('迟到消息仍刷新心跳（会话保活）', run.sessionActive());
// 仅靠心跳保活 500ms（>300 超时窗）
for (let i = 0; i < 10; i++) { advance(50); send(900 + i, 900); drainImmediates(); }
ok('仅心跳无光标移动也能保活 >500ms', run.sessionActive());
endS();

console.log('\n=== E9. 轮询路径下小窗吸附仍生效 ===');
endS();
miniSnapCalls = 0;
const miniWrites = [];
writes.length = 0;
cursor = { x: 500, y: 400 };
startS(20, 20, fakeMini);
advance(8); drainImmediates();
ok('小窗轮询写位走 mini 分支', writes.length >= 1 && writes[writes.length - 1][0] === 'mini',
  JSON.stringify(writes.slice(-1)));
ok('小窗轮询路径调用 computeMiniSnap（吸附守护未绕过）', miniSnapCalls >= 1, `calls=${miniSnapCalls}`);
endS();

console.log('\n=== E10. 无会话稳态节流恒 16ms（v3.0.57 行为不变） ===');
endS();
writes.length = 0;
send(300, 300); drainImmediates();
const a = writes.length;
ok('无会话首帧立即写位', a === 1 && writes[0][3] === fakeNow);
const t0 = fakeNow;
send(301, 301); drainImmediates();
send(302, 302); drainImmediates();
ok('16ms 窗口内不重复写位', writes.length === 1, `writes=${writes.length}`);
advance(16); drainImmediates();
ok('16ms 后末尾补写到最新坐标 (302,302)', writes.length === 2 && writes[1][1] === 302, JSON.stringify(writes));
// 确认节流间隔与 v3.0.57 一致：连续 3 批间隔 16ms
let cnt = 0;
for (let i = 0; i < 3; i++) { advance(16); send(400 + i, 400); drainImmediates(); cnt = writes.length; }
ok('稳态写位节奏保持 16ms（3 拍 3 次写位）', cnt === writes.length && writes.length === 5, `writes=${writes.length}`);
ok('无会话全程 steady 恒为 16', run.steady() === 16, `steady=${run.steady()}`);

console.log('\n=== E11. 生产零开销（NY_DRAG_BENCH 未开启） ===');
ok('基准仪器开关默认关闭', run.benchOn() === false);
ok('未开启时无采样数据产生', run.benchSamples() === 0 && run.benchIpc() === 0);
ok('未开启时未启动采样定时器', liveIntervals() === 0 && liveTimeouts() === 0,
  `intervals=${liveIntervals()} timeouts=${liveTimeouts()}`);
const preloadSrc = readFileSync(resolve(ROOT, 'electron/preload.ts'), 'utf8');
ok('preload 仅在 NY_DRAG_BENCH=1 时注入 dragBench 方法', /process\.env\.NY_DRAG_BENCH === '1'/.test(preloadSrc));
ok('主进程 drag-bench 采样仅在 dragBenchOn 时 push',
  !/dragBenchIpc\.push\(/.test(block.replace(/if \(dragBenchOn\) dragBenchIpc\.push\(\{ t: dragToAt, x, y \}\);/, '')) &&
  !/dragBenchWrites\.push\(/.test(block.replace(/if \(dragBenchOn\) dragBenchWrites\.push\(now\);/g, '')));

console.log('\n=== E12. 最大化还原路径的 dragRef 守卫 ===');
const pdIdx = titleSrc.indexOf('api.windowDragStart(dragOffRef.current.x, dragOffRef.current.y)');
const restoreStart = titleSrc.indexOf('const res = await api.beginMaxDragRestore');
const restoreStartCall = titleSrc.indexOf('api.windowDragStart(dragOffRef.current.x, dragOffRef.current.y)', restoreStart);
const restoreBranch = titleSrc.slice(restoreStart, restoreStartCall);
note('还原路径在发 windowDragStart 前已复核 dragRef 仍为 true（await 期间松手不得起会话）',
  /\n\s*if \(!dragRef\.current\) return;/.test(restoreBranch),
  'await 返回后直接起轮询会话，未复核 dragRef；极端时序（松手落在 IPC 往返窗口内）会残留本次手势外的空跟手');
ok('静态确认：还原路径 drag-start 位于 firstFrame 换算之后', restoreStart > 0 && restoreStartCall > restoreStart);

console.log('\n============================================================');
console.log(`断言：${pass} 通过 / ${fail} 失败`);
if (findings.length) {
  console.log(`存疑项（NOTE）${findings.length} 条：`);
  for (const f of findings) console.log('  - ' + f);
}
if (fail) process.exitCode = 1;
