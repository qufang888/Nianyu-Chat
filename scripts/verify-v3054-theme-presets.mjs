#!/usr/bin/env node
/**
 * verify-v3054-theme-presets.mjs — v3.0.54 主题过渡四档体验实验真渲染实证（Edge + CDP）。
 *
 * 真转译打包 src/utils/themeTransitionExperiment.ts，加载真实 src/theme/variables.css
 * 与 src/styles/index.css，逐档调用 setThemeTransitionExperiment(seconds) 并切换主题，
 * 断言：
 *   1. 四档分别产生 transitionDuration ≈ 0.3 / 0.5 / 0.7 / 1.0s、同一缓动
 *      cubic-bezier(0.4, 0, 0.2, 1)（只改变时长）；
 *   2. 共用同一套 @property :root 原生插值（CSSTransition.transitionProperty 以 --color- 开头），
 *      非 JS 逐帧 RGB / 非离散关键帧；
 *   3. 四档终态颜色完全相同；
 *   4. 切换档位无旧动画残留（无残留 CSSTransition、无混合时长）；
 *   5. html.anim-off 与 html[data-anim-off~="theme"] 下四档全部瞬时收敛；
 *   6. 元素级 --transition 与 .tool-btn hover 过渡始终 0.3s ease 不受实验影响；
 *   7. setThemeTransitionExperiment(null) 恢复正式默认 0.3s ease，--transition 逐字等价 HEAD；
 *   8. 不持久化（模块无 saveSettings / localStorage），10 处 i18n 键齐全且调试入口接线正确。
 */
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildSync } from 'esbuild';

const ROOT = resolve(import.meta.dirname, '..');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9424;
if (!existsSync(EDGE)) { console.error('找不到 Edge：' + EDGE); process.exit(2); }

let pass = 0, fail = 0;
const failures = [];
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; failures.push(name + (extra ? '  <<< ' + extra : '')); console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};
const readLocal = (p) => readFileSync(join(ROOT, p), 'utf8').replace(/\r/g, '');
const gitShow = (p) => execFileSync('git', ['show', `HEAD:${p}`], { cwd: ROOT, encoding: 'utf8' }).replace(/\r/g, '');
const section = (s) => console.log('\n=== ' + s + ' ===');
const splitTop = (s) => String(s).split(/,(?![^(]*\))/).map((x) => x.trim());

let edge = null, ws = null;
const stop = () => {
  try { ws?.close(); } catch {}
  if (edge) { try { edge.kill('SIGKILL'); } catch {} edge = null; }
};

const work = mkdtempSync(join(tmpdir(), 'ny-v3054-presets-'));
try {
  section('源码契约：正式默认零变更 + 临时内存态实验');
  const headVars = gitShow('src/theme/variables.css'), curVars = readLocal('src/theme/variables.css');
  const expSrc = readLocal('src/utils/themeTransitionExperiment.ts');
  const settingsSrc = readLocal('src/components/Settings.tsx');
  ok('--transition 定义逐字等价 HEAD（0.3s ease）且无新默认 --theme-transition',
    curVars.includes('  --transition: calc(0.3s * var(--anim-speed, 1)) ease;') &&
    headVars.includes('  --transition: calc(0.3s * var(--anim-speed, 1)) ease;') &&
    !curVars.includes('--theme-transition:'));
  ok(':root 主题色 token 仅包一层 --theme-transition-override 兜底，默认等价 HEAD',
    (curVars.match(/var\(--theme-transition-override, var\(--transition\)\)/g) || []).length ===
    (headVars.match(/var\(--transition\)/g) || []).length);
  ok('实验模块四档仅改时长、统一 cubic-bezier、无 JS 逐帧 RGB / 关键帧',
    expSrc.includes('cubic-bezier(0.4, 0, 0.2, 1)') &&
    [0.3, 0.5, 0.7, 1.0].every((s) => expSrc.includes(`seconds: ${s}`)) &&
    !/\b(requestAnimationFrame|localStorage|@keyframes)\b/.test(expSrc) &&
    !/api\.saveSettings\s*\(/.test(expSrc));
  ok('setThemeTransitionExperiment(null) 移除覆盖并强制重算',
    expSrc.includes("removeProperty(THEME_TRANSITION_OVERRIDE_VAR)") &&
    expSrc.includes('void root.offsetHeight'));
  ok('调试模式入口含四档按钮 + 恢复默认，走内存广播',
    settingsSrc.includes('THEME_TRANSITION_PRESETS.map(') &&
    settingsSrc.includes('api.setThemeExperimentDuration?.(') &&
    settingsSrc.includes('settings.themeExpReset'));
  const debugBlock = settingsSrc.slice(settingsSrc.indexOf('settings.themeExpTitle'), settingsSrc.indexOf('settings.debugStart'));
  ok('调试区块内无 api.saveSettings / localStorage 调用',
    !/saveSettings|localStorage/.test(debugBlock));
  const trans = readLocal('src/i18n/translations.ts');
  const zhBlock = trans.slice(trans.indexOf('  zh: {'), trans.indexOf('  en: {'));
  const enBlock = trans.slice(trans.indexOf('  en: {'));
  const KEYS = ['settings.themeExpTitle', 'settings.themeExpLight', 'settings.themeExpSoft',
    'settings.themeExpFine', 'settings.themeExpCalm', 'settings.themeExpReset'];
  const locales = ['de', 'es', 'fr', 'ja', 'ko', 'pt', 'ru', 'zh-Hant'];
  ok('10 处 i18n 键集齐全（zh + en + 8 locale）',
    KEYS.every((k) => zhBlock.includes(`'${k}':`) && enBlock.includes(`'${k}':`)) &&
    locales.every((l) => KEYS.every((k) => readLocal(`src/i18n/locales/${l}.json`).includes(`"${k}"`))));

  const stage = join(work, 'stage');
  mkdirSync(join(stage, 'theme'), { recursive: true });
  mkdirSync(join(stage, 'styles'), { recursive: true });
  writeFileSync(join(stage, 'theme', 'variables.css'), curVars);
  writeFileSync(join(stage, 'styles', 'index.css'), readLocal('src/styles/index.css'));
  const expBundle = buildSync({
    entryPoints: [join(ROOT, 'src/utils/themeTransitionExperiment.ts')],
    bundle: true, format: 'iife', globalName: 'EXP', platform: 'browser', write: false,
  }).outputFiles[0].text;
  writeFileSync(join(stage, 'exp.js'), expBundle);
  writeFileSync(join(stage, 'index.html'), `<!doctype html><html data-theme="wechat"><head><meta charset="utf-8">
<link rel="stylesheet" href="theme/variables.css"><link rel="stylesheet" href="styles/index.css">
<style>body{margin:0}</style></head><body><div class="app-root" id="app">
  <div class="sidebar" id="sidebar"><div class="nav-item active" id="navActive">x</div></div>
  <div class="main-pane"><div class="settings-nav"><button class="settings-nav-item active" id="setNavActive">x</button></div>
    <input class="settings-search-input" id="settingsSearch" value="q">
    <div class="list-del" id="listDel">x</div>
  </div>
</div><script src="exp.js"></script></body></html>`);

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

  const PROBE = String.raw`
  (async (seconds, gate, toTheme) => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const root = document.documentElement;
    const finishAll = () => { for (const a of document.getAnimations()) a.finish(); };
    const settle = (theme) => {
      root.classList.remove('anim-off');
      root.removeAttribute('data-anim-off');
      root.setAttribute('data-theme', theme);
      finishAll();
    };
    settle('wechat');
    EXP.setThemeTransitionExperiment(seconds);
    if (gate === 'anim-off') { root.classList.add('anim-off'); EXP.setThemeTransitionExperiment(seconds); }
    if (gate === 'theme-off') { root.setAttribute('data-anim-off', 'theme'); EXP.setThemeTransitionExperiment(seconds); }
    await wait(30);
    const residueBefore = document.getAnimations().filter((a) => a.transitionProperty).length;
    const rootStyle = getComputedStyle(root);
    const elStyle = getComputedStyle(document.getElementById('listDel'));
    const overrideInline = root.style.getPropertyValue('--theme-transition-override');
    const transitionDef = rootStyle.getPropertyValue('--transition').trim();
    const elDur = elStyle.transitionDuration, elTf = elStyle.transitionTimingFunction;
    const splitList = (s) => s.split(/,(?![^(]*\))/).map((x) => x.trim());
    root.setAttribute('data-theme', toTheme);
    void document.body.offsetHeight;
    const anims = document.getAnimations().filter((a) => a.transitionProperty);
    const rootAnims = anims.filter((a) => a.transitionProperty.startsWith('--color-'));
    // 直接读每条 CSSTransition 自己的 effect timing（避免把 :root 上三个 0.4s blur 混入）
    const durations = [...new Set(rootAnims.map((a) => a.effect.getTiming().duration / 1000))];
    const easings = [...new Set(rootAnims.map((a) => String(a.effect.getTiming().easing)))];
    const sampleProps = rootAnims.slice(0, 3).map((a) => a.transitionProperty);
    for (const a of anims) a.finish();
    const finalColors = {
      sidebar: getComputedStyle(document.getElementById('sidebar')).backgroundColor,
      navActive: getComputedStyle(document.getElementById('navActive')).backgroundColor,
      setNavActive: getComputedStyle(document.getElementById('setNavActive')).backgroundColor,
    };
    settle('wechat');
    return { residueBefore, overrideInline, transitionDef, elDur, elTf,
      animCount: anims.length, rootAnimCount: rootAnims.length, durations, easings, sampleProps, finalColors };
  })`;
  await ev(`window.__P = ${PROBE}; 'ok'`);

  section('真渲染：正式默认（无 override）');
  const r0 = await ev(`window.__P(null, 'none', 'dark')`);
  ok('未设 override 时 :root 主题色过渡 0.3s ease（与 HEAD 一致）',
    r0.overrideInline === '' && r0.transitionDef.includes('0.3s') && r0.transitionDef.includes('ease') &&
    r0.durations.length === 1 && Math.abs(parseFloat(r0.durations[0]) - 0.3) < 0.01 &&
    r0.easings.length === 1 && r0.easings[0] === 'ease',
    JSON.stringify({ def: r0.transitionDef, dur: r0.durations, tf: r0.easings }));

  section('真渲染：四档时长 / 统一缓动 / 相同终态 / 无旧动画残留');
  const PRESETS = [0.3, 0.5, 0.7, 1.0];
  const finals = [];
  for (const sec of PRESETS) {
    const r = await ev(`window.__P(${sec}, 'none', 'dark')`);
    finals.push(r.finalColors);
    ok(`[${sec}s] transitionDuration≈${sec}s，唯一缓动 cubic-bezier(0.4, 0, 0.2, 1)`,
      r.durations.length === 1 && Math.abs(parseFloat(r.durations[0]) - sec) < 0.01 &&
      r.easings.length === 1 && r.easings[0] === 'cubic-bezier(0.4, 0, 0.2, 1)',
      JSON.stringify({ dur: r.durations, tf: r.easings }));
    ok(`[${sec}s] 共用 @property :root 原生插值（transitionProperty 以 --color- 开头）`,
      r.rootAnimCount > 10 && r.sampleProps.every((p) => p.startsWith('--color-')) &&
      r.overrideInline === `calc(${sec}s * var(--anim-speed, 1)) cubic-bezier(0.4, 0, 0.2, 1)`,
      JSON.stringify(r.sampleProps));
    ok(`[${sec}s] 切换档位无旧动画残留（无混合时长、无残留 CSSTransition）`,
      r.residueBefore === 0 && r.durations.length === 1 && r.animCount > 0,
      `residue=${r.residueBefore} anims=${r.animCount}`);
    ok(`[${sec}s] 元素级 --transition 与 .list-del hover 过渡不受影响（0.3s ease）`,
      r.transitionDef.includes('0.3s') &&
      splitTop(r.elDur).every((d) => Math.abs(parseFloat(d) - 0.3) < 0.01) &&
      splitTop(r.elTf).every((f) => f === 'ease'), `${r.elDur} ${r.elTf}`);
  }
  ok('四档终态颜色完全一致（只改时长不改配色）',
    finals.every((f) => JSON.stringify(f) === JSON.stringify(finals[0])), JSON.stringify(finals[0]));

  section('真渲染：三档总控门禁（anim-off / data-anim-off~="theme"）');
  for (const gate of ['anim-off', 'theme-off']) {
    for (const sec of PRESETS) {
      const r = await ev(`window.__P(${sec}, '${gate}', 'dark')`);
      ok(`[${gate}][${sec}s] 瞬时收敛（零 CSSTransition、终态直接到位）`,
        r.animCount === 0 && r.finalColors.sidebar === finals[0].sidebar,
        `anims=${r.animCount} sidebar=${r.finalColors.sidebar}`);
    }
  }

  section('真渲染：恢复默认');
  const rr = await ev(`window.__P(null, 'none', 'dark')`);
  ok('setThemeTransitionExperiment(null) 后恢复 0.3s ease 且清空覆盖',
    rr.overrideInline === '' && Math.abs(parseFloat(rr.durations[0]) - 0.3) < 0.01 &&
    rr.easings[0] === 'ease', JSON.stringify({ inline: rr.overrideInline, dur: rr.durations, tf: rr.easings }));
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
