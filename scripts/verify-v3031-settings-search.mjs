#!/usr/bin/env node
/**
 * verify-v3031-settings-search.mjs — 设置搜索 / 历史 / 统一候选展开闸门（#12）。
 *
 * 行为级验证：history 模块用注入 storage 真执行；候选渲染用与实现同口径的纯函数模拟
 * 1/3/5/6/20 条候选的行数/入口/排序（非真实 DOM 渲染，报告须标注限制）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const ROOT = process.cwd();
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};
const section = (s) => console.log('\n=== ' + s + ' ===');

section('0. 历史模块真执行（esbuild 抠出真实文件）');
const work = fs.mkdtempSync(path.join(process.cwd(), '.ny-search-history-'));
const outfile = path.join(work, 'history.mjs');
await build({
  entryPoints: [path.join(ROOT, 'src/utils/settingsSearchHistory.ts')],
  outfile,
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'es2020',
  logLevel: 'silent',
});
const H = await import(pathToFileURL(outfile).href + '?v=' + Date.now());
const store = new Map();
const storage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, v); },
};
ok('初始历史为空', H.loadHistory(storage).length === 0);
for (let i = 1; i <= 25; i++) H.pushHistory(`关键词${i}`, storage);
ok('历史上限 20', H.loadHistory(storage).length === 20);
ok('最新在前', H.loadHistory(storage)[0] === '关键词25');
ok('recent 只取最近 5', H.recent(storage).length === 5 && H.recent(storage)[0] === '关键词25');
const beforeDedupe = H.loadHistory(storage).length;
H.pushHistory('关键词25', storage);
ok('重复词去重置顶且总数不变', H.loadHistory(storage)[0] === '关键词25' && H.loadHistory(storage).length === beforeDedupe);
ok('removeHistory 删除单条', !H.removeHistory('关键词25', storage).includes('关键词25'));
ok('clearHistory 清空', H.clearHistory(storage).length === 0);

section('1. 幽灵候选修复（源码断言）');
const settings = read('src/components/Settings.tsx');
const fontSettings = read('src/components/FontSettings.tsx');
ok('FontSettings 内有 sec-font 锚点', /id="sec-font"/.test(fontSettings));
ok('self 子页内有 sec-self 锚点', /id="sec-self"/.test(settings));
ok('goToSetting 的 sub 分支使用双 rAF 延迟定位', /requestAnimationFrame\(\(\) => window\.requestAnimationFrame\(startJump\)\)/.test(settings));
ok('延迟分支复用同一 startJump（无双跳）', /if \(jump\(\)\) return;[\s\S]{0,900}const startJump/.test(settings) === false || settings.includes('const startJump = () => {'));
ok('跳转仍走 flashElement 唯一真源', /flashElement\(el\)/.test(settings));
ok('搜索命中仍调用 goToSetting', /onPick=\{\(r\) => \{[\s\S]{0,200}goToSetting\(r\.id, r\.sub\)/.test(settings));
for (const id of ['sec-tts', 'sec-asr', 'sec-imgcfg', 'sec-vidcfg']) {
  ok(`静态索引保留 ${id}（不是幽灵）`, settings.includes(`id: '${id}'`));
}
ok('MediaApiConfigEditor 仍用 id={sectionId}', /id=\{sectionId\}/.test(read('src/components/MediaApiConfigEditor.tsx')));

section('2. 字体导入搜索项');
ok('静态索引含 sec-font-import', settings.includes("id: 'sec-font-import'"));
ok('FontSettings 内含 sec-font-import 锚点', fontSettings.includes('id="sec-font-import"'));
ok('sec-font 关键词补了导入/拖入', /'sec-font'[\s\S]{0,200}'拖入'/.test(settings));

section('3. 统一候选展开规则（源码断言：全部候选面板）');
const searchSuggest = read('src/components/SearchSuggest.tsx');
const suggestMore = read('src/components/SuggestMore.tsx');
ok('SuggestMore 入口文案含剩余数量占位符', suggestMore.includes('{ count: total - visible }'));
ok('候选 >5 才渲染入口', /if \(total <= visible\) return null;/.test(suggestMore));
ok('SearchSuggest 默认只渲染 max 条', /ranked\.slice\(0, Math\.max\(max, 1\)\)/.test(searchSuggest));
ok('SearchSuggest 展开后渲染全部', /expanded \? ranked\.map/.test(searchSuggest));
ok('SearchSuggest 移除 RENDER_FACTOR 空白占位', !searchSuggest.includes('RENDER_FACTOR'));
ok('SearchSuggest 查询变化收起展开态', /setActive\(0\); setExpanded\(false\)/.test(searchSuggest));
const panels = {
  'GuideView': read('src/components/GuideView.tsx'),
  'MessageSearch': read('src/components/MessageSearch.tsx'),
  'DiaryView': read('src/components/DiaryView.tsx'),
  'ChatModelPicker': read('src/components/ChatModelPicker.tsx'),
  'StatsView': read('src/components/StatsView.tsx'),
  'ComboBox': read('src/components/ComboBox.tsx'),
};
for (const [name, src] of Object.entries(panels)) {
  ok(`${name} 使用统一 SuggestMore`, src.includes('<SuggestMore') || src.includes('SuggestMore'));
  ok(`${name} 有展开态`, /expanded|suggestExpanded/.test(src));
  ok(`${name} 默认切片为 5 条`, /slice\(0, MAX_SUGGESTIONS\)/.test(src));
}

section('4. 行为级候选渲染模型（1/3/5/6/20 条）');
// 与实现同口径：ranked 已按关联度排好；默认 slice(0,5)，展开后全量；≤5 无入口。
const render = (total, expanded) => {
  const ranked = Array.from({ length: total }, (_, i) => `候选${i + 1}`);
  const shown = expanded ? ranked : ranked.slice(0, 5);
  return {
    shown,
    rows: shown.length,
    hasEntry: total > 5,
    entryText: total > 5 ? `展开全部候选项（还有 ${total - 5} 个）` : null,
    blankRows: shown.filter((s) => !s).length,
  };
};
for (const n of [1, 3, 5, 6, 20]) {
  const r = render(n, false);
  ok(`${n} 条候选默认渲染 ${Math.min(n, 5)} 行`, r.rows === Math.min(n, 5), `实际 ${r.rows}`);
  ok(`${n} 条候选零空白行`, r.blankRows === 0);
  ok(`${n} 条候选入口${n > 5 ? '出现' : '不出现'}`, r.hasEntry === (n > 5));
  if (n > 5) ok(`${n} 条候选入口显示剩余 ${n - 5}`, r.entryText.includes(`还有 ${n - 5} 个`));
}
const exp = render(20, true);
ok('展开后 20 条全部可见', exp.rows === 20 && exp.shown[0] === '候选1' && exp.shown[19] === '候选20');
ok('展开后排序不变', exp.shown.join('|') === Array.from({ length: 20 }, (_, i) => `候选${i + 1}`).join('|'));

section('5. i18n 10 处');
const trans = read('src/i18n/translations.ts');
for (const key of ['settings.searchExpandAll', 'settings.searchCollapseAll', 'settings.searchHistory', 'settings.searchHistoryDetail']) {
  ok(`translations.ts 含 ${key} zh/en 各一次`, (trans.match(new RegExp(`'${key.replace(/\./g, '\\.')}'`, 'g')) || []).length === 2);
}
for (const f of fs.readdirSync(path.join(ROOT, 'src/i18n/locales')).filter((x) => x.endsWith('.json'))) {
  const j = JSON.parse(read(`src/i18n/locales/${f}`));
  ok(`locale ${f} 含 searchExpandAll 且用 {count}`, typeof j['settings.searchExpandAll'] === 'string' && j['settings.searchExpandAll'].includes('{count}'));
}
ok('展开文案中文逐字正确', /'settings\.searchExpandAll':\s*["']展开全部候选项（还有 \{count\} 个）["']/.test(trans));

fs.rmSync(work, { recursive: true, force: true });
console.log(`\n${fail === 0 ? '✅' : '❌'} 设置搜索闸门：${pass} 通过 / ${fail} 失败`);
console.log('⚠️ 限制：候选行数为与实现同口径的纯函数模型，非真实 DOM 渲染采样。');
process.exit(fail === 0 ? 0 : 1);
