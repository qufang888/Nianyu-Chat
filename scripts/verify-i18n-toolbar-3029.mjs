#!/usr/bin/env node
/**
 * verify-i18n-toolbar-3029.mjs — v3.0.29 工具栏图标悬停开关态 i18n 闸门。
 *
 * 断言：
 *   A. zh/en 逐字文案 + {state} 占位符；
 *   B. 10 处语言（zh/en + 8 locale JSON）键齐全、非空、占位符一致；
 *   C. 主窗 / 小窗四个按钮 title 都传 state，并保留 searching/failed 优先级；
 *   D. 真转译 translations.ts 调用 translate()，验证插值结果。
 *
 * 可证伪：NY_QA_I18N_TOOLBAR_BREAK=1 → 内存副本删掉 zh 的两个新键，D 组必红。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const ROOT = process.cwd();
const BREAK = process.env.NY_QA_I18N_TOOLBAR_BREAK === '1';
let pass = 0;
let fail = 0;
const failures = [];
const section = (title) => console.log('\n=== ' + title + ' ===');
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; const line = `  FAIL  ${name}${extra ? ' — ' + extra : ''}`; failures.push(line); console.log(line); }
};

const transPath = path.join(ROOT, 'src/i18n/translations.ts');
let transSrc = fs.readFileSync(transPath, 'utf8');
if (BREAK) {
  console.log('⚠️  NY_QA_I18N_TOOLBAR_BREAK=1：内存副本删除 zh 的两个新键，插值断言应转红');
  const before = transSrc;
  // 多行字面量按源码自身行尾匹配，兼容 LF / CRLF 检出
  const eol = transSrc.includes('\r\n') ? '\r\n' : '\n';
  transSrc = transSrc
    .replace(`    'chat.sceneImageTip': '场景生图：{state}',${eol}`, '')
    .replace(`    'chat.webSearchTip': '联网搜索：{state}',${eol}`, '');
  if (transSrc === before) { fail++; failures.push('  FAIL  变异注入失败：未找到新增键'); }
}

section('A. zh / en 逐字文案');
ok('zh chat.sceneImageTip 逐字', /'chat\.sceneImageTip':\s*'场景生图：\{state\}'/.test(transSrc));
ok('zh chat.webSearchTip 逐字', /'chat\.webSearchTip':\s*'联网搜索：\{state\}'/.test(transSrc));
ok('en chat.sceneImageTip 逐字', /'chat\.sceneImageTip':\s*'Scene image: \{state\}'/.test(transSrc));
ok('en chat.webSearchTip 逐字', /'chat\.webSearchTip':\s*'Web search: \{state\}'/.test(transSrc));

section('B. 10 处语言键齐全');
const locales = ['de', 'es', 'fr', 'ja', 'ko', 'pt', 'ru', 'zh-Hant'];
const dicts = {};
for (const l of locales) {
  const p = path.join(ROOT, `src/i18n/locales/${l}.json`);
  dicts[l] = JSON.parse(fs.readFileSync(p, 'utf8'));
}
for (const key of ['chat.sceneImageTip', 'chat.webSearchTip']) {
  for (const [lang, d] of Object.entries(dicts)) {
    const v = d[key];
    ok(`${lang}.${key} 非空且含 {state}`, typeof v === 'string' && v.trim().length > 0 && v.includes('{state}'));
  }
}

section('C. 主窗 / 小窗按钮 title 传开关态');
for (const [file, cls] of [['ChatWindow.tsx', 'tool-btn'], ['MiniChat.tsx', 'mini-btn']]) {
  const src = fs.readFileSync(path.join(ROOT, 'src/components', file), 'utf8');
  ok(`${file} 场景生图 title 带 state`, new RegExp(`title=\\{t\\('chat\\.sceneImageTip', \\{ state: sceneImageOn \\? t\\('common\\.on'\\) : t\\('common\\.off'\\) \\}\\)\\}`).test(src));
  ok(`${file} 联网搜索 title 带 state`, /t\('chat\.webSearchTip', \{ state: webSearchOn \? t\('common\.on'\) : t\('common\.off'\) \}\)/.test(src));
  ok(`${file} 搜索中优先显示`, /searchStatus === 'searching'[\s\S]{0,160}t\('chat\.searching'\)/.test(src));
  ok(`${file} 搜索失败优先显示`, /searchStatus === 'failed'[\s\S]{0,160}t\('chat\.searchFailed'\)/.test(src));
  ok(`${file} 仍使用 ${cls} 按钮样式`, src.includes(cls));
}

section('D. 真转译后插值');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ny-i18n-toolbar-3029-'));
const outfile = path.join(work, 'translations.mjs');
await build({
  entryPoints: [transPath],
  outfile,
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'es2020',
  logLevel: 'silent',
  plugins: [{
    name: 'ny-i18n-toolbar-break',
    setup(b) {
      b.onLoad({ filter: /[/\\]translations\.ts$/ }, () => ({ contents: transSrc, loader: 'ts' }));
    },
  }],
});
const { translate } = await import(pathToFileURL(outfile).href + '?v=' + Date.now());
fs.rmSync(work, { recursive: true, force: true });
ok('zh 插值：场景生图：开', translate('zh', 'chat.sceneImageTip', { state: '开' }) === '场景生图：开');
ok('zh 插值：联网搜索：关', translate('zh', 'chat.webSearchTip', { state: '关' }) === '联网搜索：关');
ok('en 插值：Scene image: On', translate('en', 'chat.sceneImageTip', { state: 'On' }) === 'Scene image: On');
ok('en 插值：Web search: Off', translate('en', 'chat.webSearchTip', { state: 'Off' }) === 'Web search: Off');

console.log('\n' + '='.repeat(70));
console.log(`${fail === 0 ? '✅' : '❌'}  ${pass} 通过 / ${fail} 失败${BREAK ? '（BREAK 模式，红项为预期）' : ''}`);
if (fail && !BREAK) { failures.forEach((f) => console.log('  ✗ ' + f)); }
process.exit(fail === 0 ? 0 : 1);
