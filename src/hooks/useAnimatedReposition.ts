import { useCallback, useEffect, useRef, useState } from 'react';
import { isRetractSuppressed, scaledRetractMs } from './useRetract';

/**
 * useAnimatedReposition —— 气泡「换位置」两阶段动画（v3.0.62）。
 *
 * 用户硬约束：气泡换位置时必须先播 linear 缩回，播完再在新坐标重播 linear 弹出，
 * 绝不允许直接改 left/top 瞬移。
 *
 * 与 useRetract 的分工：
 * - useRetract 管「显示 → 隐藏」时的缩入卸载；
 * - 本 Hook 管「已显示时坐标/锚点变化」的缩回 → 换位 → 重弹。
 *
 * @param groupId animControl 分组 id（用于 isRetractSuppressed 判定禁用时瞬时归位）
 * @param baseMs 缩回动画基准时长（默认 150ms，与 popupLinearOut 对齐，按 --anim-speed 缩放）
 */
export function useAnimatedReposition<T>(
  groupId: string = 'ctxmenu',
  baseMs: number = 150,
): {
  current: T | null;
  leaving: boolean;
  request: (next: T, equals?: (a: T, b: T) => boolean) => void;
  reset: () => void;
} {
  const [current, setCurrent] = useState<T | null>(null);
  const [leaving, setLeaving] = useState(false);
  const currentRef = useRef<T | null>(null);
  const pendingRef = useRef<T | null>(null);
  const timerRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const finish = useCallback(() => {
    clearTimer();
    const next = pendingRef.current;
    pendingRef.current = null;
    setLeaving(false);
    if (next !== null) {
      currentRef.current = next;
      setCurrent(next);
    }
  }, [clearTimer]);

  const request = useCallback((next: T, equals?: (a: T, b: T) => boolean) => {
    const prev = currentRef.current;
    if (prev === null) {
      clearTimer();
      pendingRef.current = null;
      currentRef.current = next;
      setLeaving(false);
      setCurrent(next);
      return;
    }
    const same = equals ? equals(prev, next) : prev === next;
    if (same) return;
    // 已在缩回阶段：只更新目标位置，不重复启动缩回动画
    if (timerRef.current !== null) {
      pendingRef.current = next;
      return;
    }
    // 总控禁用缩回动画时瞬时归位，不留半透明残留
    if (isRetractSuppressed(groupId)) {
      currentRef.current = next;
      setCurrent(next);
      return;
    }
    pendingRef.current = next;
    setLeaving(true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      finish();
    }, scaledRetractMs(baseMs));
  }, [baseMs, clearTimer, finish, groupId]);

  const reset = useCallback(() => {
    clearTimer();
    pendingRef.current = null;
    currentRef.current = null;
    setLeaving(false);
    setCurrent(null);
  }, [clearTimer]);

  useEffect(() => () => clearTimer(), [clearTimer]);

  return { current, leaving, request, reset };
}

export default useAnimatedReposition;
