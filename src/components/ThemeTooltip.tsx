import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRetract } from '../hooks/useRetract';

/**
 * ThemeTooltip — v3.0.56 全局自绘悬浮提示宿主（TitleTooltipHost）。
 *
 * 取代 228 处 `title=` 系统原生 tooltip：源码中统一迁移到 `data-custom-title`，
 * 本组件用事件委托捕获 `mouseover` / `focusin` / `mousemove`，延迟显示主题内
 * portal 提示，跟随指针/锚点并做视口边界防溢出，ESC / 移出 / 滚动即隐藏。
 * 动态挂载的 DOM 由 MutationObserver 兜底：若出现 `title` 则即时迁为
 * `data-custom-title` 并移除原生属性，确保运行时 `[title]` 恒为 0。
 * `.theme-tooltip` 已登记在 animControl.ts `ctxmenu` 分组，受三档总控。
 */
const SHOW_DELAY_MS = 320;

interface TipState {
  text: string;
  x: number;
  y: number;
}

const TitleTooltipHost: React.FC = () => {
  const [tip, setTip] = useState<TipState | null>(null);
  const ui = useRetract(tip ? true : null);
  const timerRef = useRef<number | null>(null);
  const activeRef = useRef<HTMLElement | null>(null);
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const tipRef = useRef<TipState | null>(null);
  tipRef.current = tip;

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
  };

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
        // 以锚点元素边界定位：居中显示在元素下方，避免跟随鼠标指针导致的位置大偏移
        const tipW = 260, tipH = 80;
        let x = r.left + r.width / 2 - tipW / 2;
        let y = r.bottom + 8;
        // 视口边界防溢出：若下方空间不足，改显示在元素上方
        if (y + tipH > window.innerHeight - 8) {
          y = r.top - tipH - 8;
        }
        x = Math.max(8, Math.min(x, window.innerWidth - tipW - 8));
        y = Math.max(8, Math.min(y, window.innerHeight - tipH - 8));
        setTip({ text, x, y });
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
    const onMove = (e: MouseEvent) => {
      // 保持 tooltip 固定在锚点元素位置，不再随鼠标指针移动，避免位置大偏移
      pointerRef.current = { x: e.clientX, y: e.clientY };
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
    document.addEventListener('mousemove', onMove, true);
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
      document.removeEventListener('mousemove', onMove, true);
      document.removeEventListener('mouseout', onOut, true);
      document.removeEventListener('focusin', onFocusIn, true);
      document.removeEventListener('focusout', onFocusOut, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  if (!ui.shown || !tip) return null;
  // 边界防溢出：提示框预估 260×80，贴近右下时翻转
  const x = Math.max(8, Math.min(tip.x, window.innerWidth - 268));
  const y = Math.max(8, Math.min(tip.y, window.innerHeight - 88));
  return createPortal(
    <div
      className={`theme-tooltip${ui.leaving ? ' leaving' : ''}`}
      role="tooltip"
      style={{ position: 'fixed', left: x, top: y }}
    >{tip.text}</div>,
    document.body
  );
};

export default TitleTooltipHost;
