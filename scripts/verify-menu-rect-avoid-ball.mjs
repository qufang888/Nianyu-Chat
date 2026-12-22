#!/usr/bin/env node
/**
 * verify-menu-rect-avoid-ball.mjs — v3.0.34 悬浮球右键菜单贴边避让闸门。
 *
 * 行为级验证：从 electron/floatingBall.ts 抠出**真实的** rectsOverlap + calcMenuRect，
 * 经 typescript 转译后注入桩（screen / ballWindow / panelWindow / 方向状态 / 常量）真执行：
 *   A. 左上/右上/左下/右下 四种贴边 × 面板展开/收起 8 组，菜单矩形都不与球窗重叠；
 *   B. 面板不可见时按球心相对工作区中心选「球的对侧」优先（横/纵各验一组）；
 *   C. 全部候选都与球窗重叠时，兜底取与球窗重叠面积最小的候选（非第一个）；
 *   D. 静态锁定 ballRect 避让筛选与最小重叠兜底，并做可证伪性自检。
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'electron/floatingBall.ts'), 'utf8');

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

const from = src.indexOf('function rectsOverlap');
const to = src.indexOf('// 关闭菜单', from);
if (from < 0 || to < 0) throw new Error('未能从 floatingBall.ts 抠出 rectsOverlap / calcMenuRect');
const snippet = src.slice(from, to);

const ts = require('typescript');
/** 用注入桩编译真实的几何函数片段（不重实现判定逻辑） */
function compile(source) {
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    fileName: 'floatingBall.menuRect.snippet.ts',
  }).outputText;
  return new Function(
    'screen', 'ballWindow', 'panelWindow', 'panelVisible', 'panelDir', 'panelVDir',
    'ballX', 'ballY', 'BALL_WIN', 'BALL_PAD', 'MENU_GAP', 'MENU_W', 'MENU_H',
    js + '\nreturn { calcMenuRect, rectsOverlap };'
  );
}
const factory = compile(snippet);

/** 注入一组屏幕/球/面板状态，执行真实 calcMenuRect */
function run(wa, ball, panel, opts = {}) {
  const screenStub = { getPrimaryDisplay: () => ({ workArea: wa }) };
  const ballWindowStub = ball && { getBounds: () => ball, isDestroyed: () => false };
  const panelWindowStub = panel && { getBounds: () => panel, isDestroyed: () => false };
  const api = factory(
    screenStub,
    ballWindowStub,
    panelWindowStub,
    !!panel,
    opts.panelDir || 'right',
    opts.panelVDir || 'down',
    ball.x,
    ball.y,
    68, 4, 8, 180, 140
  );
  return { rect: api.calcMenuRect(), overlap: api.rectsOverlap };
}

section('0. 桩常量与源码一致（保证行为验证口径同源）');
ok(/const BALL_WIN = 68;/.test(src), 'BALL_WIN = 68');
ok(/const MENU_W = 180;/.test(src), 'MENU_W = 180');
ok(/const MENU_H = 140;/.test(src), 'MENU_H = 140');
ok(/const MENU_GAP = 8;/.test(src), 'MENU_GAP = 8');
ok(typeof factory === 'function' && typeof run({ x: 0, y: 0, width: 1920, height: 1080 },
  { x: 4, y: 4, width: 68, height: 68 }, null).rect === 'object',
'真实 calcMenuRect 片段可注入执行');

section('A. 四角贴边 × 面板展开/收起 = 8 组：菜单不得压住球窗');
const wa = { x: 0, y: 0, width: 1920, height: 1080 };
const corners = [
  ['左上', { x: 4, y: 4 }],
  ['右上', { x: 1920 - 68 - 4, y: 4 }],
  ['左下', { x: 4, y: 1080 - 68 - 4 }],
  ['右下', { x: 1920 - 68 - 4, y: 1080 - 68 - 4 }],
];
for (const [name, pos] of corners) {
  const ball = { ...pos, width: 68, height: 68 };
  for (const expanded of [false, true]) {
    const panel = expanded
      ? {
          x: Math.min(pos.x + 62, wa.width - 320 - 4),
          y: Math.min(pos.y + 62, wa.height - 460 - 4),
          width: 320,
          height: 460,
        }
      : null;
    const { rect, overlap } = run(wa, ball, panel);
    const label = `${name} / 面板${expanded ? '展开' : '收起'}`;
    ok(!overlap(rect, ball), `${label}：菜单 rect 与球 bounds 不重叠`,
      `menu=${JSON.stringify(rect)} ball=${JSON.stringify(ball)}`);
    ok(rect.x >= wa.x + 4 && rect.y >= wa.y + 4 &&
       rect.x + rect.width <= wa.x + wa.width - 4 &&
       rect.y + rect.height <= wa.y + wa.height - 4,
    `${label}：菜单 clamp 在工作区内`, JSON.stringify(rect));
  }
}

section('B. 面板不可见时优先球的对侧');
{
  const narrow = { x: 0, y: 0, width: 200, height: 800 };
  const top = run(narrow, { x: 66, y: 4, width: 68, height: 68 }, null);
  ok(top.rect.y >= 4 + 68, `球贴顶（偏下优先）：menu.y=${top.rect.y} >= 球下缘 72`,
    JSON.stringify(top.rect));
  const bottom = run(narrow, { x: 66, y: 728, width: 68, height: 68 }, null);
  ok(bottom.rect.y + bottom.rect.height <= 728,
    `球贴底（偏上优先）：menu 下缘=${bottom.rect.y + bottom.rect.height} <= 球上缘 728`,
    JSON.stringify(bottom.rect));
  const right = run(wa, { x: 1848, y: 500, width: 68, height: 68 }, null);
  ok(right.rect.x + right.rect.width <= 1848,
    `球贴右（左侧优先）：menu 右缘=${right.rect.x + right.rect.width} <= 球左缘 1848`,
    JSON.stringify(right.rect));
  const left = run(wa, { x: 4, y: 500, width: 68, height: 68 }, null);
  ok(left.rect.x >= 4 + 68,
    `球贴左（右侧优先）：menu.x=${left.rect.x} >= 球右缘 72`, JSON.stringify(left.rect));
}

section('C. 兜底：全重叠时取与球窗重叠面积最小者');
{
  // 球窗被构造成覆盖整个上部（width=1920, height=200），五个候选在 y 上都与球相交；
  // 第一个候选 y=4（重叠 140×180），下方候选 y=80（重叠 120×180）应胜出。
  const ball = { x: 4, y: 4, width: 1920, height: 200 };
  const { rect } = run(wa, ball, null);
  const area = (a, b) => Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)) *
    Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  ok(rect.y === 80, `兜底选中最小重叠候选 y=80（实得 ${rect.y}）`, JSON.stringify(rect));
  ok(area(rect, ball) < 140 * 180,
    `兜底重叠面积 ${area(rect, ball)} < 第一个候选 ${140 * 180}`, JSON.stringify(rect));
}

section('D. 静态锁定 + 可证伪性');
ok(src.includes('const ballRect = ballWindow && !ballWindow.isDestroyed() ? ballWindow.getBounds() : null;'),
  'calcMenuRect 取球窗 bounds 为 ballRect');
ok(/\(!ballRect \|\| !rectsOverlap\(rect, ballRect\)\)/.test(src),
  '候选筛选同时避开球窗与面板窗');
ok(src.includes('return ballRect && bestRect ? bestRect :'),
  '兜底改为最小重叠候选（不再固定第一个）');
ok(/const preferLeft = ballCx > wa\.x \+ wa\.width \/ 2;/.test(src) &&
   /const preferUp = ballCy > wa\.y \+ wa\.height \/ 2;/.test(src),
  '面板不可见时按球心相对工作区中心选对侧');
ok((snippet.match(/cands\.push\(/g) || []).length >= 4, '保留 4 组候选 + 兜底');
{
  // 面板展开在球右侧（远面板不参与筛选）→ 旧逻辑首选「球左侧」候选，球贴左上角时该候选压住球
  const ball = { x: 4, y: 4, width: 68, height: 68 };
  const panel = { x: 1000, y: 500, width: 320, height: 460 };
  const broken = snippet.replace(/&&\r?\n\s*\(!ballRect \|\| !rectsOverlap\(rect, ballRect\)\)/, '');
  let brokenRect = null;
  let brokenOverlap = false;
  if (broken !== snippet) {
    const api = compile(broken)(
      { getPrimaryDisplay: () => ({ workArea: wa }) },
      { getBounds: () => ball, isDestroyed: () => false },
      { getBounds: () => panel, isDestroyed: () => false },
      true, 'right', 'down', ball.x, ball.y, 68, 4, 8, 180, 140
    );
    brokenRect = api.calcMenuRect();
    brokenOverlap = api.rectsOverlap(brokenRect, ball);
  }
  ok(broken !== snippet, '可证伪：移除 ballRect 筛选后源码片段确实变化');
  ok(brokenOverlap,
    `可证伪：移除球窗避让后菜单压回球窗（rect=${JSON.stringify(brokenRect)}）`);
  const fixed = run(wa, ball, panel, { panelDir: 'right', panelVDir: 'down' });
  ok(!fixed.overlap(fixed.rect, ball),
    `对照：修复后同场景菜单避开球窗（rect=${JSON.stringify(fixed.rect)}）`);
}

console.log('\n' + '='.repeat(60));
console.log(`结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
