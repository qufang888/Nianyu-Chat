# 架构设计：面板弹出/收回线性动画补齐与多 Bug 修复

**项目**：念语 (Nianyu-Chat) Electron + React + TypeScript + Vite AI 聊天客户端  
**版本**：本地 3.0.49 → 3.0.50（本地改完、用户验收后再上传 GitHub，**绝不触碰远程仓库**）  
**输入文档**：`PRD-anim-panel-bugfix.md`（需求 ID R1~R13，验收标准见 PRD 第 4、7、10 节）  
**输出文件**：`ARCH-anim-panel-bugfix.md`（本文）、`docs/class-diagram.mermaid`、`docs/sequence-diagram.mermaid`  
**编写人**：Bob（Architect）  
**语言**：中文  
**技术栈约定**：沿用既有栈 React + Vite + TypeScript + CSS 关键帧 + `useRetract` Hook + `animControl.ts` 分组门控，**不引入新依赖**。

---

## Part A：系统设计

### 1. 实现方案

#### 1.1 核心技术难点

| 难点 | 说明 | 对应需求 |
|------|------|----------|
| 动画标准统一 | 各面板弹出/收回动画分散，部分使用 `popupLinearIn/Out`，部分使用自定义 keyframes 或无动画，需统一为项目事实标准 `popupLinearIn`（0.16s linear，translateY(-6px)→none，opacity 0→1）与 `popupLinearOut`（0.15s linear forwards，对称收回） | R1 |
| 动画门控纳入 | 新增/补齐的面板动画必须并入 `animControl.ts` 的 `ANIM_GROUPS` 分组，受 three-mode（all-on/all-off/custom）开关与分组独立开关控制 | R2, R11 |
| 搜索历史删除竞态 | 叉按钮点击触发父行 `onClick` 填词，且仅详情态渲染删除按钮，普通态（最近 5 条）无删除入口 | R4, R5 |
| 底部按钮闪现 | 切回已贴底聊天时，`scroll-to-bottom` 按钮在按钮组弹出前闪现一帧再消失，根因是 `scrollBtnGateRef` 首屏闸门与 `showScrollBtn` 状态重置的竞态 | R3 |
| 拖动延迟红线 | 用户明确要求：**严禁改动**拖动延迟相关代码，现行行为保持不变 | R6 |
| 收尾铁律 | GuideView 与 使用说明.md 一致；README 无捏造内容；i18n 10 处键集一致；MiniChat 同步；WCAG AA 14 套主题；SETTING_SEARCH_INDEX 同步 | R7~R13 |

#### 1.2 框架与库选型（无新增依赖）

| 层级 | 选型 | 理由 |
|------|------|------|
| UI 框架 | React 18 + TypeScript | 既有栈，无需变更 |
| 构建工具 | Vite | 既有配置 `vite.config.ts` |
| 样式/动画 | CSS 关键帧（`@keyframes popupLinearIn/Out`，已在 `src/styles/index.css` 定义） + 行内 `style` 定位 | 复用既有关键帧，不引入动画库 |
| 动画门控 | `src/utils/animControl.ts` (`ANIM_GROUPS`, `isGroupEnabled`, `applyAnimControl`, `data-anim-off` / `.anim-off`) | 单一真源，16 组分组已定义，新增选择器登记即可 |
| 缩入卸载 | `src/hooks/useRetract.ts`（签名 `useRetract<T>(value, durationMs=RETRACT_MS, groupId='ctxmenu')`，**签名不可变**，16 处调用点零改动） | 复用既有 Hook，仅在组件侧传不同 `groupId` |
| 状态管理 | React `useState` / `useRef` / `useLayoutEffect` | 既有模式，无新增状态库 |
| 持久化 | `localStorage`（`pushHistory`/`removeHistory`/`clearHistory`） | 既有逻辑，复用 |

#### 1.3 架构模式

- **分层**：UI 组件层（`src/components/*`）↔ 动画门控层（`src/utils/animControl.ts`）↔ 样式层（`src/styles/index.css`）↔ i18n 层（`src/i18n/*`）。
- **单一真源**：`animControl.ts` 是动画开关/速度的唯一读入口；`useRetract` 是缩入卸载的唯一 Hook；`index.css` 中的 `popupLinearIn/Out` 是弹出/收回动画的唯一关键帧标准。
- **门控模式**：three-mode（all-on/all-off/custom）互斥；custom 模式下通过 `data-anim-off~="<groupId>"` + 注入的 `<style>` 规则 `animation:none!important; transition:none!important` 实现分组独立开关；all-off 模式通过 `.anim-off` 全局 kill。
- **红线原则**：拖动延迟代码不碰；`useRetract` 签名不改；流式/打字机动画（`.stream-char` / `.pseudo-char`）不归入任何分组，恒开豁免。

---

### 2. 文件列表

所有路径相对项目根 `H:/NY/Nianyu-v3.0.30-github`。标注 `新建` / `修改` / `确认无改动`。

| 相对路径 | 操作 | 变更要点 | 关联需求 |
|----------|------|----------|----------|
| `src/utils/animControl.ts` | 修改 | 向 `panel` / `search` / `ctxmenu` 三组 `selectors` 追加遗漏面板选择器（见第 5.1 补齐清单），使新动画受三档开关与分组独立开关控制 | R1, R2, R11 |
| `src/styles/index.css` | 确认/修改 | 确认 `popupLinearIn`（0.16s linear）与 `popupLinearOut`（0.15s linear forwards）关键帧已定义；为补齐面板追加 `animation: popupLinearIn/Out` 类规则；确保 `.scroll-to-bottom` 与 `.mini-scroll-to-bottom` 不闪现（无独立关键帧，复用面板类） | R1, R3 |
| `src/hooks/useRetract.ts` | 确认无改动 | 签名不可变，16 处调用点零改动；组件侧按需传 `groupId`（如 `'search'`） | R6 |
| `src/components/Settings.tsx` | 修改 | 第 2093~2164 行搜索历史面板：普通态（最近 5 条）每条追加 `×` 删除按钮；叉按钮 `onClick` 加 `e.preventDefault()` + `e.stopPropagation()`，调用 `removeHistory(term)`，`searchQ` 不变；详情态保持不变 | R4, R5 |
| `src/components/ChatWindow.tsx` | 修改 | 复核 `showScrollBtn` 重置与 `scrollBtnGateRef` / `initialScrollPhaseRef` 时序：切回已贴底聊天时首帧 `showScrollBtn=false` 且闸门期间强制隐藏，消除闪现；切非贴底聊天正常显示 | R3 |
| `src/components/MiniChat.tsx` | 修改 | 小窗 `drawer` / `searchPanel` 等 `useRetract` 用法同步生效；若小窗有独立底部按钮，同步应用闸门逻辑 | R3, R10 |
| `src/components/SearchSuggest.tsx` | 修改 | 确认全局搜索候选面板使用 `popupLinearIn/Out`，并登记 `search`/`ctxmenu` 分组 | R1, R2 |
| `src/components/SelectMenu.tsx` | 修改 | 确认下拉选择面板使用 `popupLinearIn/Out`，登记 `ctxmenu` 分组 | R1, R2 |
| `src/components/ComboBox.tsx` | 修改 | 确认组合框下拉面板使用 `popupLinearIn/Out`，登记 `ctxmenu` 分组 | R1, R2 |
| `src/components/ChatModelPicker.tsx` | 修改 | 模型选择器下拉使用 `popupLinearIn/Out`，登记 `ctxmenu` 分组 | R1, R2 |
| `src/components/CtxMenuPortal.tsx` | 修改 | 右键菜单门户使用 `popupLinearIn/Out`，登记 `ctxmenu` 分组 | R1, R2 |
| `src/i18n/translations.ts` | 确认/修改 | zh+en 块：核对 `settings.searchHistory*` / `animCtl.group*` 等 10 处键集，无缺失、无空值、占位符一致 | R9 |
| `src/i18n/locales/*.json`（8 个） | 确认/修改 | fr/de/ja/ko/es/pt/ru/zh-Hant：与 translations.ts 键集完全一致 | R9 |
| `src/components/GuideView.tsx` | 修改 | 与根目录 `使用说明.md` 内容保持一致 | R7 |
| `使用说明.md` | 修改 | 与 `GuideView.tsx` 内容一致 | R7 |
| `README.md` | 修改 | 功能描述与实际一致，删除凭空捏造内容 | R8 |
| `src/components/Settings.tsx`（SETTING_SEARCH_INDEX） | 修改 | 设置搜索索引同步新增功能，左侧类别快捷跳转按钮无失效 | R13 |
| `src/styles/index.css`（14 套主题变量） | 确认 | WCAG AA 对比度 ≥4.5:1，14 套主题均适配（运行 `verify:dye-contrast`） | R12 |
| `docs/class-diagram.mermaid` | 新建 | 类图（见 Part A #3） | — |
| `docs/sequence-diagram.mermaid` | 新建 | 时序图（见 Part A #4） | — |

---

### 3. 数据结构和接口（类图）

类图详见 `docs/class-diagram.mermaid`，下方同步嵌入。核心说明：

- `AppSettings`：动画相关字段 `animMode` / `animGroups` / `animSpeed*` / `animGroupSpeed*`，`animControl.ts` 唯一读入口。
- `AnimGroupDef`：`ANIM_GROUPS` 单一真源，每组 `id`/`labelKey`/`selectors`/`docSelectors`。
- `AnimControl`：静态工具类，提供 `getAnimMode` / `isGroupEnabled` / `applyAnimControl` / `getGroupAnimSpeed` / `readAnimSpeed`。
- `RetractState<T>`：`useRetract` 返回，`shown`（缩入期间保留最后值）+ `leaving`（缩入中标记，调用方加 `.leaving` 类）。
- `useRetract<T>`：Hook，签名不可变，16 处调用点零改动。
- `SearchHistory`（Settings 内部逻辑）：`pushHistory` / `removeHistory` / `clearHistory` / `loadHistory`，持久化到 `localStorage`。
- `ChatWindow`：`showScrollBtn` / `scrollBtnGate` / `scrollBtnGateRef` / `initialScrollPhaseRef`，控制底部按钮显隐与闸门。
- `MiniChat`：复用 `useRetract` 的 `drawer` / `searchPanel`，与主窗同步。

```mermaid
classDiagram
    class AppSettings {
        +animMode: 'all-on' | 'all-off' | 'custom'
        +animGroups: Record<string, boolean>
        +animSpeed: number
        +animSpeedPreset: string
        +animSpeedSeconds: number
        +animGroupSpeedPresets: Record<string, number>
        +animGroupSpeedSecs: Record<string, number>
        +animGroupSpeedCustom: Record<string, boolean>
        +enableAnimations: boolean
        +animControlMode: string
    }
    class AnimGroupDef {
        <<interface>>
        +id: string
        +labelKey: string
        +selectors: string[]
        +docSelectors?: Partial<Record<'main'|'floating'|'notify'|'character', string[]>>
    }
    class AnimControl {
        +ANIM_GROUPS: AnimGroupDef[]
        +ANIM_GROUP_IDS: string[]
        +DEFAULT_ANIM_GROUPS: Record<string, boolean>
        +getAnimMode(settings): AnimMode
        +isGroupEnabled(settings, groupId): boolean
        +applyAnimControl(doc, settings, kind): void
        +getGroupAnimSpeed(settings, groupId): number
        +readAnimSpeed(doc): number
    }
    class RetractState~T~ {
        +shown: T | null
        +leaving: boolean
    }
    class useRetract {
        +<<hook>> useRetract~T~(value, durationMs = RETRACT_MS, groupId = 'ctxmenu'): RetractState~T~
    }
    class SearchHistory {
        +searchHistory: string[]
        +searchQ: string
        +historyDetail: boolean
        +showSuggest: boolean
        +pushHistory(term: string): string[]
        +removeHistory(term: string): string[]
        +clearHistory(): string[]
        +loadHistory(): string[]
    }
    class ChatWindow {
        +showScrollBtn: boolean
        +scrollBtnGate: boolean
        +scrollBtnGateRef: boolean
        +initialScrollPhaseRef: boolean
        +scrollToBottom(): void
    }
    class Settings {
        +historyPanel: RetractState
        +searchHistory: string[]
        +searchQ: string
        +historyDetail: boolean
        +setSearchQ(q: string): void
    }
    class MiniChat {
        +drawer: RetractState
        +searchPanel: RetractState
        +showScrollBtn: boolean
    }

    AnimControl --> AppSettings : reads settings
    AnimControl --> AnimGroupDef : owns 16 groups
    useRetract --> RetractState : returns state
    useRetract --> AnimControl : reads --anim-speed via readAnimSpeed
    SearchHistory --> RetractState : historyPanel uses useRetract
    Settings --> SearchHistory : manages history CRUD
    ChatWindow --> AnimControl : .scroll-to-bottom in 'panel' group
    MiniChat --> useRetract : drawer / searchPanel
    MiniChat --> ChatWindow : 同步闸门/按钮逻辑
```

---

### 4. 程序调用流程（时序图）

时序图详见 `docs/sequence-diagram.mermaid`，下方同步嵌入。重点覆盖两个场景：

#### 4.1 场景 A：搜索历史单条删除（普通态 / 详情态）—— 对应 R4、R5

用户点击历史条目右侧 `×` 删除按钮 → 必须 `e.preventDefault()` + `e.stopPropagation()`，不触发父行 `onClick`（填词）→ 调用 `removeHistory(term)` → 写回 `localStorage` → `searchHistory` 重新渲染，该条移除 → `searchQ`（搜索框 `value`）保持不变。

```mermaid
sequenceDiagram
    participant User
    participant Settings as Settings.tsx (历史列表行)
    participant SH as SearchHistory (push/remove/clear)
    participant LS as localStorage
    participant UI as 面板渲染 (settings-search-history)

    User->>Settings: 点击 × (history-remove-btn，普通态或详情态)
    Settings->>Settings: e.preventDefault(); e.stopPropagation()
    note right of Settings: 阻止冒泡，父行 onClick（填词）不被触发；搜索框 value 不变
    Settings->>SH: removeHistory(term)
    SH->>LS: 写入更新后的数组
    LS-->>SH: OK
    SH-->>Settings: 返回新数组
    Settings->>Settings: setSearchHistory(newArray)
    Settings->>UI: 重新渲染列表，该条移除
    UI-->>User: 历史记录已删除，搜索框未填词
```

#### 4.2 场景 B：切回已贴底聊天，「回到底部」按钮不闪现 —— 对应 R3

切换聊天 → `ChatWindow` 卸载重挂载（`key={type:id}`）→ `useLayoutEffect` 首帧设置 `scrollBtnGateRef=true`、`showScrollBtn=false` → 滚到底部 → 双 rAF 确认稳定贴底后 `scrollBtnGateRef=false`，再按真实位置判定 `showScrollBtn = !isNearBottom(el)`（已贴底 → false）→ 按钮保持隐藏，无闪现。用户若主动上滑，`onScroll` 闸门已解除，正常弹出按钮。

```mermaid
sequenceDiagram
    participant User
    participant CW as ChatWindow.tsx
    participant Ref as scrollBtnGateRef / initialScrollPhaseRef
    participant DOM as 滚动容器 (scrollRef)
    participant UI as scroll-to-bottom 按钮

    User->>CW: 切回已贴底聊天 A (key={type:id} 卸载重挂载)
    CW->>Ref: useLayoutEffect: scrollBtnGateRef=true, showScrollBtn=false
    CW->>DOM: scrollTop = scrollHeight (贴底)
    CW->>CW: rAF x2 确认稳定贴底
    CW->>Ref: scrollBtnGateRef=false
    CW->>UI: showScrollBtn = !isNearBottom(el) => false (已贴底)
    UI-->>User: 按钮保持隐藏，无闪现，按钮组正常弹出
    note over User,UI: 若用户主动上滑：onScroll 闸门已解除，setShowScrollBtn(true)，按钮正常弹出
```

---

### 5. 任何 UNCLEAR（待开发中回头问产品经理的点）

与 PRD 第 8 节“待确认问题”对应，补充架构视角：

| 序号 | 问题 | 影响 | 建议向谁确认 |
|------|------|------|--------------|
| Q1 | 除 `SearchSuggest`/`SelectMenu`/`ComboBox` 外，全软件还有哪些面板缺少 `popupLinearIn/Out`？需全量搜索 `useRetract` 使用情况，对比所有 portal/弹出层组件 | 决定 R1 补齐范围是否完整 | 产品经理（Alice） |
| Q2 | `scroll-to-bottom` 按钮闪现的精确根因是 `scrollBtnGateRef` 时序问题还是 `showScrollBtn` 状态重置问题？现行 `useLayoutEffect` + 双 rAF 方案是否足够 | 决定 R3 修复代码量与位置 | 产品经理 / 自身调试 |
| Q3 | 搜索历史普通态删除按钮的样式（位置、尺寸、hover 态）是否与详情态一致？ | 决定 Settings.tsx 样式实现 | UI 设计 / 产品经理 |
| Q4 | 新增动画分组是否需要在 `MiniChat.tsx` 小窗中单独注入门禁样式？`applyAnimControl` 在小窗 document 是否已调用（已见 `MiniChat.tsx:1103` 调用） | 决定 R10 小窗同步是否完整 | 产品经理 |
| Q5 | 14 套主题中是否有主题的文字/背景对比度不达 WCAG AA？运行 `verify:dye-contrast` 脚本 | 决定 R12 是否需要调主题变量 | QA / 产品经理 |
| Q6 | 拖动延迟（R6）严禁改动：是否有任何“相关代码”的界定模糊地带需进一步确认 | 避免误触红线 | 产品经理 |

**默认假设**：若上述问题在开发中未收到回复，按 PRD“最小改动、保持现有行为不变”原则处理，即只做最小必要改动，不引入新行为。

---

## Part B：任务分解

### 6. 所需包/依赖

**无新增依赖。** 沿用既有 `package.json` 依赖（React、TypeScript、Vite 等），不引入任何第三方动画库或状态库。所有动画复用 `src/styles/index.css` 中的 `popupLinearIn/Out` 关键帧，所有门控复用 `src/utils/animControl.ts`，所有缩入卸载复用 `src/hooks/useRetract.ts`。

---

### 7. 任务列表（按依赖顺序，共 5 个任务，不超过上限）

**任务划分原则**：按功能模块/层次分组，不按单文件拆分；每个任务至少包含 3 个相关文件；第一个任务为“项目基础设施”；任务之间尽量仅依赖 T01，避免过长线性依赖链。

#### T01：项目基础设施（动画分组门控登记 + CSS 关键帧基线 + i18n 新增/核对键集）

- **源文件**：`src/utils/animControl.ts`、`src/styles/index.css`、`src/i18n/translations.ts`、`src/i18n/locales/fr.json`、`src/i18n/locales/de.json`（及其余 6 个 locale JSON，共 8 个）
- **依赖**：无
- **优先级**：P0
- **完成/验收点**：
  1. `animControl.ts` 的 `panel` / `search` / `ctxmenu` 三组 `selectors` 已追加第 5.1 节全部遗漏面板选择器；新增选择器与 `popupLinearIn/Out` 类一一对应。
  2. `index.css` 中 `popupLinearIn`（0.16s linear）与 `popupLinearOut`（0.15s linear forwards）关键帧已定义且为唯一弹出/收回标准，无冗余自定义关键帧。
  3. `translations.ts` zh+en 与 8 个 `locales/*.json` 键集完全一致（`settings.searchHistory*`、`animCtl.group*` 等 10 处），无缺失、无空值、占位符一致。
  4. `useRetract.ts` 签名与 `index.css` 关键帧未作任何改动（红线确认）。

#### T02：搜索历史删除 Bug 修复与普通态删除扩展（R4、R5）

- **源文件**：`src/components/Settings.tsx`（第 2093~2164 行）、`src/i18n/translations.ts`、`src/i18n/locales/zh-CN.json`（随 translations.ts zh 块同步）
- **依赖**：T01（复用已登记的 `search` 分组与 `settings.searchHistoryRemove` i18n 键）
- **优先级**：P0
- **完成/验收点**：
  1. 普通态（最近 5 条）每条历史右侧显示 `×` 删除按钮（`.history-remove-btn`），与详情态样式一致。
  2. 叉按钮 `onClick` 执行 `e.preventDefault()` + `e.stopPropagation()`，不触发父行 `onClick` 填词；`searchQ` 保持不变。
  3. 点击叉调用 `removeHistory(term)`，该条从 `localStorage` 与列表中移除，列表重新渲染，剩余条目正常显示。
  4. 详情态下点叉行为保持不变，该条删除且搜索框不填词。
  5. 刷新后删除结果持久化生效。

#### T03：聊天底部「回到底部」按钮闪现修复（R3）

- **源文件**：`src/components/ChatWindow.tsx`、`src/styles/index.css`、`src/components/MiniChat.tsx`
- **依赖**：T01（`.scroll-to-bottom`/`.mini-scroll-to-bottom` 已在 `panel` 组登记，受门控）
- **优先级**：P0
- **完成/验收点**：
  1. 切换到已贴底聊天 → `scroll-to-bottom` 按钮 `visible` 类不添加，无单帧显示。
  2. 切换到非贴底聊天 → 按钮正常显示。
  3. 手动点击「回到底部」→ 按钮隐藏，恢复贴底跟随。
  4. `showScrollBtn` 重置与 `scrollBtnGateRef`/`initialScrollPhaseRef` 时序竞态已消除（首屏闸门期间强制隐藏，稳定后按真实位置判定）。
  5. `MiniChat.tsx` 小窗底部按钮同步不闪现（若有独立按钮）。

#### T04：全面板线性动画补齐与三档门控（R1、R2、R10、R11）

- **源文件**：`src/components/SearchSuggest.tsx`、`src/components/SelectMenu.tsx`、`src/components/ComboBox.tsx`、`src/components/ChatModelPicker.tsx`、`src/components/CtxMenuPortal.tsx`、`src/components/MiniChat.tsx`
- **依赖**：T01（`animControl.ts` 分组与 `index.css` 关键帧基线已就绪）
- **优先级**：P0
- **完成/验收点**：
  1. `SearchSuggest` / `SelectMenu` / `ComboBox` / `ChatModelPicker` / `CtxMenuPortal` 所有弹出/收回面板使用 `popupLinearIn`（显示）/`popupLinearOut`（隐藏），0.15s~0.16s 线性过渡。
  2. 各面板选择器已登记进 `animControl.ts` 对应分组（`search`/`ctxmenu`/`panel`），三档开关可控制，`custom` 档下分组独立开关。
  3. `MiniChat.tsx` 小窗内全部弹出/收回面板与主窗同步生效，动画分组与主窗一致。
  4. 流式/打字机动画（`.stream-char` / `.pseudo-char`）不归入任何分组，恒开豁免，不受三档开关影响。

#### T05：收尾铁律与全量验收（R6、R7、R8、R9、R12、R13）

- **源文件**：`src/components/GuideView.tsx`、`使用说明.md`、`README.md`、`src/i18n/translations.ts`、`src/i18n/locales/*.json`（8 个）、`src/components/Settings.tsx`（`SETTING_SEARCH_INDEX`）、`src/styles/index.css`（14 套主题变量）
- **依赖**：T01、T02、T03、T04
- **优先级**：P1
- **完成/验收点**：
  1. R6 拖动延迟：未作任何代码改动，拖拽响应时长与现行行为一致（红线确认）。
  2. R7：`src/components/GuideView.tsx` 与根目录 `使用说明.md` 内容完全一致。
  3. R8：`README.md` 功能描述与实际一致，已删除凭空捏造内容。
  4. R9：i18n 键集一致性通过 `npm run verify:i18n-coverage` / `verify:i18n`，无缺失、无空值、占位符一致。
  4. R12：运行 `npm run verify:dye-contrast`，14 套主题文字与背景对比度达 WCAG AA（≥4.5:1）。
  5. R13：`SETTING_SEARCH_INDEX` 同步新增功能，设置内可搜到并能跳转；左侧类别快捷跳转按钮无失效。
  6. 小窗（R10）已在 T03/T04 同步验证，此处作为收尾复核。

---

### 8. 共享知识 / 跨文件约定

```
- 动画关键帧：popupLinearIn（0.16s linear，translateY(-6px)→none，opacity 0→1），
  popupLinearOut（0.15s linear forwards，对称收回），定义在 src/styles/index.css，
  是全软件弹出/收回动画的唯一事实标准，不得新增自定义关�帧。
- 动画门控：所有新增面板动画必须登记进 animControl.ts ANIM_GROUPS 的某个分组
  selectors，受 all-on/all-off/custom 三档与分组独立开关控制；
  custom 档下写 data-anim-off~="<groupId>"，all-off 档下挂 .anim-off；
  流式/打字机动画（.stream-char / .pseudo-char）恒开豁免，不归入任何分组。
- useRetract Hook：签名 useRetract<T>(value, durationMs=RETRACT_MS, groupId='ctxmenu')
  不可变，16 处调用点零改动；缩入期间 shown 保留最后值、leaving===true，
  调用方需加 .leaving 类；实际等待时长由 scaledRetractMs 按 --anim-speed 倍率缩放。
- 拖动延迟：严禁改动任何拖动延迟相关代码（R6 红线）。
- i18n：translations.ts zh+en 与 locales/ 8 个 locale JSON 10 处键集必须一致、
  无缺失、无空值、占位符一致；新增 UI 文本必须同步写入所有语言。
- 搜索历史删除：叉按钮 onClick 必须 e.preventDefault() + e.stopPropagation()，
  调用 removeHistory(term)，searchQ 不变；普通态与详情态均需支持删除。
- 底部按钮闪现：切回已贴底聊天时 showScrollBtn 首帧为 false 且闸门期间强制隐藏，
  稳定后按 !isNearBottom 判定，消除单帧闪现。
- 收尾铁律：GuideView.tsx 与 使用说明.md 一致；README.md 无捏造内容；
  14 套主题 WCAG AA (≥4.5:1)；SETTING_SEARCH_INDEX 同步，左侧类别快捷跳转无失效；
  MiniChat 小窗新功能同步生效。
```

---

### 9. 任务依赖图（Mermaid）

```mermaid
graph TD
    T01[T01 项目基础设施<br/>animControl分组登记 + CSS关键帧 + i18n键集]:::p0
    T02[T02 搜索历史删除修复+普通态扩展<br/>R4/R5]:::p0
    T03[T03 底部按钮闪现修复<br/>R3]:::p0
    T04[T04 全面板动画补齐+三档门控<br/>R1/R2/R10/R11]:::p0
    T05[T05 收尾铁律与全量验收<br/>R6-R13]:::p1

    T01 --> T02
    T01 --> T03
    T01 --> T04
    T02 --> T05
    T03 --> T05
    T04 --> T05

    classDef p0 fill:#e3f2fd,stroke:#1565c0,stroke-width:2px;
    classDef p1 fill:#fff3e0,stroke:#ef6c00,stroke-width:2px;
```

---

**设计完成。以上内容作为最终架构设计交付主理人，不包含具体代码实现。**
