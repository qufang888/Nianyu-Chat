# 发布校验指南（Release Verification）

> 本文说明如何核对念语（Nianyu-Chat）GitHub Release 的完整性与真实性，
> 以及客户端内置的自动校验链路。适用于 v2.3.51 及以后版本（.sha256 校验资产必选化）。

## 1. Tag SHA 差异属正常现象

在 GitHub Release 页面或 `git ls-remote` 里看到的 **tag 对象 SHA** 与 **commit SHA** 不同，
这不是异常：

- 项目使用 **annotated tag**（附注标签）。annotated tag 本身是一个独立的 Git 对象，
  拥有自己的 SHA（tag object SHA）；它指向的**提交**另有 SHA（commit SHA）。
- 想拿到 tag 真正对应的提交，必须解引用：

```bash
# 本地 / 任何有完整仓库的环境
git rev-parse vX.Y.Z^{commit}     # ← 这才是提交 SHA（注意 ^{commit} 语法）
git rev-parse vX.Y.Z              # ← 这是 tag 对象 SHA（annotated tag）

# 只有远端时
git ls-remote origin refs/tags/vX.Y.Z          # tag 对象 SHA（annotated）或提交 SHA（轻量 tag）
git ls-remote --dereference origin refs/tags/vX.Y.Z   # 多输出一行 ^{} 结尾的 = 提交 SHA
```

**真正的异常判据**（出现任一条即不要安装/不要以该 Release 为准）：

| 异常 | 表现 |
| --- | --- |
| tag 缺失 | `git rev-parse vX.Y.Z^{commit}` 报错；或远端 `refs/tags/vX.Y.Z` 不存在 |
| commit 不在历史链 | `git merge-base --is-ancestor <tagCommit> <main分支头>` 失败；或该提交在本地历史中不存在 |
| 资产与版本不匹配 | Release 资产文件名中的版本号 ≠ tag 名去掉 `v` 前缀（如 tag `v3.0.42` 但资产是 `Nianyu-Setup-3.0.41.exe`） |
| .sha256 配对异常 | 资产列表里的 `.sha256` 文件名与安装包名不严格同名（见 §3） |

## 2. Release 核验步骤

1. **tag ↔ 提交比对**：`git rev-parse vX.Y.Z^{commit}` 得到提交 SHA，与本次构建实际所在提交
   （构建日志 / 本地 `git rev-parse HEAD`）比对，两者必须一致。
2. **资产名核对**：Release 应包含且仅包含一对资产：
   - 安装包 `Nianyu-Setup-<版本>.exe`（`release/*.exe`，文件名含版本号）
   - 校验文件 `Nianyu-Setup-<版本>.exe.sha256`（与安装包**严格同名 + `.sha256` 后缀**）
3. **大小核对**：`.sha256` 文件应为 90 字节级的小文件（64 位 hex + 空格 + 文件名 + 换行）。
   客户端还会透传 release assets 里的字节数做二次校验（`sumAssetSize`，可选加固）。
4. **.sha256 内容核对**：打开校验文件，确认格式符合 §3，且**文件名部分与安装包资产名一致**。

## 3. SHA-256 校验文件格式

格式 = **64 位小写 hex 哈希 + 两个空格 + 文件名**（sha256sum 标准格式），例如：

```
9f2a1b...共64位hex...  Nianyu-Setup-3.0.42.exe
```

由 CI 自动生成（`.github/workflows/build.yml` 的 **Generate checksum** 步骤实际命令）：

```bash
VERSION="${GITHUB_REF_NAME#v}"
EXE=$(ls release/*.exe | grep -m1 "$VERSION" || ls release/*.exe | head -1)
if [ -z "$EXE" ]; then echo "ERROR: no exe found in release/"; exit 1; fi
HASH=$(certutil -hashfile "$EXE" SHA256 | sed -n '2p' | tr -d '\r' | tr -d ' ')
echo "$HASH  $(basename "$EXE")" > "$EXE.sha256"
echo "wrote $(basename "$EXE.sha256") ($HASH)"
```

即：Windows `certutil` 计算 SHA-256 → 取第二行的纯哈希（去回车去空格）→ 按
`sha256sum` 标准格式（**两个空格**分隔）写入与安装包同名的 `.sha256` 文件，
随 Release 一同上传（`release/*.exe` + `release/*.sha256`）。

## 4. 客户端校验链路（electron/updater.ts）

应用内「检查更新 → 下载」的完整性校验链路（v2.3.51 起强制）：

1. **资产配对**：从 GitHub Release API 的 assets 里**只接受与安装包严格同名**的
   `.sha256` 资产（`<安装包名>.sha256`，大小写不敏感）；取不到配对资产视为缺失。
2. **下载通道**：安装包与 `.sha256` 都走 `electron.net.request`（Chromium 网络栈，
   默认使用系统代理，与浏览器官网下载同通道）。
3. **校验顺序**：先比对 `.sha256` 文件自身大小（若透传了字节数）→ 解析内容并核对
   **文件名与安装包匹配**（防"拿 A 包的哈希校 B 包"）→ 下载安装包 → 先比文件大小 →
   再做 **SHA-256 逐字节哈希比对**。
4. **必选化阈值**：`SHA256_ASSET_MIN_VERSION = '2.3.51'`——待更新版本 ≥ 2.3.51 时，
   `.sha256` 缺失或哈希不匹配**一律中止更新**（不落盘、不安装，提示到发布页手动下载）；
   更旧的历史版本保持"大小校验兜底"不误拦。
5. **失败重试**：哈希不匹配（`HashMismatchError`）自动重新下载 1 次
   （`SHA256_RETRY_MAX = 2`，即首次 + 重试 1 次），仍失败则中止并给出人工排查建议
   （如关闭杀毒软件实时防护、改用浏览器手动下载）。

### 本地构建 / 手动核验的等价命令

Windows（cmd / PowerShell）：

```bat
certutil -hashfile Nianyu-Setup-3.0.42.exe SHA256
```
```powershell
Get-FileHash .\Nianyu-Setup-3.0.42.exe -Algorithm SHA256
```

Linux / macOS：

```bash
sha256sum Nianyu-Setup-3.0.42.exe        # 输出格式与 .sha256 文件一致，可直接 diff
shasum -a 256 Nianyu-Setup-3.0.42.exe
```

把算出的哈希（比较时忽略大小写）与 Release 的 `.sha256` 文件内容比对即可。

## 5. 发布失败的安全恢复

- **绝不重写已发布的历史**：tag 已推出去、Release 已发布后，不做 force-push tag、
  不删除重建同版本 tag——历史改写会让所有已下载用户无法核对来源。
- **同版本资产不覆盖**：发现资产有问题时，先**核实**（哈希、构建日志、tag^{commit}），
  再决定处置；同一 tag 下直接覆盖同名资产属于危险操作，会让新旧下载的哈希对不上。
- 正确处置路径：确认问题 → 修复代码 → **递增版本号** → 新 tag 新 Release；
  严重的错误资产在 Release 页标注「已废弃，请使用 vX.Y.Z+1」，并保留问题资产以便追溯。
- 若发布流程（CI）本身失败（如 `Generate checksum` 找不到 exe 会显式 `exit 1`），
  修复触发条件后重新跑构建流程，而不是手工把半成品资产补传到已有 Release。
