import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRetract } from '../hooks/useRetract';

/**
 * ThemeTooltip — v3.0.56 全局自绘悬浮提示宿主（TitleTooltipHost）。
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
 */
const SHOW_DELAY_MS = 320;
const TOOLTIP_GAP = 8;
const TOOLTIP_EDGE = 8;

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
}

/**
 * 按 tooltip 的真实渲染宽高计算锚点居中位置（纯函数，供行为闸门实测）。
 *
 * v3.0.58 障碍避让：传入 obstacles（其它可交互元素矩形）时，按「正下方（默认）→ 正上方 →
 * 右侧 → 左侧」依次尝试，选中第一个**完整落在视口内且不遮挡任何障碍**的位置——修复侧边栏导航
 * 图标气泡盖住下一个图标、列表头按钮气泡盖住搜索框等「挡住要操作区域」问题。所有候选都被占/越界
 * 时回退到原钳制逻辑，保证气泡始终可见。不传 obstacles（或为空）时行为与 v3.0.57 完全一致。
 *
 * v3.0.58.1 侧向滑动：左/右侧候选除居中外，追加「底边对齐」「顶边对齐」两个纵向滑动档
 * （实测场景：通讯录图标右侧居中位被列表搜索框占据 → 下滑一档落入空白区，不再回退盖住下一个图标）。
 */
export function computeTooltipPosition(
  anchor: AnchorRect,
  tipW: number,
  tipH: number,
  viewW: number,
  viewH: number,
  obstacles?: readonly ObstacleRect[]
): { x: number; y: number } {
  if (obstacles && obstacles.length > 0) {
    const cx = anchor.left + anchor.width / 2;
    const cy = anchor.top + anchor.height / 2;
    const rightX = anchor.left + anchor.width + TOOLTIP_GAP;
    const leftX = anchor.left - tipW - TOOLTIP_GAP;
    const candidates = [
      { x: cx - tipW / 2, y: anchor.bottom + TOOLTIP_GAP },
      { x: cx - tipW / 2, y: anchor.top - tipH - TOOLTIP_GAP },
      { x: rightX, y: cy - tipH / 2 },
      { x: rightX, y: anchor.bottom + TOOLTIP_GAP },
      { x: rightX, y: anchor.top - tipH - TOOLTIP_GAP },
      { x: leftX, y: cy - tipH / 2 },
      { x: leftX, y: anchor.bottom + TOOLTIP_GAP },
      { x: leftX, y: anchor.top - tipH - TOOLTIP_GAP },
    ];
    for (let i = 0; i < candidates.length; i++) {
      const tx = candidates[i].x;
      const ty = candidates[i].y;
      if (tx < TOOLTIP_EDGE || ty < TOOLTIP_EDGE ||
          tx + tipW > viewW - TOOLTIP_EDGE || ty + tipH > viewH - TOOLTIP_EDGE) continue;
      let covered = false;
      for (let j = 0; j < obstacles.length; j++) {
        const o = obstacles[j];
        if (Math.min(tx + tipW, o.right) - Math.max(tx, o.left) > 2 &&
            Math.min(ty + tipH, o.bottom) - Math.max(ty, o.top) > 2) { covered = true; break; }
      }
      if (!covered) return { x: tx, y: ty };
    }
  }
  let x = anchor.left + anchor.width / 2 - tipW / 2;
  let y = anchor.bottom + TOOLTIP_GAP;
  if (y + tipH > viewH - TOOLTIP_EDGE) {
    y = anchor.top - tipH - TOOLTIP_GAP;
  }
  x = Math.max(TOOLTIP_EDGE, Math.min(x, viewW - tipW - TOOLTIP_EDGE));
  y = Math.max(TOOLTIP_EDGE, Math.min(y, viewH - tipH - TOOLTIP_EDGE));
  return { x, y };
}

const TitleTooltipHost: React.FC = () => {
  const [tip, setTip] = useState<TipState | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const ui = useRetract(tip ? true : null);
  const timerRef = useRef<number | null>(null);
  const activeRef = useRef<HTMLElement | null>(null);
  const tipElRef = useRef<HTMLDivElement>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };
  const hide = () => {
    clearTimer();
    activeRef.current = null;
    setTip(null);
    setPos(null);
  };

  // 真实渲染尺寸 -> 同帧定位（useLayoutEffect 在浏览器绘制前提交，首帧不闪跳）
  // 依赖必须包含 ui.shown：useRetract 的 shown 在下一帧才置 true，div 此时才挂载；
  // 若只依赖 tip，首轮 ref 为空直接 return，挂载后不再重算，pos 永远为 null（气泡隐藏在 0,0）。
  // v3.0.58：同时收集其它可交互元素矩形作为障碍，让气泡避让、不挡住要操作的区域。
  useLayoutEffect(() => {
    if (!ui.shown || !tip || !tipElRef.current) return;
    const el = tipElRef.current;
    let obstacles: ObstacleRect[] | undefined;
    try {
      const anchorEl = activeRef.current;
      const rects: ObstacleRect[] = [];
      const nodes = document.querySelectorAll<HTMLElement>(
        'button, a, input, textarea, select, [role="button"], [role="option"], [data-custom-title]'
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
    setPos(computeTooltipPosition(tip.anchor, el.offsetWidth, el.offsetHeight, window.innerWidth, window.innerHeight, obstacles));
  }, [tip, ui.shown]);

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
      timerRef.current = window.setTimeout(() => {
        const r = el.getBoundingClientRect();
        setPos(null);
        setTip({
          text,
          anchor: { left: r.left, top: r.top, bottom: r.bottom, width: r.width, height: r.height },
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
      style={{
        left: pos ? pos.x : 0,
        top: pos ? pos.y : 0,
        visibility: pos ? 'visible' : 'hidden',
      }}
    >{tip.text}</div>,
    document.body
  );
};

export default TitleTooltipHost;
