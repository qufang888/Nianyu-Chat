# v3.0.31 基线重建交接说明（T01，含 GitHub 直连克隆补正）

> 工程师：寇豆码 ｜ 署名：**前方** ｜ 语言：简体中文
> 初版生成时间（UTC）：2026-12-22T04:00:00Z；补正时间（UTC）：2026-12-22T04:03:00Z
> 证据目录：`H:/NY/_t01-evidence-20261222-112604/`（源码目录之外）

---

## 1. 关键路径（补正后）

| 角色 | 绝对路径 | 状态 |
|---|---|---|
| 旧调查目录（**只读，禁止再改源码**） | `H:/NY/Nianyu-Chat` | 未删除、未移动、未改名、未修改任何文件；HEAD 仍为 `f0081687f3d7a0b7c31e8a2b68fd8a4db26a01a7` |
| 完整备份（源码目录之外） | `H:/NY/_backup-Nianyu-Chat-v3.0.30-20261222-112604/` | robocopy `/E /COPYALL /DCOPY:DAT` 完成，26,627 目录 / 17,765 文件 / 741.52 MB，0 失败、0 跳过；保持不变 |
| 早期本地克隆（**仅作证据，不再开发**） | `H:/NY/Nianyu-v3.0.30` | 由旧目录已 fetch 的 tag 克隆而来，基线核验通过；因非 GitHub 直连，已降级为证据目录 |
| **唯一后续开发目录** | `H:/NY/Nianyu-v3.0.30-github` | **从 GitHub 官方仓库直连克隆**；HEAD 精确等于 tag `v3.0.30`；T02/T03/T04/T05、QA、文档同步与发版全部且只能在此目录进行 |

**硬声明：`H:/NY/Nianyu-v3.0.30-github` 是唯一后续开发目录。`H:/NY/Nianyu-Chat`（旧调查目录）、`H:/NY/Nianyu-v3.0.30`（早期本地克隆）、`H:/NY/_backup-Nianyu-Chat-v3.0.30-20261222-112604/`（备份）仅作证据/备份保留，禁止在其中开发，禁止把其中任何未知文件复制/覆盖到唯一开发目录。**

---

## 2. 基线核验

| 核验项 | 期望值 | 实际值（GitHub 直连克隆） | 结论 |
|---|---|---|---|
| tag | `v3.0.30` | `v3.0.30`（`git describe --tags --exact-match`） | 通过 |
| commit | `9611029b461cf2cafdc2f32fefdce7c07edb2353` | `9611029b461cf2cafdc2f32fefdce7c07edb2353` | 通过 |
| HEAD tree | `8bdda48c2d59ee1ebb4c2d5e0bcbc6b6e6ddf6e5` | `8bdda48c2d59ee1ebb4c2d5e0bcbc6b6e6ddf6e5` | 通过 |
| 克隆时工作区 | 干净 | `git status --short` 输出为空 | 通过 |
| 远端 HEAD | `9611029b461cf2cafdc2f32fefdce7c07edb2353` | `git ls-remote https://github.com/qufang888/Nianyu-Chat.git HEAD` 返回 `9611029b…` | 通过 |
| 回退补丁残留 | 0 命中 | `window-drag-start` / `TITLE_DRAG_TICK_MS` / `getCursorScreenPoint` 在 `electron/main.ts`、`electron/preload.ts`、`src/ipc.ts`、`src/components/CustomTitleBar.tsx` 中 0 命中 | 通过 |
| origin | GitHub 官方仓库 | `https://github.com/qufang888/Nianyu-Chat.git`（fetch/push 均为该地址，非手工改 URL） | 通过 |

备注：旧目录 HEAD `f0081687…` 与 tag commit 不同，但 tree 与基线完全一致；旧目录另有 1 条 stash（`stash@{0}`: WIP on (no branch): a815f67…），已随 `.git` 完整进入备份。旧目录仅有 4 个未跟踪文档（PRD/设计/两张 Mermaid 图），无 tracked 修改、无暂存修改。

### 克隆来源更正（补做 GitHub 直连克隆）

首次执行远程克隆时：`HTTPS_PROXY=http://127.0.0.1:9625` 对 GitHub 返回 `CONNECT tunnel failed, response 502`，直连超时，因此临时使用本地已 fetch 的 tag 克隆到 `H:/NY/Nianyu-v3.0.30`（证据 `06-clone-source.txt`）。该偏差已补正。

补正实测：`git ls-remote https://github.com/qufang888/Nianyu-Chat.git HEAD` 直连与带代理均成功，返回 `9611029b461cf2cafdc2f32fefdce7c07edb2353`；随后执行

```
git clone --branch v3.0.30 --single-branch https://github.com/qufang888/Nianyu-Chat.git H:/NY/Nianyu-v3.0.30-github
```

退出码 0，目标目录原先不存在，未覆盖任何目录。`origin` 由 git clone 直接写入 GitHub 地址，没有手工 `remote set-url`。核验证据：`19-github-clone-verify.txt`。早期本地克隆目录保留为证据，不再作为开发目录。

---

## 3. 依赖安装与构建

### 3.1 唯一开发目录 `H:/NY/Nianyu-v3.0.30-github`（补正后，以此为准）

| 命令 | 退出码 | 关键输出 |
|---|---|---|
| `npm ci --prefer-offline --no-audit --no-fund --fetch-timeout=120000 --fetch-retries=3` | **0** | `added 550 packages in 13s`（日志 `20-github-npm-ci.log`） |
| `npm run typecheck` | **0** | `tsc -p tsconfig.json --noEmit` 无错误（日志 `21-github-typecheck.log`） |
| `npm run build` | **0** | `tsc` 主进程 + `vite build` 成功；`✓ 314 modules transformed`、`✓ built in 4.31s`；仅有 Vite CJS API 弃用与 >500kB chunk 警告（日志 `22-github-build.log`） |

### 3.2 早期本地克隆目录（历史记录，仅作证据）

| 命令 | 退出码 | 关键输出 |
|---|---|---|
| `npm ci`（原始） | 127（人为中止） | 代理下签名包下载长时间停滞，16 分钟无进度；为避免无限等待而终止（日志 `08-npm-ci.log`） |
| `npm ci --offline --no-audit --no-fund` | 1 | `ENOTCACHED`：`p-locate-4.1.0.tgz` 不在本地缓存（日志 `10-npm-ci-offline.log`） |
| `npm ci --prefer-offline --no-audit --no-fund --fetch-timeout=120000 --fetch-retries=3` | **0** | `added 550 packages in 12s`（日志 `11-npm-ci-prefer-offline.log`） |
| `npm run typecheck` | **0** | 无错误（`12-typecheck.log`） |
| `npm run build` | **0** | 成功（`13-build.log`） |

仓库存在 `package-lock.json`，因此走 `npm ci` 路径；`package.json` 确认有 `typecheck` 与 `build` 脚本，无需改用 `npx tsc --noEmit`。未修改 `package.json` / `package-lock.json` / 版本号（仍为 `3.0.30`），未切换分支（HEAD 为 detached tag）。

---

## 4. 用户数据核对（只读，未删改）

| 位置 | 绝对路径 | 结论 |
|---|---|---|
| Electron userData | `C:/Users/Administrator/AppData/Roaming/nianyu-client` | 应用配置/技能/主动消息/音效/密钥均在此；`nianyu-master.key` 前后 SHA256 一致：`61de9dcc…3467`；`path-config.json` 前后 SHA256 一致：`4898b5c2…d8a` |
| 默认数据目录 | `C:/Users/Administrator/Documents/念语数据` | 聊天与角色数据；`path-config.json` 仅含 `legacyMigrated: true`，无自定义路径，故为默认 Documents 路径 |
| 密钥文件 | `C:/Users/Administrator/AppData/Roaming/nianyu-client/nianyu-master.key` | 仅记录路径、大小 137 B 与 SHA256，**从未读取/记录内容** |

**重要异常**：前后文件清单与哈希并非完全一致。11:44:50 +0800，`Documents/念语数据` 出现一次大规模内容变化（新增 `debug-backup/`、`matches/`、`tts-cache/`、大量 `images/*`，`store.json` 14,295 B → 313,237 B，`settings.json` 12,094 B → 23,037 B，原嵌套 `念语数据/` 目录不再出现）；userData 中 Chromium 运行时文件也发生常规变化，`lockfile` 消失（应用退出）。

T01 的全部写入路径只有备份目录、两个新克隆目录与证据目录，**没有任何命令写入用户数据目录**；因此可确认「T01 未删除、未覆盖、未修改用户数据」，但**不能声称前后哈希完全一致**。变化触发方无法在只读边界内确认，已单独记录于 `H:/NY/_t01-evidence-20261222-112604/16-userdata-anomaly.md`。后续涉及备份还原的 QA 必须先复核用户数据现状。

---

## 5. 备份与证据清单

- 备份根目录：`H:/NY/_backup-Nianyu-Chat-v3.0.30-20261222-112604/`（本次补正未改动）。
- 备份内容：`.git/`（含 stash）、全部 untracked 文件、`.probe-evidence/rollback-backup-dragfix-20261222-105707/`（6 个文件哈希留证）、`node_modules/`、`dist/`、`dist-electron/`、全部源码与文档。
- 哈希策略：**全量 SHA256，无抽样**，覆盖 `node_modules` 与 `.git` 共 17,765 个文件；清单 `05-backup-sha256-manifest.txt`，17,776 行，0 个 UNREADABLE。
- robocopy 日志：`04-robocopy.log`（退出码 1 = 有文件成功复制，无失败）。
- 旧仓库 git 盘点：`01-git-inventory.txt`；体积/目录扫描：`02-old-repo-scan.txt`；用户数据 before/after/diff：`03-`、`14-`、`15-`；早期克隆核验：`07-`；基线脚本：`09-`、`17-`；GitHub 直连克隆核验：`19-github-clone-verify.txt`；三条命令：`20-`、`21-`、`22-`。

---

## 6. T01 新增文件（已复制到唯一开发目录）

| 文件 | 用途 |
|---|---|
| `docs/handoff-v3.0.31.md` | 本交接说明 |
| `scripts/verify-v3031-baseline.mjs` | 行为级基线验证：tag/commit/tree/工作区/回退补丁残留/关键文件/构建脚本共 8 项 |
| `docs/prd-v3.0.31.md` | 增量 PRD（SHA256 与源一致） |
| `docs/design-v3.0.31.md` | 架构设计（SHA256 与源一致） |
| `docs/v3.0.31-class.mermaid` | 类图（SHA256 与源一致） |
| `docs/v3.0.31-sequence.mermaid` | 时序图（SHA256 与源一致） |

四份 PRD/设计文档与验证脚本从早期克隆逐字节复制到 GitHub 直连克隆，复制前后 SHA256 全部一致；`docs/handoff-v3.0.31.md` 已在 GitHub 直连克隆中就地更新为当前版本。

基线脚本运行结果（GitHub 直连克隆）：`SUMMARY: 8/8 passed`，`BASELINE_VERIFY=PASS`，退出码 0。

脚本对工作区采用**白名单**而非绝对空目录：因 `main` 冻结、HEAD 必须保持在 tag，上述 T01 交付物尚未提交，故允许这 6 个文件为未跟踪状态；任何已跟踪文件改动或其他未跟踪文件都会判失败。这是为了让脚本在 T01 交付后仍可重复运行，不降低基线保护强度。

---

## 7. 硬编码值说明

T01 未新增任何运行时硬编码阈值。新增的 3 组基线常量仅存在于验证脚本中：`EXPECTED.tag/commit/tree`（用途：锁定基线身份）、`ROLLBACK_MARKERS`（用途：排除已回退补丁）、`T01_ALLOWED_UNTRACKED`（用途：限定允许的未跟踪交付物）。构建命令中的 `--fetch-timeout=120000` 与 `--fetch-retries=3` 是一次性本地安装参数，未写入任何源码或配置，不进入 `硬编码清单.md`。

---

**前方**
