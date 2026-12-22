// 插件运行时纯函数核心（v3.0.30 新增）——manifest 解析 / 能力注册 / 参数校验 / 权限判定 / 错误分类
// ============================================================================
// 设计原则：
//   1. 复用现有 Plugin / PluginTool 声明式结构（src/types.ts）与 mcpManager 命名风格
//      （mcp__<server>__<tool> → plugin__<pluginId>__<tool>），不新建框架。
//   2. 安全红线：JS 默认关且本运行时**不执行任何 JS**；仅受控 HTTP（GET/POST），
//      仅 https: 或白名单主机 http:，拒绝 URL 内嵌凭据与非法端口协议。
//   3. 零外部依赖（纯函数），便于 QA 用 esbuild 真转译后直接断言。
import type { Plugin, PluginTool } from '../src/types';

// ===== 硬编码常量（同步登记 硬编码清单.md）=====
export const PLUGIN_MANIFEST_SUPPORTED_VERSIONS = [1, 2] as const;
export const PLUGIN_TOOL_NAME_MAX = 64;
export const PLUGIN_ARG_MAX_CHARS = 2000;
export const PLUGIN_URL_MAX_CHARS = 2048;
export const PLUGIN_HTTP_TIMEOUT_MS = 20_000;
export const PLUGIN_RESULT_MAX_CHARS = 8000;
export const PLUGIN_TOOL_PREFIX = 'plugin__';
/** 默认允许的非 TLS 本机回环主机（其余 http 主机需显式写入 settings.pluginHttpWhitelist） */
export const PLUGIN_HTTP_DEFAULT_HOSTS = ['localhost', '127.0.0.1', '[::1]'] as const;
/** 内置插件允许注册的本地处理器白名单（静态映射，不是任意 JS 执行） */
export const PLUGIN_BUILTIN_HANDLERS = [
  'goutou.knowledge_search',
  'goutou.profile_upsert',
  'goutou.profile_get',
  'goutou.workflow_status',
] as const;

export interface PluginToolSchema {
  properties?: Record<string, { type?: string; description?: string; default?: unknown }>;
  required?: string[];
}

export interface PluginInputSchema {
  properties?: Record<string, { type?: string; description?: string; default?: unknown }>;
  required?: string[];
  /** 附加参数名（不声明 schema 时默认接受 query / arg） */
  additionalProperties?: boolean;
}

/** 扩展 PluginTool 的可选声明（向后兼容旧数据；不强制改写既有记录） */
export interface PluginToolRuntimeMeta {
  inputSchema?: PluginInputSchema;
  timeoutMs?: number;
}

export interface PluginManifest {
  manifestVersion: number;
  id?: string;
  name: string;
  description: string;
  version?: string;
  author?: string;
  tools: PluginTool[];
  promptSegments: string[];
  jsEntry?: string;
  /** 能力声明（供 UI 与权限诊断展示） */
  capabilities?: {
    http?: boolean;
    js?: boolean;
    knowledge?: boolean;
    workflow?: boolean;
  };
  /** 工作流/知识库配置（内置插件使用） */
  config?: Record<string, unknown>;
}

export type PluginErrorCategory =
  | 'config'
  | 'compatibility'
  | 'permission'
  | 'validation'
  | 'network'
  | 'http'
  | 'runtime'
  | 'unknown';

export interface PluginError {
  code: string;
  category: PluginErrorCategory;
  message: string;
  retryable: boolean;
  status?: number;
}

export interface RegisteredPluginTool {
  fullName: string;
  pluginId: string;
  pluginName: string;
  tool: PluginTool;
  spec: {
    type: 'function';
    function: {
      name: string;
      description: string;
      parameters: Record<string, unknown>;
    };
  };
}

export interface PluginPolicy {
  /** settings.pluginAllowJs：默认 false；即使为 true 本运行时也不执行任意 JS */
  pluginAllowJs?: boolean;
  /** 用户显式放行的 HTTP 主机（不含端口） */
  pluginHttpWhitelist?: string[];
}

export interface ToolCallResult {
  ok: boolean;
  text?: string;
  error?: PluginError;
  fullName?: string;
  pluginId?: string;
  toolName?: string;
  durationMs?: number;
}

/** 将任意标识压缩为 OpenAI function name 合法字符 */
export function sanitizeToolIdentifier(raw: string): string {
  return String(raw || '').replace(/[^a-zA-Z0-9_-]/g, '_').replace(/^_+|_+$/g, '').slice(0, PLUGIN_TOOL_NAME_MAX) || 'unnamed';
}

/** 拼接 AI 工具全名（与 mcp__<server>__<tool> 风格一致） */
export function pluginToolFullName(pluginId: string, toolName: string): string {
  return `${PLUGIN_TOOL_PREFIX}${sanitizeToolIdentifier(pluginId)}__${sanitizeToolIdentifier(toolName)}`;
}

/** 从工具全名反查 pluginId + toolName（pluginId 可含下划线，按最长匹配） */
export function parsePluginToolFullName(
  fullName: string,
  plugins: Plugin[]
): { pluginId: string; toolName: string; plugin: Plugin; tool: PluginTool } | null {
  const s = String(fullName || '');
  if (!s.startsWith(PLUGIN_TOOL_PREFIX)) return null;
  const body = s.slice(PLUGIN_TOOL_PREFIX.length);
  const candidates = [...plugins].sort((a, b) => (b.id || '').length - (a.id || '').length);
  for (const p of candidates) {
    const prefix = `${sanitizeToolIdentifier(p.id)}__`;
    if (!body.startsWith(prefix)) continue;
    const rawTool = body.slice(prefix.length);
    const tool = (p.tools || []).find((t) => sanitizeToolIdentifier(t.name) === rawTool);
    if (tool) return { pluginId: p.id, toolName: tool.name, plugin: p, tool };
  }
  return null;
}

/** manifest 版本兼容性判定 */
export function checkManifestCompatibility(version: unknown): 'ok' | 'too_new' | 'too_old' | 'invalid' {
  if (typeof version === 'undefined' || version === null || version === '') return 'ok';
  const n = Number(version);
  if (!Number.isInteger(n) || n < 1) return 'invalid';
  const max = Math.max(...PLUGIN_MANIFEST_SUPPORTED_VERSIONS);
  const min = Math.min(...PLUGIN_MANIFEST_SUPPORTED_VERSIONS);
  if (n > max) return 'too_new';
  if (n < min) return 'too_old';
  return 'ok';
}

/** 归一化单条工具声明；拒绝无效方法与非法 URL */
export function normalizeRuntimeTool(raw: any): { tool?: PluginTool; error?: PluginError } {
  if (!raw || typeof raw !== 'object') {
    return { error: makePluginError('invalid_tool', 'validation', '工具声明必须是对象') };
  }
  const name = String(raw.name || '').trim();
  if (!name || !/^[A-Za-z_][A-Za-z0-9_-]*$/.test(name)) {
    return { error: makePluginError('invalid_tool_name', 'validation', `工具名不合法：${name || '(空)'}`) };
  }
  const method = String(raw.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'POST') {
    return { error: makePluginError('invalid_method', 'validation', `工具 ${name} 仅支持 GET/POST`) };
  }
  const handler = typeof raw.handler === 'string' ? raw.handler.trim() : undefined;
  const url = String(raw.url || '').trim();
  if (handler) {
    if (!(PLUGIN_BUILTIN_HANDLERS as readonly string[]).includes(handler)) {
      return { error: makePluginError('invalid_handler', 'permission', `工具 ${name} 声明了未授权的本地处理器：${handler}`) };
    }
  } else if (!url || url.length > PLUGIN_URL_MAX_CHARS) {
    return { error: makePluginError('invalid_url', 'validation', `工具 ${name} 的 URL 缺失或超长`) };
  }
  const tool: PluginTool = {
    name,
    description: String(raw.description || name).slice(0, 400),
    method,
    url: url || undefined,
    handler,
    headers: raw.headers && typeof raw.headers === 'object' ? { ...raw.headers } : undefined,
    bodyTemplate: typeof raw.bodyTemplate === 'string' ? raw.bodyTemplate.slice(0, 4000) : undefined,
    paramName: typeof raw.paramName === 'string' ? raw.paramName.slice(0, 120) : undefined,
  };
  // 可选运行时元数据挂回对象（不写入 PluginTool 类型字段，供纯函数校验使用）
  if (raw.inputSchema && typeof raw.inputSchema === 'object') (tool as any).inputSchema = raw.inputSchema;
  if (typeof raw.timeoutMs === 'number') (tool as any).timeoutMs = raw.timeoutMs;
  return { tool };
}

export function makePluginError(code: string, category: PluginErrorCategory, message: string, status?: number): PluginError {
  return {
    code,
    category,
    message,
    retryable: category === 'network' || category === 'http' || (status !== undefined && status >= 500),
    status,
  };
}

export function classifyPluginError(e: unknown, status?: number): PluginError {
  if (e && typeof e === 'object' && 'code' in e && 'category' in e) return e as PluginError;
  const msg = String((e as any)?.message || e || '未知错误');
  if (status === 401 || status === 403) return makePluginError('http_auth', 'permission', `工具鉴权失败（HTTP ${status}）`, status);
  if (status === 429) return makePluginError('http_rate_limit', 'http', `工具请求过于频繁（HTTP 429）`, status);
  if (status && status >= 400) return makePluginError('http_error', 'http', `工具请求失败（HTTP ${status}）`, status);
  if (/ECONN|ENOTFOUND|ETIMEDOUT|network|fetch failed|timeout|abort|超时/i.test(msg)) {
    return makePluginError('network_error', 'network', `网络请求失败：${msg}`);
  }
  if (/JSON|解析/i.test(msg)) return makePluginError('parse_error', 'validation', `参数或响应解析失败：${msg}`);
  return makePluginError('runtime_error', 'runtime', `工具执行异常：${msg}`);
}

/** 解析插件清单（JSON 文本）并做版本兼容与工具归一化 */
export function parsePluginManifest(raw: string): { ok: true; manifest: PluginManifest; warnings: string[] } | { ok: false; error: PluginError } {
  let data: any;
  try {
    data = JSON.parse(String(raw || ''));
  } catch {
    return { ok: false, error: makePluginError('invalid_json', 'config', '插件清单不是合法 JSON') };
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: makePluginError('invalid_manifest', 'config', '插件清单必须是 JSON 对象') };
  }
  const compat = checkManifestCompatibility(data.manifestVersion ?? data.schema_version ?? 1);
  if (compat === 'invalid') return { ok: false, error: makePluginError('bad_version', 'compatibility', 'manifestVersion 必须为正整数') };
  if (compat === 'too_new') {
    return {
      ok: false,
      error: makePluginError('unsupported_version', 'compatibility', `manifestVersion ${data.manifestVersion} 高于当前支持的 ${Math.max(...PLUGIN_MANIFEST_SUPPORTED_VERSIONS)}`),
    };
  }
  const warnings: string[] = [];
  if (compat === 'too_old') warnings.push('旧版清单已按兼容模式加载');
  const name = String(data.name || data.name_for_human || '').trim();
  if (!name) return { ok: false, error: makePluginError('no_name', 'config', '插件清单缺少 name') };
  const tools: PluginTool[] = [];
  for (const rawTool of Array.isArray(data.tools) ? data.tools : []) {
    const n = normalizeRuntimeTool(rawTool);
    if (n.error) {
      warnings.push(n.error.message);
      continue;
    }
    if (n.tool) tools.push(n.tool);
  }
  if (data.jsEntry) warnings.push('jsEntry 已忽略：本版本插件不执行任意 JS（默认关闭安全策略）');
  const manifest: PluginManifest = {
    manifestVersion: Number(data.manifestVersion ?? 1),
    id: typeof data.id === 'string' ? data.id : undefined,
    name,
    description: String(data.description || data.description_for_human || '').slice(0, 1000),
    version: data.version ? String(data.version) : undefined,
    author: data.author ? String(data.author) : undefined,
    tools,
    promptSegments: Array.isArray(data.promptSegments) ? data.promptSegments.map(String).slice(0, 20) : [],
    jsEntry: undefined,
    capabilities: data.capabilities && typeof data.capabilities === 'object' ? data.capabilities : undefined,
    config: data.config && typeof data.config === 'object' ? data.config : undefined,
  };
  return { ok: true, manifest, warnings };
}

/** URL 白名单判定：仅 http/https，禁内嵌凭据；http 仅放行回环或用户白名单主机 */
export function isHttpUrlAllowed(rawUrl: string, policy: PluginPolicy = {}): boolean {
  const s = String(rawUrl || '').trim();
  if (!s || s.length > PLUGIN_URL_MAX_CHARS) return false;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
  if (u.username || u.password) return false;
  const host = u.hostname.toLowerCase();
  if (u.protocol === 'https:') return true;
  const extra = Array.isArray(policy.pluginHttpWhitelist) ? policy.pluginHttpWhitelist.map((h) => String(h).toLowerCase().trim()) : [];
  return (PLUGIN_HTTP_DEFAULT_HOSTS as readonly string[]).includes(host) || extra.includes(host);
}

/** 能力/权限判定：插件必须已启用；受控 HTTP 必须命中白名单；JS 永不允许执行 */
export function canInvokePluginTool(
  plugin: Plugin | undefined,
  tool: PluginTool | undefined,
  policy: PluginPolicy = {}
): { ok: true } | { ok: false; error: PluginError } {
  if (!plugin) return { ok: false, error: makePluginError('plugin_not_found', 'config', '插件不存在') };
  if (!plugin.enabled) return { ok: false, error: makePluginError('plugin_disabled', 'permission', '插件未启用，请先启用后再调用其工具') };
  if (!tool) return { ok: false, error: makePluginError('tool_not_found', 'config', '插件中未声明该工具') };
  if ((plugin as any).jsEntry) {
    return { ok: false, error: makePluginError('js_blocked', 'permission', '插件含 JS 入口，已按安全策略禁用，不执行任意 JS') };
  }
  if (tool.handler) {
    if (!(PLUGIN_BUILTIN_HANDLERS as readonly string[]).includes(tool.handler as any)) {
      return { ok: false, error: makePluginError('handler_blocked', 'permission', `本地处理器未授权：${tool.handler}`) };
    }
    return { ok: true };
  }
  if (tool.method !== 'GET' && tool.method !== 'POST') {
    return { ok: false, error: makePluginError('invalid_method', 'validation', '仅支持 GET/POST 受控 HTTP 工具') };
  }
  if (!isHttpUrlAllowed(tool.url || '', policy)) {
    return { ok: false, error: makePluginError('url_not_whitelisted', 'permission', `URL 未命中 HTTP 白名单：${String(tool.url || '').slice(0, 120)}`) };
  }
  return { ok: true };
}

/** 从工具声明推导 OpenAI function calling 的 parameters */
export function toolInputSchema(tool: PluginTool): Record<string, unknown> {
  const meta = tool as PluginTool & PluginToolRuntimeMeta;
  const declared = meta.inputSchema?.properties;
  const properties: Record<string, unknown> = declared && Object.keys(declared).length
    ? { ...declared }
    : {
        query: {
          type: 'string',
          description: tool.paramName
            ? `传给 ${tool.paramName} 参数的检索内容或关键字`
            : `传给 ${tool.name} 的参数内容（JSON 字符串或纯文本）`,
        },
      };
  return {
    type: 'object',
    properties,
    required: Array.isArray(meta.inputSchema?.required) ? meta.inputSchema!.required : ['query'],
    additionalProperties: false,
  };
}

/** 收集已启用插件的受控 HTTP 工具为 OpenAI tools 规格（与 MCP 合并注入） */
export function collectPluginToolSpecs(plugins: Plugin[], policy: PluginPolicy = {}): RegisteredPluginTool[] {
  const out: RegisteredPluginTool[] = [];
  const seen = new Set<string>();
  for (const p of Array.isArray(plugins) ? plugins : []) {
    if (!p || !p.enabled) continue;
    for (const t of Array.isArray(p.tools) ? p.tools : []) {
      const perm = canInvokePluginTool(p, t, policy);
      if (!perm.ok) continue;
      const fullName = pluginToolFullName(p.id, t.name);
      if (seen.has(fullName)) continue;
      seen.add(fullName);
      out.push({
        fullName,
        pluginId: p.id,
        pluginName: p.name,
        tool: t,
        spec: {
          type: 'function',
          function: {
            name: fullName,
            description: `[插件 ${p.name}] ${t.description || t.name}`.slice(0, 600),
            parameters: toolInputSchema(t),
          },
        },
      });
    }
  }
  return out;
}

/** 将 AI 传入的 JSON 参数归一化为 string 映射，并做长度/类型校验 */
export function validateToolInput(
  tool: PluginTool,
  rawArgs: Record<string, unknown> | string
): { ok: true; values: Record<string, string>; query: string } | { ok: false; error: PluginError } {
  let obj: any;
  if (typeof rawArgs === 'string') {
    const s = rawArgs.trim();
    if (!s) obj = {};
    else {
      try {
        obj = JSON.parse(s);
      } catch {
        obj = { query: s };
      }
    }
  } else {
    obj = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, error: makePluginError('invalid_args', 'validation', '工具参数必须是 JSON 对象') };
  }
  const schema = (tool as PluginTool & PluginToolRuntimeMeta).inputSchema;
  const required = Array.isArray(schema?.required) ? schema!.required : ['query'];
  const optionalOnly = Array.isArray(schema?.required) && schema!.required.length === 0;
  const values: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    if (typeof v === 'object' || typeof v === 'boolean') {
      values[k] = JSON.stringify(v);
    } else {
      values[k] = String(v);
    }
    if (values[k].length > PLUGIN_ARG_MAX_CHARS) {
      return { ok: false, error: makePluginError('arg_too_long', 'validation', `参数 ${k} 超过 ${PLUGIN_ARG_MAX_CHARS} 字符上限`) };
    }
  }
  for (const key of required) {
    if (!values[key] || !values[key].trim()) {
      return { ok: false, error: makePluginError('missing_arg', 'validation', `缺少必填参数：${key}`) };
    }
  }
  // 兼容旧 IPC 单字符串参数与 bodyTemplate 的 {{arg}} / {{query}} 占位符
  const query = values.query || values.q || values.arg || Object.values(values)[0] || '';
  if (!query.trim() && !optionalOnly) return { ok: false, error: makePluginError('empty_query', 'validation', '工具参数不能为空') };
  return { ok: true, values, query };
}

/** 依据工具声明渲染受控 HTTP 请求（仅替换已知占位符，不执行模板表达式） */
export function buildPluginHttpRequest(
  tool: PluginTool,
  values: Record<string, string>,
  query: string
): { url: string; headers?: Record<string, string>; body?: string } {
  const render = (tpl: string): string =>
    String(tpl || '')
      .replace(/\{\{arg\}\}/g, query)
      .replace(/\{\{query\}\}/g, query)
      .replace(/\{\{([a-zA-Z0-9_-]+)\}\}/g, (_m, key: string) => values[key] ?? '');
  let url = render(tool.url || '');
  if (tool.paramName) {
    const sep = url.includes('?') ? '&' : '?';
    url = `${url}${sep}${encodeURIComponent(tool.paramName)}=${encodeURIComponent(query)}`;
  }
  const headers = tool.headers && Object.keys(tool.headers).length
    ? Object.fromEntries(Object.entries(tool.headers).map(([k, v]) => [k, render(v)]))
    : undefined;
  const body = tool.method === 'POST' && tool.bodyTemplate ? render(tool.bodyTemplate) : undefined;
  return { url, headers, body };
}

/** 将工具执行结果格式化为回传模型的 tool 消息文本 */
export function formatToolResultText(text: string, fullName: string, durationMs: number): string {
  const clipped = String(text || '').slice(0, PLUGIN_RESULT_MAX_CHARS);
  return `[插件工具 ${fullName} · ${durationMs}ms]\n${clipped || '（无文本输出）'}`;
}

export function formatToolErrorText(error: PluginError, fullName: string): string {
  return `[插件工具 ${fullName} 失败 · ${error.category}/${error.code}] ${error.message}`;
}
