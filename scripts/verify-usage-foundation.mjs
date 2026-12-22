#!/usr/bin/env node
/**
 * verify-usage-foundation.mjs
 * ---------------------------------------------------------------------------
 * v3.0.38 T01 基础设施层行为级验证闸门（零 Electron mock）。
 *
 * 用 esbuild 把 TS 真转译为 CJS 后经 new Function 执行，覆盖：
 *   A. normalizeUsage：openai/anthropic/gemini 字段映射、子集不重复、权威 total 优先、
 *      gateway_total、驼峰/下划线兼容、raw_usage 数值白名单；
 *   B. pickFinalUsage：累计式只取末块、未知协议累计/增量判定；
 *   C. estimateUsage / toLegacyUsage：cjk4-v1 加权与 legacy 不伪造分项；
 *   D. buildSummary + reconcile：四视图四恒等式偏差 0（含 unattributed/archived/bySource）；
 *   E. UsageLedger：临时 dataDir 真落盘 JSONL，request_id 幂等、missing 不填 0、
 *      bind/archive/delete、重放、坏行跳过、导出导入幂等、compact。
 *
 * 运行：node scripts/verify-usage-foundation.mjs
 */
import { readFileSync, existsSync, mkdtempSync, rmSync, appendFileSync } from 'node:fs';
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

/** 真转译一个 TS 模块并执行（零 Electron / React 依赖；按需注入本地 stub）。 */
function loadTs(relPath, stubs = {}) {
  const js = esbuild.transformSync(read(relPath), {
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
const normalizer = loadTs('electron/usageNormalizer.ts', { './paramCompat': paramCompat });
const stats = loadTs('electron/usageStats.ts');
const ledger = loadTs('electron/usageLedger.ts', { './usageStats': stats });

const { normalizeUsage, pickFinalUsage, estimateUsage, toLegacyUsage } = normalizer;
const { buildSummary, reconcile } = stats;
const { UsageLedger, deriveUsageId } = ledger;

// ============================================================================
section('1. normalizeUsage · 协议映射与数值白名单');
// ============================================================================
const oai = normalizeUsage('openai', {
  usage: {
    prompt_tokens: 600, completion_tokens: 400, total_tokens: 1000,
    prompt_tokens_details: { cached_tokens: 100, other_text: 'LEAK' },
    completion_tokens_details: { reasoning_tokens: 50 },
    prompt: 'SECRET PROMPT TEXT',
  },
});
eq([oai.source, oai.available], ['api', true], 'openai source/available');
eq([oai.tokens.total_tokens, oai.tokens.input_tokens, oai.tokens.output_tokens], [1000, 600, 400], 'openai 权威总量与分项');
eq([oai.tokens.cached_input_tokens, oai.tokens.reasoning_tokens], [100, 50], 'openai cached/reasoning 子集字段');
ok(oai.tokens.total_tokens === 1000 && oai.tokens.input_tokens + oai.tokens.output_tokens === 1000,
  'openai 子集不重复加入 total（600+400 仍为 1000）');

const oaiCamel = normalizeUsage('openai', {
  totalTokens: 300, promptTokens: 200, completionTokens: 100,
  promptTokensDetails: { cachedTokens: 40 }, completionTokensDetails: { reasoningTokens: 20 },
});
eq([oaiCamel.tokens.total_tokens, oaiCamel.tokens.input_tokens, oaiCamel.tokens.output_tokens], [300, 200, 100],
  'openai 驼峰命名兼容');
eq([oaiCamel.tokens.cached_input_tokens, oaiCamel.tokens.reasoning_tokens], [40, 20], 'openai 驼峰 details 兼容');

const anth = normalizeUsage('anthropic', {
  usage: {
    input_tokens: 1000, output_tokens: 500, total_tokens: 2000,
    cache_read_input_tokens: 300, cache_creation_input_tokens: 200,
  },
});
eq([anth.tokens.total_tokens, anth.tokens.input_tokens, anth.tokens.output_tokens], [2000, 1000, 500],
  'anthropic 权威 total 优先（不被分项求和覆盖）');
eq([anth.tokens.cached_input_tokens, anth.tokens.cache_creation_tokens], [300, 200], 'anthropic cache 分项并列');
ok(anth._derivedTotal === undefined && anth.raw_usage._derivedTotal === undefined, 'anthropic 有权威 total 时不标派生');

const anthDerived = normalizeUsage('anthropic', {
  usage: { input_tokens: 100, output_tokens: 50, cache_read_input_tokens: 20, cache_creation_input_tokens: 10 },
});
eq(anthDerived.tokens.total_tokens, 180, 'anthropic 无权威 total 时按 input+output+cache_creation+cache_read 派生');
eq([anthDerived._derivedTotal, anthDerived.total_derived, anthDerived.raw_usage._derivedTotal], [true, true, 1],
  'anthropic 派生 total 标记齐全');

const gem = normalizeUsage('gemini', {
  usageMetadata: {
    totalTokenCount: 900, promptTokenCount: 500, candidatesTokenCount: 400,
    cachedContentTokenCount: 80, thoughtsTokenCount: 60,
  },
});
eq([gem.source, gem.tokens.total_tokens, gem.tokens.input_tokens, gem.tokens.output_tokens], ['api', 900, 500, 400],
  'gemini usageMetadata 映射');
eq([gem.tokens.cached_input_tokens, gem.tokens.reasoning_tokens], [80, 60], 'gemini cached/thoughts 映射');

const gw = normalizeUsage('openai', { usage: { total_tokens: 777 } });
eq([gw.source, gw.available, gw.tokens.total_tokens], ['gateway_total', true, 777], '网关仅总量 source=gateway_total');
ok(gw.tokens.input_tokens === undefined && gw.tokens.output_tokens === undefined, '网关仅总量分项留空');

const miss = normalizeUsage('openai', null);
eq([miss.source, miss.available, miss.tokens.total_tokens], ['missing', false, undefined], '无 usage → missing 且 total 留空');

const whitelist = normalizeUsage('openai', {
  usage: { total_tokens: 50, prompt_tokens: 30, cached_tokens: '123', prompt: 'SECRET', messages: [{ role: 'user', content: 'LEAK' }] },
});
ok(!Object.keys(whitelist.raw_usage).some((k) => ['prompt', 'messages'].includes(k)), 'raw_usage 拒绝非白名单文本/对象键');
ok(Object.values(whitelist.raw_usage).every((v) => typeof v === 'number' && Number.isFinite(v)), 'raw_usage 只含有限数值');
ok(whitelist.raw_usage.cached_tokens === undefined, 'raw_usage 拒绝字符串数值');

const deepseek = normalizeUsage('deepseek', { usage: { total_tokens: 12, prompt_tokens: 5, completion_tokens: 7 } });
eq([deepseek.source, deepseek.tokens.total_tokens], ['api', 12], '复用 protocolOf 归类 deepseek → openai');
eq(normalizeUsage('openai', { usage: { total_tokens: 9 } }, { cumulative: true }).raw_usage._cumulative, 1,
  'opts.cumulative 写入 raw_usage._cumulative');

// ============================================================================
section('2. pickFinalUsage · 累计式只取末块');
// ============================================================================
const chunks = [
  { usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } },
  { usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 } },
  { usage: { prompt_tokens: 10, completion_tokens: 50, total_tokens: 60 } },
];
const picked = pickFinalUsage(chunks, 'openai');
eq([picked.total_tokens, picked._cumulative], [60, 1], 'openai 累计多块取末值，不逐块相加');
eq(normalizeUsage('openai', picked).raw_usage._cumulative, 1, '归一化后 raw_usage._cumulative=1');
ok(pickFinalUsage([{ choices: [] }, {}], 'openai') === null, '全空 chunk 返回 null');

const gemPicked = pickFinalUsage([
  { usageMetadata: { totalTokenCount: 10 } },
  { usageMetadata: { totalTokenCount: 44 } },
], 'gemini');
eq([gemPicked.totalTokenCount, gemPicked._cumulative], [44, 1], 'gemini 累计式取末块');

const unknownCum = pickFinalUsage([
  { usage: { total_tokens: 10, prompt_tokens: 6, completion_tokens: 4 } },
  { usage: { total_tokens: 40, prompt_tokens: 6, completion_tokens: 34 } },
], 'custom');
eq([unknownCum.total_tokens, unknownCum._cumulative], [40, 1], '未知协议单调不减按累计处理');

const unknownInc = pickFinalUsage([
  { usage: { total_tokens: 10, prompt_tokens: 6, completion_tokens: 4 } },
  { usage: { total_tokens: 3, prompt_tokens: 1, completion_tokens: 2 } },
], 'custom');
eq([unknownInc.total_tokens, unknownInc.input_tokens, unknownInc.output_tokens, unknownInc._cumulative],
  [13, 7, 6, 0], '未知协议出现下降按增量求和（输出规范键）');

// ============================================================================
section('3. estimateUsage / toLegacyUsage');
// ============================================================================
const est = estimateUsage([{ role: 'user', content: '你好' }], 'abcd');
eq(est.estimation_method, 'cjk4-v1', 'estimation_method=cjk4-v1');
eq([est.tokens.input_tokens, est.tokens.output_tokens, est.tokens.total_tokens], [2, 1, 3],
  'CJK 1 token/字符，ASCII 0.25 token/字符并向上取整');
eq(estimateUsage([{ role: 'user', content: 'a'.repeat(8) }], '，').tokens.total_tokens, 3,
  'ASCII 8 字符=2 token + 全角逗号=1 token');

const legacy = toLegacyUsage(4321);
eq(legacy, { total_tokens: 4321 }, 'toLegacyUsage 只保留权威 total');
ok(!('input_tokens' in legacy) && !('output_tokens' in legacy), 'toLegacyUsage 不伪造分项');
eq(toLegacyUsage(Number.NaN), {}, 'toLegacyUsage 拒绝非法值');

// ============================================================================
section('4. buildSummary + reconcile · 四视图恒等式');
// ============================================================================
const now = '2026-01-01T00:00:00.000Z';
const base = (over) => ({
  usage_id: deriveUsageId(over.request_id),
  request_id: over.request_id,
  attempt: 1,
  provider: 'openai',
  model_id: 'm1',
  model_name: 'Model One',
  category: 'chat',
  source: 'api',
  usage_available: true,
  is_final: true,
  stream_interrupted: false,
  timestamp: now,
  ...over,
});
const sample = [
  base({ request_id: 'r1', role_id: 'roleA', conversation_id: 'conv1', input_tokens: 100, output_tokens: 50, total_tokens: 150 }),
  base({ request_id: 'r2', role_id: 'roleA', conversation_id: 'conv1', input_tokens: 80, output_tokens: 20, total_tokens: 100 }),
  base({ request_id: 'r3', category: 'memory', conversation_id: 'conv1', input_tokens: 30, output_tokens: 10, total_tokens: 40 }),
  base({ request_id: 'r4', role_id: 'roleB', conversation_id: 'conv2', source: 'gateway_total', total_tokens: 200, usage_available: true }),
  base({ request_id: 'r5', role_id: 'roleA', conversation_id: 'conv3', source: 'estimated', total_tokens: 60, usage_available: false, estimation_method: 'cjk4-v1' }),
  base({ request_id: 'r6', role_id: 'roleA', conversation_id: 'conv3', source: 'missing', usage_available: false }),
  base({ request_id: 'r7', role_id: 'roleA', conversation_id: 'archivedConv', total_tokens: 999 }),
  base({
    request_id: 'r8', model_id: 'modelLegacy', model_name: 'Legacy Agg', source: 'legacy',
    total_tokens: 500, raw_usage: { legacy_calls: 7 },
  }),
];
const bindings = [
  { op: 'bind', at: now, request_id: 'r1', message_ids: [1001] },
  { op: 'bind', at: now, usage_ids: [deriveUsageId('r2')], message_ids: [1001] },
  { op: 'bind', at: now, request_id: 'r4', message_ids: [1002] },
];
const summary = buildSummary(sample, bindings, ['archivedConv']);
const rec = reconcile(summary);
ok(rec.ok, '四视图对账 ok=true');
eq(rec.deltas, { 'byRole+unattributed': 0, byModel: 0, 'byMessage+internal': 0, bySource: 0 }, '四条恒等式偏差全为 0');
eq(summary.global.tokens, 150 + 100 + 40 + 200 + 60 + 0 + 500, 'global 排除归档记录，missing 贡献 0');
eq(summary.archived.tokens, 999, 'archived 单独聚合且不计入 global');
eq(summary.byMessage[1001], 250, 'bind 精确关联逐消息聚合（多 request_id 归一消息）');
eq(summary.byMessage[1002], 200, 'bind 单 request_id 关联');
ok(summary.unattributed.tokens === 40 + 500, '无 role_id 的内部调用进 unattributed');
eq(summary.bySource.missing.tokens, 0, 'missing 来源 tokens=0 但计入 calls');
eq(summary.bySource.missing.calls, 1, 'missing 来源 calls=1');
eq(summary.byModel.find((r) => r.id === 'modelLegacy').calls, 7, 'legacy 聚合记录 calls 取 raw_usage.legacy_calls');
eq(summary.byRole.map((r) => r.id), ['roleA', 'roleB'], 'byRole 按 tokens 降序');
eq(summary.byRole[0].tokens, 310, 'byRole roleA 汇总（含 estimated）');
ok(summary.internalCalls.tokens === summary.global.tokens - Object.values(summary.byMessage).reduce((a, b) => a + b, 0),
  'internalCalls 与 byMessage 互补且覆盖全部 global');
ok(reconcile(buildSummary([], [], [])).ok, '空账本对账通过');

// ============================================================================
section('5. UsageLedger · 临时目录真落盘');
// ============================================================================
const tempDir = mkdtempSync(join(tmpdir(), 'nianyu-usage-t01-'));
try {
  const l = new UsageLedger(tempDir);
  const input = {
    request_id: 'http-req-1', provider: 'openai', model_id: 'm1', model_name: 'M1',
    category: 'chat', conversation_id: 'convA', role_id: 'roleA',
    normalized: normalizeUsage('openai', { usage: { total_tokens: 120, prompt_tokens: 80, completion_tokens: 40 } }),
  };
  const r1 = l.recordUsage(input);
  const r1Again = l.recordUsage(input);
  eq(r1.usage_id, deriveUsageId('http-req-1'), 'usage_id 由 request_id 确定性派生');
  ok(r1Again.usage_id === r1.usage_id && l.getRecords().length === 1, '同 request_id 两次调用只落一条记录');
  eq(l.exportRecords().filter((e) => e.op === 'record').length, 1, 'JSONL 仅一条 record 事件');

  const missing = l.recordUsage({
    request_id: 'http-req-2', provider: 'openai', model_id: 'm1', category: 'chat',
    conversation_id: 'convA', role_id: 'roleA', normalized: null,
  });
  eq(missing.source, 'missing', 'normalized=null → source=missing');
  ok(missing.total_tokens === undefined, 'missing 的 total_tokens 为 undefined（绝非 0）');
  eq(missing.usage_available, false, 'missing 的 usage_available=false');

  let threw = false;
  try {
    l.recordUsage({
      request_id: 'http-req-3', provider: 'openai', model_id: 'm1', category: 'chat',
      normalized: { source: 'estimated', available: false, tokens: { total_tokens: 10 }, raw_usage: {} },
    });
  } catch (_) { threw = true; }
  ok(threw, 'normalized.source=estimated 缺少 estimation_method 时拒绝记账');

  const estRec = l.recordUsage({
    request_id: 'http-req-4', provider: 'openai', model_id: 'm1', category: 'chat',
    conversation_id: 'convA', role_id: 'roleA',
    normalized: { source: 'estimated', available: false, tokens: { total_tokens: 33 }, raw_usage: {}, estimation_method: 'cjk4-v1' },
  });
  eq(estRec.estimation_method, 'cjk4-v1', 'estimated 记录带 estimation_method');

  l.bindMessageToUsage(['http-req-1', 'http-req-4'], 2001, { conversation_id: 'convA', role_id: 'roleA' });
  eq(l.getRecords({ message_id: 2001 }).length, 2, 'bindMessageToUsage 精确关联多条记录');
  eq(l.getSummary().byMessage[2001], 153, '账本 byMessage 汇总与绑定一致');
  ok(l.reconcile().ok, '账本 reconcile 四恒等式偏差 0');

  l.archiveConversation('convA');
  eq(l.getSummary().global.tokens, 0, '归档会话后 global 排除其记录');
  ok(l.getSummary().archived.tokens > 0, '归档记录进 archived');
  l.unarchiveConversation('convA');
  eq(l.getSummary().global.tokens, 153, 'unarchive 恢复统计');

  const deleted = l.deleteByMessageIds([2001]);
  eq(deleted, 2, 'deleteByMessageIds 精确 tombstone 两条已绑定记录');
  eq(l.getSummary().global.tokens, 0, 'tombstone 后 global 归零');
  ok(l.reconcile().ok, '删除后对账仍为 0');

  // 重放 + 尾行损坏容忍
  const replayed = new UsageLedger(tempDir);
  eq(replayed.getSummary().global.tokens, 0, '重放 JSONL 后状态一致');
  eq(replayed.getRecords({ includeDeleted: true }).length, 3, '重放后 tombstone 记录仍可查');
  appendFileSync(replayed.ledgerPath, '{"op":"record","at":"broken\r\n');
  const tolerant = new UsageLedger(tempDir);
  eq(tolerant.getSummary().global.tokens, 0, '尾行不完整被跳过，既有事件完整重放');

  const exported = tolerant.exportRecords();
  const freshDir = mkdtempSync(join(tmpdir(), 'nianyu-usage-t01-import-'));
  try {
    const imp = new UsageLedger(freshDir);
    eq(imp.importRecords(exported).added, exported.length, '导入全部事件');
    eq(imp.importRecords(exported).added, 0, '重复导入事件幂等（added=0）');
    eq(imp.getRecords({ includeDeleted: true }).length, 3, '重复导入不产生重复记录');
    ok(imp.reconcile().ok, '导入后对账通过');
  } finally {
    rmSync(freshDir, { recursive: true, force: true });
  }

  const compacted = tolerant.compact();
  ok(existsSync(compacted.snapshotPath), 'compact 重写规范事件流成功');
  ok(tolerant.reconcile().ok, 'compact 后对账仍通过');

  // 明文账本不含任何提示词正文
  const diskText = readFileSync(tolerant.ledgerPath, 'utf8');
  ok(!diskText.includes('prompt') && !diskText.includes('SECRET'), 'JSONL 明文账本无 prompt 正文泄漏');
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}

console.log(`\n===== T01 验证结果：${pass} PASS / ${fail} FAIL =====`);
if (fail > 0) process.exit(1);
