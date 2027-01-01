#!/usr/bin/env node
/**
 * verify-v3064-fixes.mjs — v3.0.64 行为级闸门：
 *   A. 气泡固定就近定位（不因新弹窗/障碍改变位置）+ 箭头几何对准；
 *   B. 全量气泡线性弹出 + 线性缩回（含延迟卸载接线与总控登记）；
 *   C. 主题切换 0.3s linear 全局一致（含模糊令牌与 flip 背景令牌）；
 *   D. 赛博青柠主题悬浮球中心图标专项优化（不改其它主题与配色）。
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
const vars = read('src/theme/variables.css');
const tooltipSrc = read('src/components/ThemeTooltip.tsx');
const hintSrc = read('src/components/Hint.tsx');
const chatWin = read('src/components/ChatWindow.tsx');
const miniChat = read('src/components/MiniChat.tsx');
const stats = read('src/components/StatsView.tsx');
const ball = read('src/floating-ball.ts');
const anim = read('src/utils/animControl.ts');
const onboard = read('src/components/OnboardingWizard.tsx');
const settings = read('src/components/Settings.tsx');

console.log('=== A. computeTooltipPosition 固定就近定位（障碍无关）+ 箭头对准 ===');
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
const js = ts.transpileModule(typeStubs + tooltipSrc.slice(start, end),
  { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText;
const compute = new Function('exports', `${js}\nreturn computeTooltipPosition;`)({});
const expectedPlacement = (x, y, w, h, a) => {
  const sepRight = x >= a.left + a.width - 2, sepLeft = x + w <= a.left + 2;
  const sepBottom = y >= a.bottom - 2, sepTop = y + h <= a.top + 2;
  const hSep = sepRight ? 'right' : sepLeft ? 'left' : null;
  const vSep = sepBottom ? 'bottom' : sepTop ? 'top' : null;
  if (hSep && vSep) {
    const hGap = sepRight ? x - (a.left + a.width) : a.left - (x + w);
    const vGap = sepBottom ? y - a.bottom : a.top - (y + h);
    return hGap <= vGap ? hSep : vSep;
  }
  if (hSep) return hSep;
  if (vSep) return vSep;
  const dx = x + w / 2 - (a.left + a.width / 2), dy = y + h / 2 - (a.top + a.height / 2);
  return Math.abs(dy) >= Math.abs(dx) ? (dy >= 0 ? 'bottom' : 'top') : (dx >= 0 ? 'right' : 'left');
};

ok('ThemeTooltip 与 Hint 均不收集障碍（位置固定，不受新弹窗影响）',
  !/querySelectorAll<HTMLElement>\(\s*'button, a, input/.test(tooltipSrc) &&
  !/const obstacles: ObstacleRect\[\]/.test(hintSrc) &&
  tooltipSrc.includes('computeTooltipPosition(') && !tooltipSrc.includes('overlapArea'));

// 标题栏最小化/最大化/关闭按钮：不管有没有搜索面板/弹窗，气泡都在按钮正下方 8px
const titlebarAnchors = [
  { left: 1100, top: 2, bottom: 30, width: 34, height: 28 },
  { left: 1138, top: 2, bottom: 30, width: 34, height: 28 },
  { left: 1176, top: 2, bottom: 30, width: 34, height: 28 },
];
const popupObstacles = [
  { left: 20, top: 60, right: 400, bottom: 600 },
  { left: 800, top: 40, right: 1190, bottom: 760 },
];
for (const a of titlebarAnchors) {
  const base = compute(a, 44, 28, 1200, 800, undefined, 'TOP_TOOLBAR');
  const withPopup = compute(a, 44, 28, 1200, 800, popupObstacles, 'TOP_TOOLBAR');
  ok(`TOP_TOOLBAR 按钮气泡固定正下方 8px（无弹窗/有弹窗坐标完全一致）`,
    base.x === Math.min(Math.round(a.left + a.width / 2 - 22), 1200 - 44 - 8) &&
    base.y === a.bottom + 8 && base.placement === 'bottom' &&
    JSON.stringify(base) === JSON.stringify(withPopup),
    JSON.stringify({ base, withPopup }));
}

// 左侧导航 9 图标：气泡固定右侧 8px，箭头朝左
for (let i = 0; i < 9; i++) {
  const a = { left: 0, top: 40 + i * 46, bottom: 68 + i * 46, width: 48, height: 28 };
  const base = compute(a, 80, 28, 1200, 800, undefined, 'LEFT_NAV');
  const withPopup = compute(a, 80, 28, 1200, 800, popupObstacles, 'LEFT_NAV');
  ok(`LEFT_NAV 第 ${i + 1} 个图标气泡固定右侧 8px 且箭头朝左`,
    base.x === a.left + a.width + 8 && base.y === Math.round(a.top + a.height / 2 - 14) &&
    base.placement === 'right' && JSON.stringify(base) === JSON.stringify(withPopup));
}

// 1000 组随机模糊：障碍无关 + 贴近锚点 + 箭头方位一致
let seed = 3064;
const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
let bad = 0;
for (let i = 0; i < 1000; i++) {
  const viewW = 320 + Math.floor(rand() * 900), viewH = 260 + Math.floor(rand() * 600);
  const tipW = 36 + Math.floor(rand() * 160), tipH = 22 + Math.floor(rand() * 50);
  const a = { left: Math.floor(rand() * (viewW - 36)), top: Math.floor(rand() * (viewH - 36)), width: 20 + Math.floor(rand() * 30), height: 20 + Math.floor(rand() * 30) };
  a.bottom = a.top + a.height;
  const obstacles = [];
  for (let j = 0; j < Math.floor(rand() * 5); j++) {
    const l = Math.floor(rand() * (viewW - 60)), t = Math.floor(rand() * (viewH - 60));
    obstacles.push({ left: l, top: t, right: l + 20 + Math.floor(rand() * 100), bottom: t + 20 + Math.floor(rand() * 80) });
  }
  const zone = ['TOP_TOOLBAR', 'LEFT_NAV', 'BOTTOM_TOOLBAR', 'RIGHT_PANEL', 'DEFAULT'][i % 5];
  const r0 = compute(a, tipW, tipH, viewW, viewH, undefined, zone);
  const r1 = compute(a, tipW, tipH, viewW, viewH, obstacles, zone);
  const dist = Math.hypot(r0.x + tipW / 2 - (a.left + a.width / 2), r0.y + tipH / 2 - (a.top + a.height / 2));
  const geom = r0.placement === expectedPlacement(r0.x, r0.y, tipW, tipH, a);
  const inView = r0.x >= 8 && r0.y >= 8 && r0.x + tipW <= viewW - 8 && r0.y + tipH <= viewH - 8;
  if (JSON.stringify(r0) !== JSON.stringify(r1) || !geom || !inView || dist > 260) bad++;
}
ok('1000 组随机模糊：障碍无关 + 视口内 + 箭头几何方位一致 + 贴近锚点', bad === 0, `bad=${bad}`);

console.log('\n=== B. 全量气泡线性弹出 + 线性缩回 ===');
const bubbleClasses = [
  'theme-tooltip', 'hint-tip', 'select-menu-tip', 'mini-toast', 'ny-tip',
  'fb-ctx', 'dc-bubble', 'dc-menu', 'list-menu', 'more-dropdown', 'mention-pop',
  'stats-pie-tip', 'affinity-pop', 'update-banner', 'drop-hint', 'settings-suggest',
  'search-suggest', 'select-menu-panel', 'mini-drawer', 'mini-drawer-mask',
];
const leavingRule = (c) => {
  const re = new RegExp(`\\.${c}(?:\\.[a-zA-Z_-]+)?\\.leaving[^{]*\\{[^}]*animation:[^;]*linear[^;]*;`, 'g');
  if (re.test(css)) return true;
  if (c === 'ny-tip') return /\.ny-tip\{[\s\S]*?transition:opacity calc\(\.12s \* var\(--anim-speed, 1\)\) linear/.test(read('src/notify.ts'));
  if (c === 'fb-ctx') return /\.fb-ctx\{[^}]*transition:[^;]*linear/.test(ball);
  if (c === 'dc-bubble' || c === 'dc-menu') return /\.dc-bubble\.closing[\s\S]*?linear/.test(read('src/styles/character.css'));
  return false;
};
for (const c of bubbleClasses) ok(`.${c} 线性缩回规则存在`, leavingRule(c));
ok('全项目无 .leaving/.closing 非线性 ease 缩回',
  !/\.(?:[a-zA-Z0-9_-]+\.)?(?:leaving|closing)[^{]*\{[^}]*animation:[^;]*ease/.test(css));
ok('补齐的气泡在 TSX 中均经 useRetract 延迟卸载并挂 leaving 类',
  /mentionUi = useRetract\([^)]*showMention/.test(chatWin) && /mentionUi\.leaving/.test(chatWin) &&
  /mentionUi = useRetract\([^)]*showMention/.test(miniChat) && /mentionUi\.leaving/.test(miniChat) &&
  /affinityUi = useRetract/.test(chatWin) && /affinityUi\.leaving/.test(chatWin) &&
  /affinityUi = useRetract/.test(miniChat) && /affinityUi\.leaving/.test(miniChat) &&
  /updateUi = useRetract/.test(chatWin) && /updateUi\.leaving/.test(chatWin) &&
  /tipUi = useRetract/.test(stats) && /tipUi\.leaving/.test(stats) &&
  /dropHintUi = useRetract/.test(chatWin) && /dropHintUi\.leaving/.test(chatWin) &&
  /dropHintUi = useRetract/.test(miniChat) && /dropHintUi\.leaving/.test(miniChat));
ok('新补缩回气泡全部登记在 animControl 分组',
  ['.mention-pop', '.stats-pie-tip', '.affinity-pop', '.update-banner', '.drop-hint']
    .every((s) => anim.includes(s)));

console.log('\n=== C. 主题切换 0.3s linear 全局一致（初次设置 / 设置内同链路）===');
ok('--theme-transition 0.3s 分段线性缓动',
  vars.includes('--theme-transition: calc(0.3s * var(--anim-speed, 1)) linear(0, 0.08 15%, 0.92 85%, 1);'));
ok('blur 三令牌与 flip 背景令牌全部走 var(--theme-transition)（无 0.4s ease 残留）',
  ['--blur var(--theme-transition)', '--window-bg-blur var(--theme-transition)',
   '--titlebar-blur var(--theme-transition)', '--auto-contrast-flip-bg var(--theme-transition)']
    .every((s) => vars.includes(s)) && !/calc\(0\.4s \* var\(--anim-speed, 1\)\) ease/.test(vars));
ok('--auto-contrast-flip-bg 已注册 @property <color>',
  /@property --auto-contrast-flip-bg \{ syntax: '<color>'/.test(vars));
ok('初次设置面板与设置页均通过 ThemeContext.setTheme 切换主题（同一 0.3s linear 链路）',
  /const \{ settings, setTheme: applyTheme \} = useTheme\(\)/.test(onboard) &&
  /applyTheme\(ti\.key\)/.test(onboard) &&
  /setTheme\(titem\.key\)/.test(settings) &&
  !/html\.theme-snap/.test(onboard + settings));

console.log('\n=== D. 赛博青柠主题悬浮球中心图标专项 ===');
ok('仅 [data-theme=cyber] 覆盖 .fb-ball svg 图标，底色与其它主题零改动',
  /\[data-theme='cyber'\] \.fb-ball svg\{/.test(ball) &&
  /\[data-theme='cyber'\] \.fb-ball svg circle\{/.test(ball) &&
  !/\[data-theme='(?!cyber)[^']+'\] \.fb-ball svg/.test(ball) &&
  /data-theme='cyber'[\s\S]*?--color-primary: #39ff99;/.test(vars));

console.log('\n============================================================');
console.log(`断言：${pass} 通过 / ${fail} 失败`);
if (failures.length) { console.log('失败项：\n  - ' + failures.join('\n  - ')); process.exitCode = 1; }
