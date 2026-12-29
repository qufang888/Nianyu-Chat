#!/usr/bin/env node
/**
 * verify-v3063-fixes.mjs — v3.0.63 五项缺陷修复行为级闸门。
 *
 * A. 复选框勾号：全局 `input[type='checkbox']::after` 走 --color-checkbox-check（回退
 *    --color-primary-text），ThemeContext 用 checkboxCheckColor 实时派生；14 套主题
 *    逐套计算勾号 vs :checked 底色 WCAG 对比度 ≥4.5:1；悬浮球 / 自绘 div 勾选框无遗漏；
 * B. 气泡方位：Sidebar 标注 LEFT_NAV，computeTooltipPosition 对 LEFT_NAV 强制右侧；
 *    derivePlacement 按实际几何完全分离优先推导；1000 组模糊断言 placement 与几何一致；
 *    全量气泡箭头（theme-tooltip / hint-tip / select-menu-tip / ny-tip / fb-ctx / dc-bubble）
 *    指向触发目标，动态 --arrow-x/--arrow-y 对齐锚点中心；
 * C. OnboardingWizard（v3.0.65 契约）：叉与 ESC 共用 closeWizard——无可用模型时阻止关闭、
 *    不跳步骤、不调用 onDone，由向导常驻 ToastView 弹 3s linear 底部提示；有可用模型时调用
 *    onDone() 正常关闭；App 保留会话级抑制自动重开与 reloadSettings；finish 必填校验不变；
 *    i18n 键全 10 处齐备；
 * D. writeAtomic：唯一 tmp（pid+随机后缀+.nyenc.tmp）、EPERM/EBUSY/EACCES 退避重试、
 *    copyFileSync / 直写兜底、异常清理残留 tmp、NYENC001 与明文兼容不破坏。
 */
import { readFileSync, mkdtempSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);

const ROOT = resolve(import.meta.dirname, '..');
const read = (p) => readFileSync(resolve(ROOT, p), 'utf8').replace(/\r/g, '');
let pass = 0, fail = 0;
const failures = [];
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; failures.push(name + (extra ? '  <<< ' + extra : '')); console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};
const transpile = (src) => ts.transpileModule(src, {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
}).outputText;

console.log('=== A. 复选框勾号颜色与 14 主题对比度（v3.0.63 BUG-1）===');
const indexCss = read('src/styles/index.css');
const varsCss = read('src/theme/variables.css');
const themeCtx = read('src/theme/ThemeContext.tsx');
const fbSrc = read('src/floating-ball.ts');
const charPanelCss = read('src/styles/character-panel.css');
const miniChatSrc = read('src/components/MiniChat.tsx');

const checkboxAfter = indexCss.match(/input\[type='checkbox'\]::after\s*\{([^}]*)\}/)?.[1] || '';
ok('全局自绘 checkbox 勾号走 --color-checkbox-check / --color-primary-text 体系',
  /border-left:\s*2px solid var\(--color-checkbox-check,\s*var\(--color-primary-text\)\)/.test(checkboxAfter) &&
  /border-bottom:\s*2px solid var\(--color-checkbox-check,\s*var\(--color-primary-text\)\)/.test(checkboxAfter));
ok('旧 --color-primary-ink 勾号样式已清零',
  !/input\[type='checkbox'\]::after[\s\S]{0,300}--color-primary-ink/.test(indexCss));
ok('variables.css 注册 --color-checkbox-check 并纳入 0.3s linear 单层过渡',
  /@property\s+--color-checkbox-check\s*\{\s*syntax:\s*'<color>';\s*inherits:\s*true;/.test(varsCss) &&
  /--color-checkbox-check var\(--theme-transition\)/.test(varsCss) &&
  /--color-checkbox-check:\s*var\(--color-primary-text\)/.test(varsCss));
ok('ThemeContext 以探针实时派生 AA 勾号前景色',
  /checkboxCheckColor\(primary,\s*primaryText\)/.test(themeCtx) &&
  /setProperty\('--color-checkbox-check'/.test(themeCtx) &&
  /transition:none!important/.test(themeCtx));

const contrastJs = transpile(read('src/utils/checkboxContrast.ts'));
const contrastMod = { exports: {} };
new Function('require', 'module', 'exports', contrastJs)(
  (m) => { if (m === 'node:crypto' || m === 'crypto') return {}; throw new Error('unexpected require: ' + m); },
  contrastMod, contrastMod.exports
);
const { checkboxCheckColor, cssContrastRatio } = contrastMod.exports;

// 从真实 variables.css 逐套解析 --color-primary / --color-primary-text
const themeColors = [];
for (const part of varsCss.split("[data-theme='").slice(1)) {
  const name = part.slice(0, part.indexOf("'"));
  const p = part.match(/--color-primary:\s*(#[0-9a-fA-F]{6})/);
  const pt = part.match(/--color-primary-text:\s*(#[0-9a-fA-F]{6})/);
  const aura = part.match(/--aura-accent:\s*(#[0-9a-fA-F]{6})/);
  if (p && pt) themeColors.push({ name, primary: p[1], primaryText: pt[1] });
  else if (name === 'aura' && aura && pt) themeColors.push({ name, primary: aura[1], primaryText: pt[1] });
}
ok('解析到全部 14 套主题令牌', themeColors.length === 14, `n=${themeColors.length}`);
let minCr = Infinity, minTheme = '';
for (const th of themeColors) {
  const check = checkboxCheckColor(th.primary, th.primaryText);
  const cr = cssContrastRatio(th.primary, check);
  if (cr !== null && cr < minCr) { minCr = cr; minTheme = th.name; }
  ok(`[${th.name}] 勾号 ${check} vs 底色 ${th.primary} 对比度 ${cr?.toFixed(2)} ≥ 4.5:1`,
    cr !== null && cr >= 4.5, String(cr));
}
// 静态 CSS 首帧兜底同样必须达标（不等 ThemeContext effect，静态预览/主题矩阵也安全）
for (const part of varsCss.split("[data-theme='").slice(1)) {
  const name = part.slice(0, part.indexOf("'"));
  const p = part.match(/--color-primary:\s*(#[0-9a-fA-F]{6})/);
  const cc = part.match(/--color-checkbox-check:\s*(#[0-9a-fA-F]{6})/);
  const inheritedOk = name === 'cyber' || name === 'aura'; // 回退 :root 的 var(--color-primary-text)
  ok(`[${name}] 静态 CSS 勾号首帧兜底对比度 ≥ 4.5:1`,
    inheritedOk || (!!p && !!cc && (cssContrastRatio(p[1], cc[1]) ?? 0) >= 4.5),
    inheritedOk ? 'inherits var(--color-primary-text)' : `${p?.[1]} vs ${cc?.[1]}`);
}
// aura 自定义主色边界（亮/暗/中间色）
for (const accent of ['#45e0c8', '#000000', '#ffffff', '#808080', '#f27127', '#255b9c']) {
  const check = checkboxCheckColor(accent, '#06222a');
  const cr = cssContrastRatio(accent, check);
  ok(`[aura 自定义主色 ${accent}] 勾号对比度 ${cr?.toFixed(2)} ≥ 4.5:1`, cr !== null && cr >= 4.5);
}
ok('悬浮球勾号仍用 AA 染色的 --color-primary-text，无第二套旧勾号样式',
  /\.fb-ctx-aot-row input::after\{[^}]*border-left:2px solid var\(--color-primary-text\)/.test(fbSrc) &&
  /input\[type='checkbox'\]:checked::after\{\s*border-left-color:var\(--color-primary-text\)/.test(fbSrc));
ok('角色卡 / 小窗 CSS 无独立 checkbox 勾号覆写',
  !/checkbox[^\n]*::after|::after[^\n]*--color-primary-ink/.test(charPanelCss) &&
  !/checkbox.*::after/.test(miniChatSrc));

console.log('\n=== B. LEFT_NAV 气泡强制右侧 + 全量 placement/箭头几何一致（v3.0.63 BUG-2）===');
const sidebarSrc = read('src/components/Sidebar.tsx');
const tooltipSrc = read('src/components/ThemeTooltip.tsx');
const hintSrc = read('src/components/Hint.tsx');
const selectSrc = read('src/components/SelectMenu.tsx');
const notifySrc = read('src/notify.ts');
ok('Sidebar 根容器标注 data-zone="LEFT_NAV"',
  /<div className="sidebar" data-zone="LEFT_NAV">/.test(sidebarSrc));
ok('ThemeTooltip derivePlacement 先判几何完全分离（右/左/下/上）再按主轴距离',
  /const sepRight = x >= anchor\.left \+ anchor\.width - 2;/.test(tooltipSrc) &&
  /const sepLeft = x \+ tipW <= anchor\.left \+ 2;/.test(tooltipSrc) &&
  /const sepBottom = y >= anchor\.bottom - 2;/.test(tooltipSrc) &&
  /const sepTop = y \+ tipH <= anchor\.top \+ 2;/.test(tooltipSrc) &&
  tooltipSrc.indexOf('if (hSep) return hSep;') < tooltipSrc.indexOf('const dx = x + tipW / 2 - cx;') &&
  tooltipSrc.includes('const FIXED_PLACEMENT: Record<TooltipZone, TooltipPlacement>'));

// 从真实 TSX 提取纯函数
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
const js = transpile(typeStubs + tooltipSrc.slice(start, end));
const computeTooltipPosition = new Function('exports', `${js}\nreturn computeTooltipPosition;`)({});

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

// 9 个侧栏图标 + 主内容区密集障碍：每个气泡必须严格在图标右侧、垂直居中、placement='right'
const navAnchors = Array.from({ length: 9 }, (_, i) => ({
  left: 8, top: 70 + i * 52, bottom: 98 + i * 52, width: 48, height: 28,
}));
const contentObstacles = [
  { left: 64, top: 30, right: 1200, bottom: 760 },
  { left: 70, top: 100, right: 400, bottom: 300 },
  { left: 64, top: 0, right: 150, bottom: 800 },
];
let navBad = 0;
for (const a of navAnchors) {
  const r = computeTooltipPosition(a, 120, 30, 1200, 800, contentObstacles, 'LEFT_NAV');
  const expectX = Math.max(8, Math.min(a.left + a.width + 8, 1200 - 120 - 8));
  const expectY = Math.max(8, Math.min(a.top + a.height / 2 - 15, 800 - 30 - 8));
  if (r.x !== expectX || r.y !== expectY || r.placement !== 'right' ||
      expectedPlacement(r.x, r.y, 120, 30, a) !== 'right') navBad++;
}
ok('LEFT_NAV 9 个图标气泡全部强制在图标右侧（x=右缘+8，y 居中钳制，placement=right）',
  navBad === 0, `bad=${navBad}`);
ok('左侧箭头 CSS 指向左侧锚点（left:-12px + border-right-color，无错误 rotate）',
  /\.theme-tooltip\[data-placement="right"\] \.theme-tooltip-arrow\s*\{[^}]*left:\s*-12px;[^}]*border-right-color:\s*var\(--color-border\)/.test(indexCss) &&
  !/\.theme-tooltip\[data-placement="right"\] \.theme-tooltip-arrow\s*\{[^}]*rotate\(/.test(indexCss));

// 1000 组随机模糊：placement 与几何方位一致、视口内、LEFT_NAV 强制右侧
let seed = 3063;
const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const zones = ['LEFT_NAV', 'TOP_TOOLBAR', 'BOTTOM_TOOLBAR', 'RIGHT_PANEL', 'DEFAULT'];
let fuzzBad = 0, fuzzLeftBad = 0;
for (let i = 0; i < 1000; i++) {
  const viewW = 600 + Math.floor(rand() * 900), viewH = 400 + Math.floor(rand() * 600);
  const tipW = 40 + Math.floor(rand() * 180), tipH = 24 + Math.floor(rand() * 70);
  const zone = zones[i % zones.length];
  // LEFT_NAV 代表左侧导航栏（图标恒在左侧，而非视口任意位置）
  const leftMax = zone === 'LEFT_NAV'
    ? Math.max(8, Math.floor(viewW / 2 - tipW - 24))
    : viewW - 36;
  const a = {
    left: Math.floor(rand() * leftMax), top: Math.floor(rand() * (viewH - 36)),
    width: 20 + Math.floor(rand() * 30), height: 20 + Math.floor(rand() * 30),
  };
  a.bottom = a.top + a.height;
  const obstacles = [];
  for (let j = 0; j < Math.floor(rand() * 4); j++) {
    const l = Math.floor(rand() * (viewW - 60)), t = Math.floor(rand() * (viewH - 60));
    obstacles.push({ left: l, top: t, right: l + 20 + Math.floor(rand() * 80), bottom: t + 20 + Math.floor(rand() * 60) });
  }
  const r = computeTooltipPosition(a, tipW, tipH, viewW, viewH, obstacles, zone);
  const inView = r.x >= 8 && r.y >= 8 && r.x + tipW <= viewW - 8 && r.y + tipH <= viewH - 8;
  const geom = r.placement === expectedPlacement(r.x, r.y, tipW, tipH, a);
  if (!inView || !geom) fuzzBad++;
  if (zone === 'LEFT_NAV') {
    const ex = Math.max(8, Math.min(a.left + a.width + 8, viewW - tipW - 8));
    const ey = Math.max(8, Math.min(a.top + a.height / 2 - tipH / 2, viewH - tipH - 8));
    if (r.x !== ex || r.y !== ey || r.placement !== 'right') fuzzLeftBad++;
  }
}
ok('1000 组模糊：placement 与实际几何方位一致且在视口内', fuzzBad === 0, `bad=${fuzzBad}`);
ok('其中 200 组 LEFT_NAV 全部右侧且 y 居中钳制', fuzzLeftBad === 0, `bad=${fuzzLeftBad}`);

// 全量箭头指向
ok('.theme-tooltip-arrow 四向箭头 CSS 齐全且落点支持动态 --arrow-x/--arrow-y',
  ['bottom', 'top', 'left', 'right'].every((p) =>
    new RegExp(`\\.theme-tooltip\\[data-placement="${p}"\\] \\.theme-tooltip-arrow`).test(indexCss)) &&
  /\.theme-tooltip\[data-placement="bottom"\] \.theme-tooltip-arrow\s*\{[^}]*left:\s*var\(--arrow-x, 50%\)/.test(indexCss) &&
  /\.theme-tooltip\[data-placement="right"\] \.theme-tooltip-arrow\s*\{[^}]*top:\s*var\(--arrow-y, 50%\)/.test(indexCss) &&
  /'--arrow-x'/.test(tooltipSrc) && /'--arrow-y'/.test(tooltipSrc));
ok('.hint-tip 四向 ::before 箭头按锚点中心动态对齐',
  ['bottom', 'top', 'left', 'right'].every((p) =>
    new RegExp(`\\.hint-tip\\[data-placement='${p}'\\]::before`).test(indexCss)) &&
  /left:\s*var\(--arrow-x, 50%\)/.test(indexCss) &&
  /top:\s*var\(--arrow-y, 50%\)/.test(indexCss) &&
  /'--arrow-x'/.test(hintSrc) && /'--arrow-y'/.test(hintSrc));
ok('.select-menu-tip 补左/右指向箭头并对准选项行中心',
  /\.select-menu-tip\[data-placement='left'\]::before/.test(indexCss) &&
  /\.select-menu-tip\[data-placement='right'\]::before/.test(indexCss) &&
  /data-placement=\{\(tipPos\.current \|\| tipDataRef\.current\)\.placement\}/.test(selectSrc));
ok('.ny-tip 底部箭头指向 × 按钮；.fb-ctx / .dc-bubble 无反向箭头',
  /\.ny-tip::before/.test(notifySrc) && /border-top-color:\$\{p\.border\}/.test(notifySrc) &&
  !/\.fb-ctx::before|\.dc-bubble::before/.test(fbSrc + read('src/styles/character.css')));

console.log('\n=== C. OnboardingWizard 关闭语义 + 3s linear 提示（v3.0.65 用户明确契约）===');
const wizardSrc = read('src/components/OnboardingWizard.tsx');
const appSrc = read('src/App.tsx');
const animSrc = read('src/utils/animControl.ts');
const toastSrc = read('src/components/Toast.tsx');
const closeFn = wizardSrc.slice(wizardSrc.indexOf('const closeWizard'), wizardSrc.indexOf('// ESC 与关闭按钮'));
ok('叉按钮提示为 common.close 且点击走 closeWizard',
  /className="modal-close" onClick=\{closeWizard\} data-custom-title=\{t\('common\.close'\)\}/.test(wizardSrc));
ok('closeWizard 无可用模型时不关闭、不跳步骤，改弹 3s linear needModel 提示',
  /if \(!hasUsableModel\(models\)\) \{\s*showToast\(t\('onboarding\.needModel'\), \{ duration: 3000 \}\);\s*return;\s*\}/.test(closeFn) &&
  !/setStep\(2\)/.test(closeFn));
ok('closeWizard 有可用模型时调用 onDone() 正常关闭', /onDone\(\);/.test(closeFn));
ok('ESC 与叉走同一 closeWizard 逻辑', /closeWizard\(\)/.test(wizardSrc));
ok('finish 保留必填模型校验', /const finish = async \(\) => \{[\s\S]{0,160}if \(!hasUsableModel\(models\)\)/.test(wizardSrc));
ok('向导常驻 ToastView 承载 3s linear 提示（useToast 默认 linear）',
  /<ToastView toast=\{toast\} \/>/.test(wizardSrc) &&
  /animation = 'linear'/.test(toastSrc) &&
  /id: 'toast'[\s\S]{0,180}'\.mini-toast'/.test(animSrc));
ok('App 的 onDone 仅保留会话级抑制与 reloadSettings，不再代发 needModel 提示',
  /setShowOnboarding\(false\);\s*setOnboardingDismissed\(true\);[\s\S]{0,160}await reloadSettings\(\);/.test(appSrc) &&
  !/result\?\.needModel/.test(appSrc));

// 行为级用例：从真实 TSX/TS 提取 closeWizard 与 hasUsableModel 执行两条分支
const hasModelJs = transpile(read('src/utils/modelConfig.ts'));
const hasModelMod = { exports: {} };
new Function('require', 'module', 'exports', hasModelJs)(
  () => ({}), hasModelMod, hasModelMod.exports
);
const { hasUsableModel } = hasModelMod.exports;
const closeBody = closeFn.slice(closeFn.indexOf('{') + 1, closeFn.lastIndexOf('}'));
const runClose = (models) => {
  const calls = { onDone: 0, toasts: [], steps: [] };
  const fn = new Function('models', 'hasUsableModel', 'showToast', 't', 'onDone', 'setStep',
    `${closeBody}`);
  fn(
    models,
    hasUsableModel,
    (msg, opts) => calls.toasts.push({ msg, opts }),
    (k) => k,
    () => { calls.onDone++; },
    (n) => { calls.steps.push(n); }
  );
  return calls;
};
const noModel = runClose([]);
const incompleteModel = runClose([{ name: 'X', model: 'gpt-4o', provider: 'custom', baseUrl: '', enabled: true }]);
const disabledModel = runClose([{ name: 'X', model: 'gpt-4o', provider: 'openai', baseUrl: '', enabled: false }]);
const usableModel = runClose([{ name: 'X', model: 'gpt-4o', provider: 'openai', baseUrl: '', enabled: true }]);
ok('行为级：无模型 / 不完整 / 未启用模型点叉均不关闭、不跳步骤，弹 3s onboarding.needModel',
  [noModel, incompleteModel, disabledModel].every((c) =>
    c.onDone === 0 && c.steps.length === 0 && c.toasts.length === 1 &&
    c.toasts[0].msg === 'onboarding.needModel' && c.toasts[0].opts.duration === 3000),
  JSON.stringify({ noModel, incompleteModel, disabledModel }));
ok('行为级：存在可用模型点叉调用 onDone() 且零提示',
  usableModel.onDone === 1 && usableModel.toasts.length === 0 && usableModel.steps.length === 0,
  JSON.stringify(usableModel));
ok('App 会话级 onboardingDismissed 阻止关闭后自动重开',
  /const \[onboardingDismissed, setOnboardingDismissed\] = useState\(false\)/.test(appSrc) &&
  /!onboardingDismissed &&/.test(appSrc) &&
  /setOnboardingDismissed\(true\)/.test(appSrc));
ok('设置页「重新运行初始设置」仍可显式打开向导',
  /onRerunWizard=\{\(\) => \{ setView\('chats'\); setOnboardingDismissed\(false\); setShowOnboarding\(true\); \}\}/.test(appSrc));
// i18n 10 处键齐备
const translations = read('src/i18n/translations.ts');
ok('translations.ts zh/en 均含 common.close 与 onboarding.needModel',
  (translations.match(/'common\.close':/g) || []).length === 2 &&
  (translations.match(/'onboarding\.needModel':/g) || []).length === 2);
const locales = readdirSync(resolve(ROOT, 'src/i18n/locales')).filter((f) => f.endsWith('.json'));
let localeBad = 0;
for (const f of locales) {
  const obj = JSON.parse(read('src/i18n/locales/' + f));
  if (!obj['common.close'] || !obj['onboarding.needModel']) localeBad++;
}
ok(`8 个 locale JSON 均含所需键（无空值）`, locales.length === 8 && localeBad === 0, `bad=${localeBad}`);

console.log('\n=== D. writeAtomic EPERM 重试 / 唯一 tmp / 残留清理（v3.0.63 BUG-4）===');
const storeSrc = read('electron/secureStore.ts');
ok('secureStore.writeAtomic 使用唯一 tmp（pid + 随机后缀 + .nyenc.tmp）',
  /export function writeAtomic/.test(storeSrc) &&
  /randomBytes\(6\)\.toString\('hex'\)\.nyenc\.tmp|\$\{process\.pid\}\.\$\{randomBytes\(6\)\.toString\('hex'\)\}\.nyenc\.tmp/.test(storeSrc));
ok('portableBackup / legacyZipConverter 复用共享 writeAtomic',
  /import \{[\s\S]*?writeAtomic,?[\s\S]*?\} from '\.\/secureStore'/.test(read('electron/portableBackup.ts')) &&
  /writeAtomic\(destPath, output\)/.test(read('electron/legacyZipConverter.ts')));
const mainSrc = read('electron/main.ts');
const saveCatch = mainSrc.match(/ipcMain\.handle\('settings:save'[\s\S]*?\n  \}\);/)?.[0] || '';
ok('settings:save 仅吞文件锁错误（非锁持久化失败原样上抛，避免掩盖 ENOSPC/E_KEY_CORRUPT）',
  /if \(!isLockError\(e\)\) throw e;/.test(saveCatch) &&
  /next = dm\.getSettings\(\);/.test(saveCatch) &&
  /import \{[^}]*\bisLockError\b[^}]*\} from '\.\/secureStore'/.test(mainSrc));

// 在受控 fs 桩下执行真实 secureStore.ts
function loadStoreWithFs(fsStub) {
  const js = transpile(storeSrc);
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', js)(
    (m) => {
      if (m === 'node:fs') return fsStub;
      if (m === 'node:path' || m === 'node:crypto') {
        const real = require(m);
        return { ...real, default: real };
      }
      throw new Error('unexpected require: ' + m);
    }, mod, mod.exports
  );
  return mod.exports;
}
const tmpRoot = mkdtempSync(join(tmpdir(), 'ny-v3063-'));
const realFs = require('node:fs');
const makeStub = (opts) => {
  const calls = { tmpWrites: [], renames: 0, copies: 0 };
  let renameFails = opts.renameFails || 0;
  const stub = {
    ...realFs,
    mkdirSync: (...a) => realFs.mkdirSync(...a),
    writeFileSync: (p, d) => {
      if (String(p).endsWith('.nyenc.tmp')) calls.tmpWrites.push(String(p));
      if (opts.directWriteFails && !String(p).endsWith('.nyenc.tmp')) {
        const e = new Error('EPERM: direct'); e.code = 'EPERM'; throw e;
      }
      return realFs.writeFileSync(p, d);
    },
    renameSync: (src, dest) => {
      calls.renames++;
      if (renameFails > 0) {
        renameFails--;
        const e = new Error('EPERM: operation not permitted, rename'); e.code = 'EPERM'; throw e;
      }
      return realFs.renameSync(src, dest);
    },
    copyFileSync: (...a) => {
      calls.copies++;
      if (opts.copyFails) { const e = new Error('EBUSY: copy'); e.code = 'EBUSY'; throw e; }
      return realFs.copyFileSync(...a);
    },
    unlinkSync: (...a) => realFs.unlinkSync(...a),
  };
  // TypeScript __importDefault 需要明确的 CJS 形态
  Object.defineProperty(stub, '__esModule', { value: false });
  stub.default = stub;
  return { stub, calls };
};
const KEY = Buffer.alloc(32, 7);
const noTmpLeft = (dir) => readdirSync(dir).filter((n) => n.endsWith('.nyenc.tmp')).length === 0;
try {
  {
    const { stub } = makeStub({});
    const S = loadStoreWithFs(stub);
    const lockOk = ['EPERM', 'EBUSY', 'EACCES'].every((code) =>
      S.isLockError(Object.assign(new Error(code), { code })));
    const nonLockOk = ['ENOSPC', 'EROFS', 'EIO', 'EMFILE', 'E_KEY_CORRUPT'].every((code) =>
      !S.isLockError(Object.assign(new Error(code), { code })));
    ok('isLockError 仅识别文件锁错误，ENOSPC/EROFS/E_KEY_CORRUPT 等非锁故障一律放行上抛',
      lockOk && nonLockOk);
  }
  {
    const dir = join(tmpRoot, 'normal'); realFs.mkdirSync(dir, { recursive: true });
    const { stub, calls } = makeStub({});
    const S = loadStoreWithFs(stub);
    const file = join(dir, 'settings.json');
    S.writeText(file, '{"v":1}', KEY);
    ok('正常写盘：NYENC001 密文 + readText 明文兼容 + 唯一 tmp 已消费',
      calls.tmpWrites.length === 1 &&
      new RegExp(`\\.${process.pid}\\.[0-9a-f]{12}\\.nyenc\\.tmp$`).test(calls.tmpWrites[0]) &&
      realFs.readFileSync(file).subarray(0, 8).toString('ascii') === 'NYENC001' &&
      S.readText(file, KEY) === '{"v":1}' && noTmpLeft(dir));
  }
  {
    const dir = join(tmpRoot, 'retry'); realFs.mkdirSync(dir, { recursive: true });
    const { stub, calls } = makeStub({ renameFails: 3 });
    const S = loadStoreWithFs(stub);
    const file = join(dir, 'settings.json');
    S.writeText(file, '{"retry":3}', KEY);
    ok('EPERM×3 短退避重试后成功（5 次机会内），无 tmp 残留且内容可读',
      calls.renames === 4 && S.readText(file, KEY) === '{"retry":3}' && noTmpLeft(dir),
      `renames=${calls.renames}`);
  }
  {
    const dir = join(tmpRoot, 'copy'); realFs.mkdirSync(dir, { recursive: true });
    const { stub, calls } = makeStub({ renameFails: 99 });
    const S = loadStoreWithFs(stub);
    const file = join(dir, 'settings.json');
    S.writeText(file, '{"copy":1}', KEY);
    ok('rename 持续 EPERM 时 copyFileSync 兜底成功，无 tmp 残留',
      calls.renames === 5 && calls.copies === 1 && S.readText(file, KEY) === '{"copy":1}' && noTmpLeft(dir),
      `renames=${calls.renames} copies=${calls.copies}`);
  }
  {
    const dir = join(tmpRoot, 'direct'); realFs.mkdirSync(dir, { recursive: true });
    const { stub, calls } = makeStub({ renameFails: 99, copyFails: true });
    const S = loadStoreWithFs(stub);
    const file = join(dir, 'settings.json');
    S.writeText(file, '{"direct":1}', KEY);
    ok('rename + copy 均失败时安全直写兜底成功，无 tmp 残留',
      calls.copies === 1 && S.readText(file, KEY) === '{"direct":1}' && noTmpLeft(dir));
  }
  {
    const dir = join(tmpRoot, 'allfail'); realFs.mkdirSync(dir, { recursive: true });
    const { stub } = makeStub({ renameFails: 99, copyFails: true, directWriteFails: true });
    const S = loadStoreWithFs(stub);
    const file = join(dir, 'settings.json');
    let threw = null;
    try { S.writeText(file, '{"fail":1}', KEY); } catch (e) { threw = e; }
    ok('全部写盘途径失败时抛原始 EPERM 且清理残留 tmp',
      threw?.code === 'EPERM' && !existsSync(file) && noTmpLeft(dir));
  }
  {
    const dir = join(tmpRoot, 'concurrent'); realFs.mkdirSync(dir, { recursive: true });
    const { stub, calls } = makeStub({});
    const S = loadStoreWithFs(stub);
    const file = join(dir, 'settings.json');
    for (let i = 0; i < 5; i++) S.writeText(file, `{"n":${i}}`, KEY);
    ok('连续 5 次保存生成 5 个互不冲突的唯一 tmp，零残留',
      new Set(calls.tmpWrites).size === 5 && S.readText(file, KEY) === '{"n":4}' && noTmpLeft(dir));
  }
} finally {
  rmSync(tmpRoot, { recursive: true, force: true });
}

console.log('\n============================================================');
console.log(`断言：${pass} 通过 / ${fail} 失败（14 主题最低勾号对比度 ${minCr.toFixed(2)}:1 @ ${minTheme}）`);
if (failures.length) { console.log('失败项：\n  - ' + failures.join('\n  - ')); process.exitCode = 1; }
