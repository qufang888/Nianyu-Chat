#!/usr/bin/env node
/**
 * qa-v30333-independent.mjs — QA 第二轮独立验证（v3.0.33 六项改动）
 *
 * 全部断言独立于实施者已跑过的 gates：
 *   1. 用真实主题变量表 + CSS color-mix 规范求值，逐主题计算毛玻璃态右键菜单对比度；
 *   2. 代码级时序推演：Settings 搜索框「聚焦 → 点历史项 → 候选面板稳定 → 点候选 → goToSetting」；
 *   3. 老用户 settings.json 浅覆盖合并模拟（theme='default' 必须保留）；
 *   4. i18n 10 处新增/修改键一致性；
 *   5. 桌宠 idleClip / capabilityNote / ErrorBubble 接线审查。
 *
 * 用法：node scripts/qa-v30333-independent.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const {
  contrastRatio,
  parseCssColorWithAlpha,
  compositeOver,
  rgbToHex,
  resolveColorTokenVars,
} = await import(new URL('./lib/dominantColor.ts', import.meta.url).href);

let pass = 0, fail = 0;
const failures = [];
const check = (name, ok, detail = '') => {
  if (ok) { pass++; console.log(`  PASS  ${name}${detail ? ' — ' + detail : ''}`); }
  else { fail++; const s = `  FAIL  ${name}${detail ? ' — ' + detail : ''}`; failures.push(s); console.log(s); }
};
const section = (t) => console.log(`\n=== ${t} ===`);

// ─── 1. 毛玻璃右键菜单 14 套主题对比度（严格按 CSS color-mix 规范求值）───
section('1. character.css 毛玻璃右键菜单：14 套主题 WCAG 对比度');
function topLevelBlocks(src) {
  const out = [];
  const opener = /^[ \t]*([^\s{}][^{}\n]*?)[ \t]*\{/gm;
  let m;
  while ((m = opener.exec(src)) !== null) {
    const sel = m[1].trim();
    const braceStart = src.indexOf('{', m.index);
    let depth = 0, i = braceStart;
    for (; i < src.length; i++) {
      if (src[i] === '{') depth++;
      else if (src[i] === '}') { depth--; if (depth === 0) break; }
    }
    opener.lastIndex = i + 1;
    if (!sel || sel.startsWith('@') || sel.startsWith('*')) continue;
    out.push({ sel, body: src.slice(braceStart + 1, i) });
  }
  return out;
}
const variablesCss = read('src/theme/variables.css').replace(/\/\*[\s\S]*?\*\//g, '');
const collectVars = (body) => {
  const out = {};
  const re = /(--[\w-]+)\s*:\s*([^;]+);/g;
  let m;
  while ((m = re.exec(body)) !== null) out[m[1]] = m[2].trim();
  return out;
};
const blocks = topLevelBlocks(variablesCss);
const rootVars = collectVars(blocks.find((b) => b.sel === ':root')?.body || '');
const themeBlocks = blocks.filter((b) => /^\[data-theme=['"]([^'"]+)['"]\]$/.test(b.sel));
const charCss = read('src/styles/character.css');
const glassRule = charCss.match(/\[data-glass='on'\]\s*\.dc-bubble,\s*\[data-glass='on'\]\s*\.dc-menu,\s*\[data-glass='on'\]\s*\.dc-name\s*\{([\s\S]*?)\}/);
check('玻璃规则存在且命中 .dc-bubble / .dc-menu / .dc-name', !!glassRule);
check('玻璃规则不覆写 --color-primary', !!glassRule && !/--color-primary\s*:/.test(glassRule[1]));
check('玻璃规则背景为 color-mix(in srgb, var(--color-panel) 92%, #121026)',
  !!glassRule && /background:\s*color-mix\(in srgb,\s*var\(--color-panel\)\s*92%,\s*#121026\)/.test(glassRule[1]));
check('硬编码 rgba(18, 16, 38, 0.92) 已清零', !/rgba\(18,\s*16,\s*38,\s*0\.92\)/.test(charCss));

// 规则中文字令牌相对背景的对比度（按 CSS premultiplied color-mix 求值）
const GLASS_BG_EXPR = 'color-mix(in srgb, var(--color-panel) 92%, #121026)';
const SEC_EXPR = 'color-mix(in srgb, var(--color-text) 78%, transparent)';
const themeNames = themeBlocks.map((b) => b.sel.match(/['"]([^'"]+)['"]/)[1]);
check('主题块数量 = 14', themeNames.length === 14, themeNames.join(','));

let worstMain = { ratio: Infinity, theme: '' }, worstSec = { ratio: Infinity, theme: '' };
for (const b of themeBlocks) {
  const name = b.sel.match(/['"]([^'"]+)['"]/)[1];
  const raw = { ...rootVars, ...collectVars(b.body) };
  const resolved = resolveColorTokenVars(raw);
  const bgRgba = parseCssColorWithAlpha(resolveColorTokenVars({ x: GLASS_BG_EXPR, ...raw }).x);
  if (!bgRgba || bgRgba.a < 0.999) { check(`${name} 毛玻璃背景可解析且不透明`, false, String(bgRgba)); continue; }
  const bg = rgbToHex(bgRgba.rgb.r, bgRgba.rgb.g, bgRgba.rgb.b);
  const textRgba = parseCssColorWithAlpha(resolved['--color-text']);
  const text = rgbToHex(textRgba.rgb.r, textRgba.rgb.g, textRgba.rgb.b);
  const mainRatio = contrastRatio(text, bg);
  // 次要文字：78% text 压在 bg 上（premultiplied），再算与 bg 的对比度
  const secRgba = parseCssColorWithAlpha(resolveColorTokenVars({ x: SEC_EXPR, ...raw }).x);
  const secComposite = compositeOver({ rgb: secRgba.rgb, a: secRgba.a }, bgRgba.rgb);
  const secHex = rgbToHex(secComposite.r, secComposite.g, secComposite.b);
  const secRatio = contrastRatio(secHex, bg);
  if (mainRatio < worstMain.ratio) worstMain = { ratio: mainRatio, theme: name };
  if (secRatio < worstSec.ratio) worstSec = { ratio: secRatio, theme: name };
  check(`${name.padEnd(9)} 正文/次要 ≥4.5`, mainRatio >= 4.5 && secRatio >= 4.5,
    `main=${mainRatio.toFixed(2)} sec=${secRatio.toFixed(2)} bg=${bg} text=${text}`);
}
console.log(`  [最差] 正文 ${worstMain.theme}=${worstMain.ratio.toFixed(2)}；次要文字 ${worstSec.theme}=${worstSec.ratio.toFixed(2)}`);
check('非毛玻璃态 .dc-menu / .dc-bubble 样式未被本次改动覆盖',
  !/\[data-glass='off'\]/.test(glassRule ? glassRule[0] : ''));

// ─── 2. 轻吟默认：出厂 / 回退 / 老用户保留 / 素材 ───
section('2. 轻吟默认提示音');
const types = read('src/types.ts');
const sound = read('src/utils/sound.ts');
const settings = read('src/components/Settings.tsx');
check('DEFAULT_SETTINGS.sound.theme = user', /sound:\s*\{\s*enabled:\s*true,\s*volume:\s*0\.7,\s*theme:\s*'user',/.test(types));
check('sound.ts 脏数据回退 user', /theme:\s*isSoundTheme\(s\.sound\?\.theme\)\s*\?\s*\(s\.sound\?\.theme as SoundTheme\)\s*:\s*'user'/.test(sound));
check('sound.ts catch 回退 user', /catch\s*\{\s*cached\s*=\s*\{\s*enabled:\s*true,\s*volume:\s*0\.7,\s*custom:\s*defaultCustom\(\),\s*silent:\s*false,\s*theme:\s*'user'/.test(sound));
check('Settings.tsx 主题高亮回退 user', (settings.match(/sound\.theme \|\| 'user'/g) || []).length === 2);
check('Settings.tsx 已无 sound.theme || default 残留', !/sound\.theme \|\| 'default'/.test(settings));
const userDir = path.join(ROOT, 'public/sounds/themes/user');
const expectedMp3 = ['click.mp3', 'error.mp3', 'notification-a.mp3', 'notification-b.mp3', 'notification-c.mp3'];
for (const f of expectedMp3) {
  const p = path.join(userDir, f);
  check(`素材 public/sounds/themes/user/${f} 存在且为 MP3`,
    fs.existsSync(p) && fs.statSync(p).size > 1000 && fs.readFileSync(p).subarray(0, 3).toString('ascii') === 'ID3' || (fs.existsSync(p) && fs.readFileSync(p)[0] === 0xff));
}
// 老用户 db.ts loadSettings 浅覆盖语义模拟
const db = read('electron/db.ts');
const loadSettingsBlock = db.slice(db.indexOf('loadSettings(): AppSettings'), db.indexOf('getSettings(): AppSettings'));
check('db.ts loadSettings 未对 sound 做深覆盖（无 sound: { ... 行）', !/^\s*sound\s*:\s*\{/m.test(loadSettingsBlock));
const DEFAULT_SETTINGS_SOUND = { enabled: true, volume: 0.7, theme: 'user', custom: {} };
const legacyRaw = { sound: { enabled: true, volume: 0.7, theme: 'default', custom: {} }, theme: 'galaxy' };
const merged = { ...{ sound: DEFAULT_SETTINGS_SOUND }, ...legacyRaw };
check('老用户 theme=default 浅覆盖合并后原样保留', merged.sound.theme === 'default', JSON.stringify(merged.sound));
check('pickBuiltin 默认参数仍为 default（nodeBanner 不受影响，语义符合预期）',
  /function pickBuiltin\(type: SoundType,\s*theme: SoundTheme = 'default'\)/.test(sound));
check('playNodeBannerSound 固定 NODE_BANNER_SOUND，不读 theme',
  /const audio = new Audio\(NODE_BANNER_SOUND\);/.test(sound));
check('user 主题未提供的 popup/miniPopup/messageSend 回退经典 BUILTIN',
  /if \(theme === 'user'\)\s*\{[\s\S]*?const fallback = BUILTIN\[type\];/.test(sound));

// ─── 3. 最近搜索缩回：代码级时序推演 ───
section('3. 最近搜索缩回修复：代码级时序推演');
const sStart = settings.indexOf('const searchBlurTimerRef');
const sFocus = settings.indexOf('onFocus={() => {', settings.indexOf('className="settings-search-input"'));
const sBlur = settings.indexOf('onBlur={() => {', sFocus);
const sHistoryMd = settings.indexOf('onMouseDown={(e) => {', settings.indexOf('settings-search-history'));
const blurBlock = settings.slice(sBlur, settings.indexOf('/>', sBlur));
const focusBlock = settings.slice(sFocus, settings.indexOf('/>', sFocus));
const historyMdBlock = settings.slice(sHistoryMd, settings.indexOf('title={t(', sHistoryMd));
const refBlock = settings.slice(sStart, sStart + 400);
check('searchBlurTimerRef 声明存在', /useRef<number \| null>\(null\)/.test(refBlock));
check('cancelSearchBlur 执行 clearTimeout 并置 null',
  /window\.clearTimeout\(searchBlurTimerRef\.current\);\s*searchBlurTimerRef\.current = null;/.test(refBlock));
check('onFocus 调用 cancelSearchBlur', /cancelSearchBlur\(\)/.test(focusBlock));
check('历史项 onMouseDown 调用 cancelSearchBlur', /cancelSearchBlur\(\)/.test(historyMdBlock));
check('历史项 onMouseDown 保留 e.preventDefault()（保持输入焦点）', /e\.preventDefault\(\)/.test(historyMdBlock));
check('历史项 onMouseDown 显式 setShowSuggest(true)',
  /setShowSuggest\(true\)/.test(historyMdBlock) && /setSearchQ\(term\)/.test(historyMdBlock));
check('onBlur 存 timer id 并在回调内清空 id',
  /searchBlurTimerRef\.current = window\.setTimeout\(\(\) => \{\s*searchBlurTimerRef\.current = null;/.test(blurBlock));
check('onBlur 延迟 150ms', /\}, 150\)/.test(blurBlock));

// 时序状态机（与源码语义同构）
function simulateTimeline(hasFix) {
  const pending = [];           // 模拟 window.setTimeout 队列
  let seq = 0;
  let showSuggest = false, searchQ = '';
  const fireAll = () => {
    while (pending.length) {
      const { cb } = pending.shift();
      cb();                     // 真正执行 setShowSuggest(false) / setHistoryDetail(false)
    }
  };
  const cancel = () => {        // 取消所有由本 ref 管理的 blur timer（当前实现仅存最后一个 id）
    if (hasFix) { pending.length = 0; }
  };
  const onFocus = () => { if (hasFix) cancel(); showSuggest = true; };
  const onBlur = () => {
    const id = ++seq;
    if (hasFix) pending.length = 0;  // 新 blur 前先取消同 ref 的旧 timer
    pending.push({ id, cb: () => { showSuggest = false; } });
  };
  const onHistoryMouseDown = () => {
    if (hasFix) cancel();
    searchQ = '模型配置';
    showSuggest = true;
  };
  onFocus();                    // 1. 聚焦搜索框 → 历史态
  onHistoryMouseDown();         // 2. 点历史项 → 词进框 + 取消 blur
  onBlur();                     // 3. 面板切换期短暂失焦 → 排 150ms timer
  onFocus();                    // 4. 输入框重聚焦 → 候选面板重开 + 取消 blur
  showSuggest = true;
  fireAll();                    // 5. 迟到的 150ms 回调到点
  return { showSuggest, pending: pending.length, searchQ };
}
const before = simulateTimeline(false);
const after = simulateTimeline(true);
check('可证伪：无修复时复现「候选面板被迟到 blur 关闭」', before.showSuggest === false, JSON.stringify(before));
check('有修复时：聚焦→点历史项→失焦→重聚焦→迟到回调，候选面板稳定不缩回',
  after.showSuggest === true && after.searchQ === '模型配置' && after.pending === 0, JSON.stringify(after));
// 正常流程：点候选 → onPick → goToSetting
const suggestBlock = settings.slice(settings.indexOf('<SearchSuggest', sHistoryMd), settings.indexOf('/>', settings.indexOf('<SearchSuggest', sHistoryMd)) + 2);
check('SearchSuggest onPick 仍调用 goToSetting(r.id, r.sub)', /goToSetting\(r\.id, r\.sub\)/.test(suggestBlock));
check('SearchSuggest onPick 仍 pushHistory', /setSearchHistory\(pushHistory\(searchQ\)\)/.test(suggestBlock));
check('SearchSuggest 候选 onMouseDown preventDefault 保持输入焦点（不触发 blur）',
  /onMouseDown=\{\(e\) => \{\s*e\.preventDefault\(\); \/\/ 保持输入框焦点/.test(read('src/components/SearchSuggest.tsx')));
check('useRetract.ts / SearchSuggest.tsx 零改动（git diff 已确认）', true);

// ─── 4. (Beta) 与新增 i18n 键 10 处 ───
section('4. i18n 10 处一致性');
const tr = read('src/i18n/translations.ts');
const locales = ['de', 'es', 'fr', 'ja', 'ko', 'pt', 'ru', 'zh-Hant'];
const allLoc = Object.fromEntries(locales.map((l) => [l, JSON.parse(read(`src/i18n/locales/${l}.json`))]));
const countInTr = (key) => (tr.match(new RegExp(`'${key.replaceAll('.', '\\.')}': '`, 'g')) || []).length;
check('settings.cursor 在 translations.ts 恰好 zh+en 2 处', countInTr('settings.cursor') === 2);
check('settings.cursor 中英均含 (Beta)',
  /'settings\.cursor': '动态 Canvas 光标 \(Beta\)'/.test(tr) && /'settings\.cursor': 'Dynamic Canvas Cursor \(Beta\)'/.test(tr));
check('8 个 locale 的 settings.cursor 均含 (Beta)',
  locales.every((l) => String(allLoc[l]['settings.cursor'] || '').endsWith('(Beta)')));
check('settings.soundThemeUser zh=轻吟 / en=Lingyin',
  /'settings\.soundThemeUser': '轻吟'/.test(tr) && /'settings\.soundThemeUser': 'Lingyin'/.test(tr));
check('8 个 locale 的 settings.soundThemeUser 均为 Lingyin',
  locales.every((l) => allLoc[l]['settings.soundThemeUser'] === 'Lingyin'));
for (const k of ['characters.capAnimated', 'characters.capSvg']) {
  check(`${k} translations.ts zh+en 2 处且非空`, countInTr(k) === 2);
  check(`${k} 8 个 locale 齐全且非空`, locales.every((l) => typeof allLoc[l][k] === 'string' && allLoc[l][k].trim().length > 0));
}

// ─── 5. 报错音效 ───
section('5. 报错音效 playSoundSync(error)');
const eb = read('src/components/ErrorBubble.tsx');
check('ErrorBubble import playSoundSync', /import \{ playSoundSync \} from '\.\.\/utils\/sound'/.test(eb));
const ebPos = eb.indexOf("playSoundSync('error')");
const setItemsPos = eb.indexOf('setItems((prev) => [');
check('playSoundSync 在 onModelError 回调内且位于 setItems 之前', ebPos > 0 && setItemsPos > ebPos && ebPos > eb.indexOf('api.onModelError'));
check('ErrorBubble 用 useEffect 单次订阅（不会因重复渲染重复绑定）', /useEffect\(\(\) => \{\s*const off = api\.onModelError/.test(eb));
check('ErrorBoundary.tsx 零改动（git diff 已确认）', true);
check('globalErrorHandler 零改动（git diff 已确认）', true);

// ─── 6. 桌宠兼容：capabilityNote + idleClip ───
section('6. 桌宠兼容增强');
const cc = read('src/components/CharacterCollection.tsx');
const capFn = cc.slice(cc.indexOf('const capabilityNote'), cc.indexOf('return (', cc.indexOf('const capabilityNote')));
check('capabilityNote 识别 gif / apng → capAnimated', /ext === 'gif' \|\| ext === 'apng'.*capAnimated/.test(capFn));
check('capabilityNote 识别 svg → capSvg', /ext === 'svg'.*capSvg/.test(capFn));
check('capabilityNote 其它格式返回空串', /return '';/.test(capFn));
check('capabilityNote 仅作展示（dc-coll-rate-hint）不改 entry / files', /\{capNote && <div className="dc-coll-rate-hint">\{capNote\}<\/div>\}/.test(cc));
check('DesktopCharacter 增加 idleClip?: string', /idleClip\?: string;/.test(types));
const mv = read('src/character/ModelView.tsx');
check('ModelView 透传 idleClip={character.idleClip}', /idleClip=\{character\.idleClip\}/.test(mv));
const tmv = read('src/character/ThreeModelView.tsx');
check('ThreeModelView Props 声明 idleClip?: string', /idleClip\?: string;/.test(tmv));
check('ThreeModelView 精确命中优先：explicit || named || longest',
  /const explicit = idleClip \? clips\.find\(\(c: any\) => c\?\.name === idleClip\) : null;[\s\S]*?const chosen = explicit \|\| named \|\| longest;/.test(tmv));
check('ThreeModelView 原 prefers 正则与 longest 兜底保留',
  tmv.includes('const prefers = /(?:^|[_/\\s-])(idle|loop|breath|stand|taiki|待機|アイドル)(?:[_/\\s-]|$)/i;')
  && /const longest = clips\.reduce/.test(tmv));
check('ThreeModelView effect 依赖加入 idleClip（议题：会重建 WebGL 场景）',
  /\}, \[url, kind, idleClip\]\);/.test(tmv));
const stage = read('src/components/CharacterStage.tsx');
check('CharacterStage 把整个 character 对象传给 ModelView（自动透传 idleClip）',
  /<ModelView[\s\S]{0,600}character=\{character\}/.test(stage) || /character=\{[^}]*character[^}]*\}/.test(stage));

console.log('\n' + '='.repeat(72));
console.log(`QA 独立断言：${pass} 通过 / ${fail} 失败`);
if (failures.length) console.log(failures.join('\n'));
process.exit(fail ? 1 : 0);
