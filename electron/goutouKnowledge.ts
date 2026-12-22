// 狗头军师专属知识库（v3.0.30 新增）——导入/解析/分段/分类/倒排索引/按需检索/来源追踪
// ============================================================================
// 隔离原则：**所有索引键与检索 key 都含 scope**（global / role:<roleId> / chat:<chatKey>），
// 不同角色/插件/会话之间绝不串库。落盘走 userData/goutou-knowledge.json + secureStore 加密，
// 与 skills.json、store.json、goutou-profiles.json 物理隔离。
// 纯函数（parseKnowledgeDocument / buildInvertedIndex / searchKnowledge / ...）零 I/O，
// 可被 scripts/verify-goutou-knowledge.mjs 真转译后直接断言。
import { app } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { readText, writeText } from './secureStore';

// ===== 硬编码常量（同步登记 硬编码清单.md）=====
export const GOUTOU_KNOWLEDGE_STORE_FILE = 'goutou-knowledge.json';
export const GOUTOU_KNOWLEDGE_MAX_FILE_CHARS = 200_000; // 单份导入文本上限
export const GOUTOU_KNOWLEDGE_CHUNK_CHARS = 600; // 单段字符上限
export const GOUTOU_KNOWLEDGE_MIN_CHUNK_CHARS = 40; // 相邻短段合并阈值
export const GOUTOU_KNOWLEDGE_MAX_DOCS = 120; // 单 scope 最大文档数
export const GOUTOU_KNOWLEDGE_TOP_K = 3; // 默认按需检索 top-k
export const GOUTOU_KNOWLEDGE_ALLOWED_EXTS = ['txt', 'md', 'markdown', 'json'] as const;
export const GOUTOU_KNOWLEDGE_VERSION = 1;

export type KnowledgeFormat = 'text' | 'markdown' | 'json';
export type KnowledgeCategory = 'knowledge' | 'practical' | 'profile' | 'general';
export type KnowledgeErrorCategory = 'empty' | 'format' | 'too_large' | 'too_many' | 'scope_mismatch' | 'not_found' | 'io' | 'unknown';

export interface KnowledgeError {
  code: string;
  category: KnowledgeErrorCategory;
  message: string;
}

export interface KnowledgeChunk {
  id: string; // `${scope}::${docId}::${segment}`
  docId: string;
  scope: string;
  fileName: string;
  segment: number; // 段号（1-based）
  category: KnowledgeCategory;
  tags: string[];
  content: string;
  chars: number;
  /** 来源追踪：文件名 + 段号 */
  source: string;
}

export interface KnowledgeDoc {
  id: string;
  scope: string;
  fileName: string;
  format: KnowledgeFormat;
  category: KnowledgeCategory;
  tags: string[];
  chunks: KnowledgeChunk[];
  createdAt: string;
  size: number;
}

export interface KnowledgeStore {
  version: number;
  docs: KnowledgeDoc[];
  /** 倒排索引：key = `${scope}::${token}` → chunkId[] */
  index: Record<string, string[]>;
}

export interface KnowledgeSearchResult {
  chunks: KnowledgeChunk[];
  scores: Record<string, number>;
  diagnostics: string[];
  queryTokens: string[];
}

export interface KnowledgeSearchOptions {
  topK?: number;
  category?: KnowledgeCategory;
  tags?: string[];
}

/** 规范化 scope：global / role:<roleId> / chat:<chatKey>，避免跨角色/插件污染 */
export function normalizeKnowledgeScope(scope?: string, roleId?: string, chatKey?: string): string {
  const s = String(scope || 'global').trim().toLowerCase();
  if (s.startsWith('role:')) return s;
  if (s.startsWith('chat:')) return s;
  if (s === 'role' && roleId) return `role:${roleId}`;
  if (s === 'chat' && chatKey) return `chat:${chatKey}`;
  if (s === 'role' || s === 'chat') return 'global'; // 缺绑定目标时退化为 global，绝不跨 scope
  return 'global';
}

export function classifyKnowledgeError(code: string): KnowledgeErrorCategory {
  const c = String(code || '').toLowerCase();
  if (c.includes('empty')) return 'empty';
  if (c.includes('format') || c.includes('ext') || c.includes('json')) return 'format';
  if (c.includes('large')) return 'too_large';
  if (c.includes('many')) return 'too_many';
  if (c.includes('scope')) return 'scope_mismatch';
  if (c.includes('not_found')) return 'not_found';
  if (c.includes('io')) return 'io';
  return 'unknown';
}

function makeError(code: string, message: string): KnowledgeError {
  return { code, category: classifyKnowledgeError(code), message };
}

/** 中文逐字 + 英文/数字词分词（与 src/utils/tagExtract 等保持同一思路，无外部依赖） */
export function tokenizeKnowledge(text: string): string[] {
  const out = new Set<string>();
  const s = String(text || '').toLowerCase();
  for (const m of s.matchAll(/[a-z0-9_]{2,}/g)) out.add(m[0]);
  for (const m of s.matchAll(/[\u3400-\u9fff]/g)) out.add(m[0]);
  return [...out];
}

/** 依文件扩展名与内容推断分类；支持文件名目录提示（knowledge/、practical/、profile/） */
export function inferCategory(fileName: string, explicit?: string): KnowledgeCategory {
  const e = String(explicit || '').trim().toLowerCase();
  if (e === 'knowledge' || e === 'practical' || e === 'profile' || e === 'general') return e;
  const lower = String(fileName || '').toLowerCase();
  if (lower.includes('practical') || lower.includes('实战') || lower.includes('话术')) return 'practical';
  if (lower.includes('profile') || lower.includes('档案')) return 'profile';
  if (lower.includes('knowledge') || lower.includes('知识')) return 'knowledge';
  return 'general';
}

/** 将文本切成段落（保留段号、限制单段字符数、合并过短相邻段） */
export function splitIntoChunks(text: string): string[] {
  const normalized = String(text || '').replace(/\r\n?/g, '\n').trim();
  if (!normalized) return [];
  const paragraphs = normalized
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const pieces: string[] = [];
  for (const p of paragraphs) {
    if (p.length <= GOUTOU_KNOWLEDGE_CHUNK_CHARS) {
      pieces.push(p);
      continue;
    }
    // 长段按字符硬切，避免截断丢失
    for (let i = 0; i < p.length; i += GOUTOU_KNOWLEDGE_CHUNK_CHARS) {
      pieces.push(p.slice(i, i + GOUTOU_KNOWLEDGE_CHUNK_CHARS));
    }
  }
  // 合并过短相邻段，减少碎片
  const merged: string[] = [];
  for (const p of pieces) {
    const last = merged[merged.length - 1];
    if (last && (last.length < GOUTOU_KNOWLEDGE_MIN_CHUNK_CHARS || p.length < GOUTOU_KNOWLEDGE_MIN_CHUNK_CHARS) &&
        last.length + p.length + 1 <= GOUTOU_KNOWLEDGE_CHUNK_CHARS) {
      merged[merged.length - 1] = `${last}\n${p}`;
    } else {
      merged.push(p);
    }
  }
  return merged;
}

/** 从文本提取标签：#标签、行首「标签：a、b」与 JSON tags 字段 */
export function extractTags(text: string, fileName: string): string[] {
  const out = new Set<string>();
  for (const m of String(text || '').matchAll(/(?:^|[\s\n])#([\u4e00-\u9fffA-Za-z0-9_-]{1,20})/g)) out.add(m[1]);
  for (const m of String(text || '').matchAll(/^标签\s*[:：]\s*([^\n]+)/gm)) {
    for (const t of m[1].split(/[、,，\s]+/)) if (t.trim()) out.add(t.trim().slice(0, 20));
  }
  for (const m of String(fileName || '').matchAll(/[\u4e00-\u9fffA-Za-z0-9_-]{2,20}/g)) {
    if (!/^(txt|md|markdown|json)$/i.test(m[0])) out.add(m[0]);
  }
  return [...out].slice(0, 24);
}

/**
 * 解析导入资料：支持 .txt/.md/.markdown/.json。
 * JSON 支持三种形态：字符串数组、{content/text}、{chunks:[{content,category,tags,title}]} 或数组对象。
 * 所有片段都记录 scope + fileName + 段号，绝不跨 scope 复用 id。
 */
export function parseKnowledgeDocument(
  raw: string,
  fileName: string,
  scope = 'global',
  docId?: string
): { ok: true; doc: KnowledgeDoc } | { ok: false; error: KnowledgeError } {
  const cleanScope = normalizeKnowledgeScope(scope);
  const rawName = String(fileName || '').trim().replace(/[\\/]+/g, '/');
  const cleanName = rawName.split('/').pop() || '未命名.txt';
  const ext = cleanName.split('.').pop()?.toLowerCase() || '';
  if (!(GOUTOU_KNOWLEDGE_ALLOWED_EXTS as readonly string[]).includes(ext as any)) {
    return { ok: false, error: makeError('errUnsupportedFormat', `不支持的知识库格式：.${ext || '(无)'}（仅 txt/md/json）`) };
  }
  const text = String(raw || '');
  if (!text.trim()) return { ok: false, error: makeError('errEmptyKnowledge', '导入内容为空') };
  if (text.length > GOUTOU_KNOWLEDGE_MAX_FILE_CHARS) {
    return { ok: false, error: makeError('errKnowledgeTooLarge', `资料超过 ${GOUTOU_KNOWLEDGE_MAX_FILE_CHARS} 字符上限`) };
  }

  const format: KnowledgeFormat = ext === 'json' ? 'json' : ext === 'txt' ? 'text' : 'markdown';
  const id = docId || `gk_${cleanScope.replace(/[^a-zA-Z0-9_-]/g, '_')}_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e6).toString(36)}`;
  const createdAt = new Date().toISOString();
  let category = inferCategory(rawName);
  let tags: string[] = [];
  let segments: { content: string; category?: string; tags?: string[]; title?: string }[] = [];

  if (format === 'json') {
    let data: any;
    try {
      data = JSON.parse(text);
    } catch {
      return { ok: false, error: makeError('errInvalidKnowledgeJson', 'JSON 资料解析失败') };
    }
    if (typeof data === 'string') {
      segments = splitIntoChunks(data).map((content) => ({ content }));
    } else if (Array.isArray(data)) {
      segments = data.map((item) => typeof item === 'string'
        ? { content: item }
        : { content: String(item?.content || item?.text || ''), category: item?.category, tags: Array.isArray(item?.tags) ? item.tags.map(String) : undefined, title: item?.title });
      if (!Array.isArray(data) || data.length === 0) return { ok: false, error: makeError('errEmptyKnowledge', 'JSON 资料为空') };
    } else if (data && typeof data === 'object') {
      category = inferCategory(rawName, data.category);
      tags = Array.isArray(data.tags) ? data.tags.map(String).slice(0, 24) : [];
      if (Array.isArray(data.chunks)) {
        segments = data.chunks.map((c: any) => typeof c === 'string'
          ? { content: c }
          : { content: String(c?.content || c?.text || ''), category: c?.category, tags: Array.isArray(c?.tags) ? c.tags.map(String) : undefined, title: c?.title });
      } else {
        segments = splitIntoChunks(String(data.content || data.text || '')).map((content) => ({ content }));
      }
    } else {
      return { ok: false, error: makeError('errUnsupportedFormat', 'JSON 资料结构不支持') };
    }
    if (typeof data === 'object' && data && !Array.isArray(data) && typeof data.category === 'string') {
      category = inferCategory(rawName, data.category);
    }
  } else {
    category = inferCategory(rawName);
    tags = extractTags(text, cleanName);
    segments = splitIntoChunks(text).map((content) => ({ content }));
  }

  const chunks: KnowledgeChunk[] = [];
  let segmentNo = 0;
  for (const seg of segments) {
    const content = String(seg.content || '').trim();
    if (!content) continue;
    segmentNo += 1;
    const segCategory = inferCategory(rawName, seg.category) === 'general' ? category : inferCategory(rawName, seg.category);
    const segTags = [...new Set([...tags, ...(seg.tags || []), ...(seg.title ? [seg.title.slice(0, 20)] : [])])].slice(0, 24);
    chunks.push({
      id: `${cleanScope}::${id}::${segmentNo}`,
      docId: id,
      scope: cleanScope,
      fileName: cleanName,
      segment: segmentNo,
      category: segCategory,
      tags: segTags,
      content,
      chars: content.length,
      source: `${cleanName}#段${segmentNo}`,
    });
  }
  if (!chunks.length) return { ok: false, error: makeError('errEmptyKnowledge', '资料解析后没有有效段落') };
  const doc: KnowledgeDoc = {
    id,
    scope: cleanScope,
    fileName: cleanName,
    format,
    category,
    tags,
    chunks,
    createdAt,
    size: text.length,
  };
  return { ok: true, doc };
}

/** 构建含 scope 前缀的倒排索引（中文逐字 + 英文词） */
export function buildInvertedIndex(docs: KnowledgeDoc[]): Record<string, string[]> {
  const index: Record<string, string[]> = {};
  for (const doc of Array.isArray(docs) ? docs : []) {
    const scope = normalizeKnowledgeScope(doc.scope);
    for (const chunk of doc.chunks || []) {
      const tokens = new Set([
        ...tokenizeKnowledge(chunk.fileName),
        ...tokenizeKnowledge(chunk.tags.join(' ')),
        ...tokenizeKnowledge(chunk.content),
      ]);
      for (const token of tokens) {
        const key = `${scope}::${token}`;
        if (!index[key]) index[key] = [];
        if (!index[key].includes(chunk.id)) index[key].push(chunk.id);
      }
    }
  }
  return index;
}

export function emptyKnowledgeStore(): KnowledgeStore {
  return { version: GOUTOU_KNOWLEDGE_VERSION, docs: [], index: {} };
}

export function rebuildKnowledgeIndex(store: KnowledgeStore): KnowledgeStore {
  return { ...store, version: GOUTOU_KNOWLEDGE_VERSION, index: buildInvertedIndex(store.docs || []) };
}

/** 按需检索：只查询精确 scope 的倒排键，按命中词数 + 标题/标签加权取 top-k */
export function searchKnowledge(
  store: KnowledgeStore,
  scope: string,
  query: string,
  opts: KnowledgeSearchOptions = {}
): KnowledgeSearchResult {
  const cleanScope = normalizeKnowledgeScope(scope);
  const topK = Math.max(1, Math.min(opts.topK ?? GOUTOU_KNOWLEDGE_TOP_K, 8));
  const queryTokens = tokenizeKnowledge(query);
  const index = store?.index || {};
  const chunkById = new Map<string, KnowledgeChunk>();
  for (const doc of store?.docs || []) {
    if (normalizeKnowledgeScope(doc.scope) !== cleanScope) continue;
    for (const chunk of doc.chunks || []) {
      if (opts.category && chunk.category !== opts.category) continue;
      if (opts.tags?.length && !opts.tags.some((t) => chunk.tags.includes(t))) continue;
      chunkById.set(chunk.id, chunk);
    }
  }
  const scores: Record<string, number> = {};
  const diagnostics: string[] = [];
  if (!queryTokens.length) {
    diagnostics.push('空查询：不执行检索');
    return { chunks: [], scores, diagnostics, queryTokens };
  }
  for (const token of queryTokens) {
    const hits = index[`${cleanScope}::${token}`] || [];
    for (const id of hits) {
      if (!chunkById.has(id)) continue;
      scores[id] = (scores[id] || 0) + 1;
    }
  }
  // 加权：路径/标签命中额外加分，避免长段靠篇幅刷分
  for (const [id, chunk] of chunkById) {
    const pathText = `${chunk.fileName} ${chunk.tags.join(' ')}`.toLowerCase();
    const boost = queryTokens.filter((t) => pathText.includes(t)).length;
    if (boost > 0) scores[id] = (scores[id] || 0) + boost * 2;
  }
  const ranked = Object.entries(scores)
    .filter(([, s]) => s > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, topK)
    .map(([id]) => chunkById.get(id)!)
    .filter(Boolean);
  if (!ranked.length) diagnostics.push(`scope=${cleanScope} 下未检索到与查询匹配的片段`);
  return { chunks: ranked, scores, diagnostics, queryTokens };
}

/** 格式化检索结果：始终带来源（文件名 + 段号）与相关度，便于解释与引用 */
export function formatKnowledgeHits(result: KnowledgeSearchResult): string {
  if (!result.chunks.length) return '（知识库未检索到相关片段）';
  return result.chunks
    .map((c, i) => `[${i + 1}] 来源：${c.source}｜分类：${c.category}｜标签：${c.tags.join('、') || '无'}｜相关度：${result.scores[c.id] || 0}\n${c.content}`)
    .join('\n\n');
}

export function summarizeKnowledgeStore(store: KnowledgeStore, scope?: string): {
  docCount: number;
  chunkCount: number;
  categories: Record<string, number>;
  indexKeys: number;
} {
  const cleanScope = scope ? normalizeKnowledgeScope(scope) : '';
  const docs = (store?.docs || []).filter((d) => !cleanScope || normalizeKnowledgeScope(d.scope) === cleanScope);
  const categories: Record<string, number> = {};
  let chunkCount = 0;
  for (const d of docs) {
    chunkCount += (d.chunks || []).length;
    categories[d.category] = (categories[d.category] || 0) + 1;
  }
  const indexKeys = Object.keys(store?.index || {}).filter((k) => !cleanScope || k.startsWith(`${cleanScope}::`)).length;
  return { docCount: docs.length, chunkCount, categories, indexKeys };
}

// ==================== 主进程存储（独立加密文件 goutou-knowledge.json）====================
let storePath = '';
let store: KnowledgeStore = emptyKnowledgeStore();
let loaded = false;

function file(): string {
  if (!storePath) storePath = path.join(app.getPath('userData'), GOUTOU_KNOWLEDGE_STORE_FILE);
  return storePath;
}

function normalizeOnLoad(raw: any): KnowledgeStore {
  const docs = Array.isArray(raw?.docs)
    ? raw.docs.filter((d: any) => d && typeof d.id === 'string' && Array.isArray(d.chunks))
    : [];
  const base: KnowledgeStore = { version: GOUTOU_KNOWLEDGE_VERSION, docs, index: {} };
  return rebuildKnowledgeIndex(base);
}

export function loadKnowledgeStore(): KnowledgeStore {
  try {
    const p = file();
    store = fs.existsSync(p) ? normalizeOnLoad(JSON.parse(readText(p))) : emptyKnowledgeStore();
  } catch {
    store = emptyKnowledgeStore();
  }
  loaded = true;
  return store;
}

function ensureLoaded(): KnowledgeStore {
  if (!loaded) loadKnowledgeStore();
  return store;
}

export function flushKnowledgeStore(): void {
  try {
    writeText(file(), JSON.stringify(store, null, 2));
  } catch {
    /* 落盘失败不打断主流程，错误在调用点归类 */
  }
}

export function importKnowledge(
  raw: string,
  fileName: string,
  scope = 'global'
): { ok: boolean; doc?: KnowledgeDoc; error?: KnowledgeError } {
  const cur = ensureLoaded();
  const cleanScope = normalizeKnowledgeScope(scope);
  const count = cur.docs.filter((d) => normalizeKnowledgeScope(d.scope) === cleanScope).length;
  if (count >= GOUTOU_KNOWLEDGE_MAX_DOCS) {
    return { ok: false, error: makeError('errKnowledgeTooMany', `当前作用域最多保存 ${GOUTOU_KNOWLEDGE_MAX_DOCS} 份资料`) };
  }
  const parsed = parseKnowledgeDocument(raw, fileName, cleanScope);
  if (!parsed.ok) return parsed;
  // 同名同 scope 覆盖更新（重建索引时旧片段自动移除）
  const idx = cur.docs.findIndex((d) => normalizeKnowledgeScope(d.scope) === cleanScope && d.fileName === parsed.doc.fileName);
  if (idx >= 0) {
    parsed.doc.id = cur.docs[idx].id;
    parsed.doc.chunks = parsed.doc.chunks.map((c) => ({ ...c, id: `${cleanScope}::${parsed.doc.id}::${c.segment}`, docId: parsed.doc.id }));
    cur.docs[idx] = parsed.doc;
  } else {
    cur.docs.push(parsed.doc);
  }
  const rebuilt = rebuildKnowledgeIndex(cur);
  store = rebuilt;
  flushKnowledgeStore();
  return { ok: true, doc: parsed.doc };
}

export function deleteKnowledgeDoc(docId: string, scope = 'global'): boolean {
  const cur = ensureLoaded();
  const cleanScope = normalizeKnowledgeScope(scope);
  const target = cur.docs.find((d) => d.id === docId);
  if (!target || normalizeKnowledgeScope(target.scope) !== cleanScope) return false; // 严格隔离
  cur.docs = cur.docs.filter((d) => d.id !== docId);
  store = rebuildKnowledgeIndex(cur);
  flushKnowledgeStore();
  return true;
}

export function clearKnowledgeScope(scope = 'global'): boolean {
  const cur = ensureLoaded();
  const cleanScope = normalizeKnowledgeScope(scope);
  const before = cur.docs.length;
  cur.docs = cur.docs.filter((d) => normalizeKnowledgeScope(d.scope) !== cleanScope);
  if (cur.docs.length === before) return false;
  store = rebuildKnowledgeIndex(cur);
  flushKnowledgeStore();
  return true;
}

export function rebuildKnowledgeIndexOnDisk(): KnowledgeStore {
  store = rebuildKnowledgeIndex(ensureLoaded());
  flushKnowledgeStore();
  return store;
}

export function listKnowledgeDocs(scope = 'global'): KnowledgeDoc[] {
  const cleanScope = normalizeKnowledgeScope(scope);
  return [...ensureLoaded().docs.filter((d) => normalizeKnowledgeScope(d.scope) === cleanScope)];
}

export function searchKnowledgeInStore(scope: string, query: string, topK?: number): KnowledgeSearchResult {
  return searchKnowledge(ensureLoaded(), scope, query, { topK });
}

export function knowledgeStoreSummary(scope?: string) {
  return summarizeKnowledgeStore(ensureLoaded(), scope);
}

/** 供自测脚本注入临时目录（生产代码不调用） */
export function setKnowledgeStorePathForTest(p: string): void {
  storePath = p;
  loaded = false;
  store = emptyKnowledgeStore();
}
