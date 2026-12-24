#!/usr/bin/env node
/**
 * verify-scrollbtn-chat-switch.mjs — 「回到底部」按钮切会话闪现 —— 真浏览器逐帧验证。
 *
 * 直接抽取 src/components/ChatWindow.tsx 中真实的闸门状态、scroll 监听、
 * followOnContentChange 与三个 useLayoutEffect，搭配真实 CustomScrollArea 与
 * stickToBottom，按 App.tsx 的 <ChatWindow key={`${type}:${id}`}> 重挂载范式
 * 运行，用 MutationObserver 逐帧记录 .scroll-to-bottom.visible 是否曾出现。
 *
 * 复现用户精确序列：
 *   A 在底部 → 上滑让按钮弹出 → 跳 B → 跳回 A（默认在底部，按钮绝不该出现）
 * 并检查：用户上滑后按钮仍弹出、异步消息到达不闪、上翻读历史新消息不被拉回底部。
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { build } from 'esbuild';

const ROOT = process.cwd();
const S = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const EDGE = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].find((p) => fs.existsSync(p));
if (!EDGE) throw new Error('System Edge not found');

const CHAT = S('src/components/ChatWindow.tsx');
function slice(startMarker, endMarker, label) {
  const a = CHAT.indexOf(startMarker);
  const b = CHAT.indexOf(endMarker, a);
  if (a < 0 || b < 0) throw new Error(`Missing anchor for ${label}`);
  return CHAT.slice(a, b + endMarker.length);
}
const GATE_STATE = slice('const [showScrollBtn, setShowScrollBtn] = useState(false);',
  'const initialScrollPhaseRef = useRef(true);', 'gate state');
const SCROLL_LISTENER = slice('  const stickRef = useRef<StickToBottom | null>(null);',
  '  }, [messages, streamingMsgs]);', 'scroll listener + follow effect');
const FOLLOW_EFFECT = '';
const LAYOUT_EFFECTS = slice('  // 会话切换：绘制前瞬时把新会话定位到最底部',
  '  }, [collapsed, expandedIds]);', 'layout effects');

const ABS = ROOT.replace(/\\/g, '/');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ny-scrollbtn-switch-'));

const HARNESS = `
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import CustomScrollArea from '${ABS}/src/components/CustomScrollArea';
import { createStickToBottom, isNearBottom, type StickToBottom } from '${ABS}/src/utils/stickToBottom';

const msgs = (n, tag) => Array.from({ length: n }, (_, i) => ({ id: i + 1, text: tag + ' 消息 #' + (i + 1) }));
const A_MSGS = msgs(40, 'A');
const B_MSGS = msgs(40, 'B');

function ChatPane({ chatId, messages, onAppend, onBtnVisible }) {
  const chatType = 'single';
  const chatKey = chatType + ':' + chatId;
  const scrollRef = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const [streamingMsgs, setStreamingMsgs] = useState<Record<string, any>>({});

  __GATE_STATE__

  __SCROLL_LISTENER__

  __FOLLOW_EFFECT__

  __LAYOUT_EFFECTS__

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: 320, height: 300, position: 'relative' }}>
      <div style={{ flex: 1, minHeight: 0 }}>
        <CustomScrollArea className="messages" style={{ height: '100%' }} scrollRef={scrollRef}>
          {messages.map((m) => <div key={m.id} style={{ height: 60, boxSizing: 'border-box' }}>{m.text}</div>)}
        </CustomScrollArea>
      </div>
      <button
        className={'scroll-to-bottom' + (showScrollBtn && !scrollBtnGate ? ' visible' : '')}
        onClick={() => { stickRef.current?.resumeFollowing(); }}
      >回到底部</button>
    </div>
  );
}

function App() {
  const [chatId, setChatId] = useState(1);
  const [aMsgs, setAMsgs] = useState(A_MSGS);
  const [events, setEvents] = useState<string[]>([]);
  const log = (s: string) => { window.__events.push(s); };
  window.__events = events;
  window.__setChat = (id: number) => { log('switch:' + id); setChatId(id); };
  window.__appendA = () => { log('appendA'); setAMsgs((prev) => [...prev, { id: prev.length + 1, text: 'A 消息 #' + (prev.length + 1) }]); };
  // MutationObserver 在每次 DOM 提交后同步记录按钮可见态
  const observer = new MutationObserver(() => {
    const btn = document.querySelector('.scroll-to-bottom');
    if (btn) log('btn:' + (btn.classList.contains('visible') ? 'VISIBLE' : 'hidden'));
  });
  useEffect(() => {
    observer.observe(document.getElementById('root')!, { subtree: true, attributes: true, childList: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);
  return (
    <div>
      <div id="switcher">
        <button id="toA" onClick={() => window.__setChat(1)}>A</button>
        <button id="toB" onClick={() => window.__setChat(2)}>B</button>
        <button id="appendA" onClick={() => window.__appendA()}>appendA</button>
      </div>
      {/* 与 App.tsx 完全一致：key={type:id} 导致切会话卸载重挂载 */}
      <ChatPane key={'single:' + chatId} chatId={chatId} messages={chatId === 1 ? aMsgs : B_MSGS} />
    </div>
  );
}

window.__events = [];
window.__frames = (n = 4) => new Promise((resolve) => {
  const step = (k) => { if (k <= 0) resolve(); else requestAnimationFrame(() => step(k - 1)); };
  step(n);
});
window.__scrollTop = async (v) => {
  const c = document.querySelector('.custom-scroll-content');
  c.scrollTop = v;
  await window.__frames(3);
};
window.__run = async () => {
  await window.__frames(5);
  const snap = (label) => {
    const c = document.querySelector('.custom-scroll-content');
    const btn = document.querySelector('.scroll-to-bottom');
    return { label, scrollTop: c.scrollTop, sh: c.scrollHeight, ch: c.clientHeight,
      visible: btn.classList.contains('visible'), events: window.__events.slice() };
  };
  const R = {};
  R.mountA = snap('mountA');
  window.__events.length = 0;
  await window.__scrollTop(0);
  R.upA = snap('upA');
  window.__events.length = 0;
  document.getElementById('toB').click();
  await window.__frames(6);
  R.toB = snap('toB');
  window.__events.length = 0;
  document.getElementById('toA').click();
  await window.__frames(6);
  R.backA = snap('backA');
  // 回到 A 后再主动上滑，按钮必须正常弹出
  window.__events.length = 0;
  await window.__scrollTop(0);
  R.upAAgain = snap('upAAgain');
  // 上翻读历史时 appendA，不应被拉回底部
  window.__events.length = 0;
  document.getElementById('appendA').click();
  await window.__frames(6);
  R.appendWhileUp = snap('appendWhileUp');
  return R;
};
createRoot(document.getElementById('root')).render(<App />);
`;

const entry = HARNESS
  .replace('__GATE_STATE__', GATE_STATE)
  .replace('__SCROLL_LISTENER__', SCROLL_LISTENER)
  .replace('__FOLLOW_EFFECT__', FOLLOW_EFFECT)
  .replace('__LAYOUT_EFFECTS__', LAYOUT_EFFECTS);

const plugin = {
  name: 'stub-theme',
  setup(b) {
    b.onResolve({ filter: /^(\.\.\/)+theme\/ThemeContext$/ }, () => ({ path: 'stub-theme', namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
      contents: 'export const useTheme = () => ({ settings: null });', loader: 'js',
    }));
  },
};

const htmlPath = path.join(work, 'index.html');
const res = await build({
  stdin: { contents: entry, loader: 'tsx', resolveDir: ROOT },
  bundle: true, format: 'iife', platform: 'browser', target: 'es2020', write: false, logLevel: 'silent', plugins: [plugin],
});
fs.writeFileSync(htmlPath, `<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{margin:0;font:12px sans-serif}
  .scroll-to-bottom{position:fixed;right:20px;bottom:10px;visibility:hidden;pointer-events:none;padding:6px 12px}
  .scroll-to-bottom.visible{visibility:visible;pointer-events:auto}
</style></head><body><div id="root"></div><script>${res.outputFiles[0].text}<\/script></body></html>`, 'utf8');

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.listen(0, '127.0.0.1', () => { const p = srv.address().port; srv.close(() => resolve(p)); });
    srv.on('error', reject);
  });
}
async function evaluate(send, expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('Page exception: ' + JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result.value;
}

const port = await freePort();
const edge = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--remote-debugging-port=' + port, '--user-data-dir=' + path.join(work, 'profile'),
  'file:///' + htmlPath.replace(/\\/g, '/'),
], { stdio: 'ignore' });
let R;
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
  if (!page) throw new Error('CDP timeout');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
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
    const n = ++seq; pending.set(n, { resolve, reject }); ws.send(JSON.stringify({ id: n, method, params }));
  });
  await send('Runtime.enable');
  R = await evaluate(send, 'window.__run()');
  ws.close();
} finally {
  await new Promise((resolve) => {
    const tk = spawn('taskkill', ['/PID', String(edge.pid), '/T', '/F'], { stdio: 'ignore' });
    tk.on('exit', resolve); tk.on('error', () => { edge.kill('SIGKILL'); resolve(); });
  });
}

const checks = [
  ['T1 初次挂载 A 在底部：按钮不出现', !R.mountA.visible && !R.mountA.events.includes('btn:VISIBLE')],
  ['T2 A 上滑：按钮正常弹出', R.upA.visible && R.upA.events.includes('btn:VISIBLE')],
  ['T3 跳 B：按钮全程不出现', !R.toB.visible && !R.toB.events.includes('btn:VISIBLE')],
  ['T4 跳回 A（默认在底部）：按钮全程不出现（含首帧）', !R.backA.visible && !R.backA.events.includes('btn:VISIBLE')],
  ['T5 回到 A 后再上滑：按钮正常弹出', R.upAAgain.visible && R.upAAgain.events.includes('btn:VISIBLE')],
  ['T6 上翻读历史时新消息到达：不被拉回底部', R.appendWhileUp.scrollTop < 50 && R.appendWhileUp.visible],
];
let pass = true;
for (const [label, ok] of checks) {
  console.log((ok ? '  PASS  ' : '  FAIL  ') + label);
  if (!ok) pass = false;
}
for (const k of ['mountA', 'upA', 'toB', 'backA', 'upAAgain', 'appendWhileUp']) {
  console.log('  DATA ' + k + ': ' + JSON.stringify({ scrollTop: R[k].scrollTop, sh: R[k].sh, ch: R[k].ch, visible: R[k].visible, events: R[k].events }));
}
console.log('\nSCROLLBTN_SWITCH_VERIFY=' + (pass ? 'PASS' : 'FAIL'));
if (!pass) process.exitCode = 1;
