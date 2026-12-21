# 架构设计 · 日记搜索功能全面升级（增量 v3.0.29+）

> 项目：念语 Nianyu-Chat（Electron + React + TypeScript + Vite，v3.0.29）
> 类型：**增量升级现有功能**，仓库 `H:/NY/Nianyu-Chat`
> 输入：`docs/prd-diary-search-upgrade.md`（254 行）+ 主理人对 PRD §⑥ 的 5 项裁决
> 作者：高见远（Gao）· 架构师
> 原则：升级不新建、零新增运行时依赖、纯本地、不碰光标仲裁链路、向后兼容、可被 QA 做行为级断言

---

## 0. 硬约束落实总表（先于设计）

| 主理人裁决 / 项目铁律 | 本设计的落实位置 |
|---|---|
| ① 标签方案采纳：`tags?: string[]`，旧数据按 `[]`、不迁移 | §1 写路径、§3 类型、T01；`TAGS_ENABLED` 常量集中在 `src/utils/diaryTags.ts` |
| ② 多标签筛选 = **任一命中（OR）** | §5 过滤链第 2 步；`tagsMode` 固定为 `'any'`，写死为常量便于测试 |
| ③ 分页 **20 条/页** | `PAGE_SIZE = 20` 于 `src/utils/diarySearch.ts`，登记 `硬编码清单.md` |
| ④ 快捷键避开输入冲突 | §6 键盘表：`Ctrl/Cmd+Shift+F` 聚焦、`Ctrl/Cmd+Shift+X` 清空、`Escape` 关面板；**无单键拦截**，`/` 在输入框内正常输入；清空按钮常驻可见 |
| ⑤ 时间快捷用本地时区 | §5 快捷 chip 生成 `YYYY-MM-DD` 走 `new Date()` 本地方法，与 `date` 口径一致 |
| 光标单实例铁律 | 明确**不改** `electron/cursorCoverState.ts`、`floatingBall.ts`、`preload.ts`/`src/ipc.ts` cursor 通道、App/MiniChat 门控；本次只触碰日记领域文件 |
| 动画受控 | 不新增 rAF / keyframes；复用现有 `flashElement(el,'setting-flash')`（已受 animControl 三档与 `diary` 分组控制） |
| WCAG AA / 14 主题 | 只用既有主题变量（`var(--color-text)`、`var(--color-border)`、`--input-bg/--input-fg` 等），零新增硬编码色值 |
| 小窗 MiniChat | 本次 UI 全部在 `DiaryView.tsx`（主窗日记页）。`MiniChat.tsx` 无日记搜索入口、**不改**；共享的 `fuzzySearch.ts` 只新增文件、不修改既有导出，故小窗行为不变 |
| 文档铁律 | T05 同步 `GuideView.tsx`、`使用说明.md`、`硬编码清单.md`、`README.md`、`版本更新记录.md`；版本记录**只追加到活跃段顶部新段**，不动已发版段落 |
| 零依赖 / 无模型 / 无云 | 全部纯函数 + localStorage；不 import Electron 运行时、不发 IPC 之外的请求 |

---

## 1. 架构总览

### 1.1 设计思路

三个字：**纯函数、单向流、薄 UI**。

- 搜索的**全部智力活动**（解析、索引、过滤、评分、片段、高亮、分页）收敛到 `src/utils/diarySearch.ts` 这一个零 React / 零 Electron 依赖的纯函数模块。QA 可以用 `typescript.transpileModule` + `new Function` 真跑它并做大量断言，无需 Electron 环境。
- `DiaryView.tsx` 退化为**状态编排 + 渲染**：持有控件状态，调用纯函数，渲染结果卡片。不在 UI 里写任何匹配逻辑。
- 写路径（标签）独立成 `src/utils/diaryTags.ts` 的 `normalizeTags()`，被渲染进程与主进程**共同 import**，保证归一化口径唯一，杜绝双实现漂移。

### 1.2 数据流图

```mermaid
flowchart LR
  subgraph INGEST["数据入口（一次性 IPC）"]
    A1["api.diaryList(selfRoleId)"] --> A2["entries state<br/>DiaryEntry[]"]
    A3["onDiaryChanged / onSettingsChanged"] --> A1
  end

  subgraph INDEX["内存索引（useMemo，随 entries 变化重建）"]
    A2 --> B1["buildSearchIndex(entries)<br/>字符倒排 + 词倒排 + 标签表"]
    B1 --> B2["DiarySearchIndex"]
  end

  subgraph QUERY["查询解析（每次控件变化）"]
    C1["searchText（搜索框，即时）"] --> C2["debounce 280ms"]
    C2 --> C3["committedText"]
    C4["scope / logic / exclude /<br/>dateFrom / dateTo / tags / sort"]
    C3 --> C5["parseInlineQuery()<br/>keywords / phrases / exclude"]
    C4 --> C6["resolveQuery()<br/>结构化控件权威合并"]
    C5 --> C6
    C6 --> C7["DiarySearchQuery"]
  end

  subgraph ENGINE["搜索核心（纯函数）"]
    B2 --> D1["候选预筛<br/>字符倒排交集"]
    C7 --> D1
    D1 --> D2["过滤链<br/>范围/标签OR/日期/排除/AND-OR"]
    D2 --> D3["评分<br/>字段权重×短语×次数×新近度"]
    D3 --> D4["排序 + 分页(20)"]
  end

  subgraph OUT["渲染"]
    D4 --> E1["DiarySearchPage"]
    E1 --> E2["结果卡片<br/>命中徽标/片段高亮/相关标签"]
    E2 --> E3["点击 → 打开编辑态 + 锚点滚动 + flash"]
    E1 --> E4["搜索历史 localStorage<br/>（仅关键词）"]
  end

  subgraph WRITE["写路径：tags 落盘"]
    F1["编辑器 TagInput"] --> F2["normalizeTags()"]
    F2 --> F3["api.diaryCreate / diaryUpdate"]
    F3 --> F4["electron/diary.ts<br/>createDiary / updateDiary"]
    F4 --> F5["normalizeTags() 再归一"]
    F5 --> F6["save() → 加密 diary.json"]
    F6 --> A3
  end

  style ENGINE fill:#e8f4ff,stroke:#3b82f6
  style WRITE fill:#fff4e8,stroke:#f59e0b
```

### 1.3 为什么不上 FTS5 / 不重分词

- 无 SQLite、无 `better-sqlite3`；日记为加密 JSON，FTS5 意味着新存储 + 双写一致性 + 迁移，直接违反约束。
- `src/utils/fuzzySearch.ts` 已具备 `normalizeText`（全角半角归一）、`hitTier`（1000/900/800/700/600/460/500/400 分档，含中文双向子序列与无序兜底）、`highlightParts`（多词高亮 + 字符级兜底）。**本设计复用它们作为唯一匹配/高亮口径**，只在外部叠加字段权重与日记维度系数，不重新实现相似度。
- 单用户个人日记数百至数千篇，内存倒排 + 字符交集预筛在毫秒级。

---

## 2. 模块划分与文件清单

### 2.1 新建文件（3 个核心模块 + 1 个闸门）

| 相对路径 | 职责 | 标记 |
|---|---|---|
| `src/utils/diarySearch.ts` | **搜索核心纯函数唯一真源**：查询解析、倒排索引构建、过滤链、评分、片段提取、高亮桥接、分页、常量。零 React / 零 Electron / 零 DOM 依赖 | 🆕 |
| `src/utils/diaryTags.ts` | `normalizeTags()` 唯一真源 + `TAGS_ENABLED` 降级开关；渲染进程与主进程共同 import | 🆕 |
| `src/utils/diarySearchHistory.ts` | localStorage 封装，仅存关键词数组；`storage` 可注入（QA 用 Map 假存储断言） | 🆕 |
| `scripts/verify-diary-search.mjs` | 行为级闸门：转译真跑 `diarySearch.ts` / `diaryTags.ts` / `diarySearchHistory.ts` 并断言；含 BREAK 自证 | 🆕 |

### 2.2 修改文件（按领域分组）

| 相对路径 | 改动内容 | 标记 |
|---|---|---|
| `src/types.ts` | `DiaryEntry` 加可选 `tags?: string[]`（紧跟 `scheduleTasks?` 之后，注释说明旧数据按 `[]`、不迁移） | ✏️ |
| `electron/diary.ts` | `DiaryCreateParams` 加 `tags?`；`DiaryPatch` 加 `tags?`；`createDiary` 入参写入归一化 tags；`updateDiary` 白名单加 `if (Array.isArray(patch.tags)) d.tags = normalizeTags(patch.tags)`；import `normalizeTags` | ✏️ |
| `src/ipc.ts` | `diaryCreate` 声明的内联对象类型加 `tags?: string[]`（第 648 行）；`diaryUpdate` 是 `Partial<DiaryEntry>` 自动继承，**无需改**。实现层 822/824/825 行透传，无需改 | ✏️（仅 1 行） |
| `src/components/DiaryView.tsx` | 搜索栏/高级面板/chip/结果列表/分页/历史下拉/编辑器标签输入；新增 state/ref；`save()` 传 tags；`jumpTo` 保留滚动位置；键盘监听。所有文案走 `t()` | ✏️（主要工作量） |
| `src/styles/index.css` | 在日记样式区（7638–7907）追加 `.diary-search-*` / `.diary-result-*` / `.diary-chip-*` 等，仅用主题变量 | ✏️ |
| `src/i18n/translations.ts` | zh / en 两块各加 ~34 个 `diary.search*`/`diary.tag*` 键（§8） | ✏️ |
| `src/i18n/locales/{de,es,fr,ja,ko,pt,ru,zh-Hant}.json` | 8 份各加同一批键，占位符 `{count}` 一致、无空值 | ✏️×8 |
| `package.json` | 注册 `"verify:diary-search": "node scripts/verify-diary-search.mjs"` | ✏️ |
| `src/components/GuideView.tsx` | 使用指南追加「日记搜索」条目（指向高级面板/标签/历史/快捷键） | ✏️ |
| `使用说明.md` / `硬编码清单.md` / `README.md` / `版本更新记录.md` | 文档同步；新增常量登记第五十(一)节；版本记录追加活跃新段 | ✏️ |

### 2.3 明确**不碰**的文件（红线）

`electron/cursorCoverState.ts`、`electron/floatingBall.ts`、`electron/preload.ts` 的 cursor 通道、`src/ipc.ts` 的 cursor 相关声明、`src/App.tsx` / `src/components/MiniChat.tsx` 的光标门控、`src/utils/flash.ts`（复用即可）、`src/utils/fuzzySearch.ts`（只 import，不改）。

---

## 3. 核心数据结构与接口签名

> 以下为 TypeScript 草案（**签名与结构，不含实现代码**）。QA 可直接据此写断言。

### 3.1 类型扩展（落盘契约）

```ts
// src/types.ts
export interface DiaryEntry {
  // ...既有 12 个字段保持不变...
  scheduleTasks?: DiaryCommentTask[];
  /** v3.0.30：用户自定义标签，可选；旧数据缺省视作 []，不迁移、不回填。 */
  tags?: string[];
}

// electron/diary.ts
export interface DiaryCreateParams {
  selfRoleId: string; date: string; title?: string; content: string;
  tags?: string[];                       // 🆕 落盘前归一化
}
export interface DiaryPatch {
  // ...既有白名单字段...
  tags?: string[];                       // 🆕 updateDiary 白名单内新增分支
}
```

### 3.2 查询对象

```ts
// src/utils/diarySearch.ts
export type SearchScope = 'all' | 'title' | 'content' | 'tags';
export type SearchLogic = 'AND' | 'OR';
export type SearchSort  = 'relevance' | 'newest' | 'oldest';

export interface DiarySearchQuery {
  keywords: string[];      // 正向关键词，已 normalizeText，去重保序
  phrases: string[];       // 精确短语（引号内），已 normalizeText
  exclude: string[];       // 排除词（面板 + 内联 -），已 normalizeText
  logic: SearchLogic;      // 仅约束 keywords 之间；见 §5.5
  scope: SearchScope;
  tags: string[];          // 标签筛选（OR 任一命中），已 normalizeTags
  dateFrom?: string;       // YYYY-MM-DD（本地时区口径）
  dateTo?: string;
  sort: SearchSort;
  /** 解析器标记：存在未闭合引号等被丢弃的畸形片段（诊断用，不影响结果） */
  malformed?: boolean;
}

export interface InlineParseResult {
  keywords: string[]; phrases: string[]; exclude: string[]; malformed: boolean;
}
export function parseInlineQuery(text: string): InlineParseResult;

export interface ResolveQueryInput {
  inlineText: string;      // committedText（搜索框，防抖后）
  excludeText: string;     // 高级面板「排除关键词」输入
  scope: SearchScope; logic: SearchLogic; sort: SearchSort;
  tags: string[]; dateFrom: string; dateTo: string;
}
export function resolveQuery(input: ResolveQueryInput): DiarySearchQuery;

/** 无有效检索条件：纯空白 / 仅排除词 / 仅未闭合引号 / 无任何结构化条件 */
export function hasEffectiveCondition(q: DiarySearchQuery): boolean;
```

### 3.3 索引结构

```ts
export interface IndexedDiary {
  id: string;
  titleNorm: string;       // normalizeText(title || '')
  contentNorm: string;     // normalizeText(content || '')
  tagsNorm: string[];      // normalizeTags(tags) → 再 normalizeText
  date: string;            // 原样 YYYY-MM-DD
  createdAt: string;       // 用于 newest/oldest 次级排序
}

export interface DiarySearchIndex {
  version: 1;                          // schema 版本，变更即强制重建
  source: readonly DiaryEntry[];       // 快照引用，用于 UI 层 identity 比对
  byId: Map<string, IndexedDiary>;
  /** 字符倒排：normalized 单字符 → 含该字符的日记 id 集合（标题+正文+标签合并） */
  charPostings: Map<string, Set<string>>;
  /** 词倒排：normalized ASCII 词 → id 集合（短语预筛用） */
  tokenPostings: Map<string, Set<string>>;
  /** 字段级字符倒排：scope 过滤时按字段取候选 */
  fieldPostings: Record<'title'|'content'|'tags', Map<string, Set<string>>>;
  /** 标签倒排：normalized tag → id 集合 */
  tagPostings: Map<string, Set<string>>;
  allTags: string[];                   // 去重标签清单（P2 联想用，提前备好）
}

export function buildSearchIndex(entries: readonly DiaryEntry[]): DiarySearchIndex;
```

### 3.4 结果与片段

```ts
export type HitField = 'title' | 'content' | 'tags';

export interface HighlightSegment { text: string; hit: boolean }

export interface FieldSnippet {
  field: HitField;
  /** 卡片可直接渲染的片段；title/tags 为全文，content 为命中附近上下文 */
  parts: HighlightSegment[];
  /** 原始片段字符串（用于 textarea 定位时 indexOf 的锚） */
  raw: string;
  /** raw 在原文中的起始偏移（content 片段 >0；title/tag 为 0） */
  offset: number;
}

export interface DiarySearchResult {
  entry: DiaryEntry;
  score: number;                       // 整数最终分，越大越相关
  matchedFields: HitField[];           // 命中位置徽标（可多个）
  snippets: FieldSnippet[];            // 每个命中字段一个，按分数降序
  primary: FieldSnippet;               // 卡片主展示片段（snippets[0]）
  matchedTerms: string[];              // 命中的关键词，供 textarea 定位
}

export interface DiarySearchPage {
  total: number;
  items: DiarySearchResult[];          // 当前页（最多 PAGE_SIZE 条）
  hasMore: boolean;
  nextPage: number;                    // 下一次应请求的页码（1-based）
}

/** 主搜索入口；today 注入以便 QA 固定新近度基准 */
export function searchDiaries(
  index: DiarySearchIndex,
  query: DiarySearchQuery,
  opts?: { today?: string; page?: number; pageSize?: number }
): DiarySearchPage;

/** 片段提取（独立导出，便于单测） */
export function extractSnippet(
  raw: string, terms: readonly string[], opts?: { radius?: number; maxLen?: number }
): { text: string; offset: number; parts: HighlightSegment[] };

/** 高亮薄封装：直接委托 fuzzySearch.highlightParts，保证口径一致 */
export function highlightField(text: string, terms: readonly string[]): HighlightSegment[];
```

### 3.5 标签归一化与历史

```ts
// src/utils/diaryTags.ts
export const TAGS_ENABLED = true;        // 降级开关：一处切换即可隐藏标签子功能
export const TAG_MAX_COUNT = 10;
export const TAG_MAX_LEN = 24;
/** 去首尾空白 → 过滤空串 → 按 normalizeText 大小写不敏感去重（保留首次原样）→ 限长 → 截断到上限 */
export function normalizeTags(input: unknown): string[];

// src/utils/diarySearchHistory.ts
export const HISTORY_KEY = 'nianyu.diary.search.history';
export const HISTORY_MAX = 20;
export interface StorageLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}
export function loadHistory(storage?: StorageLike): string[];
export function pushHistory(term: string, storage?: StorageLike): string[];
export function removeHistory(term: string, storage?: StorageLike): string[];
export function clearHistory(storage?: StorageLike): string[];
/** storage 缺省时取 window.localStorage；SSR / 测试环境安全降级为内存 Map */
```

### 3.6 类关系图

```mermaid
classDiagram
  class DiaryEntry {
    +string id
    +string selfRoleId
    +string date
    +string title?
    +string content
    +boolean allowAi
    +string[] visibleRoleIds
    +string[] tags?
  }
  class DiarySearchQuery {
    +string[] keywords
    +string[] phrases
    +string[] exclude
    +SearchLogic logic
    +SearchScope scope
    +string[] tags
    +string dateFrom?
    +string dateTo?
    +SearchSort sort
  }
  class DiarySearchIndex {
    +number version
    +Map~string,IndexedDiary~ byId
    +Map~string,Set~ charPostings
    +Map~string,Set~ tokenPostings
    +Map fieldPostings
    +Map~string,Set~ tagPostings
    +string[] allTags
  }
  class IndexedDiary {
    +string id
    +string titleNorm
    +string contentNorm
    +string[] tagsNorm
    +string date
  }
  class DiarySearchResult {
    +DiaryEntry entry
    +number score
    +HitField[] matchedFields
    +FieldSnippet[] snippets
    +FieldSnippet primary
    +string[] matchedTerms
  }
  class FieldSnippet {
    +HighlightSegment[] parts
    +string raw
    +number offset
  }
  class DiarySearchPage {
    +number total
    +DiarySearchResult[] items
    +boolean hasMore
    +number nextPage
  }
  class DiarySearchHistory {
    +loadHistory() string[]
    +pushHistory(term) string[]
    +removeHistory(term) string[]
    +clearHistory() string[]
  }
  class DiaryTags {
    +boolean TAGS_ENABLED
    +normalizeTags(input) string[]
  }
  class FuzzySearch {
    <<external: src/utils/fuzzySearch.ts 不改>>
    +normalizeText(s) string
    +rankCandidates(q, items, getText) RankedCandidate[]
    +highlightParts(text, q) HighlightSegment[]
  }

  DiaryEntry "1" --> "1" IndexedDiary : buildSearchIndex 投影
  DiarySearchIndex "1" o-- "many" IndexedDiary
  DiarySearchQuery ..> DiarySearchIndex : 查询输入
  DiarySearchIndex ..> DiarySearchPage : searchDiaries
  DiarySearchPage "1" o-- "many" DiarySearchResult
  DiarySearchResult "1" o-- "many" FieldSnippet
  DiarySearchResult "1" --> "1" DiaryEntry : 引用原条目
  DiaryTags ..> DiaryEntry : 归一化 tags 写盘
  DiarySearchHistory ..> DiarySearchQuery : 提供 committedText 候选
  DiarySearchIndex ..> FuzzySearch : 复用 normalizeText
  DiarySearchResult ..> FuzzySearch : 复用 highlightParts
```

### 3.7 与 `fuzzySearch` 的复用边界（重要）

| 能力 | 归属 | 说明 |
|---|---|---|
| 全角半角归一、小写化 | `fuzzySearch.normalizeText` | **唯一真源**，本模块不重写 |
| 相似度分档（1000/900/…/460/400） | `fuzzySearch.rankCandidates` | 通过 `fieldHitScore(q, text) = rankCandidates(q,[text])[0]?.score ?? 0` 间接复用；不复制 `hitTier` 逻辑 |
| 多词高亮 + 中文字符级兜底 | `fuzzySearch.highlightParts` | `highlightField()` 直接委托，保证「能搜到就高亮」 |
| 截断到 5 条候选的 `suggest` | 本次**不用** | 搜索结果页走自己的分页（20/页）；既有顶部下拉 5 条建议**保留不删**，作为即时反馈（见 §6.1） |
| 字段权重 / 短语 / 次数 / 新近度 | `diarySearch.ts` 新增 | fuzzySearch 完全没有这些维度 |

---

## 4. 查询解析规则

### 4.1 内联语法（`parseInlineQuery`）

输入为搜索框 `committedText`。从左到右扫描，支持 ASCII 双引号 `"..."`（同时兼容中文弯引号 `“…”` 提升本地体验）：

1. **引号短语**：进入引号后直到下一个同类引号（或中文右引号）为止，整体作为一个 `phrase`；内部空格不拆词。
2. **排除词**：非引号 token 以 `-` 开头且长度 > 1（`-` 后还有内容）→ 去掉 `-` 后作为 `exclude`。
3. **普通词**：其余 token 按空白切分，逐词 `normalizeText`。
4. **未闭合引号**：丢弃从引号开始到末尾的内容，并置 `malformed = true`。**绝不抛错、绝不把半截当全量查询**。
5. **空 token / 纯 `-`**：直接丢弃；`"-"` 单独出现不产生任何条件。
6. 所有产出去重保序（先按出现顺序）。

示例：

| 输入 | keywords | phrases | exclude | malformed |
|---|---|---|---|---|
| `周末 爬山 -加班` | `['周末','爬山']` | `[]` | `['加班']` | false |
| `海边 "日落 沙滩"` | `['海边']` | `['日落 沙滩']` | `[]` | false |
| `"未闭合` | `[]` | `[]` | `[]` | true |
| `日记 - -加班` | `['日记']` | `[]` | `['加班']` | false |

### 4.2 合并规则（`resolveQuery`）

**结构化控件是权威来源**，内联语法只贡献「关键词 / 短语 / 排除词」三类文本条件，永不改写 scope / logic / sort / tags / date：

| 字段 | 来源与合并 |
|---|---|
| `keywords` | `parseInlineQuery(inlineText).keywords`；无独立面板关键词输入框（避免双真源），`diary.searchKeywords` 仅作搜索框标签/aria-label |
| `phrases` | `parseInlineQuery(inlineText).phrases` |
| `exclude` | `dedupe([...inline.exclude, ...parseInlineQuery(excludeText).keywords])`（面板「排除关键词」输入框也支持空格分词） |
| `scope` | 面板下拉，直接取值；默认 `'all'` |
| `logic` | 面板单选，直接取值；默认 `'AND'` |
| `sort` | 面板单选，直接取值；默认 `'relevance'` |
| `tags` | 面板多选，经 `normalizeTags()`；默认 `[]` |
| `dateFrom/dateTo` | 面板 date 输入；`''` 视为 `undefined` |
| `malformed` | 内联解析结果如实透传 |

优先级：用户在面板明确设置的控件值 > 默认值；内联语法与面板**等价且互补**（`-加班` 与面板排除框填 `加班` 结果相同）。

### 4.3 无效查询判定（`hasEffectiveCondition`）

返回 `true` 当且仅当满足以下任一：
- `keywords.length > 0`
- `phrases.length > 0`
- `tags.length > 0`
- `dateFrom` 或 `dateTo` 存在

否则（纯空白、仅 `-`、仅未闭合引号、仅选了 scope/logic/sort 但无文本/标签/日期）→ **无有效检索条件**。UI 展示空态提示 `diary.searchNoResultHint`，**不返回全量、不报错**。

注意：`exclude` 单独存在**不算**有效条件（排除词是过滤器，不是检索意图）。

---

## 5. 关键算法（全部纯函数，可测试）

### 5.1 常量（登记硬编码清单）

```ts
SEARCH_DEBOUNCE_MS = 280;        // 落在 PRD 250–300 区间
PAGE_SIZE = 20;                  // 主理人裁决
SNIPPET_RADIUS = 72;             // 命中前后各 72 字
SNIPPET_MAX_LEN = 180;
COUNT_BONUS_PER_HIT = 50;        // 每次 +5%（basis 1000）
COUNT_BONUS_CAP_HITS = 4;        // 最多 +20%
OR_MATCH_BONUS = 20000;          // OR 模式每多命中一个词的固定加分
WEIGHT = { title: 1300, content: 1000, tags: 1500 };
PHRASE_BONUS = 1300;             // +30%
RECENCY = { d7: 1100, d30: 1075, d90: 1050, d365: 1025, else: 1000 };
```

### 5.2 索引构建（`buildSearchIndex`）

1. 遍历 `entries`，对每篇用 `normalizeText` 得到 `titleNorm / contentNorm`，用 `normalizeTags(tags)` → 再 `normalizeText` 得到 `tagsNorm`。
2. **字符倒排**：把 `titleNorm + contentNorm + tagsNorm.join('')` 的每个**唯一字符**（去重，避免长文重复计数）对应的 id 加入 `charPostings[ch]`；同时按字段分别写入 `fieldPostings[field][ch]`。
3. **词倒排**：用 `tokenize` 口径（`[a-z0-9]+`）切出 ASCII 词写入 `tokenPostings[token]`；CJK 仍靠字符倒排。
4. **标签倒排**：每个 `tagsNorm[i]` 写入 `tagPostings[tag]`；同时汇总 `allTags` 去重排序。
5. `version = 1`；`source` 保存传入数组引用，供 UI 以 `index.source === entries` 判断是否需要重建。

> 复杂度 O(总字符数)，一次性；后续查询只读索引。

### 5.3 候选预筛（保证不漏）

对每个检索词 `t`：
- 取 `t` 的所有唯一字符，在**允许的字段**的 `fieldPostings` 上做**交集**（即：候选必须含有 `t` 的全部字符）。
- 这是所有子序列 / 反向子序列 / 无序子集匹配的**超集**，因此绝不会因为预筛漏掉 `rankCandidates` 能命中的条目。
- 多词之间按 `logic` 做并集（OR）或交集（AND）得到候选 id 集合。
- 标签筛选与日期范围在候选集上进一步过滤（见 5.4）。
- 若 `t` 含 CJK 且长度 ≥ 2，可用 `tokenPostings` 做短语的快速预筛，但**不得**据此排除字符交集候选项。

### 5.4 过滤链（顺序：便宜 → 昂贵）

| 步骤 | 规则 |
|---|---|
| F1 范围 | `scope='title'` 只看 title；`'content'` 只看 content；`'tags'` 只看 tags；`'all'` 看三者。**命中徽标也只来自这些字段** |
| F2 标签 | `query.tags.length>0` 时，条目 `tagsNorm` 与筛选标签**任一命中（OR）**即保留；`TAGS_ENABLED=false` 时该步跳过 |
| F3 日期 | `date >= dateFrom && date <= dateTo`（`YYYY-MM-DD` 字符串比较即字典序等价），空端不限制 |
| F4 排除 | 任一 `exclude` 词在 **title/content/tags 三者任一**中 `fieldHitScore > 0` → 整条丢弃（排除是全字段的，与 scope 无关，符合用户直觉） |
| F5 关键词逻辑 | AND：每个 `keyword` 与每个 `phrase` 都必须在允许字段命中；OR：至少一个 `keyword` 或 `phrase` 命中。两模式都必须满足 F1–F4 |

> 短语 `phrase` 的「精确连续」由 `fieldHitScore` 的 `tier >= 700`（子串连续）或 `tier === 1000/900` 判定——因为 `rankCandidates` 对连续子串给 700 档，子序列给 ≤600 档，天然区分。

### 5.5 评分公式（整数定点，杜绝浮点抖动）

所有系数用 **basis 1000** 的定点整数，且**每乘一次立即 `Math.round(n * factor / 1000)`**，把数值量级始终压在安全整数内：

```
fieldHitScore(t, text) = rankCandidates(t, [text])[0]?.score ?? 0   // 整数，来自 fuzzySearch

scoreTermField(t, field, isPhrase, hitCount):
    s = fieldHitScore(t, textOf(field))
    if s <= 0 return 0
    s = round(s * WEIGHT[field] / 1000)                 // title 1.3 / content 1.0 / tags 1.5
    if isPhrase: s = round(s * PHRASE_BONUS / 1000)     // +30%
    s = round(s * (1000 + min(hitCount-1, CAP)*50) / 1000)  // 同字段第 2 次起 +5%，封顶 +20%
    return s

termScore(t) = max over allowed fields of scoreTermField(...)   // 取最佳字段

AND: textScore = Σ over all terms of termScore(t)
OR : textScore = max(termScore) + (matchedTermCount - 1) * OR_MATCH_BONUS

recencyFactor: 仅 sort='relevance' 时生效
    days = daysBetween(today, entry.date)   // 本地时区，today 注入
    days<=7→1100, <=30→1075, <=90→1050, <=365→1025, else→1000

finalScore = round(textScore * recencyFactor / 1000)
```

**确定性保证**：
- 全部整数运算 + `Math.round`，同一输入永不因浮点累积产生不同结果；
- `today` 作为显式入参注入，QA 可固定为 `'2026-12-21'`；测试里 `date` 用固定值；
- 排序 tie-break 固定为：`score desc → date desc → created_at desc → title asc → id asc`，任何同分都有唯一顺序。

**排序覆盖**：`sort='newest'` 直接按 `date desc`（次级 `created_at desc`）排；`'oldest'` 按 `date asc`；两者**仍计算 `score`** 供卡片展示相关度徽标，但不参与排序。

### 5.6 片段提取（`extractSnippet`）

1. 在**原文**（非归一化串）上用 `original.toLowerCase().indexOf(needle)` 找每个 term 的命中位置——与 `highlightParts` 完全同口径，避免归一化改变长度导致偏移错位。
2. 对每个命中位置 `p` 生成窗口 `[max(0, p - RADIUS), min(len, p + RADIUS + term.length)]`。
3. 选择**窗口内不同 term 命中数最多**的窗口；并列时取**最早**的 `p`（确定性）。
4. 截断到 `MAX_LEN`：优先保留命中点居中；两端加 `…` 前缀/后缀。
5. `parts = highlightField(raw, terms)`（委托 `highlightParts`），`offset = 窗口起始`。
6. `title` / `tags` 字段不做窗口截断，直接整串高亮，`offset = 0`。

### 5.7 分页与返回

- `searchDiaries` 先算全量 `results[]`（按 §5.5 排序），再按 `page`（默认 1）、`pageSize`（默认 20）切出 `items`。
- 返回 `{ total, items, hasMore: page*pageSize < total, nextPage: page+1 }`。
- **条件变化时 page 重置为 1**；点击「加载更多」时 `page = nextPage`，列表追加而非替换（保留滚动位置）。

---

## 6. UI 组件结构（DiaryView 内组织）

### 6.1 结构树

```
DiaryView
├─ 身份下拉 / 空状态（既有，不动）
├─ DiarySearchBar（新，常驻）
│   ├─ 主输入框（绑定 searchText，ref=searchInputRef）
│   ├─ 清空按钮（常驻可见，快捷键之外的保底）
│   ├─ 历史下拉（historyOpen；点选回填 committedText；单删/清空）
│   └─ 高级搜索切换按钮
├─ DiaryAdvancedPanel（新，默认收起）
│   ├─ 范围 select（scope）
│   ├─ 关键词逻辑 radio（logic）
│   ├─ 排除关键词 input（excludeText）
│   ├─ 日期 from/to（dateFrom/dateTo）
│   ├─ 时间快捷 chip 行（今天/昨天/近7/近30/本月/今年）
│   ├─ 标签多选（基于 index.allTags，TAGS_ENABLED 控制显隐）
│   └─ 排序 select（sort）
├─ DiaryFilterChips（新，条件变化时显示）
│   └─ 每个启用条件一个 chip（单删）+「清空全部条件」
├─ DiaryResultList（新，替代/并存于原列表）
│   ├─ 结果计数 diary.searchResultCount
│   ├─ 结果卡片 × N：日期/标题/命中徽标/片段高亮/相关标签/相关度
│   ├─ 加载态 diary.searchLoading（searchText !== committedText 的防抖窗口）
│   ├─ 空态 diary.searchNoResult (+ Hint)
│   └─ 「加载更多」按钮（hasMore）
└─ DiaryEditor（既有，扩展）
    ├─ 既有字段（date/title/content/allowAi/visibleRoleIds）
    └─ TagInput（新）：回车/逗号提交 chip、单个删除、上限提示
```

**既有顶部 5 条建议下拉（`suggest`）保留**：作为输入即时反馈；确认提交（防抖后）才切换为卡片式结果列表。两者共用一个 `searchText`，不冲突——下拉在上方浮层，卡片列表在下方文档流。若产品要求极简，可在 `committedText` 非空时隐藏下拉（建议保留，零风险）。

### 6.2 关键 state / ref 清单

**State**
| 名称 | 类型 | 初值 | 说明 |
|---|---|---|---|
| `searchText` | string | `''` | 输入框即时值（替代原 `query` 的输入职责） |
| `committedText` | string | `''` | 防抖 280ms 后提交值，驱动搜索 |
| `scope` | SearchScope | `'all'` | |
| `logic` | SearchLogic | `'AND'` | |
| `excludeText` | string | `''` | |
| `dateFrom` / `dateTo` | string | `''` | |
| `activeQuick` | string \| null | `null` | 当前快捷 chip；手动改 date 输入则清空 |
| `selectedTags` | string[] | `[]` | 标签筛选（OR） |
| `sort` | SearchSort | `'relevance'` | |
| `advancedOpen` | boolean | `false` | 默认收起 |
| `historyOpen` | boolean | `false` | |
| `history` | string[] | `loadHistory()` | |
| `page` | number | `1` | 当前加载页数 |
| `entries` | DiaryEntry[] | `[]` | 既有 |
| `editor` | EditorState \| null | `null` | 扩展 `tags: string[]` |
| `notice` | string | `''` | 既有 |

**Ref**
| 名称 | 类型 | 用途 |
|---|---|---|
| `listRef` | `HTMLDivElement` | 既有；既有锚点滚动 + 记录/恢复 `scrollTop` |
| `searchInputRef` | `HTMLInputElement` | 聚焦快捷键 |
| `panelRef` | `HTMLDivElement` | Escape 作用域 / 外点关闭 |
| `scrollTopRef` | number | `jumpTo` 前记录，返回列表时恢复 |
| `pendingJumpIdRef` | string \| null | 打开编辑态后待定位的日记 id |

**派生（useMemo）**
```ts
const index = useMemo(() => buildSearchIndex(entries), [entries]);
const query = useMemo(() => resolveQuery({ inlineText: committedText, excludeText, scope, logic, sort, tags: selectedTags, dateFrom, dateTo }), [...]);
const isValid = useMemo(() => hasEffectiveCondition(query), [query]);
const result = useMemo(() => isValid ? searchDiaries(index, query, { today: localToday(), page }) : EMPTY_PAGE, [index, query, page]);
```

### 6.3 键盘事件（避开输入冲突）

在 `useEffect` 内挂 `document.addEventListener('keydown', handler)`，卸载移除；**优先级**：编辑器开启时不处理任何快捷键（避免打断写作）。

| 键位 | 行为 | 冲突规避说明 |
|---|---|---|
| `Ctrl/Cmd + Shift + F` | 聚焦搜索框并 `select()` | 组合键，不是打字键；项目无 accelerator 注册（已勘察），Electron 层无冲突 |
| `Ctrl/Cmd + Shift + X` | 清空全部条件（含搜索框、面板、chips、page=1） | 组合键；清空按钮常驻可见可点，快捷键只是增强 |
| `Escape` | 先关历史下拉 → 再关高级面板；`stopPropagation()`（仅当本次确实关闭了某层） | 单键但**只做关闭、不拦截输入**；编辑器开启时跳过；与站内其他 Escape 处理器通过"实际关闭才 stopPropagation"共存 |

**禁止**：`/` 聚焦、`Ctrl/Cmd+K` 等会拦截正常输入的单键方案；输入框内 `/` 必须原样输入。

### 6.4 交互细节

- **防抖**：`searchText` 变化 → 清 timer → 280ms 后置 `committedText`；`page` 同步重置 1。
- **历史**：仅在 `committedText` 非空且防抖稳定后 `pushHistory(committedText)`（避免逐字污染）；下拉点选回填 `searchText` + 立即提交。
- **点击结果**：`scrollTopRef.current = listRef.current?.scrollTop ?? 0` → 找 `[data-diary-id]` 锚点 → `setEditor({...entry, tags: entry.tags ?? []})` → `setTimeout(() => { anchor.scrollIntoView({block:'center'}); flashElement(anchor, 'setting-flash'); textarea 按 primary.offset 估算行号 → setSelectionRange + focus + scrollTop }, 30)`。
- **textarea 定位**：`primary.offset > 0` 时按 `content.slice(0, offset).split('\n').length` 估行号，配合 `textarea.scrollTop = (lineIndex - 3) * lineHeight`；**不承诺字符级精度**，失败时至少保证「卡片片段已展示 + 编辑态已打开 + 锚点已滚动」。
- **返回列表**：`setEditor(null)` 后 `useLayoutEffect` 恢复 `listRef.current.scrollTop = scrollTopRef.current`；搜索条件不清空。
- **增删改同步**：`onDiaryChanged → loadEntries → entries 变化 → index 自动重建`；无需手动维护索引。
- **加载/空态**：`searchText !== committedText` 显示 `diary.searchLoading`；`isValid && result.total === 0` 显示双行空态；`!isValid` 显示 `diary.searchNoResultHint`。

### 6.5 CSS 约束

- 新增类统一 `.diary-search-*` / `.diary-result-*` / `.diary-chip-*` / `.diary-tag-*` 前缀，追加在 7638–7907 区间之后。
- 只用既有变量：`var(--color-text)`、`var(--color-text-secondary)`、`var(--color-border)`、`var(--color-bg)`、`var(--input-bg)`、`var(--input-fg)`、`var(--color-primary)`。**零新增硬编码色值**，否则 14 主题适配失败。
- 高亮 `<mark>` 沿用现有搜索建议的样式口径；新增 `.diary-result-mark` 只改 padding/圆角等无颜色属性。
- 面板 `max-height` + `overflow-y:auto`，窄窗不溢出；不在 `position:fixed` 层叠抽屉（沿用 v3.0.23 教训）。

---

## 7. 实现顺序与任务列表

> 5 个任务，依赖尽量浅；T02 与 T04 可在 T01 后并行；T03 以本文签名为契约可与 T02 并行开发、集成时对齐。

### T01 · 数据契约与标签落盘链路（P0，无依赖）
- 文件：`src/types.ts`、`src/utils/diaryTags.ts`（新建）、`electron/diary.ts`、`src/ipc.ts`
- 要点：`DiaryEntry.tags?`；`normalizeTags()` 单一真源 + `TAGS_ENABLED`；`DiaryCreateParams`/`DiaryPatch` 加字段；`createDiary`/`updateDiary` 白名单分支；`ipc.ts` 仅补 `diaryCreate` 内联类型的一行。
- 验收：新建带 tags 的日记后读回 tags 已归一化；旧日记无 tags 时 `normalizeTags(undefined) === []`；`diaryUpdate` patch 只认白名单，不在白名单的字段不被写入。

### T02 · 搜索核心纯函数 + 行为闸门（P0，依赖 T01）
- 文件：`src/utils/diarySearch.ts`（新建）、`src/utils/diarySearchHistory.ts`（新建）、`scripts/verify-diary-search.mjs`（新建）、`package.json`
- 要点：§3–§5 全部签名与算法；`highlightField` 委托 fuzzySearch；历史 storage 注入；verify 脚本真转译执行。
- 验收：`node scripts/verify-diary-search.mjs` 全绿；故意改坏一个权重后 BREAK 断言变红（自证）。

### T03 · 日记页搜索 UI / 编辑器标签 / 样式（P0，依赖 T01、T02）
- 文件：`src/components/DiaryView.tsx`、`src/styles/index.css`、`src/components/GuideView.tsx`
- 要点：§6 全部结构、state/ref、键盘、防抖、历史、分页、定位与返回保留；编辑器 TagInput；`save()` 两处传 tags；所有文案走 `t()`。
- 验收：`verify:diary-i18n-10` 的「无裸中文」项通过；焦点/清空/关闭三快捷键可用且不影响打字；不碰光标链路文件。

### T04 · i18n 10 处文案同步（P0，依赖 T01；可与 T02/T03 并行）
- 文件：`src/i18n/translations.ts`、`src/i18n/locales/{de,es,fr,ja,ko,pt,ru,zh-Hant}.json`、`scripts/verify-diary-i18n-10.mjs`（仅验证，通常无需改）
- 要点：§8 的 ~34 键 × 10 处；`{count}` 占位符一致、无空值。
- 验收：`verify:i18n`、`verify:i18n-coverage`、`verify:diary-i18n-10` 全绿（脚本自动从 zh 枚举键，新增键会自动纳入检查）。

### T05 · 文档同步与全量回归（P1，依赖 T02、T03、T04）
- 文件：`使用说明.md`、`硬编码清单.md`、`README.md`、`版本更新记录.md`、`docs/arch-diary-search-upgrade.md`（本文）
- 要点：常量登记（PAGE_SIZE=20、DEBOUNCE=280、SNIPPET_RADIUS=72、权重表、历史键/上限、标签上限）；版本记录**追加新段**不动已发版段；跑全量 verify。
- 验收：既有 40+ verify 脚本无新增红项；`verify:flash-unify`/`verify:flash-single-3026` 证明未引入新动画。

```mermaid
graph LR
  T01["T01 数据契约与标签落盘"] --> T02["T02 搜索核心纯函数"]
  T01 --> T04["T04 i18n 10 处同步"]
  T01 --> T03["T03 日记页 UI"]
  T02 -.接口契约可并行.-> T03
  T02 --> T05["T05 文档与回归"]
  T03 --> T05
  T04 --> T05
  style T01 fill:#fee2e2,stroke:#ef4444
  style T02 fill:#dbeafe,stroke:#3b82f6
  style T03 fill:#dbeafe,stroke:#3b82f6
  style T04 fill:#dcfce7,stroke:#22c55e
  style T05 fill:#fef3c7,stroke:#f59e0b
```

---

## 8. i18n 键最终清单（10 处同步）

沿用 PRD §⑤ 的全部 46 个键，并补充 1 个 `diary.searchInlineHint`（内联语法提示），最终确认 **47 个键**。键名与中文文案：

| # | key | 中文文案 |
|---|---|---|
| 1 | `diary.searchScope` | 搜索范围 |
| 2 | `diary.searchScopeAll` | 全部内容 |
| 3 | `diary.searchScopeTitle` | 仅标题 |
| 4 | `diary.searchScopeContent` | 仅正文 |
| 5 | `diary.searchScopeTags` | 仅标签 |
| 6 | `diary.advancedSearch` | 高级搜索 |
| 7 | `diary.advancedSearchOpen` | 展开高级搜索 |
| 8 | `diary.advancedSearchClose` | 收起高级搜索 |
| 9 | `diary.searchKeywords` | 关键词 |
| 10 | `diary.searchExclude` | 排除关键词 |
| 11 | `diary.searchLogic` | 关键词关系 |
| 12 | `diary.searchLogicAnd` | 且（AND） |
| 13 | `diary.searchLogicOr` | 或（OR） |
| 14 | `diary.searchDateFrom` | 开始日期 |
| 15 | `diary.searchDateTo` | 结束日期 |
| 16 | `diary.searchTimeQuick` | 快捷时间 |
| 17 | `diary.searchTimeToday` | 今天 |
| 18 | `diary.searchTimeYesterday` | 昨天 |
| 19 | `diary.searchTime7d` | 近 7 天 |
| 20 | `diary.searchTime30d` | 近 30 天 |
| 21 | `diary.searchTimeMonth` | 本月 |
| 22 | `diary.searchTimeYear` | 今年 |
| 23 | `diary.searchSort` | 排序 |
| 24 | `diary.searchSortRelevance` | 按相关度 |
| 25 | `diary.searchSortNewest` | 最新优先 |
| 26 | `diary.searchSortOldest` | 最早优先 |
| 27 | `diary.tags` | 标签 |
| 28 | `diary.tagsPlaceholder` | 输入标签后回车 |
| 29 | `diary.tagsHint` | 最多 10 个标签，回车或逗号添加 |
| 30 | `diary.tagFilter` | 按标签筛选 |
| 31 | `diary.searchResultCount` | 共找到 {count} 篇日记 |
| 32 | `diary.searchNoResult` | 没有找到匹配的日记 |
| 33 | `diary.searchNoResultHint` | 试试更换关键词或放宽筛选条件 |
| 34 | `diary.searchLoading` | 搜索中… |
| 35 | `diary.searchHitTitle` | 标题命中 |
| 36 | `diary.searchHitContent` | 正文命中 |
| 37 | `diary.searchHitTags` | 标签命中 |
| 38 | `diary.searchRelevance` | 相关度 |
| 39 | `diary.searchHistory` | 搜索历史 |
| 40 | `diary.searchHistoryClear` | 清空历史 |
| 41 | `diary.searchHistoryRemove` | 删除该历史 |
| 42 | `diary.searchClearAll` | 清空全部条件 |
| 43 | `diary.searchClearOne` | 清除此条件 |
| 44 | `diary.searchShortcutFocus` | 聚焦搜索框 |
| 45 | `diary.searchShortcutClear` | 清空搜索 |
| 46 | `diary.searchShortcutClose` | 关闭面板 |
| 47 | `diary.searchInlineHint` | 支持空格分词、"精确短语"、-排除词 |

> 实际为 **47 个键**（PRD 清单 46 + 补充 1）。数量略超 PRD「~30」的建议，但都是小而明确的 UI 文案，且脚本自动枚举，成本可控。若需压缩，可合并 `advancedSearchOpen/Close` 与 `searchShortcut*`（用 title 属性复用），但**不建议**——保持键名直白更利于 QA 逐项核对。

**同步口径**：
- zh / en 写入 `src/i18n/translations.ts` 的 `zh:` / `en:` 两块（分别约 2071–2107 / 4216–4252 行区间，紧跟现有 `diary.searchPlaceholderCurrent` 之后）。
- 其余 8 语种写入 `src/i18n/locales/*.json`。
- 占位符只有 `{count}`（第 31 键）与 `{name}`（既有键，不改）；**10 处占位符名称必须逐字一致**。
- 除中文原文外，其余 9 处均为对应语种的自然翻译，**不得留空、不得复制中文**。
- `verify-diary-i18n-10.mjs` 从 zh 字典自动枚举 `diary.*` 键并比对 10 处，新增键会被自动覆盖；同时检查 `DiaryView.tsx` 无用户可见裸中文。

---

## 9. 测试策略（给 QA 的建议）

### 9.1 行为级闸门 `verify-diary-search.mjs`

沿用 `scripts/verify-cursor-engine.mjs` 的 `loadTs()` 范式：`typescript.transpileModule` → `new Function('exports','require','module',...)是真跑被测代码**，而非正则匹配源码。`diarySearch.ts` 只 import `fuzzySearch.ts` 与 `diaryTags.ts`，QA 可用 stub 注入或直接让它走真实 require。

**建议断言分组（A–H，目标 ≥ 120 断言）**：

| 组 | 覆盖 |
|---|---|
| A 解析 | 空格分词、引号短语、`-`排除、中英文引号、未闭合引号丢弃、纯 `-`、空串、全角转半角、`malformed` 标记 |
| B 合并 | 面板 exclude 与内联 `-` 合并去重；结构化控件不被内联覆盖；无效查询判定（含"仅 exclude 不算有效"） |
| C 索引 | 字符/词/标签倒排正确性；`scope` 字段级隔离；`allTags` 去重；`source` 引用身份；重建后旧 id 消失 |
| D 过滤 | 四 scope 各自只返回对应字段命中；**标签 OR**（选 A+B 命中任一即入）；日期边界含端点；排除全字段生效；AND/OR 语义 |
| E 评分 | 标签 1.5 > 标题 1.3 > 正文 1.0；短语 +30%；次数 +5% 封顶 +20%；新近度 5 档；OR 多词加分；**整数确定性**（同输入跑两次逐位相等）；固定 `today` |
| F 片段 | 命中前后 72 字上下文；多命中取最相关片段；`offset` 正确；`<mark>` 段与原串拼接还原；中文字符级兜底高亮 |
| G 分页 | 20 条/页；`hasMore`/`nextPage` 正确；同分 tie-break 稳定；`sort=newest/oldest` 不受 score 影响 |
| H 历史 & 标签 | `push/remove/clear` 用 Map 假 storage 断言 ≤20、去重置顶、仅关键词；`normalizeTags` 去空白/去重/限长/上限 10；`TAGS_ENABLED=false` 时标签步骤跳过 |

**BREAK 自证**：至少 3 处故意改坏（如把 `WEIGHT.tags` 改成 1000、把标签 OR 改成 AND、把 `PAGE_SIZE` 改成 10），断言必须变红，证明闸门不是空跑。

### 9.2 变异测试自证

- 对 `normalizeText` 的调用做「替换为恒等函数」变异 → C/E/F 组应大量变红（证明真的复用了归一化）。
- 对 `highlightField` 做「直接返回原串」变异 → F 组变红（证明高亮真的接了 fuzzySearch）。
- 对 `charPostings` 做「只存首个字符」变异 → D 组出现漏结果（证明预筛超集性质被守护）。

### 9.3 需要的 verify 脚本

| 脚本 | 用途 |
|---|---|
| `verify:diary-search`（新增） | 上述 A–H + BREAK |
| `verify:diary-i18n-10`（既有） | 47 键 × 10 处、无空值、占位符一致、DiaryView 无裸中文；自动覆盖新键 |
| `verify:i18n` / `verify:i18n-coverage`（既有） | 全局键集与覆盖率 |
| `verify:diary-layout-v3027`、`verify:diary-ui-3022/3023`（既有） | 编辑态/布局回归，确认新增 UI 不破坏既有布局 |
| `verify:flash-unify` / `verify:flash-single-3026`（既有） | 证明未引入新动画、闪动仍单目标 |
| `verify:cursor-*`（既有全套） | 证明光标链路零改动 |

### 9.4 性能基准造数

- 造 **5000 篇**日记（`date` 跨 2 年、`title` 20 字、`content` 1500 字、每篇 3 个标签），其中 200 篇含目标词。
- 基准：① `buildSearchIndex` 单次 < 200ms；② 单词查询端到端（解析+过滤+评分+分页）< 50ms；③ 多词 AND + 标签 + 日期 < 100ms。
- 断言「第二次查询只读内存」：mock `api.diaryList` 计数器，查询期间调用次数必须为 0。
- 内存：索引结构对 5000 篇的常驻内存做量级记录（不设硬阈值，仅回归对比）。

### 9.5 端到端回归清单

覆盖 PRD §③ 验收映射表九条；重点：中文逐字/双向子序列、全角半角、特殊字符不崩、空查询空态、增删改后索引同步、点击返回条件与滚动位置保留、10 语言切换无溢出、小窗不受影响。

---

## 10. 共享约定与风险

### 10.1 跨文件约定

- **归一化唯一真源**：`normalizeText` 只在 `fuzzySearch.ts`；`normalizeTags` 只在 `diaryTags.ts`；任何文件不得自行 `trim().toLowerCase()` 造第三套口径。
- **IPC 签名**：`diaryUpdate` 是 `Partial<DiaryEntry>`，加 `tags` 到 `DiaryEntry` 后**自动透传**；`diaryCreate` 的内联对象类型需手动补 `tags?`。IPC 实现层（821–832）不改。
- **写入白名单**：`updateDiary` 用 `if (Array.isArray(patch.tags))` 分支，非数组一律忽略（与 `visibleRoleIds` 同口径），避免脏数据落盘。
- **旧数据兼容**：`tags` 缺省一律 `[]`，**不迁移、不回填、不改 `diary.json` 结构**；备份/恢复逻辑无需改动（多一个可选字段天然兼容）。
- **日期口径**：`YYYY-MM-DD` 字符串比较；日期快捷用 `new Date()` 本地方法生成；`today` 作为显式参数注入搜索函数。
- **空态语义**：无有效条件 → 不返回全量；有效但 0 命中 → 显示"没找到"；两者文案不同。
- **动画**：只允许 `flashElement` 的既有闪动；禁止新 rAF/keyframes；不触碰 `animControl` 分组定义（`diary` 分组已存在）。

### 10.2 边界情况

- 用户只输入 exclude（`-加班`）→ 无效查询，空态，不报错。
- 未闭合引号 + 有效词 → 用有效词查询，`malformed=true` 仅供诊断，不提示打扰用户。
- 标签数为 0 但 `scope='tags'` 且有关键词 → 关键词在空标签字段上无命中 → 0 结果（正确）。
- `dateFrom > dateTo` → 视为无效日期范围（该条件忽略或整体无有效条件，二选一，建议**忽略日期条件但仍允许其他条件生效**，并在 chip 上标灰提示）。
- 单标签 > 24 字符或总数 > 10 → `normalizeTags` 静默截断，UI 用 `diary.tagsHint` 提示。
- `content` 含代理对（emoji）→ 片段按 UTF-16 索引切分可能截半个字符；`Array.from` 无法直接用于 indexOf 口径，建议**按 `code unit` 切但避免在中途截断**：窗口边界处若为高位代理则后移一位。这是唯一需要小心的字符编码边界。
- 搜索期间用户继续输入 → 防抖取消上一次 `committedText`，`page` 重置；不出现旧结果闪烁（用 `searchText !== committedText` 显示 loading 遮罩）。

### 10.3 已知风险与规避

| 风险 | 规避 |
|---|---|
| 把 `visibleRoleIds` 误当标签 | 类型注释明确写"AI 可见性，不是标签"；`tagPostings` 只读 `tags`；verify 断言 `visibleRoleIds` 不参与标签筛选 |
| 主进程与渲染进程归一化漂移 | 共用 `diaryTags.ts` 的 `normalizeTags`（已有 `electron → src/utils` runtime import 先例，如 `main.ts` import `parseCustomHeaders`） |
| 中文引号/全角导致偏移错位 | 片段与高亮统一用「原文 `toLowerCase().indexOf(normalized needle)`」口径，与 `highlightParts` 一致 |
| 同分排序不稳定导致测试抖动 | 五级 tie-break 全确定性；`today` 注入 |
| UI 裸中文触发 i18n 闸门 | 所有文案走 `t()`；`verify:diary-i18n-10` 的 D 组会逐行扫描 |
| 新 UI 遮挡 / 溢出 / 主题不可读 | 只用主题变量；面板 `max-height + overflow-y:auto`；跑 `verify:diary-layout-v3027` |
| 误碰光标链路 | 文件红线清单（§2.3）；提交前跑 `verify:cursor-*` 全套 |
| 顶部 5 条建议与卡片列表双重 UI 混乱 | 浮层 vs 文档流分离；建议只在 `committedText` 为空时显示下拉，提交后卡片列表接管（二选一，实现时取此策略） |

### 10.4 降级开关使用说明（不实现，仅留结构）

`TAGS_ENABLED = false` 时：编辑器 TagInput 不渲染、高级面板「仅标签」范围与「按标签筛选」不渲染、结果卡片「相关标签」与 `searchHitTags` 徽标不渲染；搜索其余功能完整可用；i18n 键保留占位（不删键，避免 10 处键集不一致）。一处常量切换即可，无需改动其他文件。

---

## 附：程序调用流（Mermaid 时序图）

```mermaid
sequenceDiagram
  actor U as 用户
  participant V as DiaryView
  participant S as diarySearch.ts
  participant F as fuzzySearch.ts
  participant H as diarySearchHistory
  participant I as ipc.ts
  participant D as electron/diary.ts
  participant FS as 加密 diary.json

  Note over V,D: ① 首次加载 → 建索引
  V->>I: api.diaryList(selfRoleId)
  I->>D: diary:list
  D-->>I: DiaryEntry[]
  I-->>V: entries
  V->>S: buildSearchIndex(entries)
  S->>F: normalizeText (每条 title/content/tags)
  F-->>S: normalized strings
  S-->>V: DiarySearchIndex

  Note over U,V: ② 搜索
  U->>V: 输入 "周末 爬山 -加班"
  V->>V: setSearchText + debounce 280ms
  V->>V: setCommittedText → page=1
  V->>S: resolveQuery(inlineText, 面板控件)
  S->>S: parseInlineQuery → DiarySearchQuery
  V->>S: hasEffectiveCondition(query)
  S-->>V: true
  V->>S: searchDiaries(index, query, {today, page=1})
  S->>S: 候选预筛 → 过滤链 → 评分 → 排序 → 分页
  S->>F: rankCandidates (逐词逐字段打分)
  F-->>S: 分档得分
  S->>F: highlightParts (片段高亮)
  F-->>S: HighlightSegment[]
  S-->>V: DiarySearchPage (total, items[20], hasMore)
  V->>H: pushHistory(committedText)
  H-->>V: 更新后历史
  V-->>U: 结果卡片 + 徽标 + 高亮片段 + 计数

  Note over U,V: ③ 点击结果 → 打开编辑态并定位
  U->>V: 点击卡片
  V->>V: scrollTopRef = listRef.scrollTop
  V->>V: setEditor({...entry, tags: entry.tags ?? []})
  V->>V: setTimeout 30ms → scrollIntoView(锚点)
  V->>V: flashElement(锚点,'setting-flash')
  V->>V: textarea.setSelectionRange + 估算 scrollTop

  Note over U,FS: ④ 写路径：标签落盘
  U->>V: TagInput 输入标签 → 保存
  V->>S: normalizeTags(editor.tags)
  S-->>V: 归一化标签[]
  V->>I: api.diaryUpdate(id, {..., tags})
  I->>D: diary:update(id, patch)
  D->>S: normalizeTags(patch.tags)
  D->>FS: save() → AES-256-GCM 写 diary.json
  FS-->>D: ok
  D-->>I: 更新后 DiaryEntry
  I-->>V: entry
  V->>I: api.diaryList → loadEntries
  V->>S: buildSearchIndex(新 entries) → 索引同步
```

---

**设计完毕。** 交付给工程师：本文 §7 任务列表（T01→T05）+ §3 接口签名 + §5 算法；交付给 QA：§9 测试策略。架构师在集成阶段负责接口对齐答疑，不参与具体编码。
