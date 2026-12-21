// 错误自诊模块（v3.0.28 升级）
// 旧版只按错误文本匹配「原因 / 解决」；新版按 HTTP 状态码 + 服务商 detail 做结构化分类，
// 并让每个错误回答四个问题：发生了什么 / 为什么 / 怎么办 / 什么时候可能恢复。
// 关键原则：detail 优先于状态码。例如 403 + insufficient_quota 属于额度问题，不能简单归为权限拒绝。

import type {
  ProviderDiagnosisSource,
  ProviderErrorKind,
} from '../types';

export interface DiagnosisResult {
  matched: boolean;
  cause: { zh: string; en: string };
  solution: { zh: string; en: string };
  // v3.0.28 新增（向后兼容：旧调用点只读 cause/solution）
  kind?: ProviderErrorKind;
  status?: number;
  source?: ProviderDiagnosisSource;
  signals?: string[];
  what?: { zh: string; en: string };
  why?: { zh: string; en: string };
  action?: { zh: string; en: string };
  recovery?: { zh: string; en: string };
}

export interface ProviderDiagnosisInput {
  status?: number;
  code?: string;
  message?: string;
  detail?: string;
}

// v3.0.29：未知错误/兜底提示统一追加的求助语（用户可见，zh/en 逐字固定）。
// 放在原有行动建议下方，避免改变已有 61 条诊断闸门对 what/why 的逐字断言。
export const AI_HELP_HINT: { zh: string; en: string } = {
  zh: '如果无法自行解决，建议复制错误详情，并前往 AI 助手（如 ChatGPT、DeepSeek）询问解决方法。',
  en: 'If you cannot resolve it yourself, copy the error details and ask an AI assistant (such as ChatGPT or DeepSeek) for help.',
};

export interface ProviderDiagnosis extends DiagnosisResult {
  kind: ProviderErrorKind;
  source: ProviderDiagnosisSource;
  what: { zh: string; en: string };
  why: { zh: string; en: string };
  action: { zh: string; en: string };
  recovery: { zh: string; en: string };
}

interface DiagnosisRule {
  pattern: RegExp;
  cause: { zh: string; en: string };
  solution: { zh: string; en: string };
  priority: number;
}

interface DiagnosisCatalogItem {
  kind: ProviderErrorKind;
  title: { zh: string; en: string };
  what: { zh: string; en: string };
  why: { zh: string; en: string };
  action: { zh: string; en: string };
  recovery: { zh: string; en: string };
}

/** 内置指南使用的分类目录（zh/en 双语，错误气泡与设置页共用）。 */
export const DIAGNOSIS_CATALOG: DiagnosisCatalogItem[] = [
  {
    kind: 'badRequest',
    title: { zh: '400 · 请求格式', en: '400 · Bad request' },
    what: { zh: '请求参数或消息格式可能不受支持', en: 'Request parameters or message format may be unsupported' },
    why: { zh: '服务商收到的请求体不符合它的接口规范，例如消息角色、工具调用字段或模型参数不被支持。', en: 'The provider rejected the request body because a field, message role, tool call, or model parameter is not supported.' },
    action: { zh: '检查模型 ID 与 Base URL 是否匹配；换用该服务商文档支持的消息格式；关闭不兼容的高级参数（工具调用 / JSON 输出 / 思考模式）后重试。', en: 'Check that the model ID matches the Base URL; switch to a supported message format; disable incompatible advanced options (tools / JSON mode / thinking) and retry.' },
    recovery: { zh: '修正参数后立即恢复；若是服务商接口变更，等待软件更新。', en: 'Recovers immediately after fixing parameters; if the provider changed its API, wait for a software update.' },
  },
  {
    kind: 'auth',
    title: { zh: '401 · 身份验证', en: '401 · Authentication' },
    what: { zh: 'API Key 或身份验证有问题', en: 'API Key or authentication is invalid' },
    why: { zh: 'API Key 缺失、填错、过期，或当前模型配置没有使用它。', en: 'The API Key is missing, mistyped, expired, or the current model config is not using it.' },
    action: { zh: '在设置 → 模型管理中核对 API Key（注意首尾空格）；确认 Key 属于该服务商且未过期；必要时重新生成 Key。', en: 'Check the API Key in Settings → Model Manager (watch for leading/trailing spaces); make sure it belongs to the provider and is active; regenerate it if needed.' },
    recovery: { zh: '更换正确 Key 后立即恢复。', en: 'Recovers immediately once a valid Key is saved.' },
  },
  {
    kind: 'forbidden',
    title: { zh: '403 · 访问被拒', en: '403 · Forbidden' },
    what: { zh: '服务商拒绝了请求', en: 'The provider refused the request' },
    why: { zh: 'Key 有效但权限不足，账户被限制，或该模型 / 地区 / 接口未开放。', en: 'The Key is valid but lacks permission, the account is restricted, or the model/region/endpoint is unavailable.' },
    action: { zh: '登录服务商后台检查 Key 权限、模型开通状态与账户状态；如使用第三方网关，确认网关允许该模型。', en: 'Check key permissions, model access, and account status in the provider dashboard; for third-party gateways, confirm the model is allowed.' },
    recovery: { zh: '开通权限或解除限制后立即恢复；账户限制需等待服务商处理。', en: 'Recovers once access is granted; account-level restrictions require provider action.' },
  },
  {
    kind: 'rateLimit',
    title: { zh: '429 · 频率限制', en: '429 · Rate limit' },
    what: { zh: '请求频率或额度达到限制', en: 'Request rate or quota limit reached' },
    why: { zh: '短时间内请求过多，触发了 RPM / TPM / 并发限制。', en: 'Too many requests in a short period triggered RPM / TPM / concurrency limits.' },
    action: { zh: '稍等后重试；降低群聊并行度或模型 QPS；如长期触发，升级套餐或切换模型。', en: 'Wait and retry; lower group-chat parallelism or model QPS; upgrade the plan or switch models if it persists.' },
    recovery: { zh: '通常在几秒到几分钟内自动恢复；部分服务商按小时或按天重置。', en: 'Usually recovers automatically within seconds to minutes; some providers reset hourly or daily.' },
  },
  {
    kind: 'quota',
    title: { zh: '额度 / 余额', en: 'Quota / balance' },
    what: { zh: '账户额度或余额不足', en: 'Account quota or balance is insufficient' },
    why: { zh: '服务商返回 insufficient_quota、余额不足或账单限制；这比单纯 403 / 429 更具体。', en: 'The provider returned insufficient_quota, low balance, or a billing limit; this is more specific than 403/429.' },
    action: { zh: '登录服务商控制台充值或升级套餐，检查免费额度是否用完。', en: 'Top up or upgrade in the provider dashboard; check whether free credits are exhausted.' },
    recovery: { zh: '充值或额度重置后立即恢复。', en: 'Recovers after topping up or when the quota resets.' },
  },
  {
    kind: 'serverError',
    title: { zh: '500 / 503 · 服务商异常', en: '500 / 503 · Server error' },
    what: { zh: '服务商服务器异常', en: 'Provider server error' },
    why: { zh: '服务商内部错误、服务不可用或过载，通常是服务端问题而非本地配置。', en: 'The provider had an internal error, outage, or overload. It is usually server-side, not local configuration.' },
    action: { zh: '稍后重试；可切换备用模型或 API 配置；在服务商状态页查看故障公告。', en: 'Retry later; switch to a backup model or API config; check the provider status page.' },
    recovery: { zh: '服务商修复后恢复，通常几分钟到数小时；期间可先用备用模型。', en: 'Recovers when the provider fixes it, usually minutes to hours; use a backup model meanwhile.' },
  },
  {
    kind: 'network',
    title: { zh: '网络错误', en: 'Network error' },
    what: { zh: '无法正常连接服务', en: 'Cannot connect to the service' },
    why: { zh: '本机网络、DNS、代理或 Base URL 不可达，请求没有真正到达服务商。', en: 'Local network, DNS, proxy, or Base URL is unreachable; the request never reached the provider.' },
    action: { zh: '检查网络与代理；在模型管理中确认 Base URL 含 https:// 且路径正确；尝试浏览器访问同一地址。', en: 'Check network and proxy; verify Base URL includes https:// and the correct path; try opening the same URL in a browser.' },
    recovery: { zh: '网络或 Base URL 恢复后立即恢复。', en: 'Recovers as soon as the network or Base URL works.' },
  },
  {
    kind: 'timeout',
    title: { zh: '超时', en: 'Timeout' },
    what: { zh: '请求超时或响应过慢', en: 'Request timed out or responded too slowly' },
    why: { zh: '服务商处理过慢、网络延迟高，或模型生成时间超过等待窗口。', en: 'The provider was slow, network latency was high, or generation exceeded the wait window.' },
    action: { zh: '稍后重试；缩短上下文或更换更快模型；检查网络稳定性。', en: 'Retry later; shorten context or use a faster model; check network stability.' },
    recovery: { zh: '网络恢复或服务商负载下降后恢复。', en: 'Recovers when the network stabilizes or provider load drops.' },
  },
  {
    kind: 'notFound',
    title: { zh: '404 · 资源不存在', en: '404 · Not found' },
    what: { zh: '请求的接口或资源不存在', en: 'The requested endpoint or resource does not exist' },
    why: { zh: 'Base URL 路径错误，或服务商已下线该接口。', en: 'The Base URL path is wrong or the provider removed the endpoint.' },
    action: { zh: '核对 Base URL 是否填到版本号为止（如 /v1）；按服务商文档更新接口路径。', en: 'Verify the Base URL stops at the version segment (e.g. /v1); update the endpoint path per provider docs.' },
    recovery: { zh: '修正 Base URL 后立即恢复。', en: 'Recovers immediately after fixing the Base URL.' },
  },
  {
    kind: 'modelNotFound',
    title: { zh: '模型不存在', en: 'Model not found' },
    what: { zh: '模型 ID 不存在或无权访问', en: 'Model ID does not exist or is not accessible' },
    why: { zh: '模型名写错、已下线，或当前 Key 未开通该模型。', en: 'The model name is wrong, retired, or not enabled for the current Key.' },
    action: { zh: '用「刷新模型列表」核对可用模型；检查模型 ID 大小写与后缀；申请模型权限。', en: 'Use "Fetch model list" to verify available models; check ID casing and suffixes; request model access.' },
    recovery: { zh: '换成有效模型或开通权限后立即恢复。', en: 'Recovers after selecting a valid model or gaining access.' },
  },
  {
    kind: 'contextLength',
    title: { zh: '上下文超限', en: 'Context length exceeded' },
    what: { zh: '对话内容超出模型上下文长度上限', en: 'Conversation exceeds the model context window' },
    why: { zh: '历史消息、世界书、记忆或工具结果累计超过模型允许的最大 token 数。', en: 'History, world book, memory, or tool results exceed the model token limit.' },
    action: { zh: '新建对话、清理旧消息、降低最大上下文长度，或换用更大上下文窗口的模型。', en: 'Start a new chat, trim old messages, lower max context, or use a model with a larger window.' },
    recovery: { zh: '减少上下文后立即恢复。', en: 'Recovers immediately after reducing context.' },
  },
  {
    kind: 'unknown',
    title: { zh: '其他错误', en: 'Other error' },
    what: { zh: '发生了预期之外的错误', en: 'An unexpected error occurred' },
    why: { zh: '错误既不能由状态码归类，也没有匹配到服务商 detail 特征。', en: 'The error could not be classified by status or provider detail.' },
    action: {
      zh: `复制完整错误信息，查看错误日志中的 detail；必要时重启应用或导出备份后重装。\n${AI_HELP_HINT.zh}`,
      en: `Copy the full error, inspect detail in the error log; restart or export a backup and reinstall if needed.\n${AI_HELP_HINT.en}`,
    },
    recovery: {
      zh: `取决于具体原因；可先尝试重启与重试。\n${AI_HELP_HINT.zh}`,
      en: `Depends on the cause; try restarting and retrying.\n${AI_HELP_HINT.en}`,
    },
  },
];

const CATALOG = new Map(DIAGNOSIS_CATALOG.map((item) => [item.kind, item]));

// 旧版文本规则继续保留，用于没有状态码/detail 的本地错误。
const DIAGNOSES: DiagnosisRule[] = [
  { priority: 10, pattern: /(fetch\s+failed|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|ERR_NAME_NOT_RESOLVED|net::ERR_|aborted)/i,
    cause: { zh: '无法连接到 AI API 服务器。网络不通、Base URL 填错或服务器宕机。', en: 'Cannot connect to the AI API server. Network issue, wrong Base URL, or server outage.' },
    solution: { zh: '检查网络连接；核对 Base URL（需含 https://）；检查代理设置。', en: 'Check network; verify Base URL (https://); check proxy settings.' } },
  { priority: 9, pattern: /(timeout|timed\s*out|请求超时)/i,
    cause: { zh: 'AI API 响应超时。可能是服务器负载过高或网络延迟较大。', en: 'AI API response timed out. Server may be overloaded or network latency is high.' },
    solution: { zh: '检查网络稳定性；缩短上下文或更换更快模型。', en: 'Check network stability; shorten context or use a faster model.' } },
  { priority: 10, pattern: /(401|403|unauthorized|invalid\s+API\s*key|authentication\s+fail|auth\s+error|Incorrect\s+API\s+key)/i,
    cause: { zh: 'API Key 无效、已过期或权限不足。', en: 'Invalid, expired, or insufficient API key permissions.' },
    solution: { zh: '在设置 → 模型管理中核对 API Key；必要时到服务商后台检查 Key 状态与余额。', en: 'Check the API Key in Settings → Model Manager; verify key status and balance on the provider dashboard.' } },
  { priority: 9, pattern: /(404|model\s+not\s+found|does\s+not\s+exist|not\s+found|模型不存在)/i,
    cause: { zh: '指定的模型 ID 不存在或当前 API Key 无权访问。', en: 'The specified model ID does not exist or your API key cannot access it.' },
    solution: { zh: '核对模型 ID；使用「刷新模型列表」查看可用模型。', en: 'Verify the model ID; use "Fetch model list" to see available models.' } },
  { priority: 8, pattern: /(429|rate\s+limit|too\s+many\s+requests|请求过于频繁)/i,
    cause: { zh: '短期内请求量过大，触发了 API 提供商的速率限制。', en: 'Too many requests in a short period — hit the API provider rate limit.' },
    solution: { zh: '稍等片刻后重试；降低并行度或升级套餐。', en: 'Wait and retry; reduce parallelism or upgrade your plan.' } },
  { priority: 8, pattern: /(context\s+length|max\s+tokens|too\s+many\s+tokens|token\s+limit|maximum\s+context|上下文|token\s+exceed)/i,
    cause: { zh: '对话历史过长，超出了模型的上下文窗口限制。', en: 'Conversation history exceeds the model context window limit.' },
    solution: { zh: '新建对话、降低最大上下文长度，或换用更大上下文窗口的模型。', en: 'Start a new chat, lower max context, or use a larger-context model.' } },
  { priority: 9, pattern: /(insufficient.*(quota|balance|funds)|quota\s+exhausted|exceeded.*(quota|usage)|billing|insufficient_quota)/i,
    cause: { zh: 'API 账户余额不足或当月配额已用完。', en: 'API account balance is insufficient or monthly quota exhausted.' },
    solution: { zh: '登录服务商控制台充值或升级套餐。', en: 'Top up or upgrade in the provider dashboard.' } },
  { priority: 1, pattern: /./s,
    cause: { zh: '发生了预期之外的错误。', en: 'An unexpected error occurred.' },
    solution: {
      zh: `尝试重启应用；如果问题持续，请导出备份后重新安装。\n${AI_HELP_HINT.zh}`,
      en: `Try restarting the app; if it persists, export a backup and reinstall.\n${AI_HELP_HINT.en}`,
    } },
];

interface DetailRule {
  kind: ProviderErrorKind;
  pattern: RegExp;
  signal: string;
}

// detail 规则优先于状态码；顺序即优先级。
const DETAIL_RULES: DetailRule[] = [
  { kind: 'quota', pattern: /(insufficient_quota|insufficient\s+(quota|balance|funds)|quota\s+exhausted|billing_hard_limit|exceeded.*(quota|usage)|余额不足|额度(已)?用完|欠费)/i, signal: 'quota/balance' },
  { kind: 'auth', pattern: /(invalid_api_key|incorrect\s+api\s*key|authentication[_ ]?(error|fail)|unauthorized|api\s*key.*(invalid|missing)|无效.*(api\s*key|密钥))/i, signal: 'api key/auth' },
  { kind: 'forbidden', pattern: /(permission[_ ]?denied|access\s+denied|forbidden|not\s+permitted|无权限)/i, signal: 'permission denied' },
  { kind: 'rateLimit', pattern: /(rate[_ ]?limit|too\s+many\s+requests|requests\s+per\s+minute|rpm\b|tpm\b|请求过于频繁)/i, signal: 'rate limit' },
  { kind: 'modelNotFound', pattern: /(model.{0,20}(not\s+found|does\s+not\s+exist|unavailable|unknown)|invalid_model|unknown_model|模型不存在|模型.*不存在)/i, signal: 'model not found' },
  { kind: 'contextLength', pattern: /(context[_ ]?length|maximum\s+context|token\s+limit|too\s+many\s+tokens|context_window_exceeded|tokens?\s+exceed|上下文.*(超|限制))/i, signal: 'context length' },
  { kind: 'timeout', pattern: /(timeout|timed\s*out|etimedout|aborted|超时)/i, signal: 'timeout' },
  { kind: 'network', pattern: /(fetch\s+failed|enotfound|econnrefused|enetunreach|eai_again|net::err_|无法连接|network\s+error)/i, signal: 'network' },
  { kind: 'serverError', pattern: /(internal\s+server\s+error|service\s+unavailable|overloaded|server\s+error|service\s+error|服务器异常|服务不可用)/i, signal: 'server error' },
  { kind: 'badRequest', pattern: /(invalid_request|bad\s+request|unsupported|malformed|参数(错误|不支持)|格式(错误|不支持))/i, signal: 'bad request' },
];

function fromStatus(status?: number): ProviderErrorKind {
  if (!status || status < 400) return 'unknown';
  if (status === 400 || status === 415 || status === 422) return 'badRequest';
  if (status === 401) return 'auth';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'notFound';
  if (status === 408) return 'timeout';
  if (status === 429) return 'rateLimit';
  if (status >= 500) return 'serverError';
  return 'unknown';
}

/** 结构化诊断：先按 detail 特征分类，再回退到 HTTP 状态码。 */
export function diagnoseProviderError(input: ProviderDiagnosisInput): ProviderDiagnosis {
  const status = Number.isFinite(input.status as number) ? Number(input.status) : undefined;
  const haystack = [input.message || '', input.detail || '', input.code || ''].join('\n');
  const signals: string[] = [];
  let kind: ProviderErrorKind | undefined;
  let source: ProviderDiagnosisSource = 'fallback';

  for (const rule of DETAIL_RULES) {
    if (rule.pattern.test(haystack)) {
      kind = rule.kind;
      signals.push(rule.signal);
      source = 'detail';
      break;
    }
  }
  if (!kind) {
    const statusKind = fromStatus(status);
    if (statusKind !== 'unknown') {
      kind = statusKind;
      source = 'status';
      signals.push(`HTTP ${status}`);
    }
  }
  if (!kind) {
    kind = 'unknown';
    source = 'fallback';
    signals.push('no status / no detail signal');
  }

  const item = CATALOG.get(kind) || CATALOG.get('unknown')!;
  return {
    matched: kind !== 'unknown',
    kind,
    status,
    source,
    signals,
    what: item.what,
    why: item.why,
    action: item.action,
    recovery: item.recovery,
    cause: item.why,
    solution: item.action,
  };
}

/** 旧接口：保持原有调用点不变，同时附带结构化字段。 */
export function diagnoseError(error: Error | string): DiagnosisResult {
  const message = typeof error === 'string' ? error : error.message || String(error);
  const structured = diagnoseProviderError({ message });
  const sorted = [...DIAGNOSES].sort((a, b) => b.priority - a.priority);
  for (const rule of sorted) {
    if (rule.pattern.test(message)) {
      return {
        ...structured,
        matched: rule.priority > 1,
        cause: rule.cause,
        solution: rule.solution,
      };
    }
  }
  return structured;
}

export function getDiagnosisText(
  diagnosis: DiagnosisResult,
  lang: 'zh' | 'en'
): string {
  const what = diagnosis.what ? diagnosis.what[lang] : '';
  const why = diagnosis.why ? diagnosis.why[lang] : diagnosis.cause[lang];
  const action = diagnosis.action ? diagnosis.action[lang] : diagnosis.solution[lang];
  const recovery = diagnosis.recovery ? diagnosis.recovery[lang] : '';
  return [what, why, action, recovery].filter(Boolean).join('\n\n');
}
