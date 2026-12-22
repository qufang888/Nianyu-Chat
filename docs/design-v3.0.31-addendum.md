# v3.0.31 增补需求 —— 只读调查与精确实现规格

> 架构师：高见远 ｜ 署名：**前方** ｜ 语言：简体中文
> 调查基线：`H:/NY/Nianyu-v3.0.30`（HEAD `9611029b…`，tree `8bdda48c…`，干净 tag v3.0.30）；文档落盘在 `H:/NY/Nianyu-Chat/docs/`
> **本轮只读，未修改任何源码。** 行号均为基线快照，实施时以符号名为准。

---

## 0. 三项需求与对应团队任务

| 需求 | 团队任务 | 本文结论摘要 |
|---|---|---|
| 1. 主题切换文字渐变不同步 | #10 | 根因是**已注册颜色变量的 :root 过渡（0.4s）+ 元素层 color 过渡（0.3s/0.15s）双过渡叠加**，另有元素无过渡与硬编码色；修法：**单层过渡 + 统一节奏**，保留并统一渐变 |
| 2. 设置中新增字体切换与拖入导入 | #11 | 新增 `nyfont://` 协议 + `userData/fonts/` 持久化 + `FontFace` 注册；导入只落盘不生效，手动选择后生效；新增 `sec-font-import` 搜索锚点 |
| 3. 设置搜索与搜索历史 | 本次新增 | 已有模糊搜索/5 行/闪动跳转（基本可用）；发现 2 个「幽灵候选」（`sec-font`/`sec-self` 切页后锚点消失）、无历史；新增 localStorage 历史模块与三态面板 |

---

## 1. 需求 1：主题切换文字渐变不同步

### 1.1 调查证据：为什么会有两套节奏

| 证据位置 | 事实 |
|---|---|
| `src/theme/variables.css:7-25` | `@property --color-primary / --color-primary-text / --color-primary-ink / --color-chat-scrim` 注册为 `<color>`（可动画）；其他主题色（如 `--color-text`、`--color-text-secondary`、`--color-panel`、`--color-border`）**未注册** |
| `src/theme/variables.css:70` | `--transition: calc(0.3s * var(--anim-speed, 1)) ease` |
| `src/theme/variables.css:74-79` | `:root { transition: --color-primary 0.4s, --color-primary-text 0.4s, --color-primary-ink 0.4s, --blur 0.4s, --window-bg-blur 0.4s, --titlebar-blur 0.4s }` —— **硬编码 0.4s，与 `--transition` 不一致** |
| `src/styles/index.css:1730-1733` | `.ob-modal, .ob-modal .modal-body, .ob-modal .modal-body *` 统一 `transition: background/color/border-color var(--transition)`（0.3s），作用域仅限 `.modal-body` 内部 |
| `src/styles/index.css:1710-1734`、`:1735-1744`、`:1751-1755` | `.modal`（容器）、`.modal-head`、`.modal-close`、底部操作栏**没有 color 过渡** → 瞬间变色 |
| `src/styles/index.css:2763-2781` | `.theme-card` 自身 `transition: border var(--transition)`，但被上面 `.ob-modal .modal-body *` 规则（特异性更高）覆盖，实际走 0.3s 三属性过渡 |
| `src/styles/index.css` 多处（`:826, 1441, 2119, 2409, 2987, 7064, 7196, 7274, 7312, 7373, 7441, 7516, 7545`） | 大量颜色过渡写死 `calc(0.15s * var(--anim-speed, 1))`，与 0.3s/0.4s 并存 |
| `src/components/OnboardingWizard.tsx:313, 371` | 卡片导入成功提示 / 第 5 步「设为默认」按钮用 `color: var(--color-primary-ink)` —— **已注册 + :root 0.4s 过渡 + 元素 0.3s color 过渡 = 双过渡** |
| `src/components/OnboardingWizard.tsx:179, 331, 346` | 步骤指示器背景、选中边框、默认徽标用 `--color-primary`；`:345` 徽标文字仍硬编码 `#fff` |
| `src/components/OnboardingWizard.tsx:248, 257` | 删除按钮 / 必填提示硬编码 `#e06c75`，完全不参与主题渐变 |
| `src/components/Settings.tsx:1898, 2001, 2311, 2369, 2390, 4192, 4205, 4255` 等 | 设置页同样大量使用 `--color-primary-ink` 文字色，存在同一双过渡问题 |
| `src/theme/ThemeContext.tsx:56-58, 125-128` | `data-theme` 同步切换、`setTheme` 立即写盘；快速连点会让 :root 的 0.4s 过渡被反复从中途重定目标，长尾元素永远追不上 |

**根因（精确）**：`--color-primary-ink` 等已注册变量在 `:root` 上以 0.4s 插值，后代元素的 `color` 又以 0.3s（或 0.15s）向这个**每帧都在移动的目标**过渡，两次 ease 串联形成有效 ≈0.7s 且带很长渐近尾部的曲线 → 用户看到「极其缓慢地一点点渐变」；而使用未注册 `--color-text-secondary` 的元素目标值瞬时跳变、只有一次 0.3s 元素过渡 → 「非常顺滑地与主题同步」。另有 `.modal-head`/页脚无过渡与硬编码色，构成第三类节奏。

### 1.2 修复方案（保留渐变动画，不删不简化）

**设计原则：单层过渡原则 —— 主题色变化只由元素层 `color/background/border-color` 过渡负责；`:root` 不再对已注册颜色变量做二次动画。保留 `@property` 注册（供 `getComputedStyle` 求值和 `parseCssColorWithAlpha`，见 `variables.css:26-38` 注释，不能删）。**

| 步骤 | 文件 + 位置 | 精确修改 |
|---|---|---|
| F1 | `src/theme/variables.css:74-79` | 从 `:root` 的 `transition` 中**移除** `--color-primary / --color-primary-text / --color-primary-ink` 三项（保留 `--blur / --window-bg-blur / --titlebar-blur` 三项 0.4s，它们没有后代元素二次过渡）。这样主题色变量瞬时切换，元素层统一插值，双过渡消失 |
| F2 | `src/styles/index.css:1730-1735` | 保留 `.ob-modal .modal-body *` 的 `var(--transition)`，但把选择器改为**显式主题色相关元素列表**（`.ob-modal .modal-body` 内所有需要随主题变色的文字/容器），避免用它覆盖 `.theme-card` 自身的 border 过渡；同时给 `.ob-modal .modal-head`、`.ob-modal .modal-close`、`.ob-modal-foot`（新增类名到向导底部操作栏）补同一条 `var(--transition)` 规则 |
| F3 | `src/styles/index.css` 颜色类过渡 | 把 F2 列出的颜色过渡中 `calc(0.15s * var(--anim-speed, 1))` 统一为 `var(--transition)`（0.3s），涉及 `:826, 1441, 2119, 2409, 2987, 7064, 7196, 7274, 7312, 7373, 7441, 7516, 7545`；**只改 color/background/border-color，transform/opacity 的 0.15s 交互反馈不动**（避免影响既有 QA 与手感） |
| F4 | `src/components/OnboardingWizard.tsx:248, 257, 345` | `#e06c75` → `var(--color-danger-solid)` + `var(--color-danger-solid-text)`；`#fff` → `var(--color-primary-text)`（与 T03 主题任务合并实施） |
| F5 | `src/utils/animControl.ts:228` 起 `theme` 组 selectors | 追加 `.ob-modal .modal-head`、`.ob-modal .modal-close`、`.ob-modal-foot`、`.theme-card *`，保证自定义档关闭 theme 组时这些新过渡一并被 `buildGateCss`（`:695-704`）kill；`index.css:2487-2493` 的 `.anim-off` 全局 kill 已覆盖 |
| F6 | `src/theme/variables.css:70` | 新增同义令牌 `--theme-color-transition: calc(0.3s * var(--anim-speed, 1)) ease`（若直接用 `--transition` 可不新增）；**不得改成 0.4s 或更长**，0.3s 是所有文字/背景/边框的统一节奏 |

> 若 QA 认为 0.3s 仍偏快，可统一调到 0.36s，但必须**所有元素同一值**且仍为单层过渡；禁止恢复到「变量 0.4s + 元素 0.3s」双层结构。

### 1.3 量化验证方法

新增 `scripts/verify-v3031-theme-transition.mjs`（Electron 主进程运行，仿 `scripts/probe-menu-runtime.cjs` 的 `webContents.executeJavaScript` 模式，无需新增依赖）：

1. 启动应用并打开初始设置向导，等待主题控件挂载。
2. 注入 JS：对 8 类代表元素采样 `getComputedStyle(el).color` / `backgroundColor` —— ① `.modal-head` 标题 ② `.theme-card` 名称 ③ `.theme-card .active` 副文案 ④ 卡片导入成功提示（`--color-primary-ink`）⑤ 第 5 步「设为默认」按钮（`--color-primary-ink`）⑥ `.btn-primary` ⑦ `.btn-ghost` ⑧ `.modal-close`。
3. 以 `requestAnimationFrame` 每帧采样 800ms，在 `t=0` 触发一键切换 `data-theme`（从 `wechat` → `galaxy`），记录每个元素的 RGB 时间序列。
4. 归一化曲线 `c(t) = (RGB(t) - RGB0) / (RGB1 - RGB0)`（取变化幅度最大的通道），计算 `t50`（首次达 50%）与 `t90`（首次达 90%）。
5. **断言**：所有文字元素 `t90` 的极差 ≤ 50ms（约 3 帧）；所有 `t90 ≤ 450ms`（`--anim-speed=1` 时）；`t90/t50 ≤ 2.5`（无长尾）；曲线单调无回摆；`--anim-speed=1.5` 时所有曲线同比例缩放；`animMode='all-off'` 时 `t50 = 0`（瞬时切换）。
6. 另跑一次**快速连点**（50ms 间隔切 5 次主题），断言最后一次切换后所有元素仍在 450ms 内收敛到同一终值，无残留长尾。

---

## 2. 需求 2：设置中字体切换 + 拖入导入字体包

### 2.1 现状证据

| 项 | 位置 | 事实 |
|---|---|---|
| 设置字段 | `src/types.ts:1013-1014, 1527` | `AppSettings.fontSize:number`（默认 14）、`fontFamily:string`（默认 `'system'`） |
| 内置字体表 | `src/types.ts:1887-1901` | `FONT_FAMILIES: Record<string,string>`，10 个内置 key → CSS 字体栈 |
| 应用点 | `src/theme/ThemeContext.tsx:85-88` | `root.style.setProperty('--font-family', FONT_FAMILIES[settings.fontFamily] || FONT_FAMILIES.system)` |
| CSS | `src/theme/variables.css:66-67`、`src/styles/index.css:20` | `--font-family` 默认栈；`body { font-family: var(--font-family) }`；大多数控件 `font-family: inherit` |
| 字体设置页 | `src/components/FontSettings.tsx:18-60` | 字号 slider（11–30）+ `SelectMenu` 选内置字体；`patch()` + 直接写 CSS 变量 + `api.saveSettings` |
| 设置入口/搜索锚点 | `src/components/Settings.tsx:2133-2148`、`239` | `sec-font` 入口卡；静态搜索项 `{id:'sec-font', key:'settings.font', sub:'font', kw:['字体','font','字号']}` |
| 设置广播 | `electron/main.ts:7239` → `electron/preload.ts:866` → `src/theme/ThemeContext.tsx:45-54` | `saveSettings` 写入后 `broadcast('settings:changed', patch)`；各窗 ThemeContext 订阅并重读 settings |
| 拖放链路 | `src/main.tsx:80-141`（document 捕获阶段，仅 `.ny` 接管）、`src/App.tsx:183-219, 611-620`、`src/components/MiniChat.tsx`/`ChatWindow.tsx`（输入区下落） | 已有成熟「捕获阶段按扩展名门控 + `api.getPathForFile`」模式；字体需新增同类门控，互不干扰 |
| 文件路径 API | `electron/preload.ts:380-381, 1115-1117` | `api.getPathForFile(file)` = `webUtils.getPathForFile`（Electron 32 移除了 `File.path`） |
| 持久化先例 | `electron/main.ts:7554-7582` | `sound:setCustom` 把文件复制到 `userData/custom-sounds`，白名单扩展名 + 安全文件名 |
| 自定义协议先例 | `electron/main.ts:303-326, 9227-9242` | `nysound://<filename>` → `userData/custom-sounds`，`protocol.registerSchemesAsPrivileged` + `registerFileProtocol` + `path.basename` 防穿越 |
| Toast | `src/components/Toast.tsx:4-9, 19-37` | `const {showToast}=useToast()`；`showToast(msg, {error:true, duration:5000})` |
| i18n | `src/i18n/translations.ts:1204-1219`（zh）、`:3433-3448`（en）+ `locales` 8 JSON | 字体相关键已存在；新增键须 10 处同步 |

### 2.2 格式可行性（明确边界）

| 格式 | Chromium/Electron 32 支持 | 处理 |
|---|---|---|
| `.ttf` | ✅ 完全支持 | `@font-face src: url('nyfont://<id>.ttf') format('truetype')` |
| `.otf` | ✅ 完全支持 | `format('opentype')` |
| `.woff` | ✅ 完全支持 | `format('woff')` |
| `.woff2` | ✅ 支持（Chromium 全面支持） | `format('woff2')`，优先推荐 |
| `.ttc` | ⚠️ **部分支持**：Chromium 的 `@font-face` / `FontFace` 无标准 `index` 描述符，只能取集合中第一个字面；无法在软件内选第二/第三个字面 | 接受导入并注册（第一字面可用），在 UI 说明「TTC 仅支持第一个字体，如需其它字面请先拆分为 TTF」；不为此新增依赖 |

**安全校验**：扩展名白名单 + **magic bytes 校验**（`wOFF` / `wOF2` / `true` / `OTTO` / `ttcf`）、单文件 ≤ 20MB（新增硬编码）、总数 ≤ 30、文件名 `path.basename` + 随机 id 重命名、拒绝路径穿越、写入 `userData/fonts` 使用 `*.tmp` + `renameSync`。

### 2.3 数据结构与接口

```ts
// src/types.ts 新增（fontFamily 保持 string，值可内置 key 或 'custom:<id>'）
export interface FontAsset {
  id: string;          // 随机 8 位 hex，文件名即 <id>.<ext>
  name: string;        // 用户可读名（源文件名去扩展名，截断 40 字）
  family: string;      // CSS FontFace family 名，固定 `NianyuFont_<id>`
  format: 'truetype' | 'opentype' | 'woff' | 'woff2' | 'ttc';
  ext: string;
  size: number;
  importedAt: string;  // ISO 8601
}

// electron/fontRegistry.ts（新增，纯 Node，零 electron import）
export const FONT_DIR_NAME = 'fonts';
export const FONT_MANIFEST = 'manifest.json';
export const FONT_EXT_MAGIC: Record<string, Buffer>; // ttf:'true', otf:'OTTO', woff:'wOFF', woff2:'wOF2', ttc:'ttcf'
export function importFont(srcPath: string, userData: string): FontAsset;
export function listFonts(userData: string): FontAsset[];
export function removeFont(id: string, userData: string): void;
export function resolveFontStack(settings: AppSettings, fonts: FontAsset[]): string; // 内置 key → FONT_FAMILIES；'custom:<id>' → `'NianyuFont_<id>', <中英文回退>`

// IPC（main.ts 注册 → preload.ts → src/ipc.ts）
'font:import': (srcPath: string) => Promise<FontAsset>;
'font:list':   () => Promise<FontAsset[]>;
'font:remove': (id: string) => Promise<boolean>;
```

**持久化**：`userData/fonts/<id>.<ext>` + `manifest.json`（机器本地资产，与 `custom-sounds` 同级，**不进备份**）；`settings.fontFamily` 仅保存 `'custom:<id>'` 字符串，换机缺失该 id 时 `resolveFontStack` 自动回退内置栈。

**协议注册**：`electron/main.ts:303-326` 追加 `nyfont` 到 `registerSchemesAsPrivileged`（`standard:true, secure:true, supportFetchAPI:true, bypassCSP:true`）；`electron/main.ts:9227-9242` 旁追加 `protocol.registerFileProtocol('nyfont', ...)`，`path.basename` 提取文件名并校验扩展名白名单后 `callback({path})`。

**运行时生效**：`src/theme/ThemeContext.tsx:85-88` 改调 `resolveFontStack(settings, await api.fontList())`；`FontSettings.tsx:41-53` 的 `SelectMenu` options 追加 `{value:'custom:<id>', label:asset.name}`；`onChange` 调 `patch/resolveFontStack` + `api.saveSettings({fontFamily:key})`，通过既有 `settings:changed` 广播让主窗/小窗/角色窗同步；`src/floating-ball.ts:61, 305-306` 与 `src/notify.ts:236-237` 的 `onSettingsChanged` 回调内追加字体刷新（复用 `resolveFontStack`，不新增监听通道）。

### 2.4 拖入导入事件流（不破坏既有拖放）

```mermaid
sequenceDiagram
    actor U as 用户
    participant DOC as main.tsx document 捕获监听
    participant FS as FontSettings
    participant API as ipc.ts + preload.ts
    participant MAIN as electron/main.ts + fontRegistry.ts

    U->>DOC: 拖入 .ttf/.otf/.woff/.woff2/.ttc
    DOC->>DOC: 仅命中字体扩展名时 preventDefault + stopPropagation
    DOC->>API: getPathForFile(file) → font:import(path)
    API->>MAIN: importFont(srcPath, userData)
    MAIN->>MAIN: magic + 大小校验 → 复制到 userData/fonts/<id>.<ext> → 写 manifest（原子）
    MAIN-->>FS: FontAsset
    FS->>FS: showToast(t('settings.fontImportDone'))
    Note over U,MAIN: 只导入，不调用 saveSettings({fontFamily})，当前字体不变
    U->>FS: 在设置里手动选择新字体
    FS->>API: saveSettings({fontFamily:'custom:<id>'})
    API->>MAIN: settings:changed 广播
    MAIN-->>FS: 各窗 resolveFontStack() → --font-family 立即生效
```

**拖放门控**：在 `src/main.tsx:80-141` 增加 `FONT_EXTS = ['ttf','otf','woff','woff2','ttc']` 与 `dragHasFontFile(dt)`；命中字体的 `dragenter/dragover/drop` 才 `preventDefault/stopPropagation`（drop 加 `stopImmediatePropagation`），**不触发** `backupBus` 与 `App.tsx` 快速导入。字体导入的 toast 由 `FontSettings` 订阅 `backupBus` 无关的新事件（建议 `fontBus` 或直接在 `main.tsx` 拿到 `api.getSettings` 后 `showToast`；推荐前者：新增 `src/utils/fontBus.ts`，与 `backupBus.ts` 同构，Host 挂载在 `main.tsx`）。

### 2.5 文件清单（需求 2）

| 文件 | 性质 |
|---|---|
| `electron/fontRegistry.ts` | 新增 |
| `electron/main.ts`（`:303-326`、`:9227-9242`、IPC 注册区） | 修改 |
| `electron/preload.ts`、`src/ipc.ts` | 修改（追加 3 方法） |
| `src/types.ts`（`FontAsset`、`FONT_FAMILIES` 附近） | 修改 |
| `src/utils/fontRegistry.ts`（`resolveFontStack` 渲染侧纯函数） | 新增 |
| `src/utils/fontBus.ts` | 新增 |
| `src/components/FontSettings.tsx` | 修改 |
| `src/components/Settings.tsx`（入口描述 + 搜索锚点） | 修改 |
| `src/theme/ThemeContext.tsx:85-88` | 修改 |
| `src/floating-ball.ts:61,305`、`src/notify.ts:236` | 修改（同步刷新） |
| `src/main.tsx:80-141` | 修改（字体拖放门控） |
| `src/i18n/translations.ts` + 8 locales | 修改（10 处） |
| `scripts/verify-v3031-font-import.mjs` | 新增 |
| `硬编码清单.md`、`使用说明.md`、`README.md`、`GuideView.tsx`、`版本更新记录.md` | 修改（G5） |

**新增 i18n 键**：`settings.fontImportTitle`、`settings.fontImportDesc`、`settings.fontImportDone`（原文「字体已成功添加，请去设置中更新字体设置以完成字体修改。」）、`settings.fontImportFail`、`settings.fontImportHint`、`settings.fontCustomPrefix`、`settings.fontTtcHint`、`settings.fontRemove`。

**新增硬编码值**：`MAX_FONT_BYTES = 20MB`、`MAX_FONT_COUNT = 30`、`FONT_ID_LEN = 8`（hex 字符）、`FONT_FAMILY_PREFIX = 'NianyuFont_'`、`FONT_EXTS`（5 个）、`FONT_MANIFEST = 'manifest.json'`。全部登记 `硬编码清单.md`（位置 + 用途）。

---

## 3. 需求 3：设置搜索与搜索历史

### 3.1 现状证据（已有能力，勿乱改）

| 能力 | 位置 |
|---|---|
| 静态索引 | `src/components/Settings.tsx:239-310` `SETTING_SEARCH_INDEX`（62 条，含 `sub`） |
| 动态索引 | `src/components/Settings.tsx:781-1011` `buildDynamicIndex()`：6 条规则（checkbox / range / 输入控件 / btn 组 / `.select-menu-trigger` / `.section-title[id]`）；`:1011-1035` `MutationObserver` 260ms 防抖重建 + 指纹去重；`:995` `staticAlive` 过滤 DOM 不存在的非 sub 条目 |
| 模糊搜索唯一真源 | `src/utils/fuzzySearch.ts:26` `MAX_SUGGESTIONS=5`；`:188-230` `rankCandidates`（1000/900/800/700/600/500/100 分档 + CJK 双向子序列）；`:265-342` `highlightParts` |
| 候选面板 | `src/components/SearchSuggest.tsx:59-246`：portal、最多 5 可见行（`RENDER_FACTOR=6` 可滚动）、↑↓/Enter/Esc、空查询默认不展开（`showWhenEmpty=false`） |
| 跳转 + 高亮 | `src/components/Settings.tsx:1081-1132` `goToSetting()`：折叠区自动展开、`scrollIntoView({block:'start'})`、`flashElement(el)`、30×20ms=600ms retry、失败 toast `settings.searchTargetMissing` |
| 闪动唯一真源 | `src/utils/flash.ts:20` `FLASH_MS=5000`、`:76-95` `flashElement()`（单目标、去抖、强制重排重播） |
| 历史先例 | `src/utils/diarySearchHistory.ts:7-8` `HISTORY_KEY='nianyu.diary.search.history'`、`HISTORY_MAX=20`、`:57-78` `loadHistory/pushHistory/removeHistory/clearHistory`；UI 在 `src/components/DiaryView.tsx:789-830` |
| 搜索输入 JSX | `src/components/Settings.tsx:1791-1820`：`<input>` + `<SearchSuggest>`，`onFocus={()=>setShowSuggest(true)}`，无历史态 |

### 3.2 发现的「缺失 / 幽灵」候选项

| 类型 | 条目 | 证据与后果 | 修法 |
|---|---|---|---|
| **幽灵 1** | `sec-font`（`sub:'font'`，`Settings.tsx:273`） | 锚点 `id="sec-font"` 只在主设置页 `:2133`；`sub==='font'` 时渲染 `<FontSettings>`（`:1893-1894`），主页面卸载。`goToSetting`（`:1081-1132`）先 `setSub` 再**同步** `jump()`，此时命中的是**即将卸载的旧 DOM**，闪动丢失；若 retry 路径生效则 600ms 后 toast「未找到该设置项」 | 在 `FontSettings.tsx` 根节点加 `id="sec-font" className="section-title"`（或把静态项 id 改为 `sec-font-page` 并在 FontSettings 内建同 id 锚点）；`goToSetting` 对 `sub` 分支改为**等 subpage 挂载后再 jump**（`setSub(sub)` 后 `requestAnimationFrame(()=>requestAnimationFrame(jump))`），不要同步 jump 旧 DOM |
| **幽灵 2** | `sec-self`（`sub:'self'`，`Settings.tsx:274`） | 同样问题：锚点 `id="sec-self"` 在主页 `:1917`，`sub==='self'` 时渲染 `#self-role-manage`（`:1885-1889`）；搜索点选后闪动落在旧 DOM | 在 `sub==='self'` 的 wrapper 上加 `id="sec-self"`（与 `self-role-manage` 并存）；同样改 `goToSetting` 延迟 jump |
| **缺失 1** | 字体导入功能（需求 2 新增） | 无任何索引项 / 锚点 | 新增 `FontSettings` 内 `id="sec-font-import" className="section-title"`；静态项 `{id:'sec-font-import', key:'settings.fontImportTitle', sub:'font', kw:['字体导入','拖入字体','导入字体','font import','ttf','otf','woff','woff2','ttc','custom font']}`；`sec-font` 关键词补 `['导入','拖入','自定义字体','font import']` |
| **缺失 2** | 搜索历史 UI | 全仓仅日记有历史（`diarySearchHistory.ts`），设置搜索无历史 | 新增 `src/utils/settingsSearchHistory.ts` + 三态面板（见 3.3） |
| 非缺陷（注意勿误改） | `sec-tts/sec-asr/sec-imgcfg/sec-vidcfg` | 静态索引有但 Settings.tsx 字面量无 `id=` —— 实际由 `MediaApiConfigEditor.tsx:235 <div id={sectionId}>` + `Settings.tsx:4559/4574/4793/4826` 的 `sectionId` prop 提供，**不是幽灵** | 不动 |
| 非缺陷（注意勿误改） | `sec-aura-accent-wrap` | 包装 div，不在静态表，但 `sec-aura-accent` 在；动态规则不会重复收录 | 不动 |

### 3.3 搜索历史精确规格

**新增 `src/utils/settingsSearchHistory.ts`**（仿 `diarySearchHistory.ts`，可注入 storage 便于 QA）：

```ts
export const HISTORY_KEY = 'nianyu.settings.search.history';
export const HISTORY_MAX = 20;   // 全部历史上限
export const RECENT_MAX = 5;     // 点击搜索框展示最近 5 条
export interface StorageLike { getItem(k:string): string|null; setItem(k:string,v:string):void; }
export function loadHistory(storage?: StorageLike): string[];        // 最新在前
export function pushHistory(term:string, storage?: StorageLike): string[]; // 去重顶置、截断 20
export function removeHistory(term:string, storage?: StorageLike): string[];
export function clearHistory(storage?: StorageLike): string[];
export function recent(storage?: StorageLike): string[];             // slice(0,5)
```

**三态面板**（`Settings.tsx` 搜索框区 `:1791-1820`）：

| 状态 | 触发 | 渲染 |
|---|---|---|
| 历史态 | 输入框获得焦点且 `searchQ.trim()===''` | 最近 5 条可点击词条 + 「详情」按钮 + （有历史时）「清空」按钮；点击词条 → `setSearchQ(term); pushHistory(term)` → 切候选态 |
| 候选态 | `searchQ.trim()!==''` | 现有 `<SearchSuggest>`（`showWhenEmpty=false`），模糊搜索 + 5 行 + 滚动；`onPick` 与 Enter 提交时 `pushHistory(searchQ)` 再 `goToSetting` |
| 详情态 | 点击「详情」 | 软件内自绘小面板（复用 `.modal-mask/.modal-card` 或就地展开区），列出全部 ≤20 条历史，每条带删除 `×`，底部「清空历史」；点击某条 → 回填 query 并切候选态 |

**与现有实现的兼容点**：
- `SearchSuggest.tsx` **不改**（已满足 5 行 / 模糊 / 排序 / 键盘导航）；历史面板是并列的兄弟节点，条件渲染 `searchQ.trim() ? <SearchSuggest/> : <HistoryPanel/>`。
- `onBlur` 现有 150ms 延迟关闭（`Settings.tsx:1805`）保留；历史面板按钮用 `onMouseDown={e=>e.preventDefault()}` 防止 blur 抢先关闭（与 `SearchSuggest.tsx:198-200` 同口径）。
- 历史存储用 localStorage（与日记一致），**不进 settings.json、不进备份**（纯本机 UI 状态）。
- `goToSetting` 的闪动与 retry 保持现有 `flashElement` 唯一真源，仅按 3.2 修 `sub` 分支时序。

**新增 i18n 键**：`settings.searchHistory`、`settings.searchHistoryDetail`、`settings.searchHistoryRecent`、`settings.searchHistoryClear`、`settings.searchHistoryRemove`、`settings.searchHistoryEmpty`、`settings.searchHistoryHint`。10 处同步。

### 3.4 文件清单（需求 3）

| 文件 | 性质 |
|---|---|
| `src/utils/settingsSearchHistory.ts` | 新增 |
| `src/components/Settings.tsx`（`:239-310` 索引、`:1081-1132` goToSetting、`:1791-1820` 搜索框 JSX） | 修改 |
| `src/components/FontSettings.tsx`（`sec-font-import` 锚点） | 修改 |
| `src/styles/index.css`（历史面板样式，复用 `.search-suggest*` 令牌 + 主题变量） | 修改 |
| `src/i18n/translations.ts` + 8 locales | 修改（10 处） |
| `scripts/verify-v3031-settings-search.mjs` | 新增（幽灵/缺失候选断言 + 历史三态 + 模糊排序） |
| `scripts/verify-i18n-coverage.mjs` | 仅检查 |

---

## 4. 事件流汇总（三项需求衔接）

```mermaid
sequenceDiagram
    actor U as 用户
    participant W as OnboardingWizard / Settings
    participant TC as ThemeContext
    participant SS as SettingsSearch
    participant BUS as backupBus/fontBus
    participant M as main.ts + fontRegistry

    Note over W,TC: 需求1：切换主题
    U->>W: 点击主题卡片
    W->>TC: setTheme(key) → saveSettings
    TC->>TC: data-theme 切换（变量瞬时切换）
    TC->>W: 元素层统一 var(--transition) 0.3s 渐变（单层）
    Note over W,M: 需求2：拖入字体
    U->>M: 拖入 .woff2（document 捕获门控）
    M->>M: 复制到 userData/fonts + manifest
    M-->>BUS: fontBus.showImported(asset)
    BUS->>W: toast「字体已成功添加，请去设置中更新字体设置…」
    U->>W: 手动选择新字体
    W->>M: saveSettings({fontFamily:'custom:<id>'})
    M-->>TC: settings:changed → --font-family 立即生效
    Note over W,SS: 需求3：搜索与历史
    U->>SS: 聚焦搜索框（query 为空）
    SS-->>U: 最近 5 条历史 + 详情
    U->>SS: 输入关键词
    SS-->>U: 模糊候选（5 行 + 滚动）
    U->>SS: 点选 / Enter
    SS->>SS: pushHistory(query) → goToSetting → 延迟 jump → flashElement
```

---

## 5. 验证点与风险

| 项 | 验证点 |
|---|---|
| 需求 1 | §1.3 的 8 元素 RGB 曲线量化；快速连点收敛；`anim-off` 瞬时；14 主题对比度不回退（沿用 `scripts/verify-contrast-dark-v3026.mjs`） |
| 需求 2 | 5 种格式导入成功；TTC 仅第一字面说明可见；导入后当前字体**不变**（断言 `--font-family` 未变）；手动选择后立即生效；主窗/小窗/角色窗同步；无新依赖；`typecheck/build` 绿 |
| 需求 3 | 62+ 静态条目逐条 `document.getElementById` 可达（sub 条目切页后可达）；`sec-font`/`sec-self` 闪动落在**新页面**锚点；历史 5 条/详情 20 条/去重顶置/清空；模糊搜索命中率与排序不变；`SearchSuggest.tsx` diff 0 |

**风险**：
1. 需求 1 统一节奏会影响全局颜色过渡观感 —— 必须整批统一，不可只改向导，否则软件内切换仍不同步；保留 `@property` 注册不可删。
2. 需求 2 的 `nyfont://` 协议必须在 `app.ready` 前 `registerSchemesAsPrivileged`，否则字体加载失败；字体文件属机器本地资产，**不进备份**，跨机缺失需回退。
3. 需求 3 的 `goToSetting` 延迟 jump 若与 600ms retry 叠聚会双跳 —— 延迟分支必须使用同一 retry 逻辑，不要另起 setTimeout。
4. 三项需求均涉及 i18n 10 处、硬编码清单、文档与 MiniChat 同步检查（G5），须在 T05 一并核对。
