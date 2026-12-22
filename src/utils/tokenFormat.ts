/**
 * v3.0.33 — 主界面 tokens 显示单位三态循环（纯函数）。
 * v3.0.38 — 追加 Token 来源标识纯函数（formatUsageBadge / usageSourceLabel / usageBucketLabel）。
 *
 * 零依赖：不 import React / Electron / DOM / 任何项目模块，QA 可用 esbuild 真转译执行。
 * 循环顺序：精确（exact）→ 千（k）→ 百万（m）→ 精确。
 * 本模块只负责「数值 → 字符串」与「i18n 占位符替换」，不持有任何 UI 状态。
 */

export type TokenDisplayMode = 'exact' | 'k' | 'm';

/** 与 src/types.ts 的 UsageSource 完全一致（刻意不 import，保持零依赖可真转译）。 */
export type UsageBadgeSource = 'api' | 'gateway_total' | 'estimated' | 'missing' | 'legacy';

/** 归属桶（统计页展示：未归属内部调用 / 已归档会话）。 */
export type UsageBucket = 'unattributed' | 'archived';

/** 五类来源的固定展示顺序（与 UsageSummary.bySource 的键集一致）。 */
export const USAGE_BADGE_SOURCES: readonly UsageBadgeSource[] = [
  'api', 'gateway_total', 'estimated', 'missing', 'legacy',
];

/** 来源 → i18n 键（10 处语言包同步新增，见 translations.ts + locales/*.json）。 */
const SOURCE_I18N_KEYS: Record<UsageBadgeSource, string> = {
  api: 'usage.source.api',
  gateway_total: 'usage.source.gateway_total',
  estimated: 'usage.source.estimated',
  missing: 'usage.source.missing',
  legacy: 'usage.source.legacy',
};

/** 归属桶 → i18n 键。 */
const BUCKET_I18N_KEYS: Record<UsageBucket, string> = {
  unattributed: 'usage.bucket.unattributed',
  archived: 'usage.bucket.archived',
};

/** 当 t() 为 QA 身份函数（直接返回 key）时的中文兜底标签，保证标识永不裸露键名。 */
const SOURCE_FALLBACK_LABELS: Record<UsageBadgeSource, string> = {
  api: '真实',
  gateway_total: '网关总量',
  estimated: '估算',
  missing: '缺失',
  legacy: '历史',
};

const BUCKET_FALLBACK_LABELS: Record<UsageBucket, string> = {
  unattributed: '未归属（内部调用，含于累计总 Token）',
  archived: '已归档（不计入当前统计）',
};

/** 与 useI18n().t 同形的翻译函数（便于纯函数独立测试）。 */
export type TokenTranslateFn = (key: string, vars?: Record<string, string | number>) => string;

/** 循环到下一个显示单位：exact → k → m → exact。 */
export function nextTokenMode(mode: TokenDisplayMode): TokenDisplayMode {
  if (mode === 'exact') return 'k';
  if (mode === 'k') return 'm';
  return 'exact';
}

/**
 * 把单个计数格式化为指定单位。
 * - exact：整数字符串（Math.trunc，不做千分位）。
 * - k：绝对值 ≥ 1000 时保留 1 位小数并加 K；不足 1000 退化为 exact。
 * - m：**始终按百万单位显示**，保留 2 位小数并加 M，不因数值大小退化为 K。
 *   这样常见量级（<1M）下三档输出三个互不相同的字符串，用户点击第三次能看到明确变化。
 * - NaN / ±Infinity 等非有限数归一为 0，负值原样保留符号。
 */
export function formatTokenCount(n: number, mode: TokenDisplayMode): string {
  const value: number = Number.isFinite(n) ? n : 0;
  const magnitude: number = Math.abs(value);
  switch (mode) {
    case 'exact':
      return String(Math.trunc(value));
    case 'k':
      if (magnitude < 1000) return String(Math.trunc(value));
      return `${(value / 1000).toFixed(1)}K`;
    case 'm':
      return `${(value / 1_000_000).toFixed(2)}M`;
    default:
      return String(Math.trunc(value));
  }
}

/**
 * 生成 token-bar 显示文本：沿用既有 `chat.tokenBar` 的 {total}/{global} 占位符，
 * 把格式化后的字符串交给 t() 替换，避免新增 i18n 键（10 处语言包零改动）。
 */
export function formatTokenBar(
  total: number,
  global: number,
  mode: TokenDisplayMode,
  t: TokenTranslateFn
): string {
  return t('chat.tokenBar', {
    total: formatTokenCount(total, mode),
    global: formatTokenCount(global, mode),
  });
}

/**
 * 取得来源的本地化短标签（真实 / 网关总量 / 估算 / 缺失 / 历史）。
 * 供统计页来源分解与逐消息 badge 的 title 复用，零硬编码文案。
 */
export function usageSourceLabel(source: UsageBadgeSource, t: TokenTranslateFn): string {
  const key = SOURCE_I18N_KEYS[source] || SOURCE_I18N_KEYS.api;
  const translated = t(key);
  return translated && translated !== key
    ? translated
    : SOURCE_FALLBACK_LABELS[source] || SOURCE_FALLBACK_LABELS.api;
}

/** 取得归属桶的本地化说明（未归属 / 已归档）。 */
export function usageBucketLabel(bucket: UsageBucket, t: TokenTranslateFn): string {
  const key = BUCKET_I18N_KEYS[bucket] || BUCKET_I18N_KEYS.unattributed;
  const translated = t(key);
  return translated && translated !== key
    ? translated
    : BUCKET_FALLBACK_LABELS[bucket] || BUCKET_FALLBACK_LABELS.unattributed;
}

/**
 * 逐条消息 / 统计来源的 Token 徽标文本（v3.0.38 AC-16）。
 *
 * 口径（互斥，与 UsageSource 一一对应）：
 *   - `api` / `gateway_total`：正常显示按三态单位格式化后的数字，如 `1234` / `1.2K` / `0.00M`；
 *   - `estimated`：估算值加 `~` 前缀与「估算」标识，如 `~1234（估算）`；
 *   - `missing`：缺失一律返回 `—`（绝不填 0）；
 *   - `legacy`：历史迁移值加「历史」标识，如 `1234（历史）`。
 *
 * 注：本函数返回**徽标核心串**，UI 侧可用 `t('chat.tokensUsed', { n: badge })` 包成
 * 「消耗 N tokens」；`missing` 的 `—` 直接单独展示，不套「消耗」文案。
 */
export function formatUsageBadge(
  tokens: number,
  source: UsageBadgeSource,
  mode: TokenDisplayMode,
  t: TokenTranslateFn
): string {
  if (source === 'missing') return '—';
  const count = formatTokenCount(tokens, mode);
  if (source === 'estimated') return `~${count}（${usageSourceLabel('estimated', t)}）`;
  if (source === 'legacy') return `${count}（${usageSourceLabel('legacy', t)}）`;
  return count;
}
