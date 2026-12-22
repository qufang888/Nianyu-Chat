# 进度记录 · 念语功能升级（Skills/Plugins + 微信式时间 + GitHub）

> 用途：分阶段实施、每阶段局部验证、最终整体验收。支持跨上下文续作。
> 基线 commit：`f8d574dd8750df349e4e22316c214afea16bf541`（本地 HEAD；远端 main `76368989e5` 同 tree）

## 阶段 1 · 基线审计（✅ 完成）
- 工作区干净；version 3.0.29；56 个 verify 脚本；build 通过。
- **Skills 现状**：`electron/skills.ts`（628 行）——SKILL.md frontmatter 解析、作用域 global/role/chat 并集、冲突优先级 chat>role>global、`buildSkillsPrompt()` 注入 `<skill>` 标签。**明确是纯指令注入**：`SKILL_SCRIPT_FIELDS` 列出 scripts/exec/command 等字段，解析时忽略并在 UI 标注 `scriptBlocked`。有独立的 skills.json 存储、内置技能种子、启停/删除/恢复。
- **Plugins 现状**：`src/types.ts` 定义 `Plugin`/`PluginTool`（声明式受控 HTTP + 可选 jsEntry 默认关）；`electron/db.ts` 管理 plugins[]；`main.ts:8728` 有 `plugin:callTool` IPC——**受控 HTTP 工具真实执行**（fetch 到白名单 URL），但**未接入 AI 工具调用链**（`ai.ts:530` 只注入 MCP tools）。
- **MCP**：`electron/mcpManager.ts` 提供 `collectMcpTools`/`callMcpToolByFullName`，`ai.ts` 非流式路径支持多轮 tool_calls（≤3 轮）。流式路径未接工具。
- **聊天时间显示**：`ChatWindow.tsx:7740` 与 `MiniChat.tsx:3542` 各自实现 `timeAbove`——同一分钟隐藏、否则 HH:mm（24h）。**两处重复实现**，`prevTimestamp` 由 `allMessagesUnique[i-1].timestamp` 传入。无日期分隔线、无用户可配阈值。位置在头像下方 44px 列内（`.msg-time-above`），必须保留。
- 基线验证：verify-skills 100/0、verify-builtin-skill 103/0、verify-skill-link 17/0、verify-skill-status 58/0、verify-time-label-width 11/0（均需 `node scripts/xxx.mjs` 直接跑，未注册 npm script）。

## 阶段计划与状态
| 阶段 | 内容 | 状态 | 局部验证 |
|---|---|---|---|
| 1 | 基线审计 | ✅ | 见上 |
| 2 | Skills/Plugins 完善 | ✅ | verify:skill-runtime 34/0（BREAK 红）、verify:plugin-runtime 32/0（BREAK 红）；基线 5 脚本全绿 |
| 3 | 聊天时间系统（统一纯函数+日期分隔） | ✅ | verify:chat-time 37/0（BREAK 红）；verify-time-label-width 11/0；冻结区三闸门全绿 |
| 4 | 设置UI/持久化/i18n | ✅ | 44 键 × 10 处；verify:i18n / verify:i18n-coverage / verify:diary-i18n-10 全绿 |
| 5 | 完整测试与回归 | ✅ | QA独立223/223；61 verify全绿；build/typecheck绿；3处变异自证；红线diff=0 |
| 6 | GitHub 提交推送+回读（含专项，统一处理） | ✅ | 远端main 1aaf949a20 tree 29f825cea7==本地；tag v3.0.29未移动 |
| 7 | **新增专项：狗头军师完整重构** | ✅ | verify:goutou-knowledge 29/0、verify:goutou-workflow 33/0（四类机制区分，BREAK 红） |

## 新增专项 · 狗头军师（追加需求，不替换原任务）
> 用户 2026-12-22 07:59 追加。原则：不中断当前任务、不缩减原范围、保留已完成代码/测试/待办；先完成当前合理工作阶段，再安排专项；上下文/时间不足时保存完整进度，不假装完成。
- 目标：把内置插件「狗头军师」从「主要靠提示词注入」升级为真正完整的插件——专属知识库（导入/解析/分类/索引/按需检索/来源追踪/隔离）、专属工具（真实调用）、多步骤工作流程、知识+工具结果整合、执行状态/错误诊断、独立配置、深度集成现有插件/Skills/MCP/模型路由/权限/日志、清晰 UI。
- 验收：加载启用、知识库真实检索、按需检索决策、工具真实执行、多步骤流程、结果整合、权限/失败/不可用处理、重启持久化、与现有系统兼容、无伪实现。区分提示词注入/知识检索/工具执行/多步骤测试。
- 交付：最终报告增加独立「狗头军师专项」章节。
- 状态：✅ 已完成（阶段 2 工具链完成后实施）。四类测试：提示词注入 / 知识检索 / 工具执行 / 多步骤流程，见 verify:goutou-workflow.mjs。

## 关键约束
- 时间组件位置/布局/视觉不变，只改格式/分组/分隔线/阈值。
- 阈值集中管理（单一配置源），历史/实时/分页消息一致重算。
- 安全：插件 JS 默认关、受控 HTTP 白名单、用户授权不绕过。
- 不重建与 MCP/Skills 冲突的框架；复用现有架构。
- 红线：光标链路、fuzzySearch、flash 不动；冻结区文件（ChatWindow/MiniChat/App）改动需按 allow 白名单惯例处理（本任务必须改 ChatWindow + MiniChat 时间显示 → 需扩展白名单至 allow 下一版）。

## 变更日志
- 2026-12-22 07:56 建立基线与进度记录。

## 阶段 2/3/4/7 实施记录（本轮）
- 阶段 2：新增 `electron/skillRuntime.ts`、`electron/pluginRuntime.ts`、`electron/pluginBridge.ts`；`ai.ts` 合并 MCP + 插件工具；`skills.ts` 增加资源按需加载与调用状态；`main.ts` 复用 `plugin:callTool` 桥。
- 阶段 7：新增 `goutouKnowledge.ts` / `goutouTools.ts` / `goutouWorkflow.ts` / `builtinPlugins.ts`；设置页 `GoutouPluginPanel.tsx`；知识库与档案独立加密文件。
- 阶段 3/4：新增 `src/utils/chatTime.ts`；ChatWindow/MiniChat 改调统一纯函数并插入日期分隔线；设置页阈值下拉 + 搜索索引；冻结区白名单升级到 `scripts/lib/allow3032.mjs`（旧并集 + 本版精确 diff 行），verify-diary-ui-v3022/v3023、verify-portable-compat 已改引用。
- 变更日志：2026-12-22 完成三任务实现与局部验证；待 QA 全量验收与提交。

- 2026-12-22 00:56 三任务+狗头军师专项全部完成，QA 223/223 PASS，已推送 GitHub 并回读验证。

## 追加 · 两个 UI 增强（v3.0.30 段内追加，版本号不变）
> 用户 2026-12-22 追加。基线 commit `9503947`（v3.0.30 发版提交）。范围：主界面 tokens 显示三态循环 + 主动消息 hover 提示；小窗（MiniChat）零改动。

- **功能 1 · tokens 三态循环**：新建零依赖纯函数 `src/utils/tokenFormat.ts`（`nextTokenMode` / `formatTokenCount` / `formatTokenBar`）；`ChatWindow.tsx` 的 `.token-bar` 改为可点击/键盘可达，本地 `useState<TokenDisplayMode>` 内存态循环，复用 `chat.tokenBar` 占位符不新增 token 文案键；CSS 仅加主题变量派生的 cursor/hover。
- **功能 2 · 主动消息 hover 提示**：`ChatWindow.tsx` 删除 `.idle-countdown` 小字 span，开关 `title` 改为四态动态文案（全局关 / 本对话关 / NHPP / 经典），状态取自 `appSettings.idleEnabled`、`idleReplyOn`、`nhppActive`；5 个新 i18n 键同步 zh/en + 8 locale 共 10 处。
- **闸门**：新增 `scripts/verify-token-format.mjs`（31/0，A–G 七组 + BREAK 循环反转 3 红）；冻结区白名单升级 `scripts/lib/allow3033.mjs`（旧五批并集 + 本版 64 条精确 diff 行），三闸门改引用；基线 47/0、46/0、43/0、11/0、37/0 不回归；i18n 22/0、2/0、55/0；typecheck 与 build 全绿。
- **红线**：光标链路 / 时间逻辑 / fuzzySearch / flash 零改动；MiniChat 与 App diff=0；`git diff --check` 干净；不 push、不改版本号、不打 tag（由主理人执行）。
- 状态：✅ 实现与自验完成，待 QA 独立验收。
