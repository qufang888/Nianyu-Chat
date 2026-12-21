# 现有 API 兼容性基线（升级前冻结快照）

> 用途：用户强调「现有 40+ API 接入配置是必须保护的核心资产」。本文件在**任何改动前**冻结现有请求行为、协议适配、特殊兼容处理与错误判定，作为回归验证的对照基准。
> 基线 commit：`3800ffbf6a3a6765c17328f3e6bcabfa1b6a467a` · 日期 2026-12-21
> 原则：**增量扩展，不删除/覆盖/弱化任何已正常工作的兼容逻辑**。

## 一、协议族与适配器（现状，禁止替换）

| 协议族 | provider 值 | 适配器 | 端点 | 鉴权 |
|---|---|---|---|---|
| OpenAI 兼容 | `openai`/`deepseek`/`openai-compatible`/`local` | `queryOpenAILike` / `streamAI` | `{baseUrl}/chat/completions` | `Authorization: Bearer` |
| Anthropic 原生 | `anthropic` | `queryAnthropic` | `{baseUrl}/v1/messages` | `x-api-key` + `anthropic-version: 2023-06-01` |
| Anthropic 兼容 | `anthropic-compatible` | 同上（`isAnthropicLike`） | 同上 | 同上 |
| Gemini 原生 | `gemini` | `queryGemini` / `streamGemini` | `{baseUrl}/models/{model}:generateContent`（流式 `:streamGenerateContent?alt=sse`） | `x-goog-api-key` |

**红线**：三协议族现有分支（`queryAI` 中 `isAnthropicLike`→`queryAnthropic`、`gemini`→`queryGemini`、其余→`queryOpenAILike`）必须原样保留；新增供应商走协议族归类，不新增协议分支泛滥。

## 二、必须保护的特殊兼容处理（逐条冻结）

| # | 位置 | 现有行为 | 保护要求 |
|---|---|---|---|
| 1 | `applyDeepThink` ai.ts:69 | 仅 OpenAI 兼容、全局档位非 off、且 `cfg.supportsReasoning` 时写 `body.reasoning_effort` | 不得改为对所有供应商下发 |
| 2 | `applyCustomParams` ai.ts:77 | 合并模型自定义 JSON 到 body，保护 `messages/model/stream` 不被覆盖；非法 JSON 抛明确错误 | 保护键集合与错误语义不变 |
| 3 | `applySamplingParams` ai.ts:100 | `temperature` 缺省兜底 1.0；`top_p/top_k/frequency_penalty/presence_penalty` undefined 时**完全不写**（0 是有效值，`!== undefined` 判断） | 兜底语义与"不写字段"行为不变 |
| 4 | `applyCustomHeaders` ai.ts:110 | 用 `parseCustomHeaders` 解析，覆盖同名头（可覆盖 Authorization） | 主/渲染共用解析规则不变 |
| 5 | `toAnthropicContent` ai.ts:116 | 图片 data URL → Anthropic base64 source，jpg→jpeg | 不变 |
| 6 | `joinUrl` ai.ts:136 | 清理尾部斜杠，避免 `//` | 不变 |
| 7 | Gemini body ai.ts:354 | 自定义 Body 合并到 body 顶层（**不进 generationConfig**），向后兼容 | 不变 |
| 8 | Gemini headers ai.ts:373 | `x-goog-api-key` | 不变 |
| 9 | `streamAI` ai.ts:575 | OpenAI 流式带 `stream:true` + `stream_options:{include_usage:true}`；Gemini 走独立 SSE；Anthropic 不在此实现 | 流式字段与分支不变 |
| 10 | Anthropic 重组响应 ai.ts:712-753 | Anthropic 规范头；兼容部分网关把思维链放顶层 `reasoning` 字段 | 兼容逻辑保留 |
| 11 | `fetchModels` ai.ts:767 | 端点归一（剥完整 `/audio/speech` 再拼 `/models`）；Gemini GET /models 剥 `models/` 前缀；Anthropic 带 version 头 | 归一与前缀处理保留 |
| 12 | `capFromStatus` ai.ts:1029 | 2xx 空正文→null；400/415/422→false；401/429/5xx/网络→null | 三态语义不变 |
| 13 | `fetchModelContextWindow` ai.ts:1046 | Anthropic/Gemini/OpenAI `/models` best-effort，读不到 null | 不变 |
| 14 | 流式探针 ai.ts:1076 | 2xx+SSE+data 帧→true；2xx 普通 JSON→false；400/415/422→false | 不变 |
| 15 | `detectCapabilities` 工具探针 ai.ts:1223 | 带 `tool_choice:'auto'` 被拒时补测「不带 tool_choice」，避免误判 | 补测逻辑保留 |
| 16 | 推理探针 ai.ts:1254 | `reasoning_effort`/`thinking.budget_tokens`/`enable_thinking` 三写法**分别探测、任一接受即支持**（避免严格网关整体 400 误判） | 分别探测策略保留 |
| 17 | NSFW 探针 ai.ts:1280 | 2xx 语义判定；400/415/422→false；其余 null；一键全检测默认关闭 | 费用/副作用谨慎策略保留 |
| 18 | `splitThink` ai.ts:158 | `<think>` 剥离，未闭合兼容 | 不变 |
| 19 | 思维链字段集 ai.ts:190 | delta/message 标准字段不算思维链 | 不变 |
| 20 | `queryAI` 错误分类 ai.ts:247 | 无 API Key（非 openai-compatible/local）返回 `noApiKey`；`ModelApiError` 结构化；异常 `exception` | 错误码与结构化不变 |
| 21 | 120s 超时 + parentSignal abort ai.ts:256 | AbortController 统一超时与外部取消 | 不变 |
| 22 | Provider 默认配置 `PROVIDER_DEFAULTS` | 各 provider 的默认 baseUrl/端点 | 不删不改现有值 |

## 三、能力字段（现状，向后兼容扩展）
- ModelConfig：`supportsImages / supportsReasoning / supportsTools / supportsJson / supportsStream / supportsNsfw / lastDetectedAt / maxContext / qps / customParams / customHeaders / groupIds / tags`。
- CapabilityProbeResult：6 维 `boolean|null` + `ok/message/maxContext/undetected`。
- **升级约束**：只追加可选字段，旧字段语义与默认值零变化；旧配置无新字段时走继承/未知，不报错。

## 四、请求构建行为基线（回归对照）
- OpenAI 兼容 body：`model/messages/stream(/stream_options)` + 采样参数 + 深度思考 + 自定义参数（保护三键）。
- Anthropic body：`model/messages(content blocks)/max_tokens/system` + 采样参数 + 自定义头 + 自定义 body。
- Gemini body：`systemInstruction/contents/generationConfig` + 自定义 body 顶层合并。
- 多模态：OpenAI `image_url` parts / Anthropic base64 image / Gemini `inline_data`。
- 工具调用：OpenAI `tools/tool_choice`；MCP 多轮 `MCP_TOOL_ROUNDS=3`。

## 五、回归验证清单（升级后逐条对照）
- [ ] 三协议族请求体字段与基线一致（模拟响应断言）
- [ ] 22 条特殊兼容处理逐条保留（行为级断言）
- [ ] OpenAI 兼容供应商（deepseek/openai-compatible/local）参数下发不变
- [ ] 流式响应解析（SSE data 帧 / usage / 思维链）不变
- [ ] 工具调用多轮与错误分类不变
- [ ] 能力探针 6 维三态与 `capFromStatus` 语义不变
- [ ] 旧配置（无新字段）加载与调用正常

## 六、需真实 API Key 验证的接口（无法本地验证，明确标注）
- 各国内主流服务商真实端点鉴权与参数接受度
- 聚合平台/中转站的自定义协议差异
- 音频/视频/文件/生图/Embedding 等有副作用能力的真实返回

> 说明：上述接口本次仅做**协议符合性模拟测试**，不宣称已真实调用验证。
