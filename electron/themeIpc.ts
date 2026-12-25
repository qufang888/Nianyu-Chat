/**
 * v3.0.60 T02：主进程主题同步 IPC 处理
 *
 * 职责：
 * 1. 处理 `theme:get`：向渲染层返回当前主题（窗口创建时预传）；
 * 2. 处理 `theme:save`：持久化主题到 settings.json，并广播 `theme:changed` 到所有窗口；
 * 3. 维护所有渲染进程的 webContents 引用，用于广播主题变更。
 *
 * 设计约定：
 * - 主进程 `settings.json` 为主题/设置的权威存储；
 * - `theme:changed` 频道广播给所有渲染进程（含主窗、小窗、悬浮球、通知窗）；
 * - 每个窗口独立监听并刷新 `data-theme`，CSS 变量不跨文档共享。
 */

import { ipcMain, BrowserWindow } from 'electron';
import { db } from './db';

/** 渲染进程 webContents 注册表（窗口创建时注册，销毁时注销） */
const rendererWebContents = new Map<string, Electron.WebContents>();

/** 注册渲染进程（窗口创建后调用） */
export function registerRenderer(windowId: string, webContents: Electron.WebContents): void {
  rendererWebContents.set(windowId, webContents);
}

/** 注销渲染进程（窗口销毁时调用） */
export function unregisterRenderer(windowId: string): void {
  rendererWebContents.delete(windowId);
}

/** 向指定窗口发送当前主题（窗口创建时预传） */
export async function sendThemeToWindow(webContents: Electron.WebContents): Promise<void> {
  try {
    const settings = await db.getSettings();
    const theme = settings?.theme || 'wechat';
    webContents.send('theme:changed', { theme, source: 'preload' });
  } catch {
    /* 静默忽略，渲染层会自行兜底为 'wechat' */
  }
}

/** 广播主题变更给所有渲染进程 */
export function broadcastTheme(theme: string, sourceWindowId?: string): void {
  const payload = { theme, source: 'broadcast', sourceWindowId, ts: Date.now() };
  for (const [winId, wc] of rendererWebContents) {
    if (sourceWindowId && winId === sourceWindowId) continue; // 不回发给发送方
    if (!wc.isDestroyed()) {
      wc.send('theme:changed', payload);
    }
  }
}

/** 安装 IPC 处理器 */
export function installThemeIpc(): void {
  // 获取当前主题（窗口创建时预传）
  ipcMain.handle('theme:get', async () => {
    try {
      const settings = await db.getSettings();
      return settings?.theme || 'wechat';
    } catch {
      return 'wechat';
    }
  });

  // 保存主题（持久化 + 广播）
  ipcMain.handle('theme:save', async (_e, patch: { theme: string }) => {
    try {
      const settings = await db.getSettings();
      const updated = { ...settings, theme: patch.theme };
      await db.saveSettings(updated);
      // 广播给所有窗口（不回发给发送方，由发送方自己处理）
      broadcastTheme(patch.theme);
      return { ok: true, theme: patch.theme };
    } catch (err) {
      console.error('[themeIpc] theme:save failed:', err);
      return { ok: false, error: String(err) };
    }
  });
}
