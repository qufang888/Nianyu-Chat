import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRetract } from '../hooks/useRetract';
import { onNestedPopupClose } from '../utils/popupCloseChain';

/**
 * ThemeColorPicker — v3.0.56 自绘颜色选择器。
 * 取代 `<input type="color">`（其弹出层是 OS 原生调色板，不跟随主题）。
 * 值格式与原生一致：`#rrggbb`。预设色板 + 自绘 SV 拾色区 + 色相条 + HEX 输入 + 实时预览。
 * 全部配色走主题变量；面板由 useRetract 提供线性缩入并登记在 animControl.ts ctxmenu 组。
 */
interface Props {
  value: string;
  onChange: (hex: string) => void;
  className?: string;
  style?: React.CSSProperties;
  id?: string;
  disabled?: boolean;
  title?: string;
}

const PRESET_COLORS = [
  '#07c160', '#5ad1f5', '#3b82f6', '#8b5cf6',
  '#ec4899', '#f59e0b', '#ef4444', '#10b981',
  '#ffffff', '#f5f5f5', '#9ca3af', '#1f2937',
];

const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n));
const pad2 = (n: number): string => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
const hsvToHex = (h: number, s: number, v: number): string => {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return `#${pad2((r + m) * 255)}${pad2((g + m) * 255)}${pad2((b + m) * 255)}`;
};
const hexToHsv = (hex: string): [number, number, number] => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [0, 0, 1];
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  return [(h + 360) % 360, max === 0 ? 0 : d / max, max];
};

export const ThemeColorPicker: React.FC<Props> = ({
  value, onChange, className, style, id, disabled,
}) => {
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState<{ top: number; left: number; below: boolean } | null>(null);
  const [hexText, setHexText] = useState(value || '#07c160');
  const [hsv, setHsv] = useState<[number, number, number]>(() => hexToHsv(value));
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const svRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);
  const ui = useRetract(open ? rect : null);

  useEffect(() => {
    setHsv(hexToHsv(value));
    setHexText(value || '#07c160');
  }, [value]);

  const close = useCallback(() => setOpen(false), []);
  useEffect(() => onNestedPopupClose(close), [close]);

  const openPicker = () => {
    if (disabled) return;
    const r = triggerRef.current?.getBoundingClientRect();
    if (!r) return;
    const width = 268, height = 300;
    const below = r.bottom + height <= window.innerHeight;
    setRect({
      top: below ? r.bottom + 4 : r.top - 4,
      left: clamp(r.left, 8, Math.max(8, window.innerWidth - width - 8)),
      below,
    });
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      close();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    const onScroll = () => {
      const r = triggerRef.current?.getBoundingClientRect();
      if (!r) return;
      setRect((prev) => prev ? { ...prev, top: prev.below ? r.bottom + 4 : r.top - 4, left: clamp(r.left, 8, Math.max(8, window.innerWidth - 276)) } : prev);
    };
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
  }, [open, close]);

  const commitHsv = (next: [number, number, number]) => {
    setHsv(next);
    const hex = hsvToHex(next[0], next[1], next[2]);
    setHexText(hex);
    onChange(hex);
  };

  const pickFromSv = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = svRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const s = clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1);
    const v = 1 - clamp((e.clientY - r.top) / Math.max(1, r.height), 0, 1);
    commitHsv([hsv[0], s, v]);
  };
  const pickFromHue = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = hueRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const h = clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1) * 360;
    commitHsv([h, hsv[1], hsv[2]]);
  };

  const currentHex = /^#[0-9a-fA-F]{6}$/.test(value) ? value : '#07c160';

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        className={`color-picker-trigger${className ? ' ' + className : ''}`}
        style={style}
        onClick={() => (open ? close() : openPicker())}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <span className="color-picker-swatch" style={{ backgroundColor: currentHex }} />
        <span className="color-picker-value">{currentHex}</span>
      </button>
      {ui.shown && createPortal(
        <div
          ref={panelRef}
          className={`color-picker-panel${ui.leaving ? ' leaving' : ''}`}
          style={{
            top: ui.shown.below ? ui.shown.top : undefined,
            bottom: ui.shown.below ? undefined : (window.innerHeight - ui.shown.top),
            left: ui.shown.left,
          }}
          role="dialog"
        >
          <div
            ref={svRef}
            className="color-picker-sv"
            style={{
              backgroundColor: hsvToHex(hsv[0], 1, 1),
              backgroundImage: 'linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)',
            }}
            onMouseDown={(e) => {
              e.preventDefault();
              pickFromSv(e);
              const onMove = (ev: MouseEvent) => pickFromSv(ev as unknown as React.MouseEvent<HTMLDivElement>);
              const onUp = () => {
                document.removeEventListener('mousemove', onMove);
                document.removeEventListener('mouseup', onUp);
              };
              document.addEventListener('mousemove', onMove);
              document.addEventListener('mouseup', onUp);
            }}
          >
            <span
              className="color-picker-sv-thumb"
              style={{ left: `${hsv[1] * 100}%`, top: `${(1 - hsv[2]) * 100}%`, backgroundColor: currentHex }}
            />
          </div>
          <div
            ref={hueRef}
            className="color-picker-hue"
            onMouseDown={(e) => {
              e.preventDefault();
              pickFromHue(e);
              const onMove = (ev: MouseEvent) => pickFromHue(ev as unknown as React.MouseEvent<HTMLDivElement>);
              const onUp = () => {
                document.removeEventListener('mousemove', onMove);
                document.removeEventListener('mouseup', onUp);
              };
              document.addEventListener('mousemove', onMove);
              document.addEventListener('mouseup', onUp);
            }}
          >
            <span className="color-picker-hue-thumb" style={{ left: `${(hsv[0] / 360) * 100}%` }} />
          </div>
          <div className="color-picker-row">
            <span className="color-picker-preview" style={{ backgroundColor: currentHex }} />
            <input
              type="text"
              className="color-picker-hex"
              value={hexText}
              onChange={(e) => {
                const v = e.target.value;
                setHexText(v);
                if (/^#[0-9a-fA-F]{6}$/.test(v)) {
                  setHsv(hexToHsv(v));
                  onChange(v.toLowerCase());
                }
              }}
              aria-label="HEX"
            />
          </div>
          <div className="color-picker-swatches">
            {PRESET_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                className={`color-picker-swatch-btn${c.toLowerCase() === currentHex.toLowerCase() ? ' selected' : ''}`}
                style={{ backgroundColor: c }}
                onClick={() => {
                  setHsv(hexToHsv(c));
                  setHexText(c);
                  onChange(c);
                }}
                aria-label={c}
              />
            ))}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
};

export default ThemeColorPicker;
