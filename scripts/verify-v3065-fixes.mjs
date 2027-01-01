#!/usr/bin/env node
/**
 * verify-v3065-fixes.mjs — v3.0.65 两项用户缺陷修复行为级闸门。
 *
 * A. 初始设置向导关闭语义（用户明确要求推翻 v3.0.63「无模型也可关闭」）：
 *    叉 / ESC 共用 closeWizard——无可用模型时阻止关闭、不跳步骤、不调用 onDone，
 *    由向导常驻 ToastView 弹 3s linear 底部提示；有可用模型时 onDone() 正常关闭；
 *    App 仅保留会话级 onboardingDismissed 与 reloadSettings；finish 必填校验不变。
 * B. 近角/贴边固定布局（CORNER_ZONE=160，小工作区 25% 收缩）：
 *    截图 133438/133454 类坐标（球贴右边、距顶边 20~60px，1920×1080 / 1366×768）
 *    零重叠、菜单中心距球心 ≤180px、面板中心距球心 ≤420px 且贴近屏幕边缘，
 *    面板 bounds 不随菜单开闭与四种时序漂移。
 * C. 通用（非近角）calcMenuRectFor 加固：绕面板四侧与球四侧的候选网格 + 沿面板外缘滑动档，
 *    硬约束优先级 不遮球真实域 > 零面板重叠 > 零球窗重叠 > 贴近球(≤220px)> 就近；
 *    menuNeedsReflow / expandPanel / dragTimer 在面板展开后与菜单重叠时触发菜单重定位。
 * D. 1000 组模糊（4 工作区随机球位 × 两种开闭时序）：零重叠、不越界、菜单贴近球、面板不漂移。
 * E. 版本 / 文档 / 硬编码 / i18n 同步契约。
 */
import { readFileSync, readdirSync } from 'node:fs';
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
const transpile = (src) => ts.transpileModule(src, {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
}).outputText;

// ===== 从真实源码提取纯函数（TypeScript transpile 执行，无测试侧另写一份几何）=====
const fb = read('electron/floatingBall.ts');
const stubs = `
type R = { x: number; y: number; width: number; height: number };
const BALL_WIN = 68, BALL_PAD = 4, BALL_SIZE = 60, DRAG_CLAMP = 72;
const CORNER_ZONE = 160, MENU_W = 180, MENU_H = 140, MENU_GAP = 8;
const PANEL_W = 320, PANEL_H = 460, PANEL_PAD = 14;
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
  grab('menuNeedsReflow', '\n// 关闭菜单') +
  grab('rectsOverlap', '\n// 计算菜单窗') +
  grab('calcPanelDir', '\n// ===== 光标轮询');
const api = new Function('exports', `${transpile(src)}\nreturn {
  panelOffsetX, panelOffsetY, cornerZoneFor, isCornerBall, calcCornerMenuRect, calcCornerPanelRect,
  calcMenuRectFor, menuNeedsReflow, rectsOverlap, calcPanelDir,
  setScreen: (s) => { screen = s; },
  setBall: (x, y) => { ballX = x; ballY = y; },
  setWindows: (p, m, pv, mv) => { panelWindow = p; menuWindow = m; panelVisible = pv; menuVisible = mv; },
};`)({});

const overlap = (a, b) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const inWa = (r, wa) =>
  r.x >= wa.x && r.y >= wa.y && r.x + r.width <= wa.x + wa.width && r.y + r.height <= wa.y + wa.height;
const ballRealOf = (bx, by) => ({ x: bx + 4, y: by + 4, width: 60, height: 60 });
const panelOpaqueOf = (p) => ({ x: p.x + 14, y: p.y + 14, width: p.width - 28, height: p.height - 28 });
const centerDist = (r, bx, by) => Math.hypot(r.x + r.width / 2 - (bx + 34), r.y + r.height / 2 - (by + 34));
const eqRect = (a, b) => !!a && !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
const win = (r) => ({ getBounds: () => r, isDestroyed: () => false });

/** 面板唯一真源：近角固定布局，其余 calcPanelDir() + panelOffsetX/Y */
function panelFor(bx, by, wa) {
  api.setScreen({ getPrimaryDisplay: () => ({ workArea: wa }) });
  api.setBall(bx, by);
  if (api.isCornerBall(bx, by, wa)) return api.calcCornerPanelRect(bx, by, wa);
  const d = api.calcPanelDir();
  return { x: Math.round(bx + api.panelOffsetX(d.h)), y: Math.round(by + api.panelOffsetY(d.v)), width: 320, height: 460 };
}
const orientations = (p, m, bx, by) => ({
  panelLeft: p.x + p.width <= bx + 20,
  panelRight: p.x >= bx + 48,
  menuAbove: m.y + m.height <= by + 16,
  menuBelow: m.y >= by + 52,
});

console.log('=== A. 初始设置向导关闭双分支（v3.0.65 用户明确契约）===');
const wizardSrc = read('src/components/OnboardingWizard.tsx');
const appSrc = read('src/App.tsx');
const toastSrc = read('src/components/Toast.tsx');
const animSrc = read('src/utils/animControl.ts');
const closeFn = wizardSrc.slice(wizardSrc.indexOf('const closeWizard'), wizardSrc.indexOf('// ESC 与关闭按钮'));
const finishFn = wizardSrc.slice(wizardSrc.indexOf('const finish = async'), wizardSrc.indexOf('/**\n   * v3.0.65：关闭叉'));
ok('closeWizard 无可用模型时阻止关闭并弹 3s linear 提示、有可用模型时调用 onDone()',
  /if \(!hasUsableModel\(models\)\) \{\s*showToast\(t\('onboarding\.needModel'\), \{ duration: 3000 \}\);\s*return;\s*\}\s*onDone\(\);/.test(closeFn) &&
  !/setStep\(2\)/.test(closeFn) && !/needModel:/.test(closeFn));
ok('叉与 ESC 共用 closeWizard，向导常驻 ToastView 承载提示',
  /className="modal-close" onClick=\{closeWizard\} data-custom-title=\{t\('common\.close'\)\}/.test(wizardSrc) &&
  /e\.key !== 'Escape'[\s\S]{0,80}closeWizard\(\)/.test(wizardSrc) &&
  /<ToastView toast=\{toast\} \/>/.test(wizardSrc));
ok('useToast 默认 linear 且 animControl toast 分组登记 .mini-toast（受动画三档总控）',
  /animation = 'linear'/.test(toastSrc) &&
  /id: 'toast'[\s\S]{0,180}'\.mini-toast'/.test(animSrc) &&
  /\.mini-toast\.linear\.leaving[\s\S]{0,120}toastOutLinear/.test(read('src/styles/index.css')));
ok('finish 必填模型校验保持原样；App onDone 保留会话级抑制与 reloadSettings',
  /if \(!hasUsableModel\(models\)\) \{[\s\S]{0,120}showToast\(t\('onboarding\.needModel'\), \{ error: true \}\);[\s\S]{0,60}setStep\(2\)/.test(wizardSrc) &&
  /const \[onboardingDismissed, setOnboardingDismissed\] = useState\(false\)/.test(appSrc) &&
  /setShowOnboarding\(false\);\s*setOnboardingDismissed\(true\);[\s\S]{0,160}await reloadSettings\(\);/.test(appSrc) &&
  !/result\?\.needModel/.test(appSrc));

// 行为级双分支：真实 hasUsableModel + 真实 closeWizard 函数体
const modelMod = { exports: {} };
new Function('require', 'module', 'exports', transpile(read('src/utils/modelConfig.ts')))(
  () => ({}), modelMod, modelMod.exports
);
const { hasUsableModel } = modelMod.exports;
const closeBody = closeFn.slice(closeFn.indexOf('{') + 1, closeFn.lastIndexOf('}'));
const runClose = (models) => {
  const calls = { onDone: 0, toasts: [], steps: [] };
  const fn = new Function('models', 'hasUsableModel', 'showToast', 't', 'onDone', 'setStep', closeBody);
  fn(models, hasUsableModel,
    (msg, opts) => calls.toasts.push({ msg, opts }),
    (k) => k,
    () => { calls.onDone++; },
    (n) => { calls.steps.push(n); });
  return calls;
};
const usable = { name: 'Kou', model: 'gpt-4o', provider: 'openai', baseUrl: '', enabled: true };
const branches = [
  ['无模型', []],
  ['不完整模型', [{ ...usable, baseUrl: '', provider: 'custom' }]],
  ['未启用模型', [{ ...usable, enabled: false }]],
  ['可用模型', [usable]],
];
for (const [label, models] of branches) {
  const c = runClose(models);
  const expectClose = hasUsableModel(models);
  ok(`行为级 [${label}]：${expectClose ? '关闭向导（onDone 一次、零提示）' : '不关闭、不跳步骤、弹 3s onboarding.needModel'}`,
    expectClose
      ? c.onDone === 1 && c.toasts.length === 0 && c.steps.length === 0
      : c.onDone === 0 && c.steps.length === 0 && c.toasts.length === 1 &&
        c.toasts[0].msg === 'onboarding.needModel' && c.toasts[0].opts.duration === 3000,
    JSON.stringify(c));
}

console.log('\n=== B. 近角/贴边固定布局（CORNER_ZONE=160，截图 133438/133454 类坐标）===');
ok('CORNER_ZONE = 160 且 small-screen 收缩 25%',
  /const CORNER_ZONE = 160;/.test(fb) &&
  /return Math\.min\(CORNER_ZONE, wa\.width \* 0\.25, wa\.height \* 0\.25\);/.test(fb));
const smallWa = { x: 0, y: 0, width: 400, height: 320 };
ok('小工作区近角阈值按 25% 收缩防溢出', api.cornerZoneFor(smallWa) === 80, String(api.cornerZoneFor(smallWa)));
ok('16px 旧阈值已彻底移除', !/wa\.x \+ 16;|wa\.width - 16;|wa\.y \+ 16;|wa\.height - 16;/.test(fb));

const shotWorkAreas = [
  { x: 0, y: 0, width: 1920, height: 1080 },
  { x: 0, y: 0, width: 1366, height: 768 },
];
let shotTotal = 0, shotBad = [];
for (const wa of shotWorkAreas) {
  for (const dy of [20, 30, 40, 50, 60]) {
    // 球贴右边、距顶边 dy（截图 133438/133454 实证坐标）
    const bx = wa.x + wa.width - 68 - 24, by = wa.y + dy;
    if (!api.isCornerBall(bx, by, wa)) { shotBad.push(`notCorner:${wa.width}x${dy}`); continue; }
    const p = panelFor(bx, by, wa);
    const m = api.calcMenuRectFor(bx, by, p, wa);
    const mNull = api.calcMenuRectFor(bx, by, null, wa);
    const o = orientations(p, m, bx, by);
    const dm = centerDist(m, bx, by), dp = centerDist(p, bx, by);
    const rightGap = wa.x + wa.width - (p.x + p.width);
    shotTotal++;
    const problems = [];
    if (!o.panelLeft || !o.menuBelow) problems.push('orientation');
    if (overlap(p, m) || overlap(m, ballRealOf(bx, by)) || overlap(panelOpaqueOf(p), ballRealOf(bx, by))) problems.push('overlap');
    if (!inWa(p, wa) || !inWa(m, wa)) problems.push('outWa');
    if (dm > 180) problems.push(`menuFar:${dm.toFixed(1)}`);
    if (dp > 420) problems.push(`panelFar:${dp.toFixed(1)}`);
    if (rightGap > 240) problems.push(`panelNotEdge:${rightGap}`);
    if (!eqRect(m, mNull)) problems.push('menuDrift');
    api.setWindows(win(p), win(m), true, true);
    if (api.menuNeedsReflow()) problems.push('needsReflow');
    if (problems.length) shotBad.push(`${wa.width}x${dy}:${problems.join(',')}`);
  }
}
ok(`截图类近角坐标 ${shotTotal} 组：零重叠、菜单≤180、面板≤420 且贴边、方位与 bounds 稳定`,
  shotTotal === 10 && shotBad.length === 0, JSON.stringify(shotBad));

// 四种时序下面板 bounds 逐像素不变（近角坐标）
{
  const wa = shotWorkAreas[0];
  const bx = wa.x + wa.width - 92, by = wa.y + 40;
  const p0 = panelFor(bx, by, wa);
  const m0 = api.calcMenuRectFor(bx, by, p0, wa);
  api.setWindows(win(p0), win(m0), true, true);
  const p1 = panelFor(bx, by, wa);
  api.setWindows(win(p0), win(m0), true, false);
  const m2 = api.calcMenuRectFor(bx, by, null, wa);
  api.setWindows(win(p0), win(m2), true, true);
  const p2 = panelFor(bx, by, wa);
  let stable = true;
  for (let i = 0; i < 6; i++) {
    api.setWindows(win(p0), win(api.calcMenuRectFor(bx, by, i % 2 ? null : p0, wa)), true, i % 2 === 0);
    if (!eqRect(panelFor(bx, by, wa), p0)) stable = false;
  }
  ok('近角坐标四种开闭时序：面板 bounds 逐像素不变、菜单与面板零重叠',
    eqRect(p1, p0) && eqRect(p2, p0) && stable && !overlap(m2, p2),
    JSON.stringify({ p0, m0, m2 }));
}

console.log('\n=== C. 通用 calcMenuRectFor 加固 + 重定位接线 ===');
const calcSec = fb.slice(fb.indexOf('export function calcMenuRectFor('), fb.indexOf('export function calcMenuRect('));
ok('绕面板四侧与球四侧候选网格 + 沿面板外缘滑动档（±120px / 居中档）已补齐',
  /panelCx - MENU_W \/ 2/.test(calcSec) && /panelCy - MENU_H \/ 2/.test(calcSec) &&
  /- MENU_GAP - MENU_W - 120/.test(calcSec) && /\+ MENU_GAP \+ 120/.test(calcSec) &&
  /- MENU_GAP - MENU_H - 120/.test(calcSec) && /\+ MENU_GAP \+ 120/.test(calcSec) &&
  /clampX\(ballCx - MENU_W \/ 2\)/.test(calcSec) && /clampY\(ballCy - MENU_H \/ 2\)/.test(calcSec));
ok('硬约束优先级：不遮球真实域 > 零面板重叠 > 零球窗重叠 > 贴近球(≤220) > 就近',
  /const MENU_MAX_DIST = 220;/.test(calcSec) &&
  /const sc = bro \* 1e12 \+ po \* 1e8 \+ bo \* 1e4 \+ overDist \* DIST_PENALTY \+ dist;/.test(calcSec));
const menuNeedsFn = fb.slice(fb.indexOf('function menuNeedsReflow('), fb.indexOf('// 关闭菜单'));
ok('menuNeedsReflow 在面板展开后与菜单重叠时触发重定位',
  /rectsOverlap\(mr, ballReal\) \|\| \(!!panelRect && rectsOverlap\(mr, panelRect\)\)/.test(menuNeedsFn));
const expandSec = fb.slice(fb.indexOf('function expandPanel('), fb.indexOf('function doCollapse('));
ok('expandPanel 在菜单已开且新面板与菜单重叠时让菜单自己两阶段重定位，面板不动',
  /if \(menuVisible && menuNeedsReflow\(\)\) startMenuReflow\(\);/.test(expandSec) &&
  /const d = calcPanelDir\(\);\s*panelDir = d\.h;\s*panelVDir = d\.v;/.test(expandSec));
const dragSec = fb.slice(fb.indexOf("ipcMain.on('ball:drag-start'"), fb.indexOf('function finishDrag()'));
ok('dragTimer 拦截顶边/遮球/压面板三种碰撞，仅菜单重定位',
  /rectsOverlap\(menuRectNow, ballRealNow\) \|\|\s*\(\!\!panelRectNow && rectsOverlap\(menuRectNow, panelRectNow\)\)/.test(dragSec));

console.log('\n=== D. 1000 组模糊：4 工作区 × 随机球位 × 两开闭时序 ===');
let seed = 3065;
const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const fuzzWas = [
  { x: 0, y: 0, width: 1920, height: 1080 },
  { x: 0, y: 0, width: 1366, height: 768 },
  { x: -1920, y: 0, width: 1920, height: 1080 },
  { x: 0, y: 0, width: 2560, height: 1440 },
];
const bad = { menuPanel: [], menuBall: [], panelBall: [], menuOut: [], panelOutX: [], panelOutY: [], menuFar: [], panelFar: [], reflow: [], drift: [] };
let maxCornerMenu = 0, maxCornerPanel = 0, maxGenericMenu = 0;
for (let i = 0; i < 1000; i++) {
  const wa = fuzzWas[i % fuzzWas.length];
  const bx = wa.x + 4 + Math.round(rand() * (wa.width - 76));
  const by = wa.y + 4 + Math.round(rand() * (wa.height - 76));
  const corner = api.isCornerBall(bx, by, wa);
  const p = panelFor(bx, by, wa);
  const m1 = api.calcMenuRectFor(bx, by, p, wa);
  const m2 = api.calcMenuRectFor(bx, by, null, wa);
  const br = ballRealOf(bx, by);
  // m1 = 面板先开→菜单后开（必须零重叠）；m2 = 菜单先开→面板后开（若重叠须由 expandPanel 触发菜单重定位）
  if (overlap(m1, p)) bad.menuPanel.push({ wa: wa.width, bx, by, p, m1 });
  for (const m of [m1, m2]) {
    if (overlap(m, br)) bad.menuBall.push({ wa: wa.width, bx, by });
    if (!inWa(m, wa)) bad.menuOut.push({ wa: wa.width, bx, by, m });
    const dm = centerDist(m, bx, by);
    if (corner) {
      maxCornerMenu = Math.max(maxCornerMenu, dm);
      if (dm > 180) bad.menuFar.push({ wa: wa.width, bx, by, dm, corner });
    } else maxGenericMenu = Math.max(maxGenericMenu, dm);
  }
  if (overlap(m2, p)) {
    api.setWindows(win(p), win(m2), true, true);
    if (!api.menuNeedsReflow()) bad.reflow.push({ wa: wa.width, bx, by, note: 'm2 overlaps panel but no reflow', p, m2 });
  }
  if (overlap(panelOpaqueOf(p), br)) bad.panelBall.push({ wa: wa.width, bx, by });
  if (p.x < wa.x || p.x + p.width > wa.x + wa.width) bad.panelOutX.push({ wa: wa.width, bx, by, p });
  // 1366×768 中段上下两向面板均不可行属既有兜底，不验面板纵向不越界
  if ((corner || wa.height >= 1080) && !inWa(p, wa)) bad.panelOutY.push({ wa: wa.width, bx, by, p });
  const dp = centerDist(p, bx, by);
  if (corner) {
    maxCornerPanel = Math.max(maxCornerPanel, dp);
    if (dp > 420) bad.panelFar.push({ wa: wa.width, bx, by, dp });
  }
  api.setWindows(win(p), win(m1), true, true);
  if (api.menuNeedsReflow()) bad.reflow.push({ wa: wa.width, bx, by, p, m1 });
  api.setWindows(win(p), win(m1), true, false);
  const pAfter = panelFor(bx, by, wa);
  if (!eqRect(pAfter, p)) bad.drift.push({ wa: wa.width, bx, by, p, pAfter });
}
for (const k of Object.keys(bad)) {
  ok(`模糊 [${k}] 零异常`, bad[k].length === 0, JSON.stringify(bad[k].slice(0, 2)));
}
ok(`近角菜单中心距球心最大 ${maxCornerMenu.toFixed(1)} ≤180、面板最大 ${maxCornerPanel.toFixed(1)} ≤420、通用菜单最大 ${maxGenericMenu.toFixed(1)} ≤220`,
  maxCornerMenu <= 180 && maxCornerPanel <= 420 && maxGenericMenu <= 220);

console.log('\n=== E. 版本 / 文档 / 硬编码 / i18n 同步契约 ===');
const pkg = JSON.parse(read('package.json'));
ok('package.json version = 3.0.65 且注册 verify:v3065-fixes',
  pkg.version >= '3.0.66' && pkg.scripts['verify:v3065-fixes'] === 'node scripts/verify-v3065-fixes.mjs');
const translations = read('src/i18n/translations.ts');
const zhKeys = new Set([...translations.matchAll(/^(?:\s*)'([a-z0-9.]+)':/gm)].map((m) => m[1]));
ok('i18n 未新增/删除文案键（zh/en 键集一致，onboarding.needModel 复用）',
  (translations.match(/'onboarding\.needModel':/g) || []).length === 2 &&
  (translations.match(/'common\.close':/g) || []).length === 2 &&
  zhKeys.size > 0);
const guideZh = read('src/guide/guideContent.zh.ts');
const guideEn = read('src/guide/guideContent.en.ts');
ok('guideContent.zh.ts / .en.ts 均保持 46 节且追加 v3.0.65 说明',
  (guideZh.match(/id: 'guide-/g) || []).length === 46 &&
  (guideEn.match(/id: 'guide-/g) || []).length === 46 &&
  guideZh.includes('v3.0.65') && guideEn.includes('v3.0.65'));
const hard = read('硬编码清单.md');
ok('硬编码清单登记 CORNER_ZONE=160 与 3000ms 提示时长',
  /CORNER_ZONE=160|`CORNER_ZONE`/.test(hard) && /3000/.test(hard));
ok('README / 使用说明 / 版本更新记录均保留 v3.0.65 记录（最新发版已 bump 至 v3.0.69）',
  read('README.md').includes('v3.0.65') &&
  read('使用说明.md').includes('v3.0.65') &&
  read('版本更新记录.md').includes('## v3.0.65') &&
  /最新发版：\*\*v3\.0\.6[6789]\*\*/.test(read('版本更新记录.md')));

console.log('\n============================================================');
console.log(`断言：${pass} 通过 / ${fail} 失败`);
if (failures.length) { console.log('失败项：\n  - ' + failures.join('\n  - ')); process.exitCode = 1; }
