#!/usr/bin/env node
/**
 * verify-v3053-fetch-diagnosis.mjs — v3.0.53 实证闸门：
 * 真转译执行 electron/ai.ts，在 fetch 抛 cause.code='ECONNREFUSED' 时，
 * 验证 queryAI / streamAI 的错误诊断含 cause 码与目标 Base URL，且绝不泄漏 apiKey / 自定义请求头。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Module from 'node:module';
import ts from 'typescript';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const aiPath = path.join(root, 'electron', 'ai.ts');
const source = fs.readFileSync(aiPath, 'utf8');
const js = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
}).outputText;

const STUBS = {
  '../src/types': { parseCustomHeaders: () => ({}) },
  './paramCompat': { protocolOf: () => 'openai-compatible' },
  './usageNormalizer': {
    estimateUsage: () => ({ promptTokens: 0, completionTokens: 0, method: 'estimated' }),
    normalizeUsage: () => ({ available: false, tokens: { input_tokens: 0, output_tokens: 0 } }),
    pickFinalUsage: () => null,
  },
  './usageLedger': { newUsageRequestId: () => 'req-v3053-test', recordUsage: () => {} },
};
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (Object.prototype.hasOwnProperty.call(STUBS, request)) return STUBS[request];
  return origLoad.call(this, request, parent, isMain);
};
const mod = new Module(aiPath);
mod.filename = aiPath;
mod.paths = Module._nodeModulePaths(path.dirname(aiPath));
mod._compile(js, aiPath);
Module._load = origLoad;
const { queryAI, streamAI } = mod.exports;

let pass = 0;
let fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass += 1; console.log('PASS', name); }
  else { fail += 1; console.error('FAIL', name, extra); }
};

const API_KEY = 'sk-SECRET-APIKEY-DO-NOT-LEAK-3053';
const HEADER_SECRET = 'CUSTOM-HEADER-SECRET-3053';
const BASE_URL = 'http://127.0.0.1:1337';
const localCfg = {
  id: 'cfg-local-3053',
  name: '本地 llama.cpp',
  provider: 'local',
  baseUrl: BASE_URL,
  apiKey: API_KEY,
  model: 'local-model',
  customHeaders: `X-Secret: ${HEADER_SECRET}`,
  supportsTools: false,
};
const messages = [{ role: 'user', content: '你好' }];

function makeFetchFailure(code, message) {
  const cause = new Error(message);
  cause.code = code;
  const err = new TypeError('fetch failed');
  err.cause = cause;
  return err;
}

const origFetch = globalThis.fetch;
globalThis.fetch = async () => { throw makeFetchFailure('ECONNREFUSED', 'connect ECONNREFUSED 127.0.0.1:1337'); };

try {
  const res = await queryAI(localCfg, messages);
  const err = res.error;
  ok('queryAI 返回 exception 错误对象', res.content === '' && err?.code === 'exception');
  ok('message 含 fetch failed', err?.message?.includes('fetch failed'), err?.message);
  ok('message 含 ECONNREFUSED', err?.message?.includes('ECONNREFUSED'), err?.message);
  ok('message 含目标 Base URL http://127.0.0.1:1337', err?.message?.includes(BASE_URL), err?.message);
  ok('message 含 /chat/completions 端点', err?.message?.includes(`${BASE_URL}/chat/completions`), err?.message);
  ok('message 含本地服务未启动提示', err?.message?.includes('本地模型服务未启动'), err?.message);
  ok('message 不含 apiKey', !err?.message?.includes(API_KEY));
  ok('message 不含自定义请求头密钥', !err?.message?.includes(HEADER_SECRET));
  ok('detail 保留原 stack 首行', err?.detail?.startsWith('TypeError: fetch failed'), err?.detail);
  ok('detail 末尾追加 cause 摘要', err?.detail?.includes('cause: ECONNREFUSED') && err?.detail?.includes(BASE_URL), err?.detail);
  ok('detail 不含 apiKey', !err?.detail?.includes(API_KEY));

  // streamAI 与 queryAI 诊断一致（错误经 catch 装饰后向上抛出）
  let streamErr = null;
  try {
    await streamAI(localCfg, messages, 128, () => {}, new AbortController());
  } catch (e) {
    streamErr = e;
  }
  ok('streamAI 抛出含 ECONNREFUSED 的错误', streamErr?.message?.includes('ECONNREFUSED'), streamErr?.message);
  ok('streamAI 抛出含目标 Base URL', streamErr?.message?.includes(BASE_URL), streamErr?.message);
  ok('streamAI 不含 apiKey / 自定义请求头密钥',
    !streamErr?.message?.includes(API_KEY) && !streamErr?.stack?.includes(HEADER_SECRET));

  // 远端模型 cause.code=ENOTFOUND：保留 cause + 目标地址，但不出现本地服务提示
  globalThis.fetch = async () => { throw makeFetchFailure('ENOTFOUND', 'getaddrinfo ENOTFOUND api.example.invalid'); };
  const remoteCfg = { ...localCfg, provider: 'openai-compatible', baseUrl: 'https://api.example.invalid/v1' };
  const remoteRes = await queryAI(remoteCfg, messages);
  ok('远端 ENOTFOUND 含 cause 码与端点',
    remoteRes.error?.message?.includes('ENOTFOUND') &&
    remoteRes.error?.message?.includes('https://api.example.invalid/v1/chat/completions'),
    remoteRes.error?.message);
  ok('远端 ENOTFOUND 不误报本地服务提示', !remoteRes.error?.message?.includes('本地模型服务未启动'));
  ok('远端 ENOTFOUND 不含 apiKey', !remoteRes.error?.message?.includes(API_KEY));
} finally {
  globalThis.fetch = origFetch;
}

console.log(`\nverify-v3053-fetch-diagnosis: ${pass} PASS / ${fail} FAIL`);
if (fail > 0) process.exitCode = 1;
