/**
 * 念语 v3.0.38 · 统一 Token 账本内核（唯一记账入口，append-only JSONL 事件溯源）。
 * ============================================================================
 * 依赖铁律：本文件只依赖 node:fs / node:path / node:crypto、src/types.ts、
 *          usageStats.ts 与 usageNormalizer.ts 的类型；**禁止 import ai.ts / db.ts**，
 *          杜绝循环依赖。
 *
 * 持久化：<dataDir>/usage-ledger.jsonl，UTF-8 明文，仅计数与 ID（raw_usage 数值白名单）。
 * 每条事件用单次 fs.writeSync(fd, line+'\n') 落盘；启动时逐行 JSON.parse 重放建六类索引。
 * 幂等：usage_id 由 request_id 经 createHash 确定性派生，byRequest 保证同 request_id 只落一条。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import type {
  LedgerEvent,
  ReconcileResult,
  UsageInput,
  UsageRecord,
  UsageRecordFilter,
  UsageSource,
  UsageSummary,
  UsageTokens,
} from '../src/types';
import { buildSummary, reconcile, USAGE_SOURCES } from './usageStats';

export const LEDGER_FILE_NAME = 'usage-ledger.jsonl';

/** raw_usage 允许落盘的白名单键（与 usageNormalizer 保持一致，凡字符串/对象一律丢弃）。 */
const RAW_WHITELIST = new Set([
  'total_tokens', 'input_tokens', 'output_tokens', 'cached_input_tokens',
  'cache_creation_tokens', 'reasoning_tokens', 'legacy_calls', '_cumulative', '_derivedTotal',
]);

const TOKEN_KEYS = [
  'input_tokens', 'output_tokens', 'cached_input_tokens',
  'cache_creation_tokens', 'reasoning_tokens', 'total_tokens',
] as const;

const VALID_OPS = new Set(['record', 'bind', 'delete', 'archive', 'unarchive']);

/** 由 request_id 确定性派生 usage_id（同 request_id → 同 usage_id，跨重启/导入一致）。 */
export function deriveUsageId(requestId: string): string {
  return 'u_' + createHash('sha256').update(`nianyu-usage-v1\0${requestId}`, 'utf8').digest('hex').slice(0, 32);
}

/** 供 ai.ts 每次 HTTP 请求生成幂等键（UUID v4）。 */
export function newUsageRequestId(): string {
  return randomUUID();
}

/** 与 db.ts resolveDataDir 同口径，但不 import db.ts，避免循环依赖。 */
export function resolveDefaultDataDir(): string {
  const envDir = process.env.NIANYU_DATA_DIR;
  if (envDir && envDir.trim()) return path.resolve(envDir.trim());
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const electron = require('electron') as { app?: { getPath(name: string): string } };
    const userData = electron.app?.getPath('userData');
    if (userData) {
      try {
        const cfg = JSON.parse(fs.readFileSync(path.join(userData, 'path-config.json'), 'utf8')) as { dataPath?: string };
        if (cfg.dataPath && cfg.dataPath.trim()) return path.resolve(cfg.dataPath.trim());
      } catch (_) { /* 无 path-config.json 时走默认目录 */ }
      const docs = electron.app?.getPath('documents');
      if (docs) return path.join(docs, '念语数据');
    }
  } catch (_) { /* 非 Electron 环境（脚本/测试）由调用方注入 dataDir */ }
  return path.join(process.cwd(), '念语数据');
}

function finiteNumber(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

function pushTo<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

function removeFrom<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (!list) return;
  const idx = list.indexOf(value);
  if (idx >= 0) list.splice(idx, 1);
  if (list.length === 0) map.delete(key);
}

function cleanTokens(tokens: UsageTokens | undefined): UsageTokens {
  const out: UsageTokens = {};
  if (!tokens) return out;
  for (const k of TOKEN_KEYS) {
    const n = finiteNumber(tokens[k]);
    if (n !== undefined) out[k] = n;
  }
  return out;
}

function cleanRawUsage(raw: Record<string, number> | undefined): Record<string, number> | undefined {
  const out: Record<string, number> = {};
  if (raw) {
    for (const [k, v] of Object.entries(raw)) {
      const n = finiteNumber(v);
      if (n !== undefined && RAW_WHITELIST.has(k)) out[k] = n;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export interface RecordUsageResult {
  record: UsageRecord;
  added: boolean;
}

/** 账本实例（主进程单例；测试可通过构造 / initUsageLedger 注入临时目录）。 */
export class UsageLedger {
  readonly ledgerPath: string;
  readonly dataDir: string;
  private fd: number | null = null;
  private events: LedgerEvent[] = [];
  private eventSignatures = new Set<string>();

  // 六类内存索引（按设计 2.3.2）
  private byRequest = new Map<string, UsageRecord>();
  private byModel = new Map<string, UsageRecord[]>();
  private byRole = new Map<string, UsageRecord[]>();
  private byMessage = new Map<number, UsageRecord[]>();
  private byConversation = new Map<string, UsageRecord[]>();
  private bySource = new Map<UsageSource, UsageRecord[]>();

  private usageIdToRequest = new Map<string, string>();
  private deletedRecords = new Map<string, UsageRecord>();
  private deletedUsageIds = new Set<string>();
  private archivedConversationIds = new Set<string>();
  private boundMessageByRequest = new Map<string, number>();
  private pendingBindings = new Map<string, number>();
  private conversationByRequest = new Map<string, string>();
  private bindMeta = new Map<string, { conversation_id?: string; role_id?: string }>();

  constructor(dataDirOrLedgerPath: string) {
    if (dataDirOrLedgerPath.endsWith('.jsonl')) {
      this.ledgerPath = path.resolve(dataDirOrLedgerPath);
      this.dataDir = path.dirname(this.ledgerPath);
    } else {
      this.dataDir = path.resolve(dataDirOrLedgerPath);
      this.ledgerPath = path.join(this.dataDir, LEDGER_FILE_NAME);
    }
    this.load();
  }

  /** 启动/恢复后重放 JSONL；坏行（常见为尾行崩溃截断）跳过并警告，不阻断启动。 */
  load(): void {
    this.resetState();
    fs.mkdirSync(this.dataDir, { recursive: true });
    if (!fs.existsSync(this.ledgerPath)) return;
    const text = fs.readFileSync(this.ledgerPath, 'utf8');
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      let ev: LedgerEvent;
      try {
        ev = JSON.parse(line) as LedgerEvent;
      } catch (err) {
        console.warn(`[usageLedger] 跳过损坏/不完整事件行 ${this.ledgerPath}:${i + 1}`, err);
        continue;
      }
      if (!ev || typeof ev !== 'object' || !VALID_OPS.has(ev.op)) {
        console.warn(`[usageLedger] 跳过未知事件 ${this.ledgerPath}:${i + 1}`);
        continue;
      }
      this.events.push(ev);
      this.eventSignatures.add(JSON.stringify(ev));
      this.applyEvent(ev);
    }
  }

  private resetState(): void {
    this.events = [];
    this.eventSignatures.clear();
    this.byRequest.clear();
    this.byModel.clear();
    this.byRole.clear();
    this.byMessage.clear();
    this.byConversation.clear();
    this.bySource.clear();
    this.usageIdToRequest.clear();
    this.deletedRecords.clear();
    this.deletedUsageIds.clear();
    this.archivedConversationIds.clear();
    this.boundMessageByRequest.clear();
    this.pendingBindings.clear();
    this.conversationByRequest.clear();
    this.bindMeta.clear();
  }

  /** 单次 writeSync 追加一条完整事件（本地 FS 小写入原子）。 */
  private appendEvent(event: LedgerEvent): void {
    if (this.fd === null) this.fd = fs.openSync(this.ledgerPath, 'a');
    const line = JSON.stringify(event) + '\n';
    fs.writeSync(this.fd, line, undefined, 'utf8');
    this.events.push(event);
    this.eventSignatures.add(JSON.stringify(event));
    this.applyEvent(event);
  }

  /** 可选 fsync（默认关闭，性能优先）。 */
  flush(): void {
    if (this.fd !== null) fs.fsyncSync(this.fd);
  }

  close(): void {
    if (this.fd !== null) {
      try { fs.closeSync(this.fd); } catch (_) { /* ignore */ }
      this.fd = null;
    }
  }

  private indexRecord(rec: UsageRecord): void {
    const modelId = rec.model_id || 'legacy:unknown';
    pushTo(this.byModel, modelId, rec);
    if (rec.role_id) pushTo(this.byRole, rec.role_id, rec);
    const cid = rec.conversation_id || this.conversationByRequest.get(rec.request_id);
    if (cid) pushTo(this.byConversation, cid, rec);
    const source: UsageSource = USAGE_SOURCES.includes(rec.source) ? rec.source : 'missing';
    pushTo(this.bySource, source, rec);
    const mid = this.boundMessageByRequest.get(rec.request_id) ?? rec.message_id;
    if (mid !== undefined) pushTo(this.byMessage, mid, rec);
  }

  private unindexRecord(rec: UsageRecord): void {
    removeFrom(this.byModel, rec.model_id || 'legacy:unknown', rec);
    if (rec.role_id) removeFrom(this.byRole, rec.role_id, rec);
    const cid = rec.conversation_id || this.conversationByRequest.get(rec.request_id);
    if (cid) removeFrom(this.byConversation, cid, rec);
    const source: UsageSource = USAGE_SOURCES.includes(rec.source) ? rec.source : 'missing';
    removeFrom(this.bySource, source, rec);
    const mid = this.boundMessageByRequest.get(rec.request_id) ?? rec.message_id;
    if (mid !== undefined) removeFrom(this.byMessage, mid, rec);
  }

  private bindOne(id: string, messageId: number): void {
    const reqId = this.usageIdToRequest.get(id) ?? id;
    const rec = this.byRequest.get(reqId);
    if (!rec) {
      this.pendingBindings.set(reqId, messageId);
      return;
    }
    const oldMid = this.boundMessageByRequest.get(reqId);
    if (oldMid !== undefined) removeFrom(this.byMessage, oldMid, rec);
    this.boundMessageByRequest.set(reqId, messageId);
    pushTo(this.byMessage, messageId, rec);
  }

  /** 事件重放（幂等，供 load / appendEvent / importRecords 共用）。 */
  private applyEvent(ev: LedgerEvent): void {
    switch (ev.op) {
      case 'record': {
        const rec = ev.record;
        if (!rec || typeof rec.request_id !== 'string' || !rec.request_id) return;
        if (this.deletedUsageIds.has(rec.usage_id) || this.byRequest.has(rec.request_id)) return;
        this.byRequest.set(rec.request_id, rec);
        this.usageIdToRequest.set(rec.usage_id, rec.request_id);
        this.indexRecord(rec);
        const pending = this.pendingBindings.get(rec.request_id);
        if (pending !== undefined) {
          this.pendingBindings.delete(rec.request_id);
          this.bindOne(rec.request_id, pending);
        }
        return;
      }
      case 'bind': {
        const mid = ev.message_ids?.find((n) => typeof n === 'number' && Number.isFinite(n));
        const ids = [...(ev.usage_ids ?? []), ...(ev.request_id ? [ev.request_id] : [])];
        if (mid !== undefined) {
          for (const id of ids) this.bindOne(id, mid);
        }
        if (ev.conversation_id || ev.role_id) {
          const meta = { conversation_id: ev.conversation_id, role_id: ev.role_id };
          for (const id of ids) {
            const reqId = this.usageIdToRequest.get(id) ?? id;
            this.bindMeta.set(reqId, meta);
            const rec = this.byRequest.get(reqId);
            if (rec && ev.conversation_id) {
              const oldCid = rec.conversation_id || this.conversationByRequest.get(reqId);
              if (oldCid !== ev.conversation_id) {
                if (oldCid) removeFrom(this.byConversation, oldCid, rec);
                this.conversationByRequest.set(reqId, ev.conversation_id);
                pushTo(this.byConversation, ev.conversation_id, rec);
              }
            }
          }
        }
        return;
      }
      case 'delete': {
        const targets = new Set<string>(ev.usage_ids ?? []);
        for (const mid of ev.message_ids ?? []) {
          for (const rec of this.byMessage.get(mid) ?? []) targets.add(rec.usage_id);
          for (const rec of this.byRequest.values()) {
            if (rec.message_id === mid) targets.add(rec.usage_id);
          }
        }
        for (const uid of targets) {
          this.deletedUsageIds.add(uid);
          const reqId = this.usageIdToRequest.get(uid) ?? uid;
          const rec = this.byRequest.get(reqId);
          if (rec) {
            this.deletedRecords.set(rec.usage_id, rec);
            this.unindexRecord(rec);
            this.byRequest.delete(rec.request_id);
          }
        }
        return;
      }
      case 'archive':
        if (ev.conversation_id) this.archivedConversationIds.add(ev.conversation_id);
        return;
      case 'unarchive':
        if (ev.conversation_id) this.archivedConversationIds.delete(ev.conversation_id);
        return;
    }
  }

  /** 投影：把 bind 事件关联的 message_id / 会话元数据合并到返回副本，绝不改写已落盘记录。 */
  private materialize(rec: UsageRecord): UsageRecord {
    const meta = this.bindMeta.get(rec.request_id);
    const mid = this.boundMessageByRequest.get(rec.request_id) ?? rec.message_id;
    const cid = rec.conversation_id || meta?.conversation_id || this.conversationByRequest.get(rec.request_id);
    const rid = rec.role_id || meta?.role_id;
    return {
      ...rec,
      ...(mid !== undefined ? { message_id: mid } : {}),
      ...(cid !== undefined ? { conversation_id: cid } : {}),
      ...(rid !== undefined ? { role_id: rid } : {}),
    };
  }

  /**
   * 唯一记账入口：同 request_id 重复调用幂等（直接返回已有记录，不追加事件）。
   * normalized=null 或缺 usage → source='missing'、total_tokens=undefined、usage_available=false，绝不填 0。
   */
  recordUsage(input: UsageInput): UsageRecord {
    if (!input || typeof input.request_id !== 'string' || !input.request_id.trim()) {
      throw new Error('[usageLedger] recordUsage 缺少有效 request_id');
    }
    const existing = this.byRequest.get(input.request_id);
    if (existing) return this.materialize(existing);

    const normalized = input.normalized ?? null;
    const estimationMethod = input.estimation_method || normalized?.estimation_method;
    if (normalized?.source === 'estimated' && (!estimationMethod || !estimationMethod.trim())) {
      throw new Error('[usageLedger] source=estimated 必须提供 estimation_method');
    }

    let source: UsageSource = 'missing';
    let usageAvailable = false;
    let tokens: UsageTokens = {};
    if (normalized && normalized.available && (
      normalized.source === 'api' || normalized.source === 'gateway_total' || normalized.source === 'legacy'
    )) {
      tokens = cleanTokens(normalized.tokens);
      // 无权威总量且无分项 → 视为 missing（不写 0）。
      if (tokens.total_tokens !== undefined || tokens.input_tokens !== undefined || tokens.output_tokens !== undefined) {
        source = normalized.source;
        usageAvailable = true;
      }
    } else if (normalized?.source === 'estimated') {
      tokens = cleanTokens(normalized.tokens);
      source = 'estimated';
      usageAvailable = false;
    }

    const timestamp = new Date().toISOString();
    const rawUsage = cleanRawUsage(normalized?.raw_usage);
    const record: UsageRecord = {
      usage_id: deriveUsageId(input.request_id),
      request_id: input.request_id,
      ...(input.retry_of ? { retry_of: input.retry_of } : {}),
      attempt: typeof input.attempt === 'number' && Number.isFinite(input.attempt) ? input.attempt : 1,
      provider: input.provider || 'unknown',
      model_id: input.model_id || 'legacy:unknown',
      model_name: input.model_name || input.model_id || 'legacy:unknown',
      category: input.category || 'other',
      ...(input.conversation_id ? { conversation_id: input.conversation_id } : {}),
      ...(input.role_id ? { role_id: input.role_id } : {}),
      ...tokens,
      source,
      usage_available: usageAvailable,
      ...(source === 'estimated' && estimationMethod ? { estimation_method: estimationMethod } : {}),
      is_final: input.is_final ?? true,
      stream_interrupted: input.stream_interrupted ?? false,
      timestamp,
      ...(rawUsage ? { raw_usage: rawUsage } : {}),
    };
    this.appendEvent({ op: 'record', at: timestamp, record });
    return this.materialize(record);
  }

  /** 消息落库后精确关联一个或多个 request_id（工具多轮）。 */
  bindMessageToUsage(
    requestIds: readonly string[],
    messageId: number,
    meta?: { conversation_id?: string; role_id?: string }
  ): void {
    const known = requestIds.filter((id) => typeof id === 'string' && id && this.byRequest.has(id));
    if (known.length === 0 || !Number.isFinite(messageId)) return;
    this.appendEvent({
      op: 'bind',
      at: new Date().toISOString(),
      request_id: known.length === 1 ? known[0] : undefined,
      usage_ids: known.map(deriveUsageId),
      message_ids: [messageId],
      conversation_id: meta?.conversation_id,
      role_id: meta?.role_id,
    });
  }

  archiveConversation(conversationId: string): void {
    if (!conversationId || this.archivedConversationIds.has(conversationId)) return;
    this.appendEvent({ op: 'archive', at: new Date().toISOString(), conversation_id: conversationId });
  }

  unarchiveConversation(conversationId: string): void {
    if (!conversationId || !this.archivedConversationIds.has(conversationId)) return;
    this.appendEvent({ op: 'unarchive', at: new Date().toISOString(), conversation_id: conversationId });
  }

  /** 按 message_id 精确 tombstone；返回删除的记录数。 */
  deleteByMessageIds(ids: readonly number[]): number {
    const targets = new Set<string>();
    for (const mid of ids) {
      for (const rec of this.byMessage.get(mid) ?? []) targets.add(rec.usage_id);
      for (const rec of this.byRequest.values()) {
        if (rec.message_id === mid) targets.add(rec.usage_id);
      }
    }
    const usageIds = Array.from(targets);
    if (usageIds.length === 0) return 0;
    this.appendEvent({ op: 'delete', at: new Date().toISOString(), usage_ids: usageIds, message_ids: [...ids] });
    return usageIds.length;
  }

  /** 按 usage_id tombstone；返回删除的记录数。 */
  deleteByUsageIds(ids: readonly string[]): number {
    const usageIds = Array.from(new Set(ids.filter((id) => typeof id === 'string' && id)))
      .filter((id) => {
        const reqId = this.usageIdToRequest.get(id) ?? id;
        return this.byRequest.has(reqId);
      });
    if (usageIds.length === 0) return 0;
    this.appendEvent({ op: 'delete', at: new Date().toISOString(), usage_ids: usageIds });
    return usageIds.length;
  }

  /** 四视图唯一真源（委托 usageStats 纯函数）。 */
  getSummary(): UsageSummary {
    const active = Array.from(this.byRequest.values()).map((rec) => this.materialize(rec));
    return buildSummary(active, this.events.filter((ev) => ev.op === 'bind'), Array.from(this.archivedConversationIds));
  }

  /** 供 usage:list IPC 与 QA 断言；默认排除归档与 tombstone。 */
  getRecords(filter?: UsageRecordFilter): UsageRecord[] {
    const archived = this.archivedConversationIds;
    let list = Array.from(this.byRequest.values()).map((rec) => this.materialize(rec));
    if (!filter?.includeArchived) list = list.filter((rec) => !rec.conversation_id || !archived.has(rec.conversation_id));
    if (filter?.includeDeleted) {
      list = list.concat(Array.from(this.deletedRecords.values()).map((rec) => this.materialize(rec)));
    }
    if (!filter) return list;
    return list.filter((rec) => {
      if (filter.usage_id && rec.usage_id !== filter.usage_id) return false;
      if (filter.request_id && rec.request_id !== filter.request_id) return false;
      if (filter.conversation_id && rec.conversation_id !== filter.conversation_id) return false;
      if (filter.role_id && rec.role_id !== filter.role_id) return false;
      if (filter.model_id && rec.model_id !== filter.model_id) return false;
      if (filter.message_id !== undefined && rec.message_id !== filter.message_id) return false;
      if (filter.category && rec.category !== filter.category) return false;
      if (filter.source && rec.source !== filter.source) return false;
      return true;
    });
  }

  /** 导出完整事件流（备份/幂等合并）。 */
  exportRecords(): LedgerEvent[] {
    return JSON.parse(JSON.stringify(this.events)) as LedgerEvent[];
  }

  /** 按 usage_id / request_id 幂等合并外部事件，返回新增事件数。 */
  importRecords(events: readonly LedgerEvent[]): { added: number } {
    let added = 0;
    for (const ev of events) {
      if (!ev || typeof ev !== 'object' || !VALID_OPS.has(ev.op)) continue;
      if (ev.op === 'record') {
        const rec = ev.record;
        if (!rec || !rec.request_id || !rec.usage_id) continue;
        if (this.byRequest.has(rec.request_id) || this.usageIdToRequest.has(rec.usage_id)
          || this.deletedUsageIds.has(rec.usage_id) || this.deletedUsageIds.has(rec.request_id)) continue;
      } else {
        const sig = JSON.stringify(ev);
        if (this.eventSignatures.has(sig)) continue;
      }
      this.appendEvent(ev);
      added++;
    }
    return { added };
  }

  /** 委托 usageStats.reconcile 断言四恒等式偏差为 0。 */
  reconcile(): ReconcileResult {
    return reconcile(this.getSummary());
  }

  /** 可选压缩：把当前状态重写为规范事件流（保留 usage_id 与幂等语义），再重载。 */
  compact(): { events: number; snapshotPath: string } {
    const canonical: LedgerEvent[] = [];
    const at = new Date().toISOString();
    for (const rec of this.byRequest.values()) canonical.push({ op: 'record', at: rec.timestamp, record: rec });
    for (const ev of this.events) {
      if (ev.op === 'bind') canonical.push(ev);
    }
    for (const cid of this.archivedConversationIds) canonical.push({ op: 'archive', at, conversation_id: cid });
    for (const uid of this.deletedUsageIds) canonical.push({ op: 'delete', at, usage_ids: [uid] });
    const content = canonical.map((ev) => JSON.stringify(ev)).join('\n') + (canonical.length ? '\n' : '');
    const tmp = `${this.ledgerPath}.compact.tmp`;
    // 必须先释放自身 fd，否则 Windows 上 rename 覆盖已打开文件会 EPERM。
    this.close();
    fs.writeFileSync(tmp, content, 'utf8');
    try {
      fs.renameSync(tmp, this.ledgerPath);
    } catch (_) {
      fs.writeFileSync(this.ledgerPath, content, 'utf8');
      try { fs.unlinkSync(tmp); } catch (__) { /* ignore */ }
    }
    this.load();
    return { events: canonical.length, snapshotPath: this.ledgerPath };
  }
}

let singleton: UsageLedger | null = null;

/** 主进程懒初始化单例；测试/备份恢复可用 initUsageLedger 重绑定。 */
export function getUsageLedger(): UsageLedger {
  if (!singleton) singleton = new UsageLedger(resolveDefaultDataDir());
  return singleton;
}

export function initUsageLedger(dataDirOrLedgerPath: string): UsageLedger {
  if (singleton) singleton.close();
  singleton = new UsageLedger(dataDirOrLedgerPath);
  return singleton;
}

export function recordUsage(input: UsageInput): UsageRecord {
  return getUsageLedger().recordUsage(input);
}

export function bindMessageToUsage(
  requestIds: readonly string[],
  messageId: number,
  meta?: { conversation_id?: string; role_id?: string }
): void {
  getUsageLedger().bindMessageToUsage(requestIds, messageId, meta);
}

export function getUsageSummary(): UsageSummary {
  return getUsageLedger().getSummary();
}
