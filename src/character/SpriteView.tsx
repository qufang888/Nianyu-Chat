// 序列帧（精灵图）渲染（v3.0.36）—— kind==='sprite' 且帧数 > 1 时使用。
//
// 设计取舍：
// - **复用 .dc-modelimg**（与静态立绘同一套布局/居中/缩放样式），不新增任何 CSS 选择器；
// - 切帧用 rAF 累加器（不 setInterval）：与屏幕刷新对齐，且受既有三档动画门禁驱动——
//   motionEnabled=false（角色动画被关 / 全关档 / 自定义档关 character 组）时**停帧**（停在当前帧），
//   速度倍率取 getGroupAnimSpeed(settings,'character')（全关档 = 0 → 冻结）。
// - 任一帧加载失败：记入失败集合并跳到下一帧；全部失败才回调 onError（界面显示通用模型错误）。
import React, { useEffect, useRef, useState } from 'react';

interface Props {
  /** 按播放顺序的帧 URL 列表（长度 > 1 才由调用方选用本组件） */
  urls: string[];
  /** 帧率（1~24；角色未声明时调用方传 12） */
  fps: number;
  /** 角色动画门禁（false = 冻结在当前帧） */
  motionEnabled?: boolean;
  /** 播放速度倍率（character 分组的三档倍率；0 = 冻结） */
  speed?: number;
  alt?: string;
  onError?: (message: string) => void;
}

export const SpriteView: React.FC<Props> = ({
  urls,
  fps,
  motionEnabled = true,
  speed = 1,
  alt = '',
  onError,
}) => {
  const [idx, setIdx] = useState(0);
  const idxRef = useRef(0);
  idxRef.current = idx;
  const urlsRef = useRef(urls);
  urlsRef.current = urls;
  const failedRef = useRef<Set<number>>(new Set());
  const stateRef = useRef({ fps, motionEnabled, speed });
  stateRef.current = { fps, motionEnabled, speed };
  const errRef = useRef(onError);
  errRef.current = onError;
  const key = urls.join('\u0000');

  /** 从 from 起（含）找下一个未失败的帧下标；全失败返回 -1。 */
  const nextAlive = (from: number): number => {
    const n = urlsRef.current.length;
    if (n <= 0) return -1;
    for (let k = 0; k < n; k++) {
      const j = (((from + k) % n) + n) % n;
      if (!failedRef.current.has(j)) return j;
    }
    return -1;
  };

  // 帧列表整体变化（换角色 / 重新导入）：重置失败集合并回到第 0 帧
  useEffect(() => {
    failedRef.current = new Set();
    setIdx(0);
  }, [key]);

  // 切帧循环：motionEnabled=false 或 speed<=0 时冻结（累加器清零，恢复时从头累加）
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const tick = (now: number): void => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.25, Math.max(0, (now - last) / 1000));
      last = now;
      const st = stateRef.current;
      if (!st.motionEnabled) {
        acc = 0;
        return;
      }
      const rate = Math.max(0, Number(st.fps) || 0) * Math.max(0, Number(st.speed) || 0);
      if (rate <= 0) return;
      acc += dt * rate;
      if (acc < 1) return;
      const steps = Math.floor(acc);
      acc -= steps;
      const n = urlsRef.current.length;
      if (n <= 1) return;
      let cur = idxRef.current;
      for (let s = 0; s < steps; s++) {
        const nxt = nextAlive((cur + 1) % n);
        if (nxt < 0) return; // 全失败：停住（onError 已由 img onError 上报）
        cur = nxt;
      }
      if (cur !== idxRef.current) setIdx(cur);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onImgError = (): void => {
    const i = idxRef.current;
    failedRef.current.add(i);
    if (failedRef.current.size >= urlsRef.current.length) {
      errRef.current?.('sprite load failed');
      return;
    }
    const nxt = nextAlive((i + 1) % urlsRef.current.length);
    if (nxt >= 0) setIdx(nxt);
  };

  if (!urls.length) return null;
  const safeIdx = idx >= 0 && idx < urls.length ? idx : 0;
  return (
    <img
      className="dc-modelimg"
      src={urls[safeIdx]}
      alt={alt}
      draggable={false}
      onError={onImgError}
    />
  );
};

export default SpriteView;
