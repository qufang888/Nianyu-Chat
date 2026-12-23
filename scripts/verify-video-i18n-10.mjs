#!/usr/bin/env node
/**
 * verify-video-i18n-10.mjs — 生视频参数 i18n 键集闸门（8 键 × 10 处）。
 *
 * 断言：zh/en 字典 + de/es/fr/ja/ko/pt/ru/zh-Hant 共 10 处均有 8 键、无空值、无破损占位符；
 *       复用既有 video.close/generating/done/failed 不重复定义。
 * 可证伪：NY_QA_I18N_BREAK=1 → 内存副本删除 zh 字典的 video.sizeHint，缺键必红。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const ROOT = process.cwd();
const BREAK = process.env.NY_QA_I18N_BREAK === '1';
let pass = 0, fail = 0;
const failures = [];
const section = (t) => console.log('\n=== ' + t + ' ===');
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; const line = `  FAIL  ${name}${extra ? ' — ' + extra : ''}`; failures.push(line); console.log(line); }
}

const KEYS = [
  'video.name', 'video.namePlaceholder', 'video.size', 'video.sizeHint',
  'video.duration', 'video.sec', 'video.invalidSize', 'video.useDefault',
];
const LOCALES = ['de', 'es', 'fr', 'ja', 'ko', 'pt', 'ru', 'zh-Hant'];

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ny-video-i18n-3027-'));
const trPath = path.join(ROOT, 'src/i18n/translations.ts');
let trSrc = fs.readFileSync(trPath, 'utf8');
if (BREAK) {
  console.log('⚠️  NY_QA_I18N_BREAK=1：内存副本从 zh 字典删除 video.sizeHint（仓库文件不动）');
  // 多行字面量按源码自身行尾匹配，兼容 LF / CRLF 检出
  const eol = trSrc.includes('\r\n') ? '\r\n' : '\n';
  trSrc = trSrc.replace(`    'video.sizeHint': '宽高各 64–4096，默认 1280x720',${eol}`, '');
}
const outfile = path.join(work, 'tr.mjs');
await build({
  entryPoints: [trPath],
  outfile,
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'es2020',
  logLevel: 'silent',
  plugins: [{
    name: 'ny-video-i18n-break-plugin',
    setup(b) {
      b.onLoad({ filter: /[/\\]translations\.ts$/ }, () => ({ contents: trSrc, loader: 'ts' }));
    },
  }],
});
const { translations } = await import(pathToFileURL(outfile).href + '?v=' + Date.now());

const dicts = { zh: translations.zh, en: translations.en };
for (const loc of LOCALES) {
  const p = path.join(ROOT, 'src/i18n/locales', `${loc}.json`);
  dicts[loc] = JSON.parse(fs.readFileSync(p, 'utf8'));
}

section('I1 10 处键集对齐');
ok('I1a 共 10 处字典', Object.keys(dicts).length === 10);
for (const [name, dict] of Object.entries(dicts)) {
  const missing = KEYS.filter((k) => !Object.prototype.hasOwnProperty.call(dict, k));
  ok(`I1b ${name} 8 键齐全`, missing.length === 0, missing.join(','));
  const empty = KEYS.filter((k) => typeof dict[k] !== 'string' || !dict[k].trim());
  ok(`I1c ${name} 无空值`, empty.length === 0, empty.join(','));
}

section('I2 文案与占位符');
ok('I2a zh 关键文案符合裁定', dicts.zh['video.name'] === '视频名称' &&
  dicts.zh['video.sizeHint'] === '宽高各 64–4096，默认 1280x720' &&
  dicts.zh['video.sec'] === '秒');
ok('I2b en 关键文案符合裁定', dicts.en['video.name'] === 'Video name' &&
  dicts.en['video.invalidSize'] === 'Invalid size, using 1280x720');
for (const [name, dict] of Object.entries(dicts)) {
  const broken = KEYS.filter((k) => /\{[^{}]*$/.test(dict[k] || '') || /^[^{}]*\}/.test(dict[k] || ''));
  ok(`I2c ${name} 无破损占位符`, broken.length === 0, broken.join(','));
}

section('I3 复用既有键不重复定义');
for (const k of ['video.close', 'video.generating', 'video.done', 'video.failed']) {
  ok(`I3a ${k} 在 zh/en 均存在`, !!translations.zh[k] && !!translations.en[k]);
}
const trCounts = KEYS.map((k) => (trSrc.match(new RegExp(`'${k.replace('.', '\\.')}':`, 'g')) || []).length);
ok('I3b zh/en 各定义一次（共 2 次）', trCounts.every((n) => n === 2), trCounts.join(','));

fs.rmSync(work, { recursive: true, force: true });
console.log('\n' + '='.repeat(70));
console.log(`${fail === 0 ? '✅' : '❌'}  ${pass} 通过 / ${fail} 失败`);
if (fail) { failures.forEach((f) => console.log('  ✗ ' + f)); process.exit(1); }
process.exit(0);
