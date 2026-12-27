// 念语 · 后台消息提醒卡片（独立透明窗口，使用 window.api 与主进程通信）
// 仅在「主界面与小窗均未打开/最小化、软件在后台运行」时由主进程弹出。
// 卡片按当前主题调色板适配（v3.0.29 起 15 套：14 套任务主题 + dark 真实主题），色调与主界面一致。
import { playSoundSync, invalidateSoundCache } from './utils/sound';
import { applyAnimControl } from './utils/animControl';
import { isRetractSuppressed, scaledRetractMs } from './hooks/useRetract';
import { tooltipDurationMs } from './utils/tooltipTiming';
import { translate, type Lang } from './i18n/translations';
// v3.0.31：通知卡片窗字体随设置切换同步
import { ensureFontFaces, resolveFontStack } from './utils/fontRegistry';
const api = (window as any).api;

const CARD_W = 340;
const CARD_H = 96;

// v3.0.29：通知卡片调色板（硬编码，改动需同步《硬编码清单.md》与
// scripts/verify-notify-card-3029.mjs）。旧实现只有 aura / 深色 / 浅色三套分支，
// 除 azure/pine/graphite/indigo 等深色主题被误判为浅色外，每套还带黑色外阴影；
// 本轮改为「每主题一套调色板 + 仅用 border/背景分层」，彻底移除所有外阴影与内高光阴影。
// 颜色取自 src/theme/variables.css 各主题面板/正文/副文/主色，浅色主题的 accent
// 使用加深版本以满足 WCAG AA ≥4.5:1（例如 wechat #07c160 → #037a35）。
export interface NotifyThemePalette {
  bg: string; // 不透明底色，同时是对比度计算基准
  fg: string; // 主文字
  secondary: string; // 次要文字（内容两行）
  accent: string; // 标签 / 头像底色
  border: string; // 唯一的分层描边（取代阴影）
  avatarFg: string; // 头像文字
  dark: boolean; // 关闭按钮 hover 配色
  gradient?: string; // 仅 aura：保留深海靛极光渐变
}

export const NOTIFY_THEME_PALETTES: Record<string, NotifyThemePalette> = {
  wechat: { bg: '#ffffff', fg: '#1a1a1a', secondary: '#6b6b6b', accent: '#037a35', border: '#e3e3e3', avatarFg: '#ffffff', dark: false },
  dark: { bg: '#1a1a1a', fg: '#e6e6e6', secondary: '#a8a8a8', accent: '#6fb0ff', border: '#3a3a3a', avatarFg: '#0b1420', dark: true },
  minimal: { bg: '#f7f7f7', fg: '#222222', secondary: '#5f5f5f', accent: '#0b6e4f', border: '#dcdcdc', avatarFg: '#ffffff', dark: false },
  vibrant: { bg: '#ffffff', fg: '#3a2b34', secondary: '#6e5a64', accent: '#b3245d', border: '#ffd9e8', avatarFg: '#ffffff', dark: false },
  azure: { bg: '#242a38', fg: '#f0f2f7', secondary: '#a3adbf', accent: '#6db2f5', border: '#3a4459', avatarFg: '#0b1420', dark: true },
  galaxy: { bg: '#2a273b', fg: '#eae6f0', secondary: '#a8a1bc', accent: '#b79cf5', border: '#423b58', avatarFg: '#0b1420', dark: true },
  pine: { bg: '#232f2d', fg: '#e6edeb', secondary: '#9bb3af', accent: '#5fd0be', border: '#354441', avatarFg: '#0b1420', dark: true },
  ember: { bg: '#2e2a27', fg: '#f3efeb', secondary: '#b4a99f', accent: '#ff9d5c', border: '#463d36', avatarFg: '#24150c', dark: true },
  frost: { bg: '#ffffff', fg: '#1e293b', secondary: '#5d6b81', accent: '#1d5fa8', border: '#d1d9e3', avatarFg: '#ffffff', dark: false },
  rose: { bg: '#34282d', fg: '#f3e9ec', secondary: '#bca4ab', accent: '#f0a4b8', border: '#4b3940', avatarFg: '#241015', dark: true },
  cyber: { bg: '#1f2b25', fg: '#e4fff2', secondary: '#88b8a3', accent: '#39ff99', border: '#2c3c34', avatarFg: '#0b1420', dark: true },
  graphite: { bg: '#27292d', fg: '#e5e7eb', secondary: '#9ca3af', accent: '#9fb0c8', border: '#3a3d43', avatarFg: '#0b1420', dark: true },
  indigo: { bg: '#1d283a', fg: '#e6edf7', secondary: '#8fa3c2', accent: '#7faee8', border: '#31425d', avatarFg: '#0b1420', dark: true },
  sand: { bg: '#fffcf7', fg: '#3e3228', secondary: '#6e5c48', accent: '#7a4a25', border: '#d9cfc0', avatarFg: '#ffffff', dark: false },
  aura: {
    bg: '#0a2634', fg: '#eef7fb', secondary: '#d5e9f0', accent: '#7df0dc', border: 'rgba(160,220,235,.36)',
    avatarFg: '#06222a', dark: true,
    gradient: 'linear-gradient(135deg,rgba(8,38,52,.94),rgba(20,36,84,.94))',
  },
};

/** 任务书列出的 14 套主题；dark 是应用内真实主题名，minimal 为任务书别名，两者都保留独立调色板。 */
export const NOTIFY_THEME_NAMES: string[] = Object.keys(NOTIFY_THEME_PALETTES);

// v3.0.1-beta.4：本窗是独立 document（无 React 上下文 → 无 useI18n），
// 故直接用 translate(lang, key) 取文案；lang 由 settings.lang 镜像而来。
let curLang: Lang = 'zh';
const tr = (key: string, vars?: Record<string, string | number>): string => translate(curLang, key, vars);

/** 按主题名取调色板；未知/空主题回退微信浅色（与旧版默认一致）。 */
export function notifyPalette(theme?: string): NotifyThemePalette {
  return (theme && NOTIFY_THEME_PALETTES[theme]) || NOTIFY_THEME_PALETTES.galaxy;
}

/** 生成主题适配的卡片 CSS：仅靠 border + 背景分层，不使用任何阴影。 */
export function cardCSS(theme?: string): string {
  const p = notifyPalette(theme);
  const surface = p.gradient || p.bg;
  const blur = p.gradient
    ? 'backdrop-filter:blur(20px) saturate(1.6);-webkit-backdrop-filter:blur(20px) saturate(1.6);'
    : 'backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);';
  const closeBg = p.dark ? 'rgba(255,255,255,.10)' : 'rgba(0,0,0,.06)';
  const closeHover = p.dark ? 'rgba(255,255,255,.22)' : 'rgba(0,0,0,.14)';
  return `
    .ny-card{position:absolute;right:0;bottom:0;width:${CARD_W}px;height:${CARD_H}px;box-sizing:border-box;
      --ny-bg:${p.bg};background:${surface};
      ${blur}
      border:1px solid ${p.border};border-radius:14px;
      color:${p.fg};padding:12px 14px 12px 12px;
      display:flex;flex-direction:row;align-items:center;gap:12px;cursor:pointer;
      transform:translateX(380px);opacity:0;
      transition:transform calc(.42s * var(--anim-speed, 1)) cubic-bezier(.22,.61,.36,1),opacity calc(.42s * var(--anim-speed, 1)) linear;}
    .ny-card.show{transform:translateX(0);opacity:1;}
    .ny-card.hide{transform:translateX(380px);opacity:0;}
    .ny-avatar{flex:0 0 auto;width:46px;height:46px;border-radius:50%;
      background:${p.accent};border:1px solid ${p.border};display:flex;align-items:center;justify-content:center;
      font-size:20px;font-weight:700;color:${p.avatarFg};}
    .ny-body{position:relative;flex:1 1 auto;min-width:0;display:flex;flex-direction:column;
      justify-content:center;gap:3px;}
    /* v3.0.29：accent 使用各主题加深后的实色（无 opacity 衰减），对比度实测 ≥4.5:1。 */
    .ny-label{font-size:10px;letter-spacing:.8px;color:${p.accent};text-transform:uppercase;}
    .ny-name{font-size:14px;font-weight:600;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:${p.fg};}
    .ny-content{font-size:12.5px;color:${p.secondary};line-height:1.35;overflow:hidden;
      display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;}
    .ny-close{position:absolute;top:10px;right:10px;width:22px;height:22px;border-radius:50%;
      background:${closeBg};color:${p.secondary};font-size:15px;line-height:22px;text-align:center;
      z-index:3;cursor:pointer;transition:background calc(.15s * var(--anim-speed, 1));}
    .ny-close::after{content:'';position:absolute;inset:-10px;}
    .ny-close:hover{background:${closeHover};}`;
}

function buildCard(): HTMLElement {
  const card = document.createElement('div');
  card.className = 'ny-card';
  card.innerHTML = `
    <div class="ny-avatar" id="ny-avatar">?</div>
    <div class="ny-close" data-custom-title="${tr('notify.close')}">×</div>
    <div class="ny-body">
      <div class="ny-label" id="ny-label">${tr('notify.newMessage')}</div>
      <div class="ny-name" id="ny-name"></div>
      <div class="ny-content" id="ny-content"></div>
    </div>
  `;
  // 鼠标进入卡片区域时取消鼠标穿透，让关闭按钮和卡片点击正常响应；离开时恢复穿透
  card.addEventListener('mouseenter', () => {
    if (api && api.notifyIgnoreMouse) api.notifyIgnoreMouse(false);
  });
  card.addEventListener('mouseleave', () => {
    if (api && api.notifyIgnoreMouse) api.notifyIgnoreMouse(true);
  });
  card.addEventListener('click', (e) => {
    // 点到关闭按钮（含其放大后的命中区）不打开主界面，仅关闭卡片
    const t = e.target as HTMLElement | null;
    if (t && t.closest('.ny-close')) return;
    const chat = (window as any).__nyChat;
    if (chat && api && api.notifyOpen) api.notifyOpen(chat);
  });
  const close = card.querySelector('.ny-close') as HTMLElement;
  close.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (api && api.notifyClose) api.notifyClose();
  });
  // 放大叉号命中区，避免点偏误触卡片主体而打开主界面
  close.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  return card;
}

function mount(): void {
  let currentTheme: string | undefined;
  const styleEl = document.createElement('style');
  document.head.appendChild(styleEl);

  /** 根据当前主题刷新卡片样式 */
  function applyTheme(theme?: string): void {
    currentTheme = theme;
    const p = notifyPalette(theme); // .ny-tip 与卡片同主题配色
    styleEl.textContent = `
      html,body{margin:0;padding:0;width:100%;height:100%;background:transparent;overflow:hidden;
        font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif;}
      #root{width:100%;height:100%;}
      /* v3.0.60 BUG-4：删除伪元素气泡，改 JS 驱动 .ny-tip（固定 260x64 位于卡片上方透明区右对齐，
         不遮挡卡片内容；字数定时 3s/7s/10s 后 linear 缩回，受 toast 分组与 .anim-off 总控） */
      .ny-tip{position:absolute;right:0;top:0;width:260px;height:64px;box-sizing:border-box;
        display:flex;align-items:center;padding:8px 10px;font-size:12px;line-height:1.4;
        color:${p.fg};background:${p.bg};border:1px solid ${p.border};border-radius:8px;
        pointer-events:none;opacity:0;transform:translateY(-6px);
        transition:opacity calc(.12s * var(--anim-speed, 1)) linear, transform calc(.12s * var(--anim-speed, 1)) linear;}
      .ny-tip.show{opacity:1;transform:translateY(0);}
      /* v3.0.62 BUG-5：气泡在卡片上方、× 按钮正上方，底部箭头指向 × 按钮中心（右对齐 21px） */
      .ny-tip::before{content:'';position:absolute;width:0;height:0;border-width:6px;border-style:solid;
        border-color:transparent;bottom:-12px;right:15px;border-top-color:${p.border};border-bottom-width:0;}
      .ny-tip{overflow:visible;}
      /* 动效开关（animMode='all-off' 时根元素挂 .anim-off）：禁用卡片滑入/滑出等全部 CSS 动画/过渡 */
      .anim-off, .anim-off *, .anim-off *::before, .anim-off *::after {
        animation: none !important; transition: none !important;
      }
      ${cardCSS(theme)}
    `;
  }
  // 初始默认浅色（主进程首条消息会携带真实主题）
  applyTheme();

  const root = document.getElementById('root') as HTMLElement;
  const card = buildCard();
  root.appendChild(card);

  // v3.0.60 BUG-4：JS 驱动的 .ny-tip（关闭按钮气泡），固定位于卡片上方透明区右对齐
  const tipEl = document.createElement('div');
  tipEl.className = 'ny-tip';
  tipEl.setAttribute('role', 'tooltip');
  tipEl.setAttribute('data-placement', 'bottom');
  root.appendChild(tipEl);
  let dwellTimer: number | null = null;
  let retractTimer: number | null = null;
  const clearTipTimers = (): void => {
    if (dwellTimer !== null) { window.clearTimeout(dwellTimer); dwellTimer = null; }
    if (retractTimer !== null) { window.clearTimeout(retractTimer); retractTimer = null; }
  };
  const hideTipNow = (): void => {
    clearTipTimers();
    if (!tipEl.classList.contains('show')) return;
    tipEl.classList.remove('show');
    if (isRetractSuppressed('toast')) return; // 总控关闭 → 无动画、瞬时隐藏，无残留
    // 等 linear 缩回播完（120ms × --anim-speed）再结束本轮状态
    retractTimer = window.setTimeout(() => { retractTimer = null; }, scaledRetractMs(120));
  };
  const showTip = (text: string): void => {
    clearTipTimers();
    tipEl.textContent = text;
    tipEl.classList.add('show');
    dwellTimer = window.setTimeout(() => {
      dwellTimer = null;
      hideTipNow();
    }, tooltipDurationMs(text));
  };
  const closeEl = card.querySelector('.ny-close') as HTMLElement | null;
  closeEl?.addEventListener('mouseenter', () =>
    showTip(closeEl.getAttribute('data-custom-title') || tr('notify.close')));
  closeEl?.addEventListener('mouseleave', () => hideTipNow());

  const avatarEl = card.querySelector('#ny-avatar') as HTMLElement;
  const labelEl = card.querySelector('#ny-label') as HTMLElement;
  const nameEl = card.querySelector('#ny-name') as HTMLElement;
  const contentEl = card.querySelector('#ny-content') as HTMLElement;

  // 消息提示音效：优先级：聊天自定义 > 角色自定义 > 全局通知音
  async function playNotifySound(chat?: any): Promise<void> {
    let characterSound: string | null = null;
    // 1. 聊天级自定义铃声
    if (chat && chat.soundPath) {
      characterSound = chat.soundPath;
    }
    // 2. 角色级自定义音效（仅单聊）
    else if (chat && chat.chatType === 'single' && chat.chatId && api?.getRole) {
      try {
        const role = (await api.getRole(chat.chatId)) as any;
        characterSound = (role && role.soundPath) || null;
      } catch {
        /* 角色不存在时回退全局通知音 */
      }
    }
    playSoundSync('notification', { characterSound });
  }

  function show(data: any): void {
    // 每次显示时同步主题（支持运行时切换主题后下次弹出即时适配）
    if (data.theme && data.theme !== currentTheme) applyTheme(data.theme);
    // 每次显示时读取当前动效开关（通知窗生命周期短，无需订阅 settings 变更）
    if (api && api.getSettings) {
      api.getSettings()
        .then((s: any) => {
          // v3.0.1-beta.4：同步本窗语言（通知卡片文案走 translate()）
          if (s?.lang) curLang = s.lang as Lang;
          // 高级动画控制（v2.3.90）：总控 / 单控互斥。通知窗是独立 document，
          // 总控关闭 → 上面注入的 `.anim-off` 全局 kill 生效（卡片直接跳到终态）；
          // 单控模式 → 改用 `html[data-anim-off~="toast"]` + 自动生成的 <style> 关掉 .ny-card 过渡。
          // kind 传 'notify'：该分组在本窗用的是 .ny-card（见 ANIM_GROUPS 的 docSelectors）。
          applyAnimControl(document, s, 'notify');
        })
        .catch(() => {});
    }
    // 消息提示音效（角色自定义音效优先）
    void playNotifySound(data.chat);
    (window as any).__nyChat = data.chat;
    labelEl.textContent = data.label || '新消息';
    nameEl.textContent = data.roleName || '';
    contentEl.textContent = data.content || '';
    avatarEl.textContent = (data.roleName || '?').trim().charAt(0) || '?';
    card.classList.remove('hide');
    void card.offsetWidth; // 重启动画
    card.classList.add('show');
  }
  function hide(): void {
    hideTipNow();
    card.classList.remove('show');
    card.classList.add('hide');
  }

  if (api && api.onNotifyData) {
    api.onNotifyData((_e: any, data: any) => {
      if (!data) return;
      if (data.action === 'show') show(data);
      // v3.0.40：已删除 action:'sound'（窗口可见时的「仅提示音」路径）。
      // notification 提示音只在 action:'show' → show() 中播放，即主窗与小窗均隐藏时。
      else hide();
    });
  }

  // v3.0.60：通知窗弹出前同步主题（preload 已写首帧 data-theme，此处覆盖运行时切换）
  if (api && api.onThemeApply) {
    api.onThemeApply(({ theme: next }: { theme: string; immediate?: boolean }) => applyTheme(next));
  }

  // 静默模式切换后，立即刷新音效缓存，使「关闭通知提示音」即时生效
  if (api && api.onSettingsChanged) {
    api.onSettingsChanged(() => {
      invalidateSoundCache();
      // v3.0.31：字体切换后本窗立即跟随（导入动作本身不改字体）
      if (api.getSettings && api.listFonts) {
        void Promise.all([api.getSettings(), api.listFonts()]).then(([s, fonts]) => {
          ensureFontFaces(document, fonts || []);
          document.documentElement.style.setProperty('--font-family', resolveFontStack(s, fonts || []));
        }).catch(() => {});
      }
    });
  }

  // 挂载时先落一次动效门控：show() 里的读取是异步的，首张卡片可能早于它返回，
  // 故这里预热一次，避免第一张卡片仍播放已被关闭的滑入动画。
  if (api && api.getSettings) {
    api.getSettings()
      .then((s: any) => applyAnimControl(document, s, 'notify'))
      .catch(() => {});
  }
}

mount();
