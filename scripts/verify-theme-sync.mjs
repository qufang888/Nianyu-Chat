#!/usr/bin/env node
/**
 * verify-theme-sync.mjs
 * ---------------------------------------------------------------------------
 * v3.0.60 T02：主题系统行为闸门（ThemeContext.tsx + themeSync.ts）
 *
 * 验证 P0-2 主题闪变修复：
 *   1. themeSync.ts：subscribe/broadcast/getCachedTheme/preloadTheme 契约
 *   2. ThemeContext.tsx：首帧缓存兜底、data-theme 应用、跨窗口 theme:changed 订阅
 *   3. 版本号一致性（package.json 主版本为 3）
 *
 * 运行：node scripts/verify-theme-sync.mjs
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

// 转译并执行 TS 模块（零 Electron / 零 React 依赖的纯模块）
function loadTs(relPath, stubs = {}) {
  const ts = require('typescript');
  const source = read(relPath);
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    fileName: relPath,
  }).outputText;
  const mod = { exports: {} };
  const req = (id) => (Object.prototype.hasOwnProperty.call(stubs, id) ? stubs[id] : require(id));
  new Function('exports', 'require', 'module', '__filename', '__dirname', js)(
    mod.exports, req, mod, relPath, root
  );
  return mod.exports;
}

// ============================================================================
// Section 1: 源码文件存在性
// ============================================================================
section('1. 源码文件存在');
const FILES = [
  'src/theme/ThemeContext.tsx',
  'src/utils/themeSync.ts',
  'src/theme/variables.css',
];
for (const f of FILES) ok(existsSync(join(root, f)), `源码文件存在：${f}`);

// ============================================================================
// Section 2: themeSync.ts 行为级测试（真的执行）
// ============================================================================
section('2. themeSync.ts 行为级：subscribe / broadcast / getCachedTheme / preloadTheme');

const ipcStub = {
  onThemeChanged: null,
  offThemeChanged: null,
  getSettings: async () => ({ theme: 'dark' }),
  saveSettings: async () => {},
};

const themeSyncApi = loadTs('src/utils/themeSync.ts', {
  '../ipc': { api: ipcStub },
});

// 辅助：取消所有订阅（用于测试隔离）
function unsubscribeAll() {
  // themeSync 没有导出 unsubscribeAll，通过反复调用 subscribe 的返回值来取消
  // 这里我们通过重新加载模块来重置状态，或者直接操作
  // 由于模块状态是内部的，我们通过多次调用 broadcast 来验证
}

// 2.1 getCachedTheme 初始为 null
ok(themeSyncApi.getCachedTheme() === null, 'getCachedTheme() 初始为 null（未预加载时）');

// 2.2 subscribe 立即推送缓存主题（首帧兜底）
let received = [];
const unsub1 = themeSyncApi.subscribe((theme) => { received.push(theme); });
themeSyncApi.broadcast('wechat');
ok(received.includes('wechat'), 'subscribe 后 broadcast 立即推送主题到订阅者');
unsub1(); // 清理

// 2.3 broadcast 更新缓存并通知所有订阅者
received = [];
const unsub2 = themeSyncApi.subscribe((theme) => { received.push(theme); });
themeSyncApi.broadcast('aura');
ok(received.includes('aura'), '第二个订阅者也收到 broadcast 主题');
ok(themeSyncApi.getCachedTheme() === 'aura', 'broadcast 后 getCachedTheme 返回最新主题');
unsub2(); // 清理

// 2.4 取消订阅后不再收到消息（确保之前的订阅都已取消）
received = [];
const cb = (theme) => { received.push(theme); };
const unsub3 = themeSyncApi.subscribe(cb);
// 立即推送缓存主题（cachedTheme 此时为 'aura'）
unsub3(); // 取消订阅
themeSyncApi.broadcast('galaxy');
ok(!received.includes('galaxy'), '取消订阅后不再收到主题推送（received=' + JSON.stringify(received) + '）');

// 2.5 多个订阅者全部收到（每个 subscribe 会立即推送 cachedTheme，broadcast 再推送一次）
received = [];
const subs = [];
for (let i = 0; i < 3; i++) {
  subs.push(themeSyncApi.subscribe((theme) => { received.push(theme); }));
}
// 每个 subscribe 立即推送 cachedTheme（'galaxy'），共 3 次
ok(received.length === 3, '每个 subscribe 立即推送缓存主题（共 ' + received.length + ' 次）');
received = [];
themeSyncApi.broadcast('pine');
ok(received.length === 3, 'broadcast 通知 3 个订阅者（共 ' + received.length + ' 次）');
subs.forEach((u) => u());

// ============================================================================
// Section 3: 跨窗口主题同步 IPC 契约
// ============================================================================
section('3. 跨窗口主题同步 IPC 契约');
const themeSyncSrc = read('src/utils/themeSync.ts');
ok(/theme:changed/.test(themeSyncSrc), 'themeSync.ts 引用 theme:changed IPC 频道');
const themeIpcSrc = read('electron/themeIpc.ts');
ok(/theme:changed/.test(themeIpcSrc), 'electron/themeIpc.ts 处理 theme:changed IPC 频道');
ok(/theme:get/.test(themeIpcSrc) && /theme:save/.test(themeIpcSrc),
  'themeIpc.ts 处理 theme:get / theme:save');

// ============================================================================
// Section 4: ThemeContext.tsx 首帧缓存兜底与 data-theme 应用
// ============================================================================
section('4. ThemeContext.tsx 首帧缓存兜底与 data-theme 应用');
const themeCtxSrc = read('src/theme/ThemeContext.tsx');
ok(/getCachedTheme\(\)/.test(themeCtxSrc), 'ThemeContext 使用 getCachedTheme() 首帧兜底');
ok(/data-theme/.test(themeCtxSrc), 'ThemeContext 通过 data-theme 特性应用主题');
ok(/subscribe/.test(themeCtxSrc), 'ThemeContext 订阅跨窗口主题变更');
ok(/setAttribute\(['"]data-theme['"]/.test(themeCtxSrc),
  'ThemeContext 调用 document.documentElement.setAttribute("data-theme", theme)');

// ============================================================================
// Section 5: 主题变量系统
// ============================================================================
section('5. 主题变量系统 (variables.css)');
const varsCss = read('src/theme/variables.css');
ok(/--color-splash-bg/.test(varsCss), 'variables.css 定义 --color-splash-bg @property 令牌');
ok(/--splash-gradient-from/.test(varsCss), 'variables.css 定义 --splash-gradient-from 令牌');
ok(/--splash-gradient-to/.test(varsCss), 'variables.css 定义 --splash-gradient-to 令牌');

// ============================================================================
// Section 6: package.json 版本号一致性
// ============================================================================
section('6. package.json 版本号');
const pkg = JSON.parse(read('package.json'));
ok(/^3\./.test(pkg.version), `package.json 主版本号为 3（${pkg.version}）`);

// ============================================================================
// 汇总
// ============================================================================
console.log('\n' + '='.repeat(60));
console.log(`${fail === 0 ? '✅' : '❌'}  ${pass} 通过 / ${fail} 失败（共 ${pass + fail} 条断言）`);
console.log('='.repeat(60));
process.exit(fail === 0 ? 0 : 1);
