/**
 * 念语 v3.0.38 · 统计派生与对账纯函数（零 fs / 零 electron 依赖）。
 * ============================================================================
 * 四视图同源：global / byRole / byModel / byMessage 均由同一批 UsageRecord 派生，
 * 由 reconcile() 断言四条恒等式偏差为 0。QA 可直接喂记录数组做行为级断言。
 */
import type {
  LedgerEvent,
  ReconcileResult,
  UsageAgg,
  UsageRecord,
  UsageSource,
  UsageStatRow,
  UsageSummary,
} from '../src/types';

export const USAGE_SOURCES: readonly UsageSource[] = [
  'api', 'gateway_total', 'estimated', 'missing', 'legacy',
];

export interface BuildSummaryOptions {
  /** 软删（归档）的会话 id；其记录单独进 archived，不计入 global。 */
  archivedConversationIds?: readonly string[] | ReadonlySet<string>;
  /** 已 tombstone 的 usage_id / request_id；不参与任何视图。 */
  deletedUsageIds?: readonly string[] | ReadonlySet<string>;
  /** 可选角色名快照（缺省用 role_id 作为 name，由展示层解析为「已删除角色(<id>)」）。 */
  roleNames?: Readonly<Record<string, string>>;
}

interface RowAccum {
  tokens: number;
  calls: number;
  name: string;
}

function toSet(v: readonly string[] | ReadonlySet<string> | undefined): Set<string> {
  if (!v) return new Set<string>();
  return v instanceof Set ? new Set<string>(v) : new Set<string>(v);
}

export function emptySourceMap(): Record<UsageSource, UsageAgg> {
  const out = {} as Record<UsageSource, UsageAgg>;
  for (const s of USAGE_SOURCES) out[s] = { tokens: 0, calls: 0 };
  return out;
}

function emptyAgg(): UsageAgg {
  return { tokens: 0, calls: 0 };
}

function cloneSourceMap(src: Record<UsageSource, UsageAgg>): Record<UsageSource, UsageAgg> {
  const out = {} as Record<UsageSource, UsageAgg>;
  for (const s of USAGE_SOURCES) out[s] = { tokens: src[s].tokens, calls: src[s].calls };
  return out;
}

function tokenOf(rec: UsageRecord): number {
  const t = rec.total_tokens;
  return typeof t === 'number' && Number.isFinite(t) && t > 0 ? t : 0;
}

/** legacy 聚合记录携带 raw_usage.legacy_calls；其余每条真实请求计 1 次调用。 */
function callsOf(rec: UsageRecord): number {
  const legacyCalls = rec.raw_usage?.legacy_calls;
  if (typeof legacyCalls === 'number' && Number.isFinite(legacyCalls) && legacyCalls > 0) {
    return legacyCalls;
  }
  return 1;
}

function addToAgg(agg: UsageAgg, tokens: number, calls: number, source?: UsageSource): void {
  agg.tokens += tokens;
  agg.calls += calls;
  if (source && agg.bySource) {
    if (!agg.bySource[source]) agg.bySource[source] = { tokens: 0, calls: 0 };
    agg.bySource[source].tokens += tokens;
    agg.bySource[source].calls += calls;
  }
}

/** 按 model_id 聚合 tokens/calls（active 与 archived 视图共用同一口径）。 */
function addModelRow(map: Map<string, RowAccum>, rec: UsageRecord, tokens: number, calls: number): void {
  const modelId = rec.model_id || 'legacy:unknown';
  const row = map.get(modelId) ?? { tokens: 0, calls: 0, name: rec.model_name || modelId };
  row.tokens += tokens;
  row.calls += calls;
  if (rec.model_name) row.name = rec.model_name;
  map.set(modelId, row);
}

function sortRows(map: Map<string, RowAccum>): UsageStatRow[] {
  return Array.from(map.entries())
    .map(([id, v]) => ({ id, name: v.name || id, tokens: v.tokens, calls: v.calls }))
    .sort((a, b) => (b.tokens - a.tokens) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** 从 bind 事件提取 usage_id / request_id → message_id 的精确关联。 */
function collectBindings(bindings: readonly LedgerEvent[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const ev of bindings) {
    if (!ev || ev.op !== 'bind') continue;
    const mid = ev.message_ids?.find((n) => typeof n === 'number' && Number.isFinite(n));
    if (mid === undefined) continue;
    for (const uid of ev.usage_ids ?? []) out.set(uid, mid);
    if (ev.request_id) out.set(ev.request_id, mid);
  }
  return out;
}

/**
 * 从记录数组构建四视图。
 * @param records 活跃记录（可已带 message_id 或由 bindings 关联）
 * @param bindings op='bind' 事件数组（可选；与记录自带 message_id 互补）
 * @param archivedConversationIds 归档会话集合，或 BuildSummaryOptions
 */
export function buildSummary(
  records: readonly UsageRecord[],
  bindings: readonly LedgerEvent[] = [],
  archivedConversationIds?: readonly string[] | ReadonlySet<string> | BuildSummaryOptions
): UsageSummary {
  const options: BuildSummaryOptions = archivedConversationIds && !Array.isArray(archivedConversationIds)
    && !(archivedConversationIds instanceof Set)
    ? archivedConversationIds as BuildSummaryOptions
    : { archivedConversationIds: archivedConversationIds as readonly string[] | ReadonlySet<string> | undefined };
  const archivedSet = toSet(options.archivedConversationIds);
  const deletedSet = toSet(options.deletedUsageIds);
  const boundMap = collectBindings(bindings);

  const global: UsageAgg = { ...emptyAgg(), bySource: emptySourceMap() };
  const archived: UsageAgg = { ...emptyAgg(), bySource: emptySourceMap() };
  const unattributed: UsageAgg = { ...emptyAgg(), bySource: emptySourceMap() };
  const internalCalls: UsageAgg = { ...emptyAgg(), bySource: emptySourceMap() };
  const bySource = emptySourceMap();
  const byMessage: Record<number, number> = {};
  const roleRows = new Map<string, RowAccum>();
  const modelRows = new Map<string, RowAccum>();
  const archivedModelRows = new Map<string, RowAccum>();

  for (const rec of records) {
    if (!rec) continue;
    if (deletedSet.has(rec.usage_id) || deletedSet.has(rec.request_id)) continue;
    const tokens = tokenOf(rec);
    const calls = callsOf(rec);
    const source: UsageSource = USAGE_SOURCES.includes(rec.source) ? rec.source : 'missing';
    const isArchived = Boolean(rec.conversation_id && archivedSet.has(rec.conversation_id));
    addToAgg(isArchived ? archived : global, tokens, calls, source);
    if (isArchived) {
      // P0 AC-12：归档记录不进 active 四视图，但按 model_id 单独保留历史，供模型榜合并展示。
      addModelRow(archivedModelRows, rec, tokens, calls);
      continue;
    }

    addToAgg(bySource[source], tokens, calls);
    if (rec.role_id) {
      const row = roleRows.get(rec.role_id) ?? { tokens: 0, calls: 0, name: options.roleNames?.[rec.role_id] ?? rec.role_id };
      row.tokens += tokens;
      row.calls += calls;
      if (!row.name && options.roleNames?.[rec.role_id]) row.name = options.roleNames[rec.role_id];
      roleRows.set(rec.role_id, row);
    } else {
      addToAgg(unattributed, tokens, calls, source);
    }

    addModelRow(modelRows, rec, tokens, calls);

    // 仅精确关联的 message_id 进 byMessage；内部调用不进任何消息。
    const messageId = boundMap.get(rec.usage_id) ?? boundMap.get(rec.request_id) ?? rec.message_id;
    if (typeof messageId === 'number' && Number.isFinite(messageId)) {
      byMessage[messageId] = (byMessage[messageId] ?? 0) + tokens;
    } else {
      // 内部调用 = unattributed + 有 role_id 但未绑定 message_id 的 chat/内部调用。
      addToAgg(internalCalls, tokens, calls, source);
    }
  }

  global.bySource = cloneSourceMap(bySource);
  archived.bySource = cloneSourceMap(archived.bySource ?? emptySourceMap());
  unattributed.bySource = cloneSourceMap(unattributed.bySource ?? emptySourceMap());
  internalCalls.bySource = cloneSourceMap(internalCalls.bySource ?? emptySourceMap());

  return {
    global,
    byRole: sortRows(roleRows),
    byModel: sortRows(modelRows),
    byMessage,
    bySource,
    unattributed,
    archived,
    archivedByModel: sortRows(archivedModelRows),
    internalCalls,
  };
}

function sumTokens(rows: readonly UsageStatRow[]): number {
  return rows.reduce((acc, r) => acc + r.tokens, 0);
}

/**
 * 断言四个恒等式，返回每个等式的偏差（全部必须为 0）。
 *   Σ byRole.tokens + unattributed.tokens = global.tokens
 *   Σ byModel.tokens                      = global.tokens
 *   Σ byMessage.tokens + 内部调用.tokens    = global.tokens
 *   Σ bySource.tokens                     = global.tokens
 * 第三式中的「内部调用」由 buildSummary 独立统计并写入 internalCalls（无有效 message_id 的记录），
 * 若调用方手工构造 summary 未提供该字段，则退化为 unattributed，偏差会如实暴露未绑定差额。
 */
export function reconcile(summary: UsageSummary): ReconcileResult {
  const byMessageTokens = Object.values(summary.byMessage).reduce((acc, v) => acc + v, 0);
  const internalTokens = summary.internalCalls?.tokens ?? summary.unattributed.tokens;
  const bySourceTokens = USAGE_SOURCES.reduce((acc, s) => acc + (summary.bySource?.[s]?.tokens ?? 0), 0);
  const deltas: Record<string, number> = {
    'byRole+unattributed': sumTokens(summary.byRole) + summary.unattributed.tokens - summary.global.tokens,
    byModel: sumTokens(summary.byModel) - summary.global.tokens,
    'byMessage+internal': byMessageTokens + internalTokens - summary.global.tokens,
    bySource: bySourceTokens - summary.global.tokens,
  };
  return { ok: Object.values(deltas).every((d) => d === 0), deltas };
}
