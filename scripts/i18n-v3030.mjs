#!/usr/bin/env node
/**
 * i18n-v3030.mjs — v3.0.30 新增「微信式聊天时间显示 + 狗头军师完整插件」10 语言文案同步
 * 注入锚点：translations.ts 的 `'skill.safetyNotice'`（zh/en 各 1 次）；8 个 locale JSON 直接合并键并写回。
 * 用法：node scripts/i18n-v3030.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const TRANS = path.join(ROOT, 'src/i18n/translations.ts');
const LOCALES = path.join(ROOT, 'src/i18n/locales');

const ZH = {
  'settings.chatTimeGroup': '聊天时间显示设置',
  'settings.chatTimeGroupDesc': '按时间差分组显示消息时间，改动立即对历史与实时消息生效；时间标签位置与外观保持不变。',
  'settings.chatTimeGroupThreshold': '时间分组阈值',
  'settings.chatTimeGroupOption': '间隔 {n} 分钟',
  'chatTime.today': '今天',
  'chatTime.yesterday': '昨天',
  'chatTime.monthDay': '{month}月{day}日',
  'chatTime.fullDate': '{year}年{month}月{day}日',
  'goutou.title': '狗头军师 · 完整插件',
  'goutou.desc': '内置恋爱军师完整插件：专属知识库、工具调用与多步骤工作流',
  'goutou.capabilities': '能力说明',
  'goutou.skillCompat': '保留原内置 Skill（纯提示词注入，兼容既有配置），并以内置 Plugin 形态提供知识库检索、关系档案工具与多步骤工作流；AI 可通过 tool_calls 真实触发。',
  'goutou.safety': '安全边界：不执行任意 JS、不声称读取聊天软件数据、档案写入需用户明确同意；危机场景跳过工具并优先安全转介。',
  'goutou.enabled': '启用狗头军师完整插件',
  'goutou.knowledgeEnabled': '启用专属知识库按需检索',
  'goutou.memoryConsent': '我明确同意长期记忆（允许写入关系档案，可随时撤销）',
  'goutou.workflowMode': '工作流模式',
  'goutou.modeAuto': '自动识别',
  'goutou.modeManual': '仅手动触发',
  'goutou.scope': '知识库隔离作用域',
  'goutou.scopePh': 'global / role:<id> / chat:<key>',
  'goutou.topK': '检索片段数',
  'goutou.model': '模型选择',
  'goutou.modelFollow': '跟随系统默认模型',
  'goutou.tools': '专属工具与权限',
  'goutou.knowledge': '专属知识库',
  'goutou.knowledgeSummary': '文档 {docs} 份 · 片段 {chunks} 段 · 索引键 {keys} 个',
  'goutou.knowledgeImport': '导入资料',
  'goutou.knowledgeRebuild': '重建索引',
  'goutou.knowledgeDelete': '删除',
  'goutou.knowledgeEmpty': '暂无已导入资料（可导入 txt / md / json）',
  'goutou.knowledgeSearch': '检索测试',
  'goutou.knowledgeSearchPh': '输入问题，查看按需命中的片段与来源',
  'goutou.chunkCount': '{n} 段',
  'goutou.workflow': '多步骤工作流',
  'goutou.workflowRun': '运行工作流',
  'goutou.workflowQueryPh': '输入一个问题，观察识别→检索→工具→整合→校验',
  'goutou.records': '执行记录与诊断',
  'goutou.recordsClear': '清空记录',
  'goutou.recordsEmpty': '暂无执行记录',
  'goutou.rebuilt': '索引已重建',
  'goutou.importFailed': '导入失败',
  'goutou.imported': '资料已导入并重建索引',
  'goutou.saveFailed': '保存失败',
};

const EN = {
  'settings.chatTimeGroup': 'Chat Time Display',
  'settings.chatTimeGroupDesc': 'Group message timestamps by time gap; changes immediately recalculate history and live messages. Label position and appearance stay unchanged.',
  'settings.chatTimeGroupThreshold': 'Time grouping threshold',
  'settings.chatTimeGroupOption': '{n} min gap',
  'chatTime.today': 'Today',
  'chatTime.yesterday': 'Yesterday',
  'chatTime.monthDay': '{month}/{day}',
  'chatTime.fullDate': '{year}/{month}/{day}',
  'goutou.title': 'Goutou Advisor · Full Plugin',
  'goutou.desc': 'Built-in relationship advisor plugin: dedicated knowledge base, tools and multi-step workflow',
  'goutou.capabilities': 'Capabilities',
  'goutou.skillCompat': 'Keeps the original built-in Skill (prompt-only injection, compatible with existing settings) and adds a built-in Plugin with knowledge retrieval, profile tools and a multi-step workflow; AI triggers tools via tool_calls.',
  'goutou.safety': 'Safety: no arbitrary JS execution, no claiming to read chat app data, profile writes require explicit consent; crisis cases skip tools and prioritize safety referral.',
  'goutou.enabled': 'Enable Goutou Advisor plugin',
  'goutou.knowledgeEnabled': 'Enable on-demand knowledge retrieval',
  'goutou.memoryConsent': 'I explicitly consent to long-term memory (allows profile writes; revocable anytime)',
  'goutou.workflowMode': 'Workflow mode',
  'goutou.modeAuto': 'Auto detect',
  'goutou.modeManual': 'Manual only',
  'goutou.scope': 'Knowledge isolation scope',
  'goutou.scopePh': 'global / role:<id> / chat:<key>',
  'goutou.topK': 'Retrieved chunks',
  'goutou.model': 'Model selection',
  'goutou.modelFollow': 'Follow default model',
  'goutou.tools': 'Tools & permissions',
  'goutou.knowledge': 'Knowledge base',
  'goutou.knowledgeSummary': 'Docs: {docs} · Chunks: {chunks} · Index keys: {keys}',
  'goutou.knowledgeImport': 'Import document',
  'goutou.knowledgeRebuild': 'Rebuild index',
  'goutou.knowledgeDelete': 'Delete',
  'goutou.knowledgeEmpty': 'No imported documents yet (txt / md / json supported)',
  'goutou.knowledgeSearch': 'Test search',
  'goutou.knowledgeSearchPh': 'Enter a question to see retrieved snippets and sources',
  'goutou.chunkCount': '{n} chunks',
  'goutou.workflow': 'Multi-step workflow',
  'goutou.workflowRun': 'Run workflow',
  'goutou.workflowQueryPh': 'Enter a question to watch recognize → retrieve → tools → integrate → verify',
  'goutou.records': 'Execution log & diagnostics',
  'goutou.recordsClear': 'Clear log',
  'goutou.recordsEmpty': 'No execution records yet',
  'goutou.rebuilt': 'Index rebuilt',
  'goutou.importFailed': 'Import failed',
  'goutou.imported': 'Document imported and index rebuilt',
  'goutou.saveFailed': 'Save failed',
};

const OTHER = {
  'settings.chatTimeGroup': EN['settings.chatTimeGroup'],
  'settings.chatTimeGroupDesc': EN['settings.chatTimeGroupDesc'],
  'settings.chatTimeGroupThreshold': EN['settings.chatTimeGroupThreshold'],
  'settings.chatTimeGroupOption': EN['settings.chatTimeGroupOption'],
  'chatTime.today': EN['chatTime.today'],
  'chatTime.yesterday': EN['chatTime.yesterday'],
  'chatTime.monthDay': EN['chatTime.monthDay'],
  'chatTime.fullDate': EN['chatTime.fullDate'],
  ...Object.fromEntries(Object.keys(ZH).filter((k) => k.startsWith('goutou.')).map((k) => [k, EN[k]])),
};

function fmt(obj) {
  return Object.entries(obj).map(([k, v]) => `    '${k}': ${JSON.stringify(v)},`).join('\n');
}

let src = fs.readFileSync(TRANS, 'utf8');
const anchor = "    'skill.safetyNotice':";
const first = src.indexOf(anchor);
if (first < 0) throw new Error('translations.ts zh anchor missing');
const second = src.indexOf(anchor, first + 1);
if (second < 0) throw new Error('translations.ts en anchor missing');
// 先插后面（en），再插前面（zh），避免偏移
src = src.slice(0, second) + fmt(EN) + '\n' + src.slice(second);
src = src.slice(0, first) + fmt(ZH) + '\n' + src.slice(first);
fs.writeFileSync(TRANS, src, 'utf8');

for (const file of fs.readdirSync(LOCALES).filter((f) => f.endsWith('.json'))) {
  const p = path.join(LOCALES, file);
  const data = JSON.parse(fs.readFileSync(p, 'utf8'));
  Object.assign(data, OTHER);
  fs.writeFileSync(p, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

console.log(`i18n v3.0.30 同步完成：zh/en + 8 locale，各新增 ${Object.keys(ZH).length} 键`);
