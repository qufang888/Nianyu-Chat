#!/usr/bin/env node
/**
 * verify-drag-latest-wins.mjs — v3.0.55 拖拽链路防回归行为闸门。
 *
 * 直接从 electron/main.ts 提取真实 window-drag-to 合帧代码，注入桩运行时执行，
 * 证明「主进程 latest-wins 合帧 + 渲染层 1:1 直发」契约成立：
 *   1. 同一事件循环批次内 N 条 IPC → 只写一次 setPosition，且为最后一次坐标；
 *   2. 绝不逐条执行旧坐标（排除 IPC 队列积压造成的拖拽延迟）；
 *   3. 首条消息以 setImmediate 调度（零 rAF 额外帧等待）；
 *   4. 小窗吸附路径（miniSnapping / computeMiniSnap / miniDragAt）完整保留；
 *   5. 非法坐标（NaN / undefined / 非数字）整帧跳过；
 *   6. CustomTitleBar.tsx 不得重新引入渲染层 rAF 合帧。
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

// 提取真实代码块（从 pendingDrag 声明到 window-drag-to handler 结束）
const start = mainSrc.indexOf('  let pendingDrag: { win: BrowserWindow; x: number; y: number } | null = null;');
const end = mainSrc.indexOf("  // ---------- 确认对话框", start);
if (start < 0 || end < 0) {
  console.error('无法定位 electron/main.ts 的 window-drag-to 合帧代码块');
  process.exit(2);
}
let block = mainSrc.slice(start, end);
// 剥离 TypeScript 类型标注（仅本块内的少量标注）
block = block
  .replace('let pendingDrag: { win: BrowserWindow; x: number; y: number } | null = null;', 'let pendingDrag = null;')
  .replace('const flushDragTo = (): void => {', 'const flushDragTo = () => {')
  .replace('(_e, x: number, y: number) => {', '(_e, x, y) => {');

console.log('=== A. 真实主进程 latest-wins 行为 ===');
const immediateQueue = [];
const fakeSetImmediate = (fn) => immediateQueue.push(fn);
const writes = [];
const fakeWin = {
  isDestroyed: () => false,
  getBounds: () => ({ x: 0, y: 0, width: 340, height: 520 }),
};
const fakeMini = {
  isDestroyed: () => false,
  getBounds: () => ({ x: 0, y: 0, width: 340, height: 520 }),
};
const state = { miniWindow: fakeMini, miniDragAt: 0, miniSnapping: false };
const fakeBrowserWindow = { fromWebContents: (sender) => sender.win };
const fakeScreen = { getDisplayMatching: () => ({ workArea: { x: 0, y: 0, width: 2560, height: 1440 } }) };
const safeSetPosition = (win, x, y) => writes.push([win === fakeMini ? 'mini' : 'main', x, y]);
const computeMiniSnap = (b, wa) => ({ x: b.x, y: b.y }); // 恒等桩，专注验证合帧次数
const ipcHandlers = {};
const ipcMain = { on: (ch, fn) => { ipcHandlers[ch] = fn; } };

const run = new Function(
  'BrowserWindow', 'miniWindow', 'screen', 'computeMiniSnap', 'safeSetPosition',
  'setImmediate', 'ipcMain', 'miniDragAt', 'miniSnapping',
  `${block}\nreturn { getMiniDragAt: () => miniDragAt, getMiniSnapping: () => miniSnapping };`
)(
  fakeBrowserWindow, fakeMini, fakeScreen, computeMiniSnap, safeSetPosition,
  fakeSetImmediate, ipcMain, 0, false
);
ok('已注册 window-drag-to 处理器', typeof ipcHandlers['window-drag-to'] === 'function');
ok('代码使用 setImmediate 调度（零 rAF 额外帧等待）', block.includes('setImmediate(flushDragTo)'));
ok('代码保留 latest-wins 单槽 pendingDrag', block.includes('pendingDrag = { win, x, y }'));

const send = (x, y, win = fakeWin) => ipcHandlers['window-drag-to']({ sender: { win } }, x, y);
// 模拟主线程繁忙期间积压 50 条坐标（100..149）
for (let i = 100; i < 150; i++) send(i, i * 2);
ok('50 条积压消息只调度了 1 次 flush', immediateQueue.length === 1, `queued=${immediateQueue.length}`);
ok('flush 前零次原生 setPosition（无旧坐标逐条执行）', writes.length === 0, `writes=${writes.length}`);
immediateQueue.shift()();
ok('flush 后只写 1 次 setPosition', writes.length === 1, `writes=${writes.length}`);
ok('写入的是最后到达坐标 (149, 298)', writes[0][1] === 149 && writes[0][2] === 298, JSON.stringify(writes[0]));

// 下一批次：连续两帧独立 flush
send(200, 400); send(201, 402);
immediateQueue.shift()();
send(300, 600);
immediateQueue.shift()();
ok('两个独立批次分别写最新坐标', writes.length === 3 && writes[1][1] === 201 && writes[2][1] === 300, JSON.stringify(writes));

// 非法坐标
send(NaN, 10); send(10, Infinity); send(undefined, 10); send('10', 20);
ok('非法坐标整帧跳过（无调度、无写入）', immediateQueue.length === 0 && writes.length === 3,
  `queued=${immediateQueue.length} writes=${writes.length}`);

// 小窗吸附路径
send(55, 66, fakeMini);
immediateQueue.shift()();
ok('小窗走 mini 吸附路径且恢复 miniSnapping=false',
  writes.length === 4 && writes[3][0] === 'mini' && writes[3][1] === 55 && writes[3][2] === 66 &&
  run.getMiniSnapping() === false && run.getMiniDragAt() > 0,
  JSON.stringify(writes[3]) + ' snapping=' + run.getMiniSnapping());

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
