/**
 * v3.0.32 角色级主动行为配置 —— 行为级闸门（真转译执行 activeBehaviors.ts）。
 * 覆盖：U1 命名修复、继承/覆盖、频率/冷却/上限折算、角色级隔离、生命周期联动辅助。
 * 用法：node scripts/verify-active-role-config.mjs
 *      NY_QA_ROLE_BREAK=u1 node scripts/verify-active-role-config.mjs  # 应变红
 */
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const ROOT = resolve(import.meta.dirname, '..');
const workDir = mkdtempSync(join(tmpdir(), 'role-config-verify-'));
const req = createRequire(join(workDir, 'harness.cjs'));
const bundle = await build({
  entryPoints: [join(ROOT, 'electron/activeBehaviors.ts')],
  bundle: true, format: 'cjs', platform: 'node', target: 'es2020',
  write: false, logLevel: 'silent',
});
let code = bundle.outputFiles[0].text;
if (process.env.NY_QA_ROLE_BREAK === 'u1') {
  // 把 KIND_TO_FIELD 映射改回错误键（复现 U1），A/B 组断言必须变红。
  const before = code;
  code = code.replace(/scene_image: \{ enabled: ["']sceneImageEnabled["'], activity: ["']sceneImageActivity["']/, (m) => m.replace('sceneImageEnabled', 'scene_imageEnabled').replace('sceneImageActivity', 'scene_imageActivity'));
  if (code === before) throw new Error('BREAK 锚点未命中');
}
const out = join(workDir, 'ab.cjs');
writeFileSync(out, code, 'utf-8');
delete req.cache[out];
const ab = req(out);

let pass = 0, fail = 0;
function ok(cond, label, extra = '') {
  if (cond) { pass++; console.log(`  ✓ ${label}${extra ? '   [' + extra + ']' : ''}`); }
  else { fail++; console.log(`  ✗ FAIL  ${label}${extra ? '   [' + extra + ']' : ''}`); }
}
function section(t) { console.log(`\n=== ${t} ===`); }

const S = (over = {}) => ({
  sceneImageEnabled: true, sceneImageActivity: 0.4,
  momentEnabled: true, momentActivity: 0.4,
  randomEventEnabled: true, randomEventActivity: 0.4,
  activeBehaviorRoles: {}, ...over,
});

section('A U1 命名修复（显式映射表）');
{
  ok(ab.KIND_TO_FIELD.scene_image.enabled === 'sceneImageEnabled', 'scene_image → sceneImageEnabled');
  ok(ab.KIND_TO_FIELD.random_event.enabled === 'randomEventEnabled', 'random_event → randomEventEnabled');
  ok(ab.KIND_TO_FIELD.moment.enabled === 'momentEnabled', 'moment → momentEnabled');
  ok(ab.KIND_TO_FIELD.scene_image.activity === 'sceneImageActivity', 'scene_image 主动程度键正确');
}

section('B 全局开关/主动程度（修复后真正读到）');
{
  const off = S({ sceneImageEnabled: false, randomEventEnabled: false });
  ok(!ab.behaviorEnabled(off, 'scene_image'), 'scene_image 全局关闭生效（U1 修复）');
  ok(!ab.behaviorEnabled(off, 'random_event'), 'random_event 全局关闭生效（U1 修复）');
  ok(ab.behaviorEnabled(off, 'moment'), 'moment 未关闭仍开启');
  const act = S({ sceneImageActivity: 0.9, randomEventActivity: 0.1 });
  ok(ab.activeBehaviorActivity(act, 'scene_image') === 0.9, 'scene_image 主动程度读到（U1 修复）');
  ok(ab.activeBehaviorActivity(act, 'random_event') === 0.1, 'random_event 主动程度读到（U1 修复）');
}

section('C 角色级覆盖与继承（新分组结构）');
{
  const s = S({ activeBehaviorRoles: {
    r1: { moment: { enabled: false, activity: 0.9, frequency: 'high', cooldownMin: 30, dailyLimit: 2 } },
    r2: { moment: { activity: 0.1 } },
  } });
  ok(!ab.behaviorEnabled(s, 'moment', 'r1'), '角色 r1 显式关闭朋友圈');
  ok(ab.behaviorEnabled(s, 'moment', 'r2'), '角色 r2 未关闭→继承开启');
  ok(ab.activeBehaviorActivity(s, 'moment', 'r1') === 0.9, '角色 r1 主动程度覆盖');
  ok(ab.activeBehaviorActivity(s, 'moment', 'r2') === 0.1, '角色 r2 主动程度覆盖');
  ok(ab.activeBehaviorActivity(s, 'moment', 'r3') === 0.4, '未配置角色继承全局 0.4');
  ok(ab.behaviorFrequencyScale(s, 'moment', 'r1') === 1.5, 'high 频率倍率 1.5');
  ok(ab.behaviorFrequencyScale(s, 'moment', 'r2') === 1, '未配置频率倍率 1');
  ok(ab.behaviorCooldownMs(s, 'moment', 'r1') === 30 * 60_000, '角色冷却 30min 折算 ms');
  ok(ab.behaviorDailyLimit(s, 'moment', 'r1') === 2, '角色每日上限 2');
  ok(ab.behaviorDailyLimit(s, 'moment', 'r2') === undefined, '未配置上限继承');
}

section('D 旧扁平字段兼容（v3.0.31 数据）');
{
  const old = S({ activeBehaviorRoles: { r1: { momentEnabled: false, momentActivity: 0.7 } } });
  ok(!ab.behaviorEnabled(old, 'moment', 'r1'), '旧扁平 enabled 仍生效');
  ok(ab.activeBehaviorActivity(old, 'moment', 'r1') === 0.7, '旧扁平 activity 仍生效');
}

section('E 角色级参数真正参与 NHPP tuning');
{
  const base = S();
  const t0 = ab.resolveTuning('moment', base, 'r1');
  const s = S({ activeBehaviorRoles: { r1: { moment: { activity: 1, frequency: 'high', cooldownMin: 60, dailyLimit: 1 } } } });
  const t1 = ab.resolveTuning('moment', s, 'r1');
  ok(t1.baselineDay > t0.baselineDay, '角色高主动程度+high 频率→强度高于默认');
  ok(t1.cooldownMs === 60 * 60_000, '角色冷却进入 tuning');
  ok(t1.dailyLimit === 1, '角色每日上限进入 tuning');
  const t2 = ab.resolveTuning('moment', s, 'r2'); // 未配置角色
  ok(t2.baselineDay === t0.baselineDay && t2.cooldownMs === t0.cooldownMs, '未配置角色 tuning 与默认一致（隔离）');
}

section('F 全局修改只影响继承角色（覆盖角色不变）');
{
  const s1 = S();
  const s2 = S({ momentActivity: 0.9 }); // 全局改主动程度
  const inherited = { r2: {} };
  const overridden = S({ activeBehaviorRoles: { r1: { moment: { activity: 0.2 } } } });
  ok(ab.activeBehaviorActivity(s2, 'moment', 'r3') === 0.9, '继承角色跟随全局更新');
  ok(ab.activeBehaviorActivity(overridden, 'moment', 'r1') === 0.2, '覆盖角色不受全局改动影响');
}

section('G 恢复继承（删除键语义）');
{
  const withOverride = S({ activeBehaviorRoles: { r1: { moment: { activity: 0.2 } } } });
  const restored = S({ activeBehaviorRoles: { r1: {} } }); // 删除 moment 键
  ok(ab.activeBehaviorActivity(restored, 'moment', 'r1') === 0.4, '删除覆盖键→恢复继承全局');
  ok(ab.activeBehaviorActivity(withOverride, 'moment', 'r1') === 0.2, '覆盖时保持角色值');
}

console.log('\n' + '='.repeat(60));
console.log(`结果：${pass} 通过 / ${fail} 失败`);
console.log('='.repeat(60));
rmSync(workDir, { recursive: true, force: true });
if (fail > 0) process.exit(1);
