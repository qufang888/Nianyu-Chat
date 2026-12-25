import React, { useCallback, useEffect, useRef, useState } from 'react';

/**
 * ThemeVideoPlayer — v3.0.56 自绘视频播放控制条。
 * `<video>` 不带 `controls`（OS 原生控件不跟随主题），自绘播放/暂停、进度条、
 * 当前/总时长、静音与全屏，全部走主题变量。`.theme-video-controls` 登记在 animControl.ts theme 组。
 */
interface Props {
  src: string;
  poster?: string;
  className?: string;
  style?: React.CSSProperties;
}

const fmtTime = (s: number): string => {
  if (!Number.isFinite(s) || s < 0) return '0:00';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, '0')}`;
};

export const ThemeVideoPlayer: React.FC<Props> = ({ src, poster, className, style }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [hover, setHover] = useState(false);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => {});
    else v.pause();
  }, []);

  useEffect(() => {
    setPlaying(false);
    setCurrent(0);
    setDuration(0);
  }, [src]);

  return (
    <div
      ref={wrapRef}
      className={`theme-video-wrap${className ? ' ' + className : ''}`}
      style={style}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        playsInline
        preload="metadata"
        className="theme-video-el"
        onClick={togglePlay}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onEnded={() => setPlaying(false)}
      />
      <div className={`theme-video-controls${hover || !playing ? ' visible' : ''}`} onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="theme-video-btn"
          onClick={togglePlay}
          aria-label={playing ? 'pause' : 'play'}
        >{playing ? '⏸' : '▶'}</button>
        <span className="theme-video-time">{fmtTime(current)} / {fmtTime(duration)}</span>
        <input
          type="range"
          className="theme-video-seek"
          min={0}
          max={duration > 0 ? duration : 1}
          step={0.1}
          value={current}
          onChange={(e) => {
            const t = Number(e.target.value);
            if (videoRef.current) videoRef.current.currentTime = t;
            setCurrent(t);
          }}
          aria-label="progress"
        />
        <button
          type="button"
          className="theme-video-btn"
          onClick={() => {
            const v = videoRef.current;
            if (!v) return;
            v.muted = !v.muted;
            setMuted(v.muted);
          }}
          aria-label={muted ? 'unmute' : 'mute'}
        >{muted ? '🔇' : '🔊'}</button>
        <button
          type="button"
          className="theme-video-btn"
          onClick={() => {
            const el = wrapRef.current;
            if (!el) return;
            if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
            else void el.requestFullscreen?.().catch(() => {});
          }}
          aria-label="fullscreen"
        >⛶</button>
      </div>
    </div>
  );
};

export default ThemeVideoPlayer;
