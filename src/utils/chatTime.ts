// 微信式聊天时间显示 —— 统一纯函数核心（v3.0.30 新增）
// ============================================================================
// 设计要点：
//   1. 主窗 ChatWindow 与小窗 MiniChat 共用同一份决定逻辑，消除两处重复实现。
//   2. shouldShowTime **只看时间戳差，不看发送者**：与微信一致，同一时间窗口内的
//      连续消息（无论 AI/用户谁发）只显示一次时间。
//   3. 阈值集中在此模块（默认 5 分钟，选项 1/5/10/30/60），不散落硬编码；
//      组件从 settings.chatTimeGroupMinutes 读取，改设置后重渲染即刻重算历史与实时消息。
//   4. 时间组件位置/布局/视觉完全不变：仍在头像下方 44px 列（.msg-time-above），
//      文本恒为 locale 无关的 24h HH:mm（不超 44px 宽度契约）。
//   5. 日期分隔线按自然日计算，返回语义片段供 UI 走 i18n 10 处语言。
import type { ChatMessage } from '../types';

// ===== 硬编码常量（同步登记 硬编码清单.md）=====
export const CHAT_TIME_DEFAULT_MINUTES = 5;
export const CHAT_TIME_OPTIONS_MINUTES = [1, 5, 10, 30, 60] as const;
export const CHAT_TIME_MINUTE_MS = 60_000;
export const CHAT_TIME_DAY_MS = 86_400_000;

export type DateSeparatorKind = 'today' | 'yesterday' | 'monthDay' | 'fullDate';

export interface DateSeparatorParts {
  kind: DateSeparatorKind;
  year: number;
  month: number;
  day: number;
}

/** 用户配置的分钟数 → 合法阈值（毫秒）；非法值回退默认 5 分钟 */
export function normalizeChatTimeMinutes(minutes?: number | null): number {
  const n = Number(minutes);
  if (!Number.isFinite(n) || n <= 0) return CHAT_TIME_DEFAULT_MINUTES;
  return (CHAT_TIME_OPTIONS_MINUTES as readonly number[]).includes(n)
    ? n
    : CHAT_TIME_DEFAULT_MINUTES;
}

export function chatTimeThresholdMs(minutes?: number | null): number {
  return normalizeChatTimeMinutes(minutes) * CHAT_TIME_MINUTE_MS;
}

/** 24 小时制 HH:mm（与 locale 无关，恒 5 字符，满足 44px 宽度契约） */
export function formatClock(ts: string | number | Date | null | undefined): string | null {
  const d = toTimestamp(ts);
  if (d === null) return null;
  const date = new Date(d);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

/** 统一时间戳解析；无效值返回 null，绝不产生 NaN 传播 */
export function toTimestamp(ts: string | number | Date | null | undefined): number | null {
  if (ts === null || ts === undefined || ts === '') return null;
  const n = ts instanceof Date ? ts.getTime() : new Date(ts).getTime();
  return Number.isFinite(n) ? n : null;
}

/**
 * 是否显示时间标签：只看时间戳，不看发送者。
 * 首条消息（prevTs 无效）恒显示；之后仅当与上一条时间差 ≥ thresholdMs 时显示。
 * 使用绝对差以兼容分页加载或轻微时钟回拨，保证稳定顺序下结果可复现。
 */
export function shouldShowTime(
  prevTs: string | number | Date | null | undefined,
  curTs: string | number | Date | null | undefined,
  thresholdMs: number = chatTimeThresholdMs()
): boolean {
  const cur = toTimestamp(curTs);
  if (cur === null) return false;
  const prev = toTimestamp(prevTs);
  if (prev === null) return true;
  const threshold = Number.isFinite(thresholdMs) && thresholdMs >= 0 ? thresholdMs : chatTimeThresholdMs();
  return Math.abs(cur - prev) >= threshold;
}

/** 逐条消息计算是否显示时间（按传入顺序，不重排消息；分页/相同时间戳用稳定顺序） */
export function computeTimeGroups(
  messages: readonly Pick<ChatMessage, 'timestamp'>[],
  thresholdMs: number = chatTimeThresholdMs()
): boolean[] {
  const out: boolean[] = [];
  let prevTs: string | number | Date | null | undefined = null;
  for (const m of messages || []) {
    out.push(shouldShowTime(prevTs, m?.timestamp, thresholdMs));
    // 用上一条有效时间戳作为比较基准，避免坏时间戳导致整组显示错乱
    if (toTimestamp(m?.timestamp) !== null) prevTs = m.timestamp;
  }
  return out;
}

function startOfLocalDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** 日期分隔线语义片段（供 UI 走 i18n：today / yesterday / monthDay / fullDate） */
export function dateSeparatorParts(
  ts: string | number | Date | null | undefined,
  now: string | number | Date = new Date()
): DateSeparatorParts | null {
  const cur = toTimestamp(ts);
  const base = toTimestamp(now);
  if (cur === null || base === null) return null;
  const d = new Date(cur);
  const n = new Date(base);
  const diffDays = Math.round((startOfLocalDay(n) - startOfLocalDay(d)) / CHAT_TIME_DAY_MS);
  const year = d.getFullYear();
  const month = d.getMonth() + 1;
  const day = d.getDate();
  if (diffDays === 0) return { kind: 'today', year, month, day };
  if (diffDays === 1) return { kind: 'yesterday', year, month, day };
  if (year === n.getFullYear()) return { kind: 'monthDay', year, month, day };
  return { kind: 'fullDate', year, month, day };
}

/** 日期分隔线文案（null | '今天' | '昨天' | 'M月D日' | 'YYYY年M月D日'） */
export function dateSeparator(
  ts: string | number | Date | null | undefined,
  now: string | number | Date = new Date()
): string | null {
  const p = dateSeparatorParts(ts, now);
  if (!p) return null;
  switch (p.kind) {
    case 'today': return '今天';
    case 'yesterday': return '昨天';
    case 'monthDay': return `${p.month}月${p.day}日`;
    case 'fullDate': return `${p.year}年${p.month}月${p.day}日`;
  }
}

/** 逐条消息计算日期分隔线；仅当与上一条的「自然日」不同才给出分隔片段 */
export function computeDateSeparators(
  messages: readonly Pick<ChatMessage, 'timestamp'>[],
  now: string | number | Date = new Date()
): (DateSeparatorParts | null)[] {
  const out: (DateSeparatorParts | null)[] = [];
  let prevDayKey = '';
  for (const m of messages || []) {
    const parts = dateSeparatorParts(m?.timestamp, now);
    if (!parts) {
      out.push(null);
      continue;
    }
    const key = `${parts.year}-${parts.month}-${parts.day}`;
    out.push(key === prevDayKey ? null : parts);
    prevDayKey = key;
  }
  return out;
}

/** 供 UI 按 i18n 渲染日期分隔线（不出现中文硬编码） */
export function formatDateSeparatorParts(
  parts: DateSeparatorParts | null,
  t: (key: string, vars?: Record<string, string | number>) => string
): string | null {
  if (!parts) return null;
  switch (parts.kind) {
    case 'today': return t('chatTime.today');
    case 'yesterday': return t('chatTime.yesterday');
    case 'monthDay': return t('chatTime.monthDay', { month: parts.month, day: parts.day });
    case 'fullDate': return t('chatTime.fullDate', { year: parts.year, month: parts.month, day: parts.day });
  }
}
