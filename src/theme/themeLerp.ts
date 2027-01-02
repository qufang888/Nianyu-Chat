/**
 * themeLerp —— v3.0.66 OKLab 知觉匀速主题过渡编排（纯 TS，无 React 依赖）。
 *
 * 解决两个用户痛点：
 *   1. 灰色区间：sRGB 逐通道插值在两个饱和色之间会路过「灰蒙蒙」的中间带；
 *      color-mix(in oklab) 在 OKLab 空间插值，色相/彩度全程保留，不再发灰；
 *   2. 色阶跳变：OKLab 下相邻帧 ΔE2000 均匀（知觉匀速），不再出现 sRGB 空间
 *      「先慢后快」的感知陡坡。
 *
 * 机制（纯 CSS 逐帧插值，JS 只做一次性编排，绝不逐帧改色）：
 *   - variables.css 把核心表面/文字令牌注册为 `--X: color-mix(in oklab, --X-from, --X-to, lerp)`；
 *   - 切换主题时：快照当前解析色 → 写入 --X-from（一次性）→ theme-snap 帧内把
 *     --theme-lerp 归 0 并切换 data-theme（-to 立即换新）→ 松开 snap 后 --theme-lerp
 *     0→1 线性过渡（registered <number>，时长 = --theme-transition = 0.3s × 动效倍率）；
 *   - 过渡完成后清除 -from、lerp 回 1，静态渲染与旧版逐像素一致。
 *   - .anim-off（动画总控全关）会杀掉 lerp 过渡 → 瞬时收敛，与旧行为一致。
 *
 * v3.0.71 快照竞态审计结论：连切两个主题/快速来回切时，快照探针读到的是
 * 「上一轮过渡的当前插值中间值」（registered <color> 的 computed value 即中间态），
 * 写入 -from 后从该中间值续接混向新主题 —— 天然无跳变，非归零重放（视觉等价）；
 * 清理定时器在新一轮开始时被 clearTimeout 取消，不会中途清掉在用快照。
 * 唯一残余风险是探针读取失败时误删在位 -from（→ 该令牌瞬跳），已加固为保留在位快照。
 */
import { scaledRetractMs } from '../hooks/useRetract';

/** 参与_OKLab_混色的核心令牌（与 variables.css :root 的 color-mix 定义一一对应） */
export const THEME_LERP_TOKENS: readonly string[] = [
  '--color-panel',
  '--color-panel-alt',
  '--color-nav-bg',
  '--color-chat-bg',
  '--color-input-bg',
  '--color-border',
  '--color-text',
  '--color-text-secondary',
  '--color-text-muted',
  '--color-nav-icon',
  '--titlebar-text',
  '--titlebar-icon',
];

let lerpCleanupTimer: number | null = null;
/** 本 document 最近一次应用的主题：同主题重复应用（theme:apply + settings:changed 双通道）
 *  不再重启动画；初值取 preload 注入的 data-theme，保证首帧 effect 不做空过渡。 */
let lastTheme: string | null =
  typeof document !== 'undefined' ? document.documentElement.getAttribute('data-theme') : null;

/** 解析令牌当前的真实颜色（registered <color> 已含 color-mix 结果；经 probe 归一为可回填的 color 串） */
function resolvedTokenColor(token: string): string | null {
  try {
    const probe = document.createElement('span');
    probe.style.position = 'absolute';
    probe.style.visibility = 'hidden';
    probe.style.pointerEvents = 'none';
    probe.style.color = `var(${token})`;
    (document.body || document.documentElement).appendChild(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    if (!c || c === 'none' || /gradient/i.test(c)) return null;
    return c;
  } catch {
    return null;
  }
}

/**
 * 应用主题（带 OKLab 匀速过渡）。
 * @param theme 目标主题
 * @param apply  实际落 data-theme 的回调（各窗口自己的 applyTheme，含对比度补丁等）
 * @param immediate true=单帧瞬时收敛（隐藏窗弹出前 / 首帧），false=带过渡
 */
export function applyThemeWithLerp(theme: string, apply: () => void, immediate: boolean = false): void {
  const root = document.documentElement;
  if (immediate) {
    if (lerpCleanupTimer !== null) {
      window.clearTimeout(lerpCleanupTimer);
      lerpCleanupTimer = null;
    }
    lastTheme = theme;
    root.classList.add('theme-snap');
    for (const t of THEME_LERP_TOKENS) root.style.removeProperty(`${t}-from`);
    root.style.setProperty('--theme-lerp', '1');
    apply();
    void root.offsetHeight;
    requestAnimationFrame(() => root.classList.remove('theme-snap'));
    return;
  }
  // 同主题重复应用（双通道推送）：只落 data-theme，不重启动画
  if (theme === lastTheme) {
    apply();
    return;
  }
  lastTheme = theme;
  // 快照当前（可能是上一轮过渡中途）的解析色 → 一次性写入 -from
  const snap = THEME_LERP_TOKENS.map((t) => resolvedTokenColor(t));
  // ---- 重算 1（快照帧）：临时 transition:none，写入 -from 并把 lerp 归 0 ----
  // 不能用 .theme-snap 包住 data-theme 切换：那样直接令牌（primary/hover/气泡色/
  // 渐变锚点等）的过渡会在 snap 帧被永久吞掉（transition 只在样式变更事件上创建一次），
  // 表现为这些颜色瞬间跳变、只有混色层在动。快照帧必须只做「lerp 归零」这一件事。
  const prevTransition = root.style.getPropertyValue('transition');
  root.style.setProperty('transition', 'none');
  THEME_LERP_TOKENS.forEach((t, i) => {
    const c = snap[i];
    if (c) {
      root.style.setProperty(`${t}-from`, c);
    } else if (!root.style.getPropertyValue(`${t}-from`)) {
      // v3.0.71 快照竞态加固：探针读取失败（极端渲染环境下 getComputedStyle 抖动）时，
      // 若上一轮过渡的 -from 快照仍在位则**保留**——混色起点沿用旧 -from（-to 换新），
      // 起点连续、不归零重放；仅当确实没有任何在位快照时才移除（首帧兜底回 -to）。
      // 此前无条件 removeProperty 会让该令牌从当前中间值瞬间跳到新主题终值（残余跳变）。
      root.style.removeProperty(`${t}-from`);
    }
  });
  root.style.setProperty('--theme-lerp', '0');
  void root.offsetHeight; // 强制重算：lerp=0、-from 就位（无任何过渡创建）
  root.style.removeProperty('transition');
  if (prevTransition) root.style.setProperty('transition', prevTransition);
  void root.offsetHeight; // 强制重算：过渡能力恢复（本帧无属性变化，不创建过渡）
  // ---- 重算 2：换主题 ----
  // data-theme 换新：直接令牌正常启动 0.3s 线性过渡；S 令牌此时 lerp=0 → 视觉仍是旧主题
  apply();
  void root.offsetHeight; // 强制重算：直接令牌过渡与「目标态」就位
  // ---- 重算 3：lerp 0→1 线性过渡（OKLab 匀速），与重算 2 的过渡同帧起步 ----
  root.style.setProperty('--theme-lerp', '1');
  if (lerpCleanupTimer !== null) window.clearTimeout(lerpCleanupTimer);
  // 0.3s×倍率 + 40ms 余量后清理快照（与 useRetract 的 scaledRetractMs 同一缩放口径）
  lerpCleanupTimer = window.setTimeout(() => {
    lerpCleanupTimer = null;
    for (const t of THEME_LERP_TOKENS) root.style.removeProperty(`${t}-from`);
    root.style.setProperty('--theme-lerp', '1');
  }, scaledRetractMs(340));
}
