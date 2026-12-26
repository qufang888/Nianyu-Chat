# 念语 (Nianyu) v3.0.60 系统架构设计与任务分解

> 架构：Bob（软件架构师）｜ 基线：v3.0.59 `main` 分支 `9627db9` ｜ 目标版本：**3.0.60**  
> 输入：PRD_增量_v3.0.60.md（完整，35+15 需求条目）  
> 语言：中文  
> 原则：简洁优先、模块化、可实施、可测试、不重写聊天系统/日记/朋友圈/世界书/整个数据库、不引入无关新功能、不使用延迟补丁

---

## Part A: 系统设计

### 1. 实施方法 (Implementation Approach)

#### 核心技术挑战

| 挑战 | 说明 | 应对策略 |
|------|------|---------|
| 主题单一状态源与跨窗口同步 | 各窗口独立 `useState('galaxy')` 初始化，无全局同步源，导致闪变 | 建立 `ThemeContext` 单一状态源 + `settings:changed` 广播，所有窗口首帧直接使用最新主题 |
| 琉璃幻境 (aura) 渲染卡顿 | `backdrop-filter` 在首帧未就绪或反复合成层提升 | 预加载 backdrop 层，使用 `opacity`/`transform` 低成本属性，避免高成本重绘 |
| 动态光标双光标/消失/偏移 | `GATE_CLASS`/`NATIVE_HIDDEN_CLASS`/`HIDDEN_CLASS` 三层门控时序错位 | 单一门控真源 `applyBallCursorLevel` 三态幂等收敛，拖拽期间坐标系统一到 portal/body 基准 |
| Tooltip 遮挡与定位 | 滚动/窗口移动未触发重新定位；障碍矩阵未纳入请求队列/小窗世界书区域 | 增加滚动/移动/缩放重定位监听；扩展 `computeTooltipPosition` 障碍矩阵；方向自动切换 |
| 聊天双向拖拽（新功能） | 无现有实现，需设计拖拽数据结构、排序落盘、拖放目标判定 | 新增 `folderId`/`order` 字段，拖拽结束同步写入 `store.json`，与动态光标 `cover` 门控兼容 |
| 记忆系统归属体系 | `MemoryEntry` 缺 `worldId`/`memoryLevel`/`scope`，旧记忆无归属元数据 | 增量新增字段，旧记忆补默认归属，可恢复迁移，不丢失历史记录 |
| 向量检索与嵌入模型 | 当前仅关键词模糊匹配，无向量/语义/时间/重要性/范围过滤 | 混合检索（关键词+语义+时间+重要性+范围），向量索引独立存储，失败回退关键词 |
| 设置模糊搜索与高亮 | 设置搜索索引未覆盖向量模型等新增字段；幽灵候选项/空白候选项问题 | 统一设置搜索索引，覆盖所有设置项；标题+后续控件至下一个分区标题同步闪动 |
| 全局 300ms 颜色过渡 | 各主题颜色属性 `transition` 时间不统一 | CSS 变量统一定义 `--theme-transition: 300ms`，所有颜色相关属性统一引用 |

#### 框架与库选型

| 用途 | 选型 | 理由 |
|------|------|------|
| 前端框架 | React 18 + TypeScript | 现有技术栈，无需变更 |
| 构建工具 | Vite 5 | 现有构建流程，`npm run build` = typecheck + build:main + build:renderer |
| UI 组件库 | MUI (已隐含使用) + Tailwind CSS | 现有样式体系，复用现有 CSS 变量 |
| 主进程 | Electron 32.1.2 | 现有技术栈 |
| 数据持久化 | `electron/db.ts` + `store.json` (AES-256-GCM 加密) | 复用现有 `DataManager`，只做增量字段 |
| 向量索引（本地） | 无新原生编译依赖，使用纯 JS 轻量向量索引 | 避免原生模块编译问题，保持构建稳定；索引独立存储，可重建 |
| 设置搜索 | 纯前端模糊搜索（字符串包含 + 高亮） | 无需新依赖，复用现有 i18n 和设置页结构 |
| 拖拽 | HTML5 拖拽 API + React 状态 | 无需新依赖，复用现有 DOM 事件 |

#### 架构模式

- **MVC 分层**：主进程 `electron/` 为 Controller（数据落盘、IPC 处理），渲染进程 `src/` 为 View（React 组件）+ Model（类型定义、状态管理）
- **单一状态源**：`ThemeContext` 为主题单一真源，`DataManager` 为数据单一真源
- **事件驱动**：`settings:changed` 广播机制实现跨窗口状态同步
- **门控模式**：动态光标三层门控（`GATE_CLASS`/`NATIVE_HIDDEN_CLASS`/`HIDDEN_CLASS`）由 `applyBallCursorLevel` 单一真源管理

---

### 2. 文件列表 (File List)

所有文件均为相对路径，基于工作区根目录 `H:/NY/Nianyu-v3.0.59-github`。

#### 配置与入口层（T01）
| 文件 | 职责 |
|------|------|
| `package.json` | 依赖声明、构建脚本、验证脚本、electron-builder 配置 |
| `tsconfig.json` | 渲染进程 TypeScript 类型检查配置 |
| `tsconfig.node.json` | 主进程 TypeScript 类型检查配置 |
| `vite.config.ts` | Vite 构建配置 |
| `index.html` | 渲染进程入口 HTML |
| `src/main.tsx` | React 渲染入口，挂载 `ThemeProvider` |
| `src/App.tsx` | 根组件，路由与全局布局 |
| `electron/main.ts` | Electron 主进程入口，窗口管理、IPC 注册 |

#### 主题与动效层（T02）
| 文件 | 职责 |
|------|------|
| `src/theme/ThemeContext.tsx` | 主题单一状态源（`theme`/`setTheme`/`settings`/`reloadSettings`） |
| `src/theme/variables.css` | 主题 CSS 变量、`--theme-transition: 300ms` 统一声明 |
| `src/index.css` | 全局样式，所有颜色相关 `transition` 统一引用 300ms 变量 |
| `src/components/SplashScreen.tsx` | 启动页渐变动画，低成本 `opacity`/`transform`，无色带 |
| `src/utils/animControl.ts` | 动画分组门控（`all-on`/`all-off`/`custom` 三档） |

#### 交互修复层（T03）
| 文件 | 职责 |
|------|------|
| `src/cursor/DynamicCursor.tsx` | 动态光标字形层 DOM + 特效层 Canvas |
| `src/cursor/cursorEngine.ts` | 光标引擎，rAF 特效层，零阻塞 mousemove |
| `src/cursor/nativeCursorGuard.ts` | 三层门控单一真源 `applyBallCursorLevel`，`restoreNativeIfNoGlyph` |
| `src/components/ThemeTooltip.tsx` | Tooltip 组件，`computeTooltipPosition`，障碍矩阵，方向自动切换 |
| `src/components/MiniChat.tsx` | 小窗独立无边框窗口，聊天同步跳转，主题同步 |
| `electron/main.ts` | 窗口层级管理器（AlwaysOnTop + z-index），悬浮球/桌宠/小窗/主界面四层 |
| `electron/floating-ball.ts` | 悬浮球窗口，主题同步，原生光标闪烁修复 |

#### 数据与记忆层（T04）
| 文件 | 职责 |
|------|------|
| `electron/db.ts` | `DataManager`，`MemoryEntry` 增量字段、迁移、向量索引独立存储 |
| `src/types.ts` | `MemoryEntry` 新增字段、`VectorModelConfig` 新类型 |
| `src/components/MemoryPanel.tsx` | 记忆面板 UI，归属/来源/自动手动显示，编辑删除搜索 |
| `src/ipc.ts` | 新增 IPC 通道（记忆检索、向量模型设置、跨窗口聊天同步） |
| `electron/memoryService.ts` | 新增：记忆服务（提炼、去重合并、注入、Token 预算） |
| `electron/vectorIndex.ts` | 新增：轻量向量索引（独立存储、可重建、失败回退关键词） |

#### 集成与交付层（T05）
| 文件 | 职责 |
|------|------|
| `src/components/ChatList.tsx` | 聊天列表，双向拖拽（拖出拖入、拖到哪里排在哪里） |
| `src/components/Settings.tsx` | 设置页，模糊搜索，向量模型设置（本地+云端），10 处 i18n |
| `src/i18n/locales/zh.json` | 中文语言包，新增/修改 10 处键 |
| `src/i18n/locales/*.json` | 其他语言包（de, es, fr, ja, ko, pt, ru, zh-Hant），10 处键保持一致 |
| `src/i18n/translations.ts` | i18n 翻译函数与键集合 |
| `scripts/verify-*.mjs` | 新增验证脚本（针对本 PRD 所有验收点） |
| `使用说明.md` | 用户文档，新增双向拖拽、向量模型设置说明 |
| `版本更新记录.md` | v3.0.60 全量修复与新增功能列表 |
| `README.md` | 版本号、构建发布说明 |

---

### 3. 数据结构与接口 (Data Structures and Interfaces)

```mermaid
%%{init: {'theme': 'base', 'themeVariables': { 'primaryColor': '#5ad1f5', 'primaryTextColor': '#04222e', 'primaryBorderColor': '#04222e', 'lineColor': '#5ad1f5', 'secondaryColor': '#f59e0b', 'tertiaryColor': '#3b82f6'}}}%%
classDiagram
    %% ===== 数据模型 =====
    class MemoryEntry {
        <<interface>>
        id: string
        roleId: string
        chatId?: string
        worldId?: string
        memoryLevel?: 'role' | 'chat' | 'world' | 'group'
        scope?: 'private' | 'shared'
        importance?: number
        version?: number
        isProtected?: boolean
        content: string
        source: 'manual' | 'auto'
        sourceMsgId?: number
        sourceMsgIds?: number[]
        image_path?: string
        created_at: string
        updated_at: string
    }

    class VectorModelConfig {
        <<interface>>
        id: string
        name: string
        type: 'local' | 'cloud'
        provider: string
        baseUrl?: string
        apiKey?: string
        model: string
        enabled: boolean
        dimensions?: number
    }

    class ChatSession {
        <<interface>>
        chat_type: string
        chat_id: string
        last_time: string
        chat_name?: string
        role_id?: string
        folderId?: string
        order?: number
    }

    class AppSettings {
        <<interface>>
        theme: ThemeName
        inactiveChats: Record<string, boolean>
        inactiveChatDays: number
        vectorModels: VectorModelConfig[]
        activeVectorModelId?: string
        animMode: 'all-on' | 'all-off' | 'custom'
        glassEffect: boolean
    }

    class ThemeName {
        <<enum>>
        wechat, dark, vibrant, azure, galaxy, pine, ember, frost, rose, cyber, graphite, indigo, sand, aura
    }

    %% ===== 服务类 =====
    class DataManager {
        <<singleton>>
        store: Store
        settings: AppSettings
        saveStore(): void
        saveSettings(patch): AppSettings
        listMemories(roleId?, chatId?): MemoryEntry[]
        addMemory(m): MemoryEntry
        updateMemory(id, content): void
        deleteMemory(id): void
        migrate(): void
    }

    class MemoryService {
        refineMemory(messages): MemoryEntry[]
        deduplicate(memories): MemoryEntry[]
        injectMemory(chatId, tokenBudget): string[]
        search(query, filters): MemoryEntry[]
    }

    class VectorIndex {
        indexPath: string
        build(entries: MemoryEntry[]): void
        query(embedding: number[], topK: number): MemoryEntry[]
        rebuild(): void
        fallbackKeywordSearch(query): MemoryEntry[]
    }

    class ThemeContext {
        theme: ThemeName
        setTheme(t: ThemeName): void
        settings: AppSettings | null
        reloadSettings(): Promise<void>
    }

    class WindowManager {
        <<singleton>>
        hierarchy: 'floating-ball' | 'desktop-pet' | 'mini-chat' | 'main-window'
        setAlwaysOnTop(window, level): void
        syncChat(chatId): void
    }

    class TooltipManager {
        computePosition(anchor, tipW, tipH, viewW, viewH, obstacles, zone): {x, y, placement}
        obstacles: ObstacleRect[]
    }

    class DragDropManager {
        sourceChat: ChatSession
        targetFolder: string
        onDrop(source, target): void
        persistOrder(): void
    }

    %% ===== 关系 =====
    DataManager --> MemoryEntry : manages
    DataManager --> VectorIndex : uses
    DataManager --> MemoryService : delegates
    MemoryService --> MemoryEntry : creates/updates
    MemoryService --> VectorIndex : queries
    VectorIndex --> MemoryEntry : indexes
    ThemeContext --> AppSettings : reads/writes
    WindowManager --> ThemeContext : listens settings:changed
    TooltipManager --> WindowManager : obstacle awareness
    DragDropManager --> ChatSession : reads/writes
    DragDropManager --> DataManager : persists order
    MemoryEntry --> VectorModelConfig : embedding source
    AppSettings --> VectorModelConfig : contains list
```

---

### 4. 程序调用流程 (Program Call Flow)

```mermaid
%%{init: {'theme': 'base', 'themeVariables': { 'primaryColor': '#5ad1f5', 'primaryTextColor': '#04222e', 'primaryBorderColor': '#04222e', 'lineColor': '#5ad1f5', 'secondaryColor': '#f59e0b', 'tertiaryColor': '#3b82f6'}}}%%
sequenceDiagram
    autonumber
    participant User as 用户
    participant Settings as 设置页 (Settings.tsx)
    participant IPC as api (src/ipc.ts)
    participant Main as 主进程 (electron/main.ts)
    participant DM as DataManager (electron/db.ts)
    participant MS as MemoryService (electron/memoryService.ts)
    participant VI as VectorIndex (electron/vectorIndex.ts)
    participant Store as store.json / settings.json

    %% 4.1 主题切换全局同步
    note over User, Store: 4.1 主题切换全局同步（无闪变）
    User->>Settings: 选择新主题
    Settings->>IPC: saveSettings({ theme: newTheme })
    IPC->>DM: saveSettings(patch)
    DM->>Store: 写入 settings.json
    DM-->>IPC: 返回新 settings
    IPC->>Main: 广播 settings:changed 事件
    Main->>MainWin: 主窗口 ThemeProvider 监听器触发
    MainWin->>MainWin: setThemeState → data-theme = newTheme
    Main->>MiniChat: 小窗 ThemeProvider 监听器触发
    MiniChat->>MiniChat: 首帧直接用最新主题，无闪变
    Main->>FloatBall: 悬浮球 3 个 document 各自监听器触发
    FloatBall->>FloatBall: 刷新 data-theme，首帧无默认主题过渡
    Main->>Splash: 启动页若仍展示，保持当前主题，不闪变

    %% 4.2 记忆检索与注入
    note over User, Store: 4.2 记忆检索与注入（混合检索 + Token 预算）
    User->>MainWin: 发送聊天消息
    MainWin->>MS: buildMemoryContext(chatId, tokenBudget)
    MS->>VI: hybridSearch(query, {worldId, memoryLevel, scope, importance})
    VI->>VI: 关键词匹配 + 向量相似度 + 时间 + 重要性 + 范围过滤
    VI-->>MS: 返回带来源说明的记忆条目
    MS->>MS: 按 Token 预算与优先级剪切，防止无关记忆塞进上下文
    MS-->>MainWin: 返回注入片段字符串
    MainWin->>AI: 构造提示词（总结记忆提示词 + 注入记忆提示词）发送给模型

    %% 4.3 聊天双向拖拽
    note over User, Store: 4.3 聊天双向拖拽（拖出拖入、拖到哪里排在哪里）
    User->>ChatList: 拖动聊天条目
    ChatList->>DragDropManager: onDragStart(sourceChat)
    User->>ChatList: 拖入不常用文件夹或拖回正常列表
    ChatList->>DragDropManager: onDrop(targetFolder, targetIndex)
    DragDropManager->>DragDropManager: 计算新 order 字段
    DragDropManager->>DM: 更新 ChatSession.folderId / order
    DM->>Store: 写入 store.json（持久化）
    DM-->>ChatList: 列表顺序即时生效
    User->>App: 关闭再打开应用
    ChatList->>DM: listChatSessions()
    DM-->>ChatList: 按 order 字段排序，顺序与拖拽前一致

    %% 4.4 主窗口与小窗聊天同步跳转
    note over User, Store: 4.4 主窗口与小窗聊天同步跳转
    User->>MainWin: 点击小窗按钮
    MainWin->>IPC: ipc.send('mini-window:sync-chat', { chatId })
    IPC->>Main: 处理 mini-window:sync-chat
    Main->>Main: 查找或创建小窗 BrowserWindow (#mini 路由)
    Main->>MiniChat: 通过 IPC 发送 currentChatId
    MiniChat->>MiniChat: 若未打开则打开，已打开则切换，已是当前则不重复创建
    MiniChat-->>MainWin: 确认同步完成
```

---

### 5. Anything UNCLEAR (待明确事项)

| # | 问题 | PRD 第 4 节假设 | 架构师处理 |
|---|------|----------------|-----------|
| 1 | 记忆系统 Embedding 方案：本地轻量化 vs 远端 API | 优先本地，远端仅在用户同意且控制范围内 | 设计 `VectorModelConfig.type: 'local' \| 'cloud'`，支持两种 |
| 2 | 向量索引技术选型 | 先做关键词+语义混合，向量索引独立存储且可重建，失败回退关键词 | `electron/vectorIndex.ts` 纯 JS 实现，`store.json` 之外独立文件 |
| 3 | 双向拖拽数据结构字段名 | 沿用 `chatSessions`，新增 `folderId`/`order` 字段 | `ChatSession` 新增 `folderId`、`order` 字段 |
| 4 | 置顶层级实现 | 复用 `setAlwaysOnTop` + 统一层级管理器 | `electron/main.ts` 新增 `WindowManager` 单例 |
| 5 | 主界面与小窗同步 IPC 通道 | 需新增轻量跨窗口同步，复用 `api.onSettingsChanged` 风格 | `src/ipc.ts` 新增 `mini-window:sync-chat` 通道 |
| 6 | 任务书 2 实施深度 | 本周期完成审计与核心归属/检索/注入增量 | T04 完成核心增量，详细设计留给工程师 |
| 7 | i18n“10 处”具体位置 | 分布在 locales 与 translations.ts 中的新增/修改字符串 | T05 统一更新 10 处键，各语言文件保持一致 |
| 8 | 向量模型“模型管理”入口 | 在现有“模型管理”设置中按类型区分，不新增独立页面 | `Settings.tsx` 在模型列表中追加向量模型类型标签 |

---

## Part B: 任务分解

### 6. Required Packages (所需依赖包)

| 包 | 版本 | 用途 |
|----|------|------|
| 无新增第三方依赖 | — | 所有修复均在现有技术栈内完成，无需引入新 npm 包 |
| (如未来引入本地向量库) | (纯 JS 实现) | `electron/vectorIndex.ts` 使用纯 JavaScript，无原生编译依赖 |

> 注意：PRD 约束“不使用延迟补丁”、“不引入无关新功能”，故所有功能均在现有依赖（React 18, Electron 32.1.2, Vite, TypeScript）内实现，无需新增 npm 包。

---

### 7. Task List (任务列表，按依赖顺序，≤5 个任务)

#### T01: 项目基础设施（P0）

**说明**：配置文件 + 入口文件 + 依赖声明，全部放在一个任务。为后续所有任务提供基础。

**源文件**：
- `package.json` — 依赖声明、构建脚本、验证脚本
- `tsconfig.json` — 渲染进程类型检查
- `tsconfig.node.json` — 主进程类型检查
- `vite.config.ts` — Vite 构建配置
- `index.html` — 渲染入口 HTML
- `src/main.tsx` — React 渲染入口
- `src/App.tsx` — 根组件
- `electron/main.ts` — Electron 主进程入口

**依赖**：无（第一个任务）

**优先级**：P0

**预估工时**：0.5 天

**验收标准**：
- `npm run typecheck` 无类型错误
- `npm run build` 生产构建成功，产出 `dist/`
- 配置文件未破坏现有构建流程

---

#### T02: 主题系统统一与闪变/渐变/300ms 过渡修复（P0）

**说明**：建立主题单一状态源，修复独立窗口/悬浮球/启动页闪变，统一全局 300ms 颜色过渡，修复琉璃幻境卡顿和启动页渐变色带/帧率问题。

**源文件**：
- `src/theme/ThemeContext.tsx` — 主题单一状态源，所有窗口首帧直接用最新主题
- `src/theme/variables.css` — 主题 CSS 变量，`--theme-transition: 300ms` 统一声明
- `src/index.css` — 全局样式，所有颜色相关 `transition` 统一引用 300ms 变量
- `src/components/SplashScreen.tsx` — 启动页渐变，低成本 `opacity`/`transform`，无色带，帧率 ≥30fps
- `src/utils/animControl.ts` — 动画分组门控，非颜色动画不受 300ms 影响

**依赖**：T01

**优先级**：P0

**预估工时**：1.5 天

**验收标准**：
- 独立窗口首帧直接使用最新主题，无默认主题→目标主题两帧切换
- 悬浮球右键菜单首帧即使用当前主题颜色
- 启动页与主题初始化时序解耦，无白屏闪变
- 所有主题颜色过渡 = 300ms，非颜色动画不动
- 琉璃幻境启动与切换帧率稳定 ≥30fps，保留模糊/玻璃效果
- 启动页渐变无色带，动画流畅

---

#### T03: 动态光标、Tooltip 与多窗口管理专项修复（P0）

**说明**：修复动态光标双光标消失/悬浮球闪烁/拖拽偏移；全面修复 Tooltip 遮挡/边界/滚动/重叠/方向切换；建立多窗口置顶层级统一管理；实现主窗口与小窗聊天同步跳转。

**源文件**：
- `src/cursor/DynamicCursor.tsx` — 动态光标字形层，拖拽期间坐标与 portal/body 基准对齐
- `src/cursor/cursorEngine.ts` — rAF 特效层，mousemove 非阻塞，延迟 ≤1 帧
- `src/cursor/nativeCursorGuard.ts` — `applyBallCursorLevel` 三态幂等单一真源，`restoreNativeIfNoGlyph` 兜底
- `src/components/ThemeTooltip.tsx` — `computeTooltipPosition` 扩展障碍矩阵（请求队列、小窗世界书/身份选择器），滚动/移动/缩放重定位，方向自动切换
- `src/components/MiniChat.tsx` — 小窗聊天同步跳转，主题同步，未打开则打开/已打开则切换/已是当前不重复创建
- `electron/main.ts` — `WindowManager` 单例，AlwaysOnTop + z-index 四层（悬浮球 > 桌面宠物 > 小窗 > 主界面），独立置顶开关
- `electron/floating-ball.ts` — 悬浮球原生光标不闪烁，主题同步

**依赖**：T01

**优先级**：P0

**预估工时**：2 天

**验收标准**：
- 快捷聊天点击后动态光标与原生光标不同时消失
- 悬浮球原生光标稳定显示，不闪烁
- 拖拽期间动态光标坐标与指针位置一致（零偏移）
- `mousemove` 处理不阻塞主线程，光标跟随延迟 ≤1 帧
- Tooltip 始终在视口内可见，滚动/移动/缩放后自动重定位
- 多个 Tooltip 重叠时互不遮挡关键信息，方向根据 TooltipZone 自动切换
- 小窗世界书/身份选择器时 Tooltip 位于可见区域且不遮挡操作目标
- 悬浮球 > 桌面宠物 > 小窗 > 主界面四层置顶正确叠放
- 每个窗口置顶可独立开关，生效即时无不确定延迟
- 小窗聊天 ID 与主窗当前选中聊天 ID 一致，无异步竞争

---

#### T04: 记忆系统核心升级（归属体系/检索/注入/存储/UI）（P0）

**说明**：MemoryEntry 新增归属字段（worldId/memoryLevel/scope/importance/version/isProtected），旧记忆兼容迁移；混合检索（关键词+语义+时间+重要性+范围）；两套提示词体系 + Token 预算；向量模型设置（本地+云端）；记忆面板 UI。

**源文件**：
- `electron/db.ts` — `MemoryEntry` 增量字段、迁移逻辑、向量索引独立存储路径、saveStore 避免全量重写
- `src/types.ts` — `MemoryEntry` 新增字段、`VectorModelConfig` 新接口、`AppSettings.vectorModels` 新字段
- `src/components/MemoryPanel.tsx` — 记忆列表显示归属/来源/自动手动，编辑删除搜索，兼容全部主题及迷你窗口
- `src/ipc.ts` — 新增 IPC 通道（记忆检索、向量模型设置、跨窗口聊天同步）
- `electron/memoryService.ts` — 新增：记忆提炼（事实/推测区分、重要性判断）、去重合并、注入（Token 预算）、生命周期管理
- `electron/vectorIndex.ts` — 新增：轻量向量索引（独立存储、可重建、失败回退关键词）

**依赖**：T01

**优先级**：P0

**预估工时**：2.5 天

**验收标准**：
- 四种记忆层级（角色基础/独立聊天/世界共享/群聊）正确显示，World ID 隔离生效
- 旧记忆兼容可恢复，无历史丢失
- 同一角色多个聊天记忆正确隔离；群聊记忆不写入私聊，私聊记忆不写入群聊
- 不同 World ID 记忆不混合，世界共享记忆仅在同一世界内可见
- 提炼输出含人物/关系/事件/时间/立场，事实与推测有明确标记
- 重复记忆自动合并，冲突时保留历史版本，手动记忆不被自动覆盖
- 混合检索返回结果带来源说明；向量索引损坏后自动回退关键词检索并可重建
- 注入记忆总 Token 在预算内，上下文中无关记忆占比低
- saveStore 不全量重写（或成本可接受），主线程无长时间阻塞
- 记忆面板在全部主题与迷你窗口下正常显示与操作
- 不上传全部聊天记录；远端 Embedding 仅发送必要片段；API Key/主密钥未外泄
- 删除记忆同步清理辅助索引；删除聊天遵守级联语义；备份恢复覆盖新增字段与索引

---

#### T05: 聊天双向拖拽、设置搜索/向量模型、文档同步与构建发布（P0）

**说明**：聊天列表双向拖拽；设置页模糊搜索与向量模型条目；i18n 10 处键统一；使用说明/小念助手/版本更新记录同步；验证脚本；生产构建、NSIS 打包、GitHub 发布。

**源文件**：
- `src/components/ChatList.tsx` — 聊天列表，双向拖拽（拖出拖入、拖到哪里排在哪里），与动态光标/拖拽延迟闸门兼容
- `src/components/Settings.tsx` — 设置页模糊搜索，向量模型条目（本地+云端），搜索高亮范围（标题+后续控件至下一个分区标题）
- `src/i18n/locales/zh.json` — 中文语言包，10 处新增/修改键
- `src/i18n/locales/de.json, es.json, fr.json, ja.json, ko.json, pt.json, ru.json, zh-Hant.json` — 其他语言包，10 处键保持一致
- `src/i18n/translations.ts` — i18n 翻译函数与键集合
- `scripts/verify-*.mjs` — 新增验证脚本（针对本 PRD 所有验收点）
- `使用说明.md` — 新增双向拖拽、向量模型设置说明
- `版本更新记录.md` — 记录 v3.0.60 全量修复与新增功能
- `README.md` — 版本号、构建发布说明

**依赖**：T01, T03, T04

**优先级**：P0

**预估工时**：1.5 天

**验收标准**：
- 将聊天从正常列表拖入不常用文件夹，再拖回正常列表任意位置，顺序即时生效并持久化
- 拖拽后关闭再打开应用，列表顺序与拖拽前操作一致
- 拖拽无严重延迟；`verify:drag-cursor-gate` / `verify:drag-latest-wins` 脚本通过
- 设置搜索可搜索到向量模型条目；搜索到后高亮范围正确（标题+后续控件至下一个分区标题）
- 无幽灵候选项、无空白候选项、无搜到的东西点了没有反应
- i18n 10 处键在各语言文件中保持一致，`npm run verify:i18n` 通过
- `npm run build` 无错误；`npm run dist` 生成 NSIS 安装包
- GitHub Release 包含安装包资产
- 所有 `verify:*` 脚本通过

---

### 8. Shared Knowledge (共享知识)

| 约定项 | 说明 |
|--------|------|
| 单一主题状态来源 | `ThemeContext`（`theme`/`setTheme`/`settings`/`reloadSettings`，`data-theme` 属性），所有窗口复用，不另建重复系统 |
| 动态光标门控 | `GATE_CLASS`/`NATIVE_HIDDEN_CLASS`/`HIDDEN_CLASS` 三层由 `applyBallCursorLevel` 单一真源管理，拖拽期间暂时解除 cover 压制，结束后恢复 |
| Tooltip 定位机制 | `computeTooltipPosition(anchor, tipW, tipH, viewW, viewH, obstacles, zone)`，滚动/窗口移动/缩放触发重新定位，障碍矩阵包含请求队列面板、小窗世界书/身份选择器区域 |
| 拖拽排序 | `ChatSession` 新增 `folderId`/`order` 字段，拖拽结束同步写入 `store.json`，与动态光标 `cover` 门控共用 `dragging` 状态 |
| 置顶层级 | 悬浮球 > 桌面宠物 > 小窗 > 主界面，`electron/main.ts` `WindowManager` 单例管理，每个窗口独立置顶开关 |
| 跨窗口同步 | `settings:changed` 广播用于主题同步；新增 `mini-window:sync-chat` IPC 通道用于聊天同步跳转 |
| 记忆系统与 db.ts | `MemoryEntry` 增量字段向下兼容，旧记忆补默认归属，`deleteChat` 已级联删除自动记忆，新增字段同步级联 |
| 存储性能 | `saveStore` 避免全量重写，向量索引独立存储（`store.json` 之外），主线程同步 IO 不阻塞渲染 |
| 设置搜索 | 统一模糊搜索索引覆盖所有设置项（含向量模型），搜索到后高亮范围为标题+后续全部相关控件直到下一个分区标题，无幽灵/空白候选项 |
| 安全与隐私 | 不上传全部聊天记录，远端 Embedding 仅发送必要片段，优先本地 Embedding，不泄漏 API Key/主密钥/私人数据 |

---

### 9. Task Dependency Graph (任务依赖图)

```mermaid
graph TD
    T01[项目基础设施<br/>package.json/tsconfig/vite/入口文件] --> T02
    T01 --> T03
    T01 --> T04
    T01 --> T05
    T03 --> T05
    T04 --> T05
    
    style T01 fill:#e1f5fe,stroke:#01579b,stroke-width:2px
    style T02 fill:#e8f5e9,stroke:#1b5e20,stroke-width:2px
    style T03 fill:#fff3e0,stroke:#e65100,stroke-width:2px
    style T04 fill:#f3e5f5,stroke:#4a148c,stroke-width:2px
    style T05 fill:#ffebee,stroke:#b71c1c,stroke-width:2px
```

**依赖说明**：
- T02、T03、T04 均仅依赖 T01，可并行开发
- T05 依赖 T01（基础设施）、T03（窗口/光标/Tooltip 修复后的 MiniChat 状态）、T04（记忆系统后的向量模型设置）

---

## 各 Bug/功能的设计方案（逐条对应 PRD 需求池）

### 模块 1：Tooltip 全量修复 (R1-01 到 R1-03)

**根因定位**：`computeTooltipPosition` 障碍矩阵未纳入请求队列区域；滚动/窗口移动未触发重新定位；小窗内 `zone` 判优级未覆盖世界书/身份选择器区域；方向切换仅依赖静态优先级。

**修改文件**：`src/components/ThemeTooltip.tsx`、`src/cursor/nativeCursorGuard.ts`（门控协调）

**具体修改**：
1. 扩展 `computeTooltipPosition` 接口，新增 `obstacles: ObstacleRect[]` 参数，将请求队列面板中心区域、小窗世界书/身份选择器区域纳入障碍矩阵
2. 添加滚动 (`scroll`)、窗口移动 (`move`)、缩放 (`resize`) 事件监听器，触发 Tooltip 重新定位
3. 小窗内 `zone` 判优级覆盖世界书/身份选择器区域，气泡方向根据实际可视区域自动切换
4. 多个 Tooltip 重叠时，基于 z-index 和障碍矩阵进行避让，互不遮挡关键信息

**与其他模块关联**：Tooltip 计算时需纳入窗口层级（WindowManager），置顶变更后重新定位

**性能考量**：重定位使用 `requestAnimationFrame` 节流，避免滚动时频繁 DOM 测量

---

### 模块 2：主题系统统一与闪变修复 (R1-04 到 R1-07)

**根因定位**：独立窗口首次渲染使用默认 `'galaxy'`，再经 `api.getSettings()` 异步回调覆盖；悬浮球菜单窗口未同步主题状态源；各窗口独立 `useState('galaxy')` 初始化，无全局同步源。

**修改文件**：`src/theme/ThemeContext.tsx`、`src/theme/variables.css`、`src/index.css`、`src/components/SplashScreen.tsx`

**具体修改**：
1. `ThemeContext` 建立单一状态源，所有窗口（主窗/小窗/悬浮球/引导页）首次渲染直接从 `settings.theme` 读取，不使用 `'galaxy'` 默认值
2. `settings:changed` 广播机制，所有已打开窗口同步生效；未打开窗口再打开时直接用最新主题
3. 启动页与主题初始化时序解耦，渐变动画与主题就绪独立
4. CSS 变量 `--theme-transition: 300ms` 统一声明，所有颜色相关属性引用

**UI 变更**：`variables.css` 新增 `--theme-transition` 变量；`index.css` 所有 `transition: color/background/border` 统一引用该变量

**性能考量**：主题切换不触发全量重渲染，仅更新 `data-theme` 属性和 CSS 变量

---

### 模块 3：琉璃幻境 (aura) 主题性能优化 (R1-08, R1-09)

**根因定位**：`backdrop-filter` 在首帧未就绪或反复合成层提升，导致启动闪烁卡顿；切换到琉璃幻境时渲染路径未优化。

**修改文件**：`src/theme/variables.css`、`src/index.css`、`src/components/SplashScreen.tsx`

**具体修改**：
1. `backdrop-filter` 使用 `will-change` 预提升合成层，避免首帧反复提升
2. 渐变动画使用 `opacity`/`transform` 低成本属性，避免高成本重绘属性（如 `box-shadow`、`filter` 的频繁变化）
3. 保留模糊/玻璃视觉效果，仅优化渲染路径

**性能考量**：启动与切换过程帧率稳定 ≥30fps，无掉帧卡顿

---

### 模块 4：动态光标专项修复 (R1-10 到 R1-13)

**根因定位**：点击事件触发原生光标隐藏但未恢复；`cover` 电平跳变与 `dragging` 门控不同步；`clearAllNativeSuppression` 时机不当；拖拽事件坐标与光标层变换基准未对齐（portal/body 坐标系差异）。

**修改文件**：`src/cursor/DynamicCursor.tsx`、`src/cursor/cursorEngine.ts`、`src/cursor/nativeCursorGuard.ts`

**具体修改**：
1. `applyBallCursorLevel` 作为三态单一真源，被 `setInteractive` 与 `onBallCursorWindow` 共用，每次调用收敛到「enabled && owned ? 压制原生 : 门控本窗」，幂等无副作用
2. 拖拽期间坐标系统一到 portal/body 基准，消除坐标偏移
3. `mousemove` 处理不做同步阻塞操作，rAF 特效层与字形层分离，字形层 DOM `transform` 同步定位零帧延迟
4. 点击后原生光标正确恢复，动态光标层不被错误压制

**与其他模块关联**：拖拽与 Tooltip 定位、窗口移动均需协调门控状态

**性能考量**：不增加鼠标移动延迟，光标跟随延迟 ≤1 帧

---

### 模块 5：聊天双向拖拽（新增功能） (R1-14 到 R1-16)

**根因定位**：无现有实现，需设计拖拽数据结构、排序落盘、拖放目标判定。

**修改文件**：`src/components/ChatList.tsx`、`electron/db.ts`、`src/types.ts`

**数据结构变更**：
- `ChatSession` 新增 `folderId?: string`（`'normal'` \| `'infrequent'` \| 自定义文件夹 id）
- `ChatSession` 新增 `order?: number`（排序字段，按显示顺序）

**具体修改**：
1. `ChatList.tsx` 实现 HTML5 拖拽 API，支持拖出（正常列表 → 不常用文件夹）和拖入（不常用文件夹 → 正常列表任意位置）
2. 拖放目标判定：拖到哪里排在哪里，计算新 `order` 字段
3. 拖拽结束同步写入 `store.json`，数据一致性
4. 与动态光标 `cover` 门控和拖拽延迟闸门兼容，拖拽期间暂时解除光标 cover 压制，结束后恢复

**性能考量**：拖拽操作不阻塞主线程，顺序计算使用 O(n) 线性扫描

---

### 模块 6：「我不回复」按钮动画同步 (R1-17, R1-18)

**根因定位**：按钮使用独立样式/过渡时间，未与全局主题 token 同步；按钮颜色过渡未纳入全局 300ms 规则。

**修改文件**：`src/index.css`、`src/theme/variables.css`、`src/components/MiniChat.tsx`（小窗按钮）

**具体修改**：
1. 按钮颜色过渡改用全局 `--theme-transition: 300ms` 变量
2. 主界面与小窗按钮使用相同 CSS 类和变量，主题动画同步
3. 非颜色动画不受 300ms 影响

**UI 变更**：按钮 `transition` 属性引用 `--theme-transition`，所有主题下颜色变化速度一致

---

### 模块 7：主界面与小窗聊天同步跳转 (R1-19 到 R1-21)

**根因定位**：小窗未订阅主窗当前聊天状态；打开/切换逻辑存在异步竞争；窗口创建/聚焦判定依赖脆弱的标题/URL 匹配，无唯一窗口标识。

**修改文件**：`src/components/MiniChat.tsx`、`electron/main.ts`、`src/ipc.ts`

**具体修改**：
1. 新增 `mini-window:sync-chat` IPC 通道，主窗发送当前 `chatId` 给小窗
2. 小窗未打开则打开并显示；已打开则切换；已是当前则不重复创建
3. 唯一窗口标识（窗口 ID + 路由 #mini），避免标题/URL 匹配脆弱性
4. 无异步竞争：连续快速点击不导致状态不一致或重复创建，使用请求队列去重

**IPC 变更**：`src/ipc.ts` 新增 `mini-window:sync-chat(chatId)` 发送方和监听方

---

### 模块 8：多窗口置顶层级 (R1-21, R1-22)

**根因定位**：置顶依赖 `setAlwaysOnTop` 时序，不可靠且延迟；缺少层级统一管理；全局置顶与 per-window 开关未解耦。

**修改文件**：`electron/main.ts`

**具体修改**：
1. 新增 `WindowManager` 单例，统一管理四层：悬浮球 > 桌面宠物 > 小窗 > 主界面
2. 复用 `setAlwaysOnTop` + z-index 分层，置顶生效即时，无不确定延迟
3. 保留独立置顶开关，每个窗口置顶可独立开关
4. 全局置顶与 per-window 开关解耦

**性能考量**：置顶变更后 Tooltip 重新定位，避免 Tooltip 被遮挡

---

### 模块 9：启动页渐变背景 (R1-23, R1-24)

**根因定位**：渐变由高成本属性或大量重绘驱动；`SplashScreen` 固定 1800ms 未与帧率挂钩；渐变色阶位数不足或插值空间不对，产生可见色带。

**修改文件**：`src/components/SplashScreen.tsx`、`src/index.css`

**具体修改**：
1. 渐变动画使用 `opacity`/`transform` 低成本属性，避免高成本重绘
2. 渐变色阶使用足够位数，线性插值空间正确，无可见色带
3. 动画与主题就绪时序解耦，不取消动画、不改静态、不大幅改配色

**性能考量**：启动页动画帧率稳定，无掉帧

---

### 模块 10：全局主题颜色过渡 300ms (R1-25, R1-26)

**根因定位**：各主题颜色属性 `transition` 时间不统一，部分未设 `transition`；错误地将所有动画统一改成 300ms，或按钮遗漏。

**修改文件**：`src/theme/variables.css`、`src/index.css`

**具体修改**：
1. `variables.css` 统一声明 `--theme-transition: 300ms`
2. `index.css` 所有颜色相关 `transition`（`color`、`background-color`、`border-color`）统一引用该变量
3. 非颜色动画（`transform`、`opacity` 等）不受 300ms 影响，保持原有速度
4. 「我不回复」按钮也纳入全局 300ms 规则

---

### 模块 11：迷你窗口主题 (R1-27, R1-28)

**根因定位**：小窗 CSS 变量（气泡半径、字体、行高）在主题切换时未同步重算；与主窗样式作用域隔离。

**修改文件**：`src/components/MiniChat.tsx`、`src/theme/ThemeContext.tsx`、`src/theme/variables.css`

**具体修改**：
1. 小窗挂载同一 `ThemeProvider`，共享主题 token 与主窗
2. 主题切换后强制重算 `--bubble-radius`/`--font-size` 等 CSS 变量
3. 全主题组合双向测试（不只两组主题），气泡和字体不变形、不偏移
4. 不关闭过渡动画，不破坏主界面气泡

**UI 变更**：小窗组件使用与主窗相同的 CSS 变量，主题切换时同步更新

---

### 模块 12：初始化配置向导关闭按钮 (R1-29)

**根因定位**：关闭按钮的 disabled 校验条件与实际配置状态（`store.json` 中 model 配置）不一致；导入模型后未刷新校验。

**修改文件**：`src/components/GuideView.tsx`、`electron/db.ts`

**具体修改**：
1. 关闭按钮的 disabled 条件与实际配置状态保持一致（已添加模型时可关闭）
2. 导入模型后刷新校验状态，关闭按钮 enabled 且点击可关闭向导

---

### 模块 13：记忆系统审计与升级 (R2-01 到 R2-15)

见 **第 3 节 记忆系统专项设计**。

---

## 第 3 节：记忆系统专项设计（任书 2 核心）

### 3.1 记忆归属体系：四种层级 + World ID

| 层级 | 含义 | 隔离维度 | 示例 |
|------|------|----------|------|
| 角色基础记忆 (`role`) | 角色级共享记忆，跨该角色的所有聊天可见 | roleId | 角色性格偏好、长期关系 |
| 独立聊天记忆 (`chat`) | 仅在特定聊天内可见 | roleId + chatId | 某次特定对话的约定 |
| 世界共享记忆 (`world`) | 同一 World ID 下所有角色/聊天可见 | worldId | 世界观设定、共享剧情 |
| 群聊记忆 (`group`) | 仅在特定群聊内可见 | groupId（chatId） | 群内共同经历 |

**World ID 设计**：
- `worldId` 字段可为空（空=默认世界，向后兼容）
- 不同 World ID 的记忆不混合，平行世界隔离
- 世界共享记忆仅在同一 World ID 内可见

### 3.2 MemoryEntry 新增字段

| 字段 | 类型 | 说明 |
|------|------|------|
| `worldId` | `string?` | World ID，世界/时间线隔离，空=默认世界 |
| `memoryLevel` | `'role' \| 'chat' \| 'world' \| 'group'?` | 记忆层级 |
| `scope` | `'private' \| 'shared'?` | 作用域，private=私人，shared=共享 |
| `importance` | `number?` | 重要性评分 0~1 |
| `version` | `number?` | 版本号，用于冲突解决 |
| `isProtected` | `boolean?` | 手动记忆保护，不被自动覆盖 |

### 3.3 旧记忆兼容与迁移机制

- 旧记忆（无 `worldId`/`memoryLevel`/`scope`）补默认值：`memoryLevel='role'`，`scope='private'`，`worldId=''`（默认世界）
- 迁移幂等：重复启动不重复迁移，不丢失历史记录
- 迁移可恢复：迁移前备份 `store.json`，迁移失败保留原文件

### 3.4 记忆提炼质量提升

- 提炼提示词显式要求：保留人物/关系/事件/时间/立场；区分事实与推测（标记 `isFact: boolean`）
- 重要性判断：基于消息长度、实体密度、情感强度计算 `importance` 评分
- 质量检查流程：提炼后自动校验，低质量记忆标记为待审核

### 3.5 记忆更新与生命周期

| 场景 | 处理方式 |
|------|----------|
| 重复记忆 | 检测内容相似度，自动合并，保留最高重要性版本 |
| 新旧冲突 | 保留历史状态（version 递增），不覆盖 |
| 手动记忆保护 | `isProtected=true` 的记忆不被自动提炼覆盖或删除 |
| 版本时间信息 | `created_at`/`updated_at`  ISO 8601 UTC，每次更新递增 `version` |

### 3.6 检索系统：Embedding + 向量检索 + 混合检索

**检索维度**：关键词匹配 + 语义相似度（向量） + 时间权重 + 重要性权重 + 范围过滤（worldId/memoryLevel/scope）

**向量索引**：
- 独立存储文件（`dataDir/vector-index.json`，与 `store.json` 分离）
- 可重建：索引损坏时从 `store.json` 的 `memories` 重新构建
- 失败回退：向量检索失败时自动回退关键词检索
- 索引同步：`addMemory`/`updateMemory`/`deleteMemory` 时同步更新向量索引

**结果可解释**：检索返回结果带来源说明（哪条消息、哪个时间点、哪个维度匹配）

### 3.7 向量模型设置：本地 + 云端 API

**`VectorModelConfig` 接口**：
```typescript
{
  id: string;
  name: string;
  type: 'local' | 'cloud';
  provider: string;  // 'onnx-transformers' | 'openai-compatible' | 等
  baseUrl?: string;  // 云端 API 基础 URL
  apiKey?: string;   // 云端 API Key
  model: string;     // 模型名称/ID
  enabled: boolean;
  dimensions?: number; // 向量维度
}
```

- 统一放在“模型管理”设置中，按类型区分本地/云端向量模型，不新增独立页面
- 设置搜索索引覆盖向量模型名称、类型（本地/云端）、提供商等字段
- 优先本地 Embedding；远端 Embedding 仅在用户同意且控制发送范围内（仅必要片段，不上传全部聊天记录）

### 3.8 注入机制：两套提示词体系 + Token 预算

**两套提示词体系**：
1. 总结记忆提示词：用于自动提炼记忆
2. 注入记忆提示词：用于将记忆注入 AI 上下文

**Token 预算与优先级**：
- 注入记忆总 Token 在预算内（如 2000 Token）
- 按重要性排序，高重要性记忆优先注入
- 防止无关记忆大量塞进上下文：低重要性记忆在预算不足时被剪切

### 3.9 存储架构与性能

- `saveStore` 避免全量重写：仅写入变更部分，或使用增量写入
- 向量索引独立存储，不随 `store.json` 全量重写
- 主线程同步 IO 不阻塞渲染：高频保存使用内存累加 + 定时落盘（如陪伴时长模式）
- 检索与索引建议分批处理，避免反复扫描 `store.json`

### 3.10 UI 管理：记忆面板

- 记忆列表显示归属（角色/聊天/群聊/世界共享）、来源（自动/手动）、World ID
- 支持编辑、删除、搜索
- 兼容全部主题及迷你窗口（`MiniChat` 中的记忆面板）
- 手动记忆保护标记可见，编辑删除有确认二次确认

### 3.11 安全与隐私

- 不上传全部聊天记录到外部
- 远端 Embedding 仅发送必要片段（单条消息或提炼片段，不发送完整聊天历史）
- 优先本地 Embedding，远端仅在用户明确选择云端模型时使用
- 不跨聊天共享私人记忆；不把群聊记忆写入私聊；不混合平行世界
- 删除记忆同步处理辅助索引（向量索引同步清理）
- 删除聊天遵守级联语义（该聊天的独立聊天记忆级联删除，角色级共享记忆保留）
- 备份恢复覆盖新增字段与索引（`worldId`/`memoryLevel`/`scope` 等）
- 不泄漏 API Key/主密钥/私人数据（向量模型 API Key 不写入日志）

---

## 构建与发布要求

依据 `package.json` 脚本（版本 3.0.59）：

1. `npm run typecheck` (`tsc -p tsconfig.json --noEmit`)：类型检查无错误
2. Lint：ESLint 无错误
3. 单元测试与集成测试：项目现行测试脚本全部通过；新增 `verify:*` 脚本针对本 PRD 覆盖点全部通过
4. `npm run build` = typecheck + `build:main` (`tsc -p tsconfig.node.json`) + `build:renderer` (`vite build`)：生产构建成功，产出 `dist/`
5. `npm run dist` (`electron-builder --win`)：生成 NSIS 安装包

GitHub 发布：
- 在 `main` 分支提交（不覆盖他人提交、不强制推送）
- 创建 GitHub Release，上传 NSIS 安装包作为 Release 资产
- 不上传 token/敏感配置；不提交用户数据
- 提交前检查 Git Diff，保留未提交修改，建立回退检查点

---

## 风险与回滚计划

| 修改项 | 回退风险 | 回滚方案 |
|--------|----------|----------|
| 主题系统单一状态源 | 中：可能导致窗口主题不同步 | 回滚 `ThemeContext.tsx` 至 v3.0.59 版本，恢复独立 `useState` |
| MemoryEntry 新增字段 | 低：仅增量字段，向下兼容 | `db.ts` 迁移逻辑回滚，旧记忆保持原结构 |
| 向量索引 | 低：独立存储，可重建 | 删除向量索引文件，回退关键词检索 |
| 双向拖拽 | 低：新增字段，不影响现有聊天 | 回滚 `ChatList.tsx` 拖拽逻辑，保留现有列表顺序 |
| 置顶层级 | 中：可能导致窗口层级错误 | 回滚 `electron/main.ts` 窗口管理逻辑，恢复原有 `setAlwaysOnTop` |
| 动态光标门控 | 中：可能导致双光标或无光标 | 回滚 `nativeCursorGuard.ts` 至 v3.0.59 版本 |
| 设置模糊搜索 | 低：仅 UI 层 | 回滚 `Settings.tsx` 搜索逻辑 |
| 启动页渐变 | 低：仅动画层 | 回滚 `SplashScreen.tsx` 至固定 1800ms 版本 |

**总回滚检查点**：在 T01 完成前，对 `main` 分支打标签 `v3.0.59-pre-3.0.60`，所有任务失败时可 `git reset --hard` 回退。

---

## 文档同步要求

| 文档 | 同步内容 |
|------|---------|
| `使用说明.md` | 新增双向拖拽功能说明；新增向量模型设置说明（本地+云端 API，均在“模型管理”中） |
| `小念助手` | 同步更新与双向拖拽、向量模型设置相关的助手说明/提示 |
| `版本更新记录.md` | 记录 v3.0.60 全量修复与新增功能列表 |
| `src/components/GuideView.tsx` | 初始化配置向导相关引导文本（关闭条件变更） |
| `README.md` | 版本号、构建发布说明、记忆系统能力简要 |
| `src/i18n/locales/*.json` + `translations.ts` | i18n 10 处：双向拖拽、记忆归属/来源、置顶层级、向导关闭、启动页、300ms 主题、向量模型设置（本地/云端）、设置搜索等 |

---

> 本文档为架构设计与任务分解，不包含代码实现。工程师（寇豆码）应依据本文档逐任务实施，每个任务完成后对照验收标准进行自测。