# 念语 (Nianyu-Chat) 专项维护 v3.0.60 — 系统架构设计与任务分解

> 架构：Bob / 软件架构师 | 基线：v3.0.59 | 目标版本：3.0.60 | 语言：中文  
> 技术栈：Electron + React + TypeScript + Vite（未引入 MUI/Tailwind）  
> 项目名：nianyu_chat  
> 阶段：仅做架构设计，**不修改任何源代码**

---

## Part A: 系统设计

### 1. 实现方案

#### 1.1 核心技术挑战分析

| 挑战 | 说明 | 应对策略 |
|------|------|----------|
| Electron 多窗口主题状态同步 | 主窗、小窗、悬浮球、桌宠、通知窗共 5 个独立 BrowserWindow，CSS 变量不跨文档共享 | 建立 IPC 频道 `theme:changed`，主进程作为状态广播中心，各窗口监听并刷新 `data-theme` |
| 启动白屏闪变与首次独立窗口主题闪变 | 渲染进程异步加载 settings 后才应用主题，首帧可能为白屏或错误主题 | HTML 内联关键主题 CSS 兜底；主进程创建窗口时预传主题；渲染层同步读取 settings 缓存 |
| 琉璃幻境 (aura) 主题启动/切换卡顿 | aura 使用 `linear-gradient` 作为 `--color_bg`/`--app_bg`，配合 `backdrop-filter: blur` 和大量 `color-mix` 令牌，GPU 合成开销大 | 减少不必要的重绘区域；将 `transition` 改为仅对受影响属性；使用 `will-change` 控制合成层；验证是 CSS 动画还是 Canvas/Pixi 渲染瓶颈（见 §5） |
| 动态光标在拖拽期间坐标偏移 / 消失 | 拖拽时主窗光标引擎与拖拽项脱步；悬浮球覆盖时原生光标闪烁 | 复用 `nativeCursorGuard` + `onBallDragging` 门控；拖拽期间统一用自定义光标字形层跟随，不隐藏光标 |
| 聊天文件夹双向拖拽 | 文件夹与正常聊天列表之间拖入拖出，指定位置插入，数据一致性与持久化 | 复用现有 `drag-over` / `drop` 机制；引入 `DragDropManager` 统一处理拖拽状态、插入指示线、持久化时机 |
| 多窗口置顶层级 | Windows 上 Electron `setAlwaysOnTop(level)` 不参与 z_order 计算，仅靠 `moveTop()` | 复用 `windowLevels.ts` + `reassertFloatingBallOnTop()` 轮询兜底；层级契约：悬浮球 > 桌宠 > 小窗 > 主界面 |
| 开屏动画背景颜色渐变卡顿/色阶跳变 | 背景色渐变使用离散颜色阶梯或 setTimeout 驱动，导致色阶不平滑 | 使用 CSS `@property` 注册 `<color>` 类型令牌，配合 `transition` 连续插值；移除所有 `setTimeout`/`requestAnimationFrame` 手动补间；使用 `requestAnimationFrame` 仅用于必要的绘制 |
| 小窗聊天气泡字体变形/位移 (P1-7) | 主题切换时小窗内聊天气泡和字体轻微变形/位移（如雾紫银河 ↔ 冰川素白两两切换） | 锁定气泡 font-size/line-height CSS 变量；主题切换时仅变更色相/亮度，不变更布局属性；使用 `will-change` 防止不必要的布局重排；全量检查 15 套主题色两两组合切换 |

#### 1.2 框架与库选型

| 用途 | 选型 | 理由 |
|------|------|------|
| UI 框架 | React 18.3.1 | 既有栈，无需引入新框架 |
| 构建工具 | Vite 5.4.8 | 既有栈，支持多入口 HTML（主窗/小窗/悬浮球/通知/桌宠） |
| 样式 | 原生 CSS + CSS 变量 (`variables.css` / `index.css`) | 既有设计，未引入 MUI/Tailwind，保持一致 |
| 动画 | CSS `@keyframes` + `transition` + CSS `@property` | 保留现有动画系统，通过 `@property` 实现颜色平滑插值 |
| 多窗口通信 | Electron `ipcMain` / `ipcRenderer` + `contextBridge` | 既有 IPC 模式，无新增依赖 |
| 状态持久化 | `settings.json` (主进程 `db.ts`) | 既有机制，主题/设置已存储于此 |
| 拖拽 | HTML5 Drag & Drop API | 既有机制，无新增库 |
| 2D 渲染（琉璃幻境特效）| Pixi.js 6.5.10 | 既有依赖，aura 主题液体流动已使用 |

**不引入新依赖**：所有修复均在现有依赖范围内完成，避免增加构建体积和安全风险。

#### 1.3 架构模式

- **主进程 + 渲染进程分离**：Electron 主进程负责窗口管理、IPC、设置持久化、文件系统；渲染进程负责 UI 渲染。
- **发布-订阅 (Pub/Sub)**：`onSettingsChanged`、`onThemeChanged` 等广播机制实现多窗口状态同步。
- **单一数据源 (Single Source of Truth)**：主进程 `settings.json` 为主题/设置的权威存储，渲染层通过 IPC 读取并订阅变更。
- **组合优于继承 (Composition over Inheritance)**：React Hooks (`useTheme`, `useI18n`, `DynamicCursor`) 组合功能，避免深层组件树。
- **门控模式 (Gate Pattern)**：动画三档 (`all-on/all-off/custom`) + 分组开关，通过 `animControl.ts` 统一门控所有动画。

---

### 2. 文件列表

所有路径相对于项目根目录 `/h/NY/Nianyu-Chat/`。

#### 2.1 需新增文件

| 相对路径 | 用途 |
|----------|------|
| `src/components/TooltipManager.tsx` | Tooltip 请求队列与统一定位组件 |
| `src/components/TooltipQueue.ts` | Tooltip 请求队列逻辑（优先级、去重、防抖） |
| `src/components/FolderDragDrop.tsx` | 聊天文件夹双向拖拽组件（拖入/拖出/插入指示线） |
| `src/hooks/useFolderDragDrop.ts` | 文件夹拖拽 Hook（拖拽状态、插入位置计算、持久化时机） |
| `src/utils/themeSync.ts` | 跨窗口主题同步工具（IPC 频道封装、主题缓存、闪变兜底） |
| `src/utils/splashGradient.ts` | 开屏动画背景渐变修复工具（CSS @property 注册、连续插值） |
| `src/styles/splash-gradient.css` | 开屏动画渐变专用样式（替代原有离散阶梯） |
| `electron/themeIpc.ts` | 主进程主题同步 IPC 处理（广播、缓存、持久化协调） |

#### 2.2 需修改文件

| 相对路径 | 修改内容 |
|----------|----------|
| `src/theme/ThemeContext.tsx` | 增加主题初始化闪变兜底、支持 `theme:changed` IPC 订阅、快速应用主题 |
| `src/theme/variables.css` | 新增 splash 背景渐变令牌、`--color-splash-bg`、`--splash-gradient-*`；**新增 `--mini-chat-bubble-font-size`、`--mini-chat-bubble-line-height` 锁定令牌（P1-7）** |
| `src/styles/index.css` | 修改 `.splash` 背景使用连续渐变令牌；移除离散阶梯动画；**新增 `.mini-chat-bubble` 字体稳定性规则，禁止主题切换时变更布局属性（P1-7）** |
| `src/components/SplashScreen.tsx` | 使用 `splashGradient` 工具，移除 `setTimeout` 补间，改用 `requestAnimationFrame` / CSS transition |
| `src/App.tsx` | 集成 `ThemeSync` 初始化；主窗口主题闪变兜底 |
| `src/components/MiniChat.tsx` | 小窗主题订阅与闪变修复；「我不回复」按钮动画与主窗同步；小窗跳转到当前聊天；**小窗聊天气泡字体稳定性（P1-7）：锁定气泡 font-size/line-height，主题切换时不变更布局属性** |
| `src/components/ChatList.tsx` | 文件夹双向拖拽入口；拖拽性能优化（避免重渲染） |
| `src/ipc.ts` | 新增 `themeChanged` 相关 IPC 订阅/取消订阅 |
| `electron/preload.ts` | 新增主题同步通道暴露给渲染层 |
| `electron/main.ts` | 窗口创建时预传主题；主题变更广播到所有窗口 |
| `electron/windowLevels.ts` | 确认置顶层级契约（悬浮球 > 桌宠 > 小窗 > 主界面） |
| `electron/floatingBall.ts` | 主题同步广播；置顶层级重申 |
| `src/cursor/DynamicCursor.tsx` | 拖拽期间光标不偏移、不消失 |
| `src/cursor/nativeCursorGuard.ts` | 拖拽期间原生光标压制统一 |
| `src/cursor/cursorEngine.ts` | 拖拽状态门控，避免光标字形与拖拽项脱步 |
| `docs/使用说明.md` | 使用指南与小念助手同步更新 |

---

### 3. 数据结构和接口（类图）

```mermaid
classDiagram
    %% ===== 数据模型 =====
    class AppSettings {
        <<interface>>
        theme: ThemeName
        animMode: 'all-on' | 'all-off' | 'custom'
        animGroups: Record<string, boolean>
        animSpeed: number
        customCursor: CursorSettings
        glassEffect: boolean
        auraAccent: string
        hasShownSplash: boolean
    }

    class ThemeName {
        <<union>>
        'wechat' | 'dark' | 'vibrant' | 'azure' | 'galaxy' | 'pine' | 'ember' | 'frost' | 'rose' | 'cyber' | 'graphite' | 'indigo' | 'sand' | 'aura'
    }

    class CursorSettings {
        <<interface>>
        enabled: boolean
        lerpSpeed: number
        trailEnabled: boolean
        particlesEnabled: boolean
        hoverScale: number
        idleHideMs: number
        cursorSize: number
        hotspotX: number
        hotspotY: number
        image: string
    }

    class TooltipItem {
        id: string
        content: string
        target: HTMLElement
        priority: 'low' | 'normal' | 'high'
        createdAt: number
    }

    class DragDropState {
        <<interface>>
        isDragging: boolean
        sourceType: 'folder' | 'chat'
        sourceId: string
        targetType: 'folder' | 'chat'
        targetId: string | null
        insertIndex: number
        dragImage: HTMLElement | null
    }

    class WindowThemeState {
        windowId: string
        windowType: 'main' | 'mini' | 'floating' | 'desktop' | 'notify'
        theme: ThemeName
        syncedAt: number
    }

    %% ===== 服务类 =====
    class ThemeProvider {
        +theme: ThemeName
        +setTheme(t: ThemeName): void
        +settings: AppSettings | null
        +reloadSettings(): Promise<void>
        +applyTheme(theme: ThemeName): void
    }

    class ThemeSync {
        +subscribe(cb: (theme: ThemeName) => void): () => void
        +broadcast(theme: ThemeName): void
        +getCachedTheme(): ThemeName | null
        +preloadTheme(windowType: string): Promise<void>
    }

    class TooltipManager {
        +queue: TooltipItem[]
        +show(item: TooltipItem): void
        +hide(id: string): void
        +flush(): void
        +position(target: HTMLElement, tooltip: HTMLElement): void
    }

    class TooltipQueue {
        +items: TooltipItem[]
        +enqueue(item: TooltipItem): void
        +dequeue(): TooltipItem | null
        +clear(): void
        +isEmpty(): boolean
    }

    class DynamicCursor {
        +enabled: boolean
        +config: CursorConfig
        +mount(): void
        +unmount(): void
        +updateConfig(cfg: CursorConfig): void
    }

    class CursorEngine {
        +config: CursorConfig
        +glyphHost: HTMLDivElement
        +fxCanvas: HTMLCanvasElement
        +mount(host: HTMLDivElement, canvas: HTMLCanvasElement): void
        +unmount(): void
        +updateConfig(cfg: CursorConfig): void
        +onPointerMove(x: number, y: number): void
        +onDragStart(): void
        +onDragEnd(): void
    }

    class WindowManager {
        +createWindow(type: string, options: BrowserWindowOptions): BrowserWindow
        +applyAlwaysOnTop(win: BrowserWindow, flag: boolean, level: string): void
        +broadcastTheme(theme: ThemeName): void
        +reassertFloatingBallOnTop(): void
    }

    class SplashScreen {
        +onDone: () => void
        +render(): JSX.Element
        +startGradient(): void
        +stopGradient(): void
    }

    class FolderDragDrop {
        +onDragStart(source: DragSource): void
        +onDragOver(target: DropTarget, index: number): void
        +onDrop(target: DropTarget, index: number): void
        +persistOrder(): Promise<void>
    }

    class MiniChat {
        +syncTheme(theme: ThemeName): void
        +jumpToCurrentChat(): void
        +syncNoReplyButtonAnimation(): void
        +lockBubbleFontSize(): void
        +unlockBubbleFontSize(): void
    }

    class MiniChatBubbleStyleLock {
        <<interface>>
        bubbleFontSize: string
        bubbleLineHeight: string
        lockedTheme: ThemeName | null
        lock(theme: ThemeName): void
        unlock(): void
        isLocked(): boolean
    }

    %% ===== 关系 =====
    ThemeProvider ..|> ThemeSync : 订阅广播
    ThemeSync ..> AppSettings : 读写
    ThemeProvider ..> AppSettings : 持有引用
    TooltipManager ..> TooltipQueue : 使用
    DynamicCursor ..> CursorEngine : 驱动
    WindowManager ..> WindowThemeState : 管理
    SplashScreen ..> ThemeSync : 读取初始主题
    FolderDragDrop ..> DragDropState : 维护状态
    MiniChat ..> ThemeSync : 订阅主题变更
    MiniChat ..> MiniChatBubbleStyleLock : 使用
    AppSettings ..> ThemeName : 包含字段
    AppSettings ..> CursorSettings : 包含字段
```

---

### 4. 程序调用流程（时序图）

```mermaid
sequenceDiagram
    participant Main as 主进程 (main.ts)
    participant Preload as 预加载 (preload.ts)
    participant Renderer as 渲染进程 (App.tsx)
    participant ThemeCtx as ThemeContext
    participant ThemeSync as ThemeSync
    participant Splash as SplashScreen
    participant Tooltip as TooltipManager
    participant Cursor as DynamicCursor
    participant Drag as FolderDragDrop
    participant Mini as MiniChat

    %% 主题初始化与闪变修复
    Note over Main, Splash: 场景1：应用启动 - 主题初始化与闪变兜底
    Main->>Preload: 创建窗口，预传 theme (via webPreferences)
    Preload->>Renderer: 注入 api.getSettings()
    Renderer->>ThemeCtx: useTheme() 初始化
    ThemeCtx->>ThemeCtx: api.getSettings() → 设置 data-theme
    Renderer->>Splash: 渲染开屏 (背景 var(--color-bg))
    Splash->>Splash: 背景渐变 (CSS @property 连续插值)
    Note over Splash: 无 setTimeout 补间，纯 CSS transition
    Splash->>Renderer: onDone() → 隐藏开屏
    Renderer->>ThemeCtx: 监听 onSettingsChanged
    ThemeCtx->>ThemeSync: 订阅 theme:changed
    ThemeSync->>ThemeSync: 缓存当前主题

    %% 跨窗口主题同步
    Note over Main, Mini: 场景2：主窗切换主题，多窗口同步
    Renderer->>ThemeCtx: setTheme('aura')
    ThemeCtx->>Main: api.saveSettings({theme: 'aura'})
    Main->>Main: 持久化到 settings.json
    Main->>Main: 广播 theme:changed 到所有渲染进程
    Main->>Mini: theme:changed (mini window)
    Main->>Renderer: theme:changed (other windows)
    Mini->>Mini: 刷新 data-theme，无闪变
    Renderer->>Renderer: 刷新 data-theme，无闪变

    %% Tooltip 请求队列
    Note over Renderer, Tooltip: 场景3：Tooltip 显示（请求队列）
    Renderer->>Tooltip: show({content, target, priority})
    Tooltip->>TooltipQueue: enqueue(item)
    TooltipQueue->>TooltipQueue: 去重 + 优先级排序
    Tooltip->>Tooltip: 取队首，渲染 Tooltip
    Tooltip->>Tooltip: position(target) 边界检测 + 自动修正
    Tooltip->>Renderer: 显示 Tooltip（不遮挡核心内容，不超出屏幕）
    Note over Tooltip: 并发请求按队列顺序，避免闪烁重叠

    %% 动态光标拖拽期间
    Note over Renderer, Cursor: 场景4：拖拽期间光标同步
    Renderer->>Cursor: onDragStart()
    Cursor->>CursorEngine: onDragStart()
    CursorEngine->>CursorEngine: 字形层跟随光标，不隐藏
    Renderer->>Drag: 拖拽文件夹
    Drag->>Drag: 计算插入位置，显示指示线
    CursorEngine->>CursorEngine: rAF 循环，位置与指针同步（零帧延迟）
    Renderer->>Cursor: onDragEnd()
    Cursor->>CursorEngine: onDragEnd()
    CursorEngine->>CursorEngine: 恢复正常光标行为

    %% 小窗聊天同步跳转
    Note over Mini, Renderer: 场景5：小窗点击跳转到当前聊天
    Mini->>Mini: 用户点击「跳转到主窗聊天」按钮
    Mini->>Main: api.setActiveChat(type, id) / miniOpen
    Main->>Renderer: onDcOpenChat 或 onAppOpenChat
    Renderer->>Renderer: setView('chats') + openChat(type, id, name)
    Renderer->>Renderer: 主界面跳转并选中当前聊天

    %% 开屏渐变修复
    Note over Splash, Renderer: 场景6：开屏动画背景渐变（P1-6）
    Splash->>Splash: 读取 --color-splash-bg (CSS @property <color>)
    Splash->>Splash: transition: --color-splash-bg 0.4s ease
    Note over Splash: 连续颜色插值，无色阶跳变
    Note over Splash: 无 setTimeout / 随机延迟 / 强制刷新
    Note over Splash: 无不必要的布局重排

    %% 小窗聊天气泡字体稳定性
    Note over Mini, ThemeCtx: 场景7：主题切换时小窗聊天气泡字体稳定性（P1-7）
    Mini->>ThemeCtx: 监听 theme:changed
    ThemeCtx->>Mini: 主题切换通知 (galaxy ↔ frost)
    Mini->>MiniChatBubbleStyleLock: lock(theme) 锁定 bubble font-size/line-height
    MiniChatBubbleStyleLock->>MiniChatBubbleStyleLock: 读取 --mini-chat-bubble-font-size / --mini-chat-bubble-line-height
    Mini->>Mini: 仅变更 color/background-color，不变更 font-size/line-height/width/height
    Note over Mini: 无布局重排，无字体变形/位移
    Mini->>MiniChatBubbleStyleLock: unlock() 主题切换完成后解锁
```

---

### 5. Anything UNCLEAR

| # | 不明确项 | 影响 | 假设/拟采取方案 |
|---|---------|------|----------------|
| 1 | Electron 多窗口主题状态同步的具体机制（IPC 频道名、存储方式、同步时机） | 影响主题同步实现 | 拟采用 `theme:changed` IPC 频道，主进程广播，各窗口监听；缓存存 `settings.json`，首帧用 HTML 内联 CSS 兜底 |
| 2 | 琉璃幻境主题启动/切换卡顿的根因（CSS 动画 / Canvas/Pixi 渲染 / 主进程阻塞） | 影响性能优化方案 | 需性能分析验证后再制定；先假设为 CSS `backdrop-filter` + `linear-gradient` 合成开销，优化方向：减少重绘区域、`will-change`、仅对变化属性过渡 |
| 3 | 拖拽性能不退化的量化基准（帧率、拖拽延迟阈值） | 影响回归测试判定 | 拟采用 60fps 目标、拖拽延迟 < 16ms（1 帧）作为基准，需与 QA 确认 |
| 4 | 小窗世界书/身份选择 Tooltip 的触发时机、内容源及定位参考元素 | 影响 Tooltip 修复范围 | 拟参照主窗 Tooltip 机制，统一使用 `TooltipManager` + 请求队列，触发时机为 hover/hover-focus |
| 5 | GitHub 发布的自动化程度、版本号策略与 release notes 流程 | 影响构建打包任务 | 拟沿用既有 `electron-builder` + NSIS 流程，版本号从 package.json 读取，release notes 手动撰写 |
| 6 | 开屏动画背景渐变卡顿的根因（是 `typing-slide` keyframe 还是背景色本身） | 影响 splash 修复方案 | 拟先检查 `.splash-line::after` 的 `typing-slide` 动画及 `--color-bg` 渲染路径，优先修复背景色使用 `@property` 连续插值 |
| 7 | 小窗聊天气泡字体变形的根因（主题切换时是否变更 font-size/line-height/width/height 布局属性） | 影响 P1-7 修复范围 | 需全量检查 15 套主题色两两组合切换（105 组合），定位具体变更的 CSS 属性，锁定非色彩属性 |

---

## Part B: 任务分解

### 6. Required Packages

无需新增第三方依赖，全部复用现有依赖：

```
# 既有依赖（无需新增）
- electron@^32.1.2: 多窗口管理、IPC
- react@^18.3.1: UI 渲染
- pixi.js@^6.5.10: 琉璃幻境液体流动特效
- vite@^5.4.8: 构建工具
- typescript@^5.6.2: 类型检查
```

### 7. Task List (ordered by dependency)

**HARD LIMITS 遵守：**
- 最大任务数：5 个（不超过）
- 最小粒度：每个任务至少 3 个相关文件
- 分组原则：按功能模块/层次分组，不按单文件拆分
- 第一个任务：项目基础设施

| Task ID | 任务名 | 源文件 | 依赖 | 优先级 |
|---------|--------|--------|------|--------|
| **T01** | 项目基础设施（配置文件 + 入口文件 + 依赖声明） | `package.json`, `vite.config.ts`, `tsconfig.json`, `tsconfig.node.json`, `index.html`, `electron/main.ts`, `electron/preload.ts`, `src/main.tsx`, `src/ipc.ts`, `src/theme/ThemeContext.tsx` | — | P0 |
| **T02** | 主题系统统一与闪变修复 + 开屏动画渐变修复 + 小窗气泡字体稳定性 | `src/theme/ThemeContext.tsx`, `src/theme/variables.css`, `src/styles/index.css`, `src/components/SplashScreen.tsx`, `src/components/MiniChat.tsx`, `src/utils/themeSync.ts` (新), `src/styles/splash-gradient.css` (新), `electron/themeIpc.ts` (新), `electron/main.ts`, `src/App.tsx` | T01 | P0 |
| **T03** | Tooltip 全量修复 + 动态光标修复 | `src/components/TooltipManager.tsx` (新), `src/components/TooltipQueue.ts` (新), `src/cursor/DynamicCursor.tsx`, `src/cursor/nativeCursorGuard.ts`, `src/cursor/cursorEngine.ts`, `src/cursor/types.ts`, `src/App.tsx` | T01 | P0 |
| **T04** | 聊天文件夹双向拖拽 + 主界面小窗同步跳转 + 多窗口置顶层级 | `src/components/FolderDragDrop.tsx` (新), `src/hooks/useFolderDragDrop.ts` (新), `src/components/ChatList.tsx`, `src/components/MiniChat.tsx`, `electron/windowLevels.ts`, `electron/floatingBall.ts`, `src/ipc.ts`, `electron/preload.ts` | T01 | P0 |
| **T05** | 琉璃幻境性能优化 + 「我不回复」动画同步 + 回归测试 + 构建发布 | `src/theme/variables.css`, `src/styles/index.css`, `src/components/MiniChat.tsx`, `scripts/verify-*.mjs` (多个), `package.json` build 字段, `docs/` (使用说明) | T01, T02 | P1/P2 |

**任务说明：**

- **T01 项目基础设施**：确保所有核心配置、入口、IPC 契约就绪，为后续所有任务奠定基础。包含 `package.json`（确认依赖完整）、`vite.config.ts`（多入口配置）、`electron/main.ts`（窗口创建）、`electron/preload.ts`（preload API 暴露）、`src/main.tsx`（React 根渲染）、`src/ipc.ts`（渲染层 IPC 契约）、`src/theme/ThemeContext.tsx`（主题上下文）。
- **T02 主题系统统一与闪变修复 + 开屏动画渐变修复**：解决 P0-2（主题闪变）、P1-2（面板主题闪变）、P1-6（开屏渐变）、**P1-7（小窗聊天气泡字体变形/位移）**。新增 `ThemeSync` 跨窗口同步、`splash-gradient.css` 连续渐变、`SplashScreen.tsx` 移除 setTimeout 补间；`MiniChat.tsx` 锁定气泡 font-size/line-height，主题切换时不变更布局属性。
- **T03 Tooltip 全量修复 + 动态光标修复**：解决 P0-1（Tooltip 定位/遮挡/边界）、P0-3（光标消失/闪烁/偏移）。新增 `TooltipManager` + `TooltipQueue` 请求队列，修复 `DynamicCursor` 拖拽期间脱步。
- **T04 聊天文件夹双向拖拽 + 主界面小窗同步跳转 + 多窗口置顶层级**：解决 P1-3（双向拖拽）、P1-5（小窗跳转）、P0-4（置顶层级）。新增 `FolderDragDrop` 组件和 `useFolderDragDrop` Hook，集成 `windowLevels` 置顶管理。
- **T05 琉璃幻境性能优化 + 「我不回复」动画同步 + 回归测试 + 构建发布**：解决 P1-1（aura 性能）、P1-4（按钮动画同步）、P2-1（回归测试）、P2-2（文档）、P2-3（构建发布）。依赖 T01（基础设施）和 T02（主题系统，因为 aura 性能优化涉及主题变量）。

### 8. Shared Knowledge (跨文件约定)

```
- 主题 token 命名：所有颜色使用 CSS 变量，如 --color-bg, --color-panel, --color-primary；禁止硬编码颜色值
- splash 背景渐变令牌：--color-splash-bg (注册为 <color> 类型，支持连续插值)
- 小窗气泡字体锁定令牌：--mini-chat-bubble-font-size, --mini-chat-bubble-line-height (P1-7，主题切换时锁定，禁止变更)
- IPC 频道：theme:changed（主题变更广播）、settings:changed（设置变更广播）
- 主题同步：主进程是 settings.json 的权威存储，渲染层通过 api.getSettings() 读取，通过 onSettingsChanged 订阅变更
- 动画三档：all-on / all-off / custom，由 animControl.ts 统一门控；splash 分组归 theme 组管理
- 窗口置顶层级契约：悬浮球 (screen-saver) > 桌宠 (pop-up-menu) > 小窗 (floating) > 主界面 (normal)
- 所有日期存储为 ISO 8601 UTC
- 用户数据不可修改：聊天记录、长期记忆、世界书、身份、正式存档等完全只读
- 禁止大量 setTimeout / 随机延迟 / 强制刷新 / 重复重渲染等临时补丁
- 已解决的拖拽延迟问题绝对不能重新出现
- 所有 API 响应格式：{ code, data, message }（现有约定）
- CSS @property 注册：--color-primary, --color-primary-text, --color-primary-ink, --color-chat-scrim, --blur, --window-bg-blur, --titlebar-blur 均已注册，新增 --color-splash-bg 亦应注册为 <color>
```

### 9. Task Dependency Graph

```mermaid
graph TD
    T01[项目基础设施<br/>P0]:::p0
    T02[主题系统统一与闪变修复 +<br/>开屏动画渐变修复 +<br/>小窗气泡字体稳定性<br/>P0/P1]:::p0
    T03[Tooltip 全量修复 +<br/>动态光标修复<br/>P0]:::p0
    T04[聊天文件夹双向拖拽 +<br/>主界面小窗同步跳转 +<br/>多窗口置顶层级<br/>P0/P1]:::p0
    T05[琉璃幻境性能优化 +<br/>「我不回复」动画同步 +<br/>回归测试 + 构建发布<br/>P1/P2]:::p1

    T01 --> T02
    T01 --> T03
    T01 --> T04
    T02 --> T05

    classDef p0 fill:#ffebee,stroke:#c62828,stroke-width:2px
    classDef p1 fill:#fff3e0,stroke:#ef6c00,stroke-width:2px
```

## 7. v3.0.42 本地增量 —— 内置卡保护 / 小念功能拦截 / 模型预设 / i18n 审计

> 本章为本地分支 `work/v3.0.42-local` 的增量设计记录（T01–T05），与上文 v2.3.94 批次相互独立；行文只描述本地新增部分。

### 7.1 内置角色卡四层保护架构（T01/T02）

内置卡（男生 / 女生 / 教学「小念」）的标识统一收敛在 `src/builtinIds.ts`（`BUILTIN_ROLE_IDS`、`TUTOR_ROLE_ID='builtin-nianyu-tutor'`、`isProtectedRoleId()`）。四层防线自内向外：

1. **标识层**：`isProtectedRoleId(id)` 是唯一判据；任何新增功能禁止直接写角色 id 字面量比较。
2. **写入层**（`electron/db.ts` + `roles:delete`）：受保护 id 的删除/改名/核心文案覆盖在主进程被结构化拒绝（`error: 'builtin_protected'`），不依赖前端自觉。
3. **合并层**（`electron/builtinContent.ts` `mergeBuiltinRole`）：升级合并只覆盖官方文案字段，保留运行时状态（头像/好感/心情/关系值）；用户已删除的卡不复活；`BUILTIN_VERSION` 递增驱动刷新（当前 4）。
4. **展示层**（前端 `RoleList.tsx` 等）：删除按钮置灰 + 结构化拒绝映射 toast（`roles.deleteProtected`），并挂 `ToastView` 提示。

### 7.2 小念功能拦截矩阵（T03）

「小念（教学）」只承担教学职责：不主动、不生图、不联网、不参与成长系统。主进程 `electron/main.ts` 设置 **18 个单行守卫点**（另有 T01 在 `roles:delete` 1 处、`electron/activeBehaviors.ts behaviorEnabled` 1 处），统一返回/抛出令牌 `tutor_feature_disabled`，前端（ChatWindow/MiniChat）映射为 `t('chat.tutorFeatureOff')`。守卫一律单行追加、不改原有逻辑，保证 diff 最小化。

| # | 能力 | 守卫位置 | 拦截语义 |
|---|------|----------|----------|
| 1 | 主动消息 | main.ts `handleProactive` | 统一入口覆盖经典引擎/NHPP/dispatchProactive/桌宠语句全部来源，返回 `{ok:false,error:'tutor_feature_disabled'}` |
| 2 | 联网搜索 | main.ts webSearch 两处（经典+NHPP） | 条件追加 `&& !isTutorChatId(...)`，按「未开启」处理 |
| 3 | 长期记忆注入 | longOn 调用点 | 条件前置 `!isTutorChatId(chatId) &&` |
| 4 | 自动记忆提炼 | 记忆提炼入口 | 直接 return |
| 5 | 关系判定 | doRelationship 判定点 ×2 | 返回 `{ok:false,moments:0}`（其一携带 error 令牌）；**手动发朋友圈（keep-list）不受影响** |
| 6 | 场景生图 | 场景生图入口 | 直接 return |
| 7 | 生图/生视频/图片生图 | 三处工具调用 | 抛 `tutor_feature_disabled` |
| 8 | 随机事件 | 两处 | 抛 `tutor_feature_disabled` |
| 9 | 故事线 | 三处 | 抛 `tutor_feature_disabled` |
| 10 | AI 总结 | 总结入口 | 返回 `{ok:false,count:0,message:'tutor_feature_disabled'}` |
| 11 | 羁绊增减 | adjustBond | 返回当前值不变（签名要求返回 number） |
| 12 | 主动行为 | activeBehaviors `behaviorEnabled` | roleId 受保护一律 false |
| 13 | 内置卡删除 | roles:delete（T01） | 结构化拒绝 `builtin_protected` |

前端同步隐藏对应入口（ChatWindow 工具栏 🎨🎬🖼️🌐、故事按钮、长期记忆区块、故事侧栏；MiniChat 工具栏 🎨🖼️🌐），做到「入口不可见 + 后端不可达」双保险；`chat.tutorFeatureOff` 与 `ball.tooltip` 等新文案 10 处 locale 全量同步。

### 7.3 模型参数预设状态机（T04）

`src/components/ModelPresetSelector.tsx` 定义 4 组预设（沉浸 0.90/0.95/50、温柔 0.75/0.90/40、创作 1.00/0.95/60、严谨 0.50/0.85/30；登记见《硬编码清单》五十(十四) #491，与教学世界书 wb-tutor-13 交叉引用）。

`ModelEditor` 内 `presetStatus`（`ModelPresetStatus = 'natural' | 'immersion' | 'gentle' | 'creative' | 'rigorous' | 'custom'`）状态机：

- **初始化**：`inferPresetStatus(生效 temperature/topP/topK)` 对当前生效值反查预设表，三值与某组完全一致即显示该组名，否则 `custom`；
- **手改任一采样参数**（`setSampling`，含 RangeField 拖动与高级区 onChange/onClear）：状态强制置 `custom`；
- **点选预设**（`handlePresetSelect`）：套用三值并置为该预设名；
- **跟随全局开关 / 重置参数**：先固化生效值，再 `inferPresetStatus` 重新推导——若全局参数恰好等于某组预设则回到该组名，否则 `custom`。

预设 UI 位于模型编辑弹窗（每模型独立参数区内，`gridColumn: '1 / -1'`），不设全局开关；`model.preset.*` 文案 10 处同步。

### 7.4 设置页搜索索引机制（T04/T05）

`Settings.tsx` 搜索 = 静态索引（`SETTING_SEARCH_INDEX`，`{id,key,kw,sub?}`）+ 运行时 DOM 兜底扫描，`STATIC_ID_SET` 去重。静态项 `id` 必须对应 DOM 中真实存在的锚点（`sec-*` / `cat-*`），否则点击无落点。v3.0.42 新增 `sec-model-presets`：模型管理页锚点 section（`model.preset.title` + `model.preset.entryHint` 说明行），命中后落点为模型管理页（预设 UI 实际位于单模型编辑弹窗，属诚实落点）。

### 7.5 i18n 审计脚本（T05，可复用工具）

`scripts/i18n-audit.py`（纯标准库，无第三方依赖）两类检查：

1. **硬编码中文扫描**：遍历 `src/**/*.{ts,tsx}`（排除 `src/i18n/**`、`src/guide/**`、`*.d.ts`、`electron/`），检测 JSX 文本节点、`title/placeholder/aria-label/alt/label` 属性、toast/alert 类调用中的中文字面量；内置注释/console/import/type 字段白名单与逐行去注释状态机。`src/guide/` 为使用指南多语言内容数据（结构化翻译数据，随语言整文件切换，非待 i18n 化的 UI 短文案）整目录豁免；`GuideView.tsx` 已完成 i18n 化（标题/正文/搜索关键词/弹窗文案全部来自 `src/guide/` 内容文件），不再豁免、纳入正常审计。
2. **键一致性**：以 `translations.ts` zh 块为基准，与其余语言块及 8 个 locale JSON（de/es/fr/ja/ko/pt/ru/zh-Hant）两两比对：缺失键、多出键、空值、`{xxx}` 占位符集合不一致均报告。

用法与退出码：

```bash
python scripts/i18n-audit.py                  # 终端报告；FAIL>0 时退出码 1
python scripts/i18n-audit.py --json out.json  # 追加 JSON 输出
```

- **FAIL**（硬编码 / 键缺失 / 占位符不一致）驱动退出码，CI 可直接拦截；**INFO**（如 prompt 内中文、协议参数值）仅报告不计入退出码。
- 本轮审计结果：存量 FAIL 6 处（全部修复），键一致性 10 处 × 2234 键全部通过；证据存 `_qa-v3042-evidence/i18n-audit-t05.txt`。

## 8. 功能变更同步清单（长期机制，v3.0.42 起强制）

> 新增 / 修改 / 删除任何**用户可见功能**时，以下清单为提交前必做项；QA 按此逐项验收。

1. `electron/builtinContent.ts`：功能落入教学世界书描述范围的，更新对应 `wb-tutor-*` 条目并 **`BUILTIN_VERSION` 递增**（文件头有提醒注释）；
2. `使用说明.md`：功能入口 / 行为变化的用户文档（**权威源**）；
3. `src/guide/guideContent.zh.ts` + `GuideView.tsx`：指南 zh 内容与《使用说明.md》**逐字保持一致**（zh 内容文件头部有同步铁律，md 为权威源）；`GuideView.tsx` 只含渲染器与语言接线，其余 9 种语言为 `src/guide/guideContent.<lang>.ts`（结构逐节对齐 zh），切换软件语言即切换指南内容，搜索在当前语言内容上进行；
4. `版本更新记录.md`：本地开发变更小节追加条目（已发版章节只读）；
5. `硬编码清单.md`：新增的一切魔法值 / 阈值 / 预设值登记（编号递增）；
6. i18n 10 处：`translations.ts` zh + en 两块 + 8 个 locale JSON（de/es/fr/ja/ko/pt/ru/zh-Hant）同步增改，禁止只改部分；
7. `python scripts/i18n-audit.py` 退出码必须为 0（FAIL 类零容忍；INFO 项自行确认）；
8. 门禁：`npx tsc --noEmit -p tsconfig.json`、`-p tsconfig.node.json`、`npm run build` 全绿。

---

### 任务优先级汇总

| 优先级 | 任务 | 对应 PRD 需求 |
|--------|------|--------------|
| **P0** | T01 项目基础设施 | 所有模块的基础 |
| **P0** | T02 主题系统统一与闪变修复 | P0-2 (主题闪变)、P1-2 (面板闪变)、P1-6 (开屏渐变)、P1-7 (小窗气泡字体变形) |
| **P0** | T03 Tooltip 全量修复 + 动态光标修复 | P0-1 (Tooltip)、P0-3 (光标) |
| **P0** | T04 聊天文件夹双向拖拽 + 主界面小窗同步跳转 + 多窗口置顶层级 | P0-4 (置顶)、P1-3 (拖拽)、P1-5 (跳转) |
| **P1/P2** | T05 琉璃幻境性能优化 + 「我不回复」动画同步 + 回归测试 + 构建发布 | P1-1 (aura 性能)、P1-4 (按钮动画)、P1-6 (开屏渐变)、P2-1/P2-2/P2-3 |

**注意**：P1-6 开屏动画背景渐变修复和 P1-7 小窗聊天气泡字体变形修复均包含在 T02 中，与 T02 的主题闪变修复同步实施，优先级标注为 P1（与琉璃幻境性能优化并列）。

---

**架构设计完成。** 本文档仅为设计阶段产出，未修改任何源代码。工程师可依据本文档的任务列表开始实现。
