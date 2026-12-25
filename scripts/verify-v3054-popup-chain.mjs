#!/usr/bin/env node
/**
 * verify-v3054-popup-chain.mjs — v3.0.54 Bug 2 二级面板串行收回真渲染实证（Edge + CDP）。
 *
 * 真转译打包 src/utils/popupCloseChain.ts（含真实 useRetract 的 scaledRetractMs /
 * isRetractSuppressed / RETRACT_MS），加载真实 src/styles/index.css + variables.css，
 * 构造「其他操作」.more-dropdown 与其内部 portal 到 body 的 .select-menu-panel（世界书）、
 * .chat-model-picker（聊天模型）真实 DOM，模拟 useRetract 的 .leaving 延迟卸载语义，
 * 断言：
 *   1. 子面板在 t≈N ms 立即进入 .leaving（popupLinearOut 0.15s linear）；
 *   2. 父面板仅在 N + scaledRetractMs(RETRACT_MS) 后才进入 .leaving，
 *      时间差 ≥120ms，且子面板已从 DOM 卸载；
 *   3. 速度倍率 1.5 时串行间隔按 scaledRetractMs 同步放大（≥220ms）；
 *   4. html.anim-off / data-anim-off~="ctxmenu" 门禁下同步立即关闭（零等待）；
 *   5. 无活动子面板时零延迟；重复触发不叠加多个定时器；parentEl 自身不被误判为子面板；
 *   6. 真实 CSS 动画：.select-menu-panel.leaving / .more-dropdown.leaving 均为
 *      popupLinearOut calc(0.15s * var(--anim-speed, 1)) linear。
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildSync } from 'esbuild';

const ROOT = resolve(import.meta.dirname, '..');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9425;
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

const work = mkdtempSync(join(tmpdir(), 'ny-v3054-chain-'));
try {
  section('源码契约');
  const chainSrc = readLocal('src/utils/popupCloseChain.ts');
  const selectSrc = readLocal('src/components/SelectMenu.tsx');
  const pickerSrc = readLocal('src/components/ChatModelPicker.tsx');
  const winSrc = readLocal('src/components/ChatWindow.tsx');
  const miniSrc = readLocal('src/components/MiniChat.tsx');
  ok('协调器导出事件常量与串行关闭 API',
    chainSrc.includes("export const NESTED_POPUP_CLOSE_EVENT = 'nianyu:close-nested-popup'") &&
    chainSrc.includes('export function closeNestedPopupsSequentially'));
  ok('协调器使用 scaledRetractMs(RETRACT_MS) 与 isRetractSuppressed',
    chainSrc.includes('scaledRetractMs(RETRACT_MS)') && chainSrc.includes("isRetractSuppressed('ctxmenu')"));
  ok('SelectMenu / ChatModelPicker 监听二级面板关闭事件',
    selectSrc.includes('onNestedPopupClose(close)') && pickerSrc.includes('onNestedPopupClose(() => setOpen(false))'));
  ok('ChatWindow onDocDown / onEsc / 世界书 onChange 均接入协调器',
    (winSrc.match(/closeNestedPopupsSequentially\(\(\) => setMoreOpen\(false\), document\.querySelector\('\.more-dropdown'\)\)/g) || []).length >= 3);
  ok('MiniChat 抽屉关闭接入协调器', miniSrc.includes('closeDrawer') &&
    miniSrc.includes("document.querySelector('.mini-drawer')"));

  const stage = join(work, 'stage');
  mkdirSync(join(stage, 'theme'), { recursive: true });
  mkdirSync(join(stage, 'styles'), { recursive: true });
  writeFileSync(join(stage, 'theme', 'variables.css'), readLocal('src/theme/variables.css'));
  writeFileSync(join(stage, 'styles', 'index.css'), readLocal('src/styles/index.css'));
  // 虚拟入口：真实打包协调器 + useRetract 的时长/门禁工具，供页面探针使用
  const chainBundle = buildSync({
    stdin: {
      contents: [
        "export { closeNestedPopupsSequentially, onNestedPopupClose, NESTED_POPUP_CLOSE_EVENT } from './src/utils/popupCloseChain';",
        "export { RETRACT_MS, scaledRetractMs, isRetractSuppressed } from './src/hooks/useRetract';",
      ].join('\n'),
      resolveDir: ROOT,
      loader: 'ts',
    },
    bundle: true, format: 'iife', globalName: 'NYC', platform: 'browser', write: false,
    define: { 'process.env.NODE_ENV': '"production"' },
  }).outputFiles[0].text;
  writeFileSync(join(stage, 'chain.js'), chainBundle);
  writeFileSync(join(stage, 'index.html'), `<!doctype html><html data-theme="wechat"><head><meta charset="utf-8">
<link rel="stylesheet" href="theme/variables.css"><link rel="stylesheet" href="styles/index.css">
<style>body{margin:0}</style></head><body>
<div class="app-root"><div class="main-pane"><button class="tool-btn" id="moreBtn">⋯</button></div></div>
<div class="more-dropdown" id="moreDrop" style="position:fixed;right:20px;top:20px;z-index:2147483645;padding:6px">
  <button class="tool-btn" id="wbTrigger">世界书</button>
  <div class="chat-model-picker-row">模型</div>
</div>
<script src="chain.js"></script></body></html>`);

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
  await new Promise((r) => setTimeout(r, 400)); // 等样式表加载完成
  const ev = async (expression) => {
    const r = await handle.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
    return r.result.value;
  };

  // 真渲染探针：以真实 NYC.closeNestedPopupsSequentially 驱动，模拟各 useRetract 的 .leaving + 延迟卸载
  const PROBE = String.raw`
  (async (opts) => {
    const { speed, gate, withChildren, doubleTrigger, parentSelector } = opts;
    const root = document.documentElement;
    for (const a of document.getAnimations()) a.finish();
    root.classList.remove('anim-off');
    root.removeAttribute('data-anim-off');
    for (const p of [...root.style]) if (p.startsWith('--anim-speed')) root.style.removeProperty(p);
    document.querySelectorAll('.select-menu-panel, .chat-model-picker').forEach((e) => e.remove());
    const more = document.getElementById('moreDrop');
    more.classList.remove('leaving');
    more.style.display = 'block';
    if (speed != null) root.style.setProperty('--anim-speed', String(speed));
    if (gate === 'anim-off') root.classList.add('anim-off');
    if (gate === 'ctxmenu-off') root.setAttribute('data-anim-off', 'ctxmenu');

    const children = [];
    if (withChildren) {
      const wb = document.createElement('div');
      wb.className = 'select-menu-panel';
      wb.style.cssText = 'position:fixed;left:40px;top:80px;width:200px;z-index:2147483646';
      wb.innerHTML = '<div class="select-menu-item">继承</div><div class="select-menu-item">无</div>';
      document.body.appendChild(wb);
      children.push(wb);
      const picker = document.createElement('div');
      picker.className = 'chat-model-picker';
      picker.style.cssText = 'position:fixed;left:40px;top:220px;width:200px;z-index:2147483646';
      document.body.appendChild(picker);
      children.push(picker);
    }
    // 注册与 SelectMenu / ChatModelPicker 一致的事件监听（真实 onNestedPopupClose）
    const offs = children.map((el) => NYC.onNestedPopupClose(() => {
      if (el.classList.contains('leaving')) return;
      el.classList.add('leaving');
      events.push({ t: Math.round(performance.now() - t0), who: el.className.split(' ')[0], phase: 'leaving' });
      const delay = NYC.isRetractSuppressed('ctxmenu') ? 0 : NYC.scaledRetractMs(NYC.RETRACT_MS);
      setTimeout(() => {
        el.remove();
        events.push({ t: Math.round(performance.now() - t0), who: el.className.split(' ')[0], phase: 'removed' });
      }, delay);
    }));

    const events = [];
    const t0 = performance.now();
    const parentEl = parentSelector === 'none' ? null : document.querySelector(parentSelector);
    const closeParent = () => {
      if (more.classList.contains('leaving')) return;
      more.classList.add('leaving');
      events.push({ t: Math.round(performance.now() - t0), who: 'more-dropdown', phase: 'leaving' });
      const delay = NYC.isRetractSuppressed('ctxmenu') ? 0 : NYC.scaledRetractMs(NYC.RETRACT_MS);
      setTimeout(() => {
        more.style.display = 'none';
        events.push({ t: Math.round(performance.now() - t0), who: 'more-dropdown', phase: 'removed' });
      }, delay);
    };
    NYC.closeNestedPopupsSequentially(closeParent, parentEl);
    if (doubleTrigger) NYC.closeNestedPopupsSequentially(closeParent, parentEl);
    const childCss = withChildren ? (() => {
      const cs = getComputedStyle(children[0]);
      return { animationName: cs.animationName, animationDuration: cs.animationDuration, animationTimingFunction: cs.animationTimingFunction };
    })() : null;
    await new Promise((r) => setTimeout(r, (speed || 1) * 160 + 420));
    offs.forEach((f) => f());
    return { events, childCss, scaled: NYC.scaledRetractMs(NYC.RETRACT_MS),
      suppressed: NYC.isRetractSuppressed('ctxmenu'), eventName: NYC.NESTED_POPUP_CLOSE_EVENT };
  })`;
  await ev(`window.__P = ${PROBE}; 'ok'`);

  const leaveTime = (r, who) => r.events.find((e) => e.who === who && e.phase === 'leaving')?.t ?? -1;
  const removeTime = (r, who) => r.events.find((e) => e.who === who && e.phase === 'removed')?.t ?? -1;
  const parentLeavingCount = (r) => r.events.filter((e) => e.who === 'more-dropdown' && e.phase === 'leaving').length;

  section('真渲染：子面板线性缩入 → 收完后父面板再缩入');
  const r1 = await ev(`window.__P({ speed: 1, gate: 'none', withChildren: true, doubleTrigger: false, parentSelector: '.more-dropdown' })`);
  const c1 = leaveTime(r1, 'select-menu-panel'), p1 = leaveTime(r1, 'more-dropdown');
  ok('事件名为 nianyu:close-nested-popup，scaledRetractMs=160ms',
    r1.eventName === 'nianyu:close-nested-popup' && r1.scaled === 160, `scaled=${r1.scaled}`);
  ok('子面板（世界书 / 模型选择器）在 N ms 开始缩入',
    c1 >= 0 && c1 <= 16 && leaveTime(r1, 'chat-model-picker') >= 0,
    JSON.stringify(r1.events));
  ok('父面板在 N + scaledRetractMs 后才开始缩入（时间差 ≥120ms）',
    p1 - c1 >= 120 && p1 <= 180, `child=${c1}ms parent=${p1}ms gap=${p1 - c1}ms`);
  ok('子面板先卸载完成，父面板才开始缩入（无 portal 强制摘除瞬跳）',
    removeTime(r1, 'select-menu-panel') <= p1 && removeTime(r1, 'chat-model-picker') <= p1,
    JSON.stringify(r1.events));
  ok('真实 CSS：子面板 .leaving 播 popupLinearOut 0.15s linear',
    r1.childCss.animationName === 'popupLinearOut' &&
    Math.abs(parseFloat(r1.childCss.animationDuration) - 0.15) < 0.01 &&
    r1.childCss.animationTimingFunction === 'linear', JSON.stringify(r1.childCss));
  const moreCss = await ev(`(()=>{document.getElementById('moreDrop').style.display='block';document.getElementById('moreDrop').classList.add('leaving');const s=getComputedStyle(document.getElementById('moreDrop'));return {name:s.animationName,dur:s.animationDuration,tf:s.animationTimingFunction}})()`);
  ok('真实 CSS：父面板 .more-dropdown.leaving 播 popupLinearOut 0.15s linear',
    moreCss.name === 'popupLinearOut' && Math.abs(parseFloat(moreCss.dur) - 0.15) < 0.01 &&
    moreCss.tf === 'linear', JSON.stringify(moreCss));

  section('真渲染：速度倍率 / 门禁 / 零延迟 / 防重入');
  const r2 = await ev(`window.__P({ speed: 1.5, gate: 'none', withChildren: true, doubleTrigger: false, parentSelector: '.more-dropdown' })`);
  const gap2 = leaveTime(r2, 'more-dropdown') - leaveTime(r2, 'select-menu-panel');
  ok('速度 1.5× 时串行间隔按 scaledRetractMs 放大到 ≈240ms（≥220ms）',
    r2.scaled === 240 && gap2 >= 220 && gap2 <= 280,
    `scaled=${r2.scaled} gap=${gap2}ms`);

  for (const gate of ['anim-off', 'ctxmenu-off']) {
    const r = await ev(`window.__P({ speed: 1, gate: '${gate}', withChildren: true, doubleTrigger: false, parentSelector: '.more-dropdown' })`);
    ok(`门禁 ${gate} 下同步立即调用 afterClose（零无谓等待）`,
      r.suppressed === true && leaveTime(r, 'more-dropdown') <= 16 &&
      leaveTime(r, 'select-menu-panel') <= 16,
      JSON.stringify(r.events));
  }

  const r5 = await ev(`window.__P({ speed: 1, gate: 'none', withChildren: false, doubleTrigger: false, parentSelector: '.more-dropdown' })`);
  ok('无活动子面板时父面板零延迟关闭（不影响一级面板手感）',
    leaveTime(r5, 'more-dropdown') <= 16, JSON.stringify(r5.events));

  const r6 = await ev(`window.__P({ speed: 1, gate: 'none', withChildren: true, doubleTrigger: true, parentSelector: '.more-dropdown' })`);
  ok('重复触发不叠加多个定时器（父面板只缩入一次、无重复事件）',
    parentLeavingCount(r6) === 1 && r6.events.length === r1.events.length,
    JSON.stringify(r6.events));

  const r7 = await ev(`window.__P({ speed: 1, gate: 'none', withChildren: true, doubleTrigger: false, parentSelector: 'none' })`);
  ok('parentEl 缺省时父面板 .more-dropdown 不被误判为子面板（仅串行一轮）',
    parentLeavingCount(r7) === 1 && leaveTime(r7, 'more-dropdown') - leaveTime(r7, 'select-menu-panel') >= 120,
    JSON.stringify(r7.events));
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
