import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../ipc';
import { useI18n } from '../i18n/I18nContext';
import { useTheme } from '../theme/ThemeContext';
import { AvatarImg } from './ChatList';
import { isGroupEnabled } from '../utils/animControl';
import {
  DBLCLICK_SUPPRESS_MS,
  computeDragOffset,
  computeGrabRatio,
  shouldBeginRestore,
  isDblClickSuppressed,
} from '../utils/maxDragRestore';

interface CustomTitleBarProps {
  variant?: 'main' | 'mini';
  title: string;
  avatar?: string;
  maximized?: boolean;
  pinned?: boolean;
  onTogglePin?: () => void;
  onOpenMain?: () => void;
}

// 窗口控制按钮图标（SVG，继承 currentColor，跟随主题）
const IconMin = () => (
  <svg width="11" height="11" viewBox="0 0 11 11" aria-hidden>
    <line x1="1.5" y1="5.5" x2="9.5" y2="5.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
);
const IconMax = () => (
  <svg width="11" height="11" viewBox="0 0 11 11" aria-hidden>
    <rect x="1.5" y="1.5" width="8" height="8" fill="none" stroke="currentColor" strokeWidth="1.3" />
  </svg>
);
const IconRestore = () => (
  <svg width="11" height="11" viewBox="0 0 11 11" aria-hidden>
    <rect x="2.6" y="2.6" width="6" height="6" fill="none" stroke="currentColor" strokeWidth="1.3" />
    <rect x="1.5" y="1.5" width="6" height="6" fill="none" stroke="currentColor" strokeWidth="1.3" opacity="0.55" />
  </svg>
);
const IconClose = () => (
  <svg width="11" height="11" viewBox="0 0 11 11" aria-hidden>
    <line x1="2" y1="2" x2="9" y2="9" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    <line x1="9" y1="2" x2="2" y2="9" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
);
// 应用 Logo（主窗用）
const Logo = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
    <rect x="0" y="0" width="18" height="18" rx="5" fill="var(--color-primary)" />
    <circle cx="5.5" cy="9" r="1.4" fill="var(--color-primary-text)" />
    <circle cx="9" cy="9" r="1.4" fill="var(--color-primary-text)" />
    <circle cx="12.5" cy="9" r="1.4" fill="var(--color-primary-text)" />
  </svg>
);

export const CustomTitleBar: React.FC<CustomTitleBarProps> = ({
  variant = 'main',
  title,
  avatar,
  maximized = false,
  pinned,
  onTogglePin,
  onOpenMain,
}) => {
  const { t } = useI18n();
  const { settings } = useTheme();
  const isMini = variant === 'mini';
  const [isMax, setIsMax] = useState(maximized);

  // v2.3.90：动效开关（内联 transition 的 CSS 类逃逸问题——`.anim-off *` 的 !important 只作用于
  // 类选择器，而**内联 style 优先级更高**，关闭动效时内联过渡仍会播放，故此处需走 isGroupEnabled
  // 判定（总控关闭或单控关掉「面板」分组都会变为无过渡）。与 QueueDock.tsx 同思路。
  const animOn = isGroupEnabled(settings, 'panel');
  const [showClosePrompt, setShowClosePrompt] = useState(false);
  const [dontShowAgain, setDontShowAgain] = useState(false);
  // 弹窗内临时选择的行为（默认跟随当前设置，用户可在弹窗内切换）
  const [promptCloseToTray, setPromptCloseToTray] = useState(true);

  // 主窗首次关闭提示：询问行为 + 支持「不再提示」（即时生效写入设置）。小窗无此逻辑，关闭即隐藏。
  const handleMainClose = () => {
    if (isMini) {
      api.windowControl('close');
      return;
    }
    if (settings?.closeConfirmDone) {
      api.windowControl('close');
      return;
    }
    // 每次打开弹窗时同步当前设置
    setPromptCloseToTray(settings?.closeToTray !== false);
    setShowClosePrompt(true);
  };
  const confirmClose = async () => {
    // 先把用户在弹窗里选的行为写回设置
    try { await api.saveSettings({ closeToTray: promptCloseToTray }); } catch {}
    if (dontShowAgain) {
      try { await api.saveSettings({ closeConfirmDone: true }); } catch {}
    }
    setShowClosePrompt(false);
    api.windowControl('close');
  };

  useEffect(() => setIsMax(maximized), [maximized]);

  // JS 驱动的窗口拖动（替换 -webkit-app-region: drag，让 JS 鼠标事件正常触发）
  const dragRef = useRef(false);
  const dragOffRef = useRef({ x: 0, y: 0 });
  const titleRef = useRef<HTMLDivElement>(null);
  // 最大化拖动的「一次性状态交接」：只记录抓取参数，超过阈值才 invoke 主进程还原。
  const maxDragRef = useRef<{
    startX: number; startY: number; ratioX: number; ratioY: number; invoked: boolean;
  } | null>(null);
  const restoringRef = useRef(false);
  const suppressDblClickUntilRef = useRef(0);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    // 点到了按钮上 → 不拖动
    const t = e.target as HTMLElement;
    if (t.closest('.ctb-btn, .ctb-right, .mini-title-btns')) return;
    if (!api.windowDragTo) return;
    if (!isMini && isMax) {
      // v3.0.31：不再早退；先记录抓取比例，等移动超过阈值再一次性还原。
      const ratio = computeGrabRatio(
        e.screenX, e.screenY, window.screenX, window.screenY, window.outerWidth, window.outerHeight
      );
      maxDragRef.current = {
        startX: e.screenX,
        startY: e.screenY,
        ratioX: ratio.ratioX,
        ratioY: ratio.ratioY,
        invoked: false,
      };
      dragRef.current = true;
      return;
    }
    // 普通拖动（未最大化）行为逐字保持原样
    dragRef.current = true;
    dragOffRef.current = { x: e.screenX - window.screenX, y: e.screenY - window.screenY };
  };

  useEffect(() => {
    const title = titleRef.current;
    if (!title) return;
    // v2.3.121：rAF 合帧拖动。高轮询鼠标快速拖动时 mousemove 事件率远超 60fps，原先每个事件
    // 都发一次 IPC + 主进程一次原生 setPosition（透明+阴影+圆角分层窗，每次移动都触发 DWM
    // 重合成）→ 「快速拖动高延迟/卡」。现每帧只发最后一次坐标（末位合并），与屏幕刷新对齐。
    let rafId = 0;
    let pendingX = 0;
    let pendingY = 0;
    let hasPending = false;
    const flush = () => {
      rafId = 0;
      if (!hasPending) return;
      hasPending = false;
      api.windowDragTo!(pendingX, pendingY);
    };
    const onMouseMove = async (e: MouseEvent): Promise<void> => {
      if (!dragRef.current) return;
      // v3.0.36：按键已松开却丢了 mouseup（窗口外松手被系统吞 / 焦点被抢）→ 就地收尾；
      // 否则 dragRef 恒 true，之后标题栏会「空拖」（无按键也跟着鼠标走）。
      if (e.buttons === 0) { onMouseUp(); return; }
      if (restoringRef.current) return; // 一次性还原在途，等首帧坐标回来再继续跟手
      const pendingRestore = maxDragRef.current;
      if (pendingRestore && !pendingRestore.invoked) {
        if (!shouldBeginRestore(pendingRestore.startX, pendingRestore.startY, e.screenX, e.screenY)) return; // 阈值内不还原，留给单击/双击
        pendingRestore.invoked = true;
        if (!api.beginMaxDragRestore) {
          dragRef.current = false;
          maxDragRef.current = null;
          return;
        }
        restoringRef.current = true;
        try {
          const res = await api.beginMaxDragRestore({
            screenX: pendingRestore.startX,
            screenY: pendingRestore.startY,
            ratioX: pendingRestore.ratioX,
            ratioY: pendingRestore.ratioY,
          });
          if (!res.restored || !res.firstFrame) {
            dragRef.current = false;
            maxDragRef.current = null;
            return;
          }
          // 抑制紧随的 dblclick；抓取点按主进程返回的首帧定位，后续 1:1 跟手。
          suppressDblClickUntilRef.current = Date.now() + DBLCLICK_SUPPRESS_MS;
          dragOffRef.current = computeDragOffset(e.screenX, e.screenY, res.firstFrame);
          maxDragRef.current = null;
        } finally {
          restoringRef.current = false;
        }
      }
      // v3.0.36：await 期间可能已收尾（mouseup / blur / buttons===0 兜底），
      // 重新确认拖动仍有效再写 pending 坐标，避免收尾后又把旧坐标发出去。
      if (!dragRef.current) return;
      // 既有 rAF 合帧链：每帧只发最后一次坐标，不新增轮询、不改光标。
      pendingX = e.screenX - dragOffRef.current.x;
      pendingY = e.screenY - dragOffRef.current.y;
      hasPending = true;
      if (!rafId) rafId = requestAnimationFrame(flush);
    };
    const onMouseUp = () => {
      dragRef.current = false;
      maxDragRef.current = null;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      // 松手前把最后位置补发，避免末尾一帧被合帧丢弃
      if (hasPending) { hasPending = false; api.windowDragTo!(pendingX, pendingY); }
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    // v3.0.36：窗口失焦 / 指针捕获取消时同样收尾（onMouseUp 幂等：dragRef 已 false 时无副作用）
    window.addEventListener('blur', onMouseUp);
    window.addEventListener('pointercancel', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('blur', onMouseUp);
      window.removeEventListener('pointercancel', onMouseUp);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isMini, isMax]);

  // 主窗：监听主进程推送的最大化/还原状态，同步图标与窗口圆角
  useEffect(() => {
    if (isMini) return;
    const cb = (m: boolean) => {
      setIsMax(m);
      document.documentElement.setAttribute('data-maximized', m ? 'true' : 'false');
    };
    api.onWindowStateChange(cb);
    return () => api.offWindowStateChange(cb);
  }, [isMini]);

  const toggleMax = () => {
    if (!isMini) api.windowControl(isMax ? 'unmaximize' : 'maximize');
  };
  // 双击标题栏空白区 → 最大化/还原（与原生行为一致）
  const onDoubleClick = () => {
    // 拖动还原后 300ms 内的 dblclick 视为同一次手势，避免还原与双击最大化/还原叠加。
    if (isDblClickSuppressed(Date.now(), suppressDblClickUntilRef.current)) return;
    if (!isMini) toggleMax();
  };

  return (
    <div className={`custom-titlebar ${isMini ? 'mini' : ''}`} ref={titleRef} onMouseDown={handleMouseDown}>
      <div className="ctb-left" onDoubleClick={onDoubleClick}>
        {isMini ? (
          avatar ? (
            <span className="ctb-avatar">
              <AvatarImg path={avatar} />
            </span>
          ) : (
            <span className="ctb-avatar ctb-avatar-fallback">🤖</span>
          )
        ) : (
          <span className="ctb-logo">
            <Logo />
          </span>
        )}
        <span className="ctb-title">{title}</span>
      </div>

      <div className="ctb-mid" onDoubleClick={onDoubleClick} />

      <div className="ctb-right">
        {isMini ? (
          <>
            {onTogglePin && (
              <button
                className="ctb-btn"
                title={pinned ? t('mini.unpin') : t('mini.pin')}
                style={pinned ? { color: 'var(--color-primary-ink)' } : undefined}
                onClick={onTogglePin}
              >
                📌
              </button>
            )}
            {onOpenMain && (
              <button className="ctb-btn" title={t('mini.openMain')} onClick={onOpenMain}>
                🗖
              </button>
            )}
            <button
              className="ctb-btn ctb-close"
              title={t('mini.hide')}
              onClick={() => api.miniHide()}
            >
              <IconClose />
            </button>
          </>
        ) : (
          <>
            <button
              className="ctb-btn"
              title={t('titlebar.minimize')}
              onClick={() => api.windowControl('minimize')}
            >
              <IconMin />
            </button>
            <button className="ctb-btn" title={t('titlebar.maximize')} onClick={toggleMax}>
              {isMax ? <IconRestore /> : <IconMax />}
            </button>
            <button
              className="ctb-btn ctb-close"
              title={t('titlebar.close')}
              onClick={handleMainClose}
            >
              <IconClose />
            </button>
          </>
        )}
      </div>
      {(showClosePrompt && !isMini) &&
        createPortal(
        <div className="modal-mask" onClick={() => setShowClosePrompt(false)} style={{ zIndex: 10000 }}>
          <div
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: 440,
              width: '92%',
              maxHeight: '85vh',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div className="modal-head">
              <span>{t('titlebar.closeConfirmTitle')}</span>
            </div>
            <div className="modal-body" style={{ flex: 1 }}>
              {/* 行为选择：托盘 vs 退出 */}
              <div style={{ marginBottom: 12 }}>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 8,
                    cursor: 'pointer',
                    border: promptCloseToTray ? '2px solid var(--color-primary)' : '2px solid transparent',
                    background: promptCloseToTray ? 'var(--color-hover)' : 'transparent',
                    transition: animOn ? `all calc(0.15s * var(--anim-speed, 1))` : 'none',
                  }}
                  onClick={() => setPromptCloseToTray(true)}
                >
                  <input
                    type="radio"
                    name="closeBehavior"
                    checked={promptCloseToTray}
                    onChange={() => setPromptCloseToTray(true)}
                    style={{ marginTop: 2 }}
                  />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 4 }}>{t('settings.closeToTray')}</div>
                    <div style={{ fontSize: 12.5, lineHeight: 1.6, color: 'var(--color-text-secondary)' }}>{t('titlebar.closeConfirmTray')}</div>
                  </div>
                </label>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 8,
                    cursor: 'pointer',
                    border: !promptCloseToTray ? '2px solid var(--color-primary)' : '2px solid transparent',
                    background: !promptCloseToTray ? 'var(--color-hover)' : 'transparent',
                    transition: animOn ? `all calc(0.15s * var(--anim-speed, 1))` : 'none',
                  }}
                  onClick={() => setPromptCloseToTray(false)}
                >
                  <input
                    type="radio"
                    name="closeBehavior"
                    checked={!promptCloseToTray}
                    onChange={() => setPromptCloseToTray(false)}
                    style={{ marginTop: 2 }}
                  />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 4 }}>{t('settings.closeExit')}</div>
                    <div style={{ fontSize: 12.5, lineHeight: 1.6, color: 'var(--color-text-secondary)' }}>{t('titlebar.closeConfirmExit')}</div>
                  </div>
                </label>
              </div>

              {/* 提示说明 */}
              <div style={{
                fontSize: 12,
                lineHeight: 1.6,
                marginBottom: 12,
                padding: '8px 10px',
                borderRadius: 6,
                background: 'var(--color-hover)',
                color: 'var(--color-text-secondary)',
              }}>
                {t('titlebar.closeConfirmHint')}
              </div>

              {/* 不再提示 */}
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13 }}>
                <input type="checkbox" checked={dontShowAgain} onChange={(e) => setDontShowAgain(e.target.checked)} />
                {t('titlebar.closeConfirmNoMore')}
              </label>
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', padding: '12px 16px', borderTop: '1px solid var(--color-border)', flexShrink: 0 }}>
              <button className="btn-ghost" onClick={() => setShowClosePrompt(false)}>{t('common.cancel')}</button>
              <button className="btn-primary" onClick={confirmClose}>{t('common.confirm')}</button>
            </div>
          </div>
        </div>,
          document.body
        )}
    </div>
  );
};
