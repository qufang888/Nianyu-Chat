#!/usr/bin/env node
/**
 * verify-usage-ledger.mjs
 * ---------------------------------------------------------------------------
 * v3.0.38 T01/T02 行为级验证闸门（esbuild 真转译 + 真实协议 fixture + 临时账本目录）。
 *
 * 与 verify-usage-collection.mjs 的分工：
 *   - verify-usage-collection.mjs 走 ai.ts 的 fetch 桩，验证采集链路（8 类场景）；
 *   - 本脚本直接执行 usageNormalizer / usageStats / usageLedger 三个模块的真实导出，
 *     逐字段核验归一化、幂等、missing 不填 0、四视图对账恒等式，并做 5 组变异测试
 *     证明断言可证伪（变异仅在内存中替换 esbuild 输入文本，绝不改写仓库源文件）。
 *
 * 覆盖 AC：AC-01 / AC-02 / AC-03 / AC-04 / AC-05 / AC-06 / AC-09 / AC-11 + 幂等。
 * 运行：node scripts/verify-usage-ledger.mjs
 */
import { readFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const esbuild = require('esbuild');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

/** 键序无关的规范化序列化，避免对象字面量键顺序造成假红。 */
function canon(v) {
  if (v === undefined) return 'undefined';
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  return '{' + Object.keys(v).sort()
    .filter((k) => v[k] !== undefined)
    .map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
}

/** esbuild 真转译 TS → CJS，并在隔离作用域执行；可选 in-memory 源码变异。 */
function loadTs(relPath, stubs = {}, mutate = null) {
  let source = read(relPath).replace(/\r\n/g, '\n');
  if (mutate) source = mutate(relPath, source);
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

/** 按变异配置组装模块集（不落盘，源文件零修改）。 */
function buildModules(mutation = null) {
  const mutate = (relPath, text) => {
    if (!mutation || mutation.file !== relPath) return text;
    if (!text.includes(mutation.from)) {
      throw new Error(`变异锚点未命中：${mutation.file} :: ${mutation.from.slice(0, 80)}`);
    }
    return text.replace(mutation.from, mutation.to);
  };
  const paramCompat = loadTs('electron/paramCompat.ts', {}, mutate);
  const usageStats = loadTs('electron/usageStats.ts', {}, mutate);
  const usageNormalizer = loadTs('electron/usageNormalizer.ts', { './paramCompat': paramCompat }, mutate);
  const usageLedger = loadTs('electron/usageLedger.ts', { './usageStats': usageStats }, mutate);
  return { paramCompat, usageStats, usageNormalizer, usageLedger };
}

// ============================================================================
// 真实协议样本 fixtures（贴近真实网关响应，含嵌套 details 与非白名单噪声）
// ============================================================================
const OPENAI_USAGE = {
  prompt_tokens: 1000,
  completion_tokens: 250,
  total_tokens: 1250,
  prompt_tokens_details: { cached_tokens: 300, audio_tokens: 0 },
  completion_tokens_details: { reasoning_tokens: 80, accepted_prediction_tokens: 10 },
  prompt: 'SECRET PROMPT MUST NOT LEAK',
};
const ANTHROPIC_USAGE = {
  input_tokens: 500,
  output_tokens: 200,
  cache_read_input_tokens: 100,
  cache_creation_input_tokens: 50,
  total_tokens: 999,
};
const GEMINI_USAGE = {
  totalTokenCount: 400,
  promptTokenCount: 300,
  candidatesTokenCount: 100,
  cachedContentTokenCount: 40,
  thoughtsTokenCount: 20,
};

// ============================================================================
// 单次完整测试套件：输入模块集，输出 { pass, fail, failures }
// ============================================================================
function runSuite(mods, { verbose = true } = {}) {
  const { usageNormalizer: N, usageStats: S, usageLedger: L } = mods;
  let pass = 0;
  const failures = [];
  const ok = (cond, msg) => {
    if (cond) {
      pass++;
      if (verbose) console.log('  PASS  ' + msg);
    } else {
      failures.push(msg);
      if (verbose) console.log('  FAIL  ' + msg);
    }
  };
  const eq = (a, b, msg) => ok(canon(a) === canon(b),
    `${msg} (得到 ${canon(a)}，期望 ${canon(b)})`);
  const section = (t) => { if (verbose) console.log('\n=== ' + t + ' ==='); };

  // 临时目录：先设环境变量，再构造 ledger；绝不触碰真实用户数据目录。
  const tempDir = mkdtempSync(join(tmpdir(), 'nianyu-usage-ledger-qa-'));
  process.env.NIANYU_DATA_DIR = tempDir;
  let ledger = null;
  let reconLedger = null;

  try {
    // ----------------------------------------------------------------------
    section('1. AC-01 OpenAI normalizeUsage：权威 total 逐字段一致 + 子集不重复 + gateway_total + missing');
    // ----------------------------------------------------------------------
    const n1 = N.normalizeUsage('openai', OPENAI_USAGE);
    eq(n1.source, 'api', 'OpenAI source=api');
    eq(n1.available, true, 'OpenAI available=true');
    eq(n1.tokens, {
      total_tokens: 1250, input_tokens: 1000, output_tokens: 250,
      cached_input_tokens: 300, reasoning_tokens: 80,
    }, 'OpenAI total/input/output/cached/reasoning 逐字段与权威值一致');
    ok(n1.tokens.total_tokens === 1250
      && n1.tokens.total_tokens !== 1000 + 250 + 300 + 80,
    'cached⊂input、reasoning⊂output 绝不重复相加');
    ok(n1._derivedTotal === undefined && n1.total_derived === undefined
      && n1.raw_usage._derivedTotal === undefined, '权威 total 不标 _derivedTotal');
    ok(Object.values(n1.raw_usage).every((v) => typeof v === 'number' && Number.isFinite(v))
      && !('prompt' in n1.raw_usage)
      && !('accepted_prediction_tokens' in n1.raw_usage)
      && !('audio_tokens' in n1.raw_usage),
    'raw_usage 仅数值白名单，拒绝正文与非白名单噪声');

    const n1Full = N.normalizeUsage('openai', {
      choices: [{ message: { content: 'hi' } }], usage: OPENAI_USAGE,
    });
    eq(n1Full.tokens, n1.tokens, '完整响应对象的 usage 与裸 usage 归一化结果一致');
    eq(n1Full.raw_usage, n1.raw_usage, '完整响应对象 raw_usage 不泄漏 prompt 正文');

    const n1Derived = N.normalizeUsage('openai', {
      prompt_tokens: 100, completion_tokens: 50,
      prompt_tokens_details: { cached_tokens: 20 },
      completion_tokens_details: { reasoning_tokens: 10 },
    });
    eq(n1Derived.tokens.total_tokens, 150, 'OpenAI 缺权威 total 时派生 100+50=150（不重复加 cached/reasoning）');
    eq([n1Derived._derivedTotal, n1Derived.total_derived, n1Derived.raw_usage._derivedTotal],
      [true, true, 1], '派生 total 标 _derivedTotal / total_derived / raw_usage._derivedTotal');

    const n1Gateway = N.normalizeUsage('openai', { total_tokens: 88 });
    eq([n1Gateway.source, n1Gateway.available, n1Gateway.tokens],
      ['gateway_total', true, { total_tokens: 88 }], '仅 total 的网关返回 source=gateway_total，分项留空');
    ok(n1Gateway.tokens.input_tokens === undefined && n1Gateway.tokens.output_tokens === undefined,
      'gateway_total 绝不伪造 input/output');

    for (const [label, raw] of [
      ['null', null], ['空对象', {}], ['空 details', { prompt_tokens_details: {} }],
      ['仅正文无 usage', { prompt: 'hello' }], ['字符串计数', { prompt_tokens: '100' }],
    ]) {
      const nm = N.normalizeUsage('openai', raw);
      eq([nm.source, nm.available, nm.tokens.total_tokens], ['missing', false, undefined],
        `OpenAI ${label} → source=missing 且 total=undefined（绝不为 0）`);
    }
    const n1Str = N.normalizeUsage('openai', { prompt_tokens: '100', completion_tokens: 50 });
    eq([n1Str.tokens.input_tokens, n1Str.tokens.total_tokens], [undefined, 50],
      '字符串型 prompt_tokens 被拒绝，不参与派生');

    // ----------------------------------------------------------------------
    section('2. AC-05 Anthropic normalizeUsage：cache_read/cache_creation 并列 + 权威 total 优先');
    // ----------------------------------------------------------------------
    const n2 = N.normalizeUsage('anthropic', ANTHROPIC_USAGE);
    eq([n2.source, n2.available, n2.tokens], ['api', true, {
      total_tokens: 999, input_tokens: 500, output_tokens: 200,
      cached_input_tokens: 100, cache_creation_tokens: 50,
    }], 'Anthropic 有权威 total 时只用权威值 999，cache_read/cache_creation 与 input 并列落账');
    ok(n2.tokens.total_tokens !== 500 + 200 + 100 + 50, '权威 total 不被派生公式覆盖');
    ok(n2._derivedTotal === undefined && n2.raw_usage._derivedTotal === undefined,
      'Anthropic 权威 total 不标 _derivedTotal');

    const n2Derived = N.normalizeUsage('anthropic', {
      content: [{ type: 'text', text: 'reply' }],
      usage: { input_tokens: 500, output_tokens: 200, cache_read_input_tokens: 100, cache_creation_input_tokens: 50 },
    });
    eq([n2Derived.source, n2Derived.tokens.total_tokens], ['api', 850],
      'Anthropic 无 total 时按公开公式派生 500+200+100+50=850');
    eq([n2Derived._derivedTotal, n2Derived.total_derived, n2Derived.raw_usage._derivedTotal],
      [true, true, 1], 'Anthropic 派生 total 标记 _derivedTotal');
    eq(n2Derived.tokens, {
      total_tokens: 850, input_tokens: 500, output_tokens: 200,
      cached_input_tokens: 100, cache_creation_tokens: 50,
    }, 'Anthropic 派生场景分项逐字段一致');

    const n2CreationOnly = N.normalizeUsage('anthropic', {
      input_tokens: 10, output_tokens: 5, cache_creation_input_tokens: 7,
    });
    eq(n2CreationOnly.tokens.total_tokens, 22, '仅 cache_creation 时派生 10+5+7=22');
    const n2Gateway = N.normalizeUsage('anthropic', { total_tokens: 42 });
    eq([n2Gateway.source, n2Gateway.tokens], ['gateway_total', { total_tokens: 42 }],
      'Anthropic 仅总量 → gateway_total');
    const n2Missing = N.normalizeUsage('anthropic', {});
    eq([n2Missing.source, n2Missing.tokens.total_tokens], ['missing', undefined],
      'Anthropic 空 usage → missing 且 total=undefined');

    // ----------------------------------------------------------------------
    section('3. AC-03/06 Gemini normalizeUsage：usageMetadata 映射 + thoughts⊂output');
    // ----------------------------------------------------------------------
    const n3 = N.normalizeUsage('gemini', GEMINI_USAGE);
    eq([n3.source, n3.available, n3.tokens], ['api', true, {
      total_tokens: 400, input_tokens: 300, output_tokens: 100,
      cached_input_tokens: 40, reasoning_tokens: 20,
    }], 'Gemini totalTokenCount/promptTokenCount/candidatesTokenCount/cached/thoughts 逐字段一致');
    ok(n3.tokens.total_tokens === 400 && n3.tokens.total_tokens !== 300 + 100 + 20,
      'thoughtsTokenCount⊂output，不重复并入 total');
    const n3Full = N.normalizeUsage('gemini', {
      candidates: [{ content: { parts: [{ text: 'ok' }] }, finishReason: 'STOP' }],
      usageMetadata: GEMINI_USAGE,
    });
    eq(n3Full.tokens, n3.tokens, 'Gemini 完整响应 usageMetadata 与裸对象一致');
    const n3Derived = N.normalizeUsage('gemini', {
      promptTokenCount: 60, candidatesTokenCount: 40, thoughtsTokenCount: 10,
    });
    eq([n3Derived.tokens.total_tokens, n3Derived.total_derived], [100, true],
      'Gemini 缺 totalTokenCount 时派生 60+40=100（thoughts 不重复加）');
    const n3Gateway = N.normalizeUsage('gemini', { totalTokenCount: 77 });
    eq([n3Gateway.source, n3Gateway.tokens], ['gateway_total', { total_tokens: 77 }],
      'Gemini 仅 totalTokenCount → gateway_total');
    for (const [label, raw] of [['null', null], ['空对象', {}], ['空 usageMetadata', { usageMetadata: {} }]]) {
      const nm = N.normalizeUsage('gemini', raw);
      eq([nm.source, nm.tokens.total_tokens], ['missing', undefined],
        `Gemini ${label} → missing 且 total=undefined`);
    }

    // ----------------------------------------------------------------------
    section('4. AC-04/06 pickFinalUsage：累计式取末块不求和 + 未知协议单调/增量判定');
    // ----------------------------------------------------------------------
    const oaiChunks = [
      { choices: [{ delta: { content: 'a' } }], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } },
      { choices: [{ delta: { content: 'b' } }], usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 } },
      { choices: [], usage: { prompt_tokens: 10, completion_tokens: 35, total_tokens: 45 } },
    ];
    const oaiSnapshot = canon(oaiChunks);
    const pickedOai = N.pickFinalUsage(oaiChunks, 'openai');
    eq([pickedOai.total_tokens, pickedOai.prompt_tokens, pickedOai.completion_tokens, pickedOai._cumulative],
      [45, 10, 35, 1], 'OpenAI 累计式取末块 45（绝不求和成 90，保留原生命名）');
    eq(N.normalizeUsage('openai', pickedOai).tokens,
      { total_tokens: 45, input_tokens: 10, output_tokens: 35 },
      'OpenAI 末块归一化后 total=45、input=10、output=35');
    eq(canon(oaiChunks), oaiSnapshot, 'pickFinalUsage 不修改入参 chunk');

    const gemChunks = [
      { candidates: [], usageMetadata: { totalTokenCount: 100, promptTokenCount: 60, candidatesTokenCount: 40 } },
      { candidates: [], usageMetadata: { totalTokenCount: 250, promptTokenCount: 60, candidatesTokenCount: 190 } },
    ];
    const pickedGem = N.pickFinalUsage(gemChunks, 'gemini');
    eq([pickedGem.totalTokenCount, pickedGem.promptTokenCount, pickedGem.candidatesTokenCount, pickedGem._cumulative],
      [250, 60, 190, 1], 'Gemini 累计式取末块 250（绝不求和成 350）');

    const customMonotonic = [
      { usage: { input_tokens: 5, output_tokens: 5, total_tokens: 10 } },
      { usage: { input_tokens: 5, output_tokens: 20, total_tokens: 25 } },
    ];
    const pickedMono = N.pickFinalUsage(customMonotonic, 'custom');
    eq([pickedMono.total_tokens, pickedMono._cumulative], [25, 1],
      '未知协议数值单调不减 → 按累计式取末块');

    const customIncremental = [
      { usage: { input_tokens: 40, output_tokens: 10, note: 'ignore-me' } },
      { usage: { input_tokens: 5, output_tokens: 10, extra: { a: 1 } } },
    ];
    const pickedInc = N.pickFinalUsage(customIncremental, 'unknown');
    eq([pickedInc.input_tokens, pickedInc.output_tokens, pickedInc._cumulative],
      [45, 20, 0], '未知协议数值非单调 → 按增量求和并标 _cumulative=0');
    ok(!('note' in pickedInc) && !('extra' in pickedInc),
      '增量求和跳过非白名单字符串/对象字段');

    eq(N.pickFinalUsage([oaiChunks[0]], 'openai')._cumulative, 1, '单块 usage 标 _cumulative=1');
    eq(N.pickFinalUsage([{ choices: [] }, '[DONE]'], 'openai'), null, '无 usage 块返回 null');

    // ----------------------------------------------------------------------
    section('5. AC-02 estimateUsage：CJK 加权 + estimation_method=cjk4-v1 + estimated 入账');
    // ----------------------------------------------------------------------
    eq([N.weightedTokenCount('你好世界'), N.weightedTokenCount('abcd'),
      N.weightedTokenCount('你好ab'), N.weightedTokenCount('')], [4, 1, 3, 0],
    'CJK/全角 1 token/字符，ASCII 0.25 token/字符，向上取整');
    const est = N.estimateUsage([{ role: 'user', content: '你好世界' }], '回答ok');
    eq(est.tokens, { input_tokens: 4, output_tokens: 3, total_tokens: 7 },
      'estimateUsage 输入/输出/总量按 CJK 加权计算');
    eq(est.estimation_method, 'cjk4-v1', 'estimateUsage 返回 estimation_method=cjk4-v1');
    const estMulti = N.estimateUsage(
      [{ role: 'user', content: [{ type: 'text', text: '你好' }], reasoning: '思考' }], 'ok'
    );
    eq([estMulti.tokens.input_tokens, estMulti.tokens.output_tokens], [5, 1],
      '多模态 text 片段与 reasoning 均参与输入估算');

    ledger = new L.UsageLedger(tempDir);
    const baseInput = (overrides = {}) => ({
      request_id: 'req-base-1', provider: 'openai', model_id: 'm1', model_name: 'Model 1',
      category: 'chat', normalized: N.normalizeUsage('openai', OPENAI_USAGE), ...overrides,
    });
    const estRec = ledger.recordUsage(baseInput({
      request_id: 'req-est-1',
      normalized: { source: 'estimated', available: false, tokens: est.tokens, estimation_method: est.estimation_method, raw_usage: {} },
    }));
    eq([estRec.source, estRec.estimation_method, estRec.usage_available, estRec.total_tokens],
      ['estimated', 'cjk4-v1', false, 7], 'estimated 入账带 estimation_method 且 usage_available=false');
    let threw = false;
    try {
      ledger.recordUsage(baseInput({
        request_id: 'req-est-no-method',
        normalized: { source: 'estimated', available: false, tokens: est.tokens, raw_usage: {} },
      }));
    } catch (e) { threw = /estimation_method/.test(String(e.message)); }
    ok(threw, 'source=estimated 但缺 estimation_method 时 recordUsage 抛错');

    // ----------------------------------------------------------------------
    section('6. AC-09 幂等：同 request_id 一条记录 + 重试新 request_id + missing 贡献 0');
    // ----------------------------------------------------------------------
    const recA = ledger.recordUsage(baseInput({ request_id: 'req-openai-1' }));
    const recB = ledger.recordUsage(baseInput({
      request_id: 'req-openai-1',
      normalized: N.normalizeUsage('openai', { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 }),
    }));
    eq(recB, recA, '同 request_id 第二次调用返回首次记录（幂等，不被后值覆盖）');
    eq(ledger.getRecords().filter((r) => r.request_id === 'req-openai-1').length, 1,
      '同 request_id 只产生一条记录');
    eq(ledger.exportRecords().filter((e) => e.op === 'record' && e.record.request_id === 'req-openai-1').length, 1,
      'JSONL 事件流中同 request_id 只追加一条 record 事件');
    ok(recA.usage_id === L.deriveUsageId('req-openai-1'), 'usage_id 由 request_id 确定性派生');

    const recRetry = ledger.recordUsage(baseInput({
      request_id: 'req-openai-1-retry', retry_of: 'req-openai-1', attempt: 2,
      normalized: N.normalizeUsage('openai', { prompt_tokens: 1000, completion_tokens: 260, total_tokens: 1260 }),
    }));
    eq([recRetry.retry_of, recRetry.attempt, recRetry.total_tokens], ['req-openai-1', 2, 1260],
      '重试新 request_id + retry_of + attempt=2 独立入账');
    ok(recRetry.usage_id !== recA.usage_id, '重试记录 usage_id 与原记录不同');
    eq(ledger.getRecords().filter((r) => r.request_id.startsWith('req-openai-1')).length, 2,
      '原请求与重试共两条记录，两条真实计费都保留');

    const tokensBeforeMissing = ledger.getSummary().global.tokens;
    const recMissing = ledger.recordUsage(baseInput({ request_id: 'req-missing-1', normalized: null }));
    eq([recMissing.source, recMissing.usage_available, recMissing.total_tokens],
      ['missing', false, undefined], 'normalized=null → missing 且 total_tokens=undefined（绝不为 0）');
    eq(ledger.getSummary().global.tokens, tokensBeforeMissing, 'missing 记录对 global.tokens 贡献 0');
    const linesOnDisk = readFileSync(ledger.ledgerPath, 'utf8').split(/\r?\n/).filter(Boolean);
    const missingLine = linesOnDisk.map((l) => JSON.parse(l)).find((e) => e.record?.request_id === 'req-missing-1');
    ok(missingLine && missingLine.record.total_tokens === undefined
      && !Object.prototype.hasOwnProperty.call(missingLine.record, 'total_tokens')
      && missingLine.record.raw_usage === undefined,
    '落盘 JSONL 中 missing 记录不含 total_tokens 键（伪 0）、无伪 raw_usage');

    const recDirty = ledger.recordUsage(baseInput({
      request_id: 'req-dirty-raw',
      normalized: {
        source: 'api', available: true,
        tokens: { total_tokens: 100, input_tokens: 80, output_tokens: 20 },
        raw_usage: { total_tokens: 100, input_tokens: 80, output_tokens: 20, prompt: 'SECRET', details: { x: 1 } },
      },
    }));
    ok(recDirty.raw_usage && Object.values(recDirty.raw_usage).every((v) => typeof v === 'number')
      && !('prompt' in recDirty.raw_usage) && !('details' in recDirty.raw_usage),
    '账本落盘前再次收窄 raw_usage 白名单，杜绝正文/对象泄漏');

    ledger.bindMessageToUsage(['req-openai-1', 'req-openai-1-retry'], 42,
      { conversation_id: 'conv-1', role_id: 'role-A' });
    eq(ledger.getRecords({ message_id: 42 }).length, 2, 'bind 事件把多轮/重试精确关联到 message_id=42');
    eq(ledger.getSummary().byMessage[42], 1250 + 1260, 'byMessage[42] 等于两条绑定记录 total 之和');
    ledger.archiveConversation('conv-1');
    ok(ledger.getRecords().every((r) => r.conversation_id !== 'conv-1'),
      '归档会话从 getRecords() 默认视图排除');
    ok(ledger.getSummary().archived.tokens === 1250 + 1260,
      '归档统计单独累计 archived.tokens');

    // ----------------------------------------------------------------------
    section('7. AC-11 buildSummary / getSummary 四视图对账恒等式偏差全为 0');
    // ----------------------------------------------------------------------
    reconLedger = new L.UsageLedger(join(tempDir, 'recon'));
    const mk = (overrides = {}) => ({
      request_id: 'req-x', provider: 'openai', model_id: 'm1', model_name: 'M1',
      category: 'chat', normalized: N.normalizeUsage('openai', { total_tokens: 10 }), ...overrides,
    });
    const r1 = reconLedger.recordUsage(mk({ request_id: 'r1', role_id: 'role-A',
      normalized: N.normalizeUsage('openai', { prompt_tokens: 60, completion_tokens: 40, total_tokens: 100 }) }));
    const r2 = reconLedger.recordUsage(mk({ request_id: 'r2', role_id: 'role-A',
      normalized: N.normalizeUsage('openai', { total_tokens: 50 }) }));
    const r3 = reconLedger.recordUsage(mk({ request_id: 'r3', role_id: 'role-B', model_id: 'm2', model_name: 'M2',
      normalized: { source: 'estimated', available: false, tokens: { input_tokens: 15, output_tokens: 15, total_tokens: 30 }, estimation_method: 'cjk4-v1', raw_usage: {} } }));
    const r4 = reconLedger.recordUsage(mk({ request_id: 'r4', normalized: null })); // 无 role_id、missing、内部调用
    const r5 = reconLedger.recordUsage(mk({ request_id: 'r5', role_id: 'role-B', model_id: 'm2', model_name: 'M2',
      normalized: { source: 'legacy', available: true, tokens: { total_tokens: 200 }, raw_usage: { legacy_calls: 5 } } }));
    reconLedger.recordUsage(mk({ request_id: 'r6', role_id: 'role-A', model_id: 'm3',
      conversation_id: 'conv-archived',
      normalized: N.normalizeUsage('openai', { total_tokens: 70 }) }));
    reconLedger.recordUsage(mk({ request_id: 'r7', role_id: 'role-A',
      normalized: N.normalizeUsage('openai', { total_tokens: 40 }) }));
    reconLedger.bindMessageToUsage(['r1'], 101);
    reconLedger.bindMessageToUsage(['r2'], 102);
    reconLedger.bindMessageToUsage(['r3'], 103);
    reconLedger.bindMessageToUsage(['r7'], 105);
    reconLedger.archiveConversation('conv-archived');
    eq(reconLedger.deleteByMessageIds([105]), 1, '单条消息 tombstone 删除精确关联记录');
    eq(r4.total_tokens, undefined, '内部 missing 记录 total 留空');

    const summary = reconLedger.getSummary();
    eq(summary.global.tokens, 100 + 50 + 30 + 0 + 200, 'global.tokens = 380（归档 70 与删除 40 均排除）');
    eq(summary.byRole.map((x) => x.tokens), [230, 150], 'byRole 按 role_id 汇总（role-B 230、role-A 150）');
    eq(summary.unattributed.tokens, 0, 'unattributed 仅含 missing 内部调用，贡献 0');
    eq(summary.byModel.map((x) => [x.id, x.tokens]), [['m2', 230], ['m1', 150]],
      'byModel 按 model_id 汇总，与 enabled 状态无关');
    eq(summary.byMessage, { 101: 100, 102: 50, 103: 30 }, 'byMessage 仅含精确绑定的消息');
    eq(summary.internalCalls.tokens, 200, 'internalCalls 含无 message_id 的 legacy 聚合调用 200');
    eq(summary.bySource, {
      api: { tokens: 100, calls: 1 }, gateway_total: { tokens: 50, calls: 1 },
      estimated: { tokens: 30, calls: 1 }, missing: { tokens: 0, calls: 1 },
      legacy: { tokens: 200, calls: 5 },
    }, 'bySource 五类来源互斥统计，legacy_calls=5 计入 calls');
    eq(summary.global.calls, 9, 'global.calls 按真实调用次数 + legacy_calls 汇总为 9');
    eq(reconLedger.reconcile(),
      { ok: true, deltas: { 'byRole+unattributed': 0, byModel: 0, 'byMessage+internal': 0, bySource: 0 } },
    'usage:reconcile 四条恒等式偏差全为 0（账本 getSummary 路径）');

    // 纯函数 buildSummary + reconcile 路径（与 IPC 投影同源）
    const events = reconLedger.exportRecords();
    const activeRecords = events.filter((e) => e.op === 'record').map((e) => e.record);
    const bindEvents = events.filter((e) => e.op === 'bind');
    const pureSummary = S.buildSummary(activeRecords, bindEvents, {
      archivedConversationIds: ['conv-archived'],
      deletedUsageIds: [L.deriveUsageId('r7')],
    });
    eq(pureSummary, summary, 'buildSummary 纯函数与 ledger.getSummary 逐视图一致');
    eq(S.reconcile(pureSummary), reconLedger.reconcile(), 'reconcile 纯函数与 ledger.reconcile 一致');
    const broken = S.reconcile({ ...pureSummary, byRole: [] });
    ok(broken.ok === false && broken.deltas['byRole+unattributed'] !== 0,
      'reconcile 对人为破坏的 byRole 视图能如实报非零偏差（检测器可证伪）');
    const allRecs = reconLedger.getRecords({ includeArchived: true, includeDeleted: true });
    ok(allRecs.length === 7 && existsSync(reconLedger.ledgerPath),
      '归档与 tombstone 记录仍可通过 includeArchived/includeDeleted 审计，JSONL 落盘存在');
    void r1; void r2; void r3; void r5;
  } finally {
    if (ledger) ledger.close();
    if (reconLedger) reconLedger.close();
    rmSync(tempDir, { recursive: true, force: true });
  }

  return { pass, fail: failures.length, failures };
}

// ============================================================================
// 变异测试：仅在内存中替换 esbuild 输入源码，验证断言可证伪；源文件零修改
// ============================================================================
const MUTATIONS = [
  {
    name: 'M1 归一化子集重复相加（OpenAI/Gemini 派生 total 加 cached+reasoning）',
    file: 'electron/usageNormalizer.ts',
    from: '      total = (input ?? 0) + (output ?? 0);',
    to: '      total = (input ?? 0) + (output ?? 0) + (cached ?? 0) + (reasoning ?? 0);',
  },
  {
    name: 'M2 幂等键检查失效（byRequest 查表被移除）',
    file: 'electron/usageLedger.ts',
    from: '    const existing = this.byRequest.get(input.request_id);',
    to: '    const existing = undefined;',
  },
  {
    name: 'M3 恒等式破坏（byRole 每条多计 1 token）',
    file: 'electron/usageStats.ts',
    from: '      row.tokens += tokens;',
    to: '      row.tokens += tokens + 1;',
  },
  {
    name: 'M4 累计式求和（OpenAI/Gemini 流式对 usage 块求和而不再取末块）',
    file: 'electron/usageNormalizer.ts',
    from: "  if (family === 'openai' || family === 'gemini' || usable.length === 1) {\n    return { ...last, _cumulative: 1 };",
    to: "  if (family === 'openai' || family === 'gemini' || usable.length === 1) {\n    return { ...last, _cumulative: 1, total_tokens: usable.reduce((s: number, u) => s + (numOf(u, TOTAL_KEYS) ?? 0), 0) };",
  },
  {
    name: 'M5 missing 伪填 0（空 usage 返回 total_tokens: 0）',
    file: 'electron/usageNormalizer.ts',
    from: "    return { source: 'missing', available: false, tokens: {}, raw_usage: raw };",
    to: "    return { source: 'missing', available: false, tokens: { total_tokens: 0 }, raw_usage: raw };",
  },
];

console.log('########## T01/T02 主套件（真实源码） ##########');
const baseline = runSuite(buildModules(), { verbose: true });
console.log(`\n===== 主套件：${baseline.pass} PASS / ${baseline.fail} FAIL =====`);

console.log('\n########## 变异测试（内存变异，源码零修改） ##########');
let killed = 0;
for (const m of MUTATIONS) {
  let res;
  try {
    res = runSuite(buildModules(m), { verbose: false });
  } catch (e) {
    res = { pass: 0, fail: 1, failures: ['变异模块执行异常: ' + String(e.message)] };
  }
  const isKilled = res.fail > 0;
  if (isKilled) killed++;
  console.log(`  ${isKilled ? 'PASS 杀死' : 'FAIL 存活'}  ${m.name}  (${res.pass} PASS / ${res.fail} FAIL)`);
  for (const f of res.failures.slice(0, 3)) console.log('        ↳ ' + f);
}
console.log(`\n===== 变异测试：${killed}/${MUTATIONS.length} 组被杀死 =====`);
console.log(`\n===== 总计：${baseline.pass + MUTATIONS.length} 项通过断言 / ${baseline.fail + (MUTATIONS.length - killed)} 项失败 =====`);
process.exit(baseline.fail === 0 && killed === MUTATIONS.length ? 0 : 1);
