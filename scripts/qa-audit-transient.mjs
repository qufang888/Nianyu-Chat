// QA 第 2 轮：isTransientNetError 独立行为复验（转译 electron/ai.ts，stub 掉依赖）
import { createRequire } from 'module';
import fs from 'fs';
const require2 = createRequire(import.meta.url);
const ts = require2('typescript');

const source = fs.readFileSync('electron/ai.ts', 'utf8');
const js = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

const stub = { exports: {} };
// ai.ts 依赖 electron/ipc 等：全部 stub 为空对象
const fn = new Function('require', 'module', 'exports', '__stubDeps', js);
fn(() => ({}), stub, stub.exports, null);

const { isTransientNetError } = stub.exports;
const mk = (msg, code) => Object.assign(new Error(msg), { code: undefined, cause: code ? Object.assign(new Error(msg), { code }) : undefined });

const cases = [
  ['network glitch in plugin config（无 cause.code）', false, new Error('network glitch in plugin config')],
  ['failed to parse network settings（无 cause.code）', false, new Error('failed to parse network settings')],
  ['socket hang up', true, new Error('socket hang up')],
  ['cause.code=ECONNRESET', true, new Error('fetch failed', { cause: Object.assign(new Error('x'), { code: 'ECONNRESET' }) })],
  ['cause.code=UND_ERR_SOCKET', true, new Error('fetch failed', { cause: Object.assign(new Error('x'), { code: 'UND_ERR_SOCKET' }) })],
  ['cause.code=EACCES（非瞬态）', false, new Error('denied', { cause: Object.assign(new Error('x'), { code: 'EACCES' }) })],
  ['AbortError', false, Object.assign(new Error('aborted'), { name: 'AbortError' })],
  ['裸 fetch failed（无 cause.code）', false, new Error('fetch failed')],
];

let fail = 0;
for (const [name, expect, err] of cases) {
  const got = isTransientNetError(err);
  const ok = got === expect;
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} → ${got}（期望 ${expect}）`);
}
console.log(fail === 0 ? '全部通过' : `${fail} 例失败`);
process.exit(fail === 0 ? 0 : 1);
