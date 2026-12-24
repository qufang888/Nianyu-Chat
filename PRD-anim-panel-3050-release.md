# PRD：面板弹出/收回线性动画补齐与系统原生样式重绘（3.0.50 正式版增量）

**项目**：念语 (Nianyu-Chat) Electron + React + TypeScript + Vite AI 聊天客户端  
**版本**：本地 3.0.49 → GitHub 3.0.50 正式版（非 beta，tag `v3.0.50`，作者署名「前方」）  
**文档类型**：增量 PRD（仅描述变更部分，不重述全量功能）  
**编写人**：产品经理 Alice  
**语言**：中文  
**依赖前版**：PRD-anim-panel-bugfix.md（3.0.49→3.0.50-beta 已完成：搜索历史单条删除、底部闪现修复、全面板动画补齐）

---

## 1. 产品目标

| 序号 | 目标 | 衡量标准 |
|------|------|----------|
| G1 | 搜索历史删除按钮位置与详情态对齐：普通态（最近 5 条）每条右侧 `×` 按钮须位于最右端，flex 布局，`history-term` 占据剩余空间并 ellipsis 省略，不贴着字 | 普通态下每条历史条目右侧 `×` 按钮与详情态位置一致，位于行最右端 |
| G2 | 搜索历史「详情/收起」按钮仅在历史 **超过 5 条**（`> 5`）时显示；≤5 条时不显示，每条直接显示删除按钮 | `searchHistory.length <= 5` 时「详情/收起」按钮不渲染；>5 时正常显示 |
| G3 | 全软件系统原生表单控件（`<select>`、`<input>` 默认边框/背景、原生下拉箭头、原生 `<button>` 样式等）全部重绘为自定义 UI | 不再出现系统原生下拉箭头、原生输入框默认边框/背景；全部替换为自定义下拉/选择/输入组件 |
| G4 | 新增自定义 UI 适配全部 14 套主题，WCAG AA 对比度 ≥4.5:1 | 运行 `verify:dye-contrast` 通过，14 套主题文字与背景对比度全部达标 |
| G5 | 新增弹出/收回面板具备 `popupLinearIn/Out` 丝滑动效，并入 `animControl.ts` 分组门控（`panel/search/ctxmenu`），受三档开关控制 | 新面板显示/隐藏时有 0.15s~0.16s 线性过渡；设置中动画三档开关可开关 |
| G6 | 红线保持：不动 `ChatWindow.tsx` 底部「回到底部」闪现逻辑；不动拖动延迟代码；不动 `variables.css` 14 套主题变量值 | 上述三处代码在本版本无任何改动，无回归 |
| G7 | 发版目标：全部修好后构建安装包，上传 GitHub 3.0.50 正式版（版本号 `3.0.50`，tag `v3.0.50`，作者「前方」） | 用户确认后上传，非本 PRD 开发阶段事项 |

---

## 2. 用户故事

1. 作为设置用户，我在普通态（最近 5 条）查看搜索历史时，希望每条右侧的 `×` 删除按钮位于行最右端，与详情态位置一致，不贴着搜索词。
2. 作为搜索历史用户，当历史 ≤5 条时，我不希望看到「详情/收起」按钮；只有超过 5 条时才显示，简化操作。
3. 作为主题敏感用户，我希望软件中所有下拉框、输入框、按钮都不再显示系统原生样式，而是与软件整体风格一致的自定义 UI。
4. 作为动画敏感用户，我希望新增的自定义下拉/选择面板弹出/收回时有丝滑的 `popupLinearIn/Out` 动效，且能在设置里的动画三档开关中统一控制。
5. 作为拖拽重度用户，我期望拖拽延迟保持现行优化效果，不因本次 UI 重绘而退化。

---

## 3. 命名与术语定义

| 术语 | 定义 | 适用场景 |
|------|------|----------|
| 系统原生样式 | 浏览器/操作系统默认渲染的表单控件外观，如 `<select>` 原生下拉箭头、`<input>` 默认边框/背景、原生 `<button>` 默认阴影等 | 需全部替换为自定义 UI |
| 自定义下拉/选择组件 | 以 `button` 触发 + 自定义面板（`.select-menu-panel` 等）弹出的替代方案，带 `popupLinearIn/Out` 动效 | 联网搜索搜索源选择、模型选择、各类下拉菜单 |
| `popupLinearIn/Out` | `src/styles/index.css` 已定义的关键帧：`popupLinearIn`（0.16s linear，translateY(-6px)→none，opacity 0→1），`popupLinearOut`（0.15s linear forwards，对称收回） | 所有新增弹出/收回面板的统一动画标准 |
| 动画三档 | `all-on`（全部开启，默认）`all-off`（全部关闭）`custom`（自定义分组开关） | 设置 → 动画控制 |
| 动画分组 | `animControl.ts` 中的 `ANIM_GROUPS` 定义，`panel`/`search`/`ctxmenu` 等分组，新增面板动画需登记进相应分组 | 新动画受三档开关与分组独立开关控制 |
| `history-detail-row` | 详情态下搜索历史条目的 flex 布局类，`history-term` 占剩余空间、`history-remove-btn` 靠右 | 详情态现有，普通态需同步应用 |
| `history-remove-btn` | 搜索历史条目右侧的 `×` 删除按钮 | 普通态与详情态均需渲染，位置保持一致 |

---

## 4. 需求池（优先级：P0=必须，P1=应该，P2=可选）

| ID | 需求描述 | 优先级 | 验收标准 |
|----|----------|--------|----------|
| R1 | Settings.tsx 搜索历史普通态删除按钮位置修正：`history-term` 占剩余空间并 ellipsis，`×` 按钮位于行最右端，与详情态 `history-detail-row` flex 布局一致 | P0 | 普通态下每条历史右侧 `×` 按钮与详情态位置一致；长词被 ellipsis 省略，不挤压按钮区 |
| R2 | Settings.tsx 搜索历史「详情/收起」按钮显示条件改为 `searchHistory.length > 5`；≤5 条时不显示 | P0 | `searchHistory.length <= 5` 时不渲染「详情/收起」按钮；>5 时正常显示；普通态每条直接显示删除按钮 |
| R3 | 全量排查系统原生表单控件：定位所有仍使用 `<select>`、`<input>` 默认样式、`<button>` 原生样式的组件 | P0 | 输出全量清单（文件 + 行号 + 控件类型），无遗漏 |
| R4 | 系统原生样式重绘：将原生 `<select>`/`<input>` 替换为自定义下拉/选择/输入组件，适配 14 套主题，WCAG AA ≥4.5:1 | P0 | 重绘后不再出现系统原生下拉箭头、原生输入框默认边框/背景；14 套主题对比度达标 |
| R5 | 新增弹出/收回面板动画：自定义下拉/选择面板使用 `popupLinearIn/Out`，0.15s~0.16s 线性过渡 | P0 | 每个重绘的下拉/选择面板显示/隐藏时有丝滑动效 |
| R6 | 动画门控登记：新增动画元素选择器并入 `animControl.ts` 的 `panel/search/ctxmenu` 分组，受三档开关控制 | P0 | 新动画在 `custom` 档下可独立开关；`all-off` 下全部停止 |
| R7 | 红线确认：不修改 `ChatWindow.tsx` 底部「回到底部」闪现逻辑；不修改拖动延迟代码；不修改 `variables.css` 14 套主题变量值 | P0 | 上述三处代码在本版本无任何改动 |
| R8 | 收尾铁律：使用说明与 `GuideView.tsx` 同步更新 | P1 | `src/components/GuideView.tsx` 与根目录 `使用说明.md` 内容一致 |
| R9 | 收尾铁律：i18n 键集合一致（10 处） | P1 | `translations.ts` zh+en 与 `locales/` 8 个 locale JSON 键集合一致，无缺失、无空值、占位符一致 |
| R10 | 收尾铁律：小窗同步检查 | P1 | 新功能在 `src/components/MiniChat.tsx` 同样生效 |
| R11 | 收尾铁律：新增动画受控检查 | P1 | 新动画能被设置内动画三档开关控制，计入高级动画设置，可独立开关 |
| R12 | 收尾铁律：可访问性检查（WCAG AA，14 套主题） | P1 | 文字与背景配色对比度达 AA 级（≥4.5:1），14 套主题均适配 |
| R13 | 收尾铁律：设置索引同步更新 | P1 | 设置搜索能搜到新增功能，点击可跳转；左侧类别快捷跳转按钮无失效 |

---

## 5. UI 变更点清单（文件 + 组件 + 缺失项）

### 5.1 Settings.tsx 搜索历史面板（第 2093~2164 行）

| 位置 | 当前行为 | 目标行为 | 变更类型 |
|------|---------|---------|---------|
| `Settings.tsx` 普通态历史条目（`search-suggest-item`，无 `history-detail-row` 类） | 每条右侧有 `×` 按钮，但未使用 flex 布局，按钮贴着字，不在最右端 | 应用 `history-detail-row` flex 布局：`history-term` `flex:1` + ellipsis，`×` 按钮位于行最右端 | 样式类追加 |
| `Settings.tsx` 普通态历史条目删除按钮 | 已渲染 `×` 按钮，`onClick` 已 `stopPropagation`，不填词 | 保持不变，仅位置随 flex 布局右移 | 无逻辑改动 |
| `Settings.tsx` 「详情/收起」按钮显示条件 | `searchHistory.length > 0` 时显示 | 改为 `searchHistory.length > 5` 时显示；≤5 条时不显示 | 条件判断改动 |
| `Settings.tsx` 详情态历史条目 | 已使用 `history-detail-row` flex 布局，`×` 在最右端 | 保持不变 | 无改动 |

### 5.2 系统原生样式重绘清单（需工程师全量排查，以下为已知位置）

| 文件 | 组件 | 原生控件 | 重绘方向 | 动画分组 |
|------|------|---------|---------|---------|
| 联网搜索搜索源选择界面（待定位具体文件） | 搜索源下拉选择 | 原生 `<select>` / 原生下拉箭头 | 替换为自定义下拉/选择组件，带 `popupLinearIn/Out` 弹出/收回动效 | `search` / `ctxmenu` |
| `Settings.tsx` | 各类设置下拉/输入 | 原生 `<select>`、`<input>` 默认边框/背景 | 替换为自定义样式，适配 14 套主题 | `search` / `panel` |
| `CharacterCollection.tsx` | 角色绑定下拉 | 原生 `<select>` | 替换为自定义选择组件 | `ctxmenu` |
| `DiaryView.tsx` | 日记搜索作用域/排序下拉 | 原生 `<select>` | 替换为自定义选择组件 | `ctxmenu` |
| `GoutouPluginPanel.tsx` | 插件模型选择下拉 | 原生 `<select>` | 替换为自定义选择组件 | `ctxmenu` |
| `MediaApiConfigEditor.tsx` | 媒体 API 配置下拉/输入 | 原生 `<select>`、`<input type="text|password|number">` | 替换为自定义组件 | `panel` |
| `ModelCompare.tsx` | 模型对比下拉 | 原生 `<select>` | 替换为自定义选择组件 | `ctxmenu` |
| `MomentsView.tsx` | 朋友圈角色选择下拉 | 原生 `<select>` | 替换为自定义选择组件 | `ctxmenu` |
| `RoleActiveBehaviorConfig.tsx` | 角色主动行为配置下拉/输入 | 原生 `<select>`、`<input type="number">` | 替换为自定义组件 | `panel` |
| `RoleEditor.tsx` | 角色编辑输入 | 原生 `<input type="number">` | 替换为自定义输入组件 | `panel` |
| 其他 | 全项目残余原生表单控件 | 原生 `<select>`、`<input>` 默认样式、`<button>` 原生样式 | 全量替换为自定义 UI | 按所属功能分组 |

> **注**：上表为工程师全量排查的起点清单，实际需在全项目搜索 `<select>`、`<input type="..."`、`<button>` 等原生表单控件，列出全部位置并逐一重绘。

### 5.3 动画门控变更

| 分组 id | 新增选择器来源 | 说明 |
|---------|--------------|------|
| `search` | 联网搜索搜索源自定义下拉面板、设置搜索历史面板 | 已有 `.settings-search-history` 等，新增自定义下拉面板选择器 |
| `ctxmenu` | 各类自定义下拉/选择面板、右键菜单 | 新增自定义选择组件面板选择器 |
| `panel` | 设置面板内自定义输入组件弹出层 | 新增面板选择器 |

---

## 6. 动画门控方案

### 6.1 现有门控机制（保持不变）

- `src/utils/animControl.ts` 定义 `ANIM_GROUPS` 和三档模式（all-on/all-off/custom）
- `isGroupEnabled(settings, groupId)` 是运行时门控入口
- `applyAnimControl(doc, settings, kind)` 将档位应用到 document（`.anim-off` 类或 `data-anim-off` 属性）
- `useRetract` hook 读取 `document.documentElement` 的类名/属性判断是否压缩入动画
- `popupLinearIn`（0.16s linear）与 `popupLinearOut`（0.15s linear forwards）关键帧已在 `src/styles/index.css` 定义

### 6.2 新增动画的门控要求

1. **所有新增的面板显示/隐藏动画**必须使用 `popupLinearIn` / `popupLinearOut` 关键帧（或等效的 `transition: opacity/translate` 线性过渡）
2. **每个新增动画元素**必须加入 `animControl.ts` 的某个 `ANIM_GROUPS` 分组的 `selectors` 数组
3. **内联动画**（非 CSS 关键帧，如 `useRetract` 的延迟卸载定时器）必须通过 `isGroupEnabled(settings, groupId)` 门控
4. **分组速度**需加入 `--anim-speed-<groupId>` 变量，支持分组独立调速

### 6.3 建议新增的分组登记

| 分组 id | 新增选择器 | 说明 |
|---------|-----------|------|
| `search` | 联网搜索搜索源自定义下拉面板选择器 | 搜索源选择面板弹出/收回 |
| `ctxmenu` | 各类自定义下拉/选择面板选择器 | 下拉菜单弹出/收回 |
| `panel` | 设置面板内自定义输入弹出层选择器 | 设置面板内弹出元素 |

> 具体文件 + 组件 + 缺失位置清单见第 5.2 节，开发时需逐一核对并登记。

---

## 7. 收尾铁律检查项（8 项）

| 检查项 | 说明 | 涉及文件 | 状态 |
|--------|------|---------|------|
| 使用说明同步更新 | `src/components/GuideView.tsx` 与根目录 `使用说明.md` 内容一致 | GuideView.tsx, 使用说明.md | 待做 |
| GitHub 介绍同步更新 | `README.md` 功能描述与实际一致，删除凭空捏造内容 | README.md | 待做 |
| i18n 覆盖检查 | `translations.ts` zh+en 与 `locales/` 8 个 locale JSON 键集合一致、无缺失、无空值、占位符一致 | translations.ts, locales/*.json | 待做 |
| 小窗同步检查 | 新功能在 `MiniChat.tsx` 同样生效 | MiniChat.tsx | 待做 |
| 新增动画受控检查 | 新动画能被设置内动画三档开关控制，计入高级动画设置，可独立开关 | animControl.ts, Settings.tsx | 待做 |
| 可访问性检查 | 14 套主题文字与背景配色不得过于接近（WCAG AA ≥4.5:1） | index.css, variables.css, 14 主题文件 | 待做 |
| 自查功能无问题 | 各功能/机制实现无问题，修掉问题，确认无误 | 全部涉及文件 | 待做 |
| 设置索引同步更新 | 设置内索引同步更新，不会出现搜不到或搜到点了没反应；左侧类别快捷跳转按钮无失效 | Settings.tsx SETTING_SEARCH_INDEX | 待做 |

---

## 8. 待确认问题（Open Questions）

| 序号 | 问题 | 预期答案来源 |
|------|------|-------------|
| Q1 | 联网搜索搜索源选择界面具体位于哪个文件/组件？需定位后替换原生 `<select>` | 工程师全量搜索原生 `<select>`，定位搜索源选择组件 |
| Q2 | 除已列清单外，全软件还有哪些原生 `<select>`、`<input>` 默认样式、`<button>` 原生样式未重绘？ | 工程师全项目搜索原生表单控件，输出完整清单 |
| Q3 | 自定义下拉/选择组件的弹出/收回动画是否复用 `popupLinearIn/Out`，还是使用等效的 `transition`？ | UI 设计与开发确认，建议统一使用 `popupLinearIn/Out` |
| Q4 | 新增自定义 UI 组件在 `MiniChat.tsx` 小窗中是否需要单独注入门禁样式？ | 确认 `applyAnimControl` 在小窗 document 是否已调用 |
| Q5 | 重绘后的自定义 UI 在 14 套主题中是否全部达 WCAG AA（≥4.5:1）？ | 运行 `verify:dye-contrast` 脚本验证 |

---

## 9. 验收总览

| 验收项 | 验收方法 | 负责人 |
|--------|---------|--------|
| 搜索历史删除按钮位置与详情态对齐 | 普通态下每条历史右侧 `×` 按钮位于行最右端，长词 ellipsis | QA |
| 「详情/收起」按钮仅 >5 条时显示 | 历史 ≤5 条时不显示，>5 条时正常显示 | QA |
| 系统原生样式全重绘 | 不再出现原生下拉箭头、原生输入框默认边框/背景 | QA |
| 自定义下拉/选择面板有 `popupLinearIn/Out` 动效 | 逐个打开下拉面板，确认 0.15s~0.16s 线性过渡 | QA |
| 动画三档开关控制新动画 | 设置中切换 all-on/all-off/custom，观察对应面板动画开关 | QA |
| 14 套主题 WCAG AA 对比度 | 运行 `npm run verify:dye-contrast` | 开发 |
| i18n 键集合一致 | 运行 `npm run verify:i18n-coverage` 和 `verify:i18n` | 开发 |
| 拖动延迟不变 | 拖拽操作，确认延迟与发布版一致 | QA |
| 底部「回到底部」无闪现（红线确认） | 切换聊天，确认按钮不单帧显示 | QA |
| 上传 GitHub 3.0.50 正式版 | 所有检查通过后，版本号 `3.0.50`，tag `v3.0.50`，作者「前方」 | 开发（用户确认后） |

---

**文档结束。** 本 PRD 仅描述 3.0.50 正式版相对于 3.0.50-beta 的增量变更，不重述全量功能。开发时以代码实现为准，遇到歧义按“最小改动、保持现有行为不变”原则处理。不要修改 `ChatWindow.tsx` 底部闪现逻辑、拖动延迟代码、`variables.css` 14 套主题变量值。
