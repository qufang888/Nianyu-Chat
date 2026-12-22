# 念语 v3.0.31 修复后独立 QA 验收报告

> QA 工程师：严过关 ｜ 署名：**前方** ｜ 语言：简体中文
> 唯一开发目录：`H:/NY/Nianyu-v3.0.30-github`
> 发版基线：`v3.0.31` = commit `f42cacb5771f9a69cc308b85f432070b0b849f6c`，tree `b2a31da9976f1159b902b78963f634cfaa976bc6`
> 证据目录：`H:/NY/_qa-v3031-evidence-20261222/`（含 `t15-results/`、`t15-mutation/`、`t15-*.log`）
> 任务：#15（修复后 QA）；**只改测试脚本，未改源码、未改版本号、未上传、未关机**

---

## 0. 结论先行

| 项目 | 结果 |
|---|---|
| 全量 `verify-*.mjs` | **106 个：101 通过 / 5 失败**；5 项均为已确认的干净 HEAD 既有环境/基线失败，无本轮新增失败 |
| 两个新闸门 | 光标 `29/29`、主题文字 `19/19`，均退出码 0 |
| 变异自证 | **2/2 变红**，2/2 逐字节还原，SHA256 前后一致 |
| 独立脚本 `qa-v3031-independent.mjs`（陈旧闸门修复后） | **204 通过 / 0 失败** |
| 基线闸门 `verify-v3031-baseline.mjs`（口径更新后） | **9/9 PASS**；`STRICT_T01=1` 仍能正确拒绝脏工作区（强度未削弱） |
| typecheck / build | 均 **0 退出码** |
| i18n 10 处 / 设置索引 / 冻结区 / 小窗 / 14 主题对比度 / 单光标链路 | 全绿 |
| 路由判定 | **NoOne** |
| 是否允许发版 | **允许**（本轮无源码 Bug；剩余失败均为已记录基线/环境项） |

---

## 1. 两个新闸门是否真测被测代码（非断言复刻）

### 1.1 `scripts/verify-v3031-cursor-single.mjs`（29/29，退出码 0）

独立审阅源码后确认：
- 用 **esbuild 真转译** `src/cursor/cursorEngine.ts`、`src/cursor/nativeCursorGuard.ts`、`src/cursor/types.ts` 为 ESM 后直接执行（不是照抄函数体），配合最小 DOM/classList 桩驱动状态机。
- 行为断言覆盖：焦点淡入期 `hasRenderableGlyph`、守卫不摘 `HIDDEN_CLASS`/`NATIVE_HIDDEN_CLASS`、淡入后可见；covered 切换后 100 帧快速移动（5000px/s）双光标窗口数 = 0；球窗 owned false→true 电平恢复与幂等；设置开关 off→on 乱序回包；拖宠 start→end 三态收尾。
- 另有源码红线：`getCursorScreenPoint` / `window-drag-start|end` 零命中；`covered` 真源文件 `electron/cursorCoverState.ts`、`electron/floatingBall.ts` 无 diff。
- **不是复刻断言**：断言基于执行后的 DOM 状态快照与真实类集合，而非仅扫描源码字符串（源码红线只是额外一层）。

### 1.2 `scripts/verify-v3031-theme-text-sync.mjs`（19/19，退出码 0）

- 启动**真实 headless Edge + CDP**（`--headless=new --disable-gpu`），加载**真实 `index.css` / `variables.css`** 与 esbuild 转译的**真实 `animControl.ts`**（iife 注入）。
- 在 10 类文字上逐帧 `getComputedStyle().color` 采样 RGB 并投影求 t50/t90：全开档 10 类 t90 = 200ms，极差 **0ms**（日志值；团队通报的 195ms 属采样帧差异，不影响结论），无长尾；快速连点 5 次后全部 450ms 内收敛；all-off 与自定义档关 theme 组后 t90 ≤1ms。
- **限制（如实标注）**：CDP 采样用的是按真实组件标记方式构造的合成 DOM（`#w-desc`、`#w-name`、`#s-sub` 等），React 组件里 13/94 处 `data-theme-text` 标记由源码正则断言覆盖，未逐节点在真实向导/设置页采样。对其他窗口的真实 GUI 采样仍受 GPU `exit_code=5` 限制。

---

## 2. 变异自证（2 组，全部变红并逐字节还原）

执行器：`H:/NY/_qa-v3031-evidence-20261222/t15-mutation.mjs`。

| 组 | 变异 | 闸门 | 基线→变异 | 关键红项 | 还原后 SHA256 |
|---|---|---|---|---|---|
| ① 光标淡入 | `src/cursor/cursorEngine.ts` 删除 `fadeState === 'in' ||` 分支 | `verify-v3031-cursor-single` | 0 → **1** | `FAIL 淡入被判为有字形`；`FAIL 淡入期守卫不摘 HIDDEN_CLASS`；`FAIL 淡入期守卫不摘 NATIVE_HIDDEN_CLASS`；25/29 | `393b405c9e3adf429d1139b4bd2f2e0512369fdea8cc60cfe171530455aef174`（与变异前一致） |
| ② 主题规则 | `src/styles/index.css` 将 `[data-theme-text]` 的 `var(--transition)` 改为 `1.2s ease` | `verify-v3031-theme-text-sync` | 0 → **1** | `FAIL 10 类文字 t90 极差 ≤50ms（极差=499ms）`；`FAIL t90 ≤450ms`；13/19 | `168a74141fc63a50af8984dacdc402747769543ca0098a38cffdc0aadf0bacf6`（与变异前一致） |

`ALL_TURNED_RED=true`、`ALL_RESTORED=true`。两组变异均触发**行为级**断言（不只是源码红线），证明闸门确实在测被测代码。

---

## 3. 陈旧基线闸门修复（仅改测试脚本）

### 3.1 `scripts/qa-v3031-independent.mjs`

| 原断言（锁死 v3.0.30） | 修复后口径 | 强度 |
|---|---|---|
| `HEAD 仍为 tag v3.0.30 commit` / `HEAD tree 仍为基线 tree` | 改为「HEAD 精确指向发版 tag `v3.0.31`」+ commit 匹配 + tree 匹配 + tag 指向同一 commit（4 项，比原来更严） | 未削弱 |
| `MiniChat 仅主题兜底 1 行变化` | 改为「相对发版 tag 零改动」+「主题兜底仍为 galaxy」（2 项） | 未削弱 |
| `新增 29 键（added.length === 29）` | 改为「v3.0.31 发版 29 键在 10 处持续齐全」+「本轮相对发版 tag 零新增 i18n 键」 | 未削弱 |
| §J 按 `git diff` 打印文档 SYNCED/PENDING（发版后恒 PENDING，误导） | 改为按内容标记（版本串、`SuggestMore`、硬编码清单键名）逐项断言 | 由信息输出升级为断言 |

修复后：**204 通过 / 0 失败**。

### 3.2 `scripts/verify-v3031-baseline.mjs`

- `EXPECTED` 由 `v3.0.30 / 9611029b… / 8bdda48c…` 改为 `v3.0.31 / f42cacb… / b2a31da9…`。
- 新增 `checkIncrementalDelta()`：相对发版 tag 的已跟踪改动与未跟踪文件必须落在已评审白名单内，空集合同样通过。
- 保留并核验：exact tag、HEAD commit、HEAD tree、tag commit、工作区状态（暂存/删除/白名单外未跟踪一律拒绝）、回退补丁红线、关键文件、构建脚本。
- `STRICT_T01=1` 严格模式仍正确拒绝任何已跟踪改动（实测 `BASELINE_VERIFY=FAIL`），证明未削弱。
- 修复后：**9/9 PASS**。

### 3.3 额外发现的测试代码 Bug（同属陈旧闸门，已自修）

`scripts/verify-modal-animations.mjs` 的 `groupBlock()` 用非贪婪正则截取 `selectors: [...]`。新增语义属性选择器 `'[data-theme-text]'` 内部含 `]`，导致数组被提前截断，误报 6 项「`.modal-mask` 等未登记在 theme 组」（这 6 项在干净 HEAD 为 PASS）。已改为**引号感知扫描**（只认引号外的 `]`），修复后 6 项恢复 PASS，仅剩 GPU 探针环境失败。此项为测试代码问题，**未改源码**。

---

## 4. 全量闸门与配套检查

- 全量 `verify-*.mjs`：**106 个，101 通过 / 5 失败**。失败 5 项与前次发版验收完全一致：
  - `verify-actionbar-direct-show`、`verify-modal-animations`：Electron GPU `exit_code=5` → `ERR_FAILED (-2) loading file://...`
  - `verify-anim-speed`：2 项 = 既有 CSS 150ms 未缩放 + GPU 探针（**通配断言已转 PASS**，172/2）
  - `verify-diary-search`：`FAIL J1 memo 对照源码已生成`
  - `verify-stories-panel`：56/10，与干净 HEAD 同分布
  - 无新增失败；两个新闸门均在全量运行中通过。
- `npm run typecheck` / `npm run build`：退出码 0（仅 Vite 既有 >500kB chunk 警告）。
- i18n 10 处、设置索引/类别、冻结区三闸门、动画三档、14 主题 WCAG AA、光标门控链路、小窗动态行为：独立脚本 §I 与全量闸门均全绿。
- 用户数据：只读复核 `nianyu-master.key` / `path-config.json` SHA256 与 T01 after 一致；本轮未写入用户数据目录。

---

## 5. 源码改动独立复核

- `cursorEngine.ts`：`ensureVisible` 幂等重断言 `HIDDEN_CLASS`（边缘带/门控态除外）；`hasRenderableGlyph` 把 `fadeState==='in'` 视为有字形。逻辑与"淡入期守卫不得摘压制"的缺陷成因一致。
- `nativeCursorGuard.ts`：新增 `applyBallCursorLevel(doc, {enabled, owned, dragging})` 纯函数，三态收敛为 `enabled && owned ? 压制原生 : 门控本窗`，无副作用且幂等。
- `floating-ball.ts`：球窗 owned true 不再 no-op（`if (inside) return` 已删），`setInteractive` / `setupCursorEnabled` / 拖拽起止 / 强制收尾统一走该纯函数；`setupCursorEnabled(getOwned)` 接收球/面板各自所有权，`onPanelCursorWindow` 同步镜像。
- `index.css` / `animControl.ts`：新增 `[data-theme-text] { transition: color var(--transition); }`，body 过渡不动；theme 组登记 `[data-theme-text]`、`.ob-modal`、`.modal-body`，**无通配选择器**。
- 未发现新的源码 Bug；不修改源码。

---

## 6. 限制与证据边界

1. **Electron GPU `exit_code=5`**：无法做真机快速拖动/多屏 DPI/真实 GUI 光标采样；主题文字一项用 headless Edge + CDP（`--disable-gpu`）完成真实 `computedStyle` 采样，属可用替代，其余仍按限制标注。
2. 主题 CDP 采样使用合成 DOM 复刻真实标记方式，React 组件内的 13/94 处标记靠源码断言覆盖，未逐节点真机采样。
3. 全量 5 项失败均为已确认的基线/环境项，不伪称已修复；按 Known Issues 记录。
4. 本轮备份样本无关；此前"构造样本非真实用户备份"的限制继续适用。

---

## 7. 路由与发版判定

- **路由 Decision：NoOne**。两个新 bug 修复均通过独立闸门、变异自证与全量回归；陈旧闸门修复属测试代码问题，已自修并复跑全绿。
- **是否允许发版：允许**。无源码 Bug 阻塞；剩余 5 项失败为已记录的基线/环境 Known Issues，不构成回归。
- 本轮边界遵守：未改源码、未改版本号、未上传、未关机/重启；所有变异已逐字节还原。

---

**前方**
