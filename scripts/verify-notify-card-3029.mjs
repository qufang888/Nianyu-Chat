#!/usr/bin/env node
/**
 * verify-notify-card-3029.mjs — v3.0.29 通知卡片去阴影 + 全主题适配闸门。
 *
 * 真跑方式：esbuild 转译 src/notify.ts（移除末尾 mount() 并给 window 打桩），
 * 直接调用 cardCSS(theme) 检查生成 CSS，不用正则猜模板。
 *
 * 断言：
 *   A. 14 套任务主题（含 minimal 别名）+ 应用真实 dark 主题均有独立调色板
 *   B. 每套 CSS 无 box-shadow（含 inset 镜面高光）
 *   C. 每套颜色不同，且 CSS 真的消费了各自 fg/secondary/accent
 *   D. aura 仍有渐变；其余主题按主色生成可读卡片
 *   E. fg / secondary / accent 对底色对比度 ≥ 4.5:1（WCAG AA）
 *   F. 主进程 processNotifyQueue 仍传 theme（无需改 IPC）
 *
 * 可证伪：NY_QA_NOTIFY_CARD_BREAK=1 → 内存副本恢复阴影 / 统一调色板 / 去掉 aura 渐变 /
 * 把 wechat accent 改回低对比 #07c160，断言必须转红。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const ROOT = process.cwd();
const BREAK = process.env.NY_QA_NOTIFY_CARD_BREAK === '1';
let pass = 0;
let fail = 0;
const failures = [];
const section = (title) => console.log('\n=== ' + title + ' ===');
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; const line = `  FAIL  ${name}${extra ? ' — ' + extra : ''}`; failures.push(line); console.log(line); }
};

const REQUIRED = ['wechat', 'minimal', 'vibrant', 'azure', 'galaxy', 'pine', 'ember', 'frost', 'rose', 'cyber', 'graphite', 'indigo', 'sand', 'aura'];
const notifyPath = path.join(ROOT, 'src/notify.ts');
let src = fs.readFileSync(notifyPath, 'utf8');
ok('源码无 box-shadow（全部删除）', !/box-shadow/i.test(src));

if (BREAK) {
  console.log('⚠️  NY_QA_NOTIFY_CARD_BREAK=1：内存副本恢复阴影/单色板/低对比度，断言应转红');
  const mutations = [
    ['border-radius:14px;', 'border-radius:14px;box-shadow:0 8px 32px rgba(0,0,0,.35);'],
    ['const surface = p.gradient || p.bg;', 'const surface = p.bg;'],
    ["return (theme && NOTIFY_THEME_PALETTES[theme]) || NOTIFY_THEME_PALETTES.wechat;", 'return NOTIFY_THEME_PALETTES.wechat;'],
    ["'#037a35'", "'#07c160'"],
  ];
  for (const [from, to] of mutations) {
    if (!src.includes(from)) { fail++; failures.push('  FAIL  变异注入失败：找不到 ' + from.slice(0, 40)); }
    src = src.replace(from, to);
  }
}
// mount() 依赖真实 DOM；闸门只测纯 CSS 生成，故在内存副本里去掉自执行挂载。
src = src.replace(/\bmount\(\);\s*$/, '\n');

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ny-notify-card-3029-'));
const outfile = path.join(work, 'notify.mjs');
await build({
  entryPoints: [notifyPath],
  outfile,
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'es2020',
  logLevel: 'silent',
  plugins: [{
    name: 'ny-notify-card-break',
    setup(b) {
      b.onLoad({ filter: /[/\\]notify\.ts$/ }, () => ({ contents: src, loader: 'ts' }));
    },
  }],
});
globalThis.window = { api: { listVoices: () => Promise.resolve([]) } };
const N = await import(pathToFileURL(outfile).href + '?v=' + Date.now());
fs.rmSync(work, { recursive: true, force: true });

section('A. 调色板齐全');
for (const t of REQUIRED) ok(`调色板 ${t} 存在`, !!N.NOTIFY_THEME_PALETTES[t]);
ok('应用真实 dark 主题也有独立调色板', !!N.NOTIFY_THEME_PALETTES.dark);
ok('调色板总数 ≥ 15（14 任务主题 + dark）', Object.keys(N.NOTIFY_THEME_PALETTES).length >= 15);
ok('NOTIFY_THEME_NAMES 导出完整', Array.isArray(N.NOTIFY_THEME_NAMES) && N.NOTIFY_THEME_NAMES.length >= 15);

section('B/C/D. 无阴影 + 颜色区分 + aura 渐变');
const cssByTheme = {};
for (const t of N.NOTIFY_THEME_NAMES) {
  const css = N.cardCSS(t);
  cssByTheme[t] = css;
  ok(`${t}: CSS 无 box-shadow`, !/box-shadow/i.test(css));
  const p = N.NOTIFY_THEME_PALETTES[t];
  ok(`${t}: CSS 使用本主题 fg`, new RegExp(`\\.ny-card\\{[^}]*color:${p.fg}`).test(css));
  ok(`${t}: CSS 使用本主题 secondary`, css.includes(`.ny-content{font-size:12.5px;color:${p.secondary}`));
  ok(`${t}: CSS 使用本主题 accent`, css.includes(`.ny-label{font-size:10px;letter-spacing:.8px;color:${p.accent}`));
}
const signatures = N.NOTIFY_THEME_NAMES.map((t) => {
  const p = N.NOTIFY_THEME_PALETTES[t];
  return [p.bg, p.fg, p.secondary, p.accent, p.border].join('|');
});
ok('每套调色板颜色组合互不相同', new Set(signatures).size === signatures.length);
ok('aura 保留渐变', /linear-gradient/.test(cssByTheme.aura || '') && /rgba\(8,38,52,\.94\)/.test(cssByTheme.aura || ''));
ok('aura 仍使用 backdrop-filter saturate', /saturate\(1\.6\)/.test(cssByTheme.aura || ''));

section('E. WCAG AA 对比度 ≥ 4.5:1');
const luminance = (hex) => {
  const h = String(hex).replace('#', '');
  const rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((x) => (x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
};
const contrast = (a, b) => {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
};
const pick = (css, re) => {
  const m = re.exec(css);
  return m ? m[1] : '';
};
let minRatio = Infinity;
for (const t of N.NOTIFY_THEME_NAMES) {
  const css = cssByTheme[t];
  const bg = pick(css, /--ny-bg:\s*(#[0-9a-fA-F]{6})/);
  const fg = pick(css, /\.ny-card\{[^}]*?color:\s*(#[0-9a-fA-F]{6})/);
  const accent = pick(css, /\.ny-label\{[^}]*?color:\s*(#[0-9a-fA-F]{6})/);
  const secondary = pick(css, /\.ny-content\{[^}]*?color:\s*(#[0-9a-fA-F]{6})/);
  ok(`${t}: CSS 颜色可解析`, !!(bg && fg && accent && secondary), JSON.stringify({ bg, fg, accent, secondary }));
  const ratios = [contrast(fg, bg), contrast(secondary, bg), contrast(accent, bg)];
  const low = Math.min(...ratios);
  minRatio = Math.min(minRatio, low);
  ok(`${t}: 最低对比度 ${low.toFixed(2)}:1 ≥ 4.5`, low >= 4.5, JSON.stringify(ratios.map((r) => r.toFixed(2))));
}
ok('全主题最低对比度 ≥ 4.5', minRatio >= 4.5, minRatio.toFixed(2));

section('F. IPC theme 透传未变');
const mainSrc = fs.readFileSync(path.join(ROOT, 'electron/main.ts'), 'utf8');
const start = mainSrc.indexOf('function processNotifyQueue');
const block = start >= 0 ? mainSrc.slice(start, start + 1600) : '';
ok('processNotifyQueue 读取 settings.theme', /dm\.getSettings\(\)\.theme/.test(block));
ok('notify:data show 载荷携带 theme', /safeSend\(notifyWindow, 'notify:data'[\s\S]{0,600}?theme,/.test(block));

console.log('\n' + '='.repeat(70));
console.log(`${fail === 0 ? '✅' : '❌'}  ${pass} 通过 / ${fail} 失败${BREAK ? '（BREAK 模式，红项为预期）' : ''}`);
console.log(`全主题最低文字/背景对比度：${minRatio === Infinity ? 'N/A' : minRatio.toFixed(2) + ':1'}`);
if (fail && !BREAK) { failures.forEach((f) => console.log('  ✗ ' + f)); }
process.exit(fail === 0 ? 0 : 1);
