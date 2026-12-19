#!/usr/bin/env node
/**
 * verify-imagegen-v3027.mjs — 生图后端可用性核查（mock HTTP 实跑 + 可选真 Key 联调）。
 *
 * A1 无参考图 → /images/generations 且 body 无 image 键
 * A2 有参考图 → /images/edits 且 body.image 为数组（P0-IMG-1）
 * A3 无 API Key → 明确抛错
 * A4 主进程 handler 四要素（配置守卫 / saveGeneratedImage / addMessage / stream:user）
 * A5 真 Key 联调：未设置 NY_IMAGEGEN_LIVE_BASE_URL + NY_IMAGEGEN_LIVE_KEY → 明确 SKIP
 *
 * 可证伪：NY_QA_IMAGEGEN_BREAK=1 → 内存副本固定 endpoint 为 generations，A2 必红。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const ROOT = process.cwd();
const BREAK = process.env.NY_QA_IMAGEGEN_BREAK === '1';
let pass = 0, fail = 0, skip = 0;
const failures = [];
const section = (t) => console.log('\n=== ' + t + ' ===');
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; const line = `  FAIL  ${name}${extra ? ' — ' + extra : ''}`; failures.push(line); console.log(line); }
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ny-imagegen-3027-'));
const aiPath = path.join(ROOT, 'electron/ai.ts');
let aiSrc = fs.readFileSync(aiPath, 'utf8');
if (BREAK) {
  console.log('⚠️  NY_QA_IMAGEGEN_BREAK=1：内存副本把 endpoint 固定为 /images/generations（仓库文件不动）');
  const before = aiSrc;
  aiSrc = aiSrc.replace(
    "const endpoint = hasReferences ? '/images/edits' : '/images/generations';",
    "const endpoint = '/images/generations';"
  );
  if (aiSrc === before) {
    fail++;
    failures.push('  FAIL  变异注入失败：找不到 endpoint 行');
  }
}
const outfile = path.join(work, 'ai.mjs');
await build({
  entryPoints: [aiPath],
  outfile,
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'es2020',
  logLevel: 'silent',
  plugins: [{
    name: 'ny-imagegen-break-plugin',
    setup(b) {
      b.onLoad({ filter: /[/\\]ai\.ts$/ }, () => ({ contents: aiSrc, loader: 'ts' }));
    },
  }],
});
const AI = await import(pathToFileURL(outfile).href + '?v=' + Date.now());

const seen = [];
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    seen.push({ url: req.url, body: body ? JSON.parse(body) : {} });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ data: [{ b64_json: 'aGVsbG8taW1hZ2U=' }] }));
  });
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const baseUrl = `http://127.0.0.1:${server.address().port}`;

try {
  section('A1 无参考图：文生图路径与 body');
  seen.length = 0;
  const r1 = await AI.generateImage({ baseUrl, apiKey: 'test-key' }, 'a cat', 'gpt-image-1', '1024x1024');
  ok('A1a 请求走 /images/generations', seen[0]?.url === '/images/generations', seen[0]?.url);
  ok('A1b body 含 model/prompt/n/size',
    !!seen[0]?.body?.model && seen[0].body.prompt === 'a cat' && seen[0].body.n === 1 && !!seen[0].body.size);
  ok('A1c body 不含 image 键', !Object.prototype.hasOwnProperty.call(seen[0]?.body || {}, 'image'));
  ok('A1d b64 可解析', r1.b64 === 'aGVsbG8taW1hZ2U=');

  section('A2 有参考图：图生图路径与 image 数组');
  seen.length = 0;
  const r2 = await AI.generateImage(
    { baseUrl, apiKey: 'test-key' }, 'make it blue', 'gpt-image-1', '1024x1024',
    ['data:image/png;base64,aGVsbG8=']
  );
  ok('A2a 请求走 /images/edits', seen[0]?.url === '/images/edits', seen[0]?.url);
  ok('A2b body.image 为数组', Array.isArray(seen[0]?.body?.image), JSON.stringify(seen[0]?.body?.image));
  ok('A2c 参考图内容原样透传', seen[0]?.body?.image?.[0]?.startsWith('data:image/png;base64,'));
  ok('A2d 返回结构不变', r2.b64 === 'aGVsbG8taW1hZ2U=');

  section('A3 无 API Key 明确抛错');
  let threw = '';
  try { await AI.generateImage({ baseUrl, apiKey: '' }, 'p', 'm', '1024x1024'); }
  catch (e) { threw = String(e?.message || e); }
  ok('A3 抛「生图模型未配置 API Key」', threw.includes('生图模型未配置 API Key'), threw);

  section('A4 主进程 handler 四要素');
  const mainSrc = fs.readFileSync(path.join(ROOT, 'electron/main.ts'), 'utf8');
  const start = mainSrc.indexOf("ipcMain.handle('image:generate'");
  const end = mainSrc.indexOf("ipcMain.handle('video:generate'", start);
  const block = start >= 0 && end > start ? mainSrc.slice(start, end) : '';
  ok('A4a 配置守卫存在', /未配置生图 API/.test(block));
  ok('A4b saveGeneratedImage 存在', /saveGeneratedImage\(b64\)/.test(block));
  ok('A4c addMessage 写入 AI 图片消息存在', /dm\.addMessage\(/.test(block) && /genPrompt: prompt/.test(block));
  ok('A4d broadcast stream:user 存在', /broadcast\('stream:user'/.test(block));

  section('A5 可选真 Key 联调');
  const liveBase = process.env.NY_IMAGEGEN_LIVE_BASE_URL || '';
  const liveKey = process.env.NY_IMAGEGEN_LIVE_KEY || '';
  if (!liveBase || !liveKey) {
    skip++;
    console.log('  SKIP  A5 未提供 NY_IMAGEGEN_LIVE_BASE_URL / NY_IMAGEGEN_LIVE_KEY（可提供 Key 后实跑，不伪造通过）');
  } else {
    try {
      const live = await AI.generateImage({ baseUrl: liveBase, apiKey: liveKey }, 'a red apple', 'gpt-image-1', '1024x1024');
      const hasImage = !!(live.b64 || live.url);
      ok('A5 真联调产出图片', hasImage, JSON.stringify({ b64: !!live.b64, url: !!live.url }));
    } catch (e) {
      ok('A5 真联调产出图片', false, String(e?.message || e));
    }
  }
} finally {
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(work, { recursive: true, force: true });
}

console.log('\n' + '='.repeat(70));
console.log(`${fail === 0 ? '✅' : '❌'}  ${pass} 通过 / ${fail} 失败 / ${skip} SKIP`);
if (fail) { failures.forEach((f) => console.log('  ✗ ' + f)); process.exit(1); }
process.exit(0);
