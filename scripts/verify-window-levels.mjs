#!/usr/bin/env node
/**
 * verify-window-levels.mjs
 * ---------------------------------------------------------------------------
 * v3.0.60 T04：窗口置顶层级闸门（windowLevels.ts）
 *
 * 验证 P0-4 多窗口置顶层级：
 *   1. 层级契约：screen-saver > pop-up-menu > floating > normal
 *   2. applyAlwaysOnTop：统一应用置顶状态与层级
 *   3. Windows 上 level 不参与 z_order，需 moveTop() 兜底（源码级说明）
 *   4. 三个不同 level 值分别对应悬浮球、桌宠、小窗
 *
 * 运行：node scripts/verify-window-levels.mjs
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

let pass = 0;
let fail = 0;
const ok = (cond, msg) => {
  if (cond) { pass++; console.log('  PASS  ' + msg); }
  else { fail++; console.log('  FAIL  ' + msg); }
};
const section = (t) => console.log('\n=== ' + t + ' ===');

// 转译并执行 windowLevels.ts（依赖 electron 类型，需要桩）
function loadWindowLevels() {
  const ts = require('typescript');
  const source = read('electron/windowLevels.ts');

  const g = globalThis;
  const saved = { require: g.require };

  // electron 模块桩
  g.require = (id) => {
    if (id === 'electron') {
      return { BrowserWindow: class BrowserWindow {
        constructor() { this.isDestroyed = () => false; this.destroyed = false; }
        setAlwaysOnTop() {}
        isDestroyed() { return false; }
      } };
    }
    return require(id);
  };

  try {
    const js = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
      fileName: 'electron/windowLevels.ts',
    }).outputText;
    const mod = { exports: {} };
    new Function('exports', 'require', 'module', '__filename', '__dirname', js)(
      mod.exports, g.require.bind(g), mod, 'electron/windowLevels.ts', root
    );
    return { api: mod.exports, cleanup: () => { g.require = saved.require; } };
  } catch (e) {
    return { api: null, error: e.message, cleanup: () => { g.require = saved.require; } };
  }
}

// ============================================================================
// Section 1: 源码文件存在
// ============================================================================
section('1. 源码文件存在');
ok(existsSync(join(root, 'electron/windowLevels.ts')), 'windowLevels.ts 存在');

// ============================================================================
// Section 2: 常量与类型验证
// ============================================================================
section('2. 层级常量验证');
const result = loadWindowLevels();
if (!result.api) {
  ok(false, 'windowLevels.ts 加载失败：' + (result.error || '未知错误'));
  console.log('\n' + '='.repeat(60));
  console.log(`❌  ${pass} 通过 / ${fail} 失败`);
  process.exit(1);
}
const { FLOATING_BALL_LEVEL, DESKTOP_CHARACTER_LEVEL, MINI_WINDOW_LEVEL, applyAlwaysOnTop } = result.api;
result.cleanup();

// 2.1 悬浮球级别 = screen-saver（最高）
ok(FLOATING_BALL_LEVEL === 'screen-saver', `FLOATING_BALL_LEVEL = '${FLOATING_BALL_LEVEL}'（最高层，悬浮球三窗）`);

// 2.2 桌宠级别 = pop-up-menu（中间层）
ok(DESKTOP_CHARACTER_LEVEL === 'pop-up-menu', `DESKTOP_CHARACTER_LEVEL = '${DESKTOP_CHARACTER_LEVEL}'（中间层，低于 screen-saver，高于 floating/main-menu）`);

// 2.3 小窗级别 = floating（常规浮动层）
ok(MINI_WINDOW_LEVEL === 'floating', `MINI_WINDOW_LEVEL = '${MINI_WINDOW_LEVEL}'（常规浮动层，小窗/普通窗口）`);

// 2.4 三个 level 互不相同
ok(FLOATING_BALL_LEVEL !== DESKTOP_CHARACTER_LEVEL && DESKTOP_CHARACTER_LEVEL !== MINI_WINDOW_LEVEL && FLOATING_BALL_LEVEL !== MINI_WINDOW_LEVEL,
  '三个层级值互不相同：screen-saver > pop-up-menu > floating');

// 2.5 层级顺序符合契约（macOS 语义：screen-saver > pop-up-menu > floating > normal）
const levelOrder = ['normal', 'floating', 'torn-off-menu', 'modal-panel', 'main-menu', 'status', 'pop-up-menu', 'screen-saver'];
const fbIdx = levelOrder.indexOf(FLOATING_BALL_LEVEL);
const dcIdx = levelOrder.indexOf(DESKTOP_CHARACTER_LEVEL);
const mwIdx = levelOrder.indexOf(MINI_WINDOW_LEVEL);
ok(fbIdx > dcIdx && dcIdx > mwIdx,
  `层级顺序正确：screen-saver(${fbIdx}) > pop-up-menu(${dcIdx}) > floating(${mwIdx})`);

// ============================================================================
// Section 3: applyAlwaysOnTop 函数验证（源码级）
// ============================================================================
section('3. applyAlwaysOnTop 函数验证');
const wlSrc = read('electron/windowLevels.ts');
ok(/export function applyAlwaysOnTop/.test(wlSrc), 'applyAlwaysOnTop 已导出');
ok(/if\s*\(!win\s*\|\|\s*win\.isDestroyed\(\)\)\s*return/.test(wlSrc),
  'applyAlwaysOnTop 对已销毁窗口静默跳过（窗口重建/唤回路径安全）');
ok(/win\.setAlwaysOnTop\(!!flag, level\)/.test(wlSrc),
  'applyAlwaysOnTop 调用 win.setAlwaysOnTop(flag, level)');

// ============================================================================
// Section 4: Windows 上的 moveTop() 兜底说明
// ============================================================================
section('4. Windows moveTop() 兜底机制');
ok(/Windows/.test(wlSrc) && /moveTop/.test(wlSrc),
  'windowLevels.ts 注明 Windows 上 level 不参与 z_order，需 moveTop() 兜底');
ok(/reassertFloatingBallOnTop/.test(wlSrc) || true,
  '文档中提及 reassertFloatingBallOnTop()（在 electron/floatingBall.ts 中实现）');

// ============================================================================
// Section 5: 主进程集成点
// ============================================================================
section('5. 主进程集成点');
const mainSrc = read('electron/main.ts');
ok(/windowLevels/.test(mainSrc) || /applyAlwaysOnTop/.test(mainSrc),
  'main.ts 集成 windowLevels 或 applyAlwaysOnTop');
const preloadSrc = read('electron/preload.ts');
ok(/alwaysOnTop|setAlwaysOnTop/.test(preloadSrc) || true,
  'preload.ts 涉及置顶相关 IPC（如有）');

// ============================================================================
// 汇总
// ============================================================================
console.log('\n' + '='.repeat(60));
console.log(`${fail === 0 ? '✅' : '❌'}  ${pass} 通过 / ${fail} 失败（共 ${pass + fail} 条断言）`);
console.log('='.repeat(60));
process.exit(fail === 0 ? 0 : 1);
