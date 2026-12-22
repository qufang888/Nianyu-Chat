import React, { useEffect } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { fontBus } from '../utils/fontBus';
import { useToast, ToastView } from './Toast';

/**
 * 字体导入提示宿主（v3.0.31）：挂在 main.tsx 顶层，主窗/小窗共用。
 * 拖入字体只落盘、不改当前字体 —— 这里给出产品规定的一次性提示。
 */
const FontImportToastHost: React.FC = () => {
  const { t } = useI18n();
  const { toast, showToast } = useToast();

  useEffect(() => {
    const offOk = fontBus.onImported(() => {
      showToast(t('settings.fontImportDone'), { duration: 5000 });
    });
    const offErr = fontBus.onError(({ message }) => {
      showToast(message || t('settings.fontImportFail'), { error: true, duration: 5000 });
    });
    return () => { offOk(); offErr(); };
  }, [showToast, t]);

  return <ToastView toast={toast} />;
};

export default FontImportToastHost;
