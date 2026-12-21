/**
 * v3.0.31 多行为主动调度 —— 行为级验证闸门
 * ============================================================================
 * 做法：esbuild 把**真实的** electron/nhppCore.ts + electron/activeBehaviors.ts
 * 打成 CJS（二者零 electron/fs 运行时依赖，type-only import 被擦除），直接驱动
 * 真实导出函数；所有断言基于真实状态转移结果，无生产代码测试钩子。
 *
 * 覆盖用户 15 项测试要求中的纯逻辑可测部分：
 *   独立调度 / 频率互不干扰 / 场景变化检测 / 去重 / 五态判定 / 全局协调 /
 *   冷却 / 暂停恢复(过期 pruning) / 开关关闭 / AI 异常兜底 / 角色配置隔离 /
 *   阈值评分 / 采样确定性 / 生命周期幂等。
 * 另含 BREAK 自证：改坏一个权重/阈值，闸门必须变红（证明断言有效）。
 *
 * 用法：node scripts/verify-active-behaviors.mjs
 *       NY_QA_AB_BREAK=weight node scripts/verify-active-behaviors.mjs  # 应变红
 */
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const ROOT = resolve(import.meta.dirname, '..');
const workDir = mkdtempSync(join(tmpdir(), 'ab-verify-'));
const req = createRequire(join(workDir, 'harness.cjs'));

async function bundle(entry, outName, breakMode) {
  const r = await build({
    entryPoints: [join(ROOT, entry)],
    bundle: true, format: 'cjs', platform: 'node', target: 'es2020',
    write: false, logLevel: 'silent',
  });
  let code = r.outputFiles[0].text;
  if (breakMode === 'weight') {
    // BREAK 自证：把 activityScale 倍率上界 1.8 改为 1.0，F 组「倍率边界」断言必须变红。
    if (!code.includes('0.3 + a * 1.5')) throw new Error('BREAK 锚点未命中：activityScale 源码结构已变化');
    code = code.replace('0.3 + a * 1.5', '0.3 + a * 0.7');
  }
  if (breakMode === 'threshold') {
    // BREAK 自证：场景变化阈值 0.35 改为 0.95，C 组「真场景变化」断言必须变红。
    if (!code.includes('threshold = 0.35')) throw new Error('BREAK 锚点未命中：isSceneChange 阈值结构已变化');
    code = code.replace('threshold = 0.35', 'threshold = 0.95');
  }
  const out = join(workDir, outName);
  writeFileSync(out, code, 'utf-8');
  delete req.cache[out];
  return req(out);
}

const core = await bundle('electron/nhppCore.ts', 'core.cjs');
let ab = await bundle('electron/activeBehaviors.ts', 'ab.cjs', process.env.NY_QA_AB_BREAK);

let pass = 0, fail = 0;
function ok(cond, label, extra = '') {
  if (cond) { pass++; console.log(`  ✓ ${label}${extra ? '   [' + extra + ']' : ''}`); }
  else { fail++; console.log(`  ✗ FAIL  ${label}${extra ? '   [' + extra + ']' : ''}`); }
}
function section(t) { console.log(`\n=== ${t} ===`); }

const S = (over = {}) => ({
  sceneImageEnabled: true, sceneImageActivity: 0.5,
  momentEnabled: true, momentActivity: 0.5,
  randomEventEnabled: true, randomEventActivity: 0.5,
  activeBehaviorRoles: {}, ...over,
});
const TODAY = new Date('2026-12-21T12:00:00').getTime();
const fixedRng = (seed = 42) => {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 0x100000000; };
};

// ===== A 引擎核心：采样确定性 / 分布 =====
section('A NHPP 核心（复用同一引擎）');
{
  const r1 = fixedRng(1), r2 = fixedRng(1);
  const a = core.thinningSample({ now: 0, windowMs: 3600_000, lambdaMax: 0.5, intensityAt: () => 0.5, rng: r1 });
  const b = core.thinningSample({ now: 0, windowMs: 3600_000, lambdaMax: 0.5, intensityAt: () => 0.5, rng: r2 });
  ok(a === b, '同种子采样逐位一致（确定性）', `${a}`);
  ok(a === 3600_000 || (a >= 0 && a < 3600_000), '采样落在窗口内或末端', `${a}`);
  const p0 = core.poissonSample(0, fixedRng(3));
  ok(p0 === 0, 'λ=0 泊松采样为 0');
  for (let i = 0; i < 200; i++) {
    const l = core.poissonSample(5, fixedRng(i));
    if (!Number.isInteger(l) || l < 0) { ok(false, '泊松采样非负整数', `l=${l}`); break; }
  }
  ok(true, '泊松采样 200 次均为非负整数');
  ok(core.curveAt(new Date('2026-12-21T02:00:00'), 0.3, 0.08, [12], 1.3) === 0.08, '夜间用夜间基线');
  ok(core.curveAt(new Date('2026-12-21T12:30:00'), 0.3, 0.08, [12], 1.3) > 0.3, '高峰时段有倍数加成');
  ok(core.localDate(new Date('2026-12-21T23:00:00')) === '2026-12-21', '本地日期口径');
}

// ===== B 三行为独立 tuning / 频率互不干扰 =====
section('B 三类行为独立调度');
{
  const t1 = ab.DEFAULT_TUNINGS.scene_image, t2 = ab.DEFAULT_TUNINGS.moment, t3 = ab.DEFAULT_TUNINGS.random_event;
  ok(t1.cooldownMs !== t2.cooldownMs && t2.cooldownMs !== t3.cooldownMs, '三类行为冷却各不相同');
  ok(t1.dailyLimit !== t2.dailyLimit || t2.dailyLimit !== t3.dailyLimit, '三类行为每日上限不全相同');
  ok(JSON.stringify(t1.peakHours) !== JSON.stringify(t2.peakHours), '三类行为高峰曲线不同');
  const store = ab.createBehaviorStore();
  ab.recordRecentBehavior(store, 'scene_image', 's1', TODAY);
  const gsScene = ab.checkGlobalGap(store, 'scene_image', TODAY + 60_000, t1);
  const gsMoment = ab.checkGlobalGap(store, 'moment', TODAY + 60_000, t2);
  ok(gsScene.blocked && gsMoment.blocked, '全局协调同时抑制其它行为');
  // 执行一个行为只改自己的状态
  const input = { kind: 'moment', scope: 'r1', now: TODAY, settings: S(), chance: true, intensity: 0.2 };
  ab.commitExecution(store, input, { decision: 'allow', reason: 't', intensity: 0.2, chance: true, cooldown: false, global: false }, true);
  ok(store.states.moment.dailyCount['r1|2026-12-21'] === 1, 'moment 执行写入自己每日计数');
  ok(!store.states.scene_image.dailyCount['r1|2026-12-21'], 'moment 执行不污染 scene_image 计数');
}

// ===== C 场景变化检测（区分真变化 / 普通对话） =====
section('C 场景变化检测');
{
  const d1 = ab.sceneDescriptorFromText('我们在卧室聊天，到了夜晚');
  ok(d1.location === '卧室', '提取地点');
  ok(d1.timeOfDay === '夜晚', '提取时段词');
  const d2 = ab.sceneDescriptorFromText('我们走到海边，夕阳落下');
  ok(ab.isSceneChange(d1, d2), '卧室→海边+夕阳 判定为真场景变化');
  const d3 = ab.sceneDescriptorFromText('我们在卧室聊天，到了夜晚，我笑了笑，说了一句你好');
  ok(!ab.isSceneChange(d1, d3), '仅表情/一句话不算场景变化');
  ok(ab.sceneVisualValue(d2) >= ab.sceneVisualValue({ location: '', timeOfDay: '', special: '', action: '' }), '视觉价值评分合理');
  ok(ab.sceneFingerprint(d1) !== ab.sceneFingerprint(d2), '不同场景指纹不同');
  ok(ab.sceneFingerprint(d1) === ab.sceneFingerprint(ab.sceneDescriptorFromText('卧室 夜晚')), '相似场景指纹稳定');
}

// ===== D 五态判定 / 冷却 / 频率上限 / 去重 / 开关 =====
section('D 判定与硬门禁');
{
  const store = ab.createBehaviorStore();
  const base = { kind: 'moment', scope: 'r1', now: TODAY, settings: S(), chance: true, intensity: 0.2 };
  ok(ab.evaluateOpportunity(store, base).decision === 'allow', '正常机会 allow');
  ok(ab.evaluateOpportunity(store, { ...base, chance: false }).decision === 'deny', '无机会 deny');
  ok(ab.evaluateOpportunity(store, { ...base, settings: S({ momentEnabled: false }) }).decision === 'deny', '开关关闭 deny');
  ok(ab.evaluateOpportunity(store, { ...base, insufficientContext: true }).decision === 'insufficient', '信息不足 insufficient');
  // 冷却
  store.states.moment.cooldownUntil['r1'] = TODAY + 10_000;
  const cd = ab.evaluateOpportunity(store, base);
  ok(cd.decision === 'cooldown' && cd.cooldown, '冷却中 cooldown');
  // 频率上限
  store.states.moment.cooldownUntil['r1'] = 0;
  const t = ab.resolveTuning('moment', S());
  for (let i = 0; i < t.dailyLimit; i++) store.states.moment.dailyCount[`r1|2026-12-21`] = i + 1;
  ok(ab.evaluateOpportunity(store, base).decision === 'deny', '达每日上限 deny');
  // 去重
  store.states.moment.dailyCount = {};
  ab.recordSignature(store, 'moment', 'r1', 'sig1', TODAY);
  ok(ab.evaluateOpportunity(store, { ...base, signature: 'sig1' }).decision === 'deny', '相似内容去重 deny');
  ok(ab.evaluateOpportunity(store, { ...base, signature: 'sig2' }).decision === 'allow', '不同内容可发');
  // 全局协调 defer
  ab.recordRecentBehavior(store, 'proactive_message', 'r1', TODAY);
  const g = ab.evaluateOpportunity(store, { ...base, signature: undefined });
  ok(g.decision === 'defer' && g.global && g.deferMs > 0, '全局协调 defer + 延迟时长');
  // force 绕过
  ok(ab.evaluateOpportunity(store, { ...base, force: true }).decision === 'allow', 'force 绕过冷却/全局/频率');
  // 随机事件对话中延迟
  const store2 = ab.createBehaviorStore();
  const ev = { kind: 'random_event', scope: 'g', now: TODAY, settings: S(), chance: true, intensity: 0.2, userChatting: true };
  ok(ab.evaluateOpportunity(store2, ev).decision === 'defer', '随机事件用户对话中 defer');
}

// ===== E AI 输出严格校验（异常不执行危险行为） =====
section('E AI 判定校验');
{
  ok(ab.finalizeAiVerdict(null).decision === 'insufficient', 'AI 输出缺失 → insufficient');
  ok(ab.finalizeAiVerdict({}).decision === 'insufficient', '空对象 → insufficient');
  ok(ab.finalizeAiVerdict({ decision: 'allow' }).valid === true, '合法 allow valid=true');
  ok(ab.finalizeAiVerdict({ decision: 'allow' }).decision === 'allow', '合法 allow 通过');
  ok(ab.finalizeAiVerdict({ decision: 'HACK' }).decision === 'insufficient', '非法枚举 → insufficient');
  ok(ab.finalizeAiVerdict({ decision: 'defer', reason: 'x'.repeat(500) }).reason.length <= 120, '理由截断防膨胀');
}

// ===== F 角色级配置隔离 / 主动程度 =====
section('F 角色级配置');
{
  const settings = S({ activeBehaviorRoles: { r1: { momentEnabled: false, momentActivity: 0.9 }, r2: { momentActivity: 0.1 } } });
  ok(!ab.behaviorEnabled(settings, 'moment', 'r1'), '角色 r1 关闭朋友圈');
  ok(ab.behaviorEnabled(settings, 'moment', 'r2'), '角色 r2 继承开启');
  ok(ab.activeBehaviorActivity(settings, 'moment', 'r1') === 0.9, '角色 r1 主动程度覆盖');
  ok(ab.activeBehaviorActivity(settings, 'moment', 'r2') === 0.1, '角色 r2 主动程度覆盖');
  ok(ab.activeBehaviorActivity(settings, 'moment', 'r3') === 0.5, '未配置角色用全局');
  ok(ab.activityScale(0) === 0.3 && ab.activityScale(1) === 1.8, '主动程度倍率边界');
  const tLow = ab.resolveTuning('moment', S({ momentActivity: 0 }));
  const tHigh = ab.resolveTuning('moment', S({ momentActivity: 1 }));
  ok(tHigh.baselineDay > tLow.baselineDay, '主动程度越高强度越大');
}

// ===== G 生命周期：暂停恢复 / 重启不补发 / 幂等 =====
section('G 生命周期');
{
  const s = ab.createBehaviorStore();
  const key = ab.behaviorKey('random_event', 'g1');
  s.states.random_event.candidates[key] = { key, candidateTime: TODAY - 25 * 3600_000, status: 'pending' };
  const pruned = ab.pruneStaleCandidates(s, TODAY);
  ok(pruned === 1 && s.states.random_event.candidates[key].status === 'superseded', '过期候选被 pruning 不补发');
  const before = JSON.stringify(s);
  const s2 = ab.hydrateBehaviorStore(JSON.parse(before));
  ok(JSON.stringify(s2) === before, 'hydrate 幂等（无字段丢失）');
  ok(JSON.stringify(ab.hydrateBehaviorStore(null)) === JSON.stringify(ab.createBehaviorStore()), '坏数据退化为空 store');
  ok(ab.hydrateBehaviorStore({ states: { moment: { dailyCount: { a: 1 } } } }).states.moment.dailyCount.a === 1, '逐字段合并保留已有字段');
}

// ===== H 判定日志结构化 =====
section('H 判定日志');
{
  const s = ab.createBehaviorStore();
  const input = { kind: 'scene_image', scope: 'c1', now: TODAY, settings: S(), chance: true, intensity: 0.3 };
  ab.commitExecution(s, input, { decision: 'deny', reason: '场景未变化', intensity: 0.3, chance: true, cooldown: false, global: false }, false);
  const log = ab.queryLogs(s, { behavior: 'scene_image' })[0];
  ok(log && log.behavior === 'scene_image' && log.decision === 'deny' && !log.executed, '日志含行为/判定/执行结果');
  ok(typeof log.intensity === 'number' && typeof log.reason === 'string', '日志含强度与理由');
  ok(log.chance === true, '日志记录 NHPP 机会');
}

// ===== I 行为规模与稳健性 =====
section('I 稳健性');
{
  const s = ab.createBehaviorStore();
  ok(ab.fingerprint('') === '', '空文本指纹为空');
  ok(ab.fingerprint('你好') === ab.fingerprint('你 好！'), '指纹忽略空格标点');
  let threw = false;
  try {
    ab.evaluateOpportunity(ab.createBehaviorStore(), { kind: 'moment', scope: '', now: NaN, settings: {}, chance: true, intensity: NaN });
  } catch { threw = true; }
  ok(!threw, '脏输入（NaN/空 settings）不抛异常');
  ok(core.clamp(NaN, 0, 1) === 0, 'clamp 处理 NaN');
}

console.log('\n' + '='.repeat(60));
console.log(`结果：${pass} 通过 / ${fail} 失败`);
console.log('='.repeat(60));
rmSync(workDir, { recursive: true, force: true });
if (fail > 0) process.exit(1);
