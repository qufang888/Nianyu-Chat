/**
 * 日记标签归一化 · 唯一真源（v3.0.30）
 * ============================================================================
 * 渲染进程与主进程共同 import 本文件，保证「标签怎样才算同一个」只有一套口径。
 * 归一化链路：去首尾空白 → 过滤空串 → 单标签限长 → 按 normalizeText 大小写不敏感去重
 * （保留首次出现的原样）→ 截断到 TAG_MAX_COUNT。
 *
 * TAGS_ENABLED 是降级开关：置 false 时写路径不再落盘任何标签，UI 同步隐藏标签子功能；
 * 其余搜索能力不受影响。
 */
import { normalizeText } from './fuzzySearch';

/** 标签子功能总开关。一处切换即可降级；i18n 键保留不删，避免 10 处键集漂移。 */
export const TAGS_ENABLED = true;

/** 单篇日记最多保留的标签数。 */
export const TAG_MAX_COUNT = 10;

/** 单个标签最大字符数（超出静默截断）。 */
export const TAG_MAX_LEN = 24;

/**
 * 把任意输入归一化为可落盘的标签数组。
 *
 * @param input 任意值；非数组一律视为无标签，数组中的非字符串项静默丢弃。
 * @returns 归一化后的标签数组；旧数据无 tags 时返回 []。
 */
export function normalizeTags(input: unknown): string[] {
  if (!TAGS_ENABLED || !Array.isArray(input)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of input) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const value = trimmed.length > TAG_MAX_LEN ? trimmed.slice(0, TAG_MAX_LEN) : trimmed;
    const key = normalizeText(value);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(value);
    if (out.length >= TAG_MAX_COUNT) break;
  }
  return out;
}
