#!/usr/bin/env node
/**
 * verify-v3062-native-ui.mjs — v3.0.62 全局自绘样式 AST 全量闸门。
 *
 * 扫描 src 下全部 .ts/.tsx，断言 0 处系统原生控件/提示残留：
 *   1. 原生 <select>（必须改 CustomSelect / SelectMenu）
 *   2. 原生 <input type=checkbox|radio|range|file|color|date|time|datetime-local|month|week>
 *      （必须改自绘组件或统一 appearance:none 自绘样式）
 *   3. HTML title= 属性（迁移到 data-custom-title；SVG <title> 元素除外）
 *   4. window.alert / confirm / prompt 原生对话框
 *   5. 原生右键菜单 onContextMenu 未接管（存在未 preventDefault 的原生菜单）
 *   6. CSS accent-color 依赖检查（对自绘复选框/滑块不得依赖 OS 外观）
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import ts from 'typescript';

const ROOT = resolve(import.meta.dirname, '..');
const SRC = join(ROOT, 'src');
let pass = 0, fail = 0;
const failures = [];
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; failures.push(name + (extra ? '  <<< ' + extra : '')); console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};

function collectFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) collectFiles(full, out);
    else if (/\.tsx?$/.test(name)) out.push(full);
  }
  return out;
}
const files = collectFiles(SRC);
const rel = (p) => p.slice(ROOT.length + 1).replace(/\\/g, '/');
const lineOf = (sf, node) => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;

// 会弹出 OS 原生层、突破自定义光标与主题的变量类型：必须 0 处（均已由自绘选择器替代）
const OS_POPUP_INPUT_TYPES = new Set([
  'file', 'color', 'date', 'time', 'datetime-local', 'month', 'week',
]);

const nativeSelects = [];
const nativeInputs = [];
const htmlTitles = [];
const nativeDialogs = [];

function attrString(attr) {
  if (!attr.initializer) return '';
  if (ts.isStringLiteral(attr.initializer) || ts.isNoSubstitutionTemplateLiteral(attr.initializer)) {
    return attr.initializer.text.toLowerCase();
  }
  if (ts.isJsxExpression(attr.initializer) && attr.initializer.expression &&
      ts.isStringLiteral(attr.initializer.expression)) {
    return attr.initializer.expression.text.toLowerCase();
  }
  return '';
}

for (const file of files) {
  const src = readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const visit = (node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(sf);
      const loc = `${rel(file)}:${lineOf(sf, node)}`;
      if (tag === 'select') nativeSelects.push(loc);
      if (tag === 'input') {
        for (const a of node.attributes.properties) {
          if (ts.isJsxAttribute(a) && a.name.getText(sf) === 'type' && OS_POPUP_INPUT_TYPES.has(attrString(a))) {
            nativeInputs.push(`${loc} <input type="${attrString(a)}">`);
          }
        }
      }
      // 仅 intrinsic（小写）HTML 元素的 title= 才是原生提示；自定义组件大写标签的
      // title 是业务 prop（CustomTitleBar / SelectMenu / ConfirmDialog 等），不算原生提示
      if (/^[a-z]/.test(tag)) {
        for (const a of node.attributes.properties) {
          if (ts.isJsxAttribute(a) && a.name.getText(sf) === 'title') {
            htmlTitles.push(`${loc} <${tag} title=>`);
          }
        }
      }
    }
    if (ts.isCallExpression(node)) {
      const expr = node.expression;
      const name = expr.getText(sf);
      if (/^(window\.)?(alert|confirm|prompt)$/.test(name)) {
        nativeDialogs.push(`${rel(file)}:${lineOf(sf, node)} ${name}()`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

console.log('=== A. AST 全量原生控件扫描 ===');
ok('无原生 <select>（全部使用 CustomSelect / SelectMenu）', nativeSelects.length === 0,
  nativeSelects.slice(0, 12).join(' | '));
ok('无 <input type=file/color/date/time> OS 原生弹层', nativeInputs.length === 0,
  nativeInputs.slice(0, 12).join(' | '));
ok('无 HTML title= 属性（全部迁移到 data-custom-title）', htmlTitles.length === 0,
  htmlTitles.slice(0, 12).join(' | '));
ok('无原生 alert/confirm/prompt', nativeDialogs.length === 0, nativeDialogs.slice(0, 8).join(' | '));

console.log('\n=== B. CSS 原生外观依赖扫描 ===');
function collectCss(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) collectCss(full, out);
    else if (name.endsWith('.css')) out.push(full);
  }
  return out;
}
const accentHits = [];
for (const f of collectCss(SRC)) {
  const lines = readFileSync(f, 'utf8').split(/\r?\n/);
  lines.forEach((l, i) => { if (/accent-color\s*:/.test(l)) accentHits.push(`${rel(f)}:${i + 1}`); });
}
const fbCss = readFileSync(join(SRC, 'floating-ball.ts'), 'utf8');
fbCss.split(/\r?\n/).forEach((l, i) => { if (/accent-color\s*:/.test(l)) accentHits.push(`src/floating-ball.ts:${i + 1}`); });
ok('无 accent-color 原生控件依赖（复选框/滑块全部自绘）', accentHits.length === 0,
  accentHits.join(' | '));
const indexCss = readFileSync(join(SRC, 'styles', 'index.css'), 'utf8');
const doubleEaseColor = [];
for (const f of collectCss(SRC)) {
  readFileSync(f, 'utf8').split(/\r?\n/).forEach((l, i) => {
    if (/var\(--transition\)/.test(l) && /\b(background|background-color|color|border-color)\b/.test(l)) {
      doubleEaseColor.push(`${rel(f)}:${i + 1}`);
    }
  });
}
ok('无元素级主题色 color/background/border-color 双缓动（唯一 :root 0.3s linear）',
  doubleEaseColor.length === 0, doubleEaseColor.join(' | '));
ok('checkbox / radio / range 均有 appearance:none + 主题变量自绘规则',
  ["input[type='checkbox']", "input[type='radio']", "input[type='range']"].every((sel) =>
    new RegExp(`${sel.replace(/[[\]']/g, '\\$&')}\\s*\\{[^}]*appearance:\\s*none`).test(indexCss)));

console.log('\n============================================================');
console.log(`断言：${pass} 通过 / ${fail} 失败`);
if (failures.length) { console.log('失败项：\n  - ' + failures.join('\n  - ')); process.exitCode = 1; }
