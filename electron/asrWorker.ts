/**
 * asrWorker.ts — 内置离线语音识别（tinyasr WASM）的 Worker 线程实现。
 *
 * 为什么放 Worker：tinyasr 加载中文模型约占 100MB 内存、一次转写是同步 CPU 计算；
 * 若放在 Electron 主线程会让整个应用卡住（IPC/动画/窗口都不响应）。Worker 线程里
 * 加载一次模型并常驻，后续每次转写只传 PCM，避免重复加载。
 *
 * 协议：
 *   ← { type: 'transcribe', id, pcm: Float32Array, lang }
 *   → { type: 'ready', langs }
 *   → { type: 'initError', error }
 *   → { type: 'result', id, ok: true, text } / { type: 'result', id, ok: false, error }
 */
import fs from 'node:fs';
import path from 'node:path';
import { parentPort, workerData } from 'node:worker_threads';

// tsconfig.node.json 只加载 ES2020 lib（不含 DOM），这里补最小 WebAssembly 声明
declare namespace WebAssembly {
  class Module {
    constructor(bytes: ArrayBuffer | ArrayBufferView);
  }
  class Instance {
    constructor(module: Module, imports: Record<string, unknown>);
    readonly exports: any;
  }
  class Memory {
    readonly buffer: ArrayBuffer;
  }
}

const port = parentPort;
if (!port) throw new Error('asrWorker 必须在 worker_threads 中运行');

interface WorkerData {
  dir: string;
  lang?: string;
}

type TinyExports = {
  memory: WebAssembly.Memory;
  tinyasr_version(): number;
  tinyasr_alloc(n: number): number;
  tinyasr_dealloc(p: number, n: number): void;
  tinyasr_load(asrPtr: number, asrLen: number, vadPtr: number, vadLen: number, errPtr: number, errLen: number): number;
  tinyasr_set_para(m: number, paraPtr: number, paraLen: number, errPtr: number, errLen: number): number;
  tinyasr_lang_count(m: number): number;
  tinyasr_lang(m: number, i: number): number;
  tinyasr_file_new(m: number, langPtr: number, beam: number, errPtr: number, errLen: number): number;
  tinyasr_file_push(f: number, pcmPtr: number, n: number): void;
  tinyasr_file_next(f: number): number;
  tinyasr_file_finish(f: number): void;
  tinyasr_file_free(f: number): void;
  tinyasr_free(m: number): void;
};

const data = workerData as WorkerData;
const dir = data.dir;

let x: TinyExports | null = null;
let model = 0;
let langs: string[] = [];

function mem(): Uint8Array {
  return new Uint8Array(x!.memory.buffer);
}

function readCString(ptr: number): string {
  if (!ptr) return '';
  const m = mem();
  let end = ptr;
  while (end < m.length && m[end] !== 0) end++;
  return Buffer.from(m.subarray(ptr, end)).toString('utf8');
}

function putBytes(bytes: Uint8Array): [number, number] {
  const len = bytes.length;
  const p = x!.tinyasr_alloc(len);
  if (!p) throw new Error('tinyasr 内存分配失败');
  mem().set(bytes, p);
  return [p, len];
}

function putCString(s: string): [number, number] {
  return putBytes(Buffer.from(s + '\0', 'utf8'));
}

function init(): void {
  const wasmPath = path.join(dir, 'tinyasr.wasm');
  const modelPath = path.join(dir, 'zh.tzf');
  const vadPath = path.join(dir, 'silero_vad.onnx');
  const paraPath = path.join(dir, 'tinypar.tpar');
  for (const f of [wasmPath, modelPath, vadPath]) {
    if (!fs.existsSync(f)) throw new Error(`内置语音识别资源缺失：${f}`);
  }
  const wasmModule = new WebAssembly.Module(fs.readFileSync(wasmPath));
  const instance = new WebAssembly.Instance(wasmModule, {
    env: { now: () => performance.now() / 1000 },
  });
  x = instance.exports as unknown as TinyExports;

  const asrBytes = new Uint8Array(fs.readFileSync(modelPath));
  const vadBytes = new Uint8Array(fs.readFileSync(vadPath));
  const a = putBytes(asrBytes);
  const v = putBytes(vadBytes);
  const errLen = 512;
  const err = x.tinyasr_alloc(errLen);
  mem().fill(0, err, err + errLen);
  try {
    model = x.tinyasr_load(a[0], a[1], v[0], v[1], err, errLen);
    if (!model) {
      throw new Error('tinyasr 模型加载失败：' + (readCString(err) || '未知错误'));
    }
  } finally {
    x.tinyasr_dealloc(a[0], a[1]);
    x.tinyasr_dealloc(v[0], v[1]);
    x.tinyasr_dealloc(err, errLen);
  }

  // 可选：标点/分段模型（tinypar）。加载失败仅影响自动分段，不影响识别
  if (fs.existsSync(paraPath)) {
    const para = putBytes(new Uint8Array(fs.readFileSync(paraPath)));
    const peLen = 256;
    const pe = x.tinyasr_alloc(peLen);
    mem().fill(0, pe, pe + peLen);
    try {
      x.tinyasr_set_para(model, para[0], para[1], pe, peLen);
    } catch {
      /* 标点模型失败不阻断识别 */
    } finally {
      x.tinyasr_dealloc(para[0], para[1]);
      x.tinyasr_dealloc(pe, peLen);
    }
  }

  const n = x.tinyasr_lang_count(model);
  langs = [];
  for (let i = 0; i < n; i++) langs.push(readCString(x.tinyasr_lang(model, i)));
}

interface TinyWord {
  text?: string;
  start?: number;
  end?: number;
  join?: boolean;
}

function drainFile(f: number, words: TinyWord[]): void {
  for (;;) {
    const r = x!.tinyasr_file_next(f);
    if (!r) break;
    const parsed = JSON.parse(readCString(r));
    if (Array.isArray(parsed)) {
      for (const w of parsed) if (w && typeof w.text === 'string') words.push(w as TinyWord);
    }
  }
}

function joinWords(words: TinyWord[]): string {
  let out = '';
  for (const w of words) {
    const raw = String(w.text ?? '');
    if (!raw) continue;
    if (/^\n+$/.test(raw)) {
      out += ' ';
      continue;
    }
    const text = raw.replace(/\n+/g, ' ');
    if (out && !w.join) out += ' ';
    out += text;
  }
  return out.replace(/[ \t]+/g, ' ').trim();
}

function transcribe(pcm: Float32Array, requestedLang?: string): string {
  if (!x || !model) throw new Error('内置语音识别尚未初始化');
  let lang = requestedLang && langs.includes(requestedLang) ? requestedLang : '';
  if (!lang) lang = langs[0] || 'zh-Hans';
  const errLen = 512;
  const err = x.tinyasr_alloc(errLen);
  mem().fill(0, err, err + errLen);
  const langPtr = putCString(lang);
  let f = 0;
  try {
    f = x.tinyasr_file_new(model, langPtr[0], 1, err, errLen);
    if (!f) throw new Error('无法启动语音识别：' + (readCString(err) || '未知错误'));
    const words: TinyWord[] = [];
    const CHUNK = 80000; // 5 秒 @16kHz
    for (let off = 0; off < pcm.length; off += CHUNK) {
      const len = Math.min(CHUNK, pcm.length - off);
      const ptr = x.tinyasr_alloc(len * 4);
      if (!ptr) throw new Error('tinyasr 内存分配失败');
      new Float32Array(x.memory.buffer, ptr, len).set(pcm.subarray(off, off + len));
      x.tinyasr_file_push(f, ptr, len);
      x.tinyasr_dealloc(ptr, len * 4);
      drainFile(f, words);
    }
    x.tinyasr_file_finish(f);
    drainFile(f, words);
    return joinWords(words);
  } finally {
    if (f) x.tinyasr_file_free(f);
    x.tinyasr_dealloc(langPtr[0], langPtr[1]);
    x.tinyasr_dealloc(err, errLen);
  }
}

port.on('message', (msg: any) => {
  if (!msg || msg.type !== 'transcribe') return;
  try {
    const pcm: Float32Array = msg.pcm instanceof Float32Array ? msg.pcm : new Float32Array(msg.pcm || []);
    const text = transcribe(pcm, typeof msg.lang === 'string' ? msg.lang : undefined);
    port.postMessage({ type: 'result', id: msg.id, ok: true, text });
  } catch (e: any) {
    port.postMessage({ type: 'result', id: msg.id, ok: false, error: e?.message || String(e) });
  }
});

try {
  init();
  port.postMessage({ type: 'ready', langs });
} catch (e: any) {
  port.postMessage({ type: 'initError', error: e?.message || String(e) });
}
