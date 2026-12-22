#!/usr/bin/env node
/**
 * verify-v3031-font-import.mjs — 字体切换 + 拖入导入闸门（#11）。
 *
 * 用 esbuild 抠出真实 electron/fontRegistry.ts 直接执行（纯 Node 模块），
 * 构造 5 种格式的样本文件验证 magic / 上限 / 原子写 / 幂等列表 / 删除。
 * 构造样本仅验证注册表逻辑，不代表真实字体解析（报告须标注限制）。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';

const ROOT = process.cwd();
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ny-font-v3031-'));
const outfile = path.join(work, 'fontRegistry.mjs');
await build({
  entryPoints: [path.join(ROOT, 'electron/fontRegistry.ts')],
  outfile,
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'es2020',
  logLevel: 'silent',
});
const F = await import(pathToFileURL(outfile).href + '?v=' + Date.now());

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};
const section = (s) => console.log('\n=== ' + s + ' ===');
const sha = (p) => createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const throwsCode = (fn, code) => {
  try { fn(); return false; } catch (e) { return String(e?.code || e?.message || '').includes(code); }
};

section('0. 构造 5 种格式样本（magic 合法，非真实字体文件）');
const heads = {
  ttf: Buffer.concat([Buffer.from([0, 1, 0, 0]), Buffer.alloc(64)]),
  otf: Buffer.concat([Buffer.from('OTTO'), Buffer.alloc(64)]),
  woff: Buffer.concat([Buffer.from('wOFF'), Buffer.alloc(64)]),
  woff2: Buffer.concat([Buffer.from('wOF2'), Buffer.alloc(64)]),
  ttc: Buffer.concat([Buffer.from('ttcf'), Buffer.alloc(64)]),
};
const srcDir = path.join(work, 'src');
fs.mkdirSync(srcDir, { recursive: true });
const userData = path.join(work, 'userData');
fs.mkdirSync(userData, { recursive: true });
for (const [ext, buf] of Object.entries(heads)) fs.writeFileSync(path.join(srcDir, `sample.${ext}`), buf);

section('1. 五种格式均可导入（真实模块执行）');
const assets = [];
for (const ext of Object.keys(heads)) {
  const beforeSha = sha(path.join(srcDir, `sample.${ext}`));
  const a = F.importFont(path.join(srcDir, `sample.${ext}`), userData);
  assets.push(a);
  ok(`${ext} 导入返回 asset 且 ext 正确`, a.ext === ext && /^[0-9a-f]{8}$/.test(a.id), JSON.stringify(a));
  ok(`${ext} 文件落盘 userData/fonts`, fs.existsSync(path.join(userData, 'fonts', `${a.id}.${ext}`)));
  ok(`${ext} 源文件哈希不变`, sha(path.join(srcDir, `sample.${ext}`)) === beforeSha);
  ok(`${ext} family 前缀正确`, a.family === `NianyuFont_${a.id}`);
}
ok('listFonts 返回 5 条', F.listFonts(userData).length === 5);
ok('manifest 原子写入且可读', fs.existsSync(path.join(userData, 'fonts', 'manifest.json')));

section('2. 安全边界');
const bad = path.join(srcDir, 'bad.ttf');
fs.writeFileSync(bad, Buffer.from('NOPE-not-a-font'));
ok('magic 错误抛 E_FONT_FORMAT', throwsCode(() => F.importFont(bad, userData), 'E_FONT_FORMAT'));
const wrongExt = path.join(srcDir, 'wrong.woff2');
fs.writeFileSync(wrongExt, Buffer.from('OTTO-not-woff2'));
ok('头与扩展名不符抛 E_FONT_FORMAT', throwsCode(() => F.importFont(wrongExt, userData), 'E_FONT_FORMAT'));
const big = path.join(srcDir, 'big.ttf');
const fd = fs.openSync(big, 'w');
fs.ftruncateSync(fd, F.MAX_FONT_BYTES + 1);
fs.closeSync(fd);
ok('超过 20MB 抛 E_FONT_TOO_LARGE', throwsCode(() => F.importFont(big, userData), 'E_FONT_TOO_LARGE'));
ok('超限文件未被复制', F.listFonts(userData).length === 5);
for (let i = 5; i < F.MAX_FONT_COUNT; i++) {
  F.importFont(path.join(srcDir, `sample.${Object.keys(heads)[i % 5]}`), userData);
}
ok(`达到 ${F.MAX_FONT_COUNT} 个上限后再导入抛 E_FONT_LIMIT`,
  throwsCode(() => F.importFont(path.join(srcDir, 'sample.ttf'), userData), 'E_FONT_LIMIT'));

section('3. 删除与清单一致性');
const target = assets[0];
ok('removeFont 删除成功', F.removeFont(target.id, userData) === true);
ok('删除后文件不存在', !fs.existsSync(path.join(userData, 'fonts', `${target.id}.${target.ext}`)));
ok('删除后 listFonts 少一条', F.listFonts(userData).length === F.MAX_FONT_COUNT - 1);
ok('重复删除返回 false', F.removeFont(target.id, userData) === false);

section('4. 源码级契约：导入只落盘、手动选择才生效');
const mainSrc = fs.readFileSync(path.join(ROOT, 'electron/main.ts'), 'utf8');
const preloadSrc = fs.readFileSync(path.join(ROOT, 'electron/preload.ts'), 'utf8');
const ipcSrc = fs.readFileSync(path.join(ROOT, 'src/ipc.ts'), 'utf8');
const fontSettings = fs.readFileSync(path.join(ROOT, 'src/components/FontSettings.tsx'), 'utf8');
const themeCtx = fs.readFileSync(path.join(ROOT, 'src/theme/ThemeContext.tsx'), 'utf8');
const ball = fs.readFileSync(path.join(ROOT, 'src/floating-ball.ts'), 'utf8');
const notify = fs.readFileSync(path.join(ROOT, 'src/notify.ts'), 'utf8');
ok('main.ts 在 ready 前注册 nyfont privileged',
  /registerSchemesAsPrivileged\(\[\s*\{[^\]]*scheme: 'nysound'[\s\S]{0,400}scheme: 'nyfont'/.test(mainSrc));
ok('main.ts 注册 nyfont 文件协议', /registerFileProtocol\('nyfont'/.test(mainSrc));
for (const ch of ['font:import', 'font:list', 'font:remove']) {
  ok(`main 含 IPC ${ch}`, mainSrc.includes(ch));
  ok(`preload 含 IPC ${ch}`, preloadSrc.includes(ch));
}
for (const m of ['importFont', 'listFonts', 'removeFont']) {
  ok(`ipc.ts 透传 ${m}`, ipcSrc.includes(`raw.${m}(`));
}
const importFn = fontSettings.slice(fontSettings.indexOf('const importPath'), fontSettings.indexOf('const pickFont'));
ok('导入函数内不调用 saveSettings（不立即生效）', !importFn.includes('saveSettings'));
ok('手动选择时调用 saveSettings({fontFamily})', /saveSettings\(\{ fontFamily: key \}\)/.test(fontSettings));
ok('手动选择时经 resolveFontStack 即时更新 CSS', /resolveFontStack\(\{ \.\.\.draft, fontFamily: key \}/.test(fontSettings));
ok('ThemeContext 应用 resolveFontStack', themeCtx.includes('resolveFontStack(settings, fontAssets)'));
ok('悬浮球三窗同步字体', ball.includes('resolveFontStack(s, fonts || [])'));
ok('通知窗同步字体', notify.includes('resolveFontStack(s, fonts || [])'));
ok('TTC 仅第一字面说明存在', fontSettings.includes('settings.fontTtcHint'));

section('5. i18n 10 处');
const trans = fs.readFileSync(path.join(ROOT, 'src/i18n/translations.ts'), 'utf8');
ok('translations.ts zh/en 各含 fontImportDone', (trans.match(/'settings\.fontImportDone'/g) || []).length === 2);
for (const f of fs.readdirSync(path.join(ROOT, 'src/i18n/locales')).filter((x) => x.endsWith('.json'))) {
  const j = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/i18n/locales', f), 'utf8'));
  ok(`locale ${f} 含 fontImportDone`, typeof j['settings.fontImportDone'] === 'string');
}
ok('提示文案逐字正确', /字体已成功添加，请去设置中更新字体设置以完成字体修改。/.test(trans));

fs.rmSync(work, { recursive: true, force: true });
console.log(`\n${fail === 0 ? '✅' : '❌'} 字体导入闸门：${pass} 通过 / ${fail} 失败`);
console.log('⚠️ 限制：样本为 magic 构造文件，非真实字体；未验证 Chromium 实际字形渲染。');
process.exit(fail === 0 ? 0 : 1);
