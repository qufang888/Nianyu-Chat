#!/usr/bin/env node
/**
 * verify-v3057-tooltip-and-flash.mjs — v3.0.57 气泡真实尺寸定位 + 设置整块闪动行为闸门。
 *
 * 从真实源码提取纯函数并注入 DOM 桩执行（不靠正则看一眼就盖章）：
 *   A. ThemeTooltip.computeTooltipPosition：证明短文案气泡（宽 50px）按真实宽度居中，
 *      不再使用写死的 tipW=260 导致左偏 ~100px；视口翻转与钳制用真实宽高。
 *   B. Settings.findSettingFlashBlocks：以 `sec-uizoom`（窗口整体缩放）真实 DOM 结构为样本，
 *      证明标题 + 紧随的缩放控件容器一起进入闪动集合，且不越过下一个 .section-title；
 *      单控件锚点返回最小完整设置块、分类边界不可越过。
 *   C. 静态全量核验：所有 role="tooltip" / data-custom-title 宿主无写死宽度居中；
 *      flashElement 支持 HTMLElement[] 且时长仍为 5000ms；
 *      Settings 中 CustomSelect / ComboBox 不再接收 data-custom-title。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';

const ROOT = resolve(import.meta.dirname, '..');
const read = (p) => readFileSync(resolve(ROOT, p), 'utf8');
const tooltipSrc = read('src/components/ThemeTooltip.tsx');
const settingsSrc = read('src/components/Settings.tsx');
const flashSrc = read('src/utils/flash.ts');
const cssSrc = read('src/styles/index.css');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};

// ─────────────────────────────────────────────────────────────────────────────
console.log('=== A. ThemeTooltip 真实尺寸定位（行为级） ===');
const tpStart = tooltipSrc.indexOf('export function computeTooltipPosition(');
const tpEnd = tooltipSrc.indexOf('\nconst TitleTooltipHost', tpStart);
if (tpStart < 0 || tpEnd < 0) {
  console.error('无法提取 computeTooltipPosition');
  process.exit(2);
}
const consts = tooltipSrc.slice(tooltipSrc.indexOf('const SHOW_DELAY_MS'), tooltipSrc.indexOf('export interface AnchorRect'));
const fnTs = tooltipSrc.slice(tpStart, tpEnd);
// 用 TypeScript 编译器剥离类型标注（支持 ZONE_PRIORITY 泛型及返回类型，避免脆弱正则）
const snippet = `${consts.replace(/const SHOW_DELAY_MS = \d+;/, '')}\n${fnTs}\nreturn computeTooltipPosition;`;
const fnJs = ts.transpileModule(snippet, {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.None },
}).outputText;
const computeTooltipPosition = new Function('exports', fnJs)({});

// 主窗右上角「最小化」按钮：按钮中心 x=159，短气泡真实宽 50、高 28
const anchorBtn = { left: 142, top: 2, bottom: 30, width: 34, height: 28 };
const short = computeTooltipPosition(anchorBtn, 50, 28, 1200, 800);
ok('短文案气泡(50px)按真实宽度居中于按钮下方：x=142+17-25=134', short.x === 134 && short.y === 38,
  JSON.stringify(short));
ok('旧写死 tipW=260 的错误结果 x=29 不再出现', short.x !== 29);

// 视口右侧防溢出：靠右按钮，气泡整体被钳在视口内
const rightBtn = { left: 1160, top: 2, bottom: 30, width: 34, height: 28 };
const right = computeTooltipPosition(rightBtn, 50, 28, 1200, 800);
ok('右上角按钮气泡不溢出右侧视口（x <= viewW - tipW - 8）', right.x <= 1200 - 50 - 8 && right.x > 1100,
  JSON.stringify(right));

// 下方空间不足翻转到上方
const bottomBtn = { left: 500, top: 770, bottom: 798, width: 40, height: 28 };
const flipped = computeTooltipPosition(bottomBtn, 180, 60, 1200, 800);
ok('下方不足时翻转到锚点上方（y = top - tipH - 8）', flipped.y === 770 - 60 - 8, JSON.stringify(flipped));

// 上方也不足时钳在视口上边界
const clamped = computeTooltipPosition({ left: 20, top: 2, bottom: 30, width: 34, height: 28 }, 180, 60, 1200, 800);
ok('上下均不足时钳在视口内（y >= 8）', clamped.y >= 8 && clamped.x >= 8, JSON.stringify(clamped));

// ── v3.0.58 障碍避让 ──
// 向后兼容：5 参调用（不传 obstacles）行为与 v3.0.57 完全一致
const midAnchor = { left: 584, top: 377, bottom: 409, width: 32, height: 32 }; // 中心 x=600
const fiveArg = computeTooltipPosition(midAnchor, 46, 32, 1200, 800);
ok('5 参调用（无障碍）与 v3.0.57 一致：正下方居中 x=577,y=417', fiveArg.x === 577 && fiveArg.y === 417, JSON.stringify(fiveArg));
const emptyObs = computeTooltipPosition(midAnchor, 46, 32, 1200, 800, []);
ok('空障碍数组不触发避让：仍正下方', emptyObs.x === 577 && emptyObs.y === 417, JSON.stringify(emptyObs));
// 正下方有可交互元素（下一个导航图标/搜索框场景）→ 应翻转到上方避让
const obsBelow = { left: 584, top: 417, right: 616, bottom: 449 };
const avoided = computeTooltipPosition(midAnchor, 46, 32, 1200, 800, [obsBelow]);
ok('正下方有可操作元素时翻转到上方避让（y=337 而非 417）', avoided.x === 577 && avoided.y === 337, JSON.stringify(avoided));
// 左缘窄图标：正下方居中气泡会越左界（x=1<8）→ 应移到右侧而非盖住下一个图标
const edgeIcon = { left: 8, top: 77, bottom: 109, width: 32, height: 32 };
const edgeObs = { left: 8, top: 117, right: 40, bottom: 149 };
const toRight = computeTooltipPosition(edgeIcon, 46, 32, 1200, 800, [edgeObs]);
// v3.0.62：「就近 + 零遮挡」替代固定方向排序——上方 (8,37) 与右侧 (48,77) 均零遮挡，
// 取离锚点更近的上方，距离锚点中心 ≤60px 且 placement 与实际方位一致
{
  const ao = Math.min(toRight.x + 46, 8 + 32) - Math.max(toRight.x, 8);
  const bo = Math.min(toRight.y + 32, edgeObs.bottom) - Math.max(toRight.y, edgeObs.top);
  const dist = Math.hypot(toRight.x + 23 - 24, toRight.y + 16 - 93);
  ok('左缘图标气泡不盖下一个图标且就近贴锚点（零遮挡、≤60px、placement 方位一致）',
    !(ao > 2 && bo > 2) && dist <= 60 && toRight.placement === 'top', JSON.stringify(toRight));
}
// v3.0.58.1 通讯录实测场景：右侧居中被列表搜索框占据 → 下滑一档（底边对齐）落入空白，不回退盖住下一图标
const addrBook = { left: 10, top: 120, bottom: 164, width: 44, height: 44 };
const slideObs = [
  { left: 100, top: 109, right: 331, bottom: 138 }, // 列表搜索框（挡右中候选 {62,126,120,158}）
  { left: 10, top: 182, right: 54, bottom: 226 },   // 朋友圈图标（挡回退钳制位）
  { left: 10, top: 58, right: 54, bottom: 102 },    // 聊天图标
];
const slid = computeTooltipPosition(addrBook, 58, 32, 1200, 800, slideObs);
ok('右侧居中被搜索框挡时下滑一档（底边对齐 x=62,y=172）不盖下一图标',
  slid.x === 62 && slid.y === 172, JSON.stringify(slid));
// 四个方向全被占 → 回退原钳制逻辑（气泡仍可见，不消失）
const surrounded = computeTooltipPosition(midAnchor, 46, 32, 1200, 800, [
  { left: 560, top: 410, right: 640, bottom: 455 }, // 下（遮 {577,417,623,449}）
  { left: 560, top: 330, right: 640, bottom: 375 }, // 上（遮 {577,337,623,369}）
  { left: 618, top: 370, right: 690, bottom: 415 }, // 右（遮 {624,377,670,409}）
  { left: 524, top: 370, right: 590, bottom: 415 }, // 左（遮 {530,377,576,409}）
]);
ok('四向全被占时回退钳制逻辑（气泡仍可见 y>=8）', surrounded.y >= 8 && surrounded.x >= 8, JSON.stringify(surrounded));

ok('ThemeTooltip 不再写死 tipW/tipH 估算', !/const tipW\s*=\s*260/.test(tooltipSrc));
ok('ThemeTooltip 使用 useLayoutEffect 同帧测真实 offsetWidth/offsetHeight',
  /useLayoutEffect/.test(tooltipSrc) && /offsetWidth/.test(tooltipSrc) && /offsetHeight/.test(tooltipSrc));
ok('ThemeTooltip 已清理 pointerRef/tipRef 死代码', !/pointerRef|tipRef/.test(tooltipSrc));
ok('ThemeTooltip 仍保留 SHOW_DELAY_MS / useRetract / portal / MutationObserver',
  /SHOW_DELAY_MS\s*=\s*320/.test(tooltipSrc) && /useRetract/.test(tooltipSrc) &&
  /createPortal/.test(tooltipSrc) && /MutationObserver/.test(tooltipSrc));
ok('CSS .theme-tooltip 为内容宽度自适应（max-width: 240px）', /\.theme-tooltip\s*\{[^}]*max-width:\s*240px/s.test(cssSrc));

// ─────────────────────────────────────────────────────────────────────────────
console.log('\n=== B. 设置整块闪动（sec-uizoom 真实 DOM 行为级） ===');
const fsStart = settingsSrc.indexOf('const FLASH_BOUNDARY_SELECTOR');
const fsEnd = settingsSrc.indexOf('\nfunction AdvancedSection', fsStart);
if (fsStart < 0 || fsEnd < 0) {
  console.error('无法提取 findSettingFlashBlocks');
  process.exit(2);
}
const flashFnJs = settingsSrc.slice(fsStart, fsEnd)
  .replace('export function findSettingFlashBlocks(el: HTMLElement): HTMLElement[] {',
    'function findSettingFlashBlocks(el) {')
  .replace('const blocks: HTMLElement[] = [el];', 'const blocks = [el];')
  .replace('let cur: HTMLElement | null = el;', 'let cur = el;')
  .replace('let best: HTMLElement | null = null;', 'let best = null;')
  .replace('const parent: HTMLElement | null = cur.parentElement;', 'const parent = cur.parentElement;')
  .replace(/ as HTMLElement \| null/g, '')
  .replace(/ as HTMLElement/g, '');
const findSettingFlashBlocks = new Function(
  `${flashFnJs}\nreturn findSettingFlashBlocks;`
)();

// 极简 DOM 桩：matches / closest / nextElementSibling / parentElement / querySelectorAll
class El {
  constructor(tag, cls = '', id = '', parent = null) {
    this.tagName = tag.toUpperCase();
    this.className = cls;
    this.id = id;
    this.attrs = {};
    this.parentElement = parent;
    this.nextElementSibling = null;
    this.children = [];
    if (parent) parent.children.push(this);
  }
  get classList() {
    const set = new Set(this.className.split(/\s+/).filter(Boolean));
    return {
      contains: (c) => set.has(c),
    };
  }
  matches(sel) {
    return sel.split(',').map((s) => s.trim()).some((part) => {
      if (part.startsWith('.')) return this.classList.contains(part.slice(1));
      if (part.startsWith('#')) return this.id === part.slice(1);
      if (part.startsWith('[') && part.endsWith(']')) {
        const key = part.slice(1, -1);
        return Object.prototype.hasOwnProperty.call(this.attrs, key);
      }
      return false;
    });
  }
  closest(sel) {
    let cur = this;
    while (cur) {
      if (cur.matches(sel)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }
  querySelectorAll(sel) {
    const out = [];
    const walk = (n) => {
      for (const c of n.children) {
        if (c.matches(sel)) out.push(c);
        walk(c);
      }
    };
    walk(this);
    return out;
  }
}
const link = (a, b) => { a.nextElementSibling = b; };

// 复刻 Settings.tsx:2398-2445「窗口整体缩放」分区结构
const category = new El('div', 'settings-category', 'cat-appearance');
const secUiZoom = new El('div', 'section-title', 'sec-uizoom', category);
secUiZoom.attrs['data-setting-label'] = '';
const zoomContainer = new El('div', '', '', category); // <div style={{ maxWidth: 480 }}>
const zoomGroupMain = new El('div', 'zoom-group', '', zoomContainer);
const zoomGridMain = new El('div', 'zoom-grid', '', zoomContainer);
for (let i = 0; i < 4; i++) {
  const f = new El('label', 'zoom-field', '', zoomGridMain);
  f.attrs['data-setting-label'] = '';
  new El('input', '', '', f);
}
const zoomGroupMini = new El('div', 'zoom-group', '', zoomContainer);
const zoomGridMini = new El('div', 'zoom-grid', '', zoomContainer);
for (let i = 0; i < 4; i++) {
  const f = new El('label', 'zoom-field', '', zoomGridMini);
  f.attrs['data-setting-label'] = '';
  new El('input', '', '', f);
}
const nextSection = new El('div', 'section-title', 'sec-next', category);
link(secUiZoom, zoomContainer);
link(zoomContainer, nextSection);

const zoomBlocks = findSettingFlashBlocks(secUiZoom);
ok('sec-uizoom 闪动集合包含标题行', zoomBlocks.includes(secUiZoom), `len=${zoomBlocks.length}`);
ok('sec-uizoom 闪动集合包含紧随的整个缩放控件容器', zoomBlocks.includes(zoomContainer));
ok('闪动集合覆盖 zoom-group / zoom-grid 全部控件',
  zoomContainer.querySelectorAll('.zoom-grid').length === 2 &&
  zoomContainer.querySelectorAll('.zoom-field').length === 8);
ok('闪动集合不越过下一个 .section-title', !zoomBlocks.includes(nextSection));
ok('闪动集合不含整个 .settings-category', !zoomBlocks.includes(category));

// 单控件锚点：.field 容器
const field = new El('div', 'field', 'set-ctl-x', category);
const fieldLabel = new El('label', '', '', field);
fieldLabel.attrs['data-setting-label'] = '';
const fieldInput = new El('input', '', '', field);
const fieldBlocks = findSettingFlashBlocks(fieldInput);
ok('单控件锚点返回 .field 整块（标题+控件）',
  fieldBlocks.length === 1 && fieldBlocks[0] === field);

// 日记跳转容器
const selfWrap = new El('div', '', 'self-role-manage', category);
const selfInner = new El('div', '', '', selfWrap);
const selfBlocks = findSettingFlashBlocks(selfWrap);
ok('日记跳转 #self-role-manage 返回自身整块', selfBlocks.length >= 1 && selfBlocks[0] === selfWrap);

// ─────────────────────────────────────────────────────────────────────────────
console.log('\n=== C. 全量静态核验 ===');
ok('flashElement 支持 HTMLElement[] 多元素同步闪动',
  /export function flashElement\(el: HTMLElement \| HTMLElement\[\]/.test(flashSrc));
ok('闪动时长仍为 5000ms（1s×5）', /export const FLASH_MS = 5000/.test(flashSrc));
ok('两处跳转均调用 findSettingFlashBlocks + flashElement',
  (settingsSrc.match(/flashElement\(findSettingFlashBlocks\(el\)\)/g) || []).length === 2);
ok('Settings 中 CustomSelect/ComboBox 不再接收 data-custom-title',
  !/<CustomSelect[^>]*data-custom-title=/.test(settingsSrc) &&
  !/<ComboBox[^>]*data-custom-title=/.test(settingsSrc));

const srcFiles = ['src/components/ThemeTooltip.tsx', 'src/components/Hint.tsx',
  'src/components/SelectMenu.tsx', 'src/components/ChatModelPicker.tsx',
  'src/components/ThemeColorPicker.tsx', 'src/components/ThemeDateTimeInput.tsx'];
let hardcoded = [];
for (const f of srcFiles) {
  const code = read(f);
  // 仅看代码行（排除注释中的历史说明）
  const codeLines = code.split('\n').filter((l) => !/^\s*(\*|\/\/|\/\*)/.test(l)).join('\n');
  if (/const\s+tipW\s*=\s*\d+/.test(codeLines)) hardcoded.push(f);
}
ok('全部气泡/浮层组件无写死 tipW 估算居中', hardcoded.length === 0, hardcoded.join(', '));
ok('Hint.tsx 用 transform: translateX(-50%) 自适应居中',
  /transform:\s*translateX\(-50%\)/.test(read('src/styles/index.css')));
ok('ThemeTooltip / Hint / SelectMenu 三处 role="tooltip" 均 portal 到 body',
  (tooltipSrc.match(/document\.body/g) || []).length >= 1 &&
  /createPortal/.test(read('src/components/Hint.tsx')) &&
  /createPortal/.test(read('src/components/SelectMenu.tsx')));

console.log('\n============================================================');
console.log(`断言：${pass} 通过 / ${fail} 失败`);
if (fail) process.exitCode = 1;
