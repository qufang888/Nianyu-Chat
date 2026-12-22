# v3.0.32 四项 Bug 只读实证定位 + 精确最小修复规格

> 架构师：高见远 ｜ 署名：**前方** ｜ 语言：简体中文
> 基线：HEAD `d8edabd30a3531440a6f70659b80273720fe17fd`（tag `v3.0.32`，tree `ab826f21…`）
> 目录：`H:/NY/Nianyu-v3.0.30-github` ｜ **本轮只读，未改源码、未改版本号、未上传**

---

## 0. 实证方法（四项共用）

- 从当前 HEAD 的**真实构建产物** `dist/index.html` 启动 headless Edge/CDP，注入完整 `window.api` 桩（从 `src/ipc.ts` 的 `NianyuAPI` 接口自动生成 347 个方法），让**真实 React 组件真正挂载**：
  - 向导：`firstRunDone=false`，DOM 中出现 `.ob-modal`；
  - 设置页：`firstRunDone=true` → 真实点击 `.nav-item[title=设置]` → DOM 中出现 `.settings-header-search`。
- **真实点击主题卡**（`.theme-options .theme-card`）触发切换，rAF 每帧采 `getComputedStyle().color`，投影 RGB 主轴算 t50/t90；同时记录 `transitionProperty`、`transitionDuration`、`--anim-speed`、`--anim-speed-theme`、`data-theme-text` 标记。
- A 项的采样对象严格使用用户点名的文案，不用合成 DOM。
- D 项直接查看用户给的截图，并逐个核对 CSS token 消费点。

---

## A0. 全量同类问题审计（用户要求：不能只修点名的四个字）

### A0.1 扫描方法与总量
- 扫描全部 `src/styles/*.css`、`src/theme/*.css`：解析每个规则块，命中 `color: var(--color…)` / `background: var(--color…)`  declaration 共 **545** 条，其中 **511 条所在规则没有 `transition`**（index.css 511、character-panel.css 27、character.css 7）。
- 全仓 TSX/TS 中 inline `color: 'var(--color…)'` 共 **222 处 / 26 个文件**。
- 另有 **38 条** CSS 规则带 `color` 过渡（index.css 37、character-panel.css 1），它们与根节点过渡叠加时仍可能产生双缓动或速度差。
- 结论：用户点名的「主动消息」「微信经典」只是**同一个结构性缺陷的两个样本**——「显式声明主题色但自身没有 color 过渡」的文字瞬变，而继承 body 或带 `[data-theme-text]` 的文字 0.3s 渐变。同类元素遍布全软件。

### A0.2 完整命中清单（文件 + 行号）
**CSS 规则（含主题色声明但无 transition）**
```
src/styles/character-panel.css (27): 11,17,27,41,53,77,81,101,129,138,152,167,180,188,198,203,209,212,234,246,256,260,276,324,337,352,359
src/styles/character.css (7): 65,112,141,171,179,188,192
src/styles/index.css (511):
32,34,40,42,49,57,62,75,79,83,95,100,181,182,183,186,188,192,220,228,261,295,296,311,319,342,353,359,381,384,402,411,416,425,434,453,484,511,608,614,620,631,635,671,679,691,695,712,722,747,774,785,797,812,817,868,889,896,916,944,962,1010,1029,1032,1034,1044,1059,1066,1086,1094,1138,1140,1149,1155,1164,1181,1186,1201,1201,1220,1227,1263,1270,1290,1346,1355,1365,1371,1383,1403,1441,1452,1459,1467,1470,1475,1480,1495,1499,1514,1520,1524,1532,1538,1543,1550,1556,1583,1598,1614,1626,1633,1659,1669,1692,1695,1699,1702,1708,1712,1715,1727,1730,1739,1742,1752,1756,1760,1768,1799,1806,1819,1824,1851,1855,1865,1872,1884,1962,1976,1996,2008,2045,2051,2063,2075,2086,2099,2116,2133,2147,2174,2184,2187,2197,2211,2294,2311,2318,2322,2329,2368,2409,2422,2457,2465,2532,2551,2560,2562,2568,2578,2586,2592,2596,2600,2627,2634,2650,2671,2688,2698,2822,2823,2829,2837,2864,2865,2882,2901,2910,2917,2927,2944,2946,2948,2960,2972,2979,2983,2987,2995,3004,3016,3018,3021,3033,3046,3058,3073,3079,3096,3108,3111,3129,3137,3147,3161,3166,3169,3173,3180,3187,3208,3262,3314,3324,3336,3352,3354,3360,3367,3372,3389,3409,3420,3422,3446,3462,3464,3473,3481,3484,3489,3506,3522,3525,3528,3539,3547,3549,3556,3564,3584,3618,3620,3627,3646,3650,3655,3661,3680,3682,3713,3727,3735,3739,3780,3783,3790,3838,3841,3843,3847,3857,3870,3904,3923,3935,3944,3980,4004,4017,4041,4064,4084,4093,4098,4099,4103,4104,4106,4107,4108,4145,4161,4164,4175,4179,4185,4194,4229,4292,4297,4303,4309,4317,4321,4327,4341,4348,4362,4370,4379,4382,4396,4402,4410,4628,4637,4638,4658,4678,4696,4701,4737,4743,4752,4757,4759,4770,4773,4783,4787,4793,4795,4800,4805,4806,4809,4878,4881,4888,4893,4908,4944,4975,4980,4992,4996,5001,5005,5039,5047,5052,5070,5073,5107,5128,5132,5146,5160,5172,5177,5188,5197,5200,5203,5211,5217,5235,5239,5268,5282,5290,5312,5326,5337,5346,5355,5371,5380,5382,5388,5393,5395,5419,5423,5436,5438,5451,5463,5467,5473,5476,5481,5492,5495,5504,5511,5515,5524,5528,5536,5538,5542,5544,5546,5553,5569,5573,5581,5606,5621,5630,5637,5648,5657,5673,5694,5696,5699,5728,5753,5758,5794,5800,5808,5822,5855,5858,5862,5875,5892,5907,5909,5921,5930,5943,5947,5959,6009,6014,6017,6030,6048,6055,6060,6080,6086,6098,6120,6133,6135,6137,6155,6163,6181,6184,6219,6240,6249,6259,6260,6265,6270,6273,6274,6280,6284,6292,6297,6303,6310,6317,6328,6330,6342,6345,6360,6381,6388,6408,6421,6432,6444,6462,6468,6471,6485,6501,6515,6518,6533,6539,6553,6564,6572,6573,6577,6594,6598,6609,6618,6621,6623,6638,6652,6661,6673,6680
```
**带 color 过渡、需从元素层移除的 38 条**
```
src/styles/character-panel.css: 65
src/styles/index.css: 13,25,110,551,655,1109,1301,1324,1571,1644,2341,2440,2473,2513,2763,3716,3822,3887,3909,3955,4720,5026,5163,5184,5221,5249,5405,5426,5589,5681,5740,5777,5838,5897,5935,5952,6002
```
**inline `color: var(--color…)` (222 处 / 26 文件)**
```
ChatList.tsx 1: 439
ChatWindow.tsx 11: 5592,6323,6343,6674,6873,7111,7135,7263,7299,8130,8162
CursorSettings.tsx 12: 234,371,376,396,426,429,446,461,474,485,500,513
CustomTitleBar.tsx 4: 265,350,376,389
FontSettings.tsx 4: 126,145,158,170
GoutouPluginPanel.tsx 6: 105,108,201,210,231,322
GroupEditor.tsx 3: 133,154,160
GuideView.tsx 2: 902,903
ImageCropper.tsx 2: 133,185
Library.tsx 4: 204,249,291,296
MediaApiConfigEditor.tsx 10: 241,250,261,320,334,367,376,500,525,545
MemoryPanel.tsx 2: 236,242
MiniChat.tsx 6: 2732,2742,2886,3120,3202,3220
ModelCompare.tsx 10: 178,194,223,284,292,297,302,320,330,335
ModelEditor.tsx 18: 395,438,474,507,510,607,694,709,713,725,788,832,895,930,936,947,1089,1092
MomentsView.tsx 1: 410
OnboardingWizard.tsx 13: 161,189,205,218,234,248,257,275,286,306,313,323,345
RoleEditor.tsx 3: 266,421,476
RoleList.tsx 1: 55
SelfRoleEditor.tsx 2: 80,97
SelfRoleSettings.tsx 1: 113
Settings.tsx 90: 1845,2000,2090,2094,2097,2103,2127,2138,2173,2180,2265,2430,2433,2518,2521,2528,2544,2648,2748,2758,2768,3225,3250,3435,3446,3702,3750,3762,3765,3805,3932,3935,4053,4069,4164,4207,4246,4282,4296,4315,4384,4394,4399,4439,4526,4532,4562,4579,4582,4596,4605,4607,4715,4783,4798,4811,4831,5151,5159,5176,5252,5257,5275,5281,5303,5309,5310,5326,5345,5376,5402,5405,5419,5434,5452,5466,5470,5575,5622,5816,5849,5868,5982,5990,6003,6024,6031,6037,6043,6052
StatsView.tsx 1: 815
UpdatePopup.tsx 1: 104
VideoBubble.tsx 3: 156,188,207
globalErrorHandler.ts 11: 71,77,78,81,82,83,86,87,94,98,102
```

### A0.3 按界面区域归类（典型同类元素）
| 区域 | 同类元素（显式色、无 color 过渡） | 证据 |
|---|---|---|
| 设置页 | 左栏 `.settings-nav-item`（`index.css:4537-4546`，即「主动消息」）、主题卡名/副文（`Settings.tsx:2264-2265`）、状态文字（`:2090-2138`）、各开关/按钮说明（`:2430-2768` 等 90 处） | 实测「主动消息」t90=3ms、「微信经典」t90=226ms |
| 初始设置向导 | 13 处 inline 显式色（`OnboardingWizard.tsx:161,189,205,218,234,248,257,275,286,306,313,323,345`）+ 主题名继承色 | 实测 7 个点名元素 t90 均 210ms |
| 主界面聊天列表 | `.list-item .preview/.time/.affinity-tag/.model-tag/.proactive-tag`（`index.css:342,353,359,434,453`）、`ChatList.tsx:439` | 同上结构 |
| 消息/输入框 | `.bubble .sender/.narration/.psyche/.msg-time-above/.msg-meta/.system-msg`（`index.css:620,631,635,712,916,962`）、`ChatWindow.tsx` 11 处 inline | 同上 |
| 弹窗 | `.modal-*`/`.hint-tip`/`.chat-model-picker`/`.error-bubble`（`index.css:1186,695,5371,5426` 等）、`GuideView.tsx:902-903`、`ModelEditor.tsx` 18 处 | 同上 |
| 小窗 | `MiniChat.tsx:2732,2742,2886,3120,3202,3220`、`index.css:3408` `.mini-scroll-to-bottom` | 同上 |
| 悬浮球面板 | `character-panel.css` 27 处、`.character.css` 7 处 | 同上 |

### A0.4 统一修复规则（不逐元素打补丁）
**根层单点过渡 + 注册颜色变量（推荐）**：
1. `src/theme/variables.css:7-58`：把**纯色**主题文字/承载面 token 注册为 `@property syntax:'<color>' inherits:true`，至少包括：
   `--color-text, --color-text-secondary, --color-text-muted, --color-primary, --color-primary-text, --color-primary-ink, --color-nav-icon, --color-nav-active, --color-system-msg, --color-select-text, --color-bubble-ai-text, --color-bubble-user-text, --color-input-fg, --color-success, --color-warn, --color-info, --color-danger, --color-danger-text, --color-panel, --color-panel-alt, --color-chat-bg, --color-nav-bg, --color-input-bg, --color-hover, --color-border, --color-select-bg, --color-bubble-ai, --color-flash-bg, --color-flash-ring, --color-search-surface, --color-search-hl-bg, --color-search-active-bg`。
   **不要注册渐变 token**（`--color-bg`、`--app-bg`、aura 的 `--color-bubble-user` 等），它们继续走元素层 `background` 过渡。
2. `src/theme/variables.css:74-79` `:root transition`：一次性给上述注册变量 `0.3s × --anim-speed`（保留 blur 三项 0.4s）。这是**唯一**主题色动画层。
3. `src/styles/index.css:38`：从 body 的 transition 中**移除 `color`**（只保留 background），避免与根层叠加。
4. 删除 `[data-theme-text] { transition: color … }`（`index.css:41-43`）及 A.3 新增的显式门禁；组件上的 `data-theme-text` 属性可保留但不再有规则消费（无需改 107 处 JSX）。
5. 从 A0.2 列出的 **38 条元素级 `color` 过渡**中移除 `color` 项（保留 opacity/transform/background/border），杜绝「变量 0.3s + 元素 0.3s」双缓动。
6. 三档开关：在 `index.css` 增加
   ```
   html.anim-off, html[data-anim-off~="theme"] { transition: none !important; }
   ```
   （`:root` 不能用 `html[...] html` 前缀，须显式写）；`animControl.ts` **不要**加入根/html selector。
7. 禁用通配选择器；不改组件内联颜色；hover/状态色切换仍由元素层原有 background/border/opacity 过渡负责，主题切换本身由根层统一插值。

### A0.5 全量验证清单（CDP 必须采样）
按区域各取代表元素，且必须包括：
- 设置页：`.settings-nav-item`（主动消息）、主题卡名/副文、`.field label`、`.btn-ghost`、`.btn-primary`、`.idle-toggle` 说明、`.settings-search-input`、toast 文字。
- 向导：顶部标题/副标题、2 处说明、4 个主题名、底部按钮文字。
- 主界面：`.list-item .preview`、`.list-item .time`、`.msg-meta`、`.bubble .sender`、`.narration`、`.system-msg`、`.composer textarea`、`.scroll-to-bottom`。
- 弹窗：`.modal-head`、`.modal-body` 说明、`.chat-model-picker` 条目、`.hint-tip`、`.error-bubble`。
- 小窗：`.mini-*` 标题/输入提示；悬浮球：`.dc-coll-title`、`.dc-coll-desc`、`.dc-menu-item`、`.stage-note`。
断言：每类 t90 极差 ≤50ms、t90≤450ms、t90/t50≤2.5、无中途重定目标；快速连点收敛；all-off 与自定义关 theme 组后 t90≤1 帧；自定义分组速度 2x 时仍一致。

---

## A. 主题文字慢半拍（用户点名元素）

### A.1 实测数据（真实构建 DOM，wechat → galaxy，真实点击主题卡）

**设置页**
| 元素 | 计算出的 transition | --anim-speed / --anim-speed-theme | data-theme-text | t50 | t90 |
|---|---|---|---|---|---|
| 左栏「主动消息」(`button.settings-nav-item`) | `background 0.3s`（**没有 color**） | 1 / 1 | 否 | 3ms | **3ms（瞬变）** |
| 主题卡「微信经典」 | `color 0.3s` | 1 / 1 | 是 | 121ms | **226ms** |

**初始设置向导**
| 元素 | transition | t50 | t90 |
|---|---|---|---|
| 顶部「欢迎使用念语 · 初始设置」 | 自身 `all 0s`，继承 `.modal-head` 的 color 0.3s | 109ms | 210ms |
| 副标题「花一分钟完成基础设置，即可开始聊天」 | `color 0.3s`（`data-theme-text`） | 109ms | 210ms |
| 说明「挑选一个你喜欢的界面主题…」 | `color 0.3s`（`data-theme-text`） | 109ms | 210ms |
| 主题名「微信经典 / 活力多彩 / 雾紫银河 / 熔橙炭灰」 | `background,color,border-color 0.3s`（`.ob-modal .modal-body .theme-card *`） | 109ms | 210ms |

### A.2 确切根因（不是 per-group speed，也不是多层 transition）
1. **同一页面内「一部分正常、一部分慢」= 有没有 `color` 过渡的差别**。
   - `src/styles/index.css:4546` `.settings-nav-item { transition: background var(--transition); }` —— 只过渡背景，`color` 随未注册变量 `--color-text` **瞬时跳变**（3ms），用户称为「正常」。
   - `src/styles/index.css:41-43` `[data-theme-text] { transition: color var(--transition); }` —— 主题卡「微信经典」被标记，color 走 0.3s 渐变（226ms），用户称为「很慢」。
   - 向导里所有点名元素实测 t90 都是 210ms（一致）。用户感觉说明文字「正常」是因为它的色值变化幅度只有 `107→168`（Δ61），而主题名是 `26→234`（Δ208）；同样 210ms 的曲线在视觉上「看起来不一样快」。这不是时长差，是**感知幅度差**。
2. 实测 `--anim-speed=1`、`--anim-speed-theme=1`，所有元素一致；`buildSpeedCss` 在 `all-on` 档不生效（无 `data-anim-pergroup`），所以**本轮默认档下不是分组速度注入导致**。
3. 但 v3.0.32 新增的三个 theme 组 selector (`[data-theme-text]`、`.ob-modal`、`.modal-body`) 在**自定义档 + theme 组独立速度**下确实会注入不同 `--anim-speed`（上一轮已指出，仍未覆盖测试），这是必须消除的潜在二次根因。
4. `[data-theme-text] { transition: color ... }` 是简写，会覆盖同元素低特异性的其它过渡（如 opacity/background），对设置页 94 处标记元素构成风险。

### A.3 最小修复（保留动画、不用通配、保留三档）
1. `src/styles/index.css:4546`：把 `.settings-nav-item` 的过渡改为
   `transition: background var(--transition), color var(--transition);` —— 让「主动消息」与「微信经典」同为 0.3s，消除同页节奏差。
2. `src/utils/animControl.ts:265-272`：**删除** v3.0.32 新增的 `'[data-theme-text]'`、`'.ob-modal'`、`'.modal-body'` 三项 theme 组 selectors，杜绝 `buildSpeedCss` 注入分组速度差。
3. `src/styles/index.css:41-43` 后新增显式门禁（不依赖 buildSpeedCss）：
   ```css
   html[data-anim-off~="theme"] [data-theme-text],
   html[data-anim-off~="theme"] .ob-modal,
   html[data-anim-off~="theme"] .modal-body {
     transition: none !important;
   }
   ```
   `.anim-off` 已覆盖 all-off；三档开关保持可控。
4. **保留** `[data-theme-text]` 规则与组件标记（它们修复了 v3.0.31 设置页副文字 2ms 瞬变的真实缺陷），不要撤销。
5. 对设置页已标记的 `button`/`input` 逐条审查：若该元素原本有 `opacity`/`background` 过渡，移除其 `data-theme-text` 标记或把 `[data-theme-text]` 规则拆成 `transition-property/duration` 的非覆盖写法，避免简写覆盖。

### A.4 验证
用 §0 的真实 DOM 采样脚本，断言：设置页「主动消息」与「微信经典」t90 极差 ≤50ms；向导 7 个点名元素 t90 极差 ≤50ms、t90≤450ms、t90/t50≤2.5；快速连点收敛；all-off 与自定义关 theme 组 t90≤1 帧；**新增** `animMode='custom'` + `animGroupSpeedPresets.theme=2` 场景仍一致。

---

## B. 回到底部按钮模糊/卡位

### B.1 证据
- `src/components/ChatWindow.tsx:667` `const [showScrollBtn,setShowScrollBtn]=useState(false)`
- `:1996-2005` `onScroll` 中 `setShowScrollBtn(!isNearBottom(el))` —— 滚动过程中每一帧都可能改状态。
- `:3898-3903` `scrollToBottom()`：`stickRef.current?.resumeFollowing(); scrollRef.current?.scrollTo({top:scrollHeight, behavior:'smooth'})` —— 平滑滚动会连续触发 `scroll` 事件。
- `:6498-6509` 按钮始终挂载，仅靠 `className` 切换 `.visible`。
- `src/styles/index.css:1284-1312`：
  - 隐藏态 `opacity:0; pointer-events:none; transform: translateX(-50%) translateY(10px)`；
  - `.visible` `opacity:.95; pointer-events:auto; transform: translateX(-50%) translateY(0)`；
  - `transition: opacity .2s, transform .2s`；
  - 父 `.composer` 是 `position:relative`（`ChatWindow.tsx:6376` 内联），按钮 `position:absolute; bottom:100%`。

### B.2 根因
1. **「模糊」= 0.2s 的 opacity 渐变**：按钮显示时从 opacity 0 渐到 **0.95**（不是 1），这 200ms 内视觉上半透明发虚；`.composer` 又带 `backdrop-filter: blur(var(--blur))`（`index.css:1318`），强化发虚观感。
2. **点击时卡位**：点击 → `smooth` 滚动 → 第一个 `onScroll` 立即 `setShowScrollBtn(false)` → `.visible` 被移除 → `pointer-events` **瞬间**变 none（不参与过渡），但 `opacity`/`transform` 仍按 0.2s 从 `(.95, translateY(0))` 回到 `(0, translateY(10px))`。按钮在 200ms 内停在输入框上沿下方 10px（聊天区与输入框之间）逐渐透明，用户看到「卡在中间然后突然消失」。
3. 点击回调本身没清状态，导致状态与视觉不同步。

### B.3 最小修复
- `src/components/ChatWindow.tsx:3898` `scrollToBottom()` 开头加 `setShowScrollBtn(false)`，点击后立刻隐藏，不等 scroll 事件。
- `src/styles/index.css:1305` `.scroll-to-bottom.visible` 的 `opacity` 从 `.95` 改为 `1`（去掉发虚）；`:1308` 增加 `.scroll-to-bottom:not(.visible) { visibility: hidden; transition: none; }` 或给隐藏态加 `transition: none`，使隐藏瞬时、不残留半透明中间态。
- 保留显示态的 0.2s 入场过渡（不简化动画）；只让**隐藏**瞬时。
- 若需保留平滑滚动，`onScroll` 中仍可 `setShowScrollBtn(!nearBottom)`，但点击路径已先行隐藏，不会重复。

### B.4 验证
真机 CDP 或 Playwright：滚动到非底部 → 断言按钮 `.visible` 且 opacity 最终为 1；在入场 200ms 内点击 → 断言点击后 1 帧内 `pointer-events:none` 且 `visibility:hidden`/opacity 0，无中间停留；快速反复滚动/点击无残影。

---

## C. 初始设置页关闭条件过严

### C.1 证据
- `src/components/OnboardingWizard.tsx:103-107` `finish()`：`if (models.length === 0) { showToast(t('onboarding.needModel')); setStep(2); return; }`
- `:165` 关闭按钮：**无条件** `onClick={() => showToast(t('onboarding.needModel'), {error:true})}`，即只要向导打开就永远不能关。
- 当前文件没有 ESC / 遮罩关闭逻辑。
- `src/App.tsx:326` 显示条件：`(!settings.firstRunDone || !settings.models?.length)`。

### C.2 根因
关闭按钮沿用 `finish()` 的「模型数组非空」判定，且写死为「永不关闭」；没有「已有可用模型配置」的口径，也没有 ESC 分支。

### C.3 最小修复（复用现有判定，不新造口径）
1. 从 `src/components/ModelEditor.tsx:360-362` 抽出既有保存校验为共享纯函数（新文件 `src/utils/modelConfig.ts`，或追加到 `src/utils/modelFeatures.ts`）：
   ```ts
   export function isModelConfigComplete(m: ModelConfig): boolean {
     const builtin = m.provider === 'openai' || m.provider === 'deepseek' || m.provider === 'anthropic';
     return !!m.name.trim() && !!m.model.trim() && (builtin || !!m.baseUrl.trim());
   }
   export function hasUsableModel(models: ModelConfig[] | undefined): boolean {
     return (models || []).some((m) => m.enabled && isModelConfigComplete(m));
   }
   ```
   这正是 ModelEditor 现有 `needName/needBaseUrl/needModelId` 的口径，复用而非新造。
2. `OnboardingWizard.tsx:103-107` `finish()` 与 `:165` 关闭按钮统一改用 `hasUsableModel(models)`；不可用才 toast + 跳到第 2 步。
3. 新增 ESC 关闭：在向导根 `useEffect` 监听 `keydown`，`Escape` 时调用与关闭按钮相同的判定函数；可用则 `onDone()`，不可用则 toast。
4. 遮罩点击**不关闭**（与现有 `.modal-mask` 语义一致，避免误触丢配置）；如需支持，必须走同一判定。
5. `src/App.tsx:326` 的显示条件同步改为 `!settings.firstRunDone || !hasUsableModel(settings.models)`，避免「有不可用模型却被强制留在向导」。
6. `ModelEditor.tsx:360-362` 改为调用抽出的 `isModelConfigComplete`，保证单一真源。

### C.4 验证
构造三组 settings：无模型 / 有模型但缺 model id / 有完整启用模型。分别断言：关闭按钮与 ESC 在前两组 toast 且向导不关，第三组直接 `onDone()`；`finish()` 行为一致；`App.tsx` 显示条件一致。

---

## D. 琉璃幻境（aura）背景透明度 + 文案

### D.1 证据（截图 + 源码）
- 截图 `C:\Users\Administrator\Pictures\Screenshots\屏幕截图 2026-12-22 143201.png`：聊天列表文字浅到几乎不可读，列表底为浅白/高透。
- `src/theme/variables.css:700` 起 aura 块：
  - `:725` `--color-panel: rgba(255,255,255,0.14)`
  - `:726` `--color-panel-alt: rgba(255,255,255,0.10)`
  - `:727` `--color-chat-bg: rgba(255,255,255,0.07)`
  - `:730` `--color-nav-bg: rgba(8,18,34,0.50)`
  - `:743` `--color-bubble-ai: rgba(255,255,255,0.16)`
  - `:745` `--color-input-bg: rgba(255,255,255,0.16)`
  - `:735` `--color-text-secondary: rgba(226,242,248,0.72)`
- 消费者：`src/styles/index.css:280` `.list-pane`、`:183-186` `[data-glass='on'] .sidebar/.list-pane/.chat-header/.composer`、`:187` `.main-pane`、`:1315` `.composer`、`:5361-5376` 浮层。
- 已有兜底只覆盖浮层：`:5426-5445` `[data-theme='aura'] .modal/.modal-card/... { background: rgba(9,21,40,.88) !important }`、`:1206` `.scene-image-bar`；**主界面各面没有兜底**。
- 根因：aura 的浅色半透明面板 token 叠在浅色桌面/高亮背景上，浅色正文（`--color-text:#eef7fb`）对比度跌破 AA。

### D.2 最小修复（统一到不透明深色承载面，保留玻璃观感）
在 `src/theme/variables.css` 的 `[data-theme='aura']` 块内改令牌（不改消费者，一处覆盖全软件）：
```
--color-panel:       color-mix(in srgb, var(--aura-accent) 8%, #0d2338);   /* 不透明 */
--color-panel-alt:   color-mix(in srgb, var(--aura-accent) 5%, #0a1b2e);
--color-chat-bg:     color-mix(in srgb, var(--aura-accent) 5%, #0a1c2c);
--color-nav-bg:      color-mix(in srgb, var(--aura-accent) 8%, #081626);
--color-bubble-ai:   color-mix(in srgb, var(--aura-accent) 8%, #10263b);
--color-input-bg:    color-mix(in srgb, var(--aura-accent) 8%, #0d2338);
--color-border:      color-mix(in srgb, var(--aura-accent) 22%, #2f5a70);
--color-text-secondary: #b9d0db;   /* 不透明，AA 达标 */
--color-system-msg:  #a9c8d6;
--color-text-muted:  #b9d0db;
--titlebar-bg:       color-mix(in srgb, var(--aura-accent) 8%, #0a1828);
```
- `--color-hover`/`--titlebar-btn-hover` 保持透明（仅悬停叠加，不是承载面）。
- `[data-glass='on']` 的 `color-mix(...78%, transparent)` 现在混的是不透明深色，仍保留玻璃感且可读。
- 覆盖角落：主界面列表/聊天区/输入区/侧栏（`.list-pane/.main-pane/.composer/.sidebar`）、设置页（`.panel/.settings-layout`）、小窗（`.mini-shell/.mini-composer`）、弹窗（已有 `:5441` 兜底，保留）、悬浮球面板（`.fb-*`，由 `--color-panel` 派生，自动跟随）。
- 不建议逐选择器加 `!important`；改 token 是单点最小修复。

### D.3 文案标注「有 bug 待修复」
- `src/i18n/translations.ts:1286` zh：`'theme.aura': '琉璃幻境（有 bug 待修复）'`
- `:3544` en：`'theme.aura': 'Liquid Aura (bug pending fix)'`
- 8 个 locale JSON 同步英文/本地化同义短标注（de/es/fr/pt/ru 用 `(bug pending fix)`；ja/ko/zh-Hant 用对应短标注）。
- `src/components/Settings.tsx:142` 主题列表通过 `t('theme.aura')` 取值，无需改组件。
- 同步 `GuideView.tsx` 与 `使用说明.md` 中的主题列表文案（发版任务统一做；本规格只列改动点）。

### D.4 验证
- `scripts/verify-contrast-dark-v3026.mjs`、`scripts/verify-chat-ui-contrast.mjs` 全绿。
- 新增 aura 专项：W3C 对比度计算，采样列表文字/副文/输入文字/弹窗文字/小窗文字/悬浮球面板文字，正文 ≥4.5:1；`data-glass='on'` 与关闭两态都要测。

---

## 五、文件冲突与实施顺序

| 文件 | 涉及项 |
|---|---|
| `src/styles/index.css` | A / B / D |
| `src/components/OnboardingWizard.tsx` | A（标记，保留）/ C（关闭条件、ESC） |
| `src/components/Settings.tsx` | A（标记审查）/ D（主题列表间接） |
| `src/utils/animControl.ts` | A |
| `src/theme/variables.css` | D |
| `src/components/ChatWindow.tsx` | B |
| `src/utils/modelConfig.ts`（新）、`src/components/ModelEditor.tsx`、`src/App.tsx` | C |
| `src/i18n/*` | D（+ C 的 toast 文案如需改） |

**建议顺序（避免同文件互相覆盖）：**
1. **D**：先改 `variables.css` 令牌 + i18n 文案（独立，影响面大，先定基线）。
2. **A**：同一工程师顺手处理 `index.css` 的 A/B/D 三处改动；先 A 的 `[data-theme-text]`/导航过渡与 animControl selectors 收敛，再做 B 的按钮规则。
3. **B**：`ChatWindow.tsx` + `index.css` 按钮段（紧接 A，避免 CSS 文件反复交接）。
4. **C**：`OnboardingWizard.tsx` / `ModelEditor.tsx` / `App.tsx` / 新工具函数（与 A 的组件标记不冲突，最后做）。
5. QA：按 A.4 / B.4 / C.4 / D.4 全部跑一遍，再跑既有 i18n/对比度/设置索引/主题闸门。

---

## 六、状态
本轮只读实证，未改源码、未改版本号、未上传。A 项真实数据纠正了上一轮「向导已一致所以用户感知是幅度差」的误判；四项修复均为单点最小改动，不删动画、不用通配、保留 animControl 三档。
