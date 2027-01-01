/**
 * builtinAsr.ts — 内置离线语音识别（tinyasr）主进程管理器。
 *
 * 设计：
 *   - 首次使用（或录音开始时预热）再启动 Worker 线程，避免不用语音输入的用户白占 ~100MB 内存；
 *   - Worker 常驻并缓存已加载的中文模型，后续每次转写只传 16kHz 单声道 Float32 音频；
 *   - 主进程只做资源定位与请求排队/超时/异常回收，不阻塞主线程。
 *   - 资源位于 resources/tinyasr/（dev：项目目录；打包后：process.resourcesPath/tinyasr）。
 */
import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { Worker } from 'node:worker_threads';

const REQUIRED_FILES = ['tinyasr.wasm', 'zh.tzf', 'silero_vad.onnx'];
const TRANSCRIBE_TIMEOUT_MS = 180000;

interface PendingReq {
  resolve: (text: string) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

let worker: Worker | null = null;
let readyPromise: Promise<string[]> | null = null;
let reqSeq = 0;
const pending = new Map<number, PendingReq>();

/** 定位内置资源目录；找不到必需文件时抛出可读错误。 */
export function resolveTinyasrDir(): string {
  const candidates: string[] = [];
  try {
    if (app.isPackaged) candidates.push(path.join(process.resourcesPath, 'tinyasr'));
  } catch {
    /* app 尚未就绪时忽略 */
  }
  try {
    candidates.push(path.join(app.getAppPath(), 'resources', 'tinyasr'));
  } catch {
    /* 忽略 */
  }
  candidates.push(path.join(__dirname, '..', '..', 'resources', 'tinyasr'));
  for (const dir of candidates) {
    if (REQUIRED_FILES.every((f) => fs.existsSync(path.join(dir, f)))) return dir;
  }
  throw new Error('内置语音识别资源缺失（resources/tinyasr），请重新安装完整安装包或运行 npm run fetch:tinyasr');
}

function failPending(err: Error): void {
  for (const [, p] of pending) {
    clearTimeout(p.timer);
    p.reject(err);
  }
  pending.clear();
}

function teardown(err?: Error): void {
  const w = worker;
  worker = null;
  readyPromise = null;
  if (w) {
    try {
      w.removeAllListeners();
      void w.terminate();
    } catch {
      /* 忽略 */
    }
  }
  if (err) failPending(err);
}

function ensureWorker(): Promise<string[]> {
  if (worker && readyPromise) return readyPromise;
  let dir: string;
  try {
    dir = resolveTinyasrDir();
  } catch (e: any) {
    return Promise.reject(e instanceof Error ? e : new Error(String(e)));
  }
  const w = new Worker(path.join(__dirname, 'asrWorker.js'), { workerData: { dir } });
  worker = w;
  const rp = new Promise<string[]>((resolve, reject) => {
    w.on('message', (m: any) => {
      if (!m || typeof m !== 'object') return;
      if (m.type === 'ready') {
        resolve(Array.isArray(m.langs) ? m.langs.map(String) : []);
      } else if (m.type === 'initError') {
        const err = new Error(String(m.error || '内置语音识别初始化失败'));
        reject(err);
        if (worker === w) teardown();
      } else if (m.type === 'result') {
        const p = pending.get(Number(m.id));
        if (!p) return;
        pending.delete(Number(m.id));
        clearTimeout(p.timer);
        if (m.ok) p.resolve(String(m.text || ''));
        else p.reject(new Error(String(m.error || '内置语音识别失败')));
      }
    });
    w.on('error', (e: any) => {
      const err = e instanceof Error ? e : new Error(String(e));
      if (worker === w) {
        teardown();
        failPending(err);
      } else {
        failPending(err);
      }
      reject(err);
    });
    w.on('exit', (code: number) => {
      if (worker !== w) return;
      worker = null;
      readyPromise = null;
      failPending(new Error(`内置语音识别进程已退出（code=${code}）`));
      if (code !== 0) reject(new Error(`内置语音识别进程异常退出（code=${code}）`));
    });
  });
  readyPromise = rp;
  // 防止「还没人 await 就失败」触发 unhandledRejection；真正的错误由调用方 await 获得
  rp.catch(() => {});
  return rp;
}

/** 预热：提前把 Worker 与中文模型加载好（录音开始时调用，掩盖 ~1s 加载耗时）。失败静默。 */
export async function warmupBuiltinAsr(): Promise<boolean> {
  try {
    await ensureWorker();
    return true;
  } catch {
    return false;
  }
}

/** 把 16kHz 单声道 Float32 PCM 交给内置 tinyasr 转写，返回文本。 */
export async function transcribeBuiltinPcm(pcm: Float32Array, lang: string): Promise<string> {
  const langs = await ensureWorker();
  const w = worker;
  if (!w) throw new Error('内置语音识别不可用');
  const useLang = langs.includes(lang) ? lang : langs[0] || lang;
  return new Promise<string>((resolve, reject) => {
    const id = ++reqSeq;
    const timer = setTimeout(() => {
      if (!pending.delete(id)) return;
      teardown(new Error('内置语音识别超时'));
    }, TRANSCRIBE_TIMEOUT_MS);
    pending.set(id, { resolve, reject, timer });
    const copy = new Float32Array(pcm.length);
    copy.set(pcm);
    try {
      w.postMessage({ type: 'transcribe', id, pcm: copy, lang: useLang }, [copy.buffer]);
    } catch (e: any) {
      pending.delete(id);
      clearTimeout(timer);
      reject(e instanceof Error ? e : new Error(String(e)));
    }
  });
}

/** 应用退出时释放 Worker。 */
export function disposeBuiltinAsr(): void {
  teardown();
}
