# T02 更新器 `.sha256` 故障取证、归因与修复验证

> 工程师：寇豆码 ｜ 署名：**前方** ｜ 语言：简体中文
> 唯一开发目录：`H:/NY/Nianyu-v3.0.30-github`
> 取证时间（UTC）：2026-12-22T04:01Z ~ 04:10Z
> 证据目录：`H:/NY/_t02-evidence-20261222-120131/`

---

## 1. 结论先行

**归因：③ 程序缺陷（主因）**。发布资源齐全且哈希正确，当前网络链路可用；但 `electron/updater.ts` 的 30 秒空闲计时从 `req.end()` 前开始，覆盖 DNS/TCP/TLS/302 重定向等待，任何超过 30 秒的连接等待都会被误报为「连接空闲超过 30 秒」，并且错误文案不区分阶段、网络错误不重试。已用真实 Electron `net.request` + 真转译执行仓库函数源码复现该误报（本地 35 秒延迟响应头，30,006 ms 时在收到任何响应头之前报「连接空闲超过 30 秒」）。

**次要发现**：`.sha256` 资产内容第二字段是展示名 `念语 Setup 3.0.30.exe`，与资产名 `Setup.3.0.30.exe` 不同。因此不能按设计文档 P0-3 的字面要求做「文件名必须与 picked.name 完全相等」——会把真实有效发布误判为不匹配。实现采用「同版本号 + `.exe` 结尾」的兼容判定，并在本文件记录偏差与理由。

---

## 2. GitHub Release 资产实测

API：`https://api.github.com/repos/qufang888/Nianyu-Chat/releases/tags/v3.0.30`
HTTP 200，DNS 0.000030s / TCP 0.001118s / TLS 0.157007s / 首响应 0.621761s / 总耗时 0.624038s / 6122 B，0 重定向。

| asset name | size | content_type | browser_download_url |
|---|---:|---|---|
| `Setup.3.0.30.exe` | 90,718,265 | `application/x-msdos-program` | `https://github.com/qufang888/Nianyu-Chat/releases/download/v3.0.30/Setup.3.0.30.exe` |
| `Setup.3.0.30.exe.sha256` | 90 | `application/octet-stream` | `https://github.com/qufang888/Nianyu-Chat/releases/download/v3.0.30/Setup.3.0.30.exe.sha256` |

`.sha256` 内容：`79a8c0713c874699d102922ab29bfbfea16ce2f6e26c017210576f17200679fb  念语 Setup 3.0.30.exe`
完整下载安装包 90,718,265 B 后本地计算 SHA256 = `79a8c0713c874699d102922ab29bfbfea16ce2f6e26c017210576f17200679fb`，**与发布校验文件一致**。资产配对正确、命名一一对应、哈希正确 → 排除 ②发布资源缺失/命名不匹配。

---

## 3. 三方对照证据表

| 通道 | URL | HTTP | 重定向链 | DNS | TLS | 首响应 | 数据空闲 | 总耗时 | 大小 | 失败阶段/结果 |
|---|---|---:|---|---:|---:|---:|---:|---:|---:|---|
| WebFetch（**非真实 GUI 浏览器**，HTTP 客户端等价请求） | `.sha256` 直链 | 未暴露状态码 | 未暴露 | — | — | — | — | — | 90 B | 成功返回原文哈希与展示名 |
| curl 浏览器 UA | `.sha256` 直链 | 200 | 1 跳：`github.com` → `release-assets.githubusercontent.com` | 0.000056s | 0.334406s | 1.144235s | 无 | 1.146484s | 90 B | 成功 |
| curl 更新器 UA（`nianyu-client-updater`） | `.sha256` 直链 | 200 | 1 跳（同上） | 0.000066s | 0.310476s | 0.608406s | 无 | 0.610580s | 90 B | 成功 |
| curl 浏览器 UA | Release API（tag 地址） | 200 | 0 | 0.000030s | 0.157007s | 0.621761s | 无 | 0.624038s | 6122 B | 成功 |
| curl 浏览器 UA | 安装包 HEAD | 200 | 1 跳 | 0.000058s | 0.318150s | 0.896944s | 无 | 0.897478s | 0 | 成功 |
| curl 浏览器 UA | 安装包 `Range: 0-0` | 206 | 1 跳 | 0.000056s | 0.308236s | 0.636747s | 无 | 0.638750s | 1 B | 成功 |
| curl 浏览器 UA | 安装包完整下载 | 200 | 1 跳 | 0.000056s | 0.309785s | 0.622779s | 无 | 4.538946s | 90,718,265 B | 成功，SHA256 与发布值一致 |
| **念语自身更新器**（真实 Electron 32.3.3 `net.request` + 真转译执行 `updater.ts` 的 `netDownloadToBuffer`） | `.sha256` 直链 | 200（成功） | 事件未上报（见限制） | 未暴露 | 未暴露 | 未暴露 | 无 | 0.550s | 90 B | 成功，内容与 curl/WebFetch 一致 |
| **念语自身更新器**（同上源码） | 本地 35s 延迟响应头 | 无响应头 | 0 | — | — | 未到达 | 被错误计时 | **30.006s** | 0 | **失败：「连接空闲超过 30 秒」**——收到响应头前即误报 |
| 念语自身更新器（对照组） | 本地即时响应 | 200 | 0 | — | — | — | 无 | 0.009s | 2 B | 成功 |

探针源码片段 SHA256：`666715b6c3abed30ef733b7aab227a111fbffa0c9b44d8e036e7f4bea57d047e`（从 `electron/updater.ts` 原文抽取后 TypeScript 真转译，注入真实 `electron.net`，未手抄函数体）。完整结果见 `probe-results.json`。

### 取证限制（如实标注）

- WebFetch 是服务端 HTTP 客户端，**不是真实 GUI 浏览器**；其结论仅代表「GET 可达且内容一致」。
- Electron `net.request` 不暴露 DNS/TLS 分解耗时；探针用总耗时与事件时刻替代。探针中的 `redirect` 事件桩未在真实 Electron 上触发，重定向链改用 curl 的 `Location:` 头取证；修复代码仍监听 `redirect` 并记录链，QA 脚本用桩覆盖该分支。
- 用户最初故障发生在更早时段，无法回溯当时的网络状态；当前三方均成功，只能说明**当前**网络可用，不能断言当时没有网络波动。但「30 秒连接等待被误报为数据空闲」是**可复现的程序缺陷**，且正好产生用户所见文案。

---

## 4. 归因三分类判定

| 分类 | 判定 | 依据 |
|---|---|---|
| ① 网络/代理问题 | 非主因（可能存在时段性波动，但无法作为程序行为解释） | 当前三方全部成功；`.sha256` 0.6~1.1s 返回；安装包 4.5s 完成 |
| ② 发布资源缺失/命名不匹配 | **排除** | Release 仅两个资产且严格配对；下载文件 SHA256 与 `.sha256` 完全一致 |
| ③ 程序缺陷 | **成立** | 真实 Electron 复现：30,006ms 在无响应头阶段报「连接空闲超过 30 秒」；代码 `:280` 在 `req.end()` 前启动计时，`:259` 文案把连接等待说成数据空闲；网络错误不重试、错误分类缺失 |

---

## 5. 修改文件与要点

| 文件 | 修改 |
|---|---|
| `electron/updater.ts` | ① `netDownloadToBuffer` / `netDownloadToFile` 拆分 `CONNECT_TIMEOUT_MS`（含每个重定向跳）、读空闲（响应头后启动）、`DOWNLOAD_TOTAL_TIMEOUT_MS`；监听 `redirect` 记录链；② `.sha256` 严格 `<assetName>.sha256` 配对，删除 `sums[0]` 与版本号兜底；③ 校验文本解析校验大小/64hex/文件名兼容；④ 错误码 `E_CONNECT_TIMEOUT` / `E_READ_IDLE_TIMEOUT` / `E_TOTAL_TIMEOUT` / `E_HTTP_STATUS` / `E_CHECKSUM_MISSING` / `E_CHECKSUM_CONTENT` / `E_SIZE_MISMATCH` / `E_NETWORK` / `E_CANCELLED` 与分类文案；⑤ 有界退避重试（哈希不匹配 + 可恢复网络错误），`cancelUpdate()` 中止活动请求与退避窗口；⑥ 保留 sha256File 流式校验、size 复检、校验前不 rename、失败清 `.part`、校验必选阈值 |
| `src/types.ts` | `UpdateStatus` 新增可选 `errorCode`、`redirectChain`、`sumAssetName`（诊断字段，不参与 i18n） |
| `scripts/verify-updater-v3031.mjs` | 新增行为级闸门：真转译执行被测源码 + 可编排 net/fetch/fs 桩，33 项断言 |
| `硬编码清单.md` | 新增第 438 行，记录全部新增超时/重试常量位置与用途 |

**安全红线复核**：未禁用 SHA-256 校验；`.sha256` 缺失/下载失败/解析失败/哈希不匹配一律中止且不安装；未伪造或硬编码哈希；校验通过前不 `renameSync`、不调用 `runInstaller()`；`runInstaller()` 的 `assetSize` 复检与 `sha256File` 流式计算保留；每次失败清理 `.part`。

**设计偏差（有证据支撑）**：设计文档 P0-3 要求 `.sha256` 内容文件名与 `picked.name` 完全匹配；实测真实发布为 `念语 Setup 3.0.30.exe` vs `Setup.3.0.30.exe`。实现改为「同版本号 + `.exe` 结尾」兼容判定，既阻止跨版本/异名资产，又不误伤有效发布。

**i18n 说明**：本次未新增渲染层文案或 i18n key；错误文案仍为主进程 `UpdateStatus.message` 字符串（与 v3.0.30 既有实现同位置），故不触发 G4 的 10 处同步。

---

## 6. 回归测试

命令：`node scripts/verify-updater-v3031.mjs`
结果：**33/33 PASS**，`UPDATER_VERIFY=PASS`，退出码 0（日志 `updater-verify-final.log`）。

覆盖：严格资产配对/无兜底/展示名兼容/跨版本拒绝；正常下载+校验通过；哈希不匹配拒绝安装；校验文件缺失明确错误；HTTP 404；HTTP 5xx 重试后恢复；302 重定向链；连接超时；读空闲超时；中途断开；有界多次失败；用户取消；`.part` 清理；失败后未启动安装器、未退出应用；5 类错误文案可区分。

测试副本仅缩放超时/退避常量（`CONNECT_TIMEOUT_MS=120`、`DOWNLOAD_IDLE_TIMEOUT_MS=150`、`DOWNLOAD_TOTAL_TIMEOUT_MS=6000`、`RETRY_BACKOFF_MS=[5,10]`）；被执行的函数体与生产源码一致，生产源码未因测试改写。

补充：`npm run typecheck` 退出码 0；`npm run build` 退出码 0（仅有 Vite CJS 弃用与 chunk >500kB 警告）。

---

## 7. 剩余网络限制

- GitHub 与 npm registry 当前可达；早期 T01 阶段代理对 github.com 返回 502，本轮直连与带代理均成功。
- 本轮未执行 GUI 浏览器真实下载；WebFetch 为 HTTP 客户端等价请求，已如实标注。
- 无法回溯用户首次故障时段的网络状态；若未来再次出现，新实现会给出「连接超时 / 读取超时 / HTTP 状态 / 资源缺失 / 哈希不匹配」五类可诊断文案与 `errorCode`、`redirectChain`。

---

**前方**
