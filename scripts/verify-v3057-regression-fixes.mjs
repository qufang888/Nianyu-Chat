#!/usr/bin/env node
/**
 * verify-v3057-regression-fixes.mjs — v3.0.57 任务 D 行为级闸门。
 *
 * 真转译执行 S1 致命错误自绘窗 + 主进程 uncaughtException/before-quit 链路，
 * 真抽取执行 S3 ChatWindow.refreshUI，并静态核验 M1 入场动画与 animControl 门控：
 *   S1：错误窗加载完成才显示，app.quit 只在错误窗 closed 后才真正退出；
 *   S3：refreshUI 局部重建 + toast + focus，绝不 window.location.reload；
 *   M1：.dt-picker-panel / .color-picker-panel 补 popupLinearIn 入场动画。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let pass = 0;
let fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.error('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};
const section = (t) => console.log('\n=== ' + t + ' ===');
const transpile = (source, fileName) => ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  fileName,
}).outputText;

// ============================================================================
section('S1. 致命错误自绘窗：加载后才显示，closed 后才退出');
// ============================================================================
const fatalSrc = read('electron/fatalErrorWindow.ts');
{
  const instances = [];
  let appQuitCalls = 0;
  class FakeBrowserWindow {
    constructor(opts) {
      this.opts = opts;
      this.listeners = new Map();
      this.webContents = { once: (ev, fn) => this.listeners.set('wc:' + ev, fn) };
      this.shown = 0;
      this.loadedUrl = '';
      this.destroyed = false;
      instances.push(this);
    }
    once(ev, fn) {
      const wrapper = () => { this.listeners.delete(ev); fn(); };
      this.listeners.set(ev, wrapper);
      return this;
    }
    emit(ev) { const fn = this.listeners.get(ev); if (fn) fn(); }
    isDestroyed() { return this.destroyed; }
    show() { this.shown++; }
    loadURL(u) { this.loadedUrl = u; return Promise.resolve(); }
  }
  const js = transpile(fatalSrc, 'electron/fatalErrorWindow.ts');
  const mod = { exports: {} };
  const fakeRequire = (id) => {
    if (id === 'electron') return { app: { getAppPath: () => ROOT, quit: () => { appQuitCalls++; } }, BrowserWindow: FakeBrowserWindow };
    return require(id);
  };
  // eslint-disable-next-line no-new-func
  new Function('exports', 'require', 'module', '__filename', '__dirname', js)(
    mod.exports, fakeRequire, mod, 'electron/fatalErrorWindow.ts', ROOT
  );
  const { showFatalErrorWindow } = mod.exports;
  let closedCalls = 0;
  const info = {
    title: '念语 - 发生错误',
    error: '<img src=x onerror=alert(1)> fatal boom',
    cause: '本机网络不可达',
    solution: '检查 Base URL',
    footer: '应用将自动退出',
    theme: undefined,
  };
  const win = showFatalErrorWindow(info, () => { closedCalls++; });
  ok('showFatalErrorWindow 返回 BrowserWindow 实例', win instanceof FakeBrowserWindow);
  ok('窗口 show:false 创建（不先显示空窗），且保留深色 backgroundColor',
    win.opts.show === false && win.opts.backgroundColor === '#1f2329');
  const decodedHtml = decodeURIComponent(win.loadedUrl.slice(win.loadedUrl.indexOf(',') + 1));
  ok('info.theme 缺省/异常值不引发异常，且 HTML 转义错误信息',
    win.loadedUrl.includes('data:text/html') && decodedHtml.includes('&lt;img src=x onerror=alert(1)&gt;') &&
    !decodedHtml.includes('<img src=x onerror'));
  ok('showFatalErrorWindow 自身不调用 app.quit()', appQuitCalls === 0);
  win.emit('ready-to-show');
  win.emit('wc:did-finish-load');
  ok('ready-to-show / did-finish-load 幂等显示一次', win.shown === 1, `shown=${win.shown}`);
  win.emit('closed');
  win.emit('closed');
  ok('closed 事件触发 onClosed 一次（由错误窗交还退出时机）', closedCalls === 1, `calls=${closedCalls}`);

  // info.theme 传非法对象同样不抛
  let threw = false;
  try { showFatalErrorWindow({ ...info, theme: { bad: true } }); } catch { threw = true; }
  ok('info.theme 传非法值也不抛异常', !threw);
}

// ============================================================================
section('S1. 主进程 uncaughtException / before-quit 早退拦截（真抽取执行）');
// ============================================================================
const mainSrc = read('electron/main.ts');
{
  const ueStart = mainSrc.indexOf("process.on('uncaughtException', (error) => {");
  const ueEnd = mainSrc.indexOf("process.on('unhandledRejection',", ueStart);
  const bqStart = mainSrc.indexOf("app.on('before-quit', (e) => {");
  const bqEnd = mainSrc.indexOf("app.on('will-quit'", bqStart);
  ok('能从 main.ts 定位 uncaughtException 与 before-quit 处理器',
    ueStart >= 0 && ueEnd > ueStart && bqStart >= 0 && bqEnd > bqStart);
  if (ueStart >= 0 && ueEnd > ueStart && bqStart >= 0 && bqEnd > bqStart) {
    const ueCode = mainSrc.slice(ueStart, ueEnd).replace('let theme: string | undefined;', 'let theme;');
    const bqCode = mainSrc.slice(bqStart, bqEnd);
    const procHandlers = {};
    const appHandlers = {};
    const state = { quitCalls: 0, exitCalls: 0, prevented: 0, popupCalls: 0, onClosed: null };
    const fakeProcess = { on: (ev, fn) => { procHandlers[ev] = fn; } };
    const fakeApp = {
      on: (ev, fn) => { appHandlers[ev] = fn; },
      quit: () => { state.quitCalls++; },
      exit: () => { state.exitCalls++; },
    };
    const fakeDm = { getSettings: () => ({ theme: 'frost' }), flushCompanionSync() {} };
    const fakeShowFatal = (_info, onClosed) => {
      state.popupCalls++;
      state.onClosed = onClosed;
      return { isDestroyed: () => false };
    };
    const body = `
      ${ueCode}
      ${bqCode}
      return {
        onUncaught: procHandlers['uncaughtException'],
        onBeforeQuit: appHandlers['before-quit'],
        getOpen: () => fatalErrorWindowOpen,
      };
    `;
    // eslint-disable-next-line no-new-func
    const api = new Function(
      'process', 'app', 'procHandlers', 'appHandlers', 'getAppLangFromSettings', 'diagnoseError', 'console',
      'fatalErrorWindowOpen', 'quitting', 'dm', 'showFatalErrorWindow', 'autoChatDrivers',
      'notifyWindow', body
    )(
      fakeProcess, fakeApp, procHandlers, appHandlers, () => 'zh',
      () => ({ cause: { zh: '原因' }, solution: { zh: '解决' } }),
      { error() {}, warn() {}, log() {} },
      false, false, fakeDm, fakeShowFatal, { clear() {} }, null
    );
    api.onUncaught(new Error('fatal boom'));
    ok('uncaughtException 打开 1 个自绘错误窗并置位 fatalErrorWindowOpen',
      state.popupCalls === 1 && api.getOpen() === true);
    api.onUncaught(new Error('second boom'));
    ok('错误窗在途期间重复异常不重复弹窗', state.popupCalls === 1);
    api.onBeforeQuit({ preventDefault: () => { state.prevented++; } });
    ok('before-quit 在错误窗未关闭时 preventDefault 阻止早退', state.prevented === 1);
    ok('错误窗关闭前 app.quit 未被真正放行', state.quitCalls === 0 && state.exitCalls === 0);
    state.onClosed();
    ok('closed 回调清除门控并调用 app.quit()',
      api.getOpen() === false && state.quitCalls === 1, JSON.stringify(state));
    api.onBeforeQuit({ preventDefault: () => { state.prevented++; } });
    ok('正常退出流程不再被拦截', state.prevented === 1);
  }
}

// ============================================================================
section('S3. refreshUI 局部重建（真抽取执行，绝不 reload）');
// ============================================================================
const chatSrc = read('src/components/ChatWindow.tsx');
{
  const chatCode = chatSrc.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
  ok('ChatWindow 代码已删除 sessionStorage 刷新标记与 window.location.reload()',
    !chatCode.includes('nianyu:refreshed') && !chatCode.includes('window.location.reload()'));
  ok('refreshNonce 恢复为可写状态',
    /const \[refreshNonce, setRefreshNonce\] = useState\(0\)/.test(chatSrc));
  const s = chatSrc.indexOf('  const refreshUI = () => {');
  const e = chatSrc.indexOf('\n  };', s);
  ok('能定位 refreshUI 函数体', s >= 0 && e > s);
  if (s >= 0 && e > s) {
    const block = chatSrc.slice(s, e + 5);
    const calls = [];
    const record = (name) => (...args) => calls.push([name, ...args]);
    const rafQueue = [];
    const api = new Function(
      'setInput', 'setPendingImages', 'setStreamingMsgs', 'setFailed', 'setRoleMissing',
      'setMembersMissing', 'setConvertPrompt', 'setRefreshNonce', 'showToast', 't', 'load',
      'requestAnimationFrame', 'inputRef',
      `${block}\nreturn refreshUI;`
    )(
      record('setInput'), record('setPendingImages'), record('setStreamingMsgs'),
      record('setFailed'), record('setRoleMissing'), record('setMembersMissing'),
      record('setConvertPrompt'), record('setRefreshNonce'),
      record('showToast'), (k) => k, () => { calls.push(['load']); throw new Error('sync load failure'); },
      (fn) => { rafQueue.push(fn); return rafQueue.length; },
      { current: { focus: record('focus') } }
    );
    api();
    ok('refreshUI 不含 window.location.reload / sessionStorage',
      !/location\.reload|sessionStorage/.test(block));
    ok('8 项局部状态全部重置（含 setRefreshNonce 自增）',
      ['setInput', 'setPendingImages', 'setStreamingMsgs', 'setFailed', 'setRoleMissing',
        'setMembersMissing', 'setConvertPrompt', 'setRefreshNonce'].every((n) => calls.some((c) => c[0] === n)) &&
      calls.find((c) => c[0] === 'setInput')[1] === '' &&
      calls.find((c) => c[0] === 'setRefreshNonce')[1](3) === 4,
      JSON.stringify(calls.map((c) => c[0])));
    const toastIdx = calls.findIndex((c) => c[0] === 'showToast');
    const loadIdx = calls.findIndex((c) => c[0] === 'load');
    ok('toast 先于 load() 显示，且 load() 同步异常被兜底',
      toastIdx >= 0 && loadIdx > toastIdx && calls[toastIdx][1] === 'chat.refreshUIDone');
    rafQueue.shift()();
    rafQueue.shift()();
    ok('双帧 rAF 后聚焦输入框（load 异常不阻断）',
      calls.filter((c) => c[0] === 'focus').length === 1);
  }
  // 视觉淡入 + animControl 门控
  const css = read('src/styles/index.css');
  const anim = read('src/utils/animControl.ts');
  ok('ChatWindow 根容器带 chat-refresh-flash 与奇偶 animation-name',
    /chat-refresh-flash/.test(chatSrc) && /data-refresh-anim/.test(chatSrc));
  ok('CSS 定义 0.2s linear 整块淡入（纯视觉、不改布局）',
    /@keyframes chatRefreshInA/.test(css) && /@keyframes chatRefreshInB/.test(css) &&
    /chat-refresh-flash\[data-refresh-anim='a'\]\s*\{\s*animation:\s*chatRefreshInA calc\(0\.2s \* var\(--anim-speed, 1\)\) linear/.test(css) &&
    /chat-refresh-flash\[data-refresh-anim='b'\]\s*\{\s*animation:\s*chatRefreshInB calc\(0\.2s \* var\(--anim-speed, 1\)\) linear/.test(css));
  ok('chat-refresh-flash 已登记 animControl theme 组（三档门控生效）',
    /id: 'theme'[\s\S]{0,4000}?\.chat-refresh-flash/.test(anim));
}

// ============================================================================
section('M1. 自绘日期/颜色选择器补入场动画');
// ============================================================================
{
  const css = read('src/styles/index.css');
  const dt = /\.dt-picker-panel\s*\{([^}]*)\}/.exec(css);
  const cp = /\.color-picker-panel\s*\{([^}]*)\}/.exec(css);
  ok('.dt-picker-panel 有 popupLinearIn 0.16s linear 入场动画',
    !!dt && /animation:\s*popupLinearIn calc\(0\.16s \* var\(--anim-speed, 1\)\) linear;/.test(dt[1]));
  ok('.color-picker-panel 有 popupLinearIn 0.16s linear 入场动画',
    !!cp && /animation:\s*popupLinearIn calc\(0\.16s \* var\(--anim-speed, 1\)\) linear;/.test(cp[1]));
  ok('两者 .leaving 退场动画保持 popupLinearOut 不变',
    /\.dt-picker-panel\.leaving\s*\{\s*animation:\s*popupLinearOut/.test(css) &&
    /\.color-picker-panel\.leaving\s*\{\s*animation:\s*popupLinearOut/.test(css));
}

// ============================================================================
section('B4. 不常用聊天展开后侧栏可滚动 + 光标按需兜底无空转轮询');
// ============================================================================
{
  const css = read('src/styles/index.css');
  const lp = /\.sidebar-pane > \.list-pane\s*\{([^}]*)\}/.exec(css);
  const ls = /\.list-scroll\s*\{([^}]*)\}/.exec(css);
  ok('.sidebar-pane > .list-pane 显式限高 100% + min-height:0（不常用聊天展开可滚）',
    !!lp && /height:\s*100%/.test(lp[1]) && /min-height:\s*0/.test(lp[1]));
  ok('.list-scroll 保留 flex:1 + overflow-y:auto + min-height:0',
    !!ls && /flex:\s*1/.test(ls[1]) && /overflow-y:\s*auto/.test(ls[1]) && /min-height:\s*0/.test(ls[1]));
  const eng = read('src/cursor/cursorEngine.ts');
  ok('动态光标屏幕坐标兜底为按需单发定时链（无常驻 setInterval）',
    /scheduleScreenFallback\(\)/.test(eng) && /cancelScreenFallbackTimer\(\)/.test(eng) &&
    !/setInterval\(\(\) => \{ void this\.pollScreenCursor/.test(eng));
  ok('光标兜底在 e.buttons===0 时彻底停止', /if \(e\.buttons === 0\) \{\s*this\.stopScreenFallback\(\)/.test(eng));
}

console.log(`\nverify-v3057-regression-fixes: ${pass} PASS / ${fail} FAIL`);
if (fail > 0) process.exitCode = 1;
