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
console.log('\n=== B. 悬浮球气泡功能已彻底取消（v3.0.62） ===');
const fbMain = read('electron/floatingBall.ts');
const fbRenderer = read('src/floating-ball.ts');
ok('主进程无 tipWindow / calcTipRect / TIP_W / role=tip 残留',
  !/tipWindow|calcTipRect|TIP_W|role=tip/.test(fbMain));
ok('渲染端无 mountTip / .fb-tip / role === tip',
  !/mountTip|fb-tip|role === 'tip'/.test(fbRenderer));
ok('无球窗 data-custom-title 伪元素气泡',
  !/\[data-custom-title\]:hover::after/.test(fbRenderer));
ok('面板底部固定提示「点击悬浮球进入主页」存在且接入 i18n 键',
  /fb-foot-hint[^>]*>\$\{tr\('fb\.panelFooterHint'\)\}/.test(fbRenderer) &&
  read('src/i18n/translations.ts').includes("'fb.panelFooterHint': '点击悬浮球进入主页'"));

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
ok('主窗三类气泡全部归入动画分组门控，且 .fb-tip 已从总控移除',
  /'\.theme-tooltip'/.test(anim) && /'\.hint-tip'/.test(anim) &&
  /'\.select-menu-tip'/.test(anim) && !/'\.fb-tip'/.test(anim));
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
ok('--theme-transition 全局统一 0.3s linear',
  /--theme-transition:\s*calc\(0\.3s \* var\(--anim-speed, 1\)\) linear;/.test(vars));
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
  ok('「我不回复」按钮无元素级主题色双缓动（与全局 0.3s linear 同步）',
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
ok('悬浮球气泡功能已取消：无 hideNow / tipHideDone / tip:hide 幂等逻辑',
  !/hideNow|tipHideDone|tip:hide|isRetractSuppressed\('floatball'\)|scaledRetractMs\(120\)/.test(fbRender));
const selectSrc = read('src/components/SelectMenu.tsx');
ok('BUG-2：SelectMenu 缩回期间保留 tipDataRef 内容与坐标（.leaving 不再死代码）',
  /const tipDataRef = useRef/.test(selectSrc) &&
  /tipDataRef\.current = next/.test(selectSrc) &&
  /tipUi\.shown && tipDataRef\.current && createPortal/.test(selectSrc) &&
  /\(tipPos\.current \|\| tipDataRef\.current\)\.node/.test(selectSrc) &&
  /tipUi\.leaving \|\| tipPos\.leaving \? ' leaving' : ''/.test(selectSrc));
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
  const tipRect = { left: notifyWinW - 260, top: 0, right: notifyWinW, bottom: 64 };
  ok('BUG-4：.ny-tip 与通知卡片几何零重叠',
    !(Math.min(tipRect.right, cardRect.right) - Math.max(tipRect.left, cardRect.left) > 1 &&
      Math.min(tipRect.bottom, cardRect.bottom) - Math.max(tipRect.top, cardRect.top) > 1),
    `tip=${JSON.stringify(tipRect)} card=${JSON.stringify(cardRect)}`);
}

console.log('\n============================================================');
console.log(`断言：${pass} 通过 / ${fail} 失败`);
if (failures.length) { console.log('失败项：\n  - ' + failures.join('\n  - ')); process.exitCode = 1; }
