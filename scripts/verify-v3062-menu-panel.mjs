#!/usr/bin/env node
/**
 * verify-v3062-menu-panel.mjs — v3.0.62 面板+菜单联合布局行为闸门。
 *
 * 从真实 electron/floatingBall.ts 提取纯函数 calcBallPopupsLayout 并用 TypeScript 编译器
 * transpile 执行，全量遍历 4 种工作区 × 7×7 球位（含四角与贴边）× 3 种开闭时序，断言：
 *   panelRect / menuRect 完整在 workArea 内；
 *   两者与球真实域（BALL_PAD 内缩 60x60）零重叠；两者相互零重叠；
 *   菜单中心距球心 ≤220 或菜单边与球边间距 ≤48；面板中心距球心 ≤400。
 * 专门断言四角方位：右下 panel 上 + menu 左，左下 panel 上 + menu 右，
 * 右上 panel 下 + menu 左，左上 panel 下 + menu 右；并打印四角具体坐标。
 * 另静态断言联合布局接线、两阶段换向、气泡移除与面板底部提示。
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
const BALL_WIN = 68, BALL_PAD = 4, BALL_SIZE = 60;
const MENU_W = 180, MENU_H = 140, MENU_GAP = 8;
const PANEL_W = 320, PANEL_H = 460, PANEL_PAD = 14;
function panelOffsetX(h) { return h === 'right' ? 62 : -304; }
function panelOffsetY(v) { return v === 'down' ? 62 : -454; }
function calcMenuRectFor(bx, by, pr, wa) { return { x: wa.x + 4, y: wa.y + 4, width: MENU_W, height: MENU_H }; }
`;
const grab = (name, nextMarker) => {
  const i = fb.indexOf(`function ${name}(`);
  const j = fb.indexOf(nextMarker, i);
  return fb.slice(i, j).replace(/Electron\.Rectangle/g, 'R');
};
const src = stubs + grab('calcBallPopupsLayout', '\nexport function calcMenuRect(');
const js = ts.transpileModule(src, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText;
const { calcBallPopupsLayout } = new Function('exports', `${js}\nreturn { calcBallPopupsLayout };`)({});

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
  menuLeft: m.x + m.width <= bx + 4 + 12 && m.x + m.width / 2 < bx + 34,
  menuRight: m.x >= bx + 4 + 60 - 12 && m.x + m.width / 2 > bx + 34,
});

console.log('=== A. 4 工作区 × 7×7 球位 × 3 开闭时序联合布局全量模糊测试 ===');
const workAreas = [
  { x: 0, y: 0, width: 1920, height: 1080 },
  { x: -1920, y: 0, width: 1920, height: 1080 },
  { x: 0, y: 0, width: 1366, height: 768 },
  { x: -800, y: -600, width: 2560, height: 1440 },
];
const fracs = [0, 0.05, 0.25, 0.5, 0.75, 0.95, 1];
let total = 0;
const bad = { menuPanel: [], menuBall: [], panelBall: [], outWa: [], menuFar: [], panelFar: [] };
for (const wa of workAreas) {
  const minX = wa.x + 4, maxX = wa.x + wa.width - 72;
  const minY = wa.y + 4, maxY = wa.y + wa.height - 72;
  for (const fx of fracs) for (const fy of fracs) {
    const bx = Math.round(minX + (maxX - minX) * fx);
    const by = Math.round(minY + (maxY - minY) * fy);
    const ballReal = { x: bx + 4, y: by + 4, width: 60, height: 60 };
    // 3 种开闭时序均汇入联合布局：先菜单后面板 / 先面板后菜单 / 两者同时
    for (const opts of [{ menuVisible: true }, { menuVisible: false }, { menuVisible: true, panelVisible: true }]) {
      const { panelRect: p, menuRect: m } = calcBallPopupsLayout(bx, by, wa, opts);
      total++;
      if (overlap(p, m)) bad.menuPanel.push({ wa: wa.width, bx, by, p, m });
      if (overlap(m, ballReal)) bad.menuBall.push({ wa: wa.width, bx, by, m });
      if (overlap(p, ballReal)) bad.panelBall.push({ wa: wa.width, bx, by, p });
      if (!inWa(p, wa) || !inWa(m, wa)) bad.outWa.push({ wa: wa.width, bx, by, p, m });
      const dm = centerDist(m, bx, by);
      if (dm > 220 && edgeGap(m, bx, by) > 48) bad.menuFar.push({ wa: wa.width, bx, by, m, dm });
      if (centerDist(p, bx, by) > 400) bad.panelFar.push({ wa: wa.width, bx, by, p, dp: centerDist(p, bx, by) });
    }
  }
}
console.log(`  联合布局用例：${total} 组`);
ok('菜单与面板零重叠（全部时序/工作区/球位）', bad.menuPanel.length === 0, JSON.stringify(bad.menuPanel.slice(0, 2)));
ok('菜单与球真实域零重叠', bad.menuBall.length === 0, JSON.stringify(bad.menuBall.slice(0, 2)));
ok('面板与球真实域零重叠', bad.panelBall.length === 0, JSON.stringify(bad.panelBall.slice(0, 2)));
ok('菜单与面板完整落在 workArea 内', bad.outWa.length === 0, JSON.stringify(bad.outWa.slice(0, 2)));
ok('菜单未远离球（中心距≤220 或边距≤48）', bad.menuFar.length === 0, JSON.stringify(bad.menuFar.slice(0, 2)));
ok('面板未远离球（中心距≤400）', bad.panelFar.length === 0, JSON.stringify(bad.panelFar.slice(0, 2)));

console.log('\n=== B. 四角方位专项（具体坐标） ===');
const cornerSpecs = [
  ['右下角', 'bottomright', 'panelAbove', 'menuLeft'],
  ['左下角', 'bottomleft', 'panelAbove', 'menuRight'],
  ['右上角', 'topright', 'panelBelow', 'menuLeft'],
  ['左上角', 'topleft', 'panelBelow', 'menuRight'],
];
for (const wa of workAreas) {
  const coords = { bottomright: [wa.x + wa.width - 72, wa.y + wa.height - 72],
    bottomleft: [wa.x + 4, wa.y + wa.height - 72],
    topright: [wa.x + wa.width - 72, wa.y + 4],
    topleft: [wa.x + 4, wa.y + 4] };
  for (const [label, key, pKey, mKey] of cornerSpecs) {
    const [bx, by] = coords[key];
    const { panelRect: p, menuRect: m } = calcBallPopupsLayout(bx, by, wa, { menuVisible: true });
    const o = orientations(p, m, bx, by);
    console.log(`  ${wa.width}x${wa.height} ${label} ball=(${bx},${by}) panel=(${p.x},${p.y},${p.width},${p.height}) d=${centerDist(p, bx, by).toFixed(1)} menu=(${m.x},${m.y},${m.width},${m.height}) d=${centerDist(m, bx, by).toFixed(1)}`);
    const feasible = wa.width >= 1600 && wa.height >= 900;
    ok(`${wa.width}x${wa.height} ${label}：${pKey === 'panelAbove' ? '面板在上' : '面板在下'} + ${mKey === 'menuLeft' ? '菜单在左' : '菜单在右'}`,
      o[pKey] && o[mKey] && !overlap(p, m) && inWa(p, wa) && inWa(m, wa),
      feasible ? '' : '小工作区以不越界/不重叠为硬约束');
  }
}

console.log('\n=== C. 联合布局接线与两阶段重定位静态契约 ===');
ok('expandPanel 在角落/菜单打开时调用 calcBallPopupsLayout 并写 panelRectOverride',
  /if \(menuVisible \|\| isBallCorner\(ballX, ballY, wa\)\) \{\s*const joint = calcBallPopupsLayout/.test(fb));
ok('ball:ctx-menu 面板已开时按联合布局求解并两阶段调整面板',
  /ipcMain\.on\('ball:ctx-menu'[\s\S]*?calcBallPopupsLayout\(ballX, ballY, waNow[\s\S]*?panelWindow\.webContents\.send\('panel:hide'\)/.test(fb));
ok('dragTimer 角落联合重排 + reflipTimer 联合重排',
  /isBallCorner\(nx, ny, primary\)[\s\S]*?calcBallPopupsLayout\(/.test(fb) &&
  /reflipTimer = setTimeout[\s\S]*?calcBallPopupsLayout\(ballX, ballY, waNow/.test(fb));
ok('expandPanel 在 menuVisible 时强制 startMenuReflow()',
  /panelWindow\.webContents\.send\('panel:show'[^;]*;[\s\S]{0,200}if \(menuVisible\) startMenuReflow\(\);/.test(fb));
ok('ball:ctx-menu 以当前 calcMenuRect() 为硬约束',
  /ipcMain\.on\('ball:ctx-menu'[\s\S]*?menuWindow\.setBounds\(calcMenuRect\(\)\)/.test(fb));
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
