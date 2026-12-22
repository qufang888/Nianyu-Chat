// ===== 自动检查更新 / 提醒 / 从 GitHub 下载更新（v2.3.45）=====
// 说明：本项目发布产物由 CI 打到 GitHub Releases（tag vX.Y.Z，资产 Setup.X.Y.Z.exe）。
// 本模块不依赖 electron-updater，直接用 GitHub REST API + 流式下载，避免改动打包链路。
// 下载通道：安装包与 .sha256 校验文件均走 electron.net.request（Chromium 网络栈，默认使用系统代理，
// 与浏览器下载同通道，规避 Node fetch 直连导致的传输干扰/安装包损坏）；仅检查更新的 API 查询保持 Node fetch。
import { app, net, shell } from 'electron';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getDataManager } from './db';
import type { UpdateState, UpdateStatus } from '../src/types';
export type { UpdateState, UpdateStatus };


const OWNER = 'qufang888';
const REPO = 'Nianyu-Chat';
const API_LATEST = `https://api.github.com/repos/${OWNER}/${REPO}/releases/latest`;
const RELEASE_PAGE = `https://github.com/${OWNER}/${REPO}/releases`;
// 硬编码：自动检查延迟与间隔（改动需同步告知用户）
const FIRST_CHECK_DELAY_MS = 8 * 1000; // 启动后 8 秒首次检查（等界面就绪）
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000; // 之后每 6 小时一次
const REQUEST_TIMEOUT_MS = 20 * 1000;
// 硬编码：net 下载通道参数（改动需同步告知用户）
// 说明：net.request 走 Chromium 网络栈，此处为「socket 空闲超时」而非总时长超时——
// 只要数据持续到达就不会触发（83MB 安装包慢速下载不受影响）；旧 Node fetch 的 20s 总超时对大文件本就不够。
const DOWNLOAD_IDLE_TIMEOUT_MS = 30 * 1000; // socket 空闲 30 秒无数据则中止下载（触发 error 拒绝）
const SHA256_RETRY_MAX = 2; // SHA-256 哈希不匹配时的最大下载尝试次数（首次 + 自动重试 1 次）
// .sha256 必选阈值：从该版本起新发布必然附带 .sha256 校验资产，获取失败即中止（老版本无此资产，保持大小校验兜底）
const SHA256_ASSET_MIN_VERSION = '2.3.51';
// 硬编码：网络阶段超时与有界重试（改动需同步 硬编码清单.md）
const CONNECT_TIMEOUT_MS = 15 * 1000; // 连接/TLS/重定向等待：15 秒内未收到响应头即判连接超时
const DOWNLOAD_TOTAL_TIMEOUT_MS = 15 * 60 * 1000; // 单次下载总上限：15 分钟，避免低速流无限挂起
const NETWORK_RETRY_MAX = 2; // 可恢复网络错误（连接超时/读空闲/HTTP 5xx）的额外重试次数
const RETRY_BACKOFF_MS = [1000, 2000]; // 第 1/2 次重试前的退避间隔（毫秒）

/** 更新器错误码：供状态对象与文案分类使用，不参与 i18n 字典。 */
type UpdaterErrorCode =
  | 'E_CONNECT_TIMEOUT'
  | 'E_READ_IDLE_TIMEOUT'
  | 'E_TOTAL_TIMEOUT'
  | 'E_HTTP_STATUS'
  | 'E_CHECKSUM_MISSING'
  | 'E_CHECKSUM_CONTENT'
  | 'E_SIZE_MISMATCH'
  | 'E_NETWORK'
  | 'E_CANCELLED';

/** 带分类码的更新器错误，保留 HTTP 状态码以便文案区分。 */
class UpdaterError extends Error {
  readonly code: UpdaterErrorCode;
  readonly status?: number;

  constructor(code: UpdaterErrorCode, message: string, status?: number) {
    super(message);
    this.name = code;
    this.code = code;
    this.status = status;
  }
}

/** 当前正在进行的网络请求中止器；用于用户取消与异常收尾。 */
let activeDownloadAbort: (() => void) | null = null;
/** 最近一次下载的重定向链（诊断用，不参与 i18n）。 */
let lastRedirectChain: string[] = [];
/** 用户取消标记：覆盖退避等待等无活动请求的窗口。 */
let cancelRequested = false;

/** 中止当前更新下载；无进行中请求时仅置取消标记。 */
export function cancelUpdate(): void {
  cancelRequested = true;
  const abort = activeDownloadAbort;
  if (!abort) return;
  activeDownloadAbort = null;
  abort();
}

let broadcaster: ((channel: string, payload: unknown) => void) | null = null;
let status: UpdateStatus = { state: 'idle', currentVersion: app.getVersion() };
let timer: ReturnType<typeof setInterval> | null = null;
let firstTimer: ReturnType<typeof setTimeout> | null = null;
let downloading = false;

export function setUpdateBroadcaster(fn: (channel: string, payload: unknown) => void): void {
  broadcaster = fn;
}

function emit(patch: Partial<UpdateStatus>): UpdateStatus {
  status = { ...status, ...patch, currentVersion: app.getVersion() };
  try {
    broadcaster?.('update:status', status);
  } catch {
    /* 广播失败不影响主流程 */
  }
  return status;
}

export function getUpdateStatus(): UpdateStatus {
  return { ...status, currentVersion: app.getVersion() };
}

// 版本比较：按数字段比较（忽略 v 前缀与后缀标记，如 2.3.45 / v2.3.45 / 2.3.45-beta.1）
export function compareVersions(a: string, b: string): number {
  const seg = (v: string) =>
    String(v || '')
      .trim()
      .replace(/^v/i, '')
      .split(/[-+]/)[0]
      .split('.')
      .map((x) => parseInt(x, 10) || 0);
  const x = seg(a);
  const y = seg(b);
  const len = Math.max(x.length, y.length);
  for (let i = 0; i < len; i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d !== 0) return d > 0 ? 1 : -1;
  }
  return 0;
}

interface LatestInfo {
  version: string;
  assetName?: string;
  assetUrl?: string;
  assetSize?: number;
  sumAssetUrl?: string; // .sha256 校验文件直链（release assets 透传，与安装包同源同通道）
  sumAssetSize?: number; // .sha256 校验文件字节数（下载后顺带校验，可选加固）
  sumAssetName?: string; // 与安装包严格配对的 .sha256 资产名，供内容文件名校验
  releaseUrl: string;
  notes?: string;
  publishedAt?: string;
}

async function fetchLatestRelease(): Promise<LatestInfo> {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const resp = await fetch(API_LATEST, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'nianyu-client-updater',
      },
      signal: controller.signal,
    });
    if (resp.status === 403 || resp.status === 429) {
      throw new Error('GitHub API 请求受限（可能是匿名额度用尽），请稍后再试');
    }
    if (!resp.ok) throw new Error(`检查更新失败：HTTP ${resp.status}`);
    const data = (await resp.json()) as any;
    const version = String(data?.tag_name || data?.name || '').replace(/^v/i, '').trim();
    if (!version) throw new Error('发布信息缺少版本号');
    const assets: any[] = Array.isArray(data?.assets) ? data.assets : [];
    // 产物优先级：与本版本号匹配的 Setup.<version>.exe > 其它 Setup*.exe
    const exes = assets.filter((a) => typeof a?.name === 'string' && /\.exe$/i.test(a.name));
    const exact = exes.find((a) => a.name.includes(version));
    const picked = exact || exes[0];
    // .sha256 校验资产：严格一一配对，只接受 <picked.name>.sha256（大小写不敏感）。
    // 不再用「名称含版本号」或 sums[0] 兜底——兜底可能把别的资产校验值张冠李戴。
    const sums = assets.filter((a) => typeof a?.name === 'string' && /\.sha256$/i.test(a.name));
    const sumPicked = picked
      ? sums.find((a) => a.name.toLowerCase() === `${picked.name.toLowerCase()}.sha256`)
      : undefined;
    return {
      version,
      assetName: picked?.name,
      assetUrl: picked?.browser_download_url,
      assetSize: typeof picked?.size === 'number' ? picked.size : undefined,
      sumAssetUrl: sumPicked?.browser_download_url,
      sumAssetSize: typeof sumPicked?.size === 'number' ? sumPicked.size : undefined,
      sumAssetName: sumPicked?.name,
      releaseUrl: data?.html_url || `${RELEASE_PAGE}/tag/v${version}`,
      notes: typeof data?.body === 'string' ? data.body.slice(0, 2000) : undefined,
      publishedAt: data?.published_at,
    };
  } finally {
    clearTimeout(t);
  }
}

// ===== 下载完整性校验（v2.3.50）=====
// 流式计算文件 SHA-256（不把整包读进内存）
function sha256File(p: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const h = createHash('sha256');
    const s = fs.createReadStream(p);
    s.on('data', (c) => h.update(c));
    s.on('error', reject);
    s.on('end', () => resolve(h.digest('hex')));
  });
}

// 内部错误标记：SHA-256 哈希不匹配（唯一触发自动重新下载重试的错误类型）
class HashMismatchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'HashMismatchError';
  }
}

// 通过 electron.net.request（Chromium 网络栈）流式下载到文件。
// 走 Chromium 网络：默认使用系统代理（与浏览器下载同通道，规避 Node fetch 直连被网络环境干扰）；
// 默认自动跟随 HTTP 重定向（GitHub browser_download_url 会 302 到 objects.githubusercontent.com）。
// 注意：net 仅在 app ready 后可用——updater 全部在 ready 后运行，满足前提。
// 超时语义：30s 为 socket 空闲超时（数据持续到达不触发），abort 会触发 error 事件 → reject。
// 返回实际接收字节数与 content-length 总数；未完成的文件由调用方负责关闭/删除。
function netDownloadToFile(
  url: string,
  dest: string,
  onProgress?: (received: number, total: number) => void,
): Promise<{ received: number; total: number }> {
  return new Promise((resolve, reject) => {
    const req = net.request({ url });
    req.setHeader('User-Agent', 'nianyu-client-updater');
    let ws: fs.WriteStream | null = null;
    let settled = false;
    let total = 0;
    let received = 0;
    let lastNotify = 0;
    let connectTimer: ReturnType<typeof setTimeout> | null = null;
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    let totalTimer: ReturnType<typeof setTimeout> | null = null;
    let abortCurrent: () => void = () => undefined;

    const clearTimers = (): void => {
      for (const timer of [connectTimer, idleTimer, totalTimer]) {
        if (timer) clearTimeout(timer);
      }
      connectTimer = null;
      idleTimer = null;
      totalTimer = null;
    };
    const fail = (err: Error): void => {
      if (settled) return;
      settled = true;
      clearTimers();
      if (activeDownloadAbort === abortCurrent) activeDownloadAbort = null;
      try { req.abort(); } catch { /* ignore */ }
      if (ws) {
        try { ws.destroy(); } catch { /* ignore */ }
      }
      reject(err);
    };
    abortCurrent = (): void => fail(new UpdaterError('E_CANCELLED', '用户取消下载'));
    activeDownloadAbort = abortCurrent;

    // 连接阶段计时：覆盖 DNS/TCP/TLS/302 等待；每个重定向跳重新计时。
    const armConnect = (): void => {
      if (settled) return;
      if (connectTimer) clearTimeout(connectTimer);
      connectTimer = setTimeout(() => {
        connectTimer = null;
        fail(new UpdaterError('E_CONNECT_TIMEOUT', `连接超时：${CONNECT_TIMEOUT_MS / 1000} 秒内未收到响应头`));
      }, CONNECT_TIMEOUT_MS);
    };
    // 读空闲计时：只在响应头已到达后启动，由 data 事件重置。
    const armReadIdle = (): void => {
      if (settled) return;
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        idleTimer = null;
        fail(new UpdaterError('E_READ_IDLE_TIMEOUT', `读取超时：数据空闲超过 ${DOWNLOAD_IDLE_TIMEOUT_MS / 1000} 秒`));
      }, DOWNLOAD_IDLE_TIMEOUT_MS);
    };
    totalTimer = setTimeout(() => {
      totalTimer = null;
      fail(new UpdaterError('E_TOTAL_TIMEOUT', `下载超时：总时长超过 ${DOWNLOAD_TOTAL_TIMEOUT_MS / 60000} 分钟`));
    }, DOWNLOAD_TOTAL_TIMEOUT_MS);

    req.on('redirect', (statusCode, redirectUrl) => {
      lastRedirectChain.push(`${statusCode} -> ${String(redirectUrl).slice(0, 200)}`);
      armConnect();
    });
    req.on('error', (err) => {
      if (err instanceof UpdaterError) fail(err);
      else fail(new UpdaterError('E_NETWORK', err instanceof Error ? err.message : String(err)));
    });
    req.on('response', (resp) => {
      if (connectTimer) { clearTimeout(connectTimer); connectTimer = null; }
      if (resp.statusCode !== 200) {
        fail(new UpdaterError('E_HTTP_STATUS', `HTTP ${resp.statusCode}`, resp.statusCode));
        return;
      }
      const cl = resp.headers['content-length'];
      total = Number(Array.isArray(cl) ? cl[0] : cl) || 0;
      armReadIdle();
      ws = fs.createWriteStream(dest);
      const sink = ws; // 固定非空引用：嵌套回调内 TS 无法对可变变量保持收窄
      sink.on('error', (err) => fail(new UpdaterError('E_NETWORK', err instanceof Error ? err.message : String(err))));
      sink.on('finish', () => {
        if (idleTimer) clearTimeout(idleTimer);
        if (settled) return;
        // Windows：WriteStream 的 fd 在 finish 后才异步 close，立即 rename 可能 EBUSY/EPERM——
        // 等 'close'（fd 已释放）再 resolve，避免调用方对未关闭句柄 rename 失败
        sink.once('close', () => {
          if (settled) return;
          settled = true;
          clearTimers();
          if (activeDownloadAbort === abortCurrent) activeDownloadAbort = null;
          resolve({ received, total });
        });
      });
      resp.on('data', (chunk: Buffer) => {
        received += chunk.length;
        armReadIdle(); // 数据持续到达 → 重置读空闲计时
        const now = Date.now();
        // 节流：每 200ms 回调一次进度（或收满时回调末次），避免高频 IPC
        if (onProgress && (now - lastNotify > 200 || (total > 0 && received >= total))) {
          lastNotify = now;
          try { onProgress(received, total); } catch { /* 进度回调异常不影响下载 */ }
        }
      });
      resp.on('error', (err) => {
        if (err instanceof UpdaterError) fail(err);
        else fail(new UpdaterError('E_NETWORK', err instanceof Error ? err.message : String(err)));
      });
      // end:false：由 resp 'end' 事件显式收尾，确保 finish 前所有字节已写入
      // Electron IncomingMessage 类型未声明 NodeJS.ReadableStream，实际是 Node 可读流，收窄后使用 pipe
      const src = resp as unknown as NodeJS.ReadableStream;
      src.pipe(ws, { end: false });
      resp.on('end', () => {
        try { ws?.end(); } catch { /* ignore */ }
      });
    });
    armConnect();
    req.end();
  });
}

// 通过 electron.net.request 下载小文件到内存（供 .sha256 校验文件用，90 字节级）；失败/非 200 reject
function netDownloadToBuffer(url: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const req = net.request({ url });
    req.setHeader('User-Agent', 'nianyu-client-updater');
    const chunks: Buffer[] = [];
    let settled = false;
    let connectTimer: ReturnType<typeof setTimeout> | null = null;
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    let totalTimer: ReturnType<typeof setTimeout> | null = null;
    let abortCurrent: () => void = () => undefined;

    const clearTimers = (): void => {
      for (const timer of [connectTimer, idleTimer, totalTimer]) {
        if (timer) clearTimeout(timer);
      }
      connectTimer = null;
      idleTimer = null;
      totalTimer = null;
    };
    const fail = (err: Error): void => {
      if (settled) return;
      settled = true;
      clearTimers();
      if (activeDownloadAbort === abortCurrent) activeDownloadAbort = null;
      try { req.abort(); } catch { /* ignore */ }
      reject(err);
    };
    abortCurrent = (): void => fail(new UpdaterError('E_CANCELLED', '用户取消下载'));
    activeDownloadAbort = abortCurrent;

    // 连接阶段计时：覆盖 DNS/TCP/TLS/302 等待；每个重定向跳重新计时。
    const armConnect = (): void => {
      if (settled) return;
      if (connectTimer) clearTimeout(connectTimer);
      connectTimer = setTimeout(() => {
        connectTimer = null;
        fail(new UpdaterError('E_CONNECT_TIMEOUT', `连接超时：${CONNECT_TIMEOUT_MS / 1000} 秒内未收到响应头`));
      }, CONNECT_TIMEOUT_MS);
    };
    // 读空闲计时：收到响应头后才启动，data 事件重置。
    const armReadIdle = (): void => {
      if (settled) return;
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        idleTimer = null;
        fail(new UpdaterError('E_READ_IDLE_TIMEOUT', `读取超时：数据空闲超过 ${DOWNLOAD_IDLE_TIMEOUT_MS / 1000} 秒`));
      }, DOWNLOAD_IDLE_TIMEOUT_MS);
    };
    totalTimer = setTimeout(() => {
      totalTimer = null;
      fail(new UpdaterError('E_TOTAL_TIMEOUT', `下载超时：总时长超过 ${DOWNLOAD_TOTAL_TIMEOUT_MS / 60000} 分钟`));
    }, DOWNLOAD_TOTAL_TIMEOUT_MS);

    req.on('redirect', (statusCode, redirectUrl) => {
      lastRedirectChain.push(`${statusCode} -> ${String(redirectUrl).slice(0, 200)}`);
      armConnect();
    });
    req.on('error', (err) => {
      if (err instanceof UpdaterError) fail(err);
      else fail(new UpdaterError('E_NETWORK', err instanceof Error ? err.message : String(err)));
    });
    req.on('response', (resp) => {
      if (connectTimer) { clearTimeout(connectTimer); connectTimer = null; }
      if (resp.statusCode !== 200) {
        fail(new UpdaterError('E_HTTP_STATUS', `HTTP ${resp.statusCode}`, resp.statusCode));
        return;
      }
      armReadIdle();
      resp.on('data', (chunk: Buffer) => {
        armReadIdle();
        chunks.push(chunk);
      });
      resp.on('error', (err) => {
        if (err instanceof UpdaterError) fail(err);
        else fail(new UpdaterError('E_NETWORK', err instanceof Error ? err.message : String(err)));
      });
      resp.on('end', () => {
        if (settled) return;
        settled = true;
        clearTimers();
        if (activeDownloadAbort === abortCurrent) activeDownloadAbort = null;
        resolve(Buffer.concat(chunks));
      });
    });
    armConnect();
    req.end();
  });
}

// 取发布页附带的 .sha256 校验文件内容（改用 release API 透传的 .sha256 资产直链下载，
// 与安装包同源同通道走 electron.net——不再拼接 URL 单独请求）。返回 64 位 hex 小写。
// sumAssetUrl 缺省（老版本资产无 .sha256）返回 null；sumAssetSize 存在时顺带校验文件大小（可选加固）。
/**
 * 判断 .sha256 文本中的文件名是否与安装包资产兼容。
 * 真实发布资产为 `念语 Setup 3.0.30.exe`，资产名为 `Setup.3.0.30.exe`，
 * 因此允许「同版本号 + .exe 结尾」的展示名变体，避免把有效发布误判为不匹配。
 */
function isChecksumNameCompatible(textName: string, assetName?: string): boolean {
  const shown = textName.trim().replace(/^.*[\\/]/, '').toLowerCase();
  const asset = String(assetName || '').toLowerCase();
  if (!shown) return true;
  if (asset && shown === asset) return true;
  const version = (asset.match(/(\d+\.\d+\.\d+)/) || [])[1];
  return !!version && shown.includes(version) && shown.endsWith('.exe') && asset.endsWith('.exe');
}

async function fetchExpectedChecksum(
  sumAssetUrl?: string,
  sumAssetSize?: number,
  assetName?: string,
): Promise<string | null> {
  if (!sumAssetUrl) return null;
  const buf = await netDownloadToBuffer(sumAssetUrl);
  if (sumAssetSize && buf.length !== sumAssetSize) {
    throw new UpdaterError(
      'E_CHECKSUM_CONTENT',
      `校验文件（.sha256）大小不符（期望 ${sumAssetSize}，实际 ${buf.length}），可能下载被拦截或文件损坏`,
    );
  }
  const text = buf.toString('utf8').trim();
  const match = text.match(/^([0-9a-fA-F]{64})(?:[ \t]+\S.*)?$/);
  if (!match) {
    throw new UpdaterError('E_CHECKSUM_CONTENT', '校验文件（.sha256）内容异常，无法解析出哈希值，可能下载被拦截或文件损坏');
  }
  const shownName = text.slice(64).trim().replace(/^[ \t]+/, '');
  if (shownName && !isChecksumNameCompatible(shownName, assetName)) {
    throw new UpdaterError('E_CHECKSUM_CONTENT', `校验文件（.sha256）文件名与安装包不匹配（${shownName}）`);
  }
  return match[1].toLowerCase();
}

// 检查更新：manual=true 时（用户点「检查更新」）无论是最新还是报错都会回状态并在界面提示
export async function checkForUpdate(manual = false): Promise<UpdateStatus> {
  if (downloading) return getUpdateStatus();
  return checkForUpdateCore(manual);
}

// 检查更新核心逻辑（无并发锁检查）：供 downloadUpdate 在已持有 downloading 锁时内嵌调用，
// 避免「锁已置位 → 内嵌检查被自身锁拦截」；downloadUpdate 内部还会透传 manual 与自动下载逻辑
async function checkForUpdateCore(manual: boolean): Promise<UpdateStatus> {
  emit({ state: 'checking', manual, message: undefined });
  try {
    const info = await fetchLatestRelease();
    const current = app.getVersion();
    if (compareVersions(info.version, current) > 0) {
      const next = emit({
        state: info.assetUrl ? 'available' : 'error',
        latestVersion: info.version,
        assetName: info.assetName,
        assetUrl: info.assetUrl,
        assetSize: info.assetSize,
        sumAssetUrl: info.sumAssetUrl,
        sumAssetSize: info.sumAssetSize,
        sumAssetName: info.sumAssetName,
        releaseUrl: info.releaseUrl,
        notes: info.notes,
        publishedAt: info.publishedAt,
        message: info.assetUrl ? undefined : '该发布未附带安装包资产，请到发布页手动下载',
        checkedAt: Date.now(),
      });
      // 自动下载（用户开启时）：非手动检查与手动检查都会自动开始
      if (next.state === 'available' && getDataManager().getSettings().autoDownloadUpdate === true) {
        void downloadUpdate();
      }
      return next;
    }
    return emit({
      state: 'latest',
      latestVersion: info.version,
      releaseUrl: info.releaseUrl,
      checkedAt: Date.now(),
      message: undefined,
    });
  } catch (e: any) {
    return emit({
      state: 'error',
      message: e?.message || String(e),
      errorCode: updaterErrorCode(e),
      checkedAt: Date.now(),
    });
  }
}

// 下载目录：优先系统「下载」目录，失败回退到数据目录 updates/
function resolveDownloadDir(): string {
  try {
    const d = app.getPath('downloads');
    if (d) return d;
  } catch {
    /* 某些环境无下载目录 */
  }
  return path.join(getDataManager().dataDirectory, 'updates');
}

/** 取错误分类码，供 UpdateStatus.errorCode 与 QA 断言使用。 */
function updaterErrorCode(e: unknown): string {
  if (e instanceof HashMismatchError) return 'E_HASH_MISMATCH';
  if (e instanceof UpdaterError) return e.code;
  return 'E_NETWORK';
}

/** 把分类错误转成面向普通用户的可诊断文案（不暴露内部错误码）。 */
function describeUpdaterError(e: unknown): string {
  if (e instanceof HashMismatchError) return e.message;
  if (e instanceof UpdaterError) {
    switch (e.code) {
      case 'E_CONNECT_TIMEOUT':
        return `连接超时：${CONNECT_TIMEOUT_MS / 1000} 秒内未收到服务器响应，请检查网络或代理后重试`;
      case 'E_READ_IDLE_TIMEOUT':
        return `读取超时：数据空闲超过 ${DOWNLOAD_IDLE_TIMEOUT_MS / 1000} 秒，请重试`;
      case 'E_TOTAL_TIMEOUT':
        return `下载超时：总时长超过 ${DOWNLOAD_TOTAL_TIMEOUT_MS / 60000} 分钟，请重试`;
      case 'E_HTTP_STATUS':
        return `服务器返回异常状态（HTTP ${e.status}），请稍后重试或到发布页手动下载`;
      case 'E_CHECKSUM_MISSING':
        return '发布包未附带校验文件（.sha256），为避免安装损坏的更新包已中止。请到发布页手动下载';
      case 'E_CHECKSUM_CONTENT':
        return `校验文件（.sha256）内容异常：${e.message}`;
      case 'E_SIZE_MISMATCH':
        return e.message;
      case 'E_CANCELLED':
        return '用户已取消下载';
      default:
        return `网络请求失败：${e.message}`;
    }
  }
  return e instanceof Error ? e.message : String(e);
}

/** 可恢复的网络错误：连接超时、读空闲超时、HTTP 5xx。校验缺失/内容异常一律不可恢复。 */
function isRecoverableNetworkError(e: unknown): boolean {
  if (!(e instanceof UpdaterError)) return false;
  if (e.code === 'E_CONNECT_TIMEOUT' || e.code === 'E_READ_IDLE_TIMEOUT') return true;
  return e.code === 'E_HTTP_STATUS' && typeof e.status === 'number' && e.status >= 500;
}

/** 退避等待，保留取消响应。 */
function sleepWithCancel(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      activeDownloadAbort = null;
      resolve();
    }, ms);
    const previous = activeDownloadAbort;
    activeDownloadAbort = () => {
      if (previous) previous();
      clearTimeout(timer);
      activeDownloadAbort = null;
      resolve();
    };
  });
}

export async function downloadUpdate(): Promise<UpdateStatus> {
  if (downloading) return getUpdateStatus();
  cancelRequested = false;
  lastRedirectChain = [];
  // 并发锁立即置位：assetUrl 缺失时内嵌检查存在 await 窗口，
  // 若此时不持锁，第二次 downloadUpdate 可并发进入并写同一 .part 临时文件
  downloading = true;
  if (!status.assetUrl) {
    // 没有可用资产信息：先检查一次（走无锁核心，避免被自身刚置位的锁拦截）
    const s = await checkForUpdateCore(true);
    if (s.state !== 'available') {
      downloading = false;
      return s;
    }
  }
  const url = status.assetUrl!;
  const name = status.assetName || `Setup.${status.latestVersion}.exe`;
  const dir = resolveDownloadDir();
  const target = path.join(dir, name);
  const tmp = `${target}.part`;
  // .sha256 必选化语义：latestVersion >= SHA256_ASSET_MIN_VERSION（新版本发布必然附带 .sha256 资产）
  // 时校验必选——校验文件缺失/下载失败一律中止，绝不交付未校验的安装包；
  // 老版本（< 2.3.51）资产无 .sha256，保持大小校验兜底（不误拦历史版本）。
  const latestVersion = status.latestVersion || '';
  const sha256Required = !!latestVersion && compareVersions(latestVersion, SHA256_ASSET_MIN_VERSION) >= 0;
  // downloading 已在函数入口置位（含内嵌检查路径），此处不再重复
  emit({ state: 'downloading', received: 0, total: status.assetSize || 0, percent: 0, filePath: undefined });
  const onProgress = (received: number, total: number): void => {
    emit({
      state: 'downloading',
      received,
      total,
      percent: total ? Math.min(100, Math.round((received / total) * 100)) : undefined,
    });
  };
  try {
    // 下载 + 校验：哈希不匹配与可恢复网络错误走有界退避重试；资源缺失/内容异常/4xx 立即失败。
    const maxAttempts = Math.max(SHA256_RETRY_MAX, NETWORK_RETRY_MAX + 1);
    for (let attemptNo = 1; attemptNo <= maxAttempts; attemptNo++) {
      if (cancelRequested) throw new UpdaterError('E_CANCELLED', '用户取消下载');
      fs.mkdirSync(dir, { recursive: true });
      // 清除历史残留（防复用坏文件 / 上次中断的部分文件）
      for (const p of [target, tmp]) {
        try { if (fs.existsSync(p)) fs.unlinkSync(p); } catch { /* ignore */ }
      }
      let received = 0;
      let total = 0;
      try {
        ({ received, total } = await netDownloadToFile(url, tmp, onProgress));
        // ===== 完整性校验：先大小、再 SHA-256 比对发布页 .sha256 =====
        emit({ state: 'verifying', received, total, percent: 100, filePath: undefined });
        const st = fs.statSync(tmp);
        if (total && st.size !== total) {
          throw new UpdaterError('E_SIZE_MISMATCH', `下载文件大小不符（期望 ${total}，实际 ${st.size}），可能下载被截断，请重试`);
        }
        const actual = await sha256File(tmp);
        if (sha256Required) {
          if (!status.sumAssetUrl) {
            throw new UpdaterError('E_CHECKSUM_MISSING', '发布包未附带校验文件（.sha256），为避免安装损坏的更新包已中止。请到发布页手动下载');
          }
          let expected: string | null = null;
          try {
            // 文件名校验对安装包名（picked.name）进行；sumAssetName 仅作资产配对记录
            expected = await fetchExpectedChecksum(status.sumAssetUrl, status.sumAssetSize, name);
          } catch (e: any) {
            if (e instanceof UpdaterError) throw e;
            throw new UpdaterError('E_CHECKSUM_CONTENT', String(e?.message || e));
          }
          if (!expected || actual !== expected) {
            throw new HashMismatchError('下载文件校验失败（哈希不匹配，可能下载被拦截或文件损坏）。请关闭杀毒软件实时防护后重试，或到发布页用浏览器手动下载');
          }
        } else {
          // 老版本：尽力获取 .sha256（走透传的资产直链），取不到则回退仅大小校验
          const expected = await fetchExpectedChecksum(status.sumAssetUrl, status.sumAssetSize, name).catch(() => null);
          if (expected && actual !== expected) {
            throw new HashMismatchError('下载文件校验失败（哈希不匹配，可能下载被拦截或文件损坏）。请关闭杀毒软件实时防护后重试，或到发布页用浏览器手动下载');
          }
        }
        break; // 校验通过，退出重试循环
      } catch (e: any) {
        try {
          if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
        } catch {
          /* 清理失败忽略 */
        }
        const hashMismatch = e instanceof HashMismatchError;
        const recoverable = isRecoverableNetworkError(e);
        if (hashMismatch && attemptNo >= SHA256_RETRY_MAX) throw e;
        if (recoverable && attemptNo > NETWORK_RETRY_MAX) throw e;
        if (!hashMismatch && !recoverable) throw e;
        const backoff = RETRY_BACKOFF_MS[Math.min(attemptNo - 1, RETRY_BACKOFF_MS.length - 1)];
        await sleepWithCancel(backoff);
      }
    }
    fs.renameSync(tmp, target);
    downloading = false;
    cancelRequested = false;
    return emit({ state: 'downloaded', filePath: target, percent: 100, message: undefined, redirectChain: [...lastRedirectChain] });
  } catch (e: any) {
    downloading = false;
    cancelRequested = false;
    activeDownloadAbort = null;
    try {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    } catch {
      /* 清理失败忽略 */
    }
    return emit({
      state: 'error',
      message: `下载更新失败：${describeUpdaterError(e)}`,
      errorCode: updaterErrorCode(e),
      redirectChain: [...lastRedirectChain],
      checkedAt: Date.now(),
    });
  }
}

// 打开已下载安装包所在文件夹（选中文件）
export function openDownloadedFolder(): boolean {
  if (!status.filePath || !fs.existsSync(status.filePath)) return false;
  shell.showItemInFolder(status.filePath);
  return true;
}

// 运行安装包：交给系统安装器（NSIS），随后退出应用避免文件占用
export function runInstaller(): boolean {
  if (!status.filePath || !fs.existsSync(status.filePath)) return false;
  // 轻量复检：文件在下载后被外部（如杀软实时防护）改写则拦截，避免把坏包交给系统安装器
  try {
    const st = fs.statSync(status.filePath);
    if (status.assetSize && st.size !== status.assetSize) {
      emit({ state: 'error', message: '安装包在下载后被修改（大小变化），可能被杀软拦截。请重新下载，或关闭杀毒软件实时防护后重试' });
      return false;
    }
  } catch { /* ignore */ }
  void shell.openPath(status.filePath);
  setTimeout(() => app.quit(), 1200);
  return true;
}

// 打开 Release 页面（浏览器）
export function openReleasePage(): boolean {
  const url = status.releaseUrl || RELEASE_PAGE;
  void shell.openExternal(url);
  return true;
}

// 启动时自动检查 + 周期检查；设置变化时调用 syncAutoCheck 重新同步
export function startAutoCheck(): void {
  stopAutoCheck();
  const settings = getDataManager().getSettings();
  if (settings.autoCheckUpdate === false) return;
  firstTimer = setTimeout(() => {
    void checkForUpdate(false);
  }, FIRST_CHECK_DELAY_MS);
  timer = setInterval(() => {
    void checkForUpdate(false);
  }, CHECK_INTERVAL_MS);
}

export function stopAutoCheck(): void {
  if (firstTimer) {
    clearTimeout(firstTimer);
    firstTimer = null;
  }
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

export function syncAutoCheck(): void {
  startAutoCheck();
}

export { RELEASE_PAGE };
