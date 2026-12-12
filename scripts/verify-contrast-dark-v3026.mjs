#!/usr/bin/env node
/**
 * verify-contrast-dark-v3026.mjs — v3.0.26「深色主题看不清字」真渲染闸门。
 *
 * 方法：启动真实 Edge/Chromium（headless + CDP），把**仓库里的** variables.css / index.css
 * 原样注入，按 14 套主题逐个渲染「消息查找栏 + 命中高亮 + 候选选中行 + 闪动气泡」，
 * 用 getComputedStyle 取真实计算色，沿祖先链 alpha 合成后算 WCAG 对比度。
 *
 * QA Round 2 修正（假绿）：
 *   - Chromium 在 color-mix 过渡中会把计算色序列化为 `oklab(...)`；旧 parse() 不认，
 *     直接跳过该层底色 → 拿祖先 panel 算出虚高值，掩盖 cyber 4.385 的真实回退。
 *     现在 parse() 完整支持 rgb / color(srgb) / oklab / oklch，并在任一解析失败时判 FAIL。
 *   - 注入 `html{transition:none !important}` 消除跨主题插值，且每主题等待 1500ms 稳态。
 *   - 候选行探针改为真实 DOM：`.search-suggest-item.active` 行本身（文字节点继承其 color），
 *     不再自造 `.ss-title`。
 *
 * 断言：
 *   C0 解析器活性：oklab 样例可解析；所有探针 fg/bg 解析成功
 *   C1 14 主题 × 搜索结果正文 ≥ 4.5:1
 *   C2 14 主题 × 命中高亮（结果 / 气泡 / 候选） ≥ 4.5:1
 *   C3 bubble-flash 不改变气泡底色
 *   C4 令牌派生口径（禁止裸色回退；候选选中行 primary 混合比例必须是 30%）
 *   C5 自证活性：文字色==实测底色时必须算出 ≈1.0 且判红
 *   C6 QA Round 1/2：时间、计数、候选选中行（含 cyber 稳态）≥ 4.5:1
 *
 * 可证伪：NY_QA_DARK_BREAK=1 → --color-search-surface 改回浅色硬编码 → 必须变红。
 * 用法：node scripts/verify-contrast-dark-v3026.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT = process.cwd();
const BREAK = process.env.NY_QA_DARK_BREAK === '1';
const AA_TEXT = 4.5;
const EDGE_CANDIDATES = [
  process.env.NY_EDGE_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].filter(Boolean);
const EDGE = EDGE_CANDIDATES.find((p) => fs.existsSync(p));
if (!EDGE) { console.error('NO_CHROMIUM: 未找到 Edge/Chrome，无法做真渲染对比度门'); process.exit(2); }

let pass = 0, fail = 0;
const failures = [];
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; const line = `  FAIL  ${name}${extra ? ' — ' + extra : ''}`; failures.push(line); console.log(line); }
}
const section = (t) => console.log('\n=== ' + t + ' ===');

let varsCss = fs.readFileSync(path.join(ROOT, 'src/theme/variables.css'), 'utf8');
const indexCss = fs.readFileSync(path.join(ROOT, 'src/styles/index.css'), 'utf8');
if (BREAK) {
  console.log('⚠️  NY_QA_DARK_BREAK 已启用：搜索承载面令牌回退为浅色硬编码（闸门应红）');
  varsCss = varsCss.replace(
    /--color-search-surface:\s*color-mix\([^;]+;/,
    '--color-search-surface: #e8f3ff;'
  );
}

const themes = ['wechat', 'dark', 'vibrant', 'azure', 'galaxy', 'pine', 'ember', 'frost', 'rose', 'cyber', 'graphite', 'indigo', 'sand', 'aura'];
const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
${varsCss}
${indexCss}
html,body{margin:0;padding:0;height:100%;overflow:hidden}
/* QA Round 2：禁掉 :root 上 @property 的 0.4s 主题色插值，采样即稳态 */
html{transition:none !important}
.app-shell{height:100vh;display:flex;min-width:0}
.list-pane{width:320px;display:flex;flex-direction:column;background:var(--color-panel)}
.main-pane{flex:1;display:flex;flex-direction:column;background:var(--color-chat-bg)}
.msg-row{display:flex;gap:8px;padding:8px 12px}
.msg-row .bubble{max-width:520px;padding:10px 12px;border-radius:var(--bubble-radius,10px);background:var(--color-bubble-ai);color:var(--color-bubble-ai-text);font-size:13px}
</style></head><body><div class="app-shell">
<div class="list-pane"><div class="search-suggest"><div class="search-suggest-item active" data-idx="0" role="option" aria-selected="true"><mark class="search-hl">告姆新</mark></div></div><div class="msg-search">
 <div class="msg-search-bar"><span class="msg-search-icon">🔍</span><input class="msg-search-input" value="告姆新"><span class="msg-search-count">1/2</span><button class="msg-search-nav">↑</button><button class="msg-search-nav">↓</button><button class="msg-search-close">×</button></div>
 <div class="msg-search-list">
  <div class="msg-search-item active"><div class="msg-search-meta"><span class="msg-search-sender">千代</span><span class="msg-search-time">12-11 18:21</span></div><div class="msg-search-snip">从前有座山，<mark class="search-hl">告姆新</mark>，山里有座庙。</div></div>
  <div class="msg-search-item"><div class="msg-search-meta"><span class="msg-search-sender">千代</span><span class="msg-search-time">12-11 18:20</span></div><div class="msg-search-snip">另外一条<mark class="search-hl">告姆新</mark>结果</div></div>
 </div></div></div>
<div class="main-pane"><div class="msg-row ai"><div class="bubble bubble-flash">千代得意地笑：<mark class="search-hl">告姆新</mark>，尾巴竖起来了。</div></div><div class="msg-row ai"><div class="bubble bubble-normal">对照气泡（不闪）</div></div></div>
</div></body></html>`;

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ny-dark-3026-'));
const htmlPath = path.join(work, 'contrast.html');
fs.writeFileSync(htmlPath, html, 'utf8');
const port = 9361;
const proc = spawn(EDGE, [
  '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${path.join(work, 'profile')}`,
  '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--disable-extensions',
  '--window-size=1100,700', 'about:blank',
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws = null;
try {
  let version = null;
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}/json/version`); if (r.ok) { version = await r.json(); break; } } catch {}
    await sleep(200);
  }
  if (!version) throw new Error('EDGE_NOT_READY');
  const targets = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json());
  const page = targets.find((t) => t.type === 'page');
  if (!page) throw new Error('NO_PAGE');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let nextId = 0;
  const pending = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const cmd = (method, params = {}) => new Promise((res) => { const id = ++nextId; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expr) => {
    const r = await cmd('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails));
    return r.result?.result?.value;
  };
  await cmd('Page.navigate', { url: 'file:///' + htmlPath.replace(/\\/g, '/') });
  await sleep(600);

  const probeExpr = `(() => {
    // NY_OKLAB_PARSE_ANCHOR —— 变异测试会把它置 false，闸门必须变红
    const PARSE_OKLAB = true;
    const gamma = (v) => v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
    const parse = (s) => {
      let m = s.match(/rgba?\\(([^)]+)\\)/);
      if (m) { const p = m[1].split(/[,/ ]+/).filter(Boolean).map(Number); return [p[0],p[1],p[2],p.length>3?p[3]:1]; }
      m = s.match(/color\\(srgb\\s+([^)]+)\\)/);
      if (m) { const p = m[1].split(/[\\s,/]+/).filter(Boolean).map(Number); return [p[0]*255,p[1]*255,p[2]*255,p.length>3?p[3]:1]; }
      if (PARSE_OKLAB) {
        // oklch → oklab；Chromium 在 color-mix 过渡中会把计算色序列化成 oklab(...)
        m = s.match(/oklch\\(([^)]+)\\)/);
        if (m) {
          const p = m[1].split(/[\\s,/]+/).filter(Boolean);
          const L = Number(p[0]), C = Number(p[1]), h = Number(p[2]) * Math.PI / 180;
          const a = C * Math.cos(h), b = C * Math.sin(h), alpha = p.length > 3 ? Number(p[3]) : 1;
          s = 'oklab(' + L + ' ' + a + ' ' + b + ' / ' + alpha + ')';
        }
        m = s.match(/oklab\\(([^)]+)\\)/);
        if (m) {
          const p = m[1].split(/[\\s,/]+/).filter(Boolean);
          const L = Number(p[0]) / (p[0].endsWith('%') ? 100 : 1);
          const A = Number(p[1]), B = Number(p[2]), alpha = p.length > 3 ? Number(p[3]) : 1;
          const l_ = L + 0.3963377774*A + 0.2158037573*B;
          const m_ = L - 0.1055613458*A - 0.0638541728*B;
          const s_ = L - 0.0894841775*A - 1.2914855480*B;
          const l = l_*l_*l_, mm = m_*m_*m_, ss = s_*s_*s_;
          const r = 4.0767416621*l - 3.3077115913*mm + 0.2309699292*ss;
          const g = -1.2684380046*l + 2.6097574011*mm - 0.3413193965*ss;
          const bb = -0.0041960863*l - 0.7034186147*mm + 1.7076147010*ss;
          return [gamma(r)*255, gamma(g)*255, gamma(bb)*255, alpha];
        }
      }
      return null;
    };
    window.__nyParse = parse;
    const composite = (top, bottom) => { const a = top[3]; return [top[0]*a+bottom[0]*(1-a),top[1]*a+bottom[1]*(1-a),top[2]*a+bottom[2]*(1-a),1]; };
    const effectiveBg = (el) => { const stack=[]; for (let n=el;n;n=n.parentElement){ const c=parse(getComputedStyle(n).backgroundColor); if (c && c[3] > 0) stack.push(c); } let bg=[255,255,255,1]; for(let i=stack.length-1;i>=0;i--) bg=composite(stack[i],bg); return bg; };
    const lum = (c) => { const f=(v)=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)}; return 0.2126*f(c[0])+0.7152*f(c[1])+0.0722*f(c[2]); };
    const ratio = (a,b) => { const l1=lum(a),l2=lum(b); return (Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05); };
    const measure = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return { r: -1, parseOk: false, missing: true };
      const cs = getComputedStyle(el);
      const bgRaw = cs.backgroundColor, fgRawStr = cs.color;
      let bg = [255,255,255,1], parseOk = false;
      const stack = [];
      for (let n=el;n;n=n.parentElement) {
        const c = parse(getComputedStyle(n).backgroundColor);
        if (!c) { parseOk = false; break; }
        parseOk = true;
        if (c[3] > 0) stack.push(c);
      }
      for (let i=stack.length-1;i>=0;i--) bg = composite(stack[i], bg);
      const fgRaw = parse(fgRawStr);
      if (!fgRaw) parseOk = false;
      const fg = fgRaw ? (fgRaw[3] < 1 ? composite(fgRaw,bg) : fgRaw) : bg;
      return { r: Math.round(ratio(fg,bg)*100)/100, color: fgRawStr, bgColor: bgRaw, parseOk, missing: false };
    };
    return {
      activeSender: measure('.msg-search-item.active .msg-search-sender'),
      activeSnippet: measure('.msg-search-item.active .msg-search-snip'),
      activeTime: measure('.msg-search-item.active .msg-search-time'),
      count: measure('.msg-search-count'),
      // QA Round 2：真实生产 DOM 的候选行本身（文字节点继承行 color），删除自造 .ss-title
      suggestRow: measure('.search-suggest-item.active'),
      hlResult: measure('.msg-search-item.active .search-hl'),
      hlBubble: measure('.msg-row .bubble .search-hl'),
      hlSuggest: measure('.search-suggest-item.active .search-hl'),
      bubbleBg: getComputedStyle(document.querySelector('.bubble-flash')).backgroundColor,
      bubbleNormalBg: getComputedStyle(document.querySelector('.bubble-normal')).backgroundColor,
    };
  })()`;

  section('C0 解析器活性（不认 oklab 直接判 FAIL，禁止跳过底色）');
  // 先跑一次探针，把 page 侧 parse() 暴露到 window 上供字面量自证使用
  await evaluate(probeExpr);
  const sampleOklab = await evaluate(`window.__nyParse && window.__nyParse('oklab(0.5 0.1 0.1)')`);
  ok('C0a parse() 支持 oklab 字面量', Array.isArray(sampleOklab) && sampleOklab.length === 4 && sampleOklab.every(Number.isFinite),
    JSON.stringify(sampleOklab));

  section('C1/C2/C6 真实 Chromium 逐主题稳态渲染');
  const rows = [];
  for (const theme of themes) {
    await evaluate(`(() => { document.documentElement.setAttribute('data-theme', ${JSON.stringify(theme)});
      // aura 的真实 app 背景为深色；这里显式模拟，避免 file:// 白底造成假红
      document.body.style.background = ${JSON.stringify(theme)} === 'aura' ? '#081a2c' : 'transparent';
      return true; })()`);
    await sleep(1500); // 稳态采样：即使有人去掉 transition:none，也不会采到插值中的 oklab
    const r = await evaluate(probeExpr);
    rows.push([theme, r]);
    const probes = ['activeSender','activeSnippet','activeTime','count','suggestRow','hlResult','hlBubble','hlSuggest'];
    const parseBad = probes.filter((k) => !r[k]?.parseOk || r[k]?.missing);
    ok(`C0b ${theme} 所有探针解析成功（null 直接红）`, parseBad.length === 0, parseBad.join(','));
    console.log(`  ${theme.padEnd(9)} active=${r.activeSender?.r}/${r.activeSnippet?.r} time=${r.activeTime?.r} count=${r.count?.r} suggest=${r.suggestRow?.r} hl=${r.hlResult?.r}/${r.hlBubble?.r}/${r.hlSuggest?.r}`);
    ok(`C1 ${theme} 搜索结果正文 ≥ ${AA_TEXT}`, r.activeSender?.r >= AA_TEXT && r.activeSnippet?.r >= AA_TEXT,
      `${r.activeSender?.r} / ${r.activeSnippet?.r}`);
    ok(`C2 ${theme} 命中高亮（结果 / 气泡 / 候选） ≥ ${AA_TEXT}`,
      r.hlResult?.r >= AA_TEXT && r.hlBubble?.r >= AA_TEXT && r.hlSuggest?.r >= AA_TEXT,
      `${r.hlResult?.r} / ${r.hlBubble?.r} / ${r.hlSuggest?.r}`);
    ok(`C6 ${theme} 时间 / 计数 / 候选选中行文字 ≥ ${AA_TEXT}`,
      r.activeTime?.r >= AA_TEXT && r.count?.r >= AA_TEXT && r.suggestRow?.r >= AA_TEXT,
      `${r.activeTime?.r} / ${r.count?.r} / ${r.suggestRow?.r}`);
  }
  const cyber = rows.find(([t]) => t === 'cyber')?.[1];
  ok('C6-cyber 稳态候选选中行 ≥ 4.5（QA Round 2 回退点）', cyber?.suggestRow?.r >= AA_TEXT,
    `实际 ${cyber?.suggestRow?.r}`);
  ok('C3 bubble-flash 不改变气泡底色（与未闪气泡一致，仅描边/发光）',
    rows.every(([, r]) => r.bubbleBg === r.bubbleNormalBg));

  section('C4 令牌派生口径（禁止裸色回退）');
  ok('C4a --color-flash-bg 由 primary + panel 派生',
    /--color-flash-bg:\s*color-mix\(in srgb,\s*var\(--color-primary\).*var\(--color-panel\)/.test(varsCss));
  ok('C4b --color-flash-ring 由 primary + panel 派生',
    /--color-flash-ring:\s*color-mix\(in srgb,\s*var\(--color-primary\).*var\(--color-panel\)/.test(varsCss));
  ok('C4c --color-search-surface / --color-search-hl-bg 已定义且为主题变量派生',
    /--color-search-surface:\s*color-mix/.test(varsCss) && /--color-search-hl-bg:\s*color-mix/.test(varsCss));
  ok('C4e 候选选中行主色混合比例为 30%（:root 与 aura 特例同步，不单独打 cyber 补丁）',
    (varsCss.match(/--color-search-active-bg:\s*color-mix\(in srgb,\s*var\(--color-primary\) 30%/g) || []).length === 2 &&
    !/\[data-theme=['"]cyber['"]\][\s\S]{0,800}--color-search-active-bg/.test(varsCss));
  const searchArea = indexCss.slice(indexCss.indexOf('.msg-search-item.active'), indexCss.indexOf('.msg-search-empty'))
    .replace(/\/\*[\s\S]*?\*\//g, ''); // 注释里的「旧回退说明」不是生效样式
  ok('C4d 搜索结果 active 行不再使用浅色硬编码回退',
    !/#e8f3ff/.test(searchArea) && /var\(--color-search-surface\)/.test(searchArea));

  section('C5 自证活性（文字色 == 实测底色必须算出 ≈1.0 并被判红）');
  await evaluate(`(() => {
    const composite = (t,b) => { const a=t[3]; return [t[0]*a+b[0]*(1-a),t[1]*a+b[1]*(1-a),t[2]*a+b[2]*(1-a),1]; };
    const bgOf = (el) => { const st=[]; for(let n=el;n;n=n.parentElement){const c=window.__nyParse(getComputedStyle(n).backgroundColor); if(!c) return null; if(c[3]>0) st.push(c);} let bg=[255,255,255,1]; for(let i=st.length-1;i>=0;i--) bg=composite(st[i],bg); return bg; };
    const row = document.querySelector('.msg-search-item.active');
    const bg = bgOf(row);
    if (bg) document.querySelector('.msg-search-item.active .msg-search-sender').style.color =
      'rgb(' + bg.map(Math.round).join(',') + ')';
    return !!bg;
  })()`);
  const synthRatio = (await evaluate(probeExpr)).activeSender?.r;
  ok('C5 合成「文字色==底色」实测 ≈1.0 且低于 AA（闸门非空转）',
    synthRatio <= 1.05 && synthRatio < AA_TEXT, `ratio=${synthRatio}`);
} catch (err) {
  fail++; failures.push('运行异常: ' + (err?.message || String(err)));
  console.error(err);
} finally {
  try { ws?.close(); } catch {}
  proc.kill();
}

console.log('\n' + '='.repeat(70));
console.log(`${fail === 0 ? '✅' : '❌'}  ${pass} 通过 / ${fail} 失败`);
if (fail) { failures.forEach((f) => console.log('  ✗ ' + f)); process.exit(1); }
process.exit(0);
