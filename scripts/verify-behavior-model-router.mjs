/**
 * v3.0.32 主动行为模型路由 —— 行为级闸门（真转译执行纯函数）。
 * 用法：node scripts/verify-behavior-model-router.mjs
 *      NY_QA_ROUTER_BREAK=priority node scripts/verify-behavior-model-router.mjs  # 应变红
 */
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const ROOT = resolve(import.meta.dirname, '..');
const workDir = mkdtempSync(join(tmpdir(), 'behavior-router-verify-'));
const req = createRequire(join(workDir, 'harness.cjs'));
const bundle = await build({
  entryPoints: [join(ROOT, 'electron/behaviorModelRouter.ts')],
  bundle: true, format: 'cjs', platform: 'node', target: 'es2020',
  write: false, logLevel: 'silent',
});
let code = bundle.outputFiles[0].text;
if (process.env.NY_QA_ROUTER_BREAK === 'priority') {
  // 破坏降级链：移除全局默认降级，断言必须变红。
  const before = code;
  code = code.replace("{ id: settings.defaultModel, source: 'fallback-default' },", '');
  if (code === before) throw new Error('BREAK 锚点未命中');
}
const out = join(workDir, 'router.cjs');
writeFileSync(out, code, 'utf-8');
delete req.cache[out];
const m = req(out);

let pass = 0, fail = 0;
function ok(cond, label, extra = '') {
  if (cond) { pass++; console.log(`  ✓ ${label}${extra ? '   [' + extra + ']' : ''}`); }
  else { fail++; console.log(`  ✗ FAIL  ${label}${extra ? '   [' + extra + ']' : ''}`); }
}
function section(t) { console.log(`\n=== ${t} ===`); }

const models = (ids = ['m-default', 'm-light', 'm-vision', 'm-role']) => ids.map((id) => ({ id, enabled: true, name: id }));
const S = (over = {}) => ({
  defaultModel: 'm-default', models: models(), activeBehaviorRoles: {},
  activeBehaviorModels: {
    sceneImage: { mode: 'systemDefault' }, moment: { mode: 'systemDefault' }, randomEvent: { mode: 'systemDefault' },
  }, ...over,
});

section('A 默认跟随系统模型');
{
  const r = m.resolveBehaviorModel('moment', S());
  ok(r.kind === 'model' && r.modelId === 'm-default' && r.source === 'global-systemDefault' && !r.degraded, '全局默认→系统默认模型');
  const r2 = m.resolveBehaviorModel('sceneImage', S());
  ok(r2.modelId === 'm-default' && !r2.degraded, '场景生图默认跟随系统');
}

section('B 全局指定模型');
{
  const s = S({ activeBehaviorModels: { sceneImage: { mode: 'custom', modelId: 'm-vision' }, moment: { mode: 'custom', modelId: 'm-light' }, randomEvent: { mode: 'systemDefault' } } });
  ok(m.resolveBehaviorModel('sceneImage', s).modelId === 'm-vision', '场景生图指定模型');
  ok(m.resolveBehaviorModel('moment', s).modelId === 'm-light', '朋友圈指定模型');
  ok(m.resolveBehaviorModel('randomEvent', s).modelId === 'm-default', '随机事件仍跟随默认');
  ok(m.resolveBehaviorModel('sceneImage', s).modelId !== m.resolveBehaviorModel('moment', s).modelId, '三行为可用不同模型');
}

section('C 角色级覆盖优先级');
{
  const s = S({
    activeBehaviorModels: { sceneImage: { mode: 'systemDefault' }, moment: { mode: 'custom', modelId: 'm-light' }, randomEvent: { mode: 'systemDefault' } },
    activeBehaviorRoles: { r1: { moment: { model: { mode: 'custom', modelId: 'm-vision' } } } },
  });
  const r = m.resolveBehaviorModel('moment', s, 'r1');
  ok(r.modelId === 'm-vision' && r.source === 'role-custom' && !r.degraded, '角色 custom 优先于全局 custom');
  const r2 = m.resolveBehaviorModel('moment', s, 'r2');
  ok(r2.modelId === 'm-light' && r2.source === 'global-custom', '未覆盖角色用全局 custom');
  const s2 = S({ activeBehaviorRoles: { r1: { moment: { model: { mode: 'systemDefault' } } } } });
  const r3 = m.resolveBehaviorModel('moment', s2, 'r1', 'm-role');
  ok(r3.modelId === 'm-default' && r3.source === 'role-systemDefault', '角色 systemDefault 优先于全局 custom');
}

section('D 降级链与安全跳过');
{
  const s = S({ activeBehaviorModels: { moment: { mode: 'custom', modelId: 'm-deleted' } } });
  const r = m.resolveBehaviorModel('moment', s, 'r1', 'm-role');
  ok(r.kind === 'model' && r.modelId === 'm-default' && r.degraded && /降级/.test(r.reason), '指定模型失效→降级全局默认');
  const s2 = S({ defaultModel: 'm-gone', activeBehaviorModels: { moment: { mode: 'custom', modelId: 'm-deleted' } }, models: models(['m-role']) });
  const r2 = m.resolveBehaviorModel('moment', s2, 'r1', 'm-role');
  ok(r2.kind === 'model' && r2.modelId === 'm-role' && r2.degraded, '全局默认也失效→降级角色绑定');
  const s3 = S({ defaultModel: 'm-gone', activeBehaviorModels: { moment: { mode: 'custom', modelId: 'm-deleted' } }, models: [] });
  const r3 = m.resolveBehaviorModel('moment', s3, 'r1', 'm-gone2');
  ok(r3.kind === 'skip' && /安全跳过/.test(r3.reason) && r3.degraded, '全部不可用→安全跳过（不伪造）');
}

section('E 能力/可用性回调与禁用模型');
{
  const s = S({ models: [...models(), { id: 'm-disabled', enabled: false }] });
  ok(!m.modelAvailable(s, 'm-disabled'), '禁用模型判不可用');
  ok(!m.modelAvailable(s, 'm-notexist'), '不存在模型判不可用');
  ok(m.modelAvailable(s, 'm-default'), '启用模型可用');
  const s2 = S({ activeBehaviorModels: { moment: { mode: 'custom', modelId: 'm-light' } } });
  const r = m.resolveBehaviorModel('moment', s2, undefined, undefined, (id) => id !== 'm-light'); // 能力不匹配
  ok(r.degraded && r.modelId === 'm-default', '能力不匹配触发降级');
}

section('F 旧配置兼容（无 activeBehaviorModels）');
{
  const old = { defaultModel: 'm-default', models: models(), activeBehaviorRoles: {} };
  const r = m.resolveBehaviorModel('moment', old);
  ok(r.kind === 'model' && r.modelId === 'm-default' && !r.degraded, '旧配置无路由字段→走系统默认');
}

console.log('\n' + '='.repeat(60));
console.log(`结果：${pass} 通过 / ${fail} 失败`);
console.log('='.repeat(60));
rmSync(workDir, { recursive: true, force: true });
if (fail > 0) process.exit(1);
