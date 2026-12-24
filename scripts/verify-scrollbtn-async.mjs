#!/usr/bin/env node
/**
 * verify-scrollbtn-async.mjs — 模拟真实 App 的「消息异步加载」切会话，
 * 逐帧记录 .scroll-to-bottom.visible，验证是否存在一帧闪现。
 * 复用 verify-scrollbtn-chat-switch.mjs 的真实源码抽取与 CDP 启动范式。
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
const CHAT = S('src/components/ChatWindow.tsx');
function slice(a, b, label) {
  const i = CHAT.indexOf(a), j = CHAT.indexOf(b, i);
  if (i < 0 || j < 0) throw new Error('Missing anchor: ' + label);
  return CHAT.slice(i, j + b.length);
}
const GATE_STATE = slice('const [showScrollBtn, setShowScrollBtn] = useState(false);', 'const initialScrollPhaseRef = useRef(true);', 'gate');
const SCROLL_AND_FOLLOW = slice('  const stickRef = useRef<StickToBottom | null>(null);', '  }, [messages, streamingMsgs]);', 'scroll+follow');
const LAYOUT_EFFECTS = slice('  // 挂载 / 会话切换：绘制前瞬时把新会话定位到最底部', '  }, [collapsed, expandedIds]);', 'layout');
const ABS = ROOT.replace(/\\/g, '/');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ny-scrollbtn-async-'));

const HARNESS = `
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import CustomScrollArea from '${ABS}/src/components/CustomScrollArea';
import { createStickToBottom, isNearBottom, type StickToBottom } from '${ABS}/src/utils/stickToBottom';

const msgs = (n, tag) => Array.from({ length: n }, (_, i) => ({ id: i + 1, text: tag + ' 消息 #' + (i + 1) }));
const A_MSGS = msgs(40, 'A'), B_MSGS = msgs(40, 'B');

function ChatPane({ chatId, messages, onBtnVisible }) {
  const chatType = 'single';
  const scrollRef = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const [streamingMsgs, setStreamingMsgs] = useState<Record<string, any>>({});
  __GATE_STATE__
  __SCROLL_AND_FOLLOW__
  __LAYOUT_EFFECTS__
  useEffect(() => { onBtnVisible(showScrollBtn && !scrollBtnGate); }, [showScrollBtn, scrollBtnGate]);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: 320, height: 300, position: 'relative' }}>
      <div style={{ flex: 1, minHeight: 0 }}>
        <CustomScrollArea className="messages" style={{ height: '100%' }} scrollRef={scrollRef}>
          {messages.map((m) => <div key={m.id} style={{ height: 60, boxSizing: 'border-box' }}>{m.text}</div>)}
        </CustomScrollArea>
      </div>
      <button className={'scroll-to-bottom' + (showScrollBtn && !scrollBtnGate ? ' visible' : '')}>回到底部</button>
    </div>
  );
}

function App() {
  const [chatId, setChatId] = useState(1);
  const [loaded, setLoaded] = useState<Record<string, any[]>>({});
  const [phase, setPhase] = useState('init');
  const log = (s: string) => { window.__events.push(s); };
  const onBtnVisible = (v: boolean) => { log(v ? 'btn:VISIBLE' : 'btn:hidden'); };
  // 模拟真实 App 的异步 IPC 加载：切会话后延迟几帧才填充 messages
  useEffect(() => {
    if (phase === 'init' || phase.startsWith('switch:')) {
      const id = phase === 'init' ? 1 : Number(phase.split(':')[1]);
      const t = setTimeout(() => { log('msgsLoaded:' + id); setLoaded((p) => ({ ...p, [id]: id === 1 ? A_MSGS : B_MSGS })); }, 60);
      return () => clearTimeout(t);
    }
  }, [phase]);
  window.__setChat = (id: number) => { log('switch:' + id); setPhase('switch:' + id); setChatId(id); };
  window.__events = [];
  useEffect(() => { setPhase('init'); }, []);
  return (
    <div>
      <div id="switcher"><button id="toA" onClick={() => window.__setChat(1)}>A</button><button id="toB" onClick={() => window.__setChat(2)}>B</button></div>
      <ChatPane key={'single:' + chatId} chatId={chatId} messages={loaded[chatId] || []} onBtnVisible={onBtnVisible} />
    </div>
  );
}
window.__events = [];
window.__frames = (n = 4) => new Promise((r) => { const s = (k) => k <= 0 ? r() : requestAnimationFrame(() => s(k - 1)); s(n); });
window.__wait = (ms) => new Promise((r) => setTimeout(r, ms));
window.__scrollTop = async (v) => { document.querySelector('.custom-scroll-content').scrollTop = v; await window.__frames(3); };
window.__run = async () => {
  await window.__wait(150);
  const snap = (label) => ({ label, events: window.__events.slice(),
    btn: document.querySelector('.scroll-to-bottom').classList.contains('visible') });
  const R = {};
  R.mountA = snap('mountA');
  window.__events.length = 0;
  await window.__scrollTop(0);
  R.upA = snap('upA');
  window.__events.length = 0;
  document.getElementById('toB').click();
  await window.__wait(150);
  R.toB = snap('toB');
  window.__events.length = 0;
  document.getElementById('toA').click();
  await window.__wait(150);
  R.backA = snap('backA');
  return R;
};
createRoot(document.getElementById('root')).render(<App />);
`;
const entry = HARNESS.replace('__GATE_STATE__', GATE_STATE)
  .replace('__SCROLL_AND_FOLLOW__', SCROLL_AND_FOLLOW)
  .replace('__LAYOUT_EFFECTS__', LAYOUT_EFFECTS);
const res = await build({
  stdin: { contents: entry, loader: 'tsx', resolveDir: ROOT }, bundle: true, format: 'iife',
  platform: 'browser', target: 'es2020', write: false, logLevel: 'silent',
  plugins: [{ name: 'stub', setup(b) {
    b.onResolve({ filter: /^(\.\.\/)+theme\/ThemeContext$/ }, () => ({ path: 'stub', namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const useTheme = () => ({ settings: null });', loader: 'js' }));
  } }],
});
const htmlPath = path.join(work, 'index.html');
fs.writeFileSync(htmlPath, `<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{margin:0}.scroll-to-bottom{position:fixed;right:20px;bottom:10px;visibility:hidden}
  .scroll-to-bottom.visible{visibility:visible}
</style></head><body><div id="root"></div><script>${res.outputFiles[0].text}<\/script></body></html>`, 'utf8');

const port = await new Promise((r) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--remote-debugging-port=' + port, '--user-data-dir=' + path.join(work, 'profile'),
  'file:///' + htmlPath.replace(/\\/g, '/')], { stdio: 'ignore' });
let R;
try {
  let page = null;
  for (let i = 0; i < 100; i++) {
    try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); page = l.find((t) => t.type === 'page' && t.webSocketDebuggerUrl); if (page) break; } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
  let seq = 0; const pending = new Map();
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); const p = m.id && pending.get(m.id); if (!p) return; pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); });
  const send = (method, params = {}) => new Promise((resolve, reject) => { const n = ++seq; pending.set(n, { resolve, reject }); ws.send(JSON.stringify({ id: n, method, params })); });
  await send('Runtime.enable');
  const ev = await send('Runtime.evaluate', { expression: 'window.__run()', returnByValue: true, awaitPromise: true });
  if (ev.exceptionDetails) throw new Error(JSON.stringify(ev.exceptionDetails.exception?.description || ev.exceptionDetails.text));
  R = ev.result.value;
  ws.close();
} finally {
  await new Promise((r) => { const k = spawn('taskkill', ['/PID', String(edge.pid), '/T', '/F'], { stdio: 'ignore' }); k.on('exit', r); k.on('error', () => { edge.kill('SIGKILL'); r(); }); });
}
for (const k of ['mountA', 'upA', 'toB', 'backA']) console.log(k + ':', JSON.stringify(R[k]));
const bad = ['mountA', 'toB', 'backA'].filter((k) => R[k].events.includes('btn:VISIBLE'));
console.log('\nASYNC_SCROLLBTN_VERIFY=' + (bad.length === 0 ? 'PASS' : 'FAIL: ' + bad.join(',')));
if (bad.length) process.exitCode = 1;
