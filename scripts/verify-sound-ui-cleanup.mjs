/**
 * v3.0.40 行为级验证：三项音效 / 对话 UI 清理
 * 用法：node scripts/verify-sound-ui-cleanup.mjs
 *
 * 实证三项机制：
 *   ① electron/main.ts 的 showNotifyCard 在窗口可见时既不弹卡片、也不发 action:'sound'；
 *      双窗均隐藏时才投递 action:'show'，由 notify.ts 的 show() 播放 notification 提示音。
 *   ② SoundType / 设置项 / 搜索索引 / i18n 10 处中 'popup' 与 settings.soundPopup 零残留，
 *      设置搜索无空候选项；内置 popup.wav 已删，用户自带 popup.mp3 保留不引用。
 *   ③ skill.calling / skill.called / skill.callTip 10 处零残留，主窗与小窗无状态条渲染。
 *   ④ ≥3 组变异测试证明以上断言可证伪（改回旧行为必须变红，且自动还原文件）。
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import ts from 'typescript';

const ROOT = process.cwd();
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, p))).digest('hex');

const MAIN = 'electron/main.ts';
const NOTIFY = 'src/notify.ts';
const SOUND = 'src/utils/sound.ts';
const SETTINGS = 'src/components/Settings.tsx';
const CHAT = 'src/components/ChatWindow.tsx';
const MINI = 'src/components/MiniChat.tsx';
const TRANS = 'src/i18n/translations.ts';
const CSS = 'src/styles/index.css';
const LOCALES = ['de', 'es', 'fr', 'ja', 'ko', 'pt', 'ru', 'zh-Hant'];
const I18N_FILES = [TRANS, ...LOCALES.map((l) => `src/i18n/locales/${l}.json`)];

const stripComments = (s) =>
  s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .split('\n').map((l) => (/^\s*\/\//.test(l) ? '' : l)).join('\n');

/** 按大括号配对截取一个函数声明块 */
function fnBlock(src, marker) {
  const start = src.indexOf(marker);
  if (start < 0) return null;
  const open = src.indexOf('{', start);
  if (open < 0) return null;
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(start, i + 1);
  }
  return null;
}

function transpile(src) {
  return ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.None, target: ts.ScriptTarget.ES2020 },
    fileName: 'snippet.ts',
  }).outputText;
}

/** 单轮断言集合（便于在变异测试中反复执行而不污染全局计数） */
function runAssertions() {
  const results = [];
  const check = (name, cond, extra = '') => results.push({ name, ok: !!cond, extra });

  // ==================== ① showNotifyCard 行为级 ====================
  const mainSrc = read(MAIN);
  const mainCode = stripComments(mainSrc);
  const anyFn = fnBlock(mainSrc, 'function anyNotifyWindowVisible()');
  const showFn = fnBlock(mainSrc, 'function showNotifyCard(');
  check('A0 可从 main.ts 截取 anyNotifyWindowVisible 与 showNotifyCard', !!anyFn && !!showFn);
  check('A1 showNotifyCard 无 force 参数（任何调用点都无法绕过门控）',
    /function showNotifyCard\(item: any\): void/.test(mainSrc) &&
    !/function showNotifyCard\([^)]*force/.test(mainSrc));

  check('A2 main.ts / notify.ts 零 pendingNotifySound / flushNotifySound / action:\'sound\' 残留',
    !/pendingNotifySound|flushNotifySound|action:\s*'sound'|action === 'sound'/.test(mainCode + stripComments(read(NOTIFY))));

  if (anyFn && showFn) {
    // 真实生产函数的行为级驱动：注入可控窗口状态与通知队列
    const emitted = [];
    const state = { mainWindow: null, miniWindow: null, silent: false, lastNotifySig: '', lastNotifyTime: 0 };
    const harness = `
      let mainWindow = __s.mainWindow;
      let miniWindow = __s.miniWindow;
      let dm = { getSettings: () => ({ silent: __s.silent }) };
      let notifyQueue = __s.notifyQueue;
      let lastNotifySig = __s.lastNotifySig;
      let lastNotifyTime = __s.lastNotifyTime;
      let NOTIFY_NEW_MESSAGE = { zh: '新消息' };
      let getAppLang = () => 'zh';
      // 供变异测试 M1 复现旧「窗口可见只放提示音」路径（基线不触发）
      let pendingNotifySound = null;
      function flushNotifySound() {
        if (!pendingNotifySound) return;
        __s.processNotifyQueue([{ action: 'sound', item: pendingNotifySound }], lastNotifySig, lastNotifyTime);
        pendingNotifySound = null;
      }
      function processNotifyQueue() { __s.processNotifyQueue(notifyQueue, lastNotifySig, lastNotifyTime); }
      ${anyFn}
      ${showFn}
      return { showNotifyCard, anyNotifyWindowVisible };
    `;
    const factory = new Function('__s', transpile(harness));
    const make = (mainVisible, miniVisible, silent = false, now = 100000) => {
      const queue = [];
      emitted.length = 0;
      const s = {
        mainWindow: { isVisible: () => mainVisible, isMinimized: () => false },
        miniWindow: { isVisible: () => miniVisible, isMinimized: () => false },
        silent,
        lastNotifySig: '',
        lastNotifyTime: 0,
        notifyQueue: queue,
        processNotifyQueue: (q, sig, time) => {
          state.lastNotifySig = sig;
          state.lastNotifyTime = time;
          for (const item of q) emitted.push({ action: item.action || 'show', item: item.item || item });
        },
      };
      const mod = factory(s);
      state.now = now;
      return { mod, s, queue, emitted };
    };
    const item = { chatType: 'single', chatId: 'r1', name: '角色', content: '你好' };

    // 场景 1：主窗可见 → 不弹卡片、不发 action:'sound'
    {
      const { mod, queue, emitted: e } = make(true, false);
      mod.showNotifyCard(item);
      check('A3 主窗可见：卡片队列为空，且零 action:\'sound\' 下发',
        queue.length === 0 && e.length === 0 && !mainCode.includes("action: 'sound'"));
    }
    // 场景 2：小窗可见 → 不弹卡片、不发 action:'sound'
    {
      const { mod, queue, emitted: e } = make(false, true);
      mod.showNotifyCard(item);
      check('A4 小窗可见：卡片队列为空，且零 action:\'sound\' 下发',
        queue.length === 0 && e.length === 0);
    }
    // 场景 3：双窗均隐藏 → 投递 action:'show'（随后 notify.ts show() 播 notification）
    {
      const { mod, queue, emitted: e } = make(false, false);
      mod.showNotifyCard(item);
      check('A5 双窗隐藏：投递一张卡片（action:\'show\'）',
        queue.length === 1 && e.length === 1 && e[0].action === 'show' && e[0].item.chatId === 'r1');
    }
    // 场景 4：双窗隐藏 + silent → 静默模式首行拦截
    {
      const { mod, queue } = make(false, false, true);
      mod.showNotifyCard(item);
      check('A6 静默模式：双窗隐藏也不弹卡片', queue.length === 0);
    }
    // 场景 5：1.5s 防抖去重保留
    {
      const { mod, queue, s } = make(false, false);
      s.lastNotifySig = 'single:r1:你好';
      s.lastNotifyTime = 100000;
      // 直接替换全局 Date.now 仅在本闭包内不可行，改以真实时钟验证连续两次同一签名
      const m2 = make(false, false);
      m2.mod.showNotifyCard(item);
      m2.mod.showNotifyCard({ ...item });
      check('A7 同签名 1.5s 防抖去重仍生效', m2.emitted.length === 1);
    }
  }

  // notify.ts 的 show() 是唯一 notification 播放入口；聊天/角色自定义优先级保留
  const notifySrc = read(NOTIFY);
  check('A8 notify.ts 仅 show() 播放 notification，且无 action:\'sound\' 分支',
    /function show\(data: any\): void \{[\s\S]{0,1200}?void playNotifySound\(data\.chat\);/.test(notifySrc) &&
    !/action === 'sound'/.test(notifySrc));
  const playSoundFn = fnBlock(notifySrc, 'async function playNotifySound(');
  check('A9 playNotifySound 保留 聊天自定义 > 角色自定义 > 全局 notification 优先级',
    !!playSoundFn && /chat\.soundPath/.test(playSoundFn) && /api\.getRole\(chat\.chatId\)/.test(playSoundFn) &&
    /playSoundSync\('notification', \{ characterSound \}\)/.test(playSoundFn));

  // 全量核查 showNotifyCard 调用点：零 force 实参（排除函数定义后恰好 8 处）
  const callSites = [...mainSrc.matchAll(/(?<!function )showNotifyCard\(/g)];
  check('A10 showNotifyCard 共有 8 处调用点且全部无第二实参 force',
    callSites.length === 8 &&
    !/showNotifyCard\(\{[\s\S]{0,800}?\},\s*(?:true|false|isProactive|notifyForce|\!\!)/.test(mainCode));
  check('A11 pushMediaUnread / cardShown 统一以 anyNotifyWindowVisible() 为门控',
    !/notifyForce/.test(mainCode) &&
    /const cardWillShow = !anyWindowVisible;/.test(mainCode) &&
    (mainCode.match(/const cardWillShow = !anyWindowVisible;/g) || []).length === 2);

  // ==================== ② popup 音效彻底删除 ====================
  const soundSrc = read(SOUND);
  const soundCode = stripComments(soundSrc);
  const settingsSrc = read(SETTINGS);
  const settingsCode = stripComments(settingsSrc);
  const soundType = (soundCode.match(/export type SoundType = ([^;]+);/) || [])[1] || '';
  const soundTypes = soundType.split('|').map((s) => s.trim().replace(/^'|'$/g, '')).filter(Boolean);
  check('B1 SoundType 恰好 5 类，无 popup，保留 miniPopup/notification/messageSend/error/click',
    soundTypes.length === 5 && !soundTypes.includes('popup') &&
    ['miniPopup', 'notification', 'messageSend', 'error', 'click'].every((t) => soundTypes.includes(t)));
  check('B2 USER_THEME / SOUND_FILE_NAMES / BUILTIN / SoundCustom 零 popup 键',
    !/\bpopup\s*:/.test(soundCode) && !/playSoundSync\('popup'\)/.test(soundCode) &&
    !/setBeforeConfirm/.test(soundCode));
  check('B3 src/ipc.ts 零 _beforeConfirm / setBeforeConfirm',
    !/_beforeConfirm|setBeforeConfirm/.test(read('src/ipc.ts')));
  check('B4 主窗与小窗随机事件弹窗零 playSoundSync(\'popup\')',
    !/playSoundSync\('popup'\)/.test(read(CHAT) + read(MINI)));

  // 行为级：真执行 SOUND_ROWS，核验每一项 labelKey 在 10 处 i18n 均存在且非空
  const rowsBlock = (settingsSrc.match(/const SOUND_ROWS:[^=]*=\s*\[[\s\S]*?\];/) || [])[0];
  check('B5 可截取 Settings.tsx 的 SOUND_ROWS 数组', !!rowsBlock && /const SOUND_ROWS/.test(rowsBlock));
  let rows = [];
  if (rowsBlock) {
    const js = transpile(rowsBlock + '\nreturn SOUND_ROWS;');
    rows = new Function(js)();
  }
  check('B6 SOUND_ROWS 恰好 5 行，无 popup / settings.soundPopup（设置搜索无空候选项）',
    rows.length === 5 && rows.every((r) => r.type !== 'popup' && r.labelKey !== 'settings.soundPopup') &&
    !/settings\.soundPopup/.test(settingsSrc));

  const i18nBlobs = I18N_FILES.map((f) => read(f));
  const allI18n = i18nBlobs.join('\n');
  check('B7 i18n 10 处零 settings.soundPopup', !/settings\.soundPopup/.test(allI18n));
  // 与 verify-i18n.mjs 同口径：translations.ts 的 zh / en 两个 block 分别建模，8 个 locale 用 JSON.parse
  const transSrc = i18nBlobs[0];
  const zhBlock = transSrc.slice(transSrc.indexOf('  zh: {'), transSrc.indexOf('  en: {'));
  const enBlock = transSrc.slice(transSrc.indexOf('  en: {'));
  const parseDict = (s) => Object.fromEntries(
    [...s.matchAll(/'([A-Za-z0-9_.-]+)':\s*'((?:[^'\\]|\\.)*)'/g)].map((m) => [m[1], m[2]])
  );
  const dicts = [
    { name: 'translations.ts[zh]', dict: parseDict(zhBlock) },
    { name: 'translations.ts[en]', dict: parseDict(enBlock) },
    ...LOCALES.map((l) => ({ name: `${l}.json`, dict: JSON.parse(read(`src/i18n/locales/${l}.json`)) })),
  ];
  const missingLabels = [];
  for (const { name, dict } of dicts) {
    for (const row of rows) {
      const value = dict[row.labelKey];
      if (typeof value !== 'string' || !value.trim()) missingLabels.push(`${name}:${row.labelKey}`);
    }
  }
  check('B8 5 个音效设置候选的 labelKey 在 10 处语言均非空（无空候选项）',
    missingLabels.length === 0, missingLabels.join(', '));
  check('B9 settings.soundThemeDesc 10 处均从「6 类」改为「5 类」',
    i18nBlobs.every((b) => {
      const m = b.match(/settings\.soundThemeDesc['"]:\s*['"]([^'"]+)['"]/);
      return !!m && !/six|sechs|seis|6\s*(類|種類|种类|가지|типов|типа|类|types|Soundtypen)/i.test(m[1]) &&
        /five|fünf|cinco|cinq|пять|5\s*(類|種類|种类|가지|типов|типа|类|types|Soundtypen)|五類|每类/i.test(m[1]);
    }));

  check('B10 内置合成 popup.wav 6 个文件已删除，用户自带 popup.mp3 保留不动',
    !fs.existsSync(path.join(ROOT, 'public/sounds/popup.wav')) &&
    ['aurora', 'crystal', 'wood', 'bubble', 'chime'].every((t) =>
      !fs.existsSync(path.join(ROOT, `public/sounds/themes/${t}/popup.wav`))) &&
    fs.existsSync(path.join(ROOT, 'public/sounds/themes/user/popup.mp3')) &&
    !soundCode.includes("'sounds/themes/user/popup.mp3'"));
  check('B11 scripts/gen-builtin-sounds.mjs 零 popup 配方',
    !/popup/.test(stripComments(read('scripts/gen-builtin-sounds.mjs'))));

  // ==================== ③ Skill 注入状态条删除 ====================
  check('C1 i18n 10 处零 skill.calling / skill.called / skill.callTip',
    !/skill\.(calling|called|callTip)/.test(allI18n));
  check('C2 主窗与小窗零 skillStatus 导入、零 skillCalls / skillCall / replyKey 状态条代码',
    [read(CHAT), read(MINI)].every((s) =>
      !/skillStatus|skillCalls|skillCall\??:|skill-call-status|replyKey|setSkillCalls|本轮已注入/.test(stripComments(s))));
  check('C3 主窗与小窗无状态条 JSX 渲染（skill-call-spinner / callTip / calling / called）',
    !/skill-call-spinner|skill-call-text|skill-call-check|t\('skill\.call/.test(read(CHAT) + read(MINI)));
  check('C4 styles/index.css 无 .skill-call-* 规则与 @keyframes skill-call-spin',
    !/\.skill-call-|@keyframes skill-call-spin/.test(stripComments(read(CSS))));
  check('C5 生产模块与测试/注入脚本已删除（只删 UI，不动技能注入逻辑）',
    !fs.existsSync(path.join(ROOT, 'src/utils/skillStatus.ts')) &&
    !fs.existsSync(path.join(ROOT, 'scripts/verify-skill-status.mjs')) &&
    !fs.existsSync(path.join(ROOT, 'scripts/i18n-skill-status.mjs')) &&
    fs.existsSync(path.join(ROOT, 'electron/skillRuntime.ts')));
  check('C6 文档（使用说明/GuideView/README）零「本轮已注入 Skill」文案',
    !/本轮已注入 Skill/.test(read('使用说明.md') + read('src/components/GuideView.tsx') + read('README.md')));

  return results;
}

let pass = 0;
let fail = 0;
const failures = [];
function report(results, tag = '') {
  for (const r of results) {
    if (r.ok) pass++;
    else {
      fail++;
      failures.push(r.name + (r.extra ? ` — ${r.extra}` : ''));
      console.log(`  FAIL${tag}  ${r.name}${r.extra ? '  <<< ' + r.extra : ''}`);
    }
  }
}
function section(t) { console.log('\n=== ' + t + ' ==='); }

section('A. showNotifyCard 行为级（真实函数驱动：可见静音 / 后台放卡片与提示音）');
section('B. 弹窗提示音 popup 零残留（SoundType / 设置 / 搜索 / i18n / 音频文件）');
section('C. Skill 注入状态条零残留（主窗 / 小窗 / i18n / CSS / 文档）');
const baseline = runAssertions();
for (const r of baseline) if (r.ok) console.log('  PASS  ' + r.name);
report(baseline);

// ==================== ④ 变异测试（证伪） ====================
section('D. 变异测试（≥3 组：注入旧行为必须变红，并自动还原）');
function mutate(file, from, to, label) {
  const full = path.join(ROOT, file);
  const before = sha(file);
  const src = fs.readFileSync(full, 'utf8');
  const idx = src.indexOf(from);
  if (idx < 0) {
    console.log(`  FAIL  变异基线 ${label}：找不到锚点`);
    fail++;
    return;
  }
  try {
    fs.writeFileSync(full, src.slice(0, idx) + to + src.slice(idx + from.length), 'utf8');
    let red = [];
    let err = '';
    try {
      red = runAssertions().filter((r) => !r.ok).map((r) => r.name);
    } catch (e) {
      err = String(e?.message || e);
    }
    const ok = red.length > 0 || !!err;
    if (ok) {
      pass++;
      console.log(`  PASS  变异 ${label}：${err ? '执行异常' : red.length + ' 条断言'}按预期变红（${(err || red.slice(0, 3).join('；'))}）`);
    } else {
      fail++;
      failures.push(`变异 ${label} 未使任何断言变红（假绿）`);
      console.log(`  FAIL  变异 ${label}：全部断言仍绿（假绿）`);
    }
  } finally {
    fs.writeFileSync(full, src, 'utf8');
    const after = sha(file);
    if (after !== before) {
      fail++;
      failures.push(`变异 ${label} 还原失败`);
      console.log(`  FAIL  变异 ${label}：文件未还原`);
    }
  }
}

mutate(
  MAIN,
  '  if (anyNotifyWindowVisible()) return;',
  "  if (anyNotifyWindowVisible()) { pendingNotifySound = item; flushNotifySound(); return; }",
  'M1 恢复「窗口可见只放提示音」路径'
);
mutate(
  SETTINGS,
  "  { type: 'notification', labelKey: 'settings.soundNotification' },",
  "  { type: 'notification', labelKey: 'settings.soundNotification' },\n  { type: 'popup', labelKey: 'settings.soundPopup' },",
  'M2 恢复设置页/搜索的 popup 候选项'
);
mutate(
  TRANS,
  "    'settings.soundNotification': '消息提示音效',",
  "    'settings.soundNotification': '消息提示音效',\n    'settings.soundPopup': '弹窗提示音',",
  'M3 恢复 i18n settings.soundPopup'
);
mutate(
  MINI,
  '        <div className="msg-meta">',
  '        {!isUser && skillCall && <div className="skill-call-status" title={t(\'skill.callTip\')} />}\n        <div className="msg-meta">',
  'M4 恢复小窗 Skill 状态条渲染'
);

console.log('\n' + '='.repeat(60));
console.log(`断言：${pass} 通过 / ${fail} 失败`);
if (failures.length) {
  console.log('\n失败明细：');
  failures.forEach((f) => console.log('  - ' + f));
}
process.exit(fail === 0 ? 0 : 1);
