import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRetract } from '../hooks/useRetract';
import { useAnimatedReposition } from '../hooks/useAnimatedReposition';
import { computeTooltipPosition } from './ThemeTooltip';
import { tooltipDurationMs } from '../utils/tooltipTiming';

// 设置项说明提示（v2.3.34 / v3.0.59 统一视觉规范）
// 设计目标：设置界面不再大面积铺灰色小字说明，改为在「要说明的内容」旁边放一个「！」图标，
// 只有鼠标悬停（或键盘聚焦）在该图标上时才弹出说明。浮层用 Portal 挂到 body + fixed 定位，
// 避免被设置面板的滚动容器裁剪。
//
// v3.0.60：
// - 停留时长按字数 3s / 7s / 10s 后 linear 缩回（useRetract + ctxmenu 分组总控）；
// - 定位复用 computeTooltipPosition 的真实尺寸 + 障碍避让，不遮挡面板交互内容。
export const Hint: React.FC<{ text?: React.ReactNode; label?: string }> = ({ text, label }) => {
  const iconRef = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  // v3.0.62：换位置时先播 linear 缩回再换位重弹，不瞬移
  // v3.0.63 BUG-2：附带箭头落点 arrowX/arrowY（相对气泡左上角），使箭头始终对准「！」图标
  const pos = useAnimatedReposition<{
    x: number; y: number; placement: 'bottom' | 'top' | 'left' | 'right';
    arrowX: number; arrowY: number;
  }>('theme', 150);
  const [geoVersion, setGeoVersion] = useState(0);
  const ui = useRetract(open ? true : null);
  const dwellRef = useRef<number | null>(null);
  const textStr = typeof text === 'string' ? text : String(text ?? '');

  const clearDwell = () => {
    if (dwellRef.current !== null) {
      window.clearTimeout(dwellRef.current);
      dwellRef.current = null;
    }
  };
  const hide = () => {
    clearDwell();
    setOpen(false);
    // v3.0.66：不再 pos.reset() —— 缩回动画需要沿用当前坐标淡出
    //（旧实现在这里清坐标，visibility 立即 hidden，.leaving 缩回从未真正可见）。
    // 重新弹出时由 show() 的 fresh-show 分支 reset，保证仍从「！」图标原位弹出。
  };
  const uiShownRef = useRef(false);
  uiShownRef.current = !!ui.shown;
  const show = () => {
    clearDwell();
    // v3.0.66：全新一次弹出（上一次已关闭或缩回中）先清掉旧定位缓存，再从原位弹出
    if (!uiShownRef.current) pos.reset();
    setOpen(true);
    dwellRef.current = window.setTimeout(() => {
      dwellRef.current = null;
      hide();
    }, tooltipDurationMs(textStr));
  };
  useEffect(() => () => clearDwell(), []);

  // 真实渲染尺寸 + 障碍避让，首帧不闪跳
  useLayoutEffect(() => {
    if (!ui.shown || !tipRef.current || !iconRef.current) return;
    const r = iconRef.current.getBoundingClientRect();
    const el = tipRef.current;
    // v3.0.64：与 ThemeTooltip 同口径——不再收集障碍，气泡固定贴近锚点下方，
    // 不因新弹窗出现而跳到远处。
    const result = computeTooltipPosition(
      { left: r.left, top: r.top, bottom: r.bottom, width: r.width, height: r.height },
      el.offsetWidth,
      el.offsetHeight,
      window.innerWidth,
      window.innerHeight,
      undefined,
      'DEFAULT'
    );
    const arrowX = Math.max(12, Math.min(el.offsetWidth - 12, r.left + r.width / 2 - result.x));
    const arrowY = Math.max(12, Math.min(el.offsetHeight - 12, r.top + r.height / 2 - result.y));
    pos.request({ x: result.x, y: result.y, placement: result.placement, arrowX, arrowY }, (a, b) =>
      a.x === b.x && a.y === b.y && a.placement === b.placement && a.arrowX === b.arrowX && a.arrowY === b.arrowY);
  }, [ui.shown, textStr, geoVersion]);
  useEffect(() => {
    const onResize = () => setGeoVersion((v) => v + 1);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (text === undefined || text === null || text === '') return null;

  return (
    <>
      <span
        ref={iconRef}
        className="hint-icon"
        role="button"
        tabIndex={0}
        aria-label={label || '说明'}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        // 图标常被放在 <label> 内部（说明紧跟开关）——必须拦掉点击的默认行为，
        // 否则点「!」会连带切换同一个 label 里的复选框/单选框；stopPropagation 不足以阻止
        // 浏览器的 label→control 原生激活。
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
      >
        !
      </span>
      {ui.shown &&
        createPortal(
          <span
            ref={tipRef}
            className={`hint-tip${ui.leaving || pos.leaving ? ' leaving' : ''}`}
            role="tooltip"
            data-placement={pos.current ? pos.current.placement : 'bottom'}
            style={{
              left: pos.current ? pos.current.x + (tipRef.current?.offsetWidth || 0) / 2 : 0,
              top: pos.current ? pos.current.y : 0,
              visibility: pos.current ? 'visible' : 'hidden',
              ...(pos.current
                ? { '--arrow-x': `${pos.current.arrowX}px`, '--arrow-y': `${pos.current.arrowY}px` } as React.CSSProperties
                : {}),
            }}
          >
            {text}
          </span>,
          document.body
        )}
    </>
  );
};

export default Hint;
