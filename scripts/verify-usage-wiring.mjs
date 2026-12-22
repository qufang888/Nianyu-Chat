#!/usr/bin/env node
/**
 * verify-usage-wiring.mjs
 * ---------------------------------------------------------------------------
 * v3.0.38 T03 调用点全量接入与 IPC 契约闸门（TypeScript AST 静态扫描 + 真实账本对账）。
 *
 * 覆盖：
 *   A. 设计 1.3 的 27 个可记账调用入口逐条核对 UsageContext 末参（AST 精确参数计数 + category）；
 *   B. 全仓 recordModelUsage( 调用点 = 0（仅保留 db.ts 函数定义）；
 *   C. 所有 AI 消息 dm.addMessage 后紧跟 bindMessageToUsage（精确关联 message_id）；
 *   D. 6 个 IPC channel 在 main / preload / src/ipc 三处齐全 + initUsageLedger 启动初始化；
 *   E. 真实账本（临时目录）四视图对账四恒等式偏差 0。
 *
 * 运行：node scripts/verify-usage-wiring.mjs
 */
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const esbuild = require('esbuild');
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

const mainSrc = read('electron/main.ts');
const mainLines = mainSrc.split(/\r?\n/);
const proactiveSrc = read('electron/proactive.ts');
const preloadSrc = read('electron/preload.ts');
const ipcSrc = read('src/ipc.ts');
const aiSrc = read('electron/ai.ts');
const dbSrc = read('electron/db.ts');

/** 用 TS AST 收集所有对指定函数名的调用及其实参个数、末参文本。 */
function collectCalls(source, fileName, names) {
  const sf = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true);
  const out = [];
  const visit = (node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && names.includes(node.expression.text)) {
      const pos = sf.getLineAndCharacterOfPosition(node.getStart(sf));
      const last = node.arguments[node.arguments.length - 1];
      out.push({
        name: node.expression.text,
        file: fileName,
        args: node.arguments.length,
        line: pos.line + 1,
        lastText: last ? last.getText(sf).replace(/\s+/g, ' ').trim() : '',
        snippet: node.getText(sf).slice(0, 220).replace(/\s+/g, ' '),
      });
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

const TRACKED = ['queryAI', 'streamAI', 'aiCompleteRole', 'testConnection', 'detectCapabilities'];
const mainCalls = collectCalls(mainSrc, 'electron/main.ts', TRACKED);
const proactiveCalls = collectCalls(proactiveSrc, 'electron/proactive.ts', TRACKED);
const aiCalls = collectCalls(aiSrc, 'electron/ai.ts', TRACKED);
const allCalls = [...mainCalls, ...proactiveCalls, ...aiCalls];

const MIN_ARGS = { queryAI: 5, streamAI: 6, aiCompleteRole: 3, testConnection: 2, detectCapabilities: 3 };

/** 末参若为变量（如 usageCtx / probeCtx），回溯最近一处 const 定义取 category 文本。 */
function resolveCategoryText(call) {
  const lines = call.sourceLines;
  let text = call.lastText;
  if (/^[A-Za-z_$][\w$]*$/.test(text)) {
    for (let i = call.line - 1; i >= Math.max(0, call.line - 40); i--) {
      const re = new RegExp(`const\\s+${text}\\s*[:=]`);
      if (re.test(lines[i] || '')) {
        text = lines.slice(i, i + 6).join(' ').replace(/\s+/g, ' ');
        break;
      }
    }
  }
  return text;
}
for (const c of allCalls) {
  c.sourceLines = c.file === 'electron/main.ts' ? mainLines
    : c.file === 'electron/proactive.ts' ? proactiveSrc.split(/\r?\n/)
      : aiSrc.split(/\r?\n/);
  c.categoryText = resolveCategoryText(c);
}

// ============================================================================
section('1. 设计 1.3 · 27 个调用入口 UsageContext 覆盖（AST 精确断言）');
// ============================================================================
// 设计 1.3 的 27「入口」按表格行计；表格第 24 行 models:detect 展开为 3 个调用表达式，
// 表格第 26/27 行（ai.ts 底层封装）内部还有 1 个 testConnection 调用，故 AST 调用表达式为 30 个。
eq(mainCalls.length, 26, 'main.ts 26 个 AST 调用表达式（设计 1.3 表格 24 行，models:detect 展开为 3）');
eq(proactiveCalls.length, 1, 'proactive.ts 1 个 AI 调用入口（extractPendingCallback）');
eq(aiCalls.length, 3, 'ai.ts 3 个 AST 调用（设计 1.3 第 26/27 行 + detectCapabilities→testConnection）');
eq(mainCalls.length + proactiveCalls.length + aiCalls.length, 30, '27 个设计入口 + 3 处表格内展开调用全部纳入 AST 扫描');

for (const c of allCalls) {
  ok(c.args >= MIN_ARGS[c.name], `${c.file}:${c.line} ${c.name} 实参 ${c.args} >= ${MIN_ARGS[c.name]}（含 UsageContext 末参）`);
  ok(/category:\s*[^,}\n]*'[^']+'/.test(c.categoryText), `${c.file}:${c.line} ${c.name} 末参含 category 字面量`);
}

// 逐类 category 映射核对（AST 实参文本）
const expectedCategories = [
  ['emotion', 1], ['relationship', 1], ['tool', 2], ['proactive', 2],
  ['group_chat', 1], ['director', 1], ['desktop_pet', 1], ['memory', 2],
  ['comparison', 2], ['chat', 1],
];
for (const [cat, minCount] of expectedCategories) {
  const hits = allCalls.filter((c) => new RegExp(`category:\\s*[^,}\\n]*'${cat}'`).test(c.categoryText));
  ok(hits.length >= minCount, `category='${cat}' 至少 ${minCount} 处（实际 ${hits.length} 处）`);
}
const runtimeSwitch = allCalls.filter((c) => /isGroup \? 'group_chat' : 'chat'/.test(c.categoryText));
ok(runtimeSwitch.length >= 2, `运行时 chat/group_chat 切换 ${runtimeSwitch.length} 处（generateAIResponses / handleStream）`);
const proSwitch = allCalls.filter((c) => /isCharacter \? 'desktop_pet' : 'proactive'/.test(c.categoryText));
eq(proSwitch.length, 1, 'handleProactive 运行时切换 proactive / desktop_pet');

// ============================================================================
section('2. 旧 recordModelUsage 调用点清零');
// ============================================================================
const allCallSites = collectCalls(mainSrc + '\n' + proactiveSrc + '\n' + aiSrc + '\n' + dbSrc,
  'all.ts', ['recordModelUsage']);
eq(allCallSites.length, 0, '全仓 recordModelUsage( 调用点 = 0（db.ts 定义保留给 T05 改 no-op）');
ok(/recordModelUsage\(modelId:/.test(dbSrc), 'db.ts 函数定义仍在（T05 负责改 no-op + warn）');

// ============================================================================
section('3. AI 消息 addMessage 后 bindMessageToUsage');
// ============================================================================
const bindCalls = collectCalls(mainSrc, 'electron/main.ts', ['bindMessageToUsage']);
ok(bindCalls.length >= 5, `bindMessageToUsage 调用点 ${bindCalls.length} >= 5（generateAIResponses / finalizeRole / handleGroupContinue / handleProactive / chats:aiAction）`);
for (const b of bindCalls) {
  ok(b.args >= 2 && /requestIds/i.test(b.snippet), `bindMessageToUsage@line ${b.line} 首参为 requestIds`);
}
// 只有「LLM 回复」消息能拿到 requestIds；图片/视频消息与错误/中断占位消息无 AIResult，不参与绑定。
const aiAddMessageLines = mainLines
  .map((l, i) => (/dm\.addMessage\(/.test(l) ? i + 1 : -1))
  .filter((n) => n > 0);
const LLM_AI_MSG_LINES = aiAddMessageLines.filter((lineNo) => {
  const window = mainLines.slice(lineNo - 1, lineNo + 26).join('\n');
  return /sender_type:\s*'ai'/.test(window) && /bindMessageToUsage\(/.test(window);
});
ok(LLM_AI_MSG_LINES.length >= 5, `识别到 ${LLM_AI_MSG_LINES.length} 处 LLM AI 消息且落库后 26 行内存在 bindMessageToUsage`);
eq(bindCalls.length, LLM_AI_MSG_LINES.length, `${LLM_AI_MSG_LINES.length} 处 LLM 消息与 ${bindCalls.length} 处 bind 一一对应`);
const nonLlmAiMsgs = mainLines.filter((l) => /sender_type:\s*'ai'/.test(l)).length - LLM_AI_MSG_LINES.length;
ok(nonLlmAiMsgs === 6, `其余 ${nonLlmAiMsgs} 处为生图/生视频/错误占位消息，无 requestIds，按设计不绑定`);

// 中断分支绑定：finalizeRole 内统一绑定覆盖正常与中断两条支路
const finalizeIdx = mainLines.findIndex((l) => l.includes('const finalizeRole ='));
ok(finalizeIdx > 0 && mainLines.slice(finalizeIdx, finalizeIdx + 40).join('\n').includes('bindMessageToUsage('),
  'handleStream 中断/正常分支共用 finalizeRole 绑定');

// ============================================================================
section('4. IPC 契约（3 改 + 3 增，main / preload / src/ipc 三处齐全）');
// ============================================================================
const CHANNELS = [
  ['stats:tokens', 'getGlobalTokens'],
  ['stats:roles', 'getRoleStats'],
  ['stats:modelUsage', 'getModelStats'],
  ['stats:usageSummary', 'getUsageSummary'],
  ['usage:list', 'getUsageList'],
  ['usage:reconcile', 'reconcileUsage'],
];
for (const [channel, method] of CHANNELS) {
  ok(mainSrc.includes(`ipcMain.handle('${channel}'`), `main.ts 注册 ipcMain.handle('${channel}')`);
  ok(preloadSrc.includes(`ipcRenderer.invoke('${channel}'`), `preload.ts 暴露 ipcRenderer.invoke('${channel}')`);
  ok(new RegExp(`\\b${method}\\s*:`).test(preloadSrc), `preload.ts 类型声明 ${method}`);
  ok(new RegExp(`\\b${method}\\s*:`).test(ipcSrc), `src/ipc.ts 类型声明与转发 ${method}`);
  ok(ipcSrc.includes(`raw.${method}(`), `src/ipc.ts api.${method} 转发 raw.${method}`);
}
ok(mainSrc.includes("ipcMain.handle('stats:models'"), 'main.ts 保留 stats:models 别名兼容');
ok(/initUsageLedger\(dm\.dataDirectory\)/.test(mainSrc), 'main.ts 启动处 DataManager 初始化后调用 initUsageLedger');
ok(/getUsageSummary\(\)\.global\.tokens/.test(mainSrc), 'stats:tokens 投影自账本 global.tokens');
ok(/summary\.byRole\.map/.test(mainSrc), 'stats:roles 投影自账本 byRole');
ok(/\[\.\.\.summary\.byModel/.test(mainSrc), 'stats:modelUsage 投影自账本 byModel（无 enabled 过滤）');
ok(!/getModelStats\(\)/.test(mainSrc), 'main.ts 不再调用 dm.getModelStats()');

// ============================================================================
section('5. 真实账本四视图对账（临时目录，不碰用户数据）');
// ============================================================================
const tempDir = mkdtempSync(join(tmpdir(), 'nianyu-usage-t03-'));
try {
  process.env.NIANYU_DATA_DIR = tempDir;
  const loadTs = (relPath, stubs = {}) => {
    const js = esbuild.transformSync(read(relPath), {
      loader: 'ts', format: 'cjs', target: 'es2020', sourcefile: relPath,
    }).code;
    const mod = { exports: {} };
    const req = (id) => (Object.prototype.hasOwnProperty.call(stubs, id) ? stubs[id] : require(id));
    // eslint-disable-next-line no-new-func
    new Function('exports', 'require', 'module', '__filename', '__dirname', js)(
      mod.exports, req, mod, relPath, root
    );
    return mod.exports;
  };
  const stats = loadTs('electron/usageStats.ts');
  const normalizer = loadTs('electron/usageNormalizer.ts', { './paramCompat': loadTs('electron/paramCompat.ts') });
  const ledgerMod = loadTs('electron/usageLedger.ts', { './usageStats': stats });
  const l = ledgerMod.getUsageLedger();
  const r1 = l.recordUsage({
    request_id: 't03-req-1', provider: 'openai', model_id: 'm1', model_name: 'M1',
    category: 'chat', conversation_id: 'c1', role_id: 'roleA',
    normalized: normalizer.normalizeUsage('openai', { usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 } }),
  });
  const r2 = l.recordUsage({
    request_id: 't03-req-2', provider: 'openai', model_id: 'm2', model_name: 'M2',
    category: 'director', normalized: null,
  });
  l.bindMessageToUsage([r1.request_id], 9001, { conversation_id: 'c1', role_id: 'roleA' });
  const summary = l.getSummary();
  const recon = l.reconcile();
  ok(recon.ok, 'T03 混合场景（chat + director internal）四视图对账 ok=true');
  eq(recon.deltas, { 'byRole+unattributed': 0, byModel: 0, 'byMessage+internal': 0, bySource: 0 }, '四条恒等式偏差全为 0');
  eq(summary.global.tokens, 150, 'global.tokens = 150（director missing 贡献 0）');
  eq(summary.byMessage[9001], 150, 'bind 后 byMessage[9001] = 150');
  ok(r2.total_tokens === undefined && r2.source === 'missing', '内部调用无 usage 时 total 留空');
  eq(summary.unattributed.tokens + summary.byRole.reduce((a, b) => a + b.tokens, 0), 150, 'byRole + unattributed = global');
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}

// ============================================================================
section('6. P0 AC-12 · archivedByModel 模型统计保留归档历史');
// ============================================================================
ok(/archivedByModel\?:\s*UsageStatRow\[\]/.test(read('src/types.ts')), 'UsageSummary 追加可选 archivedByModel 字段');
ok(/archivedByModel:\s*sortRows\(archivedModelRows\)/.test(read('electron/usageStats.ts')), 'buildSummary 返回 archivedByModel 独立视图');
ok(/addModelRow\(archivedModelRows, rec, tokens, calls\)/.test(read('electron/usageStats.ts')), '归档记录按 model_id 聚合（复用 addModelRow 口径）');
ok(/\[\.\.\.summary\.byModel, \.\.\.\(summary\.archivedByModel \|\| \[\]\)\]/.test(mainSrc),
  'stats:modelUsage 合并 byModel + archivedByModel');
const statsJs = esbuild.transformSync(read('electron/usageStats.ts'), {
  loader: 'ts', format: 'cjs', target: 'es2020', sourcefile: 'electron/usageStats.ts',
}).code;
const statsMod = { exports: {} };
// eslint-disable-next-line no-new-func
new Function('exports', 'require', 'module', '__filename', '__dirname', statsJs)(
  statsMod.exports, require, statsMod, 'electron/usageStats.ts', root
);
const statsApi = statsMod.exports;
const mkRec = (id, modelId, tokens, conv) => ({
  usage_id: id, request_id: id, attempt: 1, provider: 'openai', model_id: modelId,
  model_name: modelId.toUpperCase(), category: 'chat', conversation_id: conv,
  source: 'api', usage_available: true, is_final: true, stream_interrupted: false,
  timestamp: '2026-01-01T00:00:00.000Z', total_tokens: tokens,
});
const ac12 = statsApi.buildSummary([
  mkRec('a1', 'm1', 10, 'activeConv'),
  mkRec('a2', 'm1', 20, 'archivedConv'),
  mkRec('a3', 'm2', 5, 'archivedConv'),
], [], ['archivedConv']);
eq(ac12.global.tokens, 10, '归档后 global 仅含 active 10');
eq(ac12.archived.tokens, 25, 'archived 聚合 20+5');
eq(ac12.byModel.map((r) => [r.id, r.tokens]), [['m1', 10]], 'active byModel 不含归档记录');
eq(ac12.archivedByModel.map((r) => [r.id, r.tokens]), [['m1', 20], ['m2', 5]], 'archivedByModel 按 model_id 聚合归档历史');
const ac12Recon = statsApi.reconcile(ac12);
ok(ac12Recon.ok, 'AC-12 场景下四条恒等式仍全为 0');
eq(ac12Recon.deltas, { 'byRole+unattributed': 0, byModel: 0, 'byMessage+internal': 0, bySource: 0 }, 'reconcile 四偏差全 0');
const mergedModels = new Map();
for (const r of [...ac12.byModel, ...(ac12.archivedByModel || [])]) {
  const row = mergedModels.get(r.id) ?? { modelId: r.id, name: r.name, tokens: 0, calls: 0 };
  row.tokens += r.tokens;
  row.calls += r.calls;
  mergedModels.set(r.id, row);
}
eq(Array.from(mergedModels.values()).map((r) => [r.modelId, r.tokens]), [['m1', 30], ['m2', 5]],
  'stats:modelUsage 合并视图保留归档历史（m1=10+20、m2=5）');

console.log(`\n===== T03 验证结果：${pass} PASS / ${fail} FAIL =====`);
if (fail > 0) process.exit(1);
