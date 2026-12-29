import React, { useEffect, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
// v2.3.90：面板缩入（关闭）动画
import { useRetract } from '../hooks/useRetract';
import { useAnimatedReposition } from '../hooks/useAnimatedReposition';
import { tooltipDurationMs } from '../utils/tooltipTiming';
// v3.0.54：父面板串行收回时，先让本二级面板进入线性缩入
import { onNestedPopupClose } from '../utils/popupCloseChain';

export interface SelectOption {
  value: string;
  label: React.ReactNode;
  disabled?: boolean;
  tooltip?: React.ReactNode; // 悬停该选项时显示的说明（如模型能力）
}

interface SelectMenuProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  disabled?: boolean;
  className?: string;
  style?: React.CSSProperties;
  title?: string;
  placeholder?: string;
}

// 常量（硬编码，说明用途）
const ITEM_HEIGHT = 34; // 单个选项高度（px），须与 index.css .select-menu-item 高度一致
const MAX_VISIBLE = 8;  // 面板最多同时可见选项数，超出则内部滚动

/**
 * SelectMenu - 纯 DOM 自定义下拉选择器
 *
 * 取代原生 <select>：原生 <select> 的弹层是 OS 级控件，CSS `cursor:none` 无法穿透，
 * 且自定义光标 Canvas 位于 BrowserWindow 内、无法覆盖 OS 弹层，导致动态光标失效、出现割裂的原生光标。
 * 本组件的下拉面板是普通 DOM（portal 到 body），受 body.cursor-hidden 管控，自定义光标可正常覆盖。
 *
 * 特性：键盘上下/回车/ESC、外部点击关闭、滚动/缩放自动重定位、当前项滚动入可视区。
 */
const SelectMenu: React.FC<SelectMenuProps> = ({
  value, onChange, options, disabled, className, style, title, placeholder,
}) => {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [rect, setRect] = useState<{ top: number; left: number; width: number; below: boolean }>({
    top: 0, left: 0, width: 0, below: true,
  });
  // v3.0.63 BUG-2：气泡附带 placement / arrowY，箭头对准悬停的选项行
  type OptionTip = {
    node: React.ReactNode; x: number; y: number;
    placement: 'left' | 'right'; arrowY: number;
  };
  const [tip, setTip] = useState<OptionTip | null>(null);
  // v3.0.60 BUG-2：关闭时保留最后一次气泡内容与坐标，等 useRetract 的 leaving 阶段
  // 播完 .select-menu-tip.leaving 线性缩回后再卸载 portal（不能再被 tip===null 提前卸载）。
  const tipDataRef = useRef<OptionTip | null>(null);
  const tipUi = useRetract(tip ? true : null);
  // v3.0.62：选项间切换气泡时先播 linear 缩回再换位重弹，不瞬移
  const tipPos = useAnimatedReposition<OptionTip>('theme', 150);
  const tipDwellRef = useRef<number | null>(null);
  const clearTipDwell = () => {
    if (tipDwellRef.current !== null) {
      window.clearTimeout(tipDwellRef.current);
      tipDwellRef.current = null;
    }
  };
  const setOptionTip = (next: OptionTip | null) => {
    clearTipDwell();
    if (!next) {
      tipPos.reset();
      setTip(null);
      return;
    }
    tipDataRef.current = next;
    tipPos.request(next, (a, b) => a.node === b.node && a.x === b.x && a.y === b.y);
    setTip(next);
    if (next) {
      const str = typeof next.node === 'string' ? next.node : '';
      tipDwellRef.current = window.setTimeout(() => {
        tipDwellRef.current = null;
        clearTipDwell();
        setTip(null);
      }, tooltipDurationMs(str));
    }
  };
  useEffect(() => () => clearTipDwell(), []);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // v2.3.90：关闭时先播缩入动画再卸载；收缩期间 panelRef 仍指向 DOM，
  // 故外部点击判定（onDown）继续把它当作「面板内」而不会误关。
  const panelUi = useRetract(open ? rect : null);

  const current = options.find((o) => o.value === value);
  const display = current ? current.label : (placeholder ?? '');

  const reposition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const estH = Math.min(options.length, MAX_VISIBLE) * ITEM_HEIGHT + 8;
    // 下方空间足够则向下展开，否则向上
    const below = r.bottom + estH <= window.innerHeight || r.top > window.innerHeight - r.bottom;
    setRect({ top: r.bottom, left: r.left, width: r.width, below });
  }, [options.length]);

  const openMenu = useCallback(() => {
    if (disabled) return;
    reposition();
    const idx = options.findIndex((o) => o.value === value);
    setActiveIndex(idx >= 0 ? idx : 0);
    setOpen(true);
  }, [disabled, options, value, reposition]);

  const close = useCallback(() => { setOpen(false); setOptionTip(null); }, []);

  // 父面板（如「其他操作」.more-dropdown）关闭时先播本面板缩入，收完后再收父面板
  useEffect(() => onNestedPopupClose(close), [close]);

  const choose = useCallback((opt: SelectOption) => {
    if (opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
  }, [onChange]);

  // 外部点击 + 键盘
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (triggerRef.current && triggerRef.current.contains(t)) return;
      if (panelRef.current && panelRef.current.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); setOpen(false); return; }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => {
          let n = i;
          for (let k = 0; k < options.length; k++) {
            n = (n + 1) % options.length;
            if (!options[n].disabled) break;
          }
          return n;
        });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => {
          let n = i;
          for (let k = 0; k < options.length; k++) {
            n = (n - 1 + options.length) % options.length;
            if (!options[n].disabled) break;
          }
          return n;
        });
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const opt = options[activeIndex];
        if (opt && !opt.disabled) choose(opt);
      }
    };
    const onScroll = () => reposition();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onScroll);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open, options, activeIndex, choose, reposition]);

  // 当前项滚动进可视区
  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    if (!panel) return;
    const item = panel.querySelector(`[data-idx="${activeIndex}"]`) as HTMLElement | null;
    if (item) item.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`select-menu-trigger${className ? ' ' + className : ''}`}
        style={style}
        disabled={disabled}
        data-custom-title={title}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? close() : openMenu())}
      >
        <span className="select-menu-value">{display}</span>
        <span className="select-menu-caret" aria-hidden>▾</span>
      </button>
      {panelUi.shown && createPortal(
        <div
          ref={panelRef}
          className={`select-menu-panel${panelUi.leaving ? ' leaving' : ''}`}
          role="listbox"
          style={{
            top: panelUi.shown.below ? panelUi.shown.top : undefined,
            bottom: panelUi.shown.below ? undefined : (window.innerHeight - panelUi.shown.top),
            left: panelUi.shown.left,
            width: panelUi.shown.width,
          }}
        >
          {options.map((opt, i) => (
            <div
              key={opt.value}
              data-idx={i}
              role="option"
              aria-selected={opt.value === value}
              className={
                'select-menu-item' +
                (i === activeIndex ? ' active' : '') +
                (opt.value === value ? ' selected' : '') +
                (opt.disabled ? ' disabled' : '')
              }
              onMouseEnter={(e) => {
                if (!opt.disabled) setActiveIndex(i);
                if (opt.tooltip) {
                  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                  const toRight = r.right + 230 < window.innerWidth;
                  const x = toRight ? r.right + 6 : r.left - 236;
                  setOptionTip({
                    node: opt.tooltip, x, y: r.top,
                    // 气泡在选项右侧 → 箭头朝左（placement='left'）；反之朝右
                    placement: toRight ? 'left' : 'right',
                    arrowY: Math.max(12, Math.min(ITEM_HEIGHT - 12, r.top + r.height / 2 - r.top)),
                  });
                } else {
                  setOptionTip(null);
                }
              }}
              onMouseLeave={() => setOptionTip(null)}
              onMouseDown={(e) => { e.preventDefault(); if (!opt.disabled) choose(opt); }}
            >
              {opt.label}
            </div>
          ))}
        </div>,
        document.body,
      )}

      {tipUi.shown && tipDataRef.current && createPortal(
        <div
          className={`select-menu-tip${tipUi.leaving || tipPos.leaving ? ' leaving' : ''}`}
          data-placement={(tipPos.current || tipDataRef.current).placement}
          style={{
            top: (tipPos.current || tipDataRef.current).y,
            left: (tipPos.current || tipDataRef.current).x,
            '--arrow-y': `${(tipPos.current || tipDataRef.current).arrowY}px`,
          } as React.CSSProperties}
          role="tooltip"
        >
          {(tipPos.current || tipDataRef.current).node}
        </div>,
        document.body,
      )}
    </>
  );
};

export default SelectMenu;
