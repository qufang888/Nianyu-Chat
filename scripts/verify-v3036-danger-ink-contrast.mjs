#!/usr/bin/env node
/**
 * verify-v3036-danger-ink-contrast.mjs — v3.0.36 危险色文字令牌 `--color-danger-ink` 对比度闸门。
 *
 * ── 为什么需要它 ────────────────────────────────────────────────────────────
 * `--color-danger`(#ff4d4f) 同时承担两类语义：
 *   ① 文字色（错误提示正文 / 危险操作文字）；
 *   ② 图形色（描边、色条、徽标底纹、图表扇区）。
 * 它在浅色主题白底上只有 3.27:1（< WCAG AA 正文 4.5:1），深色主题面板也只有
 * 4.24~4.49:1 —— 两类语义混用导致「改它会连带改描边、不改又看不清」。
 * v3.0.36 拆出**文字专用**令牌 `--color-danger-ink`：浅色主题用加深红 #bc2124
 * （色相 358.6° ≈ 原 359.4°，观感同一支红），深色主题用提亮红 #ff8e91；
 * 描边 / 底纹 / 实心按钮底（--color-danger-solid*）一律仍用 `--color-danger` 不动。
 *
 * ── 本脚本查什么 ────────────────────────────────────────────────────────────
 *   A. 结构：@property 注册（<color>）、:root 兜底回落到 --color-danger、transition 列表登记、
 *      14 个主题块各自声明本令牌（不靠单点写死）。
 *   B. 行为（真实取值）：解析 variables.css 14 套主题的实际 token 值（var()/color-mix 按
 *      scripts/lib/dominantColor.ts 的规范实现求值），逐主题断言
 *      `--color-danger-ink` 压 6 个真实承载面 + 3 个危险底纹合成面 全部 ≥ 4.5:1；
 *      并断言图形语义 `--color-danger` 压 `--color-panel` 仍 ≥ 3.0:1（图形口径未退化）。
 *   C. 用法：CSS/TSX 中不再出现把 `--color-danger` 当 `color:` 文字用的写法（含内联 style）；
 *      描边/底纹/实心按钮底用法保留；两处实心底改 `--color-danger-solid`。
 *
 * 说明（诚实标注）：这是 token 求值 + WCAG 相对亮度计算，不是真机渲染像素采样；
 * 未对半透明承载面（vibrant/sand 顶栏等）做像素级验证。
 *
 * 用法：node scripts/verify-v3036-danger-ink-contrast.mjs
 * 退出码：0 = 全绿；1 = 至少一项失败。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const S = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const { contrastRatio, parseCssColor, parseCssColorWithAlpha, compositeOver, rgbToHex, resolveColorTokenVars } =
  await import(new URL('./lib/dominantColor.ts', import.meta.url).href);

let passed = 0;
let failed = 0;
function ok(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  PASS  ${name}`); }
  else { failed++; console.log(`  FAIL  ${name}${extra ? `  <<< ${extra}` : ''}`); }
}
function section(t) { console.log(`\n=== ${t} ===`); }
const AA_TEXT = 4.5;
const AA_GRAPHIC = 3.0;
const fmt = (v) => (Number.isFinite(v) ? v.toFixed(2) : 'n/a');

// ---------- 解析 variables.css 的主题块 ----------
const varsSrc = S('src/theme/variables.css');
const cssNoComment = varsSrc.replace(/\/\*[\s\S]*?\*\//g, '');

function topLevelBlocks(src) {
  const out = [];
  const opener = /^[ \t]*([^\s{}][^{}\n]*?)[ \t]*\{/gm;
  let m;
  while ((m = opener.exec(src)) !== null) {
    const sel = m[1].trim();
    const braceStart = src.indexOf('{', m.index);
    let depth = 0;
    let i = braceStart;
    for (; i < src.length; i++) {
      if (src[i] === '{') depth++;
      else if (src[i] === '}') { depth--; if (depth === 0) break; }
    }
    opener.lastIndex = i + 1;
    if (!sel || sel.startsWith('@') || sel.startsWith('*')) continue;
    out.push({ sel, body: src.slice(braceStart + 1, i) });
  }
  return out;
}
const collectVars = (body) => {
  const out = {};
  const re = /(--[\w-]+)\s*:\s*([^;]+);/g;
  let m;
  while ((m = re.exec(body)) !== null) out[m[1]] = m[2].trim();
  return out;
};
const blocks = topLevelBlocks(cssNoComment);
const rootBlock = blocks.find((b) => b.sel === ':root');
const rootVars = collectVars(rootBlock.body);
const themeSelRe = /^\[data-theme=['"]([^'"]+)['"]\]$/;
const themeBlocks = blocks
  .map((b) => ({ name: (b.sel.match(themeSelRe) || [])[1], body: b.body }))
  .filter((t) => t.name)
  .map((t) => ({ name: t.name, raw: collectVars(t.body), vars: resolveColorTokenVars({ ...rootVars, ...collectVars(t.body) }) }));

section('A. 结构断言（@property / :root / transition / 14 主题块）');
ok('解析到 14 个 [data-theme] 主题块', themeBlocks.length === 14, `count=${themeBlocks.length}`);
ok('@property --color-danger-ink 注册为 <color>（inherits）',
  /@property\s+--color-danger-ink\s*\{\s*syntax:\s*'<color>';\s*inherits:\s*true;\s*initial-value:\s*#bc2124;\s*\}/.test(varsSrc));
ok(':root 兜底 --color-danger-ink: var(--color-danger)（未声明主题行为不变）',
  /^var\(--color-danger\)$/.test((rootVars['--color-danger-ink'] || '').trim()));
ok(':root transition 列表登记 --color-danger-ink（主题切换与其它文字 token 同步）',
  /--color-danger-ink var\(--transition\)/.test(rootBlock.body));
const declaredInThemes = themeBlocks.filter((t) => t.raw['--color-danger-ink'] != null);
ok('14 个主题块全部显式声明 --color-danger-ink', declaredInThemes.length === 14,
  `declared=${declaredInThemes.length}`);

const LIGHT_THEMES = ['wechat', 'vibrant', 'frost', 'sand'];
const DARK_THEMES = ['dark', 'azure', 'galaxy', 'pine', 'ember', 'rose', 'cyber', 'graphite', 'indigo', 'aura'];
const LIGHT_LITERAL = '#bc2124';
const DARK_LITERAL = '#ff8e91';
const expectedInk = (name) => (LIGHT_THEMES.includes(name) ? LIGHT_LITERAL : DARK_LITERAL);
const wrongInk = themeBlocks
  .filter((t) => { const c = parseCssColor(t.vars['--color-danger-ink'] || ''); return !c || rgbToHex(c.r, c.g, c.b).toLowerCase() !== expectedInk(t.name); })
  .map((t) => `${t.name}=${t.raw['--color-danger-ink']}`);
ok('浅色 4 主题取 #bc2124 / 深色 10 主题取 #ff8e91（逐主题取值钉死）', wrongInk.length === 0, wrongInk.join('; '));
ok('--color-danger 原值 #ff4d4f 未被改（图形语义不变）',
  themeBlocks.every((t) => rgbToHex(...Object.values(parseCssColor(t.vars['--color-danger']))).toLowerCase() === '#ff4d4f'));

// ---------- 求值助手 ----------
/** 把「承载面 css」求成不透明底（alpha 合成到 fallbackBg，缺省取该主题 --color-bg / 白）。 */
function solidOf(css, fallbackHex = '#ffffff') {
  const withA = parseCssColorWithAlpha(css);
  if (!withA) return null; // 渐变等：本脚本跳过（由 verify-theme-surface-matrix 的色标口径覆盖）
  if (withA.a >= 0.999) return rgbToHex(withA.rgb.r, withA.rgb.g, withA.rgb.b);
  const bg = parseCssColor(fallbackHex);
  if (!bg) return null;
  const c = compositeOver({ rgb: withA.rgb, a: withA.a }, bg);
  return rgbToHex(c.r, c.g, c.b);
}
/** 危险色底纹合成面：danger p% 叠在 baseHex 上（不透明输出）。 */
function tintOver(baseHex, dangerHex, pct) {
  const base = parseCssColor(baseHex);
  const danger = parseCssColor(dangerHex);
  if (!base || !danger) return null;
  const p = pct / 100;
  return rgbToHex(
    Math.round(danger.r * p + base.r * (1 - p)),
    Math.round(danger.g * p + base.g * (1 - p)),
    Math.round(danger.b * p + base.b * (1 - p)),
  );
}
const SURFACES = [
  ['--color-panel', '面板/弹窗/设置页'],
  ['--color-panel-alt', '次级面板'],
  ['--color-chat-bg', '聊天区底'],
  ['--color-hover', '悬停面'],
  ['--color-input-bg', '输入框底'],
  ['--color-select-bg', '选中行底'],
];

section('B. 14 主题 × 承载面 实测（WCAG 2.x 相对亮度比）');
console.log('  主题       ink      最差承载面                    最差比   其它面最小值');
const rows = [];
const bad = [];
for (const t of themeBlocks) {
  const inkResolved = resolveColorTokenVars({ ...rootVars, ...t.raw })['--color-danger-ink'];
  const inkSolid = solidOf(inkResolved);
  const danger = t.vars['--color-danger'];
  // 半透明承载面（aura 的 --color-hover 等）叠在本主题面板上：先取 panel，再退 bg
  const panelSolid = solidOf(t.vars['--color-panel'] || '');
  const themeBg = panelSolid || solidOf(t.vars['--color-bg'] || '#ffffff') || '#ffffff';
  const perSurface = [];
  for (const [tok, label] of SURFACES) {
    const surf = solidOf(t.vars[tok] || '', themeBg);
    if (!surf) continue;
    const ratio = contrastRatio(inkSolid, surf);
    perSurface.push({ label: `${tok} (${label})`, ratio });
    if (!(ratio >= AA_TEXT)) bad.push(`${t.name} ink×${tok} = ${fmt(ratio)} < ${AA_TEXT}`);
    // 危险底纹面：10% / 12% / 14% danger 叠在面板/次级面板上（error-bubble / qip-error / qip-badge-bad / globalErrorHandler）
    if (tok === '--color-panel' || tok === '--color-panel-alt') {
      for (const pct of [10, 12, 14]) {
        const tinted = tintOver(surf, danger, pct);
        const r2 = contrastRatio(inkSolid, tinted);
        perSurface.push({ label: `${tok}+danger ${pct}%`, ratio: r2 });
        if (!(r2 >= AA_TEXT)) bad.push(`${t.name} ink×${tok}+danger${pct}% = ${fmt(r2)} < ${AA_TEXT}`);
      }
    }
  }
  const worst = perSurface.reduce((a, b) => (b.ratio < a.ratio ? b : a), { label: '-', ratio: Infinity });
  rows.push({ name: t.name, ink: inkSolid, worst, count: perSurface.length });
  console.log(`  ${t.name.padEnd(9)}  ${inkSolid}  ${worst.label.padEnd(28)}  ${fmt(worst.ratio).padStart(5)}`);
}
ok('全部 14 主题 × 所有承载面（含危险底纹 10/12/14%）--color-danger-ink ≥ 4.5:1',
  bad.length === 0, bad.slice(0, 8).join('; ') + (bad.length > 8 ? ` …(共 ${bad.length})` : ''));

// 图形语义回归：--color-danger 压面板仍 ≥ 3.0（描边/色条/徽标边框不因本次拆分贬值）
section('C. 图形语义回归：--color-danger 压 --color-panel ≥ 3.0:1');
const badGraphic = [];
for (const t of themeBlocks) {
  const panel = solidOf(t.vars['--color-panel'] || '', solidOf(t.vars['--color-bg'] || '#ffffff') || '#ffffff');
  if (!panel) { badGraphic.push(`${t.name} panel 不可解析`); continue; }
  const ratio = contrastRatio(t.vars['--color-danger'], panel);
  if (!(ratio >= AA_GRAPHIC)) badGraphic.push(`${t.name} ${fmt(ratio)} < ${AA_GRAPHIC}`);
}
ok('--color-danger × --color-panel 14 主题全部 ≥ 3.0:1（图形/描边口径）', badGraphic.length === 0, badGraphic.join('; '));

// ---------- D. 用法断言：文字已全部迁移，描边/底纹/实心按钮未动 ----------section('D. 用法断言（CSS / TSX 文字用法迁移完成，非文字用法保留）');
const indexCss = S('src/styles/index.css');
const charCss = S('src/styles/character-panel.css');
const tsxFiles = [
  'src/components/ChatWindow.tsx', 'src/components/MiniChat.tsx', 'src/components/Settings.tsx',
  'src/components/ModelEditor.tsx', 'src/components/ModelCompare.tsx', 'src/components/CursorSettings.tsx',
  'src/components/MediaApiConfigEditor.tsx', 'src/utils/globalErrorHandler.ts',
];
const allCss = indexCss + '\n' + charCss;
const allTsx = tsxFiles.map((f) => S(f)).join('\n');

// 1) 文本用法不得再直接引用 --color-danger（`color:` 后跟 var(--color-danger[,)]），兼容 border-left-color 等前缀
const TEXT_DANGER_RE = /(?<![-\w])color:\s*var\(--color-danger\s*[,)]/g;
const cssTextHits = (allCss.match(TEXT_DANGER_RE) || []).length;
const tsxTextHits = (allTxtDanger(allTsx)).length;
ok('CSS 中 `color: var(--color-danger…)` 文本用法 = 0 处', cssTextHits === 0, `hits=${cssTextHits}`);
ok('TSX/TS 内联 `color: \'var(--color-danger…)\'` 文本用法 = 0 处', tsxTextHits === 0, `hits=${tsxTextHits}`);

function allTxtDanger(src) {
  const out = [];
  const re = /(?<![-\w])color:\s*['"`]var\(--color-danger\s*[,)]/g;
  let m;
  while ((m = re.exec(src)) !== null) out.push(m[0]);
  return out;
}

// 2) --color-danger-ink 已被真实消费（不是只声明不用的空令牌）
const inkCssUses = (allCss.match(/var\(--color-danger-ink/g) || []).length;
const inkTsxUses = (allTsx.match(/var\(--color-danger-ink/g) || []).length;
ok('CSS 至少 10 处文字改用 --color-danger-ink', inkCssUses >= 10, `uses=${inkCssUses}`);
ok('TSX/TS 内联至少 15 处文字改用 --color-danger-ink', inkTsxUses >= 15, `uses=${inkTsxUses}`);

// 3) 非文字语义保留：描边/底纹/色条仍走 --color-danger
ok('描边/色条用法保留（index.css border-color/边框 ≥4 处）',
  (allCss.match(/border(?:-(?:left-|top-)?color)?:\s*(?:[^;]*)\bvar\(--color-danger\b(?!-ink)/g) || []).length >= 4);
ok('底纹 color-mix(--color-danger …) 用法保留（≥4 处）',
  (allCss.match(/color-mix\(in srgb, var\(--color-danger\) \d+%, transparent\)/g) || []).length >= 4);
ok('character-panel.css .dc-coll-del 文字改 ink、描边保留 danger',
  /\.dc-coll-del\s*\{\s*color:\s*var\(--color-danger-ink\);\s*border-color:\s*color-mix\(in srgb, var\(--color-danger\) 40%, transparent\);/.test(charCss));

// 4) 实心底用法：两处改 --color-danger-solid（白字 6.09:1），其余 solid 用法未动
ok('.story-del:hover 底改 --color-danger-solid（原 #e5484d 白字不达 AA）',
  /\.story-del:hover\s*\{\s*background:\s*var\(--color-danger-solid,\s*#b3342f\);\s*color:\s*#fff;/.test(indexCss));
ok('.queue-dock-badge 底改 --color-danger-solid',
  /\.queue-dock-badge\s*\{[^}]*background:\s*var\(--color-danger-solid\);\s*color:\s*#fff;/s.test(indexCss));
ok('solid 令牌定义与其它 solid 用法未动（:root 保留 #b3342f / #8f2823）',
  /--color-danger-solid:\s*#b3342f;/.test(varsSrc) && /--color-danger-solid-border:\s*#8f2823;/.test(varsSrc) &&
  (indexCss.match(/var\(--color-danger-solid\b/g) || []).length >= 5);
ok('不再有 `background: var(--color-danger)` / `background: var(--color-danger,`（无白字压亮红）',
  !/background:\s*var\(--color-danger\s*[,)]/.test(allCss));

// 5) 引导页 271/280 用 --color-danger-solid（白字底用法）保持不动
const onboarding = S('src/components/OnboardingWizard.tsx');
ok('OnboardingWizard 仍用 --color-danger-solid（白字底用途未误改）',
  /color: 'var\(--color-danger-solid\)'/.test(onboarding) && !/var\(--color-danger-ink/.test(onboarding));

// 6) 图形用途（CursorSettings 十字/底纹、Settings 状态点、图表扇区）保持 --color-danger
const cursorSettings = S('src/components/CursorSettings.tsx');
ok('CursorSettings 十字/底纹/描边仍用 --color-danger（图形用途未误改）',
  /background: 'var\(--color-danger\)'/.test(cursorSettings) &&
  /color-mix\(in srgb, var\(--color-danger\) 18%, transparent\)/.test(cursorSettings) &&
  /color-mix\(in srgb, var\(--color-danger\) 60%, transparent\)/.test(cursorSettings));
const settings = S('src/components/Settings.tsx');
ok('Settings 状态点 background 仍用 --color-danger（图形用途未误改）',
  /background: !sv\.enabled \? 'var\(--color-text-secondary\)' : sv\.status === 'connected' \? 'var\(--color-success\)' : 'var\(--color-danger\)'/.test(settings));
ok('statsChart 主题语义色种子清单仍含 --color-danger（图表扇区用途未误改）',
  /'--color-danger',/.test(S('src/utils/statsChart.ts')));

console.log('');
console.log(`SUMMARY: ${passed}/${passed + failed} passed`);
if (failed > 0) {
  console.error('DANGER_INK_CONTRAST_VERIFY=FAIL');
  process.exitCode = 1;
} else {
  console.log('DANGER_INK_CONTRAST_VERIFY=PASS');
}
