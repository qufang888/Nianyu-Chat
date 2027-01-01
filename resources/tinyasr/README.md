# tinyasr 内置离线语音识别资源

本目录存放念语「内置离线语音识别」使用的第三方文件，均来自开源项目
[`dkaraush/tinyasr`](https://github.com/dkaraush/tinyasr)（Apache-2.0）及其模型仓库
[`TelegramMessenger/TinyASR`](https://huggingface.co/TelegramMessenger/TinyASR)。

## 文件清单

| 文件 | 说明 | 是否入库 |
|---|---|---|
| `tinyasr.wasm` | tinyasr WebAssembly 库（原样，未修改） | 否，构建前由脚本下载 |
| `zh.tzf` | 中文模型（简体/繁体，由 `models/zh.tzf.gz` 解压） | 否，构建前由脚本下载 |
| `silero_vad.onnx` | Silero VAD 语音活动检测模型（由 `.gz` 解压） | 否，构建前由脚本下载 |
| `tinypar.tpar` | 标点/分段模型（由 `.gz` 解压） | 否，构建前由脚本下载 |
| `LICENSE` | Apache License 2.0 全文（tinyasr 上游原样副本） | 是 |
| `NOTICE.txt` | 第三方署名与训练数据归属声明 | 是 |
| `README.md` | 本说明 | 是 |

大体积二进制文件不入 git（避免仓库膨胀）；执行 `npm run fetch:tinyasr`
（`npm run dist` 前会自动执行）会按下方固定版本与校验和下载并解压到本目录。
打包后这些文件位于安装目录的 `resources/tinyasr/` 下。

## 上游版本锁定

- tinyasr 仓库 commit：`388ffb2eb7d3ba39d9c6b39272f2d6a47b1dc454`
- HuggingFace 模型 revision：`0b8ad96c026b90e3d47e20fa2b3d7b0c87a68239`

## 文件校验和（SHA-256）

| 文件 | SHA-256 |
|---|---|
| `tinyasr.wasm` | `feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7` |
| `zh.tzf` | `77e634e6b16298862169df056b9f279dc9d4fd13f982eccc4f690c86a35e1bdd` |
| `silero_vad.onnx` | `f6f4407b41e05e277e7f5cfd9b9ae957b1dfe763c6076a934734c0b448e09b31` |
| `tinypar.tpar` | `0a1d94dd4580a67ba3a38946ff66681e2640bf02e411604410a12b6103896ac9` |

## 许可与署名（务必保留）

- **tinyasr**（含 `models/` 下的模型文件）：**Apache License 2.0**，全文见同目录 `LICENSE`。
- **训练语料**：模型主要使用 **YODAS v3**（ESPnet，**CC BY 3.0**）训练，详见
  <https://huggingface.co/datasets/espnet/yodas3> 的逐来源署名。
- **Silero VAD**：**MIT License**，<https://github.com/snakers4/silero-vad>。

读音/用法/来源说明同样写在仓库根目录 `README.md` 的「内置离线语音识别（tinyasr）」章节、
`ASSETS-LICENSES.md` 与 `NOTICE` 中，三处保持一致。
