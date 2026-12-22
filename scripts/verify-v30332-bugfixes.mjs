#!/usr/bin/env node
/**
 * v3.0.32 四项 bugfix 行为级闸门（B / C / D；A 由 verify-v3031-theme-text-sync.mjs 全量 CDP 覆盖）。
 * 真转译执行 src/utils/modelConfig.ts；CSS/TSX 源码断言 + W3C 对比度计算。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const ROOT = process.cwd();
const S = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
let pass = 0;
let fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};
const section = (s) => console.log('\n=== ' + s + ' ===');

/** W3C 相对亮度与对比度。 */
function lum(hex) {
  const h = hex.replace('#', '');
  const rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
function contrast(a, b) {
  const l1 = lum(a), l2 = lum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

console.log('v3.0.32 bugfix verification (B/C/D)');

section('D. 琉璃幻境不透明承载面 + AA 对比度');
const vars = S('src/theme/variables.css');
for (const token of [
  '--color-panel: color-mix(in srgb, var(--aura-accent) 8%, #0d2338)',
  '--color-panel-alt: color-mix(in srgb, var(--aura-accent) 5%, #0a1b2e)',
  '--color-chat-bg: color-mix(in srgb, var(--aura-accent) 5%, #0a1c2c)',
  '--color-nav-bg: color-mix(in srgb, var(--aura-accent) 8%, #081626)',
  '--color-bubble-ai: color-mix(in srgb, var(--aura-accent) 8%, #10263b)',
  '--color-input-bg: color-mix(in srgb, var(--aura-accent) 8%, #0d2338)',
]) ok('承载面 token 已不透明化: ' + token.split(':')[0], vars.includes(token));
ok('次要文字改不透明 #b9d0db', vars.includes('--color-text-secondary: #b9d0db'));
ok('hover 仍保留透明叠加', vars.includes('--color-hover: color-mix(in srgb, var(--aura-accent) 12%, transparent)'));
const surfaces = {
  panel: '#0d2338', panelAlt: '#0a1b2e', chat: '#0a1c2c', nav: '#081626', bubble: '#10263b', input: '#0d2338',
};
for (const [name, bg] of Object.entries(surfaces)) {
  const cText = contrast('#eef7fb', bg);
  const cSecondary = contrast('#b9d0db', bg);
  ok(`aura ${name} 正文 AA ≥4.5`, cText >= 4.5, `${cText.toFixed(2)}:1`);
  ok(`aura ${name} 次要文字 AA ≥4.5`, cSecondary >= 4.5, `${cSecondary.toFixed(2)}:1`);
}
const trans = S('src/i18n/translations.ts');
ok('theme.aura zh 标注待修复', trans.includes("'theme.aura': '琉璃幻境（有 bug 待修复）'"));
ok('theme.aura en 标注待修复', trans.includes("'theme.aura': 'Liquid Aura (bug pending fix)'"));
for (const loc of ['de', 'es', 'fr', 'ja', 'ko', 'pt', 'ru', 'zh-Hant']) {
  const txt = S(`src/i18n/locales/${loc}.json`);
  ok(`locale ${loc} 标注待修复`, /"theme\.aura":\s*"[^"]*(?:bug|バグ|버그)[^"]*"/.test(txt));
}

section('B. 回到底部按钮：点击即隐藏、隐藏瞬时、入场仍 0.2s');
const chat = S('src/components/ChatWindow.tsx');
const scrollFn = chat.slice(chat.indexOf('const scrollToBottom = () => {'), chat.indexOf('const scrollToBottom = () => {') + 420);
ok('点击回调第一行 setShowScrollBtn(false)', /setShowScrollBtn\(false\)/.test(scrollFn) && scrollFn.indexOf('setShowScrollBtn(false)') < scrollFn.indexOf('resumeFollowing'));
const idxCss = S('src/styles/index.css');
const block = idxCss.slice(idxCss.indexOf('.scroll-to-bottom {'), idxCss.indexOf('/* 输入区 */'));
ok('visible opacity = 1', /\.scroll-to-bottom\.visible\s*\{[^}]*opacity:\s*1\s*;/.test(block));
ok('隐藏态 visibility:hidden + transition:none', /\.scroll-to-bottom:not\(\.visible\)\s*\{\s*visibility:\s*hidden;\s*transition:\s*none;/.test(block));
ok('入场 0.2s 过渡保留', /transition:\s*opacity calc\(0\.2s \* var\(--anim-speed, 1\)\) linear/.test(block));
ok('pointer-events 仍由 visible 控制', /\.scroll-to-bottom\.visible\s*\{[^}]*pointer-events:\s*auto/.test(block));

section('C. 初始设置关闭条件：复用模型可用性判定');
const outfile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ny-v30332-')), 'modelConfig.mjs');
await build({
  stdin: { contents: `export * from ${JSON.stringify(path.join(ROOT, 'src/utils/modelConfig.ts'))};`, loader: 'ts', resolveDir: ROOT },
  outfile, bundle: true, format: 'esm', platform: 'node', target: 'es2020', logLevel: 'silent',
});
const M = await import(pathToFileURL(outfile).href + '?v=' + Date.now());
const complete = { id: 'm1', name: 'GPT', model: 'gpt-4', baseUrl: '', provider: 'openai', enabled: true };
const incomplete = { ...complete, id: 'm2', model: '' };
const nonBuiltinNoUrl = { ...complete, id: 'm3', provider: 'openai-compatible', baseUrl: '' };
ok('isModelConfigComplete 内置 provider 免 baseUrl', M.isModelConfigComplete(complete) === true);
ok('isModelConfigComplete 缺 model 拒绝', M.isModelConfigComplete(incomplete) === false);
ok('isModelConfigComplete 非内置缺 baseUrl 拒绝', M.isModelConfigComplete(nonBuiltinNoUrl) === false);
ok('hasUsableModel 无模型 false', M.hasUsableModel(undefined) === false && M.hasUsableModel([]) === false);
ok('hasUsableModel 仅不可用模型 false', M.hasUsableModel([{ ...incomplete, enabled: true }]) === false);
ok('hasUsableModel 禁用模型 false', M.hasUsableModel([{ ...complete, enabled: false }]) === false);
ok('hasUsableModel 完整启用模型 true', M.hasUsableModel([complete]) === true);
const wizard = S('src/components/OnboardingWizard.tsx');
const app = S('src/App.tsx');
const editor = S('src/components/ModelEditor.tsx');
const closeFn = wizard.slice(wizard.indexOf('const closeWizard'), wizard.indexOf('const canNext'));
ok('关闭按钮走 closeWizard', /className="modal-close" onClick=\{closeWizard\}/.test(wizard));
ok('closeWizard 用 hasUsableModel', /closeWizard[\s\S]{0,300}hasUsableModel\(models\)/.test(closeFn));
ok('ESC 走同一判定', /onKeyDown[\s\S]{0,200}closeWizard\(\)/.test(wizard));
ok('finish 用 hasUsableModel', /const finish[\s\S]{0,200}!hasUsableModel\(models\)/.test(wizard));
ok('App 显示条件用 hasUsableModel', /!settings\.firstRunDone \|\| !hasUsableModel\(settings\.models\)/.test(app));
ok('ModelEditor 复用 isModelConfigComplete', editor.includes('isModelConfigComplete(cfg)'));
ok('遮罩仍不关闭', !/className="modal-mask"[^>]*onClick/.test(wizard));

console.log('');
console.log(`SUMMARY: ${pass}/${pass + fail} passed`);
if (fail > 0) {
  console.error('V30332_BUGFIX_VERIFY=FAIL');
  process.exitCode = 1;
} else {
  console.log('V30332_BUGFIX_VERIFY=PASS');
}
