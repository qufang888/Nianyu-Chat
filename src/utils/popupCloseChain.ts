/**
 * popupCloseChain.ts — v3.0.54 二级面板「子先父后」串行收回协调器。
 *
 * 背景：聊天界面的「其他操作」(.more-dropdown) 内嵌「世界书」(SelectMenu 的
 * .select-menu-panel，portal 到 body) 与「聊天模型切换」(ChatModelPicker 的
 * .chat-model-picker，同样 portal 到 body)。点击外部空白处时，两者过去各自
 * 调用 useRetract 并行播放 0.15s 线性缩入：父面板先卸载会把子面板 portal 一起
 * 摘掉，表现为「父面板先收、子面板瞬间消失」，违反子先父后的视觉顺序。
 *
 * 机制：
 * 1. 关闭父面板前，先找出 body 中仍处于活动态（非 .leaving）的二级弹层；
 * 2. 派发 {@link NESTED_POPUP_CLOSE_EVENT}，由各下拉组件监听并调用自身 close()
 *    （进入 useRetract 的线性缩入，并保留 DOM 至 scaledRetractMs 后卸载）；
 * 3. 等待 scaledRetractMs(RETRACT_MS)（按 --anim-speed 同步缩放，与 CSS
 *    calc(0.15s * var(--anim-speed, 1)) 对齐）后再调用 afterClose() 关闭父面板；
 * 4. 无活动子面板 / 三档总控抑制缩入时同步立即关闭，零延迟，不影响一级面板手感；
 * 5. 串行链进行中重复触发不会叠加多个定时器。
 */
import { RETRACT_MS, isRetractSuppressed, scaledRetractMs } from '../hooks/useRetract';

/** 通知所有内嵌二级下拉面板进入自身线性缩入的自定义事件名 */
export const NESTED_POPUP_CLOSE_EVENT = 'nianyu:close-nested-popup';

/**
 * 活动二级面板选择器：仅列出由 useRetract 提供线性缩入（或 miniDrawerOut）的弹层，
 * `:not(.leaving)` 排除已进入缩入阶段的面板，避免重复计时。
 * 与 index.css 中 `.xxx.leaving` 的缩入动画选择器一一对应。
 */
const NESTED_POPUP_SELECTOR = [
  '.select-menu-panel:not(.leaving)',
  '.chat-model-picker:not(.leaving)',
  '.ctx-menu:not(.leaving)',
  '.obs-menu:not(.leaving)',
  '.list-menu:not(.leaving)',
  '.more-dropdown:not(.leaving)',
  '.mini-drawer:not(.leaving)',
].join(', ');

/** 串行链进行中标志（防重入：不叠加多个定时器） */
let chainActive = false;

/**
 * 关闭当前父面板前，先让活动二级面板串行收回。
 *
 * @param afterClose 子面板缩入完成（并卸载）后执行的父面板关闭回调
 * @param parentEl 父面板根元素；其自身及其后代会从二级面板候选中排除，
 *                 避免把父面板误判为子面板而多等一轮。
 */
export function closeNestedPopupsSequentially(afterClose: () => void, parentEl?: Element | null): void {
  if (chainActive) return;
  if (typeof document === 'undefined') {
    afterClose();
    return;
  }
  // 三档总控关闭缩入（all-off 或自定义档关闭 ctxmenu 组）时 useRetract 已同步卸载，
  // 无需任何无谓等待。
  if (isRetractSuppressed('ctxmenu')) {
    afterClose();
    return;
  }
  const children = Array.from(document.body.querySelectorAll<HTMLElement>(NESTED_POPUP_SELECTOR))
    .filter((el) => !parentEl || (el !== parentEl && !parentEl.contains(el)));
  if (children.length === 0) {
    afterClose();
    return;
  }
  chainActive = true;
  document.dispatchEvent(new CustomEvent(NESTED_POPUP_CLOSE_EVENT));
  window.setTimeout(() => {
    chainActive = false;
    afterClose();
  }, scaledRetractMs(RETRACT_MS));
}

/**
 * 订阅二级面板串行收回事件：下拉组件收到后应调用自身 close()（setOpen(false)），
 * 由各自 useRetract 播放线性缩入并在 scaledRetractMs 后卸载 DOM。
 *
 * @param close 组件自身的关闭回调
 * @returns 取消订阅函数，可直接作为 useEffect 的 cleanup
 */
export function onNestedPopupClose(close: () => void): () => void {
  if (typeof document === 'undefined') return () => {};
  const handler = () => close();
  document.addEventListener(NESTED_POPUP_CLOSE_EVENT, handler);
  return () => document.removeEventListener(NESTED_POPUP_CLOSE_EVENT, handler);
}
