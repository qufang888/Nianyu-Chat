#!/usr/bin/env node
/**
 * 在 Electron 主进程环境运行行为闸门（自动清理 ELECTRON_RUN_AS_NODE 并禁用 sandbox）。
 * 用法：node scripts/run-electron-gate.mjs [脚本相对路径]
 * 无参默认运行 scripts/verify-v3062-floating-ball.cjs。
 * 必须以 .cjs 运行需要 require 的 Electron 主进程脚本（.mjs 会以 ESM 加载，require 未定义）。
 */
import { spawn } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { resolve, join, extname } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const scriptArg = process.argv[2] || 'scripts/verify-v3062-floating-ball.cjs';
const script = resolve(ROOT, scriptArg);
if (!existsSync(script) || !statSync(script).isFile()) {
  console.error(`[run-electron-gate] 脚本不存在：${script}`);
  process.exit(2);
}
const ext = extname(script).toLowerCase();
if (ext !== '.cjs' && ext !== '.mjs') {
  console.error(`[run-electron-gate] 仅支持 .cjs / .mjs 脚本，收到：${scriptArg}`);
  process.exit(2);
}
const electron = join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');
if (!existsSync(electron)) {
  console.error(`[run-electron-gate] 找不到 Electron 可执行文件：${electron}`);
  process.exit(2);
}
const env = { ...process.env, ELECTRON_DISABLE_SANDBOX: '1' };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(electron, ['--no-sandbox', script], { env, stdio: 'inherit', cwd: ROOT });
child.on('exit', (code) => { process.exit(code ?? 1); });
