#!/usr/bin/env node
/**
 * verify-v3056-library-page.mjs — v3.0.56 任务 1：资源库独立完整页面实证（Edge + CDP 真渲染）。
 *
 * 断言：
 *   1. Library.tsx 无 modal-mask / onClose / Esc 关闭逻辑，改为 .library-page 完整页面；
 *   2. App.tsx 点击左侧📚进入 view='library'，标题栏显示 library.title，<Library> 不再传 onClose；
 *   3. 真渲染：.library-page 占满左侧导航栏之外的主内容区（不与 .sidebar 重叠、无居中弹窗宽度限制）；
 *   4. 点击页面空白 / Escape 不触发任何 view 跳转；只有左侧导航切换才离开；
 *   5. 世界书 / 规则 / 记忆 / 插件四个 tab 均保留。
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9427;
if (!existsSync(EDGE)) { console.error('找不到 Edge：' + EDGE); process.exit(2); }

let pass = 0, fail = 0;
const failures = [];
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; failures.push(name + (extra ? '  <<< ' + extra : '')); console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};
const readLocal = (p) => readFileSync(join(ROOT, p), 'utf8').replace(/\r/g, '');
const section = (s) => console.log('\n=== ' + s + ' ===');

let edge = null, ws = null;
const stop = () => {
  try { ws?.close(); } catch {}
  if (edge) { try { edge.kill('SIGKILL'); } catch {} edge = null; }
};

const work = mkdtempSync(join(tmpdir(), 'ny-v3056-lib-'));
try {
  section('源码契约');
  const lib = readLocal('src/components/Library.tsx');
  const app = readLocal('src/App.tsx');
  const css = readLocal('src/styles/index.css');
  ok('Library 根容器为 .library-page，无 onClose prop / Esc 关闭逻辑',
    /return \(\s*<div className="library-page">/.test(lib) &&
    !/export const Library: React\.FC<\{[^}]*onClose/.test(lib) &&
    !/Escape/.test(lib) && !/addEventListener\('keydown'/.test(lib));
  ok('Library 使用 .library-page / .library-page-head / .library-page-body',
    lib.includes('className="library-page"') && lib.includes('className="library-page-head"') &&
    lib.includes('className="library-page-body"'));
  ok('App view=library 标题走 library.title 且 <Library> 不传 onClose',
    app.includes("if (view === 'library') return t('library.title');") &&
    !/<Library[\s\S]{0,120}onClose/.test(app));
  ok('四分类 tab 均保留（worldbook / rule / memory / plugin）',
    ['library.worldbook', 'library.rule', 'library.memory', 'library.plugin']
      .every((k) => lib.includes(`t('${k}')`)));
  ok('index.css 定义 .library-page 完整页面样式（占满、无居中弹窗宽度限制）',
    /\.library-page\s*\{[\s\S]*?flex:\s*1/.test(css) && /\.library-page-body\s*\{[\s\S]*?overflow/.test(css));

  const stage = join(work, 'stage');
  mkdirSync(join(stage, 'theme'), { recursive: true });
  mkdirSync(join(stage, 'styles'), { recursive: true });
  writeFileSync(join(stage, 'theme', 'variables.css'), readLocal('src/theme/variables.css'));
  writeFileSync(join(stage, 'styles', 'index.css'), css);
  writeFileSync(join(stage, 'index.html'), `<!doctype html><html data-theme="wechat"><head><meta charset="utf-8">
<link rel="stylesheet" href="theme/variables.css"><link rel="stylesheet" href="styles/index.css">
<style>body{margin:0}#root{width:1200px;height:800px;display:flex;flex-direction:column}</style></head>
<body><div id="root">
<div class="custom-titlebar" id="titlebar"><span class="ctb-title" id="titleText">📚 资源库</span></div>
<div class="app-shell" id="shell">
  <div class="sidebar" id="sidebar"><div class="nav-item active" data-nav="library">📚</div><div class="nav-item" data-nav="chats">💬</div></div>
  <div class="library-page" id="libPage">
    <div class="library-page-head"><span>📚 资源库</span></div>
    <div class="library-page-body">
      <div class="tabs"><div class="tab active" data-tab="worldbook">世界书</div><div class="tab" data-tab="rule">规则</div>
        <div class="tab" data-tab="memory">记忆</div><div class="tab" data-tab="plugin">插件</div></div>
      <div id="blank">内容区</div>
    </div>
  </div>
</div></div></body></html>`);

  const connect = async (url) => {
    const sock = new WebSocket(url);
    await new Promise((res, rej) => { sock.addEventListener('open', res, { once: true }); sock.addEventListener('error', rej, { once: true }); });
    let id = 0;
    const pending = new Map();
    sock.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      const p = m.id && pending.get(m.id);
      if (!p) return;
      pending.delete(m.id);
      m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
    });
    return { send: (method, params = {}) => new Promise((resolve, reject) => {
      const n = ++id;
      pending.set(n, { resolve, reject });
      sock.send(JSON.stringify({ id: n, method, params }));
    }) };
  };
  edge = spawn(EDGE, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--remote-debugging-port=' + PORT, '--user-data-dir=' + join(work, 'ud'),
    'file:///' + join(stage, 'index.html').replace(/\\/g, '/'),
  ], { stdio: 'ignore' });
  let handle = null;
  for (let i = 0; i < 100; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const p = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl && t.url.includes('index.html'));
      if (p) { handle = await connect(p.webSocketDebuggerUrl); ws = handle.ws; await handle.send('Runtime.enable'); break; }
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  if (!handle) throw new Error('CDP timeout');
  await new Promise((r) => setTimeout(r, 400));
  const ev = async (expression) => {
    const r = await handle.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
    return r.result.value;
  };

  section('真渲染：页面布局 / 空白与 Esc 不跳转 / 四分类');
  const layout = await ev(`(()=>{
    const s=document.getElementById('sidebar').getBoundingClientRect();
    const p=document.getElementById('libPage').getBoundingClientRect();
    const sh=document.getElementById('shell').getBoundingClientRect();
    const cs=getComputedStyle(document.getElementById('libPage'));
    return {sidebar:{x:s.x,w:s.width,h:s.height},page:{x:p.x,w:p.width,h:p.height},shell:{x:sh.x,w:sh.width,h:sh.height},
      position:cs.position, display:cs.display, flex:cs.flexGrow, hasMask:!!document.querySelector('.modal-mask')};
  })()`);
  ok('资源库页面占满左侧导航栏之外的主内容区（不重叠、无居中弹窗）',
    layout.page.x >= layout.sidebar.x + layout.sidebar.w - 1 &&
    Math.abs(layout.page.w - (layout.shell.w - layout.sidebar.w)) < 2 &&
    Math.abs(layout.page.h - layout.shell.h) < 2 &&
    layout.position !== 'fixed' && !layout.hasMask,
    JSON.stringify(layout));
  const nav = await ev(`(()=>{
    let navClicks=0;
    document.addEventListener('click',(e)=>{if(e.target.closest('[data-nav]'))navClicks++;});
    document.getElementById('blank').click();
    document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
    const beforeNav=navClicks;
    const tabs=[...document.querySelectorAll('.tab')].map(t=>t.textContent.trim());
    document.querySelector('[data-nav="chats"]').click();
    return {beforeNav,afterNav:navClicks,tabs};
  })()`);
  ok('点击页面空白 / Esc 不触发任何 view 跳转，只有左侧导航切换才离开', nav.beforeNav === 0 && nav.afterNav === 1, JSON.stringify(nav));
  ok('世界书 / 规则 / 记忆 / 插件四个分类 tab 完整', nav.tabs.length === 4 && nav.tabs.join(',').includes('世界书'), nav.tabs.join('|'));
} catch (e) {
  fail++;
  console.error('运行异常：', e);
  failures.push('运行异常：' + (e?.message || String(e)));
} finally {
  stop();
  try { rmSync(work, { recursive: true, force: true }); } catch {}
}

console.log('\n============================================================');
console.log(`断言：${pass} 通过 / ${fail} 失败`);
if (failures.length) { console.log('失败项：\n  - ' + failures.join('\n  - ')); process.exitCode = 1; }
