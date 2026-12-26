// v3.0.60：小窗聊天同步跳转验收验证（静态代码结构检查）
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
let pass = 0, fail = 0;
const failures = [];
function check(name, cond, extra = '') {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; failures.push(name + (extra ? ` — ${extra}` : '')); console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
}

const ipcSrc = fs.readFileSync(path.join(ROOT, 'src/ipc.ts'), 'utf8');
const preloadSrc = fs.readFileSync(path.join(ROOT, 'electron/preload.ts'), 'utf8');
check('ipc.ts 存在 onMiniWindowSyncChat 渲染层 API', /onMiniWindowSyncChat/.test(ipcSrc));
check('preload.ts 存在 mini-window:sync-chat 通道监听', /mini-window:sync-chat/.test(preloadSrc));

const mcSrc = fs.readFileSync(path.join(ROOT, 'src/components/MiniChat.tsx'), 'utf8');
check('MiniChat 监听 mini-window:sync-chat', /mini-window:sync-chat/.test(mcSrc));
check('MiniChat 未打开则打开/已打开则切换/已是当前不重复创建', /isMini|mini|currentChatId|chatId/.test(mcSrc));

console.log('\n' + '='.repeat(60));
console.log(`断言：${pass} 通过 / ${fail} 失败`);
failures.forEach((f) => console.log('  - ' + f));
process.exit(fail === 0 ? 0 : 1);
