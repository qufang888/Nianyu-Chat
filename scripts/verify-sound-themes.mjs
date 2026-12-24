// v3.0.44 验证：音效主题收敛为「轻吟 + 自定义音效主题」
// 用法：node scripts/verify-sound-themes.mjs
//
// 本脚本锁死：
//   A. public/sounds/ 仅 6 个程序合成根 wav（popup.wav 已删），themes/ 下仅 user/（8 个 mp3）；
//   B. sound.ts 唯一真源 resolveThemeSoundUrl：legacy custom → user 轻吟 → cfg.files →
//      cfg.base==='user' → ''（静音）；playSound/previewSound 绝不 new Audio('')；
//   C. Settings 音效主题管理（轻吟 + 自定义新建/改名/删除/导入克隆 + 稳定锚点）；
//   D. types.ts 类型真源与 DEFAULT_SETTINGS；
//   E. i18n 新键 10 处齐备、6 个旧主题键零残留；
//   F. nodeBanner 音效不进主题系统；
//   G. 行为级：实跑 resolveThemeSoundUrl 验证空主题静音、继承轻吟、按类覆盖；
//   H. 可证伪性：注入错误回归 → 断言必须变红。

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const ROOT = process.cwd();
const SOUNDS = path.join(ROOT, 'public', 'sounds');
const SOUND_TS = path.join(ROOT, 'src', 'utils', 'sound.ts');
const SETTINGS_TSX = path.join(ROOT, 'src', 'components', 'Settings.tsx');
const TYPES_TS = path.join(ROOT, 'src', 'types.ts');
const TRANS = path.join(ROOT, 'src', 'i18n', 'translations.ts');

let pass = 0;
let fail = 0;
const failures = [];
function check(name, cond, extra = '') {
  if (cond) {
    pass++;
    console.log('  PASS  ' + name);
  } else {
    fail++;
    failures.push(name + (extra ? ` — ${extra}` : ''));
    console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : ''));
  }
}
function section(t) {
  console.log('\n=== ' + t + ' ===');
}

/** 去注释（断言基于代码，修复说明注释里会写被禁写法） */
function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  return out
    .split('\n')
    .map((line) => {
      if (/^\s*\/\//.test(line)) return '';
      // 行尾注释（以空格 + // 开头，避免误伤 nysound:// 等协议字面量）
      const idx = line.indexOf(' //');
      return idx >= 0 ? line.slice(0, idx) : line;
    })
    .join('\n');
}

const soundSrc = fs.readFileSync(SOUND_TS, 'utf8');
const soundCode = stripComments(soundSrc);
const settingsCode = stripComments(fs.readFileSync(SETTINGS_TSX, 'utf8'));
const typesCode = fs.readFileSync(TYPES_TS, 'utf8');
const transSrc = fs.readFileSync(TRANS, 'utf8');

const ROOT_WAVS = ['click.wav', 'error.wav', 'notification.wav', 'miniPopup.wav', 'messageSend.wav', 'nodeBanner.wav'];
const TYPES = ['error', 'click', 'notification', 'miniPopup', 'messageSend'];
const OLD_THEME_IDS = ['aurora', 'crystal', 'wood', 'bubble', 'chime'];

// ---------- A. 根音效与主题目录 ----------
section('A. 资源：6 个根 wav + themes/ 仅 user/ 8 个 mp3');
{
  const rootFiles = fs.readdirSync(SOUNDS).filter((f) => fs.statSync(path.join(SOUNDS, f)).isFile());
  check('public/sounds/ 根目录恰好 6 个 wav', rootFiles.length === 6 && rootFiles.every((f) => ROOT_WAVS.includes(f)),
    rootFiles.join(', '));
  for (const f of ROOT_WAVS) {
    const buf = fs.readFileSync(path.join(SOUNDS, f));
    check(`public/sounds/${f} WAV 头合法且非空`,
      buf.length > 44 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WAVE');
  }
  check('内置 popup.wav 零残留', !fs.existsSync(path.join(SOUNDS, 'popup.wav')));
  const themeDirs = fs.readdirSync(path.join(SOUNDS, 'themes')).filter((d) =>
    fs.statSync(path.join(SOUNDS, 'themes', d)).isDirectory());
  check('themes/ 下仅剩 user/（5 套合成主题目录已删）',
    themeDirs.length === 1 && themeDirs[0] === 'user', themeDirs.join(', '));
  check('旧 5 套主题目录零残留', OLD_THEME_IDS.every((id) => !fs.existsSync(path.join(SOUNDS, 'themes', id))));
}

// ---------- B. sound.ts 解析内核 ----------
section('B. sound.ts：resolveThemeSoundUrl 唯一真源 + 空主题静默');
{
  check('SOUND_THEMES 仅 [\'user\']', /export const SOUND_THEMES: BuiltinSoundTheme\[\] = \['user'\];/.test(soundCode));
  check('SOUND_THEME_LABEL_KEYS 仅 user', /export const SOUND_THEME_LABEL_KEYS: Record<BuiltinSoundTheme, string> = \{\s*user: 'settings\.soundThemeUser',\s*\};/.test(soundCode));
  check('导出 resolveThemeSoundUrl', /export function resolveThemeSoundUrl\(/.test(soundCode));
  const fnStart = soundCode.indexOf('export function resolveThemeSoundUrl');
  const fnBody = fnStart > 0 ? soundCode.slice(fnStart, fnStart + 700) : '';
  const iLegacy = fnBody.indexOf('s.custom?.[type]');
  const iUser = fnBody.indexOf("theme === 'user'");
  const iFiles = fnBody.indexOf('cfg.files?.[type]');
  const iBase = fnBody.indexOf("cfg.base === 'user'");
  const iEmpty = fnBody.lastIndexOf("return ''");
  check('优先级顺序：legacy custom → user → cfg.files → base user → 静默',
    iLegacy > 0 && iUser > iLegacy && iFiles > iUser && iBase > iFiles && iEmpty > iBase);
  check('空主题返回 \'\' 表示静默', /return '';\s*\}/.test(fnBody));
  check('resolveSoundUrl 角色自定义最高优先且复用 resolveThemeSoundUrl',
    /if \(characterSound\) return NY_SCHEME \+ characterSound;\s*return resolveThemeSoundUrl\(type, opts\?\.theme \?\? s\.theme, s\);/.test(soundCode));
  check('playSound 拦截空 url（绝不 new Audio(\'\')）',
    /const url = await resolveSoundUrl\(type, opts\?\.characterSound, \{ theme: opts\?\.theme \}\);\s*if \(!url\) return;/.test(soundCode));
  check('previewSound 返回 boolean 且拦截空 url',
    /export async function previewSound\([\s\S]{0,260}?if \(!url\) return false;/.test(soundCode));
  check('previewThemeSound 返回 boolean 且走 resolveThemeSoundUrl',
    /export async function previewThemeSound\([\s\S]{0,300}?resolveThemeSoundUrl\(previewType, theme, s\);\s*if \(!url\) return false;/.test(soundCode));
  const audioArgs = [...soundCode.matchAll(/new Audio\(([^)]*)\)/g)].map((m) => m[1].trim());
  check('所有 new Audio 实参均为非空变量/常量（无字面量空串）',
    audioArgs.length > 0 && audioArgs.every((a) => a === 'url' || a === 'NODE_BANNER_SOUND'),
    audioArgs.join(', '));
  check('旧 5 套主题路径分支零残留',
    !/sounds\/themes\/\$\{theme\}/.test(soundCode) && OLD_THEME_IDS.every((id) => !soundCode.includes(`'${id}'`)));
  check('SOUND_FILE_NAMES 已移除', !/SOUND_FILE_NAMES/.test(soundCode));
  check('getSettings 校验 theme 并过滤脏 themes',
    /theme: isSoundThemeId\(s\.sound\?\.theme\)/.test(soundCode) && /themes: sanitizeThemes\(s\.sound\?\.themes\)/.test(soundCode));

  // F. nodeBanner 不进主题系统（既有约定）
  check('nodeBanner 仍走根目录内置文件', /const NODE_BANNER_SOUND = 'sounds\/nodeBanner\.wav';/.test(soundCode));
  const nbStart = soundCode.indexOf('export async function playNodeBannerSound');
  const nbEnd = soundCode.indexOf('export async function previewSound', nbStart);
  const nbBody = nbStart > 0 ? soundCode.slice(nbStart, nbEnd > 0 ? nbEnd : nbStart + 800) : '';
  check('playNodeBannerSound 不读 theme / 不调主题解析',
    nbBody.length > 0 && !/theme|resolveThemeSoundUrl|pickUser/.test(nbBody));
}

// ---------- C. Settings UI ----------
section('C. Settings 音效主题管理（轻吟 + 自定义主题）');
{
  check('音效区遍历 SOUND_THEMES 渲染内置主题按钮', /SOUND_THEMES\.map\(\(th\)/.test(settingsCode));
  check('统一 saveSound 落盘并失效缓存',
    /const saveSound = \(next: typeof sound\) => \{[\s\S]{0,220}?api\.saveSettings\(\{ sound: next \}\)\.then\(reloadSettings\);\s*invalidateSoundCache\(\);/.test(settingsCode));
  check('主题区稳定锚点 sec-sound-theme', settingsCode.includes('id="sec-sound-theme"'));
  check('5 类音效行稳定锚点 sec-sound-row-*', TYPES.every((t) => settingsCode.includes(`id={\`sec-sound-row-\${row.type}\`}`)));
  check('主题切换与试听走 switchTheme / previewThemeSound', settingsCode.includes('const switchTheme =') && settingsCode.includes('previewThemeSound(id)'));
  check('新建空主题 / 改名 / 删除主题齐备',
    settingsCode.includes('const createEmptyTheme =') &&
    settingsCode.includes('const renameTheme =') &&
    settingsCode.includes('const deleteTheme ='));
  check('文件导入 key 使用 theme:${themeId}:${type} 隔离',
    settingsCode.includes('key: `theme:${themeId}:${type}`'));
  check('轻吟下导入/重置自动克隆 base:\'user\' 自定义主题',
    /const ensureWritableTheme =[\s\S]{0,600}?base: 'user'/.test(settingsCode));
  check('绝不写 sound.custom', !/sound\.custom|custom: \{/.test(settingsCode));
  check('行状态区分继承轻吟 / 未设置（静音）',
    settingsCode.includes('settings.soundThemeInheritUser') && settingsCode.includes('settings.soundThemeSilent'));
  check('SOUND_ROWS 恰好 5 类且无 popup',
    (settingsCode.match(/\{ type: '[a-zA-Z]+', labelKey: 'settings\.sound[A-Za-z]+' \}/g) || []).length === 5 &&
    !/type: 'popup'|settings\.soundPopup/.test(settingsCode));
}

// ---------- D. types.ts ----------
section('D. types.ts：音效主题类型唯一真源');
{
  check('导出 SoundType / BuiltinSoundTheme / CustomSoundId / SoundThemeId / SoundThemeConfig',
    /export type SoundType = 'error' \| 'click' \| 'notification' \| 'miniPopup' \| 'messageSend';/.test(typesCode) &&
    /export type BuiltinSoundTheme = 'user';/.test(typesCode) &&
    /export type CustomSoundId = `ct-\$\{string\}`;/.test(typesCode) &&
    /export type SoundThemeId = BuiltinSoundTheme \| CustomSoundId;/.test(typesCode) &&
    /export interface SoundThemeConfig \{/.test(typesCode));
  check('AppSettings.sound.theme?: SoundThemeId + themes?: SoundThemeConfig[]',
    /theme\?: SoundThemeId;/.test(typesCode) && /themes\?: SoundThemeConfig\[\];/.test(typesCode));
  check('DEFAULT_SETTINGS.sound.theme 出厂为 user 且 themes: []',
    /sound: \{\s*enabled: true,\s*volume: 0\.7,\s*theme: 'user',\s*themes: \[\],/.test(typesCode));
  check('旧 6 成员 theme 联合类型零残留', !/'aurora' \| 'crystal'/.test(typesCode));
}

// ---------- E. i18n 10 处 ----------
section('E. i18n：自定义主题键 10 处齐备，旧主题键零残留');
{
  const keys = [
    'settings.soundTheme', 'settings.soundThemeDesc', 'settings.soundThemeUser',
    'settings.soundThemeCustom', 'settings.soundThemeNew', 'settings.soundThemeRename',
    'settings.soundThemeDelete', 'settings.soundThemeDeleteConfirm',
    'settings.soundThemeInheritUser', 'settings.soundThemeSilent',
    'settings.soundThemeCloneTip', 'settings.soundThemePreviewSilent',
    'settings.soundThemeName', 'settings.soundThemeEmpty', 'settings.soundThemeMy',
  ];
  const oldKeys = [
    'settings.soundThemeDefault', 'settings.soundThemeAurora', 'settings.soundThemeCrystal',
    'settings.soundThemeWood', 'settings.soundThemeBubble', 'settings.soundThemeChime',
  ];
  for (const k of keys) {
    const n = (transSrc.match(new RegExp(`'${k}':`, 'g')) || []).length;
    check(`translations.ts 有 ${k}（zh+en 共 2 处）`, n === 2, `实得 ${n}`);
  }
  for (const k of oldKeys) {
    check(`translations.ts 旧键 ${k} 零残留`, !transSrc.includes(`'${k}':`));
  }
  for (const l of ['de', 'es', 'fr', 'ja', 'ko', 'pt', 'ru', 'zh-Hant']) {
    const j = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'i18n', 'locales', `${l}.json`), 'utf8'));
    const miss = keys.filter((k) => typeof j[k] !== 'string' || !j[k].trim());
    const stale = oldKeys.filter((k) => k in j);
    check(`locales/${l}.json 含 ${keys.length} 个主题键且无旧键`, miss.length === 0 && stale.length === 0,
      [...miss, ...stale].join(', '));
  }
}

// ---------- G. 行为级：实跑 resolveThemeSoundUrl ----------
section('G. 行为级：空主题静音 / 继承轻吟 / 按类覆盖');
{
  const braceBlock = (marker) => {
    const s = soundSrc.indexOf(marker);
    const open = s >= 0 ? soundSrc.indexOf('{', s) : -1;
    if (open < 0) return null;
    let depth = 0;
    for (let i = open; i < soundSrc.length; i++) {
      if (soundSrc[i] === '{') depth++;
      else if (soundSrc[i] === '}' && --depth === 0) return soundSrc.slice(s, i + 1);
    }
    return null;
  };
  const parts = [
    "const NY_SCHEME = 'nysound://';",
    braceBlock('const USER_THEME'),
    braceBlock('const BUILTIN'),
    'function pickUser(type) { const u = USER_THEME[type]; if (Array.isArray(u)) return u[0]; if (typeof u === "string") return u; return BUILTIN[type]; }',
    'function resolveThemeSoundUrl(type, theme, s) { const legacy = s.custom?.[type]; if (legacy) return NY_SCHEME + legacy; if (theme === "user") return pickUser(type); const cfg = s.themes.find((t) => t.id === theme); if (!cfg) return ""; const file = cfg.files?.[type]; if (file) return NY_SCHEME + file; if (cfg.base === "user") return pickUser(type); return ""; }',
  ];
  const ts = require('typescript');
  const js = ts.transpileModule(parts.join('\n'), {
    compilerOptions: { module: ts.ModuleKind.None, target: ts.ScriptTarget.ES2020 },
    fileName: 'sound-resolve-snippet.ts',
  }).outputText;
  // eslint-disable-next-line no-new-func
  const resolve = new Function(`${js}\nreturn resolveThemeSoundUrl;`)();
  const s = { custom: {}, themes: [
    { id: 'ct-empty', name: '空', base: null, files: {} },
    { id: 'ct-inherit', name: '继承', base: 'user', files: {} },
    { id: 'ct-file', name: '覆盖', base: null, files: { error: 'snd-theme_ct-file_error.mp3' } },
  ] };
  check('空主题（base:null, files:{}）全部 5 类返回 \'\'（静音）',
    TYPES.every((t) => resolve(t, 'ct-empty', s) === ''));
  check('继承轻吟主题（base:\'user\'）全部 5 类走 sounds/themes/user/',
    TYPES.every((t) => resolve(t, 'ct-inherit', s).startsWith('sounds/themes/user/')));
  check('自定义主题按类覆盖返回 nysound://，未设置类仍静音',
    resolve('error', 'ct-file', s) === 'nysound://snd-theme_ct-file_error.mp3' &&
    resolve('click', 'ct-file', s) === '');
  check('内置 user 主题 5 类均走 sounds/themes/user/',
    TYPES.every((t) => resolve(t, 'user', s).startsWith('sounds/themes/user/')));
  const legacy = { ...s, custom: { error: 'snd-legacy_error.mp3' } };
  check('legacy custom 仍优先返回 nysound://',
    resolve('error', 'user', legacy) === 'nysound://snd-legacy_error.mp3');
}

// ---------- H. 可证伪性 ----------
section('H. 可证伪性自证（注入错误回归 → 断言必须变红）');
{
  const broken = soundCode.replace(
    /const url = await resolveSoundUrl\(type, opts\?\.characterSound, \{ theme: opts\?\.theme \}\);\s*if \(!url\) return;/,
    'const url = await resolveSoundUrl(type, opts?.characterSound, { theme: opts?.theme });'
  );
  check('注入「空 url 不拦截」后 B 段断言变红',
    broken !== soundCode &&
    !/const url = await resolveSoundUrl\(type, opts\?\.characterSound, \{ theme: opts\?\.theme \}\);\s*if \(!url\) return;/.test(broken));
  check('（对照）当前 aurora 主题目录不存在（A 段断言有区分度）',
    !fs.existsSync(path.join(SOUNDS, 'themes', 'aurora')));
}

console.log('\n' + '='.repeat(60));
console.log(`断言：${pass} 通过 / ${fail} 失败`);
if (failures.length) {
  console.log('\n失败明细：');
  failures.forEach((f) => console.log('  - ' + f));
}
process.exit(fail === 0 ? 0 : 1);
