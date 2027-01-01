import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../ipc';
import { type AppSettings, type FontAsset, type ThemeName } from '../types';
import { applyAnimControl } from '../utils/animControl';
import { auraPrimaryText, isValidAuraAccent } from '../utils/auraAccent';
import { checkboxCheckColor } from '../utils/checkboxContrast';
import { ensureFontFaces, resolveFontStack } from '../utils/fontRegistry';
import { applyThemeWithLerp } from './themeLerp';

interface ThemeCtx {
  theme: ThemeName;
  setTheme: (t: ThemeName) => void;
  settings: AppSettings | null;
  reloadSettings: () => Promise<void>;
}

const Ctx = createContext<ThemeCtx>({
  theme: 'galaxy',
  setTheme: () => {},
  settings: null,
  reloadSettings: async () => {},
});

export const useTheme = () => useContext(Ctx);

/**
 * v3.0.4：animDocKind 决定本窗口用哪套动效门禁选择器。
 * - 主窗/小窗/悬浮球走默认 'main'（沿用原行为）；
 * - **角色窗必须传 'character'**：此前角色窗的 ThemeProvider 无条件以 'main' 调用
 *   applyAnimControl，而 CharacterApp 又以 'character' 调用，同一 document 的两套门禁样式
 *   互相覆盖（缓存按 document 单例），导致 character 分组对菜单/气泡的门控静默失效。
 *   传 'character' 后本组件不再重复注入，统一交给 CharacterApp 处理。
 */
/** v3.0.60：同步写入 data-theme；immediate=true 时挂一帧 .theme-snap 抑制过渡，
 *  使隐藏窗口在弹出前已完成变色（弹出即为目标主题 B，无首帧旧主题闪变）。
 *  v3.0.66：委托 applyThemeWithLerp —— 核心表面/文字令牌改为 OKLab 知觉匀速混色
 *  （快照 -from + --theme-lerp 0→1 线性过渡，见 theme/themeLerp.ts 与 variables.css），
 *  消除灰色中间带与色阶断层；immediate=true 仍为单帧瞬时收敛。 */
export function applyThemeSync(theme: string, immediate: boolean = false): void {
  applyThemeWithLerp(theme, () => {
    document.documentElement.setAttribute('data-theme', theme);
  }, immediate);
}
const initialTheme = (): ThemeName =>
  (document.documentElement.getAttribute('data-theme') as ThemeName) || 'galaxy';

export const ThemeProvider: React.FC<{
  children: React.ReactNode;
  animDocKind?: 'main' | 'character';
}> = ({ children, animDocKind = 'main' }) => {
  // v3.0.60：初值取 preload 在 document_start 同步写入的 data-theme，首帧即与配置一致
  const [theme, setThemeState] = useState<ThemeName>(initialTheme);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  // v3.0.31：已导入字体（机器本地资产），字体切换通过 settings:changed 广播即时生效。
  const [fontAssets, setFontAssets] = useState<FontAsset[]>([]);

  useEffect(() => {
    api.getSettings().then((s) => {
      setSettings(s);
      setThemeState(s.theme || 'galaxy');
    });
  }, []);

  // v3.0.31：读取已导入字体并注册 FontFace。导入本身不改 settings.fontFamily，
  // 因此这里只负责资产列表；真正切换由 settings:changed → settings.fontFamily 驱动。
  useEffect(() => {
    let alive = true;
    void api.listFonts().then((list) => { if (alive) setFontAssets(list || []); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  // 监听设置变更广播（来自本窗口或其他窗口的 saveSettings）
  useEffect(() => {
    const off = api.onSettingsChanged((_e) => {
      // v3.0.31：字体资产可能因其它窗口刚导入而变化，切换字体前先刷新列表，
      // 否则 resolveFontStack 找不到新 id 会误回退系统字体。
      void api.listFonts().then((list) => setFontAssets(list || [])).catch(() => {});
      api.getSettings().then((s) => {
        setSettings(s);
        setThemeState(s.theme || 'galaxy');
      });
    });
    return off;
  }, []);

  // v3.0.60：主进程 theme:apply 同步落地（不等待 getSettings 异步回包）
  useEffect(() => {
    if (!api?.onThemeApply) return;
    return api.onThemeApply(({ theme: next, immediate }) => {
      applyThemeSync(next, !!immediate);
      setThemeState(next as ThemeName);
    });
  }, []);

  // v3.0.66：主题状态变化统一走 OKLab 匀速混色应用（themeLerp 内部对同主题重复应用去重，
  // 与 theme:apply 双通道互不冲突）；首次挂载时 data-theme 已由 preload 写入 → 去重直落。
  useEffect(() => {
    applyThemeWithLerp(theme, () => {
      document.documentElement.setAttribute('data-theme', theme);
    }, false);
  }, [theme]);

  /**
   * v3.0.63 BUG-1：主窗口 / 小窗自绘复选框勾号的 AA 前景色派生。
   * 用离屏探针读取目标主题令牌的**终态**（禁 transition，避免读到 0.3s 插值中间值），
   * 再按 WCAG 对比度择优写入 `--color-checkbox-check`：保留主题 primary-text，
   * 不达 4.5:1 时在 #ffffff / #000000 中取对比更高者（与悬浮球 v3.0.62 同口径）。
   */
  useEffect(() => {
    const root = document.documentElement;
    const auraAccent = isValidAuraAccent(settings?.auraAccent) ? (settings?.auraAccent as string) : '';
    const probe = document.createElement('div');
    probe.setAttribute('data-theme', theme);
    probe.style.cssText = 'position:fixed;left:-9999px;top:-9999px;transition:none!important;';
    root.appendChild(probe);
    let primary = '#5ad1f5';
    let primaryText = '#ffffff';
    try {
      const cs = getComputedStyle(probe);
      primary = cs.getPropertyValue('--color-primary').trim() || primary;
      primaryText = cs.getPropertyValue('--color-primary-text').trim() || primaryText;
    } finally {
      probe.remove();
    }
    if (theme === 'aura' && auraAccent) {
      primary = auraAccent;
      primaryText = auraPrimaryText(auraAccent);
    }
    root.style.setProperty('--color-checkbox-check', checkboxCheckColor(primary, primaryText));
  }, [theme, settings?.auraAccent]);

  // 应用自定义圆角（内联变量优先级高于主题 CSS）
  useEffect(() => {
    if (!settings) return;
    const root = document.documentElement;
    const ui = Number(settings.uiRadius);
    const bubble = Number(settings.bubbleRadius);
    if (Number.isFinite(ui) && ui >= 0) {
      root.style.setProperty('--radius', `${ui}px`);
      root.style.setProperty('--radius-sm', `${Math.max(2, Math.round(ui * 0.6))}px`);
    }
    if (Number.isFinite(bubble) && bubble >= 0) {
      root.style.setProperty('--bubble-radius', `${bubble}px`);
    }
    const bo = Number(settings.bubbleOpacity);
    if (Number.isFinite(bo) && bo >= 50 && bo <= 100) {
      root.style.setProperty('--bubble-opacity', String(bo / 100));
    } else {
      root.style.setProperty('--bubble-opacity', '1');
    }
    // 字体大小（全局 UI 基准字号）
    const fs = Number(settings.fontSize);
    if (Number.isFinite(fs) && fs > 0) {
      root.style.setProperty('--font-size', `${fs}px`);
      root.style.setProperty('--font-scale', String(fs / 14));
    }
    // 字体样式（v3.0.31：内置 key 或 'custom:<id>'；自定义FontFace 由下方 effect 注册）
    ensureFontFaces(document, fontAssets);
    const ff = resolveFontStack(settings, fontAssets);
    if (ff) root.style.setProperty('--font-family', ff);
    // 输入框文字色 / 内部背景色（留空跟随主题；默认浅灰底 + 深字）
    if (settings.inputBgColor) root.style.setProperty('--input-bg', settings.inputBgColor);
    else root.style.removeProperty('--input-bg');
    if (settings.inputTextColor) root.style.setProperty('--input-fg', settings.inputTextColor);
    else root.style.removeProperty('--input-fg');
    // 高级动画控制（v2.3.92）：全开 / 全关 / 自定义三档。原先这里只挂 `.anim-off`（总控 kill），
    // 现统一走 applyAnimControl —— 'all-off' 档挂 `.anim-off`；'custom' 档改挂
    // `html[data-anim-off~="<id>"]` 并由自动生成的 <style> 精确关掉对应分组；
    // 'custom' 档永不挂 `.anim-off`，以保证仍开启的分组动画与「流式豁免」不被误杀。
    // v3.0.4：角色窗不在这里注入（CharacterApp 以 'character' 注入），
    // 避免同 document 两套门禁样式互相覆盖导致菜单/气泡动画门控失效。
    if (animDocKind !== 'character') applyAnimControl(document, settings, 'main');
    // v2.3.122：毛玻璃效果开关（原「毛玻璃（glass）」主题已删除，其磨砂观感改为每主题开关）。
    // 本处只负责在 <html> 上置/摘 data-glass='on'；半透明承载面 + 模糊令牌 + 丝滑过渡全部由
    // CSS 的 [data-glass='on'] 规则承担（variables.css / index.css），**当前主题配色不变**。
    // 开关与主题相互独立：切换主题不重置本开关；全局各窗（主窗 / 小窗 / 悬浮球）同步置位。
    if (settings.glassEffect) root.setAttribute('data-glass', 'on');
    else root.removeAttribute('data-glass');
    // 琉璃幻境主题色（v2.3.109 需求 2c）：仅 aura 主题生效，空/非法 = 跟随主题默认 #45e0c8。
    // 三件事：写 --aura-accent（variables.css 的 bg 渐变 / hover / nav-active / border 等
    // color-mix 链条的总开关）；派生 --color-primary（直接用该色）；按 WCAG 相对亮度派生
    // --color-primary-text（亮 accent 配深字 #06222a、暗 accent 配白字，见 utils/auraAccent.ts）。
    // 清空/切走主题时移除全部内联值，回退 variables.css 出厂默认。
    // 注意作用域是 theme==='aura'（而非全玻璃家族）：--color-primary 是全主题通用令牌，
    // 若在 glass/frost 下也写入会把 aura 的主题色漏进玻璃家族其余成员。
    const auraAccent = isValidAuraAccent(settings.auraAccent) ? settings.auraAccent : '';
    if (theme === 'aura' && auraAccent) {
      root.style.setProperty('--aura-accent', auraAccent);
      root.style.setProperty('--color-primary', auraAccent);
      root.style.setProperty('--color-primary-text', auraPrimaryText(auraAccent));
    } else {
      root.style.removeProperty('--aura-accent');
      root.style.removeProperty('--color-primary');
      root.style.removeProperty('--color-primary-text');
    }
  }, [settings, theme, animDocKind, fontAssets]);

  const setTheme = (t: ThemeName) => {
    setThemeState(t);
    api.saveSettings({ theme: t });
  };

  const reloadSettings = async () => {
    const s = await api.getSettings();
    setSettings(s);
    setThemeState(s.theme || 'galaxy');
  };

  return (
    <Ctx.Provider value={{ theme, setTheme, settings, reloadSettings }}>{children}</Ctx.Provider>
  );
};
