#!/usr/bin/env node
/**
 * verify-v3060-tooltip-audit.mjs — v3.0.60 无意义气泡全量审计（AST 级）。
 *
 * 规则：气泡文案与其锚点 UI 上**实际可见文本**完全相同的 → 无意义气泡，必须删除；
 * 例外：按钮在 UI 上不显示文字、只有悬停才显示名称的（图标按钮）保留。
 * 本脚本解析 src 全部 .tsx，把 data-custom-title / title 的 t(key) 解析成中文文案，
 * 与同一 JSX 元素的可见文本逐项对照，输出「保留 / 删除」清单并断言无残留冗余气泡。
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import ts from 'typescript';

const ROOT = resolve(import.meta.dirname, '..');
const SRC = join(ROOT, 'src');

// 从 translations.ts 提取 zh 文案表
const trSrc = readFileSync(join(SRC, 'i18n/translations.ts'), 'utf8');
const zhBlock = trSrc.slice(trSrc.indexOf('  zh: {'), trSrc.indexOf('  en: {'));
const ZH = new Map();
for (const m of zhBlock.matchAll(/'([^']+)':\s*'([^']*)'/g)) ZH.set(m[1], m[2]);

function collectFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) collectFiles(full, out);
    else if (name.endsWith('.tsx')) out.push(full);
  }
  return out;
}

/** 解析 JSX 属性值：t('key') / 字符串字面量 */
function resolveText(node) {
  if (!node) return '';
  if (ts.isStringLiteral(node)) return node.text;
  if (ts.isJsxExpression(node) && node.expression) {
    const e = node.expression;
    if (ts.isCallExpression(e) && ts.isIdentifier(e.expression) && e.expression.text === 't') {
      const k = e.arguments[0];
      if (k && ts.isStringLiteral(k)) return ZH.get(k.text) || '';
    }
    if (ts.isConditionalExpression(e)) {
      return resolveSimpleExpr(e.whenTrue) || resolveSimpleExpr(e.whenFalse);
    }
    if (ts.isBinaryExpression(e)) return resolveSimpleExpr(e.left) || resolveSimpleExpr(e.right);
  }
  return '';
}
function resolveSimpleExpr(e) {
  if (!e) return '';
  if (ts.isStringLiteral(e)) return e.text;
  if (ts.isCallExpression(e) && ts.isIdentifier(e.expression) && e.expression.text === 't') {
    const k = e.arguments[0];
    if (k && ts.isStringLiteral(k)) return ZH.get(k.text) || '';
  }
  return '';
}

/** 收集元素直接子树可见文本（排除属性、只取 Text / JsxExpression 中的直接文案） */
function visibleText(node) {
  let out = '';
  const walk = (n) => {
    if (ts.isJsxText(n)) { out += n.text.trim(); return; }
    if (ts.isJsxExpression(n) && n.expression) {
      out += resolveSimpleExpr(n.expression);
      return; // 不深入子元素表达式，避免把嵌套控件文案算进来
    }
    if (ts.isJsxElement(n) || ts.isJsxFragment(n)) {
      // 递归收集所有后代可见文本（图标 span 包裹文字的按钮也能识别）
      n.children.forEach(walk);
      return;
    }
  };
  node.children.forEach(walk);
  return out.replace(/\s+/g, '').trim();
}

const redundant = [];
const kept = [];
for (const file of collectFiles(SRC)) {
  const text = readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const rel = file.slice(ROOT.length + 1).replace(/\\/g, '/');
  function visit(node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      let title = '';
      const tagName = ts.isJsxOpeningElement(node)
        ? node.tagName.getText(sf)
        : node.tagName.getText(sf);
      const isDomElement = /^[a-z]/.test(tagName);
      for (const attr of node.attributes.properties) {
        if (ts.isJsxAttribute(attr)) {
          // 自定义组件的 title prop 是内部触发器提示（触发器本身无可见文字），不参与冗余判定
          if (attr.name.text === 'data-custom-title' || (isDomElement && attr.name.text === 'title')) {
            title = resolveText(attr.initializer);
          }
        }
      }
      if (title) {
        const parent = node.parent;
        const vis = ts.isJsxElement(parent) ? visibleText(parent) : '';
        // v3.0.62：归一化去掉任意 emoji / 符号 / 标点 / 空白，只比对「按钮在 UI 中显示的名称」。
        // 同时因为两侧都先解析为中文文案，不同 i18n key 但同一中文值（如 bond.title / bond.value
        // 均为「关系值」）也能被正确识别为冗余。
        const norm = (s) => s
          .replace(/[\p{Extended_Pictographic}\p{Symbol}\p{P}]/gu, '')
          .replace(/\s+/g, '').trim();
        const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
        if (vis && norm(title) === norm(vis)) {
          redundant.push(`${rel}:${line}  title="${title}"  visible="${vis}"`);
        } else {
          kept.push(`${rel}:${line}  title="${title}"  visible="${vis}"`);
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);
}

console.log(`冗余气泡（文案与可见文本完全一致）: ${redundant.length} 处`);
redundant.forEach((r) => console.log('  DEL  ' + r));
console.log(`保留气泡（图标按钮 / 说明型 tooltip）: ${kept.length} 处`);

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};
ok('无文案与可见文本完全相同的冗余气泡（含 emoji 前缀与同义 i18n key）', redundant.length === 0, redundant.join('\n    '));
ok('全量 AST 审计覆盖 ≥130 处静态 data-custom-title，且源码总量 ≥190 处（不静默丢覆盖）',
  kept.length + redundant.length >= 130 && collectFiles(SRC)
    .reduce((n, f) => n + (readFileSync(f, 'utf8').match(/data-custom-title/g) || []).length, 0) >= 190,
  `audited=${kept.length + redundant.length}`);
const chatSrc = readFileSync(join(SRC, 'components/ChatWindow.tsx'), 'utf8');
ok('「💞 关系值」「小窗」按钮冗余气泡已清零',
  !/data-custom-title=\{t\('bond\.title'\)\}/.test(chatSrc) &&
  !/data-custom-title=\{t\('chat\.openMini'\)\}/.test(chatSrc));
console.log(`\n断言：${pass} 通过 / ${fail} 失败`);
if (fail) process.exitCode = 1;
