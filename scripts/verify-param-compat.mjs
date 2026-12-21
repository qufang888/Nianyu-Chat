/**
 * v3.0.32 参数兼容映射 —— 行为级闸门（真转译执行纯函数）。
 * 用法：node scripts/verify-param-compat.mjs
 */
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const ROOT = resolve(import.meta.dirname, '..');
const workDir = mkdtempSync(join(tmpdir(), 'param-compat-verify-'));
const req = createRequire(join(workDir, 'harness.cjs'));
const bundle = await build({
  entryPoints: [join(ROOT, 'electron/paramCompat.ts')],
  bundle: true, format: 'cjs', platform: 'node', target: 'es2020',
  write: false, logLevel: 'silent',
});
const out = join(workDir, 'pc.cjs');
writeFileSync(out, bundle.outputFiles[0].text, 'utf-8');
delete req.cache[out];
const pc = req(out);

let pass = 0, fail = 0;
function ok(cond, label, extra = '') {
  if (cond) { pass++; console.log(`  ✓ ${label}${extra ? '   [' + extra + ']' : ''}`); }
  else { fail++; console.log(`  ✗ FAIL  ${label}${extra ? '   [' + extra + ']' : ''}`); }
}
function section(t) { console.log(`\n=== ${t} ===`); }

section('A max_tokens 三变体（默认保持基线）');
{
  const b1 = pc.applyMaxTokens({}, 100, { protocol: 'openai' });
  ok(b1.max_tokens === 100 && !b1.max_completion_tokens, '默认写 max_tokens（基线不变）');
  const b2 = pc.applyMaxTokens({}, 100, { protocol: 'openai', maxTokenVariant: 'completion' });
  ok(b2.max_completion_tokens === 100 && !b2.max_tokens, 'completion 变体写 max_completion_tokens');
  const b3 = pc.applyMaxTokens({}, 100, { protocol: 'openai', maxTokenVariant: 'output' });
  ok(b3.max_output_tokens === 100 && !b3.max_tokens, 'output 变体写 max_output_tokens');
}

section('B reasoning 单写法（避免严格网关整体 400）');
{
  const b1 = pc.applyReasoning({}, 'high', { protocol: 'openai', reasoningStyle: 'reasoning_effort' });
  ok(b1.reasoning_effort === 'high' && Object.keys(b1).length === 1, 'reasoning_effort 单参数');
  const b2 = pc.applyReasoning({}, 'medium', { protocol: 'openai', reasoningStyle: 'thinking' });
  ok(b2.thinking && b2.thinking.budget_tokens === 512 && !b2.reasoning_effort, 'thinking 变体单参数');
  const b3 = pc.applyReasoning({}, 'low', { protocol: 'openai', reasoningStyle: 'enable_thinking' });
  ok(b3.enable_thinking === true && !b3.reasoning_effort, 'enable_thinking 变体');
  ok(Object.keys(pc.applyReasoning({}, 'high', { protocol: 'openai' })).length === 0, '未声明风格不写 reasoning');
  ok(Object.keys(pc.applyReasoning({}, 'off', { protocol: 'openai', reasoningStyle: 'reasoning_effort' })).length === 0, 'off 不写');
}

section('C 采样参数（0 是有效值，undefined 不写）');
{
  const b = pc.applySampling({}, { temperature: 0, topP: 0, topK: 0, frequencyPenalty: 0, presencePenalty: 0, seed: 42, stop: '\n' });
  ok(b.temperature === 0 && b.top_p === 0 && b.frequency_penalty === 0 && b.presence_penalty === 0, '0 值全部写入');
  ok(b.top_k === undefined, 'topK=0 不写（关闭语义）');
  ok(b.seed === 42 && b.stop === '\n', 'seed/stop 写入');
  const b2 = pc.applySampling({}, {});
  ok(Object.keys(b2).length === 0, '未提供参数不写任何字段');
}

section('D 协议族参数过滤（不误伤其它协议）');
{
  const body = { model: 'x', messages: [], reasoning_effort: 'low', response_format: {}, frequency_penalty: 0, seed: 1, tool_choice: 'auto' };
  const anth = pc.filterByProtocol(body, 'anthropic');
  ok(anth.reasoning_effort === undefined && anth.response_format === undefined && anth.frequency_penalty === undefined && anth.seed === undefined, 'Anthropic 剔除不支持参数');
  ok(anth.model === 'x' && anth.messages && anth.tool_choice === 'auto', 'Anthropic 保留核心字段与 tool_choice');
  const gem = pc.filterByProtocol(body, 'gemini');
  ok(gem.reasoning_effort === undefined && gem.tool_choice === undefined, 'Gemini 剔除不支持参数');
  const oai = pc.filterByProtocol(body, 'openai');
  ok(oai.response_format && oai.reasoning_effort, 'OpenAI 参数保留');
  ok(body.reasoning_effort === 'low', '过滤不修改原对象');
}

section('E JSON Mode 键映射');
{
  const oai = pc.applyJsonMode({}, 'openai');
  ok(oai.response_format.type === 'json_object', 'OpenAI json_object');
  const schema = { name: 'x', schema: { type: 'object' } };
  const oai2 = pc.applyJsonMode({}, 'openai', schema);
  ok(oai2.response_format.type === 'json_schema', 'OpenAI json_schema');
  const gem = pc.applyJsonMode({}, 'gemini');
  ok(gem.generationConfig.responseMimeType === 'application/json', 'Gemini responseMimeType');
  const anth = pc.applyJsonMode({}, 'anthropic');
  ok(Object.keys(anth).length === 0, 'Anthropic 无原生 JSON Mode，保持不动');
}

section('F 供应商归类（新增供应商复用协议族）');
{
  ok(pc.protocolOf('openai') === 'openai' && pc.protocolOf('deepseek') === 'openai', 'OpenAI 兼容族归类');
  ok(pc.protocolOf('moonshot') === 'openai', '未知供应商默认 OpenAI 兼容（兜底不变）');
  ok(pc.protocolOf('anthropic-compatible') === 'anthropic', 'Anthropic 兼容族归类');
  ok(pc.protocolOf('gemini') === 'gemini', 'Gemini 归类');
  ok(pc.canSendParam('supported') === true && pc.canSendParam('unknown') === false && pc.canSendParam('not-testable') === false, '未知/暂不可检测不下发参数');
}

console.log('\n' + '='.repeat(60));
console.log(`结果：${pass} 通过 / ${fail} 失败`);
console.log('='.repeat(60));
rmSync(workDir, { recursive: true, force: true });
if (fail > 0) process.exit(1);
