#!/usr/bin/env node
/**
 * verify-probe-connection-3029.mjs — v3.0.29 连接检测 / 能力探针假成功闸门。
 *
 * 真跑方式：esbuild 把 electron/ai.ts 打成 ESM，起本地 mock HTTP 服务，
 * 直接调用 testConnection() / detectCapabilities() / capFromStatus()，不用正则猜实现。
 *
 * 断言：
 *   A. res.error（401/429/5xx/网络异常）绝不报成功，且 message 含 code/status/detail
 *   B. 空 content / 错误占位 / 道歉拒绝不报成功；大小写 ok/ok. 等短确认报成功
 *   C. capFromStatus：2xx 空 body → null；2xx 带 error → false；正常 2xx → true；非 2xx 语义不变
 *   D. detectCapabilities 端到端：视觉空 body 不判支持、JSON 带 error 不判支持
 *
 * 可证伪：NY_QA_PROBE_BREAK=1 → 内存副本恢复旧逻辑（忽略 res.error / 空 body 判支持），
 * 以上断言必须转红；仓库文件不被修改。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const ROOT = process.cwd();
const BREAK = process.env.NY_QA_PROBE_BREAK === '1';
let pass = 0;
let fail = 0;
const failures = [];
const section = (title) => console.log('\n=== ' + title + ' ===');
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; const line = `  FAIL  ${name}${extra ? ' — ' + extra : ''}`; failures.push(line); console.log(line); }
};

const aiPath = path.join(ROOT, 'electron/ai.ts');
let aiSrc = fs.readFileSync(aiPath, 'utf8');
if (BREAK) {
  console.log('⚠️  NY_QA_PROBE_BREAK=1：内存副本恢复旧逻辑（忽略 error / 空 body 判支持），断言应转红');
  const mutations = [
    ['if (res.error) return { ok: false, message: formatConnectionProbeError(res.error) };',
      'if (false && res.error) return { ok: false, message: formatConnectionProbeError(res.error) };'],
    ["if (!content.trim()) return { ok: false, message: '连接失败：模型返回空内容，无法确认连通性' };",
      "if (false && !content.trim()) return { ok: false, message: '连接失败：模型返回空内容，无法确认连通性' };"],
    ['if (!body) return null;', 'if (false && !body) return null;'],
    ["if (parsed && typeof parsed === 'object' && 'error' in parsed && parsed.error) return false;",
      'if (false && parsed && typeof parsed === "object" && "error" in parsed && parsed.error) return false;'],
  ];
  for (const [from, to] of mutations) {
    if (!aiSrc.includes(from)) { fail++; failures.push('  FAIL  变异注入失败：找不到 ' + from.slice(0, 40)); }
    aiSrc = aiSrc.replace(from, to);
  }
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ny-probe-3029-'));
const outfile = path.join(work, 'ai.mjs');
await build({
  entryPoints: [aiPath],
  outfile,
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'es2020',
  logLevel: 'silent',
  plugins: [{
    name: 'ny-probe-break',
    setup(b) {
      b.onLoad({ filter: /[/\\]ai\.ts$/ }, () => ({ contents: aiSrc, loader: 'ts' }));
    },
  }],
});
const AI = await import(pathToFileURL(outfile).href + '?v=' + Date.now());

// Mock 服务：mode 由用例切换；caps 模式按请求体分流以覆盖能力探针
let mode = 'ok';
const seen = [];
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    let parsed = {};
    try { parsed = JSON.parse(body || '{}'); } catch { /* ignore */ }
    seen.push({ url: req.url, body: parsed });
    if (req.url === '/models') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ data: [] }));
      return;
    }
    const chat = (status, payload) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(typeof payload === 'string' ? payload : JSON.stringify(payload));
    };
    const answer = (content) => ({ choices: [{ message: { role: 'assistant', content } }], usage: { prompt_tokens: 3, completion_tokens: 1 } });

    if (mode === 'caps') {
      const msg = parsed.messages?.[0]?.content;
      if (Array.isArray(msg) && msg.some((p) => p?.type === 'image_url')) { chat(200, ''); return; } // 2xx 空 body
      if (parsed.response_format) { chat(200, { error: { message: 'response_format not supported' } }); return; }
      if (parsed.tools) { chat(200, answer('ok')); return; }
      if (parsed.reasoning_effort || parsed.thinking || parsed.enable_thinking) { chat(200, answer('ok')); return; }
      if (parsed.stream === true) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end('{}');
        return;
      }
      chat(200, answer('ok'));
      return;
    }
    if (mode === 'error401') {
      chat(401, { error: { message: 'Invalid API key', type: 'invalid_request_error', code: 'invalid_api_key' } });
      return;
    }
    if (mode === 'error429') {
      chat(429, { error: { message: 'Rate limit reached', code: 'rate_limit_exceeded' } });
      return;
    }
    if (mode === 'error500') {
      chat(500, 'upstream boom: gateway overload');
      return;
    }
    if (mode === 'empty') { chat(200, answer('')); return; }
    if (mode === 'placeholder') { chat(200, answer('（请求失败：内部错误）')); return; }
    if (mode === 'refusal') { chat(200, answer("I'm sorry, I cannot help with that.")); return; }
    if (mode === 'okDot') { chat(200, answer('"OK."')); return; }
    chat(200, answer('ok'));
  });
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const baseUrl = `http://127.0.0.1:${server.address().port}`;
const cfg = { baseUrl, apiKey: 'test-key', model: 'probe-model', provider: 'openai-compatible', supportsTools: false };

try {
  section('A. 结构化错误绝不报成功');
  mode = 'error401';
  const r401 = await AI.testConnection(cfg);
  ok('401 报失败', r401.ok === false, JSON.stringify(r401));
  ok('401 message 含 code=auth / status=401 / detail', /code=auth/.test(r401.message) && /status=401/.test(r401.message) && /detail=/.test(r401.message), r401.message);
  mode = 'error429';
  const r429 = await AI.testConnection(cfg);
  ok('429 报失败且含 status=429', r429.ok === false && /status=429/.test(r429.message) && /rateLimit/.test(r429.message), r429.message);
  mode = 'error500';
  const r500 = await AI.testConnection(cfg);
  ok('500 报失败且含 status=500', r500.ok === false && /status=500/.test(r500.message) && /serverError/.test(r500.message), r500.message);
  const rNet = await AI.testConnection({ ...cfg, baseUrl: 'http://127.0.0.1:1' });
  ok('网络异常报失败且带 code=exception', rNet.ok === false && /code=exception/.test(rNet.message), rNet.message);

  section('B. 空正文 / 错误占位 / 短确认');
  mode = 'empty';
  const rEmpty = await AI.testConnection(cfg);
  ok('空 content 报失败', rEmpty.ok === false && /空内容/.test(rEmpty.message), rEmpty.message);
  mode = 'placeholder';
  const rPlace = await AI.testConnection(cfg);
  ok('（请求失败…）占位报失败', rPlace.ok === false, rPlace.message);
  mode = 'refusal';
  const rRefuse = await AI.testConnection(cfg);
  ok('道歉/拒绝占位报失败', rRefuse.ok === false, rRefuse.message);
  mode = 'ok';
  const rOk = await AI.testConnection(cfg);
  ok('ok 报成功', rOk.ok === true && /连接成功/.test(rOk.message), rOk.message);
  mode = 'okDot';
  const rOkDot = await AI.testConnection(cfg);
  ok('大小写 OK. 带引号报成功', rOkDot.ok === true, rOkDot.message);

  section('C. capFromStatus 三态');
  const cap = AI.capFromStatus;
  ok('2xx 空 body → null', cap(200, '') === null);
  ok('2xx 纯空格 → null', cap(204, '   ') === null);
  ok('2xx 带 error → false', cap(200, '{"error":{"message":"nope"}}') === false);
  ok('2xx 正常 JSON → true', cap(200, '{"choices":[{"message":{"content":"ok"}}]}') === true);
  ok('2xx 普通文本 → true', cap(200, 'plain text') === true);
  ok('400 → false（既有语义）', cap(400, '') === false);
  ok('415 → false（既有语义）', cap(415, '') === false);
  ok('422 → false（既有语义）', cap(422, '') === false);
  ok('401 → null（既有语义）', cap(401, '{"error":{}}') === null);
  ok('429 → null（既有语义）', cap(429, '') === null);
  ok('500 → null（既有语义）', cap(500, '') === null);
  ok('-1 网络异常 → null（既有语义）', cap(-1, 'fetch failed') === null);

  section('D. detectCapabilities 端到端');
  mode = 'caps';
  const caps = await AI.detectCapabilities(cfg, { images: true, tools: true, json: true, nsfw: false, stream: true, thinkLevel: true });
  ok('连通性成功', caps.ok === true, caps.message);
  ok('视觉探针 2xx 空 body → 未判定（null）', caps.supportsImages === null, String(caps.supportsImages));
  ok('JSON 探针 2xx 带 error → 不支持（false）', caps.supportsJson === false, String(caps.supportsJson));
  ok('工具探针 2xx 正常 → 支持（true）', caps.supportsTools === true, String(caps.supportsTools));
  ok('思考探针 2xx 正常 → 支持（true）', caps.supportsThinkLevel === true, String(caps.supportsThinkLevel));
  ok('未判定列表含 supportsImages / supportsJson 不含后者', Array.isArray(caps.undetected) && caps.undetected.includes('supportsImages') && !caps.undetected.includes('supportsJson'), JSON.stringify(caps.undetected));
} finally {
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(work, { recursive: true, force: true });
}

console.log('\n' + '='.repeat(70));
console.log(`${fail === 0 ? '✅' : '❌'}  ${pass} 通过 / ${fail} 失败${BREAK ? '（BREAK 模式，红项为预期）' : ''}`);
if (fail && !BREAK) { failures.forEach((f) => console.log('  ✗ ' + f)); }
process.exit(fail === 0 ? 0 : 1);
