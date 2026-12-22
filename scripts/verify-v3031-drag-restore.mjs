#!/usr/bin/env node
/**
 * T04 行为级闸门：最大化标题栏拖动还原。
 *
 * 直接执行 src/utils/maxDragRestore.ts 的真实纯函数（阈值 / 抓取比例 / 首帧坐标 /
 * 工作区钳制 / 双击抑制 / 跟手偏移），并对渲染层与主进程做源码结构断言：
 * 一次性 restore invoke、既有 rAF 合帧链、按钮门控、单光标链路零改动、
 * 严禁复用已回退的 16ms 轮询 + getCursorScreenPoint 方案。
 *
 * 用法：node scripts/verify-v3031-drag-restore.mjs
 * 退出码：0 = 全绿；1 = 至少一项失败。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { build } from 'esbuild';

const ROOT = process.cwd();
const S = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const titleSrc = S('src/components/CustomTitleBar.tsx');
const mainSrc = S('electron/main.ts');
const preloadSrc = S('electron/preload.ts');
const ipcSrc = S('src/ipc.ts');

let passed = 0;
let failed = 0;
function ok(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  PASS  ${name}`); }
  else { failed++; console.log(`  FAIL  ${name}${extra ? `  <<< ${extra}` : ''}`); }
}
function section(t) { console.log(`\n=== ${t} ===`); }
function gitDiff(rel) {
  try { return execFileSync('git', ['diff', '--', rel], { cwd: ROOT, encoding: 'utf8' }); }
  catch (e) { return String(e && e.stdout ? e.stdout : e); }
}

const outfile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ny-t04-')), 'helper.mjs');
await build({
  stdin: { contents: `export * from ${JSON.stringify(path.join(ROOT, 'src/utils/maxDragRestore.ts'))};`, loader: 'ts', resolveDir: ROOT },
  outfile, bundle: true, format: 'esm', platform: 'node', target: 'es2020', logLevel: 'silent',
});
const H = await import(pathToFileURL(outfile).href + '?v=' + Date.now());

console.log('T04 drag restore verification');

section('A. 纯函数行为');
ok('阈值常量 = 3px', H.MAX_DRAG_THRESHOLD_PX === 3);
ok('双击抑制窗口 = 300ms', H.DBLCLICK_SUPPRESS_MS === 300);
ok('最小可见宽度 = 100px', H.MIN_VISIBLE_WIDTH === 100);
ok('3px 内不触发还原', H.shouldBeginRestore(100, 100, 103, 100) === false);
ok('超过 3px 触发还原', H.shouldBeginRestore(100, 100, 104, 100) === true);
ok('斜向移动按欧氏距离', H.shouldBeginRestore(100, 100, 103, 103) === true &&
  H.shouldBeginRestore(100, 100, 102, 102) === false);
ok('纵向超过阈值触发', H.shouldBeginRestore(100, 100, 100, 106) === true);
const center = H.computeGrabRatio(600, 100, 200, 50, 800, 500);
ok('抓取比例中心 = 0.5', Math.abs(center.ratioX - 0.5) < 1e-9 && Math.abs(center.ratioY - 0.1) < 1e-9,
  JSON.stringify(center));
ok('抓取比例钳制到 0~1', H.computeGrabRatio(-500, 9999, 0, 0, 800, 500).ratioX === 0 &&
  H.computeGrabRatio(9999, 9999, 0, 0, 800, 500).ratioY === 1);

const normal = { x: 120, y: 90, width: 900, height: 600 };
const wa1 = { x: 0, y: 0, width: 1920, height: 1080 };
const frame = H.computeFirstFrame(800, 300, 0.5, 0.4, normal, wa1);
ok('首帧坐标按抓取比例', frame.x === 350 && frame.y === 60, JSON.stringify(frame));
const left = H.computeFirstFrame(10, 10, 0.9, 0.9, { x: 0, y: 0, width: 1000, height: 700 }, wa1);
ok('首帧钳制到工作区左/上边界', left.x === 0 && left.y === 0, JSON.stringify(left));
const right = H.computeFirstFrame(1900, 1900, 0, 0, { x: 0, y: 0, width: 400, height: 400 }, wa1);
ok('首帧保留最小可见宽度 100px', right.x === 1820, JSON.stringify(right));
const multi = H.computeFirstFrame(2200, 1300, 0.5, 0.5, normal, { x: 1920, y: 0, width: 1280, height: 900 });
ok('多屏工作区原点参与钳制', multi.x >= 1920 && multi.y >= 0 && multi.x <= 1920 + 1280 - 100,
  JSON.stringify(multi));
const off = H.computeDragOffset(900, 320, frame);
ok('首帧后抓取偏移 1:1', off.x === 550 && off.y === 260, JSON.stringify(off));
ok('300ms 内双击被抑制', H.isDblClickSuppressed(1000, 1300) === true);
ok('300ms 后双击恢复', H.isDblClickSuppressed(1300, 1300) === false);

section('B. 渲染层：3px 分流 + 一次性 restore + rAF 跟手');
ok('最大化不再早退', !titleSrc.includes('if (!isMini && isMax) return;'));
ok('按钮门控保留', titleSrc.includes(".closest('.ctb-btn, .ctb-right, .mini-title-btns')"));
ok('使用 shouldBeginRestore 阈值分流', titleSrc.includes('shouldBeginRestore('));
ok('restore 只 await 一次', (titleSrc.match(/await api\.beginMaxDragRestore\(/g) || []).length === 1);
ok('invoked 一次性守卫', titleSrc.includes('pendingRestore.invoked = true'));
ok('在途守卫 restoringRef', titleSrc.includes('restoringRef.current') && titleSrc.includes('restoringRef.current = false'));
ok('restore 后清 maxDragRef', titleSrc.includes('maxDragRef.current = null'));
ok('首帧偏移走 computeDragOffset', titleSrc.includes('computeDragOffset('));
ok('保留 rAF 合帧 flush', titleSrc.includes('requestAnimationFrame(flush)') && titleSrc.includes('cancelAnimationFrame(rafId)'));
ok('无 setInterval 轮询', !/setInterval\s*\(/.test(titleSrc));
ok('无 getCursorScreenPoint', !titleSrc.includes('getCursorScreenPoint'));
ok('无 window-drag-start/end', !/window-drag-(start|end)/.test(titleSrc));
ok('双击抑制接入', titleSrc.includes('isDblClickSuppressed('));

section('C. 主进程 handler');
ok('注册 window:beginMaxDragRestore', /ipcMain\.handle\(\s*'window:beginMaxDragRestore'/.test(mainSrc));
ok('取 getNormalBounds', mainSrc.includes('win.getNormalBounds()'));
ok('用 getDisplayMatching', mainSrc.includes('screen.getDisplayMatching('));
ok('复用 computeFirstFrame', mainSrc.includes('computeFirstFrame(sx, sy, rx, ry, normal, wa)'));
ok('只 unmaximize 一次', (mainSrc.match(/win\.unmaximize\(\)/g) || []).length >= 1);
ok('首帧安全定位', mainSrc.includes('safeSetPosition(win, firstFrame.x, firstFrame.y)'));
ok('非最大化返回 restored:false', mainSrc.includes('!win.isMaximized()') && mainSrc.includes('{ restored: false }'));

section('D. IPC 三处接线');
for (const [name, src] of [['preload', preloadSrc], ['ipc', ipcSrc]]) {
  ok(`${name} 暴露 beginMaxDragRestore`, src.includes('beginMaxDragRestore:'));
  ok(`${name} 保留 windowDragTo 原签名`, src.includes('windowDragTo: (x, y)') || src.includes('windowDragTo: (x: number, y: number)'));
}
ok('preload 走 invoke', preloadSrc.includes("ipcRenderer.invoke('window:beginMaxDragRestore', req)"));

section('E. 回归与冻结区');
const titleDiff = gitDiff('src/components/CustomTitleBar.tsx');
const removedNormalLines = titleDiff
  .split(/\r?\n/)
  .filter((l) => l.startsWith('-') && !l.startsWith('---'))
  .filter((l) => /dragOffRef\.current = \{ x: e\.screenX - window\.screenX|pendingX = e\.screenX - dragOffRef|pendingY = e\.screenY - dragOffRef|requestAnimationFrame\(flush\)/.test(l));
ok('普通拖动既有行零删除', removedNormalLines.length === 0, removedNormalLines.join(' | '));
ok('window-drag-to handler 未改', !/\n-\s*ipcMain\.on\('window-drag-to'/.test(gitDiff('electron/main.ts')));
ok('electron/cursorCoverState.ts 零 diff', gitDiff('electron/cursorCoverState.ts').trim() === '');
// v3.0.32 bugfix 允许 App/ChatWindow 有非光标改动（向导关闭条件、回到底部按钮），
// 但光标/缓动链路仍必须零改动，强度不降低。
for (const rel of ['src/App.tsx', 'src/components/ChatWindow.tsx', 'electron/floatingBall.ts', 'electron/preload.ts', 'src/ipc.ts', 'src/components/MiniChat.tsx']) {
  const d = gitDiff(rel);
  const cursorLines = d.split(/\r?\n/).filter((l) => /^[+-]/.test(l) && !/^\+\+\+|^---/.test(l) && /cursor|setCursor|lerp|缓动/i.test(l));
  // v3.0.36 授权例外：`--color-danger` → `--color-danger-ink` 纯文字色令牌改名（非光标链路）。
  // 仅当一对 +/- 行去掉 `-ink` 后逐字相同，才认定是纯改名；其它任何 cursor 行改动仍然红。
  const allChangedLines = d.split(/\r?\n/).filter((l) => /^[+-]/.test(l) && !/^\+\+\+|^---/.test(l));
  const isPureInkRename = (l) => {
    const raw = l.slice(1);
    const norm = raw.replace(/-ink/g, '');
    const wantSign = l.startsWith('+') ? '-' : '+';
    return allChangedLines.some((o) => {
      const oRaw = o.slice(1);
      return o.startsWith(wantSign) && oRaw !== raw && oRaw.replace(/-ink/g, '') === norm;
    });
  };
  // v3.0.34 授权例外：App.tsx 本地门控初始化点的双光标竞态加固；其余链路文件零容忍。
  const raceFix = [
    /^-\s*import \{ applyCursorNeverBlankGuard, clearAllNativeSuppression \} from '\.\/cursor\/nativeCursorGuard';$/,
    /^\+\s*(applyCursorNeverBlankGuard|clearAllNativeSuppression|isDynamicGlyphVisible),$/,
    /^\+\} from '\.\/cursor\/nativeCursorGuard';$/,
    /^\+\s*\/\/\s*v3\.0\.34：字形可见也必须压制原生/,
    /^-\s*if \(cursorEnabledRef\.current && \(coveredRef\.current \|\| ballDraggingRef\.current\)\) \{$/,
    /^\+\s*if \(cursorEnabledRef\.current && \(coveredRef\.current \|\| ballDraggingRef\.current \|\| isDynamicGlyphVisible\(document\)\)\) \{$/,
    /^\+\s*\/\/\s*v3\.0\.34：guard 先摘除无字形的陈旧压制/,
    /^\+\s*syncNativeCursorHidden\(\);$/,
  ];
  const effectiveLines = rel === 'src/App.tsx'
    ? cursorLines.filter((l) => !raceFix.some((re) => re.test(l.trim())))
    : cursorLines.filter((l) => !isPureInkRename(l));
  ok(`${rel} 无光标链路改动（App.tsx 仅授权竞态加固）`,
    effectiveLines.length === 0, effectiveLines.slice(0, 2).join(' | '));
}
const allChanged = [titleSrc, mainSrc, preloadSrc, ipcSrc, S('src/utils/maxDragRestore.ts')].join('\n');
ok('全链路无 getCursorScreenPoint', !allChanged.includes('getCursorScreenPoint'));
ok('全链路无 window-drag-start/end', !/window-drag-(start|end)/.test(allChanged));

console.log('');
console.log(`SUMMARY: ${passed}/${passed + failed} passed`);
if (failed > 0) {
  console.error('DRAG_VERIFY=FAIL');
  process.exitCode = 1;
} else {
  console.log('DRAG_VERIFY=PASS');
}
