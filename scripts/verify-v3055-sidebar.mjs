#!/usr/bin/env node
/**
 * verify-v3055-sidebar.mjs — v3.0.55 主界面侧边栏收起/弹出线性动画真渲染门禁。
 * 断言：
 *   1. App.tsx 始终挂载 ChatList，仅用 .sidebar-pane.collapsed 控制收放；
 *   2. 真实 CSS 下 .sidebar-pane 展开与收起两个方向均生成 width 0.28s linear CSSTransition；
 *   3. 16ms 网格步进出现 ≥6 个中间宽度，48ms/224ms 符合线性；
 *   4. animControl.applyAnimControl 的 all-off 与 custom panel:false 门禁下瞬时收敛；
 *   5. animControl.ts panel 组已登记 .sidebar-pane。
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildSync } from 'esbuild';

const ROOT = resolve(import.meta.dirname, '..');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9427;
if (!existsSync(EDGE)) { console.error('找不到 Edge：' + EDGE); process.exit(2); }
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};
const readLocal = (p) => readFileSync(join(ROOT, p), 'utf8').replace(/\r/g, '');
let edge = null, ws = null;
const stop = () => { try { ws?.close(); } catch {} if (edge) { try { edge.kill('SIGKILL'); } catch {} edge = null; } };
const work = mkdtempSync(join(tmpdir(), 'ny-v3055-sidebar-'));
try {
  console.log('=== A. 源码契约 ===');
  const css = readLocal('src/styles/index.css');
  const app = readLocal('src/App.tsx');
  const ac = readLocal('src/utils/animControl.ts');
  ok('App.tsx 始终挂载 ChatList，用 .sidebar-pane.collapsed 控制',
    app.includes('className={`sidebar-pane${sidebarCollapsed ? \' collapsed\' : \'\'}`}') &&
    !/\{!sidebarCollapsed && \(\s*<ChatList/.test(app));
  ok('index.css .sidebar-pane 为 linear 线性过渡',
    /\.sidebar-pane\s*\{[^}]*transition:\s*width calc\(0\.28s \* var\(--anim-speed, 1\)\) linear;/.test(css));
  ok('index.css .sidebar-pane.collapsed 宽度归零且禁指针',
    /\.sidebar-pane\.collapsed\s*\{[^}]*width:\s*0;[^}]*pointer-events:\s*none;/.test(css));
  ok('animControl.ts panel 组已登记 .sidebar-pane', ac.includes("'.sidebar-pane'"));

  const stage = join(work, 'stage');
  mkdirSync(join(stage, 'theme'), { recursive: true });
  mkdirSync(join(stage, 'styles'), { recursive: true });
  writeFileSync(join(stage, 'theme', 'variables.css'), readLocal('src/theme/variables.css'));
  writeFileSync(join(stage, 'styles', 'index.css'), css);
  writeFileSync(join(stage, 'styles', 'character-panel.css'), readLocal('src/styles/character-panel.css'));
  writeFileSync(join(stage, 'index.html'), `<!doctype html><html data-theme="wechat"><head><meta charset="utf-8">
<link rel="stylesheet" href="theme/variables.css"><link rel="stylesheet" href="styles/index.css">
<style>body{margin:0}#stage{display:flex;width:1200px;height:600px}.app-shell{display:flex;height:100%}</style></head>
<body><div class="app-root"><div class="app-shell">
<div class="sidebar-pane" id="pane"><div class="list-pane" style="height:200px">LIST</div></div>
<div class="main-pane" style="flex:1">MAIN</div>
</div></div></body></html>`);
  const gate = buildSync({ entryPoints: [join(ROOT, 'src/utils/animControl.ts')], bundle: true, format: 'cjs', write: false, platform: 'node' }).outputFiles[0].text;
  const gateMod = { exports: {} };
  new Function('module', 'exports', 'require', gate)(gateMod, gateMod.exports, require);

  const connect = async (url) => {
    const sock = new WebSocket(url);
    await new Promise((res, rej) => { sock.addEventListener('open', res, { once: true }); sock.addEventListener('error', rej, { once: true }); });
    ws = sock;
    let id = 0; const pending = new Map();
    sock.addEventListener('message', (ev) => { const m = JSON.parse(ev.data); const p = m.id && pending.get(m.id); if (p) { pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); } });
    return { send: (method, params = {}) => new Promise((resolve, reject) => { const n = ++id; pending.set(n, { resolve, reject }); sock.send(JSON.stringify({ id: n, method, params })); }) };
  };
  edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--remote-debugging-port=' + PORT, '--user-data-dir=' + join(work, 'ud'),
    'file:///' + join(stage, 'index.html').replace(/\\/g, '/')], { stdio: 'ignore' });
  let h = null;
  for (let i = 0; i < 100; i++) {
    try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); const p = l.find(x => x.type === 'page' && x.url.includes('index.html'));
      if (p) { h = await connect(p.webSocketDebuggerUrl); await h.send('Runtime.enable'); break; } } catch {}
    await new Promise(r => setTimeout(r, 200));
  }
  if (!h) throw new Error('CDP timeout');
  await new Promise(r => setTimeout(r, 1200));
  const ev = async (expression) => { const r = await h.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };

  console.log('\n=== B. 真渲染线性动画（展开与收起） ===');
  const r = await ev(`(() => {
    const pane = document.getElementById('pane');
    document.documentElement.style.setProperty('--anim-speed', '1');
    const check = (toCollapsed) => {
      pane.classList.toggle('collapsed', toCollapsed);
      void document.body.offsetHeight;
      const anims = document.getAnimations().filter(a => a.transitionProperty === 'width');
      const frames = [];
      for (let t = 0; t <= 320; t += 16) {
        for (const a of document.getAnimations()) a.currentTime = t;
        frames.push([t, Math.round(pane.getBoundingClientRect().width)]);
      }
      for (const a of document.getAnimations()) a.finish();
      return { prop: anims[0]?.transitionProperty, dur: anims[0]?.effect?.getTiming().duration,
        easing: anims[0]?.effect?.getTiming().easing, frames };
    };
    const collapse = check(true);
    const expand = check(false);
    // 门禁测试：all-off 与 custom panel:false
    const gateCss = ${JSON.stringify(gateMod.exports ? '' : '')};
    return { collapse, expand, start: pane.getBoundingClientRect().width };
  })()`);
  // 注入真实 animControl 门控 CSS 后测试瞬时收敛
  const doc = { documentElement: { style: { setProperty() {}, removeProperty() {}, getPropertyValue() { return '1'; } }, classList: { toggle() {} }, setAttribute() {}, removeAttribute() {} }, head: { appendChild() {} }, querySelector() { return null; }, createElement() { return { setAttribute() {}, textContent: '', isConnected: false }; } };
  const fakeDoc = {
    documentElement: {
      style: { setProperty() {}, removeProperty() {}, getPropertyValue: () => '1' },
      classList: { toggle(c, on) { this._off = on; }, contains: (c) => !!this[c] },
      setAttribute() {}, removeAttribute() {},
    },
    head: { appendChild() {} },
    querySelector: () => null,
    createElement: () => ({ setAttribute() {}, textContent: '', isConnected: false }),
  };
  let gateCss = '';
  fakeDoc.createElement = () => ({ setAttribute() {}, set textContent(v) { gateCss = v; }, get textContent() { return gateCss; }, isConnected: false });
  gateMod.exports.applyAnimControl(fakeDoc, { animMode: 'all-off' }, 'main');
  const offStyle = gateCss;
  gateMod.exports.applyAnimControl(fakeDoc, { animMode: 'custom', animGroups: { panel: false } }, 'main');
  const customStyle = gateCss;
  await ev(`(() => { const s = document.createElement('style'); s.id='gate'; s.textContent = ${JSON.stringify(offStyle)}; document.head.appendChild(s); })()`);
  const offRes = await ev(`(() => { document.documentElement.classList.add('anim-off'); const p=document.getElementById('pane'); p.classList.add('collapsed'); void document.body.offsetHeight; const a=document.getAnimations().filter(x=>x.transitionProperty==='width'); return {n:a.length, w:Math.round(p.getBoundingClientRect().width)}; })()`);
  await ev(`document.getElementById('gate').textContent = ${JSON.stringify(customStyle)}`);
  const customRes = await ev(`(() => { const p=document.getElementById('pane'); p.classList.remove('collapsed'); void document.body.offsetHeight; const a=document.getAnimations().filter(x=>x.transitionProperty==='width'); return {n:a.length, w:Math.round(p.getBoundingClientRect().width)}; })()`);

  for (const [name, x] of [['收起', r.collapse], ['弹出', r.expand]]) {
    ok(`${name}方向生成 width CSSTransition`, x.prop === 'width', String(x.prop));
    ok(`${name}方向时长 0.28s 且 linear`, x.dur === 280 && x.easing === 'linear', `${x.dur}ms ${x.easing}`);
    const distinct = new Set(x.frames.filter(([t]) => t > 0 && t < 280).map(([, w]) => w)).size;
    ok(`${name}方向出现 ≥6 个中间宽度（非瞬跳）`, distinct >= 6, `distinct=${distinct}`);
    const at48 = x.frames.find(([t]) => t === 48)[1], at224 = x.frames.find(([t]) => t === 224)[1];
    ok(`${name}方向 48ms/224ms 进度符合线性`, (name === '收起' ? at48 > at224 : at48 < at224), `48ms=${at48} 224ms=${at224}`);
  }
  ok('all-off 档瞬时收敛（无 width 过渡、宽度已终态）', offRes.n === 0 && offRes.w === 0, JSON.stringify(offRes));
  ok('custom 档关闭 panel 组瞬时收敛', customRes.n === 0 && customRes.w > 200, JSON.stringify(customRes));
} catch (e) {
  fail++; console.error('运行异常：', e);
} finally {
  stop();
  try { rmSync(work, { recursive: true, force: true }); } catch {}
}
console.log('\n============================================================');
console.log(`断言：${pass} 通过 / ${fail} 失败`);
if (fail) process.exitCode = 1;
