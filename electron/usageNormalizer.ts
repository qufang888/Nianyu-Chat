/**
 * 念语 v3.0.38 · Provider usage 归一化纯函数层（零 fs / 零 electron 依赖）。
 * ============================================================================
 * 契约来源：docs/v3.0.38-token-rework-design.md 2.5 / 2.9。
 * 核心不变量：
 *   1. total_tokens 优先取供应商权威字段；缺失时按协议公开公式派生并标 _derivedTotal；
 *   2. cached_input_tokens ⊂ input_tokens、reasoning_tokens ⊂ output_tokens，子集绝不重复相加；
 *   3. Anthropic 的 cache_read / cache_creation 与 input 并列，仅在派生 total 时相加；
 *   4. raw_usage 只拷贝数值白名单键，拒绝字符串/对象，防止 prompt 正文泄漏到明文账本；
 *   5. OpenAI / Gemini 流式 usage 是累计式，取最后一个非空块，绝不逐块求和。
 *
 * QA 可直接用 esbuild transpile + new Function 加载本文件（零 Electron mock）。
 */
import type { NormalizedUsage, UsageTokens, UsageSource } from '../src/types';
import { protocolOf, type ProtocolFamily } from './paramCompat';

export type { ProtocolFamily } from './paramCompat';
export { protocolOf };

/** raw_usage 允许的数值白名单键（全部为计数/标记，无文本）。 */
export const RAW_USAGE_WHITELIST = [
  'total_tokens',
  'input_tokens',
  'output_tokens',
  'cached_input_tokens',
  'cache_creation_tokens',
  'reasoning_tokens',
  'legacy_calls',
  '_cumulative',
  '_derivedTotal',
] as const;

/** 别名 → 白名单规范键（同时兼容下划线 / 驼峰 / 各协议原生命名）。 */
const KEY_CANON: Record<string, string> = {
  total_tokens: 'total_tokens', totalTokens: 'total_tokens', totalTokenCount: 'total_tokens', total: 'total_tokens',
  input_tokens: 'input_tokens', inputTokens: 'input_tokens', prompt_tokens: 'input_tokens',
  promptTokens: 'input_tokens', promptTokenCount: 'input_tokens',
  output_tokens: 'output_tokens', outputTokens: 'output_tokens', completion_tokens: 'output_tokens',
  completionTokens: 'output_tokens', candidatesTokenCount: 'output_tokens',
  cached_input_tokens: 'cached_input_tokens', cachedInputTokens: 'cached_input_tokens',
  cached_tokens: 'cached_input_tokens', cachedTokens: 'cached_input_tokens',
  cachedContentTokenCount: 'cached_input_tokens', cache_read_input_tokens: 'cached_input_tokens',
  cacheReadInputTokens: 'cached_input_tokens', cache_read_tokens: 'cached_input_tokens',
  cache_creation_tokens: 'cache_creation_tokens', cacheCreationTokens: 'cache_creation_tokens',
  cache_creation_input_tokens: 'cache_creation_tokens', cacheCreationInputTokens: 'cache_creation_tokens',
  reasoning_tokens: 'reasoning_tokens', reasoningTokens: 'reasoning_tokens',
  thoughtsTokenCount: 'reasoning_tokens', reasoningTokenCount: 'reasoning_tokens',
  legacy_calls: 'legacy_calls', legacyCalls: 'legacy_calls',
  _cumulative: '_cumulative', _derivedTotal: '_derivedTotal',
};

const TOTAL_KEYS = ['total_tokens', 'totalTokens', 'totalTokenCount', 'total'];
const INPUT_KEYS = ['input_tokens', 'inputTokens', 'prompt_tokens', 'promptTokens', 'promptTokenCount'];
const OUTPUT_KEYS = ['output_tokens', 'outputTokens', 'completion_tokens', 'completionTokens', 'candidatesTokenCount'];
const CACHED_KEYS = [
  'cached_input_tokens', 'cachedInputTokens', 'cached_tokens', 'cachedTokens',
  'cachedContentTokenCount', 'cache_read_input_tokens', 'cacheReadInputTokens', 'cache_read_tokens',
];
const CACHE_CREATION_KEYS = [
  'cache_creation_tokens', 'cacheCreationTokens',
  'cache_creation_input_tokens', 'cacheCreationInputTokens',
];
const REASONING_KEYS = [
  'reasoning_tokens', 'reasoningTokens', 'thoughtsTokenCount', 'reasoningTokenCount',
];
const SUMMABLE_KEYS = [
  'total_tokens', 'input_tokens', 'output_tokens',
  'cached_input_tokens', 'cache_creation_tokens', 'reasoning_tokens',
] as const;

export interface NormalizeOptions {
  /** 流式场景传入全部 chunk，rawUsage 为空时自动 pickFinalUsage。 */
  streamChunks?: readonly unknown[];
  /** 显式声明累计式（true）/增量式（false）；缺省继承 pickFinalUsage 的判定。 */
  cumulative?: boolean;
}

/** 仅接受有限数值，字符串 "123" / 对象 / NaN 一律拒绝。 */
function finiteNumber(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

function numOf(obj: unknown, keys: readonly string[]): number | undefined {
  if (!obj || typeof obj !== 'object') return undefined;
  const rec = obj as Record<string, unknown>;
  for (const k of keys) {
    const n = finiteNumber(rec[k]);
    if (n !== undefined) return n;
  }
  return undefined;
}

function nestedNum(obj: unknown, containerKeys: readonly string[], valueKeys: readonly string[]): number | undefined {
  if (!obj || typeof obj !== 'object') return undefined;
  const rec = obj as Record<string, unknown>;
  for (const ck of containerKeys) {
    const n = numOf(rec[ck], valueKeys);
    if (n !== undefined) return n;
  }
  return undefined;
}

/** 判定对象是否含至少一个可识别的 usage 数值字段。 */
function hasUsageNumbers(obj: unknown): boolean {
  return numOf(obj, TOTAL_KEYS) !== undefined
    || numOf(obj, INPUT_KEYS) !== undefined
    || numOf(obj, OUTPUT_KEYS) !== undefined
    || numOf(obj, CACHED_KEYS) !== undefined
    || numOf(obj, CACHE_CREATION_KEYS) !== undefined
    || numOf(obj, REASONING_KEYS) !== undefined
    || nestedNum(obj, ['prompt_tokens_details', 'promptTokensDetails'], ['cached_tokens', 'cachedTokens']) !== undefined
    || nestedNum(obj, ['completion_tokens_details', 'completionTokensDetails'], ['reasoning_tokens', 'reasoningTokens']) !== undefined;
}

/** 从完整响应或裸 usage 对象中取出 usage 容器。 */
function unwrapUsage(raw: unknown, family: ProtocolFamily | 'custom'): unknown {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  if (family === 'gemini') {
    if (rec.usageMetadata && typeof rec.usageMetadata === 'object') return rec.usageMetadata;
  } else {
    if (rec.usage && typeof rec.usage === 'object') return rec.usage;
  }
  if (hasUsageNumbers(rec)) return rec;
  // 兼容把 usageMetadata 放在非 gemini 响应里的兼容网关。
  if (rec.usageMetadata && typeof rec.usageMetadata === 'object') return rec.usageMetadata;
  return null;
}

/** 数值白名单过滤：把任意来源的 usage 键收敛到 RAW_USAGE_WHITELIST。 */
function copyRawUsage(
  sources: readonly unknown[],
  extra?: Record<string, number | undefined>
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const src of sources) {
    if (!src || typeof src !== 'object') continue;
    const rec = src as Record<string, unknown>;
    for (const [k, v] of Object.entries(rec)) {
      const canon = KEY_CANON[k];
      if (!canon || !(RAW_USAGE_WHITELIST as readonly string[]).includes(canon)) continue;
      const n = finiteNumber(v);
      if (n !== undefined) out[canon] = n;
    }
    // 嵌套 details 只映射公开的白名单键，其余字段（如 accepted_prediction_tokens）不落盘。
    const cached = nestedNum(rec, ['prompt_tokens_details', 'promptTokensDetails'], ['cached_tokens', 'cachedTokens']);
    if (cached !== undefined) out.cached_input_tokens = cached;
    const reasoning = nestedNum(rec, ['completion_tokens_details', 'completionTokensDetails'], ['reasoning_tokens', 'reasoningTokens']);
    if (reasoning !== undefined) out.reasoning_tokens = reasoning;
  }
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      const n = finiteNumber(v);
      if (n !== undefined && (RAW_USAGE_WHITELIST as readonly string[]).includes(k)) out[k] = n;
    }
  }
  return out;
}

/**
 * 把协议字符串收敛到 paramCompat.protocolOf 唯一真源。
 * 'custom' / 'unknown' 为显式「未知协议需现场检测累计性」的哨兵，不另造 provider 分支。
 */
function resolveFamily(protocol: unknown): ProtocolFamily | 'custom' {
  if (protocol === 'custom' || protocol === 'unknown') return 'custom';
  if (protocol === 'openai' || protocol === 'anthropic' || protocol === 'gemini') return protocol;
  return protocolOf(typeof protocol === 'string' ? protocol : 'openai');
}

/** 只保留已定义字段，避免 JSONL 中出现 undefined 键或伪 0。 */
function buildTokens(parts: Partial<UsageTokens>): UsageTokens {
  const out: UsageTokens = {};
  for (const k of SUMMABLE_KEYS) {
    const v = parts[k];
    if (v !== undefined) out[k] = v;
  }
  return out;
}

/**
 * 协议族 usage 归一化。
 * @param protocol 协议族（openai/anthropic/gemini）或 provider 字符串（交由 protocolOf 归类）
 * @param rawUsage 原始响应或 usage 对象
 * @param opts 流式 chunk / 累计标记
 */
export function normalizeUsage(
  protocol: ProtocolFamily | string,
  rawUsage: unknown,
  opts: NormalizeOptions = {}
): NormalizedUsage {
  const family = resolveFamily(protocol);
  let sourceRaw = rawUsage;
  if (sourceRaw == null && opts.streamChunks && opts.streamChunks.length > 0) {
    sourceRaw = pickFinalUsage(opts.streamChunks, family);
  }
  const u = unwrapUsage(sourceRaw, family);
  const cumulativeFlag = opts.cumulative !== undefined
    ? (opts.cumulative ? 1 : 0)
    : finiteNumber((sourceRaw as Record<string, unknown> | null)?._cumulative);
  const raw = copyRawUsage([sourceRaw, u], { _cumulative: cumulativeFlag });

  if (!u) {
    return { source: 'missing', available: false, tokens: {}, raw_usage: raw };
  }

  const totalRaw = numOf(u, TOTAL_KEYS);
  const input = numOf(u, INPUT_KEYS);
  const output = numOf(u, OUTPUT_KEYS);
  const cached = numOf(u, CACHED_KEYS)
    ?? nestedNum(u, ['prompt_tokens_details', 'promptTokensDetails'], ['cached_tokens', 'cachedTokens']);
  const cacheCreation = numOf(u, CACHE_CREATION_KEYS);
  const reasoning = numOf(u, REASONING_KEYS)
    ?? nestedNum(u, ['completion_tokens_details', 'completionTokensDetails'], ['reasoning_tokens', 'reasoningTokens']);

  if (totalRaw === undefined && input === undefined && output === undefined
    && cached === undefined && cacheCreation === undefined && reasoning === undefined) {
    return { source: 'missing', available: false, tokens: {}, raw_usage: raw };
  }

  // 有总量无分项：网关仅总量，分项留空；绝不伪造 input/output。
  if (input === undefined && output === undefined && cacheCreation === undefined) {
    const tokens = buildTokens({ total_tokens: totalRaw });
    return {
      source: totalRaw === undefined ? 'missing' : 'gateway_total',
      available: totalRaw !== undefined,
      tokens,
      raw_usage: raw,
    };
  }

  let total = totalRaw;
  let derived = false;
  if (total === undefined) {
    if (family === 'anthropic') {
      // Anthropic 公开公式：input+output+cache_creation+cache_read（cache 与 input 并列）。
      total = (input ?? 0) + (output ?? 0) + (cacheCreation ?? 0) + (cached ?? 0);
      derived = true;
    } else {
      // OpenAI / Gemini 权威 total 缺席时按 input+output 派生；cached/reasoning 为子集不重复加。
      total = (input ?? 0) + (output ?? 0);
      derived = true;
    }
  }
  if (derived) raw._derivedTotal = 1;

  const tokens = buildTokens({
    input_tokens: input,
    output_tokens: output,
    cached_input_tokens: cached,
    cache_creation_tokens: cacheCreation,
    reasoning_tokens: reasoning,
    total_tokens: total,
  });

  const source: UsageSource = 'api';
  const result: NormalizedUsage = {
    source,
    available: true,
    tokens,
    raw_usage: raw,
  };
  if (derived) {
    result._derivedTotal = true;
    result.total_derived = true;
  }
  return result;
}

/** 从单个流式 chunk 中提取有效 usage 容器（可能为 null）。 */
function chunkUsage(chunk: unknown): unknown {
  if (!chunk || typeof chunk !== 'object') return null;
  const rec = chunk as Record<string, unknown>;
  for (const key of ['usage', 'usageMetadata']) {
    const cand = rec[key];
    if (cand && typeof cand === 'object' && hasUsageNumbers(cand)) return cand;
  }
  if (hasUsageNumbers(rec)) return rec;
  return null;
}

/** 读取累计式判定的主指标（优先 total，其次 input+output）。 */
function cumulativeMetric(u: unknown): number {
  const t = numOf(u, TOTAL_KEYS);
  if (t !== undefined) return t;
  const i = numOf(u, INPUT_KEYS);
  const o = numOf(u, OUTPUT_KEYS);
  return (i ?? 0) + (o ?? 0);
}

/**
 * 流式多块 usage 挑选。
 * - OpenAI / Gemini：累计式，取最后一个非空 usage 块并标 _cumulative=1，不逐块相加；
 * - 未知协议：数值单调不减按累计处理，否则按 canonical 分项增量求和并标 _cumulative=0。
 * 返回值仅为原始用法的浅拷贝（或增量求和对象），绝不修改入参 chunk。
 */
export function pickFinalUsage(chunks: readonly unknown[], protocol: ProtocolFamily | string): unknown | null {
  const family = resolveFamily(protocol);
  const usable: unknown[] = [];
  for (const chunk of chunks) {
    const u = chunkUsage(chunk);
    if (u) usable.push(u);
  }
  if (usable.length === 0) return null;

  const last = usable[usable.length - 1] as Record<string, unknown>;
  if (family === 'openai' || family === 'gemini' || usable.length === 1) {
    return { ...last, _cumulative: 1 };
  }

  // 未知协议：检测主指标是否单调不减（允许相等），是则按累计式处理。
  let monotonic = true;
  let prev = cumulativeMetric(usable[0]);
  for (let i = 1; i < usable.length; i++) {
    const cur = cumulativeMetric(usable[i]);
    if (cur < prev) { monotonic = false; break; }
    prev = cur;
  }
  if (monotonic) return { ...last, _cumulative: 1 };

  // 增量式：仅对规范数值键求和，跳过字符串/对象/标记字段。
  const sum: Record<string, number> = { _cumulative: 0 };
  for (const u of usable) {
    const rec = u as Record<string, unknown>;
    for (const [k, v] of Object.entries(rec)) {
      const canon = KEY_CANON[k];
      if (!canon || !(SUMMABLE_KEYS as readonly string[]).includes(canon)) continue;
      const n = finiteNumber(v);
      if (n !== undefined) sum[canon] = (sum[canon] ?? 0) + n;
    }
  }
  return sum;
}

/** CJK / 全角字符 1 token/字符，ASCII 约 0.25 token/字符。 */
function isWideCodePoint(cp: number): boolean {
  return (cp >= 0x1100 && cp <= 0x115f)
    || (cp >= 0x2e80 && cp <= 0x303f)
    || (cp >= 0x3040 && cp <= 0x30ff)
    || (cp >= 0x3400 && cp <= 0x4dbf)
    || (cp >= 0x4e00 && cp <= 0x9fff)
    || (cp >= 0xac00 && cp <= 0xd7af)
    || (cp >= 0xf900 && cp <= 0xfaff)
    || (cp >= 0xfe10 && cp <= 0xfe19)
    || (cp >= 0xfe30 && cp <= 0xfe6f)
    || (cp >= 0xff00 && cp <= 0xff60)
    || (cp >= 0xffe0 && cp <= 0xffe6)
    || (cp >= 0x1f000 && cp <= 0x1ffff)
    || (cp >= 0x20000 && cp <= 0x3fffd);
}

export function weightedTokenCount(text: string): number {
  let weight = 0;
  for (const ch of text) {
    weight += isWideCodePoint(ch.codePointAt(0) ?? 0) ? 1 : 0.25;
  }
  return Math.ceil(weight);
}

/** 序列化消息文本（只取正文/思维链/多模态 text 片段，不带 JSON key 噪声）。 */
export function serializeMessagesForEstimation(messages: readonly unknown[]): string {
  const parts: string[] = [];
  for (const item of messages) {
    if (item == null) continue;
    if (typeof item === 'string') { parts.push(item); continue; }
    if (typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const content = rec.content;
    if (typeof content === 'string') parts.push(content);
    else if (Array.isArray(content)) {
      for (const part of content) {
        if (typeof part === 'string') parts.push(part);
        else if (part && typeof part === 'object') {
          const text = (part as Record<string, unknown>).text;
          if (typeof text === 'string') parts.push(text);
        }
      }
    } else if (content != null) parts.push(JSON.stringify(content));
    if (typeof rec.reasoning === 'string') parts.push(rec.reasoning);
  }
  return parts.join('\n');
}

/** 账本估算器（source='estimated' + estimation_method='cjk4-v1'）。 */
export function estimateUsage(
  messages: readonly unknown[],
  outputText: string
): { tokens: UsageTokens; estimation_method: string } {
  const inputTokens = weightedTokenCount(serializeMessagesForEstimation(messages));
  const outputTokens = weightedTokenCount(typeof outputText === 'string' ? outputText : '');
  return {
    tokens: {
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      total_tokens: inputTokens + outputTokens,
    },
    estimation_method: 'cjk4-v1',
  };
}

/** 历史迁移：仅保留权威 total，绝不伪造 input/output 分项。 */
export function toLegacyUsage(tokenUsed: number): UsageTokens {
  if (typeof tokenUsed !== 'number' || !Number.isFinite(tokenUsed) || tokenUsed < 0) return {};
  return { total_tokens: tokenUsed };
}
