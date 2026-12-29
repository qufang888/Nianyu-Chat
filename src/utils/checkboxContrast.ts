/**
 * v3.0.63 BUG-1：勾选框勾号与 --color-primary 底色的 WCAG AA 对比度派生（纯函数）。
 *
 * 根因：主窗口自绘复选框 `input[type='checkbox']::after` 曾使用
 * `var(--color-primary-ink, var(--color-text))`，而 :root 的 `--color-primary-ink`
 * 未染色时恒等于 `--color-primary` → 勾号与选中底色同色，肉眼完全消失。
 * 悬浮球（floating-ball.ts）已在 v3.0.62 改用 `--color-primary-text` 并做运行时对比度染色。
 *
 * 本模块把「取主题前景色，不达 4.5:1 时在 #ffffff / #000000 中择优」的纯算法抽出，
 * 供主窗 ThemeContext 与行为闸门共用，保证 14 套主题 + aura 自定义主色均 ≥ AA。
 */

/** WCAG AA 正文对比度下限 */
export const CHECKBOX_AA_MIN = 4.5;

/** 解析 CSS `#rgb` / `#rrggbb` / `rgb(r,g,b)` / `rgba(r,g,b,a)` 为 [r,g,b]，非法返回 null */
export function parseCssRgb(color: string): [number, number, number] | null {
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

/** WCAG 2.x 相对亮度（0~1） */
export function cssRelativeLuminance(color: string): number | null {
  const rgb = parseCssRgb(color);
  if (!rgb) return null;
  const lin = rgb.map((v) => {
    const n = v / 255;
    return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

/** WCAG 2.x 对比度（1~21）；任一色非法返回 null */
export function cssContrastRatio(a: string, b: string): number | null {
  const la = cssRelativeLuminance(a);
  const lb = cssRelativeLuminance(b);
  if (la === null || lb === null) return null;
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * 计算勾选框勾号颜色：优先沿用主题的 `--color-primary-text`；
 * 若它与 `--color-primary` 的对比度 < 4.5:1，则在 #ffffff / #000000 中取对比度更高者
 * （数学下限 ≥4.58:1，任意主色均满足 AA）。
 */
export function checkboxCheckColor(primaryCss: string, primaryTextCss: string): string {
  const base = primaryTextCss.trim() || '#ffffff';
  const native = cssContrastRatio(primaryCss, base);
  if (native !== null && native >= CHECKBOX_AA_MIN) return base;
  const white = cssContrastRatio(primaryCss, '#ffffff') ?? 0;
  const black = cssContrastRatio(primaryCss, '#000000') ?? 0;
  return white >= black ? '#ffffff' : '#000000';
}
