# 念语 (Nianyu) UX 优化 — 系统设计文档

**项目**：nianyu_ux_optimization  
**版本**：v3.0.58 → v3.0.59  
**技术栈**：Vite + React + TypeScript + MUI + Tailwind CSS（Electron 桌面客户端）  
**设计者**：Bob（架构师）  
**输出**：`docs/design-nianyu-ux-optimization.md`  
**关联 PRD**：`docs/prd-nianyu-ux-optimization.md`

---

## Part A: System Design

### 1. 实现方案

#### 核心技术挑点

| 挑点 | 说明 |
|------|------|
| **跨 document 主题同步** | 悬浮球三个独立 BrowserWindow（ball/panel/menu）各有独立 document 和 ThemeProvider，主题状态必须通过 `settings:changed` IPC 广播同步，不能依赖 React Context 穿透 |
| **Tooltip 方向优先级与区域感知** | 需根据锚点所在 UI 区域（左侧导航/顶部工具栏/底部工具栏/右侧面板）确定出现方向优先级，再在备选方向中做边界钳制和障碍避让 |
| **视觉状态零异常** | 排查非预期的 opacity/filter/brightness/遮罩/定时状态更新，必须保留正常 Hover/Active/Disabled 交互，不能一刀切关掉所有过渡 |
| **「不回复」按钮动画同步** | 按钮位于 `ChatWindow.tsx` (`.idle-awaiting-skip`)，其 background/color/border-color 需随主题 token 同步过渡，不能跳变 |

#### 框架与库选型（不引入新依赖）

| 选型 | 理由 |
|------|------|
| **React 18 + TypeScript** | 现有技术栈，无需变更 |
| **原生 CSS 变量 + @property** | `variables.css` 已注册大量 `<color>` / `<length>` @property token，主题过渡靠 `:root` 单点插值，无需新库 |
| **Electron IPC (`api.onSettingsChanged`)** | 已有跨窗口设置变更广播机制，复用即可实现浮层主题立即同步 |
| **既有 `computeTooltipPosition` 纯函数** | v3.0.58 已实现 8 候选位 + 障碍避让 + 侧向滑动档，在此基础上增加“区域方向优先级”即可 |
| **无新增 npm 包** | 所有修改在既有源码和 CSS 变量层面完成，零新增依赖 |

#### 架构模式

- **事件驱动 + 全局状态广播**：主题设置通过 `settings:changed` 广播，所有 document 监听并独立应用（发布/订阅模式）
- **Portal 渲染**：Tooltip/Hint 通过 `createPortal(document.body)` 渲染，避免被父容器裁剪
- **纯函数定位**：`computeTooltipPosition` 保持纯函数，便于单元测试和行为闸门实测
- **分层 CSS 变量**：`:root` 统一注册所有 @property token，主题色块仅覆盖 token 值，不直接操作 DOM 样式

---

### 2. 文件列表

| 相对路径 | 修改目的 |
|----------|----------|
| `src/theme/variables.css` | `--theme-transition` 由 0.5s 改为 0.3s；所有 @property 纯色 token 统一适用该过渡 |
| `src/theme/ThemeContext.tsx` | 确保主题设置变更后立即写入 `data-theme` 及内联变量，跨 document 广播即时生效 |
| `src/floating-ball.ts` | 三窗 `setupTheme` 监听 `onSettingsChanged`，面板/菜单不显示时也刷新 `data-theme`，首次打开直接呈现当前主题 |
| `src/components/ThemeTooltip.tsx` | 增加区域方向优先级（左→右、上→下、下→上、右→左）、箭头元素、同组控件防闪跳、最大宽度 240px |
| `src/components/Hint.tsx` | 统一视觉规范：圆角 var(--radius-sm)、背景 var(--color-panel)、字号 12px/行高 1.4、内边距 8px/5px、最大宽度 240px |
| `src/components/SelectMenu.tsx` | `select-menu-tip` 视觉与 ThemeTooltip/Hint 统一，复用同一 CSS 类 |
| `src/styles/index.css` | 统一 `.theme-tooltip`、`.hint-tip`、`.select-menu-tip`、`.idle-awaiting-skip` 样式；清理非预期 opacity/filter/brightness 过渡；补充 tooltip 箭头关键帧 |
| `src/components/ChatWindow.tsx` | 「不回复」按钮 (`.idle-awaiting-skip`) 主题同步，确保背景/文字/边框随主题平滑过渡，无割裂 |
| `src/components/OnboardingWizard.tsx` | 检查并修复引导页浮层主题同步，确保 `.ob-modal` 首次打开直接呈现当前主题 |
| `src/types.ts` | 新增 `TooltipZone`、`TooltipPlacement`、`ThemeSyncScope` 等类型定义（如需要） |

---

### 3. 数据结构和接口（类图）

```mermaid
classDiagram
    class AppSettings {
        <<interface>>
        theme: ThemeName
        animMode: 'all-on' | 'all-off' | 'custom'
        animSpeed: number
        glassEffect: boolean
        auraAccent: string
        uiRadius: number
        fontSize: number
    }

    class ThemeName {
        <<enum>>
        wechat, dark, vibrant, azure, galaxy, pine, ember, frost, rose, cyber, graphite, indigo, sand, aura
    }

    class TooltipZone {
        <<enum>>
        LEFT_NAV, TOP_TOOLBAR, BOTTOM_TOOLBAR, RIGHT_PANEL, DEFAULT
    }

    class TooltipPlacement {
        <<enum>>
        top, bottom, left, right
    }

    class AnchorRect {
        left: number
        top: number
        bottom: number
        width: number
        height: number
    }

    class ObstacleRect {
        left: number
        top: number
        right: number
        bottom: number
    }

    class TipState {
        text: string
        anchor: AnchorRect
    }

    class ThemeProvider {
        theme: ThemeName
        setTheme(t: ThemeName): void
        settings: AppSettings | null
        reloadSettings(): Promise<void>
    }

    class TitleTooltipHost {
        SHOW_DELAY_MS: number
        TOOLTIP_GAP: number
        TOOLTIP_EDGE: number
        tip: TipState | null
        pos: {x: number, y: number} | null
        hide(): void
        schedule(el: HTMLElement): void
    }

    class Hint {
        text: React.ReactNode
        label: string
        anchor: {left, top?, bottom?} | null
        show(): void
        hide(): void
    }

    class computeTooltipPosition {
        <<function>>
        anchor: AnchorRect
        tipW: number
        tipH: number
        viewW: number
        viewH: number
        obstacles?: ObstacleRect[]
        zone: TooltipZone
        +compute(anchor, tipW, tipH, viewW, viewH, obstacles, zone): {x, y, placement}
    }

    class FloatingBallWindow {
        role: 'ball' | 'panel' | 'menu'
        setupTheme(): void
        applyTheme(theme: string): void
        applyGlass(settings): void
        applyAnim(settings): void
    }

    class AnimControl {
        <<utility>>
        ANIM_GROUPS: AnimGroupDef[]
        applyAnimControl(doc, settings, kind): void
        getAnimMode(settings): AnimMode
        isGroupEnabled(settings, groupId): boolean
        readAnimSpeed(doc): number
    }

    class ChatWindow {
        idleAwaitingSkipBtn: HTMLElement
        skippingAwaiting: boolean
        onSkipClick(): void
    }

    class OnboardingWizard {
        dataTheme: string
        applyTheme(theme: string): void
    }

    ThemeProvider --> AppSettings : reads/writes
    ThemeProvider --> ThemeName : current theme
    ThemeProvider --> AnimControl : applyAnimControl
    TitleTooltipHost --> computeTooltipPosition : calls
    TitleTooltipHost --> AnchorRect : uses
    TitleTooltipHost --> ObstacleRect : uses
    Hint --> AnchorRect : uses
    FloatingBallWindow --> ThemeName : applies
    FloatingBallWindow --> AppSettings : reads settings
    FloatingBallWindow --> AnimControl : applyAnim
    ChatWindow --> idl​eAwaitingSkipBtn : owns
    OnboardingWizard --> ThemeName : applies
    computeTooltipPosition --> TooltipZone : direction priority
    computeTooltipPosition --> TooltipPlacement : returns
    computeTooltipPosition --> AnchorRect : input
    computeTooltipPosition --> ObstacleRect : optional input
```

---

### 4. 程序调用流程（时序图）

#### 4.1 主题切换全局同步时序

```mermaid
sequenceDiagram
    participant User
    participant SettingsPage as 设置页 (ThemeProvider)
    participant IPC as api.saveSettings
    participant Main as 主进程 (settings store)
    participant Broadcast as api.onSettingsChanged 广播
    participant MainWin as 主窗口 (ThemeProvider)
    participant FloatBall as 悬浮球 ball/panel/menu (3 document)
    participant Onboarding as 引导页 (.ob-modal)
    participant FloatPanel as 浮层 (Tooltip/Hint/Popover)

    User->>SettingsPage: 选择新主题
    SettingsPage->>IPC: saveSettings({ theme: newTheme })
    IPC->>Main: 持久化 settings.theme
    Main->>Broadcast: 发送 settings:changed 事件
    Broadcast->>MainWin: 监听器触发
    MainWin->>MainWin: getSettings() → setThemeState → set data-theme
    MainWin->>MainWin: 写入 --aura-accent / --color-primary 等内联变量
    Broadcast->>FloatBall: 3 个 document 各自监听器触发
    FloatBall->>FloatBall: refreshTheme() → applyTheme(data-theme) + applyGlass + applyAnim
    Broadcast->>Onboarding: 监听器触发
    Onboarding->>Onboarding: 刷新 data-theme，首次打开直接呈现当前主题
    Broadcast->>FloatPanel: 浮层组件订阅 settings:changed
    FloatPanel->>FloatPanel: 立即刷新 data-theme / 内联变量，不等 hover/click
```

#### 4.2 Tooltip 显示定位时序

```mermaid
sequenceDiagram
    participant User
    participant DOM as DOM 元素 [data-custom-title]
    participant TTH as TitleTooltipHost
    participant CP as computeTooltipPosition
    participant Portal as React Portal (document.body)
    participant CSS as .theme-tooltip 样式

    User->>DOM: mouseover / focusin
    DOM->>TTH: 事件委托捕获
    TTH->>TTH: clearTimer + setTimer(SHOW_DELAY_MS=320ms)
    User->>DOM: 鼠标持续停留 (未移出)
    TTH->>TTH: 超时触发，读取 anchor.getBoundingClientRect()
    TTH->>CP: computeTooltipPosition(anchor, tipW, tipH, viewW, viewH, obstacles, zone)
    CP-->>TTH: 返回 {x, y, placement}
    TTH->>Portal: 渲染 .theme-tooltip 到 body，style.left/top = x/y
    Portal->>CSS: 应用 圆角/背景/边框/阴影/箭头/淡入动画
    User->>DOM: mouseout / focusout / Escape / scroll
    DOM->>TTH: hide()
    TTH->>TTH: setTip(null), setPos(null), 淡出动画后卸载
```

---

### 5. Anything UNCLEAR

PRD 第 5 条中 7 个待确认问题的架构层面建议：

| # | 问题 | 架构师建议 | 决策方式 |
|---|------|-----------|---------|
| 1 | Tooltip 最大宽度是否统一 240px？ | **建议统一 240px**，所有 Tooltip 类共享 `.theme-tooltip` 最大宽度，短文本自适应、长文本换行。简化维护，符合视觉统一目标。 | 架构师直接决定 |
| 2 | 0.3s 过渡的缓动函数是否严格 linear？ | **建议严格 linear**。PRD 已明确“linear 使每帧色差均匀”，0.3s linear 对主题色插值最平滑，不引入 ease 的非均匀色差。 | 架构师直接决定 |
| 3 | 悬浮球三窗主题同步机制？ | **使用既有 `settings:changed` 广播**，三窗各自 `setupTheme` 已监听。不需要新状态源，只需确保面板/菜单不显示时也刷新 `data-theme`。不得在 hover 事件中追加主题更新。 | 架构师直接决定 |
| 4 | 「不回复」按钮定位和类名？ | 位于 `src/components/ChatWindow.tsx`，类名 `.idle-awaiting-skip`（`btn-ghost` 组合）。已定位，无需进一步澄清。 | 架构师直接决定 |
| 5 | 小窗变暗根因是否已定位？ | **未定位**。需排查 `index.css` 中 `.anim-off` 以外的 opacity/filter/brightness 过渡、`backdrop-filter` 定时更新、`[data-theme]` 变更后的二次覆盖。建议在 T04 任务中专项排查。 | 需工程师排查后确认 |
| 6 | P2 项是否在本版本范围内？ | **建议延后到后续版本**。P0/P1 已覆盖核心验收标准，P2（智能备用位置、缓动函数优化、懒加载浮层订阅）可作为 v3.0.60 候选，避免本版本范围蔓延。 | 需咨询产品经理/用户 |
| 7 | 15 套主题配色是否完全保留？ | **完全保留**。只修改 `--theme-transition` 过渡时长和主题同步机制，不改变任何主题色标值。 | 架构师直接决定（已与 PRD 一致） |

---

## Part B: Task Decomposition

### 6. Required Packages

无新增第三方依赖包。所有修改在既有源码、CSS 变量和 Electron IPC 层面完成。

```
- 无新增依赖：复用 React 18 + TypeScript + Vite + Electron 现有技术栈
```

### 7. Task List（按依赖顺序，不超过 5 个任务）

| Task ID | 任务名称 | Source Files | 依赖 | 优先级 | 模块 | 预估工时 |
|---------|---------|-------------|------|--------|------|---------|
| T01 | 项目基础设施 | `package.json`, `vite.config.ts`, `tsconfig.json`, `tailwind.config.ts`, `index.html`, `src/main.tsx`, `src/App.tsx` | 无 | P0 | 基础 | 2h |
| T02 | 主题切换 0.3s 统一过渡与跨 document 同步（模块 B） | `src/theme/variables.css`, `src/theme/ThemeContext.tsx`, `src/floating-ball.ts`, `src/components/ChatWindow.tsx` | T01 | P0 | B | 8h |
| T03 | 全局 Tooltip 统一视觉与定位优化（模块 A） | `src/components/ThemeTooltip.tsx`, `src/components/Hint.tsx`, `src/components/SelectMenu.tsx`, `src/styles/index.css` | T01 | P0 | A | 10h |
| T04 | 视觉状态异常排查与修复（模块 C） | `src/styles/index.css`, `src/floating-ball.ts`, `src/components/ChatWindow.tsx`, `src/components/OnboardingWizard.tsx` | T02, T03 | P0/P1 | C | 10h |
| T05 | 集成测试与最终调试 | 以上所有修改文件 + `docs/` 验证清单 | T02, T03, T04 | P1 | 全 | 6h |

#### 任务详细说明

**T01: 项目基础设施**（P0）
- 验证现有 `package.json`、`vite.config.ts`、`tsconfig.json`、`tailwind.config.ts`、`index.html` 无需变更（零新增依赖）
- 确认 `src/main.tsx`、`src/App.tsx` 入口正常
- 产出：基线确认记录，所有后续任务以此为起点

**T02: 主题切换 0.3s 统一过渡与跨 document 同步**（模块 B，P0）
- `src/theme/variables.css`: 将 `--theme-transition` 从 `calc(0.5s * var(--anim-speed, 1)) linear` 改为 `calc(0.3s * var(--anim-speed, 1)) linear`；确保 `:root` transition 列表中所有 @property 纯色 token 使用此变量
- `src/theme/ThemeContext.tsx`: 确保 `setTheme` 后立即写入 `document.documentElement.setAttribute('data-theme', theme)` 并同步内联变量（`--aura-accent`、`--color-primary` 等）；`onSettingsChanged` 监听器已存在，确保所有 document 及时响应
- `src/floating-ball.ts`: 三窗（ball/panel/menu）各自 `setupTheme` 在 `onSettingsChanged` 触发时调用 `refreshTheme()`，立即刷新 `data-theme`、`data-glass`、动画门禁；面板/菜单不显示时也刷新，首次打开直接呈现当前主题；不得在 hover 事件中追加主题更新
- `src/components/ChatWindow.tsx`: 「不回复」按钮（`.idle-awaiting-skip`）背景/文字/边框随主题 token 同步过渡，使用 `var(--color-panel)` / `var(--color-text)` / `var(--color-border)`，无跳变

**T03: 全局 Tooltip 统一视觉与定位优化**（模块 A，P0）
- `src/components/ThemeTooltip.tsx`: 增加 `zone` 参数（`TooltipZone`：LEFT_NAV/TOP_TOOLBAR/BOTTOM_TOOLBAR/RIGHT_PANEL/DEFAULT），根据区域设定方向优先级；增加箭头元素（CSS `::before`/`::after`）；最大宽度 240px；内边距 8px/5px；同组相邻控件鼠标连续经过时位置稳定，不频繁跳动闪烁；长文本自动换行，短文本轻量
- `src/components/Hint.tsx`: 统一视觉规范：圆角 `var(--radius-sm)`、背景 `var(--color-panel)`、文字 `var(--color-text)` 12px/行高 1.4、边框 1px `var(--color-border)`、阴影、内边距 8px/5px、最大宽度 240px
- `src/components/SelectMenu.tsx`: `select-menu-tip` 复用与 ThemeTooltip/Hint 相同的 CSS 类和视觉规范
- `src/styles/index.css`: 统一 `.theme-tooltip`、`.hint-tip`、`.select-menu-tip` 样式；补充 tooltip 箭头关键帧；确保所有提示气泡在不同主题下对比度达标

**T04: 视觉状态异常排查与修复**（模块 C，P0/P1）
- `src/styles/index.css`: 排查并移除非预期的 `opacity`/`filter`/`brightness` 过渡；确保失去焦点不等于变暗；后台/非活动状态不自动改变颜色；显示/隐藏/重新显示后颜色保持一致；保留正常 Hover/Active/Disabled 交互
- `src/floating-ball.ts`: 检查三窗是否有定时状态更新导致颜色变化；确保主题切换后无二次颜色变化，动画结束恢复正确颜色
- `src/components/ChatWindow.tsx`: 检查主聊天界面是否有闲置变暗、失去焦点降低亮度的问题
- `src/components/OnboardingWizard.tsx`: 检查引导页浮层主题同步，确保 `.ob-modal` 首次打开直接呈现当前主题

**T05: 集成测试与最终调试**（P1）
- 验证 P0-1~P0-6 验收标准全部满足
- 验证 15 套主题间切换色阶连贯，无灰色/脏色/突兀中间色
- 验证悬浮球三窗主题立即同步，不依赖 hover
- 验证 Tooltip 在四个区域的方向优先级正确
- 验证无无故变暗、无焦点错误降低亮度

### 8. Shared Knowledge（跨文件约定）

| 约定 | 说明 |
|------|------|
| **主题过渡变量** | `--theme-transition: calc(0.3s * var(--anim-speed, 1)) linear`，所有 @property 纯色 token 在 `:root` transition 中使用此变量 |
| **主题广播事件** | `settings:changed`（通过 `api.onSettingsChanged` / `api.saveSettings`），所有 document 监听并独立应用 |
| **data-theme 属性** | 写在 `document.documentElement` 上，所有 CSS 主题选择器基于此属性 |
| **Tooltip 最大宽度** | 240px，统一适用于 `.theme-tooltip`、`.hint-tip`、`.select-menu-tip` |
| **Tooltip 内边距** | 横向 8px，纵向 5px |
| **Tooltip 字体** | 12px，行高 1.4，颜色 `var(--color-text)` |
| **Tooltip 边框/背景/圆角** | 1px `var(--color-border)`，背景 `var(--color-panel)`，圆角 `var(--radius-sm)`（6px） |
| **Tooltip 阴影** | `0 4px 16px var(--color-flash-bg)`（与现有 `.theme-tooltip` 一致） |
| **Tooltip 动画** | 入场 `popupLinearIn calc(0.12s * var(--anim-speed, 1)) linear`，退场 `popupLinearOut calc(0.15s * var(--anim-speed, 1)) linear forwards` |
| **「不回复」按钮类名** | `.idle-awaiting-skip`（`btn-ghost` 组合），位于 `src/components/ChatWindow.tsx` |
| **悬浮球角色** | `role=ball`（球窗）、`role=panel`（面板窗）、`role=menu`（菜单窗），各独立 document |
| **动画分组 id** | `animControl.ts` 中的 `ANIM_GROUPS`，tooltip 属 `ctxmenu` 组，主题过渡属 `theme` 组 |
| **颜色 token 保留** | 15 套主题的所有色标值完全保留，只改过渡时长和同步机制 |
| **日期存储** | 所有日期为 ISO 8601 UTC（既有约定，保持不变） |

### 9. Task Dependency Graph

```mermaid
graph TD
    T01[项目基础设施<br/>P0 - 基础] --> T02
    T01 --> T03
    T02 --> T04
    T03 --> T04
    T02 --> T05
    T03 --> T05
    T04 --> T05
    
    style T01 fill:#e1f5fe,stroke:#01579b
    style T02 fill:#e8f5e9,stroke:#1b5e20
    style T03 fill:#e8f5e9,stroke:#1b5e20
    style T04 fill:#fff3e0,stroke:#e65100
    style T05 fill:#f3e5f5,stroke:#4a148c
```

---

### 提交说明

本设计文档已全部输出，供主理人转交工程师（Alice/工程师角色）实施。如有需要，架构师可进一步细化任务或回应待明确事项。