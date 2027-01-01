// 共享类型定义（渲染进程与主进程通用）
import { DEFAULT_MEMORY_SUMMARIZE_PROMPT, DEFAULT_MEMORY_INJECT_PROMPT } from './utils/builtinPrompts';
// v3.0.4 P1：主动说话频率的展示单位是「用户偏好」，生命周期与角色一致，
// 故类型直接复用 lineSchedule 的判据（单一真源，避免两处字面量联合类型漂移）。
// 安全说明：lineSchedule.ts **零 import**（见其文件头注释），且这里只是 `import type`
// （编译期擦除），因此不会给 types.ts ↔ utils 之间引入任何运行时循环依赖。
import type { SpeakRateUnit } from './utils/lineSchedule';

export type Gender = 'male' | 'female' | 'other' | 'unknown';

export type Provider = 'openai' | 'deepseek' | 'anthropic' | 'anthropic-compatible' | 'gemini' | 'openai-compatible' | 'local';

// 模型配置（保存在 settings.json 的 models 数组）
export interface ModelConfig {
  id: string;
  name: string; // 显示名称，如 "DeepSeek R1"
  provider: Provider;
  baseUrl: string; // API Base URL
  apiKey: string;
  model: string; // 实际模型 ID，如 deepseek-reasoner
  maxContext: number; // 最大上下文长度（token）
  // 温度（0~2）。可选：未设置=跟随全局默认（settings.globalModelParams.temperature），
  // 全局也未设置时由 ai.ts 兜底 1.0。模型编辑器可单独覆盖，「恢复到全局设置」即清空此值。
  temperature?: number;
  // 模型级流式输出：undefined=跟随全局（settings.enableStreaming）；true/false=强制开/关（覆盖全局）
  streamEnabled?: boolean;
  enabled: boolean;
  supportsImages?: boolean; // 是否支持图片输入（多模态视觉）：开启后用户发送的图片才会作为 image_url 内容块发给模型；关闭则图片仅作占位文本，绝不报错
  supportsReasoning?: boolean; // 是否标记该模型支持深度思考/推理（手动标记，替代早期「按模型名关键字猜测」）；开启且全局深度思考档位非 off 时，请求体写入 reasoning_effort
  supportsTools?: boolean; // 能力探针结果：是否支持工具调用（function calling / tool_calls）；开启后请求体可带 tools，AI 可触发工具
  supportsJson?: boolean; // 能力探针结果：是否支持 JSON 模式（response_format={"type":"json_object"}）；开启后可用于需要结构化输出的场景
  supportsStream?: boolean; // 能力探针结果：是否支持流式输出（SSE）。false 时聊天对该模型自动走非流式，即使全局/模型开关为开
  lastDetectedAt?: number | null; // 最近一次能力探针时间戳（ms），null=从未检测；用于设置页展示「上次检测」
  qps?: number; // 每分钟请求上限，支持小数（如 0.5=每 120 秒 1 次）；0 或未设置=无限制；超出后请求延迟，限制解除后自动发送排队消息
  // ===== 采样与上下文高级参数（无极滑动 + 输入框直输）=====
  topP?: number; // 核采样 top-p（0~1）。未设置=跟随全局默认（globalModelParams.topP），全局也未设置=使用模型默认
  topK?: number; // 核采样 top-k（0~50），0=关闭。未设置=跟随全局默认（globalModelParams.topK）
  maxTokens?: number; // 单次输出最大 token 数，不设置=使用软件内置兜底(1024)
  memReadLimit?: number; // 短期记忆：发送给模型的最近对话条数上限（0=不限制）
  // ===== API 级参数（模型编辑器「高级设置 → API 参数」，优先级高于全局模型设置）=====
  // 与全局参数（globalModelParams）的区别：这四项是「API 级」覆盖，优先级高于全局；
  // 未设置（undefined）时才回退到全局模型设置（如有），全局也没有则该参数不发送，交给服务端默认值。
  frequencyPenalty?: number; // 词频惩罚（-2~2）。undefined=不发送；0 是有效值（不能用真值判断）
  presencePenalty?: number; // 存在惩罚（-2~2）。undefined=不发送；0 是有效值
  // 自定义请求头原文：每行「<name>: <value>」，发送时覆盖同名请求头（优先级最高，可覆盖 Authorization）。
  // 与 customParams（自定义 Body）一样保存用户输入原文，便于编辑与容错，由 parseCustomHeaders 在发送时解析。
  customHeaders?: string;
  // ===== 自定义请求参数（JSON 文本）=====
  // 用户在模型编辑器输入的合法 JSON 对象，会在发送请求时合并进请求体（覆盖同名内置参数，但 messages/model/stream 受保护不被覆盖）。
  // 用于传入厂商特有、UI 未单独暴露的参数（如 stop / frequency_penalty / extra_body 等）。
  customParams?: string;
  supportsNsfw?: boolean; // 是否可输出 NSFW（成人）内容。由「检测能力」的 NSFW 探针自动判定，也可手动开启/关闭。仅作标记展示，不影响任何请求体、不绕过模型自身安全策略
  // ===== 分组与标签（手动归类，用于设置页快速筛选）=====
  // groupIds 指向 settings.modelGroups 中的分组（大归类，一个模型可属于多个分组，分组可改名/改色/删除）
  // tags 为自由文本标签（细标记，如「便宜」「快」），与分组同属「分类维度」，筛选时组内 OR
  groupIds?: string[];
  tags?: string[];
}

// 模型分组（全局实体，保存在 settings.modelGroups，可被多个模型引用）
export interface ModelGroup {
  id: string;
  name: string; // 分组名，长度上限 MODEL_GROUP_NAME_MAX（12 字符）
  color: string; // CSS 颜色，取自 MODEL_GROUP_COLORS 调色板
}

// ===== API 级参数的硬编码常量（改动这些值需同步告知用户）=====
// 词频惩罚 / 存在惩罚的取值范围与步长：取 OpenAI 官方标准范围 -2~2，步长 0.1
export const API_PENALTY_MIN = -2;
export const API_PENALTY_MAX = 2;
export const API_PENALTY_STEP = 0.1;

// 解析自定义请求头文本：每行「<name>: <value>」。
//   - 按行拆分（\n / \r\n / \r 均可），逐行 trim
//   - 跳过空行与不含冒号的行
//   - 只按「第一个」冒号切分，因此 value 里可再含冒号（如 URL: https://x）
//   - key 大小写不敏感去重：HTTP 头名本就不区分大小写，故按小写归一化判重，
//     后出现的同名 key 覆盖先出现的（连同其大小写写法一并覆盖）
//   - 解析不出任何合法行时返回空对象（不抛错，由 UI 在保存时给出提示）
// 主进程（发送请求）与渲染进程（实时校验）共用此函数，保证两侧解析规则完全一致。
export function parseCustomHeaders(text?: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!text || !text.trim()) return out;
  // 小写键 → 已写入的原始键名，用于大小写不敏感去重
  const seen = new Map<string, string>();
  for (const rawLine of text.split(/\r\n|\r|\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const idx = line.indexOf(':');
    if (idx <= 0) continue; // 无冒号，或以冒号开头（空key）→ 跳过
    const name = line.slice(0, idx).trim();
    if (!name) continue;
    const lower = name.toLowerCase();
    const prev = seen.get(lower);
    if (prev !== undefined) delete out[prev]; // 移除旧写法，保证同名只留最新一条
    seen.set(lower, name);
    out[name] = line.slice(idx + 1).trim();
  }
  return out;
}

// 自定义请求头是否「有内容但一行都解析不出来」（UI 据此红字提示；主进程不拦截）
export function customHeadersInvalid(text?: string | null): boolean {
  if (!text || !text.trim()) return false;
  return Object.keys(parseCustomHeaders(text)).length === 0;
}

// ===== 分组与标签的硬编码上限（改动这些值需同步告知用户）=====
export const MODEL_GROUP_COLORS: string[] = [
  '#5b8def',
  '#4caf72',
  '#e0a33e',
  '#e06c75',
  '#9b7ee0',
  '#3fb0b5',
  '#d2695a',
  '#7a8a99',
];
export const MODEL_GROUP_NAME_MAX = 12; // 分组名单条长度上限
export const MODEL_GROUP_MAX = 20; // 分组数量上限
export const MODEL_TAG_LEN_MAX = 16; // 单个标签长度上限
export const MODEL_TAG_MAX = 12; // 每个模型的标签数量上限

// 模型能力探针的探测项开关（主进程与渲染进程共用；未传=全跑）
export interface ProbeOptions {
  images?: boolean;
  tools?: boolean;
  json?: boolean;
  nsfw?: boolean;
  stream?: boolean;
  thinkLevel?: boolean; // 思考等级（reasoning_effort / thinking）：探测模型是否接受思考强度参数
  // v3.0.32 向后兼容扩展：探测档位（未传=standard，保持旧行为）。
  // deep 档含费用/副作用能力（音频/视频/生图等），需显式选择。
  scope?: 'quick' | 'standard' | 'deep';
  /** 深度档有副作用能力的二次确认（费用/审核日志）；未确认则跳过这些维度。 */
  allowCostly?: boolean;
}

export interface Role {
  id: string;
  name: string;
  avatar_path: string;
  gender: string;
  age: number | null;
  occupation: string;
  short_intro: string;
  personality: string;
  background: string;
  appearance: string;
  world_setting: string;
  key_memories: string;
  rules: string;
  example_dialogue: string;
  first_message: string;
  affinity: number;
  affinity_factor: number;
  soundPath?: string | null; // 角色自定义消息音效文件名（nysound:// 协议）；缺省/空=使用全局通知音
  mood?: string; // 当前情绪/心情（事件设定或按好感度推导），影响模型输出语气与上下文情绪
  moodValue?: number; // 心情平滑过渡：底层连续情绪值（-100~100），由 AI 判定目标与「心情过渡指数」平滑推导，显示用的 mood 由该值分段得到
  model_config_id: string; // 绑定的模型配置 ID
  worldBookId?: string; // 绑定世界书（空=继承全局默认/按聊），优先级低于 chatWorldBooks
  ruleIds: string[]; // 从规则库勾选的专属规则 id 列表
  bond?: number; // 人物养成：关系值（由 AI 依据聊天内容判定，纯展示，不影响剧情）
  level?: number; // 人物养成：养成等级（由 bond 推导，默认 1）
  relation?: string; // 人物养成：AI 判定的关系类别（如 恋人/朋友/……），纯展示
  bondSnapshot?: string; // 关系值判定时的聊天内容快照：用于判断「自上次判定后是否有新聊天内容」，无变化则跳过重新判定
  momentDailyLimit?: number; // 朋友圈：单人物每日自动发送上限（留空用全局 dailyMomentLimit 兜底）；与手动触发无关
  memoryIsolation?: boolean; // 记忆隔离（默认开）：开启后同一人物在不同聊天的记忆互相独立；缺省视为 true
  created_at: string;
  updated_at: string;
}

// ===== 世界书（可管理的世界观库） =====
export interface WorldBookEntry {
  id: string;
  key: string; // 触发关键词（仅展示/说明用，不参与注入逻辑）
  content: string; // 该条目文本内容
  constant?: boolean; // 是否常驻
}

export interface WorldBook {
  id: string;
  name: string;
  description?: string;
  content: string; // 整段世界观文本（手动创建/纯文本导入时使用）
  entries: WorldBookEntry[]; // 条目化（SillyTavern/NAI lorebook 导入时填充）
  created_at: string;
  updated_at: string;
}

// ===== 规则库（可复制、可分共用/角色） =====
export interface Rule {
  id: string;
  name: string;
  content: string;
  scope: 'shared' | 'character'; // 共用（所有对话遵守）/ 角色专属
  source?: 'manual' | 'plugin'; // 来源：手动创建 / 插件导入
  created_at: string;
  updated_at: string;
}

// ===== 记忆（角色在互动中保存、可手动修改） =====
export interface MemoryEntry {
  id: string;
  roleId: string;
  chatId?: string; // 记忆归属的聊天 id（记忆隔离开启时填写）；空=角色级共享记忆（跨聊天共享）
  // ===== v3.0.60 记忆归属体系增量字段 =====
  worldId?: string; // 世界/时间线 ID，空=默认世界；不同 worldId 的记忆不混合
  memoryLevel?: 'role' | 'chat' | 'world' | 'group'; // 记忆层级：角色基础/独立聊天/世界共享/群聊
  scope?: 'private' | 'shared'; // 作用域：private=私人，shared=共享
  importance?: number; // 重要性评分 0~1，用于检索排序与注入剪切
  version?: number; // 版本号，冲突时保留历史版本，递增
  isProtected?: boolean; // 手动记忆保护，不被自动提炼覆盖或删除
  // =====  end =====
  content: string;
  source: 'manual' | 'auto'; // 手动添加 / AI 自动提炼
  sourceMsgId?: number; // 来源消息 ID（自动记忆关联，用于回滚/撤回时精准删除）
  sourceMsgIds?: number[]; // 关联的一组消息 ID（触发对话的用户消息 + AI 回复），任一命中即联动删除
  image_path?: string; // 图片记忆：存一张图片（手动保存图片入记忆时使用）
  created_at: string;
  updated_at: string;
}

/** 向量模型配置：本地轻量模型或云端 Embedding API，统一放在“模型管理”设置中。 */
export interface VectorModelConfig {
  id: string;
  name: string;
  type: 'local' | 'cloud';
  provider: string; // 'onnx-transformers' | 'openai-compatible' 等
  baseUrl?: string; // 云端 API 基础 URL
  apiKey?: string; // 云端 API Key（仅在内存中使用，不写入日志）
  model: string; // 模型名称/ID
  enabled: boolean;
  dimensions?: number; // 向量维度
}

export type ChatType = 'single' | 'group';
export type SenderType = 'user' | 'ai' | 'system';

export interface ChatMessage {
  id: number;
  chat_type: ChatType;
  chat_id: string;
  sender_type: SenderType;
  sender_name: string;
  content: string;
  reasoning?: string; // 思维链（推理模型思考过程），仅展示，不进入上下文与自动记忆
  image_path: string | null;
  images?: string[] | null; // 多图消息：图片路径数组（单图消息仅用 image_path，二者优先取 images）
  token_used: number;
  timestamp: string;
  msg_kind?: 'public' | 'private'; // 观察者模式：公屏 / 私密小窗对话（默认 public）
  status?: 'normal' | 'failed'; // 消息状态：正常 / 发送失败（v2.3.63 移除 'recalled'——撤回功能已下线；历史数据里的 recalled 消息按普通消息渲染）
  from_proactive?: boolean; // 是否由主动消息机制产生（用于记忆控制：空闲主动发消息时此字段为 true）
  search_results?: Array<{ title: string; url: string; snippet?: string }>; // 本条回复依据的联网搜索结果（与正文 [n] 编号一致），持久化后历史消息也能点击引用
  from_auto?: boolean; // 是否由「自动接话 / 续聊」产生：非用户直接请求的 AI 自发消息，仅用于悬浮球未读判定，不参与记忆控制
  genPrompt?: string; // 软件内生图时使用的提示词：仅 AI 生成的图片消息带此字段；手动发送的图片为空，用于右键「查看提示词」
  visibleToGroup?: boolean; // 群聊消息是否全群可见（默认 true）；false=仅用户与指定 AI 可见的私密备注
  toMemory?: boolean; // 群聊消息是否可被自动记忆提炼收录（仅当 visibleToGroup 为 true 时生效；默认 true）
  // v2.3.102：该条 AI 回复被用户主动打断、未正常完成。
  // 仅主进程在「打断落库」时置 true；正常完成一律不写该字段（缺省 falsy），避免前端残留脏的「重发」按钮。
  interrupted?: boolean;
}

export interface Group {
  group_id: string;
  group_name: string;
  member_ids: string; // 逗号分隔的角色id
  created_at: string;
  ignoreConvert?: boolean; // 群聊仅剩 1 人时，用户选择「保持群聊」的持久化忽略标记
  aiMentionEnabled?: boolean; // 群内 AI 互 @：开启后 AI 生成群聊消息时可 @ 其他成员
  // ===== 观察者模式（对局）配置 =====
  observerMode?: boolean; // 是否开启观察者模式（当前群即为一局「对局」）
  freezeMemory?: boolean; // 全局记忆冻结：对局内禁止读取外部历史记忆（含世界书）
  publicWriteMemory?: boolean; // 公屏记忆写入：对局公屏对话是否触发 AI 自动记忆提炼；默认 true（开启）
  observerNoEmotion?: boolean; // 关闭观察者发言的情绪演算（无干扰纯旁观）；默认 true
  privateWriteMemory?: boolean; // 私密小窗对话是否写入 AI 角色长期记忆；默认 false
  privateAffectsEmotion?: boolean; // 私密小窗对话是否影响 AI 情绪/好感；默认 false
}

export interface AffinityLogEntry {
  id: number;
  role_id: string;
  change: number;
  reason: string;
  timestamp: string;
}

// 用户自己的身份（自我角色卡）：可创建多个，在不同对话中切换使用
export interface SelfRole {
  id: string;
  name: string;
  avatar_path: string;
  gender: string;
  age: number | null;
  short_intro: string;
  personality: string;
  background: string;
  world_setting: string;
  created_at: string;
  updated_at: string;
}

export interface ApiKeys {
  openai: string;
  deepseek: string;
  custom: { name: string; baseUrl: string; apiKey: string };
}

// 快捷聊天小窗设置
export interface MiniWindowSettings {
  enabled: boolean; // 总开关
  hotkey: string; // 全局快捷键，如 CommandOrControl+Shift+Z
  autoPopupOnMinimize: boolean; // 主窗最小化时自动弹出小窗
  alwaysOnTop: boolean; // 小窗置顶
  defaultChat: string; // 默认绑定会话："single:roleId" / "group:groupId" / ''
}

// 语音功能（ASR 语音输入 + TTS 文本转语音）设置
export interface VoiceSettings {
  asrBaseUrl: string; // ASR 专用 API 的 baseUrl（手填到版本号，如 https://api.openai.com/v1），与模型配置完全独立
  asrApiKey: string; // ASR 专用 API 密钥
  asrModel: string; // 转写模型名，如 whisper-1
  ttsBaseUrl: string; // TTS 专用 API 的 baseUrl：可填到版本号（自动补 /audio/speech），也可直接填完整 /audio/speech 接口地址（v2.3.20）；与模型配置完全独立
  ttsApiKey: string; // TTS 专用 API 密钥
  ttsModel: string; // TTS 模型名，如 tts-1
  ttsVoice: string; // 音色，如 alloy
  ttsAutoPlay: boolean; // 全局自动播报 AI 回复
  ttsEnabled?: boolean; // v2.3.44：全局 TTS 语音总开关（false=聊天界面隐藏播报按钮且不自动播报；缺省视为 true）
  // ===== ASR 上传格式（修复第三方 ASR 返回 400 的核心配置）=====
  asrFormat?: 'wav' | 'mp3' | 'webm' | 'm4a' | 'flac'; // 上传给服务器的音频容器格式；默认 wav（兼容性最好）
  asrLanguage?: string; // 可选：强制识别语言（如 zh / en），空=自动检测
  // ===== v3.0.66：语音识别引擎 =====
  asrEngine?: 'builtin' | 'api'; // builtin=内置离线 tinyasr 中文模型（默认，随安装包内置）；api=使用下方的 ASR API 配置
  asrBuiltinLang?: 'zh-Hans' | 'zh-Hant'; // 内置模型输出语言（简体 / 繁体），默认 zh-Hans
  ttsScopes?: { dialogue?: boolean; narration?: boolean; psyche?: boolean }; // 朗读范围（全局）：勾选的类别才会被朗读；默认仅对话
  ttsRegenerate?: boolean; // 朗读音频缓存：false（默认）=已合成过的文本直接复用音频，不重复调用 API 不消耗 token；true=每次重新合成
  // ===== 数字人角色独立音色 / 语音 API（按角色配置 TTS 输出音色与调用端点）=====
  ttsVoices?: Record<string, string | RoleTtsConfig>; // key=roleId；值为音色名（旧格式，兼容）或 RoleTtsConfig；缺省回退全局 voice 设置
  // ===== 语速 / 音调（v2.3.34）=====
  // 说明：语速与音调由「提供商原生参数」实现（不做前端变调，避免变速同时改变音高）。
  // 因此只有协议原生支持该参数的提供商才会真正生效，不支持者静默忽略（设置界面已列出各提供商支持情况）。
  ttsSpeed?: number; // 语速倍率 TTS_SPEED_MIN~TTS_SPEED_MAX（0.5~2.0），1=原速（默认）
  ttsPitch?: number; // 音调偏移 TTS_PITCH_MIN~TTS_PITCH_MAX（-12~12，近似半音），0=不变（默认）
  // ===== 多 API 配置（需求 7）：可添加多个 TTS / ASR 配置，与文本模型一样支持多个 =====
  // 上面那批扁平字段（ttsBaseUrl/ttsApiKey/ttsModel/ttsVoice/asrBaseUrl/...）是**兼容层**：
  // 若用户从未使用过多配置，读写都落到 ttsConfigs[activeTtsId] / asrConfigs[activeAsrId] 的第一项；
  // 一旦用户添加了第二个配置并切换，旧的扁平字段会被同步写入「当前启用配置」，不再被单独使用。
  ttsConfigs?: MediaApiConfig[]; // TTS 多个 API 配置（增删改查 + 启停）
  activeTtsId?: string; // 当前启用的 TTS 配置 id；空=用 ttsConfigs[0]
  asrConfigs?: MediaApiConfig[]; // ASR 多个 API 配置
  activeAsrId?: string; // 当前启用的 ASR 配置 id；空=用 asrConfigs[0]
}

// 多 API 配置（TTS / ASR / 生图 / 生视频共用形状，需求 7）。
// 迁移约定：老版本只有扁平的 ttsBaseUrl/ttsApiKey/... 单一配置，
// 由 electron/db.ts 的 migrateMediaApiConfigs() 在读 settings 时**一次性**转成 ttsConfigs[0]/asrConfigs[0]，
// 之后新旧字段双向同步（改数组会回写扁平字段，改扁平字段会补回数组第一项），保证老用户不丢配置、不重复配置。
export interface MediaApiConfig {
  id: string; // 稳定 id（"tts_<随机>"），用于 activeXxxId 指向与人物音色绑定
  name: string; // 配置名（用户可自取，如「主号 / 备用 / GPT-语音」）
  provider: string; // 提供商 id，对应 TTS_PROVIDERS[].id；生图/生视频填 'custom'
  baseUrl: string; // Base URL
  apiKey: string; // API Key
  model: string; // 模型名（TTS/ASR/生图/生视频各用其模型名）
  enabled?: boolean; // 停用的配置不出现在可选列表里（默认视为启用）；停用不影响人物已绑定的音色（仍可用）
  // —— 以下仅 TTS / 生图 / 生视频按需使用，ASR 忽略 ——
  voice?: string; // 默认音色（可被角色级 ttsVoices[roleId].voice 覆盖）
  size?: string; // 生图/生视频尺寸
  duration?: number; // 生视频时长（秒）
}

// ===== 音色列表拉取结果（需求 8：人物音色绑定） =====
// audio:listVoices 传 opts 时返回本结构（带失败原因分类），不传 opts 时仍返回 string[]（向后兼容）。
// reason 分类让 UI 能区分两种完全不同的处置：
//   - 'no-endpoint'：该提供商根本没有公开音色列表端点 → 引导用户手填音色 ID（不是错误）
//   - 'auth' / 'network' / 'empty'：真实的请求问题 → 提示检查密钥 / 重试
export interface VoiceListResult {
  voices: string[]; // 拉到的音色 id / 名称列表（失败时为空数组）
  ok: boolean; // 是否成功拉到（voices 非空）
  reason: 'ok' | 'no-config' | 'no-endpoint' | 'auth' | 'network' | 'empty'; // 失败/成功原因分类
  message?: string; // 面向用户的中文说明（仅失败时给出）
  providerId?: string; // 识别到的提供商 id（对应 TTS_PROVIDERS[].id），供 UI 显示「该提供商不支持拉取」
}

// audio:listVoices 的可选参数（按人物绑定的配置拉音色，而非全局当前启用配置）
export interface ListVoicesOptions {
  configId?: string; // 用 ttsConfigs 里该 id 的 baseUrl/apiKey 拉取
  baseUrl?: string; // 显式 Base URL（优先级最高，用于尚未落盘的草稿）
  apiKey?: string; // 显式 API Key（优先级最高）
}

// 按角色的 TTS 独立配置：未填写的字段回退全局 voice 设置（旧版纯音色名字符串自动兼容）
export interface RoleTtsConfig {
  voice?: string; // 音色名（音色 id / 名称，人物绑定的音色）
  baseUrl?: string; // 独立 TTS API baseUrl（空=用全局 ttsBaseUrl）
  apiKey?: string; // 独立 TTS API Key（空=用全局 ttsApiKey）
  model?: string; // 独立 TTS 模型名（空=用全局 ttsModel）
  speed?: number; // 该角色独立语速倍率（空=用全局 ttsSpeed）
  pitch?: number; // 该角色独立音调偏移（空=用全局 ttsPitch）
  configId?: string; // 绑定的 TTS 配置 id（需求 8：人物音色绑定到具体某个多配置）；空=用当前启用配置
}

// ===== 语速 / 音调的可调范围（硬编码上限，改动需同步告知用户）=====
export const TTS_SPEED_MIN = 0.5;
export const TTS_SPEED_MAX = 2;
export const TTS_SPEED_DEFAULT = 1;
export const TTS_PITCH_MIN = -12;
export const TTS_PITCH_MAX = 12;
export const TTS_PITCH_DEFAULT = 0;

// 把任意来源的语速/音调归一化到合法区间（非法值回退默认）
export function clampTtsSpeed(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return TTS_SPEED_DEFAULT;
  return Math.min(TTS_SPEED_MAX, Math.max(TTS_SPEED_MIN, n));
}
export function clampTtsPitch(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return TTS_PITCH_DEFAULT;
  return Math.min(TTS_PITCH_MAX, Math.max(TTS_PITCH_MIN, n));
}

// ===== TTS 提供商（协议）清单 =====
// 用途：① 设置界面「已适配的 TTS 提供商」列表展示；② 标明各协议是否原生支持语速/音调、是否有音色列表端点、是否有国内站/国际站。
// 维护约定（用户明令）：以后每适配一个新的 TTS 提供商，必须在此追加一条，并在 i18n 中补齐 nameKey / noteKey 的中英文案。
// match 为 Base URL 识别特征（仅展示用，真实识别逻辑见 electron/ai.ts textToSpeech）。
export interface TtsProviderInfo {
  id: string;
  name: string; // 提供商名称（品牌名，一般不翻译；中文名称用 nameKey 覆盖）
  nameKey?: string; // i18n key（有中文名称的提供商使用）
  match: string; // Base URL 特征（展示用）
  site: 'cn' | 'intl' | 'both' | 'global'; // cn=仅国内站；intl=仅国际站；both=国内站+国际站都适配；global=全球单站
  speed: boolean; // 是否原生支持语速
  pitch: boolean; // 是否原生支持音调
  voiceList: boolean; // 是否提供音色列表端点（false=音色需手填）
  noteKey: string; // i18n key：补充说明（凭据约定 / 站点域名等）
}

export const TTS_PROVIDERS: TtsProviderInfo[] = [
  { id: 'openai-native', name: 'OpenAI', match: 'api.openai.com', site: 'global', speed: true, pitch: false, voiceList: false, noteKey: 'settings.ttsProvOpenAINative' },
  { id: 'openai-compatible', name: 'OpenAI Compatible', nameKey: 'settings.ttsProvOpenAICompatName', match: '/audio/speech', site: 'global', speed: true, pitch: false, voiceList: true, noteKey: 'settings.ttsProvOpenAICompat' },
  { id: 'minimax', name: 'MiniMax', match: '/t2a_v2', site: 'both', speed: true, pitch: true, voiceList: false, noteKey: 'settings.ttsProvMiniMax' },
  { id: 'bytedance', name: 'ByteDance Doubao', nameKey: 'settings.ttsProvByteDanceName', match: 'openspeech.bytedance.com', site: 'cn', speed: true, pitch: true, voiceList: false, noteKey: 'settings.ttsProvByteDance' },
  { id: 'bytedance-v3', name: 'ByteDance Doubao 2.0 / BytePlus', nameKey: 'settings.ttsProvByteDanceV3Name', match: '/api/v3/tts/unidirectional', site: 'both', speed: true, pitch: true, voiceList: false, noteKey: 'settings.ttsProvByteDanceV3' },
  { id: 'azure', name: 'Azure Speech', nameKey: 'settings.ttsProvAzureName', match: 'tts.speech.microsoft.com / *.tts.speech.azure.cn', site: 'both', speed: true, pitch: true, voiceList: true, noteKey: 'settings.ttsProvAzure' },
  { id: 'tencent', name: 'Tencent Cloud TTS', nameKey: 'settings.ttsProvTencentName', match: 'tts.tencentcloudapi.com / tts.intl.tencentcloudapi.com', site: 'both', speed: true, pitch: false, voiceList: false, noteKey: 'settings.ttsProvTencent' },
  { id: 'baidu', name: 'Baidu Smart Cloud TTS', nameKey: 'settings.ttsProvBaiduName', match: 'tsn.baidu.com', site: 'cn', speed: true, pitch: true, voiceList: false, noteKey: 'settings.ttsProvBaidu' },
  { id: 'aliyun', name: 'Alibaba Bailian DashScope', nameKey: 'settings.ttsProvAliyunName', match: 'dashscope(-intl|-us).aliyuncs.com', site: 'both', speed: true, pitch: false, voiceList: false, noteKey: 'settings.ttsProvAliyun' },
  { id: 'elevenlabs', name: 'ElevenLabs', match: 'api.elevenlabs.io', site: 'global', speed: true, pitch: false, voiceList: true, noteKey: 'settings.ttsProvElevenLabs' },
  { id: 'fishaudio', name: 'Fish Audio', match: 'api.fish.audio', site: 'global', speed: true, pitch: false, voiceList: true, noteKey: 'settings.ttsProvFishAudio' },
  { id: 'cartesia', name: 'Cartesia Sonic', match: 'api.cartesia.ai', site: 'global', speed: true, pitch: false, voiceList: true, noteKey: 'settings.ttsProvCartesia' },
  { id: 'gemini', name: 'Google Gemini', match: 'generativelanguage.googleapis.com', site: 'global', speed: false, pitch: false, voiceList: false, noteKey: 'settings.ttsProvGemini' },
  { id: 'polly', name: 'AWS Polly', match: 'polly.*.amazonaws.com(.cn)', site: 'both', speed: false, pitch: false, voiceList: true, noteKey: 'settings.ttsProvPolly' },
];

// ===== 伪流式输出（v2.3.34 起；v2.3.36 重构为「5 字动画队列 + 单一动画速度」）=====
// 前端「看上去像流式」：正文等模型全部输出完毕后再逐字（按顺序、一个接一个）渐显；思维链不受影响。
// 队列模型（v2.3.36）：任意时刻动画队列中共有 PSEUDO_QUEUE(=5) 个字处于渐显动画中，
//   相邻两字的触发间隔 = 动画时长 / (PSEUDO_QUEUE - 1)，即第 5 个字开始渐显的瞬间第 1 个字的动画恰好走完，
//   首尾无缝衔接，视觉上保持 5 字连续渐入的流水观感。
// 唯一可调参数「动画速度」（pseudoStreamSpeed）= 单个字渐显动画的播放时长（CSS fade-in），触发间隔由它自动推导。
export const PSEUDO_QUEUE = 5; // 动画队列字数：任意时刻同时处于渐显动画中的字数
export const PSEUDO_SPEED_MIN = 0.05; // 动画速度下限（秒/字，即单字渐显时长）
export const PSEUDO_SPEED_MAX = 1; // 动画速度上限（秒/字）
export const PSEUDO_SPEED_DEFAULT = 0.8; // 默认 0.8 秒/字（触发间隔自动 = 0.8/4 = 0.2 秒，与 v2.3.35 旧默认观感一致）
export function clampPseudoSpeed(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return PSEUDO_SPEED_DEFAULT;
  return Math.min(PSEUDO_SPEED_MAX, Math.max(PSEUDO_SPEED_MIN, n));
}

// ===== 全局界面动画速度（v2.3.97）=====
// 与上面的 pseudoStreamSpeed（伪流式逐字渐显，秒/字）**完全独立**：那个是内容状态反馈、
// 有自己单独设置；本模块管的是「界面动效」——弹窗缩放、面板展开、Toast 滑入、悬停过渡等。
//
// 统一语义为**倍率**（倍率 = 实际时长 ÷ 原始时长）：
//   1.5 = 慢 1.5 倍（时长 ×1.5）；0.5 = 快一倍（时长 ÷2）；1 = 原始速度（默认）。
// 之所以选倍率而非秒数作为内部真源：CSS 侧统一写 `calc(<原值> * var(--anim-speed))`，
// 倍率是唯一能同时喂给 CSS 与 JS 的形式（JS 只需 `base / speed`），秒数则要先反推基准。
export const ANIM_SPEED_MIN = 0.5; // 最快档倍率（对应「很快」）
export const ANIM_SPEED_MAX = 1.5; // 最慢档倍率（对应「很慢」）
export const ANIM_SPEED_DEFAULT = 1; // 默认「正常」= 原始速度，不改变任何现有观感

/** 设置页的五个预设档（渲染顺序即此数组顺序；倍率从大到小 = 从慢到快） */
export const ANIM_SPEED_PRESETS: number[] = [1.5, 1.25, 1, 0.75, 0.5];

/**
 * 自定义档的基准时长（秒）——「以这个秒数为单个弹窗的标准时长，其余动画按比例缩放」。
 * 取 0.16s 是因为它是本项目弹窗入场动画的事实标准时长（`popupLinearIn 0.16s`，
 * index.css 中出现 20+ 次，占全部动画条目约 1/4），用它做基准换算最符合直觉。
 */
export const ANIM_SPEED_REF_SECONDS = 0.16;
/** 自定义秒数的取值范围（防止用户输入 0 / 负数 / 荒诞的超大值把动画压成瞬变或长到卡死） */
export const ANIM_SPEED_SECONDS_MIN = 0.02;
export const ANIM_SPEED_SECONDS_MAX = 2;
export const ANIM_SPEED_SECONDS_DEFAULT = ANIM_SPEED_REF_SECONDS; // 0.16s → 倍率 1 → 与「正常」档等价

/**
 * 倍率钳位 —— **animSpeed 字段的唯一校验入口**。
 * 倍率本身允许超出 [ANIM_SPEED_MIN, ANIM_SPEED_MAX]：自定义档换算出的倍率可能落在区间外
 * （例如基准 2s → 倍率 0.08），此时按「秒数范围」而非「倍率范围」兜底，
 * 故这里只做**下界保护**（倍率必须 > 0 且有上限），不强行夹回预设区间。
 * 上界取 ANIM_SPEED_MAX*4 是为了挡住脏数据导致的「动画长到看起来像卡死」。
 */
export const ANIM_SPEED_HARD_MAX = ANIM_SPEED_MAX * 4; // 倍率硬上限（防脏数据）

/** 倍率 → 自定义基准秒数（设置页回显用） */
export function animSpeedToSeconds(speed: number): number {
  return ANIM_SPEED_REF_SECONDS / speed;
}

/** 自定义基准秒数的钳位 —— 设置页输入框与 `animSpeedFromSeconds` 共用同一套边界 */
export function clampAnimSpeedSeconds(v: unknown): number {
  const n = Number(v);
  const safe = Number.isFinite(n) && n > 0 ? n : ANIM_SPEED_SECONDS_DEFAULT;
  return Math.min(ANIM_SPEED_SECONDS_MAX, Math.max(ANIM_SPEED_SECONDS_MIN, safe));
}

/**
 * 自定义基准秒数 → 倍率。这是**自定义档的换算公式**，也是唯一入口。
 * 语义：以 `sec` 秒为「弹窗标准时长」时，其余所有动画按 `0.16 / sec` 缩放。
 */
export function animSpeedFromSeconds(sec: unknown): number {
  return clampAnimSpeed(ANIM_SPEED_REF_SECONDS / clampAnimSpeedSeconds(sec));
}

/** 倍率是否等于某个预设档（容差 1e-6，规避浮点误差导致「自定义」被误判成「1×」） */
export function isAnimSpeedPreset(speed: number): boolean {
  return ANIM_SPEED_PRESETS.some((p) => Math.abs(p - speed) < 1e-6);
}

/** 钳位一个倍率到合法区间；非法值（含 NaN / ≤0 / 脏数据）一律回落到默认 1 */
export function clampAnimSpeed(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return ANIM_SPEED_DEFAULT;
  return Math.min(ANIM_SPEED_HARD_MAX, Math.max(0.01, n));
}

// 生图（专用图像生成 API）：拥有独立的 baseUrl/apiKey，与「模型配置中心」完全解耦，调用 OpenAI 兼容 /images/generations
// 需求 7：支持**多个生图 API 配置**（与文本模型一样可添加多条），activeId 指向当前启用项；
// 下面的扁平字段是兼容层，由 db 层 migrateMediaApiConfigs() 与 imageConfigs[activeId] 双向同步。
export interface ImageGenSettings {
  enabled: boolean; // 生图功能总开关（与单条配置的 enabled 无关）
  baseUrl: string; // 生图 API baseUrl（手填到版本号，如 https://api.openai.com/v1），系统自动补全 /images/generations
  apiKey: string; // 生图 API 密钥
  model: string; // 生图模型名，如 gpt-image-1 / dall-e-3
  size: string; // 尺寸，如 1024x1024
  imageConfigs?: MediaApiConfig[]; // 多个生图 API 配置
  activeImageId?: string; // 当前启用的生图配置 id；空=用 imageConfigs[0]
}

// 生视频（专用视频生成 API）：使用方式与生图完全一致，调用 OpenAI 兼容 /videos/generations（依供应商支持）
// 需求 7：同样支持多个配置，activeId 指向当前启用项；扁平字段为兼容层。
export interface VideoGenSettings {
  enabled: boolean; // 生视频功能总开关
  baseUrl: string; // 视频生成 API baseUrl（手填到版本号，如 https://api.openai.com/v1），系统自动补全 /videos/generations
  apiKey: string; // 视频生成 API 密钥
  model: string; // 视频生成模型名，如 wan-2.1 / veo-2 / hunyuan-video
  duration: string; // 时长（秒），如 5
  size: string; // 尺寸，如 1280x720
  videoConfigs?: MediaApiConfig[]; // 多个生视频 API 配置
  activeVideoId?: string; // 当前启用的生视频配置 id；空=用 videoConfigs[0]
}

/**
 * v3.0.27 本次生成的视频参数（末尾追加可选参数，旧调用方无需传）。
 * name 仅用于本地文件名安全化，绝不改变聊天消息标题。
 */
export interface VideoGenerateOptions {
  name?: string;
  size?: string; // "WxH"；宽高各 64–4096 正整数，合法时原样透传
  duration?: number; // 仅 5 | 10 | 15
}

// 深度思考等级：off=关闭；low/medium/high=不同强度（仅对支持深度思考的模型生效）
export type DeepThinkLevel = 'off' | 'low' | 'medium' | 'high';

// ===== 插件（声明式 / 受控 HTTP；可含沙箱化 JS，默认关）=====
// 工具型插件：声明一个受主进程白名单管控的 HTTP 调用，不执行任意 JS（除非 pluginAllowJs 开启）
export interface PluginToolInputSchema {
  properties?: Record<string, { type?: string; description?: string; default?: unknown }>;
  required?: string[];
}
export interface PluginTool {
  name: string; // 工具名（英文标识）
  description: string; // 用途说明（给人/给模型看）
  method: 'GET' | 'POST';
  /** 目标 URL（受控 HTTP 工具必填，须命中域名白名单；内置本地工具可省略） */
  url?: string;
  /** v3.0.30：内置插件的受控本地处理器标识（白名单枚举，绝不执行任意 JS） */
  handler?: string;
  headers?: Record<string, string>;
  bodyTemplate?: string; // POST 请求体模板，可用 {{arg}} 占位
  paramName?: string; // GET 查询参数名（如 q）
  /** v3.0.30：可选 JSON Schema 入参声明（缺省由运行时推导单 query 参数） */
  inputSchema?: PluginToolInputSchema;
  /** v3.0.30：单次调用超时（ms，1000~60000） */
  timeoutMs?: number;
}
export interface Plugin {
  id: string;
  name: string;
  description: string;
  version?: string;
  author?: string;
  source: 'worldbook' | 'role' | 'rule' | 'tool' | 'mixed'; // 导入后归类
  // 内容挂载（声明式）
  worldBookId?: string; // 若导入为世界书，记录其 id
  roleId?: string; // 若导入为角色，记录其 id
  ruleId?: string; // 若导入为规则，记录其 id
  // 工具挂载（受控 HTTP）
  tools?: PluginTool[];
  // 提示词片段（注入系统提示词）
  promptSegments?: string[];
  // 本地 JS 扩展入口（仅当全局 pluginAllowJs 时由沙箱加载）
  jsEntry?: string; // 相对插件目录的 js 文件名
  /** v3.0.30：能力声明（http / js / knowledge / workflow），供 UI 与权限诊断展示 */
  capabilities?: { http?: boolean; js?: boolean; knowledge?: boolean; workflow?: boolean };
  /** v3.0.30：插件级配置（内置插件持久化于独立配置） */
  config?: Record<string, unknown>;
  enabled: boolean; // 是否启用
  created_at: string;
}

// ===== 技能 Skill（v2.3.92 新增；SKILL.md 形态的「说明书」层）=====
// 与插件的关键区别：技能**只做纯提示词注入，绝不执行任何脚本**。
// frontmatter 中若声明 scripts/exec/command 等可执行字段，解析时忽略并在 UI 显式标注。
export type SkillScope = 'global' | 'role' | 'chat';

/** 技能资源文件（v3.0.30）：按 SKILL.md 引用按需加载的纯文本，不执行 */
export interface SkillResource {
  name: string; // 相对路径：resources/... 或 references/...
  content: string; // 纯文本内容
  size?: number; // 字符数
  kind?: 'text' | 'markdown' | 'json';
  addedAt?: string;
}

export interface Skill {
  id: string;
  name: string; // 必填：技能名（进提示词 <skill name="...">）
  description: string; // 必填：AI 判断「何时用这个技能」的唯一依据，需写清触发场景
  scope: SkillScope; // 作用域：global=全部对话 / role=绑定角色 / chat=绑定单场对话
  roleId?: string; // scope=role 时必填：绑定的角色 id
  chatKey?: string; // scope=chat 时必填：绑定的对话，格式 `${chatType}:${chatId}`
  version?: string;
  body: string; // 正文：注入给 AI 的指令 / Markdown（纯提示词，不执行）
  sourceFile?: string; // 来源文件名（仅展示用，不保留绝对路径）
  enabled: boolean;
  truncated?: boolean; // 正文超上限被截断
  scriptBlocked?: boolean; // frontmatter 含脚本类字段 → 已忽略（本版本不执行）
  scriptFields?: string; // 被忽略的脚本字段名（逗号分隔），供 UI 展示
  builtin?: boolean; // v2.3.93：随念语安装即带的内置技能（非用户手动导入），UI 标「内置」徽标
  builtinVersion?: number; // v2.3.93：内置内容版本号，用于升级时判断是否刷新正文
  builtinUpdateAvailable?: boolean; // v2.3.93：内置有新版但用户改过正文 → 保留用户版本并提示可恢复
  /** v3.0.30：已导入的纯文本资源清单，仅按 SKILL.md 引用按需注入（不执行脚本） */
  resources?: SkillResource[];
  importedAt: string;
}

/** 技能导入结果（IPC 返回） */
export interface SkillImportResult {
  ok: boolean;
  skill?: Skill;
  /** i18n 键后缀，如 errNoName → 渲染层拼 skill.{key} */
  error?: string;
  /** 提示类型：script=含脚本字段已忽略 / truncated=正文超限被截断 */
  warnings?: string[];
}

/** v3.0.30 技能调用状态（发现 → 选择 → 执行/注入 → 结果/错误；固定为纯指令注入） */
export interface SkillInvocationView {
  id: string;
  skillId: string;
  skillName: string;
  scope: SkillScope;
  state: 'discovered' | 'selected' | 'executing' | 'result' | 'error';
  mode: 'prompt-injection';
  startedAt: string;
  updatedAt: string;
  loadedResources: string[];
  diagnostics: string[];
  result?: string;
  error?: string;
  errorCategory?: string;
}

export interface SkillResourceResult {
  ok: boolean;
  error?: string;
  resource?: SkillResource;
}

/** v3.0.30 插件工具调用诊断记录 */
export interface PluginToolInvocationView {
  id: string;
  fullName: string;
  pluginId: string;
  toolName: string;
  ok: boolean;
  durationMs: number;
  at: string;
  error?: { code: string; category: string; message: string; retryable: boolean; status?: number };
  outputPreview?: string;
}

/** v3.0.30 狗头军师插件状态视图（主进程 → 渲染层） */
export interface GoutouKnowledgeDocView {
  id: string;
  fileName: string;
  category: string;
  tags: string[];
  chunks: number;
  size: number;
  createdAt: string;
}
export interface GoutouToolView {
  name: string;
  description: string;
  enabled: boolean;
}
export interface GoutouWorkflowView {
  id: string;
  scope: string;
  query: string;
  mode: 'auto' | 'manual';
  state: string;
  intent?: string;
  steps: { id: string; label: string; state: string; output?: string; diagnostic?: string; error?: string; durationMs?: number }[];
  knowledgeSearched: boolean;
  knowledgeHits: string[];
  toolsCalled: string[];
  integratedResult?: string;
  explanation?: string;
  error?: string;
  summary: string;
}
export interface GoutouStatusView {
  plugin?: Plugin;
  config: GoutouPluginConfig;
  scope: string;
  tools: GoutouToolView[];
  knowledge: { docCount: number; chunkCount: number; categories: Record<string, number>; indexKeys: number };
  docs: GoutouKnowledgeDocView[];
  profiles: {
    id: string;
    scope: string;
    subject: string;
    fields: Record<string, string>;
    notes: { at: string; text: string }[];
    consent: boolean;
    updatedAt: string;
  }[];
  workflow: GoutouWorkflowView[];
  toolInvocations: PluginToolInvocationView[];
  skillInvocations: SkillInvocationView[];
}

export interface PluginManifestParseResult {
  ok: boolean;
  manifest?: {
    manifestVersion: number;
    name: string;
    description: string;
    version?: string;
    author?: string;
    tools: PluginTool[];
    promptSegments: string[];
    capabilities?: { http?: boolean; js?: boolean; knowledge?: boolean; workflow?: boolean };
  };
  warnings?: string[];
  error?: { code: string; category: string; message: string; retryable: boolean };
}

/**
 * 桌面角色（V3 新增）。
 *
 * 说明：本模块是念语自有的「桌面陪伴角色」运行时，仅借用桌面陪伴类产品的**通用交互范式**
 * （透明置顶窗口、命中/穿透切换、拖拽弹簧、随机待机动作、气泡反馈），
 * 不包含任何第三方软件的品牌资产、角色形象、专有文案或动画复刻。
 * 默认角色为**原创几何占位角色**；用户可自行导入其拥有权利的角色素材。
 */
export type DesktopCharacterKind = 'placeholder' | 'image' | 'sprite' | 'live2d' | 'vrm' | 'glb';

export interface DesktopCharacter {
  id: string;
  name: string;
  kind: DesktopCharacterKind;
  /** 角色资源文件（相对 <数据目录>/characters/<id>/ 的文件名；placeholder 为空） */
  files: string[];
  /** 入口文件（相对 <数据目录>/characters/<id>/ 的路径）：Live2D 的 model3.json、3D 的模型文件、图片的 png */
  entry?: string;
  /**
   * GLB 待机动画裁剪名（可选）：精确命中 gltf.animations 中某个 clip.name 时优先播放它；
   * 未设置或命中失败则沿用内置的 idle/loop 正则 + 最长裁剪兜底。
   */
  idleClip?: string;
  /** 预览图（相对路径 / dataURL；空则用原创占位绘制） */
  preview?: string;
  /** 绑定的对话；null/undefined = 未绑定（左键不跳转，右键菜单仍可用） */
  boundChat?: { type: 'single' | 'group'; id: string; name: string } | null;
  /** 是否在桌面显示 */
  enabled: boolean;
  /**
   * v3.0.11 起语义为「基准脚点空间」：存储值 = 角色脚点屏幕坐标 −(170,410)，
   * 不再随 scale 变化（窗口原点由主进程按 scale 从脚点反解）。缺省时回退到 runtime.x/y 或右下角默认位。
   * 旧版窗口恒 340×420，故全部存量数据天然满足 foot=(x+170,y+410)，零数据迁移。
   */
  x?: number;
  /** 同 x：基准脚点空间纵坐标（脚点 y −410），详见 x 字段说明。 */
  y?: number;
  /** 显示缩放（0.6~5.0；v3.0.10 由 2.0 放宽到 5.0，桌面滚轮与舞台滑块共用此区间） */
  scale: number;
  /** 是否启用自主行为（随机动作 / 主动气泡） */
  behavior: boolean;
  /** 是否显示气泡 */
  bubble: boolean;
  /**
   * 主动说话频率（条/分钟，0~60；缺省 2；0 = 完全不主动说话）。
   * v3.0.4：允许小数——「每天 1 条」= 1/1440 ≈ 0.000694 条/分；单位（分钟/小时/天）
   * 只是 UI 换算视图，存储真源恒为条/分钟。
   * 持久化于 settings.desktopCharacters[]，写入遵守「整数组覆盖」语义。
   * 缺省值由 src/utils/lineSchedule.ts 的 deriveLineSchedule 统一兜底。
   */
  speakRate?: number;
  /**
   * 主动说话频率的**展示单位偏好**（v3.0.4 P1 修复：单位必须随角色持久化）。
   * - 缺省（undefined）= 'min'，存量数据行为与升级前完全一致；
   * - 真源恒为 `speakRate`（条/分钟）。本字段**只影响 UI 展示与输入框单位**，
   *   **不参与任何频率派生**（deriveLineSchedule / 主进程护栏都完全不看它）；
   * - 为什么必须持久化：单位若只存组件内 state，关闭面板再打开就重置回「分钟」，
   *   于是「5 条/天」（真源 0.003472 条/分）在分钟档被四舍五入成 0 ⇒
   *   界面显示「0 条/分钟」而角色实际仍在按 5 条/天说话（用户可见的 P1 假象）。
   * - 持久化于 settings.desktopCharacters[]，写入遵守「整数组覆盖」语义（HC-8）。
   */
  speakRateUnit?: SpeakRateUnit;
  /**
   * VRM 程序化待机动作幅度倍率（v3.0.8；0~1，缺省 1 = 与 v3.0.7 观感一致）。
   * 0 = 停在自然站姿；不缩放眼球 lookAt / 眨眼 / 口型 / 表情。
   * 每角色独立持久化，走 patchCharacter 整数组覆盖（HC-8）。
   */
  motionAmplitude?: number;
  /**
   * v3.0.36：序列帧（`kind === 'sprite'`）——按播放顺序排列的帧（相对 characters/<id>/）。
   * 仅 3~300 帧；缺省或 ≤1 帧时仍按静态立绘渲染（旧数据无此字段，零迁移）。
   */
  frames?: string[];
  /** v3.0.36：序列帧帧率（1~24，缺省 12） */
  frameFps?: number;
  /**
   * v3.0.36：3D / Live2D 状态映射——状态名（idle / talk / happy / dragged…）→
   * clip / motion / expression 名（可为候选数组）。显式优先于内置语义名正则；
   * 无匹配的状态保持 idle，不报错。
   */
  states?: Record<string, string | string[]>;
  /** v3.0.36：模型自带动画开关。auto（缺省，跟随动画分组门禁）/ on / off（禁用模型自带动作，仅程序化） */
  modelMotion?: 'auto' | 'on' | 'off';
  /**
   * v3.0.36：第三方角色脚本（相对 characters/<id>/ 的路径，通常是根级 `pet.js`）。
   * 仅登记文件位置，**不代表会被执行**——执行还需用户对**该角色**显式授权 `scriptConsent === true`。
   */
  script?: string;
  /**
   * v3.0.36：用户是否已授权运行该角色的第三方脚本（缺省 undefined/false = 不运行）。
   * 每角色独立，无全局开关；随角色设置整数组覆盖持久化。
   */
  scriptConsent?: boolean;
  /** 导入时的格式提示（非原生可渲染格式的说明文案键后缀） */
  note?: string;
}

/** 桌面角色导入结果（主进程解包后回传给渲染层） */
export interface CharacterImportResult {
  ok: boolean;
  /** 成功时为新角色 id；失败为空 */
  id?: string;
  /** 角色名（默认取包名） */
  name: string;
  kind?: DesktopCharacterKind;
  /** 入口文件（相对 characters/<id>/） */
  entry?: string;
  /** v3.0.36：序列帧帧列表（kind==='sprite' 且识别到 ≥3 帧时带出） */
  frames?: string[];
  /** v3.0.36：序列帧帧率（1~24，缺省 12） */
  frameFps?: number;
  /** v3.0.36：识别到的角色脚本（包根级 pet.js 时为 'pet.js'；仅登记，授权由用户另行确认） */
  script?: string;
  /** 失败原因键：too_large / no_model / unsupported_format:<ext> / unsafe entry / 其他底层错误信息 */
  error?: string;
}

export interface CharacterRuntimeSettings {
  /** 桌面角色总开关 */
  enabled: boolean;
  /** 角色窗左上角屏幕坐标（DIP） */
  x: number;
  y: number;
  /** 角色是否置顶（level 'pop-up-menu'；Windows 上靠悬浮球 moveTop() 保证球在桌宠之上） */
  alwaysOnTop: boolean;
  /** 穿透锁定：锁定后角色不再自动切回可交互（仅右键菜单可解除） */
  passThroughLocked: boolean;
  /** 当前展示的角色 id（空 = 首个启用角色） */
  activeId: string;
}

// ===== v3.0.24 日记 AI 留言排程（全部字段可选，旧存档零迁移）=====
export type DiaryCommentMode = 'normal' | 'nhpp';
export type NormalTrigger = 'window' | 'delay' | 'fixed';

export interface DiaryCommentConfig {
  enabled: boolean;                 // 默认 false；老用户无该字段 = 全人物未启用
  mode: DiaryCommentMode;
  normal: {
    trigger: NormalTrigger;
    window?: { start: string; end: string }; // 'HH:mm'，可跨午夜
    delayMinutes?: number;          // 1..1440，相对日记保存时刻
    fixedTime?: string;             // 'HH:mm'
  };
  nhppOverride?: { dailyLimit?: number; freshnessMin?: number }; // 缺省走全局 NHPP 参数
}

export interface DiaryCommentReply {
  id: string;
  author: 'user' | 'ai';
  text: string;
  roleId: string;                   // AI 回复的角色 id（user 回复为 ''）
  created_at: string;               // ISO 8601 UTC
  revoked?: boolean;                // v3.0.24：整串撤销时逐条软删（缺省 false）
  frozen?: boolean;                 // v3.0.25：取消回复资格后冻结的最后状态快照（不撤销、可回忆）
}

export interface DiaryCommentTask {
  id: string;                       // dct_<base36>_<seq>
  diaryId: string;
  roleId: string;
  selfRoleId: string;               // 排程时的身份快照（发送前再校验一次）
  kind: NormalTrigger | 'nhpp';
  status: 'pending' | 'due' | 'sent' | 'skipped' | 'superseded' | 'cancelled';
  dueAt: string;                    // ISO 8601 UTC（本地时段换算后存 UTC）
  configFingerprint: string;        // 稳定序列化 {mode,normal,nhppOverride}
  createdAt: string;
  updatedAt?: string;
  reason?: string;                  // dnd / daily_limit / locked / send_failed / config_changed …
}

// ===== v3.0.18 日记与加密 =====
export type DiaryTone = 'warm' | 'neutral' | 'snarky' | 'skip';
export type EncryptionStatusKind = 'encrypted' | 'migrating' | 'failed' | 'unknown';

export interface EncryptionStatus {
  status: EncryptionStatusKind;
  fileCount: number;        // 已加密文件数
  plainFiles: string[];     // 仍为明文的文件名（不含路径，不暴露密钥）
  error?: string;           // 仅失败时，主进程文案
}

export interface DiaryComment {
  id: string;
  roleId: string;                 // 归属的 AI 角色
  text: string;
  tone: DiaryTone;
  affinityAt: number;             // 生成时好感度快照
  moodAt: string;                 // 生成时心情快照
  revoked: boolean;               // 软删：撤销可见 / 正文变更
  created_at: string;
  // ===== v3.0.24 可回复留言串（可选，旧存档零迁移）=====
  replies?: DiaryCommentReply[];  // 用户回复 + AI 回复，按时间顺序
  scheduleKind?: 'normal' | 'nhpp' | 'manual';
  awaitingUserReply?: boolean;    // true=AI 已发话、等待用户新回复；false=生成中/待重试
  frozen?: boolean;               // v3.0.25：取消资格前的最后状态快照；不撤销、不生成新回复
}

export interface DiarySummary {
  id: string;
  diaryId: string;
  roleId: string;                 // 产物按角色归属
  selfRoleId: string;             // 身份册约束；'none' 为内部兼容哨兵，仅用于历史数据迁移/门控
  visibleRoleIdsSnapshot: string[];
  text: string;
  sourceUpdatedAt: string;        // 生成时 diary.updated_at；不一致即视为陈旧
  revoked: boolean;
  created_at: string;
  frozen?: boolean;               // v3.0.25：取消资格前冻结的摘要快照；正文变化也不改写
}

export interface DiaryEntry {
  id: string;
  selfRoleId: string;             // 'none' 为内部兼容哨兵，新建日记必须绑定有效身份 id
  date: string;                   // YYYY-MM-DD
  title?: string;
  content: string;
  allowAi: boolean;               // 默认 false；关闭时无论 visibleRoleIds 一律隔离
  visibleRoleIds: string[];       // 默认 []；首次开启 allowAi 不自动填
  aiComments: DiaryComment[];
  created_at: string;
  updated_at: string;
  /** v3.0.27：仅正文变更时推进；标题/日期/可见名单变更不再失效摘要。 */
  contentUpdatedAt?: string;
  /** v3.0.25：仅 diary:list 返回时挂载的只读排程视图，绝不落盘。 */
  scheduleTasks?: DiaryCommentTask[];
  /** v3.0.30：用户自定义标签，可选；旧数据缺省视作 []，不迁移、不回填。 */
  tags?: string[];
}

export interface DiaryStoreShape {
  version: 1;
  seq: number;
  diaries: DiaryEntry[];
  diary_summaries: DiarySummary[]; // 独立集合，绝不复用 MemoryEntry
  commentTasks?: DiaryCommentTask[]; // v3.0.24：普通排程任务（缺省 []）
}

export interface DiaryAiResult {
  ok: boolean;
  generatedRoleIds: string[];
  skippedRoleIds: string[];       // tone='skip' 或名单为空
  reason?: 'AI_DISABLED' | 'NO_VISIBLE_ROLE' | 'NO_MODEL' | 'ERROR';
}

// ===== v3.0.32 主动行为配置与模型路由类型（全部可选，旧配置零影响）=====
/** 单类主动行为的模型选择模式。 */
export type ActiveBehaviorModelMode = 'inherit' | 'systemDefault' | 'custom';
export interface ActiveBehaviorModelSel {
  mode: ActiveBehaviorModelMode;
  modelId?: string; // mode='custom' 时指向 settings.models[].id
}
export type ActiveBehaviorKindKey = 'sceneImage' | 'moment' | 'randomEvent';
/** 角色级单类行为覆盖；所有字段 undefined=继承全局。 */
export interface ActiveBehaviorOverride {
  enabled?: boolean;
  activity?: number;      // 0~1 主动程度
  frequency?: 'low' | 'normal' | 'high' | number; // 频率档位/倍率
  cooldownMin?: number;   // 冷却分钟
  dailyLimit?: number;    // 每日上限（0=无限）
  model?: ActiveBehaviorModelSel;
}
export interface ActiveBehaviorRoleConfig {
  sceneImage?: ActiveBehaviorOverride;
  moment?: ActiveBehaviorOverride;
  randomEvent?: ActiveBehaviorOverride;
  // v3.0.31 旧扁平字段保留（兼容旧数据；新 UI 用上面的分组结构）
  sceneImageEnabled?: boolean; sceneImageActivity?: number;
  momentEnabled?: boolean; momentActivity?: number;
  randomEventEnabled?: boolean; randomEventActivity?: number;
}
export type ActiveBehaviorModelsConfig = Record<ActiveBehaviorKindKey, ActiveBehaviorModelSel>;

/** v3.0.30 狗头军师完整插件配置（持久化于 settings，重启保留） */
export interface GoutouPluginConfig {
  enabled?: boolean; // 插件总开关（与 plugin.enabled 同步）
  knowledgeEnabled?: boolean; // 专属知识库按需检索开关（默认 true）
  /** 用户明确同意长期记忆（唯一真源）；未同意时 profile_upsert 一律拒绝写入 */
  memoryConsent?: boolean;
  tools?: Record<string, boolean>; // 工具名 → 是否允许 AI 调用
  workflowMode?: 'auto' | 'manual'; // 多步骤工作流：自动识别 / 仅手动触发
  topK?: number; // 知识检索默认 top-k（1~8，默认 3）
  modelId?: string; // 指定模型 id；空 = 跟随系统默认模型路由
  /** 知识库隔离作用域：global / role:<roleId> / chat:<chatKey>（默认 global） */
  scope?: string;
}

// ===== 音效主题（v3.0.44：仅「轻吟」+ 用户自定义主题）=====
/** 5 类全局音效（popup 于 v3.0.40 删除） */
export type SoundType = 'error' | 'click' | 'notification' | 'miniPopup' | 'messageSend';
/** 唯一内置音效主题：「轻吟」（Lingyin） */
export type BuiltinSoundTheme = 'user';
/** 自定义音效主题 id（ct- 前缀，与 setCustomSound 的文件名 sanitize 隔离） */
export type CustomSoundId = `ct-${string}`;
export type SoundThemeId = BuiltinSoundTheme | CustomSoundId;
/** 自定义音效主题配置：base='user' 继承轻吟，base=null 为空主题（未设置的类别静音） */
export interface SoundThemeConfig {
  id: CustomSoundId;
  name: string;
  base: 'user' | null;
  files: Partial<Record<SoundType, string>>;
  createdAt?: number;
}

export interface AppSettings {
  apiKeys: ApiKeys;
  defaultModel: string;
  visionModelId?: string; // 识图模型（v2.3.51）：聊天中带图消息路由到该模型识别与回复；空 = 未设置，图片按各模型能力处理
  models: ModelConfig[]; // 模型配置中心
  modelGroups: ModelGroup[]; // 模型分组（全局实体，ModelConfig.groupIds 引用其中的 id）
  theme: ThemeName;
  lang: 'zh' | 'en' | 'fr' | 'de' | 'ja' | 'ko' | 'es' | 'pt' | 'ru' | 'zh-Hant';
  windowBounds: { x: number; y: number; width: number; height: number; isMaximized?: boolean };
  lastBackupTime: string | null;
  fontSize: number; // 全局 UI 字体大小(px)
  fontFamily: string; // 字体样式 key：见 FONT_FAMILIES
  enableStreaming: boolean; // 全局流式输出开关（设置页）；模型可用 streamEnabled 单独覆盖
  streamParallel: number; // 群聊流式并行数量：1=顺序，3=适中，999=全部并行
  // ===== 伪流式输出（v2.3.34）=====
  // 开启后：正文在气泡内不再实时逐字显示（后端仍真实流式接收，思维链照常实时输出），
  // 等一条回复全部生成完毕，再以「每字固定间隔」的渐显动画匀速放出，营造流式观感。
  pseudoStreamEnabled?: boolean; // 伪流式输出总开关（默认关）
  pseudoStreamSpeed?: number; // 动画速度（秒/字，即单字渐显时长）：0.05~1，默认 0.8；相邻字触发间隔 = 此值/(PSEUDO_QUEUE-1)，自动推导
  // 全局模型参数（默认值）：模型编辑器内未单独设置的参数（温度/topP/topK）回退到这里。
  // 模型一旦在编辑器内单独设置，即用独立值、不随全局调节；「恢复到全局设置」按钮清空独立值。
  globalModelParams: {
    temperature?: number; // 全局默认温度（0~2）
    topP?: number; // 全局默认 top-p（0~1）；不设置=请求不带 top_p（用服务端模型默认）
    topK?: number; // 全局默认 top-k（0~50）；0=不带 top_k
  };
  // ===== 主动消息引擎（v2.3.17 新增；与经典 idle 定时消息隔离，二选一）=====
  proactiveEngine?: 'legacy' | 'nhpp'; // legacy=经典定时（默认，原机制不动）；nhpp=NHPP+贝叶斯智能调度
  proactiveDnd?: { enabled?: boolean; start?: string; end?: string }; // 勿扰窗口（'HH:mm'，支持跨午夜）
  proactiveDailyLimit?: number; // NHPP：每聊天每日主动消息硬上限（默认 5）
  proactiveFreshnessMin?: number; // NHPP：距上一条消息不足 N 分钟不触发（默认 10）
  proactiveAdaptiveEnabled?: boolean; // v2.3.92 NHPP：频率自适应开关（默认 true）。开启时发送强度按「用户回复间隔 EMA」动态缩放（回得快→提频/回得慢→降频，钳制 0.5~1.5）；关闭则回到固定频率（仅保留时段/贝叶斯/疲劳三维）
  // ===== MCP 服务器（v2.3.17 新增）=====
  mcpServers?: Record<string, { command: string; args?: string[]; env?: Record<string, string>; enabled?: boolean }>;
  chatBackgrounds: Record<string, string>; // key: "single:roleId" or "group:groupId"
  chatSoundPaths: Record<string, string>; // 每个聊天的自定义通知铃声路径，key 同上。空 = 使用全局通知音
  backupDir: string; // 自定义备份目录（空 = 每次手动选择）
  diaryAutoSummarize?: boolean; // v3.0.25：AI 自动总结日记（默认开；缺省/老用户视为开，仅显式 false 关闭）
  // v3.0.24：按角色（全局跨身份）配置自动留言排程；无字段 = 全部角色保持 v3.0.23 立即生成行为
  diaryCommentSchedules?: Record<string, DiaryCommentConfig>;
  uiRadius: number; // 整体 UI 圆角(px)
  bubbleRadius: number; // 聊天气泡圆角(px)
  bubbleOpacity: number; // 聊天气泡透明度（50~100，100=完全不透明）
  voice: VoiceSettings;
  miniWindow: MiniWindowSettings;
  enableAnimations: boolean; // 【v2.3.92 起为兼容字段】旧的总开关，保留仅为向后兼容读；新逻辑请用 animMode
  // ===== 高级动画控制 =====
  // v2.3.92 起改为**三档互斥**（取代 v2.3.90 的 master/single 二元模式）：
  //   - 'all-on'  （全部开启，默认）：所有动画一律播放；
  //   - 'all-off' （全部关闭）：所有动画一律停播；
  //   - 'custom'  （自定义）：按 animGroups 里的分组开关逐个决定（设置页仅此档显示分组开关）。
  // 向后兼容：老 settings 里没有 animMode 时，读档位按 animControlMode==='single' → custom、
  // 否则 enableAnimations===false → all-off、其余 → all-on 映射（见 src/utils/animControl.ts）。
  animMode?: 'all-on' | 'all-off' | 'custom';
  // v2.3.104：玻璃/液态玻璃主题「自动对比度调节」开关（可读性功能，与 animMode 正交——
  // anim-off 不影响本机制）。默认 true；关闭后看门狗清空全部 data-auto-contrast 并停观察。
  autoContrast?: boolean;
  // 【以下两个为兼容字段，v2.3.92 起不再作为档位真源，仅在写入时同步以兼容旧版回滚】
  // animControlMode：'master'=全开/'single'=自定义；'master' 另可对应全关（配合 enableAnimations=false）
  animControlMode?: 'master' | 'single';
  animGroups?: Record<string, boolean>; // 分组 id → 是否开启动效（缺 key 视为开）；分组表见 src/utils/animControl.ts
  // v2.3.102：高级设置折叠态（sectionId → 是否展开）。跨重启持久化；缺 key 视为收起。
  advSections?: Record<string, boolean>;
  // ===== 界面动效速度（v2.3.97）=====
  // 与上面的 animMode/animGroups 正交：**档位决定「动不动」，速度决定「动不动得快慢」**。
  // 内部统一存**倍率**（1 = 原始速度），CSS 侧写成 `calc(<原值> * var(--anim-speed))`，
  // JS 侧（饼图补间 / useRetract 延迟卸载 / 光标淡入淡出）写成 `base / speed`。
  // 缺省视为 ANIM_SPEED_DEFAULT(1)，即不改变任何既有观感。
  animSpeed?: number;
  // 自定义档（`animSpeedPreset === 'custom'`）下用户输入的**基准秒数**：
  // 语义为「以这个秒数作为单个弹窗的标准时长」，换算成倍率 = ANIM_SPEED_REF_SECONDS / 该值。
  // 单独存秒数（而非只存换算后的倍率）是为了设置页能原样回显用户填的数，且改档位时不丢输入。
  animSpeedSeconds?: number;
  // 当前速度档位选择：五档预设之一（'preset' 语义）或 'custom'。
  // 不存具体倍率而存档位，是为了让 UI 的「选中哪个 radio」有唯一真源 —— 否则用户选了 1.25×
  // 但数值被 clamp 成 1 时，radio 会跳回 1×，造成界面与实际值不一致。
  animSpeedPreset?: 'preset' | 'custom';
  // 分组独立速度（自定义模式下每个动画分组可单独调速）：
  //   animGroupSpeedPresets: groupId -> 倍率；animGroupSpeedSecs: groupId -> 自定义秒数；
  //   animGroupSpeedCustom:  groupId -> 是否使用自定义秒数。缺失的分组回落到全局 animSpeed。
  animGroupSpeedPresets?: Record<string, number>;
  animGroupSpeedSecs?: Record<string, number>;
  animGroupSpeedCustom?: Record<string, boolean>;
  // ===== 软件更新（v2.3.45）=====
  autoCheckUpdate?: boolean; // 启动时自动检查更新（默认 true）；关闭后仅手动检查
  autoDownloadUpdate?: boolean; // 发现新版本后自动从 GitHub 下载安装包（默认 false）
  updateDismissedVersion?: string; // 已忽略提醒的版本号（该版本不再弹提醒条）
  // ===== 更新提醒（v2.3.48）=====
  disableUpdateReminder?: boolean; // 永久关闭更新提醒（v2.3.48）：开启后不弹更新提醒弹窗、聊天界面也不显示更新提示条；设置页手动检查更新不受影响
  updatePopupShownVersion?: string; // 已弹过更新提醒弹窗的版本号（每版本只弹一次）
  modelTagMode?: 'api' | 'model'; // v2.3.44：聊天界面模型标签显示模式——'api'=显示 API 配置名（默认）/'model'=显示实际模型名；点击标签即可切换
  queueDockY?: number; // 请求队列贴边图标的纵坐标 px（v2.3.46，仅主界面右缘可上下拖动；缺省=视口垂直偏上 40%）
  storiesDockTop?: number; // 剧情节点侧栏开关（tab）的纵坐标 px（相对 offsetParent 顶部；v3.0.1-beta.8，主窗/小窗可上下拖动，位置记忆）
  // ===== 首启向导与自我身份 =====
  firstRunDone: boolean; // 是否已走过初始设置（老用户读取到旧 settings 时由 db 强制置 true）
  tutorialDone: boolean; // v2.3.90：是否已完成/已跳过「新手引导」（添加人物卡 → 开启第一个聊天）；与 firstRunDone 独立，二者互斥触发
  selfRoles: SelfRole[]; // 用户自建的「我的角色卡」
  currentSelfRoleId: string; // 全局默认使用的自我身份
  chatSelfRoles: Record<string, string>; // 按会话覆盖的自我身份：key="single:roleId"/"group:groupId"，value=selfRoleId / 'none' / 'default'
  worldBook: string; // 兼容旧版单世界书，迁移后清空
  defaultWorldBookId: string; // 全局默认世界书 id（空=不使用）
  chatWorldBooks: Record<string, string>; // 按聊天覆盖：key="single:roleId"/"group:groupId" -> worldBookId（''=继承角色/默认）
  chatModels?: Record<string, { follow?: boolean; modelId?: string }>; // 聊天级模型覆盖（v2.3.41，仅单聊）：key="single:roleId"；缺记录或 follow!=false → 跟随人物绑定模型（无则默认模型）；follow=false 且 modelId 有效 → 该聊天用自选模型，人物绑定模型与其他聊天不受影响
  worldBookOrder?: string[]; // 世界书管理界面展示顺序（worldBook id 数组，拖拽排序；缺失的按原顺序追加在末尾）
  pinnedChats?: string[]; // 置顶聊天（key="${chatType}:${chatId}"），聊天列表/悬浮球面板置顶展示
  chatOrder?: string[]; // 手动拖动的聊天顺序（key 数组，按显示顺序；新聊天按后端顺序追加末尾）
  // ===== 不常用聊天文件夹（需求 14）=====
  // 超过 inactiveChatDays 天没在该聊天说过话的聊天被自动归入「不常用聊天」文件夹；
  // 置顶聊天不自动移入（仍可手动）；移入后置顶状态消失，移出不恢复置顶。
  inactiveChatDays: number; // 不常用判定阈值（天），1~3650；默认 30
  // 手动标记：key="chatType:chatId"
  //   true  = 手动移入不常用文件夹（此时置顶会被移除）
  //   false = 用户手动移出并豁免自动判定（否则超期聊天会在下一次刷新立刻弹回文件夹）
  // 缺key / 置顶 / 时间缺失 → 一律按自动规则判定。判定实现见 src/utils/inactiveChats.ts
  inactiveChats: Record<string, boolean>;
  // ===== 统计与最喜爱人物（需求 11）=====
  companionMs: Record<string, number>; // 累计陪伴时长（毫秒），key="chatType:chatId"；由「前台停留 1s 心跳」累计
  favoriteRoleId?: string; // 最喜爱人物 roleId；空/失效=未设置（统计页展示加号）
  favoriteGender?: 'male' | 'female'; // 最喜爱人物性别（用户自选）；空=留空
  favoriteSignature?: string; // 最喜爱人物个性签名（用户自写）；空=留空
  favoriteSetAt?: number; // 设置时间戳（毫秒）
  // 最喜爱人物扩展信息（职业/性格/爱好/国籍/学历/最喜欢的菜）；均可留空
  favoriteOccupation?: string;
  favoritePersonality?: string;
  favoriteHobby?: string;
  favoriteNationality?: string;
  favoriteEducation?: string;
  favoriteFood?: string;
  sharedRuleIds: string[]; // 共用规则（所有对话/模型遵守）
  enableAutoMemory: boolean; // AI 自动提炼记忆（默认关）
  memorySummarizePrompt?: string; // 总结记忆提示词
  memoryInjectPrompt?: string; // 注入记忆提示词
  // ===== 向量模型设置（本地+云端，统一在“模型管理”中）=====
  vectorModels: VectorModelConfig[]; // 向量模型列表（本地 local / 云端 cloud）
  activeVectorModelId?: string; // 当前启用的向量模型 id
  longMemory: Record<string, boolean>; // 长记忆独立开关：key="single:roleId"/"group:groupId"，每聊天独立；开启后该聊天启用「手动让 AI 总结记忆」按钮（仅长记忆开时可用）
  readWatermark: Record<string, number>; // 已读水位线：key="single:roleId"/"group:groupId"，value=该聊天最后已读消息 id；消息 id 大于该值视为未读（未加入该 key=全部未读）
  autoMemRoundCount: Record<string, number>; // 长记忆自动提炼轮数计数器：key="single:roleId"/"group:groupId"，value=累计用户消息轮数；满 10 触发一次 10 轮自动提炼并归零
  lastSummarizedMsgId?: Record<string, number>; // 消息总结游标：key="single:roleId"/"group:groupId"，value=已总结到的最新消息 id；用于「无新消息则不再重复总结」
  hideReasoning: boolean; // 隐藏思维链（默认开=折叠显示，点击箭头展开）
  deepThinkLevel: DeepThinkLevel; // 深度思考等级（off/low/medium/high）；仅对支持深度思考的模型生效，软件自动探测模型能力
  // ===== 输入框外观（自定义文字色 / 内部背景色，防止文字与背景相近看不清）=====
  inputTextColor?: string; // 输入框文字颜色（CSS 颜色），空=跟随主题
  inputBgColor?: string; // 输入框内部背景色（CSS 颜色），空=跟随主题（默认浅灰/白）
  // ===== 毛玻璃效果开关（v2.3.122）=====
  // 原「毛玻璃（glass）」主题已删除，其磨砂观感改为本开关：打开后**当前主题配色不变**，
  // 仅给面板/承载面叠加半透明 + 背景模糊（frosted glass），并适配各主题自身样式。
  // 开关与主题相互独立：切换主题不会重置本开关；全局生效（主窗 / 小窗 / 悬浮球）。
  glassEffect?: boolean; // 毛玻璃效果：false=关闭（默认），true=开启
  // 琉璃幻境主题色（v2.3.109 需求 2c，仅 aura 主题生效；设置面板仅 aura 下渲染）
  auraAccent?: string; // 主题色（#rrggbb），空=跟随主题默认 #45e0c8；ThemeContext 派生 --aura-accent / --color-primary / --color-primary-text
  enableRandomEvents: boolean; // 随机事件：开启后聊天过程中会自动弹出随机事件（关闭则仅手动触发）
  // ===== 空闲主动回复 =====
  idleEnabled: boolean; // 全局主开关：关闭时所有按聊天的主动消息都失效（默认开）
  chatIdleEnabled: Record<string, boolean>; // 按聊天覆盖：key="single:roleId"/"group:groupId"；缺省视为 true
  idleInterval: number; // 触发主动消息前的静默时长（秒）：从离散选项中选择（默认 600s=10min）
  idleTimingMode?: 'fixed' | 'random'; // 触发时机模式：fixed=固定间隔（idleInterval）；random=每次在 [min,max] 内随机抽取（默认 fixed）
  idleRandomMinSec?: number; // 随机模式最小静默时长（秒）：钳制 1~86400（1 秒 ~ 24 小时），默认 60
  idleRandomMaxSec?: number; // 随机模式最大静默时长（秒）：钳制 1~86400 且 ≥ 最小值，默认 1800
  idleWriteMemory: boolean; // 主动消息是否参与 AI 自动记忆提炼（默认 false）
  // ===== 主动消息「等待你回复」触发阈值（需求 4）=====
  // 达到该条数才开始进入等待态；在此之前主动消息最多累积到该条数。
  // 填到最大值（或留空）= 不启用等待功能（等价旧的「无限条」）。
  idleAwaitingTriggerCount?: number; // 触发等待的主动消息条数；1~9999；undefined/9999=不启用等待
  idleSwitchAction: 'pause' | 'reset' | 'continue'; // 切换聊天时主动消息计时行为：继续（默认，每聊天独立后台触发）/暂停/重置
  idleCooldownUntilReply?: boolean; // 主动消息冷却：发出主动消息后，用户在该聊天回复前不再触发（默认 true；按聊天独立）
  // ===== 记忆可见性（需求 6）=====
  // 「记得」= 在角色人设里长期写死的记忆（生日/喜好/雷区等），始终注入 system prompt，不受提炼开关与轮数门槛影响。
  roleFacts: Record<string, string[]>; // key=roleId，value=多条「记得」文本
  memoryVisibilityNotice?: boolean; // 是否在记忆面板顶部提示「长记忆未开启导致记忆为空」类原因（默认 true）
  eventMoodImpact: number; // 随机事件影响心情的程度（0~1）：0=事件只改好感度，1=事件必按所选心情改变角色心情
  dialogueMoodImpact: number; // 对话影响心情的程度（0~1）：0=心情只由事件决定，1=AI 充分依据对话判定当前心情
  autoRelationship: boolean; // AI 依据聊天内容自动判定关系值/关系类别（关闭则不更新，纯展示）
  autoMoments: boolean; // AI 依据聊天内容自动发朋友圈动态（关闭则仅手动发）
  dailyMomentLimit: number; // 朋友圈每日上限：每个（角色 + 自我身份）每天自动发条数，0 表示不限制
  momentsVideoEnabled?: boolean; // 朋友圈：AI 自动生成视频动态（需配置视频生成模型，否则默认关闭）
  // ===== 情绪与事件（高级可调）=====
  moodJudgeCooldownMs: number; // 心情判定冷却（毫秒）：防止每轮都调用 AI 判定，节省调用
  moodJudgeHistory: number; // 心情判定回顾的最近消息条数：AI 据此判断角色此刻心情
  moodSmoothing: number; // 心情过渡指数（0~1）：越小越平滑，角色不会忽喜忽悲；越大越灵敏，越贴近 AI 每次判定的目标心情。设为 1 等同旧版每次直接跳变
  momentsSensitivity: number; // 朋友圈敏感程度（0~1）：越高越容易自动发朋友圈（聊到尽兴就发），越低越克制，普通唠嗑几乎不发
  eventNegAffinity: number; // 好感度低于该值（或心情负面）→ 随机事件偏向冲突/拌嘴
  eventPosAffinity: number; // 好感度高于该值（或心情正面）→ 随机事件偏向甜蜜/撒娇
  eventHistory: number; // 事件生成时参考的最近对话条数
  eventMaxTokens: number; // 事件生成的最大 token 数（控制描述长度与成本）
  // ===== 群聊智能体互聊 =====
  groupScheduler: 'director' | 'roundRobin'; // 接话调度：导演模型智能挑人 / 按成员顺序轮询
  groupAutoRounds: number; // 自动接话轮数上限：0=无限，默认 6
  groupAutoChain: boolean; // 群聊发消息后，AI 是否主动按轮数上限多轮接话（无需手动点自动接话）
  groupMaxConsecutive: number; // 群聊自动接话时同一角色最多连续发言条数（1-20，默认 1）
  groupSelectReply: boolean; // 群聊选人回复：开启后每次主动发送与 AI 回复后，由用户自由选择下一位发言者
  // ===== 音效设置 =====
  sound: {
    enabled: boolean; // 全局音效开关
    volume: number; // 音量 0~1
    // v3.0.44：唯一内置主题是「轻吟」'user'；自定义主题 id 形如 'ct-xxx'
    theme?: SoundThemeId;
    // v3.0.44：用户自建的音效主题列表（「轻吟」不在此表中）
    themes?: SoundThemeConfig[];
    // legacy（v3.0.44 前）：按类型直接覆盖的文件名；读盘时一次性迁移为 ct-legacy 主题后删除
    custom?: Partial<Record<SoundType, string | null>>;
  };
  silent: boolean; // 静默模式：暂停后台消息卡片通知 + 关闭消息提示音（点击/报错音效仍正常）
  // ===== 关闭主界面行为 =====
  closeToTray: boolean; // 关闭主界面时：true=最小化到托盘继续运行；false=直接退出程序。设置内即时生效
  closeConfirmDone: boolean; // 是否已走过「首次关闭提示」并勾选「不再提示」；false 时首次点关闭会弹提示框
  // ===== 开机自启动 =====
  launchOnBoot?: boolean; // 系统启动时自动运行念语（默认开），可在设置中关闭
  // ===== 开屏动画（仅首次启动展示一次）=====
  hasShownSplash?: boolean; // 为 true 后，之后启动不再展示开屏动画
  // ===== 桌面悬浮球 =====
  floatingBall?: {
    enabled: boolean; // 是否启用悬浮球（默认开）
    x: number; // 上次停留的屏幕逻辑坐标 X（球窗左上角，语义版本见 coordVer）
    y: number; // 上次停留的屏幕逻辑坐标 Y（球窗左上角，语义版本见 coordVer）
    alwaysOnTop?: boolean; // 悬浮球是否始终置顶（默认开；关闭后会被其它窗口覆盖）
    autoHideInFullscreen?: boolean; // 主窗口全屏时自动关闭悬浮球（默认开）
    coordVer?: number; // x/y 坐标语义版本：1=旧单窗左上角（球偏移18），2=双窗架构球窗左上角（球偏移4）；读取时 <2 一次性 +14 迁移
  };
  // ===== 桌面角色（V3）=====
  /** 用户添加的全部桌面角色（含原创占位角色）。空数组 = 仅使用内置占位角色。 */
  desktopCharacters?: DesktopCharacter[];
  /** 桌面角色运行时状态（窗口位置 / 置顶 / 穿透锁定 / 当前角色） */
  characterRuntime?: CharacterRuntimeSettings;
  // ===== 桌宠动画细调（v3.0.3；仅「自定义」档可见，仍受 character 分组开关与速度倍率约束）=====
  /** 菜单弹出/收回时长（秒，0.05~1.0，步长 0.05）。缺省 0.20 */
  animCharacterMenuSec?: number;
  /** 气泡弹出/收回时长（秒，0.05~1.0，步长 0.05）。缺省 0.18 */
  animCharacterBubbleSec?: number;
  /** 气泡停留基准（秒，1~10，步长 0.5）。缺省 3 */
  animCharacterBubbleBaseSec?: number;
  /** 气泡停留「每 20 字」递增（秒，0~3，步长 0.5）。缺省 1 */
  animCharacterBubbleStepSec?: number;
  /** 气泡停留上限（秒，3~30，步长 1）。缺省 10 */
  animCharacterBubbleMaxSec?: number;
  /** v3.0.8：character 分组内程序化待机（呼吸/头/臂/重心）独立开关，缺省 true */
  animCharacterIdle?: boolean;
  /** v3.0.8：character 分组内全局光标视线跟随独立开关，缺省 true */
  animCharacterGaze?: boolean;
  // ===== 自定义动态光标 =====
  customCursor: {
    enabled: boolean; // 总开关：false=系统原生光标，true=动态光标（DOM 字形 + Canvas 特效）
    lerpSpeed: number; // 拖尾跟随手感系数（0.05~0.5，越大拖尾越跟手）。**只作用于拖尾/粒子**，字形本体永远精确跟随指针
    trailEnabled: boolean; // 拖尾开关（柔性圆点轨迹）
    trailMaxLength: number; // 拖尾最大点位数（上限 24）
    particlesEnabled: boolean; // 粒子特效开关（带速度继承的甩出粒子）
    maxParticles: number; // 粒子上限（统一粒子池上限 64）
    hoverScale: number; // 悬浮可交互控件时放大比例（1.0~1.5）
    idleHideMs: number; // 空闲隐藏时长（毫秒）：静止超过此时长后隐藏自定义光标并恢复系统原生光标（500~300000，最高 5 分钟）
    cursorSize: number; // 光标显示尺寸（像素，长边）：16~64，默认 28。越大越清晰醒目
    hotspotX: number;  // 热点水平比例（0~1，相对**图像自身宽度**）：图上的这一点即为鼠标实际点击位置。与图像原始分辨率、cursorSize 均无关
    hotspotY: number;  // 热点垂直比例（0~1，相对**图像自身高度**）
    image?: string;    // 自定义光标图片 dataURL（空字符串=使用内置 cursor.png）
    hotspotSpace?: 'ratio'; // 热点语义版本标记：'ratio'=已是比例语义（迁移完成）。缺省视为旧「28 基准像素」语义，electron/db.ts 会做一次性迁移
  };
  // ===== 翻译（右键菜单翻译文本） =====
  translationEnabled?: boolean; // 是否启用右键"翻译文本"
  translationModelId?: string; // 翻译专用模型配置 id（空=使用默认模型）
  translationLang?: 'auto' | 'zh' | 'en' | 'fr' | 'de' | 'ja' | 'ko' | 'es' | 'pt' | 'ru' | 'zh-Hant'; // 翻译目标语言：auto=随软件语言
  imageGen?: ImageGenSettings; // 生图（专用图像生成 API）设置
  videoGen?: VideoGenSettings; // 生视频（专用视频生成 API）设置
  // ===== 异步场景生图（后端按对话场景自动生图，节流 + 每对话开关）=====
  autoSceneImageChats: Record<string, boolean>; // 每对话独立开关：key="single:roleId"/"group:groupId" -> bool（主窗/小窗共用同一值，杜绝主关小开）
  sceneImageIntervalSec: number; // 两次生图最小间隔（秒），设置内可调节
  sceneImageJudge: 'llm' | 'heuristic'; // 场景判定方式：'llm'=轻量模型判定（最准，耗 token）；'heuristic'=关键词/情绪启发式（零成本）
  asyncImageUseAvatar: boolean; // 异步生图时自动读取 AI 人物头像作为参考，使生成形象更贴近角色（无关内容时不影响图片）
  // ===== v3.0.31 多行为主动调度（在现有 NHPP 之上扩展；不暴露 NHPP 数学参数）=====
  // 每类行为独立开关 + 主动程度（0~1）。缺省视为开启/0.5，老用户平滑升级。
  sceneImageEnabled?: boolean; // 场景变化自动生图（事件驱动为主，NHPP 为辅）
  sceneImageActivity?: number; // 场景生图主动程度 0~1
  momentEnabled?: boolean; // 朋友圈独立生活模拟（NHPP 提供机会 + 内容价值判定）
  momentActivity?: number; // 朋友圈主动程度 0~1
  randomEventEnabled?: boolean; // 随机事件自动触发（NHPP 提供机会 + 上下文合理性判定）
  randomEventActivity?: number; // 随机事件主动程度 0~1
  /** 角色级主动行为覆盖（undefined=继承全局，显式值=覆盖；以 roleId 为稳定键）。 */
  activeBehaviorRoles?: Record<string, ActiveBehaviorRoleConfig>;
  /** v3.0.32 全局主动行为模型路由：每种行为可跟随系统默认或指定模型。 */
  activeBehaviorModels?: ActiveBehaviorModelsConfig;
  // ===== 调试模式 / 内置内容 =====
  debugMode?: boolean; // 调试模式：进入时快照数据，会话内修改在退出时全部恢复（不生效），并输出错误报告
  builtinSeeded?: boolean; // 内置人物卡/世界书是否已注入（只注入一次，删除后不复活）
  builtinContentVersion?: number; // 内置内容版本：升级软件后据此刷新内置教学世界书/人物卡
  // ===== 自动生图/生视频前的调用确认（仅自动流程生效；手动生图生视频不弹）=====
  confirmBeforeAutoImage: boolean; // 自动生图（异步场景生图 / 朋友圈自动配图）调用模型前先弹确认框取得许可
  confirmBeforeAutoVideo: boolean; // 自动生视频（朋友圈自动配视频）调用模型前先弹确认框取得许可
  // ===== 插件系统 =====
  pluginAllowJs: boolean; // 允许本地 JS 插件（默认关；开启有 RCE 风险，需弹窗确认）
  /** v3.0.30：受控 HTTP 工具额外放行的主机白名单（https 默认放行；http 仅回环+此表） */
  pluginHttpWhitelist?: string[];
  /** v3.0.30：聊天时间分组阈值（分钟），默认 5；选项 1/5/10/30/60 */
  chatTimeGroupMinutes?: number;
  /** v3.0.30：狗头军师完整插件配置 */
  goutouPlugin?: GoutouPluginConfig;
  // ===== 联网搜索（类 DeepSeek，上下文注入式）=====
  webSearchChats: Record<string, boolean>; // 每对话独立开关：key="single:roleId"/"group:groupId" -> bool
  searchProvider: 'auto' | 'duckduckgo' | 'bing' | 'baidu' | 'tavily' | 'serpapi' | 'model-native'; // 搜索供应商（auto=多引擎免费回退；duckduckgo/bing/baidu=免费直爬；tavily/serpapi=需 Key）
  searchApiKey: string; // 搜索 API Key（duckduckgo 免费源可空）
  // DeepSeek 式「检索后抓取网页正文」：搜索拿到结果链接后，并发读取前 N 篇网页的纯文本正文，
  // 过滤广告/CSS/JS 后作为上下文注入模型（而非仅用搜索摘要）。关闭则回退到摘要格式。
  webSearchFetchPages: boolean; // 是否抓取网页正文（默认 true）
  webSearchFetchCount: number; // 抓取前 N 条结果的正文（默认 5，范围 1~6）
  webSearchFetchTimeout: number; // 单页抓取超时 ms（默认 8000，范围 2000~20000）
  // ===== 窗口整体等比缩放（基准尺寸 + 上下限，主窗与小窗分别配置）=====
  uiZoom?: {
    mainBaseW: number; // 主窗基准宽（zoom=1 的参考宽）
    mainBaseH: number; // 主窗基准高
    mainMin: number; // 主窗缩放下限
    mainMax: number; // 主窗缩放上限
    miniBaseW: number; // 小窗基准宽
    miniBaseH: number; // 小窗基准高
    miniMin: number; // 小窗缩放下限
    miniMax: number; // 小窗缩放上限
  };
}

export type ThemeName =
  | 'wechat'
  | 'dark'
  | 'vibrant'
  | 'azure'
  | 'galaxy'
  | 'pine'
  | 'ember'
  | 'frost'
  | 'rose'
  | 'cyber'
  | 'graphite'
  | 'indigo'
  | 'sand'
  // v2.3.108：琉璃幻境（aura / Liquid Aura，第 14 套主题）。玻璃家族（frost/aura）：
  // Apple Liquid Glass 视觉语言 —— 通透玻璃材质、边缘镜面高光、深海靛极光渐变。
  // 前代「液态玻璃（liquid）」主题已在 v2.3.107 整体删除；老数据在读盘层（electron/db.ts
  // loadSettings）单向迁移为 'aura' 并落盘。
  // v2.3.122：原「毛玻璃（glass）」主题已删除——其磨砂观感改为**每主题开关**
  // （settings.glassEffect，见下），不再是一套独立主题。老数据 theme:'glass' 在读盘层
  // 迁移为 'galaxy'（配色最接近）并自动开启 glassEffect。
  | 'aura';

// v2.3.44：model 一律留空（不预填模型名，由用户手填或从「刷新模型列表」选取）；
// 仅 baseUrl 对固定官方端点的提供商预填（openai/deepseek/anthropic/gemini），兼容类留空手填。
// ===== 软件更新（v2.3.45）：主进程 updater 探测结果，渲染层展示 =====
export type UpdateState =
  | 'idle'
  | 'checking'
  | 'latest'
  | 'available'
  | 'downloading'
  | 'verifying'
  | 'downloaded'
  | 'error';

export interface UpdateStatus {
  state: UpdateState;
  currentVersion: string;
  latestVersion?: string;
  assetName?: string;
  assetUrl?: string; // 安装包直链
  assetSize?: number;
  sumAssetUrl?: string; // .sha256 校验文件直链（release assets 透传，与安装包同源同通道下载）
  sumAssetSize?: number; // .sha256 校验文件字节数（下载后顺带校验，可选加固）
  sumAssetName?: string; // 与安装包严格配对的 .sha256 资产名
  releaseUrl?: string;
  notes?: string;
  publishedAt?: string;
  received?: number;
  total?: number;
  percent?: number;
  filePath?: string; // 下载完成后的本地路径
  message?: string;
  errorCode?: string; // 更新器错误分类码（E_CONNECT_TIMEOUT/E_READ_IDLE_TIMEOUT/E_HTTP_STATUS 等，不参与 i18n）
  redirectChain?: string[]; // 最近一次下载的重定向链（诊断用）
  manual?: boolean; // 是否用户手动触发的检查
  checkedAt?: number;
}

// 快速导入（v2.3.51）：拖入窗口的文件逐个导入结果
export type QuickImportKind = 'role' | 'worldbook' | 'rule' | 'plugin';
export interface QuickImportResult {
  name: string; // 文件名
  ok: boolean;
  kind?: QuickImportKind; // 成功时的导入类型
  error?: 'not_character_png' | 'read_failed' | 'unsupported'; // 失败原因
}

// ===== 快速导入「预检」（v2.3.97）=====
// 用户拖入文件后、真正落库**之前**先跑一遍只读解析，把每个文件的识别结果与
// 关键信息回传给渲染层弹确认弹窗。预检与导入共用同一套识别逻辑（主进程
// `classifyImportContent` / `parseCharacterPng` / `parseWorldBook`），
// 但**预检阶段严禁写盘写库**（不建角色、不建世界书/规则、不写头像文件、不建 Plugin 记录）。
/** 预检失败原因。比 QuickImportResult 更细：多一个 `unknown`（既非 JSON 也非纯文本规则）。 */
export type QuickImportPreviewErrorCode =
  | 'not_character_png' // 是 PNG 但没有 chara 元数据（普通图片）
  | 'read_failed' // 文件读不了（被占用/无权限/已删除）
  | 'unsupported' // 扩展名不在白名单
  | 'unknown'; // 读到了但完全无法识别

/** 角色卡预览里的单个关键字段。`labelKey` 是 i18n 键（复用 role.* 现有键），由渲染层翻译。 */
export interface QuickImportRoleField {
  labelKey: string;
  value: string;
}

export interface QuickImportRolePreview {
  name: string;
  /** PNG 角色卡：头像就是这张 PNG 本身（**不复制文件**，渲染层用 api.getImage 读原路径） */
  avatarPath?: string;
  /** JSON 角色卡内嵌的 base64 头像 → data URL（超过 256KB 则省略，避免 IPC 传大包） */
  avatarDataUrl?: string;
  /** 一句话简介（short_intro / personality 摘要），截断 100 字 */
  summary: string;
  fields: QuickImportRoleField[];
}

export interface QuickImportBookPreview {
  name: string;
  description?: string;
  entryCount: number;
  /** 前若干条条目的关键词，供用户一眼确认内容对不对 */
  keysSample: string[];
}

export interface QuickImportRulePreview {
  name: string;
  /** 提示词正文前 120 字 */
  excerpt: string;
  charCount: number;
}

export interface QuickImportPluginPreview {
  name: string;
  description?: string;
  toolCount: number;
  /** promptSegments 段数（会作为系统提示注入 AI 回复） */
  segmentCount: number;
}

/**
 * 「导入并编辑」用的未落库草稿：由主进程用**与真正导入完全相同**的构造函数产出
 * （buildRoleFromParsed / parseWorldBook / parseRule），只是不调用 dm.* 写库。
 * 渲染层把它直接交给对应编辑器的 initial/wb/rule，编辑器点保存时才真正落库 ——
 * 于是「取消」等于「完全没导入」，不会留下半截数据。
 * 没有 draft 字段 = 该类型暂不支持「导入并编辑」（插件：项目内本来就没有插件编辑器）。
 */
export interface QuickImportEditDraft {
  role?: Role;
  worldBook?: WorldBook;
  rule?: Rule;
}

export interface QuickImportPreviewItem {
  path: string;
  fileName: string;
  size: number; // 字节
  ext: string; // 小写扩展名（无扩展名时为空串）
  kind: QuickImportKind; // 预判的导入类型（失败时按最可能的类型给，仅用于图标/排序）
  rolePreview?: QuickImportRolePreview;
  bookPreview?: QuickImportBookPreview;
  rulePreview?: QuickImportRulePreview;
  pluginPreview?: QuickImportPluginPreview;
  /** 可编辑草稿；与 error 互斥（解析失败时不会有 draft） */
  draft?: QuickImportEditDraft;
  error?: { code: QuickImportPreviewErrorCode; message?: string };
}

export interface QuickImportPreviewResult {
  items: QuickImportPreviewItem[];
  /** 因超过单次上限而被丢弃的文件数（0 = 全部都列出来了） */
  truncated: number;
  /** 本次生效的上限（与 import:dropFiles 一致，当前 20） */
  limit: number;
}

export const PROVIDER_DEFAULTS: Record<
  Provider,
  { baseUrl: string; model: string; maxContext: number; label: string }
> = {
  openai: { baseUrl: 'https://api.openai.com/v1', model: '', maxContext: 128000, label: 'OpenAI' },
  deepseek: { baseUrl: 'https://api.deepseek.com/v1', model: '', maxContext: 64000, label: 'DeepSeek' },
  anthropic: {
    baseUrl: 'https://api.anthropic.com/v1',
    model: '',
    maxContext: 200000,
    label: 'Anthropic',
  },
  'anthropic-compatible': {
    baseUrl: '',
    model: '',
    maxContext: 200000,
    // T05：显示名以 i18n（model.providerAnthropicComp）为准，此处仅作无 i18n 环境的英文兜底
    label: 'Anthropic Compatible',
  },
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    model: '',
    maxContext: 1000000,
    label: 'Gemini',
  },
  'openai-compatible': {
    baseUrl: '',
    model: '',
    maxContext: 128000,
    // T05：显示名以 i18n（model.providerOaiComp）为准，此处仅作无 i18n 环境的英文兜底
    label: 'OpenAI Compatible',
  },
  local: {
    baseUrl: 'http://localhost:11434/v1',
    model: '',
    maxContext: 8192,
    // T05：显示名以 i18n（model.providerLocal）为准，此处仅作无 i18n 环境的英文兜底
    label: 'Local model',
  },
};

export const DEFAULT_SETTINGS: AppSettings = {
  apiKeys: {
    openai: '',
    deepseek: '',
    custom: { name: '', baseUrl: '', apiKey: '' },
  },
  defaultModel: '',
  visionModelId: '',
  models: [],
  modelGroups: [],
  theme: 'galaxy',
  lang: 'zh',
  windowBounds: { x: 0, y: 0, width: 1200, height: 800 },
  lastBackupTime: null,
  fontSize: 14,
  fontFamily: 'system',
  enableStreaming: true, // 全局流式输出默认开启（v2.3.16 起；已保存过设置的老用户不受影响）
  streamParallel: 1,
  // ===== 伪流式输出（v2.3.34 起；v2.3.35 触发间隔与动画速度拆为独立设置）=====
  pseudoStreamEnabled: false, // 默认关闭：正文随生成实时显示（保持既有观感）
  pseudoStreamSpeed: PSEUDO_SPEED_DEFAULT, // 动画速度（单字渐显时长）0.8 秒/字；触发间隔 = 0.8/4 = 0.2 秒自动推导
  globalModelParams: { temperature: 1.0, topP: 0.95, topK: 50 }, // 全局模型参数默认值（模型未单独设置时生效）
  proactiveEngine: 'legacy', // 主动消息机制默认经典定时；NHPP 智能调度可在设置中切换
  chatBackgrounds: {},
  chatSoundPaths: {},
  backupDir: '',
  diaryAutoSummarize: true, // v3.0.25：默认开启自动总结（老用户 undefined 也按开启处理）
  diaryCommentSchedules: {}, // v3.0.24：默认无人物启用自动留言排程
  uiRadius: 10,
  bubbleRadius: 10,
  bubbleOpacity: 100,
  voice: {
    asrBaseUrl: '',
    asrApiKey: '',
    asrModel: 'whisper-1',
    ttsBaseUrl: '',
    ttsApiKey: '',
    ttsModel: '', // 模型名不内置默认：由用户手填或从服务端拉取，留空时合成前会明确报错提示补填
    ttsVoice: '', // 音色不内置默认：同上
    ttsAutoPlay: false,
    ttsEnabled: true,
    asrFormat: 'wav',
    asrLanguage: '',
    asrEngine: 'builtin', // v3.0.66：新安装默认使用内置离线 tinyasr 中文模型
    asrBuiltinLang: 'zh-Hans',
    ttsVoices: {},
    ttsScopes: { dialogue: true, narration: false, psyche: false }, // 朗读范围默认仅对话
    ttsRegenerate: false, // 默认复用已合成音频（重复朗读不消耗 token）
    ttsSpeed: TTS_SPEED_DEFAULT, // 语速默认 1 倍（原速）
    ttsPitch: TTS_PITCH_DEFAULT, // 音调默认 0（不变）
    // 需求 7：多配置默认为空数组 —— db 层读 settings 时若为空会由扁平字段自动生成首项，
    // 这里给空数组是为了不预设任何假配置。
    ttsConfigs: [],
    asrConfigs: [],
  },
  miniWindow: {
    enabled: true,
    hotkey: 'CommandOrControl+Shift+Z',
    autoPopupOnMinimize: false,
    alwaysOnTop: true,
    defaultChat: '',
  },
  imageGen: {
    enabled: false,
    baseUrl: '',
    apiKey: '',
    model: 'gpt-image-1',
    size: '1024x1024',
    imageConfigs: [], // 需求 7：多配置默认为空，由 db 层从扁平字段自动补首项
  },
  videoGen: {
    enabled: false,
    baseUrl: '',
    apiKey: '',
    model: '',
    duration: '5',
    size: '1280x720',
    videoConfigs: [], // 需求 7：同上
  },
  // ===== 需求 14：不常用聊天文件夹 =====
  inactiveChatDays: 30, // 默认 30 天没聊天算不常用
  inactiveChats: {}, // 手动移入(true) / 手动豁免(false) 标记，key="chatType:chatId"；移出写 false 而非删 key（防立刻弹回）
  // ===== 需求 11：统计与最喜爱人物 =====
  companionMs: {}, // 累计陪伴时长（毫秒），key="chatType:chatId"
  favoriteRoleId: undefined, // 最喜爱人物（空=未设置，统计页显示加号）
  favoriteGender: undefined,
  favoriteSignature: '',
  favoriteSetAt: undefined,
  favoriteOccupation: '',
  favoritePersonality: '',
  favoriteHobby: '',
  favoriteNationality: '',
  favoriteEducation: '',
  favoriteFood: '',
  // ===== 需求 4：主动消息「等待你回复」触发阈值 =====
  idleAwaitingTriggerCount: 9999, // 默认 9999=不启用等待（等价旧的「1 条未回复就等待」需用户自行下调）
  // ===== 需求 6：记忆可见性 =====
  roleFacts: {}, // 「记得」长期记忆，key=roleId
  memoryVisibilityNotice: true, // 记忆面板顶部显示「为什么记忆是空的」提示
  // ===== 异步场景生图默认值 =====
  autoSceneImageChats: {},
  sceneImageIntervalSec: 120,
  sceneImageJudge: 'llm',
  asyncImageUseAvatar: true,
  // v3.0.31 多行为主动调度：默认开启但主动程度保守（0.4），尊重既有自动开关。
  sceneImageEnabled: true,
  sceneImageActivity: 0.4,
  momentEnabled: true,
  momentActivity: 0.4,
  randomEventEnabled: true,
  randomEventActivity: 0.4,
  activeBehaviorRoles: {},
  activeBehaviorModels: {
    sceneImage: { mode: 'systemDefault' },
    moment: { mode: 'systemDefault' },
    randomEvent: { mode: 'systemDefault' },
  },
  // ===== 自动生图/生视频调用确认默认值（默认开启，需用户许可才调用模型）=====
  confirmBeforeAutoImage: true,
  confirmBeforeAutoVideo: true,
  debugMode: false,
  builtinSeeded: false,
  builtinContentVersion: 0,
  // ===== 插件系统默认值 =====
  pluginAllowJs: false,
  pluginHttpWhitelist: [],
  chatTimeGroupMinutes: 5,
  goutouPlugin: {
    enabled: true,
    knowledgeEnabled: true,
    memoryConsent: false,
    tools: { knowledge_search: true, profile_upsert: true, profile_get: true },
    workflowMode: 'auto',
    topK: 3,
    modelId: '',
    scope: 'global',
  },
  // ===== 联网搜索默认值 =====
  webSearchChats: {},
  searchProvider: 'auto',
  webSearchFetchPages: true,
  webSearchFetchCount: 5,
  webSearchFetchTimeout: 8000,
  searchApiKey: '',
  // ===== 高级动画控制（v2.3.92）：三档制，默认「全部开启」+ 全部分组开启 =====
  animMode: 'all-on',
  // v2.3.104：玻璃/液态玻璃主题自动对比度调节，默认开启（可读性兜底）
  autoContrast: true,
  enableAnimations: true,
  animControlMode: 'master',
  animGroups: {
    panel: true,
    ctxmenu: true,
    toast: true,
    bubble: true,
    loading: true,
    progress: true,
    queue: true,
    floatball: true,
    splash: true,
    cursor: true,
    banner: true,
    theme: true,
    scrollbar: true,
    tutorial: true,
    stats: true,
  },
  // ===== 界面动效速度（v2.3.97）：默认「正常」= 倍率 1，不改变任何既有观感 =====
  animSpeed: ANIM_SPEED_DEFAULT,
  animSpeedSeconds: ANIM_SPEED_SECONDS_DEFAULT,
  animSpeedPreset: 'preset',
  animGroupSpeedPresets: {},
  animGroupSpeedSecs: {},
  animGroupSpeedCustom: {},
  // v2.3.102：高级设置折叠态默认全部收起（sectionId → 是否展开）
  advSections: {},
  autoCheckUpdate: true,
  autoDownloadUpdate: false,
  modelTagMode: 'api',
  firstRunDone: false,
  tutorialDone: false,
  selfRoles: [],
  currentSelfRoleId: '',
  chatSelfRoles: {},
  worldBook: '',
  defaultWorldBookId: '',
  chatWorldBooks: {},
  chatModels: {},
  sharedRuleIds: [],
  enableAutoMemory: false,
  memorySummarizePrompt: DEFAULT_MEMORY_SUMMARIZE_PROMPT, // 总结记忆提示词出厂默认（可改，清空保存回默认）
  memoryInjectPrompt: DEFAULT_MEMORY_INJECT_PROMPT, // 注入记忆提示词出厂默认（可改，清空保存回默认）
  // 向量模型：出厂不启用任何向量模型，检索回退纯关键词匹配
  vectorModels: [],
  activeVectorModelId: '',
  longMemory: {},
  readWatermark: {},
  autoMemRoundCount: {},
  lastSummarizedMsgId: {},
  hideReasoning: true,
  deepThinkLevel: 'off',
  inputTextColor: '',
  inputBgColor: '',
  // v2.3.122：毛玻璃效果开关默认关闭（原毛玻璃主题的 10 个专属设置字段已随主题删除）
  glassEffect: false,
  auraAccent: '', // 琉璃幻境主题色：空 = 跟随主题默认 #45e0c8
  enableRandomEvents: true,
  idleEnabled: true,
  chatIdleEnabled: {},
  idleInterval: 600,
  idleTimingMode: 'fixed',
  idleRandomMinSec: 60,
  idleRandomMaxSec: 1800,
  idleWriteMemory: false,
  idleSwitchAction: 'continue', // 默认「继续计时」：每个聊天独立计时并可在后台触发（主动消息类 IM 化）
  idleCooldownUntilReply: true, // 主动消息冷却默认开启：用户回复上一条主动消息后才发下一条
  eventMoodImpact: 1,
  dialogueMoodImpact: 1,
  moodJudgeCooldownMs: 20000,
  autoRelationship: true,
  autoMoments: true,
  dailyMomentLimit: 5,
  momentsVideoEnabled: false, // 朋友圈视频动态：默认关；未配置视频生成模型时即使开启也不生效
  moodJudgeHistory: 10,
  moodSmoothing: 0.5, // 心情过渡指数：默认 0.5，平滑过渡，避免忽喜忽悲
  momentsSensitivity: 0.5, // 朋友圈敏感程度：默认 0.5，中等，普通唠嗑不发、聊到尽兴才发
  eventNegAffinity: 30,
  eventPosAffinity: 70,
  eventHistory: 12,
  eventMaxTokens: 700,
  groupScheduler: 'director',
  groupAutoRounds: 6,
  groupAutoChain: true,
  groupMaxConsecutive: 1,
  groupSelectReply: false,
  sound: {
    enabled: true,
    volume: 0.7,
    theme: 'user',
    themes: [],
  },
  silent: false,
  closeToTray: true,
  closeConfirmDone: false,
  launchOnBoot: true, // 开机自启动默认开启
  hasShownSplash: false,
  floatingBall: { enabled: true, x: 0, y: 0, alwaysOnTop: true, autoHideInFullscreen: true },
  // V3 桌面角色（桌宠角色）：出厂即内置一个原创占位角色「小念」并**默认开启**角色窗，
  // 否则用户开启功能后桌面一片空白，会误以为功能坏了。无任何第三方素材（几何绘制）。
  // 用户可随时在「桌宠角色」面板删除/替换/关闭，已添加过角色的用户不受影响（见 db.ts loadSettings）。
  desktopCharacters: [
    {
      id: 'dc_builtin_placeholder',
      name: '小念',
      kind: 'placeholder',
      files: [],
      enabled: true,
      scale: 1,
      behavior: true,
      bubble: true,
      // v3.0.3：主动说话频率（条/分钟）。存量用户升级后默认 2 条/分
      // （派生 30000ms，与 v3.0.2 主进程 30s 护栏同值，行为不回退）。
      speakRate: 2,
      // v3.0.4 P1：出厂展示单位 = 分钟（与 2 条/分一致，单位换算后仍是 2）。
      speakRateUnit: 'min',
      // v3.0.8：占位角色也补齐幅度字段，导入替换后行为一致。
      motionAmplitude: 1,
    },
  ],
  characterRuntime: {
    enabled: true,
    x: 0,
    y: 0,
    alwaysOnTop: true,
    passThroughLocked: false,
    activeId: '',
  },
  // ===== 桌宠动画细调（v3.0.3）=====
  // 出厂值与用户拍板口径一致：菜单 0.20s / 气泡 0.18s / 停留 3s 起、每 20 字 +1s、最多 10s。
  animCharacterMenuSec: 0.2,
  animCharacterBubbleSec: 0.18,
  animCharacterBubbleBaseSec: 3,
  animCharacterBubbleStepSec: 1,
  animCharacterBubbleMaxSec: 10,
  animCharacterIdle: true,
  animCharacterGaze: true,
  customCursor: {
    enabled: false,
    lerpSpeed: 0.25,
    trailEnabled: true,
    trailMaxLength: 24,
    particlesEnabled: true,
    maxParticles: 64,
    hoverScale: 1.25,
    idleHideMs: 5000,
    cursorSize: 28,
    hotspotX: 0.06836, // 默认对齐内置 cursor.png 的真实箭头尖端：512×512 调色板图实测顶行(y=0)
                        // alpha 梯度为 x=34→7、x=35→71、x=36→119…，轮廓可见起点在 x=35 → 35/512 = 0.06836。
                        // v2.3.126 起热点语义是**比例**（相对图像自身尺寸），换图也不失准。
                        // 旧默认值 0.44（源自把尖端误测为 8/512）会让字形尖端偏右 1.47px ——
                        // 用户看到的「光标尖」在真实点击点右侧，点下去落在左侧。
    hotspotY: 0,
    image: '',
    hotspotSpace: 'ratio', // 默认值本身就是比例语义 → 新装用户无需迁移
  },
  uiZoom: {
    mainBaseW: 1200,
    mainBaseH: 800,
    mainMin: 0.85,
    mainMax: 1.3,
    miniBaseW: 340,
    miniBaseH: 520,
    miniMin: 0.75,
    miniMax: 1.8,
  },
};

/** v3.0.31：用户拖入导入的字体资产（机器本地，不进备份）。 */
export interface FontAsset {
  /** 随机 8 位 hex，文件名即 <id>.<ext>。 */
  id: string;
  /** 用户可读名（源文件名去扩展名，截断 40 字）。 */
  name: string;
  /** CSS FontFace family 名，固定 NianyuFont_<id>。 */
  family: string;
  format: 'truetype' | 'opentype' | 'woff' | 'woff2' | 'ttc';
  ext: string;
  /** 文件字节数。 */
  size: number;
  /** ISO 8601 导入时间。 */
  importedAt: string;
}

// 字体样式选项：key -> CSS font-family 栈（含中英文回退，跨平台安全）
// 关系类别枚举：AI 判定关系值时只能从中精确选一个 key，避免自由文本前后不一致导致标签乱跳。
export const RELATION_TYPES = ['lover', 'friend', 'ambiguous', 'mentor', 'colleague', 'stranger', 'rival', 'secret_crush', 'family', 'classmate', 'partner', 'enemy', 'idol', 'benefactor', 'kindred'] as const;
export type RelationType = typeof RELATION_TYPES[number];
export const RELATION_LABELS: Record<RelationType, string> = {
  lover: '恋人',
  friend: '朋友',
  ambiguous: '暧昧',
  mentor: '师徒',
  colleague: '同事',
  stranger: '陌生',
  rival: '宿敌',
  secret_crush: '暗恋',
  family: '家人',
  classmate: '同学',
  partner: '搭档',
  enemy: '仇人',
  idol: '偶像',
  benefactor: '恩人',
  kindred: '知己',
};

// 把任意来源的关系值归一化为合法枚举 key，杜绝 AI 漂移出的自由英文/错别标签污染展示：
// 已是合法 key 直接返回；是中文标签则反查 key；含近义别称（英文或中文）则匹配最近 key；否则回退 stranger。
const RELATION_ALIASES: Array<[string, string]> = [
  ['lover', 'lover'], ['恋人', 'lover'], ['爱人', 'lover'], ['伴侣', 'lover'], ['对象', 'lover'],
  ['friend', 'friend'], ['朋友', 'friend'], ['好友', 'friend'],
  ['ambiguous', 'ambiguous'], ['暧昧', 'ambiguous'],
  ['mentor', 'mentor'], ['师徒', 'mentor'], ['师父', 'mentor'], ['师傅', 'mentor'], ['学生', 'mentor'],
  ['colleague', 'colleague'], ['同事', 'colleague'],
  ['stranger', 'stranger'], ['陌生', 'stranger'], ['陌生人', 'stranger'], ['不熟', 'stranger'],
  ['rival', 'rival'], ['宿敌', 'rival'], ['对手', 'rival'], ['死对头', 'rival'],
  ['secret_crush', 'secret_crush'], ['暗恋', 'secret_crush'], ['单恋', 'secret_crush'],
  ['family', 'family'], ['家人', 'family'], ['亲属', 'family'], ['亲人', 'family'],
  ['classmate', 'classmate'], ['同学', 'classmate'], ['同窗', 'classmate'],
  ['partner', 'partner'], ['搭档', 'partner'], ['伙伴', 'partner'],
  ['enemy', 'enemy'], ['仇人', 'enemy'], ['敌人', 'enemy'], ['仇敌', 'enemy'],
  ['idol', 'idol'], ['偶像', 'idol'],
  ['benefactor', 'benefactor'], ['恩人', 'benefactor'],
  ['kindred', 'kindred'], ['知己', 'kindred'], ['知音', 'kindred'],
];

export function normalizeRelation(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return 'stranger';
  const s = raw.trim();
  if (!s) return 'stranger';
  if ((RELATION_TYPES as readonly string[]).includes(s)) return s;
  const byLabel = (Object.keys(RELATION_LABELS) as RelationType[]).find((k) => RELATION_LABELS[k] === s);
  if (byLabel) return byLabel;
  const lower = s.toLowerCase();
  for (const [alias, key] of RELATION_ALIASES) {
    if (lower.includes(alias.toLowerCase())) return key;
  }
  return 'stranger';
}

export const FONT_FAMILIES: Record<string, string> = {
  system: "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif",
  sans: "'Helvetica Neue', Arial, 'PingFang SC', 'Microsoft YaHei', sans-serif",
  pingfang: "'PingFang SC', 'PingFang TC', 'Microsoft YaHei', sans-serif",
  yahei: "'Microsoft YaHei', 'Microsoft YaHei UI', 'PingFang SC', sans-serif",
  sourcehan:
    "'Source Han Sans SC', 'Source Han Sans CN', 'Noto Sans CJK SC', 'PingFang SC', 'Microsoft YaHei', sans-serif",
  sourcehanSerif:
    "'Source Han Serif SC', 'Source Han Serif CN', 'Noto Serif CJK SC', 'Songti SC', 'SimSun', serif",
  serif: "Georgia, 'Times New Roman', 'Songti SC', 'SimSun', serif",
  mono: "'SFMono-Regular', 'JetBrains Mono', Consolas, 'Courier New', monospace",
  rounded: "'Comic Sans MS', 'Yuanti SC', 'PingFang SC', 'Microsoft YaHei', sans-serif",
  kai: "'Kaiti SC', 'STKaiti', 'KaiTi', 'SimSun', serif",
};

export interface ChatListItem {
  chat_type: ChatType;
  chat_id: string;
  name: string;
  chat_name?: string; // 自定义卡片名（重命名覆盖），优先于 name 显示
  avatar_path: string;
  last_message: string;
  last_time: string;
  member_count?: number;
}

export interface SendMessageResult {
  userMessage: ChatMessage;
  aiMessages: ChatMessage[];
  affinityChanges: { role_id: string; change: number; total: number }[];
  totalTokens: number;
}

export interface ChatContextMsg {
  role: SenderType;
  content: string;
}

// 单个人物的聊天统计（token 与消息数）
export interface RoleStat {
  roleId: string;
  roleName: string;
  tokens: number; // 该人物参与对话累计消耗的 token（含单聊与该人物名义的群聊回复）
  messages: number; // 计入该人物的消息条数
}

// ===== 错误日志 =====
// 错误类别：功能错误（界面/交互/本地逻辑异常）、模型错误（AI/生图/ASR/TTS 调用失败）、其他错误（兜底）
export type ErrorCategory = 'functional' | 'model' | 'other';
/** 模型/服务商错误的诊断分类。既可由 HTTP 状态码得出，也可由服务商 detail 覆盖。 */
export type ProviderErrorKind =
  | 'badRequest'
  | 'auth'
  | 'forbidden'
  | 'rateLimit'
  | 'quota'
  | 'serverError'
  | 'network'
  | 'timeout'
  | 'notFound'
  | 'modelNotFound'
  | 'contextLength'
  | 'unknown';
export type ProviderDiagnosisSource = 'detail' | 'status' | 'fallback';
export interface ErrorLogEntry {
  id: number;
  time: string; // ISO 时间戳
  category: ErrorCategory;
  message: string; // 简短错误信息
  detail?: string; // 详细堆栈/上下文
  diagnosisKind?: ProviderErrorKind; // v3.0.28：结构化诊断分类，便于按类型统计
  diagnosisSource?: ProviderDiagnosisSource; // v3.0.28：分类来自 detail / status / fallback
}

// ===== 请求队列（v2.3.46）：主界面贴边排队面板数据结构 =====
export interface QueueItemInfo {
  id: string; // 队列项唯一 id（调序用）
  label: string; // 请求来源标签（主进程硬编码简体中文）
  enqueuedAt: number; // 入队时间戳 ms
  etaMs: number; // 预计发出前的等待毫秒（估算值）
  locked?: boolean; // 队头正在倒计时，锁定不可调序
}
export interface QueueLaneInfo {
  key: string; // 限速键（模型 id）
  modelName: string;
  qps: number;
  intervalMs: number; // 两次请求的最小间隔 60000/qps
  items: QueueItemInfo[];
}
export interface QueueSnapshot {
  lanes: QueueLaneInfo[];
  total: number;
}

// ===== 异步场景生图状态提醒（v2.3.81）=====
// 主进程在 triggerSceneImage 的关键节点广播，渲染端据此显示「正在生图中」内联状态条，
// 并对成功 / 失败给出提醒。仅覆盖异步场景生图，不含手动生图、生视频、朋友圈配图。
export type SceneImageStatus = 'started' | 'success' | 'failed';
export interface SceneImageStatusEvent {
  status: SceneImageStatus;
  chatType: string; // 'single' | 'group'
  chatId: string;
  roleId: string; // 触发本次生图的角色 id。预留字段：渲染端当前未消费，供后续「点状态条定位角色」等扩展
  roleName: string; // AI 名字（单聊=角色名，群聊=群名或'AI'）
  error?: string; // 仅 failed：给用户看的简短原因（v2.3.83 起按码点安全截断，不会切坏 emoji）
  // v2.3.82 起 failed、v2.3.87 起 success 也带此字段。为 true 表示主进程已用提醒卡片告知过本次结果，
  // 渲染端据此跳过站内 Toast，避免「卡片 + Toast」双弹。
  // 仅在卡片**确实会展示**时为 true（两态同口径）：双窗全隐藏（默认放行），
  // 或窗口可见但用户正看着**别的**会话（此时 force=true 强制弹）。
  // 若用户正看着该会话，showNotifyCard 会被窗口可见性拦截、卡片不弹，故为 false，由渲染端弹 Toast。
  // 静默模式下面板一律被拦截，也为 false。
  cardShown?: boolean;
  ts: number; // 事件发出时的 Date.now()
}

// ===== 朋友圈自动配图 / 配视频状态提醒（v2.3.88）=====
// 主进程在「朋友圈自动发动态」流程里为 AI 自动配图 / 配视频的三个关键节点广播，
// 渲染端（MomentsView）据此弹站内 Toast，主进程在用户不在朋友圈页时改用后台提醒卡片。
//
// ⚠️ 为什么不复用 SceneImageStatusEvent：那条通道是**会话维度**的，字段带 chatType/chatId 语义
// （悬浮球未读、点卡片跳会话、渲染端按会话过滤都依赖它），而朋友圈没有「聊天」这个概念，
// 硬塞 chatType='moments' 会让 isViewingChat / pushUnread 等既有语义变得含糊。故另开一条通道。
export type MomentMediaStatus = 'started' | 'success' | 'failed';
export interface MomentMediaStatusEvent {
  status: MomentMediaStatus;
  kind: 'image' | 'video'; // 配图 / 配视频
  roleId: string; // 发动态的角色 id（也用作朋友圈维度的定位键）
  roleName: string; // 角色名，展示用
  error?: string; // 仅 failed：给用户看的简短原因（按码点安全截断）
  // 与 SceneImageStatusEvent.cardShown 同义：为 true 表示主进程已用提醒卡片告知过本次结果，
  // 渲染端据此跳过站内 Toast，避免「卡片 + Toast」双弹。仅在卡片**确实会展示**时为 true。
  cardShown?: boolean;
  ts: number; // 事件发出时的 Date.now()
}

// ===== v3.0.19 可携带备份（一次性口令 + 跨机全量还原）=====
/** 备份容器三态识别：v2(NYENC002) / v1(NYENC001) / 旧明文 zip(PK) / 未知。 */
export type BackupKind = 'v2' | 'v1' | 'zip' | 'unknown';
/** 全量还原目标 key（6 类源 + 1 个采纳主密钥）。 */
export type BackupSourceKey = 'data' | 'skills' | 'proactive' | 'sounds' | 'runtime' | 'master-key';

export interface BackupPeekInfo {
  kind: BackupKind;
  /** v2 读明文头；v1/zip 读 _backup_meta.json；失败为 null。 */
  appVersion: string | null;
  /** v2 = 2；其余 null。 */
  format: number | null;
  /** 文件字节数。 */
  size: number;
}

export interface PortableCreateResult {
  /** 实际写入路径（已过 uniquifyBackupDest）。 */
  path: string;
  /** 24 位 Crockford base32，6 组 ×4，带 '-'；仅此一次返回，不落盘。 */
  passphrase: string;
}

export interface RestoreRequest {
  path: string;
  source: 'drag' | 'settings';
}

// ===== v3.0.31 旧版 ZIP 真解析转换（非改名，字段映射）=====
export interface LegacyProgress {
  done: number;
  total: number;
  current: string;
}

export interface LegacySkippedItem {
  path: string;
  reason: string;
}

export interface LegacyConversionReport {
  /** 成功映射到 v2 容器的文件数。 */
  migratedFiles: number;
  /** 成功映射的文件字节数。 */
  migratedBytes: number;
  /** 有意不迁移 / 旧格式从未收录的数据，逐项列明，禁止静默丢弃。 */
  skipped: LegacySkippedItem[];
  /** 旧 _backup_meta.json 中的 appVersion；无清单为 null。 */
  appVersion: string | null;
}

export interface LegacyConvertResult {
  /** 独立新文件路径（不覆盖原 ZIP）。 */
  path: string;
  /** 一次性口令，仅返回一次，不落盘。 */
  passphrase: string;
  report: LegacyConversionReport;
}

export interface LegacyConvertOptions {
  zipPath: string;
  destPath: string;
  userData: string;
  appVersion: string;
  masterKey?: Buffer;
  onProgress?: (p: LegacyProgress) => void;
}

export interface BackupSource {
  key: BackupSourceKey;
  /** 解包临时目录中的源，或（master-key）解封出的 key Buffer 所在路径。 */
  srcPath: string;
  /** 容器内前缀。 */
  prefix: string;
  /** 还原目标绝对路径。 */
  targetPath: string;
  isDirectory: boolean;
}

// ===== v3.0.31 最大化标题栏拖动还原（一次性状态交接，不新增轮询）=====
export interface MaxDragRestoreRequest {
  /** 抓取点的屏幕坐标（DIP），与 mousemove 的 screenX/screenY 同一坐标系。 */
  screenX: number;
  screenY: number;
  /** 抓取点相对最大化窗口的比例（0~1），用于还原后保持抓取点不跳。 */
  ratioX: number;
  ratioY: number;
}

export interface MaxDragRestoreResult {
  restored: boolean;
  normalBounds?: { x: number; y: number; width: number; height: number };
  workArea?: { x: number; y: number; width: number; height: number };
  /** 还原后第一帧窗口左上角（DIP），已按显示器工作区钳制。 */
  firstFrame?: { x: number; y: number };
}

// ===== v3.0.38 统一 Token 账本契约（唯一真源，独立于 ChatMessage.token_used） =====

/** 记账来源，互斥。total_tokens 为空时不得填 0。 */
export type UsageSource = 'api' | 'gateway_total' | 'estimated' | 'missing' | 'legacy';

export type UsageCategory =
  | 'chat' | 'group_chat' | 'proactive' | 'memory' | 'summary' | 'emotion'
  | 'relationship' | 'title' | 'director' | 'search' | 'tool'
  | 'desktop_pet' | 'comparison' | 'other';

/** 分项 token 语义：cached/reasoning 为子集，绝不重复并入 total_tokens。 */
export interface UsageTokens {
  input_tokens?: number;
  output_tokens?: number;
  cached_input_tokens?: number;      // OpenAI prompt_tokens_details.cached_tokens（input 子集）
  cache_creation_tokens?: number;    // Anthropic（与 input 并列）
  reasoning_tokens?: number;         // output 子集（OpenAI/Gemini thoughts）
  total_tokens?: number;             // 权威总量；缺失留 undefined，严禁 0
}

/** 每条真实 AI 请求的最终账目（PRD 统一数据标准） */
export interface UsageRecord extends UsageTokens {
  usage_id: string;                  // 由 request_id 确定性派生（createHash），唯一键
  request_id: string;                // 幂等键（一次 HTTP 请求一个）
  retry_of?: string;
  attempt: number;
  provider: string;
  model_id: string;
  model_name: string;
  category: UsageCategory;
  conversation_id?: string;
  role_id?: string;                  // ID 快照，删角色不级联
  message_id?: number;               // 仅对话类调用有；内部调用留空
  source: UsageSource;
  usage_available: boolean;
  estimation_method?: string;        // source==='estimated' 时必填
  is_final: boolean;                 // 流式：最后一条 usage 块落定
  stream_interrupted: boolean;
  timestamp: string;                 // ISO 8601 UTC
  raw_usage?: Record<string, number>; // 仅数值白名单，禁止落 prompt/正文
}

/** JSONL 事件（append-only，重放得到当前状态） */
export type LedgerOp = 'record' | 'bind' | 'delete' | 'archive' | 'unarchive';
export interface LedgerEvent {
  op: LedgerOp;
  at: string;
  record?: UsageRecord;              // op=record
  request_id?: string; message_ids?: number[]; // op=bind（多轮工具调用可含多个 id）
  conversation_id?: string;          // op=archive / unarchive / bind 元数据
  role_id?: string;                  // op=bind 元数据（与类图一致；可选增量字段）
  usage_ids?: string[];              // op=delete / bind
}

export interface UsageStatRow { id: string; name: string; tokens: number; calls: number; }
export interface UsageAgg { tokens: number; calls: number; bySource?: Record<UsageSource, UsageAgg>; }
export interface UsageSummary {
  global: UsageAgg;
  byRole: UsageStatRow[];
  byModel: UsageStatRow[];
  byMessage: Record<number, number>;
  bySource: Record<UsageSource, UsageAgg>;
  unattributed: UsageAgg;  // 无 role_id 的内部调用
  archived: UsageAgg;      // 软删聊天
  /** 可选派生字段：归档记录按 model_id 聚合，供 stats:modelUsage 合并展示历史（不计入 global/对账）。 */
  archivedByModel?: UsageStatRow[];
  /** 可选派生字段：无有效 message_id 的内部调用（= unattributed + 有 role_id 但未绑定消息的记录），供 reconcile 独立校验第三恒等式。 */
  internalCalls?: UsageAgg;
}

/** 归一化结果（normalizeUsage 返回；available=false 由上层决定 estimated/missing） */
export interface NormalizedUsage {
  source: 'api' | 'gateway_total' | 'estimated' | 'missing' | 'legacy';
  available: boolean;
  tokens: UsageTokens;
  estimation_method?: string;
  raw_usage: Record<string, number>;
  _derivedTotal?: boolean;   // total_tokens 由分项派生而非权威字段
  total_derived?: boolean;   // 与 _derivedTotal 同义，便于类图消费方读取
}

/** 调用点注入的上下文（main.ts 27 个入口只传它，不直接记账） */
export interface UsageContext {
  category: UsageCategory;
  conversation_id?: string;
  role_id?: string;
  retry_of?: string;
  attempt?: number;
}

/** 统一记账入口入参（仅 ai.ts / migrateUsage.ts 直接调用） */
export interface UsageInput {
  request_id: string;
  retry_of?: string;
  attempt?: number;
  provider: string;
  model_id: string;
  model_name?: string;
  category: UsageCategory;
  conversation_id?: string;
  role_id?: string;
  normalized: NormalizedUsage | null;
  estimation_method?: string;
  stream_interrupted?: boolean;
  is_final?: boolean;
}

/** usage:list / QA 断言的记录筛选条件 */
export interface UsageRecordFilter {
  usage_id?: string;
  request_id?: string;
  conversation_id?: string;
  role_id?: string;
  model_id?: string;
  message_id?: number;
  category?: UsageCategory;
  source?: UsageSource;
  includeArchived?: boolean;
  includeDeleted?: boolean;
}

/** 四视图对账结果：每个恒等式的偏差必须为 0 */
export interface ReconcileResult {
  ok: boolean;
  deltas: Record<string, number>;
}

/** ===== Tooltip 区域与方向类型（v3.0.59）=====
 * TooltipZone：锚点所在 UI 区域，决定 Tooltip 出现方向的优先级
 * TooltipPlacement：Tooltip 最终出现的方向
 */
export type TooltipZone = 'LEFT_NAV' | 'TOP_TOOLBAR' | 'BOTTOM_TOOLBAR' | 'RIGHT_PANEL' | 'DEFAULT';

export type TooltipPlacement = 'top' | 'bottom' | 'left' | 'right';

/** Tooltip 方向优先级配置：按区域确定候选方向的尝试顺序 */
export interface TooltipZonePriority {
  zone: TooltipZone;
  priority: TooltipPlacement[];
}

/** 各区域的 Tooltip 方向优先级 */
export const TOOLTIP_ZONE_PRIORITY: Record<TooltipZone, TooltipPlacement[]> = {
  LEFT_NAV: ['right', 'left', 'top', 'bottom'],
  TOP_TOOLBAR: ['bottom', 'top', 'left', 'right'],
  BOTTOM_TOOLBAR: ['top', 'bottom', 'left', 'right'],
  RIGHT_PANEL: ['left', 'right', 'top', 'bottom'],
  DEFAULT: ['bottom', 'top', 'left', 'right'],
};
