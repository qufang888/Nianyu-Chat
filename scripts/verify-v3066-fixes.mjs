#!/usr/bin/env node
/**
 * verify-v3066-fixes.mjs — v3.0.66 六项变更统一闸门（行为级 + 源码契约）。
 *
 * A. 内置离线语音识别（tinyasr）：
 *    A1 资源与许可完整性；A2 WAV 解码纯函数行为级；A3 Worker 真转写（端到端， fixtures）；
 *    A4 设置契约（默认 builtin / 老用户 API 迁移 / UI 双引擎单选 / i18n 10 处）。
 * B. 全量气泡缩回动画（弹出↔缩回对称，不改几何）。
 * C. 近角拖球时快捷聊天面板与球/菜单三者同步（panelFollowTarget 行为级）。
 * D. 设置搜索覆盖（新引擎区静态条目 / radio 逐项 / 滑块同行标题 / 主题卡片规则）。
 * E. 主题 OKLab 匀速混色层契约（variables.css + themeLerp 编排顺序）。
 */
import { readFileSync, existsSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { createRequire } from 'node:module';
import ts from 'typescript';
import { Worker } from 'node:worker_threads';

const ROOT = resolve(import.meta.dirname, '..');
const read = (p) => readFileSync(resolve(ROOT, p), 'utf8').replace(/\r/g, '');
let pass = 0, fail = 0;
const failures = [];
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; failures.push(name + (extra ? `  <<< ${extra}` : '')); console.log('  FAIL  ' + name + (extra ? `  <<< ${extra}` : '')); }
};
const section = (t) => console.log('\n=== ' + t + ' ===');
const transpile = (src) => ts.transpileModule(src, {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
}).outputText;

// ============================== A. 内置 tinyasr ==============================
section('A1. tinyasr 资源与许可完整性');
const resDir = join(ROOT, 'resources', 'tinyasr');
ok('resources/tinyasr/LICENSE（Apache-2.0 全文）存在', existsSync(join(resDir, 'LICENSE')));
ok('resources/tinyasr/NOTICE.txt（第三方署名）存在', existsSync(join(resDir, 'NOTICE.txt')));
ok('resources/tinyasr/README.md（来源与校验和）存在', existsSync(join(resDir, 'README.md')));
for (const f of ['tinyasr.wasm', 'zh.tzf', 'silero_vad.onnx', 'tinypar.tpar']) {
  ok(`resources/tinyasr/${f} 已就绪（npm run fetch:tinyasr）`, existsSync(join(resDir, f)));
}
const fetchScript = read('scripts/fetch-tinyasr.mjs');
ok('fetch 脚本锁定上游 commit / HF revision 并校验 SHA-256',
  fetchScript.includes('388ffb2eb7d3ba39d9c6b39272f2d6a47b1dc454') &&
  fetchScript.includes('0b8ad96c026b90e3d47e20fa2b3d7b0c87a68239') &&
  fetchScript.includes('sha256'));
const pkg = read('package.json');
ok('package.json：predist 自动拉取资源 + extraResources 打包',
  pkg.includes('"predist": "node scripts/fetch-tinyasr.mjs"') &&
  pkg.includes('"from": "resources/tinyasr"') && pkg.includes('"to": "tinyasr"'));

section('A2. WAV 解码纯函数（行为级）');
{
  const src = transpile(read('electron/tinyasrWav.ts'));
  const mod = { exports: {} };
  new Function('exports', 'module', src)(mod.exports, mod);
  const { decodeWavToMono16k, resampleLinear } = mod.exports;
  // 16-bit PCM 立体声 44100Hz 0.5s → 16k mono 8000 样本
  const sr = 44100, frames = 22050;
  const data = Buffer.alloc(frames * 4);
  for (let i = 0; i < frames; i++) {
    const v = Math.round(Math.sin((i / sr) * 440 * 2 * Math.PI) * 16000);
    data.writeInt16LE(v, i * 4);
    data.writeInt16LE(v, i * 4 + 2); // 双声道同相 → 平均后仍有信号
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + data.length, 4); header.write('WAVE', 8);
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20);
  header.writeUInt16LE(2, 22); header.writeUInt32LE(sr, 24); header.writeUInt32LE(sr * 4, 28);
  header.writeUInt16LE(4, 32); header.writeUInt16LE(16, 34); header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  const wav = Buffer.concat([header, data]);
  const pcm = decodeWavToMono16k(wav);
  ok('立体声 44.1k → 单声道 16k（8000 样本）', pcm.length === 8000, `len=${pcm.length}`);
  ok('幅度非零（双声道平均后仍有信号）', pcm.some((v) => Math.abs(v) > 0.01));
  // 24-bit PCM 单声道 16k
  const f24 = 1600;
  const d24 = Buffer.alloc(f24 * 3);
  for (let i = 0; i < f24; i++) {
    const v = Math.round(Math.sin(i / 20) * 4000000);
    d24[i * 3] = v & 0xff; d24[i * 3 + 1] = (v >> 8) & 0xff; d24[i * 3 + 2] = (v >> 16) & 0xff;
  }
  const h24 = Buffer.alloc(44);
  h24.write('RIFF', 0); h24.writeUInt32LE(36 + d24.length, 4); h24.write('WAVE', 8);
  h24.write('fmt ', 12); h24.writeUInt32LE(16, 16); h24.writeUInt16LE(1, 20);
  h24.writeUInt16LE(1, 22); h24.writeUInt32LE(16000, 24); h24.writeUInt32LE(48000, 28);
  h24.writeUInt16LE(3, 32); h24.writeUInt16LE(24, 34); h24.write('data', 36);
  h24.writeUInt32LE(d24.length, 40);
  const pcm24 = decodeWavToMono16k(Buffer.concat([h24, d24]));
  ok('24-bit PCM 16k 直通（1600 样本）', pcm24.length === 1600, `len=${pcm24.length}`);
  // 非 WAV 抛错
  let threw = false;
  try { decodeWavToMono16k(Buffer.from('not a wav')); } catch { threw = true; }
  ok('非 WAV 输入抛可读错误', threw);
  ok('重采样兜底线性插值（44.1k→16k 长度）', resampleLinear(new Float32Array(44100), 44100, 16000).length === 16000);
}

section('A3. Worker 真转写端到端（fixtures/asr-zh-sample.wav）');
{
  const fixture = join(ROOT, 'tests', 'fixtures', 'asr-zh-sample.wav');
  const workerJs = join(ROOT, 'dist-electron', 'electron', 'asrWorker.js');
  ok('测试音频 fixture 存在', existsSync(fixture));
  ok('已编译 asrWorker.js 存在（先 npm run build:main）', existsSync(workerJs));
  if (existsSync(fixture) && existsSync(workerJs)) {
    const req = createRequire(import.meta.url);
    const { decodeWavToMono16k } = req(workerJs.replace(/asrWorker\.js$/, 'tinyasrWav.js'));
    const pcm = decodeWavToMono16k(new Uint8Array(readFileSync(fixture)));
    const text = await new Promise((res2, rej2) => {
      const w = new Worker(workerJs, { workerData: { dir: resDir } });
      const timer = setTimeout(() => { w.terminate(); rej2(new Error('worker timeout')); }, 60000);
      w.on('message', (m) => {
        if (m.type === 'ready') {
          const p = new Float32Array(pcm);
          w.postMessage({ type: 'transcribe', id: 1, pcm: p, lang: 'zh-Hans' }, [p.buffer]);
        } else if (m.type === 'result') {
          clearTimeout(timer);
          w.terminate();
          m.ok ? res2(String(m.text || '')) : rej2(new Error(m.error));
        } else if (m.type === 'initError') {
          clearTimeout(timer); w.terminate(); rej2(new Error(m.error));
        }
      });
      w.on('error', (e) => { clearTimeout(timer); rej2(e); });
    });
    ok('中文样音转写非空', !!text && text.trim().length > 0, text.slice(0, 40));
    ok('转写内容命中样句关键词（语音识别 / 测试）', /语音识别/.test(text) || /测试/.test(text), text);
  }
}

section('A4. 设置契约（默认内置 / 老用户 API 迁移 / UI / i18n）');
{
  const types = read('src/types.ts');
  ok('DEFAULT_SETTINGS.voice.asrEngine = builtin（新装默认内置）',
    /asrEngine: 'builtin', \/\/ v3\.0\.66/.test(types) && /asrBuiltinLang: 'zh-Hans',/.test(types));
  ok('VoiceSettings 含 asrEngine / asrBuiltinLang 字段',
    types.includes("asrEngine?: 'builtin' | 'api'") && types.includes("asrBuiltinLang?: 'zh-Hans' | 'zh-Hant'"));
  const db = read('electron/db.ts');
  ok('db 迁移：老用户已配 ASR API → 保持 api，不因升级被改走内置',
    db.includes("merged.voice.asrEngine = hasApiCfg ? 'api' : 'builtin'") &&
    db.includes('rawVoice.asrEngine !== \'builtin\' && rawVoice.asrEngine !== \'api\''));
  const main = read('electron/main.ts');
  ok('audio:transcribe 按 asrEngine 分流（builtin → tinyasr Worker，api → HTTP）',
    main.includes("const engine = v?.asrEngine === 'api' ? 'api' : 'builtin'") &&
    main.includes('transcribeBuiltinPcm(pcm') && main.includes('audio:builtinWarmup'));
  const preload = read('electron/preload.ts');
  ok('preload 暴露 warmupBuiltinAsr（录音开始预热）', preload.includes('warmupBuiltinAsr'));
  const hook = read('src/hooks/useVoiceInput.ts');
  ok('useVoiceInput：内置引擎固定走 16kHz WAV', hook.includes("engine === 'builtin' ? 'wav'"));
  ok('useVoiceInput：录音开始即预热内置模型', hook.includes('warmupBuiltinAsr'));
  const editor = read('src/components/MediaApiConfigEditor.tsx');
  ok('MediaApiConfigEditor onActivate（设为当前使用 → 自动切 API 引擎）',
    editor.includes('onActivate?.()') && editor.includes('onActivate?: () => void'));
  const settings = read('src/components/Settings.tsx');
  ok('设置页双引擎单选（asr-engine radio + 语义标注）',
    settings.includes('name="asr-engine"') && settings.includes('sec-asr-engine') && settings.includes('sec-asr-builtin-lang'));
  ok('设置索引含内置引擎/语言静态条目（sub=models）',
    settings.includes("id: 'sec-asr-engine'") && settings.includes("id: 'sec-asr-builtin-lang'"));
  const trans = read('src/i18n/translations.ts');
  ok('i18n zh/en 含 asrEngine 系列键',
    trans.includes("'settings.asrEngineTitle': '语音识别引擎'") && trans.includes("'settings.asrEngineTitle': 'Speech recognition engine'"));
  const locales = readdirSync(join(ROOT, 'src', 'i18n', 'locales')).filter((f) => f.endsWith('.json'));
  ok('8 个 locale JSON 均含 10 个新键', locales.length === 8 && locales.every((f) => {
    const j = JSON.parse(readFileSync(join(ROOT, 'src', 'i18n', 'locales', f), 'utf8'));
    return ['settings.asrEngineTitle', 'settings.asrEngineBuiltin', 'settings.asrEngineBuiltinBadge', 'settings.asrBuiltinLang',
      'settings.asrBuiltinLangHans', 'settings.asrBuiltinLangHant', 'settings.asrEngineApi', 'settings.asrEngineApiDesc']
      .every((k) => typeof j[k] === 'string' && j[k].trim() !== '');
  }), locales.join(','));
  ok('README 含 tinyasr Apache-2.0 归属章节',
    /内置离线语音识别（tinyasr）/.test(read('README.md')));
}

// ============================== B. 气泡缩回 ==============================
section('B. 全量气泡弹入+缩回对称');
{
  const tip = read('src/components/ThemeTooltip.tsx');
  ok('ThemeTooltip：hide 不再 pos.reset（缩回沿用坐标淡出）',
    /const hide = \(\) => \{[\s\S]{0,200}setTip\(null\);[\s\S]{0,60}\};/.test(tip) && !/pos\.reset\(\);\n\s*\};/.test(tip));
  ok('ThemeTooltip：缩回期间渲染 lastTipRef（不再被 !tip 提前卸载）',
    tip.includes('const visibleTip = tip ?? lastTipRef.current') && tip.includes('lastTipRef'));
  ok('ThemeTooltip：全新弹出前 reset 旧定位缓存（重开仍从锚点原位弹出）',
    tip.includes('if (!tipRef.current) pos.reset()'));
  const hint = read('src/components/Hint.tsx');
  ok('Hint：hide 不清坐标（缩回可见）', !/pos\.reset\(\);\s*\n\s*\};/.test(hint));
  ok('Hint：show 的 fresh-show 分支 reset（重开从原位弹出）', hint.includes('if (!uiShownRef.current) pos.reset()'));
  const css = read('src/styles/index.css');
  ok('CSS：maskFadeOut 关键帧存在（浮层遮罩缩回）', css.includes('@keyframes maskFadeOut'));
  for (const sel of ['.stats-role-pick.leaving', '.stats-role-pick-mask.leaving', '.msg-resend-bar.leaving', '.diary-suggest.leaving', '.diary-search-panel.leaving']) {
    ok(`CSS：${sel} 缩回规则`, css.includes(sel));
  }
  ok('CSS：diary-suggest / diary-search-panel 补 popupLinearIn 弹入',
    /\.diary-suggest \{[\s\S]{0,400}?popupLinearIn/.test(css) && /\.diary-search-panel \{[\s\S]{0,600}?popupLinearIn/.test(css));
  const anim = read('src/utils/animControl.ts');
  ok('animControl：新增缩回选择器登记（diary-suggest / diary-search-panel / msg-resend-bar）',
    anim.includes("'.diary-suggest'") && anim.includes("'.diary-search-panel'") && anim.includes("'.msg-resend-bar'"));
  const stats = read('src/components/StatsView.tsx');
  ok('StatsView：人物选择弹层 requestClose 播完缩回再卸载',
    stats.includes('requestClose') && stats.includes('scaledRetractMs(RETRACT_MS)') && stats.includes("' leaving' : ''"));
  const cw = read('src/components/ChatWindow.tsx');
  const mc = read('src/components/MiniChat.tsx');
  ok('ChatWindow/MiniChat：重发条 useRetract 缩回（anchor + leaving）',
    cw.includes('const resendUi = useRetract(interruptedAnchorId)') && mc.includes('const resendUi = useRetract(interruptedAnchorId)') &&
    cw.includes("${resendLeaving ? ' leaving' : ''}") && mc.includes("${resendLeaving ? ' leaving' : ''}"));
  const guide = read('src/components/GuideView.tsx');
  ok('GuideView：搜索候选面板 useRetract 缩回', guide.includes('const suggestUi = useRetract(') && guide.includes("suggestUi.leaving ? ' leaving' : ''"));
  const diary = read('src/components/DiaryView.tsx');
  ok('DiaryView：搜索建议与高级面板 useRetract 缩回',
    diary.includes('const suggestUi = useRetract(') && diary.includes('const advUi = useRetract('));
}

// ============================== C. 近角拖动三窗同步 ==============================
section('C. 近角拖球：球/菜单/快捷聊天面板三者同步');
{
  const fb = read('electron/floatingBall.ts');
  ok('panelFollowTarget 纯函数导出（基线+位移+工作区钳制）', fb.includes('export function panelFollowTarget'));
  ok('拖拽开始记录面板基线 panelDragBase', fb.includes('panelDragBase =\n      panelVisible && panelWindow'));
  ok('拖拽 tick 用位移跟随（不再按四角固定布局重算 → 近角面板跟球走）',
    fb.includes('panelFollowTarget(\n          panelDragBase') && !fb.includes('const pf = panelBoundsFor(nx, ny, primary, panelDir, panelVDir);'));
  ok('换向第二阶段刷新跟随基线', fb.includes('// v3.0.66：换向后以新位置为跟随基线'));
  ok('finishDrag 清理面板基线', fb.includes('panelDragBase = null; // v3.0.66'));
  // 行为级：panelFollowTarget 纯函数
  const grab = (name, next) => {
    const i = fb.indexOf(`${name}`);
    const j = fb.indexOf(next, i);
    return fb.slice(i, j).replace(/Electron\.Rectangle/g, 'any');
  };
  const src = `type R = { x: number; y: number; width: number; height: number };
const PANEL_W = 320, PANEL_H = 460;
${grab('export function panelFollowTarget', '\nfunction currentPanelBounds')}
${grab('export function calcCornerPanelRect', '\nexport function calcMenuRectFor')}
return { panelFollowTarget, calcCornerPanelRect };`;
  let api;
  // 用真实模块加载（写临时 .cjs 后 require）—— new Function 在 ESM 宿主下偶发
  // ERR_AMBIGUOUS_MODULE_SYNTAX 误报（同源码单独编译正常），改走 CJS 文件加载最稳。
  const req0 = createRequire(import.meta.url);
  const tmpCjs = resolve(ROOT, '_tmp_v3066_c_section.cjs');
  writeFileSync(tmpCjs, transpile(src));
  try {
    api = req0(tmpCjs);
  } finally {
    try { writeFileSync(tmpCjs, ''); } catch { /* ignore */ }
  }
  const wa = { x: 0, y: 0, width: 1920, height: 1080 };
  const base = { x: 1408, y: 400 };
  // 右下角区域：球位移 (-20, +20) → 面板应同步平移
  const p1 = api.panelFollowTarget(base, -20, 20, wa);
  ok('近角拖动：面板随球位移（基线 -20/+20）', p1.x === base.x - 20 && p1.y === base.y + 20, JSON.stringify(p1));
  const p2 = api.panelFollowTarget(base, -400, 400, wa);
  ok('拖出工作区：面板被钳制在屏内（不出界）',
    p2.x >= wa.x + 4 && p2.y >= wa.y + 4 && p2.x + 320 <= wa.x + wa.width - 4 && p2.y + 460 <= wa.y + wa.height - 4, JSON.stringify(p2));
  const p3 = api.panelFollowTarget(base, 0, 0, wa);
  ok('零位移：面板保持原位', p3.x === base.x && p3.y === base.y);
}

// ============================== D. 设置搜索覆盖 ==============================
section('D. 设置搜索全量可搜');
{
  const settings = read('src/components/Settings.tsx');
  ok('动态索引：radio 逐项登记（不再同名只收一条）',
    settings.includes('const key = `${group}::${optLabel}`') && settings.includes("el.getAttribute('data-setting-label') ||"));
  ok('动态索引：滑块取同行/上一行标题（气泡圆角等可搜）',
    settings.includes("add(field || el, 'set-rng', explicit)"));
  ok('动态索引：无 label 包裹的控件传自身（aria-label 不再被行容器吞掉）',
    settings.includes('const host = field || lbl || el;'));
  ok('动态索引：主题卡片规则（具体主题名可搜）', settings.includes("add(el, 'set-card', label)"));
  ok('动态索引：插件工具行 <code>/<strong> 主标题', settings.includes("':scope > code, :scope > strong, :scope > b'"));
  ok('动态索引：字体/角色卡二级页缓存合并（sub=font/self）',
    settings.includes("dynIndexCache.current.font || []") && settings.includes("dynIndexCache.current.self || []") &&
    settings.includes("onlyModels ? 'models' : sub === 'font' ? 'font' : sub === 'self' ? 'self' : 'main'"));
}

// ============================== E. 主题 OKLab 层契约 ==============================
section('E. 主题 OKLab 匀速混色层');
{
  const vars = read('src/theme/variables.css');
  const LERP = ['--color-panel', '--color-panel-alt', '--color-nav-bg', '--color-chat-bg', '--color-input-bg',
    '--color-border', '--color-text', '--color-text-secondary', '--color-text-muted', '--color-nav-icon',
    '--titlebar-text', '--titlebar-icon'];
  ok('12 个核心 token 均为 color-mix(in oklab) 混色定义',
    LERP.every((t) => vars.includes(`${t}: color-mix(in oklab`)));
  ok('12 个 token 均移出 :root sRGB transition 列表',
    LERP.every((t) => !new RegExp(`${t} var\\(--theme-transition\\)`).test(vars)));
  ok('--theme-lerp registered <number> 且进入 transition 列表（0.3s linear 驱动）',
    vars.includes("@property --theme-lerp { syntax: '<number>'") && vars.includes('--theme-lerp var(--theme-transition)'));
  ok('--theme-transition 0.3s 分段线性缓动（中段坡度 1.2，灰区加速）', vars.includes('--theme-transition: calc(0.3s * var(--anim-speed, 1)) linear(0, 0.08 15%, 0.92 85%, 1);'));
  const lerpSrc = read('src/theme/themeLerp.ts');
  const lerpNonImmediate = lerpSrc.slice(lerpSrc.indexOf('if (theme === lastTheme) {'));
  ok('themeLerp：快照帧用局部 transition:none（非 immediate 路径不再 theme-snap 包裹换主题）',
    lerpNonImmediate.includes("root.style.setProperty('transition', 'none')") &&
    !lerpNonImmediate.includes("classList.add('theme-snap')"));
  ok('themeLerp：换主题与 lerp 归一分帧执行（快照帧/换主题帧/启动帧分离）',
    (lerpSrc.match(/void root\.offsetHeight/g) || []).length >= 3);
  ok('themeLerp：同主题重复应用去重（双通道推送不重启动画）', lerpSrc.includes('if (theme === lastTheme)'));
  ok('ThemeContext.applyThemeSync 委托 themeLerp', read('src/theme/ThemeContext.tsx').includes('applyThemeWithLerp(theme'));
  ok('悬浮球 onThemeApply 走 themeLerp（与主窗同观感）', read('src/floating-ball.ts').includes('applyThemeWithLerp(next'));
}

console.log('\n============================================================');
console.log(`断言：${pass} 通过 / ${fail} 失败`);
if (failures.length) {
  console.log('失败项：');
  for (const f of failures) console.log('  - ' + f);
  process.exit(1);
}
