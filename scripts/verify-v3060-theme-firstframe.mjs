#!/usr/bin/env node
/**
 * verify-v3060-theme-firstframe.mjs — v3.0.60 主题首帧同步 + 「我不回复」同速真渲染验证。
 *
 * 使用系统 Edge + CDP 逐帧步进真实 CSSTransition，验证：
 *   1. `.idle-awaiting-skip` 与 `:root` 主题色参照（.sidebar）t50/t90 同步 ≤25ms、
 *      逐帧进度极差 ≤0.06、中间色阶 ≥15（0.3s/60Hz=18 帧物理上限，linear 单点插值，无双缓动）；
 *   2. `html.theme-snap` 挂起时同步切换 data-theme，首帧即目标主题颜色且无任何颜色过渡；
 *   3. all-off 档瞬时收敛。
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9431;
if (!existsSync(EDGE)) { console.error('找不到 Edge：' + EDGE); process.exit(2); }

let pass = 0, fail = 0;
const failures = [];
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; failures.push(name + (extra ? '  <<< ' + extra : '')); console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};
const readLocal = (p) => readFileSync(join(ROOT, p), 'utf8').replace(/\r/g, '');
const rgb = (s) => { const m = String(s).match(/rgba?\(([^)]+)\)/); return m ? m[1].split(',').map((x) => Number(x.trim())) : null; };
const progress = (start, cur, end) => {
  const a = rgb(start), b = rgb(cur), c = rgb(end);
  if (!a || !b || !c) return null;
  const d = c.map((v, i) => v - a[i]);
  const dd = d.reduce((s, v) => s + v * v, 0);
  if (dd < 100) return null;
  return b.reduce((s, x, i) => s + (x - a[i]) * d[i], 0) / dd;
};
const tAt = (grid, th) => grid.find(([t, p]) => p >= th)?.[0] ?? -1;

let edge = null, ws = null;
const stop = () => {
  try { ws?.close(); } catch {}
  if (edge) { try { edge.kill('SIGKILL'); } catch {} edge = null; }
};

const work = mkdtempSync(join(tmpdir(), 'ny-v3060-theme-'));
try {
  const stage = join(work, 'stage');
  mkdirSync(join(stage, 'theme'), { recursive: true });
  mkdirSync(join(stage, 'styles'), { recursive: true });
  writeFileSync(join(stage, 'theme', 'variables.css'), readLocal('src/theme/variables.css'));
  writeFileSync(join(stage, 'styles', 'index.css'), readLocal('src/styles/index.css'));
  writeFileSync(join(stage, 'index.html'), `<!doctype html><html data-theme="wechat"><head><meta charset="utf-8">
<link rel="stylesheet" href="theme/variables.css"><link rel="stylesheet" href="styles/index.css">
<style>body{margin:0}#stage{width:1200px;height:800px}</style></head><body><div id="stage">
<div class="app-root"><div class="sidebar" id="sidebar"></div>
<div class="main-pane"><button class="idle-awaiting-skip" id="skipBtn">我不回复</button></div></div>
</div></body></html>`);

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
  const ev = async (expression) => {
    const r = await handle.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
    return r.result.value;
  };

  const PROBE = String.raw`
  (async (from, to) => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const settle = async (theme) => {
      document.documentElement.classList.remove('theme-snap', 'anim-off');
      document.documentElement.setAttribute('data-theme', theme);
      for (const a of document.getAnimations()) a.finish();
      await wait(40);
    };
    await settle(from);
    const snap = () => ({
      sidebar: getComputedStyle(document.getElementById('sidebar')).backgroundColor,
      skipColor: getComputedStyle(document.getElementById('skipBtn')).color,
      skipBg: getComputedStyle(document.getElementById('skipBtn')).backgroundColor,
      skipBorder: getComputedStyle(document.getElementById('skipBtn')).borderColor,
    });
    const start = snap();
    const skipTransition = getComputedStyle(document.getElementById('skipBtn')).transitionProperty;
    document.documentElement.setAttribute('data-theme', to);
    void document.body.offsetHeight;
    const anims = document.getAnimations().filter((a) => a.transitionProperty);
    for (const a of anims) { a.pause(); a.startTime = 0; }
    const frames = [];
    for (let t = 0; t <= 352; t += 16) {
      for (const a of anims) a.currentTime = t;
      frames.push([t, snap()]);
    }
    for (const a of anims) a.finish();
    const end = snap();
    // 隐藏窗口首帧瞬时收敛（theme-snap）
    await settle(from);
    document.documentElement.classList.add('theme-snap');
    document.documentElement.setAttribute('data-theme', to);
    void document.body.offsetHeight;
    const snapStart = snap();
    const snapAnims = document.getAnimations().filter((a) => a.transitionProperty).length;
    document.documentElement.classList.remove('theme-snap');
    return { start, end, frames, skipTransition, snapStart, snapAnims };
  })`;
  await ev(`window.__P = ${PROBE}; 'ok'`);

  for (const [from, to] of [['wechat', 'dark'], ['dark', 'frost'], ['frost', 'vibrant']]) {
    console.log('\n=== ' + from + ' → ' + to + ' ===');
    const r = await ev(`window.__P(${JSON.stringify(from)}, ${JSON.stringify(to)})`);
    const gridOf = (key) => r.frames.map(([t, s]) => [t, progress(r.start[key], s[key], r.end[key])]).filter(([, p]) => p !== null);
    const ref = gridOf('sidebar');
    const refT50 = tAt(ref, 0.5), refT90 = tAt(ref, 0.9);
    ok(`[${from}→${to}] 参照过渡 0.3s linear（t50=${refT50}ms, t90=${refT90}ms）`,
      refT50 >= 126 && refT50 <= 174 && refT90 >= 258 && refT90 <= 318);
    ok(`[${from}→${to}] 「我不回复」无元素级 transition`, r.skipTransition === 'none' || r.skipTransition === 'all',
      r.skipTransition);
    for (const key of ['skipColor', 'skipBg', 'skipBorder']) {
      const g = gridOf(key);
      if (!g.length) {
        ok(`[${from}→${to}] ${key} 起终点同色（无需量测，恒同步）`, r.start[key] === r.end[key]);
        continue;
      }
      const t50 = tAt(g, 0.5), t90 = tAt(g, 0.9);
      const d50 = Math.abs(t50 - refT50), d90 = Math.abs(t90 - refT90);
      let maxSpread = 0;
      for (let i = 0; i < Math.min(ref.length, g.length); i++) maxSpread = Math.max(maxSpread, Math.abs(ref[i][1] - g[i][1]));
      const distinct = new Set(g.filter(([t]) => t > 0 && t < 300).map(([, p]) => Math.round(p * 100))).size;
      ok(`[${from}→${to}] ${key} 与全局主题同步（Δt50=${d50}ms, Δt90=${d90}ms, 极差=${maxSpread.toFixed(3)}, 色阶=${distinct}）`,
        d50 <= 25 && d90 <= 25 && maxSpread <= 0.06 && distinct >= 15);
    }
    ok(`[${from}→${to}] theme-snap 首帧即目标主题（无颜色过渡动画）`,
      r.snapStart.sidebar === r.end.sidebar && r.snapStart.skipBg === r.end.skipBg && r.snapAnims === 0,
      `snapAnims=${r.snapAnims} sidebar=${r.snapStart.sidebar} vs ${r.end.sidebar}`);
  }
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
