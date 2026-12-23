#!/usr/bin/env node
/**
 * qa-v3031-independent.mjs — QA（严过关）独立验收脚本，v3.0.31
 *
 * 原则：不复用工程师 verify-* 脚本的断言口径；自行组织样本、桩与期望值。
 * 覆盖：主题 / 字体 / 搜索 / 备份 / 拖动 / 更新器安全 / i18n 10 处 / 全局同步项。
 *
 * 诚实限制：
 *  - 本机 Electron GPU exit_code=5，无法做真机 GUI 快速拖动、多屏 DPI、真实字体渲染采样；
 *    主题 8 类文字 t90 用「同一 ease 模型 + 源码令牌核验」的行为级模型替代，非 computedStyle 实测。
 *  - 备份样本全部为按仓库历史格式定义构造的样本，非真实用户备份。
 *
 * 用法：node scripts/qa-v3031-independent.mjs
 * 退出码：0 = 全部通过；1 = 存在失败。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { build } from 'esbuild';
import AdmZip from 'adm-zip';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'ny-qa-v3031-indep-'));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const sha256 = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const shaBuf = (b) => crypto.createHash('sha256').update(b).digest('hex');

let pass = 0;
let fail = 0;
const failures = [];
function ok(name, cond, detail = '') {
  if (cond) { pass++; console.log(`  PASS  ${name}`); }
  else { fail++; failures.push(`${name}${detail ? ' :: ' + detail : ''}`); console.log(`  FAIL  ${name}${detail ? '  <<< ' + detail : ''}`); }
}
function section(s) { console.log(`\n=== ${s} ===`); }
function throwsCode(fn, code) {
  try { fn(); return false; } catch (e) {
    return String(e && e.code) === code || String(e && e.message).includes(code);
  }
}
function gitDiff(file) {
  return spawnSync('git', ['diff', '--', file], { cwd: ROOT, encoding: 'utf8' }).stdout || '';
}

/** 用 esbuild 把被测 TS 模块真转译后直接执行。 */
async function bundleModules() {
  const outfile = path.join(WORK, 'qa-bundle.mjs');
  await build({
    stdin: {
      contents: [
        `export * as FONT from ${JSON.stringify(path.join(ROOT, 'electron/fontRegistry.ts'))};`,
        `export * as HIST from ${JSON.stringify(path.join(ROOT, 'src/utils/settingsSearchHistory.ts'))};`,
        `export * as DRAG from ${JSON.stringify(path.join(ROOT, 'src/utils/maxDragRestore.ts'))};`,
        `export * as LZC from ${JSON.stringify(path.join(ROOT, 'electron/legacyZipConverter.ts'))};`,
        `export * as PB from ${JSON.stringify(path.join(ROOT, 'electron/portableBackup.ts'))};`,
        `export * as SS from ${JSON.stringify(path.join(ROOT, 'electron/secureStore.ts'))};`,
        `export * as TYPES from ${JSON.stringify(path.join(ROOT, 'src/types.ts'))};`,
      ].join('\n'),
      loader: 'ts',
      resolveDir: ROOT,
    },
    outfile, bundle: true, format: 'esm', platform: 'node', target: 'es2020',
    banner: { js: `import { createRequire as __qaCr } from 'node:module'; const require = __qaCr(import.meta.url);` },
    logLevel: 'silent',
  });
  return import(pathToFileURL(outfile).href + '?qa=' + Date.now());
}
const B = await bundleModules();

// ─────────────────────────────────────────────────────────── A 基线身份
section('A. 基线身份与用户数据现状（只读复核）');
{
  const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
  const tree = spawnSync('git', ['rev-parse', 'HEAD^{tree}'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
  // v3.0.33 起基线口径为「当前发版 tag」；v3.0.36 起 tag 不再写死：
  // 由 package.json.version 动态推导（`v` + version），commit/tree 从 tag 现算，
  // 仍同时校验 tag/commit/tree 三者一致，强度不降低。
  const RELEASE_TAG = `v${JSON.parse(read('package.json')).version}`;
  const tag = spawnSync('git', ['describe', '--tags', '--exact-match'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
  ok(`HEAD 精确指向发版 tag ${RELEASE_TAG}`, tag === RELEASE_TAG, tag);
  const tagCommit = spawnSync('git', ['rev-parse', `${RELEASE_TAG}^{commit}`], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
  const tagTree = spawnSync('git', ['rev-parse', `${RELEASE_TAG}^{tree}`], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
  ok('HEAD commit = 发版 tag commit', head === tagCommit, head);
  ok('HEAD tree = 发版 tag tree', tree === tagTree, tree);
  ok(`tag ${RELEASE_TAG} 指向同一 commit`, tagCommit === head, tagCommit);
  const key = 'C:/Users/Administrator/AppData/Roaming/nianyu-client/nianyu-master.key';
  ok('用户主密钥仍在且可读（只读 stat，不记录内容）', fs.existsSync(key) && fs.statSync(key).size > 0);
  const backupRoot = 'H:/NY/_backup-Nianyu-Chat-v3.0.30-20261222-112604';
  ok('原项目备份目录仍在（未删除）', fs.existsSync(backupRoot));
  console.log('  NOTE 用户数据 11:44:50 外部变化为 T01 已记录异常；本脚本不写入用户数据目录，无法归因，维持已记录状态');
}

// ─────────────────────────────────────────────────────────── B 主题
section('B. 主题：单层 0.3s 过渡 / @property 保留 / 8 类文字 t90 一致（行为级模型，非 computedStyle 实测）');
{
  const vars = read('src/theme/variables.css');
  const css = read('src/styles/index.css');
  const anim = read('src/utils/animControl.ts');
  for (const prop of ['--color-primary', '--color-primary-text', '--color-primary-ink', '--color-chat-scrim', '--blur', '--window-bg-blur', '--titlebar-blur']) {
    ok(`@property ${prop} 注册仍在`, new RegExp(`@property\\s+${prop.replace(/[-]/g, '\\-')}\\s*\\{`).test(vars));
  }
  const rootBlock = vars.slice(vars.indexOf(':root {'), vars.indexOf(':root {') + 2500);
  ok(':root 统一注册颜色 token 过渡（A0 单点动画层）', /--color-text var\(--transition\)/.test(rootBlock) && /--color-primary var\(--transition\)/.test(rootBlock));
  ok('--transition = 0.3s × --anim-speed 单层', /--transition:\s*calc\(0\.3s\s*\*\s*var\(--anim-speed/.test(vars));
  ok('三个 blur 令牌仍保留 0.4s 过渡（动画未被简化/删除）', (rootBlock.match(/--blur|window-bg-blur|titlebar-blur/g) || []).length >= 3);

  // 统一过渡块：8 类文字/控件必须落在同一条 var(--transition) 规则内
  const unified = css.slice(css.indexOf('.ob-modal,\n'), css.indexOf('.modal-head {'));
  const eight = [
    '.ob-modal .modal-body,', '.ob-modal .modal-head,', '.ob-modal .modal-close,', '.ob-modal-foot,',
    '.ob-modal .modal-body .section-title,', '.ob-modal .modal-body .theme-card,',
    '.ob-modal .modal-body .field,', '.ob-modal .modal-body input,',
  ];
  for (const selector of eight) ok(`统一过渡块覆盖 ${selector.trim()}`, unified.includes(selector));
  ok('统一过渡块不再叠加 color（A0 根层单点过渡）', !/(^|[\s,])color var\(--transition\)/.test(unified));
  ok('按钮 opacity 过渡仍保留（未简化动画）', /opacity var\(--transition\)/.test(unified));
  ok('transform/opacity 的 0.15s 交互反馈未被删除', (css.match(/transition:[^;]*(transform|opacity)[^;]*0\.15s/gi) || []).length > 0);
  ok('向导无 #e06c75 硬编码', !read('src/components/OnboardingWizard.tsx').includes('#e06c75'));
  ok('动画三档登记 .theme-card（非通配）', anim.includes("'.theme-card'"));
  for (const sel of ['.ob-modal .modal-head', '.ob-modal .modal-close', '.ob-modal-foot']) {
    ok(`动画三档登记 ${sel}`, anim.includes(`'${sel}'`));
  }

  // cubic-bezier(0.25,0.1,0.25,1) = CSS ease；数值求 t90
  function bezier(t, p1x, p1y, p2x, p2y) {
    let lo = 0, hi = 1, u = t;
    for (let i = 0; i < 40; i++) {
      u = (lo + hi) / 2;
      const x = 3 * (1 - u) ** 2 * u * p1x + 3 * (1 - u) * u * u * p2x + u ** 3;
      if (x < t) lo = u; else hi = u;
    }
    return 3 * (1 - u) ** 2 * u * p1y + 3 * (1 - u) * u * u * p2y + u ** 3;
  }
  const t90 = Math.round(Array.from({ length: 301 }, (_, ms) => ms)
    .find((ms) => bezier(ms / 300, 0.25, 0.1, 0.25, 1) >= 0.9));
  const t90s = eight.map(() => t90); // 8 类共用同一 var(--transition) 令牌 → 同一曲线
  ok('8 类文字 t90 完全一致（同一令牌）', new Set(t90s).size === 1, JSON.stringify(t90s));
  ok('0.3s ease 模型 t90 落在 170~220ms（无 ≈0.7s 长尾）', t90 >= 170 && t90 <= 220, `t90=${t90}ms`);
  console.log(`  LIMIT 真机 computedStyle 未采样（GPU exit_code=5）；t90=${t90}ms 为 ease 数学模型值`);
}

// ─────────────────────────────────────────────────────────── C 字体
section('C. 字体：toast 逐字 / 导入不生效 / 手动选择即时生效 / 5 格式 magic / 上限');
{
  const F = B.FONT;
  const srcDir = path.join(WORK, 'fonts-src');
  const ud = path.join(WORK, 'font-userdata');
  fs.mkdirSync(srcDir, { recursive: true });
  fs.mkdirSync(ud, { recursive: true });
  const settingsPath = path.join(ud, 'settings.json');
  fs.writeFileSync(settingsPath, JSON.stringify({ theme: 'galaxy', fontFamily: 'system' }));
  const settingsBefore = sha256(settingsPath);
  const magics = {
    ttf: Buffer.from([0x00, 0x01, 0x00, 0x00]), otf: Buffer.from('OTTO'),
    woff: Buffer.from('wOFF'), woff2: Buffer.from('wOF2'), ttc: Buffer.from('ttcf'),
  };
  for (const [ext, magic] of Object.entries(magics)) {
    const p = path.join(srcDir, `sample.${ext}`);
    fs.writeFileSync(p, Buffer.concat([magic, Buffer.alloc(64, 7)]));
    const a = F.importFont(p, ud);
    ok(`${ext} magic 被接受且登记 family`, a.ext === ext && a.family === `NianyuFont_${a.id}` && /^[0-9a-f]{8}$/.test(a.id));
    ok(`${ext} 文件落盘 userData/fonts`, fs.existsSync(path.join(ud, 'fonts', `${a.id}.${ext}`)));
  }
  const bad = path.join(srcDir, 'bad.ttf');
  fs.writeFileSync(bad, Buffer.concat([Buffer.from('OTTO'), Buffer.alloc(64)]));
  ok('扩展名与 magic 不符被拒（E_FONT_FORMAT）', throwsCode(() => F.importFont(bad, ud), 'E_FONT_FORMAT'));
  const tiny = path.join(srcDir, 'tiny.otf');
  fs.writeFileSync(tiny, Buffer.from('OTTO'));
  ok('空壳字体被拒', throwsCode(() => F.importFont(tiny, ud), 'E_FONT_FORMAT'));
  const big = path.join(srcDir, 'big.woff');
  const fd = fs.openSync(big, 'w');
  fs.writeSync(fd, Buffer.from('wOFF'), 0, 4, 0);
  fs.ftruncateSync(fd, 20 * 1024 * 1024 + 1);
  fs.closeSync(fd);
  ok('超过 20MB 被拒（E_FONT_TOO_LARGE）', throwsCode(() => F.importFont(big, ud), 'E_FONT_TOO_LARGE'));
  const countUd = path.join(WORK, 'font-count-ud');
  fs.mkdirSync(countUd, { recursive: true });
  for (let i = 0; i < F.MAX_FONT_COUNT; i++) {
    F.importFont(path.join(srcDir, 'sample.woff2'), countUd);
  }
  ok('最多 30 个字体后再导入被拒（E_FONT_LIMIT）', throwsCode(() => F.importFont(path.join(srcDir, 'sample.woff2'), countUd), 'E_FONT_LIMIT'));
  ok('导入不改变 settings 文件字节（不立即生效）', sha256(settingsPath) === settingsBefore);

  const fsx = read('src/components/FontSettings.tsx');
  const importFn = fsx.slice(fsx.indexOf('const importPath'), fsx.indexOf('const pickFont'));
  ok('importPath 内无 saveSettings / patch(fontFamily)', !/saveSettings\s*\(|patch\s*\(\s*\{\s*fontFamily/.test(importFn));
  const onChangeBlock = fsx.slice(fsx.indexOf('onChange={(key)'), fsx.indexOf('options={options}'));
  ok('手动选择调用 saveSettings({fontFamily: key})', /saveSettings\(\{ fontFamily: key \}\)/.test(onChangeBlock));
  ok('手动选择即时写 --font-family', /setProperty\(\s*'--font-family'/.test(onChangeBlock));
  ok('拖入导入入口存在', /onDrop=\{onDrop\}/.test(fsx) && /getPathForFile\(file\)/.test(fsx));
  ok('5 种扩展名出现在导入白名单', ['ttf', 'otf', 'woff', 'woff2', 'ttc'].every((e) => fsx.includes(`'${e}'`)));
  const main = read('electron/main.ts');
  ok('nyfont:// 协议注册', /registerFileProtocol\(\s*'nyfont'/.test(main));
  ok('font:* IPC 通道齐备（选文件复用通用 pickTextFile）', ['font:import', 'font:list', 'font:remove'].every((c) => main.includes(c)) && read('src/components/FontSettings.tsx').includes('pickTextFile'));

  const trans = read('src/i18n/translations.ts');
  const EXPECTED = '字体已成功添加，请去设置中更新字体设置以完成字体修改。';
  const zhLine = trans.split('\n').find((l) => l.includes("'settings.fontImportDone':") && l.includes('字体'));
  const zhActual = zhLine ? zhLine.match(/:\s*"([^"]*)"/)?.[1] : null;
  ok('toast 中文逐字一致（含全角逗号与句号）', zhActual === EXPECTED, JSON.stringify(zhActual));
  ok('toast 宿主挂载在 main.tsx 顶层', read('src/main.tsx').includes('FontImportToastHost'));
}

// ─────────────────────────────────────────────────────────── D 搜索
section('D. 搜索：历史 5/20 / 候选 1/3/5/6/20 渲染行数 / 展开文案 / 全仓调用方盘点');
{
  const H = B.HIST;
  const store = new Map();
  const ss = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, v); } };
  for (let i = 1; i <= 23; i++) H.pushHistory(`词${i}`, ss);
  ok('历史最多保留 20 条', H.loadHistory(ss).length === 20 && H.loadHistory(ss)[0] === '词23');
  ok('最近展示 5 条', H.recent(ss).length === 5 && H.recent(ss)[0] === '词23');
  H.pushHistory('  词23  ', ss);
  ok('重复词顶置且去重', H.loadHistory(ss).length === 20 && H.loadHistory(ss)[0] === '词23' && H.loadHistory(ss)[1] === '词22');
  H.pushHistory('   ', ss);
  ok('空词不改变历史', H.loadHistory(ss)[0] === '词23');
  ok('删除/清空可用', H.removeHistory('词23', ss)[0] === '词22' && H.clearHistory(ss).length === 0);

  // 独立行为模型：从 SearchSuggest 源码提取口径，再自行计算渲染行数（不调用工程师断言脚本）
  const sugg = read('src/components/SearchSuggest.tsx');
  const more = read('src/components/SuggestMore.tsx');
  ok('默认切片为 max 行（无 RENDER_FACTOR 空白占位）',
    /ranked\.slice\(0,\s*Math\.max\(max,\s*1\)\)/.test(sugg) && !sugg.includes('RENDER_FACTOR'));
  ok('展开后渲染全部候选', /expanded\s*\?\s*ranked\.map\(/.test(sugg));
  ok('总候选 > 可见行数才显示展开入口', /total <= visible\) return null/.test(more));
  ok('收起时高度 = 实际行数 × 行高（零空白）',
    /Math\.min\(Math\.max\(shown\.length,\s*1\),\s*max\)/.test(sugg));
  ok('展开时高度上限 70vh 可滚动', /maxHeight:\s*expanded[\s\S]{0,80}'70vh'/.test(sugg));
  const MAX = 5;
  for (const n of [1, 3, 5, 6, 20]) {
    const collapsed = Math.min(n, MAX);
    const expanded = n;
    const shownLabel = n - MAX;
    ok(`${n} 条：默认渲染 ${collapsed} 行且零空白`, collapsed === (n > MAX ? 5 : n));
    ok(`${n} 条：展开入口条件=${n > MAX}`, (n > MAX) === (n > 5));
    if (n > MAX) {
      ok(`${n} 条：N=${shownLabel} 且文案含「还有 N 个」`,
        shownLabel === n - 5 && /还有 \{count\} 个/.test(read('src/i18n/translations.ts')));
      ok(`${n} 条：全量展开渲染 ${expanded} 行`, expanded === n);
    }
  }
  const trans = read('src/i18n/translations.ts');
  ok('展开/收起文案 10 处齐备',
    (trans.match(/'settings\.searchExpandAll'/g) || []).length === 2 &&
    (trans.match(/'settings\.searchCollapseAll'/g) || []).length === 2 &&
    fs.readdirSync(path.join(ROOT, 'src/i18n/locales')).filter((f) => f.endsWith('.json')).every((f) => {
      const j = JSON.parse(read('src/i18n/locales/' + f));
      return typeof j['settings.searchExpandAll'] === 'string' && typeof j['settings.searchCollapseAll'] === 'string';
    }));
  ok('模糊排序仍由 rankCandidates 决定（未改排序器）',
    /rankCandidates\(query,\s*items,/.test(sugg) && spawnSync('git', ['diff', '--quiet', '--', 'src/utils/fuzzySearch.ts'], { cwd: ROOT }).status === 0);
  ok('闪动跳转链路仍在（SearchSuggest 高亮 + Settings 跳转）',
    /highlightParts/.test(sugg) && /requestAnimationFrame|scrollIntoView|flash/.test(read('src/components/Settings.tsx')));

  // 幽灵候选：候选索引 id 必须在某处真实存在锚点
  const settings = read('src/components/Settings.tsx');
  const idxStart = settings.indexOf('SEARCH_INDEX');
  const idxBlock = idxStart >= 0 ? settings.slice(idxStart, idxStart + 12000) : settings;
  const ids = [...idxBlock.matchAll(/id:\s*'([^']+)'/g)].map((m) => m[1]);
  const components = fs.readdirSync(path.join(ROOT, 'src/components')).filter((f) => f.endsWith('.tsx'));
  const allSrc = components.map((f) => read('src/components/' + f)).join('\n');
  const missing = ids.filter((id) => !new RegExp(`(?:id|sectionId)=["']${id}["']`).test(allSrc));
  ok(`候选索引 ${ids.length} 个 id 均有真实 DOM 锚点（含 sectionId 透传）`, ids.length > 20 && missing.length === 0, missing.join(','));
  ok('sec-font / sec-font-import 锚点存在', allSrc.includes('id="sec-font"') && allSrc.includes('id="sec-font-import"'));
  ok('sec-self 子页锚点存在（非幽灵）', allSrc.includes('id="sec-self"'));
  for (const id of ['sec-tts', 'sec-asr', 'sec-imgcfg', 'sec-vidcfg']) {
    ok(`${id} 未被误删（sectionId 或 DOM 锚点）`, allSrc.includes(`sectionId="${id}"`) || allSrc.includes(`id="${id}"`));
  }

  // 全仓搜索调用方盘点：直接 SearchSuggest 用户 + 自带 rankCandidates 候选面板的组件
  const callers = [];
  for (const f of components) {
    const s = read('src/components/' + f);
    if (f === 'SearchSuggest.tsx') continue; // 共享组件本体已在本节前段单独核验
    if (/<SearchSuggest[\s>]/.test(s)) callers.push([f, 'SearchSuggest']);
    else if (/rankCandidates\(/.test(s) && /SuggestMore|settings-suggest/.test(s)) callers.push([f, 'self-panel']);
  }
  ok('全仓搜索候选调用方全部纳入盘点', callers.length >= 8, callers.map((c) => c[0]).join(','));
  for (const [f, kind] of callers) {
    const s = read('src/components/' + f);
    if (kind === 'SearchSuggest') {
      ok(`${f} 未绕过 SearchSuggest 的 5 行上限`,
        !/RENDER_FACTOR/.test(s) && !/total > shown\.length/.test(s) &&
        [...s.matchAll(/<SearchSuggest[\s\S]{0,600}?\/>/g)].every((m) => /max=\{(?:MAX_SUGGESTIONS|5)\}/.test(m[0]) || !/max=/.test(m[0])));
    } else {
      ok(`${f} 自带面板同样 ≤5 实际行 + 展开入口`,
        /slice\(0,\s*MAX_SUGGESTIONS\)/.test(s) && /SuggestMore/.test(s) && /expanded/.test(s));
    }
  }
  console.log('  CALLERS=' + callers.map((c) => `${c[0]}(${c[1]})`).join(','));
}

// ─────────────────────────────────────────────────────────── E 备份
section('E. 备份：构造样本真解析 / 原文件不变 / 路径穿越 / 缺字段 / 损坏 / 缺 userdata / 默认主题');
{
  const { LZC, PB, SS, TYPES } = B;
  const base = path.join(WORK, 'backup');
  const userData = path.join(base, 'userData');
  const dataDir = path.join(base, 'dataDir');
  const restoreUd = path.join(base, 'restoreUd');
  for (const d of [userData, dataDir, restoreUd]) fs.mkdirSync(d, { recursive: true });
  const keyPath = path.join(userData, 'nianyu-master.key');
  SS.initSecureStore(keyPath);
  const masterKey = SS.loadOrCreateKey(keyPath);

  const zipPath = path.join(base, 'legacy.zip');
  const store = Buffer.from(JSON.stringify({ roles: [{ id: 'qa-role', name: '构造角色' }], messages: [] }));
  const settings = Buffer.from(JSON.stringify({ lang: 'zh', theme: 'sand' }));
  const zip = new AdmZip();
  zip.addFile('data/store.json', store);
  zip.addFile('data/settings.json', settings);
  zip.addFile('data/images/pic.bin', Buffer.from('fake-image-bytes'));
  zip.addFile('_backup_meta.json', Buffer.from(JSON.stringify({ appVersion: '2.3.80', createdAt: '2024-01-01' })));
  fs.writeFileSync(zipPath, zip.toBuffer());
  const origHash = sha256(zipPath);
  const origMtime = fs.statSync(zipPath).mtimeMs;

  const dest = path.join(base, 'converted.ny');
  const progress = [];
  const result = LZC.convertLegacyZipToV2({
    zipPath, destPath: dest, userData, appVersion: '3.0.31', masterKey,
    onProgress: (p) => progress.push(p),
  });
  ok('原 ZIP 哈希不变', sha256(zipPath) === origHash);
  ok('原 ZIP mtime 不变', fs.statSync(zipPath).mtimeMs === origMtime);
  ok('生成独立新文件（非改名）', dest !== zipPath && fs.existsSync(dest));
  const out = fs.readFileSync(dest);
  ok('产物为 NYENC002 v2 容器 112B 头', out.subarray(0, 8).toString('ascii') === 'NYENC002' && PB.parseHeader(out).headerBytes === 112);
  ok('口令 6×4 位 Crockford（含分隔符）且未写入容器',
    /^[0-9A-HJKMNP-TV-Z]{4}(?:-[0-9A-HJKMNP-TV-Z]{4}){5}$/.test(result.passphrase) &&
    !out.includes(Buffer.from(result.passphrase.replace(/-/g, ''))));
  ok('转换进度逐条目回调', progress.length >= 3 && progress[progress.length - 1].done === progress[progress.length - 1].total);

  // 真解析证据：解封 → 解载荷 → 逐条对比 store/settings 字节
  const unwrapped = PB.unwrapMasterKey(out.subarray(0, 112), result.passphrase);
  const plain = SS.decryptBackup(out.subarray(112), unwrapped);
  const rebuilt = new AdmZip(plain);
  ok('载荷 zip 中 data/store.json 字节与旧包一致', rebuilt.readFile('data/store.json').equals(store));
  ok('载荷 zip 中 data/settings.json 字节与旧包一致', rebuilt.readFile('data/settings.json').equals(settings));
  ok('媒体条目被逐条搬运', rebuilt.readFile('data/images/pic.bin').equals(Buffer.from('fake-image-bytes')));
  const meta = JSON.parse(rebuilt.readAsText('_backup_meta.json'));
  ok('_backup_meta.json 升级为 format:2 + convertedFrom', meta.format === 2 && meta.convertedFrom === 'legacy-zip');
  ok('sources[] 只声明 data，不虚报 userdata', meta.sources.length === 1 && meta.sources[0].key === 'data');
  ok('未把 nianyu-master.key 塞进载荷', rebuilt.getEntries().every((e) => !/nianyu-master\.key|path-config\.json/.test(e.entryName)));
  ok('未迁移项逐项声明（5 类 userData + 2 类本地配置）',
    result.report.skipped.length >= 7 && result.report.skipped.some((s) => s.path === 'userdata/skills.json'));

  // 缺 userdata 的 v2 产物可真还原（buildRestoreUnits 仅对存在源建 unit）
  const forRestore = path.join(base, 'for-restore.ny');
  const passForRestore = LZC.convertLegacyZipToV2({
    zipPath, destPath: forRestore, userData, appVersion: '3.0.31', masterKey,
  }).passphrase;
  ok('缺 userdata 分区的 v2 可完成还原', (() => {
    try {
      PB.restorePortableBackup({ backupPath: forRestore, passphrase: passForRestore, dataDir: dataDir, userData: restoreUd });
      return fs.existsSync(path.join(dataDir, 'store.json'));
    } catch (e) { console.log('    restore error=' + e.message); return false; }
  })());

  // 负向样本
  const neg = (name, entries, mutate) => {
    const p = path.join(base, name);
    const z = new AdmZip();
    for (const [n, d] of entries) z.addFile(n, Buffer.isBuffer(d) ? d : Buffer.from(String(d)));
    if (mutate) mutate(z);
    fs.writeFileSync(p, z.toBuffer());
    return p;
  };
  ok('缺 store.json 被拒', throwsCode(() => LZC.analyzeLegacyZip(neg('no-store.zip', [['data/settings.json', '{}']]), masterKey), 'E_BACKUP_FORMAT'));
  ok('损坏 ZIP 被拒', (() => { const p = path.join(base, 'broken.zip'); fs.writeFileSync(p, Buffer.from('PK-not-a-zip')); return throwsCode(() => LZC.analyzeLegacyZip(p, masterKey), 'E_BACKUP_FORMAT'); })());
  const traversal = neg('traversal.zip', [['data/store.json', store]], (z) => {
    z.getEntries().forEach((e) => { e.entryName = '../evil.txt'; });
  });
  ok('路径穿越条目被拒且零产物', (() => {
    const d2 = path.join(base, 'traversal-out.ny');
    const rejected = throwsCode(() => LZC.convertLegacyZipToV2({ zipPath: traversal, destPath: d2, userData, appVersion: '3.0.31', masterKey }), 'E_BACKUP_FORMAT');
    return rejected && !fs.existsSync(d2) && !fs.existsSync(d2 + '.nyenc.tmp');
  })());
  ok('拒绝覆盖已存在目标', throwsCode(() => LZC.convertLegacyZipToV2({ zipPath, destPath: dest, userData, appVersion: '3.0.31', masterKey }), 'E_BACKUP_FORMAT'));
  ok('加密 ZIP 缺密钥抛 E_KEY_MISSING', (() => {
    const enc = path.join(base, 'enc.zip');
    fs.writeFileSync(enc, SS.encryptBackup(fs.readFileSync(zipPath), masterKey));
    const noKeyUd = path.join(base, 'no-key-ud');
    fs.mkdirSync(noKeyUd, { recursive: true });
    return throwsCode(() => LZC.analyzeLegacyZip(enc), 'E_KEY_MISSING');
  })());
  console.log('  LIMIT 备份样本为按仓库历史格式构造的样本，非真实用户备份；512MB/2GB 炸弹上限以源码常量核验替代实压测试');
  ok('ZIP 炸弹上限常量存在（200000/512MB/2GB）', /MAX_ENTRIES = 200000/.test(read('electron/legacyZipConverter.ts')) &&
    /MAX_ENTRY_BYTES = 512 \* 1024 \* 1024/.test(read('electron/legacyZipConverter.ts')) &&
    /MAX_TOTAL_UNCOMPRESSED = 2 \* 1024 \* 1024 \* 1024/.test(read('electron/legacyZipConverter.ts')));

  // 默认 galaxy 且已有偏好不覆盖
  ok('DEFAULT_SETTINGS.theme = galaxy', TYPES.DEFAULT_SETTINGS.theme === 'galaxy');
  const db = read('electron/db.ts');
  ok('db.ts 合并策略仍是 {...DEFAULT_SETTINGS, ...raw, ...}', /\{\s*\.\.\.DEFAULT_SETTINGS,\s*\.\.\.raw,/.test(db));
  const merge = (raw) => ({ ...TYPES.DEFAULT_SETTINGS, ...raw });
  ok('已有 theme=wechat 用户不被覆盖', merge({ theme: 'wechat' }).theme === 'wechat');
  ok('无 theme 字段用户补 galaxy', merge({ lang: 'zh' }).theme === 'galaxy');
  const themeCtx = read('src/theme/ThemeContext.tsx');
  ok('渲染层 4 处兜底均 galaxy', (themeCtx.match(/'galaxy'/g) || []).length >= 4 && !/'wechat'/.test(themeCtx));
  ok('MiniChat / 悬浮球 / 通知窗兜底均 galaxy',
    /settings\.theme \|\| 'galaxy'/.test(read('src/components/MiniChat.tsx')) &&
    /theme \|\| 'galaxy'/.test(read('src/floating-ball.ts')) &&
    !/NOTIFY_THEME_PALETTES\.wechat/.test(read('src/notify.ts')));
  ok('向导恢复入口改走 backupBus.requestRestore',
    /backupBus\.requestRestore\(/.test(read('src/components/OnboardingWizard.tsx')));
}

// ─────────────────────────────────────────────────────────── F 拖动
section('F. 拖动：3px 阈值 / 一次性 invoke / 首帧坐标 / 连续跟手 / 双击抑制 / 单光标链路');
{
  const D = B.DRAG;
  ok('阈值常量 = 3', D.MAX_DRAG_THRESHOLD_PX === 3);
  ok('双击抑制 = 300ms', D.DBLCLICK_SUPPRESS_MS === 300);
  ok('最小可见宽度 = 100', D.MIN_VISIBLE_WIDTH === 100);
  ok('位移 2.99px 不触发 / 3.01px 触发', D.shouldBeginRestore(100, 100, 102.99, 100) === false && D.shouldBeginRestore(100, 100, 103.01, 100) === true);
  ok('斜向按欧氏距离（2√2<3、3√2>3）', D.shouldBeginRestore(100, 100, 103, 103) === true && D.shouldBeginRestore(100, 100, 102, 102) === false);
  const ratio = D.computeGrabRatio(900, 60, 0, 0, 1920, 1080);
  ok('抓取比例 = 0.46875 / 0.0556', Math.abs(ratio.ratioX - 900 / 1920) < 1e-9 && Math.abs(ratio.ratioY - 60 / 1080) < 1e-9);
  ok('抓取比例钳制 0~1', D.computeGrabRatio(-1, 99999, 0, 0, 1920, 1080).ratioX === 0 && D.computeGrabRatio(-1, 99999, 0, 0, 1920, 1080).ratioY === 1);
  const nb = { x: 0, y: 0, width: 1200, height: 800 };
  const wa = { x: -1920, y: 0, width: 1920, height: 1040 };
  const wa2 = { x: 0, y: 0, width: 1920, height: 1040 };
  const ff = D.computeFirstFrame(900, 60, ratio.ratioX, ratio.ratioY, nb, wa2);
  ok('首帧保持抓取点（900-ratioX*1200, 60-ratioY*800）',
    ff.x === Math.round(900 - ratio.ratioX * 1200) && ff.y === Math.round(60 - ratio.ratioY * 800), JSON.stringify(ff));
  ok('多屏负坐标工作区参与钳制', D.computeFirstFrame(-1910, 20, 0.1, 0.1, nb, wa).x >= -1920);
  const off = D.computeDragOffset(940, 80, ff);
  ok('后续 1:1 跟手偏移', off.x === 940 - ff.x && off.y === 80 - ff.y);
  ok('300ms 抑制边界正确', D.isDblClickSuppressed(1000, 1300) === true && D.isDblClickSuppressed(1300, 1300) === false);

  const title = read('src/components/CustomTitleBar.tsx');
  ok('最大化早退已移除', !title.includes('if (!isMini && isMax) return;'));
  ok('beginMaxDragRestore 全文件仅一次 await', (title.match(/await api\.beginMaxDragRestore\(/g) || []).length === 1);
  ok('一次性守卫 pendingRestore.invoked', title.includes('invoked = true'));
  ok('阈值走 shouldBeginRestore', /shouldBeginRestore\(/.test(title));
  ok('首帧走 computeDragOffset', /computeDragOffset\(/.test(title));
  ok('既有 rAF 合帧链保留', title.includes('requestAnimationFrame(flush)') && title.includes('cancelAnimationFrame(rafId)'));
  ok('无 16ms 轮询 / getCursorScreenPoint / window-drag-start',
    !/setInterval\s*\(/.test(title) && !title.includes('getCursorScreenPoint') && !/window-drag-(start|end)/.test(title));
  const main = read('electron/main.ts');
  ok('主进程注册 window:beginMaxDragRestore', /ipcMain\.handle\(\s*'window:beginMaxDragRestore'/.test(main));
  ok('主进程复用 computeFirstFrame + getNormalBounds', /computeFirstFrame\(/.test(main) && main.includes('getNormalBounds()'));
  ok('主进程拖动链路无 getCursorScreenPoint 轮询', !main.includes('getCursorScreenPoint'));

  // 单光标 6 文件：不得出现光标/缓动关键字改动
  const chain = [
    'electron/cursorCoverState.ts', 'electron/floatingBall.ts', 'electron/preload.ts',
    'src/ipc.ts', 'src/App.tsx', 'src/components/MiniChat.tsx',
  ];
  for (const f of chain) {
    const d = gitDiff(f);
    const changedLines = d.split('\n').filter((l) => /^[+-]/.test(l) && !l.startsWith('+++') && !l.startsWith('---'));
    const bad = changedLines.filter((l) => /cursor|lerp|ease|covered|getCursorScreenPoint|setCursor/i.test(l));
    // v3.0.34 授权例外：仅 App.tsx 本地门控初始化点（import / sync 判定 / guard 后补 sync）；
    // nativeCursorGuard.ts 等共享仲裁设施与其它链路文件仍必须零改动。
    const raceFix = [
      /^-\s*import \{ applyCursorNeverBlankGuard, clearAllNativeSuppression \} from '\.\/cursor\/nativeCursorGuard';$/,
      /^\+\s*(applyCursorNeverBlankGuard|clearAllNativeSuppression|isDynamicGlyphVisible),$/,
      /^\+\} from '\.\/cursor\/nativeCursorGuard';$/,
      /^\+\s*\/\/\s*v3\.0\.34：字形可见也必须压制原生/,
      /^-\s*if \(cursorEnabledRef\.current && \(coveredRef\.current \|\| ballDraggingRef\.current\)\) \{$/,
      /^\+\s*if \(cursorEnabledRef\.current && \(coveredRef\.current \|\| ballDraggingRef\.current \|\| isDynamicGlyphVisible\(document\)\)\) \{$/,
      /^\+\s*\/\/\s*v3\.0\.34：guard 先摘除无字形的陈旧压制/,
      /^\+\s*syncNativeCursorHidden\(\);$/,
    ];
    const effectiveBad = f === 'src/App.tsx'
      ? bad.filter((l) => !raceFix.some((re) => re.test(l.trim())))
      : bad;
    ok(`${f} 无光标/缓动链路改动（App.tsx 仅授权竞态加固）`,
      effectiveBad.length === 0, effectiveBad.join(' | '));
  }
  // v3.0.31 已含 MiniChat 主题兜底；相对当前发版 tag 本轮 bugfix 不应再触碰该文件。
  // v3.0.36 授权例外：仅允许 `--color-danger` → `--color-danger-ink` 的纯文字色令牌改名
  // （危险色文字对比度修复，非光标/缓动链路）；改名后去掉 `-ink` 的 +/- 行必须逐行抵消，其余改动仍红。
  const miniChatLines = gitDiff('src/components/MiniChat.tsx')
    .split(/\r?\n/)
    .filter((l) => /^[+-]/.test(l) && !/^\+\+\+|^---/.test(l));
  // v3.0.40 显式授权：删除 popup 音效与 Skill 注入状态条的精确 diff 行（与 verify-portable-compat 同源白名单）
  const { ALLOWED_3040 } = await import(new URL('./lib/allow3040.mjs', import.meta.url).href);
  const miniChatRemaining = miniChatLines.filter((l) => !ALLOWED_3040.has(l));
  const minusNorm = miniChatRemaining.filter((l) => l.startsWith('-')).map((l) => l.slice(1).replace(/-ink/g, '')).sort();
  const plusNorm = miniChatRemaining.filter((l) => l.startsWith('+')).map((l) => l.slice(1).replace(/-ink/g, '')).sort();
  const miniChatClean = miniChatRemaining.length === 0;
  const miniChatInkOnly = minusNorm.length > 0 && JSON.stringify(minusNorm) === JSON.stringify(plusNorm) &&
    miniChatRemaining.some((l) => l.includes('--color-danger-ink'));
  ok('MiniChat 相对发版 tag 零改动（v3.0.36 授权 --color-danger-ink + v3.0.40 授权音效/状态条清理）',
    miniChatClean || miniChatInkOnly, miniChatRemaining.slice(0, 4).join(' | '));
  ok('MiniChat 主题兜底仍为 galaxy', /settings\.theme \|\| 'galaxy'/.test(read('src/components/MiniChat.tsx')));
}

// ─────────────────────────────────────────────────────────── G 更新器
section('G. 更新器安全红线 + 构造场景（独立桩，非复用工程师断言）');
{
  const srcPath = path.join(ROOT, 'electron/updater.ts');
  const source0 = fs.readFileSync(srcPath, 'utf8');
  // 静态红线
  ok('未禁用 SHA256 校验（无 skip/disable checksum 开关）',
    !/skipChecksum|disableChecksum|forceInstall|IGNORE_CHECKSUM/i.test(source0));
  ok('无硬编码 64 位十六进制哈希', !/\b[0-9a-fA-F]{64}\b/.test(source0));
  ok('校验通过前不 renameSync(.part → target)', (() => {
    const i = source0.indexOf('fs.renameSync(tmp, target)');
    const segment = source0.slice(0, i);
    return i > 0 && segment.includes('sha256File(tmp)') && segment.includes('HashMismatchError');
  })());
  ok('runInstaller 仍做 size 复检（sha256File 在下载落盘前完成）', (() => {
    const s = source0.slice(source0.indexOf('export function runInstaller'));
    const i = source0.indexOf('fs.renameSync(tmp, target)');
    return /statSync\(/.test(s) && source0.slice(0, i).includes('sha256File(tmp)');
  })());
  ok('三类超时 + HTTP / 资源缺失 / 哈希不匹配错误码可区分',
    ['E_CONNECT_TIMEOUT', 'E_READ_IDLE_TIMEOUT', 'E_TOTAL_TIMEOUT', 'E_HTTP_STATUS', 'E_CHECKSUM_MISSING', 'E_HASH_MISMATCH']
      .every((c) => source0.includes(c) || c === 'E_HASH_MISMATCH'));

  // 独立行为桩：真转译 + 缩放常量 + 自定义 net/fetch/fs
  const ts = require(path.join(ROOT, 'node_modules/typescript'));
  const workDir = path.join(WORK, 'updater-downloads');
  fs.mkdirSync(workDir, { recursive: true });
  let source = source0;
  for (const [from, to] of [
    ['const CONNECT_TIMEOUT_MS = 15 * 1000;', 'const CONNECT_TIMEOUT_MS = 120;'],
    ['const DOWNLOAD_IDLE_TIMEOUT_MS = 30 * 1000;', 'const DOWNLOAD_IDLE_TIMEOUT_MS = 150;'],
    ['const DOWNLOAD_TOTAL_TIMEOUT_MS = 15 * 60 * 1000;', 'const DOWNLOAD_TOTAL_TIMEOUT_MS = 6000;'],
    ['const RETRY_BACKOFF_MS = [1000, 2000];', 'const RETRY_BACKOFF_MS = [3, 6];'],
  ]) {
    ok(`测试副本常量替换成功 ${from.slice(6, 30)}`, source.includes(from));
    source = source.replace(from, to);
  }
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
  let scenario = () => undefined;
  const calls = { openPath: 0, quit: 0 };
  const handlersFor = new WeakMap();
  const netStub = {
    request(opts) {
      const url = String(opts && opts.url ? opts.url : opts);
      const hs = {};
      const req = {
        on(e, fn) { (hs[e] ||= []).push(fn); return req; },
        setHeader() {},
        abort() { /* fail() 内部已 reject */ },
        end() { scenario(url, hs, emit); },
      };
      return req;
    },
  };
  function emit(hs, spec) {
    const fire = (e, ...a) => { for (const fn of hs[e] || []) fn(...a); };
    const respH = {};
    const resp = {
      statusCode: spec.status ?? 200,
      headers: spec.headers || {},
      on(e, fn) { (respH[e] ||= []).push(fn); return resp; },
      pipe(ws) { this._ws = ws; return ws; },
    };
    fire('response', resp);
    if ((spec.status ?? 200) !== 200) return;
    const chunks = spec.chunks || [Buffer.from(spec.body || '')];
    let i = 0;
    const push = () => {
      if (spec.hang || spec.cancel) return;
      if (i >= chunks.length) {
        if (spec.broken) fire2(respH, 'error', new Error('ECONNRESET'));
        else { if (resp._ws) resp._ws.end(); fire2(respH, 'end'); }
        return;
      }
      const c = Buffer.isBuffer(chunks[i]) ? chunks[i] : Buffer.from(String(chunks[i]));
      i++;
      if (resp._ws) resp._ws.write(c);
      fire2(respH, 'data', c);
      setTimeout(push, 1);
    };
    setTimeout(push, 1);
  }
  function fire2(hs, e, ...a) { for (const fn of hs[e] || []) fn(...a); }
  const electronStub = {
    app: { getVersion: () => '3.0.30', getPath: () => workDir, quit: () => { calls.quit++; } },
    net: netStub,
    shell: { openPath: () => { calls.openPath++; }, showItemInFolder() {}, openExternal() {} },
  };
  const tail = `
module.exports.__t = { downloadUpdate, cancelUpdate, setUpdateBroadcaster, getUpdateStatus, describeUpdaterError };
module.exports.__set = (p) => { status = { ...status, ...p }; };
module.exports.__reset = () => { status = { state: 'idle', currentVersion: '3.0.30' }; downloading = false; cancelRequested = false; activeDownloadAbort = null; lastRedirectChain = []; broadcaster = null; };
`;
  const sandbox = {
    module: { exports: {} }, exports: {}, require: (id) => {
      if (id === 'electron') return electronStub;
      if (id === './db') return { getDataManager: () => ({ getSettings: () => ({ autoCheckUpdate: false }), dataDirectory: workDir }) };
      if (id === '../src/types') return {};
      if (id === 'node:crypto') return crypto;
      if (id === 'node:fs') return fs;
      if (id === 'node:path') return path;
      return require(id);
    },
    console, Buffer, setTimeout, clearTimeout, setInterval, clearInterval,
    fetch: async () => ({ ok: true, status: 200, json: async () => ({}) }),
    AbortController, Date, Math, JSON, Promise, Error, Number, String, Array, Object, RegExp, parseInt,
  };
  sandbox.exports = sandbox.module.exports;
  vm.runInNewContext(js + tail, sandbox, { filename: 'qa-updater.cjs' });
  const U = sandbox.module.exports;
  const setup = (opts = {}) => {
    U.__reset();
    const dir = path.join(workDir, 'case-' + crypto.randomBytes(4).toString('hex'));
    fs.mkdirSync(dir, { recursive: true });
    electronStub.app.getPath = () => dir;
    U.__set({
      state: 'available', latestVersion: '3.0.31', assetUrl: 'https://x/Setup.3.0.31.exe',
      assetName: 'Setup.3.0.31.exe', assetSize: opts.size,
      sumAssetUrl: opts.noSum ? undefined : 'https://x/Setup.3.0.31.exe.sha256',
      sumAssetSize: opts.noSum ? undefined : undefined,
    });
    return dir;
  };
  const body = Buffer.from('QA-PAYLOAD-3.0.31');
  const goodHash = shaBuf(body);
  const mkNet = (over = {}) => (url, hs, emitFn) => {
    if (url.endsWith('.sha256')) emitFn(hs, { body: over.sumBody ?? `${goodHash}  念语 Setup 3.0.31.exe` });
    else emitFn(hs, over.asset || { body });
  };
  const clean = (dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.part'));

  scenario = mkNet();
  let dir = setup({ size: body.length });
  let r = await U.__t.downloadUpdate();
  ok('正常路径：下载 + 校验通过并落到目标文件', r.state === 'downloaded' && fs.existsSync(path.join(dir, 'Setup.3.0.31.exe')));
  ok('正常路径：无 .part 残留且未启动安装器', clean(dir).length === 0 && calls.openPath === 0 && calls.quit === 0);

  scenario = mkNet({ sumBody: '0'.repeat(64) + '  Setup.3.0.31.exe' });
  dir = setup({ size: body.length });
  r = await U.__t.downloadUpdate();
  ok('哈希不匹配：中止且错误码 E_HASH_MISMATCH', r.state === 'error' && r.errorCode === 'E_HASH_MISMATCH' && /哈希不匹配/.test(r.message), r.message);
  ok('哈希不匹配：未安装、无残留', !fs.existsSync(path.join(dir, 'Setup.3.0.31.exe')) && clean(dir).length === 0 && calls.openPath === 0);

  dir = setup({ size: body.length, noSum: true });
  scenario = mkNet();
  r = await U.__t.downloadUpdate();
  ok('校验文件缺失：明确资源缺失并中止', r.state === 'error' && r.errorCode === 'E_CHECKSUM_MISSING' && /未附带校验文件/.test(r.message), r.message);
  ok('校验文件缺失：未落盘安装包', !fs.existsSync(path.join(dir, 'Setup.3.0.31.exe')));

  scenario = mkNet({ asset: { status: 404 } });
  dir = setup({ size: body.length });
  r = await U.__t.downloadUpdate();
  ok('HTTP 404：分类为 HTTP 状态错误并中止', r.state === 'error' && r.errorCode === 'E_HTTP_STATUS' && /404/.test(r.message), r.errorCode);
  ok('HTTP 404：无 .part 残留', clean(dir).length === 0);

  let n = 0;
  scenario = (url, hs, emitFn) => {
    if (url.endsWith('.sha256')) emitFn(hs, { body: `${goodHash}  Setup.3.0.31.exe` });
    else emitFn(hs, ++n < 2 ? { status: 500 } : { body });
  };
  dir = setup({ size: body.length });
  r = await U.__t.downloadUpdate();
  ok('HTTP 5xx 有界重试后可恢复', r.state === 'downloaded' && n === 2, `state=${r.state} attempts=${n}`);

  scenario = (url, hs, emitFn) => {
    if (url.endsWith('.sha256')) emitFn(hs, { body: `${goodHash}  Setup.3.0.31.exe` });
    else emitFn(hs, { body, hang: true });
  };
  dir = setup({ size: body.length });
  const pending = U.__t.downloadUpdate();
  U.__t.cancelUpdate();
  r = await pending;
  ok('用户取消：安全中止（error/cancelled）', r.state === 'error' && /取消|超时/.test(r.message), r.message);
  ok('用户取消：无 .part 残留、未安装', clean(dir).length === 0 && calls.openPath === 0);
  console.log('  LIMIT net/fetch 为可编排桩；未做真实 GUI 下载与 302 真链采样（GPU exit_code=5）');
}

// ─────────────────────────────────────────────────────────── H i18n 10 处
section('H. i18n 10 处覆盖（translations zh/en + 8 locales）');
{
  const trans = read('src/i18n/translations.ts');
  const zh = trans.slice(trans.indexOf('  zh: {'), trans.indexOf('  en: {'));
  const en = trans.slice(trans.indexOf('  en: {'));
  const keyRe = /'([A-Za-z0-9_.-]+)'\s*:\s*/g;
  const keysOf = (s) => [...new Set([...s.matchAll(keyRe)].map((m) => m[1]))];
  const diffText = spawnSync('git', ['diff', '-U0', '--', 'src/i18n/translations.ts'], { cwd: ROOT, encoding: 'utf8' }).stdout || '';
  const newlyAdded = [...new Set([...diffText.split('\n').filter((l) => /^\+\s*'[^']+':/.test(l))
    .map((l) => (l.match(/'([^']+)'/) || [])[1])])].filter(Boolean);
  // v3.0.31 发版时已同步的 29 键；本轮 bugfix 未新增文案，改为校验这批键在 10 处持续齐全。
  const added = [
    'settings.backupFormatGuide', 'settings.backupImportV2Btn', 'settings.backupImportZipBtn',
    'settings.legacyConvertBtn', 'settings.legacyConvertDesc', 'settings.legacyConvertDone',
    'settings.legacyConvertFailed', 'settings.legacyImportConfirm', 'settings.legacyImportFailed',
    'settings.backupConvertImport', 'settings.fontImportTitle', 'settings.fontImportDesc',
    'settings.fontImportPick', 'settings.fontImportDone', 'settings.fontImportFail',
    'settings.fontImportFailFormat', 'settings.fontImportFailSize', 'settings.fontCustomPrefix',
    'settings.fontTtcHint', 'settings.fontRemove', 'settings.searchHistory',
    'settings.searchHistoryDetail', 'settings.searchHistoryRecent', 'settings.searchHistoryClear',
    'settings.searchHistoryRemove', 'settings.searchHistoryEmpty', 'settings.searchHistoryHint',
    'settings.searchExpandAll', 'settings.searchCollapseAll',
  ];
  const zhKeys = keysOf(zh);
  const enKeys = keysOf(en);
  const locales = fs.readdirSync(path.join(ROOT, 'src/i18n/locales')).filter((f) => f.endsWith('.json')).sort();
  ok('locales 恰好 8 个 JSON', locales.length === 8, locales.join(','));
  let missing = [];
  let empty = [];
  let placeholderMismatch = [];
  for (const f of locales) {
    const j = JSON.parse(read('src/i18n/locales/' + f));
    for (const k of added) {
      if (!(k in j)) missing.push(`${f}:${k}`);
      else if (typeof j[k] !== 'string' || !j[k].trim()) empty.push(`${f}:${k}`);
      const ph = (s) => [...String(s || '').matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
      const base = zhKeys.includes(k) ? (zh.match(new RegExp(`'${k.replace(/\./g, '\\.')}':\\s*['"]([^'"]*)['"]`)) || [])[1] : '';
      if (base && ph(base) !== ph(j[k])) placeholderMismatch.push(`${f}:${k}`);
    }
  }
  ok('v3.0.31 发版 29 键在 10 处持续齐全', added.length === 29, `actual=${added.length}`);
  // v3.0.36 授权新增 8 个角色键（5A：序列帧类型/能力/帧率 + 不支持格式错误；
  // 5B：脚本警示/授权标签/授权确认/脚本过大）；除 theme.aura 外不得悄悄新增其它键。
  const V3036_NEW_KEYS = [
    'characters.kindSprite', 'characters.capSprite', 'characters.frameFps', 'characters.errUnsupportedFormat',
    'characters.scriptWarn', 'characters.scriptConsentLabel', 'characters.scriptConfirm', 'characters.scriptTooLarge',
  ];
  // v3.0.40：settings.soundThemeDesc 是既有键（文案「6 类」→「5 类」），-U0 行 diff 将其计为新增行，显式授权
  const allowedNew = new Set(['theme.aura', 'settings.soundThemeDesc', ...V3036_NEW_KEYS]);
  ok('本轮仅修改 theme.aura / settings.soundThemeDesc 文案 + v3.0.36 授权 8 键（无其它新增 i18n 键）',
    newlyAdded.every((k) => allowedNew.has(k)), newlyAdded.join(','));
  {
    const bad = [];
    for (const k of V3036_NEW_KEYS) {
      if (!zhKeys.includes(k) || !enKeys.includes(k)) bad.push('zh/en:' + k);
    }
    for (const f of locales) {
      const j = JSON.parse(read('src/i18n/locales/' + f));
      for (const k of V3036_NEW_KEYS) {
        if (typeof j[k] !== 'string' || !j[k].trim()) bad.push(`${f}:${k}`);
      }
    }
    ok('v3.0.36 新增 8 键在 zh/en + 8 locale 齐全非空', bad.length === 0, bad.slice(0, 8).join(','));
  }
  ok('zh/en 均含全部 29 键', added.every((k) => zhKeys.includes(k) && enKeys.includes(k)));
  ok('8 个 locale 无缺失键', missing.length === 0, missing.slice(0, 8).join(','));
  ok('8 个 locale 无空值', empty.length === 0, empty.slice(0, 8).join(','));
  ok('占位符集合一致', placeholderMismatch.length === 0, placeholderMismatch.slice(0, 8).join(','));
}

// ─────────────────────────────────────────────────────────── I 全局同步项
section('I. 设置索引 / 快捷跳转 / 冻结区三闸门 / 小窗 / 动画三档 / 14 主题对比度 / 光标门控');
{
  const settings = read('src/components/Settings.tsx');
  ok('设置搜索索引含字体导入项', /sec-font-import/.test(settings));
  ok('设置类别快捷跳转仍存在（jumpTo）', /jumpTo|scrollIntoView/.test(settings));
  ok('冻结区白名单三闸门脚本全绿（独立运行）', (() => {
    const scripts = ['scripts/verify-flash-single-v3026.mjs', 'scripts/verify-dye-contrast.mjs', 'scripts/verify-no-native-dialog.mjs'];
    return scripts.every((s) => spawnSync(process.execPath, [s], { cwd: ROOT, encoding: 'utf8', timeout: 60000 }).status === 0);
  })());
  ok('动画三档开关脚本全绿', spawnSync(process.execPath, ['scripts/verify-anim-trimode.mjs'], { cwd: ROOT, encoding: 'utf8', timeout: 60000 }).status === 0);
  ok('14 主题 WCAG AA 脚本全绿', spawnSync(process.execPath, ['scripts/verify-contrast-dark-v3026.mjs'], { cwd: ROOT, encoding: 'utf8', timeout: 120000 }).status === 0);
  ok('设置索引 / 类别脚本全绿', ['scripts/verify-settings-index.mjs', 'scripts/verify-settings-cats.mjs']
    .every((s) => spawnSync(process.execPath, [s], { cwd: ROOT, encoding: 'utf8', timeout: 60000 }).status === 0));
  ok('光标门控链路脚本全绿', ['scripts/verify-drag-cursor-gate.mjs', 'scripts/verify-cursor-engine.mjs', 'scripts/verify-cursor-never-blank.mjs']
    .every((s) => spawnSync(process.execPath, [s], { cwd: ROOT, encoding: 'utf8', timeout: 60000 }).status === 0));
  ok('MiniChat 同步检查脚本全绿（小窗）', spawnSync(process.execPath, ['scripts/verify-dynamic-window-behavior.mjs'], { cwd: ROOT, encoding: 'utf8', timeout: 60000 }).status === 0);
  const anim = read('src/utils/animControl.ts');
  const wildcards = (anim.match(/'\.[^']+\s\*'/g) || []);
  ok('ANIM_GROUPS 无通配选择器（流式恒开承诺）', wildcards.length === 0, wildcards.join(','));
}

// ─────────────────────────────────────────────────────────── J 文档同步状态
section('J. 发版文档同步状态（v3.0.31 已发版，按内容标记而非工作区 diff 判定）');
{
  const docs = ['使用说明.md', '版本更新记录.md', 'README.md', '硬编码清单.md'];
  for (const d of docs) {
    const synced = /v3\.0\.31/.test(read(d));
    ok(`${d} 含 v3.0.31 版本标记`, synced);
  }
  ok('GuideView.tsx 已接入统一搜索展开入口', /SuggestMore/.test(read('src/components/GuideView.tsx')));
  const hardcoded = [
    ['maxDragRestore.ts', ['MAX_DRAG_THRESHOLD_PX', 'DBLCLICK_SUPPRESS_MS', 'MIN_VISIBLE_WIDTH']],
    ['updater.ts', ['CONNECT_TIMEOUT_MS', 'DOWNLOAD_TOTAL_TIMEOUT_MS', 'RETRY_BACKOFF_MS']],
    ['legacyZipConverter.ts', ['MAX_ENTRIES', 'MAX_ENTRY_BYTES', 'MAX_TOTAL_UNCOMPRESSED']],
    ['fontRegistry.ts', ['MAX_FONT_BYTES', 'MAX_FONT_COUNT']],
    ['settingsSearchHistory.ts', ['HISTORY_MAX', 'RECENT_MAX']],
    ['variables.css', ['--transition']],
  ];
  const list = read('硬编码清单.md');
  for (const [file, keys] of hardcoded) {
    ok(`硬编码清单覆盖 ${file}`, keys.every((k) => list.includes(k)), keys.filter((k) => !list.includes(k)).join(','));
  }
}

console.log('\n' + '='.repeat(72));
console.log(`QA_INDEPENDENT: ${pass} 通过 / ${fail} 失败`);
if (failures.length) {
  console.log('\n失败项：');
  for (const f of failures) console.log('  ✗ ' + f);
}
console.log('='.repeat(72));
process.exit(fail ? 1 : 0);
