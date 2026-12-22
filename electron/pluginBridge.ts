// 插件工具执行桥（v3.0.30 新增）——统一 main.ts 的 plugin:callTool 与 ai.ts 的 tool_calls
// ============================================================================
// 复用现有受控 HTTP 调用语义，集中加入：权限判定、URL 白名单、参数校验、超时、
// 错误分类与最近调用诊断记录。绝不执行任意 JS；不新建插件框架。
import type { Plugin, PluginTool } from '../src/types';
import {
  buildPluginHttpRequest,
  canInvokePluginTool,
  classifyPluginError,
  formatToolErrorText,
  formatToolResultText,
  parsePluginToolFullName,
  PLUGIN_BUILTIN_HANDLERS,
  PLUGIN_HTTP_TIMEOUT_MS,
  PLUGIN_RESULT_MAX_CHARS,
  type PluginError,
  type PluginPolicy,
  type ToolCallResult,
} from './pluginRuntime';

export interface PluginInvocationRecord {
  id: string;
  fullName: string;
  pluginId: string;
  toolName: string;
  ok: boolean;
  durationMs: number;
  at: string;
  error?: PluginError;
  outputPreview?: string;
}

const HISTORY_MAX = 60;
const history: PluginInvocationRecord[] = [];

export function listPluginInvocations(): PluginInvocationRecord[] {
  return [...history];
}

export function clearPluginInvocations(): void {
  history.length = 0;
}

function pushRecord(r: PluginInvocationRecord): void {
  history.push(r);
  while (history.length > HISTORY_MAX) history.shift();
}

export type BuiltinToolHandler = (values: Record<string, string>, query: string) => Promise<string> | string;

/** 内置插件本地处理器注册表（只允许 PLUGIN_BUILTIN_HANDLERS 白名单中的静态键；绝不执行任意 JS） */
const builtinHandlers = new Map<string, BuiltinToolHandler>();

export function registerBuiltinPluginHandler(handler: string, fn: BuiltinToolHandler): void {
  if (!(PLUGIN_BUILTIN_HANDLERS as readonly string[]).includes(handler as any)) {
    throw new Error(`未授权的内置插件处理器：${handler}`);
  }
  builtinHandlers.set(handler, fn);
}

export function hasBuiltinPluginHandler(handler: string): boolean {
  return builtinHandlers.has(handler);
}

export interface PluginExecDeps {
  /** 由 main.ts / ai.ts 注入；测试可注入 fake fetch */
  getPlugins: () => Plugin[];
  getPolicy: () => PluginPolicy;
  fetchImpl?: typeof fetch;
}

function resolveDeps(deps?: Partial<PluginExecDeps>): PluginExecDeps {
  return {
    getPlugins: deps?.getPlugins || (() => []),
    getPolicy: deps?.getPolicy || (() => ({})),
    fetchImpl: deps?.fetchImpl || fetch,
  };
}

/**
 * 执行单个已声明工具：既供 IPC `plugin:callTool(pluginId, toolName, arg)` 使用，
 * 也供 AI tool_calls 的 `plugin__<id>__<tool>` 分发使用。
 */
export async function executePluginTool(
  plugin: Plugin,
  tool: PluginTool,
  rawArgs: Record<string, unknown> | string,
  policy: PluginPolicy = {},
  fetchImpl: typeof fetch = fetch
): Promise<ToolCallResult> {
  const started = Date.now();
  const fullName = `${plugin.id}::${tool.name}`;
  const record = (
    r: Partial<PluginInvocationRecord> & { ok: boolean; durationMs: number; fullText?: string }
  ): ToolCallResult => {
    const out: ToolCallResult = {
      ok: r.ok,
      fullName,
      pluginId: plugin.id,
      toolName: tool.name,
      durationMs: r.durationMs,
      text: r.fullText ?? r.outputPreview,
      error: r.error,
    };
    pushRecord({
      ...r,
      outputPreview: (r.fullText ?? r.outputPreview ?? '').slice(0, 300),
      fullName,
      pluginId: plugin.id,
      toolName: tool.name,
      id: `pinv_${started.toString(36)}_${Math.floor(Math.random() * 1e6).toString(36)}`,
      at: new Date().toISOString(),
    });
    return out;
  };
  const perm = canInvokePluginTool(plugin, tool, policy);
  if (!perm.ok) {
    return record({ ok: false, durationMs: Date.now() - started, error: perm.error });
  }
  // 延迟导入纯函数模块（避免与 main.ts 启动顺序耦合）
  const rt = await import('./pluginRuntime');
  const validated = rt.validateToolInput(tool, rawArgs);
  if (!validated.ok) {
    return record({ ok: false, durationMs: Date.now() - started, error: validated.error });
  }
  // 内置本地处理器：走同一套权限/参数校验/诊断链路，但无需发 HTTP 请求
  if (tool.handler) {
    const fn = builtinHandlers.get(tool.handler);
    if (!fn) {
      return record({ ok: false, durationMs: Date.now() - started, error: classifyPluginError(new Error(`内置处理器未注册：${tool.handler}`)) });
    }
    try {
      const text = await fn(validated.values, validated.query);
      return record({ ok: true, durationMs: Date.now() - started, fullText: String(text || '').slice(0, PLUGIN_RESULT_MAX_CHARS) });
    } catch (e: any) {
      return record({ ok: false, durationMs: Date.now() - started, error: classifyPluginError(e) });
    }
  }
  const req = buildPluginHttpRequest(tool, validated.values, validated.query);
  const timeout = (tool as any).timeoutMs && Number.isFinite((tool as any).timeoutMs)
    ? Math.min(Math.max(Number((tool as any).timeoutMs), 1000), 60_000)
    : PLUGIN_HTTP_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const resp = await fetchImpl(req.url, {
      method: tool.method,
      headers: req.headers,
      body: req.body,
      signal: controller.signal,
    });
    if (!resp.ok) {
      return record({
        ok: false,
        durationMs: Date.now() - started,
        error: classifyPluginError(new Error(`HTTP ${resp.status}`), resp.status),
      });
    }
    const text = (await resp.text()).slice(0, PLUGIN_RESULT_MAX_CHARS);
    return record({ ok: true, durationMs: Date.now() - started, fullText: text });
  } catch (e: any) {
    const err = classifyPluginError(e && e.name === 'AbortError' ? new Error('工具调用超时') : e);
    return record({ ok: false, durationMs: Date.now() - started, error: err });
  } finally {
    clearTimeout(timer);
  }
}

/** 供 ai.ts 的 tool_calls 分发：按 fullName 查询插件与工具并执行 */
export async function callPluginToolByFullName(
  fullName: string,
  argsJson: string,
  deps?: Partial<PluginExecDeps>
): Promise<string> {
  const d = resolveDeps(deps);
  const found = parsePluginToolFullName(fullName, d.getPlugins());
  if (!found) {
    return formatToolErrorText(classifyPluginError(new Error(`未找到插件工具：${fullName}`)), fullName);
  }
  const res = await executePluginTool(found.plugin, found.tool, argsJson, d.getPolicy(), d.fetchImpl);
  const duration = res.durationMs || 0;
  if (!res.ok) {
    return formatToolErrorText(res.error || classifyPluginError(new Error('未知错误')), fullName);
  }
  return formatToolResultText(res.text || '', fullName, duration);
}

/** 供 IPC plugin:callTool 复用：保留旧返回形状 {ok, text?}，失败时带诊断 */
export async function callPluginToolIpc(
  pluginId: string,
  toolName: string,
  arg: string,
  deps?: Partial<PluginExecDeps>
): Promise<{ ok: boolean; text?: string; error?: string; category?: string }> {
  const d = resolveDeps(deps);
  const plugin = d.getPlugins().find((p) => p.id === pluginId);
  const tool = plugin?.tools?.find((t) => t.name === toolName);
  if (!plugin || !tool) return { ok: false, error: '插件或工具不存在', category: 'config' };
  const res = await executePluginTool(plugin, tool, arg || '', d.getPolicy(), d.fetchImpl);
  if (!res.ok) {
    return { ok: false, error: res.error?.message || '工具调用失败', category: res.error?.category || 'runtime' };
  }
  return { ok: true, text: res.text };
}
