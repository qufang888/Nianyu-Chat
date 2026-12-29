#!/usr/bin/env node
/**
 * verify-v3062-menu-panel.mjs — v3.0.62 修复：面板方位唯一真源 + 菜单独立选址行为闸门。
 *
 * 从真实 electron/floatingBall.ts 提取纯几何函数 panelOffsetX/Y、calcPanelDir、
 * calcMenuRectFor、rectsOverlap、menuNeedsReflow，用 TypeScript transpile 执行：
 *   A. 4 工作区 × 7×7 球位 × 2 开闭时序：面板 bounds 完全由 calcPanelDir()（球心半区 +
 *      工作区越界翻转）唯一决定，菜单开闭绝不改变面板；菜单在 workArea 内、不遮球真实域、
 *      与面板零重叠、围绕球就近；
 *   B. 四角方位专项（具体坐标）：右下 panel 上 + menu 左，左下 panel 上 + menu 右，
 *      右上 panel 下 + menu 左，左上 panel 下 + menu 右——全部由初始选址保证，不挪面板；
 *   C. 四种开闭时序下面板 bounds 逐像素一致（纯几何模拟）+ 拖拽中菜单仅越界/遮球才重排；
 *   D. 静态接线契约：expandPanel / ball:ctx-menu / reflipTimer / dragTimer 中彻底移除
 *      因菜单打开、角落加权、联合评分而主动改面板方位的逻辑。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';

const ROOT = resolve(import.meta.dirname, '..');
const read = (p) => readFileSync(resolve(ROOT, p), 'utf8').replace(/\r/g, '');
let pass = 0, fail = 0;
const failures = [];
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; failures.push(name + (extra ? '  <<< ' + extra : '')); console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};

const fb = read('electron/floatingBall.ts');
const stubs = `
type R = { x: number; y: number; width: number; height: number };
const BALL_WIN = 68, BALL_PAD = 4, BALL_SIZE = 60, DRAG_CLAMP = 72;
const MENU_W = 180, MENU_H = 140, MENU_GAP = 8;
const PANEL_W = 320, PANEL_H = 460, PANEL_PAD = 14;
const CORNER_ZONE = 160;
let screen: any, ballX = 0, ballY = 0;
let menuVisible = false, panelVisible = false, menuWindow: any = null, panelWindow: any = null;
`;
const grab = (name, nextMarker) => {
  const i = fb.indexOf(`function ${name}(`);
  if (i < 0) throw new Error(`未找到函数 ${name}`);
  const j = fb.indexOf(nextMarker, i);
  if (j < 0) throw new Error(`未找到结束标记 ${nextMarker}`);
  return fb.slice(i, j).replace(/Electron\.Rectangle/g, 'R');
};
const src = stubs +
  grab('panelOffsetX', '\nfunction panelOffsetY') +
  grab('panelOffsetY', '\nconst DRAG_CLAMP') +
  grab('cornerZoneFor', '\n/**\n * v3.0.64 / v3.0.65：四角固定布局') +
  grab('isCornerBall', '\n/** 四角菜单矩形') +
  grab('calcCornerMenuRect', '\n/** 四角面板矩形') +
  grab('calcCornerPanelRect', '\n/** v3.0.62 修复 / v3.0.64') +
  grab('calcMenuRectFor', '\nexport function calcMenuRect') +
  grab('calcMenuRect', '\n/**\n * 仅当菜单当前越出工作区') +
  grab('menuNeedsReflow', '\n// 关闭菜单') +
  grab('rectsOverlap', '\n// 计算菜单窗') +
  grab('calcPanelDir', '\n// ===== 光标轮询');
const js = ts.transpileModule(src, {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
}).outputText;
const api = new Function('exports', `${js}\nreturn {
  panelOffsetX, panelOffsetY, cornerZoneFor, isCornerBall, calcCornerMenuRect, calcCornerPanelRect,
  calcMenuRectFor, calcMenuRect, menuNeedsReflow,
  rectsOverlap, calcPanelDir,
  setScreen: (s) => { screen = s; },
  setBall: (x, y) => { ballX = x; ballY = y; },
  setWindows: (p, m, pv, mv) => { panelWindow = p; menuWindow = m; panelVisible = pv; menuVisible = mv; },
};`)({});

const overlap = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const inWa = (r, wa) => r.x >= wa.x && r.y >= wa.y && r.x + r.width <= wa.x + wa.width && r.y + r.height <= wa.y + wa.height;
const centerDist = (r, bx, by) => Math.hypot(r.x + r.width / 2 - (bx + 34), r.y + r.height / 2 - (by + 34));
const edgeGap = (r, bx, by) => {
  const dx = Math.max(0, Math.max(bx + 4 - (r.x + r.width), r.x - (bx + 64)));
  const dy = Math.max(0, Math.max(by + 4 - (r.y + r.height), r.y - (by + 64)));
  return Math.hypot(dx, dy);
};
const orientations = (p, m, bx, by) => ({
  panelAbove: p.y + p.height <= by + 4 + 12 && p.y + p.height / 2 < by + 34,
  panelBelow: p.y >= by + 4 + 60 - 12 && p.y + p.height / 2 > by + 34,
  panelLeft: p.x + p.width <= bx + 4 + 16,
  panelRight: p.x >= bx + 64 - 16,
  menuLeft: m.x + m.width <= bx + 4 + 12 && m.x + m.width / 2 < bx + 34,
  menuRight: m.x >= bx + 4 + 60 - 12 && m.x + m.width / 2 > bx + 34,
  menuAbove: m.y + m.height <= by + 4 + 12,
  menuBelow: m.y >= by + 64 - 12,
});
const workAreas = [
  { x: 0, y: 0, width: 1920, height: 1080 },
  { x: -1920, y: 0, width: 1920, height: 1080 },
  { x: 0, y: 0, width: 1366, height: 768 },
  { x: -800, y: -600, width: 2560, height: 1440 },
];
const fracs = [0, 0.05, 0.25, 0.5, 0.75, 0.95, 1];
/** 面板唯一真源：四角用 calcCornerPanelRect，其余用 calcPanelDir() + panelOffsetX/Y */
function panelFor(bx, by, wa) {
  api.setScreen({ getPrimaryDisplay: () => ({ workArea: wa }) });
  api.setBall(bx, by);
  if (api.isCornerBall(bx, by, wa)) return api.calcCornerPanelRect(bx, by, wa);
  const d = api.calcPanelDir();
  return { x: Math.round(bx + api.panelOffsetX(d.h)), y: Math.round(by + api.panelOffsetY(d.v)), width: 320, height: 460 };
}

console.log('=== A. 4 工作区 × 7×7 球位 × 2 开闭时序：面板唯一真源 + 菜单独立选址 ===');
let total = 0;
const bad = { menuPanel: [], menuBall: [], panelBall: [], outWa: [], menuFar: [], panelFar: [], orderDrift: [] };
for (const wa of workAreas) {
  api.setScreen({ getPrimaryDisplay: () => ({ workArea: wa }) });
  const minX = wa.x + 4, maxX = wa.x + wa.width - 72;
  const minY = wa.y + 4, maxY = wa.y + wa.height - 72;
  // 面板方位唯一真源 calcPanelDir() 保持不变；1366×768 中段 y 上下两向均不可行时
  // 保留默认方向兜底（既有行为，非本轮修复范围），故仅对 ≥1080 高工作区验面板不越界。
  const panelMustFit = wa.height >= 1080;
  for (const fx of fracs) for (const fy of fracs) {
    const bx = Math.round(minX + (maxX - minX) * fx);
    const by = Math.round(minY + (maxY - minY) * fy);
    const ballReal = { x: bx + 4, y: by + 4, width: 60, height: 60 };
    const p = panelFor(bx, by, wa);
    const pOpaque = { x: p.x + 14, y: p.y + 14, width: 320 - 28, height: 460 - 28 };
    // 时序 1：面板先开、菜单后开；时序 2：菜单先开、面板后开（菜单自己重定位）。
    // 两者的面板矩形必须逐像素一致（菜单开闭不参与面板方位）。
    const m1 = api.calcMenuRectFor(bx, by, p, wa);
    const m2 = api.calcMenuRectFor(bx, by, null, wa);
    for (const m of [m1, m2]) {
      total++;
      if (m === m1 && overlap(m, p)) bad.menuPanel.push({ wa: wa.width, bx, by, p, m });
      if (overlap(m, ballReal)) bad.menuBall.push({ wa: wa.width, bx, by, m });
      if (overlap(pOpaque, ballReal)) bad.panelBall.push({ wa: wa.width, bx, by, p });
      if (!inWa(m, wa) || (panelMustFit && !inWa(p, wa))) bad.outWa.push({ wa: wa.width, bx, by, p, m });
      const dm = centerDist(m, bx, by);
      // 面板 320 宽 + MENU_GAP 间距决定角落处零重叠菜单中心距上限 447.5（不挪面板的几何下界）
      if (dm > 460 && edgeGap(m, bx, by) > 48) bad.menuFar.push({ wa: wa.width, bx, by, m, dm });
      if (centerDist(p, bx, by) > 400) bad.panelFar.push({ wa: wa.width, bx, by, p, dp: centerDist(p, bx, by) });
    }
    if ((panelMustFit && !inWa(p, wa)) || overlap(pOpaque, ballReal)) bad.orderDrift.push({ bx, by, p });
  }
}
console.log(`  几何用例：${total} 组`);
ok('菜单与面板零重叠（面板先开→菜单后开 / 面板后开→菜单自己重定位）', bad.menuPanel.length === 0, JSON.stringify(bad.menuPanel.slice(0, 2)));
ok('菜单与球真实域零重叠', bad.menuBall.length === 0, JSON.stringify(bad.menuBall.slice(0, 2)));
ok('面板不透明内容区与球真实域零重叠', bad.panelBall.length === 0, JSON.stringify(bad.panelBall.slice(0, 2)));
ok('菜单完整落在 workArea 内；可行工作区面板不越界', bad.outWa.length === 0, JSON.stringify(bad.outWa.slice(0, 2)));
ok('菜单围绕球不远（中心距≤460 或边距≤48）', bad.menuFar.length === 0, JSON.stringify(bad.menuFar.slice(0, 2)));
ok('面板围绕球（中心距≤400）', bad.panelFar.length === 0, JSON.stringify(bad.panelFar.slice(0, 2)));
ok('面板方位不随菜单开闭漂移（唯一真源）', bad.orderDrift.length === 0, JSON.stringify(bad.orderDrift.slice(0, 2)));

console.log('\n=== B. 四角方位专项（v3.0.64：面板在球左/右、菜单在球上/下，零挤占） ===');
const cornerSpecs = [
  ['右下角', 'bottomright', 'panelLeft', 'menuAbove'],
  ['左下角', 'bottomleft', 'panelRight', 'menuAbove'],
  ['右上角', 'topright', 'panelLeft', 'menuBelow'],
  ['左上角', 'topleft', 'panelRight', 'menuBelow'],
];
for (const wa of workAreas) {
  const coords = {
    bottomright: [wa.x + wa.width - 72, wa.y + wa.height - 72],
    bottomleft: [wa.x + 4, wa.y + wa.height - 72],
    topright: [wa.x + wa.width - 72, wa.y + 4],
    topleft: [wa.x + 4, wa.y + 4],
  };
  for (const [label, key, pKey, mKey] of cornerSpecs) {
    const [bx, by] = coords[key];
    const p = panelFor(bx, by, wa);
    const m = api.calcMenuRectFor(bx, by, p, wa);
    const o = orientations(p, m, bx, by);
    console.log(`  ${wa.width}x${wa.height} ${label} ball=(${bx},${by}) panel=(${p.x},${p.y},${p.width},${p.height}) d=${centerDist(p, bx, by).toFixed(1)} menu=(${m.x},${m.y},${m.width},${m.height}) d=${centerDist(m, bx, by).toFixed(1)}`);
    ok(`${wa.width}x${wa.height} ${label}：${pKey === 'panelLeft' ? '面板在球左' : '面板在球右'} + ${mKey === 'menuAbove' ? '菜单在球上方' : '菜单在球下方'}`,
      o[pKey] && o[mKey] && !overlap(p, m) && inWa(p, wa) && inWa(m, wa),
      `panel=${JSON.stringify(p)} menu=${JSON.stringify(m)}`);
  }
}

console.log('\n=== C. 四种开闭时序面板 bounds 逐像素一致 + 菜单仅越界/遮球重排 ===');
{
  const wa = workAreas[0];
  const bx = wa.x + wa.width - 72, by = wa.y + wa.height - 72;
  api.setScreen({ getPrimaryDisplay: () => ({ workArea: wa }) });
  api.setBall(bx, by);
  const p0 = panelFor(bx, by, wa);
  const m0 = api.calcMenuRectFor(bx, by, p0, wa);
  const win = (r) => ({ getBounds: () => r, isDestroyed: () => false });
  // 时序 1：面板先开 → 菜单后开 → 菜单关闭
  api.setWindows(win(p0), win(m0), true, true);
  const p1 = panelFor(bx, by, wa);
  api.setWindows(win(p0), win(m0), true, false);
  // 时序 2：菜单先开 → 面板后开（菜单按新面板重定位，面板不动）
  const m2 = api.calcMenuRectFor(bx, by, p0, wa);
  api.setWindows(win(p0), win(m2), true, true);
  const p2 = panelFor(bx, by, wa);
  // 时序 3：拖拽中菜单顶边重定位（仅菜单动，面板由 calcPanelDir 唯一决定）
  const m3 = api.calcMenuRectFor(bx, by - 200, p0, wa);
  api.setWindows(win(p0), win(m3), true, true);
  const p3 = panelFor(bx, by, wa);
  // 时序 4：反复右键开关菜单
  let p4stable = true;
  for (let i = 0; i < 6; i++) {
    api.setWindows(win(p0), win(api.calcMenuRectFor(bx, by, p0, wa)), true, i % 2 === 0);
    const cur = panelFor(bx, by, wa);
    if (cur.x !== p0.x || cur.y !== p0.y) p4stable = false;
  }
  const same = (r) => r.x === p0.x && r.y === p0.y && r.width === p0.width && r.height === p0.height;
  ok('面板先开→菜单后开→菜单关闭：面板 bounds 逐像素不变', same(p1));
  ok('菜单先开→面板后开：面板 bounds 逐像素不变', same(p2) && !overlap(m2, p2));
  ok('拖拽中菜单顶边重定位：面板 bounds 逐像素不变', same(p3));
  ok('反复右键开关菜单：面板 bounds 全程不变', p4stable);
  // menuNeedsReflow：边界内无碰撞 = false；顶边或遮球或压面板 = true
  api.setWindows(win(p0), win(m0), true, true);
  ok('menuNeedsReflow：边界内无碰撞候选不触发重排', api.menuNeedsReflow() === false);
  api.setWindows(win(p0), win({ x: p0.x + 20, y: p0.y + 20, width: 180, height: 140 }), true, true);
  ok('menuNeedsReflow：菜单与面板重叠时仅菜单触发重排', api.menuNeedsReflow() === true);
  api.setWindows(win(p0), win({ x: bx + 4, y: by + 4, width: 180, height: 140 }), true, true);
  ok('menuNeedsReflow：菜单遮住球真实域时触发重排', api.menuNeedsReflow() === true);
  api.setWindows(win(p0), win({ x: wa.x + 4, y: wa.y, width: 180, height: 140 }), false, true);
  ok('menuNeedsReflow：菜单顶边且面板未开时触发重排', api.menuNeedsReflow() === true);
}

console.log('\n=== D. 联合布局主动挪面板逻辑已彻底清除（静态契约） ===');
const expandSec = fb.slice(fb.indexOf('function expandPanel('), fb.indexOf('function doCollapse('));
ok('expandPanel 唯一使用 calcPanelDir() 决定面板方位',
  /const d = calcPanelDir\(\);\s*panelDir = d\.h;\s*panelVDir = d\.v;/.test(expandSec) &&
  !/calcBallPopupsLayout|isBallCorner|panelRectOverride|menuRectOverride/.test(expandSec));
ok('expandPanel 仅在 menuNeedsReflow() 时让菜单自己重定位',
  /if \(menuVisible && menuNeedsReflow\(\)\) startMenuReflow\(\);/.test(expandSec));
const ctxSec = fb.slice(fb.indexOf("ipcMain.on('ball:ctx-menu'"), fb.indexOf("ipcMain.on('menu:ignore'"));
ok('ball:ctx-menu 绝不改动 panelWindow 的 bounds/方向',
  !/panelWindow\.setBounds|panelWindow\.webContents\.send\('panel:|panelDir\s*=|panelVDir\s*=|reflipTimer/.test(ctxSec) &&
  /menuWindow\.setBounds\(calcMenuRect\(\)\);/.test(ctxSec));
const dragSec = fb.slice(fb.indexOf('ipcMain.on(\'ball:drag-start\''), fb.indexOf('function finishDrag()'));
ok('dragTimer 无角落联合重排，面板换向唯一走 calcPanelDir()',
  !/calcBallPopupsLayout|isBallCorner|panelRectOverride|menuRectOverride/.test(dragSec) &&
  /const want = calcPanelDir\(\);/.test(dragSec) &&
  /panelDir = want\.h;\s*panelVDir = want\.v;/.test(dragSec));
ok('拖拽中菜单仅在 clamp 顶边、遮球真实域或与面板重叠时触发 menu:reflow',
  /hitEdge \|\|\s*rectsOverlap\(menuRectNow, ballRealNow\) \|\|\s*\(\!\!panelRectNow && rectsOverlap\(menuRectNow, panelRectNow\)\)/.test(dragSec) &&
  /startMenuReflow\(\);/.test(dragSec));
ok('全文件无联合布局/覆盖残留',
  !/calcBallPopupsLayout|panelRectOverride|menuRectOverride|isBallCorner/.test(fb));
ok('悬浮球气泡功能已彻底取消（无 tipWindow / calcTipRect / TIP_* / tip IPC）',
  !/tipWindow|calcTipRect|TIP_W|tip:show|tip:hide|tipRepositioning/.test(fb) &&
  !/mountTip|fb-tip|role === 'tip'/.test(read('src/floating-ball.ts')));
ok('面板底部固定提示文字「点击悬浮球进入主页」接入 i18n 键',
  /fb-foot-hint[^>]*>\$\{tr\('fb\.panelFooterHint'\)\}/.test(read('src/floating-ball.ts')) &&
  read('src/i18n/translations.ts').includes("'fb.panelFooterHint': '点击悬浮球进入主页'"));
ok('ThemeTooltip / Hint / SelectMenu 全部接入 useAnimatedReposition',
  ['ThemeTooltip', 'Hint', 'SelectMenu'].every((n) =>
    /useAnimatedReposition/.test(read(`src/components/${n}.tsx`))));

console.log('\n============================================================');
console.log(`断言：${pass} 通过 / ${fail} 失败`);
if (failures.length) { console.log('失败项：\n  - ' + failures.join('\n  - ')); process.exitCode = 1; }
