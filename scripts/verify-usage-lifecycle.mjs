#!/usr/bin/env node
/**
 * verify-usage-lifecycle.mjs
 * ---------------------------------------------------------------------------
 * v3.0.38 T04/T05 生命周期 & AC-12 行为级验证骨架（esbuild 真转译 + 临时目录隔离）。
 *
 * 状态策略：按 team-lead 锁定的 P0 契约预先起草断言；当对应实现尚未落地时，
 * 该分组报 SKIP 而不是硬失败，落地后自动切为真实断言。
 *
 * 锁定契约（P0 裁决）：
 *   - active 四视图（global/byRole/byMessage/byModel）排除归档，四条 reconcile 恒等式偏差全为 0；
 *   - UsageSummary.archivedByModel?: UsageStatRow[]（{id,name,tokens,calls}）按 model_id 聚合归档；
 *   - stats:modelUsage IPC 返回 byModel + archivedByModel 合并行 {modelId,name,tokens,calls}[]；
 *   - AC-12：删除聊天后消息统计减少、模型榜 token 不减（含归档）+ UI「含已归档」说明。
 *
 * 运行：node scripts/verify-usage-lifecycle.mjs
 * 退出码：仅 FAIL > 0 时为 1；SKIP 不阻塞。
 */
import { readFileSync, existsSync, mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const esbuild = require('esbuild');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const readMaybe = (p) => (existsSync(join(root, p)) ? readFileSync(join(root, p), 'utf8') : null);

/** 键序无关的规范化序列化，避免对象字面量键顺序造成假红。 */
function canon(v) {
  if (v === undefined) return 'undefined';
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  return '{' + Object.keys(v).sort()
    .filter((k) => v[k] !== undefined)
    .map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
}

/** esbuild 真转译 TS → CJS，在隔离作用域执行；可选 in-memory 源码变异。 */
function loadTs(relPath, stubs = {}, mutate = null) {
  let source = read(relPath).replace(/\r\n/g, '\n');
  if (mutate) source = mutate(relPath, source);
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

function buildModules(mutation = null) {
  const mutate = (relPath, text) => {
    if (!mutation || (mutation.file !== relPath && mutation.file !== 'source:' + relPath)) return text;
    if (!text.includes(mutation.from)) {
      throw new Error(`变异锚点未命中：${relPath} :: ${mutation.from.slice(0, 80)}`);
    }
    return text.replace(mutation.from, mutation.to);
  };
  const paramCompat = loadTs('electron/paramCompat.ts', {}, mutate);
  const usageStats = loadTs('electron/usageStats.ts', {}, mutate);
  const usageNormalizer = loadTs('electron/usageNormalizer.ts', { './paramCompat': paramCompat }, mutate);
  const usageLedger = loadTs('electron/usageLedger.ts', { './usageStats': usageStats }, mutate);
  return { paramCompat, usageStats, usageNormalizer, usageLedger };
}

/** 递归扫描 src/ 下的源码文本（用于 UI 标识断言，明确不是 GUI 测试）。 */
function findSourceText(needle, exts = ['.ts', '.tsx', '.js', '.jsx', '.json']) {
  const hits = [];
  const walk = (absDir) => {
    if (!existsSync(absDir)) return;
    for (const ent of readdirSync(absDir, { withFileTypes: true })) {
      const abs = join(absDir, ent.name);
      if (ent.isDirectory()) walk(abs);
      else if (exts.includes(ent.name.slice(ent.name.lastIndexOf('.')))) {
        const text = readFileSync(abs, 'utf8');
        if (text.includes(needle)) hits.push(abs.slice(root.length + 1).replace(/\\/g, '/'));
      }
    }
  };
  walk(join(root, 'src'));
  return hits;
}

/** 行为 + 源码双通道探测实现是否已落地，决定 SKIP / 实跑。 */
function detectCapabilities(mods, sourceOverrides = {}) {
  // 1) archivedByModel：用真实归档 fixture 调 buildSummary，只有返回数组才算落地
  let archivedByModel = false;
  try {
    const probe = mods.usageStats.buildSummary([{
      usage_id: 'u_probe', request_id: 'r_probe', attempt: 1, provider: 'openai',
      model_id: 'm_probe', model_name: 'Probe', category: 'chat',
      conversation_id: 'conv_probe', total_tokens: 7, source: 'api',
      usage_available: true, is_final: true, stream_interrupted: false, timestamp: '2026-01-01T00:00:00.000Z',
    }], [], { archivedConversationIds: ['conv_probe'] });
    archivedByModel = Array.isArray(probe.archivedByModel);
  } catch (_) { /* 未落地 */ }

  // 2) stats:modelUsage 合并投影：提取 main.ts 中 modelUsageProjection 函数体并在隔离作用域执行；
  //    提取失败则仅报 SKIP，不伪造 IPC 行为。
  const mainSrc = sourceOverrides['electron/main.ts'] ?? (readMaybe('electron/main.ts') || '');
  const projMatch = mainSrc.match(
    /const modelUsageProjection = \(\) => ([\s\S]{0,2000}?);\s*\r?\n\s*ipcMain\.handle\('stats:modelUsage'/
  );
  let projection = null;
  if (projMatch && projMatch[1].includes('archivedByModel')) {
    const body = projMatch[1].trim();
    const fnBody = body.startsWith('{') ? body : `return (${body.replace(/;$/, '')});`;
    try {
      // 投影体可能含 TS 泛型（如 new Map<string, ...>()），同样经 esbuild 真转译后再执行。
      const js = esbuild.transformSync(`const __fn = (getUsageSummary) => ${fnBody};`, {
        loader: 'ts', format: 'cjs', target: 'es2020', sourcefile: 'electron/main.ts#modelUsageProjection',
      }).code;
      // eslint-disable-next-line no-new-func
      projection = new Function(js + '\nreturn __fn;')();
    } catch (_) { projection = null; }
  }

  // 3) UI「含已归档」标识（文本/源码断言）：只认组件文件实际消费，避免仅录入 i18n 词条造成假绿
  const uiLabelHits = [
    ...findSourceText('含已归档', ['.tsx', '.jsx']),
    ...findSourceText('modelRankCumulative', ['.tsx', '.jsx']),
  ];

  // 4) legacy 迁移模块与 buildLegacyRecords 纯函数
  let migrate = null;
  if (existsSync(join(root, 'electron/migrateUsage.ts'))) {
    try {
      migrate = loadTs('electron/migrateUsage.ts', {
        './usageLedger': mods.usageLedger,
        './usageStats': mods.usageStats,
        './usageNormalizer': mods.usageNormalizer,
      });
    } catch (_) { migrate = null; }
  }
  const hasLegacyBuilder = Boolean(migrate && typeof migrate.buildLegacyRecords === 'function');

  return {
    archivedByModel: { ready: archivedByModel, reason: 'UsageSummary.archivedByModel 尚未由 buildSummary 产出（T04/T05 未落地）' },
    mergedModelUsageIpc: {
      ready: typeof projection === 'function',
      projection,
      reason: 'main.ts stats:modelUsage 尚未合并 archivedByModel（或投影形态需人工核对）',
    },
    archiveUiLabel: {
      ready: uiLabelHits.length > 0, hits: uiLabelHits,
      reason: 'src/ 下尚未检出「含已归档」UI 标识（T04 未落地）',
    },
    legacyMigration: {
      ready: hasLegacyBuilder, mod: migrate,
      reason: 'electron/migrateUsage.ts 尚未导出 buildLegacyRecords（T05 未落地）',
    },
    ledgerCore: { ready: true, reason: '' },
  };
}

function runSuite(mods, { verbose = true, sourceOverrides = {} } = {}) {
  const { usageNormalizer: N, usageStats: S, usageLedger: L } = mods;
  let pass = 0;
  let skip = 0;
  const failures = [];
  const skips = [];
  const ok = (cond, msg) => {
    if (cond) { pass++; if (verbose) console.log('  PASS  ' + msg); }
    else { failures.push(msg); if (verbose) console.log('  FAIL  ' + msg); }
  };
  const eq = (a, b, msg) => ok(canon(a) === canon(b),
    `${msg} (得到 ${canon(a)}，期望 ${canon(b)})`);
  const section = (t) => { if (verbose) console.log('\n=== ' + t + ' ==='); };
  const group = (title, gate, fn) => {
    section(title);
    if (!gate.ready) {
      skip++;
      skips.push(`${title} — ${gate.reason}`);
      if (verbose) console.log('  SKIP  ' + gate.reason);
      return;
    }
    fn();
  };

  const tempDir = mkdtempSync(join(tmpdir(), 'nianyu-usage-lifecycle-qa-'));
  process.env.NIANYU_DATA_DIR = tempDir;
  const cap = detectCapabilities(mods, sourceOverrides);
  const ledgers = [];
  const mkLedger = (sub) => {
    const l = new L.UsageLedger(join(tempDir, sub));
    ledgers.push(l);
    return l;
  };
  const mkNorm = (tokens) => ({
    source: 'api', available: true, tokens, raw_usage: { total_tokens: tokens.total_tokens },
  });
  const mkInput = (overrides = {}) => ({
    request_id: 'req-x', provider: 'openai', model_id: 'm1', model_name: 'Model 1',
    category: 'chat', normalized: mkNorm({ total_tokens: 100 }), ...overrides,
  });
  const ZERO_DELTAS = {
    'byRole+unattributed': 0, byModel: 0, 'byMessage+internal': 0, bySource: 0,
  };

  try {
    // ======================================================================
    group('1. AC-12 归档口径：active 四视图排除归档 + archivedByModel 含归档 + 四恒等式', cap.archivedByModel, () => {
      const l = mkLedger('ac12');
      const active = l.recordUsage(mkInput({
        request_id: 'ac12-active', role_id: 'role-A', model_id: 'm1', model_name: 'Model 1',
        normalized: mkNorm({ prompt_tokens: 60, completion_tokens: 40, total_tokens: 100 }),
      }));
      const archived = l.recordUsage(mkInput({
        request_id: 'ac12-archived', role_id: 'role-A', model_id: 'm2', model_name: 'Model 2',
        conversation_id: 'conv-deleted',
        normalized: mkNorm({ prompt_tokens: 40, completion_tokens: 30, total_tokens: 70 }),
      }));
      l.bindMessageToUsage(['ac12-active'], 101);
      l.bindMessageToUsage(['ac12-archived'], 102);

      const before = l.getSummary();
      eq(before.global.tokens, 170, '删聊天前 global.tokens=170（含即将归档的 70）');
      eq(before.byModel.map((r) => [r.id, r.tokens]), [['m1', 100], ['m2', 70]],
        '删聊天前 byModel 含 m1=100、m2=70');

      l.archiveConversation('conv-deleted');
      const after = l.getSummary();
      eq(after.byModel.map((r) => [r.id, r.tokens]), [['m1', 100]],
        '① 归档后 active byModel 不含归档的 m2');
      eq(after.archivedByModel.map((r) => ({ id: r.id, name: r.name, tokens: r.tokens, calls: r.calls })),
        [{ id: 'm2', name: 'Model 2', tokens: 70, calls: 1 }],
        '① archivedByModel 按 model_id 聚合归档记录（UsageStatRow 形状）');
      eq(after.global.tokens, 100, '③ 全局统计按 active 视图减少 70');
      eq(after.byRole.map((r) => [r.id, r.tokens]), [['role-A', 100]], '③ 角色统计按 active 视图减少 70');
      eq(after.byMessage, { 101: 100 }, '③ 消息统计按 active 视图减少（仅保留 101）');
      eq(after.archived.tokens, 70, '归档聚合单独累计 archived.tokens=70');
      eq(l.reconcile(), { ok: true, deltas: ZERO_DELTAS },
        '④ 四条 reconcile 恒等式偏差全为 0（archivedByModel 不参与 reconcile）');
      eq(S.reconcile(S.buildSummary(
        l.exportRecords().filter((e) => e.op === 'record').map((e) => e.record),
        l.exportRecords().filter((e) => e.op === 'bind'),
        { archivedConversationIds: ['conv-deleted'] }
      )), { ok: true, deltas: ZERO_DELTAS }, '④ buildSummary 纯函数路径四恒等式同样为 0');
      void active; void archived;
    });

    // ======================================================================
    group('2. AC-12 stats:modelUsage 合并榜 token 不减（删聊天前后对比）', cap.mergedModelUsageIpc, () => {
      const l = mkLedger('ac12-ipc');
      l.recordUsage(mkInput({ request_id: 'ipc-1', model_id: 'm1', model_name: 'Model 1',
        normalized: mkNorm({ total_tokens: 100 }) }));
      l.recordUsage(mkInput({ request_id: 'ipc-2', model_id: 'm2', model_name: 'Model 2',
        conversation_id: 'conv-del', normalized: mkNorm({ total_tokens: 70 }) }));
      const projection = cap.mergedModelUsageIpc.projection;
      const mergedBefore = projection(() => l.getSummary());
      eq(mergedBefore.map((r) => [r.modelId, r.tokens]), [['m1', 100], ['m2', 70]],
        '② 删聊天前 stats:modelUsage 合并榜含 100 + 70');
      l.archiveConversation('conv-del');
      const mergedAfter = projection(() => l.getSummary());
      eq(mergedAfter.map((r) => [r.modelId, r.tokens]), [['m1', 100], ['m2', 70]],
        '② 删聊天后合并榜 token 不减（含归档 m2=70）');
      ok(mergedAfter.reduce((s, r) => s + r.tokens, 0) >= mergedBefore.reduce((s, r) => s + r.tokens, 0),
        '② 合并榜总 token 不因归档而减少');
      ok(mergedAfter.every((r) => ['modelId', 'name', 'tokens', 'calls'].every((k) => k in r)),
        '② 合并榜行形状为 {modelId,name,tokens,calls}');
    });

    // ======================================================================
    group('3. AC-12 UI「含已归档」标识（文本/源码断言，非 GUI 测试）', cap.archiveUiLabel, () => {
      ok(cap.archiveUiLabel.hits.length > 0,
      '⑤ 统计页组件实际消费「含已归档」说明：' + cap.archiveUiLabel.hits.join(', '));
    });

    // ======================================================================
    group('4. T05 删除消息 tombstone 精确 + 内部调用不动', cap.ledgerCore, () => {
      const l = mkLedger('lifecycle-del');
      l.recordUsage(mkInput({ request_id: 'd1', normalized: mkNorm({ total_tokens: 11 }) }));
      l.recordUsage(mkInput({ request_id: 'd2', normalized: mkNorm({ total_tokens: 22 }) }));
      l.recordUsage(mkInput({ request_id: 'd3', normalized: mkNorm({ total_tokens: 33 }) }));
      l.recordUsage(mkInput({ request_id: 'd4', normalized: mkNorm({ total_tokens: 44 }) })); // 内部调用
      l.bindMessageToUsage(['d1', 'd2'], 10); // 同消息工具多轮
      l.bindMessageToUsage(['d3'], 11);
      eq(l.deleteByMessageIds([10]), 2, '删消息 10 精确 tombstone 两条绑定记录（工具多轮）');
      eq(l.getRecords().map((r) => r.request_id).sort(), ['d3', 'd4'], '默认视图仅剩 d3/d4');
      eq(l.getSummary().byMessage, { 11: 33 }, 'byMessage[10] 消失、byMessage[11] 保留');
      eq(l.getRecords({ includeDeleted: true }).length, 4, 'includeDeleted 可审计 tombstone 记录');
      eq(l.reconcile(), { ok: true, deltas: ZERO_DELTAS }, 'tombstone 后四恒等式偏差仍全为 0');
      eq(l.deleteByUsageIds([L.deriveUsageId('d3')]), 1, 'deleteByUsageIds 按 usage_id 精确 tombstone');
      eq(l.reconcile(), { ok: true, deltas: ZERO_DELTAS }, 'usage_id tombstone 后四恒等式仍为 0');
    });

    // ======================================================================
    group('5. T05 删除角色不级联 + 禁用/改名模型历史归属不丢', cap.ledgerCore, () => {
      const l = mkLedger('lifecycle-role-model');
      l.recordUsage(mkInput({ request_id: 'rm1', role_id: 'role-gone', model_id: 'm-stable',
        model_name: 'Old Name', normalized: mkNorm({ total_tokens: 60 }) }));
      l.recordUsage(mkInput({ request_id: 'rm2', role_id: 'role-gone', model_id: 'm-stable',
        model_name: 'New Name', normalized: mkNorm({ total_tokens: 40 }) }));
      const s = l.getSummary();
      eq(s.byRole.map((r) => [r.id, r.tokens]), [['role-gone', 100]],
        '删角色后账本 role_id 快照保留，不级联删记录');
      eq(s.byModel, [{ id: 'm-stable', name: 'New Name', tokens: 100, calls: 2 }],
        '模型改名不丢归属：同 model_id 合并 100，name 取调用时刻最新快照');
      eq(S.buildSummary(l.getRecords(), [], { roleNames: {} }).byRole[0].name, 'role-gone',
        '无角色名快照时以 role_id 作为桶 id（展示层解析「已删除角色(id)」）');
      const disabledRecs = l.getRecords().map((r) => ({ ...r, enabled: false }));
      eq(S.buildSummary(disabledRecs).byModel, [{ id: 'm-stable', name: 'New Name', tokens: 100, calls: 2 }],
        '禁用模型历史仍在榜：buildSummary 不按 enabled 过滤');
      eq(l.reconcile(), { ok: true, deltas: ZERO_DELTAS }, '角色/模型变更后四恒等式仍为 0');
    });

    // ======================================================================
    group('6. T05 导出→导入往返一致 + 重复导入幂等', cap.ledgerCore, () => {
      const src = mkLedger('io-src');
      src.recordUsage(mkInput({ request_id: 'io-1', normalized: mkNorm({ total_tokens: 15 }) }));
      src.recordUsage(mkInput({ request_id: 'io-2', normalized: mkNorm({ total_tokens: 25 }) }));
      src.bindMessageToUsage(['io-1'], 77);
      src.archiveConversation('conv-io');
      const events = src.exportRecords();
      const dst = mkLedger('io-dst');
      eq(dst.importRecords(events).added, events.length, '导入完整事件流，新增数 == 事件数');
      eq(dst.exportRecords(), events, '导出→导入往返事件流逐条一致');
      eq(dst.getSummary(), src.getSummary(), '导入后四视图与源账本逐视图一致');
      eq(dst.importRecords(events).added, 0, '重复导入同一事件流不重复（added=0）');
      eq(dst.getSummary(), src.getSummary(), '重复导入后统计不变');
      eq(dst.reconcile(), { ok: true, deltas: ZERO_DELTAS }, '导入后四恒等式偏差全为 0');
    });

    // ======================================================================
    group('7. T05 legacy 迁移来源标记 + manifest 回滚', cap.legacyMigration, () => {
      const m = cap.legacyMigration.mod;
      const store = {
        messages: [
          { id: 1, token_used: 120, conversation_id: 'c1', role_id: 'r1' },
          { id: 2, token_used: 0, conversation_id: 'c1', role_id: 'r1' },
        ],
        modelUsage: { 'm-old': { tokens: 300, calls: 4, name: 'Old Model' } },
      };
      const built = m.buildLegacyRecords(store, store.modelUsage || {});
      const records = Array.isArray(built) ? built : (built.records || []);
      const manifest = Array.isArray(built) ? null : built.manifest;
      ok(records.length === 2, 'legacy 构建产生 2 条记录（token_used>0 消息 + modelUsage 聚合）');
      ok(records.every((r) => r.source === 'legacy'), 'legacy 记录统一标 source=legacy');
      ok(records.every((r) => r.input_tokens === undefined && r.output_tokens === undefined),
        'legacy 记录不伪造 input/output 分项');
      eq(records.find((r) => r.message_id === 1)?.total_tokens, 120, '消息 token_used 映射为 total_tokens=120');
      eq(records.find((r) => r.model_id === 'm-old')?.raw_usage?.legacy_calls, 4,
        'modelUsage.calls 映射为 raw_usage.legacy_calls=4');
      const l = mkLedger('legacy-rollback');
      for (const rec of records) l.importRecords([{ op: 'record', at: rec.timestamp, record: rec }]);
      const rollbackIds = manifest?.usage_ids || records.map((r) => r.usage_id);
      eq(l.deleteByUsageIds(rollbackIds), records.length, '按 manifest.usage_ids 回滚清零全部 legacy 记录');
      eq(l.getRecords().length, 0, '回滚后活跃记录为 0');
      eq(l.reconcile(), { ok: true, deltas: ZERO_DELTAS }, '回滚后四恒等式仍为 0');
    });
  } finally {
    for (const l of ledgers) l.close();
    rmSync(tempDir, { recursive: true, force: true });
  }

  return { pass, fail: failures.length, skip, failures, skips };
}

// ============================================================================
// AC-12 / T05 变异测试（内存替换 esbuild 输入源码，不改仓库文件）
// ============================================================================
const MUTATIONS = [
  {
    name: 'L-M1 归档模型聚合失效（archivedByModel 不累计归档记录）',
    file: 'electron/usageStats.ts',
    from: '      addModelRow(archivedModelRows, rec, tokens, calls);',
    to: '      void archivedModelRows; /* MUTATION: archivedByModel disabled */',
  },
  {
    name: 'L-M2 stats:modelUsage 合并榜丢弃归档 token（archivedByModel 行计 0）',
    file: 'source:electron/main.ts',
    from: "    for (const r of [...summary.byModel, ...(summary.archivedByModel || [])]) {\n      const row = merged.get(r.id) ?? { modelId: r.id, name: r.name, tokens: 0, calls: 0 };\n      row.tokens += r.tokens;",
    to: "    for (const r of [...summary.byModel, ...(summary.archivedByModel || [])]) {\n      const row = merged.get(r.id) ?? { modelId: r.id, name: r.name, tokens: 0, calls: 0 };\n      row.tokens += (summary.archivedByModel || []).includes(r) ? 0 : r.tokens;",
  },
  {
    name: 'L-M3 删除消息 tombstone 失效（deleteByMessageIds 不产出删除目标）',
    file: 'electron/usageLedger.ts',
    from: '    const usageIds = Array.from(targets);',
    to: '    const usageIds = []; /* MUTATION: tombstone disabled */',
  },
];

function prepareMutation(m) {
  if (!m) return { mods: buildModules(), sourceOverrides: {} };
  if (m.file.startsWith('source:')) {
    const rel = m.file.slice('source:'.length);
    const text = read(rel).replace(/\r\n/g, '\n');
    if (!text.includes(m.from)) throw new Error(`变异锚点未命中：${rel} :: ${m.from.slice(0, 80)}`);
    return { mods: buildModules(), sourceOverrides: { [rel]: text.replace(m.from, m.to) } };
  }
  return { mods: buildModules(m), sourceOverrides: {} };
}

const res = runSuite(buildModules(), { verbose: true });
console.log('\n' + '='.repeat(70));
console.log(`AC-12/T05 主套件：${res.pass} PASS / ${res.fail} FAIL / ${res.skip} SKIP`);
for (const s of res.skips) console.log('  [待落地] ' + s);
if (res.failures.length) {
  console.log('\n失败断言：');
  for (const f of res.failures) console.log('  - ' + f);
}

console.log('\n########## AC-12/T05 变异测试（内存变异，源码零修改） ##########');
let killed = 0;
for (const m of MUTATIONS) {
  let mutated;
  try {
    const { mods, sourceOverrides } = prepareMutation(m);
    mutated = runSuite(mods, { verbose: false, sourceOverrides });
  } catch (e) {
    mutated = { pass: 0, fail: 1, skip: 0, failures: ['变异模块执行异常: ' + String(e.message)] };
  }
  const isKilled = mutated.fail > 0 && mutated.skip === res.skip;
  if (isKilled) killed++;
  console.log(`  ${isKilled ? 'PASS 杀死' : 'FAIL 存活'}  ${m.name}  (${mutated.pass} PASS / ${mutated.fail} FAIL / ${mutated.skip} SKIP)`);
  for (const f of mutated.failures.slice(0, 3)) console.log('        ↳ ' + f);
}
console.log(`\n===== 变异测试：${killed}/${MUTATIONS.length} 组被杀死 =====`);
console.log(`\n===== 总计：${res.pass + killed} 项通过 / ${res.fail + (MUTATIONS.length - killed)} 项失败 =====`);
process.exit(res.fail === 0 && res.skip === 0 && killed === MUTATIONS.length ? 0 : 1);
