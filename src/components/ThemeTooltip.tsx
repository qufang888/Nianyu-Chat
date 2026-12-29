import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRetract } from '../hooks/useRetract';
import { useAnimatedReposition } from '../hooks/useAnimatedReposition';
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

  // v3.0.63 BUG-2：左侧导航图标气泡强制在图标右侧，不受主内容区障碍挤压；
  // y 按锚点垂直居中并做视口钳制，placement 恒定 'right'（箭头朝左指向图标）。
  if (zone === 'LEFT_NAV') {
    const x = Math.max(TOOLTIP_EDGE, Math.min(rightX, viewW - tipW - TOOLTIP_EDGE));
    const y = Math.max(TOOLTIP_EDGE, Math.min(centerY, viewH - tipH - TOOLTIP_EDGE));
    return { x, y, placement: 'right' };
  }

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

  // v3.0.62 BUG-5：纵向停靠档（对齐锚点左/右缘），让工具栏按钮的气泡紧贴按钮而不必居中压到相邻控件
  candidates.push(
    { x: anchor.left, y: bottomY, placement: 'bottom' },
    { x: anchor.left + anchor.width - tipW, y: bottomY, placement: 'bottom' },
    { x: anchor.left, y: topY, placement: 'top' },
    { x: anchor.left + anchor.width - tipW, y: topY, placement: 'top' }
  );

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
  /** 气泡中心到锚点中心的欧氏距离（越小越贴近锚点） */
  const anchorDist = (x: number, y: number) =>
    Math.hypot(x + tipW / 2 - cx, y + tipH / 2 - cy);
  /** 与锚点自身重叠面积：气泡绝不可盖住触发它的控件（视口钳制时尤其容易压回锚点上） */
  const anchorOverlap = (x: number, y: number): number => {
    const ox = Math.min(x + tipW, anchor.left + anchor.width) - Math.max(x, anchor.left);
    const oy = Math.min(y + tipH, anchor.bottom) - Math.max(y, anchor.top);
    return ox > 1 && oy > 1 ? ox * oy : 0;
  };

  /**
   * v3.0.62 BUG-5：placement 必须由**最终坐标与锚点的几何关系**推导，
   * 不能沿用候选生成时的名义方向（视口钳制/滑动档可能让实际方位与名义方向相反，
   * 导致箭头朝上但锚点在下方）。
   */
  const derivePlacement = (x: number, y: number): TooltipPlacement => {
    const tx = x + tipW / 2;
    const ty = y + tipH / 2;
    // v3.0.63 BUG-2：先按**实际几何完全分离关系**判定箭头方向。
    // 旧实现先判 y >= anchor.bottom - 2 → 'bottom'，导致气泡明明整体在锚点右侧、
    // 只是底边对齐时箭头却朝上，正好复现「目标在左边、箭头朝上」的错位。
    const sepRight = x >= anchor.left + anchor.width - 2;
    const sepLeft = x + tipW <= anchor.left + 2;
    const sepBottom = y >= anchor.bottom - 2;
    const sepTop = y + tipH <= anchor.top + 2;
    const hSep: TooltipPlacement | null = sepRight ? 'right' : sepLeft ? 'left' : null;
    const vSep: TooltipPlacement | null = sepBottom ? 'bottom' : sepTop ? 'top' : null;
    if (hSep && vSep) {
      // 斜向完全分离：箭头挂在离锚点更近的那条边，取水平/垂直净距较小者
      const hGap = sepRight ? x - (anchor.left + anchor.width) : anchor.left - (x + tipW);
      const vGap = sepBottom ? y - anchor.bottom : anchor.top - (y + tipH);
      return hGap <= vGap ? hSep : vSep;
    }
    if (hSep) return hSep;
    if (vSep) return vSep;
    // 无完全分离（部分重叠 / 视口钳制压近）：按气泡中心与锚点中心的主轴距离择优
    const dx = tx - cx;
    const dy = ty - cy;
    return Math.abs(dy) >= Math.abs(dx) ? (dy >= 0 ? 'bottom' : 'top') : (dx >= 0 ? 'right' : 'left');
  };
  const withPlacement = (x: number, y: number) => ({ x, y, placement: derivePlacement(x, y) });

  // v3.0.62：在同样零遮挡的候选中按「离锚点最近 + 区域方向偏好」打分，
  // 避免候选排序把气泡甩到窗口中间（优先级只作为 ≤36px 的软偏好，距离优先）。
  const priorityOf = (placement: TooltipPlacement) => priority.indexOf(placement);
  const score = (x: number, y: number, placement: TooltipPlacement) =>
    anchorDist(x, y) + Math.min(36, Math.max(0, priorityOf(placement)) * 8);

  // 障碍避让：选完整落在视口内、既盖不到锚点也遮不到障碍、且最贴近锚点的位置
  if (obstacles && obstacles.length > 0) {
    const all = candidates.map((c) => ({ ...c, ...clampPos(c.x, c.y) }));
    let best: { x: number; y: number; placement: TooltipPlacement } | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const c of all) {
      if (!inView(c.x, c.y) || overlapArea(c.x, c.y) > 0 || anchorOverlap(c.x, c.y) > 0) continue;
      const sc = score(c.x, c.y, c.placement);
      if (sc < bestScore) { best = c; bestScore = sc; }
    }
    if (best) return withPlacement(best.x, best.y);
    // v3.0.60（QueueDock 气泡遮挡面板根因）：沿锚点两侧补充纵向滑动档，
    // 按「不盖锚点 → 不遮障碍 → 就近」择优
    const clamped: { x: number; y: number; placement: TooltipPlacement }[] = [...all];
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
    let bestAnchor = Number.POSITIVE_INFINITY;
    let bestArea = Number.POSITIVE_INFINITY;
    let bestSc = Number.POSITIVE_INFINITY;
    for (const c of clamped) {
      const ao = anchorOverlap(c.x, c.y);
      const area = overlapArea(c.x, c.y);
      const sc = score(c.x, c.y, c.placement);
      if (ao < bestAnchor || (ao === bestAnchor && (area < bestArea || (area === bestArea && sc < bestSc)))) {
        best = c; bestAnchor = ao; bestArea = area; bestSc = sc;
      }
    }
    if (best) return withPlacement(best.x, best.y);
  }

  // 无障碍或所有候选被占：在视口内按「不盖锚点 + 就近 + 区域方向偏好」择优
  let best: { x: number; y: number; placement: TooltipPlacement } | null = null;
  let bestAnchor = Number.POSITIVE_INFINITY;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const c of candidates) {
    const p = clampPos(c.x, c.y);
    if (!inView(p.x, p.y)) continue;
    const ao = anchorOverlap(p.x, p.y);
    const sc = score(p.x, p.y, c.placement);
    if (ao < bestAnchor || (ao === bestAnchor && sc < bestScore)) {
      best = { ...c, ...p }; bestAnchor = ao; bestScore = sc;
    }
  }
  if (best) return withPlacement(best.x, best.y);

  // 回退：原钳制逻辑（下方优先，不足则上方）
  let x = anchor.left + anchor.width / 2 - tipW / 2;
  let y = anchor.bottom + TOOLTIP_GAP;
  if (y + tipH > viewH - TOOLTIP_EDGE) {
    y = anchor.top - tipH - TOOLTIP_GAP;
  }
  x = Math.max(TOOLTIP_EDGE, Math.min(x, viewW - tipW - TOOLTIP_EDGE));
  y = Math.max(TOOLTIP_EDGE, Math.min(y, viewH - tipH - TOOLTIP_EDGE));
  return withPlacement(x, y);
}

const TitleTooltipHost: React.FC = () => {
  const [tip, setTip] = useState<TipState | null>(null);
  // v3.0.62：换位置时先播 .leaving linear 缩回，缩回完再更新坐标重播弹出，不瞬移
  const pos = useAnimatedReposition<{ x: number; y: number; placement: TooltipPlacement }>('ctxmenu', 150);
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
    pos.reset();
  };

  // 真实渲染尺寸 -> 同帧定位（useLayoutEffect 在浏览器绘制前提交，首帧不闪跳）
  useLayoutEffect(() => {
    if (!ui.shown || !tip || !tipElRef.current) return;
    const el = tipElRef.current;
    let obstacles: ObstacleRect[] | undefined;
    try {
      const anchorEl = activeRef.current;
      // v3.0.62 BUG-2：同一工具栏/区域内的相邻按钮不视为障碍，否则顶部工具栏
      // 三个小按钮互相把气泡挤到窗口中间。仅避让其它区域的可交互面板/内容。
      const anchorZone = anchorEl?.closest('[data-zone]') || null;
      const rects: ObstacleRect[] = [];
      const nodes = document.querySelectorAll<HTMLElement>(
        'button, a, input, textarea, select, [role="button"], [role="option"], [data-custom-title], [data-zone]'
      );
      nodes.forEach((n) => {
        if (n === anchorEl) return;
        if (anchorEl && (anchorEl.contains(n) || n.contains(anchorEl))) return;
        if (anchorZone && anchorZone.contains(n)) return;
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
    pos.request({ x: result.x, y: result.y, placement: result.placement }, (a, b) =>
      a.x === b.x && a.y === b.y && a.placement === b.placement);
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
      // 从元素自身或最近祖先的 data-zone 读取区域，默认 DEFAULT
      const zone = (el.closest('[data-zone]')?.getAttribute('data-zone') as TooltipZone) || 'DEFAULT';
      timerRef.current = window.setTimeout(() => {
        const r = el.getBoundingClientRect();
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

  // v3.0.63 BUG-2：箭头沿气泡边的落点动态对齐锚点中心（并钳制在气泡内，避免滑出边角），
  // 覆盖停靠档横向滑动 / 视口钳制导致的 50% 固定中心不对准问题。
  const tipW = tipElRef.current?.offsetWidth || 0;
  const tipH = tipElRef.current?.offsetHeight || 0;
  const anchorCx = tip.anchor.left + tip.anchor.width / 2;
  const anchorCy = tip.anchor.top + tip.anchor.height / 2;
  const arrowX = pos.current && tipW > 0
    ? Math.max(12, Math.min(tipW - 12, anchorCx - pos.current.x))
    : null;
  const arrowY = pos.current && tipH > 0
    ? Math.max(12, Math.min(tipH - 12, anchorCy - pos.current.y))
    : null;

  return createPortal(
    <div
      ref={tipElRef}
      className={`theme-tooltip${ui.leaving || pos.leaving ? ' leaving' : ''}`}
      role="tooltip"
      data-placement={pos.current ? pos.current.placement : 'bottom'}
      style={{
        left: pos.current ? pos.current.x : 0,
        top: pos.current ? pos.current.y : 0,
        visibility: pos.current ? 'visible' : 'hidden',
        ...(arrowX !== null ? { '--arrow-x': `${arrowX}px` } as React.CSSProperties : {}),
        ...(arrowY !== null ? { '--arrow-y': `${arrowY}px` } as React.CSSProperties : {}),
      }}
    >
      <span className="theme-tooltip-arrow" />
      {tip.text}
    </div>,
    document.body
  );
};

export default TitleTooltipHost;
