/**
 * v3.0.60 T02：跨窗口主题同步工具
 *
 * 职责：
 * 1. 封装 `theme:changed` IPC 频道的订阅与广播；
 * 2. 缓存当前主题，供首帧快速应用（避免闪变）；
 * 3. 提供 `preloadTheme` 在窗口创建前预设主题。
 *
 * 设计约定：
 * - 主进程 `settings.json` 为主题/设置的权威存储；
 * - 渲染层通过 `api.getSettings()` 读取，`onThemeChanged` 订阅变更；
 * - CSS 变量不跨文档共享，每个窗口独立订阅并刷新 `data-theme`。
 */

import type { ThemeName } from '../types';
import { api } from '../ipc';

/** 已订阅的回调集合 */
const subscribers = new Set<(theme: ThemeName) => void>();

/** 本窗口缓存的主题（首帧兜底用） */
let cachedTheme: ThemeName | null = null;

/** 是否已订阅 IPC 频道（避免重复订阅） */
let subscribed = false;

/** 订阅主题变更。主题变化时所有订阅者会被调用。 */
export function subscribe(cb: (theme: ThemeName) => void): () => void {
  subscribers.add(cb);
  ensureSubscribed();
  // 立即推送一次缓存主题（首帧兜底）
  if (cachedTheme) cb(cachedTheme);
  return () => {
    subscribers.delete(cb);
    if (subscribers.size === 0 && subscribed) {
      try {
        api.offThemeChanged?.(() => {});
      } catch {
        /* 忽略 */
      }
      subscribed = false;
    }
  };
}

/** 确保已订阅 IPC 频道（幂等） */
function ensureSubscribed(): void {
  if (subscribed) return;
  subscribed = true;
  try {
    api.onThemeChanged?.((_e: any, data: any) => {
      const theme = data?.theme as ThemeName | undefined;
      if (theme) {
        cachedTheme = theme;
        subscribers.forEach((cb) => cb(theme));
      }
    });
  } catch {
    /* 预加载阶段 api 可能尚未就绪，静默忽略 */
  }
}

/** 广播主题变更（主进程侧调用，或渲染层主动触发跨窗同步） */
export function broadcast(theme: ThemeName): void {
  cachedTheme = theme;
  subscribers.forEach((cb) => cb(theme));
  // 同时通过 IPC 通知主进程（由主进程再广播给其他窗口）
  try {
    api.saveSettings({ theme }).catch(() => {});
  } catch {
    /* 忽略 */
  }
}

/** 获取缓存主题（首帧同步应用用，避免闪变） */
export function getCachedTheme(): ThemeName | null {
  return cachedTheme;
}

/** 预设主题（窗口创建前调用，供主进程预传） */
export async function preloadTheme(_windowType: string): Promise<void> {
  try {
    const s = await api.getSettings();
    const theme = (s?.theme || 'wechat') as ThemeName;
    cachedTheme = theme;
  } catch {
    cachedTheme = 'wechat';
  }
}
