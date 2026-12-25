# 念语 (Nianyu-Chat) 功能增强增量 PRD

**版本**: 3.0.43 (分支: `refactor/main-modularization`)
**产品经理**: Alice
**文档类型**: 增量 PRD (仅新增/修改功能，不涉及重构已有稳定逻辑)
**输出语言**: 中文

---

## 1. 项目信息

| 字段 | 值 |
|------|-----|
| Language | 中文 |
| Programming Language | Electron + React + TypeScript + Vite |
| Project Name | nianyu_chat |
| 原始需求来源 | 团队主理人任务分配（软件开发团队 - 产品经理角色） |

### 原始需求复述

1. **全软件 i18n 国际化覆盖**：所有界面文字必须通过 i18n 机制读取，禁止硬编码面向用户的文本，补齐所有语言文件缺失翻译键。
2. **设置页：重新运行新手引导**：点击「重新运行新手引导」按钮后，直接跳转到与「小念」的聊天界面。
3. **内置人物卡「小念」删除保护与功能限制**：小念不可删除；禁止主动消息、关系值、随机事件、联网搜索、场景生图、生视频、生图、故事线、长记忆、AI 总结记忆。
4. **模型参数配置界面：参数预设与手动微调**：新增 5 种内置预设（自然均衡、沉浸角色扮演、温柔陪伴、创意探索、严谨理性），支持预设选择与手动微调兼容。

---

## 2. 产品定义

### Product Goals

1. **i18n 完整覆盖**：10 种语言下，用户可见的所有界面文本必须通过 i18n 机制输出，不得出现未翻译的硬编码文本或裸露的翻译键名。
2. **新手引导可重新入口优化**：用户在设置页点击「重新运行新手引导」后，应直接进入与内置角色「小念」的聊天，而非仅重置标记位。
3. **内置角色「小念」安全与功能隔离**：小念作为系统核心角色，必须在 UI 与底层逻辑双重防护下禁止删除，并关闭所有非基础聊天功能，确保不影响其他普通人物卡。
4. **模型参数预设便捷配置**：用户可一键应用 5 种预设参数组合，同时保留独立手动微调能力，预设与手动调节互不干扰。

### User Stories

| # | 用户故事 |
|---|---------|
| 1 | 作为多语言用户，我希望软件所有界面文本都能显示为我的语言，这样我无需英语或中文基础即可使用软件。 |
| 2 | 作为已使用过软件的用户，我希望在设置页点击「重新运行新手引导」后能直接进入与「小念」的聊天，快速重新体验引导流程。 |
| 3 | 作为软件用户，我希望「小念」作为内置默认角色不会被误删除，且其聊天体验保持为纯基础对话（无主动消息、无关系值等），不受高级功能干扰。 |
| 4 | 作为高级用户，我希望在模型参数配置页能一键选择预设（如「沉浸角色扮演」），同时支持对 Temperature/Top P/Top K 进行独立微调，且微调后自动标记为「自定义」。 |

---

## 3. 技术规范

### 3.1 现有代码结构分析

| 模块 | 关键文件 | 现有机制说明 |
|------|---------|-------------|
| i18n 字典 | `src/i18n/translations.ts` | zh/en 基准字典（4621 行），导入 8 个 locale JSON |
| i18n 语言文件 | `src/i18n/locales/{de,es,fr,ja,ko,pt,ru,zh-Hant}.json` | 8 个附加语言的翻译 JSON |
| i18n 上下文 | `src/i18n/I18nContext.tsx` | `useI18n` Hook、`I18nProvider`，回退链：目标语言 → zh → en → 原始键名 |
| 设置页 | `src/components/Settings.tsx` (6117 行) | 包含全局模型参数（sec-globalparams）、重新运行新手引导按钮（tutorial.rerun）、onRerunWizard 回调 |
| 新手引导 | `src/components/OnboardingWizard.tsx` | 主题 → 模型 → 世界书 → 角色卡导入 → 自我身份，5 步 |
| 引导触发 | `src/App.tsx` | `tutorialEligible` 判定：`firstRunDone === true && tutorialDone !== true && roleCount === 0` |
| 角色管理 | `src/components/RoleList.tsx` | 人物卡列表，含删除按钮（`api.deleteRole(r.id)`） |
| 角色编辑器 | `src/components/RoleEditor.tsx` | 角色卡编辑 |
| 模型参数编辑器 | `src/components/ModelEditor.tsx` | per-model Temperature/Top P/Top K，支持 nullable 和全局回退 |
| IPC 接口 | `src/ipc.ts` | 前端 API 定义，含 `deleteRole` |
| Electron 预加载 | `electron/preload.ts` | `NianyuAPI` 接口实现，`deleteRole` → `ipcRenderer.invoke('roles:delete', id)` |
| Electron 主进程 | `electron/main.ts` | `roles:delete` handler → `dm.deleteRole(id)` + `abOnRoleDeleted(id)` |
| 数据层 | `electron/db.ts` | `deleteRole(id)` 删除角色、关联消息、亲密度；V3.0.1 注入「小念」桌宠占位角色 |
| 类型定义 | `src/types.ts` | `AppSettings`（含 `firstRunDone`、`tutorialDone`）、`Role`、`DesktopCharacter`（`dc_builtin_placeholder` / 小念） |
| 主动行为 | `electron/activeBehaviorRuntime.ts`、`electron/proactive.ts` | 主动消息、随机事件、关系值判定、朋友圈自动发布 |
| 生图/生视频 | `electron/main.ts` | `generateImage`、`generateVideo`、场景生图 `triggerSceneImage`、`sceneImageGate` |
| 长记忆/总结 | `electron/main.ts`、`src/utils/builtinPrompts.ts` | AI 总结记忆、长记忆注入、日记自动摘要 |

### 3.2 需求池 (Requirements Pool)

| ID | 需求描述 | 优先级 | 验收标准 |
|----|---------|--------|---------|
| P0-1 | i18n：扫描全代码，识别所有未经 i18n 处理的用户可见文本 | P0 | 无硬编码面向用户文本；所有文本通过 `t()` 或 `useI18n().t()` 读取 |
| P0-2 | i18n：补齐 10 种语言文件中缺失的翻译键，保持键值结构一致 | P0 | 各语言 JSON 与 `translations.ts` 键集一致；缺键时回退链正常工作 |
| P0-3 | 设置页：「重新运行新手引导」跳转到与「小念」聊天 | P0 | 点击后直接进入聊天界面，选中小念角色，状态正确 |
| P0-4 | 小念删除保护：UI 层隐藏删除入口 | P0 | 人物卡管理界面中，小念卡片不显示删除按钮 |
| P0-5 | 小念删除保护：底层 API 拦截删除 | P0 | 调用 `deleteRole(小念ID)` 时返回错误或静默忽略，角色不被删除 |
| P0-6 | 小念功能限制：禁止主动消息 | P1 | 小念聊天时不触发主动消息推送 |
| P0-7 | 小念功能限制：禁止关系值系统 | P1 | 小念聊天时不计算/更新关系值与关系类别 |
| P0-8 | 小念功能限制：禁止随机事件 | P1 | 小念聊天时不触发随机事件 |
| P0-9 | 小念功能限制：禁止联网搜索 | P1 | 小念聊天上下文不注入联网搜索结果 |
| P0-10 | 小念功能限制：禁止场景生图/生视频/生图 | P1 | 小念聊天时不触发任何图片/视频生成 |
| P0-11 | 小念功能限制：禁止故事线/长记忆/AI 总结记忆 | P1 | 小念聊天上下文不注入故事线、长记忆、AI 总结记忆内容 |
| P0-12 | 模型参数：新增 5 种内置预设 | P0 | 预设名称与参数值与 PRD 表格一致 |
| P0-13 | 模型参数：预设选择后自动应用三个参数 | P0 | 选择预设后，Temperature/Top P/Top K 自动更新为对应值 |
| P0-14 | 模型参数：手动修改后标记为「自定义」 | P0 | 用户手动改任一预设控制参数后，当前预设显示「自定义」 |
| P0-15 | 模型参数：手动微调其他参数不改变预设状态 | P1 | 修改非 Temperature/Top P/Top K 参数时，当前预设标记保持不变 |

### 3.3 UI Design Draft (基础布局)

#### 3.3.1 设置页 - 模型参数预设区域
在 `Settings.tsx` 的 `sec-globalparams` 分区（或 ModelEditor 模态框）中增加：
- 预设选择区：5 个预设按钮（自然均衡 / 沉浸角色扮演 / 温柔陪伴 / 创意探索 / 严谨理性）
- 当前预设标签：显示当前预设名称，或「自定义」
- Temperature/Top P/Top K 独立滑块：保留现有控件，与预设双向联动

#### 3.3.2 角色列表 - 小念删除保护
在 `RoleList.tsx` 中：
- 小念角色卡片：删除按钮置灰或隐藏，显示保护提示
- 其他角色卡片：保持现有删除功能

#### 3.3.3 设置页 - 重新运行新手引导
- 按钮点击后：关闭设置页，跳转至聊天界面，选中小念角色，开始聊天

### 3.4 Open Questions (待确认问题)

1. **小念角色 ID 如何识别？** 小念作为桌宠占位角色 id 是 `dc_builtin_placeholder`，但作为聊天角色（Role）时是否有固定 ID？需要确认小念 Role 的 ID 字段值，或是否通过名称「小念」匹配。
2. **现有人物卡删除接口在哪？** 确认 `api.deleteRole` → `roles:delete` → `dm.deleteRole` 是唯一的删除路径，还是还有其他删除入口（如桌宠角色删除 `dc:delete-character`）。
3. **模型参数配置界面在哪个组件？** 全局参数在 `Settings.tsx` sec-globalparams，per-model 参数在 `ModelEditor.tsx`。需要确认预设功能应添加到哪个界面（或两个都加）。
4. **小念的聊天上下文如何注入限制？** 需要在 `electron/main.ts` 的消息处理流水线中，根据 roleId 判定是否为小念，从而跳过主动消息、关系值、随机事件等逻辑。确认判定点位置。
5. **小念的模型配置如何绑定？** 小念聊天时使用哪个模型？是否需要单独的模型配置或使用默认模型？
6. **i18n 缺失键扫描方式**：是否需要编写脚本自动比对 10 种语言文件的键集差异，还是人工核对？
7. **预设持久化**：预设选择和「自定义」状态是否需要保存到 `AppSettings`？还是仅在当前会话有效？

---

## 4. 文件修改清单（建议）

### 前端渲染进程 (src/)

| 文件 | 修改内容 |
|------|---------|
| `src/i18n/translations.ts` | 新增所有缺失的翻译键（zh/en 基准） |
| `src/i18n/locales/*.json` (8 个) | 补齐各语言缺失翻译键 |
| `src/components/Settings.tsx` | 1) 修改「重新运行新手引导」按钮逻辑：跳转到小念聊天；2) 增加模型参数预选择区域；3) 增加预设状态显示 |
| `src/components/ModelEditor.tsx` | 增加预设选择按钮组与当前预设标签显示 |
| `src/components/RoleList.tsx` | 小念角色卡片隐藏/禁用删除按钮 |
| `src/components/RoleEditor.tsx` | 若编辑小念，应限制或提示保护规则（可选） |
| `src/App.tsx` | 修改 `onRerunWizard` 回调：直接打开与小念的聊天，而非仅打开 OnboardingWizard |
| `src/ipc.ts` | 若底层删除拦截需要前端配合，可能需新增 IPC 或返回错误码 |
| `src/types.ts` | 若需新增预设相关字段（如 `currentPreset`、`isCustomPreset`），在此定义 |

### Electron 主进程 (electron/)

| 文件 | 修改内容 |
|------|---------|
| `electron/main.ts` | 1) `roles:delete` handler 中拦截小念 ID 的删除请求；2) 消息处理流水线中，根据 roleId 跳过小念的主动消息、关系值、随机事件、场景生图、生视频、生图、长记忆、AI 总结记忆逻辑 |
| `electron/db.ts` | `deleteRole` 中增加小念 ID 保护，防止底层删除 |
| `electron/preload.ts` | 若 `deleteRole` 对小念返回错误，需在 API 类型中体现 |
| `electron/activeBehaviorRuntime.ts` | 增加小念角色的主动行为门控（跳过小念） |
| `electron/proactive.ts` | 增加小念角色的关系值/朋友圈门控 |

---

## 5. 验收标准 (Acceptance Criteria)

### 5.1 i18n 国际化覆盖
- [ ] 10 种语言切换后，所有界面文字显示对应语言，无英文/中文硬编码残留
- [ ] 翻译键缺失时，回退链工作：显示 zh → en → 原始键名，不出现 `undefined` 或空字符串
- [ ] 动态生成的文本（错误提示、通知、工具提示、状态标签）均通过 i18n 输出
- [ ] 各语言 JSON 文件的键集与 `translations.ts` 保持一致

### 5.2 重新运行新手引导
- [ ] 设置页点击「重新运行新手引导」后，界面直接切换到聊天视图
- [ ] 自动选中「小念」角色，进入聊天界面
- [ ] 聊天状态正常，可发送/接收消息
- [ ] 现有新手引导逻辑不被破坏（首次启动流程保持不变）

### 5.3 小念删除保护与功能限制
- [ ] 人物卡管理界面中，小念卡片无可执行的删除入口
- [ ] 调用删除接口（UI 或 API）时，小念角色不被删除，返回错误或静默忽略
- [ ] 小念聊天时：不触发主动消息、不计算关系值、不触发随机事件、不注入联网搜索、不触发图片/视频生成、不注入故事线/长记忆/AI 总结记忆
- [ ] 其他普通人物卡的上述功能不受影响，正常工作

### 5.4 模型参数预设与手动微调
- [ ] 5 种预设的参数值与 PRD 表格严格一致
- [ ] 选择预设后，Temperature/Top P/Top K 自动更新为对应值
- [ ] 手动修改 Temperature/Top P/Top K 任意一项后，当前预设标记变为「自定义」
- [ ] 重新选择内置预设后，恢复对应三个参数值
- [ ] 修改非预设控制参数（如 Max Context、Stream 等）时，当前预设标记不变
- [ ] 某个模型/后端不支持某项参数时，不导致配置流程报错

---

## 6. 风险与依赖

| 风险 | 影响 | 缓解措施 |
|------|------|---------|
| 小念 ID 识别不准 | 删除保护或功能限制失效 | 在 main.ts 和 db.ts 中同时按 `id` 和 `name` 双重判定 |
| i18n 缺失键遗漏 | 某些语言下出现未翻译文本 | 编写脚本自动比对 10 种语言文件的键集差异 |
| 预设与手动调节冲突 | 用户修改参数后预设状态混乱 | 明确区分「预设控制参数」（3 个）与「其他参数」，仅前者触发「自定义」标记 |
| 小念功能限制遗漏 | 小念仍触发某些高级功能 | 在消息流水线的统一入口增加 roleId 门控，而非分散在各功能模块 |

---

## 7. 后续建议

- 建议架构师在系统设计阶段，先确认小念 Role 的固定 ID 识别方式
- 建议在 i18n 模块增加构建时校验脚本，自动检测 10 种语言文件的键集一致性
- 建议预设状态持久化到 `AppSettings`，支持跨会话记住用户选择