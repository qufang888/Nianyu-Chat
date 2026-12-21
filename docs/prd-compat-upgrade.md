# 增量 PRD · Nianyu 全链路模型与供应商兼容性升级 + 角色级主动行为配置与独立模型路由

> 项目：念语 Nianyu-Chat · Electron + React + TS + Vite · v3.0.29（基线 commit `3800ffb`）
> 作者：许清楚（PM） · 日期：2026-12-21 · 语言：中文
> 性质：**增量 PRD**。不重造既有结构，只定义"在现有代码上扩展什么、怎么验收"。基线事实见 `docs/progress-compat-upgrade.md`，代码事实已复核：`electron/ai.ts`、`electron/activeBehaviors.ts`、`electron/activeBehaviorRuntime.ts`、`src/types.ts`、`src/components/Settings.tsx`、`src/i18n/translations.ts`。

---

## ① 目标范围

### 1.1 产品定义
- **Product Goal 1（兼容性）**：扩大供应商/协议覆盖面，让 OpenAI 兼容、Anthropic Messages 及兼容、Gemini 及兼容、国内主流、聚合/中转/自定义端点都能接入且"按各自协议正确处理"，不硬套统一格式。
- **Product Goal 2（能力可信）**：把能力探针从"6 维三态 + 部分协议全 null"升级为"多维四态 + 可解释 + 三层能力分离"，并把结果贯穿聊天/工具/多模态/生图/NHPP 判定全链路；未知绝不冒充支持。
- **Product Goal 3（角色自主）**：让每个角色的三类主动生活行为（场景生图 / 朋友圈 / 随机事件）可独立配置、可独立选模型、真正参与 NHPP 计算，改配置即时生效，且全程复用现有 QPS 队列与模型管理，不复制、不绕过、不污染调度状态。

### 1.2 原始需求复述（九大条 + 第九条 9.1–9.8）
1. **核心目标**：扩模型/供应商范围、协议兼容、探针准确、能力传递到聊天/工具/多模态/生图、保护现有功能。
2. **探针（最高优先级）**：覆盖文本/长上下文/多轮/流式、系统提示词/结构化输出/JSON Mode/JSON Schema、Function/Tool/多工具/并行工具、图片/多图/高清、音频（输入/ASR/理解/输出/TTS/实时语音）、视频（输入/理解/连续帧）、文件（输入/PDF/文档解析）、推理（Reasoning/Effort/思考摘要）、生图（生成/编辑/变体）、Embedding/向量/Rerank 等；四态（支持/不支持/未知/暂不可检测）；实测+元数据+官方接口而非看名字；区分模型能力/供应商开放/当前配置可调；处理同模型不同网关差异；兼容别名/版本/不规范 ID；失败分类；轻量检测+超时/取消/重试/缓存/频率控制；费用副作用谨慎；结果可解释；未知保留未知；统一存储读取更新传递；配置变化刷新缓存；失败降级。
3. **扩大供应商/协议**：OpenAI 兼容各实现、Anthropic Messages 及兼容、Gemini 及兼容、国内/国际主流、聚合/中转/自定义 baseURL+Key+Model；差异独立处理。
4. **实际功能兼容**：聊天/流式、工具/MCP/Skills/多步工具、多模态、生图、JSON 结构化、上下文限制、NHPP 主动行为 AI 判定、角色/记忆/朋友圈/日记；不支持能力降级/提示/隐藏入口。
5. **参数兼容**：temperature/top_p/top_k、max_tokens 三变体、stop/penalty、seed/response_format、reasoning_effort/thinking_budget、流式/工具/多模态参数；按协议能力映射过滤，不无条件下发。
6. **测试**：协议请求构建、响应/流式/异常解析、探针结果、同模型不同供应商差异、未知/自定义、失败场景、切换缓存刷新、工具/多模态/生图链路、旧兼容回归；真实断言，模拟响应标注。
7. **约束**：先读代码；复用不重写；不删已有供应商/映射/配置/能力字段；不破坏配置数据；新字段兼容迁移；不硬编码名字判据；未知不当支持；不吞异常造假；适配逻辑清晰；不牺牲正确性。
8. **交付**：架构分析、新增供应商/协议/模型、探针维度对比、检测机制与未知处理、修改文件、测试结果、遗留、需真实 API 验证项、旧配置回归。
9. **重点正式交付（不得留遗留）**：9.1 角色级主动行为配置完整落地；9.2 主动行为模型选择与独立路由；9.3 与能力探针深度联动；9.4 NHPP 与角色级协同；9.5 QPS/成本/异常；9.6 配置 UI；9.7 12 项测试；9.8 八条红线。

### 1.3 范围边界
- **In Scope**：①②⑥⑦⑨ 全部；③ 以"协议适配层扩展"落地（具体新增预置供应商清单由架构师定，但至少覆盖三类协议族 + 自定义）；⑧ 由各角色分头交付文档汇总。
- **Out of Scope（本增量不做）**：聊天主动消息 NHPP（`proactive.ts`）的调度算法零改动；冻结区三文件（`ChatWindow.tsx`/`MiniChat.tsx`/`App.tsx`）非必要不改；不为探针新增独立网络栈（复用现有 fetch + enqueueAndWait 口径）。

### 1.4 关键现状事实（复核结论）
| 事实 | 位置 | 对增量的约束 |
|---|---|---|
| `CapabilityProbeResult`：6 维 `boolean\|null` + `maxContext` + `undetected[]` | `electron/ai.ts:885` | 向后兼容扩展，不新建结构 |
| `ProbeOptions` 6 个可选布尔 | `src/types.ts:125` | 扩展为"维度开关 + scope 档位" |
| Anthropic-like / Gemini 早退，能力全 null | `electron/ai.ts:1171/1187` | 改"尽力探测"，逐维度原生格式尝试 |
| Provider 7 个，三协议适配器 | `src/types.ts:11`、`ai.ts` | 新增供应商走协议族适配，不新增协议分支泛滥 |
| ModelConfig 能力字段 + lastDetectedAt + qps + 参数 | `src/types.ts:14-58` | 新能力字段可选追加，旧字段语义不变 |
| `activeBehaviorRoles` 仅 6 字段、无 UI/运行时/路由 | `src/types.ts:1102` | 原地扩展，undefined=继承 |
| `behaviorEnabled()/activeBehaviorActivity()` 已读角色覆盖 | `electron/activeBehaviors.ts:189/203` | 复用同一继承语义，避免两套判定 |
| 三行为各独立 tuning/store，冷却/上限/去重已实现 | `activeBehaviors.ts:28-78`、`activeBehaviorRuntime.ts` | 角色级参数折算进 tuning，不新建调度器 |
| 三行为模型统一 `getDefaultModelConfig(settings) \|\| resolveRoleModel(role)` | `main.ts:2323/2333/2403/2607` | 集中替换为解析器，散点清零 |
| 冻结区三闸门白名单 | allow3026→3027→3029→3031 惯例 | 非必要不改；必须改则显式扩展白名单 |
| i18n：zh/en 基准在 `translations.ts`，8 语言在 `locales/*.json`，缺键回退 zh | `src/i18n/translations.ts:1-47` | 新键同步 zh+en+8 locale，纳入设置搜索索引 |

---

## ② 关键决策（7 点，逐条结论 + 理由）

### 决策 1 · 能力探针扩展方式
**结论：向后兼容扩展现有 `CapabilityProbeResult`，不新建独立结构。**
- **结构**：保留全部现有字段（`ok/message/6维/maxContext/undetected`）语义不变；新增可选字段——各新维度 `supportsXxx?: boolean | null`，以及统一元信息 `meta?: Record<CapabilityKey, CapabilityMeta>`（`CapabilityMeta = { state: CapState; source: 'measured'|'metadata'|'declared'|'interface-check'|'none'; confidence: 'high'|'medium'|'low'; reason?: string; detail?: string }`）。
- **分批（控成本/副作用）**：
  - **A 批 · 基础**（连通性、上下文窗口、文本/多轮、流式）：1–2 个轻量请求，默认跑。
  - **B 批 · 常规**（图片输入、工具/多工具/并行、JSON Mode/Schema、推理/Effort/思考摘要、系统提示词）：各 1 个极小请求，默认跑，可按维度关闭。
  - **C 批 · 深度/有副作用**（音频 ASR/TTS/实时语音、视频理解/连续帧、文件/PDF 解析、生图/编辑/变体、Embedding/Rerank）：默认**不跑**，UI 需显式"深度检测"并说明费用/副作用后才跑；单项失败不阻断其他项。
- **探测机制**：`ProbeOptions` 扩展 `scope: 'quick'|'standard'|'deep'` + 各维度布尔开关（未传=按 scope 默认）；实测优先，失败按 `capFromStatus` 分类（2xx/400/401/429/5xx），超时 `AbortController` + 单维超时 + 总预算；取消信号贯穿批次。
- **缓存/节流**：缓存键 = `{provider, model, modelId, baseUrl, protocol, apiKey 指纹}`；维度级结果合并（新探测只覆盖本次实际测过的维度，其余沿用旧值）；TTL + 手动"重新检测"强制刷新；同一配置并发探测去重。
- **Anthropic/Gemini 早退改"尽力探测"**：取消整体早退。逐维度用各自原生格式尝试（Anthropic `messages` + `tools`/`image`/`thinking`；Gemini `generateContent` + `tools`/`inline_data`/`responseMimeType`/`thinkingConfig`）；能测则测，测不了标 `state='not-testable'` + `undetected` + `reason`，不再一律 null。Gemini/Anthropic 的流式按实际实现判定，不再硬编码。

**理由**：新建独立结构会导致 `ai.ts`、`Settings.tsx`、`ipc.ts`、`preload.ts` 全部双轨维护 + 迁移风险，违背"复用不重写、不破坏旧配置"；向后兼容扩展切面最小、旧调用方零改动。分批 + 按需 + 缓存解决"一次探测过多昂贵请求"与费用副作用问题。

### 决策 2 · 四态语义与三层能力
**结论：四态 = `boolean|null` 三值 + 新增 `state` 字段表达第四态；并新增三个正交层字段。**
- **映射**：
  | 四态 | 存储表达 | 说明 |
  |---|---|---|
  | 支持 | 值 `true` + `state='supported'` | 实测/元数据确认 |
  | 不支持 | 值 `false` + `state='unsupported'` | 实测确认或接口明确拒绝 |
  | 未知 | 值 `null` + `state='unknown'` | 超时/鉴权/额度/未跑，保留用户手动值 |
  | 暂不可检测 | 值 `null` + `state='not-testable'` | 当前接口/app 无探测手段 |
- **三层分离**（`CapabilityMeta` 内三字段，各用四态）：`modelCapability`（模型本身具备）/ `interfaceExposure`（供应商或网关是否开放该接口）/ `configTunable`（当前 Key/端点/参数是否允许调用）。UI 显示"综合态" = 三层取最保守：任一 `unsupported`→不支持；任一 `unknown/not-testable`→未知/暂不可检测；全 supported→支持。
- **判定来源优先级**：实测 > 官方元数据（`/models` 等）> 显式声明/映射 > 名字或厂商标签（仅作 `hint`，**绝不作为支持依据**）。
- **失败分类入 `reason`**：网络 / 鉴权 / 额度 / 参数不兼容 / 接口未开放 / 模型不支持，与现有 `ProviderErrorKind`（`src/types.ts:1738`）对齐复用。

**理由**：`boolean|null` 仅三态，第四态必须靠扩展字段；三层分离才能解释"同模型不同网关/版本能力不同"，也是 9.3"区分模型/供应商/配置三层能力"的落地方式。

### 决策 3 · 角色级配置数据模型
**结论：原地扩展 `AppSettings.activeBehaviorRoles[roleId]`，沿用 `undefined=继承` 语义。**
- **字段（每类行为 `sceneImage`/`moment`/`randomEvent` 各一组，键名与 AppSettings 全局字段 camelCase 对齐）**：
  - `enabled?: boolean`（显式 `false` 关闭，`undefined` 继承全局）
  - `activity?: number`（0~1 主动程度，`undefined` 继承）
  - `frequency?: 'low'|'normal'|'high' | number`（频率档位/倍率，折算进 NHPP 基线强度）
  - `cooldownMin?: number`（冷却分钟，折算进 `cooldownMs`）
  - `dailyLimit?: number`（每日上限，0=无限）
  - `model?: { mode: 'inherit'|'systemDefault'|'custom'; modelId?: string }`（见决策 4）
- **继承语义**：字段缺省（`undefined`）= 继承全局；显式值 = 覆盖。"一键恢复继承"= **删除该键**（不是写回全局当前值），从而全局后续修改仍能影响该角色。
- **折算进 NHPP**：`resolveTuning(kind, settings, roleId)` 已接收 roleId（现状），在其内把角色级 `activity/frequency/cooldownMin/dailyLimit` 折算为 `BehaviorTuning`（`baselineDay/Night × activityScale × frequency倍率`、`cooldownMs`、`dailyLimit`），三类行为互不污染。
- **生命周期联动（按 roleId 稳定键）**：
  - 删除角色 → `delete activeBehaviorRoles[roleId]`；
  - 复制角色 → 深拷贝源角色条目到新 roleId；
  - 重命名 → roleId 不变，配置自然跟随（**以 ID 为键，不以 name 为键**）；
  - 导入/导出 → `activeBehaviorRoles` 随 settings 整体导出；导入后按"现存 roleId 集合"清理孤儿键，避免数据污染。
- **旧数据迁移**：现有 6 字段（enabled/activity）保留；新字段全可选；hydrate 逐字段合并，坏值退化为 `undefined`（=继承），不丢任何旧键。

**理由**：与 `behaviorEnabled()/activeBehaviorActivity()` 现有读取逻辑（显式值优先、缺省回退全局）完全同构，改动最小；roleId 键保证复制/重命名/删除安全；不重启生效由"每次触发调用 `dm.getSettings()` 实时读"天然保证。

### 决策 4 · 主动行为模型选择与独立路由
**结论：新增全局 `activeBehaviorModels` + 角色级可覆盖 + 单一解析器 + 明确降级链。**
- **全局结构**：`activeBehaviorModels: Record<'sceneImage'|'moment'|'randomEvent', { mode: 'systemDefault'|'custom'; modelId?: string }>`（默认三行为均 `systemDefault`）。
- **角色级覆盖**：`activeBehaviorRoles[roleId].<行为>.model`（结构同上，`mode` 增 `'inherit'`）。
- **解析优先级**（单一函数 `resolveBehaviorModel(kind, settings, roleId)`）：
  1. 角色 `custom` → 角色指定 modelId
  2. 角色 `systemDefault` → 系统默认模型
  3. 角色 `inherit`/缺省 → 全局 `custom`（全局指定 modelId）
  4. 全局 `systemDefault`/缺省 → 系统默认模型（`getDefaultModelConfig`）
  5. 兜底 → `resolveRoleModel(role)`（角色绑定模型）
- **降级链**：指定模型删除/禁用/不可访问/能力不匹配 → 回退全局默认 → 回退角色绑定模型 → 仍不可用则**记录原因 + 安全跳过**（返回 `insufficient`，写判定日志），绝不硬编码造模型、绝不伪造成功。
- **复用模型管理**：`modelId` 引用 `settings.models[].id`；UI 下拉从现有模型列表生成，展示 `供应商 · 名称（模型ID）` 防同名混淆；模型增删/禁用触发引用校验，UI 标注"已失效"并提示改选；不复制模型配置。
- **QPS 不绕过**：所有主动行为调用继续走现有 `enqueueAndWait(cfg.id, cfg.qps, label)`（现状 `main.ts:2415` 等），探针请求同样纳入队列/节流口径。
- **调用点收敛**：`main.ts` 的 `abSceneJudge:2323`、`abMomentGenerate:2333`、`abEventJudge:2403`、`triggerSceneImage:2607`、随机事件生成 `4882` 等散点统一改为调用解析器，散点清零。

**理由**：单解析器集中优先级便于测试与降级一致性；复用 `settings.models` 避免两份配置漂移；保留 `resolveRoleModel` 兜底兼容旧行为。

### 决策 5 · 能力探针与模型选择 UI 联动
**结论：UI 展示三层能力 + 探针状态；按行为设能力门槛；未知允许"知情选择"但不宣称支持。**
- **选择界面**：每个候选项展示 `供应商 · 名称（模型ID）` + 探针综合态徽标 + 来源/可信度/上次检测时间 + 兼容提示（tooltip 展示 `reason`）。
- **能力门槛**：
  - 场景生图判定若依赖图片理解 → 要求 `interfaceExposure(imageInput)=supported` **且** `modelCapability=supported`；不满足则**阻止该配置**并给"已验证替代"（如改用纯文本启发式判定）；
  - 朋友圈/随机事件判定要求文本理解/结构化输出（JSON Mode 或 Tool）能力；`unknown` 时允许"知情选择"（需用户勾选确认），并在日志标记。
- **未知处理**：`unknown`/`not-testable` 一律显示"未知/暂不可检测"，绝不显示"支持"；能力/供应商/API/baseUrl/协议变化 → 缓存失效 + UI 提示"需重新评估"，不自动放行。
- **降级**：运行时发现能力不匹配 → 走决策 4 降级链；入口层按 9.6 提示/隐藏，不静默失败。

**理由**：把"模型具备"与"当前可用"分开显示，才能满足 9.3 三层区分；"知情选择"兼顾未知场景的可用性且不造假。

### 决策 6 · 阶段划分与验收（11 阶段 / 7 大阶段映射）
> 采用 11 个实施阶段（覆盖 team-lead 的"十一阶段要求"），归并为进度记录的 7 大阶段。每阶段有局部验证点，阶段 11 做最终整体验收。各角色职责：**PM**=阶段 1/10/11 文档与验收清单；**架构师**=阶段 2-9 设计与任务分解；**工程师**=阶段 2-10 实现；**QA**=每阶段局部验证 + 阶段 11 全量。

| # | 阶段（大阶段） | 主要产出 | 负责 | 局部验证点（完成定义） |
|---|---|---|---|---|
| 1 | 基线审计+进度记录（P1） | 基线 commit/status/build、进度表 | team-lead/PM | ✅ 已完成 |
| 2 | 数据模型与迁移层（P4 前置） | types 新字段、hydrate 兼容、导出导入清理 | 架构/工程 | 旧 settings 载入无丢字段；新字段缺省=继承；删除/复制/重命名联动断言 |
| 3 | 能力探针扩展（P2） | 四维态字段、meta、分批 scope、Anthropic/Gemini 尽力探测、缓存 | 架构/工程 | 探针单测：四态、失败分类、批次隔离、缓存键变化刷新、早退协议可测维度非 null |
| 4 | 供应商/协议适配（P2） | 协议族扩展、自定义端点、参数映射 | 架构/工程 | 三协议请求体构建断言；同模型不同 baseUrl 差异；旧供应商回归 |
| 5 | 能力接入业务链（P3） | 聊天/工具/多模态/生图门控读能力；不支持降级 | 工程 | 各链路能力门控断言；不支持能力被隐藏/提示；旧功能不破坏 |
| 6 | 参数兼容映射（P3） | 参数按协议能力过滤/转换，不无条件下发 | 工程 | 请求体参数白名单断言；reasoning/thinking 变体；旧参数回归 |
| 7 | 角色级配置落地（P4） | 角色级 UI（集中配置）+ 运行时生效 + 即时生效 | 工程 | 全局/角色覆盖/继承/恢复继承；多角色隔离；不重启生效 |
| 8 | 模型路由与降级（P4） | 全局 activeBehaviorModels + 解析器 + 降级链 | 工程 | 三行为分别选模型；默认 vs 指定；切换/删除/失效降级断言 |
| 9 | NHPP 协同 + QPS/成本/异常（P4） | 角色级 tuning 折算、QPS 复用、日志 | 工程/QA | 三行为冷却/上限/去重/程度；并发/超时/额度；防轰炸；未走独立队列断言 |
| 10 | UI/i18n/搜索/指南集成（P5） | 设置搜索索引、指南、10 语言键、文档 | PM/工程 | 新控件可被设置搜索命中；i18n 无裸键；文档九项交付齐全 |
| 11 | 全量回归+build+整体验收（P6） | 回归、typecheck、12 项测试、红线检查 | QA/PM/team-lead | 见 3.3 最终验收清单；冻结区白名单合规；diff 安全检查 |

**最终整体验收清单（阶段 11 全过才算完成）**：
1. 九大条逐条有实现证据与测试断言；2. 9.1–9.8 八条红线逐条反证通过（无"只有数据结构无 UI/运行时""只用默认模型""三行为不能分别选模型""角色不能覆盖全局""模型选择不查探针""改配置要重启""绕过 QPS""删除复制迁移数据污染""只前端展示后端旧配置"）；3. 探针四态 + 三层能力 + 可解释结果在 UI 与数据层一致；4. 能力接入聊天/工具/多模态/生图/NHPP 全链路；5. 12 项测试（3.2 表 B）真实断言通过，模拟响应已标注；6. 旧配置回归无数据丢失，冻结区改动白名单合规；7. build + typecheck exit 0；8. 需真实 API 验证项单列清单（不强称已验证）；9. `docs/progress-compat-upgrade.md` 每阶段状态与局部验证结果已更新。

### 决策 7 · 风险与红线控制
| 风险 | 控制措施 |
|---|---|
| 冻结区三文件被误改 | 优先把 UI/逻辑放 `Settings.tsx`/`RoleEditor.tsx`/新模块；确需改 `ChatWindow/MiniChat/App.tsx` 则按 allow3026→3027→3029→3031 惯例显式扩展白名单并在 PR 说明 |
| 旧配置迁移破坏数据 | 新字段全可选 + 逐字段 hydrate + 坏值退化继承；导入按 roleId 清孤儿；回归用例覆盖旧 settings |
| 探针成本/副作用 | 分批 scope + C 批默认关 + 缓存 TTL + 并发去重 + 单维超时 + 总预算 + 取消 |
| QPS 绕过 | 所有主动行为与探针请求统一 `enqueueAndWait`；禁止新建队列/直连 fetch 绕过 |
| 未知冒充支持 | 名字/厂商标签仅 `hint`；`unknown/not-testable` 绝不写 `true`；UI 显式"未知" |
| 吞异常造假 | 失败分类写 `reason` + 判定日志 + 错误日志；降级链逐步记录，最终安全跳过 |
| 命名映射隐患（复核发现） | `BehaviorKind='scene_image'/'random_event'` 与 `AppSettings.sceneImageEnabled/randomEventEnabled` 命名不一致，现有 `${kind}Enabled` 模板可能取错键；架构师须在阶段 2 核对并统一映射表（见 ⑥ 待明确事项 U1） |

---

## ③ 用户故事 / 验收映射表

### 3.1 核心用户故事（Product Goals 展开）
- **US1**：作为**模型配置者**，我想一次性检测模型的多维能力并看到"测了什么/如何判断/结果/失败原因"，以便放心决定模型用途，而不会被"名字像支持"误导。
- **US2**：作为**使用国内/中转/自定义端点的用户**，我想让念语按各家协议正确发请求，以便在同一个 App 里混用多个供应商。
- **US3**：作为**角色扮演用户**，我想为每个角色的场景生图/朋友圈/随机事件分别开关、调主动程度和冷却上限，以便角色有各自的生活节奏而不刷屏。
- **US4**：作为**精打细算的用户**，我想为三类主动行为分别指定便宜/强的模型，并在模型失效时自动回退，以便控成本又不中断体验。
- **US5**：作为**注重隐私与稳定的人**，我想看到每个配置项是"全局继承"还是"角色覆盖"、实际生效哪个模型与探针状态，以便一键恢复继承且改完立即生效。

### 3.2 验收映射表（覆盖九大条 + 9.1–9.8 + 补充要求）

**表 A · 九大条映射**

| 用户条 | 用户故事 | 可验收交付 | 需求 ID | 阶段 |
|---|---|---|---|---|
| 一 核心目标 | US1/US2/US3 | 供应商/协议扩展 + 探针升级 + 能力贯穿 + 旧功能不破坏 | R1.1–R1.4 | 2–6 |
| 二 探针（最高） | US1 | 四态+多维+三层+可解释+分批缓存+尽力探测+失败分类 | R2.1–R2.9 | 3 |
| 三 供应商/协议 | US2 | 三协议族 + 自定义端点 + 差异独立适配 | R3.1–R3.3 | 4 |
| 四 功能兼容 | US3/US5 | 聊天/工具/多模态/生图/JSON/NHPP/角色链路门控与降级 | R4.1–R4.6 | 5 |
| 五 参数兼容 | US2 | 参数按协议能力映射过滤转换 | R5.1–R5.3 | 6 |
| 六 测试 | QA | 协议/响应/流式/异常/探针/差异/未知/失败/缓存/链路/回归断言 | R6.1–R6.3 | 3–11 |
| 七 约束 | 全体 | 复用不重写、不删旧字段、迁移安全、名字不作判据、不造假 | R7.1–R7.5 | 全阶段 |
| 八 交付 | PM/各角色 | 九项交付文档齐全 | R8.1 | 1/10/11 |
| 九 重点 | US3/US4/US5 | 见下表 B（9.1–9.8） | R9.x | 7–11 |

**表 B · 第九条 9.1–9.8 映射**

| 子条 | 可验收交付（必须真实断言） | 需求 ID | 对应 QA 测试（表 C） |
|---|---|---|---|
| 9.1 角色级配置完整落地 | 每角色三行为独立开关/程度/频率/冷却/上限；继承=undefined，覆盖=显式值；恢复继承=删键；删除/复制/重命名/导入导出联动；改配置即时生效；真正参与 NHPP | R9.1.1–R9.1.6 | T1/T2/T3/T11 |
| 9.2 独立模型路由 | 全局 activeBehaviorModels + 角色覆盖；优先级解析器；失效降级到全局/角色模型再安全跳过；复用 models 不复制 | R9.2.1–R9.2.4 | T4/T5/T6 |
| 9.3 探针联动 | UI 展示三层能力与探针状态；多 multimodal 门槛阻止/替代；未知知情选择；能力变化重评 | R9.3.1–R9.3.4 | T7/T8 |
| 9.4 NHPP 协同 | 角色独立 tuning/状态不串；三行为独立调度；角色程度影响强度；冷却/上限/去重入调度；全局协调防轰炸；重启不补发 | R9.4.1–R9.4.5 | T3/T9/T12 |
| 9.5 QPS/成本/异常 | 复用 enqueueAndWait；不重复请求；并发/限流/超时/额度处理；失败按降级决定；不无限重试；轻量/缓存/去重；日志分角色/行为/模型/供应商/结果/原因/耗时 | R9.5.1–R9.5.5 | T9/T10 |
| 9.6 配置 UI | 全局默认 + 角色继承/覆盖集中配置；显示来源与实际生效模型/探针状态；不可用/降级提示；一键恢复继承；纳入搜索/指南/i18n | R9.6.1–R9.6.4 | T1/T7/T10 |
| 9.7 12 项测试 | 见下表 C，真实业务逻辑断言、模拟响应标注 | R9.7 | T1–T12 |
| 9.8 红线 | 八条红线逐条反证（见决策 6 清单第 2 项） | R9.8 | T1–T12 + diff 审查 |

**表 C · 9.7 规定的 12 项测试（QA 直接执行）**

| ID | 测试项 | 断言要点（真实逻辑，非字符串检查） |
|---|---|---|
| T1 | 全局/角色覆盖/继承/恢复继承 | 缺省字段取全局；显式值覆盖；删键后重新继承且随全局变化 |
| T2 | 多角色隔离 | 角色 A 改配置不影响角色 B 的 tuning/状态/日志 |
| T3 | 全局改继承更新、覆盖不变 | 改全局后继承角色生效值变化，覆盖角色保持自身值 |
| T4 | 三行为分别指定模型 | 三行为解析器返回三个不同 modelId，且各自走各自模型 |
| T5 | 默认 vs 指定 | mode=systemDefault 与 custom 解析结果不同且符合优先级 |
| T6 | 切换/删除/失效 | 指定模型删除/禁用/不可达 → 回退链生效并写原因；全失效→安全跳过 |
| T7 | 探针联动 | 选模型时读取探针状态；能力不足被阻止或给替代；未知允许知情选择 |
| T8 | 多模态不足提示/阻止/降级 | 图片输入能力不支持时场景生图配置被阻止/降级且不宣称支持 |
| T9 | QPS/并发/超时/额度/失败 | 请求经 enqueueAndWait；无重复请求；超时/额度分类；不无限重试不阻塞主循环 |
| T10 | 重启/角色删除复制/旧数据迁移 | 调度状态恢复不补发；删除清键、复制深拷贝；旧 settings 无丢失 |
| T11 | 多角色协调防轰炸 | 全局 gap 跨角色生效，高优先级可挤低优先级，与聊天主动消息协调 |
| T12 | 三行为冷却/上限/去重/程度 | 三套 tuning 独立；activity/frequency 改变 NHPP 强度；冷却/上限/去重生效 |

**表 D · 补充十一阶段要求映射**（即决策 6 的 11 阶段，逐条有局部验证点，最终统一验收；不延期任何已列范围功能）

| 阶段 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 验收映射 | ✅ | 表A七/T10 | 表A二/T7/T8 | 表A三/T6 | 表A四/T8 | 表A五 | 9.1/T1-T3 | 9.2/T4-T6 | 9.4-9.5/T9/T11/T12 | 9.6/表A八 | 全部 + 红线 |

---

## ④ 需求池（P0 必做 / P1 应做 / P2 可做）

> 用户明确要求"不得延期任何已列范围功能"，故 **P0 覆盖全部九大条与 9.1–9.8**；P1/P2 仅列非用户明确要求、可后置的增强项。

### P0 · Must have
- **R1.1–R1.4** 供应商/协议扩展、探针升级、能力贯穿、旧功能保护（对应用户一）。
- **R2.1–R2.9** 探针多维 + 四态 + 三层 + 可解释 + 实测优先 + 失败分类 + 分批缓存取消 + 变化刷新 + 降级 + 未知保留 + 统一存储读取更新传递。
- **R3.1–R3.3** OpenAI 兼容 / Anthropic Messages 及兼容 / Gemini 及兼容 / 国内主流 / 聚合中转 / 自定义 baseURL+Key+Model，差异独立适配。
- **R4.1–R4.6** 聊天流式、工具/MCP/Skills/多步、多模态、生图、JSON 结构化、上下文限制、NHPP 判定、角色/记忆/朋友圈/日记的能力门控与不支持降级。
- **R5.1–R5.3** 各采样与结构化参数按协议能力映射过滤转换，不无条件下发。
- **R6.1–R6.3** 表 C 12 项测试 + 协议/响应/流式/异常/探针/差异/未知/失败/缓存/链路/回归断言，模拟响应标注。
- **R7.1–R7.5** 复用不重写、不删旧字段、迁移安全、名字不作唯一判据、不吞异常造假。
- **R8.1** 交付九项文档。
- **R9.1.1–R9.1.6** 角色级配置全字段 + UI + 运行时 + 即时生效 + 生命周期 + 迁移 + 参与 NHPP。
- **R9.2.1–R9.2.4** 全局模型配置 + 角色覆盖 + 优先级解析器 + 降级链 + 复用模型管理。
- **R9.3.1–R9.3.4** 探针联动 UI + 多模态门槛 + 未知知情 + 变化重评。
- **R9.4.1–R9.4.5** 角色级 NHPP 独立 + 程度影响 + 冷却上限去重 + 全局协调 + 重启不补发。
- **R9.5.1–R9.5.5** QPS 复用 + 不重复 + 异常分类 + 不无限重试 + 日志五维 + 控成本。
- **R9.6.1–R9.6.4** 配置 UI + 来源/生效显示 + 降级提示 + 一键恢复继承 + 搜索/指南/i18n。
- **R9.7 / R9.8** 12 项测试与八条红线反证。

### P1 · Should have
- P1.1 探针结果"如何判断"展开明细面板（测试请求摘要、响应片段，脱敏）。
- P1.2 模型选择 UI 的"兼容提示"给出一键跳转检测入口。
- P1.3 主动行为判定日志按角色/行为筛选查看（复用现有日志面板）。

### P2 · Nice to have
- P2.1 预置更多国内/国际供应商模板（在协议族内配置化，不新增协议分支）。
- P2.2 批量导出/导入模型与角色行为的兼容清单。
- P2.3 探针对比视图（同模型不同网关的能力差异并排展示）。

---

## ⑤ 新增 i18n 键语义清单（按功能分组，控制数量）

> 规则：zh + en 为基准（`src/i18n/translations.ts`），其余 8 语言（`locales/*.json`）同步；缺键走回退链 zh。占位符用 `{n}/{name}/{model}/{reason}`。新设置控件需加入 `Settings.tsx` 搜索索引（`kw` 含中英关键词）。

**A. 探针四态/来源/元信息（key 前缀 `model.probe*` / `model.capState*`）**
| Key | 中文文案 |
|---|---|
| `model.capStateSupported` | 支持 |
| `model.capStateUnsupported` | 不支持 |
| `model.capStateUnknown` | 未知（未能判定） |
| `model.capStateNotTestable` | 暂不可检测 |
| `model.capSourceMeasured` | 实测 |
| `model.capSourceMetadata` | 官方元数据 |
| `model.capSourceDeclared` | 声明/映射 |
| `model.capSourceInterface` | 接口探测 |
| `model.capConfidence` | 可信度：{level} |
| `model.capReason` | 判定依据：{reason} |
| `model.capDetailThreeLayers` | 模型具备 / 接口开放 / 当前可调 |
| `model.probeScopeQuick` | 快速（连通性+基础） |
| `model.probeScopeStandard` | 标准（常用能力） |
| `model.probeScopeDeep` | 深度（含生图/音视频/向量，可能产生费用） |
| `model.probeDeepConfirm` | 深度检测可能调用付费接口并产生副作用，是否继续？ |
| `model.probeCancelled` | 检测已取消 |
| `model.probePartial` | 部分维度未检测，已保留原结果 |
| `model.probeLastDetected` | 上次检测：{time} |

**B. 新增能力维度名（key 前缀 `model.cap*`，沿用现有 `model.capImages` 等命名）**
| Key | 中文文案 |
|---|---|
| `model.capLongContext` | 长上下文 |
| `model.capMultiTurn` | 多轮对话 |
| `model.capSystemPrompt` | 系统提示词 |
| `model.capStructuredOutput` | 结构化输出 |
| `model.capJsonSchema` | JSON Schema |
| `model.capParallelTools` | 并行工具调用 |
| `model.capMultiImage` | 多图输入 |
| `model.capHdImage` | 高清图片 |
| `model.capAudioInput` | 音频输入 |
| `model.capAsr` | 语音识别 |
| `model.capAudioUnderstanding` | 音频理解 |
| `model.capAudioOutput` | 音频输出 |
| `model.capTts` | 语音合成 TTS |
| `model.capRealtimeVoice` | 实时语音 |
| `model.capVideoInput` | 视频输入 |
| `model.capVideoUnderstanding` | 视频理解 |
| `model.capContinuousFrames` | 连续帧 |
| `model.capFileInput` | 文件输入 |
| `model.capPdf` | PDF 解析 |
| `model.capDocParse` | 文档解析 |
| `model.capThinkingSummary` | 思考摘要 |
| `model.capImageEdit` | 图片编辑 |
| `model.capImageVariant` | 图片变体 |
| `model.capEmbedding` | Embedding 向量 |
| `model.capRerank` | Rerank 重排 |

**C. 角色级主动行为配置（key 前缀 `settings.ab*` / `role.ab*`，与现有 `settings.abSceneImage` 等并存）**
| Key | 中文文案 |
|---|---|
| `settings.activeBehaviorsDesc2` | 每个角色可单独设置三类行为的开关、程度、频率与冷却；未设置则跟随全局。 |
| `ab.sourceGlobal` | 来源：全局继承 |
| `ab.sourceRole` | 来源：角色覆盖 |
| `ab.restoreInherit` | 恢复继承 |
| `ab.restoredInheritTip` | 已恢复为跟随全局 |
| `ab.effectiveModel` | 实际生效模型：{model} |
| `ab.effectiveConfig` | 实际生效配置 |
| `ab.frequency` | 触发频率 |
| `ab.cooldownMin` | 冷却（分钟） |
| `ab.dailyLimit` | 每日上限 |
| `ab.activity` | 主动程度 |
| `role.abTitle` | 主动行为（本角色） |
| `role.abDesc` | 留空即跟随全局；显式设置后本角色独立，不再随全局变化。 |

**D. 主动行为模型路由（key 前缀 `ab.model*`）**
| Key | 中文文案 |
|---|---|
| `ab.modelTitle` | 主动行为模型 |
| `ab.modelModeSystem` | 跟随系统默认 |
| `ab.modelModeCustom` | 指定模型 |
| `ab.modelModeInherit` | 跟随全局 |
| `ab.modelPick` | 选择模型 |
| `ab.modelInvalid` | 所选模型已删除/禁用，请重新选择 |
| `ab.modelCapMismatch` | 该模型缺少所需能力（{cap}），配置已阻止 |
| `ab.modelUnknownHint` | 该模型能力未知，继续将按知情选择处理 |
| `ab.modelFallback` | 已回退到：{model}（原因：{reason}） |
| `ab.modelSkipped` | 无可用模型，已安全跳过（原因：{reason}） |
| `ab.modelSameNameHint` | 同名模型来自不同供应商，请按供应商与 ID 区分 |

**E. 降级/日志/提示（key 前缀 `ab.log*` / `ab.tip*`）**
| Key | 中文文案 |
|---|---|
| `ab.logDecision` | 判定：{behavior} · {role} · {model} · {result} · 耗时 {ms}ms |
| `ab.logDegrade` | 降级原因：{reason} |
| `ab.tipNotSupported` | 当前模型/网关不支持该能力，已隐藏或改为替代方式 |
| `ab.tipNeedDetect` | 能力未检测，建议先检测以确保配置可用 |

> 数量约 70 键，按功能分 5 组；实际落地时由架构师与 i18n 负责人合并同义键，避免字典膨胀。

---

## ⑥ 待明确事项（PM 已尽量自行裁决，以下为需架构师/主理人确认的技术约束）

- **U1（必须确认，复核发现）**：`BehaviorKind` 取值为 `'scene_image'|'moment'|'random_event'`，而 `AppSettings` 全局字段为 `sceneImageEnabled`/`randomEventEnabled`（camelCase）。`activeBehaviors.ts` 现用模板 `` `${kind}Enabled` `` 读取，`scene_image`/`random_event` 会拼出 `scene_imageEnabled`/`random_eventEnabled`，与真实字段不一致，可能导致这两个行为的全局开关读不到（moment 恰好一致）。**裁决建议**：阶段 2 引入显式 `KIND_TO_FIELD` 映射表统一三种命名（camelCase 字段 / snake_case kind / UI key），扩展角色级字段时全部走映射，禁止裸模板拼接。请架构师确认并纳入设计。
- **U2（裁决）**：新增预置供应商的具体清单由架构师按协议族给出（不必逐家枚举），但必须保证"三协议族 + 自定义端点"可覆盖用户三；自定义模型 ID 不规范/别名由探测与映射层兼容，不以名字作为能力判据。
- **U3（裁决）**：探针 C 批（生图/音视频/向量）默认关闭，UI 需二次确认后才跑，费用/副作用在文案中明示；若主理人要求默认全开，请明确，因为这与"费用副作用谨慎"约束冲突。
- **U4（裁决）**：`maxContext` 与三行为长文本截断策略沿用现有实现，本增量只把探针读到的上下文窗口透传，不新增长度调度逻辑。
- **U5（裁决）**：角色级配置的"恢复继承"采用删键语义；若需保留用户曾设置过的值以便切换，可额外存 `*_backup`（P2），不纳入本期 P0。
- **说明**：用户要求一次性完成、不得延期已列范围功能，故 PRD 已将九大条与 9.1–9.8 全部定为 P0；上述事项均给出可执行裁决，仅在 U1（潜在缺陷）上需要架构师确认映射方案，不阻塞开工。
