#!/usr/bin/env node
/**
 * verify-v3060-hooks.mjs — React Hooks 规则全量 AST 行为闸门（v3.0.60）。
 *
 * 使用 TypeScript 编译器 API 解析 src 下全部 .ts/.tsx，按 React Hooks 两条核心规则
 * 逐函数检查：
 *   1. Hook 调用不得位于条件分支 / 循环 / try / 逻辑短路 / 三元 / 嵌套函数中；
 *   2. Hook 调用之前不得存在同层的提前 return（含 `if (...) return ...` 之后的顶层调用），
 *      否则 React 在条件性早返回时会跳过 Hook，触发 Minified React error #321
 *      （「Rendered fewer hooks than expected」→ 小窗白屏 Something went wrong）。
 *
 * 另外对 MiniChat.tsx 的 onMainCursorWindow / onMiniCursorWindow 门控做防回归检查。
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

const HOOK_RE = /^use[A-Z]/;
function isHookCall(node) {
  if (!ts.isCallExpression(node)) return false;
  const e = node.expression;
  if (ts.isIdentifier(e)) return HOOK_RE.test(e.text);
  if (ts.isPropertyAccessExpression(e) && ts.isIdentifier(e.expression) && e.expression.text === 'React') {
    return HOOK_RE.test(e.name.text);
  }
  return false;
}

/** 需要阻止 Hook 的祖先节点（条件 / 循环 / 异常 / 短路 / 嵌套函数） */
function isConditionalAncestor(node) {
  return ts.isIfStatement(node) || ts.isForStatement(node) || ts.isForOfStatement(node) ||
    ts.isForInStatement(node) || ts.isWhileStatement(node) || ts.isDoStatement(node) ||
    ts.isSwitchStatement(node) || ts.isCaseClause(node) || ts.isDefaultClause(node) ||
    ts.isTryStatement(node) || ts.isConditionalExpression(node) ||
    (ts.isBinaryExpression(node) && (node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ||
      node.operatorToken.kind === ts.SyntaxKind.BarBarToken ||
      node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken));
}

/** 判断是否为组件/自定义 Hook 函数体（名字大写开头或 useXxx） */
function isComponentOrHookFn(node) {
  if (ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node)) {
    const name = node.name && ts.isIdentifier(node.name) ? node.name.text : '';
    if (name && (HOOK_RE.test(name) || /^[A-Z]/.test(name))) return true;
    // 匿名箭头函数赋值给大写变量 / useXxx 变量
    const parent = node.parent;
    if (parent && ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)) {
      const vn = parent.name.text;
      return HOOK_RE.test(vn) || /^[A-Z]/.test(vn);
    }
  }
  return false;
}

/** 收集函数体顶层语句列表（支持块或箭头表达式） */
function topLevelStatements(fn) {
  if (ts.isBlock(fn.body)) return fn.body.statements;
  return null;
}

/** 节点是否位于语句 s 之内 */
function containsNode(s, target) {
  return s.pos <= target.pos && target.end <= s.end;
}

/** 找出位置早于 hook 的同层提前 return 语句 */
function priorEarlyReturn(stmts, hookNode) {
  for (const s of stmts) {
    if (s.end <= hookNode.pos) {
      if (ts.isReturnStatement(s)) return s;
    // if 语句中直接 return（无 else 或 else 也 return）属于条件性早返回
    if (ts.isIfStatement(s)) {
      const thenRet = ts.isBlock(s.thenStatement)
        ? s.thenStatement.statements.some((x) => ts.isReturnStatement(x))
        : ts.isReturnStatement(s.thenStatement);
      if (thenRet) return s;
    }
    }
  }
  return null;
}

const violations = [];
const files = collectFiles(SRC);
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true,
    file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const rel = file.slice(ROOT.length + 1).replace(/\\/g, '/');

  function visit(node, ownerFn, insideConditional) {
    const isFn = ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node);
    let nextOwner = ownerFn;
    let nextConditional = insideConditional;
    if (isFn) {
      // 组件/自定义 Hook 开启新的 Hook 作用域；其它嵌套函数（回调/事件处理器）内层禁止 Hook
      if (isComponentOrHookFn(node)) {
        nextOwner = node;
        nextConditional = false;
      } else {
        nextOwner = ownerFn;
        nextConditional = true;
      }
    } else if (ownerFn && isConditionalAncestor(node)) {
      nextConditional = true;
    }

    if (ownerFn && isHookCall(node)) {
      const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
      if (nextConditional) {
        violations.push(`${rel}:${line} 条件/嵌套函数内调用 ${node.expression.getText(sf)}`);
      } else {
        const stmts = topLevelStatements(ownerFn);
        if (stmts) {
          const ret = priorEarlyReturn(stmts, node);
          if (ret) {
            const rline = sf.getLineAndCharacterOfPosition(ret.getStart(sf)).line + 1;
            violations.push(`${rel}:${line} 早返回(${rline} 行)之后调用 ${node.expression.getText(sf)}`);
          }
        }
      }
    }
    ts.forEachChild(node, (c) => visit(c, nextOwner, nextConditional));
  }
  visit(sf, null, false);
}

console.log(`=== A. 全量 Hooks 规则 AST 扫描（${files.length} 个文件） ===`);
ok('全量 src/**/*.ts(x) 无条件式 Hook / 早返回后 Hook 调用', violations.length === 0,
  violations.slice(0, 40).join('\n    '));

// B. 关键门控防回归
const miniSrc = readFileSync(join(SRC, 'components/MiniChat.tsx'), 'utf8');
console.log('\n=== B. 小窗门控防回归 ===');
ok('MiniChat 保留 onMainCursorWindow / onMiniCursorWindow 门控',
  /onMainCursorWindow/.test(miniSrc) && /onMiniCursorWindow/.test(miniSrc));
ok('MiniChat 不存在条件式 return 跳过 Hook 的旧写法',
  !violations.some((v) => v.startsWith('src/components/MiniChat.tsx')));

console.log('\n============================================================');
console.log(`断言：${pass} 通过 / ${fail} 失败`);
if (violations.length) console.log('违规明细：\n  - ' + violations.join('\n  - '));
if (failures.length) { console.log('失败项：\n  - ' + failures.join('\n  - ')); process.exitCode = 1; }
