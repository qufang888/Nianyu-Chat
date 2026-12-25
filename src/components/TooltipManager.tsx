/**
 * v3.0.60 T03：Tooltip 管理器（React 组件）
 *
 * 职责：
 * 1. 响应 TooltipQueue 状态变更，渲染/隐藏 tooltip
 * 2. 支持动画淡入淡出（受 animControl 动画开关控制）
 * 3. 单例模式：全页面只有一个 TooltipManager 实例
 * 4. 集成 TooltipQueue 的边界检测与自动定位修正
 */

import React, { useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { subscribeTooltip, getTooltipState, TooltipState } from '../utils/TooltipQueue';
import { isGroupEnabled } from '../utils/animControl';

interface TooltipManagerProps {
  /** 额外 CSS 类名 */
  className?: string;
}

/** Tooltip 浮层组件 */
const TooltipManager: React.FC<TooltipManagerProps> = ({ className }) => {
  const [state, setState] = useState<TooltipState>(getTooltipState());
  const containerRef = useRef<HTMLDivElement | null>(null);

  // 订阅队列状态变更
  useEffect(() => {
    const off = subscribeTooltip((next) => {
      setState(next);
    });
    return off;
  }, []);

  // 动画开关
  const animOn = isGroupEnabled(null, 'tooltip');

  const show = state.visible && !!state.content;

  // 位置样式
  const positionStyle: React.CSSProperties = {
    position: 'fixed',
    left: state.left,
    top: state.top,
    zIndex: 2147483645,
    pointerEvents: 'none',
    opacity: show ? 1 : 0,
    visibility: (show ? 'visible' : 'hidden') as React.CSSProperties['visibility'],
    transition: animOn
      ? 'opacity 0.12s linear, transform 0.12s linear'
      : 'none',
    transform: show ? 'translateY(0)' : 'translateY(4px)',
  };

  // 渲染到 body（portal），避免被父容器 overflow/clip 截断
  return createPortal(
    <div
      ref={containerRef}
      className={`tooltip-manager ${className || ''} ${show ? 'show' : ''}`}
      style={positionStyle}
      role="tooltip"
    >
      <div className="tooltip-arrow" />
      <div className="tooltip-content">{state.content}</div>
    </div>,
    document.body
  );
};

export default TooltipManager;
