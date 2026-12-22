# QA 独立验收报告 — v3.0.30 两项 UI 增强

- **QA**：严过关（Edward）
- **初验 commit**：`010b2fa608d32256f51a688b50ef428d72a1825b`（`feat(ui): v3.0.30 追加 - 主界面 tokens 三态循环与主动消息 hover 提示`）
- **返工 commit**：`be7eebda36bc92751357ac79c7443d0a8a078845`（`fix(ui): M 档始终按百万单位显示，保证 tokens 三态可见`）
- **版本**：`3.0.30`（package.json）
- **验收轮次**：初始 Round 1/2 全绿；返工后按 team-lead 要求做**一次聚焦复核**（非全量），全绿。过程中发现并自修 2 处**测试脚本**缺陷，非源码缺陷。
- **最终结论**：**PASS — 可交付**（无 blocking bug；三态可见问题已修复）

---

## 0. 方法与证据链（独立性声明）

不复用工程师自验断言作为通过依据，独立构建三条证据链：

1. **真执行纯函数**：用 `typescript.transpileModule`（CommonJS / ES2020）+ `new Function` 加载真实 `src/utils/tokenFormat.ts`，断言基于真实返回值（非源码正则）；i18n 亦以真模块加载（fake require 注入 8 个 locale JSON），得到 10 语言真字典。
2. **行为级 hover 验证**：从 `ChatWindow.tsx` 真实源码抽取 `idleToggleTitle` 三元表达式，用 `new Function('appSettings','idleReplyOn','nhppActive','t', …)` 真执行四态分支，非仅看代码存在。
3. **源码/结构级核对**：DOM 接入、键盘可达、CSS 主题变量、冻结区 diff、MiniChat 零改动、敏感信息扫描。
4. **可证伪性**：对 2 处源码做临时变异，确认闸门判红后逐字节还原（sha256 校验 + `git status` 干净）。

QA 脚本与日志位于 gitignored 的 `.probe-evidence/`：`qa-ui-tweaks-verify.cjs`、`qa-regression-runner.cjs`、`qa-mutation-test.cjs`、`qa-focused-recheck.cjs` 及对应 `*.log`。

**断言总量（初验 commit 010b2fa）**：QA 独立断言 **89/89**；回归脚本自报断言 **2482 通过 / 0 真实失败**（另 1 条为 `verify:mutation-3026` 故意注入的负向对照，该脚本 9/9 变异杀死且 exit 0）；变异自证 **2/2 杀死 + 还原干净**。

**返工复核（be7eebd）**：聚焦断言 **5/5**、`verify:token-format` **32/0**、BREAK 负向对照 **29/3（判红）**、改动范围 5/5 预期文件且冻结区零 diff。初验 89 条断言中涉及 m 档旧行为（退化为 K）的条目已由本次聚焦复核取代；其余结论（B/C/D）因相关文件在返工中零改动而继续有效。

---

## A. tokens 三态循环 — PASS

### A1 循环逻辑（真执行）
`nextTokenMode` 逐态断言：`exact→k`、`k→m`、`m→exact` 全部成立；三步、六步均回到原点；三态值集合恰为 `{exact,k,m}`。共 6/6 通过。

### A2 格式化与边界（真执行）
- `exact`：`38595→"38595"`、`12.9→"12"`（截断）、`-7→"-7"`、`1e15→"1000000000000000"`（不丢精度）。
- `k`：`38595→"38.6K"`、`1234→"1.2K"`、`38600000→"38600.0K"`、`999→"999"`（退化）、`1000→"1.0K"`（边界含等号）、输出恒为 1 位小数 + K。
- `m`（返工后始终按百万单位、2 位小数）：`38600000→"38.60M"`、`1000000→"1.00M"`、`38595→"0.04M"`、`999→"0.00M"`、`1e12→"1000000.00M"`。
- 边界：`exact` 下 `NaN`/`±Infinity` 归一为 0；`m` 档下这些值输出 `"0.00M"`；未知 mode 回退 exact。

共 20/20 通过（初验口径）；返工后的 m 档断言见新增 G 节。

### A3 「三态」真实性判断（重点结论 — 已返工修正）
**判断（最终结果）：状态机与视觉层面均为真三态 —— 三态可见。**

- **初验（010b2fa）发现**：`38595` 三态输出 `["38595", "38.6K", "38.6K"]`，m 档退化为 k，视觉只有两态。该问题被 team-lead 判定违背用户「三个循环切换」意图，安排返工。
- **返工（be7eebd）修复**：m 档改为**始终** `(value / 1_000_000).toFixed(2) + 'M'`，不再按量级退化。真执行实测 `38595` → `["38595", "38.6K", "0.04M"]`，三个字符串互不相同。
- 四个规定值的三档实测见 G 节，全部互不相同；用户点击三次每次都有明确变化。
- 原「视觉两态」结论已关闭，不再作为遗留问题。

### A4 formatTokenBar 与 i18n 占位符（真执行）
- 用真实 `chat.tokenBar` 字典执行（初验口径）：`exact` → `本对话 38595 · 累计 120456 tokens`；`k` → `本对话 38.6K · 累计 120.5K tokens`；`m` → `本对话 38.6M · 累计 120.5K tokens`。返工后 m 档 total 与 global 均按 M 单位：`本对话 38.60M · 累计 0.12M tokens`（由工程师闸门 F3 断言，占位符替换机制未变）。
- 传入 `t` 的键名保持 `chat.tokenBar`，**未新增 i18n 键**（10 语言 `chat.tokenBar` 零改动）。
- 10 语言 `tokenBar` 均非空且 `{total}` / `{global}` 各恰好出现 1 次，占位符一致。6/6 通过。

### A5 生产接入（源码级）
`ChatWindow.tsx` 确认：import 纯函数；`useState<TokenDisplayMode>('exact')`；`.token-bar` 具 `role="button"` / `tabIndex={0}` / `title={t('chat.tokenBarHoverTip')}`；`onClick` 真调用 `nextTokenMode`；`onKeyDown` 覆盖 `Enter` 与 `' '` 并 `preventDefault()`；显示真走 `formatTokenBar(totalTokens, globalTokens, tokenDisplayMode, t)`，无残留旧直渲染。8/8 通过。

### A6 CSS（源码级）
`.token-bar` 增 `cursor:pointer` / `user-select:none` / `transition`；`.token-bar:hover, .token-bar:focus-visible` 用 `color-mix(in srgb, var(--color-primary) …)` 派生，无硬编码颜色值 → WCAG AA 主题体系未被破坏，且 focus-visible 保证键盘可见焦点。5/5 通过。

---

## B. 主动消息 hover 提示 — PASS

### B1 主界面小字确已删除
- `ChatWindow.tsx` 无 `className="idle-countdown"`，原 `idleReplyLegacyShort` / `idleReplyNhppShort` 小字渲染段（原 5149–5173）整体消失；全局 grep 仅剩一条说明性注释。
- 倒计时 state 改为 `const [, setIdleCountdown]`，仅保留写入以维持心跳逻辑。
- `idle-toggle` 的 `title` 已由 `t('chat.idleReplyTip')` 改为 `idleToggleTitle`。4/4 通过。

### B2 hover 四态判定（真执行三元表达式）
| 输入组合 | 期望 | 实测 |
|---|---|---|
| 全局关（即使本聊天开 + NHPP） | GlobalOff | ✔ |
| 全局开 + 本聊天关 | Off | ✔ |
| 全局开 + 本聊天开 + NHPP | OnNhpp | ✔ |
| 全局开 + 本聊天开 + 经典 | OnLegacy | ✔ |
| `appSettings` 缺失（防御） | 按全局开 → OnLegacy，不崩溃 | ✔ |

语义一致性复核：`idleEnabled` 为 `boolean`（`src/types.ts:1153`，默认 true），代码用 `=== false` 判定，与既有 `settings.idleEnabled !== false` 及开关点击守卫（`ChatWindow.tsx:5141`）口径一致；`nhppActive` 在 `idleReplyOn` 之后判定，符合“开+NHPP / 开+经典”的互斥语义。6/6 通过。

### B3 5 键 × 10 语言
`chat.tokenBarHoverTip`、`chat.idleReplyHoverGlobalOff`、`chat.idleReplyHoverOff`、`chat.idleReplyHoverOnNhpp`、`chat.idleReplyHoverOnLegacy` 在 10 语言（zh/en 内嵌 + de/es/fr/ja/ko/pt/ru/zh-Hant JSON）全部存在、非空、无意外占位符。文案语义复核：GlobalOff 表达“全局关闭+点击无效”，Off 表达“已关闭”，OnNhpp/OnLegacy 同时表达“已开启”与具体类型（NHPP 智能调度 / 经典定时），满足“有没有开 + 哪种类型”。17/17 通过。

### B4 MiniChat 零改动
- `git diff HEAD~1 HEAD -- src/components/MiniChat.tsx` = **0 字节**；工作区 diff 亦为空。
- MiniChat 仍保留 `className="idle-countdown"`、`t('chat.idleReplyLegacyShort')` / `t('chat.idleReplyNhppShort')` 原渲染，且未 import `tokenFormat`（小窗维持现状）。5/5 通过。

---

## C. 回归与红线 — PASS

### C1 全量回归
- **64/64 脚本 exit 0**：62 个 `verify:*` + `typecheck` + `build` 全绿。
- 关键闸门（初验 010b2fa 口径）：`verify:token-format` **31/0**；`verify:chat-time` **37/0**；`scripts/verify-time-label-width.mjs`（未挂 package.json，单独直跑）**11/0**；i18n 三闸门（`verify:i18n`、`verify:i18n-coverage`、`verify:video-i18n-10` 等）全绿；冻结区三闸门 `verify:diary-ui-v3022` / `verify:diary-ui-v3023` / `verify:portable-compat` 全绿（均升级到 `only3033Diff`）；`verify:mutation-3026` 9/9 变异杀死、还原差异 0 处。
- 脚本自报断言合计 **2482 通过 / 0 真实失败**（唯一 “64/65” 来自 `verify:mutation-3026` 故意注入的负向对照，脚本自身 exit 0 并声明全杀）。

### C2 红线文件零改动
`src/utils/chatTime.ts`、`src/utils/fuzzySearch.ts`、`src/utils/flash.ts`、`src/cursor/{cursorEngine,cursorImage,DynamicCursor,nativeCursorGuard}`、`src/components/CursorSettings.tsx`、`src/App.tsx`、`src/components/MiniChat.tsx` —— 相对 HEAD~1 的 diff 均为 0。10/10 通过。

### C3 敏感信息扫描
对 23 个改动文件扫描 OpenAI `sk-`、GitHub PAT、AWS AKIA、Slack token、PEM 私钥、硬编码凭据等模式，**0 命中**。

---

## D. 变异测试自证 — PASS

| 编号 | 变异 | 闸门结果 | 独立断言 | 还原 |
|---|---|---|---|---|
| M1 | `tokenFormat.nextTokenMode` 循环反转 `exact→m→exact` | `verify:token-format` **rc=1 判红**（A1/A2/A4 失败） | rc=1 判红 | sha256 恢复 `d0c234…`，逐字节一致 |
| M2 | `ChatWindow` hover 判定 `nhppActive → !nhppActive` | `verify:diary-ui-v3023` **rc=1 判红**（冻结白名单拒绝） | rc=1 判红（B2 OnNhpp 断言失败） | sha256 恢复 `ca8bda…`，逐字节一致 |

最终 `git status --short` 为空；变异后复跑独立断言仍 **89/89**（初验 commit 口径）。证明闸门具备真实可证伪性，非摆设。返工后 BREAK 负向对照再次判红（29/3），可证伪性保持。

---

## G. 返工后聚焦复核（commit be7eebd）— PASS

按 team-lead 要求仅做一次聚焦复核，非新一轮全量。方法：真转译 `tokenFormat.ts` + `new Function` 取真实返回值。

### G1 四值三档真执行（用户核心诉求）
| 数值 | exact | k | m | 三档互不相同 |
|---|---|---|---|---|
| 38595 | `38595` | `38.6K` | `0.04M` | ✔ |
| 5000 | `5000` | `5.0K` | `0.01M` | ✔ |
| 999999 | `999999` | `1000.0K` | `1.00M` | ✔ |
| 38600000 | `38600000` | `38600.0K` | `38.60M` | ✔ |

循环顺序仍为 `["k","m","exact"]`（exact→k→m→exact），未受返工影响。5/5 通过。

### G2 闸门与可证伪性
- `npm run verify:token-format`：**32 通过 / 0 失败**，exit 0。
- `NY_QA_TOKEN_FORMAT_BREAK=1 node scripts/verify-token-format.mjs`：**29 通过 / 3 失败**，exit 1（A1/A2/A4 循环断言判红）——闸门仍可证伪。

### G3 改动范围（git diff HEAD~1..HEAD）
本次仅 5 个预期文件：`scripts/verify-token-format.mjs`、`src/utils/tokenFormat.ts`、`使用说明.md`、`版本更新记录.md`、`硬编码清单.md`。
零改动确认（diff 均为 0 字节）：`ChatWindow.tsx`、`MiniChat.tsx`、`scripts/lib/allow3033.mjs`、`src/i18n/translations.ts`、**全部 8 个 locale JSON**、`src/styles/index.css`、`src/App.tsx`。

### G4 结论
A3 的「视觉两态」已修复为「三态可见」；其余 B/C/D 结论因相关文件零改动继续有效。维持 **PASS**。

---

## E. 遗留问题 / 观察（均非阻断）

1. ~~**视觉两态（A3）**~~ —— **已关闭**：team-lead 判定违背用户意图，工程师在 be7eebd 将 m 档改为始终按 M 单位（2 位小数）显示，四值三档实测互不相同，见 G 节。
2. **无效重渲染（轻微性能）**：`idleCountdown` 已不参与渲染，但 `api.onIdleTick` 仍每次 tick 调用 `setIdleCountdown`（`ChatWindow.tsx:1213/1243/1257/1265/2466`），主界面每秒仍会触发 state 更新与重渲染。建议后续改为 `useRef` 或移除主窗订阅（需保留小窗心跳，注意不影响 MiniChat）。**不影响功能正确性，本版不改。**
3. **版本号注释不一致（文档性）**：新增代码注释写 `v3.0.33`，而 package.json / 发版文档为 `v3.0.30`。不影响运行，建议后续统一口径。
4. **既有闸门弱点（非本版引入）**：`verify-portable-compat` 冻结区使用 `git diff -- <files>`（仅工作区，clean HEAD 下为空），真正校验提交基线的是 `verify:diary-ui-v3022` / `v3023`（基线 `2f8e734…`）。本版两处闸门已正确升级到 `only3033Diff`，M2 变异已实测可判红，故不影响本版验收。
5. **负数小额 m 档显示 `-0.00M`（返工新增观察，非阻断）**：例如 `-1500` 的 m 档为 `-0.00M`（`toFixed(2)` 对 -0.0015 的结果）。实际 token 计数为非负数（`token_used`），不影响用户可见路径；若后续要支持负数需特殊处理负零。

---

## F. 最终判定

- **PASS**。A/B/C 三类全部通过，返工后聚焦复核 G 亦全绿；无 blocking bug，无红线破坏，MiniChat 零改动确认。
- **可交付**。A3 的“常见值视觉两态”已由 be7eebd 修复为三态可见，原保留意见关闭；非阻断观察见 E 节，均不影响交付。
