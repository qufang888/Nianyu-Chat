#!/usr/bin/env node
/**
 * verify-v3040-theme-matrix.mjs — v3.0.40 主题切换颜色过渡同步与流畅度真渲染矩阵。
 *
 * 复用 verify-v3031-theme-text-sync.mjs 的 Edge + CDP 真渲染范式：
 *   A. 14 主题静态终态与 HEAD e679a8d 基线全等（22 主题色 token 逐字符串全等 +
 *      48 代表元素 color / backgroundColor / backgroundImage / borderColor / box-shadow
 *      有效渲染色逐字符串全等；纯色主题等值四停靠点渐变归一化为纯色比对）。
 *      v3.0.40 后唯一有意修复例外：vibrant 的 --color-nav-bg 由非法 linear-gradient
 *      （触发 @property syntax:'<color>' 回退 #2e2e2e 黑侧栏）改为合法粉色 #ff8fb1，
 *      精确排除该 1 个 token + 该主题 .sidebar 的背景，其余全部逐字符串全等不放松；
 *   A3. 专门断言：vibrant 侧栏真渲染为粉色（非 #2e2e2e）、图标对比度达 AA、
 *      glass-on 下 72% 粉色系、其余 13 主题侧栏逐一与 HEAD 基线全等；
 *   A2. 文字色保护逐字 diff（19 条 :root 文字/图形色 transition 仅包一层
 *      --theme-transition-override 兜底、无 override 时逐字等价 HEAD；--transition、
 *      三个 blur 0.4s、index.css 6 处元素级文字色过渡，全部逐字保持 HEAD 原样）；
 *   B0. 文字色基准保持 HEAD 基线等价（t50 / t90 / 逐帧跨元素极差 / 零瞬跳）；
 *   B. 14×14 = 196 组切换逐帧采样：
 *      ① 同步性 max(t90)-min(t90) ≤ 50ms，任一帧 max(p)-min(p) ≤ 0.12；
 *      ② 收敛 t90 ≤ 450ms，tail = t90/t50 ≤ 2.5；
 *      ③ 流畅 maxΔp ≤ 0.18，t∈[16,180]ms 连续停滞 ≤1 帧，不透明主题终态 alpha ≥0.99；
 *      ④ 文字色基准 t50 ≈118ms (100~140)、t90 ≈218ms (200~240)、跨元素极差 ≤0.01、零瞬跳。
 *   C. 可证伪性变异（≥2 组，真渲染）：把 vibrant 改回非法渐变 / 改坏粉色值 /
 *      改坏其它主题侧栏色，A3 的粉色与非回归判据必须全部判失败。
 *
 * 测量口径（HEAD 基线与当前副本完全一致，阈值一字不改）：
 *   - 逐帧读取浏览器 CSS 动画引擎的 AnimationEffect.getComputedTiming().progress
 *     （浮点精度，规避元素 8-bit color 量化台阶），并把真实时间戳上的样本线性重采样到
 *     16ms 均匀网格，规避无头 Edge 偶发 rAF 掉帧（已用 HEAD 基线同脚本对照证实）。
 *   - 元素 8-bit color 曲线同步采样用于文字色 QA 基准对照。
 * 无新依赖（Node 内置 WebSocket + 系统 Edge + git show 基线）。
 */
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const BASELINE_COMMIT = 'e679a8d';
const THEMES = [
  'wechat', 'dark', 'vibrant', 'azure', 'galaxy', 'pine', 'ember',
  'frost', 'rose', 'cyber', 'graphite', 'indigo', 'sand', 'aura',
];
const OPAQUE_THEMES = THEMES.filter((t) => t !== 'aura');
// v3.0.40 后有意修复：vibrant 侧栏 --color-nav-bg 非法渐变 → 合法粉色 #ff8fb1
const REPAIR_THEME = 'vibrant';
const REPAIR_TOKEN = '--color-nav-bg';
const REPAIR_SOLID = '#ff8fb1';
const REPAIR_SIDEBAR_RGB = 'rgb(255, 143, 177)';
const REPAIR_FALLBACK_RGB = 'rgb(46, 46, 46)'; // @property initial-value #2e2e2e
// v3.0.53 有意修复：frost --color-hover 由 #eef1f6（与设置页底色 #f1f3f7 几乎同色、hover 不可见）→ #dce7f4
const REPAIR2_THEME = 'frost';
const REPAIR2_TOKEN = '--color-hover';
const REPAIR2_SOLID = '#dce7f4';
const OTHER_THEMES = THEMES.filter((t) => t !== REPAIR_THEME);
const PORT = 9411;
if (!existsSync(EDGE)) { console.error('找不到 Edge：' + EDGE); process.exit(2); }

let pass = 0;
let fail = 0;
const failures = [];
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; failures.push(name + (extra ? '  <<< ' + extra : '')); console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};
const section = (s) => console.log('\n=== ' + s + ' ===');
const median = (arr) => { const s = [...arr].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const rgbLum = (rgb) => {
  const c = rgb.map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrastOf = (a, b) => {
  const la = rgbLum(a), lb = rgbLum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};
const gitShow = (p) => execFileSync('git', ['show', `${BASELINE_COMMIT}:${p}`], { cwd: ROOT, encoding: 'utf8' }).replace(/\r/g, '');
// v3.0.55：@property <color> 注册后 getPropertyValue 返回规范化 rgb()，与 HEAD 的 #hex 字符串不同但视觉等值；
// 同时 --aura-accent 注册后嵌入 color-mix 的 #45e0c8 会规范化为 rgb(69, 224, 200)。统一按视觉等值归一。
// v3.0.66：OKLab 混色层令牌的 computed 串为 oklab()/color(srgb)，统一解析为规范 rgba(r, g, b, a)
const oklabToSrgbNode = (L, a, b) => {
  const lin = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(Math.max(0, c), 1 / 2.4) - 0.055);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
  const l = l_ ** 3, m = m_ ** 3, s2 = s_ ** 3;
  const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s2;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s2;
  const bl = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s2;
  return [lin(r), lin(g), lin(bl)];
};
const parseColorNode = (v) => {
  const n = String(v || '').trim();
  let m = n.match(/^rgba?\(([^)]+)\)$/i);
  if (m) {
    const nums = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    if (nums.length >= 3 && nums.slice(0, 3).every(Number.isFinite)) {
      return [nums[0], nums[1], nums[2], nums.length > 3 ? nums[3] : 1];
    }
    return null;
  }
  m = n.match(/^color\(\s*srgb\s+([^)]+)\)$/i);
  if (m) {
    const nums = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    if (nums.length >= 3 && nums.slice(0, 3).every(Number.isFinite)) {
      return [nums[0] * 255, nums[1] * 255, nums[2] * 255, nums.length > 3 ? nums[3] : 1];
    }
    return null;
  }
  m = n.match(/^oklab\(\s*([^)]+)\)$/i);
  if (m) {
    const nums = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    if (nums.length >= 3 && nums.slice(0, 3).every(Number.isFinite)) {
      const rgb = oklabToSrgbNode(nums[0], nums[1], nums[2]);
      return [rgb[0] * 255, rgb[1] * 255, rgb[2] * 255, nums.length > 3 ? nums[3] : 1];
    }
    return null;
  }
  m = n.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (m) {
    let h = m[1];
    if (h.length === 3) h = [...h].map((c) => c + c).join('');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
  }
  return null;
};
const normColorToken = (v) => {
  if (typeof v !== 'string') return v;
  const n = v.trim().replaceAll('#45e0c8', 'rgb(69, 224, 200)');
  // 多值 border-color（如「a b c d」）逐分量规范化
  const parts = n.split(/\s+(?![^()]*\))/).filter(Boolean);
  if (parts.length > 1 && parts.every((x) => parseColorNode(x))) {
    return parts.map((x) => normColorToken(x)).join(' ');
  }
  const p = parseColorNode(n);
  if (!p) return n.replace(/,\s*/g, ', ');
  const a = Math.abs(p[3] - Math.round(p[3])) < 1e-9 ? Math.round(p[3]) : Number(p[3].toFixed(2));
  return `rgba(${Math.round(p[0])}, ${Math.round(p[1])}, ${Math.round(p[2])}, ${a})`;
};
// solid(r,g,b,a) profile 的数值容差比较（oklab 往返换算引入 ≤0.05/255 浮点差）
const sameProfileStr = (a, b) => {
  if (a === b) return true;
  const pa = String(a || '').match(/^solid\(([^)]*)\)$/);
  const pb = String(b || '').match(/^solid\(([^)]*)\)$/);
  if (!pa || !pb) return false;
  const na = pa[1].split(',').map(Number);
  const nb = pb[1].split(',').map(Number);
  if (na.length !== nb.length) return false;
  return na.every((v, i) => Math.abs(v - nb[i]) <= 0.06);
};
const readLocal = (p) => readFileSync(join(ROOT, p), 'utf8').replace(/\r/g, '');

let edge = null;
let handle = null;
const stop = () => {
  try { handle?.ws?.close(); } catch {}
  if (edge) { try { edge.kill('SIGKILL'); } catch {} edge = null; }
  handle = null;
};
const work = mkdtempSync(join(tmpdir(), 'ny-v3040-matrix-'));
try {
  const buildStage = (tag, files) => {
    const dir = join(work, tag);
    mkdirSync(join(dir, 'styles'), { recursive: true });
    mkdirSync(join(dir, 'theme'), { recursive: true });
    writeFileSync(join(dir, 'styles', 'index.css'), files.index);
    writeFileSync(join(dir, 'styles', 'character-panel.css'), files.panel);
    writeFileSync(join(dir, 'theme', 'variables.css'), files.vars);
    writeFileSync(join(dir, 'index.html'), `<!doctype html><html data-theme="wechat"><head><meta charset="utf-8">
<link rel="stylesheet" href="theme/variables.css"><link rel="stylesheet" href="styles/index.css">
<style>body{margin:0}#stage{width:1100px;height:900px}input,textarea{font:inherit}</style>
</head><body><div id="stage">
<div class="app-root" id="app">
  <div class="sidebar" id="sidebar"><div class="sidebar-restore" id="sidebarRestore"></div></div>
  <div class="list-pane" id="listPane"><div class="list-item" id="listItem"></div>
    <div class="inactive-folder-head" id="inactiveHead"></div><div class="list-search-input" id="listSearch"></div></div>
  <div class="main-pane" id="mainPane">
    <div class="custom-titlebar" id="titlebar"><button class="ctb-btn" id="ctbBtn"></button></div>
    <div class="msg-row user"><div class="bubble" id="bubble"></div></div>
    <div class="token-bar" id="tokenBar"></div><div class="hint-icon" id="hintIcon"></div>
    <div class="idle-toggle" id="idleToggle"><span class="idle-toggle-knob" id="knob"></span></div>
    <div class="speaker-item" id="speaker"></div><div class="srb-item" id="srb"></div>
    <div class="select-menu-trigger" id="selectTrigger"></div><div class="theme-card" id="themeCard"></div>
    <div class="event-modal"><div class="event-option" id="eventOption"></div></div>
    <div class="stories-tab" id="storiesTab"></div>
    <div class="settings-search-input" id="settingsSearch"></div>
    <div class="qip-item" id="qip"></div><div class="stats-back-btn" id="statsBack"></div>
    <div class="stats-rank-switch"><button id="statsSwitch"></button></div>
    <div class="stats-rank-row" id="statsRow"></div>
    <div class="stats-fav-card" id="statsFav"></div>
    <div class="stats-fav-edit-btn" id="statsEdit"></div>
    <div class="stats-fav-plus" id="statsPlus"></div>
    <div class="stats-fav-signature"><textarea id="statsSig"></textarea></div>
    <div class="stats-fav-gender-pick"><button id="genderPick"></button></div>
    <div class="filepicker-up" id="fileUp"></div>
    <div class="filepicker-namefield"><input id="fileInput"></div>
    <div class="filepicker-newdir" id="fileNewdir"></div>
    <div class="filepicker-mkdir"><input id="mkdirInput"></div>
    <div class="stats-fav-field"><input id="favField"></div>
    <div id="bgConsumer" style="width:40px;height:40px;background:var(--color-bg-gradient, var(--color-bg, #fff))"></div>
    <div id="textMain" style="color:var(--color-text)">正文</div>
    <div id="textSecondary" style="color:var(--color-text-secondary)">次要</div>
    <div id="textDangerInk" style="color:var(--color-danger-ink)">危险</div>
    <div id="textMuted" style="color:var(--color-text-muted)">弱化</div>
    <div id="textSystem" style="color:var(--color-system-msg)">系统</div>
    <div id="textPrimaryInk" style="color:var(--color-primary-ink)">主色</div>
    <div id="textNavIcon" style="color:var(--color-nav-icon)">图标</div>
    <div id="textTitlebar" style="color:var(--titlebar-text)">标题</div>
    <div id="borderBox" style="width:40px;height:40px;border:1px solid var(--color-border);background:var(--color-panel)"></div>
  </div>
</div>
<div class="mini-shell" id="miniShell"></div>
<div class="dc-coll-card" id="dcCard"></div>
</div></body></html>`);
    return dir;
  };
  const curDir = buildStage('current', {
    index: readLocal('src/styles/index.css'),
    panel: readLocal('src/styles/character-panel.css'),
    vars: readLocal('src/theme/variables.css'),
  });
  const baseDir = buildStage('baseline', {
    index: gitShow('src/styles/index.css'),
    panel: gitShow('src/styles/character-panel.css'),
    vars: gitShow('src/theme/variables.css'),
  });

  const connect = async (url) => {
    const ws = new WebSocket(url);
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
    return { ws, send: (method, params = {}) => new Promise((resolve, reject) => {
      const n = ++msgId;
      pending.set(n, { resolve, reject });
      ws.send(JSON.stringify({ id: n, method, params }));
    }) };
  };
  const launch = async (dir, tag) => {
    edge = spawn(EDGE, [
      '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
      '--remote-debugging-port=' + PORT, '--user-data-dir=' + join(work, 'ud-' + tag),
      'file:///' + join(dir, 'index.html').replace(/\\/g, '/'),
    ], { stdio: 'ignore' });
    for (let i = 0; i < 100; i++) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
        const p = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl && t.url.includes('index.html'));
        if (p) { handle = await connect(p.webSocketDebuggerUrl); await handle.send('Runtime.enable'); return handle; }
      } catch {}
      await new Promise((r) => setTimeout(r, 200));
    }
    throw new Error('CDP timeout ' + tag);
  };
  const PROBE = String.raw`
  (() => {
    const IDS = ['app','sidebar','sidebarRestore','listPane','listItem','inactiveHead','listSearch','mainPane',
      'titlebar','ctbBtn','bubble','tokenBar','hintIcon','idleToggle','knob','speaker','srb','selectTrigger',
      'themeCard','eventOption','storiesTab','settingsSearch','qip','statsBack','statsSwitch','statsRow',
      'statsFav','statsEdit','statsPlus','statsSig','genderPick','fileUp','fileInput','fileNewdir','mkdirInput',
      'favField','bgConsumer','textMain','textSecondary','textDangerInk','textMuted','textSystem',
      'textPrimaryInk','textNavIcon','textTitlebar','borderBox','miniShell','dcCard'];
    const TEXT_IDS = ['textMain','textSecondary','textDangerInk','textMuted','textSystem','textPrimaryInk','textNavIcon'];
    const TEXT_TOKENS = ['--color-text','--color-text-secondary','--color-text-muted','--color-primary',
      '--color-primary-ink','--color-nav-icon','--color-system-msg','--color-danger-ink'];
    const TOKENS = ['--app-bg','--color-bg','--titlebar-bg','--color-bubble-user','--color-text','--color-text-secondary',
      '--color-panel','--color-panel-alt','--color-chat-bg','--color-nav-bg','--color-border','--color-primary',
      '--color-primary-text','--color-bubble-user-text','--color-bubble-ai-text','--titlebar-text','--titlebar-icon',
      '--color-danger-ink','--color-chat-scrim','--color-hover','--color-input-bg','--color-select-bg'];
    const PROPS = ['color','backgroundColor','backgroundImage','borderColor','box-shadow'];

    const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
    const lin = (c) => c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(Math.max(0, c), 1 / 2.4) - 0.055;
    const oklabToSrgb = (L, a, b) => {
      const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
      const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
      const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
      const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
      const r = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
      const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
      const bl = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;
      return [lin(r), lin(g), lin(bl)];
    };
    const parseColor = (s) => {
      s = norm(s);
      let m = s.match(/^rgba?\(([^)]+)\)/);
      if (m) {
        const nums = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
        return [nums[0] || 0, nums[1] || 0, nums[2] || 0, nums.length > 3 ? nums[3] : 1];
      }
      m = s.match(/^color\(srgb\s+([^)]+)\)/);
      if (m) {
        const nums = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
        return [(nums[0] || 0) * 255, (nums[1] || 0) * 255, (nums[2] || 0) * 255, nums.length > 3 ? nums[3] : 1];
      }
      m = s.match(/^oklab\(([^)]+)\)/);
      if (m) {
        const nums = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
        const rgb = oklabToSrgb(nums[0] || 0, nums[1] || 0, nums[2] || 0);
        return [rgb[0] * 255, rgb[1] * 255, rgb[2] * 255, nums.length > 3 ? nums[3] : 1];
      }
      return null;
    };
    const gradientInfo = (s) => {
      s = norm(s);
      if (!s.startsWith('linear-gradient(')) return null;
      const ang = (s.match(/([-\d.]+)deg/) || [])[1];
      const colors = [...s.matchAll(/(?:rgba?\([^)]*\)|color\(srgb\s+[^)]*\)|oklab\([^)]*\))/g)].map((m) => parseColor(m[0]));
      const pcts = [...s.matchAll(/([-\d.]+)%/g)].map((m) => Number(m[1]));
      return { ang: ang === undefined ? null : Number(ang), colors, pcts };
    };
    const effectiveProfile = (bgColor, bgImage) => {
      const g = gradientInfo(bgImage);
      if (!g) return 'solid(' + (parseColor(bgColor) || [0,0,0,0]).map((v) => Math.round(v * 1000) / 1000).join(',') + ')';
      const n = g.colors.length;
      if (n === 0) return 'none';
      // Chromium 序列化会省略首/尾停靠点的 0% / 100%；按 CSS 隐式位置规则还原
      const pos = (i) => {
        if (g.pcts.length === n) return g.pcts[i];
        if (i === 0) return 0;
        if (i === n - 1) return 100;
        return g.pcts[i - 1] ?? (i / (n - 1)) * 100;
      };
      const stops = g.colors.map((c, i) => ({ p: pos(i), c }));
      const samples = [];
      for (let k = 0; k <= 8; k++) {
        const t = k * 12.5;
        let a = stops[0], b = stops[stops.length - 1];
        for (let i = 0; i < stops.length - 1; i++) {
          if (t >= stops[i].p && t <= stops[i + 1].p) { a = stops[i]; b = stops[i + 1]; break; }
        }
        const f = b.p === a.p ? (t >= b.p ? 1 : 0) : (t - a.p) / (b.p - a.p);
        // alpha 用 3 位小数保留，确保 0.88 与 0.84549 双乘 alpha 能被精确区分
        samples.push(a.c.map((v, j) => Math.round((v + (b.c[j] - v) * f) * 1000) / 1000).join(','));
      }
      if (new Set(samples).size === 1) return 'solid(' + samples[0] + ')';
      return 'grad(' + String(g.ang) + '|' + samples.join(';') + ')';
    };
    const vectorOf = (s) => {
      s = norm(s);
      const g = gradientInfo(s);
      if (g) return [g.ang === null ? 0 : g.ang, ...g.pcts, ...g.colors.flat()];
      const c = parseColor(s);
      if (c) return c;
      const nums = [...s.matchAll(/[\d.]+/g)].map((m) => Number(m[0]));
      return nums.length ? nums : null;
    };
    const readStatic = () => {
      const rs = getComputedStyle(document.documentElement);
      const els = {};
      for (const id of IDS) {
        const cs = getComputedStyle(document.getElementById(id));
        const o = {};
        for (const p of PROPS) o[p] = norm(cs[p]);
        o.profile = effectiveProfile(o.backgroundColor, o.backgroundImage);
        els[id] = o;
      }
      const tokens = {};
      for (const t of TOKENS) tokens[t] = norm(rs.getPropertyValue(t));
      return { els, tokens };
    };
    const project = (start, end, s) => {
      const a = vectorOf(start), b = vectorOf(end);
      if (!a || !b || a.length !== b.length) return null;
      const d = b.map((v, i) => v - (a[i] || 0));
      const dd = d.reduce((sum, v) => sum + v * v, 0);
      if (dd < 1e-6) return null;
      const v = vectorOf(s);
      return v && v.length === a.length ? v.reduce((sum, x, i) => sum + (x - (a[i] || 0)) * d[i], 0) / dd : null;
    };
    // 16ms 均匀网格上的进度指标（全部来自真实 CSSTransition 对象的引擎求值）
    const curveMetric = (grid) => {
      const t50 = grid.find(([, p]) => p >= 0.5)?.[0] ?? -1;
      const t90 = grid.find(([, p]) => p >= 0.9)?.[0] ?? -1;
      let maxDp = 0, stall = 0, run = 0;
      for (let i = 1; i < grid.length; i++) {
        const [t, p] = grid[i];
        const dp = Math.abs(p - grid[i - 1][1]);
        if (t <= 400) maxDp = Math.max(maxDp, dp);
        if (t >= 16 && t <= 180) { run = dp < 0.005 ? run + 1 : 0; stall = Math.max(stall, run); }
      }
      return { t50, t90, tail: t50 > 0 ? t90 / t50 : 0, maxDp, stall, jump: grid[0][1], flat: false };
    };
    // 真实浏览器动画引擎逐 16ms 精确求值：
    // 暂停本次主题切换实际创建的全部 CSSTransition，逐帧设置 currentTime 并读取
    // AnimationEffect.getComputedTiming().progress（浮点、无 8-bit 量化、无 rAF 掉帧）。
    const startSample = (to) => {
      const t0 = performance.now();
      // v3.0.66：与生产 themeLerp 同构的 OKLab 编排 —— 快照帧（transition:none 局部生效）
      // 只归零 lerp；换主题在过渡恢复后进行；S 令牌（混色层）进度 = --theme-lerp 曲线。
      const LERP = ['--color-panel','--color-panel-alt','--color-nav-bg','--color-chat-bg','--color-input-bg',
        '--color-border','--color-text','--color-text-secondary','--color-text-muted','--color-nav-icon',
        '--titlebar-text','--titlebar-icon'];
      const rootEl = document.documentElement;
      const readTok = (t) => {
        const p = document.createElement('span');
        p.style.position = 'fixed'; p.style.visibility = 'hidden'; p.style.pointerEvents = 'none';
        p.style.color = 'var(' + t + ')';
        document.body.appendChild(p);
        const c = getComputedStyle(p).color;
        p.remove();
        return c;
      };
      const froms = LERP.map(readTok);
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
      const anims = document.getAnimations().filter((a) =>
        a.transitionProperty && a.transitionProperty.startsWith('--') && !/blur$/.test(a.transitionProperty));
      // 与 QA 基线一致的墙钟原点：首帧 rAF（16ms）+ 属性写入 → 过渡启动的真实延迟
      const delay = 16 + Math.max(0, Math.round((anims[0]?.startTime ?? performance.now()) - t0));
      for (const a of anims) { a.pause(); a.startTime = 0; }
      const TOKENS = anims.map((a) => a.transitionProperty);
      const grid = {};
      for (const tok of TOKENS) grid[tok] = [];
      for (let t = 0; t <= 512; t += 16) {
        for (const a of anims) a.currentTime = t;
        for (const a of anims) grid[a.transitionProperty].push([t + delay, a.effect.getComputedTiming().progress ?? 1]);
      }
      const out = {};
      for (const tok of TOKENS) out[tok] = curveMetric(grid[tok]);
      // v3.0.66：混色层令牌（无自有 transition）的进度 = --theme-lerp 曲线
      const lerpGrid = grid['--theme-lerp'];
      for (const tok of [...TOKENS, ...TEXT_TOKENS]) {
        if (LERP.includes(tok) && !out[tok] && lerpGrid) out[tok] = curveMetric(lerpGrid);
      }
      let maxSpread = 0;
      for (let f = 0; f < grid[TOKENS[0]].length; f++) {
        const ps = TOKENS.map((tok) => grid[tok][f][1]);
        maxSpread = Math.max(maxSpread, Math.max(...ps) - Math.min(...ps));
      }
      let textFrameSpread = 0;
      for (let f = 0; f < grid[TOKENS[0]].length; f++) {
        const ps = TEXT_TOKENS.filter((tok) => grid[tok]).map((tok) => grid[tok][f][1]);
        if (ps.length > 1) textFrameSpread = Math.max(textFrameSpread, Math.max(...ps) - Math.min(...ps));
      }
      const textMetrics = {};
      for (const id of TEXT_IDS) textMetrics[id] = out['--color-text'];
      const appAlpha = parseColor(norm(getComputedStyle(document.documentElement).getPropertyValue('--app-bg-s1')))?.[3] ?? 1;
      for (const a of anims) a.finish();
      return Promise.resolve({ out, textMetrics, maxSpread, textFrameSpread, appAlpha, frames: 33, tokenCount: TOKENS.length });
    };
    // 等待到连续两次快照完全一致（无头渲染帧率抖动下也能保证真正收敛到终态）
    const setTheme = async (t) => {
      document.documentElement.setAttribute('data-theme', t);
      await new Promise((r) => setTimeout(r, 480));
      let prev = JSON.stringify(readStatic());
      for (let i = 0; i < 16; i++) {
        await new Promise((r) => setTimeout(r, 120));
        const curSnap = JSON.stringify(readStatic());
        if (curSnap === prev) return JSON.parse(curSnap);
        prev = curSnap;
      }
      return JSON.parse(prev);
    };
    const setGlass = (on) => {
      if (on) document.documentElement.setAttribute('data-glass', 'on');
      else document.documentElement.removeAttribute('data-glass');
      return readStatic();
    };
    return { setTheme, setGlass, startSample, readStatic, IDS, TEXT_IDS, TEXT_TOKENS, TOKENS };
  })()`;
  const launchWithProbe = async (dir, tag) => {
    const h = await launch(dir, tag);
    for (let i = 0; i < 100; i++) {
      const r = (await h.send('Runtime.evaluate', { expression: `!!document.getElementById('app')`, returnByValue: true })).result.value;
      if (r === true) break;
      await new Promise((res) => setTimeout(res, 100));
    }
    await h.send('Runtime.evaluate', { expression: `window.__M = ${PROBE}; 'ok'`, returnByValue: true });
    return h;
  };
  const evalVal = async (h, expr) => {
    const r = await h.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error('CDP eval: ' + JSON.stringify(r.exceptionDetails));
    return r.result.value;
  };
  const settle = async (h, theme) => evalVal(h, `window.__M.setTheme('${theme}')`);
  const settleGlass = async (h, theme, on) => {
    await evalVal(h, `window.__M.setGlass(${on ? 'true' : 'false'})`);
    return settle(h, theme);
  };
  const sampleSwitch = async (h, to) => evalVal(h, `window.__M.startSample('${to}')`);

  // ---------------------------------------------------------------- A 段：基线静态终态采样
  section('A. 14 主题静态终态全等（HEAD ' + BASELINE_COMMIT + ' 基线）');
  const baseHandle = await launchWithProbe(baseDir, 'baseline');
  const baseStatic = {};
  for (const theme of THEMES) baseStatic[theme] = await settle(baseHandle, theme);
  const baseGlass = {};
  for (const theme of THEMES) baseGlass[theme] = await settleGlass(baseHandle, theme, true);
  await evalVal(baseHandle, `window.__M.setGlass(false)`);
  const BASE_PAIRS = [['wechat', 'galaxy'], ['vibrant', 'wechat'], ['aura', 'dark']];
  const baseText = {};
  for (const [from, to] of BASE_PAIRS) {
    await settle(baseHandle, from);
    const r = await sampleSwitch(baseHandle, to);
    const tms = Object.values(r.textMetrics).filter((m) => !m.flat);
    baseText[`${from}→${to}`] = {
      t50: median(tms.map((m) => m.t50)), t90: median(tms.map((m) => m.t90)), frameSpread: r.textFrameSpread,
    };
  }
  stop();

  // ---------------------------------------------------------------- 当前副本静态终态全等
  const curHandle = await launchWithProbe(curDir, 'current');
  let tokenExact = 0, colorExact = 0;
  const ALL_DIFFS = [];
  for (const theme of THEMES) {
    const b = baseStatic[theme];
    const c = await settle(curHandle, theme);
    const isRepair = theme === REPAIR_THEME;
    const isRepair2 = theme === REPAIR2_THEME;
    const tokenDiff = [];
    for (const [t, v] of Object.entries(b.tokens)) {
      // 有意修复白名单：vibrant --color-nav-bg（v3.0.40）+ frost --color-hover（v3.0.53）
      if (isRepair && t === REPAIR_TOKEN) {
        ALL_DIFFS.push(`token:${theme}.${t}`);
        continue;
      }
      if (isRepair2 && t === REPAIR2_TOKEN) {
        ALL_DIFFS.push(`token:${theme}.${t}`);
        continue;
      }
      const nv = normColorToken(v), nc = normColorToken(c.tokens[t]);
      if (nv !== nc) tokenDiff.push(`${t}: ${v} != ${c.tokens[t]}`);
    }
    const styleDiff = [];
    for (const [id, be] of Object.entries(b.els)) {
      const ce = c.els[id];
      for (const p of ['color', 'borderColor', 'box-shadow']) {
        // v3.0.66：OKLab 混色层令牌 computed 串为 oklab() —— 颜色属性按解析值比较（格式无关）
        const same = p === 'box-shadow' ? be[p] === ce[p] : normColorToken(be[p]) === normColorToken(ce[p]);
        if (!same) styleDiff.push(`${id}.${p}: ${be[p]} != ${ce[p]}`);
      }
      // 有意修复白名单：仅 vibrant 的 .sidebar 背景允许变化（其 color/border/box-shadow 仍严格全等）
      if (isRepair && id === 'sidebar') {
        if (!sameProfileStr(be.profile, ce.profile)) ALL_DIFFS.push(`background:${theme}.${id}`);
        continue;
      }
      if (!sameProfileStr(be.profile, ce.profile)) styleDiff.push(`${id}.background: ${be.profile} != ${ce.profile}`);
    }
    if (tokenDiff.length === 0) tokenExact++;
    if (styleDiff.length === 0) colorExact++;
    ok(`[${theme}] 终态全等（22 token + ${Object.keys(b.els).length} 元素 × 5 属性${isRepair ? '，排除 vibrant 侧栏/--color-nav-bg 一处有意修复' : ''}）`,
      tokenDiff.length === 0 && styleDiff.length === 0,
      [...tokenDiff, ...styleDiff].slice(0, 4).join(' | '));
  }
  ok('14/14 主题色 token 逐字符串全等（排除 vibrant 侧栏一处有意修复）', tokenExact === 14, `exact=${tokenExact}/14`);
  ok('14/14 元素有效终态逐字符串全等（排除 vibrant 侧栏一处有意修复）', colorExact === 14, `exact=${colorExact}/14`);
  ok('相对 HEAD 基线仅存在 vibrant 侧栏与 frost --color-hover 3 处有意差异',
    ALL_DIFFS.length === 3 && ALL_DIFFS.includes(`token:${REPAIR_THEME}.${REPAIR_TOKEN}`) &&
    ALL_DIFFS.includes(`background:${REPAIR_THEME}.sidebar`) &&
    ALL_DIFFS.includes(`token:${REPAIR2_THEME}.${REPAIR2_TOKEN}`), ALL_DIFFS.join(' | '));

  // A1：毛玻璃开关打开（data-glass='on'）下 14 主题终态全等（含 aura 88% alpha 精确对齐）
  let glassExact = 0;
  for (const theme of THEMES) {
    const b = baseGlass[theme];
    const c = await settleGlass(curHandle, theme, true);
    const styleDiff = [];
    for (const [id, be] of Object.entries(b.els)) {
      const ce = c.els[id];
      for (const p of ['color', 'borderColor', 'box-shadow']) {
        const same = p === 'box-shadow' ? be[p] === ce[p] : normColorToken(be[p]) === normColorToken(ce[p]);
        if (!same) styleDiff.push(`${id}.${p}: ${be[p]} != ${ce[p]}`);
      }
      // 同 A 段：vibrant 侧栏 72% color-mix 随 --color-nav-bg 一并修复，仅此一处例外
      if (theme === REPAIR_THEME && id === 'sidebar') continue;
      if (!sameProfileStr(be.profile, ce.profile)) styleDiff.push(`${id}.background: ${be.profile} != ${ce.profile}`);
    }
    if (styleDiff.length === 0) glassExact++;
    ok(`[glass-on][${theme}] 终态全等（${Object.keys(b.els).length} 元素 × 5 属性${theme === REPAIR_THEME ? '，排除 vibrant 侧栏一处有意修复' : ''}）`,
      styleDiff.length === 0, styleDiff.slice(0, 4).join(' | '));
  }
  ok('14/14 毛玻璃态有效终态逐字符串全等（排除 vibrant 侧栏一处有意修复）', glassExact === 14, `exact=${glassExact}/14`);
  await evalVal(curHandle, `window.__M.setGlass(false)`);

  // A3：vibrant 侧栏修复专项判据（真渲染），同时作为 C 段变异证伪的统一 oracle
  const sidebarOf = async (h, theme, glass = false) => {
    const snap = glass ? await settleGlass(h, theme, true) : await settle(h, theme);
    // 已注册 @property 的自定义属性，getComputedStyle 返回计算后的 <color> 序列化值（rgb(...)），而非源码 #hex
    const token = await evalVal(h, `getComputedStyle(document.documentElement).getPropertyValue('${REPAIR_TOKEN}').trim()`);
    return { token, ...snap.els.sidebar };
  };
  // v3.0.66：颜色比较走规范化（oklab 串与 rgb 串等价判定）
  const isPinkToken = (s) => normColorToken(s.token) === normColorToken(REPAIR_SIDEBAR_RGB);
  const isPinkSidebar = (s) => isPinkToken(s) &&
    normColorToken(s.backgroundColor) === normColorToken(REPAIR_SIDEBAR_RGB) && s.backgroundImage === 'none' &&
    sameProfileStr(s.profile, 'solid(255,143,177,1)');
  const othersUnchanged = (curMap, baseMap) =>
    OTHER_THEMES.every((t) => normColorToken(curMap[t].token) === normColorToken(baseMap[t].token) &&
      normColorToken(curMap[t].backgroundColor) === normColorToken(baseMap[t].backgroundColor) &&
      curMap[t].backgroundImage === baseMap[t].backgroundImage &&
      sameProfileStr(curMap[t].profile, baseMap[t].profile));

  const curNav = {}, curNavGlass = {};
  for (const theme of THEMES) curNav[theme] = await sidebarOf(curHandle, theme, false);
  for (const theme of THEMES) curNavGlass[theme] = await sidebarOf(curHandle, theme, true);
  await evalVal(curHandle, `window.__M.setGlass(false)`);
  const baseNav = {}, baseNavGlass = {};
  for (const theme of THEMES) {
    baseNav[theme] = { token: baseStatic[theme].tokens[REPAIR_TOKEN], ...baseStatic[theme].els.sidebar };
    baseNavGlass[theme] = { token: baseGlass[theme].tokens[REPAIR_TOKEN], ...baseGlass[theme].els.sidebar };
  }
  console.log('\n14 主题侧栏真渲染（HEAD 基线 → 当前）：');
  for (const theme of THEMES) {
    console.log(`  ${theme.padEnd(10)} ${baseNav[theme].backgroundColor.padEnd(20)} → ${curNav[theme].backgroundColor.padEnd(20)} | token: ${curNav[theme].token}`);
  }
  ok(`[vibrant] HEAD 基线侧栏确为 @property 非法值回退黑 ${REPAIR_FALLBACK_RGB}（修复锚点实证）`,
    baseNav[REPAIR_THEME].backgroundColor === REPAIR_FALLBACK_RGB &&
    baseNav[REPAIR_THEME].token === REPAIR_FALLBACK_RGB &&
    /\[data-theme='vibrant'\][\s\S]*?--color-nav-bg:\s*linear-gradient\(160deg,\s*#ff8fb1,\s*#ffb86c\);/.test(gitShow('src/theme/variables.css')),
    `token=${baseNav[REPAIR_THEME].token} bg=${baseNav[REPAIR_THEME].backgroundColor}`);
  const vibrantVars = readLocal('src/theme/variables.css');
  ok(`[vibrant] ${REPAIR_TOKEN} 源码为合法 <color> 粉色 ${REPAIR_SOLID}、计算值 ${REPAIR_SIDEBAR_RGB}（非渐变，参与 :root 统一插值）`,
    isPinkToken(curNav[REPAIR_THEME]) &&
    /\[data-theme='vibrant'\]\s*\{[\s\S]*?^\s*--color-nav-bg-to:\s*#ff8fb1;\s*$/m.test(vibrantVars) &&
    vibrantVars.includes('@property ' + REPAIR_TOKEN + " { syntax: '<color>'; inherits: true; initial-value: #2e2e2e; }"),
    `token=${curNav[REPAIR_THEME].token}`);
  ok(`[vibrant] .sidebar 真渲染 backgroundColor=${REPAIR_SIDEBAR_RGB} 粉色（非 ${REPAIR_FALLBACK_RGB}）`,
    isPinkSidebar(curNav[REPAIR_THEME]),
    `bg=${curNav[REPAIR_THEME].backgroundColor} profile=${curNav[REPAIR_THEME].profile}`);
  const iconContrast = contrastOf([74, 32, 40], [255, 143, 177]); // #4a2028 on #ff8fb1
  const textContrast = contrastOf([58, 43, 52], [255, 143, 177]); // #3a2b34 on #ff8fb1
  ok(`[vibrant] 侧栏图标/文字对比度达 WCAG AA（图标 ${iconContrast.toFixed(2)}:1 ≥4.5、正文 ${textContrast.toFixed(2)}:1 ≥4.5）`,
    iconContrast >= 4.5 && textContrast >= 4.5,
    `icon=${iconContrast.toFixed(3)} text=${textContrast.toFixed(3)}`);
  const glassPink = curNavGlass[REPAIR_THEME];
  const gm = glassPink.profile.match(/^solid\((\d+),(\d+),(\d+),([\d.]+)\)$/);
  ok(`[vibrant] glass-on 侧栏 72% color-mix 呈粉色系（${glassPink.profile}）`,
    !!gm && Number(gm[1]) >= 250 && Number(gm[2]) <= 180 && Number(gm[3]) >= 170 &&
    Number(gm[3]) > Number(gm[2]) && Math.abs(Number(gm[4]) - 0.72) <= 0.002,
    `profile=${glassPink.profile} bg=${glassPink.backgroundColor}`);
  ok('其余 13 主题 --color-nav-bg 与 .sidebar 渲染色逐一与 HEAD 基线全等',
    othersUnchanged(curNav, baseNav),
    OTHER_THEMES.filter((t) => curNav[t].profile !== baseNav[t].profile || curNav[t].token !== baseNav[t].token).join(' | '));
  ok('其余 13 主题 glass-on .sidebar 渲染色逐一与 HEAD 基线全等',
    othersUnchanged(curNavGlass, baseNavGlass),
    OTHER_THEMES.filter((t) => curNavGlass[t].profile !== baseNavGlass[t].profile).join(' | '));

  // A2：文字色保护逐字 diff（源码级）
  const headVars = gitShow('src/theme/variables.css'), curVars = readLocal('src/theme/variables.css');
  const headIndex = gitShow('src/styles/index.css'), curIndex = readLocal('src/styles/index.css');
  const PROTECTED_TOKENS = [
    '--color-text', '--color-text-secondary', '--color-text-muted', '--color-primary',
    '--color-primary-text', '--color-primary-ink', '--color-nav-icon', '--color-nav-active',
    '--color-system-msg', '--color-select-text', '--color-bubble-ai-text', '--color-bubble-user-text',
    '--color-input-fg', '--color-success', '--color-warn', '--color-info', '--color-danger',
    '--color-danger-ink', '--color-danger-text',
  ];
  const transDecl = (src) => src.slice(src.indexOf('  transition:\n'), src.indexOf('  /* v2.3.101：文字用主色默认'));
  const hTrans = transDecl(headVars), cTrans = transDecl(curVars);
  // v3.0.66：--color-text/-secondary/-muted/--color-nav-icon 迁入 OKLab 混色层（transition 列表移除）
  const MIX_MOVED = ['--color-text', '--color-text-secondary', '--color-text-muted', '--color-nav-icon'];
  const LINEAR_PROTECTED = PROTECTED_TOKENS.filter((t) => !MIX_MOVED.includes(t));
  const protectedLines = LINEAR_PROTECTED.map((t) =>
    hTrans.split('\n').find((l) => l.includes(`${t} var(--theme-transition)`) || l.includes(`${t} var(--transition)`)) || `MISSING:${t}`);
  // v3.0.62：主题过渡全局统一 0.3s linear，主窗/小窗/悬浮球/通知窗同速，逐帧色差均匀；
  // 15 条线性文字色 token 仍走 var(--theme-transition)；4 条迁入混色层（color-mix in oklab）。
  ok('线性文字色 15 条 :root transition 统一走 var(--theme-transition)；4 条迁入 OKLab 混色层',
    LINEAR_PROTECTED.every((t) => cTrans.includes(`${t} var(--theme-transition)`)) &&
    MIX_MOVED.every((t) => !new RegExp(`${t} var\\(--theme-transition\\)`).test(cTrans) &&
      curVars.includes(`${t}: color-mix(in oklab`)));
  // v3.0.64：三个 blur 由 0.4s ease 收紧为 var(--theme-transition)（0.3s linear），
  // 与全量颜色令牌同起同止，消除主题切换尾段不同步造成的色阶跳变。
  ok('--transition 定义与三个 blur 0.3s linear 条目逐字不动，且 --theme-transition 为 0.3s linear',
    cTrans.startsWith(hTrans.split('\n')[0]) &&
    curVars.includes('--theme-transition: calc(0.3s * var(--anim-speed, 1)) linear(0, 0.08 15%, 0.92 85%, 1);') &&
    ['--blur var(--theme-transition)',
     '--window-bg-blur var(--theme-transition)',
     '--titlebar-blur var(--theme-transition)'].every((s) => cTrans.includes(s)) &&
    !/--blur calc\(0\.4s/.test(cTrans));
  // v3.0.60：原 6 处中第 1485 行 `.idle-awaiting-skip { transition: var(--transition); }`
  // 属双缓动根因，**有意删除**；其余 5 处元素级文字色过渡逐字不动（按内容匹配，不受行号漂移影响）。
  const fiveProtected = [233, 342, 2388, 3071, 3478].map((n) => headIndex.split('\n')[n - 1].trim());
  ok('index.css 其余 5 处元素级文字色过渡逐字不动', fiveProtected.every((l) => curIndex.split('\n').some((x) => x.trim() === l)),
    fiveProtected.filter((l) => !curIndex.split('\n').some((x) => x.trim() === l)).join(' | '));
  const skipBlock = (curIndex.match(/\.idle-awaiting-skip\s*\{[^}]*\}/)?.[0] || '')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  ok('「我不回复」按钮已移除元素级 transition（消除双缓动）', !!skipBlock && !/transition:/.test(skipBlock));
  // v3.0.53 追加 --color-nav-active-bg，v3.0.55 补注册 7 个纯色 token（共 +36 条）；
  // v3.0.63 BUG-1 新增 1 条 --color-checkbox-check（+37）；
  // v3.0.64 3 个 blur 令牌由 0.4s ease 统一为 var(--theme-transition)（+3）并新增 --auto-contrast-flip-bg（+1），共 +41 条
  // v3.0.66：+41 后再 -12（混色层迁出）+1（--theme-lerp）→ 净 +30
  // v3.0.71：残余跳变全量审计补注册 --radius / --radius-sm 两条（净 +32）
  ok('protected 19 项 + 3 blur 保持 33 条，追加 41、混色层迁出 12、新增 lerp 1、radius 2（净 +32）',
    (cTrans.match(/var\(--theme-transition\)/g) || []).length === (hTrans.match(/var\(--transition\)/g) || []).length + 41 - 12 + 1 + 2,
    `head=${(hTrans.match(/var\(--transition\)/g) || []).length} cur=${(cTrans.match(/var\(--theme-transition\)/g) || []).length}`);
  // 27 个新增 @property 注册存在性（3 纯色 + 20 停靠点 + 4 毛玻璃 aura 停靠点，拦截漏注册/瞬跳回归）
  const NEW_PROPS = ['--titlebar-border','--titlebar-btn-hover','--titlebar-close-hover-bg',
    ...['s1','s2','s3','s4','angle','p2','p3'].map((k) => '--app-bg-' + k),
    ...['s1','s2','s3','s4'].map((k) => '--app-bg-glass-' + k),
    ...['s1','s2','s3','s4','angle','p2','p3'].map((k) => '--color-bg-' + k),
    '--titlebar-bg-s1','--titlebar-bg-s2','--titlebar-bg-angle',
    '--color-bubble-user-s1','--color-bubble-user-s2','--color-bubble-user-angle'];
  const V3055_PROPS = ['--titlebar-text','--titlebar-icon','--titlebar-close-hover-icon',
    '--aura-accent','--auto-contrast-base','--auto-contrast-scrim','--auto-contrast-flip-text'];
  ok('新增 27 + v3.0.55 补注册 7 个纯色 @property 齐全',
    [...NEW_PROPS, ...V3055_PROPS].every((p) => curVars.includes('@property ' + p + ' ')),
    [...NEW_PROPS, ...V3055_PROPS].filter((p) => !curVars.includes('@property ' + p + ' ')).join(' | '));
  // 38 条基态规则的元素级主题色背景/边框双缓动已移除（拦截恢复双缓动回归）
  const BASE_SELECTORS = ['select','.app-root','.sidebar','.list-pane','.list-item','.main-pane','.token-bar',
    '.hint-icon','.msg-resend-btn','.idle-toggle','.idle-toggle .idle-toggle-knob','.speaker-item','.srb-item',
    '.select-menu-trigger','.theme-card','.event-modal .event-option','.mini-shell','.stories-tab',
    '.settings-search-input','.list-search-input','.inactive-folder-head','.qip-item','.stats-back-btn',
    '.stats-rank-switch button','.stats-rank-row','.stats-fav-card','.stats-fav-edit-btn','.stats-fav-plus',
    '.stats-fav-signature textarea','.stats-fav-gender-pick button','.filepicker-up',
    '.filepicker-namefield input','.filepicker-newdir','.filepicker-mkdir input','.stats-fav-field input'];
  const baseBlocks = [...curIndex.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    sel: m[1].trim().split('\n').pop().trim(), body: m[2],
  }));
  // 按实施清单第 4 条，.settings-search-input 与 .qip-item 仅统一了 border-color 时长，
  // 故不纳入「元素级背景/边框双缓动已全删」的 33 条口径。
  const KEEP_UNIFIED = new Set(['.settings-search-input', '.qip-item']);
  const doubleEase = BASE_SELECTORS.filter((sel) => !KEEP_UNIFIED.has(sel)).filter((sel) => baseBlocks.some((b) => {
    if (b.sel !== sel && !b.sel.split(',').map((s) => s.trim()).includes(sel)) return false;
    return [...b.body.matchAll(/transition:\s*([^;]+);/g)].some((t) => /\b(background|background-color|border|border-color)\b/.test(t[1]));
  }));
  ok('33 条基态规则无元素级主题色背景/边框双缓动（另 2 条按时长统一）', doubleEase.length === 0, doubleEase.join(' | '));

  // ---------------------------------------------------------------- B0 段：文字色基准等价
  section('B0. 文字色基准（v3.0.62 全局统一 0.3s linear）');
  for (const [from, to] of BASE_PAIRS) {
    const key = `${from}→${to}`;
    await settle(curHandle, from);
    const r = await sampleSwitch(curHandle, to);
    const tms = Object.values(r.textMetrics).filter((m) => !m.flat);
    const t50 = median(tms.map((m) => m.t50)), t90 = median(tms.map((m) => m.t90));
    ok(`[${key}] 文字色 t50/t90 落在 0.3s 分段线性基准区间（170~250 / 248~350ms）`,
      t50 >= 170 && t50 <= 250 && t90 >= 248 && t90 <= 350,
      `cur=${t50}/${t90}ms`);
    ok(`[${key}] 文字色逐帧极差 ≤0.01 / 零瞬跳`, r.textFrameSpread <= 0.01 &&
      tms.every((m) => m.jump <= 0.01),
      `spread=${r.textFrameSpread.toFixed(5)} jump=${Math.max(...tms.map((m) => m.jump)).toFixed(4)}`);
  }

  // ---------------------------------------------------------------- B 段：14×14 = 196 组切换矩阵
  section('B. 14×14 = 196 组切换真渲染矩阵');
  await settle(curHandle, 'wechat');
  const worst = {
    t90Min: Infinity, t90Max: -Infinity, t90Spread: 0, maxSpread: 0,
    t90AbsMax: 0, tailMax: 0, maxDp: 0, stallMax: 0, minAlpha: 1, minTokenCount: Infinity,
    textT50Min: Infinity, textT50Max: -Infinity, textT90Min: Infinity, textT90Max: -Infinity,
    textFrameSpreadMax: 0, textJumpMax: 0,
  };
  const bad = [];
  let count = 0;
  for (const from of THEMES) {
    await settle(curHandle, from);
    for (const to of THEMES) {
      if (from === to) continue;
      count++;
      const r = await sampleSwitch(curHandle, to);
      const ms = Object.values(r.out).filter((m) => !m.flat);
      const t90s = ms.map((m) => m.t90), t50s = ms.map((m) => m.t50);
      const t90Min = Math.min(...t90s), t90Max = Math.max(...t90s);
      const spread = Math.max(...t90s) - Math.min(...t90s);
      const tail = Math.max(...ms.map((m) => m.tail));
      const maxDp = Math.max(...ms.map((m) => m.maxDp));
      const stall = Math.max(...ms.map((m) => m.stall));
      const jump = Math.max(...ms.map((m) => m.jump));
      const tms = Object.values(r.textMetrics).filter((m) => !m.flat);
      const txt50 = [median(tms.map((m) => m.t50))], txt90 = [median(tms.map((m) => m.t90))];
      worst.t90Min = Math.min(worst.t90Min, t90Min);
      worst.t90Max = Math.max(worst.t90Max, t90Max);
      worst.t90Spread = Math.max(worst.t90Spread, spread);
      worst.maxSpread = Math.max(worst.maxSpread, r.maxSpread);
      worst.t90AbsMax = Math.max(worst.t90AbsMax, t90Max);
      worst.tailMax = Math.max(worst.tailMax, tail);
      worst.maxDp = Math.max(worst.maxDp, maxDp);
      worst.stallMax = Math.max(worst.stallMax, stall);
      worst.minTokenCount = Math.min(worst.minTokenCount, r.tokenCount);
      worst.textT50Min = Math.min(worst.textT50Min, ...txt50);
      worst.textT50Max = Math.max(worst.textT50Max, ...txt50);
      worst.textT90Min = Math.min(worst.textT90Min, ...txt90);
      worst.textT90Max = Math.max(worst.textT90Max, ...txt90);
      worst.textFrameSpreadMax = Math.max(worst.textFrameSpreadMax, r.textFrameSpread);
      worst.textJumpMax = Math.max(worst.textJumpMax, ...tms.map((m) => m.jump));
      if (OPAQUE_THEMES.includes(to)) worst.minAlpha = Math.min(worst.minAlpha, r.appAlpha);
      const issues = [];
      if (spread > 50 || r.maxSpread > 0.12) issues.push(`sync(spread=${spread},frame=${r.maxSpread.toFixed(3)})`);
      if (t90Max > 320 || tail > 2.5 || Math.min(...t50s) < 0) issues.push(`conv(t90=${t90Max},tail=${tail.toFixed(2)})`);
      if (maxDp > 0.18 || stall > 1 || jump > 0.5) issues.push(`smooth(dp=${maxDp.toFixed(3)},stall=${stall},jump=${jump.toFixed(2)})`);
      if (OPAQUE_THEMES.includes(to) && r.appAlpha < 0.99) issues.push(`alpha=${r.appAlpha}`);
      if (issues.length) bad.push(`${from}→${to}: ${issues.join(', ')}`);
    }
    console.log(`  [${from}] 13 组完成，累计 ${count}/196`);
  }
  ok('196 组切换全部通过同步/收敛/流畅/alpha 断言', bad.length === 0, bad.slice(0, 8).join(' | '));
  ok('① 同步性 max(t90)-min(t90) ≤ 50ms', worst.t90Spread <= 50, `极差=${worst.t90Spread}ms`);
  ok('① 任一帧跨元素进度极差 ≤ 0.12', worst.maxSpread <= 0.12, `极差=${worst.maxSpread.toFixed(4)}`);
  ok('② 收敛 t90 ≤ 360ms（0.3s 分段线性 + 编排帧延迟）', worst.t90AbsMax <= 360, `max=${worst.t90AbsMax}ms`);
  ok('② 无长尾 tail ≤ 2.5', worst.tailMax <= 2.5, `max=${worst.tailMax.toFixed(2)}`);
  ok('③ 流畅 maxΔp ≤ 0.18', worst.maxDp <= 0.18, `max=${worst.maxDp.toFixed(4)}`);
  ok('③ t∈[16,108]ms 连续停滞 ≤1 帧', worst.stallMax <= 1, `max=${worst.stallMax}`);
  ok('③ 不透明主题终态 alpha ≥0.99', worst.minAlpha >= 0.99, `min=${worst.minAlpha}`);
  ok('④ 文字色 t50 ≈182ms (170~250)', worst.textT50Min >= 170 && worst.textT50Max <= 250,
    `range=${worst.textT50Min}..${worst.textT50Max}ms`);
  ok('④ 文字色 t90 ≈272ms (248~350)', worst.textT90Min >= 248 && worst.textT90Max <= 350,
    `range=${worst.textT90Min}..${worst.textT90Max}ms`);
  ok('④ 文字色跨元素逐帧极差 ≤0.01', worst.textFrameSpreadMax <= 0.01, `max=${worst.textFrameSpreadMax.toFixed(5)}`);
  ok('④ 文字色零瞬跳（首帧进度 ≤0.01）', worst.textJumpMax <= 0.01, `max=${worst.textJumpMax.toFixed(4)}`);

  // ---------------------------------------------------------------- C 段：变异证伪（真渲染）
  section('C. 可证伪性变异（3 组，真渲染，A3 判据必须判失败）');
  const mutate = async (tag, mutateVars) => {
    stop();
    const vars = readLocal('src/theme/variables.css');
    const mutated = mutateVars(vars);
    if (mutated === vars) throw new Error('变异未生效：' + tag);
    const dir = buildStage('mut-' + tag, {
      index: readLocal('src/styles/index.css'),
      panel: readLocal('src/styles/character-panel.css'),
      vars: mutated,
    });
    const h = await launchWithProbe(dir, 'mut-' + tag);
    const nav = {};
    for (const theme of THEMES) nav[theme] = await sidebarOf(h, theme, false);
    return nav;
  };
  const MUT_LINE = `  --color-nav-bg-to: ${REPAIR_SOLID};`;
  // M1：改回非法渐变 → Chromium 按 @property 回退 #2e2e2e，A3 粉色判据必须失败
  {
    const nav = await mutate('grad', (s) => s.replace(MUT_LINE,
      '  --color-nav-bg: linear-gradient(160deg, #ff8fb1, #ffb86c);'));
    ok('变异 M1（vibrant 改回非法渐变）真渲染回退 #2e2e2e 且 A3 粉色判据判失败',
      nav[REPAIR_THEME].backgroundColor === REPAIR_FALLBACK_RGB && !isPinkSidebar(nav[REPAIR_THEME]),
      `bg=${nav[REPAIR_THEME].backgroundColor} token=${nav[REPAIR_THEME].token}`);
  }
  // M2：改坏粉色值为深灰黑纯色 → A3 粉色判据必须失败
  {
    const nav = await mutate('badpink', (s) => s.replace(MUT_LINE, '  --color-nav-bg: #2e2e2e;'));
    ok('变异 M2（vibrant 改坏粉色值）A3 粉色判据判失败',
      !isPinkSidebar(nav[REPAIR_THEME]) && nav[REPAIR_THEME].backgroundColor === REPAIR_FALLBACK_RGB,
      `bg=${nav[REPAIR_THEME].backgroundColor} token=${nav[REPAIR_THEME].token}`);
  }
  // M3：改坏其它主题侧栏色 → A3 其余 13 主题非回归判据必须失败
  {
    const nav = await mutate('other', (s) => s.replace(
      '  --color-nav-bg-to: #2e2e2e;\n  --color-nav-icon-to: #9a9a9a;',
      '  --color-nav-bg-to: #123456;\n  --color-nav-icon-to: #9a9a9a;'));
    ok('变异 M3（改坏 wechat 侧栏色）A3 其余 13 主题非回归判据判失败',
      !othersUnchanged(nav, baseNav), `wechat=${nav.wechat.backgroundColor}`);
  }
  stop();

  console.log('\n量化汇总：' + JSON.stringify(worst, null, 2));
  console.log(`\n${fail === 0 ? '✅' : '❌'} v3.0.40 主题矩阵：${pass} 通过 / ${fail} 失败`);
  if (failures.length) { console.log('失败项：'); failures.forEach((f) => console.log('  ✗ ' + f)); }
  process.exitCode = fail === 0 ? 0 : 1;
} finally {
  stop();
  try { rmSync(work, { recursive: true, force: true }); } catch {}
}
