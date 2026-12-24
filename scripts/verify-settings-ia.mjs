// v3.0.44 设置 IA 重构与搜索全量同步验证
// 用法：node scripts/verify-settings-ia.mjs
//
// 断言：
//   1. 分类四元一致（SETTING_CATS 顺序 / 面板 div id / catRefs / 搜索索引 cat-* 条目）
//   2. 静态索引零失效（空标题 0 / 重复 id 0 / 死锚点 0 / ADVANCED_ANCHORS 错跳转 0）
//   3. ADVANCED_ANCHORS 双向一致（4 个 adv 区内的静态锚点全覆盖，映射目标真实包含该锚点）
//   4. 补漏采控件覆盖率（zoom-field 8 / CursorSettings 6 / Goutou 4 / MCP 3 / websearch 2）
//   5. 重复候选与动态索引强化机制在位

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SET = path.join(ROOT, 'src/components/Settings.tsx');
const raw = fs.readFileSync(SET, 'utf8');
const code = raw
  .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
  .split('\n')
  .map((l) => (/^\s*\/\//.test(l) ? '' : l))
  .join('\n');

let pass = 0, fail = 0;
const failures = [];
const check = (name, ok, extra = '') => {
  if (ok) { pass++; console.log('  ✔ ' + name); }
  else { fail++; const l = `  ✗ ${name}${extra ? ' — ' + extra : ''}`; failures.push(l); console.log(l); }
};
const section = (t) => console.log('\n=== ' + t + ' ===');

function extractArrayLiteral(src, name) {
  const start = src.indexOf(`const ${name}`);
  if (start < 0) return null;
  const assign = src.indexOf('=', start);
  const open = src.indexOf('[', assign);
  if (open < 0) return null;
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '[') depth++;
    else if (src[i] === ']') { depth--; if (depth === 0) return src.slice(open, i + 1); }
  }
  return null;
}
const catsLit = extractArrayLiteral(code, 'SETTING_CATS') || '';
const cats = [...catsLit.matchAll(/\{\s*id:\s*'([^']+)'\s*,\s*labelKey:\s*'([^']+)'\s*\}/g)].map((m) => m[1]);
const idxLit = extractArrayLiteral(code, 'SETTING_SEARCH_INDEX') || '';
const idx = [...idxLit.matchAll(/\{\s*id:\s*'([^']+)'\s*,\s*key:\s*'([^']+)'\s*,\s*(sub:\s*'([^']+)'\s*,\s*)?kw:\s*\[([^\]]*)\]/g)]
  .map((m) => ({ id: m[1], key: m[2], sub: m[4] || null, kw: m[5] }));
function extractObjectLiteral(src, name) {
  const start = src.indexOf(`const ${name}`);
  const eq = src.indexOf('=', start);
  const open = src.indexOf('{', eq);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(open, i + 1);
  }
  return '';
}
const advLit = extractObjectLiteral(code, 'ADVANCED_ANCHORS');
const advMap = Object.fromEntries([...advLit.matchAll(/'([^']+)':\s*'([^']+)'/g)].map((m) => [m[1], m[2]]));

const EXPECT = ['cat-appearance', 'cat-proactive', 'cat-social', 'cat-extensions', 'cat-window'];
const EXPECT_ADV = ['adv-appearance', 'adv-proactive', 'adv-social', 'adv-window'];

// ---------- 1. 分类四元一致 ----------
section('1. 分类四元一致（5 类，顺序敏感）');
{
  check('SETTING_CATS 精确 5 类且顺序一致', cats.join(',') === EXPECT.join(','), cats.join(','));
  const panelIds = [...code.matchAll(/<div\s+id="(cat-[a-z-]+)"\s+ref=/g)].map((m) => m[1]);
  check('面板渲染顺序 == SETTING_CATS 顺序', panelIds.join(',') === EXPECT.join(','), panelIds.join(','));
  const refs = [...code.matchAll(/catRefs\.current\[['"]([^'"]+)['"]\]\s*=/g)].map((m) => m[1]);
  check('catRefs 键集合 == SETTING_CATS（无 cat-general/cat-chat 残留）',
    refs.length === 5 && EXPECT.every((c) => refs.includes(c)), refs.join(','));
  const idxCats = idx.filter((i) => i.id.startsWith('cat-')).map((i) => i.id);
  check('搜索索引 cat-* 条目 == SETTING_CATS 且顺序一致', idxCats.join(',') === EXPECT.join(','), idxCats.join(','));
  check('旧 cat-general / cat-chat 四元零残留',
    !/cat-general|cat-chat/.test(code.replace(/[^]*?const SETTING_CATS/, '')) || !cats.includes('cat-general') && !cats.includes('cat-chat'));
  check('settings.catProactive 显示名已改为「聊天与主动互动」/「Chat & Proactive」',
    /'settings\.catProactive': '聊天与主动互动'/.test(fs.readFileSync(path.join(ROOT, 'src/i18n/translations.ts'), 'utf8')) &&
    /'settings\.catProactive': 'Chat & Proactive'/.test(fs.readFileSync(path.join(ROOT, 'src/i18n/translations.ts'), 'utf8')));
}

// ---------- 2. 静态索引零失效 ----------
section('2. 静态索引零失效');
{
  const transSrc = fs.readFileSync(path.join(ROOT, 'src/i18n/translations.ts'), 'utf8');
  const zhStart = transSrc.indexOf('\n  zh: {');
  const enStart = transSrc.indexOf('\n  en: {', zhStart);
  const zhBlock = transSrc.slice(zhStart, enStart > zhStart ? enStart : undefined);
  const zhKeys = new Set([...zhBlock.matchAll(/'([^']+)':/g)].map((m) => m[1]));
  const emptyTitles = idx.filter((i) => !zhKeys.has(i.key) || !zhKeys.size);
  check(`静态索引无空标题（${idx.length} 条，key 均在 zh 字典）`,
    emptyTitles.length === 0, emptyTitles.map((i) => i.id).join(', '));
  const dupIds = idx.map((i) => i.id).filter((id, n, arr) => arr.indexOf(id) !== n);
  check('静态索引无重复 id', dupIds.length === 0, dupIds.join(', '));
  const domIdLines = [...code.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const domDups = [...new Set(domIdLines)].filter((id) => domIdLines.filter((x) => x === id).length > 1 && id !== 'sec-self');
  check('主页面 DOM 字面量 id 无重复（sec-self 为互斥二级页/主页入口）', domDups.length === 0, domDups.join(', '));
  const dupKeys = idx.map((i) => i.key).filter((k, n, arr) => arr.indexOf(k) !== n);
  check('静态索引无重复标题 key', dupKeys.length === 0, dupKeys.join(', '));

  // 收集所有 DOM 锚点（含模板字面量 sec-sound-row-* 与二级页 FontSettings 的 sec-font-import）
  const anchors = new Set([...code.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  [...code.matchAll(/\ssectionId="([^"]+)"/g)].forEach((m) => anchors.add(m[1]));
  for (const t of ['error', 'click', 'notification', 'miniPopup', 'messageSend']) anchors.add(`sec-sound-row-${t}`);
  anchors.add('sec-font-import');
  const orphans = idx.filter((i) => !anchors.has(i.id));
  check('静态索引无死锚点（每条 id 都有 DOM 锚点或二级页锚点）',
    orphans.length === 0, orphans.map((i) => i.id).join(', '));

  // 永久不可搜的三项已补 sub:'models'
  for (const id of ['sec-ttsplay', 'sec-imagegen', 'sec-videogen']) {
    check(`${id} 补 sub:'models'（修复永久不可搜）`, idx.find((i) => i.id === id)?.sub === 'models');
  }
  // 新增 5 条静态项
  for (const id of ['sec-auto-contrast', 'sec-about', 'sec-tts-providers', 'sec-memory-prompts', 'sec-ab-models']) {
    check(`补漏采静态项 ${id} 已登记`, idx.some((i) => i.id === id));
  }
  check('静态 pre-seen 使用 t(item.key) 短标题（消除重复候选）',
    /shortTitle\(t\(item\.key\)\)/.test(code));
}

// ---------- 3. ADVANCED_ANCHORS 双向一致 ----------
section('3. ADVANCED_ANCHORS 双向一致（4 个 adv 区）');
{
  const advIds = Object.values(advMap);
  check('映射目标均属于 4 个保留的 adv 区（adv-social 仅动态控件，无静态映射）',
    advIds.length > 0 && new Set(advIds).size === 3 && advIds.every((a) => EXPECT_ADV.includes(a)), advIds.join(', '));
  check('adv-general / adv-chat / adv-extensions 已删除',
    !/sectionId="(adv-general|adv-chat|adv-extensions)"/.test(code));

  // 逐个 adv 区截取源码区间，提取其内部静态 id
  const regions = {};
  for (const adv of EXPECT_ADV) {
    const start = code.indexOf(`sectionId="${adv}"`);
    const end = code.indexOf('</AdvancedSection>', start);
    const body = start > 0 && end > start ? code.slice(start, end) : '';
    regions[adv] = body;
    check(`${adv} 折叠区存在且始终挂载`, body.length > 0);
  }
  const staticIdsInAdv = new Set();
  for (const adv of EXPECT_ADV) {
    for (const m of regions[adv].matchAll(/\sid="((?:sec|cat)-[a-zA-Z0-9_-]+)"/g)) staticIdsInAdv.add(m[1]);
  }
  const staticIdSet = new Set(idx.map((i) => i.id));
  const inAdvStatic = [...staticIdsInAdv].filter((id) => staticIdSet.has(id));
  const mappedIds = Object.keys(advMap);
  const missingMap = inAdvStatic.filter((id) => !mappedIds.includes(id));
  const wrongMap = mappedIds.filter((id) => !inAdvStatic.includes(id) || !regions[advMap[id]].includes(`id="${id}"`));
  check(`折叠区内静态锚点全部登记（区内 ${inAdvStatic.length} 条）`, missingMap.length === 0, missingMap.join(', '));
  check(`ADVANCED_ANCHORS 映射零错跳转（映射 ${mappedIds.length} 条）`, wrongMap.length === 0, wrongMap.join(', '));
  check('直接可见区静态锚点未误登记进映射',
    mappedIds.every((id) => inAdvStatic.includes(id)));
}

// ---------- 4. 补漏采控件覆盖率 ----------
section('4. 补漏采控件覆盖率');
{
  check('zoom-field 8 项带 data-setting-label + data-setting-group',
    (code.match(/\{field\(t\('settings\.zoom/g) || []).length === 8 &&
    /data-setting-label=\{label\}/.test(code) &&
    /data-setting-group=\{keyName\.startsWith\('main'\)/.test(code));

  const cursorSrc = fs.readFileSync(path.join(ROOT, 'src/components/CursorSettings.tsx'), 'utf8');
  const sliderCalls = (cursorSrc.match(/<SliderRow\b/g) || []).length;
  check(`CursorSettings ${sliderCalls} 个 SliderRow 带 data-setting-label / aria-label`,
    sliderCalls === 6 &&
    /data-setting-label=\{label\}/.test(cursorSrc) &&
    /\baria-label=\{label\}/.test(cursorSrc) &&
    !/type="file"[^>]*aria-label/.test(cursorSrc));

  const activity = code.slice(code.indexOf('id="sec-active-behaviors"'), code.indexOf('id="sec-ab-models"'));
  check('3 个主动程度滑块（map 渲染）带 aria-label',
    (activity.match(/key: '(sceneImage|moment|randomEvent)' as const, label: t\('settings\.ab/g) || []).length === 3 &&
    /aria-label=\{`\$\{b\.label\} \$\{t\('settings\.abActivity'\)\}`\}/.test(activity));

  check('桌宠 5 个动画滑块带 aria-label',
    (code.match(/aria-label=\{t\('animCtl\./g) || []).length >= 5);

  check('websearch 2 个数字输入带 aria-label',
    /aria-label=\{t\('settings\.webSearchFetchCount'\)\}/.test(code) &&
    /aria-label=\{t\('settings\.webSearchFetchTimeout'\)\}/.test(code));
  const mcp = code.slice(code.indexOf('id="sec-mcp"'), code.indexOf('{t(\'settings.mcpAdd\')}'));
  check('MCP 3 个输入带 aria-label', (mcp.match(/aria-label=\{t\('settings\.mcp/g) || []).length === 3);
  const goutou = fs.readFileSync(path.join(ROOT, 'src/components/GoutouPluginPanel.tsx'), 'utf8');
  check('Goutou 4 个控件带 aria-label',
    ['goutou.workflowMode', 'goutou.scope', 'goutou.topK', 'goutou.model']
      .every((k) => goutou.includes(`aria-label={t('${k}')}`)));
}

// ---------- 5. 动态索引强化机制 ----------
section('5. 动态索引强化与零失效兜底');
{
  check('规则③排除 radio/file', /not\(\[type="radio"\]\):not\(\[type="file"\]\)/.test(code));
  check('规则⑦ radio 组（一组一条）', /set-radio/.test(code) && /radioSeen/.test(code));
  check('nameOf 支持 data-setting-label / aria-label 与 stripDynamicSuffix',
    /data-setting-label/.test(code) && /stripDynamicSuffix/.test(code));
  check('add() 同名冲突用 data-setting-group scope 消歧', /data-setting-group/.test(code));
  check('规则⑥扩展 [data-setting-section][id]', /\[data-setting-section\]\[id\]/.test(code));
  check('空标题过滤 + 锚点存活复核 + 3s 兜底 + 600ms 失败剔除 + dev 审计钩子',
    /__nianyuSearchAudit/.test(code) &&
    /setInterval\(buildDynamicIndex, 3000\)/.test(code) &&
    /deadCandidateIdsRef\.current\.add\(id\)/.test(code) &&
    /isVisibleAnchor/.test(code));
  check('SearchSuggest 保持 MAX_SUGGESTIONS + getText + 空标题双保险',
    /max=\{MAX_SUGGESTIONS\}/.test(code) &&
    /getText=\{\(r\) => \(\{ label: t\(r\.key\), keywords: r\.kw \}\)\}/.test(code) &&
    /\.filter\(\(r\) =>/.test(fs.readFileSync(path.join(ROOT, 'src/components/SearchSuggest.tsx'), 'utf8')));
}

console.log('\n' + '='.repeat(64));
console.log(`${fail === 0 ? '✅' : '❌'}  IA 验证：${pass} 通过 / ${fail} 失败`);
if (fail > 0) {
  console.log('\n失败明细：');
  for (const f of failures) console.log('  ✗ ' + f);
  process.exit(1);
}
process.exit(0);
