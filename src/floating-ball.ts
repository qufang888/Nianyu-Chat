// 念语 · 桌面悬浮球（三窗口渲染端）
// 同一 floating-ball.html 由三个独立 BrowserWindow 加载，query ?role 区分：
//   role=ball  → 球窗（68x68 恒定）：球体 + 未读角标 + 生视频进度环 + 拖拽/点击/右键转发
//   role=panel → 面板窗（320x460）：快捷聊天面板 + 条目右键菜单，独立弹出/收回动画
//   role=menu  → 菜单窗（180x140）：球右键应用菜单（退出/本次关闭/置顶），独立弹出/缩入动画
// 交互区域：主进程对各窗 setIgnoreMouseEvents(true,{forward:true})，透明区穿透到下层窗口；
// 本端在球体/面板/菜单上方时切回可交互（ballSetIgnore/panelIgnore/menuIgnore(false)），离开时恢复穿透。
// 拖拽：主进程每 16ms 轮询系统光标直接 setPosition（球窗移动、面板窗跟随），
// v2.3.110 起菜单窗显示中也按同一 delta 跟随球窗（纯 setPosition 位移，无 CSS 动画），
// 渲染端仅发起止信号。
// 展开/收起决策全部在主进程 hover 状态机（160ms 防抖），本端只上报 hover 与播放动画。
import './theme/variables.css';
import { sortChats, togglePinnedChat, applyDragOrder } from './utils/chatOrdering';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from './theme/ThemeContext';
import DynamicCursor from './cursor/DynamicCursor';
import { CURSOR_FORCE_HIDE_EVENT } from './cursor/types';
import {
  applyBallCursorLevel,
  applyCursorNeverBlankGuard,
  clearAllNativeSuppression,
} from './cursor/nativeCursorGuard';
import { applyAnimControl, animMs, readAnimSpeed } from './utils/animControl';
import { translate, type Lang } from './i18n/translations';
import { installGlobalSoundListeners } from './utils/sound';
// v3.0.31：字体切换在悬浮球三窗同步（ThemeProvider 只包了 DynamicCursor，需显式应用）
import { ensureFontFaces, resolveFontStack } from './utils/fontRegistry';

const api = (window as any).api;

// 悬浮球三窗（球/面板/菜单）是独立渲染进程，需各自安装全局音效监听，
// 否则球上的点击/弹窗等交互静默（与主窗、桌宠窗一致的处理）。
installGlobalSoundListeners();

// ===== v2.3.126：动态光标开关的本窗镜像（修复 Bug A/C：关闭动态光标后球/面板原生光标永久消失）=====
// 根因：球/面板窗在右键菜单弹出时会加 body.cursor-hidden（隐藏原生光标，让菜单窗动态光标独占）。
// 该类原先无条件添加——动态光标关闭时 DynamicCursor 的 effect 提前 return（监听器全不挂），
// 没有任何路径摘掉 cursor-hidden → 球/面板窗原生光标永久消失（用户只能重启恢复）。
// 修法：把 settings.customCursor.enabled 镜像到本窗（初始化拉一次 + 设置变更时刷新），
// 菜单弹出处理器仅在动态光标启用时才加 cursor-hidden；关闭动态光标时原生光标始终可见。
let dynCursorEnabled = false; // 动态光标总开关（settings.customCursor.enabled）的本窗镜像
// v3.0.32：球/面板各自的主进程权威 level 镜像。异步设置回包必须按当前所有权补压制，
// 不能在穿透态错误补回 NATIVE_HIDDEN_CLASS（那会让原生光标在球窗永久消失）。
let ballOwnedInside = false;
let panelOwnedInside = false;
// v3.0.36：球窗「可交互态（穿透关闭）」的渲染端镜像。
// 主进程 owner 电平只回答「该不该由球窗出光标」，不携带「窗口此刻是否可交互」；
// 穿透态下本窗 CSS cursor:none 不生效（光标由下层窗口绘制），故 GATE 的解除必须与
// 可交互态严格成对，否则出现「穿透 + GATE 已摘 + 动态字形」= 双光标。
let ballInteractive = false;

// v3.0.1-beta.4：本窗是独立 document（无 React 上下文 → 无 useI18n），
// 故直接用 translate(lang, key) 取文案；lang 由 settings.lang 镜像而来。
let curLang: Lang = 'zh';
const tr = (key: string, vars?: Record<string, string | number>): string => translate(curLang, key, vars);
function setupCursorEnabled(getOwned: () => boolean): void {
  const pull = (): void => {
    if (api?.getSettings) {
      api.getSettings()
        .then((s: any) => {
          dynCursorEnabled = !!s?.customCursor?.enabled;
          // v3.0.32：异步设置回包必须按「动态光标开启 && 本窗拥有光标」补压制；
          // 旧实现无条件 toggle，会在穿透态错误补回 NATIVE_HIDDEN_CLASS，
          // 或在本窗已拥有光标时漏补，造成原生/动态双现。
          applyBallCursorLevel(document, { enabled: dynCursorEnabled, owned: getOwned() });
          // v3.0.23：关闭动态光标时把菜单弹出期间补回的 cursor-hidden 一并清掉。
          if (!dynCursorEnabled) clearAllNativeSuppression(document);
        })
        .catch(() => {});
    }
  };
  pull();
  if (api?.onSettingsChanged) api.onSettingsChanged(pull);
}

const BALL = 60;
const BALL_L = 4; // 球 DOM 相对球窗左上角内边距（与主进程 BALL_PAD 同步；角标溢出 4px 恰好仍在窗内）
const BALL_T = 4;
const PANEL_W = 320; // 面板窗尺寸（与主进程 PANEL_W/PANEL_H 同步）
const PANEL_H = 460;
const PANEL_PAD = 14; // 面板 DOM 相对面板窗内边距（与主进程方向偏移公式同步）
/**
 * 菜单缩入动画播完的等待余量（动画 160ms linear + 20ms 余量，与主进程约定一致）。
 *
 * v2.3.97：这里的 CSS 已改成 `calc(.16s * var(--anim-speed, 1))`，所以等待时长**必须同步缩放**
 * （`base * speed`，注意是**乘**——`--anim-speed` 是时长倍率不是速度倍率），
 * 否则速度调慢时动画还在播、JS 已把 DOM 摘掉（菜单凭空消失）。
 * 与 `useRetract.RETRACT_MS` 同理，见 {@link menuHideAnimMs}。
 */
const MENU_HIDE_ANIM_MS = 180;

/** 按当前速度倍率缩放菜单延迟卸载时长；倍率从本 document 的 `--anim-speed` 读（各窗独立） */
function menuHideAnimMs(): number {
  return Math.round(MENU_HIDE_ANIM_MS * readAnimSpeed(document));
}

type UnreadItem = {
  key: string;
  chatType: string;
  chatId: string;
  roleName: string;
  content: string;
  avatar: string;
  count: number;
  ts: number;
};

type ChatItem = {
  chat_type: string;
  chat_id: string;
  name: string;
  chat_name?: string;
  avatar_path: string;
  last_message: string;
  member_count?: number;
};

type Dir = { h: 'right' | 'left'; v: 'down' | 'up' };

function baseCSS(): string {
  return `
  html,body{margin:0;padding:0;width:100%;height:100%;background:transparent;overflow:hidden;
    font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif;
    -webkit-user-select:none;user-select:none;}
  /* 动态光标启用时隐藏原生光标（主窗口由 index.css 提供，悬浮球两窗各自自带此规则） */
  body.cursor-hidden, body.cursor-hidden *{cursor:none !important;}
  /* v3.0.21：独立压制层——不随 DynamicCursor 引擎的合成 mouseout / 空闲隐藏而解除 */
  body.cursor-native-hidden, body.cursor-native-hidden *{cursor:none !important;}
  #root{width:100%;height:100%;position:relative;}

  .fb-ball{position:absolute;left:${BALL_L}px;top:${BALL_T}px;width:${BALL}px;height:${BALL}px;
    border-radius:50%;cursor:grab;
    background:var(--color-primary);
    display:flex;align-items:center;justify-content:center;
    transition:transform calc(.12s * var(--anim-speed, 1)) ease;}
  .fb-ball:active{cursor:grabbing;transform:scale(.94);}
  .fb-ball svg{width:30px;height:30px;fill:var(--color-primary-text);}
  /* v3.0.64：仅赛博青柠（cyber）主题悬浮球中心图标优化。
     球底色与整体色调完全不变，仍为荧光绿 + 深墨绿；原纯黑实心气泡在亮绿底上轮廓糊成一团，
     现给气泡加柔和亮薄荷描边与轻投影、三点改为荧光绿，层次清晰且保持极客风。
     其余 13 套主题与本主题的球外所有区域均不受影响。 */
  [data-theme='cyber'] .fb-ball svg{
    fill:#0f1412;
    stroke:#e4fff2;
    stroke-width:1.1;
    stroke-linejoin:round;
    filter:drop-shadow(0 1px 3px rgba(6, 24, 16, 0.55));
  }
  [data-theme='cyber'] .fb-ball svg circle{
    fill:#39ff99;
    stroke:none;
    opacity:1;
  }
  .fb-ball.dragging{cursor:grabbing;transform:scale(.96);}

  /* 生视频轮巡进度：外圈环形进度 + 中心百分比（纯显示层，pointer-events:none 不影响交互） */
  .fb-prog{position:absolute;inset:0;pointer-events:none;display:none;}
  .fb-prog.show{display:block;}
  .fb-prog svg{width:100%;height:100%;transform:rotate(-90deg);fill:none;}
  .fb-prog circle{fill:none;stroke-width:4;}
  .fb-prog .bg{stroke:rgba(255,255,255,0.25);}
  .fb-prog .fg{stroke:var(--color-primary-text);stroke-linecap:round;transition:stroke-dashoffset calc(.25s * var(--anim-speed, 1)) linear;}
  .fb-prog-txt{position:absolute;inset:0;display:none;align-items:center;justify-content:center;
    font-size:15px;font-weight:800;color:var(--color-primary-text);pointer-events:none;text-shadow:0 1px 2px rgba(0,0,0,.45);}
  .fb-prog-txt.show{display:flex;}
  /* 进度显示时隐藏球内图标，让中心百分比数字清晰可读 */
  .fb-ball.gen > svg{visibility:hidden;}

  .fb-badge{position:absolute;top:-4px;right:-4px;min-width:18px;height:18px;padding:0 5px;
    box-sizing:border-box;border-radius:9px;background:#ff4d4f;color:#fff;
    font-size:11px;font-weight:700;line-height:18px;text-align:center;
    border:2px solid var(--color-bg);}

  /* ===== 面板（面板窗内布局：窗内边距 14，max-height = 460 - 14*2 = 432）===== */
  .fb-panel{position:absolute;left:${PANEL_PAD}px;top:${PANEL_PAD}px;width:${PANEL_W - PANEL_PAD * 2}px;
    max-height:${PANEL_H - PANEL_PAD * 2}px;box-sizing:border-box;
    background:var(--color-panel);backdrop-filter:blur(var(--blur));-webkit-backdrop-filter:blur(var(--blur));
    border:1px solid var(--color-border);border-radius:var(--radius);
    color:var(--color-text);display:flex;flex-direction:column;overflow:hidden;
    opacity:0;transform:translateY(-8px) scale(.98);pointer-events:none;
    /* linear 为硬性要求：弹出/收回（含拖动换向两阶段）动画共用同一缓动 */
    transition:opacity calc(.16s * var(--anim-speed, 1)) linear, transform calc(.16s * var(--anim-speed, 1)) linear;}
  .fb-panel.show{opacity:1;transform:translateY(0) scale(1);pointer-events:auto;}
  /* ===== 弹出方向镜像（挂在 #root 的 data-h / data-v 上，由主进程边界检测结果驱动）=====
     面板窗本体已按方向定位在球侧（主进程方向公式），窗内仅需水平/垂直镜像面板停靠边；
     up 模式浮现方向反向（translateY(8px)→0，与 down 模式对称） */
  #root[data-h='left'] .fb-panel{left:auto;right:${PANEL_PAD}px;}
  #root[data-v='up'] .fb-panel{top:auto;bottom:${PANEL_PAD}px;transform:translateY(8px) scale(.98);}
  #root[data-v='up'] .fb-panel.show{transform:translateY(0) scale(1);}
  .fb-panel-h{display:flex;align-items:center;justify-content:space-between;
    padding:12px 14px 8px;font-size:13px;font-weight:700;letter-spacing:.5px;}
  .fb-panel-h .cnt{font-size:11px;font-weight:600;color:var(--color-primary-ink);
    background:var(--color-hover);padding:2px 8px;border-radius:10px;}
  .fb-list{flex:1 1 auto;min-height:0;overflow-y:auto;padding:2px 8px 6px;display:flex;flex-direction:column;gap:2px;}
  .fb-list::-webkit-scrollbar{width:6px;}
  .fb-list::-webkit-scrollbar-thumb{background:var(--color-border);border-radius:3px;}
  .fb-row{display:flex;align-items:center;gap:10px;padding:8px 8px;border-radius:10px;cursor:pointer;
}
  .fb-row:hover{background:var(--color-hover);}
  .fb-av{flex:0 0 auto;width:38px;height:38px;border-radius:50%;
    background:var(--color-primary);
    display:flex;align-items:center;justify-content:center;
    font-size:16px;font-weight:700;color:var(--color-primary-text);object-fit:cover;
    background-size:cover;background-position:center;}
  .fb-row-body{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:2px;}
  .fb-row-name{font-size:13px;font-weight:600;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--color-text);}
  .fb-row-content{font-size:12px;color:var(--color-text-secondary);line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
  .fb-row-cnt{flex:0 0 auto;min-width:18px;height:18px;padding:0 5px;box-sizing:border-box;border-radius:9px;
    background:#ff4d4f;color:#fff;font-size:11px;font-weight:700;line-height:18px;text-align:center;}
  /* 置顶与拖拽排序指示 */
  .fb-row{position:relative;}
  .fb-row .fb-pin{flex:0 0 auto;font-size:11px;line-height:1;opacity:.95;}
  .fb-row.fb-pinned{background:var(--color-hover);}
  .fb-row.fb-dragging{opacity:.45;}
  .fb-row.fb-drag-over{box-shadow:inset 0 2px 0 var(--color-primary);}
  [data-glass='on'] .fb-row.fb-pinned{background:rgba(255,255,255,0.16);}
  .fb-empty{padding:22px 12px;text-align:center;font-size:12.5px;color:var(--color-text-secondary);}
  .fb-foot{padding:8px 14px 10px;font-size:11px;color:var(--color-text-secondary);text-align:center;border-top:1px solid var(--color-border);}
  /* v3.0.62：面板底部固定提示文字（悬浮球气泡功能已取消） */
  .fb-foot-hint{padding:2px 14px 9px;border-top:none;font-size:11px;font-weight:600;color:var(--color-primary-ink,var(--color-text));text-align:center;}

  /* 右键菜单（跟随主题；无阴影——菜单窗独立透明承载，与悬浮球整体无阴影风格一致）
     弹出/缩入动画 linear 0.16s（硬性要求，与面板动画同一缓动） */
  .fb-ctx{position:absolute;z-index:50;min-width:150px;box-sizing:border-box;
    background:var(--color-panel);backdrop-filter:blur(var(--blur));-webkit-backdrop-filter:blur(var(--blur));
    border:1px solid var(--color-border);border-radius:var(--radius-sm);
    color:var(--color-text);font-size:13px;padding:4px;
    opacity:0;transform:scale(.92);
    transition:opacity calc(.16s * var(--anim-speed, 1)) linear, transform calc(.16s * var(--anim-speed, 1)) linear;}
  .fb-ctx.show{opacity:1;transform:scale(1);}
  /* 菜单窗（role=menu）容器：铺满整个菜单窗，菜单固定在窗内 (10,10) 附近 */
  .fb-ctx-menu-host{position:absolute;inset:0;}
  .fb-ctx-item{padding:8px 12px;border-radius:6px;cursor:pointer;display:flex;align-items:center;gap:8px;user-select:none;white-space:nowrap;}
  .fb-ctx-item:hover{background:var(--color-hover);}
  .fb-ctx-aot-row{justify-content:flex-start;}
  /* v3.0.62 BUG-6：菜单置顶复选框改自绘，去掉 accent-color 原生外观依赖 */
  .fb-ctx-aot-row input{appearance:none;-webkit-appearance:none;cursor:pointer;width:15px;height:15px;
    margin:0;flex-shrink:0;display:inline-grid;place-content:center;vertical-align:middle;
    border:1px solid var(--color-border);border-radius:4px;background:var(--color-input-bg);}
  .fb-ctx-aot-row input:checked{background:var(--color-primary);border-color:var(--color-primary);}
  /* v3.0.62 BUG-2：勾号必须用主色背景上的前景色 --color-primary-text；
     旧 --color-primary-ink 未染色时恒等于 --color-primary，导致勾号与底色同色「消失」。
     悬浮球独立文档的 --color-primary-text 由 setupTheme 按主题对比度染色（≥4.5:1）。 */
  .fb-ctx-aot-row input::after{content:'';width:7px;height:4px;opacity:0;
    border-left:2px solid var(--color-primary-text);
    border-bottom:2px solid var(--color-primary-text);
    transform:rotate(-45deg) translate(.5px,-1px);}
  .fb-ctx-aot-row input:checked::after{opacity:1;}
  input[type='checkbox']:checked::after{
    border-left-color:var(--color-primary-text);
    border-bottom-color:var(--color-primary-text);
    opacity:1;}

  /* v2.3.122：毛玻璃效果开关（原「毛玻璃」主题的悬浮球观感，现为每主题开关）。
     面板/行悬停/置顶行随开关叠加半透明（color-mix 只降 alpha、保留主题自身配色），
     配合上方 backdrop-filter 形成磨砂；不再有玻璃主题专属的深底/紫色覆写（配色不变）。 */
  [data-glass='on'] .fb-panel{
    background:color-mix(in srgb, var(--color-panel) 90%, transparent);
  }
  [data-glass='on'] .fb-row:hover{ background:rgba(255,255,255,0.16); }

  /* 动效开关（animMode='all-off' 时根元素挂 .anim-off）：全局禁用所有 CSS 动画/过渡，
     与主界面 index.css 的 .anim-off 规则同语义（覆盖 .fb-panel/.fb-ctx/.fb-ball 等全部动画）。
     'custom' 档不挂 .anim-off，改由 data-anim-off 逐组门禁（见 src/utils/animControl.ts）。 */
  .anim-off, .anim-off *, .anim-off *::before, .anim-off *::after {
    animation: none !important; transition: none !important;
  }
  /* v3.0.60：隐藏窗口主题瞬时收敛（主进程 theme:apply immediate=true 时挂一帧） */
  html.theme-snap, html.theme-snap *, html.theme-snap *::before, html.theme-snap *::after {
    animation: none !important; transition: none !important;
  }
  `;
}

function ballSVG(): string {
  return `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M4 5.5C4 4.67 4.67 4 5.5 4h13c.83 0 1.5.67 1.5 1.5v9c0 .83-.67 1.5-1.5 1.5H9l-4 3.5v-3.5H5.5C4.67 16 4 15.33 4 14.5v-9Z"/>
    <circle cx="8.5" cy="9" r="1.2" fill="currentColor" opacity="0.75"/>
    <circle cx="12" cy="9" r="1.2" fill="currentColor" opacity="0.75"/>
    <circle cx="15.5" cy="9" r="1.2" fill="currentColor" opacity="0.75"/>
  </svg>`;
}

function escapeHTML(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c)
  );
}

// 交互/穿透切换 + 动态光标门控（两窗各自独立 gate，channel 由调用方传入）：
// - on=true（鼠标在本窗不透明区域上）：关闭穿透，正常收事件 → 光标门控解除，动态光标正常显示
// - on=false（鼠标离开）：恢复穿透。穿透模式主进程只转发 mousemove，窗口收不到 mouseleave，
//   光标会残留，故加 cursor-gate-off 门控类（DynamicCursor 忽略指针事件），
//   并派发合成 mouseout 触发 DynamicCursor 立即隐藏、恢复原生光标。
function makeInteractive(ignoreFn: ((ignore: boolean) => void) | undefined) {
  function setInteractive(on: boolean): void {
    if (ignoreFn) ignoreFn(!on);
    // v3.0.32：三态（gate / native-hidden / hidden）统一由纯函数收敛。
    // on=true 必须补回 NATIVE_HIDDEN_CLASS（旧实现只解 gate，level=false 沿摘掉压制后
    // 永远补不回来 → 原生光标与动态字形同时出现）；on=false 仍走既有 force hide + guard。
    applyBallCursorLevel(document, { enabled: dynCursorEnabled, owned: on, dragging: false });
    if (!on) {
      // v2.3.x：进入穿透态**立即**门控隐藏动态光标，不再等 120ms 防抖。穿透模式下窗口仍会收到
      // 主进程 forward 的 mousemove，若不立即 gate，光标会按窗口相对坐标绘制，被「困」在小窗矩形内。
      document.dispatchEvent(new MouseEvent('mouseout'));
      // v3.0.23：合成 mouseout 在引擎 inside=false 时会被忽略 → 无条件事件兜底，
      // 保证 HIDDEN_CLASS 一定被摘，避免穿透态「原生压制层 + 无字形」双消失。
      document.dispatchEvent(new Event(CURSOR_FORCE_HIDE_EVENT));
      applyCursorNeverBlankGuard(document, false);
    }
  }
  return setInteractive;
}

function injectCSS(): HTMLElement {
  const styleEl = document.createElement('style');
  document.head.appendChild(styleEl);
  styleEl.textContent = baseCSS();
  return styleEl;
}

// ===== 主题同步（三窗各自刷新）=====
/** 解析 CSS #rgb / #rrggbb / rgb(r,g,b) 为 [r,g,b]，非法返回 null */
function parseCssRgb(color: string): [number, number, number] | null {
  const s = (color || '').trim();
  if (s.startsWith('#')) {
    let h = s.slice(1);
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16),
    ];
  }
  const m = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/** WCAG 2.x 对比度（1~21）；任一色非法返回 null */
function contrastOfCssColors(a: string, b: string): number | null {
  const ca = parseCssRgb(a);
  const cb = parseCssRgb(b);
  if (!ca || !cb) return null;
  const lum = (c: [number, number, number]): number => {
    const [r, g, bl] = c.map((v) => {
      const n = v / 255;
      return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const la = lum(ca), lb = lum(cb);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * v3.0.62 BUG-2：悬浮球独立文档没有主窗的运行时染色逻辑，
 * 勾选框勾号改用 --color-primary-text 后，14 套主题下仍有若干浅色主色
 * 与原 --color-primary-text 对比度 <4.5:1（如 wechat 2.38、dark 2.75、frost 4.49）。
 * 这里按目标主题（含 aura 自定义主色）实时染色 --color-primary-text：
 * 原值已 ≥4.5:1 时不动；否则在 #ffffff / #000000 中取对比更高者
 * （数学下限 ≥4.58:1，任何主色均满足无障碍要求），保证勾号在 :checked 底色上清晰可见。
 * 用离屏探针读取目标主题令牌并禁 transition，避免读到 @property 0.3s 插值中间值，
 * 也不打断真实窗口的主题过渡。
 */
function ensurePrimaryTextContrast(theme: string, auraAccent?: string): void {
  const root = document.documentElement;
  const validAccent = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(auraAccent || '') ? auraAccent! : '';
  const probe = document.createElement('div');
  probe.setAttribute('data-theme', theme);
  probe.style.cssText = 'position:fixed;left:-9999px;top:-9999px;transition:none!important;';
  root.appendChild(probe);
  let primary = '';
  let primaryText = '';
  try {
    const cs = getComputedStyle(probe);
    primary = cs.getPropertyValue('--color-primary').trim();
    primaryText = cs.getPropertyValue('--color-primary-text').trim();
  } finally {
    probe.remove();
  }
  if (theme === 'aura') {
    if (validAccent) {
      root.style.setProperty('--aura-accent', validAccent);
      root.style.setProperty('--color-primary', validAccent);
      primary = validAccent;
    } else {
      root.style.removeProperty('--aura-accent');
      root.style.removeProperty('--color-primary');
    }
  } else {
    root.style.removeProperty('--aura-accent');
    root.style.removeProperty('--color-primary');
  }
  const cr = contrastOfCssColors(primary, primaryText);
  if (cr !== null && cr >= 4.5) {
    root.style.removeProperty('--color-primary-text');
    return;
  }
  const white = contrastOfCssColors(primary, '#ffffff') ?? 0;
  const black = contrastOfCssColors(primary, '#000000') ?? 0;
  root.style.setProperty('--color-primary-text', white >= black ? '#ffffff' : '#000000');
}

function setupTheme(onChanged?: () => void): void {
  function applyTheme(theme?: string, auraAccent?: string): void {
    const t = theme || 'galaxy';
    document.documentElement.setAttribute('data-theme', t);
    ensurePrimaryTextContrast(t, auraAccent);
  }
  // v2.3.122：毛玻璃效果开关全局同步（与主窗 ThemeContext 的 data-glass 一致）
  function applyGlass(settings: any): void {
    if (settings?.glassEffect) document.documentElement.setAttribute('data-glass', 'on');
    else document.documentElement.removeAttribute('data-glass');
  }
  // 高级动画控制（v2.3.90）：总控 / 单控互斥。悬浮球是独立 document，
  // 总控关闭 → 上面 baseCSS 的 `.anim-off` 全局 kill 生效；
  // 单控模式 → 改用 `html[data-anim-off~="floatball"]` + 自动生成的 <style> 精确关掉本窗动画。
  // kind 传 'floating'：本窗用 .fb-* 系列选择器，与主窗口的分类法共用同一份 ANIM_GROUPS 定义。
  function applyAnim(settings: any): void {
    applyAnimControl(document, settings, 'floating');
  }
  function refreshTheme(): void {
    if (api && api.getSettings) {
      // 首次同步：立即从当前 document 读取 data-theme（宿主 HTML 或主窗已设置），避免首帧闪变（Bug 2）
      const currentTheme = document.documentElement.getAttribute('data-theme');
      if (currentTheme) applyTheme(currentTheme);
      api.getSettings()
        .then((s: any) => {
          applyTheme(s?.theme, s?.auraAccent);
          applyGlass(s);
          applyAnim(s);
          // v3.0.31：字体切换即时同步（导入不改字体；选择后经 settings:changed 到达这里）
          if (api?.listFonts) {
            void api.listFonts().then((fonts: any[]) => {
              ensureFontFaces(document, fonts || []);
              document.documentElement.style.setProperty('--font-family', resolveFontStack(s, fonts || []));
            }).catch(() => {});
          }
          // v3.0.1-beta.4：本窗语言镜像（面板/菜单文案走 translate()，需与主界面一致）
          if (s?.lang) curLang = s.lang as Lang;
        })
        .catch(() => {});
    }
  }
  refreshTheme();
  // v3.0.60：同步主题推送，先于 getSettings 异步回包落地；隐藏的面板/菜单窗瞬时收敛
  if (api && api.onThemeApply) {
    api.onThemeApply(({ theme: next, immediate }: { theme: string; immediate?: boolean }) => {
      const root = document.documentElement;
      if (immediate) {
        root.classList.add('theme-snap');
        applyTheme(next);
        void root.offsetHeight;
        requestAnimationFrame(() => root.classList.remove('theme-snap'));
      } else {
        applyTheme(next);
      }
    });
  }
  if (api && api.onSettingsChanged) {
    api.onSettingsChanged(() => {
      refreshTheme(); // 内部已同步刷新 anim 状态（同一次 getSettings 取回主题 + 动效开关）
      onChanged?.();
    });
  }
}

// ===================== 球窗渲染端 =====================
function mountBall(): void {
  injectCSS();
  // v2.3.126：镜像动态光标开关（必须在订阅 onBallMenuOpen 之前就绪，见 setupCursorEnabled 注释）
  // v3.0.36：本窗拥有光标 && 可交互（穿透关闭）才允许出动态光标（见 ballInteractive 注释）。
  setupCursorEnabled(() => ballOwnedInside && ballInteractive);
  const root = document.getElementById('root') as HTMLElement;

  let unreadCount = 0;
  let dragging = false;

  const ball = document.createElement('div');
  ball.className = 'fb-ball';
  ball.innerHTML = ballSVG();
  const badge = document.createElement('div');
  badge.className = 'fb-badge';
  badge.style.display = 'none';
  ball.appendChild(badge);
  root.appendChild(ball);

  // ===== 生视频轮巡进度（仅显示：外圈环形 + 中心百分比；悬浮球交互逻辑完全不变）=====
  const PROG_C = 2 * Math.PI * 27; // r=27 的周长，用于 stroke-dashoffset
  const prog = document.createElement('div');
  prog.className = 'fb-prog';
  prog.innerHTML =
    `<svg viewBox="0 0 60 60"><circle class="bg" cx="30" cy="30" r="27"/>` +
    `<circle class="fg" cx="30" cy="30" r="27" stroke-dasharray="${PROG_C}" stroke-dashoffset="${PROG_C}"/></svg>`;
  ball.appendChild(prog);
  const progTxt = document.createElement('div');
  progTxt.className = 'fb-prog-txt';
  ball.appendChild(progTxt);

  function setVideoProgress(percent: number): void {
    if (percent < 0) {
      // 生成结束（完成/失败）：悬浮球图标恢复常态
      prog.classList.remove('show');
      progTxt.classList.remove('show');
      ball.classList.remove('gen');
      return;
    }
    const p = Math.max(0, Math.min(100, Math.round(percent)));
    ball.classList.add('gen');
    prog.classList.add('show');
    progTxt.classList.add('show');
    progTxt.textContent = `${p}%`;
    const fg = prog.querySelector('.fg') as SVGCircleElement | null;
    if (fg) fg.style.strokeDashoffset = String(PROG_C * (1 - p / 100));
  }
  if (api && api.onBallVideoProgress) {
    api.onBallVideoProgress((data: any) => setVideoProgress(data?.percent ?? -1));
  }

  // v3.0.36：包装 makeInteractive 以镜像「可交互态」（makeInteractive 本体不变）。
  const setInteractiveRaw = makeInteractive(api?.ballSetIgnore);
  const setInteractive = (on: boolean): void => {
    ballInteractive = !!on;
    setInteractiveRaw(on);
  };

  // ===== 未读角标（后台来消息提示）=====
  function renderBadge(): void {
    if (unreadCount > 0) {
      badge.style.display = 'block';
      badge.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
    } else {
      badge.style.display = 'none';
    }
  }
  function onUnread(data: { count: number; items: UnreadItem[] }): void {
    unreadCount = data.count || 0;
    renderBadge();
  }
  if (api && api.onBallUnread) api.onBallUnread((_e: any, data: any) => onUnread(data));
  if (api && api.ballGetUnread) {
    api.ballGetUnread().then((d: any) => onUnread(d)).catch(() => {});
  }

  setupTheme();

  // ===== hover 上报（展开/收起决策在主进程状态机）=====
  ball.addEventListener('mouseenter', () => {
    setInteractive(true);
    if (api?.ballHoverBall) api.ballHoverBall(true);
  });
  ball.addEventListener('mouseleave', () => {
    if (dragging) return; // 拖拽中球窗贴合光标，鼠标事件链不可断（mouseup 依赖可交互窗口）
    if (api?.ballHoverBall) api.ballHoverBall(false);
    setInteractive(false);
  });

  // 主进程轮询兜底：穿透 forward 模式下鼠标直接移出球窗边界时 DOM 收不到 mouseleave，
  // 光标离开窗口矩形 → 主进程推送 false → 走隐藏链路（gate-off + 合成 mouseout）。
  // v3.0.32：level=true 不再 no-op。owner 回到球窗时必须把门控与原生压制成对恢复；
  // 旧实现只消费 false 沿，下一次 mousemove 只补 HIDDEN_CLASS → 原生 + 动态双现。
  let lastBallOwnedInside: boolean | null = null;
  if (api && api.onBallCursorWindow) {
    api.onBallCursorWindow((inside: boolean) => {
      ballOwnedInside = inside;
      if (lastBallOwnedInside === inside) {
        // v3.0.36：inside=true 的幂等重断言必须同时恢复可交互态（穿透关闭）。
        // 只调 applyBallCursorLevel 会摘 GATE 却仍留穿透 —— 穿透态下本窗 cursor:none 无效、
        // 下层窗口的原生光标会画在球窗动态字形上 = 双光标（v3.0.32 之前 true 分支是 no-op，故无此问题）。
        if (inside && !ballInteractive) {
          setInteractive(true); // 补齐可交互态（与 owned 成对）；幂等，无合成事件
          return;
        }
        // 既有幂等重断言（v3.0.32）保留，行为不变
        applyBallCursorLevel(document, { enabled: dynCursorEnabled, owned: inside, dragging: false });
        return;
      }
      lastBallOwnedInside = inside;
      setInteractive(inside);
    });
  }
  // v2.3.119：右键菜单弹出 → 立即隐藏球窗动态光标（不等 120ms 防抖 + 200ms 轮询），
  // 否则鼠标划向菜单时球窗光标仍在，与菜单窗光标双现（整机两个光标）。
  if (api && api.onBallMenuOpen) {
    api.onBallMenuOpen(() => {
      setInteractive(false);
      document.body.classList.add('cursor-gate-off');
      document.dispatchEvent(new MouseEvent('mouseout'));
      // v2.3.120：合成 mouseout 会触发 DynamicCursor 隐藏链路并摘掉 cursor-hidden（露出原生
      // 光标）。菜单弹出期间不应出现原生光标（菜单窗独占动态光标），故补回 cursor-hidden。
      // v2.3.126：仅动态光标启用时才隐藏原生光标——菜单窗没有动态光标，原生光标本就该显示；
      // 关闭动态光标时更不能残留此类，否则原生光标永久消失且无人摘除（Bug A/C 根因）。
      if (dynCursorEnabled) document.body.classList.add('cursor-hidden');
      // v3.0.23：mouseout 在引擎 inside=false 时会被忽略，无条件事件兜底
      document.dispatchEvent(new Event(CURSOR_FORCE_HIDE_EVENT));
    });
  }
  // 失焦（点击球唤出主窗等）：恢复穿透与光标门控；面板收起由主进程 blur 链路统一处理
  if (api && api.onBallBlur) api.onBallBlur(() => setInteractive(false));

  // ===== 拖拽 + 点击 + 右键 =====
  ball.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    setInteractive(true);
    dragging = true;
    ball.classList.add('dragging');
    // v3.0.32：拖拽一开始本窗即 owner，三态走统一纯函数收敛（关时明确摘除，绝不残留）。
    ballOwnedInside = true;
    applyBallCursorLevel(document, { enabled: dynCursorEnabled, owned: true, dragging: true });
    // 球窗恒 68x68：抓取偏移 gx/gy ∈ [4,64] 直接上报，主进程无方向换算
    if (api?.ballDragStart) api.ballDragStart(e.clientX, e.clientY);
    window.addEventListener('mouseup', onUp);
  });

  function onUp(): void {
    if (!dragging) return;
    dragging = false;
    ball.classList.remove('dragging');
    // v3.0.32：mouseup 收尾按当前权威 level 收敛三态，关时绝不残留。
    // v3.0.36：可交互态与 owned 成对（穿透态下 GATE 解除无意义 → 双光标）。
    applyBallCursorLevel(document, { enabled: dynCursorEnabled, owned: ballOwnedInside && ballInteractive, dragging: false });
    applyCursorNeverBlankGuard(document, false);
    window.removeEventListener('mouseup', onUp);
    const finish = (wasDrag: boolean) => {
      if (!wasDrag) {
        // 左键点击：唤出主界面并主动收起面板（旧版 hidePanel 行为；
        // 主进程 ball:collapse 强制收起，轮询电平不会触发展开边沿，面板不回弹）
        if (api?.ballActivate) api.ballActivate();
        if (api?.ballCollapse) api.ballCollapse();
      }
      // 有效拖拽后球仍悬停：面板保持展开（主进程已让面板窗跟随到新位置），交由 hover 离开后防抖收起
    };
    if (api?.ballDragEnd) {
      Promise.resolve(api.ballDragEnd()).then(finish).catch(() => finish(false));
    } else {
      finish(false);
    }
  }

  // 主进程 mouseup 丢失自愈（P0-1）：球被钳制贴屏边而光标继续移出球窗时，窗外 mouseup
  // 穿透丢失、onUp 永不触发，球会永久吸附光标。主进程连续 30 tick 检测到光标在球窗外即
  // 强制收尾并推送本消息；渲染端复位拖拽状态并恢复穿透（setInteractive(false) 走既有
  // 120ms 防抖 gate 链路），避免球窗残留可交互矩形遮挡屏幕边缘。
  if (api && api.onBallDragForceEnd) {
    api.onBallDragForceEnd(() => {
      if (!dragging) return;
      dragging = false;
      ball.classList.remove('dragging');
      // v3.0.32：强制收尾按「非 owner」收敛三态，随后 setInteractive(false) 完成穿透恢复。
      ballOwnedInside = false;
      applyBallCursorLevel(document, { enabled: dynCursorEnabled, owned: false, dragging: false });
      applyCursorNeverBlankGuard(document, false);
      window.removeEventListener('mouseup', onUp);
      setInteractive(false);
    });
  }

  // 右键：通知主进程展开面板窗并转发菜单显示（菜单渲染在面板窗内）
  ball.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (api?.ballCtxMenu) api.ballCtxMenu();
  });
}

// ===================== 面板窗渲染端 =====================
function mountPanel(): void {
  injectCSS();
  // v2.3.126：镜像动态光标开关（必须在订阅 onBallMenuOpen 之前就绪，见 setupCursorEnabled 注释）
  setupCursorEnabled(() => panelOwnedInside);
  const root = document.getElementById('root') as HTMLElement;

  let panelShown = false; // 面板当前是否处于 .show 弹出态
  let menuOpen = false; // 任一右键菜单打开中（期间 .fb-panel mouseleave 不上报，防误收起）
  let chatList: ChatItem[] = [];
  let suppressClick = false;
  let ctxMenu: HTMLDivElement | null = null;

  const panel = document.createElement('div');
  panel.className = 'fb-panel';
  root.appendChild(panel);

  // 同步弹出方向到 #root data 属性（驱动 CSS 镜像布局）
  function setRootDir(h: 'right' | 'left', v: 'down' | 'up'): void {
    root.dataset.h = h;
    root.dataset.v = v;
  }

  const setInteractive = makeInteractive(api?.panelIgnore);

  // ===== v2.3.116：拖球期间面板压制自身动态光标（整机只有一个光标）=====
  // 快速往面板方向拖球时，主进程会转发 mousemove 到面板窗，且 120ms 防抖来不及收，
  // 面板的动态光标会被误激活 → 与球窗光标同时出现（两个光标）。拖拽期间球窗独占光标，
  // 面板收到 ball:dragging=true 立即门控 + 隐藏自身光标、并拒绝 hover 激活；结束后按悬停恢复。
  let ballDragging = false;
  const suppressPanelCursor = () => {
    // 立即门控 + 合成 mouseout → DynamicCursor 走隐藏链路（清特效层 / 恢复原生光标）
    document.body.classList.add('cursor-gate-off');
    document.dispatchEvent(new MouseEvent('mouseout'));
    document.dispatchEvent(new Event(CURSOR_FORCE_HIDE_EVENT));
  };
  if (api && api.onBallDragging) {
    api.onBallDragging((d: boolean) => {
      if (d === ballDragging) return;
      ballDragging = d;
      if (d) {
        suppressPanelCursor();
      } else {
        // v2.3.126（P2-A）：拖拽结束 → 恢复主进程权威下发的可交互态（不再自行 :hover 判定）。
        // 拖拽期间主进程仍会每 200ms 下发权威值（渲染端拖拽期忽略），故 ≤200ms 内必然被纠正。
        setInteractive(!!lastPanelInteractive);
      }
    });
  }
  // v2.3.117：单光标所有权——主进程 200ms 轮询「系统光标是否为面板窗 owner」，按变化沿推送。
  // v2.3.126（P2-A）：本通道**只负责「隐藏/显示面板自身动态光标」**，**不再驱动可交互态**
  // （可交互态的唯一真源是下面的 panel:interactive 通道）——消除「多源驱动可交互态」打架。
  // owns=false：光标不在面板 → 立即门控隐藏自身动态光标（菜单/球/下层窗口独占光标）。
  if (api && api.onPanelCursorWindow) {
    api.onPanelCursorWindow((owns: boolean) => {
      panelOwnedInside = owns;
      if (!owns) suppressPanelCursor();
    });
  }

  // ===== v2.3.126（P2-A）：面板「可交互态」= 主进程权威（唯一真源）=====
  // 主进程按「面板不透明命中区」（面板窗 bounds 内缩 PANEL_PAD）判定光标是否在面板上，
  // 带 3px 迟滞，level 推 panel:interactive：
  //   true  → 面板窗切可交互（点击落到面板行）
  //   false → 面板窗恢复整体穿透（点击落到下层窗口；透明边距也不再挡住下层）
  // 渲染端用 ref 记住上一次的值，**只在变化时**才 setInteractive（避免每 200ms 重复派发
  // 合成 mouseout 造成光标闪烁）；拖球期间不响应（球窗独占光标）。
  let lastPanelInteractive: boolean | null = null;
  if (api && api.onPanelInteractive) {
    api.onPanelInteractive((interactive: boolean) => {
      if (ballDragging) return; // v2.3.116：拖球期间球窗独占，面板不参与可交互态
      if (lastPanelInteractive === interactive) return; // 值未变 → 不重复切换
      lastPanelInteractive = interactive;
      setInteractive(interactive);
    });
  }
  // v2.3.119：右键菜单弹出 → 面板窗也立即隐藏自身动态光标（菜单窗独占光标，杜绝双光标）
  if (api && api.onBallMenuOpen) {
    api.onBallMenuOpen(() => {
      suppressPanelCursor();
      // v2.3.126：仅动态光标启用时才加 cursor-hidden（Bug A/C：关闭动态光标时该类无人摘除，
      // 会导致面板窗原生光标永久消失；菜单窗无动态光标，原生光标本就该显示）。
      if (dynCursorEnabled) document.body.classList.add('cursor-hidden');
    });
  }

  // ===== 聊天列表数据（置顶/手动顺序与主界面一致）=====
  let pinnedChats: string[] = [];
  let chatOrder: string[] = [];
  async function loadOrdering(): Promise<void> {
    try {
      const s = api && api.getSettings ? await api.getSettings() : null;
      pinnedChats = (s && (s.pinnedChats || [])) || [];
      chatOrder = (s && (s.chatOrder || [])) || [];
    } catch {
      pinnedChats = [];
      chatOrder = [];
    }
  }
  async function fetchChats(): Promise<void> {
    if (api && api.getChatList) {
      try {
        const [list] = await Promise.all([api.getChatList(), loadOrdering()]);
        chatList = sortChats(list || [], pinnedChats, chatOrder);
        if (panelShown) renderPanel();
      } catch {
        /* ignore */
      }
    }
  }

  async function savePin(key: string): Promise<void> {
    pinnedChats = togglePinnedChat(pinnedChats, key);
    if (api && api.saveSettings) await api.saveSettings({ pinnedChats });
    await fetchChats();
  }

  async function saveRowOrder(next: string[]): Promise<void> {
    chatOrder = next;
    if (api && api.saveSettings) await api.saveSettings({ chatOrder: next });
    await fetchChats();
  }

  function renderPanel(): void {
    if (chatList.length === 0) {
      panel.innerHTML = `<div class="fb-panel-h"><span>${tr('fb.quickChat')}</span></div>
        <div class="fb-empty">${tr('fb.noChats')}</div>
        <div class="fb-foot">${tr('fb.scrollHint')}</div>
        <div class="fb-foot fb-foot-hint">${tr('fb.panelFooterHint')}</div>`;
    } else {
      const pinSet = new Set(pinnedChats || []);
      const rows = chatList
        .map((it) => {
          const isGroup = it.chat_type === 'group';
          const key = `${it.chat_type}:${it.chat_id}`;
          const name = it.chat_name || it.name;
          const tag = isGroup ? '群聊' : '单聊';
          return `<div class="fb-row${pinSet.has(key) ? ' fb-pinned' : ''}" draggable="true" data-key="${key}" data-chat='${JSON.stringify({
            chatType: it.chat_type,
            chatId: it.chat_id,
            name,
          }).replace(/'/g, '&#39;')}'>
            <div class="fb-av" data-av="${it.avatar_path || ''}">${(name || '?').trim().charAt(0) || '?'}</div>
            <div class="fb-row-body">
              <div class="fb-row-name">${escapeHTML(name)}</div>
              <div class="fb-row-content">${isGroup ? '👥 ' : '💬 '}${escapeHTML(tag)}${it.last_message ? ' · ' + escapeHTML(it.last_message) : ''}</div>
            </div>
            ${pinSet.has(key) ? `<span class="fb-pin">📌</span>` : ''}
          </div>`;
        })
        .join('');
      panel.innerHTML = `<div class="fb-panel-h"><span>${tr('fb.quickChat')}</span><span class="cnt">${chatList.length}</span></div>
        <div class="fb-list">${rows}</div>
        <div class="fb-foot">${tr('fb.dragHint')}</div>
        <div class="fb-foot fb-foot-hint">${tr('fb.panelFooterHint')}</div>`;

      panel.querySelectorAll<HTMLElement>('.fb-av').forEach((el) => {
        const p = el.getAttribute('data-av');
        if (p && api?.getImage) {
          api.getImage(p).then((d: string | null) => {
            if (d) {
              el.style.backgroundImage = `url(${d})`;
              el.textContent = '';
            }
          }).catch(() => {});
        }
      });

      // 面板内拖拽状态（每次 render 后重新绑定）
      let dragKey: string | null = null;
      panel.querySelectorAll<HTMLElement>('.fb-row').forEach((row) => {
        const key = row.getAttribute('data-key') || '';
        row.addEventListener('click', () => {
          if (suppressClick) return; // 拖拽结束后的误触保护
          try {
            const chat = JSON.parse(row.getAttribute('data-chat') || '{}');
            // 跳转小窗前面板主动收起（主进程 ball:collapse 强制路径，
            // 轮询电平不会重建展开边沿，面板不会回弹）
            if (api?.ballCollapse) api.ballCollapse();
            if (api?.ballOpenChat) api.ballOpenChat(chat);
          } catch {
            /* ignore */
          }
        });
        // 拖拽排序（与主界面一致：写入 chatOrder）
        row.addEventListener('dragstart', () => {
          dragKey = key;
          row.classList.add('fb-dragging');
          suppressClick = true;
        });
        row.addEventListener('dragend', () => {
          row.classList.remove('fb-dragging');
          dragKey = null;
          window.setTimeout(() => { suppressClick = false; }, 120);
        });
        row.addEventListener('dragover', (e) => {
          e.preventDefault();
          if (dragKey && dragKey !== key) row.classList.add('fb-drag-over');
        });
        row.addEventListener('dragleave', () => {
          if (dragKey !== key) row.classList.remove('fb-drag-over');
        });
        row.addEventListener('drop', (e) => {
          e.preventDefault();
          row.classList.remove('fb-drag-over');
          const visibleKeys = Array.from(panel.querySelectorAll<HTMLElement>('.fb-row'))
            .map((r) => r.getAttribute('data-key') || '');
          const next = applyDragOrder(visibleKeys, dragKey || '', key);
          dragKey = null;
          void saveRowOrder(next);
        });
        // 右键条目：置顶 / 取消置顶
        row.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          e.stopPropagation();
          showRowCtxMenu((e as MouseEvent).clientX, (e as MouseEvent).clientY, key);
        });
      });
    }
  }

  // ===== 右键菜单（面板列表条目的置顶菜单，渲染在本面板窗内）=====
  function onDocDown(e: MouseEvent): void {
    if (ctxMenu && !ctxMenu.contains(e.target as Node)) closeCtxMenu();
  }

  function closeCtxMenu(): void {
    if (!ctxMenu) {
      menuOpen = false;
      document.removeEventListener('mousedown', onDocDown, true);
      // v2.3.126（P2-A）：恢复主进程权威下发的可交互态（不再用 :hover 自行判定）
      setInteractive(!!lastPanelInteractive);
      return;
    }
    const el = ctxMenu;
    ctxMenu = null;
    menuOpen = false;
    document.removeEventListener('mousedown', onDocDown, true);
    // linear 缩入动画（与弹出对称；.anim-off 总控下 transition:none → 瞬时完成，180ms 定时器
    // 到点 remove() 无害）。旧元素独立于后续新菜单 DOM：右键另一条目重入时旧菜单边缩入边被
    // 新菜单替换，互不影响。
    el.classList.remove('show');
    // v2.3.97：与 CSS 的 .fb-ctx 退场同步缩放（该transition 已改成 calc(.16s * var(--anim-speed,1))）。
    // 用 animMs(0.16) + 20ms 余量，与 menuHideAnimMs() 同一套换算。
    window.setTimeout(() => el.remove(), Math.round(animMs(0.16)) + 20);
    // v2.3.126（P2-A）：菜单关闭后恢复主进程权威下发的可交互态；并**请求主进程立即重算**
    // （光标此刻是否落在面板不透明命中区由主进程判定，渲染端不自行猜测）。
    setInteractive(!!lastPanelInteractive);
    if (api?.panelHoverPanel) api.panelHoverPanel(true);
  }

  function attachMenu(menu: HTMLDivElement): void {
    menuOpen = true;
    setInteractive(true); // 菜单可点击（含穿透恢复）
    document.body.appendChild(menu);
    ctxMenu = menu;
    void menu.offsetWidth; // 强制同步样式计算：先提交初始态（opacity:0），确保 .show 触发 transition
    requestAnimationFrame(() => menu.classList.add('show')); // linear 弹出
    // 延迟注册，避免与打开菜单的右键 mousedown 冲突导致立刻关闭
    setTimeout(() => document.addEventListener('mousedown', onDocDown, true), 0);
  }

  // 条目右键菜单（置顶/取消置顶）
  function showRowCtxMenu(x: number, y: number, key: string): void {
    closeCtxMenu();
    const isPinned = (pinnedChats || []).includes(key);
    const menu = document.createElement('div');
    menu.className = 'fb-ctx';
    menu.innerHTML = `<div class="fb-ctx-item" data-act="pin">${isPinned ? '取消置顶' : '📌 置顶'}</div>`;
    // clamp 防溢出面板窗
    menu.style.left = `${Math.max(6, Math.min(x, PANEL_W - 160))}px`;
    menu.style.top = `${Math.max(6, Math.min(y, PANEL_H - 120))}px`;
    attachMenu(menu);
    menu.querySelector('[data-act="pin"]')?.addEventListener('click', () => {
      closeCtxMenu();
      void savePin(key);
    });
  }

  // ===== 主进程推送：弹出 / 收回 / 换向重弹 =====
  if (api && api.onPanelShow) {
    api.onPanelShow((d: Dir) => {
      closeCtxMenu(); // 面板重弹前清掉残留菜单（如失焦期间未关）
      // v2.3.126：主进程重展开面板时会把窗口复位为整体穿透（forward:true），渲染端门控必须同步
      // 复位——窗口 hide 期间收不到 mouseleave，gate-off 可能停留在「已摘除」态，导致重展开后
      // forward 转发的 mousemove 直接激活动态光标（与下层窗口原生光标双现）且点击穿透面板（Bug B/D）。
      document.body.classList.add('cursor-gate-off');
      document.dispatchEvent(new MouseEvent('mouseout'));
      setRootDir(d?.h || 'right', d?.v || 'down');
      panelShown = true;
      void fetchChats(); // 每次展开都拉取最新聊天列表
      requestAnimationFrame(() => {
        panel.classList.add('show'); // linear 弹出
        // v2.3.126（P2-A）：**不再**用 panel.matches(':hover') 兜底可交互态 —— pointer-events
        // 刚由 none 翻回 auto 的同一帧，:hover 未必已重算（实测不可靠，会漏恢复 → 面板偶发点不动）。
        // 可交互态改由主进程 panel:interactive 权威下发（光标在面板不透明区时立即 true）。
      });
    });
  }
  if (api && api.onPanelHide) {
    api.onPanelHide(() => {
      panelShown = false;
      panel.classList.remove('show'); // linear 收回（窗口由主进程在动画播完后 hide）
      // v2.3.126（P2-A）：面板收起 → 复位可交互态（面板不存在时不应再吃点击）
      lastPanelInteractive = null;
      setInteractive(false);
    });
  }
  if (api && api.onPanelLayout) {
    api.onPanelLayout((d: Dir) => {
      // 拖动中换向第二阶段：按新方向镜像布局并重播弹出动画（面板窗已由主进程换位）
      closeCtxMenu();
      // v2.3.126：同 onPanelShow——换向重弹前门控复位与窗口穿透态保持一致（Bug B/D）
      document.body.classList.add('cursor-gate-off');
      document.dispatchEvent(new MouseEvent('mouseout'));
      setRootDir(d?.h || 'right', d?.v || 'down');
      panelShown = true;
      void fetchChats();
      panel.classList.remove('show');
      void panel.offsetWidth; // 强制 reflow：确保收回态生效后再重弹
      requestAnimationFrame(() => {
        panel.classList.add('show'); // linear 重新弹出
        // v2.3.126（P2-A）：同 onPanelShow——不再用 :hover 兜底（可交互态由主进程权威下发）
      });
    });
  }

  // ===== hover 上报 =====
  let lastMoveReport = 0;
  // 面板窗内任意 mousemove（含 forward 转发的透明内边距区移动）都视为悬停面板：
  // 覆盖球→面板跨窗时 14px 内边距过渡带，杜绝 160ms 防抖窗口内的误收起（100ms 节流）。
  document.addEventListener('mousemove', () => {
    if (ballDragging) return; // v2.3.116：拖球期间不上报 hover、不激活面板光标（球窗独占）
    const now = Date.now();
    if (now - lastMoveReport < 100) return;
    lastMoveReport = now;
    if (api?.panelHoverPanel) api.panelHoverPanel(true);
  });
  panel.addEventListener('mouseenter', () => {
    if (ballDragging) return; // v2.3.116：拖球期间面板不激活动态光标
    // v2.3.126（P2-A）：此处**不再**切可交互态（唯一真源 = 主进程 panel:interactive）。
    // 只上报悬停电平（主进程据此立即重算并下发可交互态 → 进入面板即刻可点，无 200ms 延迟）。
    if (api?.panelHoverPanel) api.panelHoverPanel(true);
  });
  panel.addEventListener('mouseleave', () => {
    if (menuOpen) return; // 光标移入菜单（菜单不在 .fb-panel 子树）：菜单打开期间不上报离开
    // v2.3.126（P2-A）：此处**不再**切可交互态（唯一真源 = 主进程 panel:interactive）。
    // 上报离开 → 主进程立即下发 interactive=false → 面板立刻恢复穿透（不留隐形空气墙）。
    if (api?.panelHoverPanel) api.panelHoverPanel(false);
  });
  // 失焦：收起菜单（主进程 blur 链路已统一走防抖收起）
  if (api && api.onBallBlur) api.onBallBlur(() => closeCtxMenu());

  setupTheme(() => {
    // 主窗口改了置顶/拖动顺序时，悬浮球面板同步刷新排序
    if (api && api.getChatList) void fetchChats();
  });
  void fetchChats(); // 首屏拉取一次，保证首次展开即有数据
}

// ===================== 菜单窗渲染端 =====================
// 球右键应用菜单（退出/本次关闭/置顶）独立窗口。动画与面板一致：linear 0.16s 弹出/缩入。
// 关闭链路三来源：① 菜单项点击 / 窗内菜单区外 mousedown（本地播缩入 + menuHideDone）
// ② 主进程光标轮询超时推送 menu:hide → 缩入动画 → menuHideDone（主进程 hide 窗口）
// ③ 全屏隐藏/销毁由主进程直接 hide（无动画，不经本渲染端）。
function mountMenu(): void {
  injectCSS();
  const root = document.getElementById('root') as HTMLElement;

  const host = document.createElement('div');
  host.className = 'fb-ctx-menu-host'; // 铺满菜单窗，菜单固定在窗内 (10,10) 附近
  const ctx = document.createElement('div');
  ctx.className = 'fb-ctx';
  let aot = true;
  if (api && api.getSettings) {
    api.getSettings().then((s: any) => {
      aot = s?.floatingBall?.alwaysOnTop !== false;
      const chk = ctx.querySelector<HTMLInputElement>('.fb-ctx-aot');
      if (chk) chk.checked = aot;
    }).catch(() => {});
  }
  ctx.innerHTML = `
    <div class="fb-ctx-item" data-act="quit">${tr('fb.quit')}</div>
    <div class="fb-ctx-item" data-act="close">${tr('fb.closeBall')}</div>
    <label class="fb-ctx-item fb-ctx-aot-row">
      <input type="checkbox" class="fb-ctx-aot" ${aot ? 'checked' : ''}/>
      <span>${tr('fb.pinBall')}</span>
    </label>`;
  ctx.style.left = '10px';
  ctx.style.top = '10px';
  host.appendChild(ctx);
  root.appendChild(host);

  setupTheme();

  // 菜单窗初始整体穿透（主进程 show 时重置），窗内 mousemove（含 forward 转发）→ 切回可交互
  // （与 mountPanel 对齐：100ms 节流，避免 menuIgnore IPC 高频风暴）
  const setInteractive = makeInteractive(api?.menuIgnore);
  let lastMoveReport = 0;
  document.addEventListener('mousemove', () => {
    const now = Date.now();
    if (now - lastMoveReport < 100) return;
    lastMoveReport = now;
    setInteractive(true);
  });

  // ===== 缩入动画 + 完成回发（hidePending 幂等守卫：一次关闭只播一次缩入、只回发一次）=====
  let hideTimer = 0;
  let hidePending = false;
  /** v3.0.62：'hide' 关闭窗口；'reflow' 仅播缩回等待主进程重定位后 menu:layout 重弹 */
  function playHideAnim(mode: 'hide' | 'reflow' = 'hide'): void {
    if (hidePending) return;
    hidePending = true;
    ctx.classList.remove('show'); // linear 缩入（160ms）
    hideTimer = window.setTimeout(() => {
      hideTimer = 0;
      hidePending = false;
      if (mode === 'hide' && api?.menuHideDone) api.menuHideDone();
    }, menuHideAnimMs());
  }

  function playShowAnim(): void {
    // 右键重入/换向重弹：作废进行中的缩入动画，避免迟到的 menu:hide-done 误关刚重开的菜单
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = 0;
    }
    hidePending = false;
    ctx.classList.remove('show'); // 先复位（全屏隐藏等路径不经 menu:hide，可能残留 .show），确保每次弹出都重播动画
    void ctx.offsetWidth; // 强制 flush：窗口隐藏期初始态可能未提交，确保 .show 触发 transition
    requestAnimationFrame(() => ctx.classList.add('show')); // linear 弹出
  }

  // 主进程推送：弹出 / 收回 / 顶边换向两阶段
  if (api && api.onMenuShow) {
    api.onMenuShow(() => playShowAnim());
  }
  if (api && api.onMenuHide) {
    api.onMenuHide(() => playHideAnim());
  }
  if (api && api.onMenuReflow) {
    api.onMenuReflow(() => playHideAnim('reflow'));
  }
  if (api && api.onMenuLayout) {
    api.onMenuLayout(() => playShowAnim());
  }

  // 窗内 mousedown：点在菜单 DOM 外（窗内边距）→ 本地播缩入 + menuHideDone
  document.addEventListener(
    'mousedown',
    (e) => {
      if (!ctx.contains(e.target as Node)) playHideAnim();
    },
    true
  );

  // 菜单项点击：执行动作 + 关菜单（走缩入流程；置顶 checkbox 切换不关菜单）
  ctx.querySelector('[data-act="quit"]')?.addEventListener('click', () => {
    playHideAnim();
    if (api?.ballQuit) api.ballQuit();
  });
  ctx.querySelector('[data-act="close"]')?.addEventListener('click', () => {
    playHideAnim();
    if (api?.ballCloseSession) api.ballCloseSession();
  });
  ctx.querySelector<HTMLInputElement>('.fb-ctx-aot')?.addEventListener('change', (e) => {
    if (api?.ballSetAlwaysOnTop) api.ballSetAlwaysOnTop((e.target as HTMLInputElement).checked);
  });
}

// ===== 入口：按 query role 分支挂载 =====
const role = new URLSearchParams(location.search).get('role') || 'ball';
if (role === 'panel') mountPanel();
else if (role === 'menu') mountMenu();
else mountBall();

// ===== 动态光标（DynamicCursor，球窗/面板窗各自独立挂载/gate）=====
// 悬浮球两窗均为原生 DOM 窗口，无 React 根。单独挂一个 React 根只为渲染
// <ThemeProvider> + <DynamicCursor>，光标层 portal 到 document.body（pointer-events:none，
// 不影响透明区的鼠标穿透）。配置与总开关复用 settings.customCursor，与主界面/小窗一致。
// 菜单窗（role=menu）不挂载：菜单窗无动态光标需求，减少复杂度。
// v3.0.62：悬浮球气泡窗（role=tip）已彻底取消，仅保留球/面板/菜单三窗。
function mountCursor(): void {
  try {
    // 初始即为穿透区（鼠标不在球/面板上）：门控开启，动态光标不显示、原生光标不受影响
    document.body.classList.add('cursor-gate-off');
    // v2.3.x：确保本窗（球/面板）body 不被任何残留 cursor-hidden / 内联 cursor 覆盖——
    // 关闭动态光标后每个窗口各自显示原生光标，不依赖主窗（穿透态下球/面板区域光标由本窗决定）。
    document.body.classList.remove('cursor-hidden');
    document.body.style.cursor = '';
    let host = document.getElementById('cursor-root');
    if (!host) {
      host = document.createElement('div');
      host.id = 'cursor-root';
      host.style.position = 'fixed';
      host.style.inset = '0';
      host.style.pointerEvents = 'none';
      host.style.zIndex = '2147483646';
      document.body.appendChild(host);
    }
    const cursorRoot = createRoot(host);
    cursorRoot.render(
      React.createElement(ThemeProvider, null, React.createElement(DynamicCursor)),
    );
  } catch (e) {
    console.error('[floating-ball] mount Cursor failed', e);
  }
}

if (role !== 'menu') mountCursor();
