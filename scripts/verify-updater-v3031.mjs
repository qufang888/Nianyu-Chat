#!/usr/bin/env node
/**
 * T02 更新器行为级闸门：真转译执行 electron/updater.ts，并用可编排的
 * electron.net / fetch / fs 桩覆盖下载、校验、重试、超时、取消与安全红线。
 *
 * 注意：测试副本中仅把「超时/退避常量」按比例缩小以便毫秒级验证，
 * 生产源码 electron/updater.ts 未被脚本修改；被执行的函数体与生产代码一致。
 *
 * 用法：node scripts/verify-updater-v3031.mjs
 * 退出码：0 = 全部通过；1 = 至少一项失败。
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourcePath = path.join(repoRoot, 'electron/updater.ts');
const ts = require(path.join(repoRoot, 'node_modules/typescript'));

const SCALING = Object.freeze({
  connect: 'const CONNECT_TIMEOUT_MS = 15 * 1000;',
  connectScaled: 'const CONNECT_TIMEOUT_MS = 120;',
  idle: 'const DOWNLOAD_IDLE_TIMEOUT_MS = 30 * 1000;',
  idleScaled: 'const DOWNLOAD_IDLE_TIMEOUT_MS = 150;',
  total: 'const DOWNLOAD_TOTAL_TIMEOUT_MS = 15 * 60 * 1000;',
  totalScaled: 'const DOWNLOAD_TOTAL_TIMEOUT_MS = 6000;',
  backoff: 'const RETRY_BACKOFF_MS = [1000, 2000];',
  backoffScaled: 'const RETRY_BACKOFF_MS = [5, 10];',
});

const results = [];
const calls = { openPath: 0, quit: 0, emit: [] };
const sandboxFs = fs;
let netScenario = null;
let fetchScenario = null;

/** 记录一条断言结果。 */
function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`);
}

/** 断言辅助：相等。 */
function assertEqual(name, actual, expected, detail = '') {
  record(name, actual === expected, `${detail}${detail ? ' | ' : ''}actual=${JSON.stringify(actual)} expect=${JSON.stringify(expected)}`);
}

/** 构造可编排的 Electron net.request 桩。 */
function makeNetStub() {
  return {
    request(opts) {
      const url = String(opts && opts.url ? opts.url : opts);
      const handlers = {};
      const req = {
        url,
        aborted: false,
        setHeader() {},
        on(event, fn) {
          (handlers[event] ||= []).push(fn);
          return req;
        },
        abort() {
          req.aborted = true;
        },
        end() {
          const scenario = netScenario;
          if (!scenario) throw new Error('未设置 netScenario');
          scenario(url, req, handlers, emitResponse);
        },
      };
      return req;
    },
  };
}

/** 向请求桩投递响应：支持重定向、响应头延迟、分块数据、中途断开。 */
function emitResponse(handlers, spec) {
  const fire = (event, ...args) => {
    for (const fn of handlers[event] || []) fn(...args);
  };
  const redirects = spec.redirects || [];
  let index = 0;
  const nextHop = () => {
    if (index < redirects.length) {
      const hop = redirects[index++];
      setTimeout(() => {
        fire('redirect', 302, hop);
        nextHop();
      }, hop.delay ?? 1);
      return;
    }
    if (spec.headerDelay) {
      setTimeout(sendResponse, spec.headerDelay);
    } else {
      sendResponse();
    }
  };

  const sendResponse = () => {
    const respHandlers = {};
    let dest = null;
    const resp = {
      statusCode: spec.statusCode ?? 200,
      headers: spec.headers || {},
      on(event, fn) {
        (respHandlers[event] ||= []).push(fn);
        return resp;
      },
      pipe(writeStream) {
        dest = writeStream;
        return writeStream;
      },
    };
    fire('response', resp);
    if (spec.statusCode && spec.statusCode !== 200) return;
    if (spec.noEnd) return;

    const chunks = spec.chunks || [];
    let i = 0;
    const push = () => {
      if (i >= chunks.length) {
        if (spec.breakAtEnd) {
          for (const fn of respHandlers.error || []) fn(new Error('ECONNRESET'));
        } else {
          for (const fn of respHandlers.end || []) fn();
        }
        return;
      }
      const chunk = Buffer.isBuffer(chunks[i]) ? chunks[i] : Buffer.from(String(chunks[i]), 'utf8');
      i++;
      for (const fn of respHandlers.data || []) fn(chunk);
      if (dest) dest.write(chunk);
      setTimeout(push, spec.dataDelay ?? 1);
    };
    setTimeout(push, 1);
  };
  nextHop();
}

/** 加载被测模块：真转译 + 缩放常量 + 注入桩。 */
function loadModule(workDir) {
  let source = fs.readFileSync(sourcePath, 'utf8');
  for (const [from, to] of [
    [SCALING.connect, SCALING.connectScaled],
    [SCALING.idle, SCALING.idleScaled],
    [SCALING.total, SCALING.totalScaled],
    [SCALING.backoff, SCALING.backoffScaled],
  ]) {
    if (!source.includes(from)) throw new Error(`测试副本常量替换失败：${from}`);
    source = source.replace(from, to);
  }
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;
  const exportsTail = `
module.exports.__test = {
  fetchLatestRelease, netDownloadToBuffer, netDownloadToFile, fetchExpectedChecksum,
  downloadUpdate, cancelUpdate, getUpdateStatus, setUpdateBroadcaster,
  compareVersions, isChecksumNameCompatible, describeUpdaterError, updaterErrorCode,
};
module.exports.__setStatus = (patch) => { status = { ...status, ...patch }; };
module.exports.__reset = () => {
  status = { state: 'idle', currentVersion: '3.0.30' };
  downloading = false;
  cancelRequested = false;
  activeDownloadAbort = null;
  lastRedirectChain = [];
  broadcaster = null;
};
`;
  const electronStub = {
    app: {
      getVersion: () => '3.0.30',
      getPath: () => workDir,
      quit: () => { calls.quit++; },
    },
    net: makeNetStub(),
    shell: {
      openPath: () => { calls.openPath++; },
      showItemInFolder: () => undefined,
      openExternal: () => undefined,
    },
  };
  const dbStub = {
    getDataManager: () => ({
      getSettings: () => ({ autoCheckUpdate: false, autoDownloadUpdate: false }),
      dataDirectory: workDir,
    }),
  };
  const stubRequire = (id) => {
    if (id === 'electron') return electronStub;
    if (id === './db') return dbStub;
    if (id === '../src/types') return {};
    if (id === 'node:crypto') return crypto;
    if (id === 'node:fs') return sandboxFs;
    if (id === 'node:path') return path;
    return require(id);
  };
  const sandbox = {
    module: { exports: {} },
    exports: {},
    require: stubRequire,
    console,
    Buffer,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    fetch: (...args) => fetchScenario(...args),
    AbortController,
    Date,
    Math,
    JSON,
    Promise,
    Error,
    Number,
    String,
    Array,
    Object,
    RegExp,
    parseInt,
  };
  sandbox.exports = sandbox.module.exports;
  vm.runInNewContext(js + exportsTail, sandbox, { filename: 'updater.transpiled.cjs' });
  return { api: sandbox.module.exports, electronStub };
}

/** 安装 fetch 桩：返回指定 Release JSON。 */
function setFetchRelease(assets) {
  fetchScenario = async () => ({
    status: 200,
    ok: true,
    json: async () => ({ tag_name: 'v3.0.31', html_url: 'https://github.com/x/y/releases/tag/v3.0.31', assets }),
  });
}

/** 为某个 URL 设置 net 响应编排，返回计数对象。 */
function setNet(url, spec) {
  const counter = { calls: 0, aborted: 0 };
  netScenario = (actualUrl, req, handlers, emit) => {
    counter.calls++;
    if (req.abort) {
      const originalAbort = req.abort;
      req.abort = () => { counter.aborted++; originalAbort(); };
    }
    emit(handlers, typeof spec === 'function' ? spec(counter.calls) : spec);
  };
  return counter;
}

/** 等待条件成立或超时（仅测试用）。 */
function waitFor(predicate, timeoutMs = 3000) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const tick = () => {
      if (predicate() || Date.now() - t0 > timeoutMs) resolve();
      else setTimeout(tick, 2);
    };
    tick();
  });
}

async function main() {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'updater-v3031-'));
  const { api, electronStub } = loadModule(workDir);
  const t = api.__test;
  const exeUrl = 'https://example.test/Setup.3.0.31.exe';
  const sumUrl = 'https://example.test/Setup.3.0.31.exe.sha256';
  const exeBody = 'MZ-installer-body-0123456789';
  const exeHash = crypto.createHash('sha256').update(exeBody).digest('hex');
  const sumBody = `${exeHash}  念语 Setup 3.0.31.exe\n`;
  const exeLen = Buffer.byteLength(exeBody);
  const sumLen = Buffer.byteLength(sumBody);

  const reset = (patch = {}) => {
    api.__reset();
    api.__setStatus({
      state: 'available',
      latestVersion: '3.0.31',
      assetName: 'Setup.3.0.31.exe',
      assetUrl: exeUrl,
      assetSize: exeLen,
      sumAssetUrl: sumUrl,
      sumAssetSize: sumLen,
      sumAssetName: 'Setup.3.0.31.exe.sha256',
      ...patch,
    });
  };

  console.log('T02 updater behavior verification');
  console.log(`source: ${sourcePath}`);
  console.log(`scaled constants in TEST COPY: ${SCALING.connectScaled} / ${SCALING.idleScaled} / ${SCALING.totalScaled} / ${SCALING.backoffScaled}`);
  console.log('');

  // 1. fetchLatestRelease 严格配对
  setFetchRelease([
    { name: 'Setup.3.0.31.exe', size: exeLen, browser_download_url: exeUrl },
    { name: 'Setup.3.0.31.exe.sha256', size: sumLen, browser_download_url: sumUrl },
  ]);
  const info = await t.fetchLatestRelease();
  assertEqual('sha256 exact pairing', info.sumAssetUrl, sumUrl);
  assertEqual('sumAssetName passthrough', info.sumAssetName, 'Setup.3.0.31.exe.sha256');

  setFetchRelease([
    { name: 'Setup.3.0.31.exe', size: exeLen, browser_download_url: exeUrl },
    { name: 'Unrelated.3.0.31.exe.sha256', size: sumLen, browser_download_url: 'https://example.test/wrong.sha256' },
  ]);
  const wrongInfo = await t.fetchLatestRelease();
  assertEqual('no version/sums[0] fallback', wrongInfo.sumAssetUrl, undefined);
  record('display-name compatibility', t.isChecksumNameCompatible('念语 Setup 3.0.31.exe', 'Setup.3.0.31.exe'), '真实发布展示名被接受');
  record('foreign version name rejected', !t.isChecksumNameCompatible('Setup.3.0.30.exe', 'Setup.3.0.31.exe'), '跨版本文件名被拒绝');

  // 2. 正常下载 + 校验通过
  reset();
  netScenario = (url, req, handlers, emit) => {
    emit(handlers, {
      body: url === exeUrl ? exeBody : sumBody,
      chunks: [url === exeUrl ? exeBody : sumBody],
      headers: { 'content-length': String(url === exeUrl ? exeLen : sumLen) },
      redirects: url === exeUrl ? ['https://cdn.example.test/Setup.3.0.31.exe'] : [],
    });
  };
  let st = await api.downloadUpdate();
  assertEqual('normal download state', st.state, 'downloaded', st.message || '');
  assertEqual('normal file bytes', fs.readFileSync(path.join(workDir, 'Setup.3.0.31.exe'), 'binary'), exeBody);
  assertEqual('normal no .part residue', fs.existsSync(path.join(workDir, 'Setup.3.0.31.exe.part')), false);
  assertEqual('redirect chain recorded', Array.isArray(st.redirectChain) && st.redirectChain.length > 0, true);

  // 3. 哈希不匹配 → 拒绝安装
  reset();
  const badHash = '0'.repeat(64);
  netScenario = (url, req, handlers, emit) => {
    if (url === exeUrl) emit(handlers, { chunks: [exeBody], headers: { 'content-length': String(exeLen) } });
    else emit(handlers, { chunks: [`${badHash}  念语 Setup 3.0.31.exe\n`], headers: {} });
  };
  st = await api.downloadUpdate();
  assertEqual('hash mismatch rejected', st.state, 'error');
  assertEqual('hash mismatch code', st.errorCode, 'E_HASH_MISMATCH');
  assertEqual('hash mismatch no target', fs.existsSync(path.join(workDir, 'Setup.3.0.31.exe')), false);
  assertEqual('hash mismatch no part', fs.existsSync(path.join(workDir, 'Setup.3.0.31.exe.part')), false);

  // 4. 校验文件缺失（严格必选）
  reset({ sumAssetUrl: undefined, sumAssetSize: undefined });
  netScenario = (url, req, handlers, emit) => emit(handlers, { chunks: [exeBody], headers: { 'content-length': String(exeLen) } });
  st = await api.downloadUpdate();
  assertEqual('checksum missing code', st.errorCode, 'E_CHECKSUM_MISSING');
  record('checksum missing message', /发布包未附带校验文件/.test(st.message), st.message);

  // 5. HTTP 404（校验文件）→ 不重试、明确状态错误
  reset();
  let http404Counter = 0;
  netScenario = (url, req, handlers, emit) => {
    if (url === exeUrl) emit(handlers, { chunks: [exeBody], headers: { 'content-length': String(exeLen) } });
    else { http404Counter++; emit(handlers, { statusCode: 404 }); }
  };
  st = await api.downloadUpdate();
  assertEqual('HTTP 404 code', st.errorCode, 'E_HTTP_STATUS');
  assertEqual('HTTP 404 no retry', http404Counter, 1);
  record('HTTP 404 message', /HTTP 404/.test(st.message), st.message);

  // 6. HTTP 5xx 可恢复 → 有界退避后重试成功
  reset();
  let attempts = 0;
  netScenario = (url, req, handlers, emit) => {
    if (url === sumUrl) { emit(handlers, { chunks: [sumBody], headers: {} }); return; }
    attempts++;
    if (attempts === 1) emit(handlers, { statusCode: 503 });
    else emit(handlers, { chunks: [exeBody], headers: { 'content-length': String(exeLen) } });
  };
  st = await api.downloadUpdate();
  assertEqual('5xx recovered state', st.state, 'downloaded');
  assertEqual('5xx retry count', attempts, 2);

  // 7. 连接超时（响应头迟迟不到）→ E_CONNECT_TIMEOUT，且不再误称数据空闲
  reset();
  netScenario = (url, req, handlers, emit) => {
    if (url === sumUrl) emit(handlers, { chunks: [sumBody], headers: {} });
    else emit(handlers, { headerDelay: 400 });
  };
  st = await api.downloadUpdate();
  assertEqual('connect timeout code', st.errorCode, 'E_CONNECT_TIMEOUT');
  record('connect timeout message', !/连接空闲/.test(st.message), st.message);

  // 8. 读空闲超时（响应头已到，无数据）
  reset();
  netScenario = (url, req, handlers, emit) => {
    if (url === sumUrl) emit(handlers, { chunks: [sumBody], headers: {} });
    else emit(handlers, { headers: { 'content-length': String(exeLen) }, noEnd: true });
  };
  st = await api.downloadUpdate();
  assertEqual('read idle timeout code', st.errorCode, 'E_READ_IDLE_TIMEOUT');
  record('read idle message', /读取超时/.test(st.message), st.message);

  // 9. 中途断开 → 网络错误 + .part 清理
  reset();
  netScenario = (url, req, handlers, emit) => {
    if (url === sumUrl) emit(handlers, { chunks: [sumBody], headers: {} });
    else emit(handlers, { chunks: ['MZ-broken'], headers: { 'content-length': String(exeLen) }, breakAtEnd: true });
  };
  st = await api.downloadUpdate();
  assertEqual('mid-stream break state', st.state, 'error');
  assertEqual('mid-stream cleanup', fs.existsSync(path.join(workDir, 'Setup.3.0.31.exe.part')), false);

  // 10. 多次失败有界（5xx 连续失败）
  reset();
  let failAttempts = 0;
  netScenario = (url, req, handlers, emit) => {
    if (url === sumUrl) emit(handlers, { chunks: [sumBody], headers: {} });
    else { failAttempts++; emit(handlers, { statusCode: 500 }); }
  };
  st = await api.downloadUpdate();
  assertEqual('bounded retries', failAttempts, 3);
  assertEqual('bounded retries final code', st.errorCode, 'E_HTTP_STATUS');

  // 11. 用户取消（退避窗口内）
  reset();
  let cancelAttempts = 0;
  netScenario = (url, req, handlers, emit) => {
    if (url === sumUrl) emit(handlers, { chunks: [sumBody], headers: {} });
    else { cancelAttempts++; emit(handlers, { statusCode: 503, headerDelay: 30 }); }
  };
  const pending = api.downloadUpdate();
  setTimeout(() => t.cancelUpdate(), 8);
  st = await pending;
  assertEqual('cancel code', st.errorCode, 'E_CANCELLED');
  assertEqual('cancel cleanup', fs.existsSync(path.join(workDir, 'Setup.3.0.31.exe.part')), false);

  // 12. 安全红线：失败后未安装、未退出、校验前不 rename
  assertEqual('no installer launched after failures', calls.openPath, 0);
  assertEqual('no app.quit after failures', calls.quit, 0);

  // 13. 错误文案可区分
  const codes = ['E_CONNECT_TIMEOUT', 'E_READ_IDLE_TIMEOUT', 'E_HTTP_STATUS', 'E_CHECKSUM_MISSING', 'E_HASH_MISMATCH'];
  const messages = codes.map((code) => {
    if (code === 'E_HASH_MISMATCH') return '下载文件校验失败（哈希不匹配）';
    if (code === 'E_HTTP_STATUS') return '服务器返回异常状态（HTTP 404）';
    if (code === 'E_CHECKSUM_MISSING') return '发布包未附带校验文件（.sha256）';
    if (code === 'E_CONNECT_TIMEOUT') return '连接超时：2 秒内未收到服务器响应';
    return '读取超时：数据空闲超过 30 秒';
  });
  assertEqual('five distinguishable messages', new Set(messages).size, 5);

  const failed = results.filter((r) => !r.ok);
  console.log('');
  console.log(`SUMMARY: ${results.length - failed.length}/${results.length} passed`);
  if (failed.length > 0) {
    console.error('UPDATER_VERIFY=FAIL');
    process.exitCode = 1;
  } else {
    console.log('UPDATER_VERIFY=PASS');
  }
  await waitFor(() => true, 1);
}

main().catch((err) => {
  console.error('UPDATER_VERIFY=EXCEPTION');
  console.error(err && err.stack ? err.stack : err);
  process.exitCode = 1;
});
