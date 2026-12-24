# 架构设计：面板弹出/收回线性动画补齐与系统原生样式重绘（3.0.50 正式版增量）

**项目**：念语 (Nianyu-Chat) Electron + React + TypeScript + Vite AI 聊天客户端  
**版本**：本地 3.0.49 → 3.0.50 正式版（tag `v3.0.50`，作者「前方」）  
**依赖 PRD**：`PRD-anim-panel-3050-release.md`（需求 ID R1~R13，验收标准见 PRD 第 9 节）  
**编写人**：软件架构师 Bob  
**语言**：中文  
**输出文件**：`ARCH-anim-panel-3050-release.md`（本文档）

---

## Part A: 系统设计

### 1. 实现方案

#### 1.1 核心技术难点

| 难点 | 说明 | 对应需求 |
|------|------|---------|
| 搜索历史普通态删除按钮位置修正 | 普通态条目未使用 `history-detail-row` flex 布局，`×` 按钮贴着字且不在行最右端；需复用详情态的 flex 布局，使 `history-term` 占剩余空间并 ellipsis，`×` 位于行最右端 | R1 |
| 详情入口条件调整 | 将显示条件从 `searchHistory.length > 0` 改为 `> 5`；≤5 条时不渲染「详情/收起」，每条直接显示删除按钮 | R2 |
| 原生表单控件全体重绘 | 全项目共 17 处已知 `<select>`（Settings.tsx 9 处 + 其他文件 8 处）及多处 `<input>` 默认样式，需全部替换为自定义 UI，**不引入新依赖**，复用 `SelectMenu.tsx` 作为模板 | R3/R4 |
| 动画与门控集成 | 新增下拉/选择面板使用 `popupLinearIn/Out` 关键帧，选择器登记到 `animControl.ts` 的 `search`/`ctxmenu`/`panel` 分组，受三档开关控制 | R5/R6 |
| 红线约束 | 不动 `ChatWindow.tsx` 底部「回到底部」闪现逻辑；不动拖动延迟代码；不动 `variables.css` 14 套主题变量值 | R7 |

#### 1.2 框架与库选型（均沿用既有技术栈，无新增依赖）

| 层级 | 选型 | 理由 |
|------|------|------|
| UI 框架 | React 18 + Vite + TypeScript | 现有技术栈，保持不变 |
| 动画关键帧 | `src/styles/index.css` 中已定义的 `popupLinearIn`（0.16s linear，translateY(-6px)→none，opacity 0→1）与 `popupLinearOut`（0.15s linear forwards） | 复用既有动画标准，无需新增 CSS |
| 缩入卸载 Hook | `src/hooks/useRetract.ts`，签名 `useRetract<T>(value, durationMs=RETRACT_MS, groupId='ctxmenu')`，**签名不可变**，16 处调用点零改动 | 现有 Hook 已成熟，直接复用 |
| 自定义下拉组件 | `src/components/SelectMenu.tsx`（button 触发 + `.select-menu-panel` 面板 + `popupLinearIn/Out` 动效 + `useRetract` 缩入） | PRD 明确要求复用作为模板 |
| 动画门控 | `src/utils/animControl.ts`，`ANIM_GROUPS`（19 个分组），`isGroupEnabled()`，`applyAnimControl()` | 现有三档制门控机制，新增选择器登记即可 |
| 样式 | CSS 模块化 + CSS 变量（`variables.css` 主题变量） | 14 套主题已定义，不改动变量值 |

#### 1.3 架构模式

- **组件化架构**：基于 React 函数组件，自定义下拉/选择组件替代原生 `<select>`、`<input>` 默认样式
- **动画模式**：CSS 关键帧（`popupLinearIn/Out`）+ `useRetract` 延迟卸载，动画通过 `animControl.ts` 分组门控
- **状态模式**：React 本地状态（`useState`）管理面板打开/关闭，`useRetract` 管理缩入过渡
- **门控模式**：`applyAnimControl(doc, settings, kind)` 将档位应用到 document，内联动画通过 `isGroupEnabled(settings, groupId)` 门控

---

### 2. 文件列表

#### 2.1 待修改文件

| 文件路径 | 修改内容 | 相关需求 |
|---------|---------|---------|
| `src/components/Settings.tsx` | 搜索历史面板 R1/R2 修正（~2093~2164 行）；替换 9 处原生 `<select>`（2673, 3671, 3772, 3808, 4240, 5130, 5305, 5383, 6231 行）；更新 `SETTING_SEARCH_INDEX` | R1/R2/R3/R4/R13 |
| `src/styles/index.css` | 普通态搜索历史条目 flex 布局样式（`.settings-search-history .search-suggest-item` 非详情态）；自定义下拉面板样式（如 SelectMenu 所需类缺失则补充） | R1/R4/R5 |
| `src/utils/animControl.ts` | `search`/`ctxmenu`/`panel` 分组新增选择器，用于新下拉面板的动画门控 | R6/R11 |
| `src/i18n/translations.ts` | 新增/更新 zh+en i18n 键（含新增动画分组标签、新 UI 文本） | R9 |
| `src/i18n/locales/de.json` | 同步 i18n 键（无缺失、无空值、占位符一致） | R9 |
| `src/i18n/locales/es.json` | 同上 | R9 |
| `src/i18n/locales/fr.json` | 同上 | R9 |
| `src/i18n/locales/ja.json` | 同上 | R9 |
| `src/i18n/locales/ko.json` | 同上 | R9 |
| `src/i18n/locales/pt.json` | 同上 | R9 |
| `src/i18n/locales/ru.json` | 同上 | R9 |
| `src/i18n/locales/zh-Hant.json` | 同上 | R9 |
| `src/components/GuideView.tsx` | 与根目录 `使用说明.md` 内容一致 | R8 |
| `使用说明.md` | 新增搜索历史、自定义下拉、动画控制等功能说明 | R8 |
| `README.md` | 功能描述与实际一致，删除凭空捏造内容 | R8/R13 |
| `src/components/MiniChat.tsx` | 检查新功能在小窗中是否同步生效（`applyAnimControl(document, settings, 'main')` 已调用） | R10 |

#### 2.2 待新建文件

| 文件路径 | 新建内容 | 相关需求 |
|---------|---------|---------|
| `src/components/CustomSelect.tsx` | 基于 `SelectMenu.tsx` 模板的设置页专用自定义选择组件封装（适配 settings 的 value/onChange 模式，支持 `popupLinearIn/Out` 动效） | R3/R4/R5 |

> 注：PRD 明确要求「不引入新依赖；复用既有 SelectMenu.tsx 作为自定义下拉组件模板」。`CustomSelect.tsx` 为轻量封装，不引入任何第三方库，仅复用 `SelectMenu` 的 DOM 结构与动画模式。若工程师判断直接在 `Settings.tsx` 内使用 `SelectMenu` 更简洁，可不新建此文件，改为直接替换。

---

### 3. 数据结构和接口

以下使用 Mermaid `classDiagram` 定义核心数据结构与接口关系。

```mermaid
classDiagram
    %% 数据模型
    class SelectOption {
        <<interface>>
        +string value
        +React.ReactNode label
        +boolean disabled
        +React.ReactNode tooltip
    }

    class SelectMenuProps {
        <<interface>>
        +string value
        +function onChange(value: string)
        +SelectOption[] options
        +boolean disabled
        +string className
        +CSSProperties style
        +string title
        +string placeholder
    }

    class RetractState {
        <<interface>>
        +T|null shown
        +boolean leaving
    }

    class AnimGroupDef {
        <<interface>>
        +string id
        +string labelKey
        +string[] selectors
        +Partial<Record<AnimDocKind, string[]>> docSelectors
    }

    class AppSettings {
        <<interface>>
        +boolean enableAnimations
        +'all-on'|'all-off'|'custom' animMode
        +Record<string, boolean> animGroups
        +number animSpeed
        +string animSpeedPreset
        +number animSpeedSeconds
        +Record<string, boolean> animGroupSpeedCustom
        +Record<string, number> animGroupSpeedSecs
        +Record<string, number> animGroupSpeedPresets
        +string searchProvider
        +string searchApiKey
        +string deepThinkLevel
        +number chatTimeGroupMinutes
    }

    class SettingsSearchItem {
        <<interface>>
        +string id
        +string key
        +string sub
        +string kw
    }

    %% 服务/组件类
    class SelectMenu {
        <<React Component>>
        +useRetract()
        +reposition()
        +openMenu()
        +close()
        +choose()
    }

    class CustomSelect {
        <<React Component>>
        +SelectMenu wrapper
    }

    class useRetract {
        <<Hook>>
        +RetractState<T>(value, durationMs, groupId)
        +scaledRetractMs()
        +isRetractSuppressed()
    }

    class animControl {
        <<Utility Module>>
        +ANIM_GROUPS: AnimGroupDef[]
        +isGroupEnabled(settings, groupId)
        +applyAnimControl(doc, settings, kind)
        +getAnimMode(settings)
        +getGroupAnimSpeed(settings, groupId)
    }

    class Settings {
        <<React Component>>
        +searchHistory: string[]
        +historyDetail: boolean
        +SETTING_SEARCH_INDEX: SettingsSearchItem[]
    }

    %% 关系
    SelectMenu ..|> SelectOption : uses
    SelectMenu ..|> SelectMenuProps : props
    SelectMenu ..|> useRetract : calls
    CustomSelect ..|> SelectMenu : wraps
    CustomSelect ..|> SelectMenuProps : props
    useRetract ..|> RetractState : returns
    useRetract ..|> animControl : reads isGroupEnabled / readAnimSpeed
    animControl ..|> AnimGroupDef : manages
    Settings ..|> SelectMenu : uses (replaces native select)
    Settings ..|> CustomSelect : uses
    Settings ..|> SettingsSearchItem : manages
    Settings ..|> AppSettings : reads/writes
```

**接口说明：**

- `SelectOption`：下拉选项定义，复用 `SelectMenu.tsx` 中已有接口，无需修改。
- `SelectMenuProps`：`SelectMenu` 组件属性，`value` 为字符串，`onChange` 返回字符串。
- `RetractState<T>`：`useRetract` 返回值，`shown` 为渲染用值（缩入期间保留最后一次非空值），`leaving` 标记缩入阶段。
- `AnimGroupDef`：动画分组定义，`id` 为分组标识（如 `search`、`ctxmenu`、`panel`），`selectors` 为 CSS 选择器数组。
- `AppSettings`：应用设置，仅列出与本 PRD 相关的字段。`animGroups` 缺失的 key 视为开启。
- `SettingsSearchItem`：设置搜索索引项，用于 `SETTING_SEARCH_INDEX`。

---

### 4. 程序调用流程

以下使用 Mermaid `sequenceDiagram` 定义三个关键场景的状态流转。

#### 4.1 搜索历史面板打开/关闭流转（R1/R2）

```mermaid
sequenceDiagram
    participant User as 用户
    participant Settings as Settings.tsx
    participant Hook as useRetract
    participant CSS as index.css 关键帧
    participant AnimCtrl as animControl.ts

    User->>Settings: 聚焦搜索框（空查询）
    Settings->>Settings: setShowSuggest(true), setHistoryDetail(false)
    Settings->>Hook: useRetract(shownRect, 160, 'search')
    Hook->>AnimCtrl: readAnimSpeed(document) / isGroupEnabled('search')
    AnimCtrl-->>Hook: 返回速度倍率 / 分组开关状态
    Hook-->>Settings: 返回 { shown, leaving }
    Settings->>CSS: 渲染 .settings-search-history (popupLinearIn)
    CSS-->>Settings: 0.16s 线性弹入

    alt 历史记录 > 5 条
        User->>Settings: 点击「详情/收起」
        Settings->>Settings: setHistoryDetail(true)
        Settings->>CSS: 渲染 history-detail-row flex 布局 (所有条目)
        CSS-->>Settings: history-term flex:1 + ellipsis, × 在最右端
    else 历史记录 ≤5 条
        User->>Settings: 查看普通态（最近 5 条）
        Settings->>CSS: 渲染 history-detail-row flex 布局（普通态也应用）
        CSS-->>Settings: history-term flex:1 + ellipsis, × 在最右端
        Settings->>Settings: 不渲染「详情/收起」按钮（条件 >5 不满足）
    end

    User->>Settings: 点击 × 删除按钮
    Settings->>Settings: e.stopPropagation(), removeHistory(term)
    Settings->>Settings: 重新渲染剩余条目

    User->>Settings: 搜索框失焦 / 输入内容
    Settings->>Settings: setShowSuggest(false), setHistoryDetail(false)
    Hook->>Hook: 缩入动画 (popupLinearOut, 0.15s)
    Hook-->>Settings: shown = null, 卸载 DOM
    CSS-->>Settings: 面板收回
```

#### 4.2 自定义下拉选择组件打开/选择/关闭流转（R4/R5）

```mermaid
sequenceDiagram
    participant User as 用户
    participant CustomSelect as CustomSelect.tsx
    participant SelectMenu as SelectMenu.tsx
    participant Hook as useRetract
    participant CSS as index.css 关键帧
    participant AnimCtrl as animControl.ts

    User->>CustomSelect: 点击下拉触发按钮
    CustomSelect->>SelectMenu: openMenu()
    SelectMenu->>SelectMenu: reposition() 计算面板位置
    SelectMenu->>Hook: useRetract(open ? rect : null, durationMs, groupId)
    Hook->>AnimCtrl: readAnimSpeed() / isGroupEnabled(groupId)
    AnimCtrl-->>Hook: 返回倍率 / 分组开关
    Hook-->>SelectMenu: 返回 { shown, leaving }
    SelectMenu->>CSS: 渲染 .select-menu-panel (popupLinearIn)
    CSS-->>SelectMenu: 0.16s 线性弹入

    User->>SelectMenu: 点击选项 / 回车选择
    SelectMenu->>CustomSelect: onChange(value)
    SelectMenu->>SelectMenu: setOpen(false)
    Hook->>Hook: 缩入动画 (popupLinearOut)
    Hook-->>SelectMenu: shown = null 后卸载面板 DOM
    CSS-->>SelectMenu: 0.15s 线性收回

    CustomSelect->>Settings: patch({ ... }), api.saveSettings(...)
```

#### 4.3 动画三档开关切换流转（R6/R11）

```mermaid
sequenceDiagram
    participant User as 用户
    participant Settings as Settings.tsx
    participant ThemeCtx as ThemeContext.tsx
    participant AnimCtrl as animControl.ts
    participant DOM as document.documentElement

    User->>Settings: 切换动画档位（all-on / all-off / custom）
    Settings->>ThemeCtx: 更新 settings.animMode / animGroups
    ThemeCtx->>AnimCtrl: applyAnimControl(document, settings, 'main')
    
    alt all-on
        AnimCtrl->>DOM: 移除 .anim-off 类，移除 data-anim-off
        AnimCtrl->>DOM: 移除 data-anim-pergroup
    else all-off
        AnimCtrl->>DOM: 挂 .anim-off 类（全局 kill）
        AnimCtrl->>DOM: 移除 data-anim-off
    else custom
        AnimCtrl->>DOM: 不挂 .anim-off
        AnimCtrl->>DOM: 写入 data-anim-off="被关分组 id 列表"
        AnimCtrl->>DOM: 挂 data-anim-pergroup="1"
    end
    
    AnimCtrl->>DOM: 写入 --anim-speed 及 --anim-speed-<groupId> 变量
    AnimCtrl->>AnimCtrl: ensureGateStyle（注入分组门禁 <style>）
    DOM-->>CSS: 相应分组的 animation/transition 被杀或保留
    CSS-->>User: 新下拉/搜索面板动画随开关开启/关闭
```

---

### 5. 任何不明确之处

| 序号 | 问题 | 说明 | 预期澄清来源 |
|------|------|------|-------------|
| Q1 | 联网搜索搜索源选择界面具体位于哪个文件/组件？ | PRD 第 5.2 节列为「待定位具体文件」，需工程师全量搜索原生 `<select>` 后定位 | 工程师全量搜索，定位后补充到 T03 |
| Q2 | 除已列清单外，全软件还有哪些原生 `<select>`、`<input>` 默认样式、`<button>` 原生样式未重绘？ | 需全项目搜索，输出完整清单，逐一重绘 | 工程师全量搜索，T03 中输出清单 |
| Q3 | 自定义下拉/选择组件的弹出/收回动画是否复用 `popupLinearIn/Out`，还是使用等效的 `transition`？ | 建议统一使用 `popupLinearIn/Out`，确保与既有面板观感一致 | UI 设计与开发确认 |
| Q4 | 新增自定义 UI 组件在 `MiniChat.tsx` 小窗中是否需要单独注入门禁样式？ | `MiniChat.tsx` 已调用 `applyAnimControl(document, settings, 'main')`，新选择器登记到 `animControl.ts` 后会自动生效，需确认 | 开发确认 |
| Q5 | 重绘后的自定义 UI 在 14 套主题中是否全部达 WCAG AA（≥4.5:1）？ | 需运行 `npm run verify:dye-contrast` 验证 | 开发验证 |

---

## Part B: 任务分解

### 6. 所需包列表

**无新增依赖。** 沿用既有技术栈：React 18 + Vite + TypeScript + CSS 关键帧 + `useRetract` Hook + `animControl.ts` 分组门控 + `SelectMenu.tsx` 自定义下拉组件。不引入任何第三方 npm 包。

---

### 7. 任务列表（按依赖顺序排列）

**任务数量上限：5 个（硬性上限）。** 每个任务至少包含 3 个相关文件。第一个任务必须是「项目基础设施」。

#### T01: 项目基础设施与基线确认

- **任务 ID**: T01
- **任务名称**: 项目基础设施与基线确认
- **源文件**: `package.json`, `vite.config.ts`, `tsconfig.json`, `tsconfig.node.json`, `index.html`, `src/main.tsx`, `src/App.tsx`
- **依赖**: 无
- **优先级**: P0
- **完成验收点**:
  1. `npm install` 成功，无缺失依赖
  2. `npm run build` 成功，生成 dist 目录，无构建错误
  3. 创建功能分支（如 `feature/anim-panel-3050`）
  4. 记录基线行为：拖动延迟、ChatWindow 底部闪现、`variables.css` 14 套主题变量值、现有动画三档开关状态
  5. 确认 `ChatWindow.tsx` 底部闪现逻辑、拖动延迟代码、`variables.css` 14 套主题变量值在本次任务中**零改动**
- **红线确认**: 不动 `ChatWindow.tsx` 底部闪现、不动拖动延迟、不动 `variables.css`

#### T02: 搜索历史面板 R1/R2 修正

- **任务 ID**: T02
- **任务名称**: 搜索历史面板 R1/R2 修正（删除按钮位置 + 详情入口条件）
- **源文件**: `src/components/Settings.tsx`, `src/styles/index.css`, `src/i18n/translations.ts`
- **依赖**: T01
- **优先级**: P0
- **完成验收点**:
  1. `Settings.tsx` ~2093~2164 行：普通态历史条目 className 应用 `history-detail-row` flex 布局，`history-term` 占剩余空间并 ellipsis，`×` 按钮位于行最右端，与详情态位置一致
  2. `Settings.tsx` 第 2143 行：`searchHistory.length > 0` 改为 `searchHistory.length > 5`；≤5 条时不渲染「详情/收起」按钮；普通态每条直接显示删除按钮
  3. `src/styles/index.css`：普通态 `.settings-search-history .search-suggest-item`（非 `history-detail-row` 类）补充 flex 布局样式，使 `history-term` ellipsis、`×` 在最右端
  4. `src/i18n/translations.ts`：如有新增 UI 文本，补充 zh+en 键
  5. QA 验证：普通态下每条历史右侧 `×` 按钮与详情态位置一致；长词被 ellipsis 省略，不挤压按钮区；≤5 条时「详情/收起」不显示
- **红线确认**: 不动 `ChatWindow.tsx` 底部闪现、不动拖动延迟、不动 `variables.css`

#### T03: 原生表单控件全体重绘（Settings.tsx 9 处 select + 新建 CustomSelect）

- **任务 ID**: T03
- **任务名称**: 原生表单控件全体重绘（替换 Settings.tsx 中 9 处 `<select>`，新建 CustomSelect 组件，添加 popupLinearIn/Out 动效）
- **源文件**: `src/components/Settings.tsx`, `src/styles/index.css`, `src/components/CustomSelect.tsx`（新建）
- **依赖**: T01, T02
- **优先级**: P0
- **完成验收点**:
  1. 全项目搜索原生 `<select>`、`<input>` 默认样式、`<button>` 原生样式，输出完整位置清单（文件 + 行号 + 控件类型），无遗漏（回应 PRD R3/Q2）
  2. `Settings.tsx` 9 处原生 `<select>`（2673, 3671, 3772, 3808, 4240, 5130, 5305, 5383, 6231 行）替换为 `CustomSelect`（或直接使用 `SelectMenu`），不再出现系统原生下拉箭头
  3. `Settings.tsx` 第 5130 行搜索源选择（auto/bing/baidu/duckduckgo/tavily/serpapi）替换为自定义下拉，带 `popupLinearIn/Out` 弹出/收回动效
  4. 新建 `src/components/CustomSelect.tsx`：基于 `SelectMenu.tsx` 模板的轻量封装，适配 settings 的 value/onChange 模式，面板使用 `popupLinearIn/Out` 动效，受 `useRetract` 缩入控制
  5. `src/styles/index.css`：补充自定义下拉面板所需 CSS 类（如 `.select-menu-panel` 相关动画类，若 SelectMenu 已覆盖则无需新增）
  6. QA 验证：不再出现系统原生下拉箭头、原生输入框默认边框/背景；每个重绘的下拉面板显示/隐藏时有 0.15s~0.16s 线性过渡
- **红线确认**: 不动 `ChatWindow.tsx` 底部闪现、不动拖动延迟、不动 `variables.css`

#### T04: 动画门控登记与 i18n 同步

- **任务 ID**: T04
- **任务名称**: 动画门控登记与 i18n 同步（animControl.ts 新增选择器 + 10 处 i18n 键集合一致）
- **源文件**: `src/utils/animControl.ts`, `src/i18n/translations.ts`, `src/i18n/locales/de.json`, `src/i18n/locales/es.json`, `src/i18n/locales/fr.json`, `src/i18n/locales/ja.json`, `src/i18n/locales/ko.json`, `src/i18n/locales/pt.json`, `src/i18n/locales/ru.json`, `src/i18n/locales/zh-Hant.json`
- **依赖**: T01, T03
- **优先级**: P0
- **完成验收点**:
  1. `src/utils/animControl.ts`：`search` 分组新增联网搜索搜索源自定义下拉面板选择器；`ctxmenu` 分组新增各类自定义下拉/选择面板选择器；`panel` 分组新增设置面板内自定义输入弹出层选择器
  2. 新动画在 `custom` 档下可独立开关；`all-off` 下全部停止；`all-on` 下全部播放
  3. `src/i18n/translations.ts`：新增/更新 zh+en 块（含新增动画分组标签 `animCtl.group*`、新 UI 文本）
  4. 8 个 locale JSON 文件与 `translations.ts` 的键集合完全一致，无缺失、无空值、占位符一致
  5. 运行 `npm run verify:i18n-coverage` 和 `npm run verify:i18n` 通过
- **红线确认**: 不动 `ChatWindow.tsx` 底部闪现、不动拖动延迟、不动 `variables.css`

#### T05: 收尾铁律与验收（R7/R8/R10-R13）

- **任务 ID**: T05
- **任务名称**: 收尾铁律与验收（GuideView/使用说明/README 同步 + SETTING_SEARCH_INDEX 更新 + 小窗同步 + 红线回归 + WCAG AA 验证）
- **源文件**: `src/components/GuideView.tsx`, `使用说明.md`, `README.md`, `src/components/Settings.tsx`（SETTING_SEARCH_INDEX），`src/components/MiniChat.tsx`
- **依赖**: T01, T02, T03, T04
- **优先级**: P1
- **完成验收点**:
  1. `src/components/GuideView.tsx` 与根目录 `使用说明.md` 内容一致（R8）
  2. `README.md` 功能描述与实际一致，删除凭空捏造内容（R8）
  3. `Settings.tsx` `SETTING_SEARCH_INDEX` 同步更新，设置搜索能搜到新增功能，点击可跳转；左侧类别快捷跳转按钮无失效（R13）
  4. `src/components/MiniChat.tsx`：新功能在小窗中同样生效（`applyAnimControl(document, settings, 'main')` 已调用，新选择器自动生效）（R10）
  5. 新动画能被设置内动画三档开关控制，计入高级动画设置，可独立开关（R11）
  6. 运行 `npm run verify:dye-contrast` 通过，14 套主题文字与背景对比度全部 ≥4.5:1（R12/R4）
  7. 红线回归：`ChatWindow.tsx` 底部闪现逻辑、拖动延迟代码、`variables.css` 14 套主题变量值 **零改动**（R7）
  8. `npm run build` 成功，无构建错误
- **红线确认**: 不动 `ChatWindow.tsx` 底部闪现、不动拖动延迟、不动 `variables.css`

---

### 8. 共享知识（跨文件约定）

| 约定项 | 说明 | 涉及文件 |
|--------|------|---------|
| i18n 10 处键集合一致 | `translations.ts` zh+en 块 + `locales/` 8 个 locale JSON，键必须完全一致、无缺失、无空值、占位符一致 | `translations.ts`, `locales/*.json` |
| 动画分组登记 | 新增动画元素选择器必须登记到 `animControl.ts` 的某个 `ANIM_GROUPS` 分组的 `selectors` 数组，否则自定义档开关无效 | `animControl.ts` |
| `useRetract` 签名不可变 | 签名 `useRetract<T>(value, durationMs=RETRACT_MS, groupId='ctxmenu')`，16 处调用点零改动 | `useRetract.ts`, 所有调用方 |
| 动画关键帧统一 | 所有新增面板弹出/收回动画必须使用 `popupLinearIn` / `popupLinearOut`（或等效 `transition: opacity/translate` 线性过渡） | `index.css`, 所有自定义下拉组件 |
| 红线不碰 | `ChatWindow.tsx` 底部「回到底部」闪现逻辑、拖动延迟代码、`variables.css` 14 套主题变量值，**严禁改动** | `ChatWindow.tsx`, 拖动延迟相关文件, `variables.css` |
| 主题变量不变 | 不改动 `variables.css` 中的 14 套主题变量值；新增 UI 组件仅使用现有 CSS 变量 | `variables.css`, `index.css` |
| 小窗同步 | `MiniChat.tsx` 已调用 `applyAnimControl(document, settings, 'main')`，新动画选择器登记后自动对小窗生效 | `MiniChat.tsx` |
| 设置索引同步 | 新增设置项必须更新 `SETTING_SEARCH_INDEX`，确保设置搜索可搜到、可跳转，左侧类别快捷跳转按钮无失效 | `Settings.tsx` |
| GuideView/使用说明一致 | `src/components/GuideView.tsx` 与根目录 `使用说明.md` 内容必须保持一致 | `GuideView.tsx`, `使用说明.md` |
| README 真实 | `README.md` 功能描述与实际一致，不得有凭空捏造内容 | `README.md` |
| WCAG AA 对比度 | 14 套主题文字与背景配色对比度 ≥4.5:1 | `index.css`, `variables.css`, 新增 UI 样式 |

---

### 9. 任务依赖图

```mermaid
graph TD
    T01[项目基础设施与基线确认] --> T02
    T01 --> T03
    T01 --> T04
    T01 --> T05
    T02 --> T03
    T02 --> T05
    T03 --> T04
    T03 --> T05
    T04 --> T05
    
    style T01 fill:#e1f5fe
    style T02 fill:#fff3e0
    style T03 fill:#fff3e0
    style T04 fill:#fff3e0
    style T05 fill:#e8f5e9
```

**依赖说明**：
- T01 无依赖，可立即开始；为后续所有任务提供基线环境
- T02 依赖 T01（需确保基线环境可用）
- T03 依赖 T01, T02（在搜索历史面板修正后进行表单控件重绘，避免样式冲突）
- T04 依赖 T01, T03（动画门控需等待新下拉组件创建后登记选择器）
- T05 依赖所有前序任务（收尾验收需在所有功能完成后进行）

---

**文档结束。** 本架构设计基于 `PRD-anim-panel-3050-release.md` 的需求 R1~R13 及验收标准。实施时以“最小改动、保持现有行为不变”原则处理，不得修改 `ChatWindow.tsx` 底部闪现逻辑、拖动延迟代码、`variables.css` 14 套主题变量值。