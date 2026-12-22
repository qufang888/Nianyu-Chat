# 念语 Nianyu-Chat v3.0.31 增量架构设计 + 有序任务分解

> 架构师：高见远 ｜ 署名：**前方** ｜ 语言：简体中文
> 基线：`v3.0.30` = commit `9611029b461cf2cafdc2f32fefdce7c07edb2353`，tree `8bdda48c2d59ee1ebb4c2d5e0bcbc6b6e6ddf6e5`
> 本地调查目录（**只读**）：`H:/NY/Nianyu-Chat`，HEAD `f0081687…`，仅 `?? docs/prd-v3.0.31.md` 未跟踪；所有代码改动在新克隆目录进行
> 关联文档：`docs/prd-v3.0.31.md`、`docs/v3.0.19-portable-backup-design.md`、`docs/v3.0.19-portable-backup-prd.md`、`docs/system_design.md`
> 配套图：`docs/v3.0.31-class.mermaid`、`docs/v3.0.31-sequence.mermaid`

---

## 0. 调查方法与证据边界

全部结论由以下实地只读调查得到，未凭空假设：

| 调查对象 | 证据来源 |
|---|---|
| 备份历史格式 | `git show 314aff7:electron/backup.ts`（初始版）、`git show b2ad906:electron/backup.ts`（v2.3.48）、`git show 21e2e3d:electron/backup.ts`（v2.3.80）、`git show 5947894:electron/backup.ts`（v3.0.18）、`git log --follow -- electron/backup.ts`、`electron/backup.ts`、`electron/portableBackup.ts`、`electron/secureStore.ts`、`scripts/verify-diary-backup-compat.mjs`、`scripts/verify-portable-compat.mjs`、`scripts/verify-portable-restore-atomic.mjs`、`docs/v3.0.19-portable-backup-*.md`、`使用说明.md §21`、`版本更新记录.md:3516` |
| 更新器 | `electron/updater.ts`（全文 519 行）、`electron/main.ts:7248-7254`、`electron/preload.ts:1423-1433`、`src/ipc.ts`、`src/components/UpdatePopup.tsx`、`src/components/Settings.tsx:1978-2004`、`src/types.ts:1346-1375` |
| 标题栏拖动 | `src/components/CustomTitleBar.tsx:101-173`、`electron/main.ts:603-619, 681-851, 9002-9028`、`electron/safeWindowGeometry.ts`、`electron/preload.ts:462-464, 1179-1189`、`src/ipc.ts:457-460`、`.probe-evidence/rollback-backup-dragfix-20261222-105707/`（已回退补丁，仅用于**排除复用**）、`electron/cursorCoverState.ts`、`electron/floatingBall.ts:374-417,1287-1291`、`src/App.tsx:337-356`、`src/components/MiniChat.tsx:512-527` |
| 初始设置主题 | `src/theme/ThemeContext.tsx`、`src/theme/variables.css`、`src/styles/index.css:1727-1745, 2757-2794`、`src/components/OnboardingWizard.tsx`、`src/components/Settings.tsx:119-134`、`src/components/MiniChat.tsx:1126`、`src/floating-ball.ts:277`、`src/notify.ts:30-61`、`electron/db.ts:1274-1360, 398-446`、`src/types.ts:1320-1336, 1522, 1689` |

**证据限制（必须随报告标注）**：用户已确认**没有真实旧版 ZIP 备份样本**。本次旧备份兼容/转换的验证将使用「依据仓库历史格式定义构造的样本」，只能验证格式解析与字段映射逻辑，不能替代真实历史备份的兼容性保证。更新器归因结论必须以三方对照实测证据为准，本文只给出「若为程序缺陷」的精确修改点，不预先下结论。

---

## 1. 实现方案总览

### 1.1 总体架构决策

1. **单一真相源不破坏**：保留 `secureStore.ts` 的 `NYENC001` 信封与原语、`portableBackup.ts` 的 `NYENC002` v2 容器与 `AtomicRestorer` 多源原子还原、`CustomTitleBar.tsx` 的 rAF 合帧 `window-drag-to` 通道、`db.ts` 的 `loadSettings()` 合并策略。所有改动以**追加/分流**为主，避免回归。
2. **不复用已回退补丁**：拖动方案不使用 `window-drag-start/end`、不使用主进程 16ms `setInterval` + `screen.getCursorScreenPoint()` 轮询，不触碰光标门控链路。
3. **备份「真解析 + 真映射」**：新增独立纯 Node 模块 `electron/legacyZipConverter.ts`，逐条目解析旧 ZIP、校验路径穿越、按规则映射到 v2 容器布局（`data/` + `userdata/` + 升级版 `_backup_meta.json` + 112B 头 + 口令封装本机主密钥），并产出可读的迁移/未迁移报告。旧 `convertLegacyBackup`（产 v1）**保持不动**以维持既有 QA 闸门，界面「快速转换」与「导入旧 ZIP」改走新通道。
4. **更新器条件性修复**：先实测三方对照归因；仅当证据指向程序缺陷时，按 §2.2 精确修改点改 `updater.ts`，安全红线（必校验、失败不安装、不伪造哈希）一概不动。
5. **主题默认口径**：`DEFAULT_SETTINGS.theme` 与所有渲染层兜底由 `'wechat'` 改为 `'galaxy'`，依赖 `db.ts` 的 `{...DEFAULT_SETTINGS, ...raw}` 保证已有 `settings.theme` 用户零覆盖；向导硬编码色改主题变量。

### 1.2 架构图

```mermaid
flowchart TB
  subgraph Render["渲染层 (React)"]
    OW["OnboardingWizard<br/>默认 galaxy / 备份导入"]
    ST["Settings<br/>主题 / 备份转换"]
    BH["BackupRestoreHost<br/>三态分流 / 口令 / 进度"]
    CTB["CustomTitleBar<br/>rAF 合帧拖动 + 最大化分流"]
    TC["ThemeContext<br/>data-theme 单一真源"]
    IPC["src/ipc.ts + backupBus.ts"]
  end
  subgraph Bridge["预加载桥"]
    PRE["electron/preload.ts<br/>NianyuAPI"]
  end
  subgraph Main["主进程 (Electron)"]
    MIP["electron/main.ts<br/>window-* / backup:* 注册"]
    UPD["electron/updater.ts<br/>net.request + SHA256"]
    LZC["electron/legacyZipConverter.ts NEW<br/>真解析 + 映射 + 报告"]
    PB["electron/portableBackup.ts<br/>v2 容器 / AtomicRestorer"]
    BK["electron/backup.ts<br/>v1 / 旧 zip 既有路径"]
    SS["electron/secureStore.ts<br/>NYENC001 信封 / 主密钥"]
    DB["electron/db.ts<br/>settings 合并 / 数据读写"]
  end

  OW --> IPC
  ST --> IPC
  BH --> IPC
  CTB --> IPC
  TC --> IPC
  IPC --> PRE
  PRE --> MIP
  MIP --> UPD
  MIP --> LZC
  MIP --> PB
  MIP --> BK
  MIP --> DB
  LZC --> PB
  LZC --> SS
  PB --> SS
  BK --> SS
  UPD --> DB
```

---

## 2. 实地调查结论与精确设计

### 2.1 备份格式事实（证据充分，禁止臆测）

#### 2.1.1 历史版本与两种形态

| 历史阶段 | 代码证据 | 磁盘形态 | 内部目录/文件结构 | 加密与密钥 |
|---|---|---|---|---|
| 初始版 ~ v2.3.47 | `314aff7:electron/backup.ts` | **明文 ZIP**（首字节 `PK`） | `zip.addLocalFolder(dataDir,'data')` → `data/store.json`、`data/settings.json`、`data/images/*` 等；还原兼容 `data/` 与根目录两种布局 | 无整包加密；当时 dataDir 文件亦为明文 |
| v2.3.48 ~ v3.0.17 | `b2ad906`、`21e2e3d:electron/backup.ts` | **明文 ZIP**（`PK`） | 同上，另在 zip 根写 `_backup_meta.json` = `{appVersion, createdAt}`；文件名 `NianyuBackup_v{版本}_{日期}_{时间}_{后缀}.zip` | 无整包加密；无密钥依赖 |
| v3.0.18 | `5947894:electron/backup.ts` + `secureStore.ts` | **NYENC001 加密信封**（首字节 `N`，磁盘后缀仍常为 `.zip`，UI 展示 `.NY`） | 信封 = `NYENC001(8) | IV(12) | TAG(16) | CIPHERTEXT`，密文解出后是上述明文 ZIP；同时启动迁移把 dataDir 内 JSON/媒体逐文件加密为 `NYENC001` | 整包用 `userData/nianyu-master.key`（32B AES-256-GCM）；**跨机须手拷密钥** |
| v3.0.19 ~ v3.0.30 | `electron/portableBackup.ts` | **NYENC002 = `.ny` v2** 容器：`112B 明文头 + NYENC001 信封载荷` | 头：`MAGIC(8='NYENC002') | FORMAT_VERSION(u16=2) | HEADER_BYTES(u16=112) | APP_VERSION(16B) | KDF_SALT(16) | WRAP_IV(12) | WRAP_TAG(16) | WRAPPED_KEY(32) | PAYLOAD_LEN(u64)`；载荷zip：`data/` + `userdata/{skills.json,skills/,proactive-nhpp.json,custom-sounds/,character-runtime/}` + 根 `_backup_meta.json`（含 `format:2, sources[]`） | 口令（24 位 Crockford base32，6×4）经 scrypt(N=2^15,r=8,p=1,maxmem=64MB) 派生 32B key，AAD=头前 44B，封装**本机主密钥密文**；载荷用该主密钥 `encryptBackup`；还原时解封并**采纳为主机密钥**；绝不裸放密钥 |

**结论**：旧版 ZIP 存在**明文 ZIP** 与 **NYENC001 加密信封（旧转换器产物 / 后缀仍为 .zip 的 v1）** 两种形态；`detectBackupKind(buf)`（`portableBackup.ts:274-281`）已按魔数三态识别 `zip` / `v1` / `v2` / `unknown`，**绝不按扩展名**。

#### 2.1.2 现有 `convertLegacyBackup` 到底做了什么、为什么不满足要求

`electron/backup.ts:61-86`：
1. `fs.readFileSync(zipPath)`；`if (isEncrypted(raw)) throw E_ALREADY_CONVERTED`（只接受明文 ZIP，v1 直接拒绝）；
2. 用 `AdmZip` 只检查 4 个标记条目是否存在（`_backup_meta.json` / `data/_backup_meta.json` / `store.json` / `data/store.json`）；
3. 生成不覆盖的 `_converted.ny` 路径；
4. **`fs.writeFileSync(target, encryptBackup(raw))`** —— 把**原包原始字节整体加密**，完全不解析、不映射内部条目。

不满足 PRD D3/D4 的五点：
- 属于典型的「整体加密搬运 / 改名换容器」，**没有真实解析与字段映射**；
- 不校验 ZIP 内条目路径穿越（`../`、绝对路径），不做排除项过滤；
- 不升级 `_backup_meta.json` 至 `format:2 + sources[]`，不生成 `userdata/` 分区；
- 产物是 **v1**（`NYENC001`），跨机仍需手拷 `nianyu-master.key`，不解决用户「换机零密钥」痛点；
- 写盘非原子（`writeFileSync` 无 `.nyenc.tmp + rename`），失败可能留残缺文件；无进度、无迁移报告。

#### 2.1.3 旧 → 新字段映射表（真解析版）

新模块 `electron/legacyZipConverter.ts` 导出 `convertLegacyZipToV2(opts)`，逐条目读取 `AdmZip.getEntries()`，按下列规则重建 v2 容器：

| # | 旧 ZIP 条目 / 字段 | 目标 v2 条目 / 字段 | 转换性质 | 说明 |
|---|---|---|---|---|
| M1 | `data/store.json` 或根 `store.json` | `data/store.json` | 1:1 字节搬运 + 路径归一 | 旧还原兼容两种布局；统一归一到 `data/`；内容已是 JSON（若含 `NYENC001` 单文件信封则保持字节，由采纳的主密钥解开） |
| M2 | `data/settings.json` 或根 `settings.json` | `data/settings.json` | 1:1 字节搬运 + 字段补齐（读盘期） | 缺 `firstRunDone` 由 `db.ts:1309` 置 `true`；缺 `theme` 由 `DEFAULT_SETTINGS` 补 `'galaxy'`；`'liquid'/'glass'` 由 `db.ts:414-446` 单向迁移；**不在这里篡改用户偏好** |
| M3 | `data/images/*`、`data/errors.json` 及 `data/` 其余全部文件 | `data/<相对路径>` | 1:1 字节搬运 | 媒体含已加密/明文两态，按原字节搬运；`readBinary` 靠魔数幂等识别 |
| M4 | 根 `_backup_meta.json` 或 `data/_backup_meta.json` | 根 `_backup_meta.json` | **结构升级** | 保留 `appVersion`、`createdAt`；新增 `format: 2`、`sources: [{key:'data',prefix:'data',target:'dataDir',rel:'data'}]`、`convertedFrom: 'legacy-zip'`；剔除 `data/_backup_meta.json` 防止混入数据目录 |
| M5 | 无对应条目 | `userdata/` 分区 | **无法迁移（声明为空）** | 旧 ZIP 只含 `dataDir`，不含 `skills.json` / `skills/` / `proactive-nhpp.json` / `custom-sounds/` / `character-runtime/`；`sources[]` 不声明这些 key，主进程 `buildRestoreUnits` 需改为**仅对存在源的单位建 RestoreUnit**（见 §3.2 风险） |
| M6 | 任意含 `..`、绝对路径、盘符、超长/非法字符条目 | 拒绝转换 | **安全拒绝** | `path.relative(tmp, resolved)` 校验，命中即抛 `E_BACKUP_FORMAT`，零写入；复用 `AtomicRestorer.plan()` 同口径 |
| M7 | `nianyu-master.key`、`path-config.json`、`custom-data-path.txt`、`tts-cache/*`、`*.nyenc.tmp`、`_backup_meta.json` | 排除 | **有意不迁移** | 复用 `isExcludedFromBackup()`（`portableBackup.ts:289-298`），并在报告中列明 |
| M8 | 无对应条目 | 112B 头 `WRAPPED_KEY` + 一次性口令 | **新增** | 用**本机主密钥** `loadKeyOrThrow(userData/nianyu-master.key)` 经 `wrapMasterKey(masterKey, passphrase, appVersion)` 封装；口令只随返回值回传一次。选本机密钥而非新生成，是为兼容旧 ZIP 内可能存在的 `NYENC001` 单文件加密条目；跨机凭口令解封同一主密钥即可全量可读 |
| M9 | 无对应条目 | 载荷 = `encryptBackup(zip.toBuffer(), masterKey)` | **新增** | 整包 `NYENC001` 信封，外层 `NYENC002` 112B 头；`PAYLOAD_LEN` 严格一致 |

**无法迁移数据清单（必须向用户明示）**：`userData` 下 5 类资产（技能、主动消息排程配置、自定义音效、角色运行库）以及机器本地路径配置。原因：旧版备份格式从未收录它们，非解析丢失。报告结构 `LegacyConversionReport`：`{ migratedFiles: number; migratedBytes: number; skipped: Array<{path, reason}>; appVersion: string | null; targetPath: string; passphrase: string }`。

#### 2.1.4 加密/密钥边界

- `nianyu-master.key` **绝不进 zip**，只以 32B GCM 封装密文出现在 v2 头 `WRAPPED_KEY`；
- 转换器不得 `loadOrCreateKey`（禁止隐式造新密钥），必须 `loadKeyOrThrow`；缺密钥抛 `E_KEY_MISSING` 且**零写入**；
- 口令不落盘、不写日志、不进入 `_backup_meta.json`，只随 `PortableCreateResult` 回传一次并由 `PassphraseDialog` 一次性展示；
- 还原成功后 `resetKeyCache()` 清缓存，主进程再 `dm.reloadAll(); app.relaunch(); app.exit(0)`。

#### 2.1.5 备份恢复入口在初始设置向导中的位置与 IPC 链路

- **入口**：`src/components/OnboardingWizard.tsx:400-402`，底部操作栏左侧「📦 从备份恢复」按钮（`onboarding.restoreBackup`），调用 `restoreFromBackup()`（`:125-149`）。
- **现行链路**：`api.pickRestoreFile()` → `dialogBridge.ts:705 backup:pickFile`（过滤器 `['ny','zip']`）→ `api.peekBackupVersion(zip)`（`main.ts:7813` → `backup.ts:143`）→ `compareVersions` 高版本警告 → `api.showConfirm` → `api.restoreBackup(zip)`（`main.ts:7806` → `backup.ts:95 restoreBackup`）→ `dm.reloadAll(); app.relaunch(); app.exit(0)`。
- **缺口**：向导入口**完全绕过** `BackupRestoreHost`，因此 v2 `.ny` 在向导里走 `restoreBackup` 会因 `isEncrypted(raw)` 解密出 zip 后找不到 `data/` 根布局而失败（`NYENC002` 头非 zip 魔数，`AdmZip` 直接抛错）；且旧 ZIP 未走真解析映射。
- **设计**：向导按钮改为 `backupBus.requestRestore({ path, source: 'settings' })`，统一由 `BackupRestoreHost` 分流（v2 弹口令；zip 走真解析→v2 临时容器→还原；v1 走旧通道）。`Host` 挂在 `main.tsx` 顶层，主窗与小窗共用，因此一条改动同时覆盖两个窗口，且**无需改 MiniChat.tsx / ChatWindow.tsx / App.tsx**。

---

### 2.2 更新器：证据定位与「若为程序缺陷」精确修改点

> **归因结论需实测，本节不预先判定为程序缺陷。** 必须按 PRD B0/B1 完成浏览器直开 / 命令行 / 念语更新器三方对照，填写 URL、HTTP 状态码、重定向链、DNS、TLS、首响应、空闲时长、总耗时、文件大小、失败阶段后，再决定执行哪一分支。

#### 2.2.1 已核实的实现事实

| 项 | 位置 | 事实 |
|---|---|---|
| `.sha256` URL 构造 | `electron/updater.ts:109-119` | **不拼接 URL**；从 `fetchLatestRelease()` 的 `data.assets` 中筛 `/\.sha256$/i`，优先 `name === picked.name + '.sha256'`，否则 `name.includes(version)`，否则 `sums[0]`；使用 `browser_download_url` 透传 |
| Release assets 查询 | `updater.ts:86-127` | `fetch(API_LATEST)`（Node fetch，`Accept: application/vnd.github+json`，`User-Agent: nianyu-client-updater`，20s 总超时 `REQUEST_TIMEOUT_MS`） |
| 安装包下载通道 | `updater.ts:155-236` | `electron.net.request`（Chromium 网络栈，跟随 302 重定向），`netDownloadToFile` 写 `*.part` |
| `.sha256` 下载通道 | `updater.ts:239-283` | `netDownloadToBuffer(url)`，`net.request` 下载到内存（约 90B） |
| **空闲超时实现** | `updater.ts:26, 180-191, 252-261, 280` | `DOWNLOAD_IDLE_TIMEOUT_MS = 30_000`；`resetIdle()` 在 `req.end()` 前立即调用（`:233`、`:280`），由 `resp.on('data')` 重置。**计时从发起请求即开始，覆盖 DNS/TCP/TLS/302 重定向等待阶段，而非仅数据传输阶段** |
| 重定向处理 | `updater.ts:151, 263-267` | 依赖 `net.request` 默认自动跟随；无显式 `redirect` 事件监听与重定向次数/耗时诊断；非 200 一律抛 `HTTP <status>` |
| 重试与 `HashMismatchError` | `updater.ts:27, 142-147, 397-446` | `SHA256_RETRY_MAX = 2`（首次 + 重试 1 次）；**仅 `HashMismatchError` 触发重试**，网络/超时错误立即失败 |
| 错误文案包装 | `updater.ts:423` | `无法获取安装包校验文件（.sha256）：${e.message}，为避免安装损坏的更新包已中止。请到发布页用浏览器手动下载`；内层 `e.message` 来自 `:259` `连接空闲超过 30 秒`；最终由 `:457` 加 `下载更新失败：` 前缀 emit 到 `UpdateStatus.message`，UI 显示在 `Settings.tsx:1994-1995` 与 `1978` toast |
| 临时文件生命周期 | `updater.ts:377-379, 398-402, 437-456` | `target = <downloads>/<assetName>`，`tmp = target + '.part'`；每轮尝试前删除 `target/tmp`；`catch` 内删 `tmp`；成功 `renameSync(tmp, target)`；`runInstaller():469-482` 下载后复检 size 并 `shell.openPath` + `app.quit()` |

#### 2.2.2 若为「程序缺陷」的精确修改点（仅在实测指向 ③ 时实施）

| 优先级 | 文件 + 函数 + 行号 | 修改内容 |
|---|---|---|
| P0-1 | `electron/updater.ts:239-283` `netDownloadToBuffer` | **区分阶段计时**：`resetIdle()` 不再在 `req.end()` 前调用（删 `:280`）；改为 `req.on('response')` 收到首字节头时启动 `readIdleTimer`，仅统计「响应已建立后的数据空闲」；另设 `CONNECT_TIMEOUT_MS`（建议 15s，新增硬编码）覆盖连接/重定向等待，超时文案区分「连接超时」与「读取超时」；监听 `req.on('redirect')` 记录重定向链用于诊断 |
| P0-2 | `electron/updater.ts:86-127` `fetchLatestRelease` | 严格 `.sha256` 配对：仅接受 `name === picked.name + '.sha256'`（大小写不敏感），禁止 `sums[0]` 兜底导致张冠李戴；找不到时在 `LatestInfo` 标 `sumAssetMissing = true`，供 `downloadUpdate` 输出「资源缺失」而非笼统超时 |
| P0-3 | `electron/updater.ts:288-299` `fetchExpectedChecksum` | 解析前校验 `.sha256` 文本形态（可为 `64hex` 或 `64hex  filename`），若带文件名须与 `picked.name` 匹配；不匹配抛 `E_CHECKSUM_ASSET_MISMATCH` |
| P0-4 | `electron/updater.ts:414-435` `downloadUpdate` | 错误分类构造：`E_CONNECT_TIMEOUT` / `E_READ_IDLE_TIMEOUT` / `E_HTTP_STATUS` / `E_CHECKSUM_MISSING` / `E_CHECKSUM_CONTENT` / `HashMismatchError`；新增 `UpdateErrorCode` 字段（可选）供 UI 映射 i18n；资源缺失文案明确「发布包未附带校验文件」 |
| P0-5 | `electron/updater.ts:397-446` 重试循环 | 对可恢复网络错误（连接超时/读空闲超时/HTTP 5xx）加入有界退避重试（建议最多 2 次，间隔 1s/2s，新增硬编码），`HashMismatchError` 仍最多 2 次；用户取消/窗口退出时中止并清理 `.part` |
| P1 | `src/types.ts:1356` `UpdateStatus`、`src/components/Settings.tsx:1994` | 增加错误码字段并接入 i18n 10 处；`UpdatePopup.tsx` 保持不变（只处理 `available`） |

#### 2.2.3 必须保留的安全红线（不可协商）

1. 绝不禁用 SHA-256 校验；`sha256Required`（`latestVersion >= 2.3.51`）时 `.sha256` 缺失/下载失败/解析失败/不匹配一律中止，**不降级为仅大小校验**；
2. 绝不伪造、硬编码或缓存哈希值；`expected` 必须来自本次 Release assets 的 `.sha256` 直链；
3. 校验通过前不 `renameSync(tmp, target)`、不调用 `runInstaller()`；失败必清 `.part`，不留可被误装的残留；
4. `runInstaller()` 的 `assetSize` 复检与 `sha256File` 流式计算保留；
5. 若归因是 ①网络或 ②发布资源缺失，**不改安全逻辑**，只改善超时语义/错误文案/重试退避或走发布侧补齐资产。

---

### 2.3 标题栏：原始行为、根因与新方案

#### 2.3.1 v3.0.30 原始行为（已核实）

- `src/components/CustomTitleBar.tsx:112`：`if (!isMini && isMax) return;` —— 主窗最大化时 `mousedown` 直接返回，**拖动完全无效**（PM 指出的行为属实）。
- 普通拖动：`:115` 抓偏移 `dragOffRef = { x: e.screenX - window.screenX, y: e.screenY - window.screenY }`；`:118-154` rAF 合帧，`mousemove` 计算 `e.screenX - dragOff.x` → `api.windowDragTo(x,y)`，每帧最后一次坐标；`mouseup` 取消 rAF 并补发末帧。
- 主进程 `electron/main.ts:9012-9026`：`ipcMain.on('window-drag-to')` 校验有限数后 `safeSetPosition(win, Math.round(x), Math.round(y))`（`safeWindowGeometry.ts`），DIP 坐标。
- 双击：`CustomTitleBar.tsx:171-173` `onDoubleClick` → `toggleMax()` → `api.windowControl('maximize'|'unmaximize')`（`main.ts:9002-9010`）。
- 窗口尺寸位置记忆：`main.ts:603-619` `scheduleSaveBounds()` 用 `getNormalBounds()` 存 `settings.windowBounds`（含 `isMaximized`），400ms 防抖；`main.ts:784-820` 最大化时 `setResizable(false)`（win32）、`unmaximize` 恢复 `true`，并有 `resize` 事件兜底强制 `unmaximize`；`did-finish-load` 推送 `window-state-change`。
- 单光标门控：`electron/cursorCoverState.ts`、`electron/floatingBall.ts:374-417,575-591,1287-1291`、`src/App.tsx:337-356`、`src/components/MiniChat.tsx:512-527` —— `covered` 电平变化沿/重推驱动 `cursor-gate-off`，**拖动链路不得触碰任何光标绘制或 `setCursor`**。

#### 2.3.2 已回退补丁为何不能用（证据）

`.probe-evidence/rollback-backup-dragfix-20261222-105707/main.ts:9025-9094`：新增 `TITLE_DRAG_TICK_MS=16` + `setInterval(stepTitleDrag,16)` + `screen.getCursorScreenPoint()` 全局轮询 + `window-drag-start/end`，彻底替换渲染层 rAF `window-drag-to`。
其自述根因恰恰是「快速拖动把窗口从光标下移开 → mousemove/mouseup 丢失 → 光标回到窗内一次追平 = 瞬移」；改成 16ms 轮询后反而引入：固定 16ms tick 与 DWM 刷新不同步（卡顿）、`getCursorScreenPoint()` 成为与动态光标引擎竞争的第二光标数据源（双光标）、跨屏/缩放时偏移重算跳变。**本方案明确禁止复用上述三件套。**

#### 2.3.3 新方案：一次性状态交接 + 保留 rAF 合帧

**职责划分**：

| 层 | 职责 | 不做什么 |
|---|---|---|
| 渲染层 `CustomTitleBar.tsx` | ① `mousedown` 时若 `isMax` 只**记录**待还原抓取参数（不立即 unmaximize，以让双击正常触发）；② `mousemove` 超过阈值 `MAX_DRAG_THRESHOLD_PX=3` 时发起一次 `api.windowBeginMaxDragRestore()`；③ 收到 `normalBounds` 后按抓取比例换算 `dragOffRef`，设置 `isMax=false` 并**当作普通拖动**继续走既有 rAF `window-drag-to`；④ `mouseup` 清待还原态，必要时抑制紧随的 `dblclick` | 不开定时器、不轮询光标、不改光标样式 |
| 主进程 `electron/main.ts` | ① 新增 `ipcMain.handle('window:beginMaxDragRestore')`：仅当 `win.isMaximized()` 时 `win.unmaximize()`（触发既有 `unmaximize` → `setResizable(true)` + `window-state-change(false)` + `scheduleSaveBounds()`），返回 `{ restored: true, normalBounds: win.getNormalBounds(), workArea: screen.getDisplayMatching(win.getBounds()).workArea }`；否则返回 `{ restored: false }`；② `window-drag-to` 保持原签名，仅增加**目标显示器工作区钳制**防止窗口完全脱离屏幕 | 不设 `setInterval`、不调用 `screen.getCursorScreenPoint()`、不改 `cursorCoverState` / `floatingBall` |
| `preload.ts` / `src/ipc.ts` | 各追加 1 个 invoke 桥 `windowBeginMaxDragRestore()` | 不改任何既有签名 |

**坐标换算（DIP / 屏幕 / 多屏 / DPI）**：

1. 最大化时：`window.screenX/screenY` = 所在显示器工作区原点（DIP），`window.outerWidth` = 最大化宽度（与 `e.screenX` 同一屏幕坐标系，和普通拖动完全一致）。
2. 抓取比例：`ratioX = clamp((e.screenX - window.screenX) / Math.max(1, window.outerWidth), 0, 1)`；抓取纵向偏移：`offsetY = clamp(e.screenY - window.screenY, 0, titleBarHeight)`（`titleBarHeight` 取 `titleRef.current.getBoundingClientRect().height`，与 `e.screenY` 同坐标系）。
3. 首次还原帧：`pendingX = e.screenX - ratioX * normalBounds.width`，`pendingY = e.screenY - offsetY`；其中 `ratioX * normalBounds.width` 是「光标在还原后窗口标题栏内的水平位置」，保证**抓取点不跳**：光标位于屏幕 50% 处时，还原窗口的 50% 处仍在光标下，然后 1:1 跟手。
4. 后续移动：沿用 `e.screenX - dragOffRef.current.x`（与未最大化分支**逐字相同**），每帧一次 `window-drag-to`，`safeSetPosition` 接收 DIP 整数。
5. 多屏/DPI：不做任何手工 DPI 缩放乘法（Electron `BrowserWindow.setPosition` / `getNormalBounds` / `screen.workArea` 统一为 DIP，跨屏由系统坐标空间自动连续）；主进程对 `window-drag-to` 目标点按 `screen.getDisplayMatching({x,y,width,height})` 求工作区，钳制 `y >= wa.y` 且保证窗口与工作区水平重叠 ≥ `MIN_VISIBLE_WIDTH=100`，避免拖出不可达区域。

**与双击/按钮/单光标共存**：
- 阈值内松开（<3px）→ 未调用 `unmaximize`，`dblclick` 正常 `toggleMax()` 还原；
- 超阈值后立刻 `unmaximize` 并置 `suppressNextDblClickRef` 300ms，避免还原动作与后续 `dblclick` 叠加；
- `.ctb-btn, .ctb-right, .mini-title-btns` 过滤保留，按钮点击不触发拖动；
- 全程不触碰 `cursorCoverState.ts` / `floatingBall.ts` / `App.tsx` / `MiniChat.tsx` 的光标门控；单光标引擎不会收到第二数据源，也没有 lerp/缓动追赶。

**为什么不会重现卡顿/瞬移/双光标**：
- 无 `setInterval` 16ms 轮询，采样率由 `mousemove` + `requestAnimationFrame` 决定，与显示刷新对齐；
- 无 `screen.getCursorScreenPoint()` 轮询，光标坐标只来自 `mousemove` 事件，窗口移动不会「把光标甩出窗口」导致丢失 `mouseup`；
- 只有一次同步的 `unmaximize` 状态交接，之后与普通拖动共用同一条 `window-drag-to` 通道，无双套状态机竞态；
- `window-state-change(false)` 由既有 `unmaximize` 事件推送，光标覆盖电平沿用既有重推逻辑，无需新增光标同步。

---

### 2.4 初始设置主题：默认口径与全主题适配

#### 2.4.1 全部默认 `'wechat'` 出现处（逐一核实）

| 文件:行 | 现值 | 改动性质 |
|---|---|---|
| `src/types.ts:1522` | `DEFAULT_SETTINGS.theme: 'wechat'` | **改为 `'galaxy'`**（唯一真源；`db.ts:1278` `{...DEFAULT_SETTINGS, ...raw}` 保证已有偏好不被覆盖） |
| `src/theme/ThemeContext.tsx:15` | `Ctx` 默认值 `'wechat'` | 改为 `'galaxy'`（首帧兜底） |
| `src/theme/ThemeContext.tsx:35` | `useState<ThemeName>('wechat')` | 改为 `'galaxy'` |
| `src/theme/ThemeContext.tsx:41, 50, 133` | `s.theme || 'wechat'` | 改为 `s.theme || 'galaxy'`（三处） |
| `src/components/OnboardingWizard.tsx:50` | `useState<ThemeName>(settings?.theme || 'wechat')` | 改为 `settings?.theme || 'galaxy'` |
| `src/components/MiniChat.tsx:1126` | `setAttribute('data-theme', settings.theme || 'wechat')` | 改为 `'galaxy'`（**小窗同步检查**） |
| `src/floating-ball.ts:277` | `setAttribute('data-theme', theme \|\| 'wechat')` | 改为 `'galaxy'`（**公共模块同步检查**） |
| `src/notify.ts:30, 61` | `NOTIFY_THEME_PALETTES.wechat` 兜底 | 改为 `galaxy` 兜底（保留 `wechat` 调色板本体供用户选择） |
| `src/components/Settings.tsx:121` / `src/i18n/translations.ts:1243,3472` / `src/theme/variables.css:178` | 主题列表、名称、CSS 定义 | **保留不动**（14 套主题之一） |

#### 2.4.2 「仅首次初始化生效、不覆盖已有偏好」判定口径

- **唯一判定**：`settings.json` 不存在（或 `settings.theme` 字段缺失）→ `db.ts:1366` 返回 `DEFAULT_SETTINGS` → `theme='galaxy'`、`firstRunDone=false` → 弹向导默认选中「雾紫银河」。
- **已有用户**：`settings.json` 存在且 `raw.theme` 为任意合法值（含 `'wechat'`）→ `merged = {...DEFAULT_SETTINGS, ...raw}` 中 `raw.theme` 覆盖默认；`db.ts:1309` 对缺 `firstRunDone` 的老用户强制 `true`，不弹向导、不写回主题。
- **边缘用户（settings.json 存在但无 theme 键）**：`DEFAULT_SETTINGS.theme='galaxy'` 补齐，不会覆盖任何已有偏好（该键本就不存在）；符合 PRD §5 意图。
- **禁止**：不在 `db.ts` 里加「若 theme==='wechat' 则改 galaxy」的迁移逻辑——那会把老用户偏好改掉。

#### 2.4.3 全主题适配（14 套，使用现有变量，不硬编码颜色）

`OnboardingWizard.tsx` 当前硬编码色：`#e06c75`（`:248` 删除按钮、`:257` 模型必填提示）、`#fff`（`:345` 默认徽标文字）；`index.css` 的 `.theme-card`（`:2763-2781`）缺少 hover/focus/disabled 与背景令牌。改造方案：

| 控件/状态 | 使用现有令牌 | 说明 |
|---|---|---|
| 步骤指示器 | `var(--color-primary)` / `var(--color-border)` | 已有；补充 `aria-label` 与对比度复核 |
| 主题卡片默认/hover/选中/焦点 | `background: var(--color-panel-alt)`、`border: var(--color-border)`、`hover: var(--color-hover)`、`active: var(--color-primary)`、`:focus-visible` 用 `var(--color-primary)` 2px outline、`color: var(--color-text)` / `var(--color-text-secondary)` | `.theme-card` 在 `index.css:2763` 增补 hover/focus/disabled，所有 14 套主题自动继承 |
| 删除/必填提示 | `var(--color-danger-solid)` 配 `var(--color-danger-solid-text)`；或 `var(--color-danger)` 文字 | 替换 `#e06c75`（该色在浅色主题下对比度不足） |
| 默认徽标 | `background: var(--color-primary)` + `color: var(--color-primary-text)` | 替换 `#fff`，适配亮/暗主色 |
| 输入框 / textarea | 已有 `var(--color-input-bg)` / `var(--color-text)` / `var(--color-border)`；补 `:focus` 边框 `var(--color-primary)` | `:278-294` 保持一致 |
| 按钮（主/次/禁用） | 复用 `.btn-primary` / `.btn-ghost` 与其 `:hover/:disabled/:focus-visible` | 不新增颜色 |
| 弹窗容器 / 滚动条 | `.ob-modal` + `.modal-head/body` 已有 `var(--color-panel)` / `var(--color-border)`；滚动条 `::-webkit-scrollbar-thumb` 已有 `var(--color-border)` / `var(--color-text-secondary)` | `index.css:2784-2794` |
| 复选框/单选 | 原生控件由浏览器按 `color-scheme` 渲染；`html[data-theme]` 不显式设 `color-scheme` 的暗色主题需复核 | 若 QA 发现暗色主题复选框不可读，再在 `variables.css` 对应主题块补 `color-scheme: dark`（属于主题变量体系，不硬编码颜色） |

**验收**：对 14 套主题 × 向导 5 步 × 控件 4 态（默认/悬停/焦点/选中或禁用）跑 `scripts/verify-contrast-dark-v3026.mjs` 扩展脚本，WCAG AA（正文 ≥4.5:1、大字/控件边框 ≥3:1）。

---

## 3. 文件清单（相对路径 + 改动性质）

> 图例：**新增** / **修改** / **仅检查**（不改或仅核对）。「影响小窗/公共模块」列标注是否触及 `MiniChat.tsx` 或公共模块。

| 文件 | 改动性质 | 关联任务 | 影响小窗/公共模块 |
|---|---|---|---|
| `docs/handoff-v3.0.31.md`（新克隆交接说明） | 新增 | T01 | 否 |
| `scripts/verify-v3031-baseline.mjs` | 新增 | T01 | 否 |
| `electron/updater.ts` | 修改（仅当实测归因 ③） | T02 | 公共（主进程更新器） |
| `src/types.ts` | 修改（`DEFAULT_SETTINGS.theme`，及条件性 `UpdateStatus.errorCode`） | T02/T03 | **公共**（双窗共享类型） |
| `src/components/Settings.tsx` | 修改（更新错误码展示；备份转换按钮接新通道、文案） | T02/T03 | 仅主窗 |
| `electron/legacyZipConverter.ts` | **新增** | T03 | 公共（主进程模块） |
| `electron/backup.ts` | 仅检查（旧 `convertLegacyBackup` **保持不动**） | T03 | 公共 |
| `electron/portableBackup.ts` | 修改（`buildRestoreUnits` 仅对存在源建单位，允许 `userdata/` 缺省） | T03 | 公共 |
| `electron/main.ts` | 修改（新增 `backup:convertLegacyToV2` / `backup:importLegacyZip`；T04 拖动助手） | T03/T04 | 公共（主进程） |
| `electron/preload.ts` | 修改（追加 2~3 个 `NianyuAPI` 方法） | T03/T04 | **公共**（双窗） |
| `src/ipc.ts` | 修改（同名同签名透传） | T03/T04 | **公共**（双窗） |
| `src/utils/backupBus.ts` | 仅检查（如需新增转换进度事件则追加，不破坏三事件） | T03 | **公共**（双窗） |
| `src/components/BackupRestoreHost.tsx` | 修改（zip 分流真解析导入、进度/迁移报告、转换口令展示） | T03 | **公共**（主窗+小窗共用入口） |
| `src/components/OnboardingWizard.tsx` | 修改（默认 galaxy、硬编码色替换、恢复入口改 bus） | T03 | 仅主窗 |
| `src/components/PassphraseDialog.tsx` | 仅检查（复用展示/输入两态，必要时加进度/报告槽位） | T03 | 公共 |
| `src/theme/ThemeContext.tsx` | 修改（4 处默认 `'wechat'` → `'galaxy'`） | T03 | **公共**（三窗） |
| `src/theme/variables.css` | 仅检查（仅在暗色主题复选框不可读时补 `color-scheme`） | T03 | 公共 |
| `src/styles/index.css` | 修改（`.theme-card` hover/focus/disabled/背景令牌） | T03 | 公共 |
| `src/components/MiniChat.tsx` | 修改（`:1126` 默认 `'galaxy'`；**其余光标链路零改动**） | T03 | **是小窗** |
| `src/floating-ball.ts` | 修改（`:277` 默认 `'galaxy'`；光标逻辑零改动） | T03 | 公共 |
| `src/notify.ts` | 修改（`:30,61` 兜底调色板 `'galaxy'`） | T03 | 公共 |
| `src/i18n/translations.ts` + `src/i18n/locales/{de,es,fr,ja,ko,pt,ru,zh-Hant}.json` | 修改（**10 处同步**） | T02/T03/T05 | 公共 |
| `scripts/i18n-v3031.mjs` | 新增（10 处注入脚本，仿 `i18n-v3030.mjs`） | T05 | 否 |
| `src/components/CustomTitleBar.tsx` | 修改（最大化拖动阈值分流 + 抓取比例换算） | T04 | 仅主窗（`variant='mini'` 路径不变） |
| `electron/safeWindowGeometry.ts` | 修改（可选追加目标工作区钳制纯函数 `clampToDisplayWorkArea`） | T04 | 公共 |
| `scripts/verify-v3031-legacy-converter.mjs` | 新增（构造样本 + 映射证据 + 安全闸门） | T03/T05 | 否 |
| `scripts/verify-v3031-drag-restore.mjs` | 新增（拖动状态机与坐标换算是/非回归闸门） | T04/T05 | 否 |
| `scripts/verify-v3031-theme-onboarding.mjs` | 新增（14 主题 × 向导对比度 + 已有偏好不覆盖） | T03/T05 | 否 |
| `scripts/verify-v3031-updater.mjs` | 新增（安全红线 + 错误分类闸门；实测归因后定稿） | T02/T05 | 否 |
| `scripts/verify-i18n-coverage.mjs` | 仅检查（全绿） | T05 | 否 |
| `使用说明.md`、`版本更新记录.md`、`README.md`、`GuideView.tsx`、`硬编码清单.md`、`docs/settings-index*`（按现状索引文件） | 修改（G5 文档同步铁律） | T05 | `GuideView` 仅主窗；`硬编码清单` 公共 |
| `package.json` | 修改（版本 `3.0.31`） | T05 | 公共 |

---

## 4. 数据结构与接口

### 4.1 类图

```mermaid
classDiagram
    class LegacyZipConverter {
        +string META_NAME
        +string LEGACY_META_NAME
        +number MAX_ENTRIES
        +convertLegacyZipToV2(opts LegacyConvertOptions) LegacyConvertResult
        +analyzeLegacyZip(zipPath string) LegacyConversionReport
        +mapEntryName(rawName string, rootIsData boolean) string
        +assertSafeEntry(entryName string, tmpDir string) void
    }
    class LegacyConvertOptions {
        +string zipPath
        +string destPath
        +string userData
        +string appVersion
        +Buffer masterKey
        +onProgress(p LegacyProgress) void
    }
    class LegacyConvertResult {
        +string path
        +string passphrase
        +LegacyConversionReport report
    }
    class LegacyConversionReport {
        +number migratedFiles
        +number migratedBytes
        +LegacySkippedItem[] skipped
        +string appVersion
        +LegacyProgress[] progress
    }
    class LegacySkippedItem {
        +string path
        +string reason
    }
    class LegacyProgress {
        +number done
        +number total
        +string current
    }
    class PortableBackupService {
        +string dataDir
        +string userData
        +createPortableBackup(dest string, appVersion string) PortableCreateResult
        +restorePortableBackup(backupPath string, passphrase string) void
        +peekBackupInfo(backupPath string) BackupPeekInfo
        +detectBackupKind(buf Buffer) BackupKind
    }
    class AtomicRestorer {
        +RestoreUnit[] units
        +string tmpDir
        +plan() void
        +backupOlds() void
        +replaceAll() void
        +rollback() void
        +commit() void
        +execute() void
    }
    class UpdaterService {
        +string OWNER
        +string REPO
        +number DOWNLOAD_IDLE_TIMEOUT_MS
        +number SHA256_RETRY_MAX
        +fetchLatestRelease() Promise~LatestInfo~
        +netDownloadToBuffer(url string) Promise~Buffer~
        +netDownloadToFile(url string, dest string) Promise~Object~
        +fetchExpectedChecksum(url string, size number) Promise~string~
        +downloadUpdate() Promise~UpdateStatus~
        +runInstaller() boolean
    }
    class TitleBarDragController {
        +boolean dragRef
        +Object dragOffRef
        +PendingMaxDrag pendingMaxRef
        +boolean suppressNextDblClickRef
        +handleMouseDown(e MouseEvent) void
        +onMouseMove(e MouseEvent) void
        +onMouseUp() void
        +tryBeginMaxDragRestore(e MouseEvent) Promise~boolean~
    }
    class MainDragHandlers {
        +handleBeginMaxDragRestore(win BrowserWindow) Object
        +handleDragTo(win BrowserWindow, x number, y number) void
    }
    class BackupRestoreHost {
        +handleRequest(req RestoreRequest) Promise~void~
        +submitPass(pass string) Promise~void~
        +handleLegacyZip(path string) Promise~void~
    }
    class ThemeProvider {
        +ThemeName theme
        +AppSettings settings
        +setTheme(t ThemeName) void
        +reloadSettings() Promise~void~
    }

    LegacyZipConverter ..> LegacyConvertOptions : uses
    LegacyZipConverter ..> LegacyConvertResult : returns
    LegacyConvertResult *-- LegacyConversionReport
    LegacyConversionReport *-- LegacySkippedItem
    LegacyConversionReport *-- LegacyProgress
    LegacyZipConverter --> PortableBackupService : reuses wrap/header/crypto
    PortableBackupService --> AtomicRestorer : execute
    BackupRestoreHost --> LegacyZipConverter : via IPC
    BackupRestoreHost --> PortableBackupService : via IPC
    TitleBarDragController --> MainDragHandlers : window:beginMaxDragRestore / window-drag-to
    ThemeProvider --> BackupRestoreHost : theme vars
```

配套的 `classDiagram` 已独立保存至 `docs/v3.0.31-class.mermaid`。

### 4.2 新增/改动接口签名

```ts
// electron/legacyZipConverter.ts（纯 Node，零 electron import，便于 QA esbuild 抠出直跑）
export interface LegacyConvertOptions {
  zipPath: string;
  destPath: string;        // 调用方给出不覆盖的 .ny 目标（或临时路径）
  userData: string;        // 用于 loadKeyOrThrow(userData/nianyu-master.key)
  appVersion: string;
  masterKey?: Buffer;      // QA 注入；生产省略时读本机主密钥
  onProgress?: (p: LegacyProgress) => void;
}
export interface LegacyProgress { done: number; total: number; current: string; }
export interface LegacySkippedItem { path: string; reason: string; }
export interface LegacyConversionReport {
  migratedFiles: number;
  migratedBytes: number;
  skipped: LegacySkippedItem[];
  appVersion: string | null;
}
export interface LegacyConvertResult {
  path: string;
  passphrase: string;      // 一次性，不落盘
  report: LegacyConversionReport;
}
export function convertLegacyZipToV2(opts: LegacyConvertOptions): LegacyConvertResult;
export function analyzeLegacyZip(zipPath: string): LegacyConversionReport; // 只读预检，零写入

// electron/portableBackup.ts（唯一改动）
function buildRestoreUnits(...): RestoreUnit[];
// 规则：'data' 必须存在；其余 userdata 源仅当 fs.existsSync(srcPath) 时 push，
// 否则跳过（与 collectFullStateSources 的「仅收录已存在项」语义对齐）。

// 新增 IPC 通道（electron/main.ts 注册 → preload.ts → src/ipc.ts 透传）
'backup:convertLegacyToV2': (zipPath: string) => Promise<LegacyConvertResult>;
'backup:importLegacyZip':   (zipPath: string) => Promise<{ report: LegacyConversionReport }>;
'window:beginMaxDragRestore': () => Promise<{
  restored: boolean;
  normalBounds?: { x: number; y: number; width: number; height: number };
  workArea?: { x: number; y: number; width: number; height: number };
}>;

// 标题栏拖动 IPC 契约（保留既有，不新增轮询通道）
'window-drag-to': (x: number, y: number) => void;  // 既有；x/y 为 DIP 屏幕坐标，有限数护栏 + 工作区钳制
'window-control': (action: 'minimize'|'maximize'|'unmaximize'|'close') => void; // 既有
'window-state-change': (isMaximized: boolean) => void; // 既有，主进程 push
```

### 4.3 旧→新备份字段映射表

见 §2.1.3（M1–M9 完整映射与无法迁移清单）。

---

## 5. 程序调用流程

### 5.1 备份导入 / 旧 ZIP → v2 真解析转换（时序图）

```mermaid
sequenceDiagram
    actor U as 用户
    participant OW as OnboardingWizard / Settings
    participant BH as BackupRestoreHost
    participant API as ipc.ts + preload.ts
    participant MAIN as electron/main.ts
    participant LZC as legacyZipConverter.ts
    participant PB as portableBackup.ts
    participant SS as secureStore.ts

    U->>OW: 选择备份文件（含 .zip / .ny）
    OW->>API: backupBus.requestRestore({path, source})
    API->>BH: onRequestRestore
    BH->>API: peekBackupInfo(path)
    API->>MAIN: backup:peekInfo
    MAIN->>PB: peekBackupInfo(path)
    PB-->>BH: {kind, appVersion, format, size}

    alt kind == 'v2'
        BH->>API: updateStatus + showConfirm(高版本告警)
        BH->>BH: 弹 PassphraseDialog(input)
        U->>BH: 输入一次性口令
        BH->>API: restorePortableBackup(path, pass)
        API->>MAIN: backup:restorePortable
        MAIN->>PB: restorePortableBackup(...)
        PB->>SS: unwrapMasterKey + decryptBackup
        PB->>PB: AtomicRestorer.execute() 6+1 目标
        PB->>SS: resetKeyCache()
        MAIN->>MAIN: dm.reloadAll(); app.relaunch(); app.exit(0)
    else kind == 'zip'（旧明文 ZIP）
        BH->>API: showConfirm(导入迁移说明)
        BH->>API: importLegacyZip(path)
        API->>MAIN: backup:importLegacyZip
        MAIN->>LZC: analyzeLegacyZip + convertLegacyZipToV2(tempDest, userData)
        LZC->>LZC: 逐条目解析 + 路径穿越校验 + 排除项过滤
        LZC->>SS: loadKeyOrThrow(userData/nianyu-master.key)
        LZC->>PB: generatePassphrase + wrapMasterKey + buildHeader
        LZC->>LZC: 重建 data/ + 升级 _backup_meta.json(format:2)
        LZC->>SS: encryptBackup(zipBuf, masterKey)
        LZC->>LZC: writeAtomic(.nyenc.tmp + renameSync)
        LZC-->>MAIN: {path: tempV2, passphrase, report}
        MAIN->>PB: restorePortableBackup(tempV2, passphrase)
        PB->>SS: unwrap + decrypt + AtomicRestorer.execute()
        MAIN->>MAIN: 清理 tempV2（finally 必删）
        MAIN->>MAIN: dm.reloadAll(); app.relaunch(); app.exit(0)
    else kind == 'v1'
        BH->>API: showConfirm + restoreBackup(path)
        API->>MAIN: backup:restore
        MAIN->>MAIN: 既有 v1 原子四步 + relaunch
    end

    Note over U,LZC: 快速转换按钮走 backup:convertLegacyToV2：<br/>独立新文件 + 一次性口令弹窗 + 迁移报告<br/>原 ZIP 字节/mtime 不变；失败 finally 删除半成品
```

### 5.2 最大化标题栏拖动还原（时序图）

```mermaid
sequenceDiagram
    actor U as 用户
    participant CTB as CustomTitleBar.tsx
    participant PRE as preload + ipc.ts
    participant MAIN as electron/main.ts
    participant SAFE as safeWindowGeometry.ts
    participant CUR as cursorCoverState / floatingBall

    U->>CTB: mousedown（isMax === true）
    CTB->>CTB: 记录 pendingMaxDrag{startX,startY,ratioX,offsetY}
    Note over CTB: 不立即 unmaximize，保留双击最大化/还原

    U->>CTB: mousemove（位移 < 3px）
    CTB->>CTB: 不动作，等待阈值

    U->>CTB: mousemove（位移 ≥ 3px）
    CTB->>PRE: windowBeginMaxDragRestore()
    PRE->>MAIN: invoke window:beginMaxDragRestore
    MAIN->>MAIN: win.unmaximize() → unmaximize 事件
    MAIN->>CUR: pushWindowState(false) + scheduleSaveBounds()
    MAIN-->>CTB: {restored:true, normalBounds, workArea}
    CTB->>CTB: dragOff = {x: ratioX*normalBounds.width, y: offsetY}
    CTB->>CTB: setIsMax(false); suppressNextDblClick(300ms)
    CTB->>PRE: windowDragTo(e.screenX - dragOff.x, e.screenY - dragOff.y)
    PRE->>MAIN: window-drag-to(x, y)
    MAIN->>SAFE: clampToDisplayWorkArea + safeSetPosition(win, x, y)

    loop 后续每次 mousemove（rAF 合帧，每帧末位一次）
        U->>CTB: mousemove
        CTB->>PRE: windowDragTo(e.screenX - dragOff.x, e.screenY - dragOff.y)
        PRE->>MAIN: window-drag-to
        MAIN->>SAFE: safeSetPosition（DIP）
    end

    U->>CTB: mouseup
    CTB->>PRE: 补发末帧 windowDragTo（既有逻辑）
    CTB->>CTB: dragRef=false; clear pendingMaxDrag
    Note over CTB,MAIN: 全程零 setInterval、零 getCursorScreenPoint 轮询、<br/>零光标 API 调用 → 单光标门控链路零改动
```

### 5.3 更新器下载 + SHA-256 校验（时序图，条件性修改点标注）

```mermaid
sequenceDiagram
    actor U as 用户
    participant ST as Settings.tsx
    participant UPD as electron/updater.ts
    participant GH as GitHub Releases
    participant NET as electron.net (Chromium)

    U->>ST: 点击「检查更新」/「下载更新」
    ST->>UPD: update:check / update:download
    UPD->>GH: fetch(API_LATEST) [Node fetch, 20s]
    GH-->>UPD: assets[] (Setup.x.exe + Setup.x.exe.sha256)
    UPD->>UPD: 严格配对 .sha256（仅当实测归因 ③ 时禁止 sums[0] 兜底）
    UPD->>NET: netDownloadToFile(assetUrl → *.part) [30s 读空闲]
    NET-->>UPD: received, total
    UPD->>UPD: sha256File(tmp) 流式计算
    UPD->>NET: netDownloadToBuffer(sumAssetUrl) [仅当实测归因 ③ 时区分连接/读空闲超时]
    NET-->>UPD: .sha256 文本
    UPD->>UPD: 解析 64hex + 大小校验（严格必选 ≥2.3.51）
    alt 校验通过
        UPD->>UPD: renameSync(tmp, target); emit downloaded
        U->>ST: 点击「安装」
        ST->>UPD: update:install
        UPD->>UPD: size 复检 → shell.openPath → app.quit()
    else 任一失败或缺失
        UPD->>UPD: 删除 *.part；绝不安装
        UPD-->>ST: emit error + 分类文案（连接/读空闲/HTTP/资源缺失/哈希不匹配）
    end
```

配套时序图已独立保存至 `docs/v3.0.31-sequence.mermaid`。

---

## 6. 有序任务列表（按用户优先级，可直接交付工程师）

> 团队任务映射：T01→#3、T02→#4、T03→#5（**备份转换 + 主题合并实施，二者同属团队 #5 且共享向导/入口文件**）、T04→#6、T05→#7+#8。
> 依赖简短原则：T02/T03/T04 均只依赖 T01，彼此可并行，仅 T05 汇总。

### T01 — 基线重建与工程基础设施 ｜ P0 ｜ 依赖：无

- **源/目标文件**：`docs/handoff-v3.0.31.md`（新增）、`scripts/verify-v3031-baseline.mjs`（新增）、`package-lock.json` / `package.json`（仅读取核验，不修改）
- **对应团队任务**：#3
- **实施顺序**：完整现状备份（tracked 修改 + untracked + 用户数据/密钥/QA 证据 + SHA256 清单，落源码目录外）→ 全新克隆到 `H:/NY/Nianyu-v3.0.30`（或带时间戳）→ 核验 `git rev-parse v3.0.30`=`9611029b…`、HEAD tree=`8bdda48c…`、`git status --short` 为空 → `npm ci`、`npm run typecheck`、`npm run build` → 写交接说明。
- **验收点**：三项命令 0 退出码并留存输出；用户数据目录前后文件清单与哈希完全一致；旧目录未知文件零覆盖；确认新克隆中无回退补丁残留（`grep window-drag-start` 命中 0）。

### T02 — 更新器 `.sha256` 故障三方对照与条件性修复 ｜ P0 ｜ 依赖：T01

- **源文件**：`electron/updater.ts`、`src/types.ts`（条件性）、`src/components/Settings.tsx`（条件性）、`src/i18n/translations.ts` + 8 locales（条件性）、`scripts/verify-v3031-updater.mjs`（新增）
- **对应团队任务**：#4
- **实施顺序**：先完成浏览器直开 / curl / 念语更新器三方对照证据表 → 归因三分类 → 仅当 ③程序缺陷按 §2.2.2 修改，若 ①/② 仅改文案/重试/退避或走发布侧 → 构造 5 类用例（正常、断网、资产缺失、哈希不匹配、用户取消）→ 安全红线逐条断言。
- **验收点**：证据表完整；四类以上错误文案可区分；安全红线 5 条全绿；`.part` 无残留；i18n 10 处齐备；`硬编码清单.md` 同步新增超时/重试阈值。

### T03 — 备份真解析转换 + 初始设置主题 ｜ P0 ｜ 依赖：T01

- **源文件**：`electron/legacyZipConverter.ts`（新增）、`electron/portableBackup.ts`、`electron/main.ts`、`electron/preload.ts`、`src/ipc.ts`、`src/components/BackupRestoreHost.tsx`、`src/components/OnboardingWizard.tsx`、`src/components/Settings.tsx`、`src/theme/ThemeContext.tsx`、`src/styles/index.css`、`src/components/MiniChat.tsx`、`src/floating-ball.ts`、`src/notify.ts`、`src/types.ts`、`src/i18n/*`（10 处）、`scripts/verify-v3031-legacy-converter.mjs`（新增）、`scripts/verify-v3031-theme-onboarding.mjs`（新增）
- **对应团队任务**：#5
- **实施顺序**：① `legacyZipConverter.ts` 纯函数 + 构造样本闸门（含路径穿越、无密钥、失败原子、原文件哈希/mtime 不变、映射证据）→ ② `portableBackup.ts` 可选 userData 单位 → ③ IPC 与 Host/向导分流（含进度与迁移报告）→ ④ `DEFAULT_SETTINGS.theme` 与全部默认出现处改 `galaxy` + 向导 CSS 令牌化 → ⑤ 14 主题对比度与老用户偏好不覆盖验证 → ⑥ 10 处 i18n 同步。
- **验收点**：构造样本（须标注**非真实用户备份**）经真解析映射后导入成功；转换产物为 `NYENC002` 112B 头、含一次性口令、可跨机还原；原 ZIP 哈希不变；失败无残缺文件；大文件异步进度 UI 可响应；首次默认 `galaxy`、老用户主题不变；14 主题 WCAG AA；MiniChat 除 `:1126` 外 diff 0。

### T04 — 最大化标题栏拖动还原 ｜ P0 ｜ 依赖：T01

- **源文件**：`src/components/CustomTitleBar.tsx`、`electron/main.ts`、`electron/safeWindowGeometry.ts`、`electron/preload.ts`、`src/ipc.ts`、`scripts/verify-v3031-drag-restore.mjs`（新增）、`硬编码清单.md`
- **对应团队任务**：#6
- **实施顺序**：① 先跑基线验证脚本记录 v3.0.30 原始行为（最大化拖动无效）→ ② 新增 `window:beginMaxDragRestore` + `window-drag-to` 工作区钳制 → ③ `CustomTitleBar.tsx` 阈值分流、抓取比例换算、接入既有 rAF 链 → ④ 快速拖动/双击/按钮/多屏/DPI/单光标回归。
- **验收点**：最大化拖动自动还原且连续跟手、抓取点无跳变；普通拖动不退化；双击最大化/还原与三按钮正常；多屏不同 DPI 跨屏位置正确；`grep 'window-drag-start\|TITLE_DRAG_TICK_MS\|getCursorScreenPoint'` 在拖动相关文件命中 0；单光标门控 6 文件 diff 0、无字形 lerp/缓动追赶。

### T05 — 全量 QA、文档同步与 v3.0.31 发版 ｜ P0 ｜ 依赖：T02, T03, T04

- **源文件**：`scripts/i18n-v3031.mjs`（新增）、`scripts/verify-i18n-coverage.mjs`（仅检查）、`使用说明.md`、`版本更新记录.md`、`README.md`、`src/components/GuideView.tsx`、`硬编码清单.md`、`package.json`、`docs/handoff-v3.0.31.md`
- **对应团队任务**：#7, #8
- **实施顺序**：全量 QA 独立验收 → G3–G7 逐项核对（署名「前方」、i18n 10 处、5 份文档 + 设置索引 + MiniChat、动画三档开关、硬编码清单位置+用途、单光标）→ 版本号 `3.0.31` → 仅通过 tag 发版（main 冻结）→ 回读远端 tag/commit/tree 一致、工作区干净 → 回收站最终清空；**绝不执行关机/重启**。
- **验收点**：PRD §4 全部勾选项通过；远端 tag `v3.0.31` 回读 tree 与本地一致；报告明确标注样本限制与更新器归因证据。

### 任务依赖图

```mermaid
graph LR
  T01["T01 基线重建<br/>团队 #3"] --> T02["T02 更新器<br/>团队 #4"]
  T01 --> T03["T03 备份真转换+主题<br/>团队 #5"]
  T01 --> T04["T04 最大化拖动<br/>团队 #6"]
  T02 --> T05["T05 QA+文档+发版<br/>团队 #7/#8"]
  T03 --> T05
  T04 --> T05
```

---

## 7. 依赖包

**不新增任何第三方依赖。** 理由：
- ZIP 读写：`adm-zip@^0.5.16`（已装，`electron/backup.ts` 与 `portableBackup.ts` 已用）；
- 加密/KDF：`node:crypto`（`aes-256-gcm`、`scryptSync`、`randomBytes`、`createHash`），`secureStore.ts` / `portableBackup.ts` 已封装；
- 渲染/构建：Vite + React 18 + TypeScript 现有链路，无新增 UI 库；
- 更新器：`electron.net` + Node `fetch`，不引入 `electron-updater`（避免改打包链路）；
- QA 脚本：`esbuild`（已装，用于抠出纯 Node 模块直跑）、`typescript`（已装）、Node 内置 `assert`/`fs`/`crypto`。

---

## 8. 共享知识 / 跨文件约定 / 风险与回滚点

### 8.1 共享知识

1. **备份魔数唯一真源**：`detectBackupKind(buf)`（`portableBackup.ts:274`），一律按前 8 字节，绝不按扩展名；`.ny` 拖放门控 `isPortableBackupFile` 仅匹配 `/\.ny$/i`，`.zip` 不拦截角色卡快速导入。
2. **错误码约定**：`E_BACKUP_FORMAT` / `E_ZIP_INVALID` / `E_KEY_MISSING` / `E_KEY_CORRUPT` / `E_DECRYPT_FAILED` / `E_BAD_PASSPHRASE` / `E_RESTORE_FAILED` / `E_ALREADY_CONVERTED`（既有）+ `E_CHECKSUM_MISSING` / `E_CHECKSUM_ASSET_MISMATCH` / `E_CONNECT_TIMEOUT` / `E_READ_IDLE_TIMEOUT`（条件性）。UI 按码映射 i18n，不暴露堆栈。
3. **原子写盘**：所有新产物必须同目录 `<dest>.nyenc.tmp` + `renameSync`；失败 `finally` 删除 `.tmp` 与临时解包目录，绝不覆盖原文件。
4. **主密钥边界**：`nianyu-master.key` 永不进 zip；v2 仅放 GCM 封装密文；禁止 `loadOrCreateKey` 于转换/还原路径；采纳后 `resetKeyCache()`。
5. **IPC 约定**：通道名与签名变更只在 `main.ts` / `preload.ts` / `src/ipc.ts` 三处同改；`preload.ts` 的 `NianyuAPI` 接口与 `src/ipc.ts` 的 `NianyuAPI` 类型逐字同步。
6. **i18n 10 处**：`translations.ts`（zh + en）+ `locales` 下 de/es/fr/ja/ko/pt/ru/zh-Hant 8 个 JSON，占位符逐字一致。
7. **单光标硬约束**：`cursorCoverState.ts`、`floatingBall.ts`（光标仲裁部分）、`preload.ts`（光标监听）、`src/ipc.ts`（光标桥）、`src/App.tsx`、`MiniChat.tsx`（光标门控部分）不得改动；字形位置不得 lerp/缓动追赶。
8. **动画三档**：新增 UI 动画一律经 `animControl.ts` 的 `isGroupEnabled` 门控；向导 `.ob-modal` 过渡复用 `theme` 组。
9. **署名**：文档/提交署名统一「前方」。

### 8.2 风险与回滚点

| 风险 | 等级 | 缓解 / 回滚点 |
|---|---|---|
| `buildRestoreUnits` 目前把所有 userData 单位视为必填，旧 ZIP 转换产物缺 `userdata/` 会在 `AtomicRestorer.plan()` 抛 `E_BACKUP_FORMAT` | 高 | T03 第一步即改为「仅对存在源建单位」，并用构造样本跑 `restorePortableBackup` 全链路验证；`data` 仍必填。回滚：恢复 `buildRestoreUnits` 原样（**但转换功能须同步停用**） |
| 既有 QA 脚本 `verify-diary-backup-compat.mjs §C`、`verify-portable-compat.mjs §E` 断言旧 `convertLegacyBackup` 产 v1 | 中 | **保留旧 `convertLegacyBackup` 不动**，新功能走新模块与新通道；两套脚本全绿。禁止直接改旧函数签名 |
| 更新器归因若为网络/发布侧，改代码反而引入风险 | 高 | T02 强制「先证据后代码」；若非 ③，仅改错误文案/重试退避，不碰校验逻辑；`updater.ts` 可从新克隆单独回退 |
| 向导恢复入口改走 `BackupRestoreHost` 后，口令弹窗叠在 `.ob-modal` 之上 | 中 | `PassphraseDialog` 使用 `createPortal` 到 `document.body`，需复核 z-index 与焦点锁，避免与 `ob-modal` 抢焦点；QA 覆盖向导恢复 v2 全链路 |
| 拖动阈值/抓取比例在多屏不同 DPI 下偏位 | 中 | 不做手工 DPI 乘法；只用 DIP 坐标空间与比例换算；主进程钳制工作区；QA 覆盖 100%/125%/150% 缩放跨屏 |
| 拖动 `unmaximize` 与双击同帧竞争 | 中 | 阈值 3px + `suppressNextDblClickRef` 300ms；QA 覆盖快速双击与拖动后立即双击 |
| 新硬编码值遗漏同步 | 低 | §9 清单与 `硬编码清单.md` 同步提交；T05 逐项核对 |

---

## 9. 新增硬编码值清单（用于同步 `硬编码清单.md`）

> 位置均为**新克隆目录**中的相对路径；函数/常量名以 §2 设计为准，实现时按实际行号回填。

| 位置 | 常量/值 | 用途 | 归属任务 |
|---|---|---|---|
| `src/components/CustomTitleBar.tsx` `handleMouseDown` / `onMouseMove` | `MAX_DRAG_THRESHOLD_PX = 3` | 最大化拖动触发阈值（px，屏幕坐标系）；小于此值视为点击/双击，不还原 | T04 |
| `src/components/CustomTitleBar.tsx` `tryBeginMaxDragRestore` | `SUPPRESS_DBLCLICK_MS = 300` | 还原后抑制紧随 `dblclick` 的窗口，避免与双击最大化/还原冲突 | T04 |
| `electron/main.ts` `window-drag-to` 或 `safeWindowGeometry.ts` | `MIN_VISIBLE_WIDTH = 100` | 拖动时窗口与目标显示器工作区最小水平重叠（DIP），防止窗口拖出不可达区域 | T04 |
| `electron/legacyZipConverter.ts` | `MAX_ENTRIES = 200000`、`MAX_ENTRY_BYTES = 512MB`、`MAX_TOTAL_UNCOMPRESSED = 2GB`（建议值，实现定稿后回填） | 防 ZIP 炸弹与内存耗尽，超限抛 `E_BACKUP_FORMAT` | T03 |
| `electron/updater.ts`（**仅当实测归因 ③**） | `CONNECT_TIMEOUT_MS = 15000`、`CHECKSUM_RETRY_MAX = 2`、`RETRY_BACKOFF_MS = [1000, 2000]` | 区分连接超时与读空闲超时；网络错误有界退避重试 | T02 |

> 既有阈值不动：`DOWNLOAD_IDLE_TIMEOUT_MS = 30s`（`updater.ts:26`）、`SHA256_RETRY_MAX = 2`（`:27`）、`REQUEST_TIMEOUT_MS = 20s`（`:22`）、`FIRST_CHECK_DELAY_MS = 8s`、`CHECK_INTERVAL_MS = 6h`、`SHA256_ASSET_MIN_VERSION = '2.3.51'`；若 T02 调整，须按 G7 同步 `硬编码清单.md`。

---

## 10. Anything UNCLEAR / 待确认与证据限制

1. **更新器归因未知**：本轮不做结论；三方对照实测前，T02 只允许跑证据采集与 QA 脚本准备，禁止修改安全逻辑。
2. **旧 ZIP 真实样本缺失**：用户已确认无真实旧版 ZIP 备份样本。所有转换验证使用依据 `314aff7` / `b2ad906` / `5947894` 格式定义构造的样本，报告与 QA 结论必须标注「**非真实用户备份**」。
3. **旧 ZIP 中逐文件加密态比例未知**：v3.0.18 起 dataDir 内文件为 `NYENC001` 单文件加密，但历史明文 ZIP 一般为明文。转换器选用「本机主密钥封装」以兼容两种条目，并在报告中列出未能解析的条目。
4. **最大化还原尺寸口径**：PRD §5 提出「屏幕工作区居中 vs 记忆的上一次普通窗口位置」。本方案采用 `win.getNormalBounds()`（即 `main.ts` 已持久化的 `settings.windowBounds`，最贴近用户上次普通窗口尺寸与位置），并用抓取比例定位；若产品另有「居中」口径，只需在 `window:beginMaxDragRestore` 内调整 `normalBounds` 计算，渲染层无需改动。
5. **主题边缘用户**：`settings.json` 存在但无 `theme` 键时按 `DEFAULT_SETTINGS.theme='galaxy'` 补齐；若 PRD §5 要求此类用户维持 `'wechat'`，需在 `db.ts:1278` 合并处增加「`raw.theme === undefined` 且 `settings.json` 已存在 → `'wechat'`」特判（**当前未实施，待 PM 确认**）。
6. **备份转换进度通道**：T03 优先用 `onProgress` + `backupBus` 内存事件（每 N 条目一次，节流 200ms）；若跨进程进度回调成本过高，可退化为「异步 invoke + 明确忙态与阶段文案」，但 UI 可响应与进度反馈仍须满足 D4。

---

## 11. 附：设计产出清单

- `docs/design-v3.0.31.md`（本文）
- `docs/v3.0.31-class.mermaid`（类图）
- `docs/v3.0.31-sequence.mermaid`（时序图：备份转换 + 最大化拖动 + 更新器校验）
