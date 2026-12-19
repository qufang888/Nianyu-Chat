#!/usr/bin/env node
/**
 * verify-video-bubble-dismiss-v3027.mjs — 进度框「点 ✕ 关不掉」闸门。
 *
 * 行为：progress 建卡 → dismiss 移除 → 后续 progress/done 返回原引用（不复活）；
 *       done 对未关闭任务仍重建（v3.0.26 行为保持）。
 * 静态：三层 stopPropagation / 键盘关闭 / timer 清理与拖动重排 / video:dismiss 抑制球。
 * 可证伪：NY_QA_BUBBLE_BREAK=1 → 内存副本移除 dismissed 早退，复活断言必红。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const ROOT = process.cwd();
const BREAK = process.env.NY_QA_BUBBLE_BREAK === '1';
let pass = 0, fail = 0;
const failures = [];
const section = (t) => console.log('\n=== ' + t + ' ===');
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; const line = `  FAIL  ${name}${extra ? ' — ' + extra : ''}`; failures.push(line); console.log(line); }
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ny-bubble-3027-'));
const srcPath = path.join(ROOT, 'src/utils/videoTaskState.ts');
let src = fs.readFileSync(srcPath, 'utf8');
if (BREAK) {
  console.log('⚠️  NY_QA_BUBBLE_BREAK=1：内存副本移除 dismissed 早退（仓库文件不动）');
  src = src.replaceAll('if (dismissed.has(id)) return tasks;', 'if (false) return tasks;');
}
const outfile = path.join(work, 'state.mjs');
await build({
  entryPoints: [srcPath],
  outfile,
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'es2020',
  logLevel: 'silent',
  plugins: [{
    name: 'ny-bubble-break-plugin',
    setup(b) {
      b.onLoad({ filter: /[/\\]videoTaskState\.ts$/ }, () => ({ contents: src, loader: 'ts' }));
    },
  }],
});
const S = await import(pathToFileURL(outfile).href + '?v=' + Date.now());

const base = { chatType: 'single', chatId: 'c1', prompt: '下雨的街道' };
const key = S.videoTaskKey(base);
section('B1 key 与进度建卡');
ok('B1a key 使用 | 分隔', key === 'single|c1|下雨的街道', key);
const dismissed = new Set();
let tasks = S.applyProgress([], { ...base, percent: 20, status: 'generating' }, dismissed);
ok('B1b progress 新建任务', tasks.length === 1 && tasks[0].percent === 20);
const same = S.applyProgress(tasks, { ...base, percent: 60 }, dismissed);
ok('B1c progress 更新同一任务', same.length === 1 && same[0].percent === 60);

section('B2 dismiss 终止态：不复活');
tasks = S.dismissTask(same, key, dismissed);
ok('B2a dismiss 后本地移除', tasks.length === 0 && dismissed.has(key));
const afterProgress = S.applyProgress(tasks, { ...base, percent: 90 }, dismissed);
ok('B2b 后续 progress 返回原引用', afterProgress === tasks);
const afterDone = S.applyDone(tasks, { ...base, ok: true, imagePath: '/tmp/x.mp4' }, dismissed);
ok('B2c 后续 done 返回原引用', afterDone === tasks);
const afterDone2 = S.applyDone(tasks, { ...base, ok: false, error: 'x' }, dismissed);
ok('B2d 后续失败 done 亦不复活', afterDone2 === tasks);

section('B3 未 dismiss 时保持 v3.0.26 行为');
const freshDismissed = new Set();
const rebuilt = S.applyDone([], { ...base, ok: true, imagePath: '/tmp/x.mp4' }, freshDismissed);
ok('B3a done 单独到达仍重建完成卡', rebuilt.length === 1 && rebuilt[0].done && rebuilt[0].imagePath === '/tmp/x.mp4');

section('B4 静态：关闭按钮 / timer / 球抑制');
const bubble = fs.readFileSync(path.join(ROOT, 'src/components/VideoBubble.tsx'), 'utf8');
const main = fs.readFileSync(path.join(ROOT, 'electron/main.ts'), 'utf8');
const preload = fs.readFileSync(path.join(ROOT, 'electron/preload.ts'), 'utf8');
const ipc = fs.readFileSync(path.join(ROOT, 'src/ipc.ts'), 'utf8');
ok('B4a 关闭按钮三层停冒泡',
  /onPointerDown=\{\(e\) => e\.stopPropagation\(\)\}/.test(bubble) &&
  /onPointerUp=\{\(e\) => e\.stopPropagation\(\)\}/.test(bubble) &&
  /e\.stopPropagation\(\);\s*\n\s*removeNow\(task\.id, task\)/.test(bubble));
ok('B4b 键盘 Enter/Space 可关闭', bubble.includes("e.key === 'Enter' || e.key === ' '"));
ok('B4c dismiss 使用纯 reducer + 清 timer + IPC',
  /dismissTask\(prev, id, dismissedRef\.current\)/.test(bubble) &&
  /clearTaskTimer\(id\)/.test(bubble) &&
  /api\.dismissVideoProgress\?\./.test(bubble));
ok('B4d timer 用 deadline 重排', /deadline: Math\.max\(0, entry\.deadline - Date\.now\(\)\)/.test(bubble) &&
  /resumeTaskTimer\(taskId\)/.test(bubble));
ok('B4e 卸载清理全部 timer', /timersRef\.current\.forEach\(\(entry\) => \{ if \(entry\.timer\) window\.clearTimeout\(entry\.timer\); \}\)/.test(bubble));
ok('B4f 主进程 video:dismiss handler 存在', /ipcMain\.handle\('video:dismiss'/.test(main) &&
  /dismissedVideoKeys\.add\(taskKey\)/.test(main));
ok('B4g 悬浮球进度受 dismissed 抑制', /function reportBallVideoProgress\(/.test(main) &&
  /if \(dismissedVideoKeys\.has\(key\)\)/.test(main) &&
  /reportBallVideoProgress\(taskKey, percent, status\)/.test(main));
ok('B4h 球在无活跃任务时恢复常态', /if \(activeVideoKeys\.size === 0\) sendBallVideoProgress\(-1\)/.test(main));
ok('B4i 渲染层与 preload 暴露 dismissVideoProgress',
  /dismissVideoProgress: \(key:/.test(ipc) && /dismissVideoProgress: \(key\) => ipcRenderer\.invoke\('video:dismiss', key\)/.test(preload));
ok('B4j 生成不取消（仍 addMessage + stream:user）',
  /const aiMsg = dm\.addMessage\(/.test(main) && /broadcast\('stream:user', aiMsg\)/.test(main));

console.log('\n' + '='.repeat(70));
console.log(`${fail === 0 ? '✅' : '❌'}  ${pass} 通过 / ${fail} 失败`);
if (fail) { failures.forEach((f) => console.log('  ✗ ' + f)); process.exit(1); }
process.exit(0);
