#!/usr/bin/env node
/**
 * verify-v3071-theme-smooth.mjs — v3.0.71 主题切换「残余跳变」全量审计门禁（静态解析，无浏览器依赖）。
 *
 * 背景（用户反馈）：两主题切换颜色变化不顺滑、有「一卡一卡的跳变」。v3.0.66 已完成
 * OKLab 混色层 + 0.3s 分段线性缓动；本轮对全部主题令牌做**逐对差分**审计，保证
 * 「任意两个主题之间值不同的令牌」都有一条插值路径，不允许存在瞬时跳变的颜色令牌。
 *
 * 分类口径：
 *   A) OKLab 混色层：variables.css :root 以 color-mix(in oklab, --X-from, --X-to, lerp) 定义
 *      且 themeLerp.THEME_LERP_TOKENS 收录（--X 以 --X-to 形式在各主题块声明）；
 *   B) @property 注册 + :root transition（var(--theme-transition) 单点插值）；
 *   B') 渐变停靠点覆盖：原令牌（--color-bg / --app-bg / --titlebar-bg / --color-bubble-user）
 *      本体不注册，但全部视觉消费走已注册的 s1..s4/angle/p2/p3 停靠点（v3.0.40 机制）；
 *   C) 无任何动画路径 → **判失败**（本轮修复前为 --radius / --radius-sm，已补注册）。
 *
 * 断言：
 *   1. C 类颜色令牌全集为空（逐令牌给出「哪些主题对」差分证据）；
 *   2. @property 注册总数 ≥ 跨主题差分令牌数（拦截漏注册回归）；
 *   3. linear() 兼容性：package.json electron 版本 → Chromium ≥113（linear() 支持下限），
 *      且 :root --theme-transition 含 linear(0, 0.08 15%, 0.92 85%, 1)；
 *   4. .anim-off / data-anim-off~='theme' 收敛规则存在（transition: none !important）
 *      ——新纳入插值的 --radius/--radius-sm 同样被该规则瞬时收敛；
 *   5. 接受清单（不可动画项）显式登记：--shadow-panel（@property 无 <shadow> 语法、
 *      aura 双影列表长度不一致、几何差异主导感知）；
 *   6. 渐变主题（vibrant/aura）每组视觉渐变都有对应已注册停靠点（background-image
 *      无「必然跳变」路径）；
 *   7. themeLerp 连切续接：快照失败时保留在位 -from（源码级断言）。
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const vars = readFileSync(join(ROOT, 'src/theme/variables.css'), 'utf8').replace(/\r/g, '');
const indexCss = readFileSync(join(ROOT, 'src/styles/index.css'), 'utf8').replace(/\r/g, '');
const lerpTs = readFileSync(join(ROOT, 'src/theme/themeLerp.ts'), 'utf8').replace(/\r/g, '');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

let pass = 0, fail = 0;
const failures = [];
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name + (extra ? '  [' + extra + ']' : '')); }
  else { fail++; failures.push(name + (extra ? '  <<< ' + extra : '')); console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};

/* ---------- 解析 @property 注册 ---------- */
const props = new Map(); // name -> syntax
for (const m of vars.matchAll(/@property\s+(--[\w-]+)\s*\{\s*syntax:\s*'([^']+)'/g)) {
  props.set(m[1], m[2]);
}

/* ---------- 解析 :root transition 块成员 ---------- */
const transStart = vars.indexOf('  transition:\n');
const transEnd = vars.indexOf('  /* v2.3.101：文字用主色默认');
if (transStart < 0 || transEnd < 0 || transEnd <= transStart) {
  console.error('无法定位 :root transition 块'); process.exit(2);
}
const transBlock = vars.slice(transStart, transEnd);
const transitioned = new Set(
  [...transBlock.matchAll(/(--[\w-]+)\s+var\(--theme-transition\)/g)].map((m) => m[1]),
);

/* ---------- 解析 :root 的 OKLab 混色层定义 ---------- */
const lerpTokens = new Set(
  [...vars.matchAll(/(--[\w-]+):\s*color-mix\(in oklab,\s*var\((--[\w-]+-from)/g)].map((m) => m[1]),
);
const LERP_BLOCK = lerpTs.slice(lerpTs.indexOf('THEME_LERP_TOKENS'), lerpTs.indexOf('let lerpCleanupTimer'));
const LERP_TS = [...LERP_BLOCK.matchAll(/'(--[\w-]+)'/g)].map((m) => m[1]);
ok('themeLerp.ts THEME_LERP_TOKENS 与 variables.css :root oklab 混色层一一对应',
  LERP_TS.length === lerpTokens.size && LERP_TS.every((t) => lerpTokens.has(t)),
  `css=${lerpTokens.size} ts=${LERP_TS.length}`);

/* ---------- 解析 14 套主题块 ---------- */
const THEMES = ['wechat', 'dark', 'vibrant', 'azure', 'galaxy', 'pine', 'ember',
  'frost', 'rose', 'cyber', 'graphite', 'indigo', 'sand', 'aura'];
const themeDecls = new Map(); // theme -> Map(token -> value)
for (const t of THEMES) {
  const m = vars.match(new RegExp(`\\[data-theme='${t}'\\]\\s*\\{([\\s\\S]*?)\\n\\}`));
  if (!m) { console.error('缺少主题块 ' + t); process.exit(2); }
  const decls = new Map();
  for (const d of m[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) decls.set(d[1], d[2].trim());
  themeDecls.set(t, decls);
}

/* ---------- 全量差分：跨主题「值不同」的令牌全集 ---------- */
const allTokens = new Set();
for (const d of themeDecls.values()) for (const k of d.keys()) allTokens.add(k);
// :root 兜底值参与差分（某主题未声明而其它主题声明 → 也构成差分，如 cyber 的 --color-checkbox-check）
const rootDecls = new Map();
const rootBlock = vars.slice(vars.indexOf(':root {'), transStart);
for (const d of rootBlock.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) rootDecls.set(d[1], d[2].trim());

const diffs = new Map(); // token -> [themeA, themeB] 差分对样本
for (const tok of allTokens) {
  const vals = THEMES.map((t) => themeDecls.get(t).has(tok) ? themeDecls.get(t).get(tok) : (rootDecls.get(tok) ?? null));
  const base = vals[0];
  for (let i = 1; i < vals.length; i++) {
    if (vals[i] !== base) { diffs.set(tok, [THEMES[0], THEMES[i], base, vals[i]]); break; }
  }
}

/* ---------- 分类 ---------- */
const STOP_COVERED = {
  '--color-bg': ['--color-bg-s1', '--color-bg-s2', '--color-bg-s3', '--color-bg-s4', '--color-bg-angle', '--color-bg-p2', '--color-bg-p3'],
  '--app-bg': ['--app-bg-s1', '--app-bg-s2', '--app-bg-s3', '--app-bg-s4', '--app-bg-angle', '--app-bg-p2', '--app-bg-p3'],
  '--titlebar-bg': ['--titlebar-bg-s1', '--titlebar-bg-s2', '--titlebar-bg-angle'],
  '--color-bubble-user': ['--color-bubble-user-s1', '--color-bubble-user-s2', '--color-bubble-user-angle'],
};
const ACCEPT_LIST = new Set([
  // 非可插值接受清单（理由见文件头与 variables.css v3.0.71 注释）：
  // --shadow-panel：box-shadow 整值不可注册（@property 无 <shadow> 语法）；aura 双影
  // 与其余主题单影列表长度不一致；offset/blur 几何差异（1px 3px ↔ 8px 32px）主导感知，
  // 拆色注册后几何仍单帧跳变，收益边际、回归风险大 → 接受。
  '--shadow-panel',
]);
const isColorish = (v) => /#|rgba?\(|hsla?\(|color-mix|oklab|transparent|gradient/i.test(v);
void isColorish;
const classified = { A: [], B: [], Bstop: [], C: [] };
for (const [tok, [a, b, va, vb]] of diffs) {
  if (ACCEPT_LIST.has(tok)) { classified.C.push(tok); continue; } // 接受清单项计入 C 类但豁免颜色判定
  if (lerpTokens.has(tok) || (tok.endsWith('-to') && lerpTokens.has(tok.slice(0, -3)))) { classified.A.push(tok); continue; }
  if (transitioned.has(tok) && props.has(tok)) { classified.B.push(tok); continue; }
  if (STOP_COVERED[tok] && STOP_COVERED[tok].every((s) => props.has(s) && transitioned.has(s))) { classified.Bstop.push(tok); continue; }
  classified.C.push(tok);
}
const cEvidence = classified.C
  .filter((t) => !ACCEPT_LIST.has(t))
  .map((t) => {
    const [a, b, va, vb] = diffs.get(t);
    return `${t}（${a}: ${va} ↔ ${b}: ${vb}）`;
  });

console.log('\n=== 差分令牌分类（跨 14 套主题值不同的令牌共 ' + diffs.size + ' 个） ===');
console.log(`  A) OKLab 混色层: ${classified.A.length} 个`);
console.log(`  B) @property + :root transition: ${classified.B.length} 个`);
console.log(`  B') 渐变停靠点覆盖: ${classified.Bstop.join(', ')}`);
console.log(`  C) 无动画路径: ${classified.C.length ? classified.C.join(', ') : '（空）'}`);

ok('C 类颜色令牌全集为空（无瞬时跳变的主题色令牌）', cEvidence.length === 0, cEvidence.join(' | '));
ok('C 类非 color 令牌全集为空（--radius/--radius-sm 已补注册，--shadow-panel 列入接受清单）',
  classified.C.every((t) => ACCEPT_LIST.has(t)), classified.C.filter((t) => !ACCEPT_LIST.has(t)).join(' | '));
ok('本轮修复锚点：--radius / --radius-sm 已注册为 <length> 并纳入 :root 过渡',
  props.get('--radius') === '<length>' && props.get('--radius-sm') === '<length>' &&
  transitioned.has('--radius') && transitioned.has('--radius-sm'));
ok('接受清单显式登记 --shadow-panel（不可注册 <shadow>，理由见文件头）', ACCEPT_LIST.has('--shadow-panel'));

/* ---------- 断言 2：@property 注册总数 ≥ 差分令牌数 ---------- */
ok('@property 注册总数 ≥ 跨主题差分令牌数', props.size >= diffs.size, `props=${props.size} diffs=${diffs.size}`);

/* ---------- 断言 3：linear() 兼容性 ---------- */
// electron 32.x → Chromium 128（官方版本对照）；linear() 自 Chrome 113 起支持。
const ELECTRON_CHROMIUM = { 31: 126, 32: 128, 33: 130, 34: 132, 35: 134, 36: 136 };
const electronMajor = parseInt(String(pkg.devDependencies?.electron || pkg.dependencies?.electron || '').replace(/[^\d]/g, ' '), 10);
const chromium = ELECTRON_CHROMIUM[electronMajor];
ok('linear() 兼容：electron 主版本可映射到 Chromium 且 ≥113',
  Number.isFinite(electronMajor) && chromium >= 113, `electron=${electronMajor} → chromium=${chromium}`);
ok(':root --theme-transition 含 0.3s × anim-speed + linear(0, 0.08 15%, 0.92 85%, 1)',
  vars.includes('--theme-transition: calc(0.3s * var(--anim-speed, 1)) linear(0, 0.08 15%, 0.92 85%, 1);'));

/* ---------- 断言 4：.anim-off 收敛规则覆盖 ---------- */
ok('index.css html.anim-off / data-anim-off~="theme" 收敛规则存在（覆盖全部 :root 插值令牌）',
  /html\.anim-off,\s*\nhtml\[data-anim-off~="theme"\]\s*\{\s*\n\s*transition:\s*none\s*!important;/.test(indexCss));

/* ---------- 断言 6：渐变主题停靠点齐全（background-image 无跳变路径） ---------- */
for (const gt of ['vibrant', 'aura']) {
  const d = themeDecls.get(gt);
  const need = ['--app-bg-s1', '--app-bg-s2', '--app-bg-s3', '--app-bg-s4',
    '--color-bg-s1', '--color-bg-s2', '--color-bg-s3', '--color-bg-s4'];
  ok(`[${gt}] 渐变背景全部由已注册停靠点承载（无原生渐变直渲染跳变）`,
    need.every((t) => d.has(t) && props.has(t) && transitioned.has(t)));
}

/* ---------- 断言 7：themeLerp 连切续接加固 ---------- */
ok('themeLerp 快照失败时保留在位 -from（连切从当前插值中间值续接，非归零重放）',
  lerpTs.includes("else if (!root.style.getPropertyValue(`${t}-from`))"));

/* ---------- 汇总 ---------- */
console.log(`\n${fail === 0 ? '✅' : '❌'} v3.0.71 主题切换顺滑审计：${pass} 通过 / ${fail} 失败`);
if (failures.length) { console.log('失败项：'); failures.forEach((f) => console.log('  ✗ ' + f)); }
process.exitCode = fail === 0 ? 0 : 1;
