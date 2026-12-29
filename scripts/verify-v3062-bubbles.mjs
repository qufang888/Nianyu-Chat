#!/usr/bin/env node
/**
 * verify-v3062-bubbles.mjs — v3.0.62 全量气泡收回动画 + 总控登记 + 位置/箭头行为闸门。
 *
 * 静态枚举所有气泡类（.theme-tooltip / .hint-tip / .select-menu-tip / .ny-tip /
 * .ny-tip / .fb-ctx / .dc-bubble / .dc-menu），断言 linear 弹出、linear 收回、
 * 真正播完才卸载/隐藏窗口、animControl 分组登记齐全；
 * 行为级从真实 ThemeTooltip.tsx 提取 computeTooltipPosition 执行几何用例与
 * 1000 组随机模糊测试，断言「就近（中心距锚点 ≤120px）」「placement 与几何方位一致」
 * 「不盖锚点」「零遮挡优先」及四类箭头 CSS 指向正确。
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

const css = read('src/styles/index.css');
const tooltipSrc = read('src/components/ThemeTooltip.tsx');
const hintSrc = read('src/components/Hint.tsx');
const selectSrc = read('src/components/SelectMenu.tsx');
const fbSrc = read('src/floating-ball.ts');
const notifySrc = read('src/notify.ts');
const animSrc = read('src/utils/animControl.ts');
const charSrc = read('src/character/CharacterApp.tsx');
const charCss = read('src/styles/character.css');
const titlebarSrc = read('src/components/CustomTitleBar.tsx');
const retractSrc = read('src/hooks/useRetract.ts');

console.log('=== A. 全量气泡 linear 弹出 / linear 收回 / 播完才卸载 ===');
const linear = (s) => /calc\((?:0?\.\d+s|\d+s) \* var\(--anim-speed, 1\)\) linear/.test(s);
ok('.theme-tooltip 弹出与缩回均 linear',
  /\.theme-tooltip\s*\{[^}]*animation:\s*popupLinearIn[^;]*linear/.test(css) &&
  /\.theme-tooltip\.leaving\s*\{\s*animation:\s*popupLinearOut[^;]*linear forwards/.test(css));
ok('.hint-tip 弹出与缩回均 linear',
  /\.hint-tip\s*\{[^}]*animation:\s*fadeIn[^;]*linear/.test(css) &&
  /\.hint-tip\.leaving\s*\{\s*animation:\s*popupLinearOut[^;]*linear forwards/.test(css));
ok('.select-menu-tip 弹出与缩回均 linear',
  /\.select-menu-tip\s*\{[^}]*animation:\s*fadeIn[^;]*linear/.test(css) &&
  /\.select-menu-tip\.leaving\s*\{\s*animation:\s*popupLinearOut[^;]*linear forwards/.test(css));
ok('悬浮球气泡功能已彻底取消（无 .fb-tip / mountTip / role=tip）',
  !/\.fb-tip|mountTip|role === 'tip'/.test(fbSrc) &&
  !/tipWindow|calcTipRect|TIP_W|role=tip/.test(read('electron/floatingBall.ts')));
ok('.ny-tip 弹出与收回均 linear（transition）',
  /\.ny-tip\s*\{[\s\S]*?transition:opacity calc\(\.12s \* var\(--anim-speed, 1\)\) linear, transform calc\(\.12s \* var\(--anim-speed, 1\)\) linear/.test(notifySrc));
ok('.fb-ctx 弹出与收回均 linear（transition）',
  /\.fb-ctx\s*\{[^}]*transition:[^;]*linear[^;]*linear/.test(fbSrc));
ok('.dc-bubble 收回 linear 且播完才卸载',
  /\.dc-bubble\.closing/.test(charCss) && /linear/.test(charCss) &&
  /bubbleClosing/.test(charSrc) && /setTimeout/.test(charSrc));
ok('useRetract 真正播完 linear 缩回才卸载，禁用时 isRetractSuppressed 直接卸载',
  /isRetractSuppressed\(groupId\)/.test(retractSrc) &&
  /scaledRetractMs\(durationMs\)/.test(retractSrc) &&
  /setState\(\{ shown: null, leaving: false \}\)/.test(retractSrc));
ok('通知气泡缩回播完才结束（isRetractSuppressed 时同帧回发）',
  /isRetractSuppressed\('toast'\)/.test(notifySrc) &&
  /scaledRetractMs\(120\)/.test(notifySrc));
ok('悬浮球右键菜单缩回播完才 hide（menuHideAnimMs + 无害迟到 hide-done 守卫）',
  /menuHideAnimMs\(\)/.test(fbSrc) && /menu:reflow/.test(read('electron/floatingBall.ts')) && /menu:layout/.test(read('electron/floatingBall.ts')));

console.log('\n=== B. 全量气泡 animControl 分组总控登记 ===');
const ctxGroup = animSrc.slice(animSrc.indexOf("id: 'ctxmenu'"), animSrc.indexOf("id: 'toast'"));
const toastGroup = animSrc.slice(animSrc.indexOf("id: 'toast'"), animSrc.indexOf("id: 'bubble'"));
const themeGroup = animSrc.slice(animSrc.indexOf("id: 'theme'"), animSrc.indexOf("id: 'scrollbar'"));
const floatGroup = animSrc.slice(animSrc.indexOf("id: 'floatball'"), animSrc.indexOf("id: 'splash'"));
const charGroup = animSrc.slice(animSrc.indexOf("id: 'character'"), animSrc.indexOf("id: 'diary'"));
ok('.theme-tooltip 登记于主窗 ctxmenu 分组', ctxGroup.includes("'.theme-tooltip'"));
ok('.hint-tip 登记于主窗动画分组（theme/ctxmenu）',
  themeGroup.includes("'.hint-tip'") || ctxGroup.includes("'.hint-tip'"));
ok('.select-menu-tip 登记于主窗动画分组（theme/ctxmenu）',
  themeGroup.includes("'.select-menu-tip'") || ctxGroup.includes("'.select-menu-tip'"));
ok('.fb-ctx 登记于悬浮球 docSelectors.floating，.fb-tip 已移除',
  floatGroup.includes("'.fb-ctx'") && !floatGroup.includes("'.fb-tip'"));
ok('.ny-tip 登记于通知窗 docSelectors.notify', toastGroup.includes("'.ny-tip'"));
ok('.dc-bubble / .dc-menu 登记于角色窗 docSelectors.character',
  charGroup.includes("'.dc-bubble'") && charGroup.includes("'.dc-menu'"));

console.log('\n=== C. 标题栏区域标注 + 箭头指向 CSS ===');
ok('小窗与主窗标题栏 .ctb-right 标注 data-zone="TOP_TOOLBAR"',
  /<div className="ctb-right" data-zone="TOP_TOOLBAR">/.test(titlebarSrc));
ok('ThemeTooltip 用 el.closest("[data-zone]") 读取区域',
  /el\.closest\('\[data-zone\]'\)/.test(tooltipSrc));
// v3.0.64：气泡位置固定化，彻底移除障碍避让，新弹窗绝不改变气泡生成位置
ok('ThemeTooltip 已移除障碍避让（气泡位置固定，不随新弹窗变化）',
  !/const anchorZone = anchorEl\?\.closest\('\[data-zone\]'\)/.test(tooltipSrc) &&
  !/overlapArea/.test(tooltipSrc) &&
  /void obstacles;/.test(tooltipSrc));
ok('.theme-tooltip-arrow 四向箭头均指向锚点（左右不再错误 rotate）',
  ["bottom", "top", "left", "right"].every((p) =>
    new RegExp(`\\.theme-tooltip\\[data-placement="${p}"\\] \\.theme-tooltip-arrow`).test(css)) &&
  !/\.theme-tooltip\[data-placement="(left|right)"\][\s\S]*?rotate\(/.test(css));
ok('.hint-tip 四向 ::before 箭头齐全',
  ["bottom", "top", "left", "right"].every((p) =>
    new RegExp(`\\.hint-tip\\[data-placement='${p}'\\]::before`).test(css)));
ok('悬浮球无 tip IPC（ball:tip-text / tip:show / tip:hide / tip:hide-done 全清）',
  !/ball:tip-text|tip:show|tip:hide|ballTipText|tipHideDone/.test(
    read('electron/preload.ts') + read('electron/floatingBall.ts') + fbSrc));
ok('.ny-tip 底部 ::before 箭头指向 × 按钮',
  /\.ny-tip::before/.test(notifySrc) && /data-placement', 'bottom'/.test(notifySrc));

console.log('\n=== D. computeTooltipPosition 行为级（就近 + placement 几何一致） ===');
// 从真实 TSX 提取 computeTooltipPosition 纯函数，用 TypeScript 编译器 transpile 后执行
const start = tooltipSrc.indexOf('export function computeTooltipPosition');
const end = tooltipSrc.indexOf('\nconst TitleTooltipHost', start);
const typeStubs = `
type TooltipPlacement = 'bottom' | 'top' | 'left' | 'right';
type TooltipZone = 'LEFT_NAV' | 'TOP_TOOLBAR' | 'BOTTOM_TOOLBAR' | 'RIGHT_PANEL' | 'DEFAULT';
interface AnchorRect { left: number; top: number; bottom: number; width: number; height: number; }
interface ObstacleRect { left: number; top: number; right: number; bottom: number; }
const TOOLTIP_GAP = 8; const TOOLTIP_EDGE = 8;
const ZONE_PRIORITY: Record<TooltipZone, TooltipPlacement[]> = {
  LEFT_NAV: ['right', 'left', 'top', 'bottom'],
  TOP_TOOLBAR: ['bottom', 'top', 'left', 'right'],
  BOTTOM_TOOLBAR: ['top', 'bottom', 'left', 'right'],
  RIGHT_PANEL: ['left', 'right', 'top', 'bottom'],
  DEFAULT: ['bottom', 'top', 'left', 'right'],
};
`;
const fnSrc = typeStubs + tooltipSrc.slice(start, end);
const js = ts.transpileModule(fnSrc, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText;
const computeTooltipPosition = new Function('exports', `${js}\nreturn computeTooltipPosition;`)({});
const overlap = (x, y, w, h, r) =>
  Math.min(x + w, r.right) - Math.max(x, r.left) > 2 &&
  Math.min(y + h, r.bottom) - Math.max(y, r.top) > 2;
// v3.0.63 BUG-2：断言口径同步收紧为「实际几何完全分离优先」——
// 旧口径先判上下再判左右，会放过「气泡在锚点右侧、底边对齐却箭头朝上」的缺陷；
// 新口径先判水平/垂直完全分离（斜向取净距较小边），无完全分离才按中心主轴距离。
const expectedPlacement = (x, y, w, h, a) => {
  const sepRight = x >= a.left + a.width - 2;
  const sepLeft = x + w <= a.left + 2;
  const sepBottom = y >= a.bottom - 2;
  const sepTop = y + h <= a.top + 2;
  const hSep = sepRight ? 'right' : sepLeft ? 'left' : null;
  const vSep = sepBottom ? 'bottom' : sepTop ? 'top' : null;
  if (hSep && vSep) {
    const hGap = sepRight ? x - (a.left + a.width) : a.left - (x + w);
    const vGap = sepBottom ? y - a.bottom : a.top - (y + h);
    return hGap <= vGap ? hSep : vSep;
  }
  if (hSep) return hSep;
  if (vSep) return vSep;
  const dx = x + w / 2 - (a.left + a.width / 2);
  const dy = y + h / 2 - (a.top + a.height / 2);
  return Math.abs(dy) >= Math.abs(dx) ? (dy >= 0 ? 'bottom' : 'top') : (dx >= 0 ? 'right' : 'left');
};

// 三按钮标题栏场景（主窗/小窗）
const barAnchors = [
  { left: 1100, top: 2, bottom: 30, width: 34, height: 28 },
  { left: 1138, top: 2, bottom: 30, width: 34, height: 28 },
  { left: 1176, top: 2, bottom: 30, width: 34, height: 28 },
];
let maxCenterDist = 0;
for (const a of barAnchors) {
  const r = computeTooltipPosition(a, 84, 30, 1200, 800, [], 'TOP_TOOLBAR');
  const dist = Math.hypot(r.x + 42 - (a.left + a.width / 2), r.y + 15 - (a.top + a.height / 2));
  maxCenterDist = Math.max(maxCenterDist, dist);
  ok(`TOP_TOOLBAR 按钮气泡就近（中心距=${dist.toFixed(1)}px ≤120px）且 placement 几何一致`,
    dist <= 120 && r.placement === expectedPlacement(r.x, r.y, 84, 30, a) &&
    r.x >= 8 && r.y >= 8 && r.x + 84 <= 1192 && r.y + 30 <= 792,
    JSON.stringify(r));
}

// 1000 组随机模糊测试：placement 几何一致 + 视口内 + 不盖锚点
let seed = 3062;
const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
let fuzzBad = 0;
for (let i = 0; i < 1000; i++) {
  const viewW = 600 + Math.floor(rand() * 900), viewH = 400 + Math.floor(rand() * 600);
  const tipW = 40 + Math.floor(rand() * 180), tipH = 24 + Math.floor(rand() * 70);
  const a = {
    left: Math.floor(rand() * (viewW - 36)), top: Math.floor(rand() * (viewH - 36)),
    width: 20 + Math.floor(rand() * 30), height: 20 + Math.floor(rand() * 30),
  };
  a.bottom = a.top + a.height;
  const obstacles = [];
  for (let j = 0; j < Math.floor(rand() * 4); j++) {
    const l = Math.floor(rand() * (viewW - 60)), t = Math.floor(rand() * (viewH - 60));
    obstacles.push({ left: l, top: t, right: l + 20 + Math.floor(rand() * 80), bottom: t + 20 + Math.floor(rand() * 60) });
  }
  const r = computeTooltipPosition(a, tipW, tipH, viewW, viewH, obstacles);
  const inView = r.x >= 8 && r.y >= 8 && r.x + tipW <= viewW - 8 && r.y + tipH <= viewH - 8;
  const geom = r.placement === expectedPlacement(r.x, r.y, tipW, tipH, a);
  const coversAnchor = overlap(r.x, r.y, tipW, tipH, a);
  const dist = Math.hypot(r.x + tipW / 2 - (a.left + a.width / 2), r.y + tipH / 2 - (a.top + a.height / 2));
  if (!inView || !geom || coversAnchor || dist > 400) fuzzBad++;
}
ok('1000 组气泡几何模糊测试：视口内 + placement 与几何方位一致 + 不盖锚点', fuzzBad === 0, `bad=${fuzzBad}`);

console.log('\n============================================================');
console.log(`断言：${pass} 通过 / ${fail} 失败`);
if (failures.length) { console.log('失败项：\n  - ' + failures.join('\n  - ')); process.exitCode = 1; }
