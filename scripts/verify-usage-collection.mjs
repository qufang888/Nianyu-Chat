#!/usr/bin/env node
/**
 * verify-usage-collection.mjs
 * ---------------------------------------------------------------------------
 * v3.0.38 T02 采集层行为级验证闸门（esbuild 真转译 + globalThis.fetch 桩 + 临时账本目录）。
 *
 * 覆盖 8 类核心场景 + 扩展：
 *   1. OpenAI 非流式真实 usage（分项/子集/raw_usage 白名单/ctx 透传）
 *   2. OpenAI 流式末块累计（只取末值、stream_options.include_usage 保留）
 *   3. 工具多轮 3 轮独立 request_id（绝不 += 合并）
 *   4. Anthropic 缓存分项（权威 total 优先 + 派生 total）
 *   5. Gemini usageMetadata（非流式 + 流式累计）
 *   6. 无 usage 有文本 → estimated + cjk4-v1
 *   7. 无 usage 无文本 / 401 / noApiKey → missing（total undefined，绝不填 0）
 *   8. 中断路径 → stream_interrupted:true（有真实 usage 与估算两支路）
 *   9. testConnection / aiCompleteRole / detectCapabilities / 媒体调用 + 四视图对账
 *
 * 运行：node scripts/verify-usage-collection.mjs
 */
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const esbuild = require('esbuild');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

let pass = 0;
let fail = 0;
const ok = (cond, msg) => {
  if (cond) { pass++; console.log('  PASS  ' + msg); }
  else { fail++; console.log('  FAIL  ' + msg); }
};
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg} (得到 ${JSON.stringify(a)}，期望 ${JSON.stringify(b)})`);
const section = (t) => console.log('\n=== ' + t + ' ===');

const tempDir = mkdtempSync(join(tmpdir(), 'nianyu-usage-t02-'));
process.env.NIANYU_DATA_DIR = tempDir; // 在任何 load() 之前设置，绝不污染真实数据目录

/** esbuild 真转译 CJS + new Function 执行（按需注入本地模块 stub）。 */
function loadTs(relPath, stubs = {}) {
  // esbuild 的 CJS 输出保留原生 import()；测试侧把 ai.ts 的三个动态 import 适配为
  // 可注入 stub 的 require，纯测试桩，不改生产代码。
  const source = relPath === 'electron/ai.ts'
    ? read(relPath).replace(
      /await import\((['"])\.\/(mcpManager|pluginRuntime|pluginBridge)\1\)/g,
      (_, q, name) => `await Promise.resolve().then(() => require(${q}./${name}${q}))`
    )
    : read(relPath);
  const js = esbuild.transformSync(source, {
    loader: 'ts', format: 'cjs', target: 'es2020', sourcefile: relPath,
  }).code;
  const mod = { exports: {} };
  const req = (id) => (Object.prototype.hasOwnProperty.call(stubs, id) ? stubs[id] : require(id));
  // eslint-disable-next-line no-new-func
  new Function('exports', 'require', 'module', '__filename', '__dirname', js)(
    mod.exports, req, mod, relPath, root
  );
  return mod.exports;
}

const paramCompat = loadTs('electron/paramCompat.ts');
const usageStats = loadTs('electron/usageStats.ts');
const usageNormalizer = loadTs('electron/usageNormalizer.ts', { './paramCompat': paramCompat });
const usageLedger = loadTs('electron/usageLedger.ts', { './usageStats': usageStats });
const mcpStub = {
  collectMcpTools: async () => [{ type: 'function', function: { name: 'probe_tool', parameters: {} } }],
  callMcpToolByFullName: async () => 'tool-ok',
};
const ai = loadTs('electron/ai.ts', {
  '../src/types': { parseCustomHeaders: () => ({}) },
  './paramCompat': paramCompat,
  './usageNormalizer': usageNormalizer,
  './usageLedger': usageLedger,
  './mcpManager': mcpStub,
  './pluginRuntime': { collectPluginToolSpecs: () => [] },
  './pluginBridge': { callPluginToolByFullName: async () => '' },
});

const ledger = usageLedger.getUsageLedger();
const messages = [{ role: 'user', content: '你好' }];
const baseCfg = {
  id: 'cfg-openai-1', name: 'Test GPT', provider: 'openai',
  baseUrl: 'https://api.test.local/v1', apiKey: 'sk-test', model: 'gpt-test', enabled: true,
};
const ctx = { category: 'chat', conversation_id: 'conv-t02', role_id: 'role-t02' };

let captured = [];
let fetchHandler = async () => { throw new Error('未设置 fetch 桩'); };
globalThis.fetch = async (url, init) => {
  captured.push({ url: String(url), init });
  return fetchHandler(String(url), init);
};

function jsonResponse(status, obj) {
  const text = JSON.stringify(obj);
  return {
    ok: status >= 200 && status < 300, status,
    headers: new Map([['content-type', 'application/json']]),
    json: async () => obj,
    text: async () => text,
  };
}

function sseResponse(frames) {
  const raw = frames.map((f) => `data: ${typeof f === 'string' ? f : JSON.stringify(f)}`).join('\n') + '\n';
  const bytes = new TextEncoder().encode(raw);
  let pos = 0;
  return {
    ok: true, status: 200,
    headers: new Map([['content-type', 'text/event-stream']]),
    body: {
      getReader: () => ({
        read: async () => {
          if (pos >= bytes.length) return { done: true };
          const value = bytes.slice(pos, pos + 24);
          pos += 24;
          return { done: false, value };
        },
      }),
    },
    text: async () => '',
  };
}

function abortSseResponse(signal, frames, abortAfterFrame, onDelivered) {
  let idx = 0;
  return {
    ok: true, status: 200,
    headers: new Map([['content-type', 'text/event-stream']]),
    body: {
      getReader: () => ({
        read: async () => {
          await Promise.resolve();
          if (signal.aborted) throw new Error('Aborted');
          if (idx >= frames.length) return { done: true };
          const frame = frames[idx++];
          const payload = typeof frame === 'string' ? frame : JSON.stringify(frame);
          const raw = `data: ${payload}\n`;
          if (idx >= abortAfterFrame) onDelivered();
          return { done: false, value: new TextEncoder().encode(raw) };
        },
      }),
    },
    text: async () => '',
  };
}

// ============================================================================
section('1. OpenAI 非流式真实 usage');
// ============================================================================
captured = [];
fetchHandler = async () => jsonResponse(200, {
  choices: [{ message: { content: '你好世界' } }],
  usage: {
    prompt_tokens: 100, completion_tokens: 50, total_tokens: 150,
    prompt_tokens_details: { cached_tokens: 20 },
    completion_tokens_details: { reasoning_tokens: 10 },
    prompt: 'SECRET PROMPT MUST NOT LEAK',
  },
});
const r1 = await ai.queryAI(baseCfg, messages, 256, undefined, ctx);
const rec1 = ledger.getRecords({ request_id: r1.requestIds[0] })[0];
eq(r1.content, '你好世界', 'OpenAI 非流式正文保持原样');
eq([r1.promptTokens, r1.completionTokens], [100, 50], '兼容字段 promptTokens/completionTokens 取真实分项');
eq([r1.requestIds.length, r1.usageEvents.length, r1.usage_available], [1, 1, true], '单次 HTTP 请求一条 UsageEvent');
eq([rec1.source, rec1.total_tokens, rec1.input_tokens, rec1.output_tokens], ['api', 150, 100, 50], '账本权威 total 与分项逐值一致');
eq([rec1.cached_input_tokens, rec1.reasoning_tokens], [20, 10], '子集字段落账但不重复并入 total');
eq([rec1.category, rec1.conversation_id, rec1.role_id], ['chat', 'conv-t02', 'role-t02'], 'UsageContext 透传进账本');
eq([rec1.is_final, rec1.stream_interrupted, rec1.usage_available], [true, false, true], '记账状态标记正确');
ok(rec1.raw_usage.cached_input_tokens === 20 && !Object.keys(rec1.raw_usage).includes('prompt'),
  'raw_usage 仅数值白名单，无 prompt 正文泄漏');
ok(rec1.usage_id === usageLedger.deriveUsageId(rec1.request_id), 'usage_id 由 request_id 确定性派生');

// ============================================================================
section('2. OpenAI 流式末块累计');
// ============================================================================
captured = [];
fetchHandler = async () => sseResponse([
  { choices: [{ delta: { content: '你好' } }] },
  { choices: [], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } },
  { choices: [{ delta: { content: '世界' } }] },
  { choices: [], usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 } },
  '[DONE]',
]);
const s1 = await ai.streamAI(baseCfg, messages, 256, () => {}, new AbortController(), ctx);
const recS1 = ledger.getRecords({ request_id: s1.requestIds[0] })[0];
eq(s1.content, '你好世界', '流式正文增量拼接正确');
eq([s1.requestIds.length, s1.usageEvents.length, s1.usage_available], [1, 1, true], '流式只记一条最终账目');
eq(recS1.total_tokens, 30, '累计式只取末块 30，不逐块相加成 45');
eq([recS1.is_final, recS1.source, recS1.raw_usage._cumulative], [true, 'api', 1], '流式 is_final + _cumulative 标记');
ok(String(captured[0].init.body).includes('"include_usage":true'), 'stream_options.include_usage 保留');

// ============================================================================
section('3. 工具多轮 3 轮独立 request_id');
// ============================================================================
captured = [];
let round = 0;
fetchHandler = async () => {
  round++;
  if (round <= 2) {
    return jsonResponse(200, {
      choices: [{ message: { content: '', tool_calls: [{ id: `call_${round}`, type: 'function', function: { name: 'probe_tool', arguments: '{}' } }] } }],
      usage: { prompt_tokens: 100 * round, completion_tokens: 10, total_tokens: 100 * round + 10 },
    });
  }
  return jsonResponse(200, {
    choices: [{ message: { content: '最终回答' } }],
    usage: { prompt_tokens: 300, completion_tokens: 20, total_tokens: 320 },
  });
};
const toolCfg = { ...baseCfg, supportsTools: true };
const r3 = await ai.queryAI(toolCfg, messages, 256, undefined, { ...ctx, category: 'tool' });
const toolRecs = r3.requestIds.map((id) => ledger.getRecords({ request_id: id })[0]);
eq([r3.requestIds.length, r3.usageEvents.length, new Set(r3.requestIds).size], [3, 3, 3], '3 轮 HTTP 产生 3 个独立 request_id');
eq(toolRecs.map((r) => r.total_tokens), [110, 210, 320], '每轮独立总量，绝不 += 合并成一个假请求');
eq(toolRecs.map((r) => r.category), ['tool', 'tool', 'tool'], '工具多轮沿用 ctx.category');
ok(toolRecs.every((r) => r.usage_id === usageLedger.deriveUsageId(r.request_id)), '每轮 usage_id 各自确定性派生');

// ============================================================================
section('4. Anthropic 缓存分项');
// ============================================================================
captured = [];
const anthCfg = { ...baseCfg, provider: 'anthropic', name: 'Claude Test', model: 'claude-test' };
fetchHandler = async () => jsonResponse(200, {
  content: [{ type: 'text', text: 'anthropic reply' }],
  usage: { input_tokens: 500, output_tokens: 200, cache_read_input_tokens: 100, cache_creation_input_tokens: 50 },
});
const r4 = await ai.queryAI(anthCfg, messages, 256, undefined, ctx);
const rec4 = ledger.getRecords({ request_id: r4.requestIds[0] })[0];
eq([rec4.source, rec4.total_tokens], ['api', 850], 'Anthropic 无权威 total 时派生 500+200+100+50=850');
eq([rec4.cached_input_tokens, rec4.cache_creation_tokens], [100, 50], 'cache_read/cache_creation 并列落账');
eq(rec4.raw_usage._derivedTotal, 1, '派生 total 标记 _derivedTotal=1');
fetchHandler = async () => jsonResponse(200, {
  content: [{ type: 'text', text: 'ok' }],
  usage: { input_tokens: 10, output_tokens: 5, total_tokens: 999, cache_read_input_tokens: 100 },
});
const r4b = await ai.queryAI(anthCfg, messages, 256, undefined, ctx);
const rec4b = ledger.getRecords({ request_id: r4b.requestIds[0] })[0];
eq(rec4b.total_tokens, 999, 'Anthropic 有权威 total 时不覆盖为派生值');
ok(rec4b.raw_usage._derivedTotal === undefined, '权威 total 不标 _derivedTotal');

// ============================================================================
section('5. Gemini usageMetadata（非流式 + 流式）');
// ============================================================================
captured = [];
const gemCfg = { ...baseCfg, provider: 'gemini', name: 'Gemini Test', model: 'gemini-test' };
fetchHandler = async () => jsonResponse(200, {
  candidates: [{ content: { parts: [{ text: 'gemini ok' }] }, finishReason: 'STOP' }],
  usageMetadata: { totalTokenCount: 400, promptTokenCount: 300, candidatesTokenCount: 100, cachedContentTokenCount: 40, thoughtsTokenCount: 20 },
});
const r5 = await ai.queryAI(gemCfg, messages, 256, undefined, ctx);
const rec5 = ledger.getRecords({ request_id: r5.requestIds[0] })[0];
eq([rec5.source, rec5.total_tokens, rec5.input_tokens, rec5.output_tokens], ['api', 400, 300, 100], 'Gemini 权威 total 与分项');
eq([rec5.cached_input_tokens, rec5.reasoning_tokens], [40, 20], 'Gemini cached/thoughts 映射');
fetchHandler = async () => sseResponse([
  { candidates: [{ content: { parts: [{ text: 'a' }] } }], usageMetadata: { totalTokenCount: 100, promptTokenCount: 60, candidatesTokenCount: 40 } },
  { candidates: [{ content: { parts: [{ text: 'b' }] } }], usageMetadata: { totalTokenCount: 250, promptTokenCount: 60, candidatesTokenCount: 190 } },
]);
const s5 = await ai.streamAI(gemCfg, messages, 256, () => {}, new AbortController(), ctx);
const recS5 = ledger.getRecords({ request_id: s5.requestIds[0] })[0];
eq(recS5.total_tokens, 250, 'Gemini 流式累计取末块 250');
eq(recS5.raw_usage._cumulative, 1, 'Gemini 流式 _cumulative=1');

// ============================================================================
section('6. 无 usage 有文本 → estimated');
// ============================================================================
captured = [];
fetchHandler = async () => jsonResponse(200, { choices: [{ message: { content: '你好世界' } }] });
const r6 = await ai.queryAI(baseCfg, messages, 256, undefined, ctx);
const rec6 = ledger.getRecords({ request_id: r6.requestIds[0] })[0];
eq([rec6.source, rec6.estimation_method, rec6.usage_available], ['estimated', 'cjk4-v1', false], '非流式缺 usage 有文本 → estimated + cjk4-v1');
ok(rec6.total_tokens > 0, 'estimated 产出正 token 估算值');
fetchHandler = async () => sseResponse([{ choices: [{ delta: { content: '你好' } }] }, '[DONE]']);
const s6 = await ai.streamAI(baseCfg, messages, 256, () => {}, new AbortController(), ctx);
const recS6 = ledger.getRecords({ request_id: s6.requestIds[0] })[0];
eq([recS6.source, recS6.estimation_method], ['estimated', 'cjk4-v1'], '流式缺 usage 有文本 → estimated');

// ============================================================================
section('7. 无 usage 无文本 / 401 / noApiKey → missing');
// ============================================================================
captured = [];
fetchHandler = async () => jsonResponse(200, { choices: [{ message: { content: '' } }] });
const r7 = await ai.queryAI(baseCfg, messages, 256, undefined, ctx);
const rec7 = ledger.getRecords({ request_id: r7.requestIds[0] })[0];
eq([rec7.source, rec7.usage_available], ['missing', false], '空响应无 usage 无文本 → missing');
ok(rec7.total_tokens === undefined, 'missing 的 total_tokens 为 undefined（绝不填 0）');
fetchHandler = async () => jsonResponse(401, { error: { message: 'bad key' } });
const r7b = await ai.queryAI(baseCfg, messages, 256, undefined, ctx);
const rec7b = ledger.getRecords({ request_id: r7b.requestIds[0] })[0];
eq([r7b.error.code, rec7b.source], ['auth', 'missing'], '401 错误路径仍落一条 missing 记录');
ok(rec7b.total_tokens === undefined, '401 错误路径 total_tokens 留空');
const r7c = await ai.queryAI({ ...baseCfg, apiKey: '' }, messages, 256, undefined, ctx);
const rec7c = ledger.getRecords({ request_id: r7c.requestIds[0] })[0];
eq([r7c.error.code, rec7c.source], ['noApiKey', 'missing'], 'noApiKey 路径落一条 missing 记录');
ok(rec7c.total_tokens === undefined, 'noApiKey 路径 total_tokens 留空');
fetchHandler = async () => jsonResponse(200, { choices: [{ message: { content: '' } }], usage: { total_tokens: 88 } });
const r7d = await ai.queryAI(baseCfg, messages, 256, undefined, ctx);
eq(ledger.getRecords({ request_id: r7d.requestIds[0] })[0].source, 'gateway_total', '网关仅总量 → gateway_total 独立标识');

// ============================================================================
section('8. 中断路径 stream_interrupted');
// ============================================================================
captured = [];
const controller = new AbortController();
fetchHandler = async (_url, init) => abortSseResponse(
  init.signal,
  [{ choices: [{ delta: { content: '你好' } }] }, '[DONE]'],
  1,
  () => controller.abort()
);
let abortedError = null;
await ai.streamAI(baseCfg, messages, 256, () => {}, controller, ctx).catch((e) => { abortedError = e; });
const abortedRecs = ledger.getRecords().filter((r) => r.stream_interrupted);
const rec8 = abortedRecs[abortedRecs.length - 1];
ok(abortedError !== null, '中断时 streamAI 抛给上层（既有异常语义不变）');
eq([rec8.stream_interrupted, rec8.source], [true, 'estimated'], '中断无 usage 有文本 → estimated + stream_interrupted=true');
const controller2 = new AbortController();
fetchHandler = async (_url, init) => abortSseResponse(
  init.signal,
  [
    { choices: [{ delta: { content: 'hi' } }] },
    { choices: [], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } },
  ],
  2,
  () => controller2.abort()
);
await ai.streamAI(baseCfg, messages, 256, () => {}, controller2, ctx).catch(() => {});
const abortedRecs2 = ledger.getRecords().filter((r) => r.stream_interrupted);
const rec8b = abortedRecs2[abortedRecs2.length - 1];
eq([rec8b.stream_interrupted, rec8b.source, rec8b.total_tokens], [true, 'api', 15],
  '中断前已收到真实 usage → 用真实值 + stream_interrupted=true');

// ============================================================================
section('9. 上层包装 / 媒体调用 / 四视图对账');
// ============================================================================
captured = [];
fetchHandler = async () => jsonResponse(200, {
  choices: [{ message: { content: 'ok' } }],
  usage: { prompt_tokens: 5, completion_tokens: 2, total_tokens: 7 },
});
const conn = await ai.testConnection(baseCfg, { category: 'tool' });
eq(conn.ok, true, 'testConnection 连通性不变');
eq(ledger.getRecords({ category: 'tool' }).slice(-1)[0].total_tokens, 7, 'testConnection 透传 category=tool 并记账');
const roleText = await ai.aiCompleteRole(baseCfg, { name: '小月' }, { category: 'title' });
eq(roleText, 'ok', 'aiCompleteRole 返回值不变');
eq(ledger.getRecords({ category: 'title' }).slice(-1)[0].total_tokens, 7, 'aiCompleteRole 透传 category=title 并记账');
const beforeProbe = ledger.getRecords().length;
fetchHandler = async (url, init) => {
  if (String(url).includes('/models')) return jsonResponse(200, { data: [] });
  if (JSON.parse(String(init.body)).stream) {
    return { ok: true, status: 200, headers: new Map([['content-type', 'text/event-stream']]),
      body: { getReader: () => ({ read: async () => ({ done: true }) }) }, text: async () => '' };
  }
  return jsonResponse(200, { choices: [{ message: { content: '{}' } }], usage: { total_tokens: 3 } });
};
const cap = await ai.detectCapabilities(baseCfg, { nsfw: false }, { category: 'tool' });
ok(cap.ok === true, 'detectCapabilities 连通性不变');
ok(ledger.getRecords().length > beforeProbe, 'detectCapabilities 的每个探测请求独立入账');
const beforeMedia = ledger.getRecords().length;
fetchHandler = async () => jsonResponse(200, { data: [{ url: 'https://img.test/1.png' }] });
await ai.generateImage({ baseUrl: 'https://img.test', apiKey: 'k' }, 'a cat', 'img-model', '1024x1024', undefined, { category: 'tool' });
eq(ledger.getRecords().length, beforeMedia + 1, '生图调用按设计 1.4 记一条调用');
const mediaRec = ledger.getRecords().slice(-1)[0];
eq([mediaRec.source, mediaRec.category, mediaRec.model_id], ['missing', 'tool', 'img-model'], '媒体调用 source=missing / category=tool');
ok(mediaRec.total_tokens === undefined, '媒体调用 total_tokens 留空，不污染 token 总量');
const summary = ledger.getSummary();
const recon = ledger.reconcile();
ok(recon.ok, '全场景混合账本四视图对账 ok=true');
eq(recon.deltas, { 'byRole+unattributed': 0, byModel: 0, 'byMessage+internal': 0, bySource: 0 }, '四条恒等式偏差全为 0');
ok(summary.global.calls === ledger.getRecords().length, 'global.calls == 记录数');
ok(ledger.getRecords().every((r) => !Object.values(r.raw_usage || {}).some((v) => typeof v !== 'number')),
  '所有落盘 raw_usage 仅含数值');

console.log(`\n===== T02 验证结果：${pass} PASS / ${fail} FAIL =====`);
rmSync(tempDir, { recursive: true, force: true });
if (fail > 0) process.exit(1);
