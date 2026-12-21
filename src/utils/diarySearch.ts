/**
 * 日记搜索核心 · 纯函数唯一真源（v3.0.30）
 * ============================================================================
 * 硬约束：零 React / 零 Electron / 零 DOM 依赖。查询解析、索引构建、过滤、评分、
 * 片段、高亮桥接、分页全部在本文件完成；UI 只做状态编排与渲染。
 *
 * 复用边界（唯一真源，绝不重写）：
 *   - normalizeText / rankCandidates / highlightParts 来自 ./fuzzySearch；
 *   - normalizeTags / TAGS_ENABLED 来自 ./diaryTags。
 * 评分全部使用 basis-1000 定点整数 + 每步 Math.round，today 显式注入，tie-break 五级固定。
 */
import { highlightParts, normalizeText, rankCandidates } from './fuzzySearch';
import { normalizeTags, TAGS_ENABLED } from './diaryTags';
import type { DiaryEntry } from '../types';

export type SearchScope = 'all' | 'title' | 'content' | 'tags';
export type SearchLogic = 'AND' | 'OR';
export type SearchSort = 'relevance' | 'newest' | 'oldest';
export type HitField = 'title' | 'content' | 'tags';

export interface DiarySearchQuery {
  keywords: string[];
  phrases: string[];
  exclude: string[];
  logic: SearchLogic;
  scope: SearchScope;
  tags: string[];
  dateFrom?: string;
  dateTo?: string;
  sort: SearchSort;
  malformed?: boolean;
}

export interface InlineParseResult {
  keywords: string[];
  phrases: string[];
  exclude: string[];
  malformed: boolean;
}

export interface ResolveQueryInput {
  inlineText: string;
  excludeText: string;
  scope: SearchScope;
  logic: SearchLogic;
  sort: SearchSort;
  tags: string[];
  dateFrom: string;
  dateTo: string;
}

export interface IndexedDiary {
  id: string;
  titleNorm: string;
  contentNorm: string;
  tagsNorm: string[];
  date: string;
  createdAt: string;
}

export interface DiarySearchIndex {
  version: 1;
  source: readonly DiaryEntry[];
  byId: Map<string, IndexedDiary>;
  charPostings: Map<string, Set<string>>;
  tokenPostings: Map<string, Set<string>>;
  fieldPostings: Record<'title' | 'content' | 'tags', Map<string, Set<string>>>;
  tagPostings: Map<string, Set<string>>;
  allTags: string[];
}

export interface HighlightSegment {
  text: string;
  hit: boolean;
}

export interface FieldSnippet {
  field: HitField;
  parts: HighlightSegment[];
  /** 卡片展示用的片段字符串；content 片段可能带首尾省略号，offset 始终是原文起点。 */
  raw: string;
  offset: number;
}

export interface DiarySearchResult {
  entry: DiaryEntry;
  score: number;
  matchedFields: HitField[];
  snippets: FieldSnippet[];
  primary: FieldSnippet;
  matchedTerms: string[];
}

export interface DiarySearchPage {
  total: number;
  items: DiarySearchResult[];
  hasMore: boolean;
  nextPage: number;
}

export interface ExtractSnippetOptions {
  radius?: number;
  maxLen?: number;
}

export interface SearchOptions {
  today?: string;
  page?: number;
  pageSize?: number;
}

/* ===== 常量（登记 硬编码清单.md 第五十(一)节） ===== */
export const SEARCH_DEBOUNCE_MS = 280;
export const PAGE_SIZE = 20;
export const SNIPPET_RADIUS = 72;
export const SNIPPET_MAX_LEN = 180;
export const COUNT_BONUS_PER_HIT = 50;
export const COUNT_BONUS_CAP_HITS = 4;
export const OR_MATCH_BONUS = 20000;
export const WEIGHT: Record<HitField, number> = { title: 1300, content: 1000, tags: 1500 };
export const PHRASE_BONUS = 1300;
export const RECENCY = { d7: 1100, d30: 1075, d90: 1050, d365: 1025, else: 1000 } as const;

/** rankCandidates 的 700 档是连续子串；600 档最高 600000，650000 是安全分界。 */
const CONTINUOUS_SCORE_FLOOR = 650000;
const ALL_FIELDS: HitField[] = ['title', 'content', 'tags'];
const EMPTY_PAGE: DiarySearchPage = { total: 0, items: [], hasMore: false, nextPage: 1 };

function pushUnique(list: string[], value: string): void {
  if (value && !list.includes(value)) list.push(value);
}

/**
 * 内联语法解析：空格分词 / ASCII 与中文弯引号短语 / `-` 排除 / 未闭合引号丢弃。
 * 所有产出已经 normalizeText 并去重保序；绝不抛错。
 */
export function parseInlineQuery(text: string): InlineParseResult {
  const keywords: string[] = [];
  const phrases: string[] = [];
  const exclude: string[] = [];
  let malformed = false;
  let token = '';
  let quote: '"' | '“' | null = null;
  let phrase = '';
  const source = text || '';

  const flushToken = (): void => {
    const value = normalizeText(token);
    token = '';
    if (!value || value === '-') return;
    if (value.startsWith('-') && value.length > 1) pushUnique(exclude, value.slice(1));
    else pushUnique(keywords, value);
  };

  for (const ch of source) {
    if (quote === null) {
      if (ch === '"' || ch === '“') {
        flushToken();
        quote = ch;
        phrase = '';
      } else if (/\s/.test(ch)) {
        flushToken();
      } else {
        token += ch;
      }
      continue;
    }
    const closes = quote === '"' ? ch === '"' : (ch === '”' || ch === '“');
    if (closes) {
      const value = normalizeText(phrase);
      phrase = '';
      quote = null;
      pushUnique(phrases, value);
    } else {
      phrase += ch;
    }
  }
  if (quote !== null) {
    // 未闭合：整段丢弃，只置诊断标记，绝不把半截当全量查询。
    malformed = true;
  } else {
    flushToken();
  }
  return { keywords, phrases, exclude, malformed };
}

/** 结构化控件为权威来源；内联语法只贡献关键词 / 短语 / 排除词三类文本条件。 */
export function resolveQuery(input: ResolveQueryInput): DiarySearchQuery {
  const inline = parseInlineQuery(input.inlineText || '');
  const panel = parseInlineQuery(input.excludeText || '');
  const exclude = [...inline.exclude];
  // 排除框既接受普通词，也接受 `-词` 内联写法；两类都必须进入排除集合。
  for (const term of panel.exclude) pushUnique(exclude, term);
  for (const term of panel.keywords) pushUnique(exclude, term);
  const scope: SearchScope = ['all', 'title', 'content', 'tags'].includes(input.scope)
    ? input.scope
    : 'all';
  const logic: SearchLogic = input.logic === 'OR' ? 'OR' : 'AND';
  const sort: SearchSort = ['relevance', 'newest', 'oldest'].includes(input.sort)
    ? input.sort
    : 'relevance';
  return {
    keywords: inline.keywords,
    phrases: inline.phrases,
    exclude,
    logic,
    scope,
    tags: normalizeTags(input.tags || []),
    dateFrom: input.dateFrom || undefined,
    dateTo: input.dateTo || undefined,
    sort,
    malformed: inline.malformed,
  };
}

/** 无有效检索条件：纯空白 / 仅排除词 / 仅未闭合引号 / 只选了控件但无文本、标签、日期。 */
export function hasEffectiveCondition(q: DiarySearchQuery): boolean {
  return q.keywords.length > 0 || q.phrases.length > 0 || q.tags.length > 0 ||
    Boolean(q.dateFrom) || Boolean(q.dateTo);
}

function addPosting(map: Map<string, Set<string>>, key: string, id: string): void {
  let ids = map.get(key);
  if (!ids) {
    ids = new Set<string>();
    map.set(key, ids);
  }
  ids.add(id);
}

/** 词倒排口径：normalized ASCII 字母数字词；CJK 交给字符倒排。 */
function tokenize(norm: string): string[] {
  return norm.match(/[a-z0-9]+/g) || [];
}

/** 构建内存索引；source 保留传入数组引用，UI 以 `index.source === entries` 判断是否重建。 */
export function buildSearchIndex(entries: readonly DiaryEntry[]): DiarySearchIndex {
  const source = Array.isArray(entries) ? entries : [];
  const byId = new Map<string, IndexedDiary>();
  const charPostings = new Map<string, Set<string>>();
  const tokenPostings = new Map<string, Set<string>>();
  const fieldPostings: DiarySearchIndex['fieldPostings'] = {
    title: new Map<string, Set<string>>(),
    content: new Map<string, Set<string>>(),
    tags: new Map<string, Set<string>>(),
  };
  const tagPostings = new Map<string, Set<string>>();
  const allTagsSet = new Set<string>();

  for (const entry of source) {
    if (!entry || !entry.id) continue;
    const titleNorm = normalizeText(entry.title || '');
    const contentNorm = normalizeText(entry.content || '');
    const tagsNorm = normalizeTags(entry.tags).map((tag) => normalizeText(tag)).filter(Boolean);
    const rec: IndexedDiary = {
      id: entry.id,
      titleNorm,
      contentNorm,
      tagsNorm,
      date: entry.date || '',
      createdAt: entry.created_at || '',
    };
    byId.set(entry.id, rec);
    for (const field of ALL_FIELDS) {
      const text = field === 'title' ? titleNorm : field === 'content' ? contentNorm : tagsNorm.join(' ');
      const chars = new Set(Array.from(text).filter((ch) => ch.trim().length > 0));
      // BREAK 变异点：只写首个字符会破坏预筛的超集性质，QA 可用 NY_QA_DIARY_SEARCH_BREAK=postings 自证。
      const charsForPosting = chars;
      for (const ch of charsForPosting) {
        addPosting(charPostings, ch, entry.id);
        addPosting(fieldPostings[field], ch, entry.id);
      }
      for (const token of tokenize(text)) addPosting(tokenPostings, token, entry.id);
    }
    for (const tag of tagsNorm) {
      addPosting(tagPostings, tag, entry.id);
      allTagsSet.add(tag);
    }
  }
  return {
    version: 1,
    source,
    byId,
    charPostings,
    tokenPostings,
    fieldPostings,
    tagPostings,
    allTags: [...allTagsSet].sort(),
  };
}

/** 唯一相似度口径：间接复用 fuzzySearch.rankCandidates，不复制 hitTier。 */
export function fieldHitScore(term: string, text: string): number {
  if (!term) return 0;
  const ranked = rankCandidates(term, [text || ''])[0];
  return ranked && Number.isFinite(ranked.score) ? Math.max(0, Math.round(ranked.score)) : 0;
}

/** phrase 必须连续命中：rankCandidates 的 700 档及以上（分数阈值见常量说明）。 */
function isContinuousScore(score: number): boolean {
  return score >= CONTINUOUS_SCORE_FLOOR;
}

function fieldText(rec: IndexedDiary, field: HitField): string {
  return field === 'title' ? rec.titleNorm : field === 'content' ? rec.contentNorm : rec.tagsNorm.join(' ');
}

function allowedFields(scope: SearchScope): HitField[] {
  return scope === 'all' ? [...ALL_FIELDS] : [scope];
}

function intersectSets(a: Set<string>, b: Set<string>): Set<string> {
  const out = new Set<string>();
  for (const id of a) if (b.has(id)) out.add(id);
  return out;
}

function unionSets(a: Set<string>, b: Set<string>): Set<string> {
  const out = new Set(a);
  for (const id of b) out.add(id);
  return out;
}

/**
 * 字符倒排交集预筛：候选必须含有检索词的全部字符。
 * 这是子序列 / 反向子序列 / 无序子集匹配的超集；tokenPostings 只用于加速，绝不据此排除候选。
 */
function candidatesForTerm(index: DiarySearchIndex, term: string, fields: HitField[]): Set<string> {
  const chars = Array.from(new Set(Array.from(term))).filter((ch) => ch.trim().length > 0);
  let result: Set<string> | null = null;
  for (const field of fields) {
    const postings = index.fieldPostings[field];
    let fieldSet: Set<string> | null = null;
    for (const ch of chars) {
      const ids = postings.get(ch);
      if (!ids || ids.size === 0) {
        fieldSet = new Set<string>();
        break;
      }
      fieldSet = fieldSet === null ? new Set(ids) : intersectSets(fieldSet, ids);
      if (fieldSet.size === 0) break;
    }
    if (fieldSet && fieldSet.size > 0) {
      result = result === null ? new Set(fieldSet) : unionSets(result, fieldSet);
    }
  }
  return result || new Set<string>();
}

function countOccurrences(needle: string, haystack: string): number {
  if (!needle) return 0;
  let count = 0;
  let from = 0;
  while (from <= haystack.length) {
    const hit = haystack.indexOf(needle, from);
    if (hit < 0) break;
    count += 1;
    from = hit + needle.length;
  }
  return count;
}

/** 定点整数评分：每乘一次立即 Math.round，全程 basis 1000。 */
function scoreTermField(
  term: string,
  text: string,
  field: HitField,
  isPhrase: boolean,
  hitCount: number,
  baseScore?: number
): number {
  let score = baseScore ?? fieldHitScore(term, text);
  if (score <= 0) return 0;
  score = Math.round(score * WEIGHT[field] / 1000);
  if (isPhrase) score = Math.round(score * PHRASE_BONUS / 1000);
  const cappedHits = Math.min(Math.max(1, hitCount) - 1, COUNT_BONUS_CAP_HITS);
  score = Math.round(score * (1000 + cappedHits * COUNT_BONUS_PER_HIT) / 1000);
  return score;
}

function parseLocalDate(value: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return Date.UTC(year, month - 1, day);
}

/** 本地时区口径的日历天差；today 显式注入，便于 QA 固定基准。 */
export function daysBetween(today: string, date: string): number {
  const a = parseLocalDate(today);
  const b = parseLocalDate(date);
  if (a === null || b === null) return Number.MAX_SAFE_INTEGER;
  return Math.round((a - b) / 86400000);
}

function recencyFactor(today: string, date: string): number {
  const days = daysBetween(today, date);
  if (days <= 7) return RECENCY.d7;
  if (days <= 30) return RECENCY.d30;
  if (days <= 90) return RECENCY.d90;
  if (days <= 365) return RECENCY.d365;
  return RECENCY.else;
}

/**
 * 高亮薄封装：直接委托 fuzzySearch.highlightParts，保证「能搜到就高亮」口径一致。
 * 多词按空格拼接交给 highlightParts 统一拆分，长词优先。
 */
export function highlightField(text: string, terms: readonly string[]): HighlightSegment[] {
  const query = (terms || []).map((term) => normalizeText(term)).filter(Boolean).join(' ');
  return highlightParts(text || '', query)
    .map((part) => ({ text: part.text, hit: part.hit }))
    .filter((part) => part.text.length > 0);
}

interface NormalizedView {
  /** 与原串等长语义的归一化串（保留空格，下标逐字符映射）。 */
  text: string;
  /** text[k] 对应的原串 UTF-16 下标。 */
  map: number[];
}

/** 逐字符归一化并保留下标映射；空格单独保留，避免短语跨空格时下标错位。 */
function normalizedView(text: string): NormalizedView {
  const chars: string[] = [];
  const map: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const norm = normalizeText(ch);
    if (norm) {
      for (const unit of norm) {
        chars.push(unit);
        map.push(i);
      }
    } else if (/\s/.test(ch)) {
      chars.push(' ');
      map.push(i);
    }
  }
  return { text: chars.join(''), map };
}

/** 在归一化串上找所有 needle 连续命中，并映射回原串下标与长度。 */
function findNeedlePositions(
  view: NormalizedView,
  needles: readonly string[]
): Array<{ p: number; term: string; length: number }> {
  const out: Array<{ p: number; term: string; length: number }> = [];
  for (const needle of needles) {
    let from = 0;
    while (from <= view.text.length) {
      const idx = view.text.indexOf(needle, from);
      if (idx < 0) break;
      const p = view.map[idx];
      const last = view.map[idx + needle.length - 1];
      out.push({ p, term: needle, length: last + 1 - p });
      from = idx + needle.length;
    }
  }
  return out;
}

/** 合并重叠 / 相接区间，避免同一段被多个 needle 重复标记。 */
function mergeRanges(ranges: Array<[number, number]>): Array<[number, number]> {
  const sorted = ranges
    .filter(([s, e]) => e > s)
    .sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const range of sorted) {
    const last = merged[merged.length - 1];
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push([range[0], range[1]]);
  }
  return merged;
}

/** 由原串区间直接构造高亮片段；展示全角原文，且拼接可还原原串。 */
function buildHighlightParts(text: string, ranges: Array<[number, number]>): HighlightSegment[] {
  if (!text) return [];
  const merged = mergeRanges(ranges);
  if (merged.length === 0) return [{ text, hit: false }];
  const out: HighlightSegment[] = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) out.push({ text: text.slice(cursor, start), hit: false });
    out.push({ text: text.slice(start, end), hit: true });
    cursor = end;
  }
  if (cursor < text.length) out.push({ text: text.slice(cursor), hit: false });
  return out.filter((part) => part.text.length > 0);
}

/** 字符级兜底：归一化串中的字符只要属于任一 needle 就标记命中（覆盖子序列/反向匹配）。 */
function charHitRanges(view: NormalizedView, needles: readonly string[]): Array<[number, number]> {
  const chars = new Set(needles.join('').split('').filter((ch) => ch && ch !== ' '));
  const ranges: Array<[number, number]> = [];
  for (let k = 0; k < view.text.length; k += 1) {
    if (chars.has(view.text[k])) {
      const p = view.map[k];
      ranges.push([p, p + 1]);
    }
  }
  return ranges;
}

/**
 * 片段提取：在原文上建立归一化下标映射后找命中点，取窗口内不同 term 命中数最多、
 * 并列最早的窗口；超过 maxLen 时围绕命中点居中截断，首尾加省略号（仅展示，offset 指原文）。
 * 高亮片段由映射区间直接构造，不依赖 highlightParts 在未归一化原文上的 indexOf。
 */
export function extractSnippet(
  raw: string,
  terms: readonly string[],
  opts: ExtractSnippetOptions = {}
): { text: string; offset: number; parts: HighlightSegment[] } {
  const original = raw || '';
  const radius = opts.radius ?? SNIPPET_RADIUS;
  const maxLen = opts.maxLen ?? SNIPPET_MAX_LEN;
  const needles = Array.from(new Set((terms || []).map((term) => normalizeText(term)).filter(Boolean)));
  const fallback = (): { text: string; offset: number; parts: HighlightSegment[] } => {
    const text = original.slice(0, maxLen);
    const view = normalizedView(text);
    const hits = findNeedlePositions(view, needles);
    const ranges = hits.length > 0
      ? hits.map(({ p, length }) => [p, Math.min(text.length, p + length)] as [number, number])
      : charHitRanges(view, needles);
    return { text, offset: 0, parts: buildHighlightParts(text, ranges) };
  };
  if (needles.length === 0 || !original) return fallback();

  // 归一串 + 下标映射：全角/大小写按 fuzzySearch 口径归一，同时保留每个归一字符对应的原文下标。
  const view = normalizedView(original);
  const positions = findNeedlePositions(view, needles);
  if (positions.length === 0) return fallback();

  let bestPos = positions[0].p;
  let bestLength = positions[0].length;
  let bestStart = 0;
  let bestEnd = 0;
  let bestDistinct = -1;
  for (const { p, length } of positions) {
    const start = Math.max(0, p - radius);
    const end = Math.min(original.length, p + length + radius);
    const seen = new Set<string>();
    // 只遍历 needles（通常 1–5 个），每个 needle 短路找首个窗口内命中；
    // 与「遍历全部 positions 收集 term」结果逐位一致，但避免长文重复词下的 O(n²)。
    for (const needle of needles) {
      if (positions.some((item) => item.term === needle && item.p >= start && item.p < end)) {
        seen.add(needle);
      }
    }
    if (seen.size > bestDistinct || (seen.size === bestDistinct && p < bestPos)) {
      bestDistinct = seen.size;
      bestPos = p;
      bestLength = length;
      bestStart = start;
      bestEnd = end;
    }
  }

  let start = bestStart;
  let end = bestEnd;
  if (end - start > maxLen) {
    const center = bestPos + Math.floor(bestLength / 2);
    start = Math.max(0, center - Math.floor(maxLen / 2));
    end = Math.min(original.length, start + maxLen);
    start = Math.max(0, end - maxLen);
  }
  // 代理对边界保护：不在高位/低位代理中间切断。
  if (start > 0 && /[\uD800-\uDBFF]/.test(original[start])) start += 1;
  if (end < original.length && /[\uDC00-\uDFFF]/.test(original[end - 1])) end -= 1;

  const core = original.slice(start, end);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < original.length ? '…' : '';
  const text = prefix + core + suffix;
  const coreView = normalizedView(core);
  const coreHits = findNeedlePositions(coreView, needles);
  const coreRanges = coreHits.length > 0
    ? coreHits.map(({ p, length }) => [p, Math.min(core.length, p + length)] as [number, number])
    : charHitRanges(coreView, needles);
  const parts = buildHighlightParts(core, coreRanges);
  if (prefix) parts.unshift({ text: prefix, hit: false });
  if (suffix) parts.push({ text: suffix, hit: false });
  return { text, offset: start, parts: parts.filter((part) => part.text.length > 0) };
}

/** 主搜索入口：候选预筛 → 过滤链 → 定点评分 → 确定性排序 → 分页。 */
export function searchDiaries(
  index: DiarySearchIndex,
  query: DiarySearchQuery,
  opts: SearchOptions = {}
): DiarySearchPage {
  if (!hasEffectiveCondition(query)) return EMPTY_PAGE;
  const today = opts.today || '';
  const page = Math.max(1, Math.floor(opts.page ?? 1));
  const pageSize = Math.max(1, Math.floor(opts.pageSize ?? PAGE_SIZE));
  // 同一 (term, text) 在一次查询内会被排除、usable、加权、字段分四处复用；memo 只改调用次数，不改评分。
  const scoreMemo = new Map<string, number>();
  const cachedFieldHitScore = (term: string, text: string): number => {
    const key = `${term}\0${text}`;
    const cached = scoreMemo.get(key);
    if (cached !== undefined) return cached;
    const score = fieldHitScore(term, text);
    scoreMemo.set(key, score);
    return score;
  };
  const fields = allowedFields(query.scope);
  const terms = [
    ...query.keywords.map((term) => ({ term, isPhrase: false })),
    ...query.phrases.map((term) => ({ term, isPhrase: true })),
  ].filter((item) => Boolean(item.term));

  let candidates: Set<string>;
  if (terms.length === 0) {
    candidates = new Set(index.byId.keys());
  } else {
    const perTerm = terms.map((item) => candidatesForTerm(index, item.term, fields));
    if (query.logic === 'AND') {
      candidates = perTerm.length
        ? perTerm.slice(1).reduce((acc, set) => intersectSets(acc, set), new Set(perTerm[0]))
        : new Set<string>();
    } else {
      candidates = perTerm.reduce((acc, set) => unionSets(acc, set), new Set<string>());
    }
  }

  const entryById = new Map<string, DiaryEntry>();
  for (const entry of index.source) if (entry && entry.id) entryById.set(entry.id, entry);
  const results: DiarySearchResult[] = [];
  const invalidRange = Boolean(query.dateFrom && query.dateTo && query.dateFrom > query.dateTo);
  const wantedTags = TAGS_ENABLED
    ? query.tags.map((tag) => normalizeText(tag)).filter(Boolean)
    : [];

  for (const id of candidates) {
    const rec = index.byId.get(id);
    const entry = entryById.get(id);
    if (!rec || !entry) continue;

    // F2 标签筛选：任一命中（OR）。TAGS_ENABLED=false 时跳过该步。
    if (wantedTags.length > 0 && !wantedTags.some((wanted) => rec.tagsNorm.includes(wanted))) continue;

    // F3 日期范围：YYYY-MM-DD 字典序即日历序；端点包含；非法范围忽略本条件。
    if (!invalidRange) {
      if (query.dateFrom && rec.date < query.dateFrom) continue;
      if (query.dateTo && rec.date > query.dateTo) continue;
    }

    // F4 排除：全字段生效，与 scope 无关。
    let excluded = false;
    for (const term of query.exclude) {
      if (!term) continue;
      if (ALL_FIELDS.some((field) => cachedFieldHitScore(term, fieldText(rec, field)) > 0)) {
        excluded = true;
        break;
      }
    }
    if (excluded) continue;

    // F5 关键词逻辑：phrases 必须连续命中；keywords 走 rankCandidates 全部档位。
    const termScores: number[] = [];
    const matchedTerms: string[] = [];
    let allHit = true;
    let anyHit = false;
    for (const { term, isPhrase } of terms) {
      const usable = fields
        .map((field) => ({ field, score: cachedFieldHitScore(term, fieldText(rec, field)) }))
        .filter((hit) => hit.score > 0 && (!isPhrase || isContinuousScore(hit.score)));
      const hit = usable.length > 0;
      if (query.logic === 'AND' && !hit) {
        allHit = false;
        break;
      }
      if (hit) {
        anyHit = true;
        matchedTerms.push(term);
      }
      // 文本分档分必须先叠加字段权重 / 短语 / 次数系数，再进入 AND 求和或 OR 取最大。
      let weighted = 0;
      for (const item of usable) {
        const text = fieldText(rec, item.field);
        const count = Math.max(1, countOccurrences(normalizeText(term), text));
        weighted = Math.max(weighted, scoreTermField(term, text, item.field, isPhrase, count, item.score));
      }
      termScores.push(weighted);
    }
    if (query.logic === 'AND' && !allHit) continue;
    if (query.logic === 'OR' && terms.length > 0 && !anyHit) continue;

    let textScore = 0;
    if (query.logic === 'AND') {
      textScore = termScores.reduce((sum, score) => sum + score, 0);
    } else {
      const maxScore = termScores.reduce((max, score) => Math.max(max, score), 0);
      textScore = maxScore + Math.max(0, matchedTerms.length - 1) * OR_MATCH_BONUS;
    }

    const fieldScores: Record<HitField, number> = { title: 0, content: 0, tags: 0 };
    for (const { term, isPhrase } of terms) {
      for (const field of fields) {
        const text = fieldText(rec, field);
        const hits = cachedFieldHitScore(term, text);
        if (hits <= 0) continue;
        // 与 F5 的 usable 口径一致：短语只有连续命中才计入字段分与 matchedFields。
        if (isPhrase && !isContinuousScore(hits)) continue;
        const count = Math.max(1, countOccurrences(normalizeText(term), text));
        fieldScores[field] += scoreTermField(term, text, field, isPhrase, count, hits);
      }
    }
    const matchedFields = fields.filter((field) => fieldScores[field] > 0);
    const snippetTerms = matchedTerms.length > 0 ? matchedTerms : terms.map((item) => item.term);
    const snippets: FieldSnippet[] = matchedFields.map((field) => {
      if (field === 'content') {
        const snippet = extractSnippet(entry.content || '', snippetTerms);
        return { field, parts: snippet.parts, raw: snippet.text, offset: snippet.offset };
      }
      const raw = field === 'title' ? (entry.title || '') : (entry.tags || []).join(' ');
      return { field, parts: highlightField(raw, snippetTerms), raw, offset: 0 };
    });
    snippets.sort((a, b) => fieldScores[b.field] - fieldScores[a.field]);
    const fallbackText = (entry.content || '').slice(0, SNIPPET_MAX_LEN);
    const primary: FieldSnippet = snippets[0] || {
      field: 'content',
      parts: highlightField(fallbackText, []),
      raw: fallbackText,
      offset: 0,
    };
    const recency = query.sort === 'relevance' ? recencyFactor(today, entry.date) : RECENCY.else;
    const score = Math.round(textScore * recency / 1000);

    results.push({
      entry,
      score,
      matchedFields,
      snippets,
      primary,
      matchedTerms,
    });
  }

  results.sort((a, b) => {
    if (query.sort === 'newest') {
      const cmp = b.entry.date.localeCompare(a.entry.date);
      if (cmp !== 0) return cmp;
    } else if (query.sort === 'oldest') {
      const cmp = a.entry.date.localeCompare(b.entry.date);
      if (cmp !== 0) return cmp;
    } else {
      if (b.score !== a.score) return b.score - a.score;
      const cmp = b.entry.date.localeCompare(a.entry.date);
      if (cmp !== 0) return cmp;
    }
    const created = (b.entry.created_at || '').localeCompare(a.entry.created_at || '');
    if (created !== 0) return created;
    const title = (a.entry.title || '').localeCompare(b.entry.title || '');
    if (title !== 0) return title;
    return a.entry.id.localeCompare(b.entry.id);
  });

  const total = results.length;
  const start = (page - 1) * pageSize;
  return {
    total,
    items: results.slice(start, start + pageSize),
    hasMore: page * pageSize < total,
    nextPage: page + 1,
  };
}
