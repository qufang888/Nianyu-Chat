import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRetract } from '../hooks/useRetract';
import { tooltipDurationMs } from '../utils/tooltipTiming';
import type { TooltipPlacement, TooltipZone } from '../types';

/**
 * ThemeTooltip — v3.0.59 全局自绘悬浮提示宿主（TitleTooltipHost）。
 *
 * 取代 228 处 `title=` 系统原生 tooltip：源码中统一迁移到 `data-custom-title`，
 * 本组件用事件委托捕获 `mouseover` / `focusin`，延迟显示主题内 portal 提示，
 * 按**真实渲染尺寸**居中于锚点元素下方（不足则翻转到上方）并做视口边界钳制，
 * ESC / 移出 / 滚动即隐藏。动态挂载的 DOM 由 MutationObserver 兜底迁移。
 * `.theme-tooltip` 已登记在 animControl.ts `ctxmenu` 分组，受三档总控。
 *
 * v3.0.57 修复：此前写死 tipW=260 / tipH=80 做居中，而 `.theme-tooltip` 是内容宽度
 * 自适应的（「最小化」「关闭」实际仅 ~50px），导致气泡向左偏移约 100px。现在改为
 * useLayoutEffect 读取真实 offsetWidth/offsetHeight 后同帧定位，首帧不闪跳。
 *
 * v3.0.59 新增：
 * - zone 参数：根据锚点所在 UI 区域设定方向优先级（LEFT_NAV→右、TOP_TOOLBAR→下、
 *   BOTTOM_TOOLBAR→上、RIGHT_PANEL→左、DEFAULT→下→上→左→右）
 * - 箭头元素：CSS ::before 伪元素，向锚点方向指向，统一视觉规范
 * - 最大宽度 240px，内边距 8px/5px，字号 12px/行高 1.4
 * - 同组相邻控件鼠标连续经过时位置稳定，不频繁跳动闪烁
 */
const SHOW_DELAY_MS = 320;
const TOOLTIP_GAP = 8;
const TOOLTIP_EDGE = 8;
/** 区域方向优先级映射 */
const ZONE_PRIORITY: Record<TooltipZone, TooltipPlacement[]> = {
  LEFT_NAV: ['right', 'left', 'top', 'bottom'],
  TOP_TOOLBAR: ['bottom', 'top', 'left', 'right'],
  BOTTOM_TOOLBAR: ['top', 'bottom', 'left', 'right'],
  RIGHT_PANEL: ['left', 'right', 'top', 'bottom'],
  DEFAULT: ['bottom', 'top', 'left', 'right'],
};

export interface AnchorRect {
  left: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

/** v3.0.58：障碍矩形（其它可交互元素的视口坐标），供气泡避让、防止挡住要操作的区域。 */
export interface ObstacleRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface TipState {
  text: string;
  anchor: AnchorRect;
  zone: TooltipZone;
}

/**
 * 按 tooltip 的真实渲染宽高计算锚点位置（纯函数，供行为闸门实测）。
 *
 * v3.0.59 区域方向优先级：根据 zone 确定候选方向的尝试顺序，在备选方向中
 * 做边界钳制和障碍避让。所有候选都被占/越界时回退到原钳制逻辑，保证
 * 气泡始终可见。不传 zone 时使用 DEFAULT 优先级。
 *
 * v3.0.58 障碍避让：传入 obstacles 时，按优先级依次尝试，选中第一个
 * **完整落在视口内且不遮挡任何障碍**的位置。
 *
 * v3.0.58.1 侧向滑动：左/右侧候选除居中外，追加「底边对齐」「顶边对齐」两个纵向滑动档。
 */
export function computeTooltipPosition(
  anchor: AnchorRect,
  tipW: number,
  tipH: number,
  viewW: number,
  viewH: number,
  obstacles?: readonly ObstacleRect[],
  zone: TooltipZone = 'DEFAULT',
): { x: number; y: number; placement: TooltipPlacement } {
  const priority = ZONE_PRIORITY[zone];
  const cx = anchor.left + anchor.width / 2;
  const cy = anchor.top + anchor.height / 2;
  const rightX = anchor.left + anchor.width + TOOLTIP_GAP;
  const leftX = anchor.left - tipW - TOOLTIP_GAP;
  const bottomY = anchor.bottom + TOOLTIP_GAP;
  const topY = anchor.top - tipH - TOOLTIP_GAP;
  const centerX = cx - tipW / 2;
  const centerY = cy - tipH / 2;

  // 按优先级生成候选位置
  const candidates: { x: number; y: number; placement: TooltipPlacement }[] = [];
  for (const placement of priority) {
    switch (placement) {
      case 'bottom':
        candidates.push({ x: centerX, y: bottomY, placement: 'bottom' });
        break;
      case 'top':
        candidates.push({ x: centerX, y: topY, placement: 'top' });
        break;
      case 'left':
        // 左侧居中，以及上下滑动档
        candidates.push({ x: leftX, y: centerY, placement: 'left' });
        candidates.push({ x: leftX, y: bottomY, placement: 'left' });
        candidates.push({ x: leftX, y: topY, placement: 'left' });
        break;
      case 'right':
        // 右侧居中，以及上下滑动档
        candidates.push({ x: rightX, y: centerY, placement: 'right' });
        candidates.push({ x: rightX, y: bottomY, placement: 'right' });
        candidates.push({ x: rightX, y: topY, placement: 'right' });
        break;
    }
  }

  const clampPos = (x: number, y: number) => ({
    x: Math.max(TOOLTIP_EDGE, Math.min(x, viewW - tipW - TOOLTIP_EDGE)),
    y: Math.max(TOOLTIP_EDGE, Math.min(y, viewH - tipH - TOOLTIP_EDGE)),
  });
  const overlapArea = (x: number, y: number): number => {
    let area = 0;
    for (let j = 0; j < (obstacles?.length || 0); j++) {
      const o = obstacles![j];
      const ox = Math.min(x + tipW, o.right) - Math.max(x, o.left);
      const oy = Math.min(y + tipH, o.bottom) - Math.max(y, o.top);
      if (ox > 2 && oy > 2) area += ox * oy;
    }
    return area;
  };
  const inView = (x: number, y: number) =>
    x >= TOOLTIP_EDGE && y >= TOOLTIP_EDGE &&
    x + tipW <= viewW - TOOLTIP_EDGE && y + tipH <= viewH - TOOLTIP_EDGE;

  // 障碍避让：按优先级顺序选第一个完整落在视口内且不遮挡障碍的位置
  if (obstacles && obstacles.length > 0) {
    for (let i = 0; i < candidates.length; i++) {
      const { x: tx, y: ty, placement } = candidates[i];
      if (!inView(tx, ty)) continue;
      if (overlapArea(tx, ty) === 0) return { x: tx, y: ty, placement };
    }
    // v3.0.60（QueueDock 气泡遮挡面板根因）：锚点贴右缘时第一遍候选全部越界或被面板占据，
    // 旧回退直接选「左候选」→ 气泡落在面板正中央挡住内容。现在追加**视口钳制 + 纵向滑动**候选，
    // 仍按 zone 优先级顺序，选第一个完全不遮挡障碍的最近位置（沿锚点一侧上下滑动避开面板）。
    const clamped: { x: number; y: number; placement: TooltipPlacement }[] = [];
    for (const c of candidates) {
      const p = clampPos(c.x, c.y);
      clamped.push({ x: p.x, y: p.y, placement: c.placement });
    }
    // 沿锚点两侧补充纵向滑动档：对齐锚点上/下缘、障碍上下外侧、视口边界
    const sideX = [clampPos(leftX, centerY).x, clampPos(rightX, centerY).x];
    const sideY = [
      anchor.top - TOOLTIP_GAP, anchor.bottom - tipH + TOOLTIP_GAP,
      anchor.top - tipH - TOOLTIP_GAP, anchor.bottom + TOOLTIP_GAP,
      TOOLTIP_EDGE, viewH - tipH - TOOLTIP_EDGE,
    ];
    for (const o of obstacles) {
      sideY.push(o.top - tipH - TOOLTIP_GAP, o.bottom + TOOLTIP_GAP);
    }
    for (const x of sideX) {
      for (const y of sideY) {
        const p = clampPos(x, y);
        clamped.push({ x: p.x, y: p.y, placement: x < cx ? 'left' : 'right' });
      }
    }
    // 在所有无遮挡候选中挑最靠近锚点的一处（尽量贴近锚点但绝不遮挡面板）
    let best: { x: number; y: number; placement: TooltipPlacement } | null = null;
    let bestArea = Number.POSITIVE_INFINITY;
    let bestDist = Number.POSITIVE_INFINITY;
    let bestOrder = Number.POSITIVE_INFINITY;
    for (let i = 0; i < clamped.length; i++) {
      const c = clamped[i];
      const area = overlapArea(c.x, c.y);
      const dist = Math.abs(c.x - (cx - tipW / 2)) + Math.abs(c.y - (cy - tipH / 2));
      if (area < bestArea || (area === bestArea && (dist < bestDist || (dist === bestDist && i < bestOrder)))) {
        best = c; bestArea = area; bestDist = dist; bestOrder = i;
      }
    }
    if (best) return best;
  }

  // 无障碍或所有候选被占：按优先级选第一个完整落在视口内的位置
  for (let i = 0; i < candidates.length; i++) {
    const tx = candidates[i].x;
    const ty = candidates[i].y;
    if (inView(tx, ty)) return { x: tx, y: ty, placement: candidates[i].placement };
  }

  // 回退：原钳制逻辑（下方优先，不足则上方）
  let x = anchor.left + anchor.width / 2 - tipW / 2;
  let y = anchor.bottom + TOOLTIP_GAP;
  if (y + tipH > viewH - TOOLTIP_EDGE) {
    y = anchor.top - tipH - TOOLTIP_GAP;
  }
  x = Math.max(TOOLTIP_EDGE, Math.min(x, viewW - tipW - TOOLTIP_EDGE));
  y = Math.max(TOOLTIP_EDGE, Math.min(y, viewH - tipH - TOOLTIP_EDGE));
  return { x, y, placement: 'bottom' };
}

const TitleTooltipHost: React.FC = () => {
  const [tip, setTip] = useState<TipState | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number; placement: TooltipPlacement } | null>(null);
  const ui = useRetract(tip ? true : null);
  const timerRef = useRef<number | null>(null);
  const dwellTimerRef = useRef<number | null>(null);
  const activeRef = useRef<HTMLElement | null>(null);
  const tipElRef = useRef<HTMLDivElement>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (dwellTimerRef.current !== null) {
      window.clearTimeout(dwellTimerRef.current);
      dwellTimerRef.current = null;
    }
  };
  const hide = () => {
    clearTimer();
    activeRef.current = null;
    setTip(null);
    setPos(null);
  };

  // 真实渲染尺寸 -> 同帧定位（useLayoutEffect 在浏览器绘制前提交，首帧不闪跳）
  useLayoutEffect(() => {
    if (!ui.shown || !tip || !tipElRef.current) return;
    const el = tipElRef.current;
    let obstacles: ObstacleRect[] | undefined;
    try {
      const anchorEl = activeRef.current;
      const rects: ObstacleRect[] = [];
      const nodes = document.querySelectorAll<HTMLElement>(
        'button, a, input, textarea, select, [role="button"], [role="option"], [data-custom-title], [data-zone]'
      );
      nodes.forEach((n) => {
        if (n === anchorEl) return;
        if (anchorEl && (anchorEl.contains(n) || n.contains(anchorEl))) return;
        const r = n.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          rects.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
        }
      });
      obstacles = rects;
    } catch {
      obstacles = undefined;
    }
    const result = computeTooltipPosition(
      tip.anchor,
      el.offsetWidth,
      el.offsetHeight,
      window.innerWidth,
      window.innerHeight,
      obstacles,
      tip.zone,
    );
    setPos({ x: result.x, y: result.y, placement: result.placement });
  }, [tip, ui.shown]);

  // v3.0.60：弹出气泡按字数定时缩回（≤10 字 3s / 11-30 字 7s / >30 字 10s），
  // 缩回走 useRetract 的 popupLinearOut linear 动画，受三档总控 + ctxmenu 分组门控。
  useEffect(() => {
    if (!tip) return;
    if (dwellTimerRef.current !== null) window.clearTimeout(dwellTimerRef.current);
    dwellTimerRef.current = window.setTimeout(() => {
      dwellTimerRef.current = null;
      hide();
    }, tooltipDurationMs(tip.text));
    return () => {
      if (dwellTimerRef.current !== null) {
        window.clearTimeout(dwellTimerRef.current);
        dwellTimerRef.current = null;
      }
    };
    // hide 只依赖稳定 ref/setter，tip 变化即重启停留计时
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tip]);

  useEffect(() => {
    // 把任何动态插入的 title 属性就地迁移，杜绝原生 tooltip
    const migrate = (root: ParentNode) => {
      root.querySelectorAll<HTMLElement>('[title]').forEach((el) => {
        const v = el.getAttribute('title');
        if (v) el.setAttribute('data-custom-title', v);
        el.removeAttribute('title');
      });
    };
    migrate(document);

    const schedule = (el: HTMLElement) => {
      const text = el.getAttribute('data-custom-title') || '';
      if (!text) { hide(); return; }
      clearTimer();
      activeRef.current = el;
      // 从 data-zone 读取区域，默认 DEFAULT
      const zone = (el.getAttribute('data-zone') as TooltipZone) || 'DEFAULT';
      timerRef.current = window.setTimeout(() => {
        const r = el.getBoundingClientRect();
        setPos(null);
        setTip({
          text,
          anchor: { left: r.left, top: r.top, bottom: r.bottom, width: r.width, height: r.height },
          zone,
        });
      }, SHOW_DELAY_MS);
    };

    const onOver = (e: MouseEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.('[data-custom-title], [title]') as HTMLElement | null;
      if (!el) { hide(); return; }
      if (el.hasAttribute('title')) {
        const v = el.getAttribute('title');
        if (v) el.setAttribute('data-custom-title', v);
        el.removeAttribute('title');
      }
      if (el === activeRef.current) return;
      schedule(el);
    };
    const onOut = (e: MouseEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.('[data-custom-title]');
      const next = (e.relatedTarget as HTMLElement | null)?.closest?.('[data-custom-title]');
      if (el && el !== next) hide();
    };
    const onFocusIn = (e: FocusEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.('[data-custom-title], [title]') as HTMLElement | null;
      if (el) schedule(el);
    };
    const onFocusOut = () => hide();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') hide(); };
    const onScroll = () => hide();

    const obs = new MutationObserver((records) => {
      for (const rec of records) {
        if (rec.type === 'attributes' && rec.target instanceof HTMLElement) {
          const el = rec.target;
          if (el.hasAttribute('title')) {
            const v = el.getAttribute('title');
            if (v) el.setAttribute('data-custom-title', v);
            el.removeAttribute('title');
          }
        } else if (rec.type === 'childList') {
          rec.addedNodes.forEach((n) => {
            if (n instanceof HTMLElement) {
              if (n.hasAttribute('title')) {
                const v = n.getAttribute('title');
                if (v) n.setAttribute('data-custom-title', v);
                n.removeAttribute('title');
              }
              migrate(n);
            }
          });
        }
      }
    });
    obs.observe(document.documentElement, {
      subtree: true, childList: true, attributes: true, attributeFilter: ['title'],
    });

    document.addEventListener('mouseover', onOver, true);
    document.addEventListener('mouseout', onOut, true);
    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('focusout', onFocusOut, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      clearTimer();
      obs.disconnect();
      document.removeEventListener('mouseover', onOver, true);
      document.removeEventListener('mouseout', onOut, true);
      document.removeEventListener('focusin', onFocusIn, true);
      document.removeEventListener('focusout', onFocusOut, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  if (!ui.shown || !tip) return null;

  return createPortal(
    <div
      ref={tipElRef}
      className={`theme-tooltip${ui.leaving ? ' leaving' : ''}`}
      role="tooltip"
      data-placement={pos ? pos.placement : 'bottom'}
      style={{
        left: pos ? pos.x : 0,
        top: pos ? pos.y : 0,
        visibility: pos ? 'visible' : 'hidden',
      }}
    >
      <span className="theme-tooltip-arrow" />
      {tip.text}
    </div>,
    document.body
  );
};

export default TitleTooltipHost;
