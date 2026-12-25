/**
 * v3.0.60 T03：Tooltip 请求队列
 *
 * 职责：
 * 1. 请求队列：多个 tooltip 请求按顺序处理，避免闪烁/抢占
 * 2. 去重：相同内容 + 相同目标元素的请求合并
 * 3. 优先级：高优先级请求可插队（如错误提示）
 * 4. 边界检测：自动检测 tooltip 是否超出视口，并修正定位
 * 5. 自动定位修正：根据可用空间选择上/下/左/右 placement
 */

export type TooltipPlacement = 'top' | 'bottom' | 'left' | 'right';

export interface TooltipRequest {
  id: string;
  content: string;
  target: HTMLElement | null;
  placement: TooltipPlacement;
  priority: 'low' | 'normal' | 'high';
  offsetX: number;
  offsetY: number;
  ts: number;
}

export interface TooltipState {
  visible: boolean;
  content: string;
  left: number;
  top: number;
  placement: TooltipPlacement;
}

/** 队列条目（带优先级排序） */
interface QueueEntry extends TooltipRequest {}

/** 当前显示的 tooltip 状态 */
let currentState: TooltipState = {
  visible: false,
  content: '',
  left: 0,
  top: 0,
  placement: 'top',
};

/** 请求队列（按优先级 + 时间戳排序） */
const queue: QueueEntry[] = [];

/** 当前显示的请求 id（用于去重） */
let showingId: string | null = null;

/** 订阅者回调 */
const subscribers = new Set<(state: TooltipState) => void>();

/** 生成唯一 id */
let idSeq = 0;
function nextId(): string {
  return `tt-${Date.now()}-${++idSeq}`;
}

/** 通知所有订阅者 */
function notify(): void {
  subscribers.forEach((cb) => cb({ ...currentState }));
}

/**
 * 计算 tooltip 位置，自动修正超出视口的情况
 */
function computePosition(
  target: HTMLElement | null,
  placement: TooltipPlacement,
  offsetX: number,
  offsetY: number,
  contentWidth: number,
  contentHeight: number
): { left: number; top: number; placement: TooltipPlacement } {
  if (!target) {
    return { left: offsetX, top: offsetY, placement };
  }

  const rect = target.getBoundingClientRect();
  const viewportW = window.innerWidth;
  const viewportH = window.innerHeight;
  const margin = 8;

  // 候选位置及其计算
  const candidates: Array<{ placement: TooltipPlacement; left: number; top: number }> = [
    {
      placement: 'top',
      left: rect.left + rect.width / 2 - contentWidth / 2 + offsetX,
      top: rect.top - contentHeight - offsetY,
    },
    {
      placement: 'bottom',
      left: rect.left + rect.width / 2 - contentWidth / 2 + offsetX,
      top: rect.bottom + offsetY,
    },
    {
      placement: 'left',
      left: rect.left - contentWidth - offsetX,
      top: rect.top + rect.height / 2 - contentHeight / 2 + offsetY,
    },
    {
      placement: 'right',
      left: rect.right + offsetX,
      top: rect.top + rect.height / 2 - contentHeight / 2 + offsetY,
    },
  ];

  // 优先使用请求的 placement，如果超出视口则尝试其他位置
  const preferred = candidates.find((c) => c.placement === placement);
  const ordered = preferred
    ? [preferred, ...candidates.filter((c) => c.placement !== placement)]
    : candidates;

  for (const cand of ordered) {
    if (
      cand.left >= margin &&
      cand.left + contentWidth <= viewportW - margin &&
      cand.top >= margin &&
      cand.top + contentHeight <= viewportH - margin
    ) {
      return { left: cand.left, top: cand.top, placement: cand.placement };
    }
  }

  // 所有位置都超出，回退到 preferred，但限制在视口内
  const fallback = preferred || candidates[0];
  let left = Math.max(margin, Math.min(fallback.left, viewportW - contentWidth - margin));
  let top = Math.max(margin, Math.min(fallback.top, viewportH - contentHeight - margin));
  return { left, top, placement: fallback.placement };
}

/**
 * 提交一个 tooltip 请求
 * @returns 取消函数（调用后从队列移除该请求，若正在显示则隐藏）
 */
export function requestTooltip(
  content: string,
  target: HTMLElement | null,
  opts?: {
    placement?: TooltipPlacement;
    priority?: 'low' | 'normal' | 'high';
    offsetX?: number;
    offsetY?: number;
  }
): () => void {
  const id = nextId();
  const entry: QueueEntry = {
    id,
    content,
    target,
    placement: opts?.placement ?? 'top',
    priority: opts?.priority ?? 'normal',
    offsetX: opts?.offsetX ?? 0,
    offsetY: opts?.offsetY ?? 0,
    ts: Date.now(),
  };

  // 去重：若同一内容同一目标已在队列，更新而不重复
  const existingIdx = queue.findIndex((q) => q.content === content && q.target === target);
  if (existingIdx >= 0) {
    queue[existingIdx] = entry;
  } else {
    queue.push(entry);
    // 按优先级排序：high > normal > low，相同优先级按时间戳
    const prioRank = { high: 0, normal: 1, low: 2 };
    queue.sort((a, b) => prioRank[a.priority] - prioRank[b.priority] || a.ts - b.ts);
  }

  // 如果当前没有显示任何 tooltip，立即显示队列头
  if (!currentState.visible) {
    processQueue();
  }

  // 返回取消函数
  return () => {
    const idx = queue.findIndex((q) => q.id === id);
    if (idx >= 0) {
      queue.splice(idx, 1);
      if (showingId === id) {
        hideTooltip();
        processQueue();
      }
    }
  };
}

/** 处理队列：显示下一个请求 */
function processQueue(): void {
  // 清理无效条目（target 已从 DOM 移除）
  const validQueue = queue.filter((q) => {
    if (!q.target) return true;
    return document.body.contains(q.target);
  });
  queue.length = 0;
  queue.push(...validQueue);

  if (queue.length === 0) {
    hideTooltip();
    return;
  }

  const next = queue[0];
  showingId = next.id;

  // 测量 tooltip 内容尺寸（用临时元素）
  const measureEl = document.createElement('div');
  measureEl.style.position = 'fixed';
  measureEl.style.visibility = 'hidden';
  measureEl.style.pointerEvents = 'none';
  measureEl.style.whiteSpace = 'nowrap';
  measureEl.textContent = next.content;
  document.body.appendChild(measureEl);
  const { width: contentWidth, height: contentHeight } = measureEl.getBoundingClientRect();
  document.body.removeChild(measureEl);

  const pos = computePosition(
    next.target,
    next.placement,
    next.offsetX,
    next.offsetY,
    contentWidth,
    contentHeight
  );

  currentState = {
    visible: true,
    content: next.content,
    left: pos.left,
    top: pos.top,
    placement: pos.placement,
  };
  notify();
}

/** 隐藏当前 tooltip，并处理队列中的下一个 */
function hideTooltip(): void {
  currentState = { visible: false, content: '', left: 0, top: 0, placement: 'top' };
  showingId = null;
  notify();
  // 短暂延迟后处理下一个（避免连续显隐闪烁）
  setTimeout(() => processQueue(), 100);
}

/**
 * 强制隐藏当前 tooltip（不处理队列，用于快速关闭）
 */
export function hideTooltipImmediate(): void {
  currentState = { visible: false, content: '', left: 0, top: 0, placement: 'top' };
  showingId = null;
  notify();
}

/**
 * 订阅 tooltip 状态变更
 * @returns 取消订阅函数
 */
export function subscribeTooltip(cb: (state: TooltipState) => void): () => void {
  subscribers.add(cb);
  // 立即推送当前状态
  cb({ ...currentState });
  return () => {
    subscribers.delete(cb);
  };
}

/** 获取当前状态（只读） */
export function getTooltipState(): TooltipState {
  return { ...currentState };
}

/** 清空队列并隐藏 */
export function clearTooltipQueue(): void {
  queue.length = 0;
  hideTooltipImmediate();
}
