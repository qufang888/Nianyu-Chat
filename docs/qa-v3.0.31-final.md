# 念语 v3.0.31 全量独立 QA 验收报告

> QA 工程师：严过关 ｜ 署名：**前方** ｜ 语言：简体中文
> 唯一开发目录：`H:/NY/Nianyu-v3.0.30-github`
> 证据目录：`H:/NY/_qa-v3031-evidence-20261222/`（源码目录之外）
> 干净 HEAD worktree：`H:/NY/_qa-v3031-clean-head`（`git worktree add --detach`，已 `npm run build`）
> 验收轮次：Round 1（全量闸门 + 独立脚本 + 自修测试断言）→ Round 2（回归 + 定向复核），**已达 2 轮硬上限**

---

## 0. 结论先行

| 项目 | 结论 |
|---|---|
| 全量 `verify-*.mjs` | **104 个：99 通过 / 5 失败**；5 项全部在干净 HEAD 复现，其中 2 项**新增红色断言**（非纯基线失败） |
| 独立脚本 `scripts/qa-v3031-independent.mjs` | 修复前 **188 通过 / 1 失败**；工程师修复后 QA 复跑 **189 通过 / 0 失败**（`qa-independent-after-fix.log`，退出码 0） |
| 变异自证 | **3/3 变红**，3/3 逐字节还原，SHA256 前后一致 |
| i18n 10 处 | **全绿**：新增 29 键 × zh/en + 8 locale，无缺失/空值/占位符偏差 |
| typecheck / build | **均 0 退出码**（仅 Vite 既有 chunk >500kB 警告） |
| 用户数据 | 现状与 T01 after 快照一致：密钥与 path-config 哈希未变，store/settings 大小未变；11:44:50 外部变化维持 T01 已记录状态，非本团队写入 |
| 路由判定 | **NoOne**（原 1 项源码 Bug 已由工程师修复，QA 独立复跑确认全绿，见 §5.1） |
| 是否允许发版 | **允许进入发版流程**（前提是 §6 文档同步完成）；源码闸门已全绿，剩余失败均为干净 HEAD 既有的环境/基线失败 |

---

## 1. 基线与用户数据复核

| 核验项 | 期望 | 实测 | 结论 |
|---|---|---|---|
| HEAD commit | `9611029b461cf2cafdc2f32fefdce7c07edb2353` | 同 | PASS |
| HEAD tree | `8bdda48c2d59ee1ebb4c2d5e0bcbc6b6e6ddf6e5` | 同 | PASS |
| 原项目备份 | `H:/NY/_backup-Nianyu-Chat-v3.0.30-20261222-112604/` 存在且未动 | 存在 | PASS |
| `nianyu-master.key` SHA256 | `61de9dcc…3467` | `61de9dcc92dfe7571bf156ef3a2f1d8ee8655f4b57eac991b246d0e38dca3467` | PASS（只读，未记录内容） |
| `path-config.json` SHA256 | `4898b5c2…d8a` | `4898b5c2c7446e060d71dc877f3788a581153d84e632ecdfa73ac2bd22491d8a` | PASS |
| `Documents/念语数据/store.json` | T01 after 313,237 B | 313,237 B（mtime 11:44） | PASS |
| `Documents/念语数据/settings.json` | T01 after 23,037 B | 23,037 B（mtime 11:46） | PASS |

**结论**：T01 记录的 11:44:50 大规模变化之后，用户数据现状**未再发生本团队可见变化**；本轮 QA 全程未写入用户数据目录（临时样本全部落在 `os.tmpdir()` 下独立目录）。仍不能把该变化归因于本团队，也不能声称"前后哈希完全一致"——维持 T01 `16-userdata-anomaly.md` 的边界表述。

---

## 2. 全量闸门结果（104 个 verify-*.mjs）

执行器：`H:/NY/_qa-v3031-evidence-20261222/run-all-verifies.mjs`，逐脚本记录退出码/耗时/stdout/stderr（见 `results/`）。

- **PASS 99 / FAIL 5**
- 失败 5 项：`verify-actionbar-direct-show`、`verify-anim-speed`、`verify-diary-search`、`verify-modal-animations`、`verify-stories-panel`

### 2.1 干净 HEAD 复现（独立证据，不采信工程师报告）

在 `H:/NY/_qa-v3031-clean-head` 从 commit `9611029b…` 建 detached worktree，先 `npm run build` 生成 `dist/`（避免"缺 dist"这一伪失败），再逐项运行同一批 5 个脚本：

| 脚本 | 工作区 | 干净 HEAD（已 build） | 失败原因对比 | 判定 |
|---|---|---|---|---|
| `verify-actionbar-direct-show` | 1 | 1 | 同为 Electron `GPU exit_code=5` → `ERR_FAILED (-2) loading file://...` | **非回归（环境）** |
| `verify-anim-speed` | 1（171/3） | 1（184/2） | 共同失败：CSS 150ms 历史遗留 + GPU 探针；**工作区多 1 项红**：`禁用通配选择器 .xxx * << '.theme-card *'` | **含新增回归** |
| `verify-diary-search` | 1 | 1 | 同为 `FAIL J1 memo 对照源码已生成` | **非回归（基线既有）** |
| `verify-modal-animations` | 1 | 1 | 共同失败：GPU 探针；**工作区多 1 项红**：`任何分组选择器都未使用通配 .xxx * << theme` | **含新增回归** |
| `verify-stories-panel` | 1（56/10） | 1（56/10） | 完全同分布（变异自证 15/15 通过） | **非回归（基线既有）** |

**关键结论**：虽然"5 项在干净 HEAD 也失败"属实，但 `verify-anim-speed` 与 `verify-modal-animations` 在工作区各多出一条**干净 HEAD 不存在的红色断言**，不能据此宣称"5 项全为非回归"。新增失败根因见 §5。

---

## 3. 变异自证（3 组，全部变红并逐字节还原）

执行器：`H:/NY/_qa-v3031-evidence-20261222/mutation-selfproof.mjs`（`try/finally` 保证还原）。

| 组 | 变异对象 | 闸门 | 基线 | 变异后 | 还原后 SHA256 | 结论 |
|---|---|---|---|---|---|---|
| 主题过渡 | `src/theme/variables.css` `--transition: calc(0.3s …)` → `0.9s` | `verify-v3031-theme-transition` | 0 | **1**（`FAIL --transition 仍为 0.3s × --anim-speed`） | `cf3467898503eb170c14738dea30f7b4a6107d9a605909f150e98f1f77f384c7` | 与变异前一致 |
| 字体导入约束 | `src/components/FontSettings.tsx` `importPath` 内注入 `saveSettings({fontFamily})` | `verify-v3031-font-import` | 0 | **1**（`FAIL 导入函数内不调用 saveSettings`） | `fbfb7788416313b799e431192a9eeaebad3d53cc36d69c710c36036bf0b9a4cc` | 与变异前一致 |
| 拖动阈值 | `src/utils/maxDragRestore.ts` `MAX_DRAG_THRESHOLD_PX = 3` → `8` | `verify-v3031-drag-restore` | 0 | **1**（阈值/纵向/斜向 4 项红） | `09038d1c26a123f6461449df628ebc738a7c84ff16c0d0a3f1378650d1e5f547` | 与变异前一致 |

`ALL_TURNED_RED=true`、`ALL_RESTORED=true`。还原后重跑独立脚本仍为 188/1，确认无变异残留。

---

## 4. 独立测试脚本 `scripts/qa-v3031-independent.mjs`

自行组织样本、桩与期望值，不复用工程师脚本断言口径。结果 **188 通过 / 1 失败**。关键覆盖：

### 4.1 主题
- `@property` 7 个注册全部保留；`:root` 无颜色变量二次插值；`--transition` 仍为 `calc(0.3s * var(--anim-speed,1)) ease`；三个 blur 令牌 0.4s 过渡保留；transform/opacity 的 0.15s 交互反馈保留（**动画未被简化/删除**）。
- 8 类文字/控件（modal-body / modal-head / modal-close / ob-modal-foot / section-title / theme-card / field / input）全部落在同一条 `var(--transition)` 规则，t90 完全一致。
- **限制**：GPU `exit_code=5`，未做真机 `computedStyle` 采样；t90=187ms 为 CSS `ease` 的 cubic-bezier 数学模型值，仅用于证明"8 类同曲线、无 ≈0.7s 长尾"。

### 4.2 字体
- 5 种格式 magic（ttf/otf/woff/woff2/ttc，含 ttf `true` 兼容）真导入并登记；错误 magic、空壳文件、>20MB、30 个上限均正确拒绝。
- `importFont` 不改 `settings.json` 字节；`importPath` 内无 `saveSettings/patch(fontFamily)`；手动选择分支调用 `saveSettings({fontFamily:key})` 并即时写 `--font-family`。
- toast 中文逐字核对：`字体已成功添加，请去设置中更新字体设置以完成字体修改。`（含全角逗号与句号）；`nyfont://` 注册 + `font:import/list/remove` 三通道齐备（选文件复用通用 `pickTextFile`）。

### 4.3 搜索
- 历史 5 最近 / 20 全部、去重顶置、空词不变、删除/清空全部通过。
- 候选行数独立模型：N=1/3/5/6/20 → 默认渲染 1/3/5/5/5 行、**零空白行**；N>5 显示「展开全部候选项（还有 N-5 个）」，展开后渲染全部 N 行；`maxHeight` 默认按实际行数、展开 70vh 可滚动。
- `rankCandidates` 与 `fuzzySearch.ts` 未改；闪动跳转链路保留。
- 候选索引 63 个 id 全部有真实锚点（`id=` 或 `sectionId=`），含 `sec-font`/`sec-font-import`/`sec-self` 与 **sec-tts / sec-asr / sec-imgcfg / sec-vidcfg 四项未被误删**。
- **全仓调用方盘点 8 个**：`ChatList.tsx`、`Settings.tsx`（走 SearchSuggest）；`ChatModelPicker.tsx`、`ComboBox.tsx`、`DiaryView.tsx`、`GuideView.tsx`、`MessageSearch.tsx`、`StatsView.tsx`（自带面板），全部统一为 ≤5 实际行 + `SuggestMore` 展开入口；`MemoryPanel.tsx` 不渲染候选面板，不属规则范围。

### 4.4 备份
- 构造样本经 `convertLegacyZipToV2` 真解析：原 ZIP 哈希/mtime 不变；产物 `NYENC002` 112B 头；解封后逐条比对 `data/store.json`、`data/settings.json`、媒体字节完全一致；`_backup_meta.json` 升级 `format:2 + sources[仅 data] + convertedFrom:legacy-zip`。
- 口令 6×4 Crockford 未写入容器；进度逐条目回调；缺 `userdata/` 分区的 v2 产物可完整还原（`buildRestoreUnits` 仅对存在源建 unit）。
- 负向：缺 store.json、损坏 ZIP、路径穿越（拒绝且零产物）、拒绝覆盖、加密包缺密钥 `E_KEY_MISSING` 全部通过；ZIP 炸弹上限常量核验存在。
- 默认 `galaxy` 且已有 `theme='wechat'` 不被覆盖；MiniChat/悬浮球/通知窗兜底同步；向导入口走 `backupBus.requestRestore`。
- **限制**：样本为按仓库历史格式定义构造的样本，**非真实用户备份**；512MB/2GB 炸弹上限以常量核验替代实压测试。

### 4.5 拖动
- 阈值严格 `>3px`（2.99 不触发、3.01 触发、斜向欧氏距离）、抓取比例钳制、首帧保持抓取点、多屏负坐标工作区钳制、1:1 跟手偏移、300ms 双击抑制边界全部通过。
- `beginMaxDragRestore` 全文件仅一次 `await`；一次性守卫、rAF 合帧链保留；无 `setInterval`/`getCursorScreenPoint`/`window-drag-start|end`。
- 单光标 6 文件（`cursorCoverState.ts`、`floatingBall.ts`、`preload.ts`、`src/ipc.ts`、`App.tsx`、`MiniChat.tsx`）改动行中零光标/lerp 关键字；MiniChat 仅主题兜底 1 行变化。
- **限制**：GPU `exit_code=5`，未做真机 GUI 快速拖动、多屏 DPI、真实光标采样。

### 4.6 更新器安全红线
- 静态：无 skip/disable checksum、无硬编码 64hex、`renameSync` 仅在 `sha256File` 与哈希比对之后、`runInstaller` 保留 size 复检。
- 独立 net/fetch 桩（仅缩放超时/退避常量）：正常路径校验后落盘且无 `.part`、哈希不匹配 `E_HASH_MISMATCH` 不安装、校验文件缺失 `E_CHECKSUM_MISSING` 明确提示、HTTP 404 分类、5xx 有界重试恢复、用户取消无残留，全部通过。
- **限制**：未做真实 GUI 下载与 302 真链采样（GPU 环境限制）。

### 4.7 i18n 与全局同步项
- 新增 29 键在 zh/en + 8 locale 全齐，无缺失、无空值、占位符一致。
- 设置索引/类别快捷跳转、冻结区白名单三闸门（`verify-flash-single-v3026`、`verify-dye-contrast`、`verify-no-native-dialog`）、动画三档、14 主题 WCAG AA、光标门控 3 脚本、小窗动态行为脚本均全绿。

---

## 5. 发现的问题与智能路由

### 5.1 源码 Bug（已修复并复验，路由：NoOne）

**P1 — `ANIM_GROUPS` 曾引入通配选择器，违反既有"流式恒开"硬约束（已闭环）**

- 位置：`src/utils/animControl.ts:265`，新增 `'.theme-card *'`（v3.0.31 主题渐变同步时加入）。
- 失败证据：
  - `scripts/verify-anim-speed.mjs:412`：`FAIL 禁用通配选择器 '.xxx *'（会误杀流式豁免） <<< .theme-card *`
  - `scripts/verify-modal-animations.mjs:158`：`FAIL 任何分组选择器都未使用通配 '.xxx *'（保护流式恒开承诺） <<< theme`
  - 独立脚本 §I：`FAIL ANIM_GROUPS 无通配选择器 <<< '.theme-card *'`
- 期望行为：动画三档开关对新增向导区域生效，但**不得使用通配选择器**；应登记精确选择器（例如按实际 DOM 列出 `.theme-card-name`、`.theme-card-desc`、`.theme-card-check` 等具体类，或仅保留 `.theme-card` 并在 CSS 层用 `var(--transition)` 覆盖子元素——CSS 层已覆盖，见 `index.css:1744-1754`）。
- 实际行为：`.theme-card *` 使该容器内所有后代在 `theme` 组关闭时被统一施加 `--anim-speed:0`，包括未来可能出现的流式/呼吸豁免动画，破坏既有不变量。
- 判定依据：断言表达的是仓库既有硬约束（两条闸门在干净 HEAD 均为 PASS），实现违反之 → 原判为源码 Bug，未修改测试。
- 影响：修复前两项闸门出现干净 HEAD 不存在的新增红，用户"不能简化动画"的要求存在被通配误伤风险；修复后风险消除。
- **修复闭环**：工程师已删除 `'.theme-card *'`，保留 `.theme-card` 与 `.ob-modal .modal-head/.modal-close/.ob-modal-foot` 精确选择器；`src/utils/animControl.ts` SHA256 由 `a1584411…bdfa23` → `b177387b17472320672746e9575f10377d8f191f492779247d6427f75c101786`。QA 复核 `grep 'theme-card \*'` 零命中，独立脚本复跑 **189 通过 / 0 失败**（`qa-independent-after-fix.log`，退出码 0）；工程师自证两条通配断言均转 PASS，typecheck/build 均 0。GPU 探针项仍因环境红，属基线既有。

### 5.2 测试代码 Bug（已由 QA 自行修复，Round 1 内完成）

独立脚本首轮 17 项失败中，16 项为我的断言口径错误，已逐项按实际实现修正并复跑全绿：t90 期望区间、font IPC 名单（无 `font:pick`）、N≤5 展开入口期望、`rankCandidates` 三参数签名、锚点形式 `sectionId=`、自造 id、`max={MAX_SUGGESTIONS}` 口径、口令 6×4 带分隔符、还原口令误用他次转换产物、db 合并含后续字段、斜向欧氏距离样例、runInstaller 校验位置、SearchSuggest 本体分类等。**未改动任何源码。**

### 5.3 环境限制导致的既存失败（非源码、非回归）

Electron GPU `exit_code=5` 导致 3 项探针型脚本在干净 HEAD 与工作区均失败；`verify-diary-search` 的 `J1 memo 对照源码已生成` 与 `verify-stories-panel` 的 10 项失败在干净 HEAD 同分布。均标注为基线既有/环境限制，不进入路由。

---

## 6. 待同步文档清单（发版任务，不计 QA 失败）

| 文档 | 现状 | 待同步内容 |
|---|---|---|
| `使用说明.md` | 未改 | 字体导入/拖入与"去设置中更新字体设置"两步流程；旧 ZIP→v2 转换与迁移报告；最大化拖动还原；默认主题雾紫银河；设置搜索历史与展开入口；更新器错误分类 |
| `版本更新记录.md` | 未改 | v3.0.31 条目（含上述全部用户可见变化与署名「前方」） |
| `README.md` | 未改 | 版本/功能概览、字体与备份转换说明 |
| `src/components/GuideView.tsx` | **部分已改**（搜索候选统一 ≤5 + 展开入口） | 仍缺 v3.0.31 新增功能（字体导入、备份转换、拖动还原、默认主题、搜索历史）的使用指引 |
| `硬编码清单.md` | **部分已改**（仅第 438 行更新器常量） | 需补齐下表全部新增硬编码值的位置与用途 |

### 新增硬编码值位置与用途（供 `硬编码清单.md` 回填）

| 位置 | 值 | 用途 | 清单现状 |
|---|---|---|---|
| `electron/updater.ts:31-34` | `CONNECT_TIMEOUT_MS=15s`、`DOWNLOAD_TOTAL_TIMEOUT_MS=15min`、`RETRY_BACKOFF_MS=[1000,2000]`、`NETWORK_RETRY_MAX`、`SHA256_RETRY_MAX=2` | 连接/TLS/302 等待、总时长、有界退避与哈希重试 | 已记（第 438 行） |
| `src/utils/maxDragRestore.ts:11-13` | `MAX_DRAG_THRESHOLD_PX=3`、`DBLCLICK_SUPPRESS_MS=300`、`MIN_VISIBLE_WIDTH=100` | 拖动触发阈值、双击抑制窗、窗口最小可见宽度 | **待补** |
| `electron/legacyZipConverter.ts:41-44` | `MAX_ENTRIES=200000`、`MAX_ENTRY_BYTES=512MB`、`MAX_TOTAL_UNCOMPRESSED=2GB`、`MAX_PATH_LENGTH=4096` | ZIP 炸弹/超长路径防护 | **待补** |
| `electron/fontRegistry.ts:20-26` | `MAX_FONT_BYTES=20MB`、`MAX_FONT_COUNT=30`、`FONT_ID_LEN=8`、`FONT_FAMILY_PREFIX='NianyuFont_'`、5 种 magic | 字体大小/数量上限、随机 id、CSS FontFace 命名、格式白名单 | **待补** |
| `src/components/FontImportToastHost.tsx:16,19` | `duration: 5000` | 字体导入成功/失败 toast 停留时长 | **待补** |
| `src/utils/settingsSearchHistory.ts:7-11` | `HISTORY_KEY='nianyu.settings.search.history'`、`HISTORY_MAX=20`、`RECENT_MAX=5` | 设置搜索历史 key、全量/最近条数上限 | **待补** |
| `src/components/SuggestMore.tsx:20`、`src/components/SearchSuggest.tsx:234` | `visible=5`、`maxHeight='70vh'` | 默认候选行数、展开后滚动高度上限 | **待补** |
| `src/theme/variables.css:70` | `--transition: calc(0.3s * var(--anim-speed,1)) ease` | 主题色单层过渡时长（由 0.4s+0.3s 双层改为 0.3s 单层） | **待补（变更项）** |

---

## 7. 限制与证据边界（如实标注）

1. **Electron GPU `exit_code=5`**：无法完成真机 GUI 快速拖动/多屏 DPI/真实字体渲染/浏览器 `computedStyle` 采样。替代：纯函数行为级断言 + 源码令牌核验 + 可编排 net/fs 桩，见 §4。
2. **备份样本为构造样本**，依据仓库历史格式定义（`314aff7`/`b2ad906`/`5947894`）构造，**非真实用户备份**；只能验证解析与映射逻辑，不能替代真实历史备份兼容性保证。
3. **用户数据 11:44:50 变化**由 T01 记录为外部变化；本轮仅复核现状，未写入、未归因。
4. **更新器三方对照**沿用 T02 实测证据（当前网络链路可用，归因程序缺陷）；本轮未重做真实网络抓取，仅重跑安全红线与构造场景。
5. **冻结区白名单**：`scripts/lib/allow3031.mjs` 仅允许已评审增量；本轮未扩大白名单。

---

## 8. 释放判定

- **路由 Decision**：**NoOne**。原 1 项源码 Bug（§5.1）已由工程师修复，QA 单次定向复跑确认 189/0，路由收敛。
- **发版**：**允许进入发版流程**。前置条件：完成 §6 文档同步（含 `硬编码清单.md` 全部新增值位置与用途）；随后按 `main` 冻结、tag 发版铁律上传 v3.0.31 并回读远端 tag/tree。剩余闸门失败全部为干净 HEAD 既有的环境/基线失败（`GPU exit_code=5`、`verify-diary-search` 的 J1、`verify-stories-panel`），非本轮回归，按 Known Issues 记录。
- 本轮 QA 已达 2 轮硬上限；修复后的复跑属于**一次性定向回归确认**，未进入第 3 轮调试循环。
- 本轮未执行任何系统关机/重启；未删除用户数据；未修改任何源码（除新增独立验收脚本 `scripts/qa-v3031-independent.mjs`，变异均已逐字节还原）。

---

**前方**
