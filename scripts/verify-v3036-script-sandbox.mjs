#!/usr/bin/env node
/**
 * verify-v3036-script-sandbox.mjs — v3.0.36 第三方角色脚本（pet.js）「授权 + 隔离」闸门。
 *
 * 安全红线（本脚本逐条锁死）：
 *   ① 默认不执行：只有 `scriptConsent === true` 才加载/运行；导入只登记 `script`，不代为授权；
 *   ② 隔离：`sandbox="allow-scripts"`（**绝不含 allow-same-origin**）+ srcdoc 内写死 CSP
 *      `default-src 'none'` / `connect-src 'none'`；
 *   ③ 脚本文本里 `</script` 必须转义，srcdoc 里只允许存在「收尾那一个」`</script>`；
 *   ④ 子→父消息必须校验 `e.source === iframe.contentWindow` + `__nyPet === 1` + 白名单 type
 *      （expression 限 12 态枚举 / say 截断 120 字 / motion 截断 64 字），其余静默忽略；
 *   ⑤ 父窗口绝不在本地 eval / new Function 执行脚本文本；授权按角色持久化且先经确认弹窗。
 *
 * 做法：`src/character/scriptSandboxCore.ts` 真转译实跑（esbuild）+ 其余接线做源码级断言。
 * 诚实标注：不是真机浏览器/Electron 行为采样（iframe opaque origin 行为属 Chromium 规范保证）。
 *
 * 用法：node scripts/verify-v3036-script-sandbox.mjs
 * 退出码：0 = 全绿；1 = 至少一项失败。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const ROOT = process.cwd();
const S = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let passed = 0;
let failed = 0;
function ok(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  PASS  ${name}`); }
  else { failed++; console.log(`  FAIL  ${name}${extra ? `  <<< ${extra}` : ''}`); }
}
function section(t) { console.log(`\n=== ${t} ===`); }

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ny-script-v3036-'));
const outfile = path.join(work, 'core.mjs');
await build({
  stdin: { contents: `export * from ${JSON.stringify(path.join(ROOT, 'src/character/scriptSandboxCore.ts'))};`, loader: 'ts', resolveDir: ROOT },
  outfile, bundle: true, format: 'esm', platform: 'node', target: 'es2020', logLevel: 'silent',
});
const C = await import(pathToFileURL(outfile).href + '?v=' + Date.now());

// ============================================================================
section('A. 纯规则实跑（scriptSandboxCore）');
{
  ok('常量：512KB / say 120 字 / motion 64 字',
    C.SCRIPT_MAX_BYTES === 512 * 1024 && C.SCRIPT_SAY_MAX_CHARS === 120 && C.SCRIPT_MOTION_MAX_CHARS === 64);
  ok('sandbox 属性值 = allow-scripts（且不含 allow-same-origin）',
    C.SCRIPT_SANDBOX_ATTR === 'allow-scripts' && !/allow-same-origin/.test(C.SCRIPT_SANDBOX_ATTR));
  ok('CSP 含 default-src \'none\' 与 connect-src \'none\'（禁外联）',
    /default-src 'none'/.test(C.SCRIPT_CSP) && /connect-src 'none'/.test(C.SCRIPT_CSP));
  ok('隐藏 iframe 定位（宽高 0 / 绝对定位 / 屏幕外 / 不吃指针）',
    C.SCRIPT_IFRAME_STYLE.width === 0 && C.SCRIPT_IFRAME_STYLE.height === 0 &&
    C.SCRIPT_IFRAME_STYLE.position === 'absolute' && C.SCRIPT_IFRAME_STYLE.left === '-9999px' &&
    C.SCRIPT_IFRAME_STYLE.pointerEvents === 'none');
  ok('12 个表情枚举与 CharacterExpression 一致',
    C.SCRIPT_EXPRESSIONS_12.length === 12 &&
    ['neutral', 'happy', 'angry', 'shy', 'surprised', 'thinking', 'wave', 'nod', 'shake', 'yawn', 'greet', 'dragged']
      .every((x) => C.SCRIPT_EXPRESSIONS_12.includes(x)));

  // pet.js 识别：只认包根目录
  ok('detectPetScript：根级 pet.js 命中', C.detectPetScript(['a.png', 'pet.js', 'x/y.png']) === 'pet.js');
  ok('detectPetScript：子目录 pet.js 不算（仅根级约定）',
    C.detectPetScript(['sub/pet.js', 'a.png']) === undefined);
  ok('detectPetScript：反斜杠 / ./ / 大小写归一',
    C.detectPetScript(['.\\PET.JS', 'a.png']) === 'pet.js' && C.detectPetScript(['./pet.js']) === 'pet.js');
  ok('detectPetScript：无脚本 → undefined', C.detectPetScript(['a.png', 'model.glb']) === undefined);

  // </script 转义
  const evil = `parent.postMessage({__nyPet:1,type:'say',text:'hi'},'*'); document.write('</script><img src=x onerror=alert(1)>');`;
  const escaped = C.escapeScriptForSrcdoc(evil);
  ok('escapeScriptForSrcdoc：payload 中的 </script 被转义（不残留可闭合序列）',
    !/<\/script/i.test(escaped) && /<\\\/script/i.test(escaped));
  ok('escapeScriptForSrcdoc：大小写 </SCRIPT> 同样转义',
    !/<\/script/i.test(C.escapeScriptForSrcdoc('</SCRIPT><b>')));
  ok('escapeScriptForSrcdoc：普通脚本逐字不变（无误伤）', (() => {
    const code = 'const a = 1 < 2; const b = "</div>";';
    return C.escapeScriptForSrcdoc(code) === code;
  })());

  // srcdoc 拼装
  const html = C.buildScriptSrcdoc(evil);
  ok('srcdoc：含 CSP meta（default-src/connect-src none）',
    /<meta http-equiv="Content-Security-Policy" content="[^"]*default-src 'none'[^"]*connect-src 'none'/.test(html));
  ok('srcdoc：整份文档仅 1 个 </script>（即合法收尾），payload 无法闭合标签',
    (html.match(/<\/script/gi) || []).length === 1);
  ok('srcdoc：脚本在 <script> 内收尾', /<script>[\s\S]*<\/script><\/body><\/html>$/.test(html));

  // 大小上限
  ok('isScriptTooLarge：恰好 512KB 不超限', C.isScriptTooLarge('a'.repeat(512 * 1024)) === false);
  ok('isScriptTooLarge：512KB+1 超限', C.isScriptTooLarge('a'.repeat(512 * 1024 + 1)) === true);
  ok('isScriptTooLarge：按 UTF-8 字节计（中文 3 字节）',
    C.isScriptTooLarge('中'.repeat(180000)) === true && C.isScriptTooLarge('中'.repeat(1000)) === false);

  // 子 → 父消息白名单
  const good = { __nyPet: 1, type: 'expression', value: 'happy' };
  ok('parseScriptMessage：合法 expression 通过', JSON.stringify(C.parseScriptMessage(good)) === JSON.stringify({ type: 'expression', value: 'happy' }));
  ok('parseScriptMessage：非法表情值丢弃', C.parseScriptMessage({ __nyPet: 1, type: 'expression', value: 'evil' }) === null);
  ok('parseScriptMessage：缺 __nyPet 标记丢弃', C.parseScriptMessage({ type: 'expression', value: 'happy' }) === null);
  ok('parseScriptMessage：标记非 1 丢弃', C.parseScriptMessage({ __nyPet: 2, type: 'say', text: 'x' }) === null);
  ok('parseScriptMessage：say 超长截断到 120', (() => {
    const ev = C.parseScriptMessage({ __nyPet: 1, type: 'say', text: 'x'.repeat(500) });
    return !!ev && ev.type === 'say' && ev.text.length === 120;
  })());
  ok('parseScriptMessage：motion 名超长截断到 64', (() => {
    const ev = C.parseScriptMessage({ __nyPet: 1, type: 'motion', name: 'm'.repeat(200) });
    return !!ev && ev.type === 'motion' && ev.name.length === 64;
  })());
  ok('parseScriptMessage：未知 type / 非对象 / 非字符串值全部丢弃',
    C.parseScriptMessage({ __nyPet: 1, type: 'eval', code: 'x' }) === null &&
    C.parseScriptMessage('expression') === null &&
    C.parseScriptMessage(null) === null &&
    C.parseScriptMessage({ __nyPet: 1, type: 'say', text: 123 }) === null &&
    C.parseScriptMessage({ __nyPet: 1, type: 'expression', value: ['happy'] }) === null);

  ok('buildStateMessage：父→子状态镜像带标记 + 三个字段',
    JSON.stringify(C.buildStateMessage('wave', true, false)) ===
    JSON.stringify({ __nyPet: 1, type: 'state', expression: 'wave', dragging: true, blink: false }));
}

// ============================================================================
section('B. 导入登记（electron/characterAssets.ts：只登记不授权）');
const assets = S('electron/characterAssets.ts');
{
  ok('引入 detectPetScript（来自 src/character/scriptSandboxCore）',
    /import \{ detectPetScript \} from '\.\.\/src\/character\/scriptSandboxCore'/.test(assets));
  ok('importOne 识别根级 pet.js 并写入 manifest / 结果',
    /const script = detectPetScript\(files\);/.test(assets) &&
    (assets.match(/\.\.\.\(script \? \{ script \} : \{\}\)/g) || []).length === 2);
  ok('addToSettings 只带 script，绝不默认写 scriptConsent',
    /\.\.\.\(it\.script \? \{ script: it\.script \} : \{\}\)/.test(assets) &&
    !/scriptConsent\s*:\s*true/.test(assets));
  ok('pickEntry 不因 pet.js 改变 kind/打分（脚本不参与入口竞争）',
    !/pet\.js/i.test(assets.slice(assets.indexOf('function pickEntry'), assets.indexOf('function listFiles'))) &&
    /score: 800 \+ base/.test(assets) && /score: 780 \+ base/.test(assets) && /score: 520 \+ base/.test(assets));
}

// ============================================================================
section('C. 类型契约（src/types.ts）');
{
  const types = S('src/types.ts');
  ok('DesktopCharacter 有可选 script / scriptConsent',
    /script\?: string;/.test(types) && /scriptConsent\?: boolean;/.test(types));
  ok('CharacterImportResult 有可选 script',
    (types.match(/script\?: string;/g) || []).length >= 2);
}

// ============================================================================
section('D. ScriptSandbox 组件（授权门控 / 沙箱属性 / 消息校验）');
const sbRaw = S('src/character/ScriptSandbox.tsx');
const sb = sbRaw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
{
  ok('门控：仅 script && scriptConsent === true 才启用；否则直接 return null',
    /const enabled = !!\(character\.script && character\.scriptConsent === true\);/.test(sb) &&
    /if \(!enabled \|\| !srcdoc\) return null;/.test(sb));
  ok('未授权不 fetch：enabled/scriptUrl 早退后才 fetch(scriptUrl)',
    /if \(!enabled \|\| !scriptUrl\) return;/.test(sb) && /fetch\(scriptUrl\)/.test(sb));
  ok('只读文本不在父窗口执行：无 eval / new Function',
    !/\beval\s*\(/.test(sb) && !/new Function/.test(sb));
  ok('超限（isScriptTooLarge）不运行并回调 script-too-large；读失败 script-unreadable',
    /if \(isScriptTooLarge\(text\)\) \{[\s\S]{0,120}onError\?\.\('script-too-large'\)/.test(sb) &&
    /onError\?\.\('script-unreadable'\)/.test(sb));
  ok('iframe 用 sandbox={SCRIPT_SANDBOX_ATTR}（allow-scripts）且源码不含 allow-same-origin',
    /sandbox=\{SCRIPT_SANDBOX_ATTR\}/.test(sb) && !/allow-same-origin/.test(sb));
  ok('srcdoc 由 buildScriptSrcdoc 生成（含 CSP + 转义）', /srcDoc=\{srcdoc\}/.test(sb) && /buildScriptSrcdoc\(text\)/.test(sb));
  ok('消息校验：e.source === iframe.contentWindow + parseScriptMessage 白名单',
    /const win = iframeRef\.current\?\.contentWindow;/.test(sb) &&
    /if \(!win \|\| e\.source !== win\) return;/.test(sb) &&
    /const ev = parseScriptMessage\(e\.data\);\s*if \(!ev\) return;/.test(sb));
  ok('同表情去重 + 三类回调（expression / say / motion）',
    /if \(ev\.value === lastExprRef\.current\) return;/.test(sb) &&
    /onScriptExpression\?\.\(ev\.value\)/.test(sb) && /onScriptSay\?\.\(ev\.text\)/.test(sb) && /onScriptMotion\?\.\(ev\.name\)/.test(sb));
  ok('父→子用 buildStateMessage postMessage（初始化与状态变化）',
    /win\.postMessage\(buildStateMessage\(expression, dragging, blink\), '\*'\)/.test(sb) &&
    /\}, \[enabled, loaded, expression, dragging, blink, srcdoc\]\);/.test(sb));
  ok('生命周期：卸载/取消授权时移除 message listener（cleanup）',
    /window\.addEventListener\('message', onMessage\)/.test(sb) &&
    /return \(\) => window\.removeEventListener\('message', onMessage\);/.test(sb));
}

// ============================================================================
section('E. 使用方接线（CharacterApp 挂载 / CharacterCollection 授权 / 全局默认）');
const app = S('src/character/CharacterApp.tsx');
const coll = S('src/components/CharacterCollection.tsx');
{
  ok('CharacterApp 挂载 ScriptSandbox（传 character/expression/blink/dragging）',
    /<ScriptSandbox[\s\S]{0,200}character=\{state\.character\}[\s\S]{0,120}expression=\{expression\}[\s\S]{0,80}blink=\{blink\}[\s\S]{0,80}dragging=\{dragging\}/.test(app));
  ok('CharacterApp 把脚本白名单事件节流转接进既有 expression / showBubble 状态机',
    /SCRIPT_EVENT_THROTTLE_MS\s*=\s*100/.test(app) &&
    /onScriptExpression=/.test(app) && /setExpression\(name as CharacterExpression\)/.test(app) &&
    /onScriptSay=/.test(app) && /showBubble\(text\)/.test(app) &&
    /SCRIPT_EXPRESSION_SET\.has\(name\)/.test(app) &&
    !/scriptEventRef/.test(app));
  ok('CharacterApp 展示 script-too-large 提示（复用 characters.scriptTooLarge）',
    /scriptError === 'script-too-large'[\s\S]{0,140}t\('characters\.scriptTooLarge'\)/.test(app));
  ok('角色卡片：仅 c.script 存在时渲染授权区；未授权显示 scriptWarn',
    /\{c\.script && \([\s\S]{0,200}scriptConsent !== true[\s\S]{0,120}characters\.scriptWarn/.test(coll));
  ok('勾选走 showConfirm(characters.scriptConfirm)，确认后才 patch true；取消直接 patch false',
    /const ok = await api\.showConfirm!\(t\('characters\.scriptConfirm'\)\);/.test(coll) &&
    /if \(!ok\) return;\s*await patchCharacter\(c\.id, \{ scriptConsent: true \}\);/.test(coll) &&
    /if \(!on\) \{\s*await patchCharacter\(c\.id, \{ scriptConsent: false \}\);\s*return;\s*\}/.test(coll));
  ok('授权按角色持久化（走既有 patchCharacter 整数组覆盖）且无全局开关',
    /await patchCharacter\(c\.id, \{ scriptConsent: true \}\)/.test(coll) &&
    !/scriptConsent/.test(S('src/components/CharacterStage.tsx')) &&
    !/scriptConsent/.test(S('src/utils/animControl.ts')));
  ok('全局检查：scriptConsent: true 只出现在角色确认流程里（无任何默认授权）', (() => {
    const files = ['electron/characterAssets.ts', 'src/character/CharacterApp.tsx', 'src/character/ScriptSandbox.tsx',
      'src/character/ScriptSandbox.tsx', 'src/components/CharacterCollection.tsx', 'src/types.ts', 'src/ipc.ts'];
    const hits = [];
    for (const f of files) {
      const src = S(f);
      const n = (src.match(/scriptConsent\s*:\s*true/g) || []).length;
      if (f !== 'src/components/CharacterCollection.tsx' && n > 0) hits.push(`${f}:${n}`);
    }
    return hits.length === 0 && !/scriptConsent\s*:\s*true/.test(assets);
  })());
}

// ============================================================================
section('F. i18n 10 处（4 个新键）');
{
  const keys = ['characters.scriptWarn', 'characters.scriptConsentLabel', 'characters.scriptConfirm', 'characters.scriptTooLarge'];
  const trans = S('src/i18n/translations.ts');
  ok('translations.ts 含 4 键（zh/en 各一份）',
    keys.every((k) => (trans.match(new RegExp(`'${k.replace('.', '\\.')}'`, 'g')) || []).length >= 2));
  const bad = [];
  for (const loc of ['de', 'es', 'fr', 'ja', 'ko', 'pt', 'ru', 'zh-Hant']) {
    let d;
    try { d = JSON.parse(S(`src/i18n/locales/${loc}.json`)); } catch { bad.push(loc + ':bad-json'); continue; }
    for (const k of keys) if (typeof d[k] !== 'string' || !d[k].trim()) bad.push(`${loc}:${k}`);
  }
  ok('8 个 locale JSON 含 4 键且非空', bad.length === 0, bad.join(', '));
}

console.log('');
console.log(`SUMMARY: ${passed}/${passed + failed} passed`);
if (failed > 0) {
  console.error('SCRIPT_SANDBOX_VERIFY=FAIL');
  process.exitCode = 1;
} else {
  console.log('SCRIPT_SANDBOX_VERIFY=PASS');
}
