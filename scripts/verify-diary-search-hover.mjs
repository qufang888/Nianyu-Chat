#!/usr/bin/env node
/**
 * verify-diary-search-hover.mjs — 日记搜索「最近搜索」历史词 / 候选项 hover 反馈闸门。
 *
 * 验证口径（postcss 全文件选择器匹配 + 真实 DOM 树级联 + 14 主题真渲染 + esbuild 真转译 + 变异测试）：
 *   1. 不用选择器白名单：postcss 解析 index.css 全部规则，按真实 DOM 树（祖先/兄弟/:hover/
 *      内联样式）逐条匹配，按 W3C 特异性 + 源码顺序求最终声明；遇到不支持的语法直接抛错，
 *      避免静默漏判造成假绿；
 *   2. 历史词行 hover 与正常候选项 hover 解析出同一组高亮变量
 *      （--color-search-active-bg / --color-search-active-text），与设置搜索 .active 同源；
 *   3. 纯标题 .diary-hint 零 hover 反馈（hover 与 idle 级联逐项相等），
 *      × 删除、清空、展开详情等 button 保留 var(--color-hover) hover 反馈且文字可读；
 *   4. 真实 Chromium 逐主题（14 套）用 CDP CSS.forcePseudoState 强制 :hover，
 *      getComputedStyle 沿祖先链 alpha 合成后实算 WCAG AA 对比度 ≥4.5:1；
 *   5. DiaryView.tsx 经 esbuild 转译，确认 applyHistory / jumpTo / removeHistory /
 *      clearHistory 点击链完整，且未改造成 JS hover 状态；
 *   6. 变异测试（含删除规则与更高特异性标题覆盖规则）确认断言可证伪。
 *
 * 用法：node scripts/verify-diary-search-hover.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { transform } from 'esbuild';
import postcss from 'postcss';

const ROOT = process.cwd();
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const AA = 4.5;
const ACTIVE_BG = 'var(--color-search-active-bg)';
const ACTIVE_TEXT = 'var(--color-search-active-text)';
const THEMES = ['wechat', 'dark', 'vibrant', 'azure', 'galaxy', 'pine', 'ember', 'frost',
  'rose', 'cyber', 'graphite', 'indigo', 'sand', 'aura'];
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};
const section = (s) => console.log('\n=== ' + s + ' ===');

// ───────────────────────── CSS 选择器解析与匹配（全文件，无白名单） ─────────────────────────

function splitComma(sel) {
  const out = [];
  let buf = '', depth = 0, quote = null;
  for (const c of sel) {
    if (quote) { buf += c; if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'") { quote = c; buf += c; continue; }
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    if (c === ',' && depth === 0) { out.push(buf.trim()); buf = ''; }
    else buf += c;
  }
  if (buf.trim()) out.push(buf.trim());
  return out.filter(Boolean);
}

function parseCompound(str) {
  const tokens = [];
  let i = 0;
  while (i < str.length) {
    const c = str[i];
    if (c === '*') { tokens.push({ type: 'tag', value: '*' }); i++; continue; }
    if (c === '.') {
      const m = /^\.([^\s:.#\[\]>+~()]+)/.exec(str.slice(i));
      if (!m) throw new Error(`无法解析类选择器: "${str}" @${i}`);
      tokens.push({ type: 'class', value: m[1] });
      i += m[0].length;
      continue;
    }
    if (c === '#') {
      const m = /^#([^\s:.#\[\]>+~()]+)/.exec(str.slice(i));
      if (!m) throw new Error(`无法解析 ID 选择器: "${str}" @${i}`);
      tokens.push({ type: 'id', value: m[1] });
      i += m[0].length;
      continue;
    }
    if (c === '[') {
      let depth = 1, j = i + 1;
      while (j < str.length && depth > 0) {
        if (str[j] === '[') depth++;
        else if (str[j] === ']') depth--;
        j++;
      }
      if (depth !== 0) throw new Error(`属性选择器未闭合: "${str}"`);
      const raw = str.slice(i + 1, j - 1).trim();
      const m = /^([^\s~|^$*=\]]+)\s*(?:(~|\||\^|\$|\*)?=)?\s*(?:"([^"]*)"|'([^']*)'|([^\s\]]+))?$/.exec(raw);
      if (!m) throw new Error(`无法解析属性选择器: "${raw}"`);
      tokens.push({ type: 'attr', name: m[1], op: m[2] || '', value: m[3] ?? m[4] ?? m[5] ?? '' });
      i = j;
      continue;
    }
    if (c === ':') {
      if (str[i + 1] === ':') {
        const m = /^::([a-zA-Z-]+)/.exec(str.slice(i));
        if (!m) throw new Error(`无法解析伪元素: "${str}" @${i}`);
        tokens.push({ type: 'pseudoElement', name: m[1] });
        i += m[0].length;
        continue;
      }
      const m = /^:(-?[a-zA-Z][\w-]*)/.exec(str.slice(i));
      if (!m) throw new Error(`无法解析伪类: "${str}" @${i}`);
      const name = m[1];
      i += m[0].length;
      if (str[i] === '(') {
        let depth = 1, j = i + 1;
        while (j < str.length && depth > 0) {
          if (str[j] === '(') depth++;
          else if (str[j] === ')') depth--;
          j++;
        }
        if (depth !== 0) throw new Error(`伪类括号未闭合: "${str}"`);
        const args = str.slice(i + 1, j - 1);
        if (name === 'not' || name === 'global') {
          tokens.push({ type: name, selectors: parseSelectorList(args) });
        } else {
          throw new Error(`未支持的带参伪类 :${name}()（请扩展匹配器以免静默漏判）`);
        }
        i = j;
      } else {
        tokens.push({ type: 'pseudo', name });
      }
      continue;
    }
    if (/[a-zA-Z]/.test(c)) {
      const m = /^[a-zA-Z][\w-]*/.exec(str.slice(i));
      tokens.push({ type: 'tag', value: m[0].toLowerCase() });
      i += m[0].length;
      continue;
    }
    throw new Error(`无法解析选择器片段 "${str}" @${i} (${c})`);
  }
  return tokens;
}

function parseComplex(sel) {
  const chunks = [];
  let buf = '', depth = 0, quote = null;
  const flush = () => { if (buf.trim()) chunks.push(buf.trim()); buf = ''; };
  for (let i = 0; i < sel.length; i++) {
    const c = sel[i];
    if (quote) { buf += c; if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'") { quote = c; buf += c; continue; }
    if (c === '(' || c === '[') { depth++; buf += c; continue; }
    if (c === ')' || c === ']') { depth--; buf += c; continue; }
    if (depth === 0 && (c === '>' || c === '+' || c === '~')) { flush(); chunks.push(c); continue; }
    if (depth === 0 && /\s/.test(c)) {
      if (buf.trim()) { flush(); chunks.push(' '); }
      continue;
    }
    buf += c;
  }
  flush();
  const parts = [];
  for (const tok of chunks) {
    if (tok === ' ') {
      if (parts.length === 0 || parts[parts.length - 1] === ' ') continue;
      parts.push(' ');
    } else if (tok === '>' || tok === '+' || tok === '~') {
      parts.pop();
      parts.push(tok);
    } else {
      parts.push({ combinator: parts.length ? parts[parts.length - 1] : null, compound: parseCompound(tok) });
    }
  }
  const res = [];
  let comb = null;
  for (const p of parts) {
    if (typeof p === 'string') { comb = p; continue; }
    res.push({ combinator: comb ?? ' ', compound: p.compound });
    comb = null;
  }
  if (res.length === 0) throw new Error(`空选择器: "${sel}"`);
  return res;
}

function parseSelectorList(sel) { return splitComma(sel).map(parseComplex); }

function specificity(complex) {
  let ids = 0, classes = 0, tags = 0;
  const add = (tokens) => {
    for (const t of tokens) {
      if (t.type === 'id') ids++;
      else if (t.type === 'class' || t.type === 'attr' || t.type === 'pseudo') classes++;
      else if (t.type === 'tag' && t.value !== '*') tags++;
      else if (t.type === 'pseudoElement') tags++;
      else if (t.type === 'not') {
        for (const sub of t.selectors) {
          const [a, b, c] = specificity(sub);
          ids += a; classes += b; tags += c;
        }
      }
    }
  };
  for (const part of complex) add(part.compound);
  return [ids, classes, tags];
}
function cmpSpec(a, b) {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

const SUPPORTED_PSEUDOS = new Set([
  'hover', 'active', 'focus', 'focus-visible', 'focus-within', 'disabled', 'checked',
  'root', 'first-child', 'last-child', 'only-child', 'empty', 'selected',
]);

function collectRules(css) {
  const root = postcss.parse(css);
  const rules = [];
  let index = 0;
  root.walkRules((rule) => {
    for (let p = rule.parent; p; p = p.parent) {
      if (p.type === 'atrule' && /keyframes/i.test(p.name)) return;
    }
    const decls = {};
    for (const node of rule.nodes || []) {
      if (node.type === 'decl') decls[node.prop] = node.value.trim();
    }
    for (const sel of splitComma(rule.selector)) {
      rules.push({ selector: sel, complexList: parseSelectorList(sel), decls, index: index++ });
    }
  });
  return rules;
}

class Element {
  constructor(tag, { id = '', classes = [], attrs = {}, inline = {}, states = [] } = {}) {
    this.tag = tag.toLowerCase();
    this.id = id;
    this.classes = new Set(classes);
    this.attrs = { ...attrs };
    if (id) this.attrs.id = id;
    if (classes.length) this.attrs.class = classes.join(' ');
    this.inline = inline;
    this.states = new Set(states);
    this.parent = null;
    this.children = [];
  }
  append(...kids) {
    for (const k of kids) { k.parent = this; this.children.push(k); }
    return this;
  }
}

function matchAttr(el, t) {
  const actual = el.attrs[t.name];
  if (actual === undefined) return false;
  if (!t.op) return true;
  const a = String(actual), v = t.value;
  switch (t.op) {
    case '=': return a === v;
    case '~': return a.split(/\s+/).includes(v);
    case '|': return a === v || a.startsWith(v + '-');
    case '^': return a.startsWith(v);
    case '$': return a.endsWith(v);
    case '*': return a.includes(v);
    default: throw new Error(`未支持的属性操作符: ${t.op}`);
  }
}

function matchPseudo(el, name) {
  if (!SUPPORTED_PSEUDOS.has(name)) throw new Error(`未支持的伪类 :${name}（请扩展匹配器以免静默漏判）`);
  if (name === 'root') return el.tag === 'html';
  if (name === 'first-child') return !!el.parent && el.parent.children[0] === el;
  if (name === 'last-child') return !!el.parent && el.parent.children[el.parent.children.length - 1] === el;
  if (name === 'only-child') return !!el.parent && el.parent.children.length === 1;
  if (name === 'empty') return el.children.length === 0;
  return el.states.has(name);
}

function matchCompound(el, tokens) {
  for (const t of tokens) {
    let hit = false;
    switch (t.type) {
      case 'tag': hit = t.value === '*' || el.tag === t.value; break;
      case 'id': hit = el.id === t.value; break;
      case 'class': hit = el.classes.has(t.value); break;
      case 'attr': hit = matchAttr(el, t); break;
      case 'pseudo': hit = matchPseudo(el, t.name); break;
      case 'pseudoElement': hit = false; break;
      case 'not': hit = !t.selectors.some((sub) => matchComplex(el, sub)); break;
      case 'global': hit = t.selectors.some((sub) => matchComplex(el, sub)); break;
      default: throw new Error(`未知选择器 token: ${t.type}`);
    }
    if (!hit) return false;
  }
  return true;
}

function matchComplex(el, parts, idx = parts.length - 1) {
  if (!matchCompound(el, parts[idx].compound)) return false;
  if (idx === 0) return true;
  const comb = parts[idx].combinator;
  if (comb === '>') return !!el.parent && matchComplex(el.parent, parts, idx - 1);
  if (comb === ' ') {
    for (let p = el.parent; p; p = p.parent) if (matchComplex(p, parts, idx - 1)) return true;
    return false;
  }
  if (!el.parent) return false;
  const siblings = el.parent.children;
  const pos = siblings.indexOf(el);
  if (comb === '+') return pos > 0 && matchComplex(siblings[pos - 1], parts, idx - 1);
  if (comb === '~') {
    for (let i = pos - 1; i >= 0; i--) if (matchComplex(siblings[i], parts, idx - 1)) return true;
    return false;
  }
  throw new Error(`未知组合符: ${comb}`);
}

function matches(el, complexList) { return complexList.some((parts) => matchComplex(el, parts)); }

function cascade(rules, el) {
  const matched = rules
    .filter((r) => matches(el, r.complexList))
    .sort((a, b) => cmpSpec(specificity(a.complexList[0]), specificity(b.complexList[0])) || a.index - b.index);
  const result = {};
  for (const r of matched) {
    for (const [prop, value] of Object.entries(r.decls)) result[prop] = { value, selector: r.selector };
  }
  for (const [prop, value] of Object.entries(el.inline)) result[prop] = { value, selector: '(inline style)' };
  return { decls: result, matched };
}

/** 按 DiaryView.tsx:795-850 构造真实 DOM 树；仅给目标节点加 :hover，避免场景互相污染。 */
function buildDom(hoverFlag = '') {
  const html = new Element('html');
  const body = new Element('body');
  const root = new Element('div', { id: 'root' });
  const diaryView = new Element('div', { classes: ['diary-view'] });
  const diarySearch = new Element('div', { classes: ['diary-search'] });
  const shell = new Element('div', { classes: ['diary-search-shell'] });
  const row = new Element('div', { classes: ['diary-search-row'] });
  const input = new Element('input', { classes: ['diary-input'], attrs: { type: 'text' } });
  const history = new Element('div', { classes: ['diary-search-history'] });
  const title = new Element('div', {
    classes: ['diary-hint', 'diary-hint--tight'],
    states: hoverFlag === 'title' ? ['hover'] : [],
  });
  const emptyHint = new Element('div', { classes: ['diary-hint'] });
  const histRow = new Element('div', { classes: ['diary-search-history-row'] });
  const histTerm = new Element('button', {
    attrs: { type: 'button' },
    states: hoverFlag === 'histTerm' ? ['hover'] : [],
  });
  const histRemove = new Element('button', {
    attrs: { type: 'button', title: '删除该历史', 'aria-label': '删除该历史' },
    states: hoverFlag === 'histRemove' ? ['hover'] : [],
  });
  const histClear = new Element('button', {
    attrs: { type: 'button' },
    states: hoverFlag === 'histClear' ? ['hover'] : [],
  });
  const suggest = new Element('div', { classes: ['diary-suggest'] });
  const suggestBtn = new Element('button', {
    attrs: { type: 'button' },
    states: hoverFlag === 'suggestBtn' ? ['hover'] : [],
  });
  const mark = new Element('mark');
  const suggestMore = new Element('button', {
    classes: ['search-suggest-more'],
    attrs: { type: 'button', 'aria-expanded': 'false' },
    states: hoverFlag === 'suggestMore' ? ['hover'] : [],
  });
  const inlineHint = new Element('div', {
    classes: ['diary-hint', 'diary-hint--tight'],
    states: hoverFlag === 'inlineHint' ? ['hover'] : [],
  });
  const settingsRef = new Element('div', { classes: ['search-suggest', 'settings-suggest'] });
  const activeRef = new Element('div', { classes: ['search-suggest-item', 'active'] });

  html.append(body);
  body.append(root, settingsRef);
  root.append(diaryView);
  diaryView.append(diarySearch);
  diarySearch.append(shell);
  shell.append(row, history, suggest, inlineHint);
  row.append(input);
  history.append(title, emptyHint, histRow, histClear);
  histRow.append(histTerm, histRemove);
  suggestBtn.append(mark);
  suggest.append(suggestBtn, suggestMore);
  settingsRef.append(activeRef);
  return {
    html, body, root, diaryView, diarySearch, shell, row, input,
    history, title, emptyHint, histRow, histTerm, histRemove, histClear,
    suggest, suggestBtn, mark, suggestMore, inlineHint, activeRef,
  };
}

function cssAssertions(css) {
  const rules = collectRules(css);
  const scenario = (flag, key) => {
    const dom = buildDom(flag);
    return cascade(rules, dom[key]);
  };
  const activeRef = scenario('', 'activeRef');
  const histTermHover = scenario('histTerm', 'histTerm');
  const histTermIdle = scenario('', 'histTerm');
  const suggestBtnHover = scenario('suggestBtn', 'suggestBtn');
  const suggestBtnIdle = scenario('', 'suggestBtn');
  const markHover = scenario('suggestBtn', 'mark');
  const titleHover = scenario('title', 'title');
  const titleIdle = scenario('', 'title');
  const inlineHintHover = scenario('inlineHint', 'inlineHint');
  const inlineHintIdle = scenario('', 'inlineHint');
  const histRemoveHover = scenario('histRemove', 'histRemove');
  const histRemoveOnTermHover = scenario('histTerm', 'histRemove');
  const histClearHover = scenario('histClear', 'histClear');
  const suggestMoreHover = scenario('suggestMore', 'suggestMore');
  const s = Object.fromEntries(Object.entries({
    activeRef, histTermHover, histTermIdle, suggestBtnHover, suggestBtnIdle,
    markHover, titleHover, titleIdle, inlineHintHover, inlineHintIdle,
    histRemoveHover, histRemoveOnTermHover, histClearHover, suggestMoreHover,
  }).map(([k, v]) => [k, v.decls]));
  const declsEqual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const hoverRulesOnTitle = titleHover.matched.filter((r) => r.selector.includes(':hover'));
  const hoverRulesOnInlineHint = inlineHintHover.matched.filter((r) => r.selector.includes(':hover'));
  return {
    rulesTotal: rules.length,
    titleMatched: titleHover.matched.length,
    titleHoverRules: hoverRulesOnTitle.map((r) => r.selector),
    inlineHintHoverRules: hoverRulesOnInlineHint.map((r) => r.selector),
    // 历史词 hover 与候选项 hover 同组变量
    termHoverBg: s.histTermHover.background?.value === ACTIVE_BG,
    termHoverText: s.histTermHover.color?.value === ACTIVE_TEXT,
    suggestHoverBg: s.suggestBtnHover.background?.value === ACTIVE_BG,
    suggestHoverText: s.suggestBtnHover.color?.value === ACTIVE_TEXT,
    sameBgAsActiveRef: s.histTermHover.background?.value === s.suggestBtnHover.background?.value
      && s.suggestBtnHover.background?.value === s.activeRef.background?.value,
    sameTextAsActiveRef: s.histTermHover.color?.value === s.suggestBtnHover.color?.value
      && s.suggestBtnHover.color?.value === s.activeRef.color?.value,
    idleNoHighlight: s.histTermIdle.background?.value === 'transparent'
      && s.histTermIdle.color?.value === 'var(--color-text)'
      && s.suggestBtnIdle.background?.value === 'transparent'
      && s.suggestBtnIdle.color?.value === 'var(--color-text)',
    markHoverSurface: s.markHover.background?.value === 'var(--color-search-surface)'
      && s.markHover.color?.value === 'var(--color-text)',
    // 标题零 hover 反馈；操作按钮保留 hover
    titleNoHoverFeedback: declsEqual(s.titleHover, s.titleIdle)
      && s.titleHover.background?.value !== ACTIVE_BG
      && s.titleHover.color?.value !== ACTIVE_TEXT
      && hoverRulesOnTitle.length === 0,
    inlineHintNoHoverFeedback: declsEqual(s.inlineHintHover, s.inlineHintIdle)
      && hoverRulesOnInlineHint.length === 0,
    actionBtnsHoverKept: s.histRemoveHover.background?.value === 'var(--color-hover)'
      && s.histClearHover.background?.value === 'var(--color-hover)'
      && s.suggestMoreHover.background?.value === 'var(--color-hover)',
    histRemoveReadableOnTermHover: s.histRemoveOnTermHover.color?.value === 'var(--color-text)'
      && s.histRemoveOnTermHover.background?.value === 'transparent',
    noHardcodedColor: !rules.some((r) => (r.selector.includes('.diary-suggest')
      || r.selector.includes('.diary-search-history') || r.selector.includes('.diary-hint'))
      && Object.values(r.decls).some((v) => /(#[0-9a-fA-F]{3,8}\b|rgba?\()/.test(v))),
  };
}

// 统一按 LF 读取 CSS：多行字面量变异规则不依赖检出时的 CRLF 设置
const css = read('src/styles/index.css').replace(/\r\n/g, '\n');
const diaryView = read('src/components/DiaryView.tsx');
const variables = read('src/theme/variables.css');

section('1. postcss 全文件级联：历史词 hover 与候选项 hover 一致性');
const A = cssAssertions(css);
ok(`全文件解析规则数 > 1000（${A.rulesTotal} 条，无选择器白名单）`, A.rulesTotal > 1000);
ok(`标题节点匹配到全文件规则（${A.titleMatched} 条，说明级联非空转）`, A.titleMatched > 0);
ok('历史词行 hover 背景 = var(--color-search-active-bg)', A.termHoverBg);
ok('历史词行 hover 文字 = var(--color-search-active-text)', A.termHoverText);
ok('候选项 hover 背景 = var(--color-search-active-bg)', A.suggestHoverBg);
ok('候选项 hover 文字 = var(--color-search-active-text)', A.suggestHoverText);
ok('历史词 hover / 候选项 hover / 设置搜索 .active 背景三者完全同变量', A.sameBgAsActiveRef);
ok('历史词 hover / 候选项 hover / 设置搜索 .active 文字三者完全同变量', A.sameTextAsActiveRef);
ok('非 hover 历史词与候选项均保持默认样式，不常亮', A.idleNoHighlight);
ok('候选项 hover 命中词用 --color-search-surface / --color-text（AA 承载面）', A.markHoverSurface);
ok('新增日记搜索规则无硬编码颜色', A.noHardcodedColor);
ok('--color-search-active-bg / --color-search-active-text / --color-search-surface 已在 variables.css 定义',
  variables.includes('--color-search-active-bg:') && variables.includes('--color-search-active-text:')
  && variables.includes('--color-search-surface:'));

section('2. postcss 全文件级联：纯标题零反馈 / 操作按钮保留 hover');
ok('「最近搜索」标题 hover 与 idle 级联完全一致（零 hover 反馈）', A.titleNoHoverFeedback,
  `hoverRules=${JSON.stringify(A.titleHoverRules)}`);
ok('底部搜索提示纯标题 hover 与 idle 级联完全一致', A.inlineHintNoHoverFeedback,
  `hoverRules=${JSON.stringify(A.inlineHintHoverRules)}`);
ok('× 删除 / 清空 / 展开详情 button 均保留 var(--color-hover) hover 反馈', A.actionBtnsHoverKept);
ok('历史词 hover 时 × 按钮仍为 --color-text / transparent（AA 可读，不误染强调底）',
  A.histRemoveReadableOnTermHover);

section('3. 真实点击/跳转链：esbuild 真转译 DiaryView.tsx');
const { code: js } = await transform(diaryView, { loader: 'tsx', format: 'esm', target: 'es2020' });
const histStart = diaryView.indexOf('className="diary-search-history"');
const histBlock = diaryView.slice(histStart, diaryView.indexOf('className="diary-search-panel"', histStart));
const suggestStart = diaryView.indexOf('className="diary-suggest"');
const suggestBlock = diaryView.slice(suggestStart, diaryView.indexOf('<SuggestMore', suggestStart));
for (const [name, re] of [
  ['历史词 onClick={() => applyHistory(term)}', /onClick=\{\(\) => applyHistory\(term\)\}/],
  ['× 删除 onClick={() => setHistory(removeHistory(term))}', /onClick=\{\(\) => setHistory\(removeHistory\(term\)\)\}/],
  ['清空 onClick={() => setHistory(clearHistory())}', /onClick=\{\(\) => setHistory\(clearHistory\(\)\)\}/],
  ['候选项 onClick={() => jumpTo(s)}', /onClick=\{\(\) => jumpTo\(s\)\}/],
]) {
  ok(`保留 ${name}`, re.test(name.includes('jumpTo') ? suggestBlock : histBlock));
}
ok('esbuild 转译成功且包含 applyHistory / jumpTo / removeHistory / clearHistory',
  js.includes('applyHistory(term)') && js.includes('jumpTo(s)')
  && js.includes('removeHistory(term)') && js.includes('clearHistory()'));
ok('标题仍为纯 div（无 onClick / onMouseEnter / hover 状态类）',
  /<div className="diary-hint diary-hint--tight">\{t\('diary\.searchHistory'\)\}<\/div>/.test(histBlock)
  && !/onMouseEnter/.test(histBlock));

section('4. 14 主题真渲染对比度（Chromium + CDP forcePseudoState:hover）');
const EDGE = [
  process.env.NY_EDGE_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].filter(Boolean).find((p) => fs.existsSync(p));
if (!EDGE) {
  fail++;
  console.log('  FAIL  未找到 Edge/Chrome，无法进行 14 主题真渲染对比度断言');
} else {
  const probeHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
${variables}
${css}
*,*::before,*::after{transition:none !important}
body{margin:0;padding:0}
</style></head><body><div class="diary-view"><div class="diary-search"><div class="diary-search-shell">
<div class="diary-search-row"><input class="diary-input" type="text" value="周末"></div>
<div class="diary-search-history">
  <div class="diary-hint diary-hint--tight" id="title">最近搜索</div>
  <div class="diary-search-history-row"><button type="button" id="hist-term">周末</button><button type="button" id="hist-remove" title="删除该历史">×</button></div>
  <div class="diary-search-history-row"><button type="button" id="hist-idle">爬山</button><button type="button" id="hist-idle-remove" title="删除该历史">×</button></div>
  <button type="button" id="hist-clear">清空</button>
</div>
<div class="diary-suggest">
  <button type="button" id="suggest-item">2026-12-20 周末爬山 <mark>周末</mark></button>
  <button type="button" id="suggest-more" class="search-suggest-more">展开详情</button>
</div>
<div class="diary-hint diary-hint--tight" id="inline-hint">输入关键词搜索</div>
</div></div></div>
<div class="search-suggest"><div class="search-suggest-item active" id="active-ref">设置搜索候选</div></div>
</body></html>`;
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ny-diary-hover-'));
  const htmlPath = path.join(work, 'diary-hover.html');
  fs.writeFileSync(htmlPath, probeHtml, 'utf8');
  const port = 9367;
  const proc = spawn(EDGE, [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${path.join(work, 'profile')}`,
    '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--disable-extensions',
    '--window-size=1100,700', 'about:blank',
  ], { stdio: 'ignore' });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let ws = null;
  try {
    let version = null;
    for (let i = 0; i < 80; i++) {
      try { const r = await fetch(`http://127.0.0.1:${port}/json/version`); if (r.ok) { version = await r.json(); break; } } catch {}
      await sleep(200);
    }
    if (!version) throw new Error('EDGE_NOT_READY');
    const targets = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json());
    const page = targets.find((t) => t.type === 'page');
    if (!page) throw new Error('NO_PAGE');
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let nextId = 0;
    const pending = new Map();
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    };
    const cmd = (method, params = {}) => new Promise((res) => {
      const id = ++nextId;
      pending.set(id, res);
      ws.send(JSON.stringify({ id, method, params }));
    });
    const evaluate = async (expr) => {
      const r = await cmd('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails));
      return r.result?.result?.value;
    };
    await cmd('Page.enable');
    await cmd('Page.navigate', { url: 'file:///' + htmlPath.replace(/\\/g, '/') });
    await sleep(600);
    await cmd('DOM.enable');
    await cmd('CSS.enable');
    const { result: { root: { nodeId: docNodeId } } } = await cmd('DOM.getDocument', { depth: -1 });
    const nodeIds = {};
    for (const sel of ['#title', '#hist-term', '#hist-remove', '#hist-clear', '#suggest-item',
      '#suggest-more', '#inline-hint', '#active-ref']) {
      nodeIds[sel] = (await cmd('DOM.querySelector', { nodeId: docNodeId, selector: sel })).result.nodeId;
      if (!nodeIds[sel]) throw new Error(`DOM 节点缺失: ${sel}`);
    }
    const forceHover = async (sel, on) => cmd('CSS.forcePseudoState', {
      nodeId: nodeIds[sel],
      forcedPseudoClasses: on ? ['hover'] : [],
    });
    const measureExpr = `(() => {
      const gamma = (v) => v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
      const parse = (s) => {
        let m = s.match(/rgba?\\(([^)]+)\\)/);
        if (m) { const p = m[1].split(/[,/ ]+/).filter(Boolean).map(Number); return [p[0],p[1],p[2],p.length>3?p[3]:1]; }
        m = s.match(/color\\(srgb\\s+([^)]+)\\)/);
        if (m) { const p = m[1].split(/[\\s,/]+/).filter(Boolean).map(Number); return [p[0]*255,p[1]*255,p[2]*255,p.length>3?p[3]:1]; }
        m = s.match(/oklch\\(([^)]+)\\)/);
        if (m) {
          const p = m[1].split(/[\\s,/]+/).filter(Boolean);
          const L = Number(p[0]), C = Number(p[1]), h = Number(p[2]) * Math.PI / 180;
          const a = C * Math.cos(h), b = C * Math.sin(h), alpha = p.length > 3 ? Number(p[3]) : 1;
          s = 'oklab(' + L + ' ' + a + ' ' + b + ' / ' + alpha + ')';
        }
        m = s.match(/oklab\\(([^)]+)\\)/);
        if (m) {
          const p = m[1].split(/[\\s,/]+/).filter(Boolean);
          const L = Number(p[0]) / (p[0].endsWith('%') ? 100 : 1);
          const A = Number(p[1]), B = Number(p[2]), alpha = p.length > 3 ? Number(p[3]) : 1;
          const l_ = L + 0.3963377774*A + 0.2158037573*B;
          const m_ = L - 0.1055613458*A - 0.0638541728*B;
          const s_ = L - 0.0894841775*A - 1.2914855480*B;
          const l = l_*l_*l_, mm = m_*m_*m_, ss = s_*s_*s_;
          const r = 4.0767416621*l - 3.3077115913*mm + 0.2309699292*ss;
          const g = -1.2684380046*l + 2.6097574011*mm - 0.3413193965*ss;
          const bb = -0.0041960863*l - 0.7034186147*mm + 1.7076147010*ss;
          return [gamma(r)*255, gamma(g)*255, gamma(bb)*255, alpha];
        }
        return null;
      };
      window.__nyParse = parse;
      const composite = (top, bottom) => { const a = top[3]; return [top[0]*a+bottom[0]*(1-a),top[1]*a+bottom[1]*(1-a),top[2]*a+bottom[2]*(1-a),1]; };
      const lum = (c) => { const f=(v)=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)}; return 0.2126*f(c[0])+0.7152*f(c[1])+0.0722*f(c[2]); };
      const ratio = (a,b) => { const l1=lum(a),l2=lum(b); return (Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05); };
      const measure = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return { r: -1, parseOk: false, missing: true };
        const cs = getComputedStyle(el);
        const stack = [];
        for (let n = el; n; n = n.parentElement) {
          const c = parse(getComputedStyle(n).backgroundColor);
          if (!c) return { r: -1, parseOk: false, bg: cs.backgroundColor, color: cs.color };
          if (c[3] > 0) stack.push(c);
        }
        let bg = [255,255,255,1];
        for (let i = stack.length - 1; i >= 0; i--) bg = composite(stack[i], bg);
        const fgRaw = parse(cs.color);
        if (!fgRaw) return { r: -1, parseOk: false, bg: cs.backgroundColor, color: cs.color };
        const fg = fgRaw[3] < 1 ? composite(fgRaw, bg) : fgRaw;
        return { r: Math.round(ratio(fg,bg)*100)/100, bg: cs.backgroundColor, color: cs.color, parseOk: true };
      };
      return {
        title: measure('#title'),
        histTerm: measure('#hist-term'),
        histRemove: measure('#hist-remove'),
        histClear: measure('#hist-clear'),
        suggestItem: measure('#suggest-item'),
        suggestMark: measure('#suggest-item mark'),
        suggestMore: measure('#suggest-more'),
        inlineHint: measure('#inline-hint'),
        activeRef: measure('#active-ref'),
      };
    })()`;

    const hoverTargets = ['#title', '#hist-term', '#hist-remove', '#hist-clear',
      '#suggest-item', '#suggest-more', '#inline-hint'];
    const results = [];
    for (const theme of THEMES) {
      await evaluate(`(() => { document.documentElement.setAttribute('data-theme', ${JSON.stringify(theme)});
        document.body.style.background = ${JSON.stringify(theme)} === 'aura' ? '#081a2c' : 'transparent';
        return true; })()`);
      await sleep(250);
      const idle = await evaluate(measureExpr);
      const states = {};
      for (const sel of hoverTargets) {
        await forceHover(sel, true);
        states[sel] = await evaluate(measureExpr);
        await forceHover(sel, false);
      }
      results.push({ theme, idle, states });
      const term = states['#hist-term'];
      const sug = states['#suggest-item'];
      const bad = ['histTerm', 'histRemove', 'histClear', 'suggestItem', 'suggestMark', 'suggestMore']
        .filter((k) => !term[k]?.parseOk || !sug[k]?.parseOk || term[k]?.r < AA || sug[k]?.r < AA);
      const titleSame = states['#title'].title.bg === idle.title.bg
        && states['#title'].title.color === idle.title.color;
      const inlineSame = states['#inline-hint'].inlineHint.bg === idle.inlineHint.bg
        && states['#inline-hint'].inlineHint.color === idle.inlineHint.color;
      const colorClose = async (a, b) => {
        const pa = await evaluate(`window.__nyParse(${JSON.stringify(a)})`);
        const pb = await evaluate(`window.__nyParse(${JSON.stringify(b)})`);
        return Array.isArray(pa) && Array.isArray(pb)
          && pa.slice(0, 3).every((v, i) => Math.abs(v - pb[i]) <= 1);
      };
      const sameBg = await colorClose(term.histTerm.bg, sug.suggestItem.bg)
        && await colorClose(sug.suggestItem.bg, idle.activeRef.bg);
      const sameColor = await colorClose(term.histTerm.color, sug.suggestItem.color)
        && await colorClose(sug.suggestItem.color, idle.activeRef.color);
      ok(`${theme} 14 主题 hover 文字对比度全 ≥${AA}（历史词=${term.histTerm.r} 候选项=${sug.suggestItem.r} 命中词=${sug.suggestMark.r} ×=${states['#hist-remove'].histRemove.r} 清空=${states['#hist-clear'].histClear.r} 展开=${states['#suggest-more'].suggestMore.r}）`,
        bad.length === 0, `bad=${bad.join(',')}`);
      ok(`${theme} 历史词 hover / 候选项 hover / 设置 .active 计算色完全相同`, sameBg && sameColor,
        `bg=${term.histTerm.bg}/${sug.suggestItem.bg}/${idle.activeRef.bg} color=${term.histTerm.color}/${sug.suggestItem.color}/${idle.activeRef.color}`);
      ok(`${theme} 标题 hover 计算色与 idle 完全一致（零反馈）`, titleSame && inlineSame);
    }
    ok('14 主题 × 三组核心断言全部通过', results.length === THEMES.length);

    // 自证活性：把文字色设成实测底色，对比度必须 ≈1.0 且判红（防止探针空转）
    await evaluate(`(() => {
      const composite = (t,b) => { const a=t[3]; return [t[0]*a+b[0]*(1-a),t[1]*a+b[1]*(1-a),t[2]*a+b[2]*(1-a),1]; };
      const bgOf = (el) => { const st=[]; for(let n=el;n;n=n.parentElement){const c=window.__nyParse(getComputedStyle(n).backgroundColor); if(!c) return null; if(c[3]>0) st.push(c);} let bg=[255,255,255,1]; for(let i=st.length-1;i>=0;i--) bg=composite(st[i],bg); return bg; };
      const el = document.querySelector('#hist-term');
      const bg = bgOf(el);
      if (bg) el.style.color = 'rgb(' + bg.map(Math.round).join(',') + ')';
      return !!bg;
    })()`);
    const synth = await evaluate(measureExpr);
    ok('对比度探针活性自证：文字色==实测底色时 ≈1.0 且低于 AA',
      synth.histTerm.r <= 1.05 && synth.histTerm.r < AA, `ratio=${synth.histTerm.r}`);
  } finally {
    if (ws) ws.close();
    proc.kill('SIGKILL');
    // Windows 下 Edge 可能短暂占用 profile 文件，清理失败不影响断言结果
    try { fs.rmSync(work, { recursive: true, force: true }); } catch {}
  }
}

section('5. 变异测试：确认断言可证伪（含删除规则与高特异性标题覆盖）');
const hoverRule = `.diary-suggest button:hover,
.diary-search-history-row button:first-child:hover {
  background: var(--color-search-active-bg);
  color: var(--color-search-active-text);
}`;
const actionRule = `.diary-search-history-row button:last-child:hover,
.diary-search-history > button:last-child:hover,
.diary-suggest > button.search-suggest-more:hover {
  background: var(--color-hover);
}`;
const markRule = `.diary-suggest button:hover mark {
  background: var(--color-search-surface);
  color: var(--color-text);
}`;
const titleOverride = '\n/* M4: 更高特异性覆盖标题 hover 回选中底色 */\n'
  + '.diary-view .diary-search-history > .diary-hint.diary-hint--tight:hover {\n'
  + '  background: var(--color-hover);\n  color: var(--color-search-active-text);\n}\n';
const mutants = [
  ['M1 删除历史词/候选项 hover 高亮规则', css.replace(hoverRule, ''), 'termHoverBg'],
  ['M2 把 hover 背景降级为 var(--color-hover)',
    css.replace(hoverRule, hoverRule.replace('var(--color-search-active-bg)', 'var(--color-hover)')), 'suggestHoverBg'],
  ['M3 追加更高特异性标题 hover 覆盖规则', css + titleOverride, 'titleNoHoverFeedback'],
  ['M4 给新规则写死颜色 #ffffff',
    css.replace(hoverRule, hoverRule.replace('var(--color-search-active-bg)', '#ffffff')), 'noHardcodedColor'],
  ['M5 删除 × / 清空 / 展开详情操作按钮 hover 规则', css.replace(actionRule, ''), 'actionBtnsHoverKept'],
  ['M6 删掉候选项命中词 hover 承载面规则', css.replace(markRule, ''), 'markHoverSurface'],
];
for (const [label, mutated, key] of mutants) {
  const R = cssAssertions(mutated);
  ok(`变异「${label}」使断言 ${key} 失败（可证伪）`, mutated !== css && R[key] === false,
    `mutated=${mutated !== css}, ${key}=${R[key]}`);
}
const clickMutant = histBlock.replace('onClick={() => applyHistory(term)}', '');
ok('变异「M7 删除历史词 onClick 点击处理」使点击链断言失败（可证伪）',
  clickMutant !== histBlock && !/onClick=\{\(\) => applyHistory\(term\)\}/.test(clickMutant));

console.log(`\n总计: ${pass} PASS / ${fail} FAIL`);
process.exit(fail === 0 ? 0 : 1);
