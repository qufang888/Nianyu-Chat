/**
 * 念语 v3.0.32 模型能力探针 · 纯函数核心（零 electron / 零 fs / 零网络 / 零全局状态）。
 * ============================================================================
 * 目标：在现有 detectCapabilities（ai.ts，6 维三态）之上做**向后兼容扩展**——
 *   1. 能力维度注册表（可扩展到 20+ 维度，分批 quick/standard/deep）；
 *   2. 四态（supported/unsupported/unknown/not-testable）+ 判断来源/可信度/理由；
 *   3. 三层能力（modelCapability 模型本身 / interfaceExposure 供应商接口 / configTunable 当前配置）分离；
 *   4. 缓存键规范化（provider+model+modelId+baseUrl+protocol+key 指纹）、维度级合并、TTL、并发去重；
 *   5. 失败分类（网络/鉴权/额度/参数不兼容/接口未开放/模型不支持），错误绝不冒充不支持。
 *
 * 红线：本模块**纯函数**，不触碰 ai.ts 的稳定请求构建路径；旧字段（6 维 boolean|null +
 * ok/message/maxContext/undetected）由调用方原样产出，本模块只提供扩展维度与元信息的计算。
 * QA 可 transpileModule + new Function 直接真跑全部导出函数。
 */

// ===== 能力维度注册表 =====
export type CapState = 'supported' | 'unsupported' | 'unknown' | 'not-testable';
export type ProbeScope = 'quick' | 'standard' | 'deep';
export type CapSource = 'measured' | 'metadata' | 'declared' | 'interface-check' | 'none';
export type CapConfidence = 'high' | 'medium' | 'low';

/** 能力维度键（旧 6 维 + 新增维度）。新增一律可选，旧配置零影响。 */
export type CapabilityKey =
  | 'images' | 'tools' | 'json' | 'nsfw' | 'stream' | 'thinkLevel' // 旧 6 维
  | 'text' | 'longContext' | 'multiTurn' | 'systemPrompt' | 'jsonSchema'
  | 'multiTool' | 'parallelTools' | 'multiImage' | 'hiresImage'
  | 'audioInput' | 'asr' | 'audioUnderstanding' | 'tts' | 'realtimeVoice'
  | 'videoInput' | 'videoUnderstanding' | 'videoFrames'
  | 'fileInput' | 'pdf' | 'documentParsing'
  | 'reasoning' | 'reasoningEffort' | 'thinkingSummary'
  | 'imageGen' | 'imageEdit' | 'imageVariants'
  | 'embedding' | 'vectorOutput' | 'rerank';

export interface CapabilityDef {
  key: CapabilityKey;
  scope: ProbeScope;      // 首次进入的探测档位
  cost: 'free' | 'light' | 'costly'; // costly=有费用/副作用，需深度检测二次确认
  deprecated?: boolean;   // 旧键保留标记
}

/** 维度注册表：旧 6 维在第二档（standard），深度/有副作用在 deep。 */
export const CAPABILITY_REGISTRY: readonly CapabilityDef[] = [
  { key: 'text', scope: 'quick', cost: 'free' },
  { key: 'stream', scope: 'quick', cost: 'light' },
  { key: 'longContext', scope: 'standard', cost: 'free' },
  { key: 'multiTurn', scope: 'standard', cost: 'free' },
  { key: 'images', scope: 'standard', cost: 'light' },
  { key: 'tools', scope: 'standard', cost: 'light' },
  { key: 'json', scope: 'standard', cost: 'light' },
  { key: 'thinkLevel', scope: 'standard', cost: 'light' },
  { key: 'systemPrompt', scope: 'standard', cost: 'free' },
  { key: 'nsfw', scope: 'standard', cost: 'light' },
  { key: 'jsonSchema', scope: 'standard', cost: 'light' },
  { key: 'multiTool', scope: 'standard', cost: 'light' },
  { key: 'parallelTools', scope: 'standard', cost: 'light' },
  { key: 'multiImage', scope: 'standard', cost: 'light' },
  { key: 'hiresImage', scope: 'deep', cost: 'light' },
  { key: 'reasoning', scope: 'standard', cost: 'free' },
  { key: 'reasoningEffort', scope: 'standard', cost: 'light' },
  { key: 'thinkingSummary', scope: 'deep', cost: 'light' },
  { key: 'audioInput', scope: 'deep', cost: 'light' },
  { key: 'asr', scope: 'deep', cost: 'light' },
  { key: 'audioUnderstanding', scope: 'deep', cost: 'costly' },
  { key: 'tts', scope: 'deep', cost: 'costly' },
  { key: 'realtimeVoice', scope: 'deep', cost: 'costly' },
  { key: 'videoInput', scope: 'deep', cost: 'light' },
  { key: 'videoUnderstanding', scope: 'deep', cost: 'costly' },
  { key: 'videoFrames', scope: 'deep', cost: 'costly' },
  { key: 'fileInput', scope: 'deep', cost: 'light' },
  { key: 'pdf', scope: 'deep', cost: 'light' },
  { key: 'documentParsing', scope: 'deep', cost: 'light' },
  { key: 'imageGen', scope: 'deep', cost: 'costly' },
  { key: 'imageEdit', scope: 'deep', cost: 'costly' },
  { key: 'imageVariants', scope: 'deep', cost: 'costly' },
  { key: 'embedding', scope: 'deep', cost: 'light' },
  { key: 'vectorOutput', scope: 'deep', cost: 'light' },
  { key: 'rerank', scope: 'deep', cost: 'light' },
];

export function capDef(key: CapabilityKey): CapabilityDef | undefined {
  return CAPABILITY_REGISTRY.find((d) => d.key === key);
}

/** 某档位应探测的维度（不深入更高档位）。 */
export function capsForScope(scope: ProbeScope): CapabilityKey[] {
  const rank: Record<ProbeScope, number> = { quick: 0, standard: 1, deep: 2 };
  return CAPABILITY_REGISTRY.filter((d) => rank[d.scope] <= rank[scope] && d.cost !== 'costly')
    .map((d) => d.key);
}

/** 深度档位的付费/副作用维度（需二次确认，默认不跑）。 */
export function costlyCaps(): CapabilityKey[] {
  return CAPABILITY_REGISTRY.filter((d) => d.cost === 'costly').map((d) => d.key);
}

// ===== 四态元信息（三层能力）=====
export interface CapabilityMeta {
  state: CapState;
  source: CapSource;
  confidence: CapConfidence;
  /** 三层能力，各用四态；缺省视为 unknown。 */
  modelCapability?: CapState;
  interfaceExposure?: CapState;
  configTunable?: CapState;
  reason?: string;   // 判定理由/失败分类摘要（不含正文/敏感内容）
  detail?: string;   // 可选诊断细节
  checkedAt?: number;
}

export function unknownMeta(reason?: string): CapabilityMeta {
  return { state: 'unknown', source: 'none', confidence: 'low', reason };
}
export function notTestableMeta(reason: string): CapabilityMeta {
  return { state: 'not-testable', source: 'none', confidence: 'low', reason };
}

/** 三层取最保守的综合态。 */
export function combineState(meta: Pick<CapabilityMeta, 'modelCapability' | 'interfaceExposure' | 'configTunable'>): CapState {
  const layers = [meta.modelCapability, meta.interfaceExposure, meta.configTunable]
    .filter((x): x is CapState => !!x);
  if (layers.length === 0) return 'unknown';
  if (layers.includes('unsupported')) return 'unsupported';
  if (layers.includes('not-testable')) return 'not-testable';
  if (layers.includes('unknown')) return 'unknown';
  return 'supported';
}

/** 由三层构造完整 meta（综合态 = combineState）。 */
export function metaFromLayers(
  layers: Pick<CapabilityMeta, 'modelCapability' | 'interfaceExposure' | 'configTunable'>,
  source: CapSource, confidence: CapConfidence, reason?: string, checkedAt?: number
): CapabilityMeta {
  return { ...layers, state: combineState(layers), source, confidence, reason, checkedAt };
}

/** 来源优先级：实测 > 官方元数据 > 显式声明 > 名字暗示。名字永不作为支持依据。 */
const SOURCE_RANK: Record<CapSource, number> = { measured: 4, 'interface-check': 3, metadata: 2, declared: 1, none: 0 };
export function sourceOutranks(a: CapSource, b: CapSource): boolean {
  return SOURCE_RANK[a] > SOURCE_RANK[b];
}

/** 名字/厂商标签只能产生 hint，不能把状态判为 supported。 */
export function nameHintMeta(hint: boolean, reason = '仅名称暗示，未实测'): CapabilityMeta {
  return {
    state: 'unknown', source: 'declared', confidence: 'low',
    modelCapability: 'unknown', interfaceExposure: 'unknown', configTunable: 'unknown',
    reason: `${reason}${hint ? '（名称倾向支持）' : ''}`,
  };
}

// ===== 失败分类（错误绝不冒充不支持）=====
export type ProbeFailure =
  | 'network' | 'auth' | 'quota' | 'param-incompatible'
  | 'interface-not-open' | 'model-unsupported' | 'timeout' | 'unknown';

/** 由 HTTP 状态 + 正文把失败分类；能力探针对未确认场景返回 unknown，不返回 unsupported。 */
export function classifyProbeFailure(status: number, text = ''): ProbeFailure {
  if (status === 401 || status === 403) return 'auth';
  if (status === 429) return 'quota';
  if (status === 408 || status === 504) return 'timeout';
  if (status === 400 || status === 415 || status === 422) {
    const t = String(text).toLowerCase();
    if (/unknown.*param|unrecognized|unsupported.*param|not.*support.*parameter|extra.*body|invalid.*request/.test(t)) return 'param-incompatible';
    if (/not.*found|404|does not exist|unknown.*model/.test(t)) return 'interface-not-open';
    return 'param-incompatible';
  }
  if (status === 404) return 'interface-not-open';
  if (status >= 500) return 'network';
  if (status === 0) return 'network';
  return 'unknown';
}

/** 失败 → 能力状态：只有明确"模型不支持/参数不兼容"才 unsupported，其余 unknown。 */
export function failureToState(f: ProbeFailure): CapState {
  if (f === 'model-unsupported' || f === 'param-incompatible') return 'unsupported';
  return 'unknown';
}
export function failureReason(f: ProbeFailure): string {
  const m: Record<ProbeFailure, string> = {
    network: '网络错误，无法判定', auth: '鉴权失败，无法判定', quota: '额度不足，无法判定',
    'param-incompatible': '参数不兼容（接口可能不支持该能力）', 'interface-not-open': '接口未开放，无法判定',
    'model-unsupported': '模型明确不支持', timeout: '超时，无法判定', unknown: '未知错误，无法判定',
  };
  return m[f];
}

// ===== 缓存键与维度级合并 =====
export interface CacheIdentity {
  provider: string;
  model: string;      // 模型名/别名
  modelId?: string;   // 服务端模型 ID
  baseUrl: string;
  protocol?: string;
  apiKey?: string;
}

/** 稳定 API Key 指纹：只取前 6 位哈希，绝不存原文。 */
export function keyFingerprint(key?: string): string {
  if (!key) return 'none';
  let h = 0x811c9dc5;
  const s = key.slice(0, 64);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36).slice(0, 6);
}

/** 归一化 baseUrl（去尾斜杠、小写 host），避免同端点不同写法产生不同缓存键。 */
export function normalizeBaseUrl(base: string): string {
  const b = String(base || '').trim().replace(/\/+$/, '');
  try { const u = new URL(b); return `${u.protocol}//${u.host.toLowerCase()}${u.pathname}`; }
  catch { return b.toLowerCase(); }
}

/** 缓存键：所有影响能力的身份维度都纳入，避免旧模型能力污染新模型。 */
export function cacheKey(id: CacheIdentity): string {
  return [
    id.provider || '', id.model || '', id.modelId || '',
    normalizeBaseUrl(id.baseUrl), id.protocol || '', keyFingerprint(id.apiKey),
  ].join('|');
}

export interface CapSnapshot {
  meta: Partial<Record<CapabilityKey, CapabilityMeta>>;
  scope: ProbeScope;
  updatedAt: number;
}

/** 维度级合并：新探测只覆盖本次实际测过的维度，其余沿用旧值；TTL 过期视为空。 */
export function mergeSnapshot(
  prev: CapSnapshot | undefined,
  next: Partial<Record<CapabilityKey, CapabilityMeta>>,
  now: number,
  ttlMs: number,
  scope: ProbeScope
): CapSnapshot {
  const fresh = prev && now - prev.updatedAt <= ttlMs ? prev.meta : {};
  return { meta: { ...fresh, ...next }, scope, updatedAt: now };
}

export function isCacheFresh(snap: CapSnapshot | undefined, now: number, ttlMs: number): boolean {
  return !!snap && now - snap.updatedAt <= ttlMs;
}

/** 配置变化时，判断缓存是否应失效（identity 任一关键维度变化）。 */
export function identityChanged(a: CacheIdentity, b: CacheIdentity): boolean {
  return cacheKey(a) !== cacheKey(b);
}
