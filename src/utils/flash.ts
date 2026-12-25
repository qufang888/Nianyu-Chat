/**
 * v2.3.102 需求 4：统一的「跳转高亮闪动」工具。
 *
 * 背景：项目里此前有 6 处各自为政的闪动实现 —— Settings（5000ms）/ GuideView（5000ms）/
 * ChatList（内联 FLASH_MS=5000）/ ChatModelPicker（3200ms）/ MemoryPanel（只加不移，缺清理定时器）/
 * 以及 index.css 里两套不一致的 keyframe。本模块把「时长」与「播放」收敛到唯一入口：
 *   - 动画时长由 CSS 侧的 `flashPulse 1s linear 5`（= 5 秒）决定；
 *   - 类名移除时机由本模块的 `FLASH_MS` 决定，两者数值必须保持一致（均为 5000ms）。
 *
 * v3.0.26 修复（Bug 2a）：此前用 `WeakMap<Element, number>` 按元素管理定时器，只能保证
 * 同一个元素去抖；从 A 跳到 B 时 A 的类与动画仍会跑到 5000ms，形成「两处一起闪」。
 * 现在全应用**只允许一个活动闪动目标**：每次调用先清掉上一个目标（定时器 + 全部闪动类名 +
 * 元素脱离 DOM 时的残留），再给新目标播放。8 个既有调用点无需改动即自动受益。
 *
 * 受控性：本模块只增删类名，不直接触碰动画样式；因此 `.setting-flash` / `.model-flash` /
 * `.bubble-flash` 仍受 animControl 的三档动画开关与分组开关控制，不会被绕过。
 */

/** 闪动总时长（毫秒）。与 index.css 的 `flashPulse 1s linear 5`（= 5000ms）严格对齐。 */
export const FLASH_MS = 5000;

/** 所有由本工具管理的闪动类名 —— 切换目标时必须全部清理，杜绝旧类残留。 */
export const FLASH_CLASSES = ['setting-flash', 'model-flash', 'bubble-flash'] as const;

interface ActiveFlash {
  els: HTMLElement[];
  timer: number;
}

/** 当前全应用唯一的活动闪动目标。null 表示此刻无闪动。 */
let active: ActiveFlash | null = null;

/** 监听组件卸载 / 元素脱离 DOM，及时清理活动目标（避免残留动画与悬挂 timer）。 */
let detachObserver: MutationObserver | null = null;

function stopDetachObserver(): void {
  if (!detachObserver) return;
  detachObserver.disconnect();
  detachObserver = null;
}

function startDetachObserver(): void {
  if (detachObserver || typeof MutationObserver === 'undefined') return;
  detachObserver = new MutationObserver(() => {
    if (active && active.els.some((e) => !document.contains(e))) clearFlash();
  });
  detachObserver.observe(document.documentElement, { childList: true, subtree: true });
}

function stripClasses(el: HTMLElement): void {
  for (const cls of FLASH_CLASSES) {
    if (el.classList.contains(cls)) el.classList.remove(cls);
  }
  // 闪动样式只用 box-shadow / background，不生成伪元素；这里显式清掉历史
  // data 标记，确保旧实现（或未来扩展）附带的状态不会跟随元素继续生效。
  el.removeAttribute('data-flash-active');
}

/**
 * 清除当前活动闪动（定时器、类名、观察者状态）。幂等：无活动目标时是空操作。
 */
export function clearFlash(): void {
  if (!active) return;
  const { els, timer } = active;
  active = null;
  window.clearTimeout(timer);
  for (const el of els) stripClasses(el);
  stopDetachObserver();
}

/**
 * 在给定元素上播放一次闪动高亮，并保证**同一时刻全应用只有这一个目标在闪**。
 *
 * 幂等 / 去抖：若同一元素上已有未到期的闪动，同样先清掉再重播 —— 否则连续触发时
 * 旧定时器会提前移除新加的类，导致第二次闪动「闪一下就没」。
 *
 * 重排（reflow）技巧：先 remove 再读一次 `offsetWidth`，强制浏览器提交一次样式重排，
 * 这样紧接着 add 同一个类时动画会被重新触发（否则 CSS 认为「类没变」，动画不会重播）。
 *
 * v3.0.57：支持传入同属一个功能块的多个元素（如 `.section-title` 标题 + 紧随的整块控件容器），
 * 同步加闪动类，使「窗口整体缩放」等分区跳转时标题与全部相关控件一起闪，且不改变 DOM 布局。
 *
 * @param el  目标元素或同一功能块的元素数组（必须已挂载到 DOM；分离节点无法播放动画）
 * @param cls 闪动类名，默认 `setting-flash`；模型卡用 `model-flash`，聊天气泡用 `bubble-flash`
 */
export function flashElement(el: HTMLElement | HTMLElement[], cls: string = 'setting-flash'): void {
  const els = (Array.isArray(el) ? el : [el]).filter(Boolean);
  if (els.length === 0) return;
  // ① 先把上一个目标（即使已经脱离 DOM）彻底清干净
  clearFlash();
  // ② 新目标自身也做一次完整清理，防止调用方复用元素时残留别的闪动类
  for (const item of els) {
    stripClasses(item);
    void item.offsetWidth;
    item.classList.add(cls);
    item.setAttribute('data-flash-active', '');
  }

  const timer = window.setTimeout(() => {
    if (active && active.els[0] === els[0]) clearFlash();
  }, FLASH_MS);
  active = { els, timer };
  startDetachObserver();
}
