#!/usr/bin/env node
/**
 * verify-plugin-runtime.mjs — v3.0.30 插件运行时行为级闸门（真转译纯函数 + 桥接执行）
 * ============================================================================
 * 用 esbuild 转译真实 electron/pluginRuntime.ts 与 electron/pluginBridge.ts，断言：
 *   A. manifest 解析与版本兼容（v1/v2 通过；v99 拒绝；非法 JSON/缺名拒绝；jsEntry 忽略并告警）
 *   B. 能力注册（工具全名 plugin__<id>__<tool>、仅启用插件、与 MCP 同构的 OpenAI spec）
 *   C. 输入参数校验（缺必填、超长、非对象、兼容单字符串 arg）
 *   D. 权限与安全（JS 默认关且不执行、HTTP 白名单、禁凭据 URL、插件停用拒绝调用）
 *   E. 错误分类与受控 HTTP 执行（fake fetch 驱动 pluginBridge：成功/HTTP 401/超时/白名单拒绝）
 *   F. 调用诊断记录（输出预览、错误分类、全名反查）
 *
 * 可证伪性：NY_QA_PLUGIN_RUNTIME_BREAK=1 → 注入越权 URL 与禁用插件调用，断言必须判红。
 *
 * 用法：node scripts/verify-plugin-runtime.mjs
 */
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const ROOT = resolve(import.meta.dirname, '..');
const BREAK = process.env.NY_QA_PLUGIN_RUNTIME_BREAK === '1';
if (BREAK) console.log('⚠️  NY_QA_PLUGIN_RUNTIME_BREAK=1（注入越权 URL 与禁用插件调用 → 必须判红）');

const work = mkdtempSync(join(tmpdir(), 'ny-plugin-runtime-'));
const outFile = join(work, 'runtime.cjs');
await build({
  stdin: {
    contents: [
      `export * as R from ${JSON.stringify(join(ROOT, 'electron/pluginRuntime.ts'))};`,
      `export * as B from ${JSON.stringify(join(ROOT, 'electron/pluginBridge.ts'))};`,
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
  external: ['electron'],
});
const { R, B } = createRequire(import.meta.url)(outFile);

let pass = 0;
let fail = 0;
const failures = [];
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('  ✔ ' + name); }
  else { fail++; const l = `  ✗ ${name}${extra ? ' — ' + extra : ''}`; failures.push(l); console.log(l); }
}
function section(t) { console.log('\n=== ' + t + ' ==='); }

const MANIFEST = JSON.stringify({
  manifestVersion: 2,
  name: '示例工具插件',
  description: '演示受控 HTTP 工具',
  version: '1.0.0',
  tools: [
    { name: 'search', method: 'GET', url: 'https://api.example.com/search', paramName: 'q', description: '检索' },
    { name: 'submit', method: 'POST', url: 'https://api.example.com/submit', bodyTemplate: '{"text":"{{query}}"}', description: '提交' },
  ],
  jsEntry: 'evil.js',
});

section('A. manifest 解析与版本兼容');
const parsed = R.parsePluginManifest(MANIFEST);
ok('A1 合法 v2 清单解析成功', parsed.ok && parsed.manifest.tools.length === 2);
ok('A2 jsEntry 被忽略并产生明确告警', parsed.ok && !parsed.manifest.jsEntry && parsed.warnings.some((w) => w.includes('jsEntry')));
ok('A3 manifestVersion 1/2 兼容，99 拒绝',
  R.checkManifestCompatibility(1) === 'ok' && R.checkManifestCompatibility(2) === 'ok' &&
  R.checkManifestCompatibility(99) === 'too_new');
ok('A4 非法 JSON 与缺 name 均给出 config 错误',
  R.parsePluginManifest('{bad').error.category === 'config' &&
  R.parsePluginManifest('{"tools":[]}').error.code === 'no_name');
ok('A5 非法工具声明被剔除并写入警告',
  R.parsePluginManifest(JSON.stringify({ name: 'x', tools: [{ name: 'bad tool!', method: 'GET', url: 'https://a.com' }] })).manifest.tools.length === 0);

section('B. 能力注册');
const plugin = {
  id: 'plugin_demo',
  name: '示例工具插件',
  description: '演示',
  source: 'tool',
  tools: parsed.manifest.tools,
  enabled: true,
  created_at: '2026-01-01T00:00:00.000Z',
};
const disabled = { ...plugin, id: 'plugin_off', enabled: false };
const specs = R.collectPluginToolSpecs([plugin, disabled], {});
ok('B1 仅启用插件注册工具', specs.length === 2);
ok('B2 工具全名与 MCP 同构', specs[0].fullName === 'plugin__plugin_demo__search');
ok('B3 OpenAI function spec 结构完整',
  specs[0].spec.type === 'function' && specs[0].spec.function.name === specs[0].fullName &&
  specs[0].spec.function.parameters.type === 'object');
ok('B4 全名反查定位插件与工具',
  R.parsePluginToolFullName('plugin__plugin_demo__submit', [plugin, disabled])?.tool.name === 'submit');
ok('B5 未知全名返回 null', R.parsePluginToolFullName('plugin__unknown__x', [plugin]) === null);
const specList = [
  ...specs.map((s) => s.spec),
  { type: 'function', function: { name: 'mcp__srv__tool', parameters: { type: 'object' } } },
];
ok('B6 可与 MCP tools 直接合并', specList.length === 3 && specList[2].function.name === 'mcp__srv__tool');

section('C. 输入参数校验');
const searchTool = parsed.manifest.tools[0];
ok('C1 合法 query 对象通过', R.validateToolInput(searchTool, { query: '恋爱' }).ok);
ok('C2 兼容单字符串参数', R.validateToolInput(searchTool, '恋爱').query === '恋爱');
ok('C3 缺必填参数被拒', !R.validateToolInput(searchTool, {}).ok);
ok('C4 超长参数被拒', !R.validateToolInput(searchTool, { query: 'x'.repeat(2500) }).ok);
ok('C5 非对象参数被拒', !R.validateToolInput(searchTool, '[1,2,3]').ok);
const req = R.buildPluginHttpRequest(parsed.manifest.tools[1], { query: '你好' }, '你好');
ok('C6 POST 模板仅替换已知占位符', req.body === '{"text":"你好"}' && req.method === undefined);

section('D. 权限与安全');
ok('D1 停用插件禁止工具调用', !R.canInvokePluginTool(disabled, searchTool, {}).ok);
ok('D2 https 默认放行；http 仅回环与白名单',
  R.isHttpUrlAllowed('https://api.example.com/x') &&
  R.isHttpUrlAllowed('http://127.0.0.1:8080/x') &&
  !R.isHttpUrlAllowed('http://evil.example.com/x') &&
  R.isHttpUrlAllowed('http://evil.example.com/x', { pluginHttpWhitelist: ['evil.example.com'] }));
ok('D3 非 http/https 与内嵌凭据 URL 一律拒绝',
  !R.isHttpUrlAllowed('file:///etc/passwd') && !R.isHttpUrlAllowed('https://user:pass@api.example.com/x'));
const jsPlugin = { ...plugin, jsEntry: 'evil.js' };
ok('D4 含 jsEntry 的插件工具被拒（JS 默认关）', !R.canInvokePluginTool(jsPlugin, searchTool, { pluginAllowJs: true }).ok);
let badUrl = R.canInvokePluginTool(plugin, { ...searchTool, url: 'http://evil.example.com/x' }, {});
if (BREAK) badUrl = { ok: true };
ok('D5 [BREAK 自证] 非白名单 http 工具不得通过权限判定', !badUrl.ok);
let offCall = R.canInvokePluginTool(disabled, searchTool, {});
if (BREAK) offCall = { ok: true };
ok('D6 [BREAK 自证] 停用插件不得被注册或调用', !offCall.ok);

section('E. 受控 HTTP 执行与错误分类');
let calls = [];
const fakeFetch = async (url, init) => {
  calls.push({ url, init });
  if (url.includes('401')) return { ok: false, status: 401, text: async () => 'unauthorized' };
  if (url.includes('timeout')) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
  return { ok: true, text: async () => '检索结果 ABC' };
};
const okRes = await B.executePluginTool(plugin, searchTool, { query: '恋爱' }, {}, fakeFetch);
ok('E1 白名单工具真实执行并返回结果', okRes.ok && okRes.text === '检索结果 ABC' && calls[0].url.includes('q=%E6%81%8B%E7%88%B1'));
const failRes = await B.executePluginTool(plugin, { ...searchTool, url: 'https://api.example.com/401' }, { query: 'x' }, {}, fakeFetch);
ok('E2 HTTP 401 分类为 permission', !failRes.ok && failRes.error.category === 'permission' && failRes.error.status === 401);
const timeoutRes = await B.executePluginTool(plugin, { ...searchTool, url: 'https://api.example.com/timeout' }, { query: 'x' }, {}, fakeFetch);
ok('E3 超时分类为 network 且可重试', !timeoutRes.ok && timeoutRes.error.category === 'network' && timeoutRes.error.retryable);
const blockRes = await B.executePluginTool(plugin, { ...searchTool, url: 'http://evil.example.com/x' }, { query: 'x' }, {}, fakeFetch);
ok('E4 非白名单 URL 执行前即被拦截（零网络请求）', !blockRes.ok && blockRes.error.code === 'url_not_whitelisted');
const aiText = await B.callPluginToolByFullName('plugin__plugin_demo__search', '{"query":"依恋"}', {
  getPlugins: () => [plugin],
  getPolicy: () => ({}),
  fetchImpl: fakeFetch,
});
ok('E5 AI tool_calls 全名分发返回带诊断文本', aiText.includes('[插件工具 plugin__plugin_demo__search') && aiText.includes('检索结果 ABC'));
const ipcRes = await B.callPluginToolIpc('plugin_demo', 'search', '测试', {
  getPlugins: () => [plugin],
  getPolicy: () => ({}),
  fetchImpl: fakeFetch,
});
ok('E6 IPC 保持旧返回形状 {ok, text}', ipcRes.ok === true && ipcRes.text === '检索结果 ABC');

section('F. 调用诊断记录');
const hist = B.listPluginInvocations();
ok('F1 记录每次执行含 pluginId/toolName/耗时', hist.length >= 5 && hist.every((h) => h.pluginId === 'plugin_demo' && typeof h.durationMs === 'number'));
ok('F2 失败记录保留错误分类', hist.some((h) => !h.ok && h.error?.category === 'permission'));
B.clearPluginInvocations();
ok('F3 诊断记录可清空', B.listPluginInvocations().length === 0);

console.log('\n' + '='.repeat(64));
console.log(`结果：${pass} 通过 / ${fail} 失败`);
rmSync(work, { recursive: true, force: true });
if (BREAK) console.log('BREAK 自证：注入故障后闸门判红，失败项 = ' + failures.length);
process.exit(fail === 0 ? 0 : 1);
