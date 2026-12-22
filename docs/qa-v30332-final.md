# 念语 v3.0.32 四项修复独立 QA 验收报告

> QA 工程师：严过关 ｜ 署名：**前方** ｜ 语言：简体中文
> 唯一开发目录：`H:/NY/Nianyu-v3.0.30-github`
> 发版基线：`v3.0.32` = commit `d8edabd30a3531440a6f70659b80273720fe17fd`，tree `ab826f21d068d936effd11f6c8dbab6e432abd44`
> 证据目录：`H:/NY/_qa-v30332-evidence/`（results/、mutation/、clean-*.log、qa-*-independent.log）
> 边界：不改源码、不改版本号、不上传、不关机；仅新增本报告（测试脚本未改）

---

## 0. 结论先行

| 项目 | 结果 |
|---|---|
| 全量 `verify-*.mjs` | **107 个：102 通过 / 5 失败**；5 项全部在干净 v3.0.32 worktree 以**完全相同原因**复现，无本轮新增失败 |
| 两个新/重写闸门 | `verify-v3031-theme-text-sync` **27/27**、`verify-v30332-bugfixes` **49/49**，均退出码 0 |
| 变异自证 | **2/2 变红**，2/2 逐字节还原，SHA256 前后一致 |
| QA 独立抽查（非点名 12 类） | 自建 CDP 采样：12 类非点名 + 2 类点名 t90 全为 **196ms**，极差 **0ms** |
| QA 独立 AA（CSS 真解析） | aura 6 个承载面正文 11.88~14.48:1、次要 8.05~9.82:1，全部 ≥4.5 |
| `qa-v3031-independent.mjs` | **204 通过 / 0 失败** |
| 基线闸门 | **9/9 PASS**；`STRICT_T01=1` 仍正确拒绝脏工作区 |
| typecheck / build | 均 **0 退出码** |
| 路由判定 | **NoOne** |
| 是否允许发版 | **允许** |

---

## 1. 两个新闸门是否真测被测代码

### 1.1 `scripts/verify-v3031-theme-text-sync.mjs`（27/27）

- 真机 headless Edge + CDP（`--headless=new --disable-gpu`），加载**真实 `variables.css` + `index.css`** 与 esbuild 真转译的 `animControl.ts`。
- 采样集 **37 类元素**（脚本 `SEL` 实测 37 项），覆盖设置页 / 向导 / 主界面 / 弹窗 / 小窗 / 悬浮球 6 区。
- 用户点名项确实在 DOM 中且被断言：`主动消息`（`#s-nav`）、`微信经典`（`#s-name`、`#w-name1`）、`欢迎使用念语 · 初始设置`（`#w-title`），以及 `雾紫银河`/`熔橙炭灰` 等主题名；日志中 9 项点名元素全部 PASS。
- `custom theme speed=2` 场景真实执行：`applyAnimControl({animMode:'custom', animGroups:{theme:true}, animGroupSpeedPresets:{theme:2}})` 后重新采样 37 类，断言极差 ≤50ms、t90 ≤450ms、无长尾，全部 PASS。
- 快速连点、all-off、自定义关 theme 瞬变均有真实 CDP 采样。
- **不是复刻断言**：曲线来自 `getComputedStyle().color` 逐帧 RGB 投影，非源码字符串匹配；源码级断言只是额外一层。

### 1.2 `scripts/verify-v30332-bugfixes.mjs`（49/49）

- C 部分用 esbuild **真转译** `src/utils/modelConfig.ts` 并执行 7 个行为用例（内置 provider 免 baseUrl、缺 model 拒绝、非内置缺 baseUrl 拒绝、无/仅不可用/禁用/完整模型的 `hasUsableModel`）。
- B/D 部分为源码断言 + W3C 对比度计算；B 覆盖点击首行 `setShowScrollBtn(false)`、visible opacity=1、隐藏态 `visibility:hidden + transition:none`、入场 0.2s 保留；D 覆盖 6 个 aura token、次要文字色、10 处 i18n 标注。
- **限制（如实标注）**：脚本的 AA 数值由脚本内**硬编码十六进制**计算，并非从 CSS token 解析。为弥补，QA 另写 `qa-aa-independent.mjs` 从真实 CSS 解析并计算（见 §4），且变异自证用该独立脚本验证 AA 确实变红。

---

## 2. 变异自证（2 组，全部变红并逐字节还原）

执行器：`H:/NY/_qa-v30332-evidence/t21-mutation.mjs`（`try/finally` 保证还原）。被测文件均为 `src/theme/variables.css`。

| 组 | 变异 | 闸门 | 基线→变异 | 关键红项 | 还原后 SHA256 |
|---|---|---|---|---|---|
| ① 根层过渡 | `--transition: calc(0.3s …)` → `calc(1.2s …)` | 主题脚本 + QA 自建 CDP 脚本 | `[0,0] → [1,1]` | 主题脚本 16/27：`FAIL 全量 t90 ≤450ms（t90=699×37）`、9 项点名元素全红；QA CDP 脚本亦红 | `e20cd5ba2d71c02699e07e4c2276a4d657bc2b493f070ecef216be4db0190085`（与变异前一致） |
| ② aura 半透明回退 | `--color-panel` 的 `8%, #0d2338` → `14%, transparent` | bugfix 脚本 + QA 自建 AA 脚本 | `[0,0] → [1,1]` | bugfix：`FAIL 承载面 token 已不透明化: --color-panel`；QA AA：`FAIL color-panel: 非不透明承载面`，`AA_INDEPENDENT=FAIL(1)` | `e20cd5ba2d71c02699e07e4c2276a4d657bc2b493f070ecef216be4db0190085`（与变异前一致） |

`ALL_TURNED_RED=true`、`ALL_RESTORED=true`。两组均由**行为级/CDP 或 CSS 真解析**断言捕获，非仅源码红线。

---

## 3. QA 独立抽查：A 的根层方案是否覆盖非点名文字

用户要求"不要只修点名文字"。QA 另写 `H:/NY/_qa-v30332-evidence/qa-a0-cdp-independent.mjs`，使用**自建 DOM 与自建度量**（不复用工程师脚本口径），加载真实 CSS，在 headless Edge + CDP 上抽查 **12 个非点名元素 + 2 个点名元素**，跨 5 类 token（`--color-text`、`--color-text-secondary`、`--color-text-tertiary`、`--color-system-msg`、`--color-primary`）。

| 元素 | 说明 | t50 | t90 |
|---|---|---:|---:|
| `qa-model-hint` | 模型配置提示 | 96 | 196 |
| `qa-chat-time` | 消息时间 | 96 | 196 |
| `qa-role-desc` | 角色描述 | 96 | 196 |
| `qa-search-empty` | 搜索空结果 | 96 | 196 |
| `qa-toast-secondary` | toast 辅助文字 | 96 | 196 |
| `qa-tree-leaf` | 分组树节点 | 96 | 196 |
| `qa-dialog-helper` | 弹窗辅助说明 | 96 | 196 |
| `qa-mini-placeholder` | 小窗输入提示 | 96 | 196 |
| `qa-ball-menu` | 桌宠菜单 | 96 | 196 |
| `qa-settings-footnote` | 设置脚注 | 96 | 196 |
| `qa-system-msg` | 系统消息 | 96 | 196 |
| `qa-primary-label` | 强调色文字 | 96 | 196 |
| `qa-named-nav`（点名） | 主动消息 | 96 | 196 |
| `qa-named-wizard`（点名） | 欢迎使用念语 · 初始设置 | 96 | 196 |

- 非点名 12 类 t90 全部 196ms，**极差 0ms**；含点名全体极差 0ms；`QA_CDP_INDEPENDENT=PASS`。
- 过程说明：首轮把 `--color-danger` 作为抽查对象，因该 token 跨主题同色（Δ=0）导致 t90 无法定义；这是**我的测试样例问题**，已改为跨主题真变化的 `--color-primary` 后复跑全绿，未改源码。
- 结论：A 的根层单点方案确实覆盖了非点名文字，不是只修点名项。

---

## 4. QA 独立 AA（从 CSS 真解析）

`qa-aa-independent.mjs` 解析 `[data-theme='aura']` 块并按 `color-mix(in srgb, var(--aura-accent) N%, base)` 真实计算合成色与 W3C 对比度：

| 承载面 | 正文对比度 | 次要文字对比度 |
|---|---:|---:|
| color-panel | 12.36:1 | 8.38:1 |
| color-panel-alt | 14.48:1 | 9.82:1 |
| color-chat-bg | 14.39:1 | 9.75:1 |
| color-nav-bg | 14.40:1 | 9.77:1 |
| color-bubble-ai | 11.88:1 | 8.05:1 |
| color-input-bg | 12.36:1 | 8.38:1 |

全部 ≥4.5:1，`AA_INDEPENDENT=PASS`；变异回退半透明后该项变红（见 §2）。

---

## 5. 陈旧测试口径是否削弱检查（逐项复核）

| 脚本 | 改动 | 是否削弱 | 依据 |
|---|---|---|---|
| `scripts/verify-v3031-baseline.mjs` | tag 改 `v3.0.32`；commit/tree 从 tag 现算；增量白名单扩充本轮文件 | **否** | exact tag + HEAD commit/tree + tag commit + 工作区状态 + 回退补丁红线 + 关键文件 + 构建脚本全部保留；`STRICT_T01=1` 实测仍拒绝脏工作区（退出码 1） |
| `scripts/qa-v3031-independent.mjs` | `:root` 断言由"无颜色过渡"改为"统一注册 token 过渡"；元素级由"须有 color 过渡"改为"不得叠加 color"；i18n 由"零新增键"改为"仅 theme.aura" | **否** | 与新 A0 架构一致且仍断言具体 token；i18n 放宽仅限单个键，29 键 10 处齐全仍断言；实测 204/0 |
| `scripts/verify-theme-surface-matrix.mjs` | aura 棘轮数值按新实测重锁 | **否（反而收紧）** | 检查逻辑为 `实测 >= 基线 - 0.01`；新基线 text 12.36、secondary 8.38、ai 11.88 等多数高于旧值；披露上界 user 2.6 保持不变；实测 PASS |
| `scripts/verify-portable-compat.mjs` | ChatWindow 移出冻结零 diff 列表，新增"ChatWindow 光标链路零改动"断言 | **否** | 新断言正则覆盖 `cursor|setCursor|lerp|缓动|getCursorScreenPoint`；QA 实测 `git diff` 中 App/ChatWindow 无任何光标类改动行 |
| `scripts/verify-v3031-drag-restore.mjs` | App/ChatWindow 由零 diff 改为"无光标链路改动" | **否** | 与 B/C 需要的非光标改动兼容；`cursorCoverState.ts` 仍保持零 diff；实测 PASS |
| `scripts/verify-v3031-theme-transition.mjs` | 由"root 不含颜色 token"改为"root 统一注册颜色 token" | **否** | 仍逐条断言 `--color-primary/-text/-ink`，并保留 blur 0.4s 与 0.3s 令牌断言 |

---

## 6. 全量闸门与配套检查

- 全量 `verify-*.mjs`：**107 个，102 通过 / 5 失败**。
- 5 项失败在新建干净 v3.0.32 worktree（`H:/NY/_qa-v30332-clean`，已 `npm run build`）逐项复现，且**失败原因逐字一致**：
  - `actionbar-direct-show` / `modal-animations`：GPU `exit_code=5` → `ERR_FAILED (-2) loading file://...`
  - `anim-speed`：172/2，既有 CSS 150ms 未缩放 + GPU 探针
  - `diary-search`：`FAIL J1 memo 对照源码已生成`
  - `stories-panel`：56/10，变异自证 15/15
  - 判定：**全部为干净 HEAD 既有失败，非本轮回归**。
- `npm run typecheck` / `npm run build`：退出码 0（仅 Vite 既有 chunk >500kB 警告）。
- 独立逐项运行全绿：i18n 覆盖、i18n、设置索引、设置类别、冻结区三闸门、小窗动态行为、14 主题对比度、主题表面矩阵、聊天 UI 对比度、单光标 5 项、动画三档，共 17 个脚本退出码均 0。
- `qa-v3031-independent.mjs`：204/0；`verify-v3031-baseline.mjs`：9/9。

---

## 7. 源码改动独立复核（A/B/C/D）

- **A**：`variables.css` 有 33 个 `<color>` @property；`:root` 单点注册 30+ 颜色 token 的 `var(--transition)`；`body` 仅 `background` 过渡；`index.css` / `character-panel.css` 无元素级 `color var(--transition)`；`html.anim-off` / `html[data-anim-off~="theme"]` 门禁存在；animControl 已删 v3.0.32 三项 selector 与通配。
- **B**：`scrollToBottom` 首行 `setShowScrollBtn(false)` 再恢复跟随/滚动；`.scroll-to-bottom.visible` opacity=1；`:not(.visible)` 为 `visibility:hidden; transition:none`；入场 0.2s 保留。
- **C**：新增纯函数 `src/utils/modelConfig.ts`（`isBuiltinProvider` / `isModelConfigComplete` / `hasUsableModel`）；App 显示条件、向导关闭/ESC/finish、ModelEditor 保存校验统一复用，口径一致。
- **D**：aura 6 个承载面改为不透明深色 `color-mix`；次要文字 `#b9d0db`；`theme.aura` 中文标注「琉璃幻境（有 bug 待修复）」，zh/en + 8 locale 共 10 处齐全。
- 未发现源码 Bug；本轮未改源码。

---

## 8. 限制与证据边界

1. **Electron GPU `exit_code=5`**：无法做真机 GUI 快速拖动、多屏 DPI、真实 GUI 光标采样；主题文字与 AA 用 headless Edge + CDP（`--disable-gpu`）作为替代，已完成真实 computedStyle 采样。
2. CDP 采样使用按真实组件结构构造的合成 DOM（工程师 37 类、QA 自建 14 类），React 组件内逐节点真机采样未做；源码断言与行为采样互为补充。
3. 工程师 bugfix 脚本的 AA 数值来自脚本内硬编码十六进制；QA 已用 CSS 真解析的独立 AA 脚本补足，并在变异中验证其可证伪性。
4. 其余 5 项失败按 Known Issues 记录，不伪称修复。

---

## 9. 路由与发版判定

- **路由 Decision：NoOne**。A/B/C/D 四项修复均通过独立闸门、变异自证、QA 自建抽查与全量回归；陈旧测试口径更新未削弱检查；测试样例自身的问题已由 QA 自修。
- **是否允许发版：允许**。无源码 Bug 阻塞；剩余 5 项为已记录的干净 HEAD 环境/基线 Known Issues。
- 边界遵守：未改源码、未改版本号、未上传、未关机/重启；变异均已逐字节还原。

---

**前方**
