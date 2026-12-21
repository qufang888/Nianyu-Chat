/**
 * 念语 v3.0.32 参数兼容映射 · 纯函数核心（零运行时依赖）。
 * ============================================================================
 * 用户强调：现有 40+ API 接入配置是核心资产，不得删除/覆盖/弱化任何已正常工作的兼容逻辑。
 * 本模块采用**纯增量**策略：
 *   - 提供参数名映射/过滤的**纯函数**，由调用方按需使用；
 *   - 不修改 ai.ts 现有请求构建路径（applySamplingParams / queryOpenAILike 等原样保留）；
 *   - 只有模型配置显式声明需要变体时才生效，默认行为与基线完全一致。
 *
 * 覆盖：max_tokens 三变体、reasoning 三写法、stop/penalty、seed、response_format、
 *       top_p/top_k、流式/工具/多模态参数。
 * QA 可 transpileModule + new Function 真跑。
 */

/** 协议族（与 provider 值解耦，便于新增供应商归类复用）。 */
export type ProtocolFamily = 'openai' | 'anthropic' | 'gemini';

/** max_tokens 变体偏好（由模型配置显式指定，默认 standard 保持基线）。 */
export type MaxTokenVariant = 'standard' | 'completion' | 'output';

export interface ParamMappingConfig {
  protocol: ProtocolFamily;
  maxTokenVariant?: MaxTokenVariant;
  /** 是否允许下发 reasoning 相关参数（默认由能力探针/手动标记决定）。 */
  reasoningStyle?: 'reasoning_effort' | 'thinking' | 'enable_thinking' | 'none';
}

const MAX_TOKEN_KEYS: Record<MaxTokenVariant, string> = {
  standard: 'max_tokens',
  completion: 'max_completion_tokens',
  output: 'max_output_tokens',
};

/**
 * 写入 max token 参数。仅当 cfg.maxTokenVariant 显式非 standard 时改用变体键，
 * 否则保持基线的 max_tokens（旧配置零变化）。
 */
export function applyMaxTokens(
  body: Record<string, any>,
  value: number,
  cfg: ParamMappingConfig
): Record<string, any> {
  const variant = cfg.maxTokenVariant || 'standard';
  const key = MAX_TOKEN_KEYS[variant] || 'max_tokens';
  body[key] = value;
  return body;
}

/** 写入 reasoning 参数：仅一种写法，避免严格网关因多参数整体 400。 */
export function applyReasoning(
  body: Record<string, any>,
  level: 'low' | 'medium' | 'high' | 'off' | undefined,
  cfg: ParamMappingConfig
): Record<string, any> {
  const style = cfg.reasoningStyle || 'none';
  if (!level || level === 'off' || style === 'none') return body;
  if (style === 'reasoning_effort') body.reasoning_effort = level;
  else if (style === 'enable_thinking') body.enable_thinking = true;
  else if (style === 'thinking') body.thinking = { type: 'enabled', budget_tokens: level === 'high' ? 1024 : level === 'medium' ? 512 : 128 };
  return body;
}

/** 采样参数：只有显式提供（!==undefined）才写入，0 是有效值——与基线 applySamplingParams 同语义。 */
export function applySampling(
  body: Record<string, any>,
  p: { temperature?: number; topP?: number; topK?: number; frequencyPenalty?: number; presencePenalty?: number; seed?: number; stop?: string | string[] }
): Record<string, any> {
  if (p.temperature !== undefined) body.temperature = p.temperature;
  if (p.topP !== undefined) body.top_p = p.topP;
  if (p.topK !== undefined && p.topK > 0) body.top_k = p.topK;
  if (p.frequencyPenalty !== undefined) body.frequency_penalty = p.frequencyPenalty;
  if (p.presencePenalty !== undefined) body.presence_penalty = p.presencePenalty;
  if (p.seed !== undefined) body.seed = p.seed;
  if (p.stop !== undefined) body.stop = p.stop;
  return body;
}

/** 按协议族过滤参数：把当前协议不认识的参数剔除，避免严格网关整体 400。 */
export function filterByProtocol(
  body: Record<string, any>,
  protocol: ProtocolFamily
): Record<string, any> {
  const out = { ...body };
  if (protocol === 'anthropic') {
    delete out.reasoning_effort;
    delete out.enable_thinking;
    delete out.response_format;
    delete out.frequency_penalty;
    delete out.presence_penalty;
    delete out.seed;
    delete out.top_k;
  } else if (protocol === 'gemini') {
    delete out.reasoning_effort;
    delete out.enable_thinking;
    delete out.frequency_penalty;
    delete out.presence_penalty;
    delete out.tool_choice;
  }
  return out;
}

/** 结构化输出键：OpenAI 用 response_format，Gemini 用 responseMimeType（在 generationConfig 内）。 */
export function applyJsonMode(
  body: Record<string, any>,
  protocol: ProtocolFamily,
  schema?: Record<string, any>
): Record<string, any> {
  if (protocol === 'openai') {
    body.response_format = schema
      ? { type: 'json_schema', json_schema: schema }
      : { type: 'json_object' };
  } else if (protocol === 'gemini') {
    body.generationConfig = { ...(body.generationConfig || {}), responseMimeType: 'application/json' };
    if (schema) body.generationConfig.responseSchema = schema;
  }
  // Anthropic 无原生 JSON Mode：保持不动，由上层的提示词约束（既有行为）。
  return body;
}

/** 供应商归类：新增供应商映射到此表即可复用协议族适配，不新增协议分支。 */
const PROVIDER_PROTOCOL: Record<string, ProtocolFamily> = {
  openai: 'openai', deepseek: 'openai', 'openai-compatible': 'openai', local: 'openai',
  anthropic: 'anthropic', 'anthropic-compatible': 'anthropic',
  gemini: 'gemini',
};
/** 未知/自定义 provider 默认按 OpenAI 兼容处理（保持既有兜底行为）。 */
export function protocolOf(provider: string): ProtocolFamily {
  return PROVIDER_PROTOCOL[provider] || 'openai';
}

/** 探测结果 → 是否可安全下发某参数（未知一律不下发，避免误判）。 */
export function canSendParam(capState: 'supported' | 'unsupported' | 'unknown' | 'not-testable' | undefined): boolean {
  return capState === 'supported';
}
