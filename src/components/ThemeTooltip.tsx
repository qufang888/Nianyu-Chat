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
/**
 * v3.0.68：气泡文字与它指向的控件自身可见文字相同 → 视为冗余气泡，不显示。
 * 归一化：去空白 / 变体选择符 / 零宽字符、忽略大小写，并去掉首尾装饰符号（emoji / × / 箭头等）。
 */
export function isRedundantTooltipText(elText: string, tipText: string): boolean {
  const norm = (v: string) =>
    String(v || '')
      .replace(/[\s\uFE0F\u200D\u200B]+/g, '')
      .toLowerCase();
  const trimDeco = (v: string) => v.replace(/^[^\p{L}\p{N}]+/u, '').replace(/[^\p{L}\p{N}]+$/u, '');
  const a = trimDeco(norm(elText));
  const b = trimDeco(norm(tipText));
  if (!a || !b) return false;
  return a === b;
}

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

  // v3.0.64：气泡位置唯一真源 = 「区域固定方向 + 锚点几何」，**彻底移除障碍避让与打分**。
  // 旧版把新出现的弹窗/搜索面板当作障碍，会把标题栏按钮气泡甩到窗口底部几百像素外；
  // 用户硬约束：① 贴近目标（默认 8px 间距）；② 位置固定，不因其它弹窗出现而改变；
  // ③ 箭头方向必须与最终几何一致。obstacles 参数保留仅为兼容既有调用方，不再参与计算。
  void obstacles;
  const FIXED_PLACEMENT: Record<TooltipZone, TooltipPlacement> = {
    LEFT_NAV: 'right',       // 左侧导航图标 → 图标右侧
    TOP_TOOLBAR: 'bottom',   // 顶部工具栏（含主窗最小化/最大化/关闭）→ 按钮正下方
    BOTTOM_TOOLBAR: 'top',   // 底部工具栏 → 按钮正上方
    RIGHT_PANEL: 'left',     // 右侧面板 → 锚点左侧
    DEFAULT: 'bottom',       // 默认 → 锚点正下方，不足时按 priority 翻转
  };
  const clampPos = (x: number, y: number) => ({
    x: Math.max(TOOLTIP_EDGE, Math.min(x, Math.max(TOOLTIP_EDGE, viewW - tipW - TOOLTIP_EDGE))),
    y: Math.max(TOOLTIP_EDGE, Math.min(y, Math.max(TOOLTIP_EDGE, viewH - tipH - TOOLTIP_EDGE))),
  });
  /** 按最终坐标与锚点的几何分离关系推导箭头方向（斜向取净距较小边） */
  const derivePlacement = (x: number, y: number): TooltipPlacement => {
    const sepRight = x >= anchor.left + anchor.width - 2;
    const sepLeft = x + tipW <= anchor.left + 2;
    const sepBottom = y >= anchor.bottom - 2;
    const sepTop = y + tipH <= anchor.top + 2;
    const hSep: TooltipPlacement | null = sepRight ? 'right' : sepLeft ? 'left' : null;
    const vSep: TooltipPlacement | null = sepBottom ? 'bottom' : sepTop ? 'top' : null;
    if (hSep && vSep) {
      const hGap = sepRight ? x - (anchor.left + anchor.width) : anchor.left - (x + tipW);
      const vGap = sepBottom ? y - anchor.bottom : anchor.top - (y + tipH);
      return hGap <= vGap ? hSep : vSep;
    }
    if (hSep) return hSep;
    if (vSep) return vSep;
    const dx = x + tipW / 2 - cx;
    const dy = y + tipH / 2 - cy;
    return Math.abs(dy) >= Math.abs(dx) ? (dy >= 0 ? 'bottom' : 'top') : (dx >= 0 ? 'right' : 'left');
  };
  const candidateFor = (p: TooltipPlacement) => {
    switch (p) {
      case 'bottom': return { x: centerX, y: bottomY };
      case 'top': return { x: centerX, y: topY };
      case 'left': return { x: leftX, y: centerY };
      case 'right': return { x: rightX, y: centerY };
    }
  };

  // v3.0.68：先按候选方向「原始几何」尝试 —— 该方向放得下（在保留边距的视口内）才采用；
  // 放不下就换优先级里的下一个方向（真正翻转，如底部放不下 → 翻到上方），
  // 只有所有方向都放不下时才做钳制兜底。
  // 旧实现先 clampPos 再判 fits —— clamp 后的结果永远"在视口内"，导致翻转分支从不生效：
  // 菜单靠底部的行（如「其他操作」里的跟随人物模型行）气泡会被钳到视口底边、压在行上，
  // 视觉上气泡位置与指向目标差异很大。
  const order: TooltipPlacement[] = [FIXED_PLACEMENT[zone]];
  for (const p of priority) if (!order.includes(p)) order.push(p);
  const clampX = (v: number) => Math.max(TOOLTIP_EDGE, Math.min(v, Math.max(TOOLTIP_EDGE, viewW - tipW - TOOLTIP_EDGE)));
  const clampYv = (v: number) => Math.max(TOOLTIP_EDGE, Math.min(v, Math.max(TOOLTIP_EDGE, viewH - tipH - TOOLTIP_EDGE)));
  /** 候选方向的可放置位置（垂直于弹出方向做居中钳制，弹出方向保持原始间距）与是否放得下 */
  const placeFor = (p: TooltipPlacement): { x: number; y: number; ok: boolean } => {
    if (p === 'bottom') {
      const y = bottomY;
      return { x: clampX(centerX), y, ok: y >= TOOLTIP_EDGE && y + tipH <= viewH - TOOLTIP_EDGE };
    }
    if (p === 'top') {
      const y = topY;
      return { x: clampX(centerX), y, ok: y >= TOOLTIP_EDGE && y + tipH <= viewH - TOOLTIP_EDGE };
    }
    if (p === 'left') {
      const x = leftX;
      return { x, y: clampYv(centerY), ok: x >= TOOLTIP_EDGE && x + tipW <= viewW - TOOLTIP_EDGE };
    }
    const x = rightX;
    return { x, y: clampYv(centerY), ok: x >= TOOLTIP_EDGE && x + tipW <= viewW - TOOLTIP_EDGE };
  };
  for (const p of order) {
    const c = placeFor(p);
    if (c.ok) return { x: c.x, y: c.y, placement: derivePlacement(c.x, c.y) };
  }
  // 所有方向都放不下（极小视口 / 超大气泡）：按顺序取钳制后不遮住锚点的第一个候选，否则首个候选
  const coversAnchor = (x: number, y: number) =>
    x < anchor.left + anchor.width && x + tipW > anchor.left &&
    y < anchor.bottom && y + tipH > anchor.top;
  for (const p of order) {
    const raw = candidateFor(p);
    const pos = clampPos(raw.x, raw.y);
    if (!coversAnchor(pos.x, pos.y)) return { ...pos, placement: derivePlacement(pos.x, pos.y) };
  }
  const first = candidateFor(order[0]);
  const fallback = clampPos(first.x, first.y);
  return { ...fallback, placement: derivePlacement(fallback.x, fallback.y) };
}

const TitleTooltipHost: React.FC = () => {
  const [tip, setTip] = useState<TipState | null>(null);
  // v3.0.66：缩回期间继续渲染最后一次的气泡内容与坐标。
  // 旧实现 hide() 立即 setTip(null) + pos.reset()，渲染守卫 `!tip` 直接卸载 DOM ——
  // useRetract 的 .leaving 缩回动画**从未真正播出**（全软件 data-custom-title 气泡
  // 都是「瞬间消失」）。现在 hide 只置空 tip，渲染走 lastTipRef；pos 保持当前坐标
  // 淡出，重新弹出时由 schedule 的 fresh-show 分支 reset，保证仍从锚点原位弹出。
  const tipRef = useRef<TipState | null>(null);
  tipRef.current = tip;
  const lastTipRef = useRef<TipState | null>(null);
  if (tip) lastTipRef.current = tip;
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
    // v3.0.66：只清 tip（渲染走 lastTipRef + ui.leaving），不再 pos.reset() ——
    // 缩回动画需要沿用当前坐标淡出；下次全新弹出时由 schedule 分支 reset。
    setTip(null);
  };

  // 真实渲染尺寸 -> 同帧定位（useLayoutEffect 在浏览器绘制前提交，首帧不闪跳）
  useLayoutEffect(() => {
    if (!ui.shown || !tip || !tipElRef.current) return;
    const el = tipElRef.current;
    // v3.0.64：不再收集任何障碍。气泡位置只由锚点 + 区域固定方向决定，
    // 新弹窗/搜索面板出现绝不改变同一按钮的气泡位置（用户硬约束「位置固定」）。
    const result = computeTooltipPosition(
      tip.anchor,
      el.offsetWidth,
      el.offsetHeight,
      window.innerWidth,
      window.innerHeight,
      undefined,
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
      // v3.0.68：气泡文字与目标控件自身可见文字相同 → 冗余气泡直接不弹（等同删除）；
      // 但被 CSS 截断（省略号）的文本例外——此时气泡承担「显示完整文本」的职责，不算冗余。
      const ownText = (el.innerText ?? el.textContent ?? '').trim();
      const truncated = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
      if (!truncated && isRedundantTooltipText(ownText, text)) { hide(); return; }
      clearTimer();
      activeRef.current = el;
      // 从元素自身或最近祖先的 data-zone 读取区域，默认 DEFAULT
      const zone = (el.closest('[data-zone]')?.getAttribute('data-zone') as TooltipZone) || 'DEFAULT';
      timerRef.current = window.setTimeout(() => {
        const r = el.getBoundingClientRect();
        // v3.0.66：全新一次弹出（上一条气泡已关闭或缩回中）先清掉旧定位缓存，
        // 保证气泡仍从锚点原位 linear 弹出（hide 不再 reset，重开职责移到这里）。
        if (!tipRef.current) pos.reset();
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

  if (!ui.shown) return null;
  // v3.0.66：缩回期间（tip 已置空、ui.leaving=true）继续渲染最后一次的气泡内容
  const visibleTip = tip ?? lastTipRef.current;
  if (!visibleTip) return null;

  // v3.0.63 BUG-2：箭头沿气泡边的落点动态对齐锚点中心（并钳制在气泡内，避免滑出边角），
  // 覆盖停靠档横向滑动 / 视口钳制导致的 50% 固定中心不对准问题。
  const tipW = tipElRef.current?.offsetWidth || 0;
  const tipH = tipElRef.current?.offsetHeight || 0;
  const anchorCx = visibleTip.anchor.left + visibleTip.anchor.width / 2;
  const anchorCy = visibleTip.anchor.top + visibleTip.anchor.height / 2;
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
      {visibleTip.text}
    </div>,
    document.body
  );
};

export default TitleTooltipHost;
