/**
 * v3.0.60 T05：「我不回复」动画同步 —— 验证
 *
 * 断言：
 *   1. MiniChat.tsx 中定义 awaitingExiting 状态
 *   2. MiniChat.tsx 的 skipAwaitingReply 在执行前设置 awaitingExiting(true)
 *   3. index.css 中定义 .idle-awaiting--exiting 类（opacity 过渡）
 *   4. MiniChat.tsx 的 JSX 在 awaitingExiting 为 true 时添加 idle-awaiting--exiting 类
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');

let pass = 0;
let fail = 0;
function ok(cond, label, extra = '') {
  if (cond) {
    pass++;
    console.log(`  ✓ ${label}${extra ? '   [' + extra + ']' : ''}`);
  } else {
    fail++;
    console.log(`  ✗ FAIL  ${label}${extra ? '   [' + extra + ']' : ''}`);
  }
}

const miniChat = readFileSync(resolve(ROOT, 'src/components/MiniChat.tsx'), 'utf-8');
const css = readFileSync(resolve(ROOT, 'src/styles/index.css'), 'utf-8');

// 1. awaitingExiting 状态声明
ok(miniChat.includes('const [awaitingExiting, setAwaitingExiting]'), '1  MiniChat.tsx 定义 awaitingExiting 状态');

// 2. skipAwaitingReply 中设置 setAwaitingExiting(true)
ok(miniChat.includes('setAwaitingExiting(true)'), '2  skipAwaitingReply 执行前设置 awaitingExiting=true');

// 3. index.css .idle-awaiting--exiting 类
ok(css.includes('.idle-awaiting--exiting'), '3  index.css 定义 .idle-awaiting--exiting 类');
ok(css.includes('opacity: 0') && css.includes('transition: opacity 0.25s ease'),
  '3b  .idle-awaiting--exiting 包含 opacity:0 + 0.25s 过渡');

// 4. JSX 中动态添加 --exiting 类
ok(miniChat.includes("idle-awaiting${awaitingExiting ? ' idle-awaiting--exiting' : ''}"),
  '4  JSX 在 awaitingExiting 为 true 时添加 idle-awaiting--exiting 类');

console.log(`\n${'='.repeat(60)}`);
console.log(`结果：${pass} 通过 / ${fail} 失败（共 ${pass + fail} 条断言）`);
console.log('='.repeat(60));
process.exit(fail === 0 ? 0 : 1);
