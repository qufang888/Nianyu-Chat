#!/usr/bin/env node
/**
 * verify-v3054-fold-anim.mjs — v3.0.54 Bug 3 真渲染实证（Edge + CDP CSSTransition 逐帧步进）。
 *
 * 复用 verify-v3053-theme-sync.mjs 的 Edge + CDP 范式，加载真实 src/styles/index.css 与
 * src/theme/variables.css，构造 ChatList / Settings 的真实 DOM 结构：
 *   - `.advanced-section[data-open]` + `.advanced-body` + `.advanced-body-inner`
 *   - `.inactive-folder-head` + `.inactive-folder-body.open`（兄弟节点，.open 在 body 上）
 *
 * 断言：
 *   1. 有 --anim-speed 与无 --anim-speed 两种情况下，展开与收回两个方向都生成
 *      transitionProperty 含 grid-template-rows、transitionDuration≈0.28s、
 *      transitionTimingFunction===linear 的 CSSTransition；
 *   2. 16ms 网格步进出现 ≥6 个中间高度值，且 48ms/224ms 进度符合线性（排除 ease 瞬跳）；
 *   3. html.anim-off 与 html[data-anim-off~="panel"] 门禁下瞬时收敛（真实调用
 *      animControl.applyAnimControl 生成门禁 CSS，证明三档总控继续生效）；
 *   4. 源码契约：.inactive-folder-body.open 与 ChatList DOM 一致，无无 fallback 的
 *      calc(0.28s * var(--anim-speed))，旧 ease 箭头规则已清理。
 */
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildSync } from 'esbuild';

const ROOT = resolve(import.meta.dirname, '..');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9426;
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

const work = mkdtempSync(join(tmpdir(), 'ny-v3054-fold-'));
try {
  section('源码契约（ChatList DOM 与 index.css）');
  const css = readLocal('src/styles/index.css');
  const chatList = readLocal('src/components/ChatList.tsx');
  ok('ChatList DOM 的 .open 挂在 .inactive-folder-body 自身，且有单层 .inactive-folder-body-inner 包裹',
    chatList.includes('className={`inactive-folder-body${folderOpen ? \' open\' : \'\'}`}') &&
    chatList.includes('className={`inactive-folder-head${folderOpen ? \' open\' : \'\'}`}') &&
    chatList.includes('className="inactive-folder-body-inner"') &&
    /\.inactive-folder-body-inner\s*\{[^}]*overflow:\s*hidden;[^}]*min-height:\s*0/.test(css));
  ok('index.css 使用 .inactive-folder-body.open 选择器（与 DOM 一致）',
    /\.inactive-folder-body\.open\s*\{/.test(css) &&
    !/\.inactive-folder-head\.open\s+\.inactive-folder-body\s*\{/.test(css));
  ok('四处折叠动画均无缺 fallback 的 var(--anim-speed)',
    !/calc\(0\.28s \* var\(--anim-speed\)\)/.test(css));
  ok('四处折叠动画均为 calc(0.28s * var(--anim-speed, 1)) linear',
    (css.match(/transition:\s*(grid-template-rows|transform)\s+calc\(0\.28s \* var\(--anim-speed, 1\)\) linear;/g) || []).length >= 4);
  ok('旧 .inactive-folder-caret ease 过渡规则已清理',
    !/\.inactive-folder-caret\s*\{[^}]*transition:\s*transform var\(--transition\)/.test(css));
  ok('animControl.ts panel 组仍登记 4 个折叠选择器',
    ['.advanced-body', '.advanced-caret', '.inactive-folder-body', '.inactive-folder-caret']
      .every((s) => readLocal('src/utils/animControl.ts').includes(s)));

  const stage = join(work, 'stage');
  mkdirSync(join(stage, 'theme'), { recursive: true });
  mkdirSync(join(stage, 'styles'), { recursive: true });
  writeFileSync(join(stage, 'theme', 'variables.css'), readLocal('src/theme/variables.css'));
  writeFileSync(join(stage, 'styles', 'index.css'), css);
  // 真转译 animControl.ts，供页面调用 applyAnimControl 生成真实门禁样式
  const acBundle = buildSync({
    entryPoints: [join(ROOT, 'src/utils/animControl.ts')],
    bundle: true, format: 'iife', globalName: 'AC', platform: 'browser', write: false,
  }).outputFiles[0].text;
  writeFileSync(join(stage, 'ac.js'), acBundle);
  writeFileSync(join(stage, 'index.html'), `<!doctype html><html data-theme="wechat"><head><meta charset="utf-8">
<link rel="stylesheet" href="theme/variables.css"><link rel="stylesheet" href="styles/index.css">
<style>body{margin:0}#stage{width:1000px;height:700px}</style></head><body><div id="stage">
<div class="app-root">
  <div class="sidebar">
    <div class="list-pane">
      <div class="inactive-folder-head" id="folderHead">
        <span class="inactive-folder-caret" id="folderCaret">▾</span>
        <span class="inactive-folder-name">不常用聊天</span>
      </div>
      <div class="inactive-folder-body" id="folderBody">
        <div class="inactive-folder-body-inner" id="folderInner">
          <div class="list-item">不常用会话 A</div>
          <div class="list-item">不常用会话 B</div>
          <div class="list-item">不常用会话 C</div>
          <div style="height:100px">占位</div>
        </div>
      </div>
    </div>
  </div>
  <div class="main-pane">
    <div class="advanced-section" id="advSection" data-open="false">
      <button class="advanced-toggle" id="advToggle"><span class="advanced-caret" id="advCaret">▸</span>高级设置</button>
      <div class="advanced-body" id="advBody">
        <div class="advanced-body-inner" id="advInner"><div style="height:200px">高级设置内容</div></div>
      </div>
    </div>
  </div>
</div></div><script src="ac.js"></script></body></html>`);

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

  // 真渲染探针：设置档位/速度，切换 open 态，暂停所有 CSSTransition，在 16ms 网格上步进读取真实高度
  const PROBE = String.raw`
  (async (target, open, speedMode, gateMode) => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const root = document.documentElement;
    for (const a of document.getAnimations()) a.finish();
    root.classList.remove('anim-off');
    root.removeAttribute('data-anim-off');
    for (const p of [...root.style]) if (p.startsWith('--anim-speed')) root.style.removeProperty(p);
    const adv = document.getElementById('advSection');
    const head = document.getElementById('folderHead');
    const body = document.getElementById('folderBody');
    const setOpen = (v) => {
      adv.dataset.open = String(v);
      head.classList.toggle('open', v);
      body.classList.toggle('open', v);
    };
    setOpen(!open);
    await wait(30);
    if (gateMode === 'all-on') AC.applyAnimControl(document, { enableAnimations: true, animMode: 'all-on' }, 'main');
    if (gateMode === 'anim-off') AC.applyAnimControl(document, { enableAnimations: false, animMode: 'all-off' }, 'main');
    if (gateMode === 'panel-off') AC.applyAnimControl(document, { enableAnimations: true, animMode: 'custom', animGroups: { panel: false } }, 'main');
    if (speedMode === 'with-speed') root.style.setProperty('--anim-speed', '1');
    else for (const p of [...root.style]) if (p.startsWith('--anim-speed')) root.style.removeProperty(p);
    const speedVar = getComputedStyle(root).getPropertyValue('--anim-speed').trim();
    setOpen(open);
    void document.body.offsetHeight;
    const el = target === 'adv' ? document.getElementById('advBody') : body;
    const cs = getComputedStyle(el);
    const css = {
      transitionProperty: cs.transitionProperty,
      transitionDuration: cs.transitionDuration,
      transitionTimingFunction: cs.transitionTimingFunction,
      gridTemplateRows: cs.gridTemplateRows,
    };
    const anims = document.getAnimations().filter((a) => a.transitionProperty && a.transitionProperty.includes('grid-template-rows'));
    for (const a of anims) { a.pause(); a.startTime = 0; }
    const heights = [];
    for (let t = 0; t <= 352; t += 16) {
      for (const a of anims) a.currentTime = t;
      heights.push(Math.round(el.getBoundingClientRect().height * 100) / 100);
    }
    for (const a of anims) a.finish();
    return { speedVar, css, heights, animationCount: anims.length,
      gateClass: root.classList.contains('anim-off'), gateAttr: root.getAttribute('data-anim-off') || '' };
  })`;
  await ev(`window.__P = ${PROBE}; 'ok'`);

  const checkLinear = (label, mode, r, opening) => {
    const h = r.heights;
    const min = Math.min(...h), max = Math.max(...h);
    const distinct = new Set(h.filter((v) => v > min + 2 && v < max - 2).map((v) => Math.round(v))).size;
    const okDir = opening
      ? h.every((v, i) => i === 0 || v >= h[i - 1] - 0.5)
      : h.every((v, i) => i === 0 || v <= h[i - 1] + 0.5);
    // 进度按「本次变化方向」归一化：展开 (val-min)/(max-min)，收缩 (max-val)/(max-min)
    const pAt = (ms) => {
      const idx = Math.round(ms / 16);
      const val = h[idx];
      const norm = (val - min) / (max - min || 1);
      return opening ? norm : 1 - norm;
    };
    const p48 = pAt(48), p224 = pAt(224);
    ok(`[${label}][${mode}] CSSTransition 含 grid-template-rows / 0.28s / linear`,
      r.animationCount > 0 && r.css.transitionProperty.includes('grid-template-rows') &&
      Math.abs(parseFloat(r.css.transitionDuration) - 0.28) < 0.01 &&
      r.css.transitionTimingFunction === 'linear',
      `anims=${r.animationCount} ${JSON.stringify(r.css)}`);
    ok(`[${label}][${mode}] 16ms 网格 ≥6 个中间高度且单调${opening ? '展开' : '收缩'}`,
      distinct >= 6 && okDir && min <= 1 && max >= 195,
      `distinct=${distinct} min=${min} max=${max} dir=${okDir}`);
    ok(`[${label}][${mode}] 线性节奏非 ease（48ms≈0.17, 224ms≈0.80）`,
      p48 >= 0.10 && p48 <= 0.24 && p224 >= 0.74 && p224 <= 0.90,
      `p48=${p48.toFixed(3)} p224=${p224.toFixed(3)}`);
  };

  section('真渲染：有 / 无 --anim-speed × 展开 / 收缩 × 高级设置 / 不常用聊天');
  for (const speedMode of ['with-speed', 'without-speed']) {
    for (const target of ['adv', 'folder']) {
      for (const opening of [true, false]) {
        const label = target === 'adv' ? '高级设置' : '不常用聊天';
        const r = await ev(`window.__P('${target}', ${opening}, '${speedMode}', 'all-on')`);
        if (speedMode === 'without-speed') {
          ok(`[${label}][${opening ? '展开' : '收缩'}][无 --anim-speed] 根元素确实未设 --anim-speed`,
            r.speedVar === '', `speedVar=${r.speedVar}`);
        }
        checkLinear(label, `${speedMode}/${opening ? '展开' : '收缩'}`, r, opening);
      }
    }
  }

  section('三档总控门禁（真实 animControl.applyAnimControl）');
  for (const gateMode of ['anim-off', 'panel-off']) {
    for (const target of ['adv', 'folder']) {
      const r = await ev(`window.__P('${target}', true, 'with-speed', '${gateMode}')`);
      const h = r.heights;
      const instant = h.every((v) => Math.abs(v - h[0]) < 1) && h[0] > 195;
      ok(`[${gateMode}][${target}] 门禁瞬时收敛到展开终态（无过渡帧）`,
        r.animationCount === 0 && instant &&
        (gateMode === 'anim-off' ? r.gateClass === true : r.gateAttr.includes('panel')),
        `anims=${r.animationCount} h0=${h[0]} hEnd=${h[h.length - 1]} class=${r.gateClass} attr=${r.gateAttr}`);
    }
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
