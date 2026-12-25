/**
 * themeTransitionExperiment.ts — v3.0.54 主题过渡四档体验实验（临时调试入口，不持久化）。
 *
 * 设计约束（用户明确要求）：
 * 1. 正式默认仍是 v3.0.53 原状：`--transition: calc(0.3s * var(--anim-speed, 1)) ease`，
 *    四档只通过覆盖 `:root` 的 `--theme-transition-override` 改变**主题颜色过渡持续时间**；
 * 2. 四档共用同一套 `@property` 原生颜色插值、同一条缓动曲线
 *    `cubic-bezier(0.4, 0, 0.2, 1)`、同一 `--anim-speed` 缩放，绝不用 JS 逐帧 RGB
 *    或离散关键帧模拟；
 * 3. 不调用 `api.saveSettings`、不写 settings.json、不作正式用户设置；
 * 4. 元素级 hover/焦点/描边仍走 `--transition` 原值，展开收缩仍走各自线性时长，
 *    本实验对这些动画零影响；
 * 5. 全局三档总控（`html.anim-off` / `html[data-anim-off~="theme"]` 的
 *    `transition: none !important`）对全部四档依然瞬时收敛。
 */

export interface ThemeTransitionPreset {
  id: 'light' | 'soft' | 'fine' | 'calm';
  labelKey: string;
  seconds: number;
}

/** 四档体验方案：仅持续时间不同，其余插值机制与缓动曲线完全一致 */
export const THEME_TRANSITION_PRESETS: readonly ThemeTransitionPreset[] = [
  { id: 'light', labelKey: 'settings.themeExpLight', seconds: 0.3 },
  { id: 'soft', labelKey: 'settings.themeExpSoft', seconds: 0.5 },
  { id: 'fine', labelKey: 'settings.themeExpFine', seconds: 0.7 },
  { id: 'calm', labelKey: 'settings.themeExpCalm', seconds: 1.0 },
];

/** 四档统一缓动曲线（标准柔和缓动，起止顺滑） */
export const THEME_TRANSITION_EASING = 'cubic-bezier(0.4, 0, 0.2, 1)';

/** 覆盖变量名（与 src/theme/variables.css 的 :root transition 列表一致） */
export const THEME_TRANSITION_OVERRIDE_VAR = '--theme-transition-override';

/**
 * 应用 / 恢复主题过渡时长体验方案（内存态，不落盘）。
 *
 * 切换档位时先 `removeProperty` 清掉旧覆盖并强制重算样式，再写入新值，
 * 消除旧过渡动画残留；传入 `null` 则彻底恢复正式默认 0.3s ease。
 *
 * @param seconds 目标主题色过渡秒数；`null` 表示恢复默认
 * @param doc 目标 document（主窗 / 小窗各自独立；缺省 `document`）
 */
export function setThemeTransitionExperiment(seconds: number | null, doc?: Document | null): void {
  const target = doc ?? (typeof document === 'undefined' ? null : document);
  if (!target?.documentElement) return;
  const root = target.documentElement;
  // 先清旧值 + 强制重算（flush style），让上一档正在跑的过渡立即收敛，避免档位间互相追赶
  root.style.removeProperty(THEME_TRANSITION_OVERRIDE_VAR);
  void root.offsetHeight;
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) return;
  root.style.setProperty(
    THEME_TRANSITION_OVERRIDE_VAR,
    `calc(${seconds}s * var(--anim-speed, 1)) ${THEME_TRANSITION_EASING}`
  );
}
