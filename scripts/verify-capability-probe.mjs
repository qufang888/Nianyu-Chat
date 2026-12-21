/**
 * v3.0.32 能力探针纯函数核心 —— 行为级闸门
 * esbuild 打包真实 electron/capabilityProbe.ts（零运行时依赖），真跑导出函数。
 * 断言基于真实返回值，非字符串检查。
 *
 * 用法：node scripts/verify-capability-probe.mjs
 *      NY_QA_CAP_BREAK=state node scripts/verify-capability-probe.mjs  # 应变红
 */
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const ROOT = resolve(import.meta.dirname, '..');
const workDir = mkdtempSync(join(tmpdir(), 'cap-probe-verify-'));
const req = createRequire(join(workDir, 'harness.cjs'));
const bundle = await build({
  entryPoints: [join(ROOT, 'electron/capabilityProbe.ts')],
  bundle: true, format: 'cjs', platform: 'node', target: 'es2020',
  write: false, logLevel: 'silent',
});
let code = bundle.outputFiles[0].text;
if (process.env.NY_QA_CAP_BREAK === 'state') {
  if (!code.includes("if (layers.includes('unsupported')) return 'unsupported'")) throw new Error('BREAK 锚点未命中');
  code = code.replace("if (layers.includes('unsupported')) return 'unsupported';", "if (layers.includes('unsupported')) return 'supported';");
}
const out = join(workDir, 'cap.cjs');
writeFileSync(out, code, 'utf-8');
delete req.cache[out];
const cap = req(out);

let pass = 0, fail = 0;
function ok(cond, label, extra = '') {
  if (cond) { pass++; console.log(`  ✓ ${label}${extra ? '   [' + extra + ']' : ''}`); }
  else { fail++; console.log(`  ✗ FAIL  ${label}${extra ? '   [' + extra + ']' : ''}`); }
}
function section(t) { console.log(`\n=== ${t} ===`); }

// A 注册表与分批
section('A 能力维度注册表与分批');
{
  ok(cap.CAPABILITY_REGISTRY.length >= 30, '维度覆盖 30+', `${cap.CAPABILITY_REGISTRY.length}`);
  const quick = cap.capsForScope('quick');
  const standard = cap.capsForScope('standard');
  const deep = cap.capsForScope('deep');
  ok(quick.length > 0 && quick.length < standard.length && standard.length < deep.length, '三档维度递增', `${quick.length}/${standard.length}/${deep.length}`);
  ok(!quick.includes('embedding') && deep.includes('embedding'), 'Embedding 在 deep 档');
  ok(cap.costlyCaps().includes('imageGen') && cap.costlyCaps().includes('tts'), '费用副作用能力列入 costly');
  ok(!cap.capsForScope('deep').includes('imageGen'), 'deep 档默认不含付费生图（需二次确认）');
  ok(cap.capDef('images') && cap.capDef('images').scope === 'standard', '旧 images 维度在 standard 档');
}

// B 四态与三层
section('B 四态与三层能力');
{
  ok(cap.combineState({ modelCapability: 'supported', interfaceExposure: 'supported', configTunable: 'supported' }) === 'supported', '三层全支持→支持');
  ok(cap.combineState({ modelCapability: 'supported', interfaceExposure: 'unsupported', configTunable: 'supported' }) === 'unsupported', '任一层不支持→不支持');
  ok(cap.combineState({ modelCapability: 'supported', interfaceExposure: 'unknown', configTunable: 'supported' }) === 'unknown', '任一层未知→未知');
  ok(cap.combineState({ modelCapability: 'supported', interfaceExposure: 'not-testable', configTunable: 'supported' }) === 'not-testable', '任一层暂不可检测→not-testable');
  ok(cap.combineState({}) === 'unknown', '无层信息→未知');
  const meta = cap.metaFromLayers({ modelCapability: 'supported', interfaceExposure: 'supported', configTunable: 'unknown' }, 'measured', 'high', 'reason');
  ok(meta.state === 'unknown' && meta.source === 'measured' && meta.confidence === 'high' && meta.reason === 'reason', 'metaFromLayers 合成正确');
}

// C 来源优先级与名字 hint
section('C 来源优先级（名字不作依据）');
{
  ok(cap.sourceOutranks('measured', 'metadata'), '实测优先于元数据');
  ok(cap.sourceOutranks('metadata', 'declared'), '元数据优先于声明');
  ok(cap.sourceOutranks('declared', 'none'), '声明优先于无');
  ok(!cap.sourceOutranks('declared', 'measured'), '声明不优先于实测');
  const hint = cap.nameHintMeta(true);
  ok(hint.state === 'unknown' && hint.source === 'declared', '名字暗示只给 unknown，不冒充支持');
  ok(cap.nameHintMeta(false).state === 'unknown', '名字否定也不判不支持');
}

// D 失败分类（错误不冒充不支持）
section('D 失败分类');
{
  ok(cap.classifyProbeFailure(401) === 'auth', '401=鉴权失败');
  ok(cap.classifyProbeFailure(403) === 'auth', '403=鉴权失败');
  ok(cap.classifyProbeFailure(429) === 'quota', '429=额度不足');
  ok(cap.classifyProbeFailure(504) === 'timeout', '504=超时');
  ok(cap.classifyProbeFailure(500) === 'network', '500=网络错误');
  ok(cap.classifyProbeFailure(0) === 'network', '0=网络错误');
  ok(cap.classifyProbeFailure(404) === 'interface-not-open', '404=接口未开放');
  ok(cap.classifyProbeFailure(400, 'Unrecognized request argument: foo') === 'param-incompatible', '400 参数不兼容');
  ok(cap.failureToState('auth') === 'unknown', '鉴权失败→未知（不是不支持）');
  ok(cap.failureToState('quota') === 'unknown', '额度不足→未知');
  ok(cap.failureToState('network') === 'unknown', '网络错误→未知');
  ok(cap.failureToState('model-unsupported') === 'unsupported', '明确不支持→不支持');
  ok(/鉴权/.test(cap.failureReason('auth')), '失败有可读理由');
}

// E 缓存键与身份变化
section('E 缓存键与身份隔离');
{
  const id = { provider: 'openai', model: 'gpt-4', baseUrl: 'https://api.x.com/v1/', apiKey: 'sk-abcdef123456' };
  const k1 = cap.cacheKey(id);
  ok(k1 === cap.cacheKey({ ...id, baseUrl: 'https://api.x.com/v1' }), '尾斜杠归一：缓存键一致');
  ok(!k1.includes('sk-abcdef'), '缓存键不含 API Key 原文');
  ok(cap.cacheKey({ ...id, model: 'gpt-3.5' }) !== k1, '模型变化→缓存键变化');
  ok(cap.identityChanged(id, { ...id, provider: 'deepseek' }), '供应商变化→缓存失效');
  ok(cap.identityChanged(id, { ...id, apiKey: 'sk-other999' }), 'Key 变化→缓存失效');
  ok(!cap.identityChanged(id, { ...id }), '相同身份→不失效');
  ok(cap.keyFingerprint('') === 'none', '空 Key 指纹');
  ok(cap.normalizeBaseUrl('HTTPS://API.X.COM/v1/') === 'https://api.x.com/v1', 'baseUrl 归一化（host 小写）');
}

// F 维度级合并与 TTL
section('F 维度级合并与 TTL');
{
  const now = 1000000;
  const m1 = cap.metaFromLayers({ modelCapability: 'supported' }, 'measured', 'high');
  const m2 = cap.unknownMeta('未测');
  const snap = cap.mergeSnapshot(undefined, { images: m1 }, now, 1000, 'standard');
  ok(snap.meta.images.state === 'supported' && snap.updatedAt === now, '首次快照写入');
  ok(cap.isCacheFresh(snap, now + 999, 1000), 'TTL 内新鲜');
  ok(!cap.isCacheFresh(snap, now + 1001, 1000), 'TTL 外过期');
  const merged = cap.mergeSnapshot(snap, { tools: m2 }, now + 10, 1000, 'deep');
  ok(merged.meta.images.state === 'supported' && merged.meta.tools.state === 'unknown', '维度级合并：新维度覆盖，旧维度保留');
  const expired = cap.mergeSnapshot(snap, { tools: m2 }, now + 5000, 1000, 'deep');
  ok(!expired.meta.images, '过期后旧维度被清除，不污染');
  ok(cap.unknownMeta().state === 'unknown' && cap.notTestableMeta('x').state === 'not-testable', '未知/暂不可检测元信息');
}

console.log('\n' + '='.repeat(60));
console.log(`结果：${pass} 通过 / ${fail} 失败`);
console.log('='.repeat(60));
rmSync(workDir, { recursive: true, force: true });
if (fail > 0) process.exit(1);
