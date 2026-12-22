/**
 * 设置搜索历史 · localStorage 薄封装（v3.0.31）。
 *
 * 与 diarySearchHistory.ts 同构：只存关键词字符串数组，不存正文/查询结果、不上传。
 * storage 可注入，便于 QA 用 Map 假存储做行为级断言；无 window 时安全降级为内存 Map。
 */
export const HISTORY_KEY = 'nianyu.settings.search.history';
/** 全部历史上限。 */
export const HISTORY_MAX = 20;
/** 搜索框聚焦时展示的最近条数。 */
export const RECENT_MAX = 5;

export interface StorageLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

const memory = new Map<string, string>();
const memoryStorage: StorageLike = {
  getItem: (key) => (memory.has(key) ? (memory.get(key) as string) : null),
  setItem: (key, value) => { memory.set(key, value); },
};

function resolveStorage(storage?: StorageLike): StorageLike {
  if (storage) return storage;
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {
    /* 隐私模式 / 禁用 storage 时静默降级 */
  }
  return memoryStorage;
}

function read(storage?: StorageLike): string[] {
  try {
    const raw = resolveStorage(storage).getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, HISTORY_MAX);
  } catch {
    return [];
  }
}

function write(list: string[], storage?: StorageLike): string[] {
  try {
    resolveStorage(storage).setItem(HISTORY_KEY, JSON.stringify(list));
  } catch {
    /* 写入失败不影响当前会话内的搜索能力 */
  }
  return list;
}

/** 读取历史；最新在前，最多 HISTORY_MAX 条。 */
export function loadHistory(storage?: StorageLike): string[] {
  return read(storage);
}

/** 最近 RECENT_MAX 条（搜索框聚焦时的默认展示）。 */
export function recent(storage?: StorageLike): string[] {
  return read(storage).slice(0, RECENT_MAX);
}

/** 提交关键词：去空白、去重顶置、上限截断。空词不改变历史。 */
export function pushHistory(term: string, storage?: StorageLike): string[] {
  const value = (term || '').trim();
  if (!value) return read(storage);
  const current = read(storage).filter((item) => item !== value);
  return write([value, ...current].slice(0, HISTORY_MAX), storage);
}

/** 删除单条历史。 */
export function removeHistory(term: string, storage?: StorageLike): string[] {
  const value = (term || '').trim();
  return write(read(storage).filter((item) => item !== value), storage);
}

/** 清空全部历史。 */
export function clearHistory(storage?: StorageLike): string[] {
  return write([], storage);
}
