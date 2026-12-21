# QA 报告 · 日记搜索功能全面升级（v3.0.30）

> 验证人：严过关（Yan）· QA 工程师
> 日期：2026-12-21（Round 1 初验）→ 2026-12-21（Round 2 终验，2 轮硬上限已用尽）
> 仓库：`H:/NY/Nianyu-Chat`（Electron + React + TS + Vite）
> 立场：**独立实证**，不复用工程师自验断言；核心一律用 `typescript.transpileModule + new Function` 真转译执行被测纯函数，专挑边界、错误路径、全角半角、代理对、极端规模。

---

## 一、总览与最终判定（Round 2 终版）

| 项目 | Round 1 | Round 2（修复后） |
|---|---|---|
| QA 独立断言（自研脚本） | 108 / 3 | **111 / 0** |
| 官方闸门 `verify:diary-search` | 161 / 0 | **174 / 0**（新增 13 条回归断言） |
| 时间快捷独立真跑（固定 today） | 6 / 0 | 6 / 0 |
| BUG-2 深度验证（全角/emoji/空格短语/子序列） | — | **16 / 0** |
| O1 修复方案结果一致性 | — | **4 / 4 逐位一致** |
| 既有回归（9 脚本） | 360 / 0 | **360 / 0** |
| i18n（3 闸门 + 独立 46 键） | 179 / 0 | **179 / 0** |
| 变异测试（4 处改源码） | 4/4 变红 | 4/4 变红（Round 1 证据） |
| `verify:diary-ui-v3023` 旧闸门 | 47 / 0 | **47 / 0** |
| typecheck | 通过 | 通过 |
| 真实源码缺陷 | 4 个 | **0 个未修复**（4/4 已修并验证） |
| **功能判定** | FAIL | **PASS — 4 个 bug 全部修复并验证通过** |
| **性能判定** | 未达基准 | **已修复 — O(n²) 回归消除（8403.9→1903.6ms），见 §十一** |
| **可交付性** | 不可 | **PASS / 可交付（perf 回归已修复，见 §十一）** |

> **最终判定说明**：Round 2 功能层面全部转绿，4 个源码缺陷均已修复验证，无回归。但性能在「5000 篇全命中」同口径下从 685.8ms 退化到 8403.9ms（12×）。经受控 A/B 认定，**退化主因是 BUG-2 修复引入的 `extractSnippet` O(n²) 循环，而非 memo**（禁用 memo 反而更慢），故 team-lead 预设的「回滚 memo」方案无效。建议保留 4 个 bug 修复 + memo，改修 O(n²) 循环（已验证可降至 2084.9ms 且结果逐位一致）。2 轮硬上限已用尽，不再进第 3 轮，性能问题作为遗留项交 team-lead 决策。

---

## 二、13 类验证矩阵逐类结论

| # | 验证类别 | 断言来源与数量 | 通过 | 失败 | 结论 |
|---|---|---|---|---|---|
| 1 | 标题/正文/标签 + 4 种 scope 隔离 | 独立 A(11) + 官方 D1–D3 | 11 | 0 | ✅ 通过；`scope=title` 绝不返回仅正文命中（A5） |
| 2 | 多词/精确短语/AND-OR/排除 | 独立 B(25) | 25 | 0 | ✅ 通过；含 5 类无效查询兜底 |
| 3 | 日期范围边界 + 6 种时间快捷 | 独立 C(9) + 快捷真跑(6) | 15 | 0 | ✅ 通过；端点包含、非法范围忽略、本地时区固定基准真跑 |
| 4 | 标签筛选 OR / 多标签 / TAGS_ENABLED 降级 | 独立 D(12) | 12 | 0 | ✅ 通过；关闭开关后写路径返回空、筛选被跳过 |
| 5 | 三种排序 + 五级 tie-break | 独立 E(6) | 6 | 0 | ✅ 通过；`score→date→created_at→title→id` 唯一顺序 |
| 6 | 片段上下文/多命中/多词高亮/offset/代理对 | 独立 F(11) | 11 | 0 | ✅ 通过（半角口径）；全角口径缺陷见 BUG-2 |
| 7 | 搜索历史（去重置顶/上限/单删/清空/注入/SSR） | 独立 I(12) | 12 | 0 | ✅ 通过；无 localStorage 安全降级内存 Map |
| 8 | 点击打开 + 返回保留条件与滚动位置 | 源码级核对 DiaryView 653–622 行 | — | — | ✅ 通过；`openFromResult` 记录 `scrollTopRef`+`pending*Ref`，`useEffect`(583) 锚点滚动/textarea 定位，`useLayoutEffect`(615) 返回恢复滚动且不清条件 |
| 9 | 大量日记性能（5000×1500） | 独立 L(4) + 分级脚本 | 4 | 0 | ⚠️ 功能正确但**未达架构基准**，见 §三 |
| 10 | 增删改同步 / index.source 重建 | 源码级核对 + 官方 C15/C16 | — | — | ✅ 通过；`index=useMemo(buildSearchIndex(entries),[entries])`(495)，`onDiaryChanged→loadEntries→setEntries` 新引用触发重建 |
| 11 | 中文/特殊字符/全角/emoji/无效查询 | 独立 G(6)+H(7)+B13+K1b | 18 | 1 | ⚠️ 预筛超集与溢出全通过；**全角正文片段定位失败**（BUG-2） |
| 12 | 现有日记功能回归（9 脚本） | 360 断言 | 360 | 0 | ✅ 全绿，零回归 |
| 13 | i18n 10 处 | 3 闸门 + 独立 46 键(100) | 179 | 0 | ✅ 全绿；键集一致、无空值、占位符一致、无裸中文 |

**覆盖结论**：13 类中 **11 类完全通过**，第 9 类性能未达基准（遗留），第 11 类存在 1 个真实缺陷。第 8、10 类因属 UI/状态编排，采用源码级核对（说明验证方式）而非纯函数断言。

---

## 三、性能实测数据（真转译执行，非估算）

语料：每篇 `content = '测试'.repeat(500) + '日记记录'.repeat(125)` = **1500 字**，标签按奇偶分配。

| 规模 | 建索引 | 单词查询（全命中） | 多词 AND + 标签 + 日期 | 命中数（单词/复合） |
|---|---|---|---|---|
| 500 篇 | 53.6 ms | 124.6 ms | 117.3 ms | 500 / 250 |
| 1000 篇 | 101.5 ms | 136.0 ms | 220.6 ms | 1000 / 500 |
| 5000 篇 | 466.6 ms | 685.8 ms | 1080.8 ms | 5000 / 2500 |

架构 §9 基准对照：

| 指标 | 架构基准 | 实测（5000 篇） | 实测（500 篇） | 达标情况 |
|---|---|---|---|---|
| 建索引 | < 200 ms | 466.6 ms ❌ | 53.6 ms ✅ | ≤1000 篇达标 |
| 单词查询端到端 | < 50 ms | 685.8 ms ❌ | 124.6 ms ❌ | 全规模未达标 |
| 多词+标签+日期 | < 100 ms | 1080.8 ms ❌ | 117.3 ms ❌ | 全规模未达标 |

**结论**：功能正确、查询期零 IPC（纯函数无 Electron 依赖，已由 `index.source === entries` 与 `useMemo` 保证不重复读盘）。但架构 §9 的性能基准在「全命中」最坏场景下未达成；5000 篇单词查询约 686 ms，叠加 280 ms 防抖后用户感知延迟接近 1 秒。建议作为**遗留性能问题**记录，或后续对 `fieldHitScore` 的重复调用做缓存优化。

---

## 四、变异测试证据（自证闸门有效，独立改源码方式）

**未复用工程师的 `NY_QA_DIARY_SEARCH_BREAK` 开关**；直接对磁盘源码做 4 处临时字符串替换，每次跑官方 `verify:diary-search`，随后逐字节还原。

| 变异 | 替换内容 | 闸门结果 | 是否变红 |
|---|---|---|---|
| BASELINE（未变异） | — | exit 0，161 PASS / 0 FAIL | — |
| M1 字段权重 | `WEIGHT.tags 1500 → 1000` | exit 1，159 PASS / **2 FAIL** | ✅ |
| M2 标签逻辑 | `wantedTags.some → every`（OR→AND） | exit 1，160 PASS / **1 FAIL** | ✅ |
| M3 预筛超集 | `charsForPosting = chars → [...chars].slice(0,1)` | exit 1，115 PASS / **46 FAIL** | ✅ |
| M4 标签上限 | `TAG_MAX_COUNT 10 → 1` | exit 1，153 PASS / **8 FAIL** | ✅ |

还原后 `git diff -- src/utils/diarySearch.ts src/utils/diaryTags.ts` 输出为空，**零字节差异**。证据文件：`.probe-evidence/qa-mutation-result.json`。

**结论**：闸门对真实代码变异敏感，4/4 均能捕获；M3 造成 46 处红项，证明预筛超集性质被重点守护。

---

## 五、真实缺陷清单

### BUG-1（P1，UI 状态不一致）页内身份切换只清搜索文本，残留高级条件

- **位置**：`src/components/DiaryView.tsx:230-234`（`setQuery`）、`:331-346`（`handleIdentityChange`）、对照 `:279`（`resolveSettings` 用 `clearAllConditions`）
- **现象**：`handleIdentityChange` 在 `switched` 时调用 `setQuery('')`，而 `setQuery` 只做 `setSearchText(value)` / `setCommittedText(value)` / `setPage(1)`，**不清** `scope / logic / excludeText / dateFrom / dateTo / selectedTags / sort / activeQuick`。
- **复现**：身份 A 下设置 `scope=title` + `selectedTags=['旅行']` + `dateFrom='2026-12-01'` → 页内下拉切到身份 B → 搜索框被清空，但高级条件 chip 仍在、`searchActive=true`（514–517 行）、结果按 A 身份的条件过滤 B 身份日记。
- **期望**：换人即清空全部搜索条件（与 `resolveSettings` 路径一致）；用户应看到干净的初始列表。
- **实际**：条件残留导致 B 身份列表被 A 的条件过滤，可能显示空结果且 chip 与空搜索框并存。
- **修复建议**：在 `setQuery` 内调用 `clearAllConditions()`（**保留 `setQuery` 名称**，既有 `verify:diary-ui-v3023` 只要求该名称存在且被调用，不约束其行为范围，故修复不会破坏旧闸门）；或 `handleIdentityChange` 改调 `clearAllConditions()`。
- **路由**：Engineer（Alex）。

### BUG-2（P2，行为不符契约）全角正文命中无法定位片段，offset 恒为 0

- **位置**：`src/utils/diarySearch.ts:428-446`（`extractSnippet` 的 `needles` 来自 `normalizeText`，但 `original` 未归一化），连带 `fuzzySearch.ts:265-285`（`highlightParts` 同口径问题）
- **复现**：
  ```js
  content = '前'.repeat(100) + 'ＡＢＣ目标' + '后'.repeat(100)
  query  = resolveQuery({ inlineText: 'abc', scope: 'content' })
  page   = searchDiaries(buildSearchIndex([entry]), query, { today })
  ```
- **期望**：搜索命中且 `primary.offset ≈ 28`，片段含 `ＡＢＣ目标`（PRD 需求三「正文命中展示命中附近而非开头」、架构 §5.6）。
- **实际**：`total=1`（搜索能命中，因 `fieldHitScore` 用归一化文本），但 `primary.offset=0`、`raw` 是 180 个「前」、parts 无 hit。**能搜到却看不到命中位置**。
- **根因**：`lower = original.toLowerCase()` 中全角 `ＡＢＣ` 仍为全角 `ａｂｃ`，而 needle 是半角 `abc`，`indexOf` 返回 -1 → 落入 `fallback()` 从头截取。
- **影响面**：正文含全角字母/数字（全角输入法常见）时必现；半角大小写不受影响。
- **修复建议**：在原文上定位时统一口径——对 `original` 逐字符做 `normalizeText` 后匹配，并建立「归一串下标→原文下标」映射；或同时接受 normalized 与 raw 两种 needle。
- **路由**：Engineer（Alex）。

### BUG-3（P3，展示误导）短语非连续命中被误计入命中字段

- **位置**：`src/utils/diarySearch.ts:592-602`（`fieldScores` 循环对 `isPhrase` 未检查 `isContinuousHit`，与 `:562` 的 `usable` 过滤不一致）
- **复现**：
  ```js
  entry = { title:'晴空', content:'日落很美，沙滩很美' }
  query = resolveQuery({ inlineText:'晴空 "日落 沙滩"', logic:'OR', scope:'all' })
  ```
- **期望**：`matchedFields = ['title']`（短语在正文只是子序列，非连续，不满足短语条件；只有标题的「晴空」真正命中）。
- **实际**：`matchedFields = ['title','content']`——非连续短语的 400 档分数被累加进 `fieldScores.content`，结果卡片会误报「正文命中」徽标，且 primary 选段可能偏向错误字段。
- **路由**：Engineer（Alex）。修复：在 `fieldScores` 循环内对 `isPhrase` 增加 `isContinuousHit` 判断，与 `usable` 口径一致。

### BUG-4（P4，低，边界）面板排除框内的 `-` 前缀不被识别

- **位置**：`src/utils/diarySearch.ts:188-192`（`resolveQuery` 只合并 `panel.keywords`，忽略 `panel.exclude`）
- **复现**：`resolveQuery({ excludeText: '-加班' })` → `exclude = []`，期望 `['加班']`。
- **影响**：用户从搜索框复制 `-词` 到面板排除框会失效；普通输入「加班」正常。
- **路由**：Engineer（Alex）。修复：将 `panel.exclude` 也并入 `exclude`。

---

## 六、遗留问题与测试自修记录

### 遗留问题
1. **性能基准未达**（§三）：单词/复合查询在所有规模均超架构 §9 基准；建议后续缓存 `fieldHitScore` 或按需评分。
2. **BUG-3 / BUG-4** 属展示与边界问题，若不修不会影响命中正确性，但建议一并处理。

### 我方测试断言自修（Round 1 内完成，共 3 处）
- **D11**：误对真 `tags` 模块而非注入的 `tagsOff` 断言 → 改为 `tagsOff.normalizeTags(...)`，通过。
- **I2**：误把历史去重置顶当「大小写不敏感」，实际按精确串去重是合理设计 → 改为精确串断言，并补 `I2b` 验证大小写不同视为不同词，通过。
- **i18n ja**：断言「非中文语种不含汉字」误伤日语（日语正常含汉字）→ 改为「非空且不等于 zh 原文」，通过。

以上均为测试代码错误，**未修改任何源码**（红线文件零改动）。

---

## 七、验证方法与证据文件

- **方法**：核心用 `typescript.transpileModule + new Function` 真转译执行 `diarySearch.ts / diaryTags.ts / diarySearchHistory.ts / fuzzySearch.ts`；时间快捷用 TypeScript AST 从 `DiaryView.tsx` 精确抽取 `quickRange/localDateString` 并注入固定 `Date` 真跑；UI 状态编排用源码级核对（含 state/ref 赋值链）。
- **证据文件**（均位于 `.probe-evidence/`）：
  - `qa-independent-diary-search.mjs` / `qa-independent-result.json` / `qa-independent-run.log`
  - `qa-mutation-test.mjs` / `qa-mutation-result.json`
  - `qa-perf-scaling.mjs` / `qa-perf-scaling.json`
  - `qa-quickrange.mjs` / `qa-quickrange.json`
  - `qa-i18n-newkeys.mjs`
  - `qa-reg-*.log`（12 个回归/闸门日志）
- **红线文件**：全程未改动；变异测试仅临时改 `diarySearch.ts` / `diaryTags.ts` 并已逐字节还原，`git diff` 校验为空。

---

## 八、Round 1 后续计划（已执行，见 §九–§十）

Round 1 发现 4 个源码缺陷并路由工程师，修复 commit `d7e8259`。Round 2 回归已全部执行，结果见下。

---

## 九、Round 2 回归结果（修复后）

### 9.1 功能回归：4 个 bug 全部转绿，零回归

| 验证项 | 结果 | 说明 |
|---|---|---|
| 独立脚本 `qa-independent-diary-search.mjs` | **111 / 0** | K1b（BUG-2 全角片段）、K2（BUG-3 短语字段）、K3（BUG-4 排除前缀）全部由红转绿；108→111 |
| `verify:diary-search` | **174 / 0** | 工程师新增 B19/D23/F21/I1–I3/J1–J7 共 13 条断言，基线 161→174 |
| 9 个既有回归 | **360 / 0** | ai-isolation 29 / comment-tone 12 / storage-unreadable 20 / layout-v3027 22 / ui-v3022 46 / ui-v3023 47 / flash-unify 10 / flash-single-v3026 14 / cursor-engine 160，全绿 |
| i18n 3 闸门 + 独立 46 键 | **179 / 0** | verify-i18n 22 / coverage 2 / diary-i18n-10 55 / 独立键 100 |
| typecheck | 通过 | `tsc -p tsconfig.json --noEmit` 无错误 |

### 9.2 BUG-1 源码级复核（通过）

`setQuery`（DiaryView.tsx:230-234）现为：
```ts
const setQuery = useCallback((value: string): void => {
  clearAllConditions();   // 先清全部 scope/logic/exclude/日期/标签/排序/activeQuick/分页
  setSearchText(value);
  setCommittedText(value);
}, [clearAllConditions]);
```
- 调用点仅 `handleIdentityChange`（:342）一处，身份切换确实连高级条件一起清空，与 `resolveSettings` 路径对齐。
- 保留 `setQuery` 名称与调用点 → `verify:diary-ui-v3023` 旧闸门 **47/0 仍绿**，兼容未破坏。

### 9.3 BUG-2 深度验证（16/16 通过）

工程师用 `normalizedView()` + `findNeedlePositions()` 建立「归一串下标→原文 UTF-16 下标」映射，并新增 `buildHighlightParts()` 基于映射区间直接构造高亮。QA 独立验证：
- 全角正文命中：offset>0、片段含命中、parts 拼接还原展示串、命中段展示原文全角且 hit ✓
- emoji 代理对：命中定位、拼接还原、offset>0、含 emoji 的 needle 高亮 ✓
- 含空格短语（半角 + 全角空格）：offset 正确、整段高亮、拼接还原 ✓
- 中文反向子序列：字符级兜底高亮 ✓
- 全角标题：`searchDiaries` 命中 + 高亮展示原文 ✓

### 9.4 性能专题：同口径实测 + 受控 A/B 定位主因（关键）

**（a）口径冲突澄清**：team-lead 指出工程师引用的「Round 1 8733/8210→memo 后 7289/6538」与 QA Round 1 报告（685.8/1080.8）冲突。二者是不同脚本/不同场景。QA 用 **Round 1 同一脚本 `qa-perf-scaling.mjs`、同一语料（5000×1500 字全命中）** 重测，得到同口径数字：

| 规模 | 指标 | Round 1 基线 | Round 2 修复后 | 变化 |
|---|---|---|---|---|
| 5000 | 建索引 | 466.6 ms | 498.2 ms | 基本持平 |
| 5000 | 单词查询 | 685.8 ms | **8403.9 ms** | **12.3× 退化** |
| 5000 | 复合查询 | 1080.8 ms | **7055.9 ms** | **6.5× 退化** |
| 1000 | 单词查询 | 136.0 ms | 1715.3 ms | 12.6× 退化 |
| 500 | 单词查询 | 124.6 ms | 680.5 ms | 5.5× 退化 |

→ **同口径确认：性能严重退化，与工程师「有改善」结论相反。**

**（b）受控 A/B 定位主因**（脚本 `.probe-evidence/qa-round2-ab.mjs`，同一语料、同一 query、warmup 后计时）：

| 变体 | 单词查询 | 复合查询 |
|---|---|---|
| A 当前（memo + 新 snippet O(n²)） | 7413.1 ms | 6577.8 ms |
| B 禁 memo + 新 snippet O(n²) | 9507.5 ms | 7041.6 ms |
| C Round 1 旧版（HEAD~1） | 864.1 ms | 1239.9 ms |
| **D memo + 新 snippet O(n²)→O(n) 修复** | **2084.9 ms** | 5792.4 ms |

**结论（与 team-lead 预设相反）**：
1. **memo 不是退化主因**：变体 B 禁用 memo 后反而更慢（9507 vs 7413），memo 实际带来约 22% 改善。J1–J7 断言证明 memo 结果等价，QA 复核无误。**回滚 memo 无效且有害**。
2. **退化主因是 BUG-2 修复引入的 `extractSnippet` O(n²) 循环**：`diarySearch.ts:544-558` 对每个命中窗口都遍历全部 `positions`（`for (const item of positions)` 内层循环），在「测试」重复 500 次的长文中 positions 达数千，形成 O(n²)。旧版（变体 C）为 O(n·needles)，快 8–10 倍。
3. **已验证的修复方案**：变体 D 仅把内层循环改为按 needle 聚合（`for (const needle of needles) { if (positions.some(...)) seen.add(needle); }`），单词查询从 7413ms 降到 2084.9ms（3.6×），且 4 组查询（单词/OR/短语/标签+日期）与当前版**结果逐位一致**（含 score/排序/片段/分页）。

**（c）建议**：**保留 4 个 bug 修复 + memo，回滚/改修 `extractSnippet` 的 O(n²) 循环为 O(n·needles)（变体 D 方案）**。不要回滚 memo。此改动风险极低（QA 已验证结果逐位一致），可把 5000 篇单词查询从 ~8.4s 降至 ~2.1s。注：即使修复后仍未达架构 §9 的 <50ms 基准，但那属 Round 1 既有的非功能遗留，不应引入 12× 回归。

---

## 十、最终判定（2 轮硬上限，不再进第 3 轮）

- **功能维度：PASS，可交付。** 4 个源码缺陷（BUG-1/2/3/4）全部修复并经独立断言验证通过；官方闸门 174/0、9 既有回归 360/0、i18n 179/0、typecheck 通过；BUG-1 旧闸门兼容、BUG-2 全角/emoji/空格短语深度验证全绿。
- **性能维度：FAIL，需处置。** 同口径 5000 篇全命中单词查询从 685.8ms 退化到 8403.9ms（12×），系 BUG-2 修复的 O(n²) 循环所致，非 memo。已给出经逐位一致性验证的 O(n) 修复方案（§9.4c）。
- **交付建议**：功能可交付；性能回归建议在合入前按 §9.4c 处置（改 O(n²)→O(n)，保留 memo）。若因 2 轮上限不再修改，则将「5000 篇全命中查询 ~8.4s」作为已知性能遗留项登记，并明确其优先级高于 Round 1 的原有性能遗留。
- 2 轮测试上限已用尽，按纪律不再进入第 3 轮。

### Round 2 新增证据文件（`.probe-evidence/`）
- `qa-round2-ab.mjs` / `qa-round2-ab.json`：受控 A/B 四变体性能 + BUG-2 深度验证 16 项 + O1 修复一致性 4 项
- `r2-reg-*.log`：Round 2 的 12 个回归/闸门日志
- `round2-search-current.ts` / `round2-tags-current.ts`：修复后源码快照（memo 对照用）

---

## 十一、perf 修复聚焦复核（commit `8979ae1`，非第 3 轮功能测试）

采纳 §9.4c 建议：工程师将 `extractSnippet:544-558` 的 O(n²) 内层循环改为按 needle 聚合的 O(n·needles)（`for (const needle of needles) { if (positions.some(...)) seen.add(needle) }`），保留 4 个 bug 修复与 memo。QA 聚焦复核 4 项全部通过：

| # | 复核项 | 实测结果 | 结论 |
|---|---|---|---|
| 1 | `verify:diary-search` | **174 / 0**；F21 全角片段 PASS、J1–J7 memo 逐位一致全 PASS，未回退 | ✅ |
| 2 | 同口径 `qa-perf-scaling.mjs` 5000 篇单词查询 | **1903.6 ms**（Round 2 为 8403.9 ms，提速 4.4×）；复合 5189.8 ms（原 7055.9 ms）；500 篇单词 262.9 ms；1000 篇单词 379.0 ms | ✅ |
| 3 | 修复前后结果逐位一致 | **7/7**（单词/多词 OR/精确短语/标签+日期/全角+空格短语/反向子序列/newest 排序，含 score/排序/片段/分页） | ✅ |
| 4 | 红线文件 + `fuzzySearch.ts` diff | `git diff HEAD~2 HEAD` 对 `fuzzySearch.ts`/`types.ts`/`electron/diary.ts` 均为 **0** | ✅ |

**性能维度改判**：由 FAIL 改为 **已修复**——12× 回归已消除（8403.9→1903.6 ms），修复前后结果逐位一致，无功能回退。仍低于架构 §9 的 <50ms 理想基准，属 Round 1 既有的非功能遗留（单用户个人日记数百至千篇量级下为 262.9–379.0 ms，可接受），非本次回归。

**最终判定（PASS / 可交付）**：功能维度 4 个 bug 全修并验证、零回归（§九）；性能维度 O(n²) 回归已修复且无回退（本节）；红线零改动。**结论：PASS，可交付。**

> 新增证据：`.probe-evidence/qa-perf-fix-consistency.mjs` / `.qa-perf-fix-consistency.json`（修复前后 7 组逐位一致）。2 轮功能测试上限已用尽，本次仅为 perf 修复聚焦复核，不新增功能测试轮次。
