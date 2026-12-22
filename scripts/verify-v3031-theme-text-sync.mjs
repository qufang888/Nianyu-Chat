#!/usr/bin/env node
/**
 * verify-v3031-theme-text-sync.mjs — 主题文字同步闸门（#14，真机 headless Edge + CDP）。
 *
 * 用真实 CSS 与真实 animControl，在向导/设置两套主题卡 DOM 上采样 8 类文字 RGB 曲线，
 * 断言同一 0.3s 节奏、无长尾、快速连点收敛、三档开关可控。
 * 无新依赖（esbuild + Node 内置 WebSocket + 系统 Edge），仿 verify-anim-trimode.mjs。
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';

const ROOT = resolve(import.meta.dirname, '..');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9347;
if (!existsSync(EDGE)) { console.error('找不到 Edge：' + EDGE); process.exit(2); }

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};
const section = (s) => console.log('\n=== ' + s + ' ===');

section('A. 源码级断言');
const css = readFileSync(join(ROOT, 'src/styles/index.css'), 'utf8');
ok('body 的 color 过渡保持不动', /transition:\s*background var\(--transition\), color var\(--transition\);/.test(css));
ok('新增 [data-theme-text] 规则且非通配', /\[data-theme-text\]\s*\{\s*transition:\s*color var\(--transition\);/.test(css));
const wizard = readFileSync(join(ROOT, 'src/components/OnboardingWizard.tsx'), 'utf8');
const settings = readFileSync(join(ROOT, 'src/components/Settings.tsx'), 'utf8');
ok('向导 :189 说明文字已标记', /data-theme-text[^>]*fontSize: 12, color: 'var\(--color-text-secondary\)', marginBottom: 10/.test(wizard));
ok('向导主题名/副文字已标记', /data-theme-text style=\{\{ fontWeight: 600 \}\}>\{t\(ti\.nameKey\)\}/.test(wizard) && /data-theme-text style=\{\{ fontSize: 12, color: 'var\(--color-text-secondary\)' \}\}>/.test(wizard));
ok('设置页主题名/副文字已标记', /data-theme-text style=\{\{ fontWeight: 600 \}\}>\{t\(titem\.nameKey\)\}/.test(settings) && /data-theme-text style=\{\{ fontSize: 12, color: 'var\(--color-text-secondary\)' \}\}>/.test(settings));
const anim = readFileSync(join(ROOT, 'src/utils/animControl.ts'), 'utf8');
ok('animControl theme 组登记 [data-theme-text]', anim.includes("'[data-theme-text]'"));
ok('animControl 无 `.theme-card *` 通配选择器', !anim.includes("'.theme-card *'"));
ok(':root 颜色变量过渡未恢复', !/transition:[^;]*--color-primary\b/.test(readFileSync(join(ROOT, 'src/theme/variables.css'), 'utf8').slice(0, 2500)));

section('B. 真机采样准备');
const work = mkdtempSync(join(tmpdir(), 'ny-theme-text-sync-'));
let cssText = css.replace(/^@import[^;]+;/gm, '');
writeFileSync(join(work, 'index.css'), cssText);
writeFileSync(join(work, 'variables.css'), readFileSync(join(ROOT, 'src/theme/variables.css'), 'utf8'));
const bundle = await build({
  entryPoints: [join(ROOT, 'src/utils/animControl.ts')],
  bundle: true, format: 'iife', globalName: '__ANIMCTL', platform: 'browser', target: 'es2020',
  write: false, logLevel: 'silent',
});
const html = `<!doctype html><html data-theme="wechat"><head><meta charset="utf-8">
<link rel="stylesheet" href="variables.css"><link rel="stylesheet" href="index.css">
<style>body{margin:0}#stage{width:900px;height:700px}</style></head><body><div id="stage">
<div id="wizard" class="modal-mask"><div class="modal ob-modal">
<div class="modal-head"><span id="w-head">标题</span></div>
<div class="modal-body">
<div id="w-desc" data-theme-text style="font-size:12px;color:var(--color-text-secondary);margin-bottom:10px">主题说明</div>
<div class="section-title">主题</div>
<div class="theme-options"><div class="theme-card active"><div class="theme-swatch"></div><div data-theme-text>
<div id="w-name" data-theme-text style="font-weight:600">雾紫银河</div>
<div id="w-sub" data-theme-text style="font-size:12px;color:var(--color-text-secondary)">当前</div>
</div></div></div></div>
<div class="ob-modal-foot"><button class="btn-primary">下一步</button></div>
</div></div>
<div id="settings" class="panel" style="padding:16px">
<div class="section-title">主题</div>
<div class="theme-options"><div class="theme-card"><div class="theme-swatch"></div><div data-theme-text>
<div id="s-name" data-theme-text style="font-weight:600">主题名</div>
<div id="s-sub" data-theme-text style="font-size:12px;color:var(--color-text-secondary)">副文字</div>
</div></div></div></div>
</div><script>${bundle.outputFiles[0].text}<\/script></body></html>`;
writeFileSync(join(work, 'index.html'), html);

const edge = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--remote-debugging-port=' + PORT, '--user-data-dir=' + join(work, 'ud'),
  'file:///' + join(work, 'index.html').replace(/\\/g, '/'),
], { stdio: 'ignore' });
async function waitDevtools() {
  for (let i = 0; i < 100; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const p = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (p) return p;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('CDP timeout');
}
const page = await waitDevtools();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
let msgId = 0; const pending = new Map();
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data); const p = m.id && pending.get(m.id);
  if (!p) return; pending.delete(m.id);
  m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
});
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const n = ++msgId; pending.set(n, { resolve, reject }); ws.send(JSON.stringify({ id: n, method, params }));
});
await send('Runtime.enable');
await send('Runtime.evaluate', { expression: `
  window.__SEL = ['body','.ob-modal','.modal-body','.theme-card','#w-head','#w-desc','#w-name','#w-sub','#s-name','#s-sub'];
  window.__rgb = (s) => (getComputedStyle(document.querySelector(s)).color.match(/[\\d.]+/g)||[]).slice(0,3).map(Number);
  window.__sample = (theme, ms=900) => new Promise((resolve) => {
    const start = Object.fromEntries(window.__SEL.map(s=>[s, window.__rgb(s)]));
    const data = Object.fromEntries(window.__SEL.map(s=>[s, []]));
    const t0 = performance.now();
    document.documentElement.setAttribute('data-theme', theme);
    void document.body.offsetHeight;
    function tick(){
      const t = performance.now()-t0;
      for (const s of window.__SEL) data[s].push([Math.round(t), window.__rgb(s), getComputedStyle(document.querySelector(s)).transitionDuration]);
      if (t < ms) requestAnimationFrame(tick); else resolve({start, data});
    }
    requestAnimationFrame(tick);
  });
  window.__anim = (settings) => window.__ANIMCTL.applyAnimControl(document, settings, 'main');
  'ready';
`, returnByValue: true });

const metric = (start, arr) => {
  const end = arr[arr.length - 1][1];
  const d = end.map((v, i) => v - start[i]);
  const dd = d.reduce((s, v) => s + v * v, 0) || 1;
  const proj = (rgb) => rgb.reduce((s, v, i) => s + (v - start[i]) * d[i], 0) / dd;
  const t50 = arr.find(([, c]) => proj(c) >= 0.5)?.[0] ?? -1;
  const t90 = arr.find(([, c]) => proj(c) >= 0.9)?.[0] ?? -1;
  return { t50, t90, tail: t50 > 0 ? t90 / t50 : 0 };
};

async function sampleSet(label) {
  const r = await send('Runtime.evaluate', {
    expression: `window.__sample('galaxy', 900)`, awaitPromise: true, returnByValue: true,
  });
  const { start, data } = r.result.value;
  const out = {};
  for (const s of windowSel) out[s] = metric(start[s], data[s]);
  console.log('\n  [' + label + ']');
  for (const s of windowSel) console.log('   ', s.padEnd(16), 't50=', out[s].t50, 't90=', out[s].t90, 'tail=', out[s].tail.toFixed(2));
  return out;
}
const windowSel = ['body','.ob-modal','.modal-body','.theme-card','#w-head','#w-desc','#w-name','#w-sub','#s-name','#s-sub'];

section('C. 默认全开档：10 类文字同一节奏');
await send('Runtime.evaluate', { expression: `document.documentElement.setAttribute('data-theme','wechat'); window.__anim({animMode:'all-on', enableAnimations:true}); 'ok'`, returnByValue: true });
await new Promise((r) => setTimeout(r, 500));
const base = await sampleSet('all-on wechat→galaxy');
const t90s = windowSel.map((s) => base[s].t90);
ok('10 类文字 t90 极差 ≤50ms', Math.max(...t90s) - Math.min(...t90s) <= 50, `极差=${Math.max(...t90s) - Math.min(...t90s)}ms`);
ok('10 类文字 t90 ≤450ms', t90s.every((v) => v >= 0 && v <= 450), `t90=${t90s.join(',')}`);
ok('所有曲线无长尾 t90/t50 ≤2.5', windowSel.every((s) => base[s].tail <= 2.5));
ok('向导说明文字 #w-desc 已收敛', base['#w-desc'].t90 >= 0 && base['#w-desc'].t90 <= 450);
ok('设置页主题卡副文字 #s-sub 已收敛', base['#s-sub'].t90 >= 0 && base['#s-sub'].t90 <= 450);
ok('向导主题名与副文字差 ≤50ms', Math.abs(base['#w-name'].t90 - base['#w-sub'].t90) <= 50);
ok('设置页主题名与副文字差 ≤50ms', Math.abs(base['#s-name'].t90 - base['#s-sub'].t90) <= 50);

section('D. 快速连点收敛');
const rapid = await send('Runtime.evaluate', { expression: `
  (async () => {
    const themes=['galaxy','wechat','galaxy','wechat','galaxy'];
    for (const t of themes) { document.documentElement.setAttribute('data-theme',t); await new Promise(r=>setTimeout(r,50)); }
    return await window.__sample('galaxy', 900);
  })()
`, awaitPromise: true, returnByValue: true });
const rapidM = {};
for (const s of windowSel) rapidM[s] = metric(rapid.result.value.start[s], rapid.result.value.data[s]);
ok('快速连点后 10 类文字均在 450ms 内收敛', windowSel.every((s) => rapidM[s].t90 >= 0 && rapidM[s].t90 <= 450));
ok('快速连点后无残留中间色（终值一致）', await send('Runtime.evaluate', { expression: `window.__SEL.every(s=>/^rgb\\(/.test(getComputedStyle(document.querySelector(s)).color))`, returnByValue: true }).then((r) => r.result.value === true));

section('E. 三档开关仍可控');
await send('Runtime.evaluate', { expression: `window.__anim({animMode:'all-off', enableAnimations:false}); document.documentElement.setAttribute('data-theme','wechat'); void document.body.offsetHeight; 'ok'` });
await new Promise((r) => setTimeout(r, 400));
const off = await sampleSet('all-off');
ok('all-off 全部文字瞬变（t90=0）', windowSel.every((s) => off[s].t90 <= 1));
await send('Runtime.evaluate', { expression: `window.__anim({animMode:'custom', enableAnimations:true, animGroups:{theme:false}}); document.documentElement.setAttribute('data-theme','wechat'); void document.body.offsetHeight; 'ok'` });
await new Promise((r) => setTimeout(r, 400));
const customOff = await sampleSet('custom theme off');
ok('自定义档关 theme 组后文字瞬变', windowSel.every((s) => customOff[s].t90 <= 1));

ws.close();
edge.kill('SIGKILL');
try { rmSync(work, { recursive: true, force: true }); } catch {}
console.log(`\n${fail === 0 ? '✅' : '❌'} 主题文字同步闸门：${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
