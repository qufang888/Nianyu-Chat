/**
 * 念语 v3.0.38 · 历史 token 数据迁移与回滚（设计 2.8）。
 * ============================================================================
 * 数据安全红线：
 *   1. 只向账本追加 record/delete 事件，**绝不修改 store.json 或任何原有消息字段**；
 *   2. 幂等：_migration.done 存在即跳过（缺失 manifest 时抛错暂停，不猜测）；
 *   3. 可回滚：manifest 记录全部 usage_ids，rollback 按清单追加 op:'delete' 后删除标记；
 *   4. 状态冲突（manifest 存在但 done 缺失 / done 存在但 manifest 缺失）一律抛错暂停，交由用户裁决。
 *
 * QA 可直接 esbuild 转译 + new Function 执行 buildLegacyRecords（纯函数，零 Electron mock）。
 */
import fs from 'node:fs';
import path from 'node:path';
import type { LedgerEvent, UsageRecord } from '../src/types';
import { deriveUsageId } from './usageLedger';

export const MIGRATION_MANIFEST_FILE = '_migration-manifest.json';
export const MIGRATION_DONE_FILE = '_migration.done';

interface LegacyMessageLike {
  id?: number;
  token_used?: number;
  conversation_id?: string;
  chat_id?: string;
  chat_type?: string;
  role_id?: string;
  sender_name?: string;
  timestamp?: string;
}

interface LegacyModelUsageEntry {
  tokens?: number;
  calls?: number;
  name?: string;
}

export interface LegacyStoreLike {
  messages?: LegacyMessageLike[];
  modelUsage?: Record<string, LegacyModelUsageEntry>;
}

export interface LegacyManifest {
  version: 1;
  createdAt: string;
  count: number;
  usage_ids: string[];
}

export interface LegacyBuildResult {
  records: UsageRecord[];
  manifest: LegacyManifest;
}

export interface MigrationApplyResult {
  skipped: boolean;
  added: number;
  count: number;
  manifestPath: string;
  donePath: string;
}

export interface MigrationRollbackResult {
  skipped: boolean;
  removed: number;
  manifestPath: string;
  donePath: string;
}

function finite(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

function isoOf(v: unknown): string {
  return typeof v === 'string' && v.trim() && !Number.isNaN(Date.parse(v))
    ? new Date(v).toISOString()
    : new Date(0).toISOString();
}

/**
 * 纯函数：从旧 store.messages / store.modelUsage 构建 legacy 账目与回滚清单。
 * 只复制计数与 ID，不修改入参；token_used<=0 的消息跳过（避免 0 污染 token 总量）。
 */
export function buildLegacyRecords(
  store: LegacyStoreLike | null | undefined,
  modelUsage?: Record<string, LegacyModelUsageEntry>,
  now: string = new Date().toISOString()
): LegacyBuildResult {
  const records: UsageRecord[] = [];
  const messages = Array.isArray(store?.messages) ? store!.messages! : [];
  for (const m of messages) {
    const tokens = finite(m.token_used);
    if (tokens === undefined || tokens <= 0) continue;
    const id = finite(m.id);
    const requestId = `legacy:msg:${id ?? `${tokens}:${m.timestamp || ''}:${records.length}`}`;
    const rec: UsageRecord = {
      usage_id: deriveUsageId(requestId),
      request_id: requestId,
      attempt: 1,
      provider: 'legacy:unknown',
      model_id: 'legacy:unknown',
      model_name: '历史记录',
      category: 'chat',
      ...(m.conversation_id || m.chat_id ? { conversation_id: m.conversation_id || m.chat_id } : {}),
      ...(m.role_id ? { role_id: m.role_id } : {}),
      ...(id !== undefined ? { message_id: id } : {}),
      total_tokens: tokens,
      source: 'legacy',
      usage_available: false,
      is_final: true,
      stream_interrupted: false,
      timestamp: isoOf(m.timestamp),
    };
    records.push(rec);
  }

  const usage = modelUsage || store?.modelUsage || {};
  for (const [modelId, entry] of Object.entries(usage)) {
    if (!entry || typeof entry !== 'object') continue;
    const tokens = finite(entry.tokens);
    if (tokens === undefined || tokens <= 0) continue;
    const requestId = `legacy:modelUsage:${modelId}`;
    records.push({
      usage_id: deriveUsageId(requestId),
      request_id: requestId,
      attempt: 1,
      provider: 'legacy:unknown',
      model_id: modelId,
      model_name: entry.name || modelId,
      category: 'other',
      total_tokens: tokens,
      source: 'legacy',
      usage_available: false,
      is_final: true,
      stream_interrupted: false,
      timestamp: now,
      raw_usage: { legacy_calls: finite(entry.calls) ?? 1 },
    });
  }

  return {
    records,
    manifest: {
      version: 1,
      createdAt: now,
      count: records.length,
      usage_ids: records.map((r) => r.usage_id),
    },
  };
}

/** 安全写小文件：临时文件 + rename，绝不覆盖已有目标以外的文件。 */
function writeJsonAtomic(filePath: string, value: unknown): void {
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, filePath);
}

function readStore(dataDir: string): LegacyStoreLike {
  const storePath = path.join(dataDir, 'store.json');
  if (!fs.existsSync(storePath)) return {};
  // readText 同时支持明文与 AES 信封，只读不改文件。
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { readText } = require('./secureStore') as { readText(filePath: string): string };
  return JSON.parse(readText(storePath)) as LegacyStoreLike;
}

/**
 * 启动迁移（幂等）。opts.store / opts.modelUsage 可注入，供测试在临时目录里演练，
 * 不影响生产路径；生产始终只读 dataDir/store.json。
 */
export function applyMigration(
  dataDir: string,
  ledger: { importRecords(events: readonly LedgerEvent[]): { added: number } },
  opts?: { store?: LegacyStoreLike; modelUsage?: Record<string, LegacyModelUsageEntry>; now?: string }
): MigrationApplyResult {
  fs.mkdirSync(dataDir, { recursive: true });
  const manifestPath = path.join(dataDir, MIGRATION_MANIFEST_FILE);
  const donePath = path.join(dataDir, MIGRATION_DONE_FILE);
  const hasDone = fs.existsSync(donePath);
  const hasManifest = fs.existsSync(manifestPath);

  if (hasDone && !hasManifest) {
    throw new Error('E_MIGRATION_MANIFEST_MISSING：迁移标记存在但 manifest 缺失，已暂停，未改动任何数据');
  }
  if (!hasDone && hasManifest) {
    throw new Error('E_MIGRATION_STATE_CONFLICT：manifest 存在但迁移未完成，已暂停，请人工确认后处理');
  }
  if (hasDone) {
    return { skipped: true, added: 0, count: 0, manifestPath, donePath };
  }

  const store = opts?.store ?? readStore(dataDir);
  const built = buildLegacyRecords(store, opts?.modelUsage, opts?.now);
  const events: LedgerEvent[] = built.records.map((rec) => ({ op: 'record', at: rec.timestamp, record: rec }));
  // 先写 manifest 再写 done：中途崩溃会留下「manifest 有 / done 无」的冲突态，按红线暂停而非猜测。
  writeJsonAtomic(manifestPath, built.manifest);
  const added = events.length ? ledger.importRecords(events).added : 0;
  fs.writeFileSync(donePath, built.manifest.createdAt + '\n', 'utf8');
  return { skipped: false, added, count: built.records.length, manifestPath, donePath };
}

/** 回滚：按 manifest.usage_ids 追加 delete tombstone，删除 done 标记；manifest 保留供审计。 */
export function rollbackMigration(
  dataDir: string,
  ledger: {
    deleteByUsageIds(ids: readonly string[]): number;
  }
): MigrationRollbackResult {
  const manifestPath = path.join(dataDir, MIGRATION_MANIFEST_FILE);
  const donePath = path.join(dataDir, MIGRATION_DONE_FILE);
  if (!fs.existsSync(donePath)) {
    return { skipped: true, removed: 0, manifestPath, donePath };
  }
  if (!fs.existsSync(manifestPath)) {
    throw new Error('E_MIGRATION_MANIFEST_MISSING：迁移标记存在但 manifest 缺失，已暂停，未改动任何数据');
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Partial<LegacyManifest>;
  if (manifest.version !== 1 || !Array.isArray(manifest.usage_ids)
    || !manifest.usage_ids.every((id) => typeof id === 'string' && id)) {
    throw new Error('E_MIGRATION_MANIFEST_INVALID：manifest 无法安全解读，已暂停，未改动任何数据');
  }
  const removed = ledger.deleteByUsageIds(manifest.usage_ids);
  fs.unlinkSync(donePath);
  return { skipped: false, removed, manifestPath, donePath };
}
