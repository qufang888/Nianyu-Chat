# 进度记录 · Nianyu 全链路模型与供应商兼容性升级

> 用途：任务规模大，跨上下文/执行周期时据此续作。**每次阶段完成必须更新本文件**。
> 原则：分阶段实施、每阶段局部验证、最终整体验收；不得延期任何已列范围功能；不得虚报完成。

## 基线（阶段 1 · 已完成 2026-12-21）
- 基线 commit：`3800ffbf6a3a6765c17328f3e6bcabfa1b6a467a`（上一任务 v3.0.31 多行为主动调度）
- 工作区：干净（git status 空）
- 版本：package.json = 3.0.29（未 bump）
- verify 脚本数：51；基线 build exit 0
- 现有架构勘察结论（主理人已亲自核实）：
  - 能力探针 `electron/ai.ts::detectCapabilities`（6 维：images/tools/json/nsfw/stream/thinkLevel + maxContext + undetected）；`CapabilityProbeResult` 布尔三态（true/false/null）。Anthropic-like / Gemini 走早退，仅连通性+上下文，能力留 null。
  - Provider 枚举 7 个：`openai|deepseek|anthropic|anthropic-compatible|gemini|openai-compatible|local`；三协议适配器（queryOpenAILike / queryAnthropic / queryGemini）。
  - ModelConfig 能力字段：supportsImages/Reasoning/Tools/Json/Stream/Nsfw + lastDetectedAt + customParams/customHeaders。
  - 角色级主动行为：AppSettings 仅预留 `activeBehaviorRoles`（enabled/activity 六字段），无 UI、无运行时生效、无模型路由；上一任务 `electron/activeBehaviors.ts` 的 `activeBehaviorActivity()/behaviorEnabled()` 已读角色级覆盖，但全局 config 才接 UI（Settings.tsx 三开关+滑块）。
  - 主动行为模型：朋友圈/随机事件/场景判定目前走 `getDefaultModelConfig(settings) || resolveRoleModel(role)`；需改造为可配置独立模型 + 能力探针联动。
  - 冻结区：`ChatWindow.tsx`/`MiniChat.tsx`/`App.tsx` 被三闸门整文件 diff 白名单保护（allow3026→3027→3029→3031）；任何改动需按惯例显式扩展白名单。

## 阶段计划与状态
| 阶段 | 内容 | 状态 | 局部验证结果 |
|---|---|---|---|
| 1 | 基线审计+进度记录 | ✅ 完成 | 基线 commit/status/build 见上 |
| 2 | 供应商/协议/能力探针升级 | ✅ 完成 | ai.ts 向后兼容追加 meta/scope；capability-probe 45/0、param-compat 26/0；22 条基线回归 0 失败 |
| 3 | 能力信息接入业务调用链 | ✅ 完成 | meta 派生进 CapabilityProbeResult（6 维四态元信息），探测请求路径零改动；main.ts 探测落库链路不变 |
| 4 | NHPP 角色级配置+独立模型路由+能力联动 | ✅ 完成 | U1 修复；active-role-config 29/0、behavior-model-router 17/0；路由散点收敛；角色生命周期联动 |
| 5 | 集成/迁移/UI/i18n/文档 | ✅ 完成 | 角色级配置 UI + 全局模型选择 + 占位提示修复；31+新 i18n 键×10 处；7 份文档同步 |
| 6 | 完整回归+build+typecheck+异常场景 | ✅ 完成 | 全量 56 verify 0 失败；typecheck/build 绿；红线文件 diff=0；5 个 BREAK 自证全变红 |
| 7 | Git diff/安全检查/上传 GitHub | ✅ 完成 | 无token泄露/diff-check干净；本地commit 6f4055b；远端main 622906d512(tree b7b81a710e)；tag v3.0.29 未移动 |

## 团队与工作流
- 标准 SOP：PM(#1) → 架构师(#2) → 工程师(#3) → QA(#5) → 交付上传(#6)；基线(#4) 本文件。
- 团队名：`software-nianyu-compat`。
- PM(#1) 产出：`docs/prd-compat-upgrade.md`（增量 PRD，含 7 大关键决策、九大条+9.1–9.8+11 阶段验收映射、P0/P1/P2 需求池、i18n 键清单、待明确事项）。

## 关键决策（PM 已裁决，待架构师确认 U1）
1. **探针扩展**：向后兼容扩展 `CapabilityProbeResult`（不新建结构）；新增 meta（source/confidence/reason/三层）；按 A 基础/B 常规/C 深度分批，C 批默认关+二次确认；Anthropic/Gemini 改「尽力探测」逐维度原生格式尝试；缓存键=provider+model+modelId+baseUrl+协议+key 指纹。
2. **四态/三层**：支持/不支持=bool，未知/暂不可检测=`null`+`state` 字段；三层=模型能力/接口开放/当前可调，综合态取最保守；来源优先级 实测>元数据>声明>名字(仅 hint)。
3. **角色级数据模型**：原地扩展 `activeBehaviorRoles[roleId]`（enabled/activity/frequency/cooldownMin/dailyLimit/model），`undefined`=继承、显式值=覆盖、删键=恢复继承；roleId 稳定键联动删除/复制/重命名/导入导出；折算进 `resolveTuning` 参与 NHPP。
4. **模型路由**：新增全局 `activeBehaviorModels` + 角色级覆盖 + 单一解析器（角色 custom>角色 systemDefault>全局 custom>全局 systemDefault>resolveRoleModel 兜底）；降级链→全局→角色模型→安全跳过；复用 settings.models 与 enqueueAndWait，不复制不绕过。
5. **探针联动**：UI 展示三层能力+探针状态+兼容提示；多模态不足阻止配置/给替代；未知知情选择不宣称支持；能力变化触发缓存失效重评。
6. **阶段/验收**：11 实施阶段归并 7 大阶段，每阶段局部验证点+最终 9 项整体验收清单；PM/架构/工程/QA 分工明确。
7. **风险红线**：冻结区白名单按惯例扩展、迁移逐字段 hydrate、C 批费用控制、QPS 不绕过、未知不当支持、异常不造假。
- **U1（需架构师确认）**：`BehaviorKind` 的 `scene_image`/`random_event` 与 AppSettings `sceneImageEnabled`/`randomEventEnabled` 命名不一致（现有模板拼接可能取错键），建议引入 `KIND_TO_FIELD` 显式映射表，禁止裸模板拼接。

## 变更日志
- 2026-12-21 21:14 建立基线与进度记录。
- 2026-12-21 21:30 PM(#1) 完成增量 PRD 并回填 7 大关键决策与 U1；专家选择取消后以默认模式直接实施。
- 2026-12-21 21:45 全部分阶段实施完成；全量 56 verify 0 失败，build/typecheck 绿，红线零改动；进入提交与上传阶段。
