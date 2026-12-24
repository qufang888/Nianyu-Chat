# PRD：面板弹出/收回线性动画补齐与多 Bug 修复

**项目**：念语 (Nianyu-Chat) Electron + React + TypeScript + Vite AI 聊天客户端  
**版本**：本地 3.0.49 / GitHub v3.0.37  
**文档类型**：增量 PRD（仅描述变更部分，不重述全量功能）  
**编写人**：产品经理 Alice  
**语言**：中文

---

## 1. 产品目标

| 序号 | 目标 | 衡量标准 |
|------|------|----------|
| G1 | 全软件所有弹出/收回面板统一具备线性显示/隐藏动画（translate/opacity 淡入淡出或滑入滑出，线性缓动，非弹跳） | 用户切换聊天、打开设置/菜单/下拉时，面板无瞬间出现/消失，均有 0.15s~0.16s 线性过渡 |
| G2 | 设置内动画总开关（三档：all-on/all-off/custom）能统一控制所有新增面板动画，支持分组独立开关 | 在自定义档下关闭任一分组，对应面板动画失效；all-off 下全部动画停止 |
| G3 | 修复底部「回到底部」气泡在切换聊天后闪现（约一帧）的 bug | 进入已贴底聊天时，气泡不出现，按钮组正常弹出 |
| G4 | 修复搜索历史单条删除：点叉不填词、正确删除单条 | 点击删除按钮后，该条从历史中移除，搜索框内容不变 |
| G5 | 搜索历史删除态扩展：普通态（最近 5 条）也能单条删除，不再仅限详情态 | 普通态下每条历史右侧显示叉按钮，点击即删除 |
| G6 | 保持现有拖动延迟不变 | 拖拽交互的响应时长与现行行为一致，不做任何改动 |
| G7 | 发版前完成收尾铁律检查 | 使用说明、README、i18n、小窗、可访问性、设置索引等全部验证通过 |

---

## 2. 用户故事

1. 作为聊天用户，我切换会话时，不希望看到「回到底部」气泡闪现一帧又消失，期望进入聊天界面时直接处于底部贴底状态。
2. 作为设置用户，我打开设置搜索框查看最近搜索历史时，希望在普通态（最近 5 条）也能直接点叉删除单条，而不必先进入详情态。
3. 作为搜索历史用户，我点击历史条目的叉按钮，期望只删除该条记录，不要把词填进搜索框。
4. 作为动画敏感用户，我希望所有弹出/收回面板（菜单、下拉、搜索建议、设置历史面板等）都有统一的线性淡入淡出/滑入滑出动画，且能被设置里的动画开关统一控制。
5. 作为拖拽重度用户，我期望拖拽延迟保持现有优化效果，不因本次动画补齐而退化。

---

## 3. 命名与术语定义

| 术语 | 定义 | 适用场景 |
|------|------|----------|
| 弹出面板 | 由用户操作触发、从元素外部「弹出」的临时层，带 `popupLinearIn` 入场动画 + `popupLinearOut` 退场动画 | 右键菜单、下拉选择、搜索建议、设置搜索历史面板、模型选择器等 |
| 手风琴面板 | 纵向展开/折叠的内容区，基态隐藏，展开时下推内容 | 高级设置折叠区（`.advanced-body`）、聊天折叠条（`.msg-collapse-bar`） |
| 折叠面板 | 与手风琴面板同义，本 PRD 统一使用「弹出面板」作为统称，不再区分手风琴/折叠 | — |
| 线性动画 | `popupLinearIn` / `popupLinearOut` 关键帧动画：opacity 0↔1 + translateY(-6px)↔none，`linear` 缓动，0.15s~0.16s | 所有新增动画的统一标准 |
| 动画三档 | `all-on`（全部开启，默认）`all-off`（全部关闭）`custom`（自定义分组开关） | 设置 → 动画控制 |
| 动画分组 | `animControl.ts` 中的 `ANIM_GROUPS` 定义，共 16 个分组（panel/ctxmenu/toast/bubble/loading/progress/queue/floatball/splash/cursor/banner/theme/scrollbar/search/tutorial/stats/diary/bubble-flash/character） | 新增面板动画需登记进相应分组，便于独立开关 |

---

## 4. 需求池（优先级：P0=必须，P1=应该，P2=可选）

| ID | 需求描述 | 优先级 | 验收标准 |
|----|----------|--------|----------|
| R1 | 定位并补齐所有缺少弹出/收回线性动画的面板 | P0 | 每个已识别的面板在显示时播放 `popupLinearIn`，隐藏时播放 `popupLinearOut` |
| R2 | 新增动画统一并入 `animControl.ts` 动画门控系统 | P0 | 新动画元素加入相应 `ANIM_GROUPS` 分组，三档开关可控制 |
| R3 | 修复「回到底部」气泡闪现 bug | P0 | 切换到已贴底聊天时，`scroll-to-bottom` 按钮不闪现，无单帧显示 |
| R4 | 修复搜索历史单条删除：点叉不填词、正确删除 | P0 | 点击叉按钮后，该条从 localStorage 中移除，搜索框 `value` 不变 |
| R5 | 搜索历史普通态也能单条删除 | P1 | 普通态（最近 5 条）每条右侧显示叉按钮，点击即删除 |
| R6 | 保持拖动延迟不变 | P0 | 拖拽交互的 `dragging` 延迟与现行行为一致，不做任何代码改动 |
| R7 | 收尾铁律：使用说明同步更新 | P1 | `src/components/GuideView.tsx` 与根目录 `使用说明.md` 内容一致 |
| R8 | 收尾铁律：GitHub 介绍同步更新 | P1 | `README.md` 功能描述与实际一致，删除凭空捏造内容 |
| R9 | 收尾铁律：i18n 覆盖检查（10 处键集合一致） | P1 | `translations.ts` zh+en 与 `locales/` 8 个 locale JSON 键集合一致，无缺失、无空值、占位符一致 |
| R10 | 收尾铁律：小窗同步检查 | P1 | 新功能在 `src/components/MiniChat.tsx` 同样生效 |
| R11 | 收尾铁律：新增动画受控检查 | P1 | 新动画能被设置内动画三档开关控制，计入高级动画设置，可独立开关 |
| R12 | 收尾铁律：可访问性检查（WCAG AA，14 套主题） | P1 | 文字与背景配色对比度达 AA 级（≥4.5:1），14 套主题均适配 |
| R13 | 收尾铁律：设置索引同步更新 | P1 | 设置搜索能搜到新增功能，点击可跳转；左侧类别快捷跳转按钮无失效 |

---

## 5. UI 变更点清单（文件 + 组件 + 缺失项）

### 5.1 动画补齐清单

| 文件 | 组件 | 缺失动画位置 | 建议动画 | 动画分组 |
|------|------|-------------|---------|---------|
| `src/components/SearchSuggest.tsx` | 全局搜索候选面板 | 面板弹出/收回（已有 `useRetract`，但需确认 `popupLinearIn/Out` 类已应用） | `popupLinearIn` / `popupLinearOut` | `search` / `ctxmenu` |
| `src/components/SelectMenu.tsx` | 下拉选择面板 | 面板弹出/收回（已有 `useRetract`） | `popupLinearIn` / `popupLinearOut` | `ctxmenu` |
| `src/components/ComboBox.tsx` | 组合框下拉面板 | 面板弹出/收回（已有 `useRetract`） | `popupLinearIn` / `popupLinearOut` | `ctxmenu` |
| `src/components/ChatModelPicker.tsx` | 模型选择器下拉 | 面板弹出/收回 | `popupLinearIn` / `popupLinearOut` | `ctxmenu` |
| `src/components/CtxMenuPortal.tsx` | 右键菜单门户 | 菜单弹出/收回 | `popupLinearIn` / `popupLinearOut` | `ctxmenu` |
| `src/components/ComboBox.tsx` | 设置搜索候选 | 设置搜索历史面板弹出/收回 | `popupLinearIn` / `popupLinearOut` | `search` |
| `src/components/Settings.tsx` | 设置搜索历史面板 | 历史条目列表弹出/收回（已用 `useRetract`） | `popupLinearIn` / `popupLinearOut` | `search` |
| `src/components/ChatWindow.tsx` | 聊天窗口 | 「回到底部」按钮弹出/收回（已有 `scrollBtnPopIn` keyframes） | 需确保与 `popupLinearOut` 对称，避免闪现 | `panel` |
| `src/components/MiniChat.tsx` | 快捷小窗 | 所有弹出/收回面板（小窗与主窗同步） | `popupLinearIn` / `popupLinearOut` | 各对应分组 |

> **注**：上表列出的组件大多已接入 `useRetract`，本 PRD 的核心任务是（1）确认所有面板均使用 `popupLinearIn/Out` 统一动画标准，（2）将新增或遗漏的面板登记进 `animControl.ts` 的 `ANIM_GROUPS`，使其受三档开关控制。

### 5.2 设置搜索历史 UI 变更

| 位置 | 当前行为 | 目标行为 |
|------|---------|---------|
| `Settings.tsx` 搜索历史列表（普通态，最近 5 条） | 仅显示词条，无删除按钮 | 每条右侧显示 `×` 删除按钮，点击删除单条 |
| `Settings.tsx` 搜索历史列表（详情态） | 每条右侧显示 `×` 删除按钮 | 保持不变 |
| `Settings.tsx` 删除按钮点击 | 仅在详情态可用 | 普通态和详情态均可用 |
| `Settings.tsx` 删除时搜索框填词 | 点叉可能触发行 `onClick` 填词 | 叉按钮 `onClick` 必须 `stopPropagation`，不填词 |

### 5.3 聊天底部按钮 UI 变更

| 位置 | 当前行为 | 目标行为 |
|------|---------|---------|
| `ChatWindow.tsx` `scroll-to-bottom` 按钮 | 切换到已贴底聊天时，按钮闪现约一帧 | 进入已贴底聊天时，按钮不显示，无闪现 |
| `ChatWindow.tsx` `scrollBtnGateRef` | 首屏闸门期间程序性滚动不显示按钮 | 闸门逻辑保持，但需确保切换聊天后若已贴底，`showScrollBtn` 保持 false |

---

## 6. 动画门控方案

### 6.1 现有门控机制（保持不变）

- `src/utils/animControl.ts` 定义 `ANIM_GROUPS`（16 个分组）和三档模式（all-on/all-off/custom）
- `isGroupEnabled(settings, groupId)` 是运行时门控入口
- `applyAnimControl(doc, settings, kind)` 将档位应用到 document（`.anim-off` 类或 `data-anim-off` 属性）
- `useRetract` hook 读取 `document.documentElement` 的类名/属性判断是否压缩入动画

### 6.2 新增动画的门控要求

1. **所有新增的面板显示/隐藏动画**必须使用 `popupLinearIn` / `popupLinearOut` 关键帧（或等效的 `transition: opacity/translate` 线性过渡）
2. **每个新增动画元素**必须加入 `animControl.ts` 的某个 `ANIM_GROUPS` 分组的 `selectors` 数组
3. **内联动画**（非 CSS 关键帧，如 `useRetract` 的延迟卸载定时器）必须通过 `isGroupEnabled(settings, groupId)` 门控
4. **分组速度**需加入 `--anim-speed-<groupId>` 变量，支持分组独立调速

### 6.3 建议新增的分组登记

| 分组 id | 新增选择器 | 说明 |
|---------|-----------|------|
| `panel` | 待定位的遗漏面板选择器 | 消息下方按钮组、回到底部按钮等 |
| `search` | 待定位的遗漏搜索面板 | 设置搜索历史、全局搜索建议等 |
| `ctxmenu` | 待定位的遗漏菜单 | 各类下拉/右键菜单 |

> **具体文件 + 组件 + 缺失位置清单**见第 5.1 节，开发时需逐一核对并登记。

---

## 7. 各 Bug 修复目标与验收标准

### 7.1 Bug 1：底部按钮闪现（ChatWindow）

**现象**：在 A 聊天滑到顶部等待「回到底部」气泡弹出，再切到 B 聊天，再切回 A 聊天。A 聊天默认应在底部，不应出现回到底部弹窗；但现象是刚进入 A 聊天界面时，气泡在那个地方出现一下（约一帧，很快）又消失，且气泡下方几个按钮还没弹出来。

**根因（待开发确认）**：切换聊天时 `scrollBtnGateRef` 首屏闸门与 `showScrollBtn` 状态重置的竞态，导致 `scroll-to-bottom` 按钮在首帧被错误显示。

**修复目标**：
- 进入已贴底聊天时，`scroll-to-bottom` 按钮不显示（`showScrollBtn === false`）
- 气泡下方按钮组正常弹出，无延迟或闪现
- 切换聊天后若用户此前未上翻，不触发「回到底部」提示

**验收标准**：
1. 切换到已贴底聊天 → `scroll-to-bottom` 按钮 `visible` 类不添加
2. 切换到非贴底聊天 → 按钮正常显示
3. 手动点击「回到底部」 → 按钮隐藏，恢复贴底跟随

### 7.2 Bug 2：搜索历史单条删除（Settings）

**现象**：点搜索历史条目的叉（X），现象是词反而填进搜索框，历史记录没被删除。

**根因（待开发确认）**：叉按钮的 `onClick` 未正确阻止冒泡，导致父行的 `onClick`（填词逻辑）也被触发；或叉按钮仅在详情态渲染，普通态无删除入口。

**修复目标**：
- 叉按钮点击时 `e.preventDefault()` + `e.stopPropagation()`，不触发父行 `onClick`
- 调用 `removeHistory(term)` 正确从 localStorage 删除单条
- 搜索框 `value` 不变

**验收标准**：
1. 详情态下点叉 → 该条删除，搜索框不填词
2. 普通态下点叉（新增功能，见 R5）→ 该条删除，搜索框不填词
3. 历史记录持久化到 localStorage，刷新后生效

### 7.3 Bug 3：搜索历史删除态扩展（Settings）

**现象**：删除搜索历史只在「详情态」能做，「普通态」无删除按钮。

**修复目标**：
- 普通态（最近 5 条）每条历史右侧显示叉删除按钮
- 点击叉直接删除单条，无需先进入详情态

**验收标准**：
1. 普通态列表每条右侧有叉按钮
2. 点击叉后该条从列表和 localStorage 中移除
3. 列表重新渲染，剩余条目正常显示

---

## 8. 待确认问题（Open Questions）

| 序号 | 问题 | 预期答案来源 |
|------|------|-------------|
| Q1 | 除 `SearchSuggest`/`SelectMenu`/`ComboBox` 外，全软件还有哪些面板缺少 `popupLinearIn/Out` 动画？需逐文件定位 | 开发全量搜索 `useRetract` 使用情况，对比所有 portal/弹出层组件 |
| Q2 | `scroll-to-bottom` 按钮闪现的精确根因是 `scrollBtnGateRef` 时序问题还是 `showScrollBtn` 状态重置问题？ | 开发调试 ChatWindow 切换聊天的状态流转 |
| Q3 | 搜索历史普通态删除按钮的样式（位置、尺寸、hover 态）是否与详情态一致？ | UI 设计确认 |
| Q4 | 新增动画分组是否需要在 `MiniChat.tsx` 小窗中单独注入门禁样式？ | 确认 `applyAnimControl` 在小窗 document 是否已调用 |
| Q5 | 14 套主题中是否有主题的文字/背景对比度不达 WCAG AA？ | 运行 `verify:dye-contrast` 脚本验证 |

---

## 9. 收尾铁律检查项

| 检查项 | 说明 | 涉及文件 | 状态 |
|--------|------|---------|------|
| 使用说明同步更新 | `src/components/GuideView.tsx` 与根目录 `使用说明.md` 内容一致 | GuideView.tsx, 使用说明.md | 待做 |
| GitHub 介绍同步更新 | `README.md` 功能描述与实际一致，删除凭空捏造内容 | README.md | 待做 |
| i18n 覆盖检查 | `translations.ts` zh+en 与 `locales/` 8 个 locale JSON 键集合一致、无缺失、无空值、占位符一致 | translations.ts, locales/*.json | 待做 |
| 小窗同步检查 | 新功能在 `MiniChat.tsx` 同样生效 | MiniChat.tsx | 待做 |
| 新增动画受控检查 | 新动画能被设置内动画三档开关控制，计入高级动画设置，可独立开关 | animControl.ts, Settings.tsx | 待做 |
| 可访问性检查 | 14 套主题文字与背景配色不得过于接近（WCAG AA） | index.css, variables.css, 14 主题文件 | 待做 |
| 自查功能无问题 | 各功能/机制实现无问题，修掉问题，确认无误 | 全部涉及文件 | 待做 |
| 设置索引同步更新 | 设置内索引同步更新，不会出现搜不到或搜到点了没反应；左侧类别快捷跳转按钮无失效 | Settings.tsx SETTING_SEARCH_INDEX | 待做 |

---

## 10. 验收总览

| 验收项 | 验收方法 | 负责人 |
|--------|---------|--------|
| 所有面板有线性显示/隐藏动画 | 逐个打开面板，肉眼确认有 0.15s~0.16s 线性过渡 | QA |
| 动画三档开关控制新动画 | 设置中切换 all-on/all-off/custom，观察对应面板动画是否开关 | QA |
| 底部按钮不闪现 | 切换聊天，确认 `scroll-to-bottom` 按钮不单帧显示 | QA |
| 搜索历史单条删除 | 点叉，确认该条删除且搜索框不填词 | QA |
| 普通态也能删除 | 普通态列表点叉，确认删除成功 | QA |
| 拖动延迟不变 | 拖拽操作，确认延迟与发布版一致 | QA |
| i18n 键集合一致 | 运行 `npm run verify:i18n-coverage` 和 `verify:i18n` | 开发 |
| WCAG AA 对比度 | 运行 `npm run verify:dye-contrast` | 开发 |
| 上传 GitHub | 所有检查通过后，提交代码并推送到 qufang888/Nianyu-Chat | 开发 |

---

**文档结束。** 本 PRD 仅描述增量变更，不重述全量功能。开发时以代码实现为准，遇到歧义按“最小改动、保持现有行为不变”原则处理。