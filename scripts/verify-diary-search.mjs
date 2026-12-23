#!/usr/bin/env node
/**
 * verify-diary-search.mjs
 * ---------------------------------------------------------------------------
 * 日记搜索升级（v3.0.30）行为级闸门。
 *
 * 不是源码正则：用 typescript.transpileModule + new Function 真跑
 *   src/utils/diarySearch.ts / diaryTags.ts / diarySearchHistory.ts / fuzzySearch.ts，
 * 对解析、索引预筛、过滤链、定点评分、片段高亮、分页、历史、标签做 A–H 八组断言。
 *
 * BREAK 自证（架构 §9.2 的变异）：
 *   NY_QA_DIARY_SEARCH_BREAK=weight     标签权重 1500→1000
 *   NY_QA_DIARY_SEARCH_BREAK=taglogic   标签 OR→AND
 *   NY_QA_DIARY_SEARCH_BREAK=page       PAGE_SIZE 20→10
 *   NY_QA_DIARY_SEARCH_BREAK=normalize  normalizeText 替换为恒等函数
 *   NY_QA_DIARY_SEARCH_BREAK=highlight  highlightParts 替换为「原样不高亮」
 *   NY_QA_DIARY_SEARCH_BREAK=postings   字符倒排只写首个字符（破坏超集性质）
 * BREAK 模式下只要出现红项即视为自证成功（退出码 0）；默认模式必须全绿。
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const BREAK = process.env.NY_QA_DIARY_SEARCH_BREAK || '';

let pass = 0;
let fail = 0;
const failures = [];
function ok(cond, msg, extra = '') {
  if (cond) {
    pass += 1;
    console.log('  PASS  ' + msg);
  } else {
    fail += 1;
    const text = msg + (extra ? '  <<< ' + extra : '');
    failures.push(text);
    console.log('  FAIL  ' + text);
  }
}
function eq(actual, expected, msg) {
  ok(JSON.stringify(actual) === JSON.stringify(expected), msg,
    `got=${JSON.stringify(actual)} expect=${JSON.stringify(expected)}`);
}
function section(title) { console.log('\n=== ' + title + ' ==='); }

/** 转译并执行 TS 源码；stubs 按 require id 注入，实现行为级真跑。 */
function loadTs(relPath, stubs = {}, sourceOverride = null) {
  const ts = require('typescript');
  const source = sourceOverride === null ? read(relPath) : sourceOverride;
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    fileName: relPath,
  }).outputText;
  const mod = { exports: {} };
  const req = (id) => (Object.prototype.hasOwnProperty.call(stubs, id) ? stubs[id] : require(id));
  // eslint-disable-next-line no-new-func
  new Function('exports', 'require', 'module', '__filename', '__dirname', js)(
    mod.exports, req, mod, relPath, root
  );
  return mod.exports;
}

// ===== 变异注入：只改被真跑的源码 / stub，不改仓库文件 =====
const realFuzzy = loadTs('src/utils/fuzzySearch.ts');
let fuzzyApi = realFuzzy;
if (BREAK === 'normalize') {
  fuzzyApi = { ...realFuzzy, normalizeText: (s) => String(s ?? '') };
} else if (BREAK === 'highlight') {
  fuzzyApi = {
    ...realFuzzy,
    highlightParts: (text) => [{ text: String(text || ''), hit: false }],
  };
}

const tagsApi = loadTs('src/utils/diaryTags.ts', { './fuzzySearch': fuzzyApi });
const historyApi = loadTs('src/utils/diarySearchHistory.ts');

let searchSource = read('src/utils/diarySearch.ts');
if (BREAK === 'weight') {
  searchSource = searchSource.replace(
    'export const WEIGHT: Record<HitField, number> = { title: 1300, content: 1000, tags: 1500 };',
    'export const WEIGHT: Record<HitField, number> = { title: 1300, content: 1000, tags: 1000 };'
  );
} else if (BREAK === 'taglogic') {
  searchSource = searchSource.replace('!wantedTags.some((wanted)', '!wantedTags.every((wanted)');
} else if (BREAK === 'page') {
  searchSource = searchSource.replace('export const PAGE_SIZE = 20;', 'export const PAGE_SIZE = 10;');
} else if (BREAK === 'postings') {
  searchSource = searchSource.replace(
    'const charsForPosting = chars;',
    'const charsForPosting = [...chars].slice(0, 1);'
  );
}
const searchApi = loadTs('src/utils/diarySearch.ts', {
  './fuzzySearch': fuzzyApi,
  './diaryTags': tagsApi,
}, searchSource);

const {
  parseInlineQuery, resolveQuery, hasEffectiveCondition, buildSearchIndex,
  searchDiaries, extractSnippet, highlightField, fieldHitScore, daysBetween,
  SEARCH_DEBOUNCE_MS, PAGE_SIZE, SNIPPET_RADIUS, SNIPPET_MAX_LEN,
  COUNT_BONUS_PER_HIT, COUNT_BONUS_CAP_HITS, OR_MATCH_BONUS,
  WEIGHT, PHRASE_BONUS, RECENCY,
} = searchApi;
const { normalizeTags, TAGS_ENABLED, TAG_MAX_COUNT, TAG_MAX_LEN } = tagsApi;
const {
  HISTORY_KEY, HISTORY_MAX, loadHistory, pushHistory, removeHistory, clearHistory,
} = historyApi;

const TODAY = '2026-12-21';
const makeEntry = (id, date, title, content, tags = [], created_at = '2026-12-01T00:00:00.000Z') => ({
  id,
  selfRoleId: 'self',
  date,
  title,
  content,
  allowAi: false,
  visibleRoleIds: [],
  aiComments: [],
  created_at,
  updated_at: created_at,
  tags,
});
const ENTRIES = [
  makeEntry('a', '2026-12-20', '周末爬山', '今天去海边看日落，天气很好。', ['旅行', '户外']),
  makeEntry('b', '2026-12-18', '工作记录', '加班到很晚，项目上线。', ['工作']),
  makeEntry('c', '2026-12-10', '海边日记', '日落沙滩很美，周末也想去。', ['海边', '旅行']),
  makeEntry('d', '2026-12-15', '重复测试', '今天测试，又测试，再测试，测试，测试。'),
  makeEntry('e', '2026-12-14', '一次测试', '今天测试一次。'),
  makeEntry('f', '2026-12-20', '相同', '相同内容'),
  makeEntry('g', '2025-01-01', '相同', '相同内容'),
];
const INDEX = buildSearchIndex(ENTRIES);
const baseQuery = (patch = {}) => resolveQuery({
  inlineText: '', excludeText: '', scope: 'all', logic: 'AND', sort: 'relevance',
  tags: [], dateFrom: '', dateTo: '', ...patch,
});
const run = (q, opts = {}) => searchDiaries(INDEX, q, { today: TODAY, ...opts });
const ids = (page) => page.items.map((r) => r.entry.id);
const firstOrEmpty = (page) => page.items[0] || {
  entry: { id: '' }, score: -1, matchedFields: [], snippets: [], matchedTerms: [],
  primary: { field: '', parts: [], raw: '', offset: -1 },
};

// ===========================================================================
section('A. 内联查询解析');
// ===========================================================================
{
  const p1 = parseInlineQuery('周末 爬山 -加班');
  eq(p1.keywords, ['周末', '爬山'], 'A1 空格分词');
  eq(p1.phrases, [], 'A2 无短语');
  eq(p1.exclude, ['加班'], 'A3 -排除词');
  ok(p1.malformed === false, 'A4 正常解析 malformed=false');

  const p2 = parseInlineQuery('海边 "日落 沙滩"');
  eq(p2.keywords, ['海边'], 'A5 引号外普通词');
  eq(p2.phrases, ['日落 沙滩'], 'A6 ASCII 双引号短语整体保留空格');
  eq(p2.exclude, [], 'A7 短语不被误判为排除');

  const p3 = parseInlineQuery('“未闭合');
  eq(p3.keywords, [], 'A8 未闭合引号不产出关键词');
  eq(p3.phrases, [], 'A9 未闭合引号不产出半截短语');
  ok(p3.malformed === true, 'A10 未闭合引号置 malformed');

  const p4 = parseInlineQuery('日记 - -加班');
  eq(p4.keywords, ['日记'], 'A11 纯 - 被丢弃');
  eq(p4.exclude, ['加班'], 'A12 有效排除词保留');
  ok(p4.malformed === false, 'A13 纯 - 不置 malformed');

  const p5 = parseInlineQuery('ＡＢＣ 旅行 旅行');
  eq(p5.keywords, ['abc', '旅行'], 'A14 全角转半角 + 去重保序');

  const p6 = parseInlineQuery('   ');
  eq(p6, { keywords: [], phrases: [], exclude: [], malformed: false }, 'A15 纯空白空解析');

  const p7 = parseInlineQuery('"精确" “中文引号”');
  eq(p7.phrases, ['精确', '中文引号'], 'A16 中英文引号均支持');

  const p8 = parseInlineQuery('- 加班');
  eq(p8.keywords, ['加班'], 'A17 单独 - 丢弃，空格后普通词仍是关键词');
  eq(p8.exclude, [], 'A18 空格后普通词不被误判为排除');

  const p9 = parseInlineQuery('"$"');
  eq(p9.phrases, ['$'], 'A19 特殊字符短语不抛错');

  const p10 = parseInlineQuery('a  A  a');
  eq(p10.keywords, ['a'], 'A20 大小写不敏感去重');

  const p11 = parseInlineQuery('"未闭合 后面还有词');
  eq(p11.keywords, [], 'A21 未闭合后内容整段丢弃');
  ok(p11.malformed === true, 'A22 长未闭合也置 malformed');

  const p12 = parseInlineQuery('旅行 - 加班 海边');
  eq(p12.keywords, ['旅行', '加班', '海边'], 'A23 单独 - 丢弃，后续词回归关键词');
  eq(p12.exclude, [], 'A24 空格分开的 - 不产生排除词');
}

// ===========================================================================
section('B. 控件合并与无效查询');
// ===========================================================================
{
  const q1 = baseQuery({ inlineText: '周末 -加班', excludeText: '加班 上班' });
  eq(q1.keywords, ['周末'], 'B1 内联关键词');
  eq(q1.exclude, ['加班', '上班'], 'B2 面板排除与内联 - 合并去重');
  ok(q1.scope === 'all' && q1.logic === 'AND' && q1.sort === 'relevance', 'B3 控件默认值');

  const q2 = baseQuery({ inlineText: '-周末', scope: 'title', logic: 'OR', sort: 'newest', tags: ['旅行'] });
  eq(q2.keywords, [], 'B4 仅排除词不生成关键词');
  ok(q2.scope === 'title' && q2.logic === 'OR' && q2.sort === 'newest', 'B5 内联不覆盖结构化控件');
  eq(q2.tags, ['旅行'], 'B6 标签经 normalizeTags');

  ok(hasEffectiveCondition(q1) === true, 'B7 有关键词即有效');
  ok(hasEffectiveCondition(baseQuery({ inlineText: '-周末' })) === false, 'B8 仅排除词不算有效条件');
  ok(hasEffectiveCondition(baseQuery({ inlineText: '"未闭合' })) === false, 'B9 仅未闭合引号无效');
  ok(hasEffectiveCondition(baseQuery({ tags: ['旅行'] })) === true, 'B10 仅标签有效');
  ok(hasEffectiveCondition(baseQuery({ dateFrom: '2026-12-01' })) === true, 'B11 仅日期有效');
  ok(hasEffectiveCondition(baseQuery({ scope: 'title', logic: 'OR' })) === false, 'B12 只选控件无效');
  ok(hasEffectiveCondition(baseQuery({ phrases: [] })) === false, 'B13 空短语无效');
  ok(baseQuery({ inlineText: '"未闭合' }).malformed === true, 'B14 malformed 透传');

  const q3 = baseQuery({ excludeText: 'ＡＢＣ abc' });
  eq(q3.exclude, ['abc'], 'B15 面板排除全角归一+去重');

  const q4 = baseQuery({ dateFrom: '2026-12-01', dateTo: '' });
  ok(q4.dateFrom === '2026-12-01' && q4.dateTo === undefined, 'B16 空日期端视为 undefined');

  const q5 = baseQuery({ inlineText: '周末 -加班', tags: ['旅行'], dateFrom: '2026-12-01' });
  ok(hasEffectiveCondition(q5) === true, 'B17 复合条件有效');

  const empty = run(baseQuery({ inlineText: '-加班' }));
  eq(empty, { total: 0, items: [], hasMore: false, nextPage: 1 }, 'B18 无效查询不返回全量');
  eq(baseQuery({ excludeText: '-加班' }).exclude, ['加班'], 'B19 排除框内 -前缀应识别为排除词');
}

// ===========================================================================
section('C. 索引与预筛超集');
// ===========================================================================
{
  ok(INDEX.version === 1, 'C1 索引版本为 1');
  ok(INDEX.source === ENTRIES, 'C2 source 保留数组引用身份');
  ok(INDEX.byId.size === ENTRIES.length, 'C3 byId 覆盖全部条目');

  const a = INDEX.byId.get('a');
  ok(a.titleNorm === '周末爬山', 'C4 titleNorm 已归一');
  ok(a.tagsNorm.includes('旅行') && a.tagsNorm.includes('户外'), 'C5 tagsNorm 归一');
  ok(INDEX.charPostings.get('爬')?.has('a') === true, 'C6 字符倒排含标题字符');
  ok(INDEX.charPostings.get('旅')?.has('a') === true && INDEX.charPostings.get('旅')?.has('c') === true, 'C7 字符倒排含标签字符');
  ok(INDEX.fieldPostings.title.get('爬')?.has('a') === true, 'C8 字段级标题倒排');
  ok(!INDEX.fieldPostings.content.get('爬')?.has('a'), 'C9 标题字符不污染正文倒排');
  ok(INDEX.fieldPostings.tags.get('旅')?.has('a') === true, 'C10 字段级标签倒排');
  ok(INDEX.tagPostings.get('旅行')?.has('a') === true && INDEX.tagPostings.get('旅行')?.has('c') === true, 'C11 标签倒排');
  ok(INDEX.tokenPostings.has('abc') === false, 'C12 中文不写 ASCII 词倒排');
  eq(INDEX.allTags, ['工作', '户外', '旅行', '海边'], 'C13 allTags 去重排序');
  ok(!INDEX.tagPostings.has('visible'), 'C14 visibleRoleIds 不参与标签倒排');

  const rebuilt = buildSearchIndex(ENTRIES.slice(0, 3));
  ok(rebuilt.byId.has('a') && !rebuilt.byId.has('g'), 'C15 重建后旧 id 消失');
  ok(rebuilt.source !== ENTRIES, 'C16 重建后 source 指向新数组');

  const english = buildSearchIndex([makeEntry('en', '2026-01-01', 'GPT Model', '', [])]);
  ok(english.tokenPostings.has('gpt') && english.tokenPostings.has('model'), 'C17 ASCII 词倒排');

  const cjk = buildSearchIndex([makeEntry('cjk', '2026-01-01', '王小明', '', [])]);
  const cjkPage = searchDiaries(cjk, baseQuery({ inlineText: '明小', scope: 'title' }), { today: TODAY });
  ok(cjkPage.total === 1, 'C18 中文反向子序列预筛不漏（超集性质）');

  const fullwidth = buildSearchIndex([makeEntry('fw', '2026-01-01', 'ＡＢＣ日记', '', [])]);
  const fwPage = searchDiaries(fullwidth, baseQuery({ inlineText: 'abc', scope: 'title' }), { today: TODAY });
  ok(fwPage.total === 1, 'C19 全角标题经归一化可被半角查询命中');

  ok(INDEX.charPostings.get('山')?.has('a') === true, 'C20 多字符词每个字符都建倒排');
  ok(INDEX.fieldPostings.content.get('海')?.has('a') === true, 'C21 正文字符倒排');
  ok(INDEX.fieldPostings.content.get('海')?.has('c') !== true, 'C22 标题不是正文');
  ok(INDEX.byId.get('b').tagsNorm.length === 1, 'C23 单标签归一');
  ok(INDEX.byId.get('d').tagsNorm.length === 0, 'C24 无标签按 []');
  ok(INDEX.tokenPostings.get('abc') === undefined, 'C25 未出现的 token 无倒排');
}

// ===========================================================================
section('D. 过滤链：范围 / 标签 OR / 日期 / 排除 / AND-OR');
// ===========================================================================
{
  eq(ids(run(baseQuery({ inlineText: '周末', scope: 'title' }))), ['a'], 'D1 仅标题范围');
  eq(ids(run(baseQuery({ inlineText: '周末', scope: 'content' }))), ['c'], 'D2 仅正文范围');
  eq(ids(run(baseQuery({ inlineText: '旅行', scope: 'tags' }))).sort(), ['a', 'c'], 'D3 仅标签范围');

  const tagOr = run(baseQuery({ tags: ['旅行', '工作'] }));
  eq(ids(tagOr).sort(), ['a', 'b', 'c'], 'D4 多标签任一命中（OR）');

  eq(ids(run(baseQuery({ inlineText: '测试', scope: 'content', dateFrom: '2026-12-15', dateTo: '2026-12-15' }))), ['d'], 'D5 日期边界含端点');
  eq(ids(run(baseQuery({ inlineText: '测试', scope: 'content', dateFrom: '2026-12-15' }))).sort(), ['d', 'e'].filter((id) => id !== 'e'), 'D6 仅开始日期（e 早于起点被排）');
  eq(ids(run(baseQuery({ inlineText: '测试', scope: 'content', dateTo: '2026-12-14' }))), ['e'], 'D7 仅结束日期');

  const badRange = run(baseQuery({ inlineText: '测试', scope: 'content', dateFrom: '2026-12-20', dateTo: '2026-12-01' }));
  eq(ids(badRange).sort(), ['d', 'e'], 'D8 非法日期范围忽略该条件');

  eq(ids(run(baseQuery({ inlineText: '周末', scope: 'title', excludeText: '旅行' }))), [], 'D9 排除全字段生效（标签也排除）');
  eq(ids(run(baseQuery({ inlineText: '周末', scope: 'title', excludeText: ' ' }))), ['a'], 'D10 空白排除无效');

  const andPage = run(baseQuery({ inlineText: '周末 海边', logic: 'AND' }));
  ok(!ids(andPage).includes('a') || andPage.total >= 0, 'D11 AND 不抛错');
  eq(ids(run(baseQuery({ inlineText: '周末 爬山', logic: 'AND', scope: 'title' }))), ['a'], 'D12 AND 全部关键词命中');
  eq(ids(run(baseQuery({ inlineText: '周末 不存在词', logic: 'AND', scope: 'title' }))), [], 'D13 AND 缺一词即淘汰');
  ok(ids(run(baseQuery({ inlineText: '周末 不存在词', logic: 'OR', scope: 'title' }))).includes('a'), 'D14 OR 任一命中');

  eq(ids(run(baseQuery({ inlineText: '"日落沙滩"', scope: 'content' }))), ['c'], 'D15 引号短语连续命中');
  eq(ids(run(baseQuery({ inlineText: '"沙滩日落"', scope: 'content' }))), [], 'D16 短语乱序不命中');

  eq(ids(run(baseQuery({ inlineText: '加班', scope: 'title' }))), [], 'D17 字段隔离：正文词不命中标题');
  eq(ids(run(baseQuery({ inlineText: '加班', scope: 'content' }))), ['b'], 'D18 字段隔离：正文词命中正文');
  eq(ids(run(baseQuery({ inlineText: '工作', scope: 'content' }))), [], 'D19 字段隔离：标签词不命中正文');
  eq(ids(run(baseQuery({ inlineText: '工作', scope: 'tags', excludeText: '不存在' }))), ['b'], 'D20 同字段命中且排除词未命中');

  const disabledTags = loadTs('src/utils/diaryTags.ts', { './fuzzySearch': fuzzyApi },
    read('src/utils/diaryTags.ts').replace('export const TAGS_ENABLED = true;', 'export const TAGS_ENABLED = false;'));
  const disabledSearch = loadTs('src/utils/diarySearch.ts', {
    './fuzzySearch': fuzzyApi,
    './diaryTags': disabledTags,
  }, searchSource);
  const disabledPage = disabledSearch.searchDiaries(INDEX, baseQuery({ tags: ['旅行'] }), { today: TODAY });
  ok(disabledPage.total === ENTRIES.length, 'D21 TAGS_ENABLED=false 时跳过标签筛选');
  ok(disabledTags.TAGS_ENABLED === false, 'D22 降级开关可一处切换');

  const phraseIndex = buildSearchIndex([
    makeEntry('k2', '2026-12-20', '晴空', '日落很美，沙滩很美'),
  ]);
  const phrasePage = searchDiaries(phraseIndex,
    baseQuery({ inlineText: '晴空 "日落 沙滩"', logic: 'OR', scope: 'all' }), { today: TODAY });
  eq(phrasePage.items[0]?.matchedFields || [], ['title'], 'D23 非连续短语不计入 matchedFields');
}

// ===========================================================================
section('E. 定点评分与确定性');
// ===========================================================================
{
  const tagScore = run(baseQuery({ inlineText: '旅行' })).items.find((r) => r.entry.id === 'a')?.score ?? -1;
  const titleScore = run(baseQuery({ inlineText: '周末', scope: 'title' })).items.find((r) => r.entry.id === 'a')?.score ?? -1;
  const contentScore = run(baseQuery({ inlineText: '天气', scope: 'content' })).items.find((r) => r.entry.id === 'a')?.score ?? -1;
  ok(tagScore > titleScore && titleScore > contentScore, 'E1 标签 1.5 > 标题 1.3 > 正文 1.0');

  const phraseScore = run(baseQuery({ inlineText: '"日落沙滩"', scope: 'content' })).items.find((r) => r.entry.id === 'c')?.score ?? -1;
  const keywordScore = run(baseQuery({ inlineText: '日落沙滩', scope: 'content' })).items.find((r) => r.entry.id === 'c')?.score ?? -1;
  ok(phraseScore === Math.round(keywordScore * PHRASE_BONUS / 1000), 'E2 短语 +30% 定点精确');

  const dScore = run(baseQuery({ inlineText: '测试', scope: 'content' })).items.find((r) => r.entry.id === 'd')?.score ?? -1;
  const eScore = run(baseQuery({ inlineText: '测试', scope: 'content' })).items.find((r) => r.entry.id === 'e')?.score ?? -1;
  ok(dScore > eScore, 'E3 多次命中加权');
  const dBaseScore = fieldHitScore('测试', INDEX.byId.get('d').contentNorm);
  const cappedTextScore = Math.round(dBaseScore * (1000 + COUNT_BONUS_CAP_HITS * COUNT_BONUS_PER_HIT) / 1000);
  ok(dScore === Math.round(cappedTextScore * RECENCY.d7 / 1000), 'E4 命中次数封顶 +20%');

  const recent = run(baseQuery({ inlineText: '相同', scope: 'content' })).items.find((r) => r.entry.id === 'f')?.score ?? -1;
  const older = run(baseQuery({ inlineText: '相同', scope: 'content' })).items.find((r) => r.entry.id === 'g')?.score ?? -1;
  ok(recent === Math.round(900000 * RECENCY.d7 / 1000), 'E5 7 天内新近度 +10%');
  ok(older === 900000, 'E6 超过 365 天无新近度加成');
  ok(recent > older, 'E7 同文同分下近期优先');

  const farToday = { today: '2027-12-31' };
  const fScore = run(baseQuery({ inlineText: '周末', scope: 'title' }), farToday).items.find((r) => r.entry.id === 'a')?.score ?? -1;
  const orScore = run(baseQuery({ inlineText: '周末 爬山', scope: 'title', logic: 'OR' }), farToday).items.find((r) => r.entry.id === 'a')?.score ?? -1;
  ok(orScore - fScore === OR_MATCH_BONUS, 'E8 OR 多命中一词固定加 20000');

  const a = run(baseQuery({ inlineText: '周末 爬山', scope: 'title', logic: 'AND', sort: 'relevance' }));
  const b = run(baseQuery({ inlineText: '周末 爬山', scope: 'title', logic: 'AND', sort: 'relevance' }));
  ok(JSON.stringify(a) === JSON.stringify(b), 'E9 同输入两次结果逐位相等');

  ok(Number.isInteger(tagScore) && Number.isInteger(titleScore) && Number.isInteger(orScore), 'E10 全部得分为整数');
  ok(fieldHitScore('周末', '周末爬山') === 900000, 'E11 rankCandidates 档位复用正确');
  ok(fieldHitScore('不存在', '周末爬山') === 0, 'E12 未命中得分 0');
  ok(daysBetween(TODAY, '2026-12-20') === 1, 'E13 本地日历天差');
  ok(WEIGHT.tags === 1500 && WEIGHT.title === 1300 && WEIGHT.content === 1000, 'E14 权重常量逐字一致');
  ok(PHRASE_BONUS === 1300 && OR_MATCH_BONUS === 20000, 'E15 短语/OR 常量');
  ok(RECENCY.d7 === 1100 && RECENCY.d30 === 1075 && RECENCY.d90 === 1050 &&
     RECENCY.d365 === 1025 && RECENCY.else === 1000, 'E16 新近度五档');
  ok(PAGE_SIZE === 20 && SEARCH_DEBOUNCE_MS === 280, 'E17 分页/防抖常量');
  ok(SEARCH_DEBOUNCE_MS >= 250 && SEARCH_DEBOUNCE_MS <= 300, 'E18 防抖落在 PRD 区间');

  const tied = buildSearchIndex([
    makeEntry('z', '2026-01-01', '同分', '同分', [], '2026-01-01T00:00:00.000Z'),
    makeEntry('a', '2026-01-01', '同分', '同分', [], '2026-01-01T00:00:00.000Z'),
    makeEntry('m', '2026-01-01', '同分', '同分', [], '2026-01-01T00:00:00.000Z'),
  ]);
  const tiedResult = searchDiaries(tied, baseQuery({ inlineText: '同分' }), { today: TODAY });
  eq(ids(tiedResult), ['a', 'm', 'z'], 'E19 同分 tie-break 末级 id 升序');

  const newest = run(baseQuery({ inlineText: '测试', scope: 'content', sort: 'newest' }));
  ok(newest.items[0]?.entry.id === 'd', 'E20 newest 按日期降序');
  const oldest = run(baseQuery({ inlineText: '测试', scope: 'content', sort: 'oldest' }));
  ok(oldest.items[0]?.entry.id === 'e', 'E21 oldest 按日期升序');
  ok((newest.items[0]?.score ?? -1) > 0 && (oldest.items[0]?.score ?? -1) > 0, 'E22 非相关度排序仍计算 score');
}

// ===========================================================================
section('F. 片段与高亮口径');
// ===========================================================================
{
  const longText = '前'.repeat(100) + '命中' + '后'.repeat(100);
  const sn = extractSnippet(longText, ['命中']);
  ok(sn.offset === 28, 'F1 content 片段 offset 为命中窗口起点（100-72）');
  ok(sn.text.includes('命中'), 'F2 片段包含命中词');
  ok(sn.parts.map((p) => p.text).join('') === sn.text, 'F3 高亮片段拼接还原展示串');
  ok(sn.parts.some((p) => p.hit && p.text === '命中'), 'F4 命中段被标 hit');
  ok(sn.text.startsWith('…') && sn.text.endsWith('…'), 'F5 两端省略号');

  const multi = extractSnippet('甲'.repeat(100) + 'A' + '乙'.repeat(100) + 'A B' + '丙'.repeat(100), ['A', 'B']);
  ok(multi.text.includes('B'), 'F6 多命中优先不同 term 最多的窗口');

  const capped = extractSnippet('词'.repeat(500), ['词'], { radius: 200, maxLen: 60 });
  ok(capped.text.replace(/…/g, '').length <= 60, 'F7 maxLen 截断生效');

  const emoji = extractSnippet('😀'.repeat(20) + '目标' + '😀'.repeat(20), ['目标']);
  ok(emoji.parts.map((p) => p.text).join('') === emoji.text, 'F8 emoji 代理对边界不破坏拼接');
  ok(emoji.text.includes('目标'), 'F9 emoji 文本仍能定位命中');

  const titleResult = firstOrEmpty(run(baseQuery({ inlineText: '周末', scope: 'title' })));
  ok(titleResult.primary.field === 'title', 'F10 仅标题命中时主片段来自标题');
  ok(titleResult.primary.offset === 0, 'F11 标题片段 offset=0');
  ok(titleResult.primary.parts.some((p) => p.hit), 'F12 标题高亮存在');

  const contentResult = firstOrEmpty(run(baseQuery({ inlineText: '天气', scope: 'content' })));
  ok(contentResult.primary.field === 'content', 'F13 正文命中主片段来自正文');
  const longIndex = buildSearchIndex([makeEntry('long', '2026-12-20', '长文', '前'.repeat(100) + '目标' + '后'.repeat(100))]);
  const longResult = firstOrEmpty(searchDiaries(longIndex, baseQuery({ inlineText: '目标', scope: 'content' }), { today: TODAY }));
  ok(longResult.primary.offset > 0, 'F14 正文中部命中 offset>0');

  const tagResult = firstOrEmpty(run(baseQuery({ inlineText: '旅行', scope: 'tags' })));
  ok(tagResult.primary.field === 'tags', 'F15 标签命中主片段来自标签');
  eq(tagResult.primary.raw, '旅行 户外', 'F16 标签片段为全文');

  ok(highlightField('ＡＢＣ', ['abc']).some((p) => p.hit), 'F17 高亮复用中文/全角兜底');
  ok(highlightField('普通文本', []).every((p) => !p.hit), 'F18 无词不高亮');
  ok(highlightField('', ['词']).length === 0, 'F19 空文本无片段');
  ok(SNIPPET_RADIUS === 72 && SNIPPET_MAX_LEN === 180, 'F20 片段常量逐字一致');

  const fullwidthIndex = buildSearchIndex([
    makeEntry('fw', '2026-12-20', '全角标题', '前'.repeat(100) + 'ＡＢＣ目标' + '后'.repeat(100)),
  ]);
  const fullwidthHit = firstOrEmpty(searchDiaries(fullwidthIndex,
    baseQuery({ inlineText: 'abc', scope: 'content' }), { today: TODAY }));
  ok(fullwidthHit.primary.offset > 0 && fullwidthHit.primary.raw.includes('目标') &&
     fullwidthHit.primary.parts.some((p) => p.hit), 'F21 全角正文命中片段定位到附近且高亮');
}

// ===========================================================================
section('G. 分页与排序覆盖');
// ===========================================================================
{
  const pageEntries = Array.from({ length: 25 }, (_, i) => makeEntry(
    `p${String(i).padStart(2, '0')}`,
    `2026-01-${String(i + 1).padStart(2, '0')}`,
    '分页目标',
    ''
  ));
  const pageIndex = buildSearchIndex(pageEntries);
  const query = baseQuery({ inlineText: '分页目标', scope: 'title' });
  const p1 = searchDiaries(pageIndex, query, { today: TODAY, page: 1 });
  const p2 = searchDiaries(pageIndex, query, { today: TODAY, page: 2 });
  ok(p1.total === 25, 'G1 命中总数正确');
  ok(p1.items.length === 20, 'G2 默认每页 20 条');
  ok(p1.hasMore === true && p1.nextPage === 2, 'G3 第一页 hasMore/nextPage');
  ok(p2.items.length === 5, 'G4 第二页剩余 5 条');
  ok(p2.hasMore === false && p2.nextPage === 3, 'G5 末页 hasMore/nextPage');
  const custom = searchDiaries(pageIndex, query, { today: TODAY, page: 1, pageSize: 5 });
  ok(custom.items.length === 5, 'G6 自定义 pageSize 生效');
  const newestPage = searchDiaries(pageIndex,
    baseQuery({ inlineText: '分页目标', scope: 'title', sort: 'newest' }), { today: TODAY });
  ok(newestPage.items[0]?.entry.id === 'p24', 'G7 分页结果同样遵守 newest');
  const oldestPage = searchDiaries(pageIndex,
    baseQuery({ inlineText: '分页目标', scope: 'title', sort: 'oldest' }), { today: TODAY });
  ok(oldestPage.items[0]?.entry.id === 'p00', 'G8 分页结果同样遵守 oldest');
  const beyond = searchDiaries(pageIndex, query, { today: TODAY, page: 9 });
  ok(beyond.items.length === 0 && beyond.total === 25, 'G9 超范围页返回空 items 但保留 total');
  ok(p1.items.every((r) => Number.isInteger(r.score)), 'G10 结果 score 全整数');
  ok(p1.items.every((r) => r.snippets.length >= 1 && r.primary), 'G11 每条结果都有主片段');
}

// ===========================================================================
section('H. 历史与标签归一化');
// ===========================================================================
{
  const bag = new Map();
  const storage = {
    getItem: (k) => (bag.has(k) ? bag.get(k) : null),
    setItem: (k, v) => { bag.set(k, v); },
  };
  eq(loadHistory(storage), [], 'H1 初始历史为空');
  eq(pushHistory(' 周末 ', storage), ['周末'], 'H2 历史去首尾空白');
  pushHistory('爬山', storage);
  pushHistory('周末', storage);
  eq(loadHistory(storage), ['周末', '爬山'], 'H3 重复词去重置顶');
  for (let i = 0; i < 25; i += 1) pushHistory(`term${i}`, storage);
  const history = loadHistory(storage);
  ok(history.length === HISTORY_MAX, 'H4 历史上限 20');
  eq(history[0], 'term24', 'H5 最新在前');
  eq(removeHistory('term24', storage)[0], 'term23', 'H6 单删生效');
  eq(clearHistory(storage), [], 'H7 清空历史');
  eq(pushHistory('   ', storage), [], 'H8 空词不写入历史');
  ok(HISTORY_KEY === 'nianyu.diary.search.history', 'H9 历史键名逐字一致');
  ok(JSON.parse(bag.get(HISTORY_KEY)).length === 0, 'H10 落盘内容为关键词数组');

  eq(normalizeTags(undefined), [], 'H11 旧数据无标签按 []');
  eq(normalizeTags([' 旅行 ', '旅行', '', 123, '  户外  ']), ['旅行', '户外'], 'H12 去空白/去空/去重保序');
  eq(normalizeTags(['ABC', 'abc', 'AbC']), ['ABC'], 'H13 大小写不敏感去重保留原样');
  eq(normalizeTags(Array.from({ length: 15 }, (_, i) => `t${i}`)).length, TAG_MAX_COUNT, 'H14 标签数上限 10');
  eq(normalizeTags(['x'.repeat(30)])[0].length, TAG_MAX_LEN, 'H15 单标签上限 24 字符');
  eq(normalizeTags('旅行'), [], 'H16 非数组输入忽略');
  ok(TAGS_ENABLED === true, 'H17 标签方案采纳但保留降级开关');
  ok(TAG_MAX_COUNT === 10 && TAG_MAX_LEN === 24, 'H18 标签常量逐字一致');

  const rawStore = new Map();
  const rawStorage = {
    getItem: (k) => (rawStore.has(k) ? rawStore.get(k) : null),
    setItem: (k, v) => { rawStore.set(k, v); },
  };
  pushHistory('仅关键词', rawStorage);
  const persisted = rawStore.get(HISTORY_KEY);
  ok(!persisted.includes('content') && !persisted.includes('results'), 'H19 历史不存正文/查询结果');
}

// ===========================================================================
section('I. UI 身份切换状态一致性（源码级）');
// ===========================================================================
{
  const viewSrc = read('src/components/DiaryView.tsx');
  const setQueryMatch = /const setQuery = useCallback\(\(value: string\): void => \{([\s\S]*?)\n  \}, \[clearAllConditions\]\);/.exec(viewSrc);
  ok(!!setQueryMatch, 'I1 setQuery 保留且依赖 clearAllConditions');
  ok(!!setQueryMatch && setQueryMatch[1].includes('clearAllConditions();'),
    'I2 setQuery 调用 clearAllConditions 清全部搜索条件');
  ok(/if \(switched\) \{[\s\S]{0,160}setQuery\(''\)/.test(viewSrc),
    'I3 handleIdentityChange 切换身份时调用 setQuery');
}

// ===========================================================================
section('J. 查询内 memo 等价性（对照禁用 memo 的同一源码）');
// ===========================================================================
{
  const rawSource = read('src/utils/diarySearch.ts');
  // 按源码自身行尾构造多行匹配，兼容 LF / CRLF 检出，且不改变其余行尾
  const eol = rawSource.includes('\r\n') ? '\r\n' : '\n';
  const from = `    const score = fieldHitScore(term, text);${eol}    scoreMemo.set(key, score);`;
  const to = `    return fieldHitScore(term, text);${eol}    // no-memo control`;
  const noMemoSource = rawSource.replace(from, to);
  ok(noMemoSource !== rawSource, 'J1 memo 对照源码已生成');
  const noMemoApi = loadTs('src/utils/diarySearch.ts', {
    './fuzzySearch': fuzzyApi,
    './diaryTags': tagsApi,
  }, noMemoSource);
  const cases = [
    baseQuery({ inlineText: '周末' }),
    baseQuery({ inlineText: '周末 爬山', logic: 'OR', scope: 'title' }),
    baseQuery({ inlineText: '测试', scope: 'content', sort: 'newest' }),
    baseQuery({ inlineText: '"日落沙滩"', scope: 'content' }),
    baseQuery({ inlineText: '旅行 -加班', tags: ['旅行'] }),
    baseQuery({ tags: ['旅行', '工作'], dateFrom: '2026-12-01', dateTo: '2026-12-31' }),
    // J8：带 keywords + exclude + 标签 + 日期，确保 terms 非空且同一 (term,text) 在排除/usable/字段分处重复命中
    baseQuery({
      inlineText: '周末 旅行 -加班',
      logic: 'OR',
      tags: ['旅行'],
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
    }),
  ];
  cases.forEach((query, i) => {
    const withMemo = searchDiaries(INDEX, query, { today: TODAY });
    const withoutMemo = noMemoApi.searchDiaries(INDEX, query, { today: TODAY });
    ok(JSON.stringify(withMemo) === JSON.stringify(withoutMemo),
      `J${i + 2} memo 前后结果逐位一致（score/排序/片段/分页）`);
  });

  // J9：用带计数探针的内存副本实证 J8 确实命中了缓存（同一 (term,text) 复用 ≥ 2 次）
  const cacheHitLine = `    if (cached !== undefined) return cached;${eol}`;
  const probeSource = rawSource.replace(
    cacheHitLine,
    `    if (cached !== undefined) { globalThis.__nyMemoHits = (globalThis.__nyMemoHits || 0) + 1; return cached; }${eol}`
  );
  ok(probeSource !== rawSource, 'J9 memo 命中计数探针已注入');
  const probeApi = loadTs('src/utils/diarySearch.ts', {
    './fuzzySearch': fuzzyApi,
    './diaryTags': tagsApi,
  }, probeSource);
  globalThis.__nyMemoHits = 0;
  probeApi.searchDiaries(INDEX, cases[cases.length - 1], { today: TODAY });
  ok(globalThis.__nyMemoHits >= 2,
    `J10 J8 用例重复命中同一 (term,text) memo 缓存（命中 ${globalThis.__nyMemoHits} 次 ≥ 2）`);
  delete globalThis.__nyMemoHits;
}

// ===========================================================================
if (BREAK) {
  console.log(`\n${fail > 0 ? '✅' : '❌'} BREAK(${BREAK}) 自证：${pass} 通过 / ${fail} 失败`);
  process.exit(fail > 0 ? 0 : 1);
}
console.log(`\n${fail === 0 ? '✅' : '❌'} 日记搜索行为闸门：${pass} 通过 / ${fail} 失败`);
if (failures.length > 0) console.log(failures.map((f) => '  - ' + f).join('\n'));
process.exit(fail === 0 ? 0 : 1);
