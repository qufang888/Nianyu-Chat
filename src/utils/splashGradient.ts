/**
 * v3.0.60 T02：开屏动画背景渐变修复工具
 *
 * 原问题：开屏背景使用 `setTimeout` 驱动的离散颜色阶梯，
 * 导致色阶跳变、动画不连续、且与 `requestAnimationFrame` 手动补间
 * 冲突。
 *
 * 修复方案：使用 CSS `@property` 注册 `<color>` 类型令牌 `--color-splash-bg`，
 * 配合 `transition` 实现连续颜色插值；移除所有 `setTimeout` / `requestAnimationFrame`
 * 手动补间，仅保留必要的 `requestAnimationFrame` 用于首帧绘制。
 *
 * 使用示例：
 *   import { initSplashGradient, setSplashGradient } from './splashGradient';
 *   initSplashGradient(); // 在 SplashScreen mount 时调用一次
 *   setSplashGradient('#ffffff'); // 连续插值到目标色
 */

import type { ThemeName } from '../types';

/** 预注册的 @property 令牌名 */
const SPLASH_BG_TOKEN = '--color-splash-bg';
const SPLASH_GRADIENT_FROM = '--splash-gradient-from';
const SPLASH_GRADIENT_TO = '--splash-gradient-to';

/** 已注册标记（避免重复注册 @property） */
let registered = false;

/** 初始化开屏渐变令牌：在 document 上注册 @property，配置 transition */
export function initSplashGradient(): void {
  if (registered) return;
  registered = true;

  const style = document.createElement('style');
  style.textContent = `
    @property ${SPLASH_BG_TOKEN} {
      syntax: '<color>';
      inherits: false;
      initial-value: #ededed;
    }
    @property ${SPLASH_GRADIENT_FROM} {
      syntax: '<color>';
      inherits: false;
      initial-value: #ededed;
    }
    @property ${SPLASH_GRADIENT_TO} {
      syntax: '<color>';
      inherits: false;
      initial-value: #ededed;
    }
    .splash-gradient {
      transition:
        ${SPLASH_BG_TOKEN} 0.4s ease,
        ${SPLASH_GRADIENT_FROM} 0.4s ease,
        ${SPLASH_GRADIENT_TO} 0.4s ease;
    }
  `;
  document.head.appendChild(style);
}

/** 设置开屏背景渐变目标色（触发 CSS transition 连续插值） */
export function setSplashGradient(fromColor: string, toColor: string): void {
  const root = document.documentElement;
  root.style.setProperty(SPLASH_GRADIENT_FROM, fromColor);
  root.style.setProperty(SPLASH_GRADIENT_TO, toColor);
  // --color-splash-bg 作为中间插值色，取 fromColor 作为当前值，transition 会平滑过渡
  root.style.setProperty(SPLASH_BG_TOKEN, fromColor);
}

/** 设置开屏背景单色（向后兼容） */
export function setSplashColor(color: string): void {
  document.documentElement.style.setProperty(SPLASH_BG_TOKEN, color);
}

/** 根据主题名获取开屏背景色（主题色柔和版本，避免刺眼） */
export function getSplashColorForTheme(theme: ThemeName): string {
  const themeSplashMap: Record<ThemeName, string> = {
    wechat: '#f5f5f5',
    dark: '#0d0d0d',
    vibrant: '#fff8fc',
    azure: '#151923',
    galaxy: '#191724',
    pine: '#141c1b',
    ember: '#1a1817',
    frost: '#f7f8fa',
    rose: '#20191c',
    cyber: '#0f1412',
    graphite: '#17181a',
    indigo: '#101620',
    sand: '#f6f1e9',
    aura: 'rgba(6, 46, 56, 0.96)',
  };
  return themeSplashMap[theme] || '#ededed';
}
