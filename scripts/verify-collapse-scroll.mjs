#!/usr/bin/env node
/**
 * 折叠消息后自定义滚动条 / 返回底部按钮 —— 真浏览器（Edge + CDP）渲染验证。
 *
 * 真转译执行 src/components/CustomScrollArea.tsx、src/utils/stickToBottom.ts，
 * 并把 src/components/ChatWindow.tsx 中真实的「折叠态重算 showScrollBtn」effect
 * 原样注入 React 测试宿主，在真实 ResizeObserver / 真实 scroll 事件下验证：
 *   1. 长内容：拇指存在可拖、非底部时返回底部按钮可见；
 *   2. 折叠后不足一屏：拇指消失、返回底部按钮立即隐藏；
 *   3. 单条展开 / 收起（expandedIds 变化）：同步正确；
 *   4. 展开恢复：按真实滚动位置恢复；
 *   5. 正常长内容拖拽仍可滚动；小窗/统计页共享组件零回归；
 *   6. 外层容器尺寸变化仍更新拇指（保留 ro.observe(c)）。
 *
 * 另做 4 组变异测试，确保脚本能证伪（移除内容观察 / 移除按钮重算 /
 * 破坏 sh<=ch 隐藏逻辑 / 移除外层容器观察）。
 *
 * 无新依赖：esbuild + Node 内置 WebSocket + 系统 Edge。
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { build } from 'esbuild';

const ROOT = process.cwd();
const S = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const EDGE_CANDIDATES = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
];
const EDGE = EDGE_CANDIDATES.find((p) => fs.existsSync(p));
if (!EDGE) throw new Error('System Edge (msedge.exe) not found');

const CHAT = S('src/components/ChatWindow.tsx');
const CSA = S('src/components/CustomScrollArea.tsx');
const EFFECT_START = '// v3.0.41：折叠/展开与消息增删会改变内容高度';
const EFFECT_END = '}, [collapsed, expandedIds]);';
const es = CHAT.indexOf(EFFECT_START);
const ee = CHAT.indexOf(EFFECT_END, es);
if (es < 0 || ee < 0) throw new Error('ChatWindow collapse effect not found — cannot verify real code');
const EFFECT_CODE = CHAT.slice(es, ee + EFFECT_END.length);

// 消息数骤减时的纯 UI 同步：与真实折叠 effect 同口径，不调用 onUserScroll
const EFFECT2_CODE = `useLayoutEffect(() => {
  const sync = () => {
    const el = scrollRef.current;
    if (!el) return;
    setShowScrollBtn(!scrollBtnGateRef.current && !isNearBottom(el));
  };
  sync();
  const raf = requestAnimationFrame(sync);
  return () => cancelAnimationFrame(raf);
}, [chatType, chatId, messages.length]);`;
if (/\bonUserScroll\s*\(/.test(EFFECT2_CODE)) throw new Error('Message-count effect must not call onUserScroll');

const ABS = ROOT.replace(/\\/g, '/');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ny-collapse-scroll-'));

const HARNESS = `
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import CustomScrollArea from '${ABS}/src/components/CustomScrollArea';
import { createStickToBottom, isNearBottom, type StickToBottom } from '${ABS}/src/utils/stickToBottom';

const ITEMS = Array.from({ length: 40 }, (_, i) => ({ id: i + 1, text: '消息 #' + (i + 1) + '：' + '内容'.repeat(8) }));
const chatType = 'single';
const chatId = 1;

function App() {
  const [collapsed, setCollapsed] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [mainHeight, setMainHeight] = useState(300);
  const [miniShort, setMiniShort] = useState(false);
  const scrollBtnGateRef = useRef(false);
  const [msgCount, setMsgCount] = useState(7);
  const messages = ITEMS.slice(0, msgCount);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const stickRef = useRef<StickToBottom | null>(null);
  if (!stickRef.current) stickRef.current = createStickToBottom(() => scrollRef.current);
  (window as any).__stick = () => stickRef.current;

  // 主窗初始 messages 变化时由 followOnContentChange 贴底；此处等价直接落底
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  // 与主窗一致的 scroll 监听
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      const nearBottom = isNearBottom(el);
      setShowScrollBtn(!nearBottom);
      stickRef.current?.onUserScroll();
    };
    el.addEventListener('scroll', onScroll);
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

__INJECTED_EFFECT__

__INJECTED_EFFECT2__

  const toggleCollapse = () => { setCollapsed((v) => !v); setExpandedIds(new Set()); };
  const toggleItem = () => setExpandedIds((prev) => {
    const next = new Set(prev);
    if (next.has(3)) next.delete(3); else next.add(3);
    return next;
  });
  const scrollToBottom = () => {
    setShowScrollBtn(false);
    stickRef.current?.resumeFollowing();
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', margin: 0 }}>
      <div id="toolbar" style={{ height: 36, flexShrink: 0, display: 'flex', gap: 8, alignItems: 'center' }}>
        <button id="toggle-collapse" onClick={toggleCollapse}>折叠/展开</button>
        <button id="toggle-item" onClick={toggleItem}>单条展开/收起</button>
        <button id="scroll-top" onClick={() => { if (scrollRef.current) scrollRef.current.scrollTop = 0; }}>滚到顶部</button>
        <button id="resize-main" onClick={() => setMainHeight((h) => h === 300 ? 900 : 300)}>调整容器高度</button>
        <button id="toggle-mini" onClick={() => setMiniShort((v) => !v)}>小窗内容伸缩</button>
        <button id="msg-more" onClick={() => setMsgCount(40)}>消息骤增</button>
        <button id="msg-few" onClick={() => setMsgCount(7)}>消息骤减</button>
        <button id="msg-append" onClick={() => setMsgCount((c) => Math.min(40, c + 1))}>追加一条</button>
      </div>
      <div style={{ display: 'flex', gap: 12, flex: 1, minHeight: 0 }}>
        <div id="main-host" style={{ width: 420, height: mainHeight, flexShrink: 0 }}>
          <CustomScrollArea className="messages" scrollRef={scrollRef} style={{ height: '100%' }}>
            {collapsed ? (
              <div className="msg-collapsed-list">
                {messages.filter((m) => !expandedIds.has(m.id)).map((m) => (
                  <div key={m.id} className="msg-collapsed-item" style={{ height: 28, boxSizing: 'border-box' }}>
                    {m.text}
                  </div>
                ))}
                {expandedIds.size > 0 && (
                  <div className="expanded-msg" style={{ height: 400, boxSizing: 'border-box', background: '#eef' }}>
                    单条展开的完整消息内容
                  </div>
                )}
              </div>
            ) : (
              <div className="msg-normal-list">
                {messages.map((m) => (
                  <div key={m.id} className="msg-row" style={{ height: 350, boxSizing: 'border-box' }}>
                    {m.text}
                  </div>
                ))}
              </div>
            )}
          </CustomScrollArea>
        </div>
        <div id="mini-host" style={{ width: 260, height: 180, flexShrink: 0 }}>
          <CustomScrollArea className="mini-messages" style={{ height: '100%' }}>
            {miniShort ? (
              <div style={{ height: 100 }}>小窗/统计页短内容</div>
            ) : (
              <div>
                {Array.from({ length: 20 }, (_, i) => (
                  <div key={i} style={{ height: 30, boxSizing: 'border-box' }}>共享组件条目 {i + 1}</div>
                ))}
              </div>
            )}
          </CustomScrollArea>
        </div>
      </div>
      <button id="scroll-to-bottom" className={'scroll-to-bottom' + (showScrollBtn ? ' visible' : '')} onClick={scrollToBottom}>
        ⬇ 返回底部
      </button>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
`;

function applyMutation(kind, src, filename) {
  if (!kind) return src;
  const mutate = (text, file) => {
    if (file !== 'CustomScrollArea.tsx') return text;
    const reps = {
      M1_no_content_observe: ['if (content) ro.observe(content);', '// MUTATION: content observer removed'],
      M3_broken_sh_le_ch: ['setShowBar(false);', 'setShowBar(true); // MUTATION'],
      M4_no_container_observe: ['ro.observe(c);', '// MUTATION: container observer removed'],
    };
    const rep = reps[kind];
    if (!rep) return text;
    if (!text.includes(rep[0])) throw new Error('Mutation target not found: ' + kind);
    return text.replace(rep[0], rep[1]);
  };
  return mutate(src, filename);
}

async function buildVariant(name, mutation) {
  const dir = path.join(work, name);
  fs.mkdirSync(dir, { recursive: true });
  const effect = mutation === 'M2_no_btn_sync' ? '/* MUTATION: collapse effect removed */' : EFFECT_CODE;
  const effect2 = mutation === 'M5_no_msgcount_sync' ? '/* MUTATION: message-count effect removed */' : EFFECT2_CODE;
  const entry = HARNESS.replace('__INJECTED_EFFECT__', effect).replace('__INJECTED_EFFECT2__', effect2);
  const plugin = {
    name: 'source-mutator',
    setup(b) {
      b.onResolve({ filter: /^(\.\.\/)+theme\/ThemeContext$/ }, () => ({ path: 'stub-theme', namespace: 'stub' }));
      b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
        contents: 'export const useTheme = () => ({ settings: null });',
        loader: 'js',
      }));
      b.onLoad({ filter: /CustomScrollArea\.tsx$/ }, (args) => ({
        contents: applyMutation(mutation, fs.readFileSync(args.path, 'utf8'), 'CustomScrollArea.tsx'),
        loader: 'tsx',
      }));
    },
  };
  const res = await build({
    stdin: { contents: entry, loader: 'tsx', resolveDir: ROOT },
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2020',
    write: false,
    logLevel: 'silent',
    plugins: [plugin],
  });
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;padding:0;font:12px sans-serif}
    .scroll-to-bottom{position:fixed;right:20px;bottom:10px;opacity:0;visibility:hidden;pointer-events:none;padding:6px 12px}
    .scroll-to-bottom.visible{opacity:1;visibility:visible;pointer-events:auto}
  </style></head><body><div id="root"></div><script>${res.outputFiles[0].text}<\/script></body></html>`;
  const htmlPath = path.join(dir, 'index.html');
  fs.writeFileSync(htmlPath, html, 'utf8');
  return htmlPath;
}

async function freePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.listen(0, '127.0.0.1', () => {
      const p = srv.address().port;
      srv.close(() => resolve(p));
    });
    srv.on('error', reject);
  });
}

async function runBrowser(htmlPath) {
  const port = await freePort();
  const profile = path.join(work, 'edge-' + path.basename(path.dirname(htmlPath)));
  const edge = spawn(EDGE, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--remote-debugging-port=' + port, '--user-data-dir=' + profile,
    'file:///' + htmlPath.replace(/\\/g, '/'),
  ], { stdio: 'ignore' });

  try {
    let page = null;
    for (let i = 0; i < 100; i++) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
        page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 150));
    }
    if (!page) throw new Error('CDP timeout for ' + htmlPath);
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((res, rej) => {
      ws.addEventListener('open', res, { once: true });
      ws.addEventListener('error', rej, { once: true });
    });
    let seq = 0;
    const pending = new Map();
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      const p = m.id && pending.get(m.id);
      if (!p) return;
      pending.delete(m.id);
      m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
    });
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const n = ++seq;
      pending.set(n, { resolve, reject });
      ws.send(JSON.stringify({ id: n, method, params }));
    });
    await send('Runtime.enable');
    await installHelpers(send);
    const result = await evaluate(send, 'window.__runScenario()');
    ws.close();
    return result;
  } finally {
    // Edge 会派生子进程持有调试端口，必须用 /T 清理整棵进程树
    await new Promise((resolve) => {
      const tk = spawn('taskkill', ['/PID', String(edge.pid), '/T', '/F'], { stdio: 'ignore' });
      tk.on('exit', resolve);
      tk.on('error', () => { edge.kill('SIGKILL'); resolve(); });
    });
  }
}

async function installHelpers(send) {
  await evaluate(send, `
    window.__frames = (n = 4) => new Promise((resolve) => {
      const step = (k) => { if (k <= 0) resolve(); else requestAnimationFrame(() => step(k - 1)); };
      step(n);
    });
    window.__host = (id) => document.getElementById(id);
    window.__findThumb = (host) => Array.from(host.querySelectorAll('div'))
      .find((el) => el.style.cursor === 'default' && el.style.pointerEvents === 'auto') || null;
    window.__snap = (id) => {
      const host = window.__host(id);
      const c = host.querySelector('.custom-scroll-content');
      const thumb = window.__findThumb(host);
      return {
        ch: c.clientHeight, sh: c.scrollHeight, scrollTop: c.scrollTop,
        showBar: !!thumb,
        thumbHeight: thumb ? parseFloat(thumb.style.height) : 0,
        thumbTop: thumb ? parseFloat(thumb.style.top) : -1,
        btnVisible: id === 'main-host' ? document.getElementById('scroll-to-bottom').classList.contains('visible') : null,
      };
    };
    window.__click = async (id) => { document.getElementById(id).click(); await window.__frames(4); };
    window.__setScrollTop = async (id, v) => {
      window.__host(id).querySelector('.custom-scroll-content').scrollTop = v;
      await window.__frames(4);
    };
    window.__drag = async (id, dy) => {
      const host = window.__host(id);
      const c = host.querySelector('.custom-scroll-content');
      const thumb = window.__findThumb(host);
      if (!thumb) return { dragged: false };
      const r = thumb.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      thumb.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 }));
      document.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: x, clientY: y + dy, button: 0 }));
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: x, clientY: y + dy, button: 0 }));
      await window.__frames(4);
      return { dragged: true, maxScroll: c.scrollHeight - c.clientHeight };
    };
    window.__runScenario = async () => {
      const R = {};
      await window.__frames(4);
      R.t1_normal = await window.__snap('main-host');
      await window.__setScrollTop('main-host', 0);
      R.t2_scrolledTop = await window.__snap('main-host');
      R.t2_drag = await window.__drag('main-host', 30);
      R.t3_afterDrag = await window.__snap('main-host');
      // 回到顶部再折叠：不触发 scroll 事件，纯靠内容 ResizeObserver + 折叠 effect
      await window.__setScrollTop('main-host', 0);
      R.t3_atTop = await window.__snap('main-host');
      await window.__click('toggle-collapse');
      R.t4_collapsed = await window.__snap('main-host');
      await window.__click('toggle-item');
      R.t5_singleExpand = await window.__snap('main-host');
      R.t5_drag = await window.__drag('main-host', 30);
      R.t6_afterSingleDrag = await window.__snap('main-host');
      await window.__click('toggle-item');
      R.t7_singleCollapse = await window.__snap('main-host');
      // I1：折叠态 sh>ch 滚到顶部（按钮可见）→ 消息骤减使 sh<=ch 且 scrollTop 已为 0
      await window.__click('msg-more');
      await window.__setScrollTop('main-host', 0);
      R.i1_before = await window.__snap('main-host');
      await window.__click('msg-few');
      R.i1_after = await window.__snap('main-host');
      await window.__click('toggle-collapse');
      R.t8_expanded = await window.__snap('main-host');
      await window.__click('scroll-to-bottom');
      R.t9_backToBottom = await window.__snap('main-host');
      R.t10_miniLong = await window.__snap('mini-host');
      R.t10_miniDrag = await window.__drag('mini-host', 30);
      R.t10_miniAfterDrag = await window.__snap('mini-host');
      await window.__click('toggle-mini');
      R.t10_miniShort = await window.__snap('mini-host');
      // 容器尺寸变化前归零 scrollTop，避免 scroll 事件顺带触发 updateThumb
      await window.__setScrollTop('main-host', 0);
      R.t11_beforeResize = await window.__snap('main-host');
      await window.__click('resize-main');
      R.t11_containerResize = await window.__snap('main-host');
      // T12：流式粘底跟随不受新 effect 影响
      await window.__click('resize-main');
      await window.__click('scroll-to-bottom');
      R.t12_followStart = await window.__snap('main-host');
      R.t12_followingBefore = window.__stick().isFollowing();
      await window.__click('msg-append');
      window.__stick().followOnContentChange();
      await window.__frames(30);
      R.t12_followAppend = await window.__snap('main-host');
      R.t12_followingAfter = window.__stick().isFollowing();
      await window.__setScrollTop('main-host', 0);
      R.t12_scrolledUp = await window.__snap('main-host');
      R.t12_followingUp = window.__stick().isFollowing();
      await window.__click('msg-append');
      window.__stick().followOnContentChange();
      await window.__frames(30);
      R.t12_upAppend = await window.__snap('main-host');
      R.t12_followingUpAfter = window.__stick().isFollowing();
      return R;
    };
  `);
}

async function evaluate(send, expression) {
  const r = await send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (r.exceptionDetails) {
    throw new Error('Page exception: ' + JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  }
  return r.result.value;
}

const CHECKS = {
  baseline: [
    ['T1 长内容显示拇指且非底部无按钮', (R) => R.t1_normal.showBar && R.t1_normal.thumbHeight > 0 && R.t1_normal.sh > R.t1_normal.ch && !R.t1_normal.btnVisible],
    ['T2 滚到顶部：返回底部按钮可见、拇指在顶', (R) => R.t2_scrolledTop.btnVisible && R.t2_scrolledTop.thumbTop < 5],
    ['T3 正常长内容拖拽拇指可滚动', (R) => R.t2_drag.dragged && R.t3_afterDrag.scrollTop > 0 && R.t3_afterDrag.scrollTop <= R.t3_afterDrag.sh - R.t3_afterDrag.ch + 1 && R.t3_afterDrag.thumbTop > 0],
    ['T4 折叠后拇指消失', (R) => !R.t4_collapsed.showBar && R.t4_collapsed.thumbHeight === 0 && R.t4_collapsed.sh <= R.t4_collapsed.ch],
    ['T4 折叠后返回底部按钮立即隐藏', (R) => !R.t4_collapsed.btnVisible],
    ['T5 折叠态单条展开：拇指与按钮按真实位置恢复', (R) => R.t5_singleExpand.showBar && R.t5_singleExpand.sh > R.t5_singleExpand.ch && R.t5_singleExpand.btnVisible && R.t5_singleExpand.thumbHeight > 0],
    ['T6 单条展开态拖拽可滚动', (R) => R.t5_drag.dragged && R.t6_afterSingleDrag.scrollTop > 0 && R.t6_afterSingleDrag.scrollTop <= R.t6_afterSingleDrag.sh - R.t6_afterSingleDrag.ch + 1],
    ['T7 单条收起：拇指消失、按钮隐藏', (R) => !R.t7_singleCollapse.showBar && !R.t7_singleCollapse.btnVisible && R.t7_singleCollapse.sh <= R.t7_singleCollapse.ch],
    ['T8 全部展开：拇指与按钮恢复', (R) => R.t8_expanded.showBar && R.t8_expanded.sh > R.t8_expanded.ch && R.t8_expanded.btnVisible],
    ['T9 返回底部：按钮隐藏、拇指贴底', (R) => !R.t9_backToBottom.btnVisible && R.t9_backToBottom.scrollTop >= R.t9_backToBottom.sh - R.t9_backToBottom.ch - 2 && R.t9_backToBottom.showBar],
    ['T10 共享组件（小窗/统计页）长内容拇指可拖', (R) => R.t10_miniLong.showBar && R.t10_miniDrag.dragged && R.t10_miniAfterDrag.scrollTop > 0 && R.t10_miniAfterDrag.scrollTop <= R.t10_miniDrag.maxScroll + 1],
    ['T10 共享组件短内容拇指消失', (R) => !R.t10_miniShort.showBar && R.t10_miniShort.sh <= R.t10_miniShort.ch],
    ['T11 外层容器尺寸变化仍重算拇指', (R) => R.t11_beforeResize.thumbHeight > 0 && R.t11_containerResize.ch > R.t11_beforeResize.ch + 100 && R.t11_containerResize.thumbHeight > R.t11_beforeResize.thumbHeight + 100],
    ['I1 折叠态 sh>ch 滚到顶后消息骤减：按钮立即隐藏、拇指消失', (R) => R.i1_before.sh > R.i1_before.ch && R.i1_before.btnVisible && R.i1_after.sh <= R.i1_after.ch && R.i1_after.scrollTop === 0 && !R.i1_after.btnVisible && !R.i1_after.showBar],
    ['T12 贴底追加继续跟随', (R) => R.t12_followingBefore && R.t12_followingAfter && R.t12_followAppend.scrollTop >= R.t12_followAppend.sh - R.t12_followAppend.ch - 5 && !R.t12_followAppend.btnVisible],
    ['T12 上翻后追加不被拉回', (R) => !R.t12_followingUp && !R.t12_followingUpAfter && R.t12_upAppend.scrollTop < 5 && R.t12_upAppend.btnVisible],
  ],
  M1_no_content_observe: ['T4 折叠后拇指消失'],
  M2_no_btn_sync: ['T4 折叠后返回底部按钮立即隐藏'],
  M3_broken_sh_le_ch: ['T4 折叠后拇指消失'],
  M4_no_container_observe: ['T11 外层容器尺寸变化仍重算拇指'],
  M5_no_msgcount_sync: ['I1 折叠态 sh>ch 滚到顶后消息骤减：按钮立即隐藏、拇指消失'],
};

const fmt = (s) => JSON.stringify(s);
console.log('Collapse scroll verification (real Edge + CDP, real CustomScrollArea + ChatWindow effect)');
console.log('Edge:', EDGE);

const variants = [
  ['baseline', null],
  ['M1_no_content_observe', 'M1_no_content_observe'],
  ['M2_no_btn_sync', 'M2_no_btn_sync'],
  ['M3_broken_sh_le_ch', 'M3_broken_sh_le_ch'],
  ['M4_no_container_observe', 'M4_no_container_observe'],
  ['M5_no_msgcount_sync', 'M5_no_msgcount_sync'],
];

let allPass = true;
const results = {};
for (const [name, mutation] of variants) {
  const html = await buildVariant(name, mutation);
  const R = await runBrowser(html);
  results[name] = R;
  console.log('\n=== ' + name + ' ===');
  for (const [label, fn] of CHECKS.baseline) {
    const ok = fn(R);
    console.log('  ' + (ok ? 'PASS  ' : 'FAIL  ') + label);
    if (name === 'baseline' && !ok) allPass = false;
    if (name !== 'baseline' && CHECKS[name].includes(label) && ok) {
      // 变异本应导致该项失败，却仍通过 → 脚本无法证伪该缺陷
      allPass = false;
      console.log('  !! MUTATION SURVIVED: ' + label);
    }
  }
  if (name === 'baseline') {
    console.log('  DATA ' + fmt({
      t1: R.t1_normal, t2: R.t2_scrolledTop, t3: R.t3_afterDrag,
      t4: R.t4_collapsed, t5: R.t5_singleExpand, t7: R.t7_singleCollapse,
      t8: R.t8_expanded, t9: R.t9_backToBottom, miniLong: R.t10_miniLong,
      miniLong: R.t10_miniLong, miniDrag: R.t10_miniDrag, miniAfterDrag: R.t10_miniAfterDrag,
      miniShort: R.t10_miniShort, beforeResize: R.t11_beforeResize, resize: R.t11_containerResize,
      i1Before: R.i1_before, i1After: R.i1_after,
      t12FollowAppend: R.t12_followAppend, t12UpAppend: R.t12_upAppend,
    }));
  }
}

if (allPass) {
  console.log('\nCOLLAPSE_SCROLL_VERIFY=PASS (baseline 16/16, mutations 5/5 killed)');
} else {
  console.error('\nCOLLAPSE_SCROLL_VERIFY=FAIL');
  process.exitCode = 1;
}
