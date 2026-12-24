/**
 * 念语 v3.0.31 多行为主动调度引擎（纯模块，无 electron / 无 fs / 无全局状态）。
 * ============================================================================
 * 目标：在现有 NHPP 引擎（proactive.ts）之上，扩展为「多类型主动行为调度系统」：
 *   - 时间调度：NHPP 产生触发机会（复用 nhppCore.thinningSample，同一引擎核心）；
 *   - 内容判定：各功能独立做业务判定（场景变化 / 朋友圈内容价值 / 随机事件合理性）；
 *   - 执行控制：allow / deny / defer / insufficient / cooldown；
 *   - 状态记录：候选、冷却、每日计数、去重签名、全局协调、判定日志。
 *
 * 隔离契约：
 *   - 不 import main.ts / proactive.ts 的运行时状态；store 由调用方注入并持久化；
 *   - 三类行为各有独立 tuning（强度曲线 / 冷却 / 频率上限 / 疲劳），绝不共享一个概率；
 *   - 聊天主动消息 NHPP 的行为**零改动**；本模块只新增，不改写其 store 或心跳。
 *
 * QA 可 transpileModule + new Function 直接真跑本文件全部导出函数（零运行时依赖）。
 */
import type { AppSettings } from '../src/types';
import { clamp, curveAt, localDate, thinningSample } from './nhppCore';
import { isProtectedRoleId } from '../src/builtinIds';

// ===== 行为类型与判定结果 =====
export type BehaviorKind = 'scene_image' | 'moment' | 'random_event';
export const ALL_BEHAVIORS: readonly BehaviorKind[] = ['scene_image', 'moment', 'random_event'];

/** 与需求 §7 判定结果一一对应：允许 / 不允许 / 延迟 / 信息不足 / 冷却中。 */
export type BehaviorDecision = 'allow' | 'deny' | 'defer' | 'insufficient' | 'cooldown';

// ===== 独立调度参数（每行为一套，不共享简单概率）=====
export interface BehaviorTuning {
  kind: BehaviorKind;
  /** 白天基线强度（次/小时）。 */
  baselineDay: number;
  /** 夜间基线强度（次/小时）。 */
  baselineNight: number;
  /** 高峰小时（整点起，峰宽 1 小时）。 */
  peakHours: number[];
  /** 高峰倍数。 */
  peakMultiplier: number;
  /** 触发后独立冷却（ms）。 */
  cooldownMs: number;
  /** 每 scope 每日频率上限（0=无限）。 */
  dailyLimit: number;
  /** thinning 前向采样窗口（ms）。 */
  sampleWindowMs: number;
  /** 疲劳衰减系数：exp(-decay × 近窗口已执行数)。 */
  fatigueDecay: number;
  /** 疲劳窗口（ms）。 */
  fatigueWindowMs: number;
  /** 全局协调最小间隔基数（ms）：距任意上一个主动行为。 */
  globalGapMs: number;
}

/** 默认 tuning——三类行为参数各不相同（硬编码，登记 硬编码清单.md）。 */
export const DEFAULT_TUNINGS: Record<BehaviorKind, BehaviorTuning> = {
  scene_image: {
    kind: 'scene_image',
    baselineDay: 0.30, baselineNight: 0.08,
    peakHours: [12, 18, 20], peakMultiplier: 1.3,
    cooldownMs: 10 * 60_000, dailyLimit: 6,
    sampleWindowMs: 2 * 3600_000, fatigueDecay: 0.5, fatigueWindowMs: 6 * 3600_000,
    globalGapMs: 3 * 60_000,
  },
  moment: {
    kind: 'moment',
    baselineDay: 0.18, baselineNight: 0.05,
    peakHours: [8, 12, 19, 22], peakMultiplier: 1.4,
    cooldownMs: 45 * 60_000, dailyLimit: 3,
    sampleWindowMs: 3 * 3600_000, fatigueDecay: 0.7, fatigueWindowMs: 12 * 3600_000,
    globalGapMs: 8 * 60_000,
  },
  random_event: {
    kind: 'random_event',
    baselineDay: 0.22, baselineNight: 0.04,
    peakHours: [10, 15, 20], peakMultiplier: 1.25,
    cooldownMs: 25 * 60_000, dailyLimit: 5,
    sampleWindowMs: 2 * 3600_000, fatigueDecay: 0.6, fatigueWindowMs: 8 * 3600_000,
    globalGapMs: 5 * 60_000,
  },
};

/** 行为优先级（全局协调：高优先级可挤掉低优先级，低优先级被高优先级压制）。 */
export const BEHAVIOR_PRIORITY: Record<BehaviorKind, number> = {
  scene_image: 1, moment: 2, random_event: 3,
};

// ===== 数据结构 =====
export interface BehaviorCandidate {
  key: string;                 // `${kind}:${scope}`
  candidateTime: number;
  status: 'pending' | 'sent' | 'skipped' | 'superseded' | 'deferred';
  reason?: string;
}
export interface BehaviorState {
  candidates: Record<string, BehaviorCandidate>;
  dailyCount: Record<string, number>;            // `${scope}|${YYYY-MM-DD}` -> count
  lastExecutedAt: Record<string, number>;        // scope -> ts
  cooldownUntil: Record<string, number>;         // scope -> ts
  recentSignatures: Record<string, Array<{ sig: string; at: number }>>; // scope -> 去重清单
}
export interface DecisionLog {
  behavior: BehaviorKind;
  at: number;
  chance: boolean;             // NHPP 是否产生机会（事件驱动为 false）
  intensity: number;           // 当前强度（次/小时）
  aiParticipated: boolean;     // AI 是否参与内容判定
  decision: BehaviorDecision;
  reason: string;              // 判定摘要（不含正文/敏感内容）
  cooldown: boolean;           // 是否受冷却影响
  global: boolean;             // 是否受全局协调影响
  executed: boolean;           // 最终是否执行成功
}
export interface RecentBehavior {
  behavior: BehaviorKind | 'proactive_message'; // 兼容记录聊天主动消息
  scope: string;
  at: number;
  priority: number;
}
export interface BehaviorStore {
  version: 1;
  states: Record<BehaviorKind, BehaviorState>;
  logs: DecisionLog[];                 // 滚动保留 LOG_KEEP 条
  recentBehaviors: RecentBehavior[];   // 全局协调滚动窗口
}

export const LOG_KEEP = 200;
export const RECENT_KEEP = 60;
export const DEDUP_WINDOW_MS = 6 * 3600_000;   // 去重签名窗口（6h）
export const DEDUP_KEEP_PER_SCOPE = 40;

function emptyState(): BehaviorState {
  return { candidates: {}, dailyCount: {}, lastExecutedAt: {}, cooldownUntil: {}, recentSignatures: {} };
}
export function createBehaviorStore(): BehaviorStore {
  return {
    version: 1,
    states: { scene_image: emptyState(), moment: emptyState(), random_event: emptyState() },
    logs: [],
    recentBehaviors: [],
  };
}

/** 幂等兼容加载：逐字段合并，坏数据退化为默认空结构，不丢已有字段。 */
export function hydrateBehaviorStore(raw: unknown): BehaviorStore {
  const base = createBehaviorStore();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<BehaviorStore>;
  const hydrateState = (s: unknown): BehaviorState => {
    const d = emptyState();
    if (!s || typeof s !== 'object') return d;
    const x = s as Partial<BehaviorState>;
    return {
      candidates: x.candidates && typeof x.candidates === 'object' ? x.candidates : d.candidates,
      dailyCount: x.dailyCount && typeof x.dailyCount === 'object' ? x.dailyCount : d.dailyCount,
      lastExecutedAt: x.lastExecutedAt && typeof x.lastExecutedAt === 'object' ? x.lastExecutedAt : d.lastExecutedAt,
      cooldownUntil: x.cooldownUntil && typeof x.cooldownUntil === 'object' ? x.cooldownUntil : d.cooldownUntil,
      recentSignatures: x.recentSignatures && typeof x.recentSignatures === 'object' ? x.recentSignatures : d.recentSignatures,
    };
  };
  const states = (r.states || {}) as Partial<Record<BehaviorKind, unknown>>;
  return {
    version: 1,
    states: {
      scene_image: hydrateState(states.scene_image),
      moment: hydrateState(states.moment),
      random_event: hydrateState(states.random_event),
    },
    logs: Array.isArray(r.logs) ? r.logs.slice(-LOG_KEEP) : [],
    recentBehaviors: Array.isArray(r.recentBehaviors) ? r.recentBehaviors.slice(-RECENT_KEEP) : [],
  };
}

// ===== 参数解析：用户只看到「主动程度」0~1，不暴露 NHPP 数学参数 =====
/** 主动程度（0~1）→ 强度倍率（0.3~1.8），线性钳制。 */
export function activityScale(activity: number): number {
  const a = clamp(Number(activity) || 0, 0, 1);
  return 0.3 + a * 1.5;
}

/** 解析某行为最终 tuning：默认参数 × 主动程度 × 频率，角色级可覆盖冷却/上限。真正参与 NHPP 计算。 */
export function resolveTuning(kind: BehaviorKind, settings: AppSettings, roleId?: string): BehaviorTuning {
  const t = { ...DEFAULT_TUNINGS[kind] };
  const scale = activityScale(activeBehaviorActivity(settings, kind, roleId)) * behaviorFrequencyScale(settings, kind, roleId);
  t.baselineDay = t.baselineDay * scale;
  t.baselineNight = t.baselineNight * scale;
  const cd = behaviorCooldownMs(settings, kind, roleId);
  if (cd !== undefined) t.cooldownMs = cd;
  const dl = behaviorDailyLimit(settings, kind, roleId);
  if (dl !== undefined) t.dailyLimit = dl;
  return t;
}

/**
 * v3.0.32：行为类型 → 全局设置字段名 的**显式映射表**。
 * 修复 v3.0.31 的 U1 缺陷：BehaviorKind 是 snake_case（scene_image/random_event），
 * 而设置字段是 camelCase（sceneImageEnabled/randomEventEnabled），裸模板 `${kind}Enabled`
 * 会拼出不存在的键，导致这两个行为的开关/主动程度读不到真实值。禁止再用裸模板拼接。
 */
export const KIND_TO_FIELD: Record<BehaviorKind, { enabled: string; activity: string; key: 'sceneImage' | 'moment' | 'randomEvent' }> = {
  scene_image: { enabled: 'sceneImageEnabled', activity: 'sceneImageActivity', key: 'sceneImage' },
  moment: { enabled: 'momentEnabled', activity: 'momentActivity', key: 'moment' },
  random_event: { enabled: 'randomEventEnabled', activity: 'randomEventActivity', key: 'randomEvent' },
};

/** 读取角色级分组覆盖（新结构），兼容旧扁平字段。 */
function roleOverride(settings: AppSettings, kind: BehaviorKind, roleId?: string): Record<string, unknown> | undefined {
  if (!roleId) return undefined;
  const ro = settings.activeBehaviorRoles?.[roleId];
  if (!ro) return undefined;
  const field = KIND_TO_FIELD[kind];
  const grouped = (ro as Record<string, any>)[field.key];
  // 新分组结构优先；否则回退旧扁平字段（v3.0.31 数据）。
  if (grouped && typeof grouped === 'object') return grouped as Record<string, unknown>;
  return ro as Record<string, unknown>;
}

/** 读取主动程度（0~1），角色级覆盖优先（新 grouped.activity 或旧 xxxActivity）。 */
export function activeBehaviorActivity(settings: AppSettings, kind: BehaviorKind, roleId?: string): number {
  const global = activeBehaviorActivityGlobal(settings, kind);
  const ro = roleOverride(settings, kind, roleId);
  if (!ro) return global;
  const grouped = settings.activeBehaviorRoles?.[roleId || ''] as Record<string, any> | undefined;
  const isGrouped = !!(grouped && grouped[KIND_TO_FIELD[kind].key] && typeof grouped[KIND_TO_FIELD[kind].key] === 'object');
  const v = isGrouped ? ro.activity : ro[KIND_TO_FIELD[kind].activity];
  return typeof v === 'number' ? clamp(v, 0, 1) : global;
}
function activeBehaviorActivityGlobal(settings: AppSettings, kind: BehaviorKind): number {
  const key = KIND_TO_FIELD[kind].activity as keyof AppSettings;
  const v = settings[key] as unknown;
  return typeof v === 'number' ? clamp(v, 0, 1) : 0.4; // 与 DEFAULT_SETTINGS 一致
}

/** 行为总开关：全局开关 + 角色级开关（角色级显式 false 才关闭）。 */
export function behaviorEnabled(settings: AppSettings, kind: BehaviorKind, roleId?: string): boolean {
  if (roleId && isProtectedRoleId(roleId)) return false; // T03 内置卡（小念）禁用主动行为
  const globalKey = KIND_TO_FIELD[kind].enabled as keyof AppSettings;
  const g = settings[globalKey] as unknown;
  if (g === false) return false; // 缺省视为开（老用户平滑升级）
  const ro = roleOverride(settings, kind, roleId);
  if (!ro) return true;
  const grouped = settings.activeBehaviorRoles?.[roleId || ''] as Record<string, any> | undefined;
  const isGrouped = !!(grouped && grouped[KIND_TO_FIELD[kind].key] && typeof grouped[KIND_TO_FIELD[kind].key] === 'object');
  const v = isGrouped ? ro.enabled : ro[KIND_TO_FIELD[kind].enabled];
  return v !== false;
}

/** 角色级频率→强度倍率（low/normal/high 或数值倍率）。 */
export function behaviorFrequencyScale(settings: AppSettings, kind: BehaviorKind, roleId?: string): number {
  const ro = roleOverride(settings, kind, roleId);
  if (!ro) return 1;
  const f = ro.frequency;
  if (typeof f === 'number' && Number.isFinite(f) && f > 0) return clamp(f, 0.2, 3);
  if (f === 'low') return 0.6;
  if (f === 'high') return 1.5;
  return 1;
}
/** 角色级冷却分钟（undefined=用默认）。 */
export function behaviorCooldownMs(settings: AppSettings, kind: BehaviorKind, roleId?: string): number | undefined {
  const ro = roleOverride(settings, kind, roleId);
  const v = ro?.cooldownMin;
  return typeof v === 'number' && v > 0 ? clamp(v, 1, 1440) * 60_000 : undefined;
}
/** 角色级每日上限（undefined=用默认）。 */
export function behaviorDailyLimit(settings: AppSettings, kind: BehaviorKind, roleId?: string): number | undefined {
  const ro = roleOverride(settings, kind, roleId);
  const v = ro?.dailyLimit;
  return typeof v === 'number' && v >= 0 ? Math.floor(v) : undefined;
}

// ===== 强度与采样 =====
function dailyCountFor(state: BehaviorState, scope: string, now: number): number {
  return state.dailyCount[`${scope}|${localDate(new Date(now))}`] || 0;
}
function recentExecutedCount(state: BehaviorState, scope: string, now: number, windowMs: number): number {
  const at = state.lastExecutedAt[scope] || 0;
  return at > now - windowMs ? 1 : 0;
}
/** 当前强度（条/小时）：时段曲线 × 疲劳 × 每日上限软衰减。 */
export function behaviorIntensity(tuning: BehaviorTuning, state: BehaviorState, scope: string, now: number): number {
  const h = recentExecutedCount(state, scope, now, tuning.fatigueWindowMs);
  const fatigue = Math.exp(-tuning.fatigueDecay * h);
  const daySoft = tuning.dailyLimit > 0 && dailyCountFor(state, scope, now) >= tuning.dailyLimit ? 0 : 1;
  return curveAt(new Date(now), tuning.baselineDay, tuning.baselineNight, tuning.peakHours, tuning.peakMultiplier) * fatigue * daySoft;
}

export function behaviorKey(kind: BehaviorKind, scope: string): string {
  return `${kind}:${scope}`;
}

/** 采样下一次候选时刻（复用 nhppCore.thinningSample，同一引擎核心）。 */
export function sampleBehaviorCandidate(
  tuning: BehaviorTuning, state: BehaviorState, scope: string, now: number, rng: () => number = Math.random
): number | null {
  const lambdaMax = behaviorIntensity(tuning, state, scope, now);
  return thinningSample({
    now,
    windowMs: tuning.sampleWindowMs,
    lambdaMax,
    intensityAt: (t) => curveAt(new Date(t), tuning.baselineDay, tuning.baselineNight, tuning.peakHours, tuning.peakMultiplier),
    rng,
  });
}

/** 重排候选（事件驱动/发送后调用）：旧 pending 标 superseded。 */
export function scheduleNext(
  store: BehaviorStore, kind: BehaviorKind, scope: string, now: number, settings: AppSettings, rng: () => number = Math.random
): void {
  const tuning = resolveTuning(kind, settings, scope);
  const state = store.states[kind];
  const key = behaviorKey(kind, scope);
  const old = state.candidates[key];
  if (old && old.status === 'pending') old.status = 'superseded';
  const t = sampleBehaviorCandidate(tuning, state, scope, now, rng) ?? now + tuning.sampleWindowMs;
  state.candidates[key] = { key, candidateTime: t, status: 'pending', reason: 'resampled' };
}

/** 到期的 pending 候选。 */
export function dueCandidates(store: BehaviorStore, kind: BehaviorKind, now: number): BehaviorCandidate[] {
  const state = store.states[kind];
  return Object.values(state.candidates).filter((c) => c.status === 'pending' && c.candidateTime <= now);
}

// ===== 全局协调 =====
export interface GlobalGapResult { blocked: boolean; waitMs: number; by?: BehaviorKind | 'proactive_message' }
/** 距任意上一个主动行为的间隔是否足够；高优先级行为可跳过低优先级的 gap 限制。 */
export function checkGlobalGap(
  store: BehaviorStore, kind: BehaviorKind, now: number, tuning: BehaviorTuning
): GlobalGapResult {
  const myPriority = BEHAVIOR_PRIORITY[kind];
  let last: RecentBehavior | null = null;
  for (const r of store.recentBehaviors) {
    if (r.at > now) continue;
    if (!last || r.at > last.at) last = r;
  }
  if (!last) return { blocked: false, waitMs: 0 };
  // 若上一个行为优先级更高，需要等待完整 gap；更低则只需一半（低优先级不长时间压制高优先级）。
  // 用记录里的 priority 字段（proactive_message=4 也纳入），不索引 BEHAVIOR_PRIORITY（它不含 proactive_message）。
  const lastPriority = typeof last.priority === 'number' ? last.priority : BEHAVIOR_PRIORITY[last.behavior as BehaviorKind] ?? 0;
  const factor = lastPriority >= myPriority ? 1 : 0.5;
  const need = tuning.globalGapMs * factor;
  const elapsed = now - last.at;
  if (elapsed < need) return { blocked: true, waitMs: need - elapsed, by: last.behavior };
  return { blocked: false, waitMs: 0 };
}

/** 记录一次已执行的主动行为（供全局协调），滚动裁剪。 */
export function recordRecentBehavior(store: BehaviorStore, behavior: RecentBehavior['behavior'], scope: string, now: number): void {
  store.recentBehaviors.push({ behavior, scope, at: now, priority: behavior === 'proactive_message' ? 4 : BEHAVIOR_PRIORITY[behavior] });
  if (store.recentBehaviors.length > RECENT_KEEP) store.recentBehaviors = store.recentBehaviors.slice(-RECENT_KEEP);
}

// ===== 冷却 / 频率 / 去重 =====
export function inCooldown(store: BehaviorStore, kind: BehaviorKind, scope: string, now: number): boolean {
  return (store.states[kind].cooldownUntil[scope] || 0) > now;
}
export function underDailyLimit(store: BehaviorStore, kind: BehaviorKind, scope: string, now: number, tuning: BehaviorTuning): boolean {
  return tuning.dailyLimit <= 0 || dailyCountFor(store.states[kind], scope, now) < tuning.dailyLimit;
}

/** 内容指纹（规范化：小写/去空白/去标点），只留摘要，不存正文。 */
export function fingerprint(text: string): string {
  const norm = String(text || '').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');
  if (!norm) return '';
  // 32 位 FNV-1a 稳定哈希，避免存长文本。
  let h = 0x811c9dc5;
  for (let i = 0; i < norm.length; i++) {
    h ^= norm.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}
export function isDuplicate(
  store: BehaviorStore, kind: BehaviorKind, scope: string, sig: string, now: number, windowMs = DEDUP_WINDOW_MS
): boolean {
  if (!sig) return false;
  const list = store.states[kind].recentSignatures[scope] || [];
  return list.some((x) => x.sig === sig && x.at > now - windowMs);
}
export function recordSignature(store: BehaviorStore, kind: BehaviorKind, scope: string, sig: string, now: number): void {
  if (!sig) return;
  const state = store.states[kind];
  const list = state.recentSignatures[scope] || [];
  list.push({ sig, at: now });
  state.recentSignatures[scope] = list.slice(-DEDUP_KEEP_PER_SCOPE);
}

// ===== 机会评估（代码硬门禁优先，AI 只做语义判定）=====
export interface OpportunityInput {
  kind: BehaviorKind;
  scope: string;
  roleId?: string;
  now: number;
  settings: AppSettings;
  /** NHPP 是否产生机会；事件驱动（场景变化）传 false 并设 eventDriven=true。 */
  chance: boolean;
  eventDriven?: boolean;
  /** 内容/事件指纹（用于去重；由调用方在 AI 判定后传入最终候选摘要）。 */
  signature?: string;
  /** 用户是否正在连续对话（随机事件据此延迟，避免打断）。 */
  userChatting?: boolean;
  /** 当前场景是否信息不足（场景生图传 true → insufficient）。 */
  insufficientContext?: boolean;
  /** 手动触发绕过开关/冷却/频率/全局协调（仅保留内容判定）。 */
  force?: boolean;
  /** 当前强度（由调用方传入以避免重复计算；缺省内部计算）。 */
  intensity?: number;
  /** AI 是否参与本次内容判定（场景生图 LLM/启发式、朋友圈/随机事件均走 AI）；缺省 true。 */
  aiParticipated?: boolean;
}
export interface OpportunityResult {
  decision: BehaviorDecision;
  reason: string;
  intensity: number;
  chance: boolean;
  cooldown: boolean;
  global: boolean;
  /** 建议延迟 ms（defer 时）。 */
  deferMs?: number;
}

const DECISION_REASON: Record<string, string> = {
  disabled: '功能开关已关闭',
  insufficient: '当前信息不足，缺少可判定的上下文',
  cooldown: '独立冷却中',
  daily_limit: '已达每日频率上限',
  duplicate: '与近期内容相似，已去重',
  global_gap: '距上一个主动行为过近，全局协调拦截',
  user_chatting: '用户正在连续对话，延迟执行',
  no_chance: '本次无触发机会',
  ready: '代码硬门禁通过，交由内容判定',
};

/**
 * 代码层硬门禁 + 全局协调。返回 decision；allow/defer 时才应由调用方做 AI 内容判定。
 * 注意：本函数不调用 AI，不写 store（纯读），便于 QA 穷举断言。
 */
export function evaluateOpportunity(store: BehaviorStore, input: OpportunityInput): OpportunityResult {
  const tuning = resolveTuning(input.kind, input.settings, input.roleId);
  const intensity = typeof input.intensity === 'number' ? input.intensity : behaviorIntensity(tuning, store.states[input.kind], input.scope, input.now);
  const base = { intensity, chance: input.chance, cooldown: false, global: false };
  const done = (decision: BehaviorDecision, reason: string, extra: Partial<OpportunityResult> = {}): OpportunityResult => ({ ...base, decision, reason, ...extra });

  if (!input.force && !behaviorEnabled(input.settings, input.kind, input.roleId)) {
    return done('deny', DECISION_REASON.disabled);
  }
  if (input.insufficientContext) {
    return done('insufficient', DECISION_REASON.insufficient);
  }
  if (!input.force && !input.chance && !input.eventDriven) {
    return done('deny', DECISION_REASON.no_chance);
  }
  if (!input.force && inCooldown(store, input.kind, input.scope, input.now)) {
    return done('cooldown', DECISION_REASON.cooldown, { cooldown: true });
  }
  if (!input.force && !underDailyLimit(store, input.kind, input.scope, input.now, tuning)) {
    return done('deny', DECISION_REASON.daily_limit);
  }
  const gap = checkGlobalGap(store, input.kind, input.now, tuning);
  if (!input.force && gap.blocked) {
    return done('defer', `${DECISION_REASON.global_gap}（${gap.by || 'other'}）`, { global: true, deferMs: Math.ceil(gap.waitMs) });
  }
  if (input.kind === 'random_event' && !input.force && input.userChatting) {
    return done('defer', DECISION_REASON.user_chatting, { deferMs: 5 * 60_000 });
  }
  if (input.signature && isDuplicate(store, input.kind, input.scope, input.signature, input.now)) {
    return done('deny', DECISION_REASON.duplicate);
  }
  return done('allow', DECISION_REASON.ready);
}

/** AI 参与后的最终判定摘要（AI 输出异常 → 一律 insufficient，绝不执行危险行为）。 */
export function finalizeAiVerdict(
  raw: unknown, decisionEnum: readonly BehaviorDecision[] = ['allow', 'deny', 'defer', 'insufficient']
): { decision: BehaviorDecision; reason: string; valid: boolean } {
  if (!raw || typeof raw !== 'object') return { decision: 'insufficient', reason: 'AI 输出缺失', valid: false };
  const r = raw as Record<string, unknown>;
  const d = String(r.decision || '');
  const decision = decisionEnum.includes(d as BehaviorDecision) ? (d as BehaviorDecision) : 'insufficient';
  const reason = typeof r.reason === 'string' && r.reason.trim() ? r.reason.trim().slice(0, 120) : '无理由';
  return { decision, reason, valid: decisionEnum.includes(d as BehaviorDecision) };
}

// ===== 执行 / 跳过 落状态 =====
export function commitExecution(store: BehaviorStore, input: OpportunityInput, result: OpportunityResult, executed: boolean): void {
  const tuning = resolveTuning(input.kind, input.settings, input.roleId);
  const state = store.states[input.kind];
  const key = behaviorKey(input.kind, input.scope);
  const cand = state.candidates[key];
  if (cand) {
    cand.status = executed ? 'sent' : 'skipped';
    cand.reason = result.reason;
  }
  const log: DecisionLog = {
    behavior: input.kind,
    at: input.now,
    chance: input.chance,
    intensity: Math.round(result.intensity * 1000) / 1000,
    aiParticipated: input.aiParticipated !== false,
    decision: result.decision,
    reason: result.reason,
    cooldown: result.cooldown,
    global: result.global,
    executed,
  };
  store.logs.push(log);
  if (store.logs.length > LOG_KEEP) store.logs = store.logs.slice(-LOG_KEEP);

  if (executed) {
    state.lastExecutedAt[input.scope] = input.now;
    state.cooldownUntil[input.scope] = input.now + tuning.cooldownMs;
    const dk = `${input.scope}|${localDate(new Date(input.now))}`;
    state.dailyCount[dk] = (state.dailyCount[dk] || 0) + 1;
    if (input.signature) recordSignature(store, input.kind, input.scope, input.signature, input.now);
    recordRecentBehavior(store, input.kind, input.scope, input.now);
    // 执行后重排下一次候选（对随机源注入以保持确定性可测）——scheduleNext 内部新建 tuning，口径一致。
    scheduleNext(store, input.kind, input.scope, input.now, input.settings);
  } else if (result.decision === 'defer' && result.deferMs) {
    if (cand) {
      cand.status = 'deferred';
      cand.candidateTime = input.now + result.deferMs;
      cand.reason = 'deferred:' + result.reason;
    }
  }
}

/** 清理过期候选（重启/生命周期）：pending 且已过期 > 24h 的标 superseded，避免补发。 */
export function pruneStaleCandidates(store: BehaviorStore, now: number): number {
  let n = 0;
  const maxAge = 24 * 3600_000;
  for (const kind of ALL_BEHAVIORS) {
    const state = store.states[kind];
    for (const c of Object.values(state.candidates)) {
      if (c.status === 'pending' && c.candidateTime < now - maxAge) {
        c.status = 'superseded';
        c.reason = 'stale_pruned';
        n++;
      }
    }
  }
  return n;
}

// ===== 场景变化检测（代码层粗判 + AI 结构化判定辅助）=====
export interface SceneDescriptor {
  location: string;   // 地点（卧室/客厅/咖啡厅/海边…）
  timeOfDay: string;  // 白天/夜晚/清晨/黄昏
  special: string;    // 特殊剧情/事件（空=日常）
  action: string;     // 有视觉意义的动作（空=无）
}
export const EMPTY_SCENE: SceneDescriptor = { location: '', timeOfDay: '', special: '', action: '' };

function hasAny(text: string, words: readonly string[]): string {
  for (const w of words) if (text.includes(w)) return w;
  return '';
}
const LOCATION_WORDS = ['卧室', '房间', '客厅', '厨房', '书房', '阳台', '咖啡厅', '咖啡馆', '海边', '沙滩', '公园', '森林', '山', '湖', '车站', '机场', '街道', '街上', '教室', '办公室', '医院', '泳池', '浴室'];
const TIME_WORDS = ['清晨', '早晨', '早上', '上午', '中午', '下午', '傍晚', '黄昏', '夕阳', '落日', '夜晚', '夜里', '深夜', '凌晨'];
const SPECIAL_WORDS = ['生日', '纪念日', '节日', '婚礼', '旅行', '毕业', '考试', '生病', '住院', '求婚', '搬家', '道歉', '表白'];
const ACTION_WORDS = ['抱', '吻', '牵手', '拥抱', '奔跑', '跳舞', '跳水', '睡着', '醒来', '哭', '笑', '摔倒', '撑伞', '做饭', '举杯'];

/** 从最近对话文本提取场景描述（代码层启发式，零成本；AI 判定可覆盖它）。 */
export function sceneDescriptorFromText(recent: string): SceneDescriptor {
  const t = String(recent || '');
  return {
    location: hasAny(t, LOCATION_WORDS),
    timeOfDay: hasAny(t, TIME_WORDS),
    special: hasAny(t, SPECIAL_WORDS),
    action: hasAny(t, ACTION_WORDS),
  };
}

/** 场景差异分（0~1）：地点变化权重最高，其次特殊事件/时间/动作。 */
export function sceneDiffScore(prev: SceneDescriptor, cur: SceneDescriptor): number {
  let score = 0;
  if (prev.location && cur.location && prev.location !== cur.location) score += 0.45;
  else if (!prev.location && cur.location) score += 0.15;
  if (prev.special !== cur.special) score += cur.special ? 0.3 : 0.1;
  if (prev.timeOfDay && cur.timeOfDay && prev.timeOfDay !== cur.timeOfDay) score += 0.15;
  if (prev.action !== cur.action && cur.action) score += 0.1;
  return Math.min(1, Math.round(score * 100) / 100);
}

/** 是否为"真正的场景变化"（排除普通对话/表情变化）。 */
export function isSceneChange(prev: SceneDescriptor, cur: SceneDescriptor, threshold = 0.35): boolean {
  return sceneDiffScore(prev, cur) >= threshold;
}

/** 场景视觉价值（0~1）：信息越明确、越有特殊事件/动作，价值越高。 */
export function sceneVisualValue(d: SceneDescriptor): number {
  let v = 0;
  if (d.location) v += 0.4;
  if (d.timeOfDay) v += 0.2;
  if (d.special) v += 0.25;
  if (d.action) v += 0.15;
  return Math.min(1, Math.round(v * 100) / 100);
}

/** 场景指纹（用于"该场景是否已生成过相似图"去重）。 */
export function sceneFingerprint(d: SceneDescriptor): string {
  return fingerprint([d.location, d.timeOfDay, d.special].filter(Boolean).join('|'));
}

// ===== 日志查询（调试能力）=====
export function queryLogs(store: BehaviorStore, filter?: { behavior?: BehaviorKind; limit?: number }): DecisionLog[] {
  const list = filter?.behavior ? store.logs.filter((l) => l.behavior === filter.behavior) : store.logs.slice();
  const n = clamp(filter?.limit ?? 50, 1, LOG_KEEP);
  return list.slice(-n);
}
