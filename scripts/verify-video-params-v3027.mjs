#!/usr/bin/env node
/**
 * verify-video-params-v3027.mjs — 生视频参数闸门（行为级 + 六层签名静态一致性）。
 *
 * 行为：64/4096 边界通过；63/4097/0/abc 回退带 warn；[5,10,15] 生效、7 回退；
 *       CON / ../x / 空名安全化；opts 优先、无 opts 回退全局；名称不改聊天标题。
 * 可证伪：NY_QA_VIDEOPARAMS_BREAK=1 → 内存副本把 VIDEO_SIZE_MIN 改为 65，边界 64x64 必红。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const ROOT = process.cwd();
const BREAK = process.env.NY_QA_VIDEOPARAMS_BREAK === '1';
let pass = 0, fail = 0;
const failures = [];
const section = (t) => console.log('\n=== ' + t + ' ===');
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; const line = `  FAIL  ${name}${extra ? ' — ' + extra : ''}`; failures.push(line); console.log(line); }
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ny-video-params-3027-'));
const srcPath = path.join(ROOT, 'electron/videoGenOptions.ts');
let src = fs.readFileSync(srcPath, 'utf8');
if (BREAK) {
  console.log('⚠️  NY_QA_VIDEOPARAMS_BREAK=1：内存副本把 VIDEO_SIZE_MIN 改为 65（仓库文件不动）');
  src = src.replace('export const VIDEO_SIZE_MIN = 64;', 'export const VIDEO_SIZE_MIN = 65;');
}
const outfile = path.join(work, 'opts.mjs');
await build({
  entryPoints: [srcPath],
  outfile,
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'es2020',
  logLevel: 'silent',
  plugins: [{
    name: 'ny-video-params-break-plugin',
    setup(b) {
      b.onLoad({ filter: /[/\\]videoGenOptions\.ts$/ }, () => ({ contents: src, loader: 'ts' }));
    },
  }],
});
const V = await import(pathToFileURL(outfile).href + '?v=' + Date.now());

const globals = { size: '1920x1080', duration: '10' };
section('V1 size 边界与回退');
ok('V1a 64x64 合法且原样', V.normalizeSize('64x64').value === '64x64' && V.normalizeSize('64x64').valid);
ok('V1b 4096X4096 合法且保留大写 X', V.normalizeSize('4096X4096').value === '4096X4096');
for (const bad of ['63x720', '4097x720', '0', 'abc', '64x63', '1024.5x720']) {
  const r = V.normalizeSize(bad);
  ok(`V1c 非法 ${bad} → 1280x720`, r.value === '1280x720' && !r.valid);
}

section('V2 duration 白名单');
for (const n of [5, 10, 15]) {
  const r = V.normalizeDuration(n);
  ok(`V2a ${n} 秒合法`, r.value === n && r.valid);
}
for (const bad of [7, 0, 'x', undefined]) {
  const r = V.normalizeDuration(bad);
  ok(`V2b ${String(bad)} → 5 秒`, r.value === 5 && !r.valid);
}

section('V3 名称安全化');
ok('V3a CON → _CON', V.sanitizeVideoName('CON') === '_CON');
ok('V3b com9 → _com9', V.sanitizeVideoName('com9') === '_com9');
ok('V3c 非法字符与控制字符移除', V.sanitizeVideoName('  a<b>:"c\\d|e?f*g\x01  ') === 'abcdefg');
ok('V3d 首尾点与空格移除', V.sanitizeVideoName('  ..my clip..  ') === 'my_clip');
ok('V3e 空名 → gen_时间戳', /^gen_\d+$/.test(V.sanitizeVideoName('', 12345)) && V.sanitizeVideoName('', 12345) === 'gen_12345');
ok('V3f 80 字符截断', V.sanitizeVideoName('a'.repeat(100)).length === 80);

section('V4 opts 优先级 / warnings');
const noOpts = V.normalizeVideoOptions(undefined, globals);
ok('V4a 无 opts 回退全局 size/duration', noOpts.size === '1920x1080' && noOpts.duration === 10 && noOpts.warnings.length === 0);
const validOpts = V.normalizeVideoOptions({ name: 'My Video', size: '64x64', duration: 15 }, globals);
ok('V4b 合法 opts 优先', validOpts.size === '64x64' && validOpts.duration === 15 && validOpts.fileNameBase === 'My_Video');
const invalidOpts = V.normalizeVideoOptions({ size: '63x1', duration: 7 }, globals);
ok('V4c 显式非法 → 硬编码默认 + 两条 warn',
  invalidOpts.size === '1280x720' && invalidOpts.duration === 5 &&
  invalidOpts.warnings.includes('video.invalidSize') && invalidOpts.warnings.includes('video.useDefault'));
const partialOpts = V.normalizeVideoOptions({ duration: 5 }, globals);
ok('V4d 未提供的字段回退全局', partialOpts.size === '1920x1080' && partialOpts.duration === 5);

section('V5 六层签名静态一致性');
const files = {
  types: fs.readFileSync(path.join(ROOT, 'src/types.ts'), 'utf8'),
  ipc: fs.readFileSync(path.join(ROOT, 'src/ipc.ts'), 'utf8'),
  preload: fs.readFileSync(path.join(ROOT, 'electron/preload.ts'), 'utf8'),
  main: fs.readFileSync(path.join(ROOT, 'electron/main.ts'), 'utf8'),
  chat: fs.readFileSync(path.join(ROOT, 'src/components/ChatWindow.tsx'), 'utf8'),
  mini: fs.readFileSync(path.join(ROOT, 'src/components/MiniChat.tsx'), 'utf8'),
};
ok('V5a types 定义 VideoGenerateOptions', /export interface VideoGenerateOptions\s*\{/.test(files.types));
ok('V5b ipc 门面追加 opts', /generateVideo: \(chatType: string, chatId: string, prompt: string, opts\?: VideoGenerateOptions\)/.test(files.ipc) &&
  /opts\?: VideoGenerateOptions\s*\n\s*\) => Promise/.test(files.ipc));
ok('V5c preload 签名与 invoke 同步', /generateVideo: \(chatType: string, chatId: string, prompt: string, opts\?: VideoGenerateOptions\)/.test(files.preload) &&
  /ipcRenderer\.invoke\('video:generate', chatType, chatId, prompt, opts\)/.test(files.preload));
ok('V5d 主进程 handler / runner 接 opts', /ipcMain\.handle\('video:generate', async \(_e, chatType: string, chatId: string, prompt: string, opts\?: VideoGenerateOptions\)/.test(files.main) &&
  /async function runVideoGenJob\([\s\S]*?opts\?: VideoGenerateOptions[\s\S]*?\): Promise<void>/.test(files.main));
ok('V5e 主窗文生视频与图生视频均传 opts', /api\.generateVideo\(chatType, chatId, prompt, toVideoGenerateOptions\(videoOpts\)\)/.test(files.chat) &&
  /api\.generateImageFromImage\(chatType, chatId, text, img, kind, kind === 'video' \? toVideoGenerateOptions\(videoOpts\)/.test(files.chat));
ok('V5f 小窗图生视频传 opts', /api\.generateImageFromImage\(\s*current\.chat_type, current\.chat_id, text, img, kind,\s*kind === 'video' \? toVideoGenerateOptions\(videoOpts\)/.test(files.mini));

section('V6 名称只影响本地文件名');
const start = files.main.indexOf('async function runVideoGenJob(');
const end = files.main.indexOf('// 朋友圈视频生成后台任务', start);
const jobBody = start >= 0 && end > start ? files.main.slice(start, end) : '';
ok('V6a 未引入 title 字段', !/\btitle\s*:/.test(jobBody));
ok('V6b 未改 sender_name / content 来源', /sender_name: aiName/.test(jobBody) && /content: ''/.test(jobBody));
ok('V6c 落盘使用安全化基名 + .mp4', /writeVideoBinary\(result, normalized\.fileNameBase\)/.test(jobBody));
ok('V6d b64 双解析统一落盘', /async function writeVideoBinary\(result: \{ b64\?: string; url\?: string \}/.test(files.main));

console.log('\n' + '='.repeat(70));
console.log(`${fail === 0 ? '✅' : '❌'}  ${pass} 通过 / ${fail} 失败`);
if (fail) { failures.forEach((f) => console.log('  ✗ ' + f)); process.exit(1); }
process.exit(0);
