#!/usr/bin/env node
/**
 * verify-v3053-theme-sync.mjs — v3.0.53 主题切换「三处同步 + 逐帧顺滑」实证门禁。
 *
 * 复用 verify-v3040-theme-matrix.mjs 的 Edge + CDP 真渲染 / CSSTransition 逐帧步进范式。
 * 直接读取真实 computed backgroundColor / borderColor，验证：
 *   1. 主窗选中态 (.sidebar .nav-item.active)、设置选中态 (.settings-nav-item.active)、
 *      设置搜索框 (.settings-search-input 的 borderColor) 与侧栏底色 (.sidebar) 的
 *      t50 / t90 同步（≤25ms）且逐帧进度极差 ≤0.06；
 *   2. 每处过渡期间存在 ≥6 个不同中间色（顺滑逐帧渐变，绝无「直接黑切白」瞬跳）；
 *   3. 未选中项 hover 仍保留元素级 transition（淡入淡出不被误删）；
 *   4. html.anim-off 三档全关时瞬时收敛（全局总控仍生效）。
 *
 * 无新依赖：Node 内置 WebSocket + 系统 Edge。
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9423;
if (!existsSync(EDGE)) { console.error('找不到 Edge：' + EDGE); process.exit(2); }

let pass = 0, fail = 0;
const failures = [];
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; failures.push(name + (extra ? '  <<< ' + extra : '')); console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};
const readLocal = (p) => readFileSync(join(ROOT, p), 'utf8').replace(/\r/g, '');
// v3.0.66：主题混色层（color-mix in oklab）令牌的 computed 串可能是 oklab()/color(srgb)，
// 统一解析为 sRGB 0~255 三元组（oklab→线性 RGB→gamma 展开），供 progress() 投影使用。
const srgb255 = (s) => {
  s = String(s).trim();
  let m = s.match(/^rgba?\(([^)]+)\)$/i);
  if (m) {
    const parts = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
    if (parts.length >= 3 && parts.slice(0, 3).every(Number.isFinite)) {
      return parts.slice(0, 3).map((x) => Math.round(x * 255));
    }
    return null;
  }
  m = s.match(/^color\(\s*srgb\s+([^)]+)\)$/i);
  if (m) {
    const parts = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
    if (parts.length >= 3 && parts.slice(0, 3).every(Number.isFinite)) {
      return parts.slice(0, 3).map((x) => Math.round(x * 255));
    }
    return null;
  }
  m = s.match(/^oklab\(\s*([^)]+)\)$/i);
  if (m) {
    const parts = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
    if (parts.length >= 3 && parts.slice(0, 3).every(Number.isFinite)) {
      const [L, A, B] = parts;
      const l_ = L + 0.3963377774 * A + 0.2158037575 * B;
      const m_ = L - 0.1055613458 * A - 0.0638541728 * B;
      const s_ = L - 0.0894841775 * A - 1.2914855480 * B;
      const l3 = l_ ** 3, m3 = m_ ** 3, s3 = s_ ** 3;
      const lr = 4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3;
      const lg = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3;
      const lb = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.7076147010 * s3;
      const gm = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
      return [lr, lg, lb].map((v) => Math.round(Math.max(0, Math.min(1, gm(v))) * 255));
    }
    return null;
  }
  return null;
};
const rgb = (s) => srgb255(s);
const progress = (start, cur, end) => {
  const a = rgb(start), b = rgb(cur), c = rgb(end);
  if (!a || !b || !c) return null;
  const d = c.map((v, i) => v - a[i]);
  const dd = d.reduce((s, v) => s + v * v, 0);
  if (dd < 100) return null; // 起终点同色，不参与同步量测
  return b.reduce((s, x, i) => s + (x - a[i]) * d[i], 0) / dd;
};
const tAt = (grid, th) => grid.find(([t, p]) => p >= th)?.[0] ?? -1;

let edge = null, ws = null;
const stop = () => {
  try { ws?.close(); } catch {}
  if (edge) { try { edge.kill('SIGKILL'); } catch {} edge = null; }
};

const work = mkdtempSync(join(tmpdir(), 'ny-v3053-sync-'));
try {
  const stage = join(work, 'stage');
  mkdirSync(join(stage, 'theme'), { recursive: true });
  mkdirSync(join(stage, 'styles'), { recursive: true });
  writeFileSync(join(stage, 'theme', 'variables.css'), readLocal('src/theme/variables.css'));
  writeFileSync(join(stage, 'styles', 'index.css'), readLocal('src/styles/index.css'));
  writeFileSync(join(stage, 'styles', 'character-panel.css'), readLocal('src/styles/character-panel.css'));
  writeFileSync(join(stage, 'index.html'), `<!doctype html><html data-theme="wechat"><head><meta charset="utf-8">
<link rel="stylesheet" href="theme/variables.css"><link rel="stylesheet" href="styles/index.css">
<style>body{margin:0}#stage{width:1200px;height:800px}</style></head><body><div id="stage">
<div class="app-root" id="app">
  <div class="sidebar" id="sidebar">
    <div class="nav-item" id="navIdle">x</div>
    <div class="nav-item active" id="navActive">x</div>
  </div>
  <div class="main-pane" id="mainPane">
    <div class="settings-nav" id="settingsNav">
      <button class="settings-nav-item" id="setNavIdle">x</button>
      <button class="settings-nav-item active" id="setNavActive">x</button>
    </div>
    <input class="settings-search-input" id="settingsSearch" value="q">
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
  const ev = async (expression) => {
    const r = await handle.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
    return r.result.value;
  };

  // 探针：切换主题，暂停所有 CSSTransition，在 16ms 均匀网格上步进并读取真实 computed 颜色
  const PROBE = String.raw`
  (async (from, to) => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const settle = async (theme) => {
      document.documentElement.setAttribute('data-theme', theme);
      document.documentElement.classList.remove('anim-off');
      const anims = document.getAnimations();
      for (const a of anims) { a.finish(); }
      await wait(40);
    };
    await settle(from);
    const ids = ['sidebar','navIdle','navActive','settingsNav','setNavIdle','setNavActive','settingsSearch'];
    const props = { sidebar:'backgroundColor', navIdle:'backgroundColor', navActive:'backgroundColor',
      settingsNav:'backgroundColor', setNavIdle:'backgroundColor', setNavActive:'backgroundColor',
      settingsSearch:'borderColor' };
    const snapshot = () => Object.fromEntries(ids.map((id) => [id, getComputedStyle(document.getElementById(id))[props[id]]]));
    const start = snapshot();
    // v3.0.66：与生产 ThemeContext 同构的 OKLab 编排 —— 快照当前解析色写入 --X-from，
    // theme-snap 帧内 lerp 归 0 并切换 data-theme（-to 换新），松开后 lerp 0→1 线性过渡。
    // CSSTransition 步进（下方 getAnimations）会同时驱动 --theme-lerp 与其余令牌，同步性断言不变。
    const LERP = ['--color-panel','--color-panel-alt','--color-nav-bg','--color-chat-bg','--color-input-bg',
      '--color-border','--color-text','--color-text-secondary','--color-text-muted','--color-nav-icon',
      '--titlebar-text','--titlebar-icon'];
    const rootEl = document.documentElement;
    const readTok = (t) => {
      const p = document.createElement('span');
      p.style.position = 'fixed'; p.style.visibility = 'hidden'; p.style.pointerEvents = 'none';
      p.style.color = 'var(' + t + ')';
      rootEl.appendChild(p);
      const c = getComputedStyle(p).color;
      p.remove();
      return c;
    };
    const froms = LERP.map(readTok);
    // v3.0.66：与生产 themeLerp 同构的四步编排（快照帧 transition:none 只归零 lerp；
    // 换主题在过渡恢复后进行，直接令牌过渡不被吞）
    const prevTrans = rootEl.style.getPropertyValue('transition');
    rootEl.style.setProperty('transition', 'none');
    LERP.forEach((t, i) => { if (froms[i]) rootEl.style.setProperty(t + '-from', froms[i]); });
    rootEl.style.setProperty('--theme-lerp', '0');
    void document.body.offsetHeight;
    rootEl.style.removeProperty('transition');
    if (prevTrans) rootEl.style.setProperty('transition', prevTrans);
    void document.body.offsetHeight;
    document.documentElement.setAttribute('data-theme', to);
    void document.body.offsetHeight;
    rootEl.style.setProperty('--theme-lerp', '1');
    void document.body.offsetHeight;
    const anims = document.getAnimations().filter((a) => a.transitionProperty);
    for (const a of anims) { a.pause(); a.startTime = 0; }
    const frames = [];
    for (let t = 0; t <= 480; t += 16) {
      for (const a of anims) a.currentTime = t;
      frames.push([t, snapshot()]);
    }
    for (const a of anims) a.finish();
    const end = snapshot();
    // 未选中项 hover 是否仍有元素级过渡（CSS 声明检查）
    const navIdleTrans = getComputedStyle(document.getElementById('navIdle')).transitionProperty;
    const setNavIdleTrans = getComputedStyle(document.getElementById('setNavIdle')).transitionProperty;
    const searchTrans = getComputedStyle(document.getElementById('settingsSearch')).transitionProperty;
    const navActiveTrans = getComputedStyle(document.getElementById('navActive')).transitionProperty;
    const setNavActiveTrans = getComputedStyle(document.getElementById('setNavActive')).transitionProperty;
    // all-off 门禁：瞬时收敛
    document.documentElement.classList.add('anim-off');
    for (const a of document.getAnimations()) a.finish();
    await settle(from);
    document.documentElement.classList.add('anim-off');
    document.documentElement.setAttribute('data-theme', to);
    void document.body.offsetHeight;
    const offFrames = [];
    const offAnims = document.getAnimations().filter((a) => a.transitionProperty);
    for (const a of offAnims) { a.pause(); a.startTime = 0; }
    for (let t = 0; t <= 48; t += 16) {
      for (const a of offAnims) a.currentTime = t;
      offFrames.push([t, snapshot()]);
    }
    document.documentElement.classList.remove('anim-off');
    return { start, end, frames, offFrames, navIdleTrans, setNavIdleTrans, searchTrans, navActiveTrans, setNavActiveTrans };
  })`;
  await ev(`window.__P = ${PROBE}; 'ok'`);

  const PAIRS = [['wechat', 'dark'], ['dark', 'frost'], ['frost', 'vibrant'], ['vibrant', 'frost']];
  const TARGETS = ['navActive', 'setNavActive', 'settingsSearch'];
  const REF = 'sidebar';
  for (const [from, to] of PAIRS) {
    console.log('\n=== ' + from + ' → ' + to + ' ===');
    const r = await ev(`window.__P(${JSON.stringify(from)}, ${JSON.stringify(to)})`);
    const curves = {};
    for (const id of [REF, ...TARGETS]) {
      const grid = r.frames.map(([t, snap]) => [t, progress(r.start[id], snap[id], r.end[id])]);
      const valid = grid.filter(([, p]) => p !== null);
      curves[id] = {
        grid: valid,
        t50: tAt(valid, 0.5),
        t90: tAt(valid, 0.9),
        distinct: new Set(valid.filter(([t, p]) => t > 0 && t < 300).map(([, p]) => Math.round(p * 100))).size,
      };
    }
    const ref = curves[REF];
    ok(`[${from}→${to}] 侧栏底色参照存在平滑过渡（t50=${ref.t50}ms, t90=${ref.t90}ms）`,
      ref.t50 >= 108 && ref.t90 <= 320 && ref.distinct >= 15, `t50=${ref.t50} t90=${ref.t90} distinct=${ref.distinct}`);
    for (const id of TARGETS) {
      const c = curves[id];
      const d50 = Math.abs(c.t50 - ref.t50), d90 = Math.abs(c.t90 - ref.t90);
      let maxSpread = 0;
      const n = Math.min(ref.grid.length, c.grid.length);
      for (let i = 0; i < n; i++) maxSpread = Math.max(maxSpread, Math.abs(ref.grid[i][1] - c.grid[i][1]));
      ok(`[${from}→${to}] ${id} 与侧栏底色同步（Δt50=${d50}ms, Δt90=${d90}ms, 逐帧极差=${maxSpread.toFixed(3)}）`,
        d50 <= 25 && d90 <= 25 && maxSpread <= 0.06, `t50=${c.t50} t90=${c.t90}`);
      ok(`[${from}→${to}] ${id} 顺滑逐帧渐变非瞬跳（中间色阶=${c.distinct}）`,
        c.distinct >= 15, `distinct=${c.distinct}`);
      const first = r.offFrames[0][1][id], last = r.offFrames[r.offFrames.length - 1][1][id];
      ok(`[${from}→${to}] ${id} 受 all-off 总控（首帧即终态）`, first === last && last === r.end[id],
        `first=${first} last=${last} end=${r.end[id]}`);
    }
    // v3.0.62：元素级主题色过渡全清（交由 :root 0.3s linear 唯一点插值），
    // 保留非颜色交互过渡（opacity/transform/box-shadow）
    ok(`[${from}→${to}] 未选中项无元素级主题色双缓动（sidebar=${r.navIdleTrans}, settings=${r.setNavIdleTrans}）`,
      r.navIdleTrans.includes('all') && !/\b(background|background-color|color|border-color)\b/.test(r.setNavIdleTrans),
      `${r.navIdleTrans} | ${r.setNavIdleTrans}`);
    ok(`[${from}→${to}] 三处无元素级主题色双缓动（search=${r.searchTrans}, navActive=${r.navActiveTrans}, setNavActive=${r.setNavActiveTrans}）`,
      !/\b(background|border-color|color)\b/.test(r.searchTrans + ' ' + r.navActiveTrans + ' ' + r.setNavActiveTrans),
      `${r.searchTrans} | ${r.navActiveTrans} | ${r.setNavActiveTrans}`);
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
