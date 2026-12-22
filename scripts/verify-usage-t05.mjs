#!/usr/bin/env node
/**
 * verify-usage-t05.mjs
 * ---------------------------------------------------------------------------
 * v3.0.38 T05 生命周期 / 迁移 / 导出导入 / 回滚行为闸门。
 *
 * 数据安全：所有落盘演练均在 os.tmpdir()/mkdtempSync 隔离目录，先设 NIANYU_DATA_DIR
 * 再构造账本，finally 清理；绝不触碰真实用户数据目录。
 *
 * 覆盖 AC-12/13/14/15：删除钩子、备份含账本、导出 usage 块、导入幂等、
 * legacy 迁移幂等+manifest 回滚+冲突暂停、store.json 零改动、模型禁用历史保留。
 *
 * 运行：node scripts/verify-usage-t05.mjs
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const esbuild = require('esbuild');
const AdmZip = require('adm-zip');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

let pass = 0;
let fail = 0;
const ok = (cond, msg) => {
  if (cond) { pass++; console.log('  PASS  ' + msg); }
  else { fail++; console.log('  FAIL  ' + msg); }
};
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg} (得到 ${JSON.stringify(a)}，期望 ${JSON.stringify(b)})`);
const section = (t) => console.log('\n=== ' + t + ' ===');

function loadTs(relPath, stubs = {}) {
  const source = read(relPath).replace(/\r\n/g, '\n');
  const js = esbuild.transformSync(source, {
    loader: 'ts', format: 'cjs', target: 'es2020', sourcefile: relPath,
  }).code;
  const mod = { exports: {} };
  const req = (id) => (Object.prototype.hasOwnProperty.call(stubs, id) ? stubs[id] : require(id));
  // eslint-disable-next-line no-new-func
  new Function('exports', 'require', 'module', '__filename', '__dirname', js)(
    mod.exports, req, mod, relPath, root
  );
  return mod.exports;
}

const tempDir = mkdtempSync(join(tmpdir(), 'nianyu-usage-t05-'));
process.env.NIANYU_DATA_DIR = tempDir;

const stats = loadTs('electron/usageStats.ts');
const paramCompat = loadTs('electron/paramCompat.ts');
const normalizer = loadTs('electron/usageNormalizer.ts', { './paramCompat': paramCompat });
const ledgerMod = loadTs('electron/usageLedger.ts', { './usageStats': stats });
const migration = loadTs('electron/migrateUsage.ts', { './usageLedger': ledgerMod });
const exportUtil = loadTs('src/utils/export.ts');
const mainSrc = read('electron/main.ts');
const dbSrc = read('electron/db.ts');

const mkInput = (overrides = {}) => ({
  request_id: 'req-default', provider: 'openai', model_id: 'm1', model_name: 'Model 1',
  category: 'chat', normalized: normalizer.normalizeUsage('openai', { usage: { total_tokens: 100 } }),
  ...overrides,
});

try {
  // ==========================================================================
  section('1. 生命周期钩子（静态契约）');
  // ==========================================================================
  ok(/archiveConversation\(String\(id\)\)/.test(mainSrc), "chats:delete 调用 ledger.archiveConversation（软删不物理删账本）");
  ok(/chats:clearMessages[\s\S]{0,300}archiveConversation\(chatId\)/.test(mainSrc), 'chats:clearMessages 归档账本会话');
  ok(/messages:deleteOnly[\s\S]{0,260}deleteByMessageIds\(\[msgId\]\)/.test(mainSrc), 'messages:deleteOnly 精确 tombstone');
  const rollbackHits = (mainSrc.match(/deleteByMessageIds\((\w+)\.deletedMessageIds\)/g) || []).length;
  ok(rollbackHits >= 4, `rollback 系列 ${rollbackHits} 处按 deletedMessageIds tombstone`);
  ok(/deletedMessageIds\?: number\[\]/.test(dbSrc) && /deletedMessageIds: Array\.from\(ids\)/.test(dbSrc),
    'db.rollbackMessages 返回被删 id 集合（additive）');
  ok(/getUsageLedger\(\)\.load\(\)/.test(mainSrc), '备份恢复后重新 load 账本');
  ok((mainSrc.match(/getUsageLedger\(\)\.load\(\)/g) || []).length >= 3, '三类备份恢复路径均重载账本');
  // 删角色不改账本：main.ts roles:delete 片段内无账本调用
  const roleDeleteIdx = mainSrc.indexOf("ipcMain.handle('roles:delete'");
  const roleDeleteBlock = mainSrc.slice(roleDeleteIdx, roleDeleteIdx + 1400);
  ok(roleDeleteIdx > 0 && !/archiveConversation|deleteByMessageIds|deleteByUsageIds/.test(roleDeleteBlock),
    '删角色不级联账本（role_id 快照保留）');

  // ==========================================================================
  section('2. db.ts 委托账本 + 旧写入口 no-op');
  // ==========================================================================
  ok(/getUsageLedger\(\)\.getSummary\(\)/.test(dbSrc), 'getRoleStats 委托账本 summary');
  ok(/getUsageLedger\(\)/.test(dbSrc.slice(dbSrc.indexOf('getModelStats()'))), 'getModelStats 委托账本 summary');
  ok(/summary\.archivedByModel/.test(dbSrc), 'getModelStats 合并 byModel + archivedByModel');
  ok(!/enabled\.has\(id\)/.test(dbSrc.slice(dbSrc.indexOf('getModelStats()'))), 'getModelStats 移除 enabled 过滤（AC-15）');
  ok(/console\.warn\('\[usage\] recordModelUsage 已废弃/.test(dbSrc), 'recordModelUsage 改 no-op + warn');
  ok(!/this\.store\.modelUsage\[modelId\] = e/.test(dbSrc), '旧函数不再写 store.modelUsage');

  // ==========================================================================
  section('3. 备份整包含 usage-ledger.jsonl（真转译 + 临时目录）');
  // ==========================================================================
  const backup = loadTs('electron/backup.ts', {
    electron: { app: { getVersion: () => 'test' } },
    './secureStore': { encryptBackup: (buf) => buf, decryptBackup: (buf) => buf, isEncrypted: () => false },
    './portableBackup': {
      createPortableBackup: () => ({}), restorePortableBackup: () => {}, peekBackupInfo: () => ({}),
      detectBackupKind: () => 'unknown', isBackupNewer: () => false,
      isExcludedFromBackup: () => false, isPortableBackupFile: () => false, needsPassphrase: () => false,
    },
  });
  const dataDir = join(tempDir, 'backup-data');
  const l0 = new ledgerMod.UsageLedger(dataDir);
  l0.recordUsage(mkInput({ request_id: 'bk-1' }));
  l0.close();
  const zipPath = join(tempDir, 'backup-test.ny');
  backup.createBackup(dataDir, zipPath, 'test');
  const zip = new AdmZip(zipPath);
  const names = zip.getEntries().map((e) => e.entryName.replace(/\\/g, '/'));
  ok(names.includes('data/usage-ledger.jsonl'), 'createBackup 整包自动包含 data/usage-ledger.jsonl');
  const ledgerText = zip.readAsText('data/usage-ledger.jsonl');
  ok(ledgerText.includes('bk-1'), '备份内账本事件包含真实请求（可审计）');
  ok(!ledgerText.includes('SECRET'), '备份内账本无 prompt 正文');

  // ==========================================================================
  section('4. legacy 迁移：纯函数构建 + 幂等 + store.json 零改动');
  // ==========================================================================
  const store = {
    messages: [
      { id: 7, token_used: 120, conversation_id: 'c1', role_id: 'r1', timestamp: '2026-01-01T00:00:00.000Z' },
      { id: 8, token_used: 0, conversation_id: 'c1', role_id: 'r1' },
    ],
    modelUsage: { 'm-old': { tokens: 300, calls: 4, name: 'Old Model' } },
  };
  const storeSnapshot = JSON.stringify(store);
  const built = migration.buildLegacyRecords(store, store.modelUsage);
  eq(built.records.length, 2, 'legacy 构建 2 条（token_used>0 消息 + modelUsage 聚合）');
  ok(built.records.every((r) => r.source === 'legacy'), '全部标 source=legacy');
  ok(built.records.every((r) => r.input_tokens === undefined && r.output_tokens === undefined), 'legacy 不伪造分项');
  eq(built.records.find((r) => r.message_id === 7)?.total_tokens, 120, '消息 token_used → total_tokens');
  eq(built.records.find((r) => r.model_id === 'm-old')?.raw_usage?.legacy_calls, 4, 'modelUsage.calls → raw_usage.legacy_calls');
  eq(built.records.find((r) => r.model_id === 'm-old')?.model_name, 'Old Model', 'modelUsage.name 快照保留');
  eq(built.manifest.usage_ids.length, 2, 'manifest.usage_ids 覆盖全部迁移记录');
  eq(JSON.stringify(store), storeSnapshot, 'buildLegacyRecords 不修改入参 store');

  const migDir = join(tempDir, 'migration-data');
  mkdirSync(migDir, { recursive: true });
  const storePath = join(migDir, 'store.json');
  writeFileSync(storePath, JSON.stringify(store, null, 2), 'utf8');
  const storeBefore = readFileSync(storePath, 'utf8');
  const l1 = new ledgerMod.UsageLedger(migDir);
  const applied = migration.applyMigration(migDir, l1, { store, modelUsage: store.modelUsage, now: '2026-01-01T00:00:00.000Z' });
  eq([applied.skipped, applied.added], [false, 2], '首次迁移新增 2 条账目');
  ok(existsSync(join(migDir, migration.MIGRATION_DONE_FILE)), '写入 _migration.done 标记');
  ok(existsSync(join(migDir, migration.MIGRATION_MANIFEST_FILE)), '写入 _migration-manifest.json');
  eq(readFileSync(storePath, 'utf8'), storeBefore, '迁移前后 store.json 字节完全一致（零改动）');
  eq(l1.getRecords().filter((r) => r.source === 'legacy').length, 2, '迁移记录落账本');
  const appliedAgain = migration.applyMigration(migDir, l1, { store, modelUsage: store.modelUsage });
  eq([appliedAgain.skipped, appliedAgain.added], [true, 0], '重复迁移幂等（done 存在即跳过）');
  eq(l1.getRecords().length, 2, '重复迁移不产生重复记录');
  ok(l1.reconcile().ok, '迁移后四恒等式偏差 0');

  // 回滚
  const rolled = migration.rollbackMigration(migDir, l1);
  eq([rolled.skipped, rolled.removed], [false, 2], '回滚按 manifest 清零 2 条 legacy 记录');
  ok(!existsSync(join(migDir, migration.MIGRATION_DONE_FILE)), '回滚删除 done 标记');
  ok(existsSync(join(migDir, migration.MIGRATION_MANIFEST_FILE)), '回滚保留 manifest 供审计');
  eq(l1.getRecords().length, 0, '回滚后活跃记录为 0');
  eq(readFileSync(storePath, 'utf8'), storeBefore, '回滚后 store.json 仍零改动');
  ok(l1.reconcile().ok, '回滚后四恒等式偏差 0');

  // 冲突态：manifest 存在但 done 缺失 → 暂停
  const conflictDir = join(tempDir, 'migration-conflict');
  mkdirSync(conflictDir, { recursive: true });
  writeFileSync(join(conflictDir, migration.MIGRATION_MANIFEST_FILE), JSON.stringify(built.manifest), 'utf8');
  const lConflict = new ledgerMod.UsageLedger(conflictDir);
  let paused = false;
  try { migration.applyMigration(conflictDir, lConflict, { store }); } catch (e) { paused = String(e.message).includes('E_MIGRATION_STATE_CONFLICT'); }
  ok(paused, 'manifest 存在但 done 缺失 → 抛 E_MIGRATION_STATE_CONFLICT 暂停');
  eq(lConflict.getRecords().length, 0, '冲突态暂停时未写入任何账目');

  // ==========================================================================
  section('5. 导出 usage 块 + 导入往返幂等（AC-13）');
  // ==========================================================================
  const ioDir = join(tempDir, 'io');
  const src = new ledgerMod.UsageLedger(ioDir);
  const r1 = src.recordUsage(mkInput({ request_id: 'io-1', role_id: 'r1' }));
  const r2 = src.recordUsage(mkInput({ request_id: 'io-2', provider: 'openai', normalized: null }));
  src.bindMessageToUsage(['io-1'], 42, { conversation_id: 'c1', role_id: 'r1' });
  const exported = JSON.parse(exportUtil.buildChatExport(
    [{ id: 42, sender_type: 'ai', sender_name: 'A', content: 'hi', chat_type: 'single', chat_id: 'c1' }],
    { usage: src.getRecords() }
  ));
  const usageBlock = exported[0].extra.nianyu.usage;
  eq(usageBlock.length, 1, '导出只取精确绑定到 message_id 的 usage');
  ok(['usage_id', 'request_id', 'source', 'input_tokens', 'output_tokens', 'total_tokens', 'estimation_method', 'model_id', 'timestamp']
    .every((k) => k in usageBlock[0]), '导出 usage 块含全部 9 个契约字段');
  eq(usageBlock[0].usage_id, r1.usage_id, '导出 usage_id 与账本一致');
  ok(/"usage":\s*\[\]/.test(exportUtil.buildChatExport([{ id: 42, sender_type: 'ai', content: 'x', chat_type: 'single', chat_id: 'c1' }])),
    '未传 usage 时输出空数组，不伪造 token');

  const dst = new ledgerMod.UsageLedger(join(tempDir, 'io-dst'));
  const events = src.exportRecords();
  eq(dst.importRecords(events).added, events.length, '导入全部事件');
  eq(dst.getSummary(), src.getSummary(), '导入后四视图与源账本一致');
  eq(dst.importRecords(events).added, 0, '重复导入 added=0（幂等）');
  eq(dst.getSummary(), src.getSummary(), '重复导入后统计不变');
  ok(dst.reconcile().ok, '导入后四恒等式偏差 0');
  ok(r2.total_tokens === undefined, 'missing 记录 total_tokens 仍为 undefined');
  const files = readdirSync(ioDir);
  ok(files.includes('usage-ledger.jsonl'), '账本独立文件 usage-ledger.jsonl 落盘');

  // ==========================================================================
  section('6. AC-15 模型禁用后历史归属保留');
  // ==========================================================================
  const modelDir = join(tempDir, 'model-history');
  const lm = new ledgerMod.UsageLedger(modelDir);
  lm.recordUsage(mkInput({ request_id: 'mh-1', model_id: 'm-stable', model_name: 'Old Name', normalized: normalizer.normalizeUsage('openai', { usage: { total_tokens: 60 } }) }));
  lm.recordUsage(mkInput({ request_id: 'mh-2', model_id: 'm-stable', model_name: 'New Name', normalized: normalizer.normalizeUsage('openai', { usage: { total_tokens: 40 } }) }));
  lm.recordUsage(mkInput({ request_id: 'mh-3', model_id: 'm-archived', model_name: 'Archived', conversation_id: 'deleted', normalized: normalizer.normalizeUsage('openai', { usage: { total_tokens: 25 } }) }));
  lm.archiveConversation('deleted');
  const merged = new Map();
  const s = lm.getSummary();
  for (const r of [...s.byModel, ...(s.archivedByModel || [])]) {
    const row = merged.get(r.id) ?? { tokens: 0, calls: 0 };
    row.tokens += r.tokens;
    row.calls += r.calls;
    merged.set(r.id, row);
  }
  eq(merged.get('m-stable')?.tokens, 100, '改名后同 model_id 合并历史 100');
  eq(merged.get('m-archived')?.tokens, 25, '禁用/归档模型历史仍在榜（25）');
  ok(lm.reconcile().ok, 'AC-15 场景四恒等式偏差 0');
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}

console.log(`\n===== T05 验证结果：${pass} PASS / ${fail} FAIL =====`);
if (fail > 0) process.exit(1);
