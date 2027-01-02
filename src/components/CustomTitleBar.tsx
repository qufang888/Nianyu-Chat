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

// v3.0.71：渲染层拖动消息间隔超过该值（ms）时，恢复后的首个 mousemove 会重发
// window-drag-start 重建主进程轮询会话（心跳自愈）。须小于主进程心跳护栏
// DRAG_HEARTBEAT_TIMEOUT_MS = 300（electron/main.ts v3.0.71 段），留 50ms 余量。
export const DRAG_SESSION_RESTART_MS = 250;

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
  // v3.0.70：pointerdown 时捕获的 pointerId（null = 未捕获），mouseup/pointercancel/blur 时释放
  const capturedPointerIdRef = useRef<number | null>(null);
  // v3.0.71：渲染层最近一次拖动消息时刻（毫秒时钟）。与主进程心跳护栏（300ms）配合：
  // 渲染层自身长时间卡顿（> DRAG_SESSION_RESTART_MS 没发出任何 mousemove）可能已触发
  // 主进程自动结束轮询会话；恢复后据此重发 window-drag-start 重建会话（自愈），避免
  // 退回「冻结 → 瞬移」的纯渲染层路径。
  const lastDragMsgAtRef = useRef(0);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    // 点到了按钮上 → 不拖动
    const t = e.target as HTMLElement;
    if (t.closest('.ctb-btn, .ctb-right, .mini-title-btns')) return;
    if (!api.windowDragTo) return;
    // v3.0.70：指针捕获。快速拖动时 OS 窗口位置滞后于光标，光标移出窗口边界后
    // window 收不到 mousemove → 拖动冻结，光标回来后窗口瞬移。Pointer Capture 让
    // 兼容 mouse 事件 retarget 到捕获元素并继续冒泡到 window，事件流不断。
    // 不改变 mousemove → api.windowDragTo 1:1 直发链路（铁律，见下方 useEffect 注释）。
    // 必须绑 onPointerDown：React 对 SyntheticMouseEvent（onMouseDown）只拷贝
    // MouseEventInterface 白名单属性、不含 pointerId（合成对象上恒为 undefined，
    // 读它等于捕获从不发生）；onPointerDown 的合成 PointerEvent 才带 pointerId。
    try {
      const pid = e.pointerId;
      const el = e.currentTarget as HTMLElement;
      if (typeof pid === 'number' && typeof el.setPointerCapture === 'function') {
        el.setPointerCapture(pid);
        capturedPointerIdRef.current = pid;
      }
    } catch {
      // 不支持 Pointer Capture 的环境直接忽略，退回原有无捕获行为
    }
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
    // v3.0.71：主进程轮询拖动会话开始。窗口移动从此由主进程 8ms 轮询
    // screen.getCursorScreenPoint() 驱动（复用既有 latest-wins 单槽 + 稳态节流），
    // 渲染层繁忙时窗口不再冻结/瞬移；下方 mousemove → api.windowDragTo 1:1 直发
    // 链路（铁律）原样保留，继续作为兜底与心跳。
    lastDragMsgAtRef.current = Date.now();
    if (api.windowDragStart) {
      api.windowDragStart(dragOffRef.current.x, dragOffRef.current.y);
    }
  };

  useEffect(() => {
    const title = titleRef.current;
    if (!title) return;
    // 【拖拽链路铁律 · v3.0.55 永久固化，禁止回退】
    // 渲染层必须保持 mousemove → api.windowDragTo 1:1 直发，**严禁重新引入 rAF 合帧**：
    // v3.0.51 的 rAF 合帧引入了 ~1 帧（16.67ms@60Hz）确定性输入延迟（「鼠标已移到右边，
    // 窗口还在跟」）；v3.0.52 移除后正常。队列积压由主进程 electron/main.ts 的
    // window-drag-to latest-wins 合帧（setImmediate）负责，两端分工不可互换。
    // 防回归闸门：scripts/verify-drag-latest-wins.mjs。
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
          // v3.0.71：还原完成拿到 firstFrame 后才启动轮询会话（offset 由返回的首帧
          // 定位换算），确保还原期间主进程不写窗口位置（无双写窗口）。
          // QA P2-A：IPC 往返期间若用户已松手（onMouseUp 把 dragRef 置 false），
          // 绝不起无心跳空会话。
          if (!dragRef.current) return;
          if (api.windowDragStart) {
            api.windowDragStart(dragOffRef.current.x, dragOffRef.current.y);
          }
          lastDragMsgAtRef.current = Date.now();
        } finally {
          restoringRef.current = false;
        }
      }
      if (!dragRef.current) return;
      // v3.0.71：心跳自愈 + 心跳刷新。渲染层卡顿恢复后的首个 mousemove 若距上次
      // 拖动消息超过 DRAG_SESSION_RESTART_MS，说明主进程心跳护栏很可能已结束轮询
      // 会话 → 重发 window-drag-start 重建（幂等）；正常帧仅推进心跳时刻。
      const nowMs = Date.now();
      if (nowMs - lastDragMsgAtRef.current > DRAG_SESSION_RESTART_MS && api.windowDragStart) {
        api.windowDragStart(dragOffRef.current.x, dragOffRef.current.y);
      }
      lastDragMsgAtRef.current = nowMs;
      // 直接发送，1:1 跟手，零合帧延迟。
      api.windowDragTo!(e.screenX - dragOffRef.current.x, e.screenY - dragOffRef.current.y);
    };
    const onMouseUp = () => {
      dragRef.current = false;
      maxDragRef.current = null;
      // v3.0.71：结束主进程轮询拖动会话（幂等：无活动会话时主进程无副作用）
      if (api.windowDragEnd) api.windowDragEnd();
      // v3.0.70：拖动结束后释放指针捕获（幂等：未捕获/已释放时 releasePointerCapture
      // 会抛 NotFoundError，try/catch 兜底，无副作用）。
      releasePointerCapture();
    };
    // v3.0.70：按 mousedown 时记录的 pointerId 精确释放捕获
    const releasePointerCapture = () => {
      const pid = capturedPointerIdRef.current;
      if (pid === null) return;
      capturedPointerIdRef.current = null;
      const el = titleRef.current;
      if (!el || typeof el.releasePointerCapture !== 'function') return;
      try {
        el.releasePointerCapture(pid);
      } catch {
        // 未捕获 / 已被 pointercancel 自动释放 → 忽略
      }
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
    <div className={`custom-titlebar ${isMini ? 'mini' : ''}`} ref={titleRef} onPointerDown={handlePointerDown}>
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

      {/* v3.0.62 BUG-2：标题栏按钮区域标注 TOP_TOOLBAR，ThemeTooltip 用 closest('[data-zone]')
          读取区域并优先向下/向上就近弹出，避免障碍避让把气泡挤到窗口中间 */}
      <div className="ctb-right" data-zone="TOP_TOOLBAR">
        {isMini ? (
          <>
            {onTogglePin && (
              <button
                className="ctb-btn"
                data-custom-title={pinned ? t('mini.unpin') : t('mini.pin')}
                style={pinned ? { color: 'var(--color-primary-ink)' } : undefined}
                onClick={onTogglePin}
              >
                📌
              </button>
            )}
            {onOpenMain && (
              <button className="ctb-btn" data-custom-title={t('mini.openMain')} onClick={onOpenMain}>
                🗖
              </button>
            )}
            <button
              className="ctb-btn ctb-close"
              data-custom-title={t('mini.hide')}
              onClick={() => api.miniHide()}
            >
              <IconClose />
            </button>
          </>
        ) : (
          <>
            <button
              className="ctb-btn"
              data-custom-title={t('titlebar.minimize')}
              onClick={() => api.windowControl('minimize')}
            >
              <IconMin />
            </button>
            <button className="ctb-btn" data-custom-title={t('titlebar.maximize')} onClick={toggleMax}>
              {isMax ? <IconRestore /> : <IconMax />}
            </button>
            <button
              className="ctb-btn ctb-close"
              data-custom-title={t('titlebar.close')}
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
