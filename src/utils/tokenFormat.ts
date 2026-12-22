/**
 * v3.0.33 — 主界面 tokens 显示单位三态循环（纯函数）。
 *
 * 零依赖：不 import React / Electron / DOM，QA 可用 esbuild 真转译执行。
 * 循环顺序：精确（exact）→ 千（k）→ 百万（m）→ 精确。
 * 本模块只负责「数值 → 字符串」与「i18n 占位符替换」，不持有任何 UI 状态。
 */

export type TokenDisplayMode = 'exact' | 'k' | 'm';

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

/** 与 useI18n().t 同形的翻译函数（便于纯函数独立测试）。 */
export type TokenTranslateFn = (key: string, vars?: Record<string, string | number>) => string;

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
