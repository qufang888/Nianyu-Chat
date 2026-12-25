import React, { useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../i18n/I18nContext';
import { useRetract, RETRACT_MS } from '../hooks/useRetract';

/**
 * 「选择本地图片」引导弹窗（v2.3.97 引入，v3.0.56 改为承接自绘文件选择器）。
 *
 * v3.0.56 已彻底移除 `<input type="file">`：本引导弹窗的「点击选择文件」按钮现在
 * 触发 `api.pickFilesSelfDrawn`（主进程自绘 FilePickerModal，主题内完成浏览与选择），
 * 全程不再弹出操作系统原生文件框。保留引导弹窗以延续用户既有操作动线。
 */
export interface ImagePickGuideProps {
  open: boolean;
  /** 允许多选（朋友圈配图需要） */
  multiple?: boolean;
  /** 触发真实 input 的回调；由调用方持有 input ref 并调用 .click() */
  onTriggerInput: () => void;
  onClose: () => void;
}

const ImagePickGuide: React.FC<ImagePickGuideProps> = ({
  open,
  multiple = false,
  onTriggerInput,
  onClose,
}) => {
  const { t } = useI18n();
  // 分组传 'theme'：与 ConfirmDialog 同理（.modal-card 已由 modal-anim 登记在 theme 组）
  const { shown, leaving } = useRetract(open ? true : null, RETRACT_MS, 'theme');
  const okRef = useRef<HTMLButtonElement | null>(null);
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const restoreRef = useRef<HTMLElement | null>(null);

  const close = useCallback(() => {
    if (!leaving) onClose();
  }, [leaving, onClose]);

  // 打开时记住触发元素 + 焦点落到主按钮
  useEffect(() => {
    if (!open) return;
    restoreRef.current = (document.activeElement as HTMLElement | null) ?? null;
    const id = window.requestAnimationFrame(() => okRef.current?.focus());
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  // 关闭后焦点归还
  useEffect(() => {
    if (open || shown) return;
    const el = restoreRef.current;
    restoreRef.current = null;
    if (el && typeof el.focus === 'function' && document.contains(el)) el.focus();
  }, [open, shown]);

  // Esc 取消；Tab 在两个按钮间成环
  const handleKey = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close();
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        if (!leaving) onTriggerInput();
        return;
      }
      if (e.key !== 'Tab') return;
      e.preventDefault();
      const a = cancelRef.current;
      const b = okRef.current;
      if (a && b) (document.activeElement === a ? b : a).focus();
    },
    [close, leaving, onTriggerInput]
  );

  if (!shown) return null;

  return createPortal(
    <div
      className={`modal-mask imagepick-mask${leaving ? ' leaving' : ''}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        className="modal-card imagepick-guide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="imagepick-title"
        onKeyDown={handleKey}
      >
        <div className="modal-title" id="imagepick-title">
          {t('filepicker.title')}
        </div>
        <div className="modal-desc">{t('imagepick.guideDesc')}</div>
        {/* 拖放提示区：与项目既有拖拽导入一致的文案 */}
        <div className="imagepick-dropzone" aria-hidden="true">
          <div className="imagepick-dropzone-icon">{multiple ? '🖼️' : '📁'}</div>
          <div className="imagepick-dropzone-text">{t('imagepick.dropHint')}</div>
        </div>
        <div className="imagepick-actions">
          <button
            ref={cancelRef}
            type="button"
            className="btn-ghost"
            onClick={close}
            disabled={leaving}
          >
            {t('common.cancel')}
          </button>
          <button
            ref={okRef}
            type="button"
            className="btn-primary"
            onClick={onTriggerInput}
            disabled={leaving}
          >
            {t('imagepick.browse')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default ImagePickGuide;