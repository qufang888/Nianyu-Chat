import { api } from '../ipc';
import type {
  BuiltinSoundTheme,
  CustomSoundId,
  SoundThemeConfig,
  SoundThemeId,
  SoundType,
} from '../types';

// v3.0.40：彻底删除「弹窗提示音」popup（含 showConfirm 前置钩子与设置项）。
// 保留 miniPopup（小窗弹出音）、notification（消息提示音）、messageSend、error、click。
// v3.0.44：类型真源迁至 src/types.ts，此处 re-export 保持既有导入兼容。
export type { SoundType, SoundThemeConfig, SoundThemeId, CustomSoundId, BuiltinSoundTheme } from '../types';

/** 兼容旧导入名：v3.0.44 起「音效主题」= 内置 'user' | 自定义 'ct-*' */
export type SoundTheme = SoundThemeId;

/** 全部内置主题（v3.0.44 起仅「轻吟」） */
export const SOUND_THEMES: BuiltinSoundTheme[] = ['user'];

/** 内置主题名 i18n 键（设置页主题选择器用；自定义主题走 cfg.name） */
export const SOUND_THEME_LABEL_KEYS: Record<BuiltinSoundTheme, string> = {
  user: 'settings.soundThemeUser',
};

/**
 * 「轻吟」音效主题包（V3）：放在 public/sounds/themes/user/。
 * - error / click 各自一条；
 * - notification 提供 a/b/c 三条随机池；
 * - miniPopup / messageSend 各一条（v3.0.34 补齐）；
 * 现已覆盖全部 5 类音效，不再有「回退经典默认」的类别（BUILTIN 兜底
 * 仅为脏数据/未来扩展保留）。
 * v3.0.40：popup 音效已删除，但用户自带素材 public/sounds/themes/user/popup.mp3
 * 保留不动（不触碰用户素材与版权白名单的 8 个已声明 mp3），仅不再被代码引用。
 * 素材来源：用户自行提供并声称为其拥有权利的素材（不随仓库内置任何来源不明的第三方音频）。
 */
const USER_THEME: Partial<Record<SoundType, string | string[]>> = {
  error: 'sounds/themes/user/error.mp3',
  click: 'sounds/themes/user/click.mp3',
  notification: [
    'sounds/themes/user/notification-a.mp3',
    'sounds/themes/user/notification-b.mp3',
    'sounds/themes/user/notification-c.mp3',
  ],
  miniPopup: 'sounds/themes/user/miniPopup.mp3',
  messageSend: 'sounds/themes/user/messageSend.mp3',
};

// 内置音效：使用相对路径，同时兼容生产环境（file:// 加载 dist/index.html）
// 与开发环境（vite dev server http://localhost:5173）两种加载方式。
//
// v2.3.97 安全处置：此前这里是 11 个第三方音效站的 mp3
//（`audley_fergine-*` / `dragon-studio-*` / `universfield-*`）。
// 作者已无法回忆下载站点，无法确认许可是否允许**原样再分发**；
// 而此类站点的通行条款（Pixabay Content License 为例）明文禁止
// "sell or redistribute the sound effects as they are"。
// 念语把 mp3 提交进 git 并随安装包分发，正落在该禁止条款内 ——
// 这是本项目唯一有实质法律风险的项，故已全部替换。
//
// 现用 `scripts/gen-builtin-sounds.mjs` **程序合成**（正弦/三角/方波 + 指数包络，
// 纯数学波形，不含任何采样素材）→ 不触发任何第三方许可，作者本人即著作权人。
// 旧的 11 个 mp3 已从仓库与 public/sounds 删除，不再随安装包分发。
const BUILTIN: Record<SoundType, string> = {
  error: 'sounds/error.wav',
  click: 'sounds/click.wav',
  notification: 'sounds/notification.wav',
  miniPopup: 'sounds/miniPopup.wav',
  messageSend: 'sounds/messageSend.wav',
};

// 用户自定义音效通过 nysound:// 协议读取（主进程映射到 userData/custom-sounds 目录）
const NY_SCHEME = 'nysound://';

/** legacy：v3.0.44 前的按类型直接覆盖（仅用于读盘迁移与旧缓存兼容） */
export interface SoundCustom {
  error: string | null;
  click: string | null;
  notification: string | null;
  miniPopup: string | null;
  messageSend: string | null;
}

export interface SoundSettings {
  enabled: boolean;
  volume: number;
  custom: SoundCustom;
  silent: boolean;
  theme: SoundThemeId;
  themes: SoundThemeConfig[];
}

let cached: SoundSettings | null = null;
let cacheAt = 0;
const CACHE_TTL = 3000;

const SOUND_TYPES: SoundType[] = ['error', 'click', 'notification', 'miniPopup', 'messageSend'];

function defaultCustom(): SoundCustom {
  return { error: null, click: null, notification: null, miniPopup: null, messageSend: null };
}

/** 主题 id 合法性校验：'user' 或 'ct-*'；旧主题与脏数据一律回退出厂主题 'user' */
export function isSoundThemeId(v: unknown): v is SoundThemeId {
  return v === 'user' || (typeof v === 'string' && v.startsWith('ct-'));
}

/** 过滤脏主题配置（id/name/base 合法，files 仅保留已知类型与字符串文件名） */
function sanitizeThemes(list: unknown): SoundThemeConfig[] {
  if (!Array.isArray(list)) return [];
  const out: SoundThemeConfig[] = [];
  const seen = new Set<string>();
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const o = raw as Record<string, unknown>;
    const id = o.id;
    if (typeof id !== 'string' || !id.startsWith('ct-') || seen.has(id)) continue;
    const name = typeof o.name === 'string' && o.name.trim() ? o.name.trim().slice(0, 24) : '我的音效';
    const base = o.base === 'user' ? 'user' : null;
    const files: Partial<Record<SoundType, string>> = {};
    const rf = o.files && typeof o.files === 'object' ? (o.files as Record<string, unknown>) : {};
    for (const type of SOUND_TYPES) {
      const f = rf[type];
      if (typeof f === 'string' && f) files[type] = f;
    }
    seen.add(id);
    out.push({
      id: id as CustomSoundId,
      name,
      base,
      files,
      createdAt: typeof o.createdAt === 'number' ? o.createdAt : undefined,
    });
  }
  return out;
}

async function getSettings(): Promise<SoundSettings> {
  const now = Date.now();
  if (cached && now - cacheAt < CACHE_TTL) return cached;
  try {
    const s = await api.getSettings();
    const rawCustom = s.sound?.custom || {};
    cached = {
      enabled: s.sound?.enabled !== false,
      volume: Math.max(0, Math.min(1, s.sound?.volume ?? 0.7)),
      custom: { ...defaultCustom(), ...rawCustom },
      silent: s.silent === true,
      theme: isSoundThemeId(s.sound?.theme) ? s.sound.theme : 'user',
      themes: sanitizeThemes(s.sound?.themes),
    };
  } catch {
    cached = { enabled: true, volume: 0.7, custom: defaultCustom(), silent: false, theme: 'user', themes: [] };
  }
  cacheAt = now;
  return cached;
}

export function invalidateSoundCache(): void {
  cached = null;
}

/** 「轻吟」的播放地址（notification 为 a/b/c 随机池；缺失时回落内置根 wav） */
function pickUser(type: SoundType): string {
  const u = USER_THEME[type];
  if (Array.isArray(u)) return u[Math.floor(Math.random() * u.length)];
  if (typeof u === 'string') return u;
  return BUILTIN[type];
}

/**
 * 唯一真源：解析某个主题下某类音效的播放 URL（返回 '' 表示静默）。
 * 优先级：legacy custom → 'user' 轻吟 → 自定义 cfg.files[type] →
 *         cfg.base==='user' 继承轻吟 → ''（空主题静音）。
 * 任何调用方都不得再自行拼 new Audio('')。
 */
export function resolveThemeSoundUrl(type: SoundType, theme: SoundThemeId, s: SoundSettings): string {
  const legacy = s.custom?.[type];
  if (legacy) return NY_SCHEME + legacy;
  if (theme === 'user') return pickUser(type);
  const cfg = s.themes.find((t) => t.id === theme);
  if (!cfg) return '';
  const file = cfg.files?.[type];
  if (file) return NY_SCHEME + file;
  if (cfg.base === 'user') return pickUser(type);
  return '';
}

/**
 * 解析最终播放 URL：
 * 1) 角色自定义消息音效（characterSound）最高优先（不受主题改动影响）
 * 2) 当前主题（或 opts.theme 试听覆盖）下该类音效的地址，'' 表示静默
 */
export async function resolveSoundUrl(
  type: SoundType,
  characterSound?: string | null,
  opts?: { theme?: SoundThemeId }
): Promise<string> {
  const s = await getSettings();
  if (characterSound) return NY_SCHEME + characterSound;
  return resolveThemeSoundUrl(type, opts?.theme ?? s.theme, s);
}

/**
 * 播放音效。
 * @param opts.characterSound 角色级自定义消息音效文件名（仅 notification 类型有意义）
 * @param opts.force 为 true 时忽略「音效总开关」（用于试听）
 * @param opts.theme 主题覆盖（试听指定主题用）；缺省用设置里的当前主题
 */
export async function playSound(
  type: SoundType,
  opts?: { characterSound?: string | null; force?: boolean; theme?: SoundThemeId }
): Promise<void> {
  const s = await getSettings();
  if (!opts?.force && (!s.enabled || s.volume <= 0)) return;
  // 静默模式：仅暂停消息提示音；点击音、报错音等仍正常播放（force 试听不受静默影响）
  if (type === 'notification' && s.silent && !opts?.force) return;
  const url = await resolveSoundUrl(type, opts?.characterSound, { theme: opts?.theme });
  if (!url) return; // 空主题静默：绝不 new Audio('')
  const audio = new Audio(url);
  audio.volume = s.volume;
  try {
    await audio.play();
  } catch {
    // 自动播放策略 / 文件缺失等情况下静默处理，不打扰用户
  }
}

export function playSoundSync(type: SoundType, opts?: { characterSound?: string | null }): void {
  void playSound(type, opts);
}

// 剧情节点横幅音效（v2.3.37）：固定内置文件（public/sounds/），跟随音效总开关与音量；
// 不进自定义音效类型系统，避免牵连设置页 UI。
// v2.3.97：同 BUILTIN 的安全处置，改用程序合成音（原为 universfield-achievement-unlock-*.mp3）。
const NODE_BANNER_SOUND = 'sounds/nodeBanner.wav';
export async function playNodeBannerSound(): Promise<void> {
  const s = await getSettings();
  if (!s.enabled || s.volume <= 0) return;
  const audio = new Audio(NODE_BANNER_SOUND);
  audio.volume = s.volume;
  try {
    await audio.play();
  } catch {
    /* 自动播放策略/文件缺失时静默 */
  }
}

/**
 * 试听：忽略「音效总开关」，但尊重音量设置（设置页 / 角色页预览用）。
 * @param theme 试听指定主题的音效；缺省 = 当前设置的主题
 * @returns 是否解析出可播放地址（空主题静默时返回 false）
 */
export async function previewSound(
  type: SoundType,
  characterSound?: string | null,
  theme?: SoundThemeId
): Promise<boolean> {
  const s = await getSettings();
  const url = await resolveSoundUrl(type, characterSound, { theme });
  if (!url) return false;
  const audio = new Audio(url);
  audio.volume = s.volume > 0 ? s.volume : 0.7;
  try {
    await audio.play();
  } catch {
    // 试听失败静默
  }
  return true;
}

/**
 * 直接试听某个**主题**自带的音效（设置页主题选择器用）。
 * 与 {@link previewSound} 的区别：**绕过**角色音效的解析，只播主题在该类上的配置；
 * 返回 boolean 供 UI 在空主题（未导入任何文件且 base=null）时给出「静音」提示。
 */
export async function previewThemeSound(
  theme: SoundThemeId,
  type: SoundType = 'messageSend'
): Promise<boolean> {
  const s = await getSettings();
  const previewType: SoundType = theme === 'user' ? 'notification' : type;
  const url = resolveThemeSoundUrl(previewType, theme, s);
  if (!url) return false;
  const audio = new Audio(url);
  audio.volume = s.volume > 0 ? s.volume : 0.7;
  try {
    await audio.play();
  } catch {
    // 试听失败静默
  }
  return true;
}

/**
 * 全局点击音效覆盖的可交互元素选择器。
 * 设计原则：仅对「真正可点击/可交互」的元素发声；点击纯空白容器（div/section/span/p 等）
 * 不会匹配，因此「空白界面的无效点击」天然不触发音效。
 */
const CLICK_SOUND_SELECTOR = [
  'button',
  '[role="button"]',
  'a',
  'summary',
  'input[type="checkbox"]',
  'input[type="radio"]',
  'label',
  '.tool-btn',
  '.btn-primary',
  '.btn-ghost',
  '.btn-danger',
  '.mini-btn',
  '.modal-close',
  '.ctx-menu-item',
  '.nav-item', // 左侧栏导航（通讯录等）
  '.nav-lang button',
  '.list-item',
  '.clickable',
  '[data-clickable]',
  '.role-card',
  '.chat-item',
  'li',
  '.tab',
  '.toggle',
  '.switch',
].join(', ');

/**
 * 安装全局音效监听器：
 * 命中 CLICK_SOUND_SELECTOR 的任意可交互元素点击时播放 UI 点击音。
 * 应在应用顶层组件挂载后调用一次（主窗口与小窗共用同一入口）。
 */
export function installGlobalSoundListeners(): () => void {
  // v3.0.40：已删除 showConfirm 前置的「弹窗提示音」钩子
  const onDocClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    const el = target.closest(CLICK_SOUND_SELECTOR);
    if (el) playSoundSync('click');
  };
  document.addEventListener('click', onDocClick);
  return () => document.removeEventListener('click', onDocClick);
}
