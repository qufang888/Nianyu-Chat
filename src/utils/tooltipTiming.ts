/**
 * 全局弹出气泡停留时长（v3.0.60）单一真源。
 *
 * 硬编码规格（用户明确要求）：
 *   - 文字 ≤10 字：弹出 3 秒后缩回；
 *   - 11–30 字：7 秒后缩回；
 *   - >30 字：10 秒后缩回。
 * 所有弹出气泡（主窗 / 小窗 / 悬浮球独立文档 / 请求队列 / Hint / SelectMenu）统一调用本函数，
 * 缩回动画均为 linear，且归入动画三档总控分组（见 animControl.ts）。
 */
export const TOOLTIP_SHORT_MAX_CHARS = 10;
export const TOOLTIP_MID_MAX_CHARS = 30;
export const TOOLTIP_SHORT_MS = 3000;
export const TOOLTIP_MID_MS = 7000;
export const TOOLTIP_LONG_MS = 10000;

/** 按可见文字长度（Unicode 码点计数）返回停留毫秒数 */
export function tooltipDurationMs(text: string): number {
  const len = Array.from((text || '').trim()).length;
  if (len <= TOOLTIP_SHORT_MAX_CHARS) return TOOLTIP_SHORT_MS;
  if (len <= TOOLTIP_MID_MAX_CHARS) return TOOLTIP_MID_MS;
  return TOOLTIP_LONG_MS;
}
