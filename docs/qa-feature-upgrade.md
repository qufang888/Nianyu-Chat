# QA 独立验收报告 · 念语功能升级（Skills/Plugins + 微信式时间 + 狗头军师完整插件）

- 验收对象：`H:/NY/Nianyu-Chat`，commit `d60819d`，version `3.0.29`（基线 `f8d574d`）
- 验收人：严过关（Yan）· QA 工程师
- 方法纪律：所有核心结论由 **esbuild 真转译生产 TS 模块 + 真实返回值断言**得出，不复用工程师断言；区分「纯提示词注入 / 真实技能资源按需加载 / 真实插件执行」与「模拟测试 / 契约测试 / 真实调用测试」。
- 独立验收脚本（QA 新写）：
  - `scripts/qa-independent-feature-upgrade.mjs` — 223 条独立断言
  - `scripts/qa-mutation-feature-upgrade.mjs` — 3 处独立源码变异自证 + SHA256/ git diff 逐字节还原

---

## 一、总览

| 类别 | 独立断言 | 通过 | 失败 | 结论 |
|---|---:|---:|---:|---|
| 一、Skills（发现/解析/路径安全/top-k/状态机/零脚本） | 80 | 80 | 0 | PASS |
| 二、Plugins（manifest/Schema/权限/错误分类/真 fetch/AI 工具链） | 50 | 50 | 0 | PASS |
| 三-A 狗头军师 · 提示词注入 | 7 | 7 | 0 | PASS |
| 三-B 狗头军师 · 知识库检索 | 22 | 22 | 0 | PASS |
| 三-C 狗头军师 · 工具实际执行 | 10 | 10 | 0 | PASS |
| 三-D 狗头军师 · 完整多步骤工作流 | 17 | 17 | 0 | PASS |
| 四、微信式时间显示（15 项） | 32 | 32 | 0 | PASS |
| 五、伪实现独立审查 | 5 | 5 | 0 | PASS |
| **合计** | **223** | **223** | **0** | **PASS** |

**最终判定：PASS，可交付。** 无 blocking 缺陷；有 4 项非阻断观察项见「七、遗留问题与观察项」。

---

## 二、测试类型明确区分（用户核心要求）

| 类型 | 本轮具体做法 | 证明力 |
|---|---|---|
| **纯提示词注入** | `SK.buildSkillsPrompt()` / `SK.buildSkillsPromptWithRuntime()` / `SK.resolveSkillsForChat()` 真转译执行；`buildSkillsPrompt` 与 `buildSkillsPromptWithRuntime` 在无资源引用时**逐字节一致**；`SKILL.md` 原文与作用域冲突 chat>role>global 验证；资源正文含 `globalThis.__QA_SKILL_PWN()` 时确认无副作用 | 证明技能只进 prompt，绝不执行脚本 |
| **真实技能资源按需加载（非脚本执行）** | `SR.parseResourceRefs` / `selectResourcesForSkill` / `buildSkillResourceBlock` / `runSkillInjection` 真转译执行；6 份引用资源 + 中文查询，验证 top-k、相关性排序、单文件/总量字符预算、`<load-diagnostics>` 失败诊断、`<skill>` 标签转义、状态机 `discovered→selected→executing→result/error` | 证明是真实按引用选择的文本注入，不是全量塞入，也不是伪造执行 |
| **模拟/纯函数测试** | `PR.parsePluginManifest` / `canInvokePluginTool` / `validateToolInput` / `classifyPluginError` / `GK.parseKnowledgeDocument` / `buildInvertedIndex` / `searchKnowledge` / `CT.computeTimeGroups` / `GW.runWorkflow` 等纯函数真转译断言 | 证明边界/权限/状态机语义正确；**不等于**真实 I/O 或真实网络调用 |
| **契约测试（源码级）** | `ai.ts:519–589` 核对 `const allTools = [...mcpTools, ...pluginToolSpecs]`、`bodyObj.tools`、`name.startsWith('plugin__') → pluginBridge.callPluginToolByFullName`、 `{ role: 'tool', tool_call_id, content: toolText }` 回传、`MCP_TOOL_ROUNDS = 3`；`ChatWindow.tsx` / `MiniChat.tsx` / `index.css` 核对 `.msg-time-above` 44px 列位置与统一纯函数调用 | 证明生产链路已把插件工具并入 AI tool_calls 链，且 UI 位置契约未变；非渲染运行时断言 |
| **真实调用测试（真 HTTP + 真 fetch）** | 启动本地 `127.0.0.1:<ephemeral>` HTTP server，使用生产默认 `fetch` 调用 `PB.executePluginTool` / `PB.callPluginToolByFullName` / `PB.callPluginToolIpc`；断言服务端**确实收到** GET（`?q=%E4%BD%A0%E5%A5%BD`）、POST（`body={"text":"world"}`、`X-Token: tok-42`）、HTTP 500 错误分类；非白名单 URL 在 `fetch` 前被拒（canary fetch 未被触发） | **证明是真实受控 HTTP 执行**，不是把提示词伪装成插件执行 |
| **真实调用测试（真文件 I/O + 真加密落盘）** | `SS.initSecureStore` + `GK.setKnowledgeStorePathForTest` + `GT.setProfileStorePathForTest` + `GT.registerGoutouToolHandlers` + `PB.callPluginToolByFullName`，知识库/档案落 `NYENC001` AES-256-GCM 加密文件，并通过重新加载路径模拟重启回读 | 证明狗头军师 4 工具经 pluginBridge 真执行并持久化，不是提示词伪装 |

---

## 三、矩阵一：Skills（80/80 PASS）

1. **发现/解析/资源引用加载**：反引号、Markdown 链接、裸路径解析，`#锚点` 剥离、去重、行号稳定（4 条引用）。
2. **路径安全红线（逐项验证）**：
   - 20 类非法路径（`../`、目录逃逸、POSIX 绝对路径、Windows 盘符、反斜杠、双斜杠、`http:`/`https:`/`file:`/`javascript:`/`data:` URL、控制字符、超长 170 字符、尾 `/`、尾 `.`、非资源目录）全部被 `isSafeResourcePath` 拒绝。
   - **25 类脚本/可执行扩展名**（`.js .mjs .cjs .ts .tsx .jsx .sh .bash .zsh .bat .cmd .ps1 .exe .dll .scr .com .msi .py .rb .php .pl .vbs .node .wasm .jar`）逐个验证 ⇒ `isSafeResourcePath === false` 且 `classifyResourcePath === 'script_extension'`。
   - 反例验证：技能包即使故意携带同名恶意资源，`selectResourcesForSkill` 的 `selected` 也**绝不**包含越界/脚本资源，且注入块包含 `<load-diagnostics>`。
3. **按需 top-k + 字符预算**：6 份引用资源，中文查询 `具体邀约 情绪` 仅选 2 份（`low_relevance` 标记其余），无查询按引用顺序取 top-k=3；单文件 25 字符截断、总 60 字符预算、`budget_exceeded` 诊断可见。
4. **注入块与基线**：`<skill-resources skill=...>` 含 `path`/`chars` 来源；资源正文伪造的 `<skill>` 被转义；`buildSkillsPrompt()` 与 `buildSkillsPromptWithRuntime()` 无资源时逐字节一致，基线 verify-skills **100/0** 复核通过。
5. **状态机**：`discovered→selected→executing→result` 合法；非法转移落 `error` + `errorCategory='state_conflict'`；危险路径使 `runSkillInjection` 落 `error`；调用记录环形上限 60。
6. **明确结论：技能没有任何脚本执行。** `mode` 恒为 `'prompt-injection'`，剥离注释后源码无 `eval(`/`new Function`/`child_process`/动态 `require`，含恶意代码的资源文本注入后无副作用。

---

## 四、矩阵二：Plugins（50/50 PASS）

1. **manifest v1/v2**：v2 解析、`description_for_human` 兼容、非法工具告警过滤、`jsEntry` 忽略并告警；v1 兼容；v3 拒绝（`compatibility`）；非法 JSON 分类 `config`。
2. **工具注册与反查**：`pluginToolFullName('my-plugin','search') === 'plugin__my-plugin__search'`（保留 OpenAI function 合法连字符），下划线 id 清洗，`parsePluginToolFullName` 反查成功，非 `plugin__` 前缀返回 null。
3. **JSON Schema 参数校验**：缺必填/空 query/超 2000 字符拒绝；合法对象、纯字符串兼容、`required: []` 可选通过。
4. **权限红线**：JS 入口即使 `pluginAllowJs:true` 仍一律拒绝；非回环 http 未白名单拒绝、命中白名单放行；https 放行；回环 http 放行；URL 内嵌凭据/file:// 拒绝；停用插件拒绝（`plugin_disabled`）；未授权本地处理器拒绝；白名单 4 个内置处理器放行；PUT 拒绝。
5. **错误分类 6 类**：`config / permission / validation / http / network / runtime` 全部实测通过；`http/network` 可重试，`config/validation/permission` 不可重试。
6. **真实调用链（非提示词伪装）**：本地 HTTP server 真收到 GET/POST 与 500；从 `collectPluginToolSpecs` 生成的 AI function name `plugin__real-http__post` 经 `callPluginToolByFullName` 真执行并回传 `[插件工具 ...]` 文本；`plugin:callTool` IPC 形状正确；诊断记录累积。
7. **AI tool_calls 链（源码级契约）**：`ai.ts` 合并 MCP + 插件工具，`bodyObj.tools`，`plugin__` 分支路由到 `callPluginToolByFullName`，`role:'tool'` 回传，≤3 轮（非流式路径）。

---

## 五、矩阵三：狗头军师（四类测试严格分离，56/56 PASS）

### 三-A 提示词注入测试（7/7）
- `GOUTOUJUNSHI_MARKDOWN` 原文保留（`## 核心原则` / `## 按需加载` / `## 长期记忆`），证据边界口径「截图能证明 / 转述提示 / 仍未知」在原文中。
- 技能层 `SKILL_SCRIPT_FIELDS` 保留、无脚本执行；`resolveSkillsForChat` 同名冲突 chat>role>global 优先级正确；内置插件保留 `skillId` 关联（Skill + Plugin 双形态）。

### 三-B 知识库检索测试（22/22）
- txt/md/json 真导入：600 字分段、1-based 段号、`文件名#段N` 来源、标签与分类推断；JSON `chunks` 形态。
- 中文逐字倒排索引（`global::情` 等）、top-k、来源格式化含相关度。
- **scope 隔离（重点）**：`role:r1` 与 `global` 双向检索互不污染；倒排索引键含 scope 前缀；跨 scope 删除被拒；`clearKnowledgeScope` 不影响其他 scope。
- 更新/删除/重建索引：同名同 scope 覆盖更新（id 不变、旧片段移除）、删除后索引键清理、`rebuildKnowledgeIndexOnDisk` 生效。
- 解析失败分类：`.exe`→format、空内容→empty、非法 JSON→format、超 200000 字→too_large。
- **发现**：scope 隔离有**两道独立防线**（倒排键 scope 前缀 + `chunkById` 作用域过滤），见变异证据 M2。

### 三-C 工具实际执行测试（10/10）
- 4 工具均通过 `callPluginToolByFullName` 真触发并走 `pluginBridge` 权限/参数/诊断链路：
  - `knowledge_search` 真返回 `来源：...#段N`
  - `profile_get` 真读取档案
  - `workflow_status` 真返回状态
  - `profile_upsert` 真写入加密档案
- **memoryConsent 安全红线（重点）**：`memoryConsent=false` 时，即使模型参数传 `consent:'true'` 仍返回「档案未写入」且档案列表为空；设置页勾选后允许写入；撤销同意后再次拒绝且旧值不变——唯一真源是 `settings.goutouPlugin?.memoryConsent === true`，模型自报不可绕过。
- 停用插件拒绝调用；调用记录进程内累积；知识库与档案为两个独立 `NYENC001` 加密文件；重新加载路径验证重启持久化。

### 三-D 完整多步骤工作流测试（17/17）
- 危机意图 `crisis` 识别并跳过 retrieve/tools 步骤，诊断含安全转介，状态 `done`。
- 正常任务按意图按需拆解 `recognize→plan→retrieve→tools→integrate→verify`，每步 `step_done`，状态 `done`。
- `toolsCalled` 记录实际工具（`knowledge_search`、`profile_get`），`knowledgeHits` 记录来源（`文件名#段N`），`integratedResult` 含任务/意图/来源，解释含「截图能证明 / 转述提示 / 仍未知」。
- 摘要六要素齐全（状态 / 意图 / 模型 / 工具 / 知识库检索 / 步骤进度）。
- 异常落 `error` 且带诊断；非法状态转移落 `error`；工作流历史环形上限 30。

### 三-E 独立审查：是否存在「只写提示词、无真实执行」的伪实现？
**结论：没有伪实现。** 逐项：
- 技能：明确标注 `prompt-injection`，只有资源按需文本注入，**不伪造脚本执行**（符合设计约束）。
- 插件：真 HTTP fetch 到服务端、真进入 AI tool_calls 链；不是提示词伪装。
- 狗头军师：4 工具经 pluginBridge 真执行、真读写加密文件、真走多步骤状态机；同时保留原 SKILL.md 提示词注入作为兼容层。

---

## 六、矩阵四：微信式时间显示（15 项逐项结论，32/32 PASS）

| # | 项目 | 结论 | 关键断言 |
|---|---|---|---|
| 1 | 用户先发、AI 同分钟回复 | PASS | `[true,false]`，仅用户头像下显示 |
| 2 | AI 主动发、用户立即回复 | PASS | `[true,false]`，AI 主动成为组首时显示在 AI 下 |
| 3 | **发送者变化不重新显示时间（核心）** | PASS | A→B→A→B 间隔均 < 5 分钟 ⇒ `[true,false,false,false]`，仅首条显示 |
| 4 | 时间差 < 阈值 | PASS | 1/5/10/30/60 分钟逐档，`shouldShowTime === false` |
| 5 | 时间差 == 阈值 | PASS | 逐档 `>=` 边界显示 |
| 6 | 时间差 > 阈值 | PASS | 逐档显示，`computeTimeGroups` 连续差分一致 |
| 7 | 改阈值后历史消息重新分组 | PASS | 同一批历史 `[10:00,10:03,10:08]`：5 分钟 `[T,F,T]` → 10 分钟 `[T,F,F]` |
| 8 | 23:59→00:00 跨日 | PASS | 23:59 属「昨天」、00:01 属「今天」，`computeDateSeparators` 2 个自然日分隔；时间标签仍按纯时间戳规则 |
| 9 | 跨月、跨年 | PASS | `12-31 23:59 → 01-01 00:05` 为「昨天」；`2025-12-20 → 2026-01-01` 为 `2025年12月20日` |
| 10 | 今天/昨天/更早/跨年文案 | PASS | `今天` / `昨天` / `11月3日` / `2025年11月3日`；`today/yesterday/monthDay/fullDate` 语义片段齐全 |
| 11 | 相同时间戳多条消息稳定顺序 | PASS | `[true,false,false]`，无 NaN 传播 |
| 12 | 分页加载 | PASS | 合并两页后日期分隔线仅 2 条且位置正确；跨日 1 分钟间隔不拆开时间组 `[true,false,false,false]` |
| 13 | **时间组件位置不变（最高优先级）** | PASS | 源码级核对 ChatWindow/MiniChat 的 `.msg-time-above` 仍在 `.msg-avatar-col` 头像下方，CSS `width:44px`；两处统一调用 `chatTime.ts` |
| 14 | 时区与真实时间戳 | PASS | 用本地 `getHours/getMinutes`；`shouldShowTime` 仅解析时间戳、不含 sender/role/content 读取；非法阈值回退 5 分钟，非法时间戳返回 null |
| 15 | 24h 格式无 AM/PM + i18n | PASS | 恒 `HH:mm` 5 字符；44 个新 i18n 键 × 10 语言（zh/en + 8 locales）零缺失；日期分隔走 i18n 键 |

---

## 七、矩阵五：回归与红线

| 项目 | 结果 |
|---|---|
| `npm run verify:*`（61 个注册脚本，串行） | **61/61 PASS**（含 `verify:mutation-3026` 9/9 变异杀死、还原差异 0） |
| `scripts/verify-*.mjs` 全量（96 个文件） | **93/96 PASS**；3 个失败为 Electron 探针环境限制，见下 |
| `npm run typecheck` / `npm run build:main` / `npm run build:renderer` | **全绿**（BUILD_EXIT=0） |
| i18n 三闸门（`verify:i18n` 22/0、`verify:i18n-coverage` 2/0、`verify:diary-i18n-10` 通过） | **全绿** |
| `verify-settings-index` | **53/0** |
| 冻结区三闸门（`allow3032.mjs`：`verify-diary-ui-v3022` / `v3023` / `verify-portable-compat`） | **全绿** |
| 基线 5 脚本 | `verify-skills` 100/0、`verify-builtin-skill` 103/0、`verify-skill-link` 17/0、`verify-skill-status` 58/0、`verify-time-label-width` 11/0 |
| 新闸门 | `verify:skill-runtime` 34/0、`verify:plugin-runtime` 32/0、`verify:chat-time` 37/0、`verify:goutou-knowledge` 29/0、`verify:goutou-workflow` 33/0 |
| 红线文件（光标链路 / fuzzySearch / flash） | `git diff f8d574d d60819d --name-only` 过滤结果 **(none)**，diff=0 |

**3 个 Electron 探针脚本环境限制说明**：`verify-actionbar-direct-show.mjs`、`verify-anim-speed.mjs`、`verify-modal-animations.mjs` 在无显示/受 GPU 限制的沙箱中报 `GPU process exited unexpectedly: exit_code=5` 与 `ERR_FAILED (-2) loading 'file://...'`。已用 `git archive f8d574d` 在基线 commit 独立复跑，**三者同样 exit=1**，确认为环境限制与既有基线行为，非本次改动引入的回归。

---

## 八、变异自证（独立改源码，非 BREAK 环境变量）

脚本：`scripts/qa-mutation-feature-upgrade.mjs`。每处变异后同时跑 QA 独立验收与对应工程师闸门，要求**均判红**，随后逐字节还原并校验 SHA256 + `git diff --name-only`。

| 变异 | 源码改动 | QA 独立验收 | 对应工程师闸门 | 还原 |
|---|---|---|---|---|
| M1 chatTime 阈值边界 | `src/utils/chatTime.ts`：`Math.abs(cur - prev) >= threshold` → `> threshold` | exit=1，命中 `T4/T5/T6` ✔ | `verify-chat-time.mjs` exit=1，命中 `B3` ✔ | SHA256 一致 ✔ |
| M2 goutou scope 隔离 | `electron/goutouKnowledge.ts`：同时破坏倒排键 `cleanScope::`→`global::` 与 `chunkById` 作用域过滤 | exit=1，命中 `G-B11` ✔ | `verify-goutou-knowledge.mjs` exit=1，命中 scope ✔ | SHA256 一致 ✔ |
| M3 plugin JS 权限 | `electron/pluginRuntime.ts`：`if ((plugin as any).jsEntry)` → `if (false && (plugin as any).jsEntry)` | exit=1，命中 `P4a` ✔ | `verify-plugin-runtime.mjs` exit=1，命中 js ✔ | SHA256 一致 ✔ |

**M2 附加发现（防线强度证明）**：仅破坏倒排键 scope 前缀（保留 `chunkById` 过滤）时，`verify-goutou-knowledge.mjs` 判红但 QA 端到端断言仍绿——因为 `chunkById` 作用域过滤构成第二道独立防线，阻止了跨 scope 数据返回。两道防线同时破坏才产生端到端隔离失效，说明隔离实现具备纵深防御。

还原后 `git diff --name-only` 为空，工作区仅新增 QA 两个脚本。

---

## 九、遗留问题与观察项（均非 blocking）

1. **路径分类函数不一致（低危）**：`electron/skillRuntime.ts` 的 `isSafeResourcePath('resources\\sub\\a.md') === false`（反斜杠一律拒），但 `classifyResourcePath` 先调用 `normalizeResourcePath`（把 `\` 归一为 `/`）再判定，故对纯反斜杠路径返回 `'ok'`；`parseResourceRefs` 同样在归一化后分类。经逐例核验，逃逸/绝对路径/URL/脚本扩展名在归一化后仍全部被拒，**不构成越权**，但 `classifyResourcePath` 与 `isSafeResourcePath` 对原始反斜杠的口径不一致，建议后续对齐。
2. **HTTP 4xx 的 retryable 标记（语义保守）**：`makePluginError` 将所有 `category === 'http'` 标为 `retryable: true`，因此 HTTP 400/404 也被标为可重试；PRD 未规定 4xx 重试策略，不影响功能与安全，仅作记录。
3. **进程内环形历史不持久化（设计如此）**：`pluginBridge` 调用记录（60 条）、`skillRuntime` 调用记录（60 条）、`goutouWorkflow` 历史（30 条）均为主进程内存环形缓冲；知识库 `goutou-knowledge.json`、档案 `goutou-profiles.json`、配置 `settings` 为加密持久化（重启保留）。不判 FAIL。
4. **Electron 探针环境限制**：见第七节 3 个 legacy 脚本，基线 commit 同样失败。

---

## 十、最终结论

- **总断言 / 通过 / 失败**：223 / 223 / 0（独立 QA 断言）；61/61 npm verify 回归全绿；3/3 源码变异自证全红且还原干净。
- **狗头军师"真执行"结论**：四类测试分离验证通过；4 工具经 `pluginBridge.callPluginToolByFullName` 真执行并落加密文件，`memoryConsent` 唯一真源为设置页，模型自报 consent 不可绕过；无伪实现。
- **时间 15 项结论**：全部通过；发送者变化不重新显示时间（核心）、44px 位置契约不变、阈值改变重算历史、日期分隔线正确。
- **交付判定**：**PASS，可交付**（无 blocking bug）。
