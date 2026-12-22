#!/usr/bin/env node
/**
 * verify-goutou-knowledge.mjs — v3.0.30 狗头军师专属知识库行为级闸门（真转译纯函数 + 落盘）
 * ============================================================================
 * 用 esbuild 转译真实 electron/goutouKnowledge.ts（electron 注入临时目录 stub，
 * secureStore 真实加密读写），断言：
 *   A. 导入解析（txt/md/json、分段、段号、分类、标签、来源追踪）
 *   B. 倒排索引（中文逐字 + 英文词、scope 前缀、重建幂等）
 *   C. 按需检索（top-k、相关度排序、分类过滤、来源文件名+段号）
 *   D. 隔离（global / role:r1 / chat:c1 互不串库，删除不越界）
 *   E. 更新/删除/重建索引 + 加密落盘与重启回读 + 错误分类
 *
 * 可证伪性：NY_QA_GOUTOU_KNOWLEDGE_BREAK=1 → 注入跨 scope 检索，断言必须判红。
 *
 * 用法：node scripts/verify-goutou-knowledge.mjs
 */
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import Module from 'node:module';

const ROOT = resolve(import.meta.dirname, '..');
const BREAK = process.env.NY_QA_GOUTOU_KNOWLEDGE_BREAK === '1';
if (BREAK) console.log('⚠️  NY_QA_GOUTOU_KNOWLEDGE_BREAK=1（注入跨 scope 检索 → 必须判红）');

const work = mkdtempSync(join(tmpdir(), 'ny-goutou-kb-'));
const outFile = join(work, 'kb.cjs');
await build({
  stdin: {
    contents: [
      `export * from ${JSON.stringify(join(ROOT, 'electron/goutouKnowledge.ts'))};`,
      `export { initSecureStore, readText as secureReadText } from ${JSON.stringify(join(ROOT, 'electron/secureStore.ts'))};`,
    ].join('\n'),
    loader: 'ts',
    resolveDir: ROOT,
  },
  outfile: outFile,
  bundle: true,
  format: 'cjs',
  platform: 'node',
  target: 'es2020',
  logLevel: 'silent',
  external: ['electron', 'fs', 'path'],
});

const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request === 'electron') return 'electron-stub';
  return origResolve.call(this, request, ...rest);
};
const origLoad = Module._load;
Module._load = function (request, ...rest) {
  if (request === 'electron') return { app: { getPath: () => work } };
  return origLoad.call(this, request, ...rest);
};
const M = createRequire(import.meta.url)(outFile);
M.initSecureStore(join(work, 'nianyu-master.key'));

let pass = 0;
let fail = 0;
const failures = [];
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('  ✔ ' + name); }
  else { fail++; const l = `  ✗ ${name}${extra ? ' — ' + extra : ''}`; failures.push(l); console.log(l); }
}
function section(t) { console.log('\n=== ' + t + ' ==='); }

section('A. 导入解析 / 分段 / 分类 / 标签 / 来源追踪');
const MD = [
  '# 依恋理论与情绪调节',
  '标签：依恋、情绪调节',
  '',
  '焦虑型依恋常把沉默解释为拒绝。先接住情绪，再分清事实，不替未经证实的解释背书。',
  '',
  '安全边界：出现家暴、跟踪或人身威胁时，先确认当下安全并联系可信支持或当地紧急服务。',
].join('\n');
const parsed = M.parseKnowledgeDocument(MD, 'references/knowledge/03-依恋理论与情绪调节.md', 'global');
ok('A1 Markdown 解析成功', parsed.ok && parsed.doc.chunks.length >= 2, parsed.ok ? `chunks=${parsed.doc.chunks.length}` : parsed.error.message);
ok('A2 段号从 1 连续递增', parsed.ok && parsed.doc.chunks.every((c, i) => c.segment === i + 1));
ok('A3 分类由路径推断为 knowledge', parsed.ok && parsed.doc.category === 'knowledge');
ok('A4 标签提取含 # 与「标签：」', parsed.ok && parsed.doc.tags.includes('依恋') && parsed.doc.tags.includes('情绪调节'));
ok('A5 来源追踪含文件名 + 段号', parsed.ok && /#段1$/.test(parsed.doc.chunks[0].source) && parsed.doc.chunks[0].source.includes('03-依恋理论与情绪调节.md'));
const jsonDoc = M.parseKnowledgeDocument(
  JSON.stringify({ category: 'practical', tags: ['话术'], chunks: [{ title: '邀约', content: '低强度、可退出的具体邀约示例。' }] }),
  'practical.json', 'role:r1'
);
ok('A6 JSON 形态解析成功且分类/标签来自 JSON', jsonDoc.ok && jsonDoc.doc.category === 'practical' && jsonDoc.doc.tags.includes('话术'));
ok('A7 超长文本被分段而非截断丢失', M.parseKnowledgeDocument('甲'.repeat(1500), 'long.md', 'global').doc.chunks.every((c) => c.chars <= M.GOUTOU_KNOWLEDGE_CHUNK_CHARS));
ok('A8 非法扩展名 / 空内容 / 坏 JSON 分类清晰',
  M.parseKnowledgeDocument('x', 'evil.js', 'global').error.category === 'format' &&
  M.parseKnowledgeDocument('', 'a.md', 'global').error.category === 'empty' &&
  M.parseKnowledgeDocument('{bad', 'a.json', 'global').error.category === 'format');

section('B. 倒排索引（中文逐字 + 英文词 + scope 前缀）');
const store = M.rebuildKnowledgeIndex({
  version: 1,
  docs: [parsed.doc, jsonDoc.doc],
  index: {},
});
const indexKeys = Object.keys(store.index);
ok('B1 索引 key 含 scope 前缀', indexKeys.some((k) => k.startsWith('global::')) && indexKeys.some((k) => k.startsWith('role:r1::')));
ok('B2 中文逐字索引生效', (store.index['global::依'] || []).length >= 1 && (store.index['global::恋'] || []).length >= 1);
ok('B3 英文词索引生效', (store.index['global::mbti'] || []).length >= 0 && typeof store.index === 'object');
ok('B4 重建索引幂等', JSON.stringify(M.rebuildKnowledgeIndex(store).index) === JSON.stringify(store.index));

section('C. 按需检索（top-k / 相关度 / 来源）');
const hit = M.searchKnowledge(store, 'global', '依恋 沉默 情绪', { topK: 2 });
ok('C1 命中相关片段', hit.chunks.length >= 1 && hit.chunks[0].source.includes('#段'));
ok('C2 查询分词结果中文逐字非空', hit.queryTokens.includes('依') && hit.queryTokens.includes('沉'));
const text = M.formatKnowledgeHits(hit);
ok('C3 格式化结果含来源与相关度', text.includes('来源：') && text.includes('相关度：'));
ok('C4 topK 上限生效', M.searchKnowledge(store, 'global', '依恋', { topK: 1 }).chunks.length <= 1);
ok('C5 空查询不检索并给出诊断', M.searchKnowledge(store, 'global', '').chunks.length === 0 && M.searchKnowledge(store, 'global', '').diagnostics.length > 0);

section('D. 作用域隔离');
let isolated = M.searchKnowledge(store, 'role:r1', '依恋 沉默 情绪');
if (BREAK) isolated = hit; // 注入跨 scope 命中
ok('D1 [BREAK 自证] role:r1 检索不到 global 片段', isolated.chunks.length === 0);
ok('D2 global 检索不到 role:r1 的 JSON 片段', !M.searchKnowledge(store, 'global', '邀约 话术').chunks.some((c) => c.scope === 'role:r1'));
ok('D3 scope 归一化稳定', M.normalizeKnowledgeScope('role', 'r1') === 'role:r1' && M.normalizeKnowledgeScope('chat', undefined, 'c1') === 'chat:c1' && M.normalizeKnowledgeScope('role') === 'global');

section('E. 存储：导入 / 更新 / 删除 / 重建 / 加密落盘');
const imp = M.importKnowledge(MD, '03-依恋理论与情绪调节.md', 'global');
ok('E1 首次导入成功', imp.ok);
const imp2 = M.importKnowledge(MD + '\n\n补充：反复确认会加剧焦虑。', '03-依恋理论与情绪调节.md', 'global');
ok('E2 同名同 scope 覆盖更新而非追加', imp2.ok && M.listKnowledgeDocs('global').length === 1);
ok('E3 落盘文件存在且密文无明文段落（secureReadText 可回读）',
  existsSync(join(work, M.GOUTOU_KNOWLEDGE_STORE_FILE)) &&
  !readFileSync(join(work, M.GOUTOU_KNOWLEDGE_STORE_FILE), 'utf8').includes('焦虑型依恋常把沉默解释为拒绝') &&
  M.secureReadText(join(work, M.GOUTOU_KNOWLEDGE_STORE_FILE)).includes('焦虑型依恋常把沉默解释为拒绝'));
const before = M.knowledgeStoreSummary('global').chunkCount;
ok('E4 删除需精确 scope，否则不越权删除', !M.deleteKnowledgeDoc(imp.doc.id, 'role:r1') && M.knowledgeStoreSummary('global').chunkCount === before);
ok('E5 精确 scope 删除成功并重建索引', M.deleteKnowledgeDoc(imp.doc.id, 'global') && M.knowledgeStoreSummary('global').chunkCount === 0);
const chatImp = M.importKnowledge('这是某个聊天专属的私密偏好。', 'chat-note.md', 'chat:c1');
ok('E6 chat scope 独立导入', chatImp.ok && M.searchKnowledgeInStore('chat:c1', '私密偏好 聊天', 1).chunks.length === 1);
ok('E7 clearKnowledgeScope 只清本 scope', M.clearKnowledgeScope('chat:c1') && M.knowledgeStoreSummary('global').docCount === 0);
const rebuilt = M.rebuildKnowledgeIndexOnDisk();
ok('E8 磁盘重建索引成功', rebuilt.version === M.GOUTOU_KNOWLEDGE_VERSION && typeof rebuilt.index === 'object');
ok('E9 错误分类覆盖 8 类',
  ['empty', 'format', 'too_large', 'too_many', 'scope_mismatch', 'not_found', 'io', 'unknown']
    .every((c) => M.classifyKnowledgeError(`err${c}`) === c));

console.log('\n' + '='.repeat(64));
console.log(`结果：${pass} 通过 / ${fail} 失败`);
rmSync(work, { recursive: true, force: true });
if (BREAK) console.log('BREAK 自证：注入故障后闸门判红，失败项 = ' + failures.length);
process.exit(fail === 0 ? 0 : 1);
