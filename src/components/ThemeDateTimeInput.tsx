import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../i18n/I18nContext';
import { useRetract } from '../hooks/useRetract';

/**
 * ThemeDateTimeInput — v3.0.56 自绘日期 / 时间 / 日期时间选择器。
 * 取代 `<input type="date" | "time" | "datetime-local">`（其弹出层是 Chromium/OS 原生界面，
 * 不受主题变量与动态光标控制）。值格式与原生 input 完全一致：
 *   date → 'YYYY-MM-DD'；time → 'HH:mm'；datetime-local → 'YYYY-MM-DDTHH:mm'
 * 全部配色走主题变量，14 套主题兼容；面板走 useRetract 线性缩入并登记在 ctxmenu 分组。
 */
interface Props {
  type: 'date' | 'time' | 'datetime-local';
  value: string;
  onChange: (value: string) => void;
  className?: string;
  style?: React.CSSProperties;
  id?: string;
  disabled?: boolean;
  placeholder?: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
const parseDate = (s: string): Date => {
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Date();
};
const parseTime = (s: string): [number, number] => {
  const m = s.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return [0, 0];
  return [Math.max(0, Math.min(23, Number(m[1]))), Math.max(0, Math.min(59, Number(m[2])))];
};
const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

export const ThemeDateTimeInput: React.FC<Props> = ({
  type, value, onChange, className, style, id, disabled, placeholder,
}) => {
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState<{ top: number; left: number; below: boolean } | null>(null);
  const { t } = useI18n();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const ui = useRetract(open ? rect : null);

  const hasDate = type === 'date' || type === 'datetime-local';
  const hasTime = type === 'time' || type === 'datetime-local';
  const [hour, minute] = parseTime(value);
  const [viewDate, setViewDate] = useState(() => parseDate(value));
  useEffect(() => { if (value) setViewDate(parseDate(value)); }, [value]);

  const datePart = /^(\d{4}-\d{2}-\d{2})/.exec(value)?.[1] || '';
  const timePart = /(\d{2}:\d{2})/.exec(value)?.[1] || '';
  const display = datePart && timePart
    ? `${datePart} ${timePart}`
    : (datePart || timePart || placeholder || (type === 'time' ? 'HH:mm' : 'YYYY-MM-DD'));

  const openPicker = () => {
    if (disabled) return;
    const r = triggerRef.current?.getBoundingClientRect();
    if (!r) return;
    const below = r.bottom + 320 <= window.innerHeight;
    setRect({ top: below ? r.bottom + 4 : r.top - 4, left: Math.min(r.left, window.innerWidth - 300), below });
    setOpen(true);
  };
  const close = () => setOpen(false);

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
      setRect((prev) => prev ? { ...prev, top: prev.below ? r.bottom + 4 : r.top - 4, left: Math.min(r.left, window.innerWidth - 300) } : prev);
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
  }, [open]);

  const emit = (d: string, t: string) => {
    if (type === 'date') onChange(d);
    else if (type === 'time') onChange(t);
    else onChange(d && t ? `${d}T${t}` : '');
  };
  const pickDay = (day: number) => {
    const d = `${viewDate.getFullYear()}-${pad(viewDate.getMonth() + 1)}-${pad(day)}`;
    emit(d, timePart || '00:00');
    if (type === 'date') close();
  };
  const setH = (h: number) => emit(datePart || new Date().toISOString().slice(0, 10), `${pad(Math.max(0, Math.min(23, h)))}:${pad(minute)}`);
  const setM = (m: number) => emit(datePart || new Date().toISOString().slice(0, 10), `${pad(hour)}:${pad(Math.max(0, Math.min(59, m)))}`);

  const y = viewDate.getFullYear(), mo = viewDate.getMonth();
  const firstDay = new Date(y, mo, 1).getDay();
  const days = new Date(y, mo + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(firstDay).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        className={`dt-input-trigger${className ? ' ' + className : ''}`}
        style={style}
        onClick={() => (open ? close() : openPicker())}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <span>{display}</span>
        <span aria-hidden className="dt-input-icon">{hasDate ? '📅' : '🕒'}</span>
      </button>
      {ui.shown && createPortal(
        <div
          ref={panelRef}
          className={`dt-picker-panel${ui.leaving ? ' leaving' : ''}`}
          style={{
            top: ui.shown.below ? ui.shown.top : undefined,
            bottom: ui.shown.below ? undefined : (window.innerHeight - ui.shown.top),
            left: ui.shown.left,
          }}
          role="dialog"
        >
          {hasDate && (
            <div className="dt-cal">
              <div className="dt-cal-head">
                <button type="button" className="dt-nav-btn" onClick={() => setViewDate(new Date(y, mo - 1, 1))}>‹</button>
                <span>{t('datetimepicker.yearMonth', { y, m: mo + 1 })}</span>
                <button type="button" className="dt-nav-btn" onClick={() => setViewDate(new Date(y, mo + 1, 1))}>›</button>
              </div>
              <div className="dt-cal-week">{WEEKDAYS.map((w) => <span key={w}>{w}</span>)}</div>
              <div className="dt-cal-grid">
                {cells.map((d, i) => {
                  if (d === null) return <span key={`e${i}`} />;
                  const ds = `${y}-${pad(mo + 1)}-${pad(d)}`;
                  return (
                    <button
                      key={ds}
                      type="button"
                      className={`dt-cal-day${ds === datePart ? ' selected' : ''}${ds === todayStr ? ' today' : ''}`}
                      onClick={() => pickDay(d)}
                    >{d}</button>
                  );
                })}
              </div>
              <div className="dt-cal-foot">
                <button type="button" className="dt-mini-btn" onClick={() => {
                  setViewDate(new Date(today.getFullYear(), today.getMonth(), 1));
                  pickDay(today.getDate());
                }}>{t('datetimepicker.today')}</button>
                <button type="button" className="dt-mini-btn" onClick={() => { emit('', timePart); if (type === 'date') close(); }}>{t('datetimepicker.clear')}</button>
              </div>
            </div>
          )}
          {hasTime && (
            <div className="dt-time">
              <div className="dt-time-label">{t('datetimepicker.time')}</div>
              <div className="dt-time-row">
                <button type="button" className="dt-nav-btn" onClick={() => setH(hour + 1)}>▲</button>
                <input
                  type="text"
                  inputMode="numeric"
                  className="dt-time-num"
                  value={pad(hour)}
                  onChange={(e) => setH(Number(e.target.value.replace(/\D/g, '')) || 0)}
                  aria-label={t('datetimepicker.hour')}
                />
                <span className="dt-time-sep">:</span>
                <input
                  type="text"
                  inputMode="numeric"
                  className="dt-time-num"
                  value={pad(minute)}
                  onChange={(e) => setM(Number(e.target.value.replace(/\D/g, '')) || 0)}
                  aria-label={t('datetimepicker.minute')}
                />
                <button type="button" className="dt-nav-btn" onClick={() => setM(minute + 1)}>▼</button>
              </div>
              <input
                type="range"
                className="dt-time-slider"
                min={0}
                max={1439}
                value={hour * 60 + minute}
                onChange={(e) => {
                  const total = Number(e.target.value);
                  emit(datePart || todayStr, `${pad(Math.floor(total / 60))}:${pad(total % 60)}`);
                }}
                aria-label={t('datetimepicker.timeSelect')}
              />
              <div className="dt-cal-foot">
                <button type="button" className="dt-mini-btn" onClick={() => {
                  const n = new Date();
                  emit(datePart || todayStr, `${pad(n.getHours())}:${pad(n.getMinutes())}`);
                  if (type === 'time') close();
                }}>{t('datetimepicker.now')}</button>
                <button type="button" className="dt-mini-btn" onClick={close}>{t('datetimepicker.done')}</button>
              </div>
            </div>
          )}
        </div>,
        document.body,
      )}
    </>
  );
};

export default ThemeDateTimeInput;
