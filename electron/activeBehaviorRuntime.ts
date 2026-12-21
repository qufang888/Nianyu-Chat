/**
 * 念语 v3.0.31 多行为主动调度 · 运行时编排层。
 * ============================================================================
 * 职责：把纯引擎 activeBehaviors 与 main.ts 的真实生成函数连接起来。
 *   - 持有 BehaviorStore（落盘到加密 JSON active-behaviors-nhpp.json）与场景描述缓存；
 *   - 场景生图：事件驱动的场景变化检测 + 价值判定门控（NHPP 为辅）；
 *   - 朋友圈 / 随机事件：NHPP 机会 + 内容/合理性判定 + 执行回调；
 *   - 全局协调：记录所有主动行为（含聊天主动消息）供跨行为抑制。
 *
 * 所有 AI 判定与执行都通过 deps 注入（main.ts 提供），本模块不含模型/网络/窗口逻辑，
 * 便于 QA 用假 deps 真跑全部状态转移。
 */
import { app } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import type { AppSettings } from '../src/types';
import { readText, writeText } from './secureStore';
import {
  ALL_BEHAVIORS,
  type BehaviorDecision,
  type BehaviorKind,
  type BehaviorStore,
  type DecisionLog,
  type SceneDescriptor,
  EMPTY_SCENE,
  behaviorEnabled,
  activeBehaviorActivity,
  behaviorIntensity,
  commitExecution,
  createBehaviorStore,
  evaluateOpportunity,
  finalizeAiVerdict,
  hydrateBehaviorStore,
  isSceneChange,
  pruneStaleCandidates,
  resolveTuning,
  sampleBehaviorCandidate,
  sceneDescriptorFromText,
  sceneFingerprint,
  sceneVisualValue,
  type OpportunityInput,
} from './activeBehaviors';

const STORE_FILE = 'active-behaviors-nhpp.json';

// ===== 注入契约 =====
export interface ActiveBehaviorDeps {
  getSettings(): AppSettings;
  logError(category: 'functional' | 'model' | 'other', message: string, detail?: string): void;
  /** 场景生图价值判定（复用现有 judgeSceneImageLLM / heuristic）。 */
  sceneJudge(roleId: string, recentText: string): Promise<{ should: boolean; prompt: string }>;
  /** 用已决定的 prompt 执行场景生图（复用现有 generateImage + 落库 + 广播）。 */
  sceneExecute(chatType: string, chatId: string, roleId: string, prompt: string): Promise<boolean>;
  /** 独立生活朋友圈内容生成（给一个角色 id，用其生活状态生成），返回内容或 null。 */
  momentGenerate(roleId: string): Promise<{ content: string; needImage: boolean; imagePrompt: string } | null>;
  /** 执行朋友圈发布（落库 + 广播 + 可选配图）。 */
  momentExecute(roleId: string, content: string, needImage: boolean, imagePrompt: string): Promise<boolean>;
  /** v3.0.32：列出参与主动行为的角色 id（角色级配置、独立调度状态以此键隔离）。 */
  listBehaviorRoles(): string[];
  /** 选一个可生成独立生活朋友圈的角色 id（含自我身份维度）；无合适角色返回空串。 */
  pickMomentRole(): string;
  /** 随机事件上下文合理性判定（轻量 AI）。 */
  eventJudge(chatType: string, chatId: string, roleId: string, recentText: string): Promise<{ decision: BehaviorDecision; reason: string }>;
  /** 执行随机事件（广播信号给渲染端弹窗 + 复用既有生成）。 */
  eventExecute(chatType: string, chatId: string, roleId: string): Promise<boolean>;
  /** 选一个当前适合触发随机事件的聊天上下文；无合适会话返回 null。 */
  pickEventContext(): { chatType: string; chatId: string; roleId: string; recentText: string; lastUserAt: number } | null;
  /** v3.0.32：为指定角色选一个聊天上下文（随机事件按角色触发）；无合适会话返回 null。 */
  pickEventContextForRole?(roleId: string): { chatType: string; chatId: string; roleId: string; recentText: string; lastUserAt: number } | null;
}

// ===== 运行时状态 =====
let deps: ActiveBehaviorDeps | null = null;
let store: BehaviorStore = createBehaviorStore();
let storePath = '';
let saveTimer: NodeJS.Timeout | null = null;
/** 场景描述缓存：sceneKey=`${chatType}:${chatId}` → 上次可视觉化的场景描述。 */
const sceneCache = new Map<string, SceneDescriptor>();

function loadStore(): void {
  try {
    storePath = path.join(app.getPath('userData'), STORE_FILE);
    if (fs.existsSync(storePath)) store = hydrateBehaviorStore(JSON.parse(readText(storePath)));
  } catch {
    store = createBehaviorStore();
  }
}
function saveStore(): void {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try { writeText(storePath, JSON.stringify(store, null, 2)); } catch { /* ignore */ }
  }, 400);
}

export function initActiveBehaviors(d: ActiveBehaviorDeps): void {
  deps = d;
  loadStore();
  pruneStaleCandidates(store, Date.now()); // 重启不补发过期候选
  saveStore();
}

/** 测试/调试注入 store（QA 用）。 */
export function __setBehaviorStore(s: BehaviorStore): void { store = s; }
export function __getBehaviorStore(): BehaviorStore { return store; }

// ===== 聊天主动消息协调钩子（记录到全局协调，不改其调度）=====
export function recordProactiveMessage(scope: string): void {
  // 复用 activeBehaviors 的 recordRecentBehavior（经 commitExecution 的导入面有限，这里直接内联记录）
  store.recentBehaviors.push({ behavior: 'proactive_message', scope, at: Date.now(), priority: 4 });
  if (store.recentBehaviors.length > 60) store.recentBehaviors = store.recentBehaviors.slice(-60);
  saveStore();
}

// ===== 场景生图：事件驱动门控（在现有 triggerSceneImage 判定时机调用）=====
export interface SceneGateResult {
  shouldGenerate: boolean;
  reason: string;
  prompt: string;
  decision: BehaviorDecision;
}
/**
 * 场景生图门控：场景变化检测 → 视觉价值 → 去重 → 全局协调 → AI 价值判定。
 * 返回 shouldGenerate=true 时 prompt 可直接用于生图。
 * 若 sceneImageEnabled=false，调用方应跳过本函数并走旧逻辑（保持既有行为）。
 */
export async function sceneImageGate(
  chatType: string, chatId: string, roleId: string, recentText: string
): Promise<SceneGateResult> {
  const now = Date.now();
  const key = `${chatType}:${chatId}`;
  const scope = key;
  if (!deps) return { shouldGenerate: false, reason: '未初始化', prompt: '', decision: 'deny' };
  const settings = deps.getSettings();
  const cur = sceneDescriptorFromText(recentText);
  const prev = sceneCache.get(key) || EMPTY_SCENE;
  const changed = isSceneChange(prev, cur);
  const value = sceneVisualValue(cur);
  const sig = sceneFingerprint(cur);

  // 场景无明确信息 → insufficient（上下文不足不乱推测）
  if (!cur.location && !cur.timeOfDay && !cur.special && !cur.action) {
    return { shouldGenerate: false, reason: '场景信息不足', prompt: '', decision: 'insufficient' };
  }
  // 未发生场景变化 → deny（防止场景没变重复生成）
  if (!changed && prev.location) {
    return { shouldGenerate: false, reason: '场景未发生变化', prompt: '', decision: 'deny' };
  }
  // 视觉价值过低 → deny
  if (value < 0.3) {
    return { shouldGenerate: false, reason: '场景视觉价值不足', prompt: '', decision: 'deny' };
  }

  const input: OpportunityInput = {
    kind: 'scene_image', scope, roleId, now, settings,
    chance: false, eventDriven: true, signature: sig,
    aiParticipated: settings.sceneImageJudge !== 'heuristic', // 启发式判定无 AI 参与
  };
  const gate = evaluateOpportunity(store, input);
  if (gate.decision !== 'allow') {
    commitExecution(store, input, gate, false);
    saveStore();
    return { shouldGenerate: false, reason: gate.reason, prompt: '', decision: gate.decision };
  }

  // AI 价值判定（复用现有 judgeSceneImageLLM / heuristic）
  let judge: { should: boolean; prompt: string };
  try {
    judge = await deps.sceneJudge(roleId, recentText);
  } catch {
    const bad = finalizeAiVerdict(null);
    const r: OpportunityInput = input;
    commitExecution(store, r, { ...gate, decision: bad.decision, reason: bad.reason, cooldown: false, global: false, intensity: gate.intensity, chance: false }, false);
    saveStore();
    return { shouldGenerate: false, reason: bad.reason, prompt: '', decision: bad.decision };
  }
  if (!judge.should || !judge.prompt) {
    commitExecution(store, input, { ...gate, decision: 'deny', reason: 'AI 判定无生图价值' }, false);
    saveStore();
    return { shouldGenerate: false, reason: 'AI 判定无生图价值', prompt: '', decision: 'deny' };
  }

  // 真正执行
  const ok = await deps.sceneExecute(chatType, chatId, roleId, judge.prompt);
  commitExecution(store, input, { ...gate, decision: 'allow', reason: '场景变化 + 价值判定通过' }, ok);
  if (ok) sceneCache.set(key, cur); // 成功后更新场景基线，避免同场景重复生成
  saveStore();
  return { shouldGenerate: ok, reason: ok ? '场景变化，已生成' : '生图执行失败', prompt: judge.prompt, decision: ok ? 'allow' : 'deny' };
}

/** 首次进入某聊天时预热场景缓存（避免第一句就当"变化"）。 */
export function seedScene(chatType: string, chatId: string, recentText: string): void {
  const key = `${chatType}:${chatId}`;
  if (!sceneCache.has(key)) sceneCache.set(key, sceneDescriptorFromText(recentText));
}

// ===== NHPP 心跳：朋友圈 / 随机事件 的独立机会 =====
export interface HeartbeatOutcome {
  kind: BehaviorKind;
  decision: BehaviorDecision;
  reason: string;
}
/**
 * 每轮心跳调用（60s）。对朋友圈/随机事件各抽样一次机会，判定通过则执行。
 * 每轮每行为最多一次；全局协调保证不与其它主动行为连发。
 */
export async function heartbeatActiveBehaviors(): Promise<HeartbeatOutcome[]> {
  const out: HeartbeatOutcome[] = [];
  if (!deps) return out;
  const settings = deps.getSettings();
  const now = Date.now();
  const kinds: BehaviorKind[] = ['moment', 'random_event'];
  // v3.0.32：角色级隔离——每角色独立 scope/独立 tuning/独立冷却与去重；全局协调跨角色生效。
  const roles = deps.listBehaviorRoles();
  // 全局协调：本轮最多执行一条主动行为（防多角色/多行为连发刷屏）。
  let executedThisRound = false;

  for (const kind of kinds) {
    if (executedThisRound) break;
    if (!behaviorEnabled(settings, kind)) continue;
    // 按角色打乱，避免固定角色总排在前导致其它角色饿死（9.4.6 公平性）。
    const roleOrder = roles.length ? shuffle(roles, now + kind.length) : [''];

    for (const roleId of roleOrder) {
      if (executedThisRound) break;
      try {
        // 角色级开关（显式关闭该行为的角色跳过）。
        if (!behaviorEnabled(settings, kind, roleId)) continue;
        const scope = roleId ? `role:${roleId}` : `global:${kind}`;
        const tuning = resolveTuning(kind, settings, roleId || undefined); // 角色级主动程度/频率/冷却/上限真正生效
        const state = store.states[kind];
        const intensity = behaviorIntensity(tuning, state, scope, now);
        const candidate = sampleBehaviorCandidate(tuning, state, scope, now);
        const chance = candidate !== null && candidate <= now;
        if (!chance) continue;

        const input: OpportunityInput = { kind, scope, roleId: roleId || undefined, now, settings, chance: true, intensity };
        const gate = evaluateOpportunity(store, input);
        if (gate.decision !== 'allow') {
          commitExecution(store, input, gate, false);
          out.push({ kind, decision: gate.decision, reason: `[${roleId || 'global'}] ${gate.reason}` });
          continue;
        }

        let ok = false;
        let reason = '';
        if (kind === 'moment') {
          const targetRole = roleId || deps.pickMomentRole();
          if (!targetRole || !behaviorEnabled(settings, kind, targetRole)) {
            commitExecution(store, input, { ...gate, decision: 'insufficient', reason: '无可用角色/身份' }, false);
            out.push({ kind, decision: 'insufficient', reason: '无可用角色/身份' });
            continue;
          }
          const generated = await deps.momentGenerate(targetRole);
          if (!generated || !generated.content?.trim()) {
            commitExecution(store, input, { ...gate, decision: 'insufficient', reason: '无值得分享的新内容' }, false);
            out.push({ kind, decision: 'insufficient', reason: '无值得分享的新内容' });
            continue;
          }
          ok = await deps.momentExecute(targetRole, generated.content, generated.needImage, generated.imagePrompt);
          reason = ok ? `已发布独立生活动态（${targetRole}）` : '发布失败';
        } else {
          // 随机事件：优先用该角色的聊天上下文（9.4.7 与用户对话的角色调整行为）。
          const ctx = (roleId && deps.pickEventContextForRole?.(roleId)) || deps.pickEventContext();
          if (!ctx) {
            commitExecution(store, input, { ...gate, decision: 'insufficient', reason: '当前无合适会话' }, false);
            out.push({ kind, decision: 'insufficient', reason: '当前无合适会话' });
            continue;
          }
          const chatting = ctx.lastUserAt > now - 90_000;
          const verdict = chatting
            ? { decision: 'defer' as BehaviorDecision, reason: '用户正在连续对话，延迟执行' }
            : await deps.eventJudge(ctx.chatType, ctx.chatId, ctx.roleId, ctx.recentText);
          const fin = finalizeAiVerdict({ decision: verdict.decision, reason: verdict.reason });
          if (fin.decision !== 'allow') {
            commitExecution(store, input, { ...gate, decision: fin.decision, reason: fin.reason, deferMs: fin.decision === 'defer' ? 5 * 60_000 : undefined }, false);
            out.push({ kind, decision: fin.decision, reason: fin.reason });
            continue;
          }
          ok = await deps.eventExecute(ctx.chatType, ctx.chatId, ctx.roleId);
          reason = ok ? `已触发随机事件（${ctx.roleId}）` : '事件触发失败';
        }

        commitExecution(store, input, { ...gate, decision: ok ? 'allow' : 'deny', reason }, ok);
        out.push({ kind, decision: ok ? 'allow' : 'deny', reason });
        if (ok) executedThisRound = true; // 本轮已执行一条，停止其余（全局协调）
      } catch (e) {
        try { deps.logError('model', `多行为心跳异常(${kind}/${roleId})：${(e as Error)?.message || String(e)}`); } catch { /* ignore */ }
      }
    }
  }
  saveStore();
  return out;
}

/** 确定性洗牌（按 seed），避免角色饥饿；纯函数。 */
function shuffle<T>(arr: readonly T[], seed: number): T[] {
  const a = arr.slice();
  let s = seed >>> 0;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ===== 判定日志查询（调试能力）=====
export function getBehaviorLogs(filter?: { behavior?: BehaviorKind; limit?: number }): DecisionLog[] {
  const list = filter?.behavior ? store.logs.filter((l) => l.behavior === filter.behavior) : store.logs.slice();
  const n = Math.max(1, Math.min(200, filter?.limit ?? 50));
  return list.slice(-n);
}

/** 供调试 SPA / 设置页读取当前三行为状态摘要。 */
export function getBehaviorStatus(): Record<BehaviorKind, { enabled: boolean; activity: number; intensity: number; lastAt: number; dailyCount: number }> {
  const settings = deps?.getSettings();
  const out = {} as Record<BehaviorKind, { enabled: boolean; activity: number; intensity: number; lastAt: number; dailyCount: number }>;
  const now = Date.now();
  for (const kind of ALL_BEHAVIORS) {
    const scope = `global:${kind}`;
    const t = resolveTuning(kind, settings || ({} as AppSettings));
    const s = store.states[kind];
    out[kind] = {
      enabled: settings ? behaviorEnabled(settings, kind) : false,
      activity: settings ? activeBehaviorActivity(settings, kind) : 0.4,
      intensity: Math.round(behaviorIntensity(t, s, scope, now) * 1000) / 1000,
      lastAt: s.lastExecutedAt[scope] || 0,
      dailyCount: s.dailyCount[`${scope}|${new Date(now).toISOString().slice(0, 10)}`] || 0,
    };
  }
  return out;
}
