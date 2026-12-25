# 念语 Nianyu v3.0.43 增量批次 —— 系统设计与任务分解

> 架构：Bob（软件架构师）｜ 基线：v3.0.43 `refactor/main-modularization` ｜ 目标版本：**3.0.43**  
> 来源：产品经理（许清楚）提供的增量 PRD（四大功能增强）  
> 输出语言：中文

---

## Part A: 系统设计

### 1. 实现方案

#### 1.1 核心技术难点分析

| 难点 | 描述 | 解决思路 |
|------|------|----------|
| **i18n 全覆盖** | 现有代码中大量用户可见文本硬编码（见 `硬编码清单.md`），需全部通过 `t()` 读取，包括动态文本、错误提示、通知、工具提示 | 建立 i18n key 扫描机制，将硬编码字符串替换为 `t('key')` 调用，并向 8 个 locale JSON 补齐缺失翻译键 |
| **重新运行新手引导** | 现有引导仅在「无人物卡」时自动弹出，设置页的「重新运行新手引导」按钮只重置标记，不跳转聊天 | 修改 `onRerunWizard` 回调：直接 `setView('chats')` + `setShowOnboarding(true)`，确保跳转到与「小念」的聊天界面 |
| **小念删除保护** | 需同时在 UI 隐藏删除入口和底层 API 拦截两层生效，防止绕过 UI 直接删除 | RoleList.tsx 隐藏删除按钮；electron/main.ts IPC 拦截 `roles:delete`；electron/db.ts `deleteRole` 阻止删除内置角色 |
| **小念功能限制（10项）** | 10 项功能（主动消息、关系值、随机事件、联网搜索、场景生图、生视频、生图、故事线、长记忆、AI 总结记忆）必须在实际功能调用层生效 | 在 electron/main.ts 和 electron/相关模块中按 roleId 判断是否为「小念」，拦截对应功能调用 |
| **模型参数预设** | 需在 Settings.tsx 和 ModelEditor.tsx 中增加 5 种内置预设，支持手动微调后状态变为「自定义」 | 新增 `ModelPreset` 类型和预设常量表，UI 提供预设选择器，手动修改 temperature/topP/topK 时自动切换到「自定义」状态 |

#### 1.2 框架与库选型

| 组件 | 选型 | 理由 |
|------|------|------|
| 前端框架 | React 18 + TypeScript | 现有技术栈，无需变更 |
| 构建工具 | Vite | 现有构建配置，无需变更 |
| UI 组件库 | MUI (Material UI) + Tailwind CSS | 现有技术栈，无需变更 |
| i18n | 自定义 `translations.ts` + locale JSON | 保留现有架构，无新增依赖 |
| 状态管理 | React hooks (useState/useEffect) | 现有模式，无需 Redux/Zustand |
| IPC 通信 | Electron IPC (preload + ipcMain) | 现有架构，无新增依赖 |
| 数据持久化 | JSON 文件 (electron/db.ts) | 现有 DataManager 模式 |

#### 1.3 架构模式

- **MVC 分层**：React 组件层（View）+ IPC API 层（Controller）+ electron/db.ts 数据层（Model）
- **单向数据流**：UI → `api.xxx()` → electron main → db.ts 读写 store.json
- **防御性编程**：底层拦截优先于 UI 隐藏，确保安全属性在所有调用路径上都生效

---

### 2. 文件列表

#### 2.1 新建文件

| 相对路径 | 用途 |
|----------|------|
| `src/components/ModelPresetSelector.tsx` | 模型参数预设选择器组件 |
| `src/i18n/locales/zh.json` | 中文翻译（若不存在则新建，现有在 translations.ts 内联） |
| `src/i18n/locales/en.json` | 英文翻译（同上） |

#### 2.2 修改文件

| 相对路径 | 修改内容 |
|----------|----------|
| `src/components/Settings.tsx` | 增加「重新运行新手引导」跳转到聊天；增加模型参数预设选择器；i18n 化硬编码文本 |
| `src/components/RoleList.tsx` | 隐藏「小念」的删除按钮；i18n 化硬编码文本 |
| `src/components/ModelEditor.tsx` | 增加参数预设支持；手动修改 temperature/topP/topK 时状态置为「自定义」；i18n 化 |
| `src/App.tsx` | 修改 `onRerunWizard` 回调，直接跳转到与「小念」的聊天界面 |
| `src/i18n/translations.ts` | 新增所有功能模块的 i18n key（zh/en 基准） |
| `src/i18n/locales/*.json` (8 个) | 补齐缺失的翻译键 |
| `src/types.ts` | 新增 `ModelPreset` 类型、`xiaonian` 相关标记、`globalModelParams` 扩展 |
| `electron/main.ts` | IPC 拦截 `roles:delete`（拒绝删除小念）；按 roleId 拦截 10 项功能调用 |
| `electron/db.ts` | `deleteRole` 底层拦截：拒绝删除 id 为小念的角色 |
| `electron/handlers/*.ts` (若存在) | 功能调用层拦截小念的 10 项限制 |

#### 2.3 无需修改的文件（保留现有架构）

- `src/components/OnboardingWizard.tsx`：保留现有新手引导逻辑，不做修改
- `src/components/GuideView.tsx`：软件指南，无需修改
- `src/i18n/I18nContext.tsx`：现有 i18n 上下文，无需修改
- `src/character/PlaceholderCharacter.tsx`：「小念」占位角色，保持不变

---

### 3. 数据结构与接口

```mermaid
classDiagram
    class Role {
        +string id
        +string name
        +string avatar_path
        +string gender
        +number|null age
        +string occupation
        +string short_intro
        +string personality
        +string background
        +string appearance
        +string world_setting
        +string key_memories
        +string rules
        +string example_dialogue
        +string first_message
        +number affinity
        +number affinity_factor
        +string model_config_id
        +string[] ruleIds
        +number|null bond
        +number|null level
        +string|null relation
        +boolean memoryIsolation
        +string created_at
        +string updated_at
        +boolean isBuiltin()
    }
    
    class AppSettings {
        +globalModelParams: ModelParams
        +models: ModelConfig[]
        +firstRunDone: boolean
        +tutorialDone: boolean
        +lang: Lang
    }
    
    class ModelConfig {
        +string id
        +string name
        +Provider provider
        +string baseUrl
        +string apiKey
        +string model
        +number maxContext
        +number? temperature
        +number? topP
        +number? topK
        +boolean? streamEnabled
        +boolean enabled
    }
    
    class ModelParams {
        +number temperature
        +number topP
        +number topK
    }
    
    class ModelPreset {
        <<enumeration>>
        NATURAL_BALANCED
        IMMERSIVE_ROLEPLAY
        GENTLE_COMPANION
        CREATIVE_EXPLORATION
        RIGOROUS_RATIONAL
        CUSTOM
    }
    
    class PresetConfig {
        +string name
        +number temperature
        +number topP
        +number topK
    }
    
    class I18nManager {
        +translate(lang, key, vars) string
        +getLang() Lang
        +setLang(lang) void
    }
    
    class DataManager {
        +deleteRole(id) void
        +getRoles() Role[]
        +saveRole(role) void
        +isBuiltinRole(id) boolean
    }
    
    class ElectronMain {
        +handleRolesDelete(id) void
        +interceptXiaonianFeatures(roleId, feature) boolean
    }
    
    class SettingsComponent {
        +onRerunWizard() void
        +renderPresetSelector() void
    }
    
    class RoleListComponent {
        +renderDeleteButton(role) void
    }
    
    class ModelEditorComponent {
        +handleParamChange(param, value) void
        +applyPreset(preset) void
    }
    
    Role ..|> AppSettings : references
    ModelConfig ..|> ModelParams : uses
    ModelPreset ..|> PresetConfig : defines
    RoleListComponent --> Role : displays
    SettingsComponent --> ModelEditorComponent : contains
    SettingsComponent --> I18nManager : uses
    DataManager ..|> Role : manages
    ElectronMain --> DataManager : calls
    Role ..|> ModelPreset : references preset
    
    %% Relationship annotations
    %% RoleList hides delete button for builtin roles
    %% ElectronMain intercepts delete for builtin roles
    %% DataManager.deleteRole throws for builtin roles
```

**类关系说明：**

- `Role.isBuiltin()`：判断是否为内置角色（如「小念」），通过 `id` 或 `name` 判断
- `ModelPreset`：枚举类型，5 种内置预设 + 1 种自定义状态
- `PresetConfig`：预设配置，包含 name/temperature/topP/topK
- `DataManager.deleteRole(id)`：底层拦截，若 `id` 为内置角色则抛出错误
- `ElectronMain.handleRolesDelete(id)`：IPC 层拦截，调用 `DataManager.deleteRole` 前先检查内置角色

---

### 4. 程序调用流

```mermaid
sequenceDiagram
    participant UI as 用户界面 (React)
    participant API as IPC API (src/ipc.ts)
    participant Main as Electron Main (electron/main.ts)
    participant DB as DataManager (electron/db.ts)
    
    %% Feature 1: i18n - 所有 UI 文本读取
    UI->>UI: t('key', vars)
    Note over UI: 所有用户可见文本通过 t() 读取<br/>回退链：目标语言 → zh → en → 原始键名
    
    %% Feature 2: 重新运行新手引导
    UI->>Settings: 点击「重新运行新手引导」
    Settings->>App: onRerunWizard()
    App->>App: setView('chats')
    App->>App: setShowOnboarding(true)
    OnboardingWizard->>OnboardingWizard: 显示新手引导界面
    Note over OnboardingWizard: 跳转到与「小念」的聊天界面
    
    %% Feature 3: 删除保护 - UI 层
    UI->>RoleList: 渲染角色卡列表
    RoleList->>RoleList: 判断 role.isBuiltin()
    alt 是小念
        RoleList-->>UI: 隐藏删除按钮
    else 普通角色
        RoleList-->>UI: 显示删除按钮
    end
    
    %% Feature 3: 删除保护 - 底层 IPC
    UI->>API: api.deleteRole(roleId)
    API->>Main: ipcMain.handle('roles:delete')
    Main->>Main: 检查 roleId 是否为小念
    alt 是小念
        Main-->>API: 抛出错误 "不能删除内置角色 小念"
    else 普通角色
        Main->>DB: dm.deleteRole(id)
        DB-->>Main: 删除成功
        Main-->>API: 成功
    end
    
    %% Feature 3: 功能限制 - 10 项功能拦截
    UI->>API: api.<feature>(roleId, params)
    API->>Main: ipcMain.handle('<feature>')
    Main->>Main: 检查 roleId 是否为小念
    alt 是小念
        Main-->>API: 拦截，返回错误 "小念禁止使用此功能"
    else 普通角色
        Main->>DB/其他: 正常执行功能
    end
    
    %% Feature 4: 模型参数预设
    UI->>ModelEditor: 选择预设
    ModelEditor->>ModelEditor: 应用预设 (temperature, topP, topK)
    ModelEditor->>ModelEditor: 状态设为所选预设名称
    
    UI->>ModelEditor: 手动修改 temperature/topP/topK
    ModelEditor->>ModelEditor: 状态设为「自定义」
    
    UI->>ModelEditor: 手动修改其他参数
    ModelEditor->>ModelEditor: 状态不变（保持当前预设或自定义）
```

---

### 5. Anything UNCLEAR (未确认事项)

| # | 问题 | 假设 |
|---|------|------|
| 1 | 「小念」的 roleId 如何确定？是否有固定 ID？ | 假设「小念」可通过 `name === '小念'` 或特定内置 ID 识别，需在运行时通过 `PlaceholderCharacter` 或内置种子数据确定 |
| 2 | 10 项功能限制的具体 IPC 处理函数分布在哪些文件？ | 假设在 `electron/main.ts` 中的各个 `ipcMain.handle` 处，需要逐一检查并添加拦截逻辑 |
| 3 | 模型参数预设是保存在每个模型配置中，还是全局设置？ | 假设保存在每个 `ModelConfig` 中，作为 `preset` 字段（'natural' | 'immersive' | 'gentle' | 'creative' | 'rigorous' | 'custom'） |
| 4 | i18n 缺失翻译键的具体数量和分布？ | 需要扫描所有硬编码文本，假设约 50-100 个缺失键需要补齐 |
| 5 | 「重新运行新手引导」后是否需要创建「小念」角色（如果用户已删除）？ | 假设「小念」为内置角色，不可删除，始终存在；引导直接跳转到与其聊天 |
| 6 | 10 项功能中「联网搜索」的具体实现入口？ | 假设在 `electron/main.ts` 的 AI 请求处理链中，需要添加拦截点 |

---

## Part B: 任务分解

### 6. Required Packages

```
- 无新增第三方依赖：复用现有 React + TypeScript + Electron + Vite 技术栈
```

### 7. Task List (ordered by dependency)

**约束说明：**
- 最大任务数：5 个（硬性上限）
- 最小粒度：每个任务至少包含 3 个相关文件
- 第一个任务必须是「项目基础设施」
- 按功能模块/层次分组，不按单文件拆分

| Task ID | 任务名称 | 源文件 | 依赖 | 优先级 |
|---------|---------|--------|------|--------|
| T01 | 项目基础设施 | `package.json`, `vite.config.ts`, `tsconfig.json`, `tsconfig.node.json`, `src/main.tsx`, `src/App.tsx`, `electron/main.ts`, `electron/db.ts`, `src/types.ts`, `src/i18n/translations.ts`, `src/i18n/I18nContext.tsx` | - | P0 |
| T02 | i18n 全覆盖与缺失翻译补齐 | `src/components/*.tsx` (全部), `src/i18n/translations.ts`, `src/i18n/locales/de.json`, `src/i18n/locales/en.json`, `src/i18n/locales/fr.json`, `src/i18n/locales/ja.json`, `src/i18n/locales/ko.json`, `src/i18n/locales/es.json`, `src/i18n/locales/pt.json`, `src/i18n/locales/ru.json`, `src/i18n/locales/zh-Hant.json` | T01 | P0 |
| T03 | 小念删除保护与功能限制（底层） | `electron/main.ts`, `electron/db.ts`, `src/components/RoleList.tsx`, `src/types.ts` | T01 | P0 |
| T04 | 重新运行新手引导跳转到聊天 | `src/components/Settings.tsx`, `src/App.tsx`, `src/i18n/translations.ts` | T01 | P1 |
| T05 | 模型参数预设与手动微调 | `src/components/Settings.tsx`, `src/components/ModelEditor.tsx`, `src/components/ModelPresetSelector.tsx` (新建), `src/types.ts`, `src/i18n/translations.ts` | T01 | P1 |

### 8. Shared Knowledge (共享知识)

```
- 所有 API 响应格式：{ code, data, message }
- 所有日期存储为 ISO 8601 UTC 字符串
- i18n 回退链：目标语言 → zh → en → 原始键名
- 小念识别方式：通过 name 字段为 '小念' 或内置角色 ID 判断
- 模型参数预设仅修改 temperature、topP、topK 三项
- 手动修改 temperature/topP/topK 任意一项后，预设状态变为「自定义」
- 手动微调其他参数（如 maxTokens, frequencyPenalty 等）不改变预设状态
- 不得使用 `any` 类型，不得关闭 TypeScript 检查
- 所有硬编码用户可见文本必须通过 t() 函数读取
```

### 9. Task Dependency Graph

```mermaid
graph TD
    T01[项目基础设施] --> T02[i18n 全覆盖]
    T01 --> T03[小念删除保护与功能限制]
    T01 --> T04[重新运行新手引导]
    T01 --> T05[模型参数预设]
    
    T02 --> T03
    T03 --> T04
    T04 --> T05
    
    style T01 fill:#e1f5e1,stroke:#333
    style T02 fill:#e1f5e1,stroke:#333
    style T03 fill:#e1f5e1,stroke:#333
    style T04 fill:#fff3cd,stroke:#333
    style T05 fill:#fff3cd,stroke:#333
```

---

### 任务详细说明

#### T01: 项目基础设施

**验收标准：**
- `tsc --noEmit` 零错误（基线已满足，不得引入新错误）
- 所有现有功能正常运行，不引入任何破坏性变更
- 配置文件（`package.json`, `vite.config.ts`, `tsconfig.json` 等）保持不变或仅做向后兼容的增量改动

**源文件：**
- `package.json` - 依赖声明（无新增依赖）
- `vite.config.ts` - 构建配置
- `tsconfig.json` / `tsconfig.node.json` - TypeScript 配置
- `src/main.tsx` - 应用入口
- `src/App.tsx` - 根组件，视图路由
- `electron/main.ts` - Electron 主进程入口
- `electron/db.ts` - 数据层 DataManager
- `src/types.ts` - 共享类型定义
- `src/i18n/translations.ts` - i18n 基准字典
- `src/i18n/I18nContext.tsx` - i18n React 上下文

---

#### T02: i18n 全覆盖与缺失翻译补齐

**目标：** 所有用户可见文本通过 `t()` 读取，禁止硬编码；补齐 10 种语言的缺失翻译键。

**验收标准：**
1. `src/components/*.tsx` 中所有用户可见字符串均已替换为 `t('key')` 调用
2. 动态生成文本、错误提示、通知、工具提示、不同状态内容均通过 i18n 读取
3. `src/i18n/translations.ts` 中新增所有缺失的 zh/en 基准键
4. 8 个 locale JSON 文件（de/en/fr/ja/ko/es/pt/ru/zh-Hant）补齐所有缺失翻译键
5. 缺键回退链正常：目标语言 → zh → en → 原始键名
6. `tsc --noEmit` 零错误

**源文件：**
- `src/components/Settings.tsx` - 300KB 大文件，包含大量硬编码文本
- `src/components/RoleList.tsx` - 已部分 i18n，需检查剩余硬编码
- `src/components/ModelEditor.tsx` - 已部分 i18n，需检查剩余硬编码
- `src/components/OnboardingWizard.tsx` - 已部分 i18n，需检查剩余硬编码
- `src/components/App.tsx` - 包含部分硬编码文本
- `src/i18n/translations.ts` - zh/en 基准字典（315KB）
- `src/i18n/locales/de.json` - 德语翻译
- `src/i18n/locales/en.json` - 英语翻译（需确认是否存在）
- `src/i18n/locales/fr.json` - 法语翻译
- `src/i18n/locales/ja.json` - 日语翻译
- `src/i18n/locales/ko.json` - 韩语翻译
- `src/i18n/locales/es.json` - 西班牙语翻译
- `src/i18n/locales/pt.json` - 葡萄牙语翻译
- `src/i18n/locales/ru.json` - 俄语翻译
- `src/i18n/locales/zh-Hant.json` - 繁体中文翻译

**依赖：** T01

---

#### T03: 小念删除保护与功能限制（底层）

**目标：** 小念不能被用户删除（UI 隐藏 + 底层 API 拦截）；10 项功能限制在实际功能调用层生效。

**验收标准：**
1. `RoleList.tsx`：对「小念」角色卡隐藏删除按钮（UI 层）
2. `electron/main.ts`：`ipcMain.handle('roles:delete')` 拦截，拒绝删除小念
3. `electron/db.ts`：`DataManager.deleteRole(id)` 底层拦截，若 id 为小念则抛出错误
4. 10 项功能（主动消息、关系值、随机事件、联网搜索、场景生图、生视频、生图、故事线、长记忆、AI 总结记忆）在调用层按 `roleId` 拦截
5. 小念的正常聊天、基础记忆、聊天历史不受影响
6. `tsc --noEmit` 零错误

**源文件：**
- `electron/main.ts` - IPC 处理函数，添加删除保护和功能拦截
- `electron/db.ts` - `DataManager.deleteRole()` 底层保护
- `src/components/RoleList.tsx` - 隐藏小念的删除按钮
- `src/types.ts` - 新增 `isBuiltin()` 方法或内置角色标记

**依赖：** T01

---

#### T04: 重新运行新手引导跳转到聊天

**目标：** 点击「重新运行新手引导」按钮后，直接跳转到与「小念」的聊天界面，无需经过中间页面。

**验收标准：**
1. `Settings.tsx` 中「重新运行新手引导」按钮点击后，直接 `setView('chats')` + `setShowOnboarding(true)`
2. 跳转后能正常进入聊天，状态正确（显示「小念」的聊天界面）
3. 保留现有新手引导逻辑（OnboardingWizard 不做修改）
4. i18n key `settings.rerunWizard` 和 `tutorial.rerun` 已定义
5. `tsc --noEmit` 零错误

**源文件：**
- `src/components/Settings.tsx` - 修改 `onRerunWizard` 回调处理
- `src/App.tsx` - 修改 `onRerunWizard` 传入的回调函数
- `src/i18n/translations.ts` - 确保相关 i18n key 存在

**依赖：** T01

---

#### T05: 模型参数预设与手动微调

**目标：** 在 Settings.tsx 和 ModelEditor.tsx 中增加 5 种内置参数预设，支持手动微调状态管理。

**验收标准：**
1. 新增 `ModelPresetSelector` 组件（`src/components/ModelPresetSelector.tsx`）
2. 五种内置预设：自然均衡 (0.75/0.90/40)、沉浸角色扮演 (0.90/0.95/50)、温柔陪伴 (0.75/0.90/40)、创意探索 (1.00/0.95/60)、严谨理性 (0.50/0.85/30)
3. 预设只修改 Temperature、Top P、Top K 三个参数
4. 手动修改这三个参数任意一项后，状态变为「自定义」
5. 手动微调其他参数不改变预设状态
6. 用户可随时重新选择预设恢复对应三个参数
7. i18n 化所有相关 UI 文本
8. `tsc --noEmit` 零错误

**源文件：**
- `src/components/ModelPresetSelector.tsx` - 新建，预设选择器组件
- `src/components/Settings.tsx` - 集成预设选择器
- `src/components/ModelEditor.tsx` - 添加预设状态管理
- `src/types.ts` - 新增 `ModelPreset` 类型、`preset` 字段到 `ModelConfig`
- `src/i18n/translations.ts` - 新增预设相关 i18n key

**依赖：** T01

---

### 预估工作量

| 任务 | 预估工时 | 难度 | 风险 |
|------|---------|------|------|
| T01 基础设施 | 0.5 天 | 低 | 低 |
| T02 i18n 全覆盖 | 3-5 天 | 中 | 中（需检查大量文件） |
| T03 小念保护 | 1-2 天 | 中 | 中（底层拦截需准确） |
| T04 引导跳转 | 0.5 天 | 低 | 低 |
| T05 参数预设 | 1-2 天 | 中 | 中（状态管理逻辑） |

**总计：约 6-10.5 天**

---

### 验收检查清单

- [ ] `tsc --noEmit` 零错误
- [ ] 所有用户可见文本通过 `t()` 读取，无硬编码
- [ ] 10 种语言翻译键完整，缺键回退正常
- [ ] 小念删除按钮在 UI 中隐藏
- [ ] 小念删除 IPC 接口返回错误
- [ ] 小念 10 项功能在底层被拦截
- [ ] 重新运行新手引导直接跳转到与小念的聊天
- [ ] 模型参数 5 种预设正确应用
- [ ] 手动修改 temperature/topP/topK 后状态变为「自定义」
- [ ] 手动修改其他参数不改变预设状态
- [ ] 现有功能不受影响（回归测试）

---

> **架构师签名：** Bob (software-architect)  
> **输出文件：** `docs/system_design_v3.0.43.md` (本文档)  
> **配套图表：** `docs/sequence-diagram.mermaid`, `docs/class-diagram.mermaid`