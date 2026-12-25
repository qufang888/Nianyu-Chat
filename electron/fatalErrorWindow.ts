/**
 * fatalErrorWindow.ts — v3.0.56 致命错误自绘窗口（彻底取代 dialog.showErrorBox）。
 *
 * 独立于已崩溃/退出的主渲染进程：由主进程直接创建一个 frameless BrowserWindow，
 * 加载内嵌主题 HTML（data: URL），因此不依赖 dist/index.html、不依赖渲染层存活，
 * 也不调用任何 electron.dialog.show* 系统原生框。窗口展示错误码/原因/解决方法，
 * 用户点「关闭」后主进程退出。
 */
import { app, BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

const escapeHtml = (s: string): string => String(s || '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** 读取项目主题变量 CSS（开发态用 src/theme/variables.css，打包态用 dist/assets/variables-*.css） */
function loadThemeCss(): string {
  try {
    const appPath = app.getAppPath();
    const devFile = path.join(appPath, 'src', 'theme', 'variables.css');
    if (fs.existsSync(devFile)) return fs.readFileSync(devFile, 'utf8');
    const assetsDir = path.join(appPath, 'dist', 'assets');
    if (fs.existsSync(assetsDir)) {
      const found = fs.readdirSync(assetsDir).find((f) => /^variables-.*\.css$/.test(f));
      if (found) return fs.readFileSync(path.join(assetsDir, found), 'utf8');
    }
  } catch {
    /* 读不到就用兜底变量，保证错误框一定弹得出来 */
  }
  return ':root{--color-text:#e5e7eb;--color-text-secondary:#9ca3af;--color-panel:#1f2329;' +
    '--color-border:#3f4650;--color-danger:#ff8e91;--color-primary:#5ad1f5;--radius-sm:6px;}';
}

export interface FatalErrorInfo {
  title: string;
  error: string;
  cause: string;
  solution: string;
  footer: string;
  theme?: string;
}

/**
 * v3.0.57：显示致命错误自绘窗，并在窗口真正关闭后通过 onClosed 交还退出时机。
 * 窗口先 show:false 创建，等 ready-to-show / did-finish-load 才显示，避免调用方
 * 立即 app.quit() 把尚未加载完成的 data URL 窗口一起销毁（用户连错误码都看不到）。
 * @returns 错误窗实例，便于调用方判活
 */
export function showFatalErrorWindow(info: FatalErrorInfo, onClosed?: () => void): BrowserWindow {
  const themeCss = loadThemeCss();
  const html = `<!doctype html><html lang="zh"><head><meta charset="utf-8">
<style>${themeCss}
html,body{margin:0;padding:0;height:100%;display:flex;align-items:center;justify-content:center;
  background:var(--color-panel);color:var(--color-text);font:14px/1.6 -apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif;}
.box{width:560px;max-width:calc(100vw - 48px);padding:24px;border:1px solid var(--color-border);border-radius:10px;}
h1{margin:0 0 14px;font-size:17px;font-weight:600;}
.row{margin:10px 0;}
.label{font-size:12px;color:var(--color-text-secondary);margin-bottom:3px;}
.val{white-space:pre-wrap;word-break:break-word;background:var(--color-panel-alt, var(--color-panel));
  border:1px solid var(--color-border);border-radius:var(--radius-sm);padding:8px 10px;font-size:13px;}
.err{color:var(--color-danger);}
.foot{margin-top:16px;display:flex;justify-content:flex-end;}
button{padding:6px 18px;border:1px solid var(--color-border);border-radius:var(--radius-sm);
  background:var(--color-primary);color:var(--color-text);font:inherit;cursor:pointer;}
</style></head><body><div class="box">
<h1>${escapeHtml(info.title)}</h1>
<div class="row"><div class="label">${info.title.includes('Error') ? 'Error' : '错误信息'}</div><div class="val err">${escapeHtml(info.error)}</div></div>
<div class="row"><div class="label">${info.title.includes('Error') ? 'Cause' : '可能原因'}</div><div class="val">${escapeHtml(info.cause)}</div></div>
<div class="row"><div class="label">${info.title.includes('Error') ? 'Solution' : '解决方法'}</div><div class="val">${escapeHtml(info.solution)}</div></div>
<div class="row"><div class="val">${escapeHtml(info.footer)}</div></div>
<div class="foot"><button id="closeBtn" type="button">${info.title.includes('Error') ? 'Close' : '关闭'}</button></div>
</div><script>document.getElementById('closeBtn').onclick=()=>window.close();</script></body></html>`;

  const win = new BrowserWindow({
    width: 620,
    height: 420,
    frame: false,
    resizable: false,
    show: false,
    backgroundColor: '#1f2329',
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true },
  });
  let shown = false;
  const reveal = (): void => {
    if (shown || win.isDestroyed()) return;
    shown = true;
    win.show();
  };
  win.once('ready-to-show', reveal);
  win.webContents.once('did-finish-load', reveal);
  win.once('closed', () => { onClosed?.(); });
  void win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`).catch(() => {
    // data URL 加载失败时仍显示窗口，避免用户在无任何提示的情况下静默退出
    reveal();
  });
  return win;
}
