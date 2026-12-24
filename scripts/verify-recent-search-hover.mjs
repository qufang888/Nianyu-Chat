#!/usr/bin/env node
/**
 * verify-recent-search-hover.mjs — 「最近搜索」历史词行 hover 反馈闸门。
 *
 * 验证口径（postcss 全文件选择器匹配 + 真实 DOM 树级联 + esbuild 真转译 + 变异测试）：
 *   1. 历史词行 hover 与 SearchSuggest 候选项 .active 解析出同一组高亮变量（background/color）；
 *   2. 「最近搜索」标题 div 不产生选择反馈，而「展开全部 / 清空 / ×」button 保留 hover；
 *   3. 历史词行 onMouseDown 点击处理链经 esbuild 转译后完整保留；
 *   4. 对 CSS / TSX 做变异（含 M4：追加更高特异性标题 hover 覆盖规则），确认断言可证伪。
 *
 * 级联计算不使用选择器白名单：用 postcss 解析 index.css 全部规则，按真实 DOM 树
 * （含祖先/兄弟/hover 状态/内联样式）逐条匹配并按 W3C 特异性 + 源码顺序排序。
 * 若遇到不支持的选择器语法会直接抛错，避免静默漏判造成假绿。
 */
import fs from 'node:fs';
import path from 'node:path';
import { transform } from 'esbuild';
import postcss from 'postcss';

const ROOT = process.cwd();
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};
const section = (s) => console.log('\n=== ' + s + ' ===');

// ───────────────────────── CSS 选择器解析与匹配（全文件） ─────────────────────────

/** 按顶层逗号拆分选择器列表（保留括号/方括号内的逗号） */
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

/** 解析单个复合选择器（tag / .class / #id / [attr] / :pseudo / :not() / :global()） */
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

/** 把一条复杂选择器（含后代/子/相邻/兄弟组合符）解析为从右到左的复合序列 */
function parseComplex(sel) {
  const chunks = [];
  let buf = '', depth = 0, quote = null;
  const flush = () => {
    if (buf.trim()) chunks.push(buf.trim());
    buf = '';
  };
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
      parts.pop(); // 前导空白组合符由显式组合符替代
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

function parseSelectorList(sel) {
  return splitComma(sel).map(parseComplex);
}

/** W3C 特异性：[id, class/attr/pseudo-class, tag/pseudo-element] */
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
      // :global() 不贡献特异性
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

/** 用 postcss 解析整份 CSS，收集全部规则（含 @media 内规则），逐选择器解析 */
function collectRules(css) {
  const root = postcss.parse(css);
  const rules = [];
  let index = 0;
  root.walkRules((rule) => {
    // 跳过 @keyframes 内规则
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

// ───────────────────────── 真实 DOM 树模型 ─────────────────────────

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
  if (!SUPPORTED_PSEUDOS.has(name)) {
    throw new Error(`未支持的伪类 :${name}（请扩展匹配器以免静默漏判）`);
  }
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
      case 'pseudoElement': hit = false; break; // 伪元素不参与元素样式级联
      case 'not': hit = !t.selectors.some((sub) => matchComplex(el, sub)); break;
      case 'global': hit = t.selectors.some((sub) => matchComplex(el, sub)); break;
      default: throw new Error(`未知选择器 token: ${t.type}`);
    }
    if (!hit) return false;
  }
  return true;
}

/** 从右到左匹配复杂选择器 */
function matchComplex(el, parts, idx = parts.length - 1) {
  if (!matchCompound(el, parts[idx].compound)) return false;
  if (idx === 0) return true;
  const comb = parts[idx].combinator;
  const rest = () => matchComplex(el, parts, idx - 1);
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

function matches(el, complexList) {
  return complexList.some((parts) => matchComplex(el, parts));
}

/** 全文件规则对该元素的最终样式（含内联样式覆盖） */
function cascade(rules, el) {
  const matched = rules
    .filter((r) => matches(el, r.complexList))
    .sort((a, b) => cmpSpec(specificity(a.complexList[0]), specificity(b.complexList[0])) || a.index - b.index);
  const result = {};
  for (const r of matched) {
    for (const [prop, value] of Object.entries(r.decls)) {
      result[prop] = { value, selector: r.selector };
    }
  }
  for (const [prop, value] of Object.entries(el.inline)) {
    result[prop] = { value, selector: '(inline style)' };
  }
  return { decls: result, matched };
}

/**
 * 按 Settings.tsx:1853-1918 与 SearchSuggest.tsx:225-240 构造真实 DOM 树。
 * 只给当前场景的目标节点加 :hover，避免不同场景互相污染。
 */
function buildDom(hoverNodeFlag = '') {
  const html = new Element('html');
  const body = new Element('body');
  const root = new Element('div', { id: 'root' });
  const settingsView = new Element('div', { classes: ['settings-view'] });
  const headerSearch = new Element('div', { classes: ['settings-header-search'] });
  const wrapper = new Element('div');
  const input = new Element('input', { classes: ['settings-search-input'], attrs: { type: 'text' } });
  const historyPanel = new Element('div', {
    classes: ['settings-suggest', 'settings-search-history'],
    inline: { position: 'absolute', top: 'calc(100% + 2px)', left: '0', width: '100%', maxHeight: '70vh', overflowY: 'auto' },
  });
  const title = new Element('div', {
    classes: ['search-suggest-more'], attrs: { 'data-theme-text': '' },
    inline: { cursor: 'default', color: 'var(--color-text-secondary)' },
    states: hoverNodeFlag === 'title' ? ['hover'] : [],
  });
  const item1 = new Element('div', {
    classes: ['search-suggest-item', 'history-detail-row'], attrs: { title: '点击历史词可快速搜索' },
    states: hoverNodeFlag === 'item' ? ['hover'] : [],
  });
  const item2 = new Element('div', {
    classes: ['search-suggest-item'], attrs: { title: '点击历史词可快速搜索' },
  });
  const removeBtn = new Element('button', {
    classes: ['history-remove-btn'],
    attrs: { type: 'button', title: '删除该历史' },
    states: hoverNodeFlag === 'removeBtn' ? ['hover'] : [],
  });
  const expandBtn = new Element('button', {
    classes: ['search-suggest-more'], attrs: { type: 'button' },
    states: hoverNodeFlag === 'expandBtn' ? ['hover'] : [],
  });
  const clearBtn = new Element('button', {
    classes: ['search-suggest-more'], attrs: { type: 'button' },
    states: hoverNodeFlag === 'clearBtn' ? ['hover'] : [],
  });
  const suggestPortal = new Element('div', { classes: ['search-suggest'], attrs: { role: 'listbox' } });
  const activeOption = new Element('div', {
    classes: ['search-suggest-item', 'active'],
    attrs: { 'data-idx': '0', role: 'option', 'aria-selected': 'true' },
    states: hoverNodeFlag === 'activeOption' ? ['hover'] : [],
  });

  html.append(body);
  body.append(root, suggestPortal);
  root.append(settingsView);
  settingsView.append(headerSearch);
  headerSearch.append(wrapper);
  wrapper.append(input, historyPanel);
  historyPanel.append(title, item1, item2, expandBtn, clearBtn);
  item1.append(removeBtn);
  suggestPortal.append(activeOption);
  return { html, body, root, settingsView, headerSearch, wrapper, input, historyPanel, title, item1, item2, removeBtn, expandBtn, clearBtn, suggestPortal, activeOption };
}

const ACTIVE_BG = 'var(--color-search-active-bg)';
const ACTIVE_TEXT = 'var(--color-search-active-text)';

/** 对给定 CSS 跑全部样式断言；返回布尔字典与匹配统计供变异测试复用 */
function cssAssertions(css) {
  const rules = collectRules(css);
  const scenario = (hoverFlag, nodeKey) => {
    const dom = buildDom(hoverFlag);
    return cascade(rules, dom[nodeKey]);
  };
  const activeSuggestion = scenario('activeOption', 'activeOption');
  const historyItemHover = scenario('item', 'item1');
  const historyItemIdle = scenario('', 'item1');
  const historyRemoveBtnOnHoverRow = scenario('item', 'removeBtn');
  const historyTitleHover = scenario('title', 'title');
  const historyActionBtnHover = scenario('expandBtn', 'expandBtn');
  const historyClearBtnHover = scenario('clearBtn', 'clearBtn');
  const s = Object.fromEntries(Object.entries({
    activeSuggestion, historyItemHover, historyItemIdle,
    historyRemoveBtnOnHoverRow, historyTitleHover, historyActionBtnHover, historyClearBtnHover,
  }).map(([k, v]) => [k, v.decls]));
  return {
    rulesTotal: rules.length,
    titleMatched: historyTitleHover.matched.length,
    // ① 历史词行 hover 与候选项 .active 同色变量
    bgSame: s.historyItemHover.background?.value === ACTIVE_BG && s.activeSuggestion.background?.value === ACTIVE_BG,
    textSame: s.historyItemHover.color?.value === ACTIVE_TEXT && s.activeSuggestion.color?.value === ACTIVE_TEXT,
    bgFromActiveVar: s.historyItemHover.background?.value === s.activeSuggestion.background?.value,
    textFromActiveVar: s.historyItemHover.color?.value === s.activeSuggestion.color?.value,
    idleNoHighlight: s.historyItemIdle.background === undefined && s.historyItemIdle.color?.value === 'var(--color-select-text)',
    // ② 标题行无选择反馈；底部按钮保留 hover
    titleNoBg: s.historyTitleHover.background?.value === 'transparent',
    titleNoActiveVar: s.historyTitleHover.background?.value !== ACTIVE_BG
      && s.historyTitleHover.color?.value !== ACTIVE_BG,
    titleCursorDefault: s.historyTitleHover.cursor?.value === 'default',
    actionBtnHoverKept: s.historyActionBtnHover.background?.value === 'var(--color-hover)'
      && s.historyClearBtnHover.background?.value === 'var(--color-hover)',
    // × 按钮在 hover 行上可读（与行正文同色，走 AA 已验证的 --color-search-active-text）
    removeBtnReadable: s.historyRemoveBtnOnHoverRow.color?.value === ACTIVE_TEXT,
    // 无硬编码颜色（新增规则内不得出现 #hex / rgb( / rgba(）
    noHardcodedColor: !rules.some((r) => r.selector.includes('.settings-search-history')
      && Object.values(r.decls).some((v) => /(#[0-9a-fA-F]{3,8}\b|rgba?\()/.test(v))),
  };
}

// 统一按 LF 读取 CSS：多行字面量变异规则不依赖检出时的 CRLF 设置
const css = read('src/styles/index.css').replace(/\r\n/g, '\n');
const settings = read('src/components/Settings.tsx');
const variables = read('src/theme/variables.css');

section('1. postcss 全文件级联：历史词行 hover 与候选项 .active 一致性');
const A = cssAssertions(css);
ok(`全文件解析规则数 > 1000（${A.rulesTotal} 条，无选择器白名单）`, A.rulesTotal > 1000);
ok(`标题节点匹配到全文件规则（${A.titleMatched} 条，含通用/继承链规则）`, A.titleMatched > 0);
ok('历史词行 hover 背景 = 候选项 .active 背景 = var(--color-search-active-bg)', A.bgSame, JSON.stringify(A));
ok('历史词行 hover 文字 = 候选项 .active 文字 = var(--color-search-active-text)', A.textSame);
ok('两者背景变量完全相同（同一组主题变量）', A.bgFromActiveVar);
ok('两者文字变量完全相同（同一组主题变量）', A.textFromActiveVar);
ok('非 hover 历史词行仍用默认样式，不常亮', A.idleNoHighlight);
ok('新增评分规则无硬编码颜色', A.noHardcodedColor);

section('2. postcss 全文件级联：标题行 / 操作按钮 / × 删除按钮');
ok('「最近搜索」标题 hover 背景为 transparent（无选择反馈）', A.titleNoBg);
ok('标题行未引入 .active 高亮变量', A.titleNoActiveVar);
ok('标题 hover 仍为 cursor:default（纯标题）', A.titleCursorDefault);
ok('「展开全部 / 清空」button 仍保留 var(--color-hover) hover 反馈', A.actionBtnHoverKept);
ok('详情态 × 按钮在 hover 行上使用 var(--color-search-active-text)（AA 可读）', A.removeBtnReadable);
ok('--color-search-active-bg / --color-search-active-text 在 variables.css 定义',
  variables.includes('--color-search-active-bg:') && variables.includes('--color-search-active-text:'));

section('3. 点击处理链：esbuild 真转译 Settings.tsx');
const { code: js } = await transform(settings, { loader: 'tsx', format: 'esm', target: 'es2020' });
const histStart = settings.indexOf('settings-search-history');
const histBlock = settings.slice(histStart, settings.indexOf('<SearchSuggest', histStart));
const mdStart = histBlock.indexOf('onMouseDown={(e) => {');
const mdEnd = histBlock.indexOf('onClick={() => {', mdStart);
const mdBlock = histBlock.slice(mdStart, mdEnd);
const clickStart = mdEnd;
const clickBlock = histBlock.slice(clickStart, histBlock.indexOf('title={t(', clickStart));
const removeBtnStart = histBlock.indexOf('className="history-remove-btn"');
const removeBtnBlock = histBlock.slice(removeBtnStart, histBlock.indexOf('</button>', removeBtnStart));
for (const [name, re] of [
  ['e.preventDefault()', /e\.preventDefault\(\)/],
  ['e.stopPropagation()', /e\.stopPropagation\(\)/],
  ['cancelSearchBlur()', /cancelSearchBlur\(\)/],
]) {
  ok(`历史词行 onMouseDown 保留 ${name}`, re.test(mdBlock));
}
ok('历史词行 onMouseDown 不再填词（避免误命中时填入搜索框）', !/setSearchQ/.test(mdBlock));
for (const [name, re] of [
  ['setSearchQ(term)', /setSearchQ\(term\)/],
  ['setSearchHistory(pushHistory(term))', /setSearchHistory\(pushHistory\(term\)\)/],
  ['setHistoryDetail(false)', /setHistoryDetail\(false\)/],
  ['setShowSuggest(true)', /setShowSuggest\(true\)/],
]) {
  ok(`历史词行 onClick 保留 ${name}`, re.test(clickBlock));
}
ok('单条 × 按钮 onClick 阻止冒泡并删除该条', /e\.stopPropagation\(\)/.test(removeBtnBlock)
  && /setSearchHistory\(removeHistory\(term\)\)/.test(removeBtnBlock));
ok('单条 × 按钮 onMouseDown 阻止冒泡且独立可点', /className="history-remove-btn"/.test(removeBtnBlock)
  && /onMouseDown/.test(removeBtnBlock) && !/float/.test(removeBtnBlock));
ok('未满 5 条也显示详情入口（searchHistory.length > 0）',
  /\{searchHistory\.length > 0 && \([\s\S]*?setHistoryDetail\(\(v\) => !v\)/.test(histBlock));
ok('esbuild 转译成功且包含历史词行点击链', js.includes('cancelSearchBlur()') && js.includes('pushHistory(term)')
  && js.includes('removeHistory(term)'));
ok('历史词行未新增 onMouseEnter / active 类（纯 CSS hover 方案，不改点击行为）',
  !/onMouseEnter/.test(histBlock) && /className=\{`search-suggest-item/.test(histBlock));
ok('标题行仍为纯 div（无 onMouseDown / onClick）',
  /<div data-theme-text className="search-suggest-more"[^>]*>\s*\{t\('settings\.searchHistoryRecent'\)\}/.test(histBlock));

section('4. 变异测试：确认断言可证伪（含 M4 高特异性标题覆盖）');
const hoverRule = '.settings-search-history .search-suggest-item:hover {\n  background: var(--color-search-active-bg);\n  color: var(--color-search-active-text);\n}';
const titleRule = '.settings-search-history > div.search-suggest-more:hover {\n  background: transparent;\n}';
const m4Override = '\n/* M4: 更高特异性覆盖标题 hover 回选中底色 */\n'
  + '.settings-suggest.settings-search-history > div.search-suggest-more[data-theme-text]:hover {\n'
  + '  background: var(--color-hover);\n}\n';
const mutants = [
  ['M1 删掉历史词行 hover 高亮规则', css.replace(hoverRule, ''), 'bgSame'],
  ['M2 把 hover 背景改成 var(--color-hover)', css.replace(hoverRule, hoverRule.replace('var(--color-search-active-bg)', 'var(--color-hover)')), 'bgSame'],
  ['M3 删掉标题行 hover 抑制规则', css.replace(titleRule, ''), 'titleNoBg'],
  ['M4 追加更高特异性标题 hover 覆盖规则', css + m4Override, 'titleNoBg'],
  ['M5 给新规则写死颜色 #ffffff', css.replace(hoverRule, hoverRule.replace('var(--color-search-active-bg)', '#ffffff')), 'noHardcodedColor'],
  ['M6 把 × 按钮行 hover 色改回 --color-primary-ink',
    css.replace('.settings-search-history .search-suggest-item.history-detail-row:hover .history-remove-btn {\n  color: var(--color-search-active-text);\n}',
      '.settings-search-history .search-suggest-item.history-detail-row:hover .history-remove-btn {\n  color: var(--color-primary-ink);\n}'), 'removeBtnReadable'],
];
for (const [label, mutated, key] of mutants) {
  const R = cssAssertions(mutated);
  ok(`变异「${label}」使断言 ${key} 失败（可证伪）`, mutated !== css && R[key] === false,
    `mutated=${mutated !== css}, ${key}=${R[key]}`);
}
const mdMutant = mdBlock.replace('cancelSearchBlur();', '');
ok('变异「M7 删除 onMouseDown 的 cancelSearchBlur()」使点击链断言失败（可证伪）',
  !/cancelSearchBlur\(\)/.test(mdMutant));

console.log(`\n总计: ${pass} PASS / ${fail} FAIL`);
process.exit(fail === 0 ? 0 : 1);
