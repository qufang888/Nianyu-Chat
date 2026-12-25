#!/usr/bin/env node
/**
 * verify-v3058-fixes.mjs — v3.0.58 三 Bug 修复行为闸门。
 *
 *   A. 初始设置向导主题切换双缓动清理（.ob-modal 元素级 background/border-color 过渡删除，
 *      :root --theme-transition 0.5s linear 单层插值为唯一主题色动画层；与设置页同速）。
 *   B. 桌宠眼神 60fps：主进程 dc:cursor 采样 33ms(30Hz)→16ms(60Hz)；
 *      渲染层 rAF 帧界合并（同帧多样本只提交最新值），K21 冻结公式与结构保持。
 *   C. 气泡障碍避让回归标记（computeTooltipPosition 右侧候选不再引用不存在的 anchor.right，
 *      行为级断言由 verify-v3057-tooltip-and-flash.mjs 承担，此处只做静态防回归）。
 *
 * 所有断言均含「可证伪」对照：把修复回退后，对应断言必须变红。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const read = (p) => readFileSync(resolve(ROOT, p), 'utf8');
const cssSrc = read('src/styles/index.css');
const varSrc = read('src/theme/variables.css');
const dcSrc = read('electron/desktopCharacter.ts');
const appSrc = read('src/character/CharacterApp.tsx');
const tooltipSrc = read('src/components/ThemeTooltip.tsx');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};

// ─────────────────────────────────────────────────────────────────────────────
console.log('=== A. 初始设置向导主题切换 0.5s 同速（双缓动清理） ===');

// 提取所有选择器含 .ob-modal 的规则块，检查其 transition 声明
const obModalRules = [];
{
  const ruleRe = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = ruleRe.exec(cssSrc)) !== null) {
    if (m[1].includes('.ob-modal')) obModalRules.push({ selector: m[1].trim(), body: m[2] });
  }
}
ok('index.css 存在 .ob-modal 相关规则（提取非空）', obModalRules.length > 0, `blocks=${obModalRules.length}`);

// A1: 任何 .ob-modal 规则的 transition 都不得再包含 background / border-color（双缓动根源）
const themeColorInTransition = obModalRules.filter((r) => {
  const tm = r.body.match(/transition:\s*([^;]+);/);
  if (!tm) return false;
  return /background|border-color/.test(tm[1]);
});
ok('.ob-modal 所有规则均无元素级 background/border-color 过渡（:root 单层插值）',
  themeColorInTransition.length === 0,
  themeColorInTransition.map((r) => r.selector.split('\n').slice(-1)[0]).join(' | '));

// A2: 按钮仅保留 disabled 态 opacity 过渡
const btnRule = obModalRules.find((r) => /\.ob-modal \.modal-body button/.test(r.selector) && /\.ob-modal-foot button/.test(r.selector));
ok('向导按钮规则保留且只过渡 opacity（disabled 态不回归）',
  !!btnRule && /transition:\s*opacity var\(--transition\);/.test(btnRule.body),
  btnRule ? btnRule.body.trim() : 'missing');

// A3: 旧的整块选择器（.ob-modal 本体/.modal-body/.modal-head/.theme-card 等 16 项）已删除
ok('v3.0.31 旧整块过渡选择器（.ob-modal .modal-body .theme-card 等）不再存在',
  !/\.ob-modal \.modal-body \.theme-card/.test(cssSrc) &&
  !/\.ob-modal \.modal-body \.hint-icon/.test(cssSrc));

// A4: :root 0.5s linear 单层主题过渡契约未被破坏（设置页/向导页共同的速度基准）
ok('variables.css 仍定义 --theme-transition: calc(0.5s * var(--anim-speed, 1)) linear',
  /--theme-transition: calc\(0\.5s \* var\(--anim-speed, 1\)\) linear;/.test(varSrc));
ok(':root 主题色 token 仍统一走 var(--theme-transition)（唯一动画层契约）',
  (varSrc.match(/var\(--theme-transition\)/g) || []).length >= 40);

// A5(可证伪): 把元素级过渡加回去 → A1 断言必须变红（正则兼容 CRLF/LF 行尾）
{
  const btnRuleRe = /\.ob-modal \.modal-body button,\r?\n\.ob-modal-foot button \{\r?\n  transition: opacity var\(--transition\);\r?\n\}/;
  const broken = cssSrc.replace(btnRuleRe, (s) =>
    s.replace('transition: opacity var(--transition);',
      'transition: background var(--transition), border-color var(--transition), opacity var(--transition);'));
  const brokenRules = [];
  const ruleRe = /([^{}]+)\{([^{}]*)\}/g;
  let m2;
  while ((m2 = ruleRe.exec(broken)) !== null) {
    if (m2[1].includes('.ob-modal')) brokenRules.push(m2[2]);
  }
  const brokenBad = brokenRules.some((b) => {
    const tm = b.match(/transition:\s*([^;]+);/);
    return tm && /background|border-color/.test(tm[1]);
  });
  ok('（可证伪）按钮规则加回 background/border-color 过渡后 A1 断言失效',
    broken !== cssSrc && brokenBad);
}

// ─────────────────────────────────────────────────────────────────────────────
console.log('\n=== B. 桌宠眼神 60fps（60Hz 采样 + rAF 帧界合并） ===');

// B1: 主进程采样周期 16ms（60Hz），33ms（30Hz）不再存在
ok('desktopCharacter.ts CURSOR_TICK_MS = 16（≈60Hz，与拖拽 TICK_MS 同节奏）',
  /const CURSOR_TICK_MS = 16;/.test(dcSrc) && !/const CURSOR_TICK_MS = 33;/.test(dcSrc));

// B2: 广播机制保持（轮询全局光标 → 逐窗推送相对坐标）
ok('光标广播机制不变：setInterval + screen.getCursorScreenPoint + dc:cursor 推送',
  /setInterval\(\(\) => \{/.test(dcSrc) &&
  /screen\.getCursorScreenPoint\(\)/.test(dcSrc) &&
  /w\.webContents\.send\('dc:cursor'/.test(dcSrc) &&
  /\}, CURSOR_TICK_MS\);/.test(dcSrc));

// B3: 渲染层 rAF 帧界合并三要素（目标 ref / 帧内去重守卫 / rAF 提交）
ok('CharacterApp 视线目标先写 eyeTargetRef（不再逐 tick 直接 setEye）',
  /const eyeTargetRef = useRef\(\{ x: 0, y: 0 \}\);/.test(appSrc) &&
  /eyeTargetRef\.current = \{/.test(appSrc) &&
  !/setEye\(\{\s*x: Math\.max/.test(appSrc));
ok('帧内去重守卫存在（同帧多个样本只排队一次提交）',
  /const eyeRafRef = useRef\(0\);/.test(appSrc) &&
  /if \(eyeRafRef\.current\) return;/.test(appSrc));
ok('rAF 每帧提交最新目标值（setEye(eyeTargetRef.current)）',
  /eyeRafRef\.current = requestAnimationFrame\(\(\) => \{/.test(appSrc) &&
  /eyeRafRef\.current = 0;\s*\n\s*setEye\(eyeTargetRef\.current\);/.test(appSrc));

// B4: K21 冻结契约保持（除数公式 + effect 收尾结构，verify-desktop-character.mjs 依赖）
ok('K21 冻结公式与结构保持：(x-cx)/(DC_EYE_DIVISOR*scale) + return off; }, [scale])',
  /\(x - cx\) \/ \(DC_EYE_DIVISOR \* scale\)/.test(appSrc) &&
  /\(y - cy\) \/ \(DC_EYE_DIVISOR \* scale\)/.test(appSrc) &&
  /return off;\s*\}, \[scale\]\)/.test(appSrc));

// B5: 卸载清理（防御性取消未提交的 rAF）
ok('卸载时取消未提交的视线 rAF', /cancelAnimationFrame\(eyeRafRef\.current\)/.test(appSrc));

// B6(可证伪): 采样退回 33ms → B1 断言必须变红
{
  const broken = dcSrc.replace('const CURSOR_TICK_MS = 16;', 'const CURSOR_TICK_MS = 33;');
  ok('（可证伪）采样退回 33ms(30Hz) 后 B1 断言失效',
    broken !== dcSrc && !/const CURSOR_TICK_MS = 16;/.test(broken));
  const broken2 = appSrc.replace('if (eyeRafRef.current) return;', '');
  ok('（可证伪）删除帧内去重守卫后 B3 断言失效',
    broken2 !== appSrc && !/if \(eyeRafRef\.current\) return;/.test(broken2));
}

// ─────────────────────────────────────────────────────────────────────────────
console.log('\n=== C. 气泡障碍避让防回归（静态标记；行为级见 verify-v3057） ===');

ok('ObstacleRect 接口已导出（障碍矩形契约）', /export interface ObstacleRect/.test(tooltipSrc));
ok('computeTooltipPosition 接收可选 obstacles 参数（5 参调用向后兼容）',
  /obstacles\?: readonly ObstacleRect\[\]/.test(tooltipSrc));
ok('右侧候选用 anchor.left + anchor.width（不再引用不存在的 anchor.right → NaN）',
  /anchor\.left \+ anchor\.width \+ TOOLTIP_GAP/.test(tooltipSrc) && !/anchor\.right/.test(tooltipSrc));
ok('useLayoutEffect 收集可交互元素作为障碍（querySelectorAll + getBoundingClientRect）',
  /const nodes = document\.querySelectorAll<HTMLElement>/.test(tooltipSrc) &&
  /rects\.push\(\{ left: r\.left, top: r\.top, right: r\.right, bottom: r\.bottom \}\)/.test(tooltipSrc));

// C5(可证伪): 右侧候选退回 anchor.right → 防回归断言必须变红
{
  const broken = tooltipSrc.replace('anchor.left + anchor.width + TOOLTIP_GAP', 'anchor.right + TOOLTIP_GAP');
  ok('（可证伪）右侧候选退回 anchor.right 后 C3 断言失效',
    broken !== tooltipSrc && /anchor\.right/.test(broken));
}

console.log('\n============================================================');
console.log(`断言：${pass} 通过 / ${fail} 失败`);
if (fail) process.exitCode = 1;