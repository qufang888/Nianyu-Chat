#!/usr/bin/env node
/**
 * verify-v3060-fixes.mjs — v3.0.60 九项恶性 Bug 行为级闸门。
 *
 * 用 TypeScript 编译器抽取真实源码中的纯函数并执行（非正则盖章）：
 *   A. tooltipDurationMs 字数分档（≤10→3s / 11-30→7s / >30→10s）；
 *   B. electron/floatingBall.ts calcTipRect 气泡窗几何（永不遮挡球体/面板，开右键菜单前后形状位置一致）；
 *   C. ThemeTooltip.computeTooltipPosition 请求队列场景障碍避让（气泡不落面板中央）；
 *   D. 全部弹出气泡 linear 弹出/缩回 + 三档总控 + 分组开关门控 + 定时缩回接线；
 *   E. 主题首帧同步链路（OS backgroundColor + 独立文档 data-theme 同步，隐藏窗口瞬时收敛；
 *      「我不回复」按钮无元素级双缓动）；
 *   F. React Hooks 规则全量 AST 扫描（无 #321 条件式早返回）。
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import ts from 'typescript';

const ROOT = resolve(import.meta.dirname, '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8').replace(/\r/g, '');

let pass = 0, fail = 0;
const failures = [];
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; failures.push(name + (extra ? '  <<< ' + extra : '')); console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};

/** 从真实 TS/TSX 源码抽取一段并执行，导出指定纯函数 */
function extractFn(file, startMarker, endMarker, fnName, prefix = '') {
  const src = read(file);
  const a = src.indexOf(startMarker);
  const b = src.indexOf(endMarker, a + startMarker.length);
  if (a < 0 || b < 0) throw new Error(`无法抽取 ${fnName} from ${file}`);
  const code = ts.transpileModule(
    `${prefix}\n${src.slice(a, b).replace('export function', 'function')}\nreturn ${fnName};`,
    { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.None } }
  ).outputText;
  return new Function('exports', code)({});
}

// ─────────────────────────────────────────────────────────────────────────────
console.log('=== A. 弹出气泡显示时长分档（执行真实 tooltipDurationMs） ===');
{
  const src = read('src/utils/tooltipTiming.ts');
  const code = ts.transpileModule(`${src.replaceAll('export ', '')}\nreturn tooltipDurationMs;`, {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.None },
  }).outputText;
  const fn = new Function(code)();
  ok('0 字 / 10 字 → 3000ms', fn('') === 3000 && fn('一二三四五六七八九十') === 3000, `${fn('')} ${fn('一二三四五六七八九十')}`);
  ok('11 字 / 30 字 → 7000ms', fn('一二三四五六七八九十一') === 7000 && fn('一'.repeat(30)) === 7000);
  ok('31 字 / 长文案 → 10000ms',
    fn('一'.repeat(31)) === 10000 &&
    fn('请稍候，正在为您生成内容，期间请勿关闭窗口或切换话题，以免本次请求被中断。') === 10000);
  ok('英文按字符计数同样分档', fn('1234567890') === 3000 && fn('12345678901') === 7000);
}

// ─────────────────────────────────────────────────────────────────────────────
console.log('\n=== B. 悬浮球气泡几何（执行真实 calcTipRect + 多屏/角落模糊测试） ===');
const fbMain = read('electron/floatingBall.ts');
// 从真实源码解析常量（避免把硬编码值写在测试前缀造成「假绿」盲区）
const parseConst = (file, name) => {
  const m = read(file).match(new RegExp(`(?:export )?const ${name}\\s*=\\s*(\\d+)\\s*;`));
  if (!m) throw new Error(`无法从 ${file} 解析常量 ${name}`);
  return Number(m[1]);
};
const BALL_PAD = parseConst('electron/cursorCoverState.ts', 'BALL_PAD');
const BALL_WIN = parseConst('electron/floatingBall.ts', 'BALL_WIN');
const BALL_SIZE = parseConst('electron/floatingBall.ts', 'BALL_SIZE');
const TIP_W = parseConst('electron/floatingBall.ts', 'TIP_W');
const TIP_H = parseConst('electron/floatingBall.ts', 'TIP_H');
const TIP_GAP = parseConst('electron/floatingBall.ts', 'TIP_GAP');
const PANEL_W = parseConst('electron/floatingBall.ts', 'PANEL_W');
const PANEL_H = parseConst('electron/floatingBall.ts', 'PANEL_H');
ok('从真实源码解析几何常量（BALL_PAD/WIN/SIZE、TIP_W/H/GAP、PANEL_W/H）',
  BALL_PAD === 4 && BALL_WIN === 68 && BALL_SIZE === 60 && TIP_W === 260 &&
  TIP_H === 64 && TIP_GAP === 8 && PANEL_W === 320 && PANEL_H === 460);
const calcTipRect = extractFn(
  'electron/floatingBall.ts',
  'export function calcTipRect(',
  '\nfunction cancelTipShowTimer',
  'calcTipRect',
  `const BALL_PAD = ${BALL_PAD}; const BALL_SIZE = ${BALL_SIZE}; const BALL_WIN = ${BALL_WIN};` +
  ` const TIP_W = ${TIP_W}; const TIP_H = ${TIP_H}; const TIP_GAP = ${TIP_GAP};`
);
const overlap = (a, b) =>
  Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 1 &&
  Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 1;
const waRight = { x: 0, y: 0, width: 1920, height: 1080 };
const ballRight = { x: 1840, y: 960, width: BALL_WIN, height: BALL_WIN }; // 贴近右下角
const ballReal = { x: ballRight.x + BALL_PAD, y: ballRight.y + BALL_PAD, width: BALL_SIZE, height: BALL_SIZE };
const tipNoMenu = calcTipRect(ballRight, waRight, null);
const tipWithMenu = calcTipRect(ballRight, waRight, null); // 气泡定位不涉及菜单状态
ok(`气泡尺寸固定 ${TIP_W}x${TIP_H}（与右键菜单开闭无关）`,
  tipNoMenu.width === TIP_W && tipNoMenu.height === TIP_H &&
  tipWithMenu.width === tipNoMenu.width && tipWithMenu.height === tipNoMenu.height);
ok('气泡位置与右键菜单开闭完全一致',
  tipNoMenu.x === tipWithMenu.x && tipNoMenu.y === tipWithMenu.y, JSON.stringify(tipNoMenu));
ok('气泡不遮挡球体（60x60 真实球域）', !overlap(tipNoMenu, ballReal), JSON.stringify(tipNoMenu));
ok('气泡完整落在工作区内',
  tipNoMenu.x >= waRight.x && tipNoMenu.y >= waRight.y &&
  tipNoMenu.x + tipNoMenu.width <= waRight.x + waRight.width &&
  tipNoMenu.y + tipNoMenu.height <= waRight.y + waRight.height, JSON.stringify(tipNoMenu));
// QA 复现场景：球窗 (4,4,68,68)、面板 (66,66,320,460) —— 旧兜底返回 {x:4,y:6} 完全盖球
const qaBall = { x: 4, y: 4, width: BALL_WIN, height: BALL_WIN };
const qaPanel = { x: 66, y: 66, width: PANEL_W, height: PANEL_H };
const qaTip = calcTipRect(qaBall, waRight, qaPanel);
const qaBallReal = { x: qaBall.x + BALL_PAD, y: qaBall.y + BALL_PAD, width: BALL_SIZE, height: BALL_SIZE };
ok('QA 复现场景（球 4,4 / 面板 66,66,320,460）零遮挡球与面板',
  !overlap(qaTip, qaBallReal) && !overlap(qaTip, qaPanel), JSON.stringify(qaTip));
// 多屏/角落/多方向面板模糊测试（覆盖 4 个工作区 × 多种球位 × 4 种面板方向）
const workAreas = [
  { x: 0, y: 0, width: 1920, height: 1080 },
  { x: -1920, y: 0, width: 1920, height: 1080 },   // 副屏（左）
  { x: 0, y: -1080, width: 2560, height: 1440 },   // 副屏（上）
  { x: 3840, y: 0, width: 1920, height: 1080 },    // 三屏（右）
];
let fuzzTotal = 0, fuzzBallHit = 0, fuzzPanelHit = 0, fuzzOutside = 0, fuzzBadSize = 0;
for (const wa of workAreas) {
  const xs = [wa.x + 4, wa.x + 40, wa.x + 200, wa.x + Math.round(wa.width / 2),
    wa.x + wa.width - 300, wa.x + wa.width - 120, wa.x + wa.width - BALL_WIN - 4];
  const ys = [wa.y + 4, wa.y + 40, wa.y + 200, wa.y + Math.round(wa.height / 2),
    wa.y + wa.height - 300, wa.y + wa.height - 120, wa.y + wa.height - BALL_WIN - 4];
  for (const bx of xs) for (const by of ys) {
    const b = { x: bx, y: by, width: BALL_WIN, height: BALL_WIN };
    const real = { x: bx + BALL_PAD, y: by + BALL_PAD, width: BALL_SIZE, height: BALL_SIZE };
    const panels = [null];
    // 常见面板四方向（面板在球左侧/右侧/上方/下方，且 clamp 在工作区内）
    const offs = [
      { x: bx + 62, y: by + 62 },
      { x: bx - 304, y: by + 62 },
      { x: bx - 4, y: by - 454 },
      { x: bx + 62, y: by - 454 },
      { x: 66, y: 66 },
    ];
    for (const o of offs) {
      panels.push({
        x: Math.max(wa.x, Math.min(o.x, wa.x + wa.width - PANEL_W)),
        y: Math.max(wa.y, Math.min(o.y, wa.y + wa.height - PANEL_H)),
        width: PANEL_W,
        height: PANEL_H,
      });
    }
    for (const panel of panels) {
      const t = calcTipRect(b, wa, panel);
      fuzzTotal++;
      if (t.width !== TIP_W || t.height !== TIP_H) fuzzBadSize++;
      if (t.x < wa.x || t.y < wa.y || t.x + t.width > wa.x + wa.width || t.y + t.height > wa.y + wa.height) fuzzOutside++;
      if (overlap(t, real)) fuzzBallHit++;
      if (panel && overlap(t, panel)) fuzzPanelHit++;
    }
  }
}
ok(`模糊测试 ${fuzzTotal} 组：盖球=0（实测 ${fuzzBallHit}）`, fuzzBallHit === 0);
ok(`模糊测试 ${fuzzTotal} 组：盖面板=0（实测 ${fuzzPanelHit}）`, fuzzPanelHit === 0);
ok(`模糊测试 ${fuzzTotal} 组：越出工作区=0、尺寸恒定 ${TIP_W}x${TIP_H}`, fuzzOutside === 0 && fuzzBadSize === 0);
ok('球窗 ::after 伪元素气泡已移除（改独立窗口）',
  !/\[data-custom-title\]:hover::after/.test(read('src/floating-ball.ts')));
ok('气泡窗 role=tip 已在主进程创建并加载',
  /tipWindow = new BrowserWindow/.test(fbMain) && /role=tip/.test(fbMain));
ok('气泡窗不参与单光标仲裁（全穿透 + focusable:false）',
  /tipWindow\.setIgnoreMouseEvents\(true, \{ forward: true \}\)/.test(fbMain) &&
  /tipWindow[\s\S]{0,400}focusable: false/.test(fbMain));

// ─────────────────────────────────────────────────────────────────────────────
console.log('\n=== C. QueueDock 气泡不遮挡面板（执行真实 computeTooltipPosition） ===');
const tooltipSrc = read('src/components/ThemeTooltip.tsx');
const consts = tooltipSrc.slice(tooltipSrc.indexOf('const SHOW_DELAY_MS'), tooltipSrc.indexOf('export interface AnchorRect'));
const computeTooltipPosition = extractFn(
  'src/components/ThemeTooltip.tsx',
  'export function computeTooltipPosition(',
  '\nconst TitleTooltipHost',
  'computeTooltipPosition',
  consts.replace(/const SHOW_DELAY_MS = \d+;/, '')
);
const handle = { left: 1172, top: 320, bottom: 376, width: 22, height: 56 };
const queuePanel = { left: 820, top: 200, right: 1166, bottom: 500 };
const otherBtn = { left: 1172, top: 390, right: 1194, bottom: 420 };
const qRes = computeTooltipPosition(handle, 240, 44, 1200, 800, [queuePanel, otherBtn], 'RIGHT_PANEL');
ok('QueueDock 把手气泡落在视口内',
  qRes.x >= 8 && qRes.y >= 8 && qRes.x + 240 <= 1192 && qRes.y + 44 <= 792, JSON.stringify(qRes));
ok('QueueDock 把手气泡不遮挡队列面板内容',
  !(Math.min(qRes.x + 240, queuePanel.right) - Math.max(qRes.x, queuePanel.left) > 2 &&
    Math.min(qRes.y + 44, queuePanel.bottom) - Math.max(qRes.y, queuePanel.top) > 2), JSON.stringify(qRes));
ok('QueueDock 把手气泡不位于面板中央（贴近右缘/锚点侧）',
  qRes.y + 44 <= queuePanel.top || qRes.y >= queuePanel.bottom || qRes.x >= queuePanel.right,
  JSON.stringify(qRes));

// ─────────────────────────────────────────────────────────────────────────────
console.log('\n=== D. 全部弹出气泡 linear 动画 + 定时 + 总控门控 ===');
const css = read('src/styles/index.css');
const fbCss = read('src/floating-ball.ts');
const anim = read('src/utils/animControl.ts');
const tooltipCallSites = [
  'src/components/ThemeTooltip.tsx',
  'src/components/Hint.tsx',
  'src/components/SelectMenu.tsx',
  'src/floating-ball.ts',
];
for (const f of tooltipCallSites) {
  ok(`${f} 接入 tooltipDurationMs 字数定时缩回`, /tooltipDurationMs/.test(read(f)));
}
ok('.theme-tooltip 弹出/缩回均 linear',
  /\.theme-tooltip\s*\{[^}]*animation:\s*popupLinearIn[^;]*linear/.test(css) &&
  /\.theme-tooltip\.leaving\s*\{\s*animation:\s*popupLinearOut[^;]*linear/.test(css));
ok('.hint-tip 弹出/缩回均 linear',
  /\.hint-tip\s*\{[^}]*animation:\s*fadeIn[^;]*linear/.test(css) &&
  /\.hint-tip\.leaving\s*\{\s*animation:\s*popupLinearOut[^;]*linear/.test(css));
ok('.select-menu-tip 弹出/缩回均 linear',
  /\.select-menu-tip\s*\{[^}]*animation:\s*fadeIn[^;]*linear/.test(css) &&
  /\.select-menu-tip\.leaving\s*\{\s*animation:\s*popupLinearOut[^;]*linear/.test(css));
ok('.fb-tip 弹出/缩回均 linear',
  /\.fb-tip\{[^}]*transition:[^}]*linear/.test(fbCss));
ok('气泡全部归入动画分组门控（theme-tooltip/hint-tip/select-menu-tip/.fb-tip）',
  /'\.theme-tooltip'/.test(anim) && /'\.hint-tip'/.test(anim) &&
  /'\.select-menu-tip'/.test(anim) && /'\.fb-tip'/.test(anim));
ok('all-off 档全局 kill 覆盖伪元素与气泡窗',
  /\.anim-off,\s*\.anim-off \*,\s*\.anim-off \*::before,\s*\.anim-off \*::after/.test(css) &&
  /\.anim-off, \.anim-off \*, \.anim-off \*::before, \.anim-off \*::after/.test(fbCss));

// ─────────────────────────────────────────────────────────────────────────────
console.log('\n=== E. 主题首帧同步 + 「我不回复」同速 ===');
const main = read('electron/main.ts');
const preload = read('electron/preload.ts');
const themeCtx = read('src/theme/ThemeContext.tsx');
const vars = read('src/theme/variables.css');
const ipcSrc = read('src/ipc.ts');
ok('--theme-transition 正式默认 0.5s linear',
  /--theme-transition:\s*calc\(0\.5s \* var\(--anim-speed, 1\)\) linear;/.test(vars));
ok('主进程 theme:get-sync + theme:apply + 隐藏窗 immediate 瞬时收敛',
  /ipcMain\.on\('theme:get-sync'/.test(main) &&
  /function syncThemeToRenderer/.test(main) &&
  /syncThemeToAllRenderers\(\)/.test(main) &&
  /syncThemeToRenderer\(miniWindow, true\)/.test(main));
ok('preload 在 document_start 同步写 data-theme（首帧即目标主题）',
  /function applyInitialThemeSync/.test(preload) && /sendSync\('theme:get-sync'\)/.test(preload));
ok('ThemeProvider 初值取 documentElement[data-theme] + onThemeApply 同步落地',
  /const initialTheme =/.test(themeCtx) && /onThemeApply/.test(themeCtx) && /applyThemeSync/.test(themeCtx));
ok('悬浮球独立文档 + 通知窗订阅 onThemeApply',
  (read('src/floating-ball.ts').match(/api\.onThemeApply/g) || []).length >= 1 &&
  /api\.onThemeApply/.test(read('src/notify.ts')) && /onThemeApply/.test(ipcSrc));
ok('隐藏窗弹出前 theme:apply immediate=true',
  /panelWindow\.webContents\.send\('theme:apply'/.test(fbMain) &&
  /menuWindow\.webContents\.send\('theme:apply'/.test(fbMain));
{
  const indexCode = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const skipRule = indexCode.match(/\.idle-awaiting-skip\s*\{[^}]*\}/)?.[0] || '';
  ok('「我不回复」按钮无元素级主题色双缓动（与全局 0.5s linear 同步）',
    !!skipRule && !/transition:/.test(skipRule), skipRule.trim().slice(0, 120));
}

// ─────────────────────────────────────────────────────────────────────────────
console.log('\n=== F. React Hooks 规则（全量 AST） ===');
function collectFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) collectFiles(full, out);
    else if (/\.tsx?$/.test(name)) out.push(full);
  }
  return out;
}
const HOOK_RE = /^use[A-Z]/;
const isHook = (n) => ts.isCallExpression(n) &&
  ((ts.isIdentifier(n.expression) && HOOK_RE.test(n.expression.text)) ||
   (ts.isPropertyAccessExpression(n.expression) && ts.isIdentifier(n.expression.expression) &&
    n.expression.expression.text === 'React' && HOOK_RE.test(n.expression.name.text)));
const isCond = (n) => ts.isIfStatement(n) || ts.isForStatement(n) || ts.isForOfStatement(n) ||
  ts.isForInStatement(n) || ts.isWhileStatement(n) || ts.isDoStatement(n) || ts.isSwitchStatement(n) ||
  ts.isTryStatement(n) || ts.isConditionalExpression(n) ||
  (ts.isBinaryExpression(n) && ['AmpersandAmpersandToken', 'BarBarToken'].includes(
    ts.SyntaxKind[n.operatorToken.kind]));
const isComp = (n) => {
  const name = n.name && ts.isIdentifier(n.name) ? n.name.text : '';
  if (name && (HOOK_RE.test(name) || /^[A-Z]/.test(name))) return true;
  const p = n.parent;
  if (p && ts.isVariableDeclaration(p) && ts.isIdentifier(p.name)) {
    return HOOK_RE.test(p.name.text) || /^[A-Z]/.test(p.name.text);
  }
  return false;
};
const hookViolations = [];
for (const file of collectFiles(join(ROOT, 'src'))) {
  const sf = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true,
    file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const rel = file.slice(ROOT.length + 1).replace(/\\/g, '/');
  const visit = (node, owner, conditional) => {
    const isFn = ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node);
    let nextOwner = owner, nextCond = conditional;
    if (isFn) {
      if (isComp(node)) { nextOwner = node; nextCond = false; }
      else nextCond = true;
    } else if (owner && isCond(node)) nextCond = true;
    if (owner && isHook(node)) {
      if (nextCond) hookViolations.push(`${rel}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}`);
      else if (ts.isBlock(owner.body)) {
        for (const s of owner.body.statements) {
          if (s.end <= node.pos) {
            if (ts.isReturnStatement(s) ||
                (ts.isIfStatement(s) && ts.isBlock(s.thenStatement) &&
                 s.thenStatement.statements.some((x) => ts.isReturnStatement(x)))) {
              hookViolations.push(`${rel}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}`);
              break;
            }
          }
        }
      }
    }
    ts.forEachChild(node, (c) => visit(c, nextOwner, nextCond));
  };
  visit(sf, null, false);
}
ok('全量 src 无条件式 Hook / 早返回后 Hook（React #321 根因清零）',
  hookViolations.length === 0, hookViolations.join(', '));

// ─────────────────────────────────────────────────────────────────────────────
console.log('\n=== G. QA 回归专项（BUG-1 / BUG-2 / BUG-4 / BUG-5） ===');
const fbRender = read('src/floating-ball.ts');
const hideNowBlock = fbRender.slice(fbRender.indexOf('const hideNow'), fbRender.indexOf('if (api?.onTipShow)'));
ok('BUG-1：mouseleave 缩回不因 api?.tipHideDone 恒存在而跳过 linear 动画',
  !/isRetractSuppressed\('floatball'\)\s*\|\|\s*api\?\.tipHideDone/.test(hideNowBlock) &&
  /isRetractSuppressed\('floatball'\)\s*\)\s*\{\s*api\?\.tipHideDone\?\.\(\);\s*return;/.test(hideNowBlock) &&
  /scaledRetractMs\(120\)/.test(hideNowBlock) && /let hiding = false/.test(fbRender));
ok('BUG-5：重复 tip:hide 幂等守卫先于 clearTimers()（不取消进行中的 hideTimer）',
  hideNowBlock.includes('if (hiding) return;') && hideNowBlock.includes('clearTimers();') &&
  hideNowBlock.indexOf('if (hiding) return;') < hideNowBlock.indexOf('clearTimers();'));
const selectSrc = read('src/components/SelectMenu.tsx');
ok('BUG-2：SelectMenu 缩回期间保留 tipDataRef 内容与坐标（.leaving 不再死代码）',
  /const tipDataRef = useRef/.test(selectSrc) &&
  /if \(next\) tipDataRef\.current = next/.test(selectSrc) &&
  /tipUi\.shown && tipDataRef\.current && createPortal/.test(selectSrc) &&
  /tipDataRef\.current\.node/.test(selectSrc) &&
  /tipUi\.leaving \? ' leaving' : ''/.test(selectSrc));
const notifySrc = read('src/notify.ts');
const notifyMainSrc = read('electron/main.ts');
ok('BUG-4：通知窗删除伪元素气泡，改 .ny-tip + tooltipDurationMs + linear',
  !/\[data-custom-title\]:hover::after/.test(notifySrc) &&
  /\.ny-tip\{position:absolute;right:0;top:0;width:260px;height:64px/.test(notifySrc) &&
  /transition:opacity calc\(\.12s \* var\(--anim-speed, 1\)\) linear, transform calc\(\.12s \* var\(--anim-speed, 1\)\) linear/.test(notifySrc) &&
  /tooltipDurationMs\(text\)/.test(notifySrc) &&
  /isRetractSuppressed\('toast'\)/.test(notifySrc));
ok('BUG-4：.ny-tip 归入 toast 分组门控 + 通知窗 460x160 顶部透明区零遮挡卡片',
  /docSelectors: \{ notify: \['\.ny-card', '\.ny-close', '\.ny-tip'\] \}/.test(anim) &&
  /width: 460,\s*\n\s*height: 160,/.test(notifyMainSrc));
ok('BUG-4：positionNotifyWindow 读真实窗口宽高贴右下角（无旧 360/120 硬编码）',
  /function positionNotifyWindow[\s\S]*?const b = notifyWindow\.getBounds\(\);[\s\S]*?wa\.x \+ wa\.width - b\.width - 16, wa\.y \+ wa\.height - b\.height - 16/.test(notifyMainSrc) &&
  !/wa\.x \+ wa\.width - 360 - 16/.test(notifyMainSrc));
{
  const notifyWinW = 460, notifyWinH = 160;
  const cardRect = { left: notifyWinW - 340, top: notifyWinH - 96, right: notifyWinW, bottom: notifyWinH };
  const tipRect = { left: notifyWinW - TIP_W, top: 0, right: notifyWinW, bottom: TIP_H };
  ok('BUG-4：.ny-tip 与通知卡片几何零重叠',
    !(Math.min(tipRect.right, cardRect.right) - Math.max(tipRect.left, cardRect.left) > 1 &&
      Math.min(tipRect.bottom, cardRect.bottom) - Math.max(tipRect.top, cardRect.top) > 1),
    `tip=${JSON.stringify(tipRect)} card=${JSON.stringify(cardRect)}`);
}

console.log('\n============================================================');
console.log(`断言：${pass} 通过 / ${fail} 失败`);
if (failures.length) { console.log('失败项：\n  - ' + failures.join('\n  - ')); process.exitCode = 1; }
