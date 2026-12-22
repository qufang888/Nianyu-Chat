/**
 * v3.0.31 T04：最大化标题栏拖动还原的纯函数逻辑（无 React / 无 electron 依赖）。
 * 渲染层与主进程共用同一套坐标与阈值口径，便于 QA 直接执行行为级断言。
 *
 * 硬编码值（改动需同步 硬编码清单.md）：
 * - MAX_DRAG_THRESHOLD_PX = 3：超过该像素距离才判定为拖动，避免与单击/双击冲突；
 * - DBLCLICK_SUPPRESS_MS = 300：拖动还原后抑制紧随 dblclick 的时间窗；
 * - MIN_VISIBLE_WIDTH = 100：还原窗口至少保留的可见宽度。
 */

export const MAX_DRAG_THRESHOLD_PX = 3;
export const DBLCLICK_SUPPRESS_MS = 300;
export const MIN_VISIBLE_WIDTH = 100;

/** 把值限制在 0~1。 */
export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** 通用区间钳制。 */
export function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), high);
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * 抓取点相对最大化窗口的比例。screenX/screenY 与 window.screenX/screenY、
 * outerWidth/outerHeight 同为 DIP 屏幕坐标，不做手工 DPI 乘法。
 */
export function computeGrabRatio(
  screenX: number,
  screenY: number,
  windowX: number,
  windowY: number,
  outerWidth: number,
  outerHeight: number
): { ratioX: number; ratioY: number } {
  return {
    ratioX: clamp01((screenX - windowX) / Math.max(1, outerWidth)),
    ratioY: clamp01((screenY - windowY) / Math.max(1, outerHeight)),
  };
}

/** 移动距离是否超过拖动阈值（3px）。 */
export function shouldBeginRestore(
  startX: number,
  startY: number,
  currentX: number,
  currentY: number
): boolean {
  return Math.hypot(currentX - startX, currentY - startY) > MAX_DRAG_THRESHOLD_PX;
}

/**
 * 还原后第一帧窗口左上角：按抓取比例保持抓取点不跳，并钳制到目标显示器工作区。
 */
export function computeFirstFrame(
  screenX: number,
  screenY: number,
  ratioX: number,
  ratioY: number,
  normalBounds: Rect,
  workArea: Rect
): { x: number; y: number } {
  const x = clamp(
    Math.round(screenX - clamp01(ratioX) * normalBounds.width),
    workArea.x,
    workArea.x + Math.max(0, workArea.width - MIN_VISIBLE_WIDTH)
  );
  const y = clamp(
    Math.round(screenY - clamp01(ratioY) * normalBounds.height),
    workArea.y,
    workArea.y + Math.max(0, workArea.height - 1)
  );
  return { x, y };
}

/** 首帧确定后，后续 mousemove 的抓取偏移（1:1 跟手）。 */
export function computeDragOffset(
  currentX: number,
  currentY: number,
  firstFrame: { x: number; y: number }
): { x: number; y: number } {
  return { x: currentX - firstFrame.x, y: currentY - firstFrame.y };
}

/** 拖动还原后的 300ms 内，dblclick 视为同一次手势并抑制。 */
export function isDblClickSuppressed(now: number, suppressUntil: number): boolean {
  return now < suppressUntil;
}
