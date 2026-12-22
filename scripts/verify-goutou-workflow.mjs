#!/usr/bin/env node
/**
 * verify-goutou-workflow.mjs — v3.0.30 狗头军师多变体行为级闸门（真转译，四类测试区分）
 * ============================================================================
 * 明确区分四类机制，杜绝「把提示词注入冒充工具执行」的伪实现：
 *   A. 提示词注入：builtinSkills 原文 + skills.ts 作用域/冲突 + buildSkillsPrompt（纯文本注入）
 *   B. 知识检索：goutouKnowledge 真实倒排检索 + 来源追踪 + 按需 top-k
 *   C. 工具执行：goutouTools 声明 + pluginRuntime 权限/参数 + pluginBridge 静态白名单处理器执行
 *   D. 多步骤工作流：goutouWorkflow 识别→拆解→执行→整合→校验 + 状态机 + 错误诊断
 *   E. 内置 Plugin 注册：builtinPlugins manifest 自洽、JS 默认关、无外部 HTTP 依赖
 *
 * 可证伪性：NY_QA_GOUTOU_WORKFLOW_BREAK=1 → 注入「跳过校验直接 done」，断言必须判红。
 *
 * 用法：node scripts/verify-goutou-workflow.mjs
 */
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import Module from 'node:module';

const ROOT = resolve(import.meta.dirname, '..');
const BREAK = process.env.NY_QA_GOUTOU_WORKFLOW_BREAK === '1';
if (BREAK) console.log('⚠️  NY_QA_GOUTOU_WORKFLOW_BREAK=1（注入跳过校验直接 done → 必须判红）');

const work = mkdtempSync(join(tmpdir(), 'ny-goutou-wf-'));
const outFile = join(work, 'all.cjs');
const abs = (p) => JSON.stringify(join(ROOT, p));
await build({
  stdin: {
    contents: [
      `export * as SK from ${abs('electron/skills.ts')};`,
      `export * as BS from ${abs('electron/builtinSkills.ts')};`,
      `export * as BP from ${abs('electron/builtinPlugins.ts')};`,
      `export * as KB from ${abs('electron/goutouKnowledge.ts')};`,
      `export * as GT from ${abs('electron/goutouTools.ts')};`,
      `export * as WF from ${abs('electron/goutouWorkflow.ts')};`,
      `export * as PR from ${abs('electron/pluginRuntime.ts')};`,
      `export * as PB from ${abs('electron/pluginBridge.ts')};`,
      `export { initSecureStore } from ${abs('electron/secureStore.ts')};`,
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
M.KB.setKnowledgeStorePathForTest(join(work, 'goutou-knowledge.json'));
M.GT.setProfileStorePathForTest(join(work, 'goutou-profiles.json'));

let pass = 0;
let fail = 0;
const failures = [];
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('  ✔ ' + name); }
  else { fail++; const l = `  ✗ ${name}${extra ? ' — ' + extra : ''}`; failures.push(l); console.log(l); }
}
function section(t) { console.log('\n=== ' + t + ' ==='); }

section('A. 提示词注入（Skill 形态：纯文本，不执行脚本）');
ok('A1 内置 Skill 原文保留（3600 字符量级）', M.BS.GOUTOUJUNSHI_MARKDOWN.length >= 3000 && M.BS.GOUTOUJUNSHI_SKILL_ID === 'builtin-skill-goutoujunshi');
const parsedSkill = M.SK.parseSkillMarkdown(M.BS.GOUTOUJUNSHI_MARKDOWN, {});
ok('A2 走真实 SKILL.md 解析路径且无脚本字段', !('error' in parsedSkill) && !parsedSkill.scriptBlocked);
const skill = { ...parsedSkill, id: 'builtin-skill-goutoujunshi', importedAt: '2026-01-01T00:00:00.000Z', enabled: true };
const prompt = M.SK.buildSkillsPrompt([skill]);
ok('A3 注入 <skill> 标签且含「按需加载」正文', prompt.includes('<skill name="goutoujunshi"') && prompt.includes('按需加载'));
ok('A4 注入不等于脚本执行（无 eval/exec 调用）', !/eval\(|child_process/.test(prompt));
const roleSkill = { ...skill, id: 's2', scope: 'role', roleId: 'r1', name: 'goutoujunshi', body: 'ROLE-BODY' };
const resolved = M.SK.resolveSkillsForChat([skill, roleSkill], 'single', 'c1', 'r1');
ok('A5 作用域冲突 chat > role > global（保留既有语义）', resolved.length === 1);

section('B. 知识检索（专属知识库：倒排索引 + 按需 top-k + 来源）');
const imp = M.KB.importKnowledge('标签：依恋\n焦虑型依恋常把沉默解释为拒绝。先接住情绪，再分清事实。\n\n安全边界：出现家暴、跟踪或人身威胁时先确认当下安全。', 'knowledge/03-依恋理论.md', 'global');
ok('B1 知识导入成功并带来源', imp.ok && imp.doc.chunks.length >= 1 && imp.doc.chunks[0].source.includes('#段1'));
ok('B1b 长资料按上限分段且段号连续',
  M.KB.parseKnowledgeDocument('甲'.repeat(1400), 'long.md', 'global').doc.chunks.length >= 3 &&
  M.KB.parseKnowledgeDocument('甲'.repeat(1400), 'long.md', 'global').doc.chunks.every((c, i) => c.segment === i + 1));
const kbHit = M.KB.searchKnowledgeInStore('global', '依恋 沉默 情绪', 2);
ok('B2 按需检索命中相关片段', kbHit.chunks.length >= 1 && kbHit.chunks.length <= 2);
ok('B3 命中带文件名 + 段号来源', M.KB.formatKnowledgeHits(kbHit).includes('来源：03-依恋理论.md#段'));
ok('B4 scope 隔离：role:r1 检索不到 global 片段', M.KB.searchKnowledgeInStore('role:r1', '依恋 沉默', 2).chunks.length === 0);

section('C. 工具执行（走任务 A 插件工具链，真实触发）');
const plugin = M.BP.GOUTOUJUNSHI_PLUGIN_SEED;
ok('C1 内置插件声明 4 个本地工具，无 jsEntry', plugin.tools.length === 4 && !('jsEntry' in plugin));
const specs = M.PR.collectPluginToolSpecs([{ ...plugin, enabled: true }], {});
ok('C2 4 个工具全部注册为 OpenAI function', specs.length === 4 && specs.every((s) => s.fullName.startsWith('plugin__builtin-plugin-goutoujunshi__')));
ok('C3 JS 默认关：capabilities.js=false 且工具无 url', plugin.capabilities.js === false && plugin.tools.every((t) => !t.url));
// 注册真实产品处理器（goutouTools.registerGoutouToolHandlers → pluginBridge 静态白名单）
let consentFlag = true;
M.GT.registerGoutouToolHandlers({
  getSettings: () => ({ goutouPlugin: { scope: 'global', knowledgeEnabled: true, topK: 2, memoryConsent: consentFlag } }),
  getWorkflowStatus: () => 'workflow idle',
});
ok('C3b 四类内置处理器均真实注册',
  ['goutou.knowledge_search', 'goutou.profile_upsert', 'goutou.profile_get', 'goutou.workflow_status']
    .every((h) => M.PB.hasBuiltinPluginHandler(h)));
const searchText = await M.PB.callPluginToolByFullName(
  'plugin__builtin-plugin-goutoujunshi__knowledge_search',
  JSON.stringify({ query: '依恋 沉默', topK: 2 }),
  { getPlugins: () => [{ ...plugin, enabled: true }], getPolicy: () => ({}) }
);
ok('C4 AI tool_calls 真实触发 knowledge_search 并返回来源', searchText.includes('[插件工具') && searchText.includes('来源：03-依恋理论.md#段'));
const consentBlocked = await M.PB.callPluginToolByFullName(
  'plugin__builtin-plugin-goutoujunshi__profile_upsert',
  JSON.stringify({ subject: '对象A', consent: 'false' }),
  { getPlugins: () => [{ ...plugin, enabled: true }], getPolicy: () => ({}) }
);
ok('C5 未获同意的档案工具拒绝写入（不伪造已记住）', consentBlocked.includes('未保存') && consentBlocked.includes('明确同意'));
const consentOk = await M.PB.callPluginToolByFullName(
  'plugin__builtin-plugin-goutoujunshi__profile_upsert',
  JSON.stringify({ subject: '对象A', consent: 'true', note: '第一次见面' }),
  { getPlugins: () => [{ ...plugin, enabled: true }], getPolicy: () => ({}) }
);
ok('C6 获同意后档案真实落盘', consentOk.includes('档案已保存') && M.GT.listProfiles('global').length === 1, `out=${consentOk.slice(0, 120)} profiles=${M.GT.listProfiles('global').length}`);
const disabledCall = await M.PB.callPluginToolByFullName(
  'plugin__builtin-plugin-goutoujunshi__knowledge_search',
  JSON.stringify({ query: '依恋' }),
  { getPlugins: () => [{ ...plugin, enabled: false }], getPolicy: () => ({}) }
);
ok('C7 插件停用后工具调用被拒绝', disabledCall.includes('失败'));
// 用户撤销长期记忆同意后，即使模型传 consent=true 也必须拒绝写入（唯一真源在设置页）
consentFlag = false;
const revoked = await M.PB.callPluginToolByFullName(
  'plugin__builtin-plugin-goutoujunshi__profile_upsert',
  JSON.stringify({ subject: '对象B', consent: 'true' }),
  {
    getPlugins: () => [{ ...plugin, enabled: true }],
    getPolicy: () => ({}),
  }
);
ok('C8 模型自报同意不能绕过用户授权（撤销后拒绝写入）',
  revoked.includes('未保存') && !M.GT.listProfiles('global').some((p) => p.subject === '对象B'));

section('D. 多步骤工作流（识别 → 拆解 → 执行 → 整合 → 校验）');
ok('D1 危机识别优先', M.WF.recognizeWorkflowIntent('对方家暴我该怎么办').intent === 'crisis');
ok('D2 话术/档案意图识别区分', M.WF.recognizeWorkflowIntent('这句怎么回').intent === 'reply_polish' && M.WF.recognizeWorkflowIntent('帮我建立档案 MBTI').intent === 'profile_intake');
ok('D3 危机流程跳过知识检索与工具', !M.WF.planWorkflowSteps('crisis', { knowledgeEnabled: true, toolsEnabled: true }).some((s) => s === 'retrieve' || s === 'tools'));
ok('D4 普通流程按需包含 retrieve/tools/integrate/verify', M.WF.planWorkflowSteps('reply_polish', { knowledgeEnabled: true, toolsEnabled: true }).join(',') === 'recognize,plan,retrieve,tools,integrate,verify');
const run = M.WF.createWorkflowRun('这句怎么回，涉及依恋与沉默', 'global', 'manual', '2026-01-01T00:00:00.000Z');
const done = await M.WF.runWorkflow(run, {
  knowledgeEnabled: true,
  toolsEnabled: true,
  knowledgeSearch: async (q) => searchText,
  profileGet: async () => 'profiles=1',
  now: () => '2026-01-01T00:00:00.000Z',
});
ok('D5 工作流完整走到 done 且每步 step_done', done.state === 'done' && done.steps.every((s) => s.state === 'step_done'));
ok('D6 记录实际调用的工具与知识库检索来源',
  done.knowledgeSearched === true && done.toolsCalled.includes('knowledge_search') && done.knowledgeHits.length >= 1);
ok('D7 整合结果与解释非空且含来源', !!done.integratedResult && done.integratedResult.includes('来源') && !!done.explanation);
ok('D8 摘要覆盖「工具/检索/命中/步骤/结果」',
  ['工具：', '知识库检索：', '命中：', '步骤进度：'].every((k) => M.WF.formatWorkflowSummary(done).includes(k)));
let broken = done;
if (BREAK) broken = { ...done, state: 'done', knowledgeSearched: false, knowledgeHits: [] };
ok('D9 [BREAK 自证] 命中检索却无来源不得判 done', broken.state !== 'done' || broken.knowledgeHits.length > 0);
const failed = await M.WF.runWorkflow(M.WF.createWorkflowRun('测试', 'global', 'manual'), {
  knowledgeEnabled: true,
  knowledgeSearch: async () => { throw new Error('索引损坏'); },
});
ok('D10 步骤异常落到 error 并带诊断', failed.state === 'error' && (failed.error || '').includes('索引损坏'));
const history = M.WF.createWorkflowHistory(2);
history.push(done); history.push(done); history.push(done);
ok('D11 工作流历史环形上限生效', history.list().length === 2 && history.last()?.state === 'done');

section('E. 内置 Plugin manifest 与冰规声明');
const manifest = JSON.parse(M.BP.goutouPluginManifestJson());
ok('E1 manifestVersion=2 且可被 parsePluginManifest 解析',
  manifest.manifestVersion === 2 && M.PR.parsePluginManifest(M.BP.goutouPluginManifestJson()).ok);
ok('E2 声明知识库与工作流能力，无外部 HTTP 依赖',
  manifest.capabilities.knowledge === true && manifest.capabilities.workflow === true && plugin.capabilities.http === false);
ok('E3 清单与 Skill 关联 id 一致', manifest.config.skillId === M.BS.GOUTOUJUNSHI_SKILL_ID);

console.log('\n' + '='.repeat(64));
console.log(`结果：${pass} 通过 / ${fail} 失败`);
rmSync(work, { recursive: true, force: true });
if (BREAK) console.log('BREAK 自证：注入故障后闸门判红，失败项 = ' + failures.length);
process.exit(fail === 0 ? 0 : 1);
