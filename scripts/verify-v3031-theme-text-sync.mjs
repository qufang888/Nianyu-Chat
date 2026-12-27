#!/usr/bin/env node
/**
 * verify-v3031-theme-text-sync.mjs — v3.0.32 A0 全量主题文字渐变闸门。
 *
 * 真机 headless Edge + CDP：真实 CSS（variables.css + index.css）与真实 animControl，
 * 在设置页 / 向导 / 主界面 / 弹窗 / 小窗 / 悬浮球 6 区代表 DOM 上真实切换主题，
 * 采样 computed color 曲线，断言根层单点过渡统一步伐、无长尾、快速连点收敛、三档可控。
 * 无新依赖（esbuild + Node 内置 WebSocket + 系统 Edge）。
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

let pass = 0;
let fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};
const section = (s) => console.log('\n=== ' + s + ' ===');

section('A. 根层单点过渡源码断言（A0 全量口径）');
const css = readFileSync(join(ROOT, 'src/styles/index.css'), 'utf8');
const vars = readFileSync(join(ROOT, 'src/theme/variables.css'), 'utf8');
const panelCss = readFileSync(join(ROOT, 'src/styles/character-panel.css'), 'utf8');
const anim = readFileSync(join(ROOT, 'src/utils/animControl.ts'), 'utf8');
const colorProps = (vars.match(/syntax:\s*'<color>'/g) || []).length;
ok('纯色 token @property 注册 ≥32', colorProps >= 32, `count=${colorProps}`);
ok(':root 统一注册文字 token 过渡', vars.includes('--color-text var(--transition)') && vars.includes('--color-primary var(--transition)'));
ok('body 不再叠加 color/background 过渡（v3.0.62 元素级主题色过渡全清）', !css.includes('transition: background var(--transition);') && !css.includes('transition: background var(--transition), color var(--transition);'));
ok('[data-theme-text] 规则已删除（属性保留但不消费）', !/\[data-theme-text\]\s*\{[^}]*transition:\s*color/.test(css));
ok('38 条元素级 color 过渡已移除', !/(^|[\s,])color var\(--transition\)/.test(css) && !/(^|[\s,])color var\(--transition\)/.test(panelCss));
ok('显式三档门禁存在', css.includes('html.anim-off,') && css.includes('html[data-anim-off~="theme"]'));
ok('animControl 已删 v3.0.32 三项 selector', !anim.includes("'[data-theme-text]'") && !anim.includes("'.ob-modal'") && !anim.includes("'.modal-body'"));
ok('animControl 无通配 `.theme-card *`', !anim.includes("'.theme-card *'"));

section('B. 真实 CDP 采样准备（6 区全量代表元素）');
const SEL = [
  '#s-nav', '#s-name', '#s-sub', '#s-label', '#s-ghost', '#s-primary', '#s-idle', '#s-search', '#s-toast',
  '#w-title', '#w-subtitle', '#w-desc1', '#w-desc2', '#w-name1', '#w-name2', '#w-name3', '#w-name4', '#w-foot',
  '#m-preview', '#m-time', '#m-meta', '#m-sender', '#m-narration', '#m-system', '#m-input', '#m-scroll',
  '#d-head', '#d-body', '#d-picker', '#d-hint', '#d-error',
  '#mini-title', '#mini-input',
  '#dc-title', '#dc-desc', '#dc-menu', '#dc-note',
];
const inline = (id, text, token = '--color-text-secondary') =>
  `<div id="${id}" style="color:var(${token})">${text}</div>`;
const work = mkdtempSync(join(tmpdir(), 'ny-theme-a0-'));
writeFileSync(join(work, 'index.css'), css.replace(/^@import[^;]+;/gm, ''));
writeFileSync(join(work, 'variables.css'), vars);
const bundle = await build({
  entryPoints: [join(ROOT, 'src/utils/animControl.ts')],
  bundle: true, format: 'iife', globalName: '__ANIMCTL', platform: 'browser', target: 'es2020',
  write: false, logLevel: 'silent',
});
const html = `<!doctype html><html data-theme="wechat"><head><meta charset="utf-8">
<link rel="stylesheet" href="variables.css"><link rel="stylesheet" href="index.css">
<style>body{margin:0}#stage{width:1100px;height:900px}input,textarea{font:inherit}</style></head><body><div id="stage">
<div id="settings" class="panel" style="padding:16px">
<button id="s-nav" class="settings-nav-item" style="color:var(--color-text-secondary)">主动消息</button>
${inline('s-name', '微信经典', '--color-text')}
${inline('s-sub', '副文字')}
<label id="s-label" style="color:var(--color-text)">标签</label>
<button id="s-ghost" class="btn-ghost" style="color:var(--color-text)">取消</button>
<button id="s-primary" class="btn-primary" style="color:var(--color-text)">保存</button>
${inline('s-idle', '主动消息已开启')}
<input id="s-search" style="color:var(--color-text)" value="搜索">
${inline('s-toast', '提示')}
</div>
<div id="wizard" class="modal-mask"><div class="modal ob-modal"><div class="modal-head">
${inline('w-title', '欢迎使用念语 · 初始设置', '--color-text')}
${inline('w-subtitle', '花一分钟完成基础设置，即可开始聊天')}
</div><div class="modal-body">
${inline('w-desc1', '挑选一个你喜欢的界面主题…')}
${inline('w-desc2', '主题会同步到全部窗口')}
${inline('w-name1', '微信经典', '--color-text')}${inline('w-name2', '活力多彩', '--color-text')}
${inline('w-name3', '雾紫银河', '--color-text')}${inline('w-name4', '熔橙炭灰', '--color-text')}
</div><div class="ob-modal-foot">${inline('w-foot', '下一步', '--color-text')}</div></div></div>
<div id="main">
${inline('m-preview', '最近一条消息')}${inline('m-time', '12:00')}${inline('m-meta', '模型 · 角色')}
${inline('m-sender', '小雨', '--color-text')}${inline('m-narration', '旁白')}${inline('m-system', '系统消息', '--color-system-msg')}
<textarea id="m-input" style="color:var(--color-text)">输入</textarea>
<button id="m-scroll" class="scroll-to-bottom" style="color:var(--color-text)">回到底部</button>
</div>
<div id="dialogs">
${inline('d-head', '弹窗标题', '--color-text')}${inline('d-body', '弹窗说明')}${inline('d-picker', '模型条目', '--color-text')}
${inline('d-hint', '提示文字')}${inline('d-error', '错误文字', '--color-text')}
</div>
<div id="mini">${inline('mini-title', '小窗标题', '--color-text')}${inline('mini-input', '输入提示')}</div>
<div id="floating">${inline('dc-title', '桌宠收藏', '--color-text')}${inline('dc-desc', '说明')}${inline('dc-menu', '菜单项', '--color-text')}${inline('dc-note', '舞台提示')}</div>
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
let msgId = 0;
const pending = new Map();
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  const p = m.id && pending.get(m.id);
  if (!p) return;
  pending.delete(m.id);
  m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
});
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const n = ++msgId;
  pending.set(n, { resolve, reject });
  ws.send(JSON.stringify({ id: n, method, params }));
});
await send('Runtime.enable');
await send('Runtime.evaluate', {
  expression: `
    window.__SEL = ${JSON.stringify(SEL)};
    window.__rgb = (s) => (getComputedStyle(document.querySelector(s)).color.match(/[\\d.]+/g)||[]).slice(0,3).map(Number);
    window.__sample = (theme, ms=900) => new Promise((resolve) => {
      const start = Object.fromEntries(window.__SEL.map(s=>[s, window.__rgb(s)]));
      const data = Object.fromEntries(window.__SEL.map(s=>[s, []]));
      const t0 = performance.now();
      document.documentElement.setAttribute('data-theme', theme);
      void document.body.offsetHeight;
      function tick(){
        const t = performance.now()-t0;
        for (const s of window.__SEL) data[s].push([Math.round(t), window.__rgb(s)]);
        if (t < ms) requestAnimationFrame(tick); else resolve({start, data});
      }
      requestAnimationFrame(tick);
    });
    window.__anim = (settings) => window.__ANIMCTL.applyAnimControl(document, settings, 'main');
    'ready';
  `,
  returnByValue: true,
});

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
  const r = await send('Runtime.evaluate', { expression: `window.__sample('galaxy', 900)`, awaitPromise: true, returnByValue: true });
  const { start, data } = r.result.value;
  const out = {};
  for (const s of SEL) out[s] = metric(start[s], data[s]);
  console.log('  [' + label + '] 采样 ' + SEL.length + ' 类元素');
  return out;
}
const assertCohort = (label, m) => {
  const t90s = SEL.map((s) => m[s].t90);
  const spread = Math.max(...t90s) - Math.min(...t90s);
  ok(label + ' t90 极差 ≤50ms', spread <= 50, `极差=${spread}ms`);
  ok(label + ' t90 ≤450ms', t90s.every((v) => v >= 0 && v <= 450), `t90=${t90s.join(',')}`);
  ok(label + ' 无长尾 t90/t50 ≤2.5', SEL.every((s) => m[s].tail <= 2.5));
};

section('C. 全开档：6 区代表元素同一节奏');
await send('Runtime.evaluate', { expression: `document.documentElement.setAttribute('data-theme','wechat'); window.__anim({animMode:'all-on', enableAnimations:true}); 'ok'`, returnByValue: true });
await new Promise((r) => setTimeout(r, 500));
const base = await sampleSet('all-on wechat→galaxy');
assertCohort('全量', base);
for (const id of ['#s-nav', '#s-name', '#w-title', '#w-name1', '#w-name3', '#m-preview', '#d-head', '#mini-title', '#dc-title']) {
  ok('点名元素 ' + id + ' 收敛', base[id].t90 >= 0 && base[id].t90 <= 450, `t90=${base[id].t90}`);
}

section('D. 快速连点收敛');
const rapid = await send('Runtime.evaluate', {
  expression: `(async () => { const themes=['galaxy','wechat','galaxy','wechat','galaxy']; for (const t of themes) { document.documentElement.setAttribute('data-theme',t); await new Promise(r=>setTimeout(r,50)); } return await window.__sample('galaxy', 900); })()`,
  awaitPromise: true, returnByValue: true,
});
const rapidM = {};
for (const s of SEL) rapidM[s] = metric(rapid.result.value.start[s], rapid.result.value.data[s]);
ok('快速连点后全部元素 450ms 内收敛', SEL.every((s) => rapidM[s].t90 >= 0 && rapidM[s].t90 <= 450));
ok('快速连点后终值均为合法 rgb', await send('Runtime.evaluate', {
  expression: `window.__SEL.every(s=>/^rgb\\(/.test(getComputedStyle(document.querySelector(s)).color))`, returnByValue: true,
}).then((r) => r.result.value === true));

section('E. 三档开关 + 自定义分组速度');
await send('Runtime.evaluate', { expression: `window.__anim({animMode:'all-off', enableAnimations:false}); document.documentElement.setAttribute('data-theme','wechat'); void document.body.offsetHeight; 'ok'` });
await new Promise((r) => setTimeout(r, 400));
const off = await sampleSet('all-off');
ok('all-off 全部文字瞬变（t90≤1 帧）', SEL.every((s) => off[s].t90 <= 1));
await send('Runtime.evaluate', { expression: `window.__anim({animMode:'custom', enableAnimations:true, animGroups:{theme:false}}); document.documentElement.setAttribute('data-theme','wechat'); void document.body.offsetHeight; 'ok'` });
await new Promise((r) => setTimeout(r, 400));
const customOff = await sampleSet('custom theme off');
ok('自定义档关 theme 组后文字瞬变', SEL.every((s) => customOff[s].t90 <= 1));
await send('Runtime.evaluate', { expression: `window.__anim({animMode:'custom', enableAnimations:true, animGroups:{theme:true}, animGroupSpeedPresets:{theme:2}}); document.documentElement.setAttribute('data-theme','wechat'); void document.body.offsetHeight; 'ok'` });
await new Promise((r) => setTimeout(r, 400));
const speed2 = await sampleSet('custom theme speed=2');
assertCohort('自定义 theme speed=2', speed2);

ws.close();
edge.kill('SIGKILL');
try { rmSync(work, { recursive: true, force: true }); } catch {}
console.log(`\n${fail === 0 ? '✅' : '❌'} 主题文字 A0 全量闸门：${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
