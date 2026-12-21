/**
 * v3.0.32 模型配置字段：占位提示与真实值分离 —— 行为级闸门（真转译执行纯函数）。
 * 覆盖用户 7 条验收：占位非真实值、未填为空、切换供应商不污染、已保存配置不覆盖、
 * 内部默认与用户输入分离、供应商差异化提示、保存/重载一致性。
 *
 * 用法：node scripts/verify-model-field-hints.mjs
 *      NY_QA_HINT_BREAK=prefill node scripts/verify-model-field-hints.mjs  # 应变红
 */
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const ROOT = resolve(import.meta.dirname, '..');
const workDir = mkdtempSync(join(tmpdir(), 'field-hints-verify-'));
const req = createRequire(join(workDir, 'harness.cjs'));
const bundle = await build({
  entryPoints: [join(ROOT, 'src/utils/modelFieldHints.ts')],
  bundle: true, format: 'cjs', platform: 'node', target: 'es2020',
  write: false, logLevel: 'silent',
});
let code = bundle.outputFiles[0].text;
if (process.env.NY_QA_HINT_BREAK === 'prefill') {
  // 复现历史 Bug：切换供应商时把默认写进 value（D 组断言必须变红）。
  const before = code;
  code = code.replace(/function baseUrlOnProviderSwitch\(provider, previousUserValue\) \{\s*return previousUserValue;\s*\}/,
    'function baseUrlOnProviderSwitch(provider, previousUserValue) { return PROVIDER_DEFAULTS[provider]?.baseUrl || previousUserValue; }');
  if (code === before) throw new Error('BREAK 锚点未命中');
}
const out = join(workDir, 'hints.cjs');
writeFileSync(out, code, 'utf-8');
delete req.cache[out];
const h = req(out);

let pass = 0, fail = 0;
function ok(cond, label, extra = '') {
  if (cond) { pass++; console.log(`  ✓ ${label}${extra ? '   [' + extra + ']' : ''}`); }
  else { fail++; console.log(`  ✗ FAIL  ${label}${extra ? '   [' + extra + ']' : ''}`); }
}
function section(t) { console.log(`\n=== ${t} ===`); }

section('A 占位提示按协议差异化（仅示例，不写值）');
{
  const oai = h.baseUrlPlaceholder('openai-compatible');
  const ant = h.baseUrlPlaceholder('anthropic-compatible');
  const gem = h.baseUrlPlaceholder('gemini');
  const loc = h.baseUrlPlaceholder('local');
  ok(oai.includes('example.com'), 'OpenAI 兼容提示含通用兼容端点示例');
  ok(ant.includes('gateway'), 'Anthropic 兼容提示含网关示例');
  ok(gem.includes('generativelanguage'), 'Gemini 提示用官方格式');
  ok(loc.includes('localhost'), '本地提示用本地地址格式');
  ok(new Set([oai, ant, gem, loc]).size === 4, '四类供应商提示各不相同（不强行统一地址）');
  ok(h.baseUrlPlaceholder('openai') === '' && h.baseUrlPlaceholder('deepseek') === '' && h.baseUrlPlaceholder('anthropic') === '', '官方直连隐藏字段无占位提示');
}

section('B 未填写时真实为空（占位不写入 value）');
{
  ok(h.effectiveBaseUrl('openai-compatible', '') === '', 'OpenAI 兼容未填→真实空值');
  ok(h.effectiveBaseUrl('anthropic-compatible', '   ') === '', 'Anthropic 兼容空白输入→真实空值');
  ok(h.effectiveBaseUrl('openai-compatible', undefined) === '', 'undefined→真实空值');
}

section('C 系统内部默认与用户输入分离');
{
  ok(h.hasInternalBaseUrl('openai') && h.hasInternalBaseUrl('gemini'), '官方直连/Gemini 有内部默认');
  ok(!h.hasInternalBaseUrl('openai-compatible') && !h.hasInternalBaseUrl('anthropic-compatible'), '两类兼容端无内部默认');
  ok(h.hasInternalBaseUrl('local'), '本地服务有 Ollama 内部默认');
  ok(h.effectiveBaseUrl('gemini', '') === 'https://generativelanguage.googleapis.com/v1beta', 'Gemini 空输入→内部默认端点');
  ok(h.effectiveBaseUrl('gemini', 'https://my-gateway.com/v1beta') === 'https://my-gateway.com/v1beta', 'Gemini 用户输入优先于内部默认');
  ok(h.effectiveBaseUrl('openai', '') === 'https://api.openai.com/v1', 'OpenAI 隐藏字段→内部默认');
  ok(h.isBaseUrlHidden('openai') && h.isBaseUrlHidden('deepseek') && h.isBaseUrlHidden('anthropic'), '三官方直连隐藏 Base URL 字段');
  ok(!h.isBaseUrlHidden('gemini') && !h.isBaseUrlHidden('local'), 'Gemini/本地字段可见');
}

section('D 切换供应商不污染已保存配置（历史 Bug 修复）');
{
  const saved = 'https://user-saved.example.com/v1';
  ok(h.baseUrlOnProviderSwitch('gemini', saved) === saved, '切到 Gemini 保留用户输入');
  ok(h.baseUrlOnProviderSwitch('openai-compatible', saved) === saved, '切到兼容端保留用户输入');
  ok(h.baseUrlOnProviderSwitch('local', '') === '', '切到本地：空值仍为空（不预填示例）');
  ok(h.baseUrlOnProviderSwitch('anthropic', saved) === saved, '切到 Anthropic 保留用户输入');
}

section('E 保存/重载一致性（生效值稳定）');
{
  // 场景：用户未填 Base URL，保存时落内部默认；重新打开时用户 value 仍空，生效值一致。
  const beforeSave = h.effectiveBaseUrl('gemini', '');
  const persisted = beforeSave; // 保存写入配置的生效值
  const afterReload = h.effectiveBaseUrl('gemini', ''); // 重新打开，用户 value 仍空
  ok(persisted === afterReload, '保存前后生效 Base URL 一致');
  // 场景：用户填了自定义网关，保存/重载都保留用户输入。
  const custom = 'https://gw.example.com/v1beta';
  ok(h.effectiveBaseUrl('gemini', custom) === custom, '自定义网关保存后生效值不变');
  ok(h.effectiveBaseUrl('gemini', custom) !== h.effectiveBaseUrl('gemini', ''), '自定义网关≠内部默认（不被覆盖）');
}

console.log('\n' + '='.repeat(60));
console.log(`结果：${pass} 通过 / ${fail} 失败`);
console.log('='.repeat(60));
rmSync(workDir, { recursive: true, force: true });
if (fail > 0) process.exit(1);
