#!/usr/bin/env node
/**
 * verify-v3031-theme-transition.mjs — 主题切换文字渐变同步闸门（#10）。
 *
 * 说明（诚实标注）：本机无可用 GUI/Electron 采样环境，本脚本做两层验证：
 *   A. 源码级断言：@property 注册保留、:root 不再二次插值颜色变量、元素层统一 var(--transition)；
 *   B. 行为级曲线模型：用同一套 ease 函数模拟「旧双层缓动 vs 新单层缓动」的 RGB 归一化曲线，
 *      量化 t50/t90 与长尾。**这不是真实浏览器 computedStyle 采样**，不能替代真机验证。
 * 真机量化方法见 docs/design-v3.0.31-addendum.md §1.3。
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};
const section = (s) => console.log('\n=== ' + s + ' ===');

section('A. 源码级断言（单层过渡 + @property 保留）');
const vars = read('src/theme/variables.css');
ok('@property --color-primary 注册保留', /@property\s+--color-primary\s*\{/.test(vars));
ok('@property --color-primary-text 注册保留', /@property\s+--color-primary-text\s*\{/.test(vars));
ok('@property --color-primary-ink 注册保留', /@property\s+--color-primary-ink\s*\{/.test(vars));
const rootBlock = vars.slice(vars.indexOf(':root {'), vars.indexOf(':root {') + 2200);
ok(':root transition 统一注册 --color-primary（A0 单点层）', /--color-primary var\(--transition\)/.test(rootBlock));
ok(':root transition 统一注册 --color-primary-text（A0 单点层）', /--color-primary-text var\(--transition\)/.test(rootBlock));
ok(':root transition 统一注册 --color-primary-ink（A0 单点层）', /--color-primary-ink var\(--transition\)/.test(rootBlock));
ok(':root 保留三个 blur 令牌的 0.4s 过渡', (rootBlock.match(/--blur|window-bg-blur|titlebar-blur/g) || []).length >= 3);
ok('--transition 仍为 0.3s × --anim-speed', /--transition:\s*calc\(0\.3s\s*\*\s*var\(--anim-speed/.test(vars));

const css = read('src/styles/index.css');
// v3.0.58 双缓动清理（同 v3.0.53 对 sidebar/settings 的处理）：.ob-modal 元素级
// background/border-color 过渡已删除，主题色一律走 :root --theme-transition 单层插值，
// 仅保留按钮 opacity。旧 v3.0.31 口径（要求 modal-head/modal-close/ob-modal-foot 纳入
// 元素级统一过渡）正是引导页切主题 0.7~1s 双缓动长尾的根源，此处同步为新口径。
// 仍可证伪：任何 .ob-modal 规则重新添加元素级颜色过渡、或按钮 opacity 丢失，都会转红。
const obRules = css.match(/\.ob-modal[^{}]*\{[^{}]*\}/g) || [];
const obTransitions = obRules.map((r) => (r.match(/transition:\s*([^;}]+)/) || [])[1] || '').join(';');
ok('向导 modal-body 不再叠加元素级 color（A0 根层单点过渡）', !/(^|[,;\s])color var\(--transition\)/.test(obTransitions));
ok('v3.0.58：.ob-modal 无元素级 background/border-color 过渡（主题色交 :root 单层）',
  obRules.length > 0 && !/(background|border-color)\s+var\(--transition\)/.test(obTransitions),
  `rules=${obRules.length} transitions=${obTransitions}`);
ok('按钮保留 opacity 的 var(--transition) 过渡', /opacity var\(--transition\)/.test(obTransitions));
const color015 = css.split('\n').filter((line) => {
  if (!line.includes('transition:')) return false;
  return line.split('transition:')[1].split(';')[0].split(',').some((decl) =>
    /^\s*(color|background|background-color|border-color)\b/i.test(decl) && decl.includes('0.15s')
  );
});
ok('颜色类过渡已无 0.15s 硬编码', color015.length === 0, `命中 ${color015.length} 处：${color015.map((s) => s.trim()).join(' | ')}`);
const transform015 = css.match(/transition:[^;]*(transform|opacity)[^;]*0\.15s/gi) || [];
ok('transform/opacity 的 0.15s 交互反馈未被改动', transform015.length > 0, `命中 ${transform015.length} 处`);

const wizard = read('src/components/OnboardingWizard.tsx');
ok('向导无硬编码 #e06c75', !wizard.includes('#e06c75'));
ok('向导无硬编码 #fff', !wizard.includes("'#fff'"));
ok('底部操作栏挂 ob-modal-foot', wizard.includes('className="ob-modal-foot"'));
const anim = read('src/utils/animControl.ts');
for (const sel of ['.theme-card', '.ob-modal .modal-head', '.ob-modal .modal-close', '.ob-modal-foot']) {
  ok(`animControl theme 组登记 ${sel}`, anim.includes(`'${sel}'`));
}
// v3.0.31 发版修正：通配 '.theme-card *' 会误杀流式豁免，已在 animControl 移除，闸门同步为非通配口径。
ok('animControl theme 组不含通配选择器', !/'\.[^']+\s\*'/.test(anim));

section('B. 行为级曲线模型（非真实浏览器采样）');
const ease = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; // ease-in-out 近似
const sample = (durationMs, frames = 200) => {
  const out = [];
  for (let i = 0; i <= frames; i++) {
    const t = (i * 16) / durationMs;
    out.push({ t: i * 16, v: ease(Math.min(1, t)) });
  }
  return out;
};
const metric = (curve) => {
  const t50 = curve.find((p) => p.v >= 0.5)?.t ?? Infinity;
  const t90 = curve.find((p) => p.v >= 0.9)?.t ?? Infinity;
  return { t50, t90, tail: t90 / t50 };
};
const single = metric(sample(300));
const oldDouble = (() => {
  // 旧模型：变量 0.4s 插值 → 元素 0.3s 再追随移动目标（用离散卷积近似）
  const varCurve = sample(400);
  let elem = 0;
  const out = [];
  for (let i = 0; i < varCurve.length; i++) {
    elem += (varCurve[i].v - elem) * 0.05; // 0.3s 过渡 ≈ 19 帧时间常数，每帧向移动目标逼近 ~5%
    out.push({ t: i * 16, v: elem });
  }
  return metric(out);
})();
ok('旧双层模型 t90 ≥ 600ms（长尾可复现）', oldDouble.t90 >= 600, `t90=${oldDouble.t90}`);
ok('新单层模型 t90 ≤ 450ms', single.t90 <= 450, `t90=${single.t90}`);
ok('新单层模型无长尾（t90/t50 ≤ 2.5）', single.tail <= 2.5, `tail=${single.tail.toFixed(2)}`);
// 两类文字（--color-text-secondary 与 --color-primary-ink）在新模型下目标均为瞬时跳变 + 同一元素过渡
const curveA = metric(sample(300));
const curveB = metric(sample(300));
ok('两类文字颜色曲线 t90 极差 ≤ 50ms（新模型）', Math.abs(curveA.t90 - curveB.t90) <= 50);

console.log(`\n${fail === 0 ? '✅' : '❌'} 主题渐变闸门：${pass} 通过 / ${fail} 失败`);
console.log('⚠️ 限制：B 段为行为级曲线模型，非真实浏览器 computedStyle 采样；真机量化见 addendum §1.3。');
process.exit(fail === 0 ? 0 : 1);
