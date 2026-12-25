import React, { useEffect, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { useTheme } from '../theme/ThemeContext';
import { isGroupEnabled } from '../utils/animControl';
// v3.0.60 T02：开屏渐变工具（@property + transition，无 setTimeout 补间）
import { initSplashGradient, setSplashColor, getSplashColorForTheme } from '../utils/splashGradient';

// 开屏欢迎语：线性动画展示，自动淡出（点按可跳过；关闭动效时更短且不淡入）
export const SplashScreen: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const { t } = useI18n();
  const { settings } = useTheme();
  // v2.3.90：原先只读根元素 `.anim-off`（只能识别总控），单控模式下会误判为「动效开启」。
  // 改读「开屏欢迎语」分组：总控关闭或单控关掉该项都用缩短版时长并跳过淡出等待。
  const animOn = isGroupEnabled(settings, 'splash');
  const [hide, setHide] = useState(false);

  useEffect(() => {
    // 初始化 @property 令牌（仅首次调用生效，后续幂等）
    initSplashGradient();
    // 根据当前主题设置开屏背景色（平滑渐变，无 setTimeout 阶梯）
    const theme = settings?.theme || 'wechat';
    setSplashColor(getSplashColorForTheme(theme));

    const reduced = !animOn;
    const dur = reduced ? 600 : 1800;
    // 动效关闭时：直接隐藏，不等待 transition
    if (reduced) {
      setHide(true);
      setTimeout(() => onDone(), 0);
      return;
    }
    // 动效开启：等待 CSS transition 完成后再淡出
    const t1 = setTimeout(() => setHide(true), dur);
    const t2 = setTimeout(() => onDone(), dur + 500);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [onDone, animOn, settings?.theme]);

  return (
    <div className={`splash ${hide ? 'hide' : ''}`} onClick={() => onDone()}>
      <div className="splash-logo">{t('splash.logo')}</div>
      <div className="splash-sub">NIANYU</div>
      <div className="splash-line" />
      <div className="splash-welcome">{t('splash.welcome')}</div>
    </div>
  );
};
