#!/usr/bin/env node
/**
 * fetch-tinyasr.mjs — 下载并校验内置离线语音识别（tinyasr）所需的大体积文件。
 *
 * 为什么需要脚本而不是把二进制提交进 git：
 *   中文模型解压后约 50MB，四件套合计约 52MB；提交进仓库会让每次推送都重传几十 MB。
 *   这里锁定上游 commit / HuggingFace revision 与每个文件的 SHA-256，
 *   在打包前（npm run dist 的 predist）自动下载、解压、校验；
 *   本地已有且校验通过则直接跳过（离线可重复构建）。
 *
 * 代理：如处于需要代理的网络，可设置 HTTPS_PROXY 并让 Node 启用
 *   NODE_USE_ENV_PROXY=1（Node 22.21+ / 24+），或提前把文件准备好（本脚本会校验后跳过）。
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEST = path.join(ROOT, 'resources', 'tinyasr');

const TINYASR_COMMIT = '388ffb2eb7d3ba39d9c6b39272f2d6a47b1dc454';
const HF_REVISION = '0b8ad96c026b90e3d47e20fa2b3d7b0c87a68239';
const GH_BASE = `https://raw.githubusercontent.com/dkaraush/tinyasr/${TINYASR_COMMIT}`;
const HF_BASE = `https://huggingface.co/TelegramMessenger/TinyASR/resolve/${HF_REVISION}`;

/** @type {{out:string, url:string, gz:boolean, sha256:string}[]} */
const ASSETS = [
  {
    out: 'tinyasr.wasm',
    url: `${GH_BASE}/web/tinyasr.wasm`,
    gz: false,
    sha256: 'feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7',
  },
  {
    out: 'zh.tzf',
    url: `${HF_BASE}/models/zh.tzf.gz`,
    gz: true,
    sha256: '77e634e6b16298862169df056b9f279dc9d4fd13f982eccc4f690c86a35e1bdd',
  },
  {
    out: 'silero_vad.onnx',
    url: `${HF_BASE}/models/silero_vad.onnx.gz`,
    gz: true,
    sha256: 'f6f4407b41e05e277e7f5cfd9b9ae957b1dfe763c6076a934734c0b448e09b31',
  },
  {
    out: 'tinypar.tpar',
    url: `${HF_BASE}/models/tinypar.tpar.gz`,
    gz: true,
    sha256: '0a1d94dd4580a67ba3a38946ff66681e2640bf02e411604410a12b6103896ac9',
  },
];

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

function verifyFile(file, expected) {
  try {
    if (!fs.existsSync(file)) return false;
    return sha256(fs.readFileSync(file)) === expected;
  } catch {
    return false;
  }
}

async function download(url) {
  let lastErr;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const resp = await fetch(url, {
        redirect: 'follow',
        headers: { 'User-Agent': 'nianyu-build-fetch' },
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status} ${resp.statusText}`);
      return Buffer.from(await resp.arrayBuffer());
    } catch (e) {
      lastErr = e;
      if (attempt < 4) await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
  throw lastErr;
}

function gunzipLoose(buf) {
  // 先按 gzip 头解压；若服务端已解压（返回裸文件），原样使用
  if (buf.length > 2 && buf[0] === 0x1f && buf[1] === 0x8b) return zlib.gunzipSync(buf);
  return buf;
}

async function main() {
  fs.mkdirSync(DEST, { recursive: true });
  let fetched = 0;
  for (const a of ASSETS) {
    const outPath = path.join(DEST, a.out);
    if (verifyFile(outPath, a.sha256)) {
      console.log(`[tinyasr] ✓ ${a.out} 已存在且校验通过，跳过`);
      continue;
    }
    console.log(`[tinyasr] ↓ 下载 ${a.out} ← ${a.url}`);
    const raw = await download(a.url);
    const buf = a.gz ? gunzipLoose(raw) : raw;
    const got = sha256(buf);
    if (got !== a.sha256) {
      throw new Error(`${a.out} 校验和不匹配：期望 ${a.sha256}，实际 ${got}`);
    }
    const tmp = outPath + '.part';
    fs.writeFileSync(tmp, buf);
    fs.renameSync(tmp, outPath);
    fetched++;
    console.log(`[tinyasr] ✓ ${a.out} ${(buf.length / 1048576).toFixed(2)} MiB`);
  }
  // 许可证与声明必须随包分发（入 git，不下载）
  for (const f of ['LICENSE', 'NOTICE.txt']) {
    if (!fs.existsSync(path.join(DEST, f))) {
      throw new Error(`缺少 resources/tinyasr/${f}（tinyasr 以 Apache-2.0 分发，必须随包附带许可与声明）`);
    }
  }
  console.log(`[tinyasr] 资源就绪${fetched ? `（新下载 ${fetched} 项）` : ''}`);
}

main().catch((e) => {
  console.error('[tinyasr] 资源准备失败：', e?.message || e);
  process.exit(1);
});
