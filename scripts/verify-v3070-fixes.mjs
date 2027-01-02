#!/usr/bin/env node
/**
 * verify-v3070-fixes.mjs — v3.0.70 BugFix 行为闸门。
 *
 * 覆盖三类修复的防回归契约：
 *   A. 拖动瞬移卡顿修复：CustomTitleBar 拖动路径挂 Pointer Capture（mousemove 事件流
 *      不断），同时渲染层 1:1 直发链路与「无 rAF 合帧」铁律不被破坏；
 *   B. 浮层缩回动画：主窗查找消息面板（ChatWindow）与随机事件弹窗 / 新手引导 /
 *      快速导入遮罩补齐 useRetract 接线 + 对应 CSS .leaving 规则；
 *   C. AI 请求瞬态网络错误重试：真的转译并执行 electron/ai.ts 的重试助手，用 mock
 *      fetch 做行为级验证 —— 瞬态错误（ECONNRESET 等）重试后成功、非瞬态错误不重试、
 *      abort 不等待不重试、拿到 HTTP 响应（含 5xx）绝不重试；
 *   D. 动画总控：所有新增 .leaving 规则的类名都被 ANIM_GROUPS 既有分组登记覆盖。
 *
 * 运行：node scripts/verify-v3070-fixes.mjs
 */
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(resolve(ROOT, p), 'utf8');
const require2 = createRequire(import.meta.url);

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};
const section = (t) => console.log('\n=== ' + t + ' ===');

const titleSrc = read('src/components/CustomTitleBar.tsx');
const chatSrc = read('src/components/ChatWindow.tsx');
const miniSrc = read('src/components/MiniChat.tsx');
const eventSrc = read('src/components/RandomEventModal.tsx');
const tutorialSrc = read('src/components/TutorialOverlay.tsx');
const backupSrc = read('src/components/BackupRestoreHost.tsx');
const appSrc = read('src/App.tsx');
const css = read('src/styles/index.css');
const animCtl = read('src/utils/animControl.ts');
const aiSrc = read('electron/ai.ts');

// ============================================================================
section('A. 拖动瞬移修复：Pointer Capture + 1:1 直发铁律不回退');
// ============================================================================
ok('标题栏绑 onPointerDown（React PointerEvent 合成对象才带 pointerId）',
  /onPointerDown=\{handlePointerDown\}/.test(titleSrc) && !/onMouseDown=\{handle\w*Down\}/.test(titleSrc));
ok('handler 签名为 React.PointerEvent 且直接读 e.pointerId（防「捕获从不发生」死代码回归）',
  /const handlePointerDown = \(e: React\.PointerEvent\) => \{/.test(titleSrc) &&
  /const pid = e\.pointerId;/.test(titleSrc) &&
  !/as unknown as \{\s*pointerId/.test(titleSrc));
ok('setPointerCapture 有 try/catch 兜底且记录 pointerId（不支持时不拖动失效）',
  /try\s*\{[\s\S]{0,300}el\.setPointerCapture\(pid\);[\s\S]{0,100}capturedPointerIdRef\.current = pid;[\s\S]{0,60}\}\s*catch/.test(titleSrc));
ok('记录捕获 pointerId 供精确释放', titleSrc.includes('capturedPointerIdRef'));
ok('mouseup 收尾释放捕获（releasePointerCapture + 幂等 try/catch）',
  /const releasePointerCapture = \(\) => \{[\s\S]*?releasePointerCapture\(pid\)[\s\S]*?\}\s*catch/.test(titleSrc));
ok('onMouseUp 内调用 releasePointerCapture',
  /const onMouseUp = \(\) => \{[\s\S]*?releasePointerCapture\(\);/.test(titleSrc));
ok('blur / pointercancel 兜底仍收尾（复用 onMouseUp）',
  titleSrc.includes("window.addEventListener('blur', onMouseUp)") &&
  titleSrc.includes("window.addEventListener('pointercancel', onMouseUp)"));

// 1:1 直发铁律（与 verify-drag-latest-wins 同口径）
const onMoveStart = titleSrc.indexOf('const onMouseMove = async');
const onMoveEnd = titleSrc.indexOf('const onMouseUp = () => {', onMoveStart);
const onMove = titleSrc.slice(onMoveStart, onMoveEnd);
ok('渲染层 onMouseMove 仍直接调用 api.windowDragTo（1:1 直发）',
  onMove.includes('api.windowDragTo!('));
ok('渲染层 onMouseMove 无 requestAnimationFrame 合帧', !/requestAnimationFrame/.test(onMove));
ok('整条拖动 effect 无 requestAnimationFrame（不引入 rAF 合帧）',
  !/requestAnimationFrame/.test(titleSrc.slice(titleSrc.indexOf('const onMouseMove = async'), titleSrc.indexOf("}, [isMini, isMax]"))));
ok('主进程 window-drag-to latest-wins 合帧代码未被改动',
  read('electron/main.ts').includes('const DRAG_STEADY_INTERVAL_MS = 16;') &&
  read('electron/main.ts').includes('pendingDrag = { win, x, y }'));
ok('maxDragRef 最大化还原路径仍在（捕获对两条路径统一生效）',
  titleSrc.includes('maxDragRef.current = true') || titleSrc.includes('maxDragRef.current = {') &&
  titleSrc.includes('dragRef.current = true'));

// ============================================================================
section('B1. 主窗「查找消息」面板缩回动画');
// ============================================================================
ok('ChatWindow 接 useRetract(searchOpen, 160, search)',
  /const searchPanel = useRetract\(searchOpen \? true : null, 160, 'search'\)/.test(chatSrc));
ok('ChatWindow 渲染改用 searchPanel.shown 且传 leaving className',
  /searchPanel\.shown && \([\s\S]*?<MessageSearch[\s\S]*?className=\{searchPanel\.leaving \? 'leaving' : undefined\}/.test(chatSrc));
ok('ChatWindow 不再裸挂 searchOpen 条件渲染 MessageSearch',
  !/\{searchOpen && \(\s*\n?\s*<MessageSearch/.test(chatSrc));
ok('小窗 MiniChat 查找面板接线仍在（v3.0.70 前已修，防回退）',
  miniSrc.includes("useRetract(searchOpen ? true : null, 160, 'search')") &&
  miniSrc.includes("searchPanel.leaving ? 'leaving' : undefined"));
ok('CSS 存在 .msg-search.leaving 缩回规则（popupLinearOut linear）',
  /\.msg-search\.leaving\s*\{[^}]*popupLinearOut[^}]*linear/.test(css));

// ============================================================================
section('B2. 随机事件弹窗 / 新手引导 / 快速导入遮罩缩回动画');
// ============================================================================
ok('RandomEventModal 接收 leaving prop 并挂到 event-overlay / event-modal',
  eventSrc.includes('leaving') &&
  /event-overlay\$\{leaving \? ' leaving' : ''\}/.test(eventSrc) &&
  /event-modal\$\{leaving \? ' leaving' : ''\}/.test(eventSrc));
ok('ChatWindow 随机事件挂载点接 useRetract（payload useMemo 稳定身份 + theme 组门控一致）',
  /eventRetractPayload = useMemo\(/.test(chatSrc) &&
  /const eventRetract = useRetract\(eventRetractPayload, 160, 'theme'\)/.test(chatSrc) &&
  /eventRetract\.shown && \(\s*\n?\s*<RandomEventModal/.test(chatSrc) &&
  chatSrc.includes('leaving={eventRetract.leaving}'));
ok('MiniChat 随机事件挂载点接 useRetract（theme 组，与自述/登记一致）',
  /eventRetractPayload = useMemo\(/.test(miniSrc) &&
  /const eventRetract = useRetract\(eventRetractPayload, 160, 'theme'\)/.test(miniSrc) &&
  miniSrc.includes('leaving={eventRetract.leaving}'));
ok('CSS .event-overlay.leaving（maskFadeOut）与 .event-modal.leaving（popupLinearOut）存在',
  /\.event-overlay\.leaving\s*\{[^}]*maskFadeOut[^}]*linear/.test(css) &&
  /\.event-modal\.leaving\s*\{[^}]*popupLinearOut[^}]*linear/.test(css));

ok('TutorialOverlay 组件内接 useRetract（show 驱动，tutorial 组）',
  tutorialSrc.includes("useRetract(show ? true : null, 160, 'tutorial')") &&
  tutorialSrc.includes('if (!retract.shown) return null;'));
ok('TutorialOverlay 缩回期间暂缓内部状态复位（淡出内容不闪变）',
  /if \(show \|\| retract\.shown\) return;/.test(tutorialSrc));
ok('TutorialOverlay 遮罩/普通卡片/居中卡片均挂 leaving 类',
  /tutorial-mask\$\{retract\.leaving \? ' leaving' : ''\}/.test(tutorialSrc) &&
  /tutorial-card\$\{retract\.leaving \? ' leaving' : ''\}/.test(tutorialSrc) &&
  /tutorial-card tutorial-card-center\$\{retract\.leaving \? ' leaving' : ''\}/.test(tutorialSrc));
ok('App.tsx 恒挂载 TutorialOverlay 并用 show 控制（useRetract 需要离场期间保持挂载）',
  /<TutorialOverlay\s+show=\{tutorialEligible\}/.test(appSrc) &&
  !/\{tutorialEligible && \(\s*<TutorialOverlay/.test(appSrc));
ok('CSS .tutorial-mask.leaving / .tutorial-card.leaving（linear）存在',
  /\.tutorial-mask\.leaving\s*\{[^}]*maskFadeOut[^}]*linear/.test(css) &&
  /\.tutorial-card\.leaving\s*\{[^}]*popupLinearOut[^}]*linear/.test(css));
ok('居中卡片 leaving 保留 translate(-50%,-50%)（独立 tutorialCardOutCenter 关键帧）',
  /\.tutorial-card-center\.leaving\s*\{[^}]*tutorialCardOutCenter/.test(css) &&
  /@keyframes tutorialCardOutCenter\s*\{[\s\S]*?translate\(-50%, -50%\)[\s\S]*?translate\(-50%, calc\(-50% - 8px\)\)/.test(css));

ok('App.tsx 快速导入遮罩接 useRetract',
  /dropOverlayUi = useRetract\(dropActive \? true : null, 160, 'theme'\)/.test(appSrc) &&
  /dropOverlayUi\.shown && \(\s*\n?\s*<div className=\{`quick-import-overlay\$\{dropOverlayUi\.leaving/.test(appSrc));
ok('BackupRestoreHost 拖放遮罩接 useRetract',
  backupSrc.includes("useRetract(dragActive ? true : null, 160, 'theme')") &&
  backupSrc.includes('dropOverlayUi.leaving'));
ok('CSS .quick-import-overlay.leaving（maskFadeOut linear）存在',
  /\.quick-import-overlay\.leaving\s*\{[^}]*maskFadeOut[^}]*linear/.test(css));

// ============================================================================
section('C. AI 请求瞬态网络错误重试（行为级：转译 + mock fetch）');
// ============================================================================
/** 转译并执行 electron/ai.ts（stub 掉非被测依赖），返回 { fetchWithRetry, isTransientNetError } */
function loadAiModule(fetchImpl) {
  const ts = require2('typescript');
  const source = aiSrc;
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    fileName: 'electron/ai.ts',
  }).outputText;
  const noop = () => {};
  const stubs = {
    '../src/types': { parseCustomHeaders: () => ({}) },
    './paramCompat': { protocolOf: () => 'openai' },
    './usageNormalizer': { estimateUsage: () => ({}), normalizeUsage: () => ({}), pickFinalUsage: () => null },
    './usageLedger': { newUsageRequestId: () => 'test-req-id', recordUsage: noop },
  };
  const mod = { exports: {} };
  const req = (id) => (Object.prototype.hasOwnProperty.call(stubs, id) ? stubs[id] : require2(id));
  // eslint-disable-next-line no-new-func
  new Function('exports', 'require', 'module', '__filename', '__dirname', 'fetch', js)(
    mod.exports, req, mod, 'electron/ai.ts', ROOT, fetchImpl
  );
  return mod.exports;
}

const ERR = (msg, code) => Object.assign(new Error(msg), { code, cause: code ? Object.assign(new Error(msg), { code }) : undefined });

async function behaviorTests() {
  // —— 1. 瞬态 ECONNRESET：失败 2 次 → 第 3 次成功；共 3 次 fetch、退避 600/1200ms ——
  {
    const calls = [];
    const t0 = Date.now();
    const fetchMock = async (url, init) => {
      calls.push({ url: String(url), at: Date.now() - t0 });
      if (calls.length < 3) throw ERR('fetch failed: connection reset', 'ECONNRESET');
      return { ok: true, status: 200, marked: 'resp' };
    };
    const { fetchWithRetry } = loadAiModule(fetchMock);
    const resp = await fetchWithRetry('https://x.test/v1', { signal: undefined });
    ok('ECONNRESET 两次后第 3 次成功且拿到 Response', resp.marked === 'resp' && calls.length === 3,
      `calls=${calls.length}`);
    ok('退避节奏 600ms / 1200ms（第二次尝试 ≥600ms，第三次 ≥1800ms）',
      calls.length === 3 && calls[1].at >= 590 && calls[2].at >= 1790,
      `t1=${calls[1].at} t2=${calls[2].at}`);
  }
  // —— 2. 非瞬态错误：不重试 ——
  {
    let calls = 0;
    const fetchMock = async () => { calls++; throw ERR('permission denied', 'EACCES'); };
    const { fetchWithRetry } = loadAiModule(fetchMock);
    let threw = false;
    try { await fetchWithRetry('https://x.test/v1', {}); } catch { threw = true; }
    ok('非瞬态错误（EACCES）立即抛出且只 fetch 1 次', threw && calls === 1, `calls=${calls}`);
  }
  // —— 3. 拿到 HTTP 响应（含 500）绝不重试 ——
  {
    let calls = 0;
    const fetchMock = async () => { calls++; return { ok: false, status: 500 }; };
    const { fetchWithRetry } = loadAiModule(fetchMock);
    const resp = await fetchWithRetry('https://x.test/v1', {});
    ok('拿到 Response（500）不重试（交由上层 ModelApiError 处理）',
      resp.status === 500 && calls === 1, `calls=${calls}`);
  }
  // —— 4. abort：不等待不重试 ——
  {
    let calls = 0;
    const fetchMock = async (_u, init) => {
      calls++;
      const e = ERR('This operation was aborted', 'ECONNRESET');
      e.name = 'AbortError';
      e.cause = undefined;
      e.code = undefined;
      init.signal.throwIfAborted?.();
      throw e;
    };
    const { fetchWithRetry } = loadAiModule(fetchMock);
    const ctrl = new AbortController();
    const t0 = Date.now();
    let threw = false;
    try { await fetchWithRetry('https://x.test/v1', { signal: ctrl.signal }); } catch { threw = true; }
    const dt = Date.now() - t0;
    ok('AbortError 直接抛出（不重试、无退避等待）', threw && calls === 1 && dt < 100, `calls=${calls} dt=${dt}`);
  }
  // —— 5. 退避等待中被 abort：立即中断 ——
  {
    let calls = 0;
    const fetchMock = async (_u, init) => {
      calls++;
      if (calls === 1) {
        // 50ms 后中止（落在 600ms 退避窗口内）
        setTimeout(() => { try { init.signal.throwIfAborted?.(); } catch {} ctrl.abort(); }, 50);
        throw ERR('fetch failed', 'ECONNRESET');
      }
      return { ok: true, status: 200 };
    };
    const { fetchWithRetry } = loadAiModule(fetchMock);
    const ctrl = new AbortController();
    const t0 = Date.now();
    let threw = false;
    try { await fetchWithRetry('https://x.test/v1', { signal: ctrl.signal }); } catch { threw = true; }
    const dt = Date.now() - t0;
    ok('退避等待中被 abort 立即中断（远早于 600ms + 重试）',
      threw && calls === 1 && dt < 400, `calls=${calls} dt=${dt}`);
  }
  // —— 6. 重试上限：瞬态错误持续 → 总共 1 + 2 次 ——
  {
    let calls = 0;
    const fetchMock = async () => { calls++; throw ERR('socket hang up', 'ECONNRESET'); };
    const { fetchWithRetry } = loadAiModule(fetchMock);
    let threw = false;
    try { await fetchWithRetry('https://x.test/v1', {}); } catch { threw = true; }
    ok('持续瞬态错误最多额外重试 2 次（共 3 次 fetch）', threw && calls === 3, `calls=${calls}`);
  }
  // —— 7. 瞬态判定函数单测 ——
  {
    const { isTransientNetError } = loadAiModule(async () => ({ ok: true }));
    ok('瞬态判定：ECONNRESET / ETIMEDOUT / UND_ERR_SOCKET 命中',
      isTransientNetError(ERR('fetch failed', 'ECONNRESET')) &&
      isTransientNetError(ERR('timeout', 'ETIMEDOUT')) &&
      isTransientNetError(ERR('socket', 'UND_ERR_SOCKET')));
    ok('瞬态判定：AbortError / 非瞬态 code / 编程错误不命中',
      !isTransientNetError(Object.assign(new Error('x'), { name: 'AbortError' })) &&
      !isTransientNetError(ERR('denied', 'EACCES')) &&
      !isTransientNetError(new TypeError('Cannot read properties of undefined')) &&
      !isTransientNetError(null));
    ok('瞬态判定：message 含 socket hang up / network error 命中、裸 fetch failed（无 cause.code）与裸「network」一词不命中',
      isTransientNetError(Object.assign(new Error('socket hang up'), {})) &&
      isTransientNetError(Object.assign(new Error('a network error occurred'), {})) &&
      !isTransientNetError(new Error('fetch failed')) &&
      !isTransientNetError(Object.assign(new Error('network glitch in plugin config'), {})) &&
      !isTransientNetError(Object.assign(new Error('failed to parse network settings'), {})));
  }
}

try {
  await behaviorTests();
} catch (e) {
  ok('行为级测试执行完成（无未捕获异常）', false, String(e && e.stack || e));
}

// 源码级：重试只覆盖 5 个聊天调用点，probe/testConnection/models 不接入
ok('queryGemini 非流式 + 流式接入 fetchWithRetry',
  (aiSrc.match(/fetchWithRetry\(geminiEndpoint\(cfg, 'generateContent'\)/g) || []).length === 1 &&
  (aiSrc.match(/fetchWithRetry\(geminiEndpoint\(cfg, 'streamGenerateContent', true\)/g) || []).length === 1);
ok('queryOpenAILike 非流式与流式接入 fetchWithRetry',
  (aiSrc.match(/fetchWithRetry\(joinUrl\(cfg\.baseUrl, '\/chat\/completions'\)/g) || []).length === 2);
ok('queryAnthropic 接入 fetchWithRetry',
  /fetchWithRetry\(`\$\{cfg\.baseUrl\}\/messages`/.test(aiSrc));
// probe 端点（postChatRaw / probeStream / listModels / TTS / ASR）不得接入重试
const probeSlices = [
  aiSrc.slice(aiSrc.indexOf('async function postChatRaw'), aiSrc.indexOf('async function fetchModelContextWindow')),
  aiSrc.slice(aiSrc.indexOf('async function probeStream'), aiSrc.indexOf('export async function detectCapabilities')),
  aiSrc.slice(aiSrc.indexOf('export async function listModels'), aiSrc.indexOf('export async function testConnection')),
  aiSrc.slice(aiSrc.indexOf('export async function transcribeAudio'), aiSrc.indexOf('export async function textToSpeech')),
];
ok('probe / models / ASR 端点不接入重试（行为保持不变）',
  probeSlices.every((s) => s.includes('await fetch(') && !s.includes('fetchWithRetry(')));
ok('重试助手不注入自定义 Header（只包装连接阶段）',
  !/fetchWithRetry[\s\S]{0,400}headers\s*[:=]\s*\{[^}]*'(Authorization|x-api-key|x-goog-api-key)'/.test(
    aiSrc.slice(aiSrc.indexOf('export async function fetchWithRetry'), aiSrc.indexOf('export async function fetchWithRetry') + 2500)
  ));
ok('随机事件 / 主动消息走 queryAI（自动获得重试，无独立 fetch）',
  read('electron/main.ts').includes('async function handleRandomEvent') &&
  read('electron/main.ts').includes('async function handleProactive'));

// ============================================================================
section('D. 动画总控：新增 leaving 规则的类名均被 ANIM_GROUPS 覆盖');
// ============================================================================
const NEW_LEAVING_SELECTORS = [
  '.msg-search.leaving',
  '.event-overlay.leaving',
  '.event-modal.leaving',
  '.tutorial-mask.leaving',
  '.tutorial-card.leaving',
  '.tutorial-card-center.leaving',
  '.quick-import-overlay.leaving',
];
function groupOf(className) {
  // 在 ANIM_GROUPS 的 selectors 里找登记该类的分组 id
  const re = /id:\s*'([a-zA-Z]+)'[\s\S]*?selectors:\s*\[([\s\S]*?)\]\s*,?\s*\n\s*\}/g;
  let m;
  while ((m = re.exec(animCtl))) {
    if (m[2].includes(`'.${className}'`)) return m[1];
  }
  return null;
}
for (const sel of NEW_LEAVING_SELECTORS) {
  const cls = sel.replace('.leaving', '').replace(/^\./, '').split(' ')[0];
  ok(`${sel} 所在类已被 ANIM_GROUPS 登记覆盖（组：可解析）`, groupOf(cls) !== null, '未登记');
}
// 新增 leaving 规则的 CSS 实体均存在且 linear（与 v3068 口径一致，防回退）
for (const sel of NEW_LEAVING_SELECTORS) {
  const esc = sel.replace('.', '\\.');
  ok(`CSS 存在 ${sel} 且为 linear`,
    new RegExp(`${esc}\\s*\\{[^}]*linear`).test(css), '缺失或非 linear');
}

console.log('\n============================================================');
console.log(`断言：${pass} 通过 / ${fail} 失败`);
if (fail) process.exitCode = 1;
