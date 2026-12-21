/**
 * 念语 v3.0.32 主动行为模型路由 · 纯函数核心（零运行时依赖）。
 * ============================================================================
 * 复用现有模型管理：本模块只做**选择决策**（返回 modelId + 降级原因/链路），
 * 真正的 ModelConfig 构造仍由 main.ts 的 effectiveModel / settings.models 完成，
 * 不复制模型配置、不新建请求调用链。
 *
 * 解析优先级（单一真源）：
 *   1 角色 custom → 角色指定 modelId
 *   2 角色 systemDefault → 系统默认
 *   3 角色 inherit/缺省 → 全局 custom（指定 modelId）
 *   4 全局 systemDefault/缺省 → 系统默认
 *   5 兜底 → 角色绑定模型
 * 降级链：指定模型失效 → 全局默认 → 角色绑定 → 仍不可用则 skip（safe-skip，记录原因）。
 */
import type { AppSettings, ActiveBehaviorKindKey, ActiveBehaviorModelSel } from '../src/types';

export type BehaviorModelDecision =
  | { kind: 'model'; modelId: string; source: 'role-custom' | 'role-systemDefault' | 'global-custom' | 'global-systemDefault' | 'role-bound' | 'fallback-default'; degraded: boolean; reason: string }
  | { kind: 'skip'; reason: string; degraded: boolean };

/** 模型可用性判定：存在 + enabled。被删除/禁用视为失效。 */
export function modelAvailable(settings: AppSettings, modelId?: string): boolean {
  if (!modelId) return false;
  return (settings.models || []).some((m) => m.id === modelId && m.enabled !== false);
}

/** 读取角色级 model 选择（新分组结构），兼容旧配置无此项。 */
function roleModelSel(settings: AppSettings, roleId: string | undefined, kind: ActiveBehaviorKindKey): ActiveBehaviorModelSel | undefined {
  if (!roleId) return undefined;
  const ro = (settings.activeBehaviorRoles || {})[roleId] as Record<string, any> | undefined;
  if (!ro) return undefined;
  const grouped = ro[kind];
  if (grouped && typeof grouped === 'object' && grouped.model && typeof grouped.model === 'object') {
    return grouped.model as ActiveBehaviorModelSel;
  }
  return undefined;
}

/** 读取全局行为模型选择。 */
function globalModelSel(settings: AppSettings, kind: ActiveBehaviorKindKey): ActiveBehaviorModelSel | undefined {
  const g = (settings.activeBehaviorModels || {})[kind];
  return g && typeof g === 'object' ? g : undefined;
}

/**
 * 解析主动行为应使用的模型。
 * @param canUse 回调：判断某 modelId 当前是否可用（能力/鉴权/配置）；缺省只看 enabled。
 */
export function resolveBehaviorModel(
  kind: ActiveBehaviorKindKey,
  settings: AppSettings,
  roleId?: string,
  roleBoundModelId?: string,
  canUse?: (modelId: string) => boolean
): BehaviorModelDecision {
  const available = (id?: string) => modelAvailable(settings, id) && (canUse ? canUse(id!) : true);
  const roleSel = roleModelSel(settings, roleId, kind);
  const globalSel = globalModelSel(settings, kind);
  const defaultId = settings.defaultModel;

  const tryCustom = (sel: ActiveBehaviorModelSel | undefined, source: 'role-custom' | 'global-custom'): BehaviorModelDecision | null => {
    if (sel?.mode === 'custom' && sel.modelId) {
      if (available(sel.modelId)) return { kind: 'model', modelId: sel.modelId, source, degraded: false, reason: '使用指定模型' };
      return { kind: 'model', modelId: '', source, degraded: true, reason: `指定模型 ${sel.modelId} 不可用` };
    }
    return null;
  };

  // 1-2 角色级
  if (roleSel?.mode === 'custom') {
    const r = tryCustom(roleSel, 'role-custom');
    if (r) return r.kind === 'model' && r.modelId ? r : degrade(r.reason!, settings, roleBoundModelId, canUse);
  }
  if (roleSel?.mode === 'systemDefault') {
    if (available(defaultId)) return { kind: 'model', modelId: defaultId!, source: 'role-systemDefault', degraded: false, reason: '角色跟随系统默认' };
    return degrade('角色跟随系统默认但默认模型不可用', settings, roleBoundModelId, canUse);
  }
  // 3-4 全局级
  if (globalSel?.mode === 'custom') {
    const r = tryCustom(globalSel, 'global-custom');
    if (r) return r.kind === 'model' && r.modelId ? r : degrade(r.reason!, settings, roleBoundModelId, canUse);
  }
  if (!globalSel || globalSel.mode === 'systemDefault') {
    if (available(defaultId)) return { kind: 'model', modelId: defaultId!, source: 'global-systemDefault', degraded: false, reason: '全局跟随系统默认' };
    return degrade('全局跟随系统默认但默认模型不可用', settings, roleBoundModelId, canUse);
  }
  // 兜底
  return degrade('模型选择未配置', settings, roleBoundModelId, canUse);
}

/** 降级链：全局默认 → 角色绑定 → 仍不可用则安全跳过（绝不伪造模型/成功）。 */
function degrade(
  why: string,
  settings: AppSettings,
  roleBoundModelId?: string,
  canUse?: (id: string) => boolean
): BehaviorModelDecision {
  const available = (id?: string) => modelAvailable(settings, id) && (canUse ? canUse(id!) : true);
  const chain: Array<{ id?: string; source: 'fallback-default' | 'role-bound' }> = [
    { id: settings.defaultModel, source: 'fallback-default' },
    { id: roleBoundModelId, source: 'role-bound' },
  ];
  for (const c of chain) {
    if (available(c.id)) {
      return { kind: 'model', modelId: c.id!, source: c.source, degraded: true, reason: `${why}；已降级到 ${c.source}` };
    }
  }
  return { kind: 'skip', degraded: true, reason: `${why}；全局默认与角色绑定模型均不可用，安全跳过本次行为` };
}
