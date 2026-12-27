import { BrowserWindow, screen, ipcMain, app } from 'electron';
import path from 'node:path';
import { getDataManager } from './db';
// v3.0.1-beta.9：置顶层级统一由 windowLevels 定义（悬浮球 > 桌宠 > 小窗）。
import { applyAlwaysOnTop, FLOATING_BALL_LEVEL } from './windowLevels';
// v3.0.15+：拖动坐标进入原生 setPosition 前的有限数护栏（纯几何，不触碰光标仲裁逻辑）。
import { isFiniteCoord, safeSetPosition } from './safeWindowGeometry';
// v2.3.126（QA P1/P2-A）：覆盖关系（covered）与面板可交互态的**单一真源**纯函数模块。
// 谓词同源 + 只在变化沿推送 = 根治「hover 推 true / 轮询推 false」5Hz 永久振荡（光标闪烁）。
import {
  computeCoveredState,
  computePanelInteractive,
  diffCoverState,
  insetRect,
  BALL_PAD,
  PANEL_PAD,
  type CoverRect,
  type CursorOwner,
} from './cursorCoverState';

// ===================== 桌面悬浮球（三窗口架构）=====================
// 球窗 + 面板窗 + 菜单窗三个独立 BrowserWindow：
// - 球窗 68x68 恒定：创建后除拖拽外永不改变 bounds —— 球在屏幕上绝对静止，
//   根治单窗方案（v2.3.52/53）中「窗口随面板方向移动 + switching 瞬隐」造成的可见闪烁。
// - 面板窗 320x460 独立定位、独立动画：展开 = 按方向公式 setBounds + showInactive；
//   收起 = 渲染端播 linear 收回动画（160ms）后窗口 hide。隐藏窗口完全不参与鼠标
//   命中（无 hit-test），收起后面板区域零干扰，比单窗收缩方案更彻底。
// - 菜单窗 180x140 独立渲染球右键应用菜单：与面板异侧（calcMenuRect 保证不重叠）、
//   弹出/缩入 linear 0.16s 动画，光标轮询超时/点击/全屏隐藏多来源关闭。
// 交互区域：两窗均 setIgnoreMouseEvents(true,{forward:true})，透明像素穿透到下层窗口，
// 仅球体/面板/菜单（不透明）由各自渲染端动态切回可交互，无死区、无遮挡。
// hover 协调：主进程权威状态机（hoverBall/hoverPanel + 160ms 防抖收起），渲染端
// mouseenter/mouseleave 上报 + 主进程 200ms 光标轮询双路径融合，展开/收起全部经
// 同一入口（setHoverBall/setHoverPanel）防重复触发。

const dm = getDataManager();

// ===== 几何常量（渲染端 src/floating-ball.ts 同步维护）=====
const BALL_WIN = 68; // 球窗边长：球 DOM 60x60 内边距 4，未读角标溢出 4px 恰好仍在窗内
// v2.3.126：球 DOM 相对球窗左上角的偏移 —— 改从共享模块 cursorCoverState 导入（BALL_PAD=4），
// 与渲染端 src/floating-ball.ts 的 BALL_L / BALL_T 保持同一真源，避免三处数值漂移。
const BALL_SIZE = 60; // 球径
const PANEL_W = 320; // 面板窗宽
const PANEL_H = 460; // 面板窗高
const MENU_W = 180; // 菜单窗宽（球右键应用菜单，独立窗口渲染）
const MENU_H = 140; // 菜单窗高
const MENU_GAP = 8; // 菜单窗与球窗/面板窗之间的间距
// 面板 DOM 相对面板窗内边距 14（down/right: left/top；left: right；up: bottom），见渲染端 PANEL_PAD。
// 面板窗相对球窗的偏移（方向不变期间恒定）：
//   right/down → (+62, +62)：面板 DOM 左/顶缘 = 球缘(BALL_PAD+BALL_SIZE=64) + 12 = 76，窗原点 = 76 - 14 = 62
//   left       → (-304, *)：窗右缘 = 球左缘(4) + 12 = 16，窗原点 = 16 - 320 = -304
//   up         → (*, -454)：面板 DOM 底缘 = 窗底缘 - 14 = 球顶缘(4) - 12，窗原点 = -8 + 14 - 460 = -454
function panelOffsetX(h: 'right' | 'left'): number {
  return h === 'right' ? 62 : -304;
}
function panelOffsetY(v: 'down' | 'up'): number {
  return v === 'down' ? 62 : -454;
}

const DRAG_CLAMP = 72; // 球窗拖拽钳制：球缘 = BALL_PAD + BALL_SIZE = 64，钳制以球缘距屏幕边 8px 为准
const COLLAPSE_DEBOUNCE_MS = 160; // hover 全部离开后的收起防抖（覆盖球→面板跨窗 IPC 延迟）
const HIDE_ANIM_MS = 180; // panel:hide 后等渲染端 160ms linear 收回动画播完再 hide 窗口的余量
const REFHIP_PHASE_MS = 200; // 拖动中换向第一阶段（收回动画）与第二阶段（换向重弹）的间隔
const CURSOR_POLL_MS = 200; // 光标轮询间隔（动态光标残留兜底 + hover 电平兜底）
/**
 * Windows Z 序兜底的重申间隔（毫秒）：复用上面 200ms 光标轮询，约每 1s 执行一次。
 * 取 1s 是「用户点击桌宠→焦点/Z 序抬升」的可接受修正延迟与调用成本折中；
 * moveTop() 不抢焦点、不改变位置/尺寸、不触发内容重绘，1s 三次调用成本可忽略。
 */
const Z_ORDER_REASSERT_MS = 1000;
const MENU_OFF_TICKS = 2; // 菜单自动关闭：光标连续在菜单/球/面板窗外的采样次数（200ms × 2 = 400ms）
// 拖拽 mouseup 丢失自愈阈值：球被钳制贴屏边而光标继续移出球窗时，窗外 mouseup 穿透丢失，
// 渲染端 onUp 永不触发，球将持续吸附光标。正常拖拽中窗口每 16ms 贴合光标（光标恒在球窗内），
// 贴边钳制时光标出窗深度仅 ≤8px 且沿边滑动仍在窗内垂直范围，故「连续 30 tick（≈480ms）
// 光标都在球窗矩形外」只可能是 mouseup 已丢失，据此强制收尾。
const DRAG_LOST_TICKS = 30;

// 拖拽状态：主进程轮询系统光标直接定位窗口，窗口始终贴合光标，杜绝滞后与粘滞
let dragTimer: ReturnType<typeof setInterval> | null = null;
let dragOffsetX = 0;
let dragOffsetY = 0;
let dragStartX = 0;
let dragStartY = 0;
let dragMaxDisp = 0;
let dragLostTicks = 0; // 光标连续在球窗矩形外的 tick 数（mouseup 丢失自愈计数）
// v2.3.110 需求 3：拖拽开始时菜单窗的位置基线（menuVisible 时记录）。拖动球的过程中，
// 菜单窗按「球窗相对拖拽起点的位移」同步平移（同一 16ms tick、同一位移，与球窗贴合无跳动），
// 拖拽结束后菜单保持在新位置。纯 setPosition 位移、无 CSS 动画/过渡，无需登记 animControl。
let menuDragBase: { x: number; y: number } | null = null;

let ballWindow: BrowserWindow | null = null;
let panelWindow: BrowserWindow | null = null;
let menuWindow: BrowserWindow | null = null; // 球右键应用菜单窗（180x140，独立于面板窗）
let sessionClosed = false; // 本次运行用户手动关闭悬浮球（不持久化，重启恢复）
let mainShowFn: (() => void) | null = null; // 由 main.ts 注入：唤出主窗口
let mainWinRef: BrowserWindow | null = null; // 由 main.ts 注入：主窗口引用（用于跳转会话）
let miniWinRef: BrowserWindow | null = null; // 由 main.ts 注入：快捷小窗引用（v2.3.83：判断小窗是否真的可见）
let activeChatKey = ''; // 由渲染端回传：用户当前正在查看的聊天 `${type}:${id}`（主窗）
let activeChatKeyMini = ''; // 同上，但来自迷你窗；主窗/迷你窗各自独立记录，互不覆盖

// 悬浮球（球窗）当前屏幕逻辑坐标 = 球窗左上角（68x68 恒定，球屏幕位置 = ballX+4, ballY+4）。
// 由本模块权威维护，拖拽增量累加，避免渲染端反查坐标。
let ballX = 0;
let ballY = 0;

// ===== 面板窗可见性与方向 =====
let panelVisible = false; // 面板窗当前是否可见（展开态）
let panelDir: 'right' | 'left' = 'right'; // 当前水平弹出方向
let panelVDir: 'down' | 'up' = 'down'; // 当前垂直弹出方向
let flipping = false; // 拖动中换向进行中（收回 → 换向重弹两阶段），期间禁止重复触发
let reflipTimer: ReturnType<typeof setTimeout> | null = null; // 换向第二阶段（重弹）定时器
// v3.0.62：联合布局矩形覆盖（角落/菜单打开场景由 calcBallPopupsLayout 一次性求出）
let panelRectOverride: Electron.Rectangle | null = null;
let menuRectOverride: Electron.Rectangle | null = null;
function isBallCorner(bx: number, by: number, wa: Electron.Rectangle): boolean {
  return (bx + BALL_WIN / 2 - wa.x <= 160 || wa.x + wa.width - (bx + BALL_WIN / 2) <= 160) &&
    (by + BALL_WIN / 2 - wa.y <= 160 || wa.y + wa.height - (by + BALL_WIN / 2) <= 160);
}
function currentPanelBounds(): Electron.Rectangle {
  return panelRectOverride || {
    x: Math.round(ballX + panelOffsetX(panelDir)),
    y: Math.round(ballY + panelOffsetY(panelVDir)),
    width: PANEL_W,
    height: PANEL_H,
  };
}

// ===== 菜单窗可见性状态 =====
let menuVisible = false; // 菜单窗当前是否可见
let menuHidePending = false; // menu:hide 已推送、等渲染端播完 160ms 缩入动画（防重入）
let menuReflowing = false; // 拖拽中「顶边/遮球」两阶段换向进行中（收回 → calcMenuRect 重弹），期间禁止重复触发
let menuReflowTimer: ReturnType<typeof setTimeout> | null = null; // 换向第二阶段（重弹）定时器
let menuOffTicks = 0; // 光标连续在菜单/球/面板窗外的采样计数（菜单自动关闭判定）
let cursorInMenu = false; // 光标此刻是否悬停在菜单窗上（cursorPoll 每轮更新 + menu:ignore 即时维护）——面板/菜单互斥判定用

// ===== hover 协调状态机（主进程权威）=====
let hoverBall = false; // 光标悬停球窗（DOM mouseenter/leave 上报 + 轮询融合）
// v3.0.62 R1：DOM 真实 hover 态与 200ms 光标轮询电平解耦。轮询可能在 DOM mouseenter
// 之前静默把 hoverBall 置 true，若展开/气泡仍以 !hoverBall 作上升沿就会丢事件。
let ballDomHover = false;
let hoverPanel = false; // 光标悬停面板窗
let collapseTimer: ReturnType<typeof setTimeout> | null = null; // 收起防抖定时器
let collapseTimer2: ReturnType<typeof setTimeout> | null = null; // panel:hide 后等动画播完再 hide 窗口

function cancelCollapseTimer(): void {
  if (collapseTimer) {
    clearTimeout(collapseTimer);
    collapseTimer = null;
  }
}

// 撤销进行中的收起（P1-B）：清两级收起定时器；若收回动画已在播（collapseTimer2 未触发、
// panel:hide 已推送且窗口仍可见）则重发 panel:show 重播弹出动画，避免面板在光标下消失。
function undoCollapse(): void {
  cancelCollapseTimer();
  if (collapseTimer2) {
    clearTimeout(collapseTimer2);
    collapseTimer2 = null;
    if (panelVisible && panelWindow && !panelWindow.isDestroyed()) {
      panelWindow.webContents.send('panel:show', { h: panelDir, v: panelVDir });
      // v3.0.1-beta.13：重播弹出动画路径同样立即重申 Z 序。此时面板仍可见（isVisible=true，
      // collapseTimer2 未触发才进本分支），N1 守卫放行；否则动画期间会被桌宠盖住直到 poll 兜底。
      reassertFloatingBallOnTop('panel-expand');
    }
  }
}

// 展开/重弹面板的唯一入口（panelVisible 守卫防重复触发）。
// 已可见时：若收回动画进行中（collapseTimer2 未触发，panel:hide 已推送）则撤销隐藏
// 并重播弹出动画；否则零动作。
function expandPanel(): void {
  if (!panelWindow || panelWindow.isDestroyed()) return;
  if (!ballWindow || ballWindow.isDestroyed()) return;
  // v3.0.62 BUG-D：菜单打开时面板展开不再收起菜单，改为在 panelVisible=true 后
  // 按新 panelRect 走 menu:reflow → calcMenuRect() → menu:layout 两阶段重定位，
  // 保证菜单与面板分处不同侧、零重叠（见下方 startMenuReflow 调用）。
  if (panelVisible) {
    undoCollapse(); // 收回动画进行中：撤销隐藏并重播弹出动画
    return;
  }
  // v3.0.62：角落或菜单已打开时走面板+菜单联合布局，保证两者围绕球互斥定位
  const wa = screen.getPrimaryDisplay().workArea;
  if (menuVisible || isBallCorner(ballX, ballY, wa)) {
    const joint = calcBallPopupsLayout(ballX, ballY, wa, { menuVisible });
    panelDir = joint.panelH;
    panelVDir = joint.panelV;
    panelRectOverride = joint.panelRect;
    menuRectOverride = menuVisible ? joint.menuRect : null;
  } else {
    panelRectOverride = null;
    menuRectOverride = null;
    const d = calcPanelDir();
    panelDir = d.h;
    panelVDir = d.v;
  }
  panelWindow.setBounds(currentPanelBounds());
  // v2.3.x：面板窗重新显示前先复位为「整体穿透」初始态，避免上一轮展开期间因光标进入面板
  // 而被渲染端切到可交互（setIgnoreMouseEvents(false)）后、收起时未复位、再展开时残留可交互态——
  // 那样面板整窗（含透明区）会吃掉落在它上面的点击（光标能动但点不动）。复位后由渲染端
  // mouseenter/mouseleave 在光标真正进入/离开面板时再切回可交互，行为正确。
  panelWindow.setIgnoreMouseEvents(true, { forward: true });
  // v3.0.60：面板弹出前同步确认独立文档 data-theme 已是当前主题（瞬时收敛，无首帧旧主题闪变）
  panelWindow.webContents.send('theme:apply', { theme: dm.getSettings().theme || 'galaxy', immediate: true });
  panelWindow.showInactive(); // 不抢焦点（focusable:false 双保险）
  // v3.0.1-beta.13（Bug 4）：立即重申 Z 序，别等 200ms 轮询里 1s 节流的 poll 兜底——
  // 否则面板 160ms 弹出动画期间被置顶桌宠盖住，动画完才突然跳上来。此时面板已 showInactive，
  // isVisible()===true，N1 守卫放行（仅对可见窗口 moveTop）。
  reassertFloatingBallOnTop('panel-expand');
  panelVisible = true;
  panelWindow.webContents.send('panel:show', { h: panelDir, v: panelVDir });
  // v3.0.62 BUG-D：菜单已打开时面板展开会改变 panelRect，强制菜单走
  // menu:reflow（linear 缩回）→ calcMenuRect() → menu:layout 重弹，绝不与面板同侧重叠
  if (menuVisible) startMenuReflow();
}

// 收起执行：推送 panel:hide（渲染端播 160ms linear 收回动画），HIDE_ANIM_MS 后隐藏窗口。
// 拖拽期间禁止收起决策（P0-1）：拖拽中面板必须跟随球窗，collapse 被误触发会让面板塌缩。
function doCollapse(): void {
  if (dragTimer) return;
  // 面板收起时菜单不应残留：连带走缩入动画关闭。但光标此刻悬停在菜单窗上（面板/菜单
  // 互斥——光标从面板移入菜单触发本次收起）时菜单保持：用户交互目标正是菜单。
  // 光标不在菜单上（离开全部悬停区/主动收面板）时连带收菜单（原语义保留）。
  if (menuVisible && !cursorInMenu) requestMenuHide();
  if (!panelVisible) return;
  if (!panelWindow || panelWindow.isDestroyed()) {
    panelVisible = false;
    return;
  }
  panelWindow.webContents.send('panel:hide');
  if (collapseTimer2) clearTimeout(collapseTimer2);
  collapseTimer2 = setTimeout(() => {
    collapseTimer2 = null;
    if (panelWindow && !panelWindow.isDestroyed()) panelWindow.hide();
    panelVisible = false;
    hoverPanel = false;
  }, HIDE_ANIM_MS);
}

// ===== 菜单窗（球右键应用菜单）=====
// 标准矩形相交测试：A/B 在 x 轴或 y 轴任一维投影分离即不相交
function rectsOverlap(a: Electron.Rectangle, b: Electron.Rectangle): boolean {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  );
}

// 计算菜单窗放置位置：每个候选的 x/y 先 clamp 进工作区（反侧出界时拉回屏幕内边缘 = 球旁边，
// 永不出屏、永不跑远），「同时不与球窗 + 面板窗矩形重叠」为优先项而非硬条件——存在不重叠
// 候选则用之；全部候选都重叠时取与球窗重叠面积最小者（贴边 clamp 后候选会压回球窗，必须避让
// 球本体），接受与面板短暂共存（菜单窗创建序最后、由 reassertFloatingBallOnTop() 按球→面板→
// 菜单依次 moveTop()；此时三窗均可见，N1 的 isVisible() 守卫不会跳过，菜单 Z 序恒在面板之上，
// 可见性有保障）——「菜单跑到很远」远比「与面板短暂共存」糟糕。
// 候选序列：
//   面板可见：水平反侧（面板右弹→菜单在球左 / 左弹→球右）→ 垂直反侧（面板下弹→球上 / 上弹→球下）→ 兜底
//   面板不可见：按球心相对工作区中心选球的对侧（球偏右/下→左/上优先，反之右/下优先）→ 兜底
//   兜底：球正下方（clamp 后取球下方最近可行位置，不再贴屏幕底缘——旧贴底兜底是
//   「球在上部时菜单跑到屏幕最底缘」的根因）；全重叠时取与球窗重叠面积最小的候选
/** v3.0.62 BUG-D：纯几何菜单定位（供 4×7×7×4 全量模糊测试直接调用） */
export function calcMenuRectFor(
  ballX: number,
  ballY: number,
  panelRect: Electron.Rectangle | null,
  wa: Electron.Rectangle,
): Electron.Rectangle {
  const clampX = (x: number) => Math.max(wa.x + 4, Math.min(x, wa.x + wa.width - MENU_W - 4));
  const clampY = (y: number) => Math.max(wa.y + 4, Math.min(y, wa.y + wa.height - MENU_H - 4));
  const ballCx = ballX + BALL_WIN / 2;
  const ballCy = ballY + BALL_WIN / 2;
  const overlapArea = (a: Electron.Rectangle, b: Electron.Rectangle): number => {
    const ox = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
    const oy = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
    return ox * oy;
  };
  const ballRect: Electron.Rectangle = { x: ballX, y: ballY, width: BALL_WIN, height: BALL_WIN };

  // 四侧候选全枚举 + 视口/面板边缘滑动档，杜绝「菜单与面板同侧重叠」。
  // 右下角等极端场景由面板外缘滑动档给出「菜单在面板上方 / 面板左侧」的互斥组合。
  const baseX = [
    ballX + BALL_PAD - MENU_GAP - MENU_W, // 球左
    ballX + BALL_WIN + MENU_GAP,          // 球右
    ballX - 4,                            // 与球窗同 X（用于上/下）
    clampX(ballX - 4),
  ];
  const baseY = [
    ballY - MENU_GAP - MENU_H,            // 球上
    ballY + BALL_WIN + MENU_GAP,          // 球下
    ballY,                                // 与球窗同 Y（用于左/右）
    clampY(ballY),
  ];
  if (panelRect) {
    baseX.push(
      panelRect.x - MENU_GAP - MENU_W,
      panelRect.x + panelRect.width + MENU_GAP,
      clampX(panelRect.x - MENU_GAP - MENU_W),
      clampX(panelRect.x + panelRect.width + MENU_GAP),
    );
    baseY.push(
      panelRect.y - MENU_GAP - MENU_H,
      panelRect.y + panelRect.height + MENU_GAP,
      clampY(panelRect.y - MENU_GAP - MENU_H),
      clampY(panelRect.y + panelRect.height + MENU_GAP),
    );
  }
  baseX.push(wa.x + 4, wa.x + wa.width - MENU_W - 4);
  baseY.push(wa.y + 4, wa.y + wa.height - MENU_H - 4);

  const xs = [...new Set(baseX.map((x) => Math.round(clampX(x))))];
  const ys = [...new Set(baseY.map((y) => Math.round(clampY(y))))];
  let best: Electron.Rectangle | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const x of xs) {
    for (const y of ys) {
      const rect: Electron.Rectangle = { x, y, width: MENU_W, height: MENU_H };
      const po = panelRect ? overlapArea(rect, panelRect) : 0;
      const bo = overlapArea(rect, ballRect);
      const dist = Math.hypot(x + MENU_W / 2 - ballCx, y + MENU_H / 2 - ballCy);
      // 面板重叠权重最高（绝不同侧重叠），其次球窗重叠，最后就近
      const sc = po * 1e6 + bo * 1e4 + dist;
      if (sc < bestScore) { bestScore = sc; best = rect; }
    }
  }
  return best as Electron.Rectangle;
}

/**
 * v3.0.62：面板 + 菜单联合布局纯函数（角落/菜单打开场景的单一真源）。
 *
 * 独立于各自选址：一次性枚举面板候选与菜单候选，硬约束为
 *  ① 两者完整落在 workArea 内；② 两者与球真实域（BALL_PAD 内缩 60x60）零重叠；
 *  ③ 两者相互零重叠；并在可行时满足「菜单中心距球心 ≤220 或菜单边与球边间距 ≤48」、
 *     「面板中心距球心 ≤400」，以及四角方位（右下：面板上 + 菜单左，等）。
 *
 * 评分 = 总距离 + 角落方位惩罚 + 远离球惩罚，使角落两者都围绕球而不把对方挤到远处。
 */
export function calcBallPopupsLayout(
  ballX: number,
  ballY: number,
  wa: Electron.Rectangle,
  opts: { menuVisible?: boolean; panelVisible?: boolean } = {},
): {
  panelRect: Electron.Rectangle;
  menuRect: Electron.Rectangle;
  panelH: 'right' | 'left';
  panelV: 'down' | 'up';
} {
  const clampX = (x: number, w: number) => Math.max(wa.x + 4, Math.min(x, wa.x + wa.width - w - 4));
  const clampY = (y: number, h: number) => Math.max(wa.y + 4, Math.min(y, wa.y + wa.height - h - 4));
  const inWa = (r: Electron.Rectangle) =>
    r.x >= wa.x && r.y >= wa.y && r.x + r.width <= wa.x + wa.width && r.y + r.height <= wa.y + wa.height;
  const overlap = (a: Electron.Rectangle, b: Electron.Rectangle) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  const ballReal: Electron.Rectangle = {
    x: ballX + BALL_PAD, y: ballY + BALL_PAD, width: BALL_SIZE, height: BALL_SIZE,
  };
  const ballCx = ballX + BALL_WIN / 2;
  const ballCy = ballY + BALL_WIN / 2;
  const centerDist = (r: Electron.Rectangle) =>
    Math.hypot(r.x + r.width / 2 - ballCx, r.y + r.height / 2 - ballCy);
  /** 菜单边到球真实域的最小间距（0 = 紧贴） */
  const edgeGap = (r: Electron.Rectangle): number => {
    const dx = Math.max(0, Math.max(ballReal.x - (r.x + r.width), r.x - (ballReal.x + ballReal.width)));
    const dy = Math.max(0, Math.max(ballReal.y - (r.y + r.height), r.y - (ballReal.y + ballReal.height)));
    return Math.hypot(dx, dy);
  };

  // 角落判定：球心距工作区任一组相邻边 ≤160px
  const nearLeft = ballCx - wa.x <= 160;
  const nearRight = wa.x + wa.width - ballCx <= 160;
  const nearTop = ballCy - wa.y <= 160;
  const nearBottom = wa.y + wa.height - ballCy <= 160;
  const corner = (nearLeft || nearRight) && (nearTop || nearBottom) ?
    (nearBottom ? 'bottom' : 'top') + (nearRight ? 'right' : 'left') : null;
  const orientationOk = (p: Electron.Rectangle, m: Electron.Rectangle): boolean => {
    const panelAbove = p.y + p.height <= ballReal.y + 12 && p.y + p.height / 2 < ballCy;
    const panelBelow = p.y >= ballReal.y + ballReal.height - 12 && p.y + p.height / 2 > ballCy;
    const menuLeft = m.x + m.width <= ballReal.x + 12 && m.x + m.width / 2 < ballCx;
    const menuRight = m.x >= ballReal.x + ballReal.width - 12 && m.x + m.width / 2 > ballCx;
    if (corner === 'bottomright') return panelAbove && menuLeft;
    if (corner === 'bottomleft') return panelAbove && menuRight;
    if (corner === 'topright') return panelBelow && menuLeft;
    if (corner === 'topleft') return panelBelow && menuRight;
    return true;
  };

  // 面板候选：四侧常规位 + 贴边对齐 + 绕开菜单高度/宽度的纵向滑档
  const pXs = [
    ballX + panelOffsetX('right'), ballX + panelOffsetX('left'),
    ballReal.x - PANEL_W - MENU_GAP, ballReal.x + BALL_SIZE + MENU_GAP,
    ballX - 4, wa.x + 4, wa.x + wa.width - PANEL_W - 4,
    ballReal.x - PANEL_W - MENU_GAP - MENU_W,
    ballReal.x + BALL_SIZE + MENU_GAP + MENU_W,
  ].map((x) => Math.round(clampX(x, PANEL_W)));
  const pYs = [
    ballY + panelOffsetY('down'), ballY + panelOffsetY('up'),
    ballReal.y - PANEL_H - MENU_GAP, ballReal.y + BALL_SIZE + MENU_GAP,
    ballY - 4, wa.y + 4, wa.y + wa.height - PANEL_H - 4,
    // 关键滑档：面板上/下缘让出 MENU_H+GAP 给贴球的侧向菜单
    ballReal.y - PANEL_H - MENU_GAP - MENU_H,
    ballReal.y + BALL_SIZE + MENU_GAP + MENU_H - PANEL_H,
    wa.y + wa.height - MENU_H - MENU_GAP - PANEL_H,
    wa.y + 4 + MENU_H + MENU_GAP,
    wa.y + 4 + MENU_H + MENU_GAP + MENU_H - PANEL_H,
  ].map((y) => Math.round(clampY(y, PANEL_H)));
  const panelCands: Electron.Rectangle[] = [];
  for (const x of [...new Set(pXs)]) for (const y of [...new Set(pYs)]) {
    const r: Electron.Rectangle = { x, y, width: PANEL_W, height: PANEL_H };
    if (inWa(r) && !overlap(r, ballReal)) panelCands.push(r);
  }

  // 菜单候选：球四侧 + 面板外缘滑档 + 视口边缘
  const mXs = [
    ballReal.x - MENU_GAP - MENU_W, ballReal.x + BALL_SIZE + MENU_GAP,
    ballX - 4, ballX + BALL_WIN + MENU_GAP,
    wa.x + 4, wa.x + wa.width - MENU_W - 4,
  ];
  const mYs = [
    ballY - MENU_GAP - MENU_H, ballY + BALL_WIN + MENU_GAP,
    ballY - 4, ballY + Math.round((BALL_WIN - MENU_H) / 2),
    wa.y + 4, wa.y + wa.height - MENU_H - 4,
  ];

  let best: { panelRect: Electron.Rectangle; menuRect: Electron.Rectangle; score: number } | null = null;
  for (const p of panelCands) {
    const xs = [...new Set([
      ...mXs,
      p.x - MENU_GAP - MENU_W, p.x + p.width + MENU_GAP,
      p.x + p.width / 2 - MENU_W / 2,
    ].map((x) => Math.round(clampX(x, MENU_W))))];
    const ys = [...new Set([
      ...mYs,
      p.y - MENU_GAP - MENU_H, p.y + p.height + MENU_GAP,
      clampY(p.y + p.height / 2 - MENU_H / 2, MENU_H),
    ].map((y) => Math.round(clampY(y, MENU_H))))];
    for (const x of xs) for (const y of ys) {
      const m: Electron.Rectangle = { x, y, width: MENU_W, height: MENU_H };
      if (!inWa(m) || overlap(m, ballReal) || overlap(m, p)) continue;
      const dp = centerDist(p), dm = centerDist(m);
      const menuNear = dm <= 220 || edgeGap(m) <= MENU_GAP + 40;
      // 硬约束优先；距离阈值与四角方位作为大权重软约束（几何不可行时优雅降级）
      const score =
        dp + dm +
        (menuNear ? 0 : 600 + (dm - 220)) +
        (dp <= 400 ? 0 : (dp - 400) * 2) +
        (corner && opts.menuVisible !== false && !orientationOk(p, m) ? 900 : 0);
      if (!best || score < best.score) best = { panelRect: p, menuRect: m, score };
    }
  }
  // 兜底：若面板候选与菜单候选无可行组合（极小工作区），退回 calcMenuRectFor
  const panelRect = best ? best.panelRect : panelCands[0] || {
    x: clampX(ballX + panelOffsetX('right'), PANEL_W),
    y: clampY(ballY + panelOffsetY('down'), PANEL_H),
    width: PANEL_W, height: PANEL_H,
  };
  const menuRect = best ? best.menuRect : calcMenuRectFor(ballX, ballY, panelRect, wa);
  const panelH: 'right' | 'left' = panelRect.x + PANEL_W / 2 >= ballCx ? 'right' : 'left';
  const panelV: 'down' | 'up' = panelRect.y + PANEL_H / 2 >= ballCy ? 'down' : 'up';
  return { panelRect, menuRect, panelH, panelV };
}

export function calcMenuRect(): Electron.Rectangle {
  if (menuRectOverride) return menuRectOverride;
  const wa = screen.getPrimaryDisplay().workArea;
  const panelRect =
    panelVisible && panelWindow && !panelWindow.isDestroyed() ? panelWindow.getBounds() : null;
  return calcMenuRectFor(ballX, ballY, panelRect, wa);
}

// 关闭菜单（带动画链路入口）：推送 menu:hide，渲染端播 160ms linear 缩入后回发
// menu:hide-done，主进程再 hide 窗口。menuHidePending 防重入：动画期间重复推送只会播一次。
function requestMenuHide(): void {
  if (!menuVisible || menuHidePending) return;
  if (!menuWindow || menuWindow.isDestroyed()) {
    menuVisible = false;
    return;
  }
  menuHidePending = true;
  menuWindow.webContents.send('menu:hide');
}

/**
 * v3.0.62：拖球时菜单顶到 workArea 边缘 / 被球或面板覆盖的两阶段换向。
 * 与面板的 panel:hide → REFHIP_PHASE_MS → calcPanelDir() → setBounds + panel:layout 同构：
 * ① 推送 menu:reflow 让渲染端播 linear 缩回；② REFHIP_PHASE_MS 后按 calcMenuRect()
 *    重设 bounds 并推送 menu:layout 重弹到不顶边、不遮球、不与面板重叠的位置。
 * 期间 menuReflowing 防重入，menuVisible 恒保持 true； retranslated 基线同步更新，
 * 避免下一 tick 平移又把菜单拖回碰撞位。
 */
function startMenuReflow(): void {
  if (!menuVisible || menuReflowing || !menuWindow || menuWindow.isDestroyed()) return;
  menuReflowing = true;
  menuOffTicks = 0; // 换向期间取消光标轮询的自动关门计数（用户正与球/面板交互）
  menuWindow.webContents.send('menu:reflow'); // 第一阶段：linear 缩回（不隐藏窗口）
  if (menuReflowTimer) clearTimeout(menuReflowTimer);
  menuReflowTimer = setTimeout(() => {
    menuReflowTimer = null;
    if (menuWindow && !menuWindow.isDestroyed() && menuVisible) {
      const target = calcMenuRect();
      menuWindow.setBounds(target);
      // 重设拖拽平移基线（仅拖拽中）：保持菜单相对球的新偏移，下一 tick 不会立刻平移回顶边/遮球位
      if (menuDragBase) {
        menuDragBase = {
          x: target.x - (ballX - dragStartX),
          y: target.y - (ballY - dragStartY),
        };
      }
      menuWindow.webContents.send('menu:layout'); // 第二阶段：重弹（linear 弹出）
    }
    menuReflowing = false;
  }, REFHIP_PHASE_MS);
}

function cancelMenuReflow(finalize: boolean): void {
  if (menuReflowTimer) {
    clearTimeout(menuReflowTimer);
    menuReflowTimer = null;
  }
  if (finalize && menuReflowing && menuVisible && menuWindow && !menuWindow.isDestroyed()) {
    const target = calcMenuRect();
    menuWindow.setBounds(target);
    if (menuDragBase) {
      menuDragBase = {
        x: target.x - (ballX - dragStartX),
        y: target.y - (ballY - dragStartY),
      };
    }
    menuWindow.webContents.send('menu:layout');
  }
  menuReflowing = false;
}

// hover 全部离开后的收起防抖；期间任一 hover 回归（undoCollapse）即取消。
// 拖拽期间禁止收起决策（P0-1）：拖拽中光标可能贴边越出球窗被误判 hover 离开。
function scheduleCollapse(): void {
  if (dragTimer) return;
  if (hoverBall || hoverPanel) return;
  if (collapseTimer) return;
  collapseTimer = setTimeout(() => {
    collapseTimer = null;
    // menuVisible 双保险：菜单显示中光标可能既不在球窗也不在面板窗（悬停菜单上），
    // 收起防抖到期时不得触发 doCollapse（否则连带缩回菜单）
    if (hoverBall || hoverPanel || menuVisible) return;
    doCollapse();
  }, COLLAPSE_DEBOUNCE_MS);
}

// hover 状态统一入口（球窗）。
// expandOnly=true（渲染端 .fb-ball DOM mouseenter，真实「进入球体」事件）才允许触发展开；
// 主进程轮询 / blur 等电平维护路径（expandOnly=false）不触发展开——否则「点击球唤出主窗
// 后光标仍停留在球窗内」会被轮询误判为新的展开边沿，面板在主窗上方回弹。
function setHoverBall(v: boolean, expandOnly: boolean): void {
  if (v) {
    hoverBall = true; // 轮询维护的电平，用于收起防抖与穿透门控
    cancelCollapseTimer();
    if (expandOnly) {
      // 仅 DOM 真实 mouseenter 以 ballDomHover 作上升沿；轮询抢先将 hoverBall 置 true
      // 不影响本上升沿判定，确保面板展开与气泡弹出不丢失（v3.0.62 R1）
      const domEdge = !ballDomHover;
      ballDomHover = true;
      if (domEdge) {
        expandPanel();
        // v2.3.126：hover 启动沿即时门控下层主窗/小窗动态光标（修复 Bug D 轮询滞后窗内错误光标）
        pushCoveredNow();
      }
    }
  } else {
    hoverBall = false;
    ballDomHover = false; // DOM mouseleave / 轮询离开 / blur / 隐藏 均复位 DOM 上升沿
    scheduleCollapse();
  }
}

// hover 状态统一入口（面板窗）。hoverPanel 只参与收起判定（取消防抖/阻止收起），永不触发展开。
// 回归面板时撤销进行中的收起（P1-B）：collapseTimer2 存续期（收回动画播放中）移入面板，
// 若只清 collapseTimer 不撤 collapseTimer2，面板会在光标下消失。
function setHoverPanel(v: boolean): void {
  if (v) {
    // v2.3.126（QA P1）：**上升沿守卫**——panel:hover-panel 在光标停在面板内时每 100ms 上报一次，
    // 若每次都 pushCoveredNow()，而它推的值与 200ms 轮询算出的值不一致 → 两者互相覆盖 → 5Hz 振荡。
    // 上升沿（用旧值判断）才即时门控下层主窗/小窗动态光标（修复 Bug D 轮询滞后窗内错误光标）。
    const rising = !hoverPanel;
    hoverPanel = true;
    undoCollapse();
    if (rising) pushCoveredNow();
    // 面板/菜单互斥（对称侧）：光标回到面板窗 → 菜单立即缩回。菜单窗 Z 序在面板之上，
    // 不收会挡住面板内容；光标已进入面板（离开菜单），无「用户正在交互菜单」的保留理由。
    // requestMenuHide 自带 menuHidePending 防重入，轮询每轮重复调用安全。
    if (menuVisible) requestMenuHide();
  } else {
    hoverPanel = false;
    scheduleCollapse();
  }
}

// ===== 面板弹出方向（四向边界检测）=====
// 按球心在屏幕的左右/上下半区取默认方向；默认方向展开会超出工作区且对侧可行时翻转到
// 对侧；双侧均不可行（屏幕极小）保持默认方向兜底（球本体始终可见）。
function calcPanelDir(): { h: 'right' | 'left'; v: 'down' | 'up' } {
  const wa = screen.getPrimaryDisplay().workArea;
  // 球中心 = (ballX + BALL_PAD + 30, ballY + BALL_PAD + 30) = (ballX+34, ballY+34)
  let h: 'right' | 'left' = ballX + BALL_PAD + BALL_SIZE / 2 <= wa.x + wa.width / 2 ? 'right' : 'left';
  let v: 'down' | 'up' = ballY + BALL_PAD + BALL_SIZE / 2 <= wa.y + wa.height / 2 ? 'down' : 'up';
  const rightOk = ballX + panelOffsetX('right') + PANEL_W <= wa.x + wa.width; // 右弹：面板窗右缘不越出工作区
  const leftOk = ballX + panelOffsetX('left') >= wa.x; // 左弹：面板窗左缘不越出工作区
  const downOk = ballY + panelOffsetY('down') + PANEL_H <= wa.y + wa.height; // 下弹：面板窗下缘不越出工作区
  const upOk = ballY + panelOffsetY('up') >= wa.y; // 上弹：面板窗上缘不越出工作区
  if (h === 'right' && !rightOk && leftOk) h = 'left';
  else if (h === 'left' && !leftOk && rightOk) h = 'right';
  if (v === 'down' && !downOk && upOk) v = 'up';
  else if (v === 'up' && !upOk && downOk) v = 'down';
  return { h, v };
}

// ===== 光标轮询（双重职责）=====
// 1) 动态光标残留兜底（v2.3.36 起）：穿透窗 forward 模式下鼠标直接移出窗口边界时渲染端
//    收不到任何 mouseleave，主进程轮询检测离开瞬间推送 ball:cursor-window=false。
// 2) hover 电平兜底：轮询结果与渲染端 mouseenter/leave 上报融合（同一入口 setHoverBall/
//    setHoverPanel），覆盖「跨窗间隙内 DOM 事件时序抖动」导致的漏报。
let cursorPollTimer: ReturnType<typeof setInterval> | null = null;
/** Windows Z 序兜底上次重申时间戳（毫秒），按 Z_ORDER_REASSERT_MS 节流。 */
let lastZOrderReassertAt = 0;
/**
 * 「桌宠窗存在且置顶」探测器，由 main.ts 注入。
 * 选注入而非 import desktopCharacter：后者已 import 本模块的 getBallWindowBounds，
 * 若本模块反向 import 会形成循环依赖；main.ts 同时持有两侧引用，作为协调层最稳。
 */
let ballPeerOnTopProbe: (() => boolean) | null = null;
// v2.3.117：单光标所有权（'ball' | 'panel' | 'menu' | null）。取代旧的 lastCursorInside，
// 只有 owner 窗显示动态光标，其余窗隐藏——保证整机只有一个光标。
let lastCursorOwner: 'ball' | 'panel' | 'menu' | 'mini' | 'main' | null = null;
// v2.3.x：主窗/小窗动态光标 covered 状态（用于「变化沿」推送，避免每轮轮询重发抖动）
let lastMainCovered: boolean | null = null;
// v2.3.x：小窗专用 covered 变化沿（小窗不再订阅 main:cursor-window，改订阅独立的 mini:cursor-window）
let lastMiniWindowCovered: boolean | null = null;
// v2.3.126：hover 启动沿即时推送 covered=true（不等 200ms 轮询）——修复 Bug D 残留：
// 光标从外部快速滑入被悬浮球压住的主窗/小窗时，main:cursor-window / mini:cursor-window 的
// covered=true 依赖 200ms 轮询变化沿，滞后窗内主窗/小窗会短暂画出不该有的动态光标。
// 悬浮球某窗获得光标（hover 进入沿 / 菜单弹出）时，其下方的主窗/小窗必须立刻门控自身动态光标。
// 球悬停在桌面上时主窗/小窗本就不在指针下，误门控无害——下一轮轮询按真实覆盖关系沿推 false 纠正。
function pushCoveredNow(): void {
  // v2.3.126（QA P1 修复）：**现算**覆盖关系，只在结果与边沿缓存不同才推，且缓存写入**实际推的值**。
  // 旧实现无条件推 true 并把缓存写成 true → 与 200ms 轮询算出的 false 冲突 → 5Hz 永久振荡：
  //   hoverPanel 推 true → 下轮轮询推 false → hover 再推 true → 主窗/小窗动态光标反复被隐藏 → 闪烁。
  // 现在 hover 沿与轮询共用同一谓词（computeCoveredState）+ 同一变化沿缓存 → 序列必然收敛。
  const next = computeCoveredStateNow();
  const diff = diffCoverState(
    { main: lastMainCovered, mini: lastMiniWindowCovered },
    { main: next.main, mini: next.mini }
  );
  if (diff.main !== undefined) lastMainCovered = diff.main;
  if (diff.main !== undefined) {
    const mainWin = mainWinRef;
    if (mainWin && !mainWin.isDestroyed() && mainWin.isVisible()) {
      mainWin.webContents.send('main:cursor-window', diff.main);
    } else {
      lastMainCovered = null; // 未送达 → 缓存作废，窗口再显示时必须重推
    }
  }
  if (diff.mini !== undefined) lastMiniWindowCovered = diff.mini;
  if (diff.mini !== undefined) {
    const miniWin = miniWinRef;
    if (miniWin && !miniWin.isDestroyed() && miniWin.isVisible()) {
      miniWin.webContents.send('mini:cursor-window', diff.mini);
    } else {
      lastMiniWindowCovered = null; // 同上
    }
  }
  // v3.0.23（根因 1）：缓存只能记「已送达」的值。窗口隐藏/重建时不送达就把缓存作废，
  // 否则 covered=true 在隐藏窗口上被记为已同步，重新显示后变化沿消失 → 渲染端
  // 永远收不到 covered=false → gate-off + 原生压制层 + 引擎隐藏三态残留 = 双光标消失。
}

/**
 * v3.0.23：窗口 show/restore/focus 时主动重推当前 covered 电平（不再只推变化沿）。
 * 渲染进程会在窗口隐藏期间清掉陈旧压制；本函数保证权威状态在同一时刻回到渲染端。
 */
export function resyncCoveredOnWindowShow(kind: 'main' | 'mini'): void {
  if (kind === 'main') lastMainCovered = null;
  else lastMiniWindowCovered = null;
  pushCoveredNow();
}

/** 给主窗/小窗引用挂上生命周期监听，确保每次显示都做一次权威重同步 */
function attachCoveredResync(win: BrowserWindow | null, kind: 'main' | 'mini'): void {
  if (!win || win.isDestroyed()) return;
  const tagged = win as BrowserWindow & { __nyCoveredResyncBound?: boolean };
  if (tagged.__nyCoveredResyncBound) return;
  tagged.__nyCoveredResyncBound = true;
  const handler = (): void => resyncCoveredOnWindowShow(kind);
  win.on('show', handler);
  win.on('restore', handler);
  win.on('focus', handler);
}

/** 收集当前几何，交给单一真源算覆盖关系（hover 沿与轮询共用，杜绝谓词漂移） */
function computeCoveredStateNow(): { owner: CursorOwner; main: boolean; mini: boolean } {
  let cursorX = -1;
  let cursorY = -1;
  try {
    const p = screen.getCursorScreenPoint();
    cursorX = p.x;
    cursorY = p.y;
  } catch {
    /* 取不到光标位置时按「无覆盖」处理 */
  }
  const mainWin = mainWinRef;
  const miniWin = miniWinRef;
  const ballWin = ballWindow;
  return computeCoveredState({
    cursorX,
    cursorY,
    dragging: !!dragTimer,
    // v2.3.126（收口）：球窗传**不透明命中区**（内缩 BALL_PAD = 球 DOM 实际范围 60×60），
    // 不再用整窗矩形 —— 整窗矩形会把球窗外圈 4px 穿透区也算成「球的不透明区」，
    // 该窄条 owner 会是 'ball' → 轮询 level 推 true → 无法自愈；一旦渲染端 mouseleave 丢失，
    // 窄条会同时出现下层原生光标 + 球窗动态字形（双光标）。内缩后 owner 归下层窗口，
    // 轮询 level 推 false → 球窗门控打开 → 窄条只剩下层原生光标。
    ballRect:
      ballWin && !ballWin.isDestroyed() && ballWin.isVisible()
        ? insetRect(ballWin.getBounds() as CoverRect, BALL_PAD)
        : null,
    menuRect:
      menuVisible && menuWindow && !menuWindow.isDestroyed() && menuWindow.isVisible()
        ? (menuWindow.getBounds() as CoverRect)
        : null,
    // 面板用**不透明命中区**（inset PANEL_PAD）：owner 与 covered 同源，
    // 透明边距不算「面板区域」→ 该区域光标归下层窗口，不会出现「一个光标都没有」的死区。
    panelRect: panelOpaqueRect(),
    mainRect: mainWin && !mainWin.isDestroyed() && mainWin.isVisible() ? (mainWin.getBounds() as CoverRect) : null,
    miniRect: miniWin && !miniWin.isDestroyed() && miniWin.isVisible() ? (miniWin.getBounds() as CoverRect) : null,
  });
}

/** 面板不透明命中区：面板窗 bounds 四边内缩 PANEL_PAD（面板 DOM 就是 inset 14） */
function panelOpaqueRect(): CoverRect | null {
  if (!panelVisible || !panelWindow || panelWindow.isDestroyed()) return null;
  return insetRect(panelWindow.getBounds() as CoverRect, PANEL_PAD);
}

// v2.3.126（P2-A）：面板「可交互态」由主进程权威下发（level 推，渲染端去重）。
// 判定 = 光标是否落在面板不透明命中区内（进入用 inset 矩形，退出用 inset 再外扩 3px 的迟滞矩形）。
let lastPanelInteractive = false;
/** 现算面板可交互态（带迟滞） */
function panelInteractiveNow(): boolean {
  const rect = panelOpaqueRect();
  if (!rect) return false;
  let cursorX = -1;
  let cursorY = -1;
  try {
    const p = screen.getCursorScreenPoint();
    cursorX = p.x;
    cursorY = p.y;
  } catch {
    return false;
  }
  return computePanelInteractive(cursorX, cursorY, rect, lastPanelInteractive);
}
/** 下发面板可交互态（level：每轮推当前值；渲染端只在值变化时才切可交互态） */
function pushPanelInteractive(): void {
  if (!panelWindow || panelWindow.isDestroyed()) return;
  const v = panelInteractiveNow();
  lastPanelInteractive = v;
  panelWindow.webContents.send('panel:interactive', v);
}
function pointInRect(px: number, py: number, b: Electron.Rectangle): boolean {
  return px >= b.x && px < b.x + b.width && py >= b.y && py < b.y + b.height;
}
/** 注入「桌宠窗存在且置顶」探测器（由 main.ts 启动时调用，避免循环依赖）。 */
export function setBallPeerOnTopProbe(fn: (() => boolean) | null): void {
  ballPeerOnTopProbe = fn;
}

function startCursorPoll(): void {
  if (cursorPollTimer) clearInterval(cursorPollTimer);
  cursorPollTimer = setInterval(() => {
    // v3.0.23（根因 3）：球窗隐藏（用户隐藏悬浮球 / 全屏）时不能再整体早退，否则
    // covered=true 的缓存永远不会被 false 纠正，主窗/小窗gate-off + 两层压制残留 → 双消失。
    // 球窗销毁才是真正的「功能关闭」，此时才整体停摆。
    const ballAlive = !!ballWindow && !ballWindow.isDestroyed();
    if (!ballAlive) return;
    const ballVisible = !!ballWindow && ballWindow.isVisible();
    // v3.0.1-beta.9 P0（Windows）：level 不参与 z_order，点击桌宠会把它的焦点 / Z 序抬上来，
    // 这类动态情形无法枚举 → 在既有 200ms 光标轮询里以 1s 节流低频重申悬浮球三窗 Z 序。
    // 仅在「节流到期 且 桌宠窗存在且置顶」时执行（&& 短路，probe 每 1s 才被调一次）。
    // 本分支完全独立于下方 try 块的单光标仲裁逻辑，不改变 owner / covered / hover 判定。
    const now = Date.now();
    if (ballVisible && now - lastZOrderReassertAt >= Z_ORDER_REASSERT_MS && ballPeerOnTopProbe?.()) {
      lastZOrderReassertAt = now;
      reassertFloatingBallOnTop('poll');
    }
    try {
      const p = screen.getCursorScreenPoint();
      // ⚠️ 仅用于 hover 电平 / 收起防抖；owner 与 covered 一律以 computeCoveredStateNow() 的
      // 不透明命中区为准（球 = 内缩 BALL_PAD 的球 DOM 范围）。此处用整窗矩形是**故意的**：
      // hover 语义要覆盖球的透明边距（防误收起），但**不可**当 owner 谓词用（会与共享模块漂移）。
      const inBall = ballVisible && pointInRect(p.x, p.y, ballWindow!.getBounds());
      // ⚠️ 仅用于 hover 电平 / 收起防抖 + 菜单互斥；owner 与 covered 一律以
      // computeCoveredStateNow() 的不透明命中区为准。菜单按整窗矩形近似（菜单窗不挂 DynamicCursor）。
      // 菜单窗相关判定（menuVisible 时有效）
      const inMenu =
        menuVisible &&
        !!menuWindow &&
        !menuWindow.isDestroyed() &&
        menuWindow.isVisible() &&
        pointInRect(p.x, p.y, menuWindow.getBounds());
      // v2.3.117：单光标所有权——光标所在最上层窗口独占动态光标（整机一个光标）。
      // 拖拽中球窗恒独占（同时保住 P0-1：不因贴边越界给球窗推 false）；否则 菜单 > 球 > 面板
      // （球为锚点，重叠时球优先）。只有 owner 收 cursor-window=true，其余窗收 false 立即隐藏，
      // 杜绝「悬浮球与快捷面板同时各亮一个动态光标」。
      // ⚠️ 仅用于 hover 电平 / 收起防抖（panel:hover-panel 的防误收起需要**整窗**语义：
      // 面板的 14px 透明边距也算「悬停面板」，否则光标在边距上时面板会被收起）；
      // owner 与 covered 一律以 computeCoveredStateNow() 的不透明命中区（inset PANEL_PAD）为准。
      const inPanel =
        panelVisible && !!panelWindow && !panelWindow.isDestroyed() &&
        pointInRect(p.x, p.y, panelWindow.getBounds());
      // v2.3.126（QA P1）：主窗 / 小窗的命中判定已下沉到单一真源 computeCoveredStateNow()，
      // 这里不再重复计算（重复计算 = 两套谓词 = 漂移风险）。此处只保留窗口引用供下发 IPC 用。
      const mainWin = mainWinRef;
      const miniWin = miniWinRef;
      // v2.3.117：单光标所有权——光标所在最上层窗口独占动态光标（整机一个光标）。
      // 拖拽中球窗恒独占（同时保住 P0-1：不因贴边越界给球窗推 false）；否则 菜单 > 球 > 面板
      // （球为锚点，重叠时球优先）；再其次光标在小窗（mini）上则小窗独占；最后光标在主窗（main）
      // 上则主窗独占。只有 owner 收 cursor-window=true，其余窗收 false 立即隐藏，杜绝各类双光标。
      // v2.3.126（QA P1）：owner 与 covered 判定改用**单一真源**（electron/cursorCoverState.ts），
      // 与 hover 启动沿的 pushCoveredNow() 完全同源 → 两者对同一几何必给同一结论 → 不会互相覆盖。
      // 注意面板用的是**不透明命中区**（inset PANEL_PAD）：光标停在面板透明边距时 owner 归下层窗口，
      // 该区域由下层窗口出光标（不会一个光标都没有），且面板该处保持点击穿透。
      const cover = computeCoveredStateNow();
      const owner = cover.owner;
      const prevOwner = lastCursorOwner;
      lastCursorOwner = owner;
      // v2.3.x：主窗/小窗动态光标 covered 同步。当系统光标位于悬浮球某窗（ball/panel/menu）矩形内、
      // 且恰好落在其下窗口（主窗/小窗，悬浮球穿透转发事件给下层）之上时，该下层窗口的 DynamicCursor
      // 必须立即隐藏 —— 否则「整机出现两个动态光标」且光标会被困在小球窗矩形内（只能上下动）。
      // 用「变化沿」推送（covered 状态变化才发），避免每轮 200ms 轮询都重发造成抖动。
      // 关键点：owner 为 'mini'/'main' 时该窗自身即光标 owner，不应被自己网关掉——
      // mainCovered 显式排除 'main'；miniCovered 仅由 ball/panel/menu 压在它上方时触发，二者互不误伤。
      const mainCovered = cover.main;
      const miniCovered = cover.mini;
      // 变化沿推送（与 pushCoveredNow 共用同一 diffCoverState + 同一缓存）→ 序列稳定不振荡
      const coverDiff = diffCoverState(
        { main: lastMainCovered, mini: lastMiniWindowCovered },
        { main: mainCovered, mini: miniCovered }
      );
      if (coverDiff.main !== undefined) {
        lastMainCovered = coverDiff.main;
        if (mainWin && !mainWin.isDestroyed()) {
          mainWin.webContents.send('main:cursor-window', coverDiff.main);
        }
      }
      if (coverDiff.mini !== undefined) {
        lastMiniWindowCovered = coverDiff.mini;
        if (miniWin && !miniWin.isDestroyed()) {
          miniWin.webContents.send('mini:cursor-window', coverDiff.mini);
        }
      }
      // v2.3.126（P2-A）：每轮 level 推面板可交互态（渲染端去重后只切一次）
      pushPanelInteractive();
      // v2.3.118：球窗光标所有权「level」推送（每轮都推当前值）。快速掠过悬浮球时，球窗自身
      // mouseleave 可能因「穿透↔可交互」切换时序而不触发，动态光标会卡成静止残留（鼠标已离开
      // 仍留在球上）。level 推送保证光标一离开球窗（≤一个轮询周期）即被强制隐藏；球窗
      // setInteractive(false) 的 120ms 防抖会被下次 mouseenter 的 setInteractive(true) 清除，
      // 故不会误伤「移入球窗正常显示」。
      if (ballWindow && !ballWindow.isDestroyed() && ballVisible) {
        ballWindow.webContents.send('ball:cursor-window', owner === 'ball');
      }
      // 面板窗保持「edge」推送：面板 suppressPanelCursor 是即时隐藏、无防抖，level 推会在
      // 「移入面板的轮询滞后窗口」误隐藏且 true 是 no-op 无法自恢复，故仅所有权变化时推。
      if (prevOwner !== owner && panelWindow && !panelWindow.isDestroyed()) {
        panelWindow.webContents.send('panel:cursor-window', owner === 'panel');
      }
      // 拖拽活动期间跳过 hover 降级（P0-1）：贴边钳制时光标可能越出球窗矩形，
      // 此刻降级会让窗外 mouseup 穿透丢失；拖拽期间球窗可交互恒由 drag-start 设置，轮询不干预。
      if (!dragTimer) {
        if (inMenu) {
          menuOffTicks = 0;
          // 光标在菜单窗上 = 用户正在与菜单交互：取消排队中的收起防抖。
          // 否则「球窗 mouseleave → scheduleCollapse」排队的 160ms 防抖到期时
          // hoverBall/hoverPanel 均为 false，会误走 doCollapse → 菜单在光标下缩回。
          cancelCollapseTimer();
          // 面板/菜单互斥：光标进入菜单 → 面板立即缩回（doCollapse 的连带收菜单被
          // cursorInMenu 拦截，菜单保持——用户当前交互目标正是菜单）。电平沿触发，
          // 仅 cursorInMenu false→true 的瞬间执行一次。
          if (!cursorInMenu) {
            cursorInMenu = true;
            if (panelVisible) doCollapse();
          }
        } else {
          if (cursorInMenu) cursorInMenu = false; // 光标已离开菜单窗：复位电平
          setHoverBall(inBall, false); // 轮询只维护电平，不触发展开
        }
      }
      if (!inMenu && panelVisible && panelWindow && !panelWindow.isDestroyed()) {
        setHoverPanel(inPanel);
      }
      // 菜单自动关闭：光标不在菜单窗、球窗、面板窗（panelVisible 时）任一矩形内，
      // 连续 MENU_OFF_TICKS 次采样（200ms × 2 = 400ms）→ 推 menu:hide 走缩入动画。
      // 右键瞬间光标在球窗内（菜单在反侧），判定含球窗矩形不会立即误关；光标移向菜单
      // 穿过球窗与菜单窗之间的空隙时，400ms 双采样大概率错过，即使误关重新右键即可（可接受取舍）。
      if (menuVisible && !menuHidePending && !menuReflowing && menuWindow && !menuWindow.isDestroyed()) {
        const inPanel =
          panelVisible &&
          !!panelWindow &&
          !panelWindow.isDestroyed() &&
          pointInRect(p.x, p.y, panelWindow.getBounds());
        if (inMenu || inBall || inPanel) {
          menuOffTicks = 0;
        } else if (++menuOffTicks >= MENU_OFF_TICKS) {
          menuOffTicks = 0;
          requestMenuHide();
        }
      }
    } catch {
      /* 轮询失败静默跳过，下一轮重试 */
    }
  }, CURSOR_POLL_MS);
}

/**
 * V3：对外暴露悬浮球窗矩形，供「桌面角色」做**非重叠**避让。
 * 只读快照；窗口不存在/已销毁返回 null。桌面角色与悬浮球都置顶显示（macOS 按 level 分层，
 * Windows 同属一个 topmost band、靠 moveTop() 显式排序），不避让会互相遮挡，故桌面角色在
 * 初始定位与拖拽落点都调用本函数做位移避让。
 */
export function getBallWindowBounds(): Electron.Rectangle | null {
  if (ballWindow && !ballWindow.isDestroyed()) {
    const b = ballWindow.getBounds();
    return { x: b.x, y: b.y, width: b.width, height: b.height };
  }
  return null;
}

export function setBallMainShow(fn: () => void): void {
  mainShowFn = fn;
}
export function setBallMainWindow(win: BrowserWindow | null): void {
  mainWinRef = win;
  attachCoveredResync(win, 'main');
}

// 注入快捷小窗引用。小窗「关闭」只做 hide()、窗口并不销毁（见 main.ts 的 close 处理），
// 故 activeChatKeyMini 在小窗**收起**后仍会保留 —— 这是刻意保留的：
// v2.3.85 确认真正的修复是 isViewingChat 的可见性守卫（不可见窗口的 key 不代表「正在看着」），
// 无需靠清 key 解决。注入小窗引用正是为了让可见性守卫拿得到「小窗是否真的可见」。
export function setBallMiniWindow(win: BrowserWindow | null): void {
  miniWinRef = win;
  attachCoveredResync(win, 'mini');
}

// 渲染端切换当前聊天时回传，用于判断「主动消息」是否应计入未读。
// fromMini=true 表示来自迷你窗（与主窗分别记录，避免两者互相覆盖导致迷你窗当前聊天丢失已读判定）。
export function setActiveChat(type: string, id: string, fromMini = false): void {
  if (fromMini) activeChatKeyMini = `${type}:${id}`;
  else activeChatKey = `${type}:${id}`;
  // 用户打开某会话即视为已读：清除该会话在悬浮球清单中的未读，避免「已读残留」。
  // 同模块内可直接调用 clearUnreadForChat（仅在该会话确有未读时才会触发广播，无未读则为空操作）。
  clearUnreadForChat(type, id);
}

// 迷你窗**真正关闭（窗口销毁）**时清空其前台聊天标记。
// 注意是「真正关闭」而非「收起」：小窗收起只 hide()、窗口仍在，而「收起 ≠ 关闭」，
// 用户重新打开小窗时本应继续沿用先前的会话。故本函数只由 `closed` 事件调用。
// 「小窗收起后 key 残留导致误判」的问题由 isViewingChat 的可见性守卫解决，不靠清 key。
// ⚠️ 本函数只清 floatingBall 模块的这一份；main.ts 里还有一个**同名但独立**的
// activeChatKeyMini（供已读回执与空闲计时用），需由 main.ts 自行清理，二者互不替代。
export function clearMiniActiveChat(): void {
  activeChatKeyMini = '';
}

// ===== 未读消息存储（主进程权威数据源）=====
export interface UnreadItem {
  key: string; // `${chatType}:${chatId}`
  chatType: string;
  chatId: string;
  roleName: string; // 发送者（数字人）
  content: string; // 最新一条未读内容
  avatar: string; // 头像本地路径（渲染端经 getImage 解析）
  count: number; // 该会话累计未读数
  ts: number;
}

const unreadMap = new Map<string, UnreadItem>();

export function getUnreadList(): UnreadItem[] {
  return [...unreadMap.values()].sort((a, b) => b.ts - a.ts);
}
export function getUnreadCount(): number {
  let n = 0;
  for (const it of unreadMap.values()) n += it.count;
  return n;
}

function sendToBoth(channel: string, payload?: unknown): void {
  if (ballWindow && !ballWindow.isDestroyed()) ballWindow.webContents.send(channel, payload);
  if (panelWindow && !panelWindow.isDestroyed()) panelWindow.webContents.send(channel, payload);
}

function broadcastUnread(): void {
  // 双窗统一推送：球窗渲染角标，面板窗忽略即可
  sendToBoth('ball:unread', { count: getUnreadCount(), items: getUnreadList() });
}

// 新增一条未读。fromProactive=true 表示这是角色「主动消息」回复（用户并未发消息请求）：
// 此类回复只要用户没正盯着该聊天本身，就计入未读（窗口隐藏 / 在看别的聊天都算）；
// 手动回复（fromProactive=false）维持原行为：仅主窗隐藏/最小化时才计未读。
// 生视频轮巡进度：仅用于悬浮球显示，不改变悬浮球任何交互逻辑。
// percent 0~100 表示进度；percent < 0 表示生成结束（完成/失败），球恢复常态图标。
export function sendBallVideoProgress(percent: number, statusText?: string): void {
  // 双窗统一推送：球窗渲染进度环，面板窗忽略即可
  sendToBoth('ball:videoProgress', {
    percent: Math.max(-1, Math.min(100, Math.round(percent))),
    statusText: statusText || '',
  });
}

/**
 * 用户此刻是否正盯着这个会话（主窗可见且为当前会话，或小窗可见且正显示该会话）。
 * 悬浮球未读的「已读判定」与主进程生图失败提醒的「该不该弹卡片」共用此判定，
 * 避免同一语义在两处各写一份、日后改动漂移。
 *
 * v2.3.83 修复：第二支原为 `activeChatKeyMini === key`，**不要求小窗可见**。而小窗「关闭」
 * 只做 `hide()`、窗口并不销毁（`clearMiniActiveChat` 挂在 `closed` 上，正常使用中永不触发），
 * 于是「小窗打开过 A 并收起」后 `activeChatKeyMini` 残留为 A。此时若主窗开着在看 B，
 * 判 A 为「用户正在看」→ 生图失败时 `force=false`（卡片被窗口可见性拦掉）、
 * 渲染端又按 chatId 过滤掉 Toast → **彻底静默**（即 v2.3.82 修掉的那个洞被残留 key 重新打开）。
 * 根因是「不可见窗口的 key 不该代表用户在看着」，故两支统一要求对应窗口真实可见。
 * 另：此处同时修好 `pushUnread` 的已读判定——该残留是更早就存在的问题，
 * 本函数被生图链路复用后把它一并带了进来。
 */
export function isViewingChat(chatType: string, chatId: string): boolean {
  const key = `${chatType}:${chatId}`;
  // 用 !! 显式收敛为 boolean：mainWinRef/miniWinRef 为 null 时 `&&` 会把 null 透出到返回值
  const mainVisible = !!(
    mainWinRef &&
    !mainWinRef.isDestroyed() &&
    mainWinRef.isVisible() &&
    !mainWinRef.isMinimized()
  );
  const miniVisible = !!(
    miniWinRef &&
    !miniWinRef.isDestroyed() &&
    miniWinRef.isVisible() &&
    !miniWinRef.isMinimized()
  );
  return (mainVisible && activeChatKey === key) || (miniVisible && activeChatKeyMini === key);
}

export function pushUnread(
  chatType: string,
  chatId: string,
  roleName: string,
  content: string,
  avatar: string
): void {
  const settings = dm.getSettings();
  if (settings.floatingBall?.enabled === false) return; // 未启用悬浮球则不维护未读
  // 类 IM 未读：仅当用户此刻正盯着该聊天本身时视为已读；
  // 其余情况（主窗隐藏 / 在看别的聊天 / 手动回复 / 主动消息）均计入未读，悬浮球面板即可看到未读消息。
  if (isViewingChat(chatType, chatId)) return;
  const key = `${chatType}:${chatId}`;
  const existing = unreadMap.get(key);
  if (existing) {
    existing.count += 1;
    existing.content = content;
    existing.roleName = roleName;
    existing.avatar = avatar;
    existing.ts = Date.now();
  } else {
    unreadMap.set(key, {
      key,
      chatType,
      chatId,
      roleName,
      content: content || '',
      avatar: avatar || '',
      count: 1,
      ts: Date.now(),
    });
  }
  broadcastUnread();
}

// 打开某会话：清除该会话未读 + 唤出主窗并跳转
export function clearUnreadForChat(chatType: string, chatId: string): void {
  const key = `${chatType}:${chatId}`;
  if (unreadMap.delete(key)) broadcastUnread();
}
export function clearAllUnread(): void {
  if (unreadMap.size === 0) return;
  unreadMap.clear();
  broadcastUnread();
}

// ===== 持久化（位置 + 开关，含坐标语义版本）=====
// coordVer：floatingBall.x/y 的坐标语义版本。
//   1（旧，v2.3.53 及以前）：x/y = 旧单窗左上角 = 球左缘 - 18（旧窗内球偏移 18）
//   2（新，双窗架构）：      x/y = 68x68 球窗左上角 = 球左缘 - 4（新窗内球偏移 4）
// 读取时 coordVer<2 则一次性转换 x+14 / y+14（18 - 4 = 14）并立即回存，此后不再转换。
function persistBallPos(alwaysOnTopOverride?: boolean): void {
  const s = dm.getSettings();
  dm.saveSettings({
    floatingBall: {
      enabled: s.floatingBall?.enabled !== false,
      x: Math.round(ballX),
      y: Math.round(ballY),
      alwaysOnTop: alwaysOnTopOverride ?? s.floatingBall?.alwaysOnTop !== false,
      autoHideInFullscreen: s.floatingBall?.autoHideInFullscreen !== false,
      coordVer: 2,
    },
  });
}

// ===== 悬浮球窗口创建（球窗 + 面板窗）=====
export function createFloatingBall(): void {
  if ((ballWindow && !ballWindow.isDestroyed()) || (panelWindow && !panelWindow.isDestroyed())) return;
  if (sessionClosed) return; // 本次运行已手动关闭，重启前不再创建
  const settings = dm.getSettings();
  if (settings.floatingBall?.enabled === false) return; // 设置中关闭则不创建
  const aot = settings.floatingBall?.alwaysOnTop !== false; // 默认置顶

  const saved = settings.floatingBall || { enabled: true, x: 0, y: 0 };
  // ===== 位置语义迁移（一次性，见 persistBallPos 注释）=====
  let x = saved.x || 0;
  let y = saved.y || 0;
  const needMigrate = (!!x || !!y) && (saved.coordVer || 1) < 2;
  if (needMigrate) {
    x += 14;
    y += 14;
  }
  const primary = screen.getPrimaryDisplay().workArea;
  if (!x && !y) {
    // 默认位置：主屏右下角（留 24px 边距）
    x = primary.x + primary.width - BALL_WIN - 24;
    y = primary.y + primary.height - BALL_WIN - 24;
  }
  // 钳制到可视工作区，避免初始位置跑到屏幕外（与拖拽钳制一致：球缘距边 8px）
  x = Math.max(primary.x + 4, Math.min(x, primary.x + primary.width - DRAG_CLAMP));
  y = Math.max(primary.y + 4, Math.min(y, primary.y + primary.height - DRAG_CLAMP));
  ballX = x;
  ballY = y;
  if (needMigrate) persistBallPos(aot); // 迁移立即回存（coordVer=2），此后不再转换

  const webPrefs = {
    preload: path.join(__dirname, 'preload.js'),
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: false,
    autoplayPolicy: 'no-user-gesture-required' as const,
  };
  const dev = process.env.NIANYU_DEV === '1';

  // ----- 球窗：68x68 恒定，除拖拽外永不改变 bounds -----
  ballWindow = new BrowserWindow({
    width: BALL_WIN,
    height: BALL_WIN,
    x: Math.round(x),
    y: Math.round(y),
    frame: false, // 无边框
    transparent: true, // 透明背景
    backgroundColor: '#00000000',
    alwaysOnTop: aot, // 置顶由设置驱动（默认开）
    skipTaskbar: true, // 跳过任务栏
    resizable: false, // 不可缩放
    movable: false, // 禁用系统默认移动（拖拽完全由 JS 计算）
    hasShadow: false,
    roundedCorners: true,
    focusable: true,
    show: false,
    webPreferences: webPrefs,
  });
  // 透明窗默认整体穿透鼠标，仅不透明区域（球/角标）由渲染端动态切回可交互
  ballWindow.setIgnoreMouseEvents(true, { forward: true });
  // 置顶分层（v3.0.1-beta.9，见 windowLevels.ts）：悬浮球取 'screen-saver'。
  // macOS 按 level 排序；Windows 上 level 不参与 z_order，最终顺序由
  // reassertFloatingBallOnTop() 的 moveTop() 显式兜底（构造参数不支持 level，创建后显式设置）。
  applyAlwaysOnTop(ballWindow, aot, FLOATING_BALL_LEVEL);

  // ----- 面板窗：320x460，独立定位/独立动画，不抢焦点 -----
  panelWindow = new BrowserWindow({
    width: PANEL_W,
    height: PANEL_H,
    x: Math.round(x + panelOffsetX('right')),
    y: Math.round(y + panelOffsetY('down')),
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: aot,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    hasShadow: false,
    focusable: false, // 面板不抢焦点：点击面板不会夺走主窗/小窗焦点
    show: false,
    webPreferences: webPrefs,
  });
  panelWindow.setIgnoreMouseEvents(true, { forward: true });
  applyAlwaysOnTop(panelWindow, aot, FLOATING_BALL_LEVEL);

  // ----- 菜单窗：180x140，球右键应用菜单（退出/本次关闭/置顶），独立于面板窗 -----
  // focusable:false 不抢焦点；创建顺序在球/面板之后，且 reassertFloatingBallOnTop() 按
  // 球→面板→菜单依次 moveTop() → 菜单 Z 序恒在面板之上（Windows 上不依赖 level 排序）。
  // 初始整体穿透，菜单 DOM 悬停由渲染端经 menu:ignore 切回。
  menuWindow = new BrowserWindow({
    width: MENU_W,
    height: MENU_H,
    x: Math.round(x),
    y: Math.round(y),
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: aot,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    hasShadow: false,
    focusable: false, // 不抢焦点（checkbox 鼠标交互不受影响）
    show: false,
    webPreferences: webPrefs,
  });
  menuWindow.setIgnoreMouseEvents(true, { forward: true });
  applyAlwaysOnTop(menuWindow, aot, FLOATING_BALL_LEVEL);

  startCursorPoll(); // 光标轮询（动态光标残留兜底 + hover 电平兜底）
  // v3.0.1-beta.9 QA Round 2 N1：不再在 loadURL 之前对三个 show:false 的隐藏窗做启动期
  // Z 序重申 —— moveTop() 的 SWP_SHOWWINDOW 会把它们显示成空白浮窗。
  // 加 isVisible() 守卫后该次调用对隐藏窗本来就是空操作，故整体延后到球窗 ready-to-show
  // （showInactive 之后）执行，见下方 once 回调；启动竞态由该回调 + 1s poll 覆盖。

  // 三窗加载同一 floating-ball.html，query 区分 role（ball / panel / menu）
  if (dev) {
    ballWindow.loadURL(`${'http://localhost:5173'}/floating-ball.html?role=ball`);
    panelWindow.loadURL(`${'http://localhost:5173'}/floating-ball.html?role=panel`);
    menuWindow.loadURL(`${'http://localhost:5173'}/floating-ball.html?role=menu`);
  } else {
    ballWindow.loadFile(path.join(__dirname, '../../dist/floating-ball.html'), { search: 'role=ball' });
    panelWindow.loadFile(path.join(__dirname, '../../dist/floating-ball.html'), { search: 'role=panel' });
    menuWindow.loadFile(path.join(__dirname, '../../dist/floating-ball.html'), { search: 'role=menu' });
  }

  ballWindow.once('ready-to-show', () => {
    if (ballWindow && !ballWindow.isDestroyed()) ballWindow.showInactive(); // 不抢焦点
    // N1：启动期 Z 序重申延后到此处（球窗 showInactive 后 isVisible()===true 才生效）。
    // 此刻面板 / 菜单仍隐藏 → 守卫跳过，不会被 SWP_SHOWWINDOW 误显示。
    // 覆盖「桌宠后创建压住球」：本回调在球窗首次可见时立即重申一次，随后每 1s 由 poll
    // 持续兜底；桌宠侧 dc-ready / dc-enable / dc-aot-on / dc-show-window 亦会重申。
    reassertFloatingBallOnTop('create');
    broadcastUnread(); // 首屏推送当前未读
  });
  // 面板窗保持隐藏，首次 hover 展开时才 showInactive

  ballWindow.on('closed', () => {
    ballWindow = null;
  });
  panelWindow.on('closed', () => {
    panelWindow = null;
  });
  menuWindow.on('closed', () => {
    menuWindow = null;
  });

  // 失焦：主进程收 hover 并走防抖收起；渲染端各自收起菜单/门控动态光标
  ballWindow.on('blur', () => {
    setHoverBall(false, false);
    if (ballWindow && !ballWindow.isDestroyed()) ballWindow.webContents.send('ball:blur');
  });
  panelWindow.on('blur', () => {
    setHoverPanel(false);
    if (panelWindow && !panelWindow.isDestroyed()) panelWindow.webContents.send('ball:blur');
  });
}

export function destroyFloatingBall(): void {
  if (cursorPollTimer) {
    clearInterval(cursorPollTimer);
    cursorPollTimer = null;
    lastCursorOwner = null; // 重建窗口后重新判定光标所有权
  }
  if (collapseTimer) {
    clearTimeout(collapseTimer);
    collapseTimer = null;
  }
  if (collapseTimer2) {
    clearTimeout(collapseTimer2);
    collapseTimer2 = null;
  }
  if (reflipTimer) {
    clearTimeout(reflipTimer);
    reflipTimer = null;
  }
  if (dragTimer) {
    clearInterval(dragTimer);
    dragTimer = null;
  }
  flipping = false;
  panelRectOverride = null;
  menuRectOverride = null;
  panelVisible = false;
  hoverBall = false;
  ballDomHover = false;
  hoverPanel = false;
  panelDir = 'right'; // 方向状态一并复位，重建窗口后从默认方向起步
  panelVDir = 'down';
  menuVisible = false; // 菜单窗状态复位
  menuHidePending = false;
  cancelMenuReflow(false);
  menuOffTicks = 0;
  cursorInMenu = false; // 互斥电平复位
  if (ballWindow && !ballWindow.isDestroyed()) ballWindow.destroy();
  ballWindow = null;
  if (panelWindow && !panelWindow.isDestroyed()) panelWindow.destroy();
  panelWindow = null;
  if (menuWindow && !menuWindow.isDestroyed()) menuWindow.destroy();
  menuWindow = null;
}

// 会话级关闭标记 setter（P1-C）：设置中显式重新启用悬浮球时清除「本次关闭」标记，
// 使 createFloatingBall 不再被 sessionClosed 守卫拦截（showFloatingBall 的守卫保留不变）。
export function setBallSessionClosed(v: boolean): void {
  sessionClosed = v;
}

// 切换悬浮球置顶并持久化（三窗同步）
// v3.0.1-beta.9：统一走 applyAlwaysOnTop，保证置顶开关开/关后 level 仍是 'screen-saver'。
export function setBallAlwaysOnTop(v: boolean): void {
  if (ballWindow && !ballWindow.isDestroyed()) applyAlwaysOnTop(ballWindow, v, FLOATING_BALL_LEVEL);
  if (panelWindow && !panelWindow.isDestroyed()) applyAlwaysOnTop(panelWindow, v, FLOATING_BALL_LEVEL);
  if (menuWindow && !menuWindow.isDestroyed()) applyAlwaysOnTop(menuWindow, v, FLOATING_BALL_LEVEL);
  persistBallPos(v);
  // 置顶开关「开」后立刻重申 Z 序（Windows 上 level 变化本身不重排同 band 窗口）。
  if (v) reassertFloatingBallOnTop('ball-aot-on');
}

/**
 * 把悬浮球三窗提到「同层 Z 序顶部」—— Windows 上的**构造性兜底**。
 *
 * electron 32.x Windows 实现里 setAlwaysOnTop 的 level 不参与 z_order 计算，
 * 所有 topmost 窗口同属 kFloatingWindow band，Z 序由创建顺序 / 焦点决定；
 * 故光靠 windowLevels.ts 的 level 无法保证「悬浮球压住桌宠」。
 * moveTop() 不激活窗口、不改变位置 / 尺寸，只调整同层 Z 序，不触发内容重绘；
 * 每次仅 3 次轻量调用，配合调用点的低频节流，成本可忽略。
 *
 * ⚠️ v3.0.1-beta.9 QA Round 2 N1：**必须只对可见窗口调用 moveTop()**。
 * electron 32.3.3 Windows 的 BaseWindow::MoveTop() → NativeWindowViews::MoveTop() 走
 *   ::SetWindowPos(hwnd, HWND_TOP, ..., SWP_NOACTIVATE|SWP_NOMOVE|SWP_NOSIZE|SWP_SHOWWINDOW)
 * 其中 SWP_SHOWWINDOW 的语义是 "Displays the window"：会把隐藏窗口 HWND 的 WS_VISIBLE
 * 置位、令窗口变为可见，但 Chromium Widget 内部维护的 visible_ 标志并不同步 →
 * panelVisible / menuVisible 状态机与 HWND 实际可见性失同步：
 *   · 启动时凭空多出空白 / 透明浮窗（面板 320×460、菜单 180×140，二者以 show:false 创建）；
 *   · doCollapse() / menu:hide-done 用 .hide() 收起后，1s 一次的光标轮询会把它们重新显示，收起功能失效；
 *   · showFloatingBall() / doCollapse() 的可见性判断错乱。
 * SWP_SHOWWINDOW 是 Electron MoveTop() 的固有 flags，调用方无法用参数关闭；
 * 因此「跳过隐藏窗口」是唯一正解。展开中的面板 / 菜单 isVisible()===true，照常重申 Z 序，
 * 悬浮球 > 桌宠 的 P0 兜底不受影响（球窗可见时由 poll / ball-show / dc-* 各路径持续重申）。
 * 后续维护者请勿删除下面三个 isVisible() 守卫。
 *
 * @param reason 触发路径标签，仅用于开发者模式下排查；同时作为静态回归闸门
 *               （verify-desktop-character.mjs）核对「所有关键路径都调用了重申」的锚点。
 */
export function reassertFloatingBallOnTop(reason: string): void {
  if (dm.getSettings().floatingBall?.alwaysOnTop === false) return;
  if (process.env.NIANYU_DEV === '1') {
    console.debug('[nianyu] z-order reassert:', reason);
  }
  // N1：moveTop() 带 SWP_SHOWWINDOW，隐藏窗口一律跳过（详见上方注释）。
  if (ballWindow && !ballWindow.isDestroyed() && ballWindow.isVisible()) ballWindow.moveTop();
  if (panelWindow && !panelWindow.isDestroyed() && panelWindow.isVisible()) panelWindow.moveTop();
  if (menuWindow && !menuWindow.isDestroyed() && menuWindow.isVisible()) menuWindow.moveTop();
}

/** 悬浮球被重新显示（全屏退出 / 托盘唤回）时重申层级，避免系统 Z 序重排后掉层。 */
function reassertFloatingBallLevels(): void {
  const s = dm.getSettings();
  const aot = s.floatingBall?.alwaysOnTop !== false;
  if (ballWindow && !ballWindow.isDestroyed()) applyAlwaysOnTop(ballWindow, aot, FLOATING_BALL_LEVEL);
  if (panelWindow && !panelWindow.isDestroyed()) applyAlwaysOnTop(panelWindow, aot, FLOATING_BALL_LEVEL);
  if (menuWindow && !menuWindow.isDestroyed()) applyAlwaysOnTop(menuWindow, aot, FLOATING_BALL_LEVEL);
}

// 主窗口全屏时隐藏、退出全屏时恢复（由 main.ts 监听主窗口 fullscreen 事件调用；三窗联动）
export function hideFloatingBall(): void {
  if (ballWindow && !ballWindow.isDestroyed()) ballWindow.hide();
  if (panelWindow && !panelWindow.isDestroyed()) panelWindow.hide();
  // 菜单若显示中一并隐藏（无动画直接 hide）；恢复时不主动弹菜单
  if (menuWindow && !menuWindow.isDestroyed()) menuWindow.hide();
  menuVisible = false;
  menuHidePending = false;
  cancelMenuReflow(false);
  menuOffTicks = 0;
  // v3.0.23：球窗隐藏 → 覆盖关系必为「无覆盖」，立即重推 false，杜绝陈旧 true 残留。
  lastMainCovered = null;
  lastMiniWindowCovered = null;
  pushCoveredNow();
}
export function showFloatingBall(): void {
  const s = dm.getSettings();
  if (s.floatingBall?.enabled === false) return;
  if (sessionClosed) return;
  // v3.0.1-beta.9：从全屏 / 托盘恢复显示后重申三窗层级 + 显式 moveTop 兜底（Windows）。
  reassertFloatingBallLevels();
  if (ballWindow && !ballWindow.isDestroyed()) ballWindow.showInactive();
  if (panelVisible && panelWindow && !panelWindow.isDestroyed()) {
    // v2.3.x：与主窗全屏退出恢复同理，面板重新显示前先复位为整体穿透（见 expandPanel 注释）
    panelWindow.setIgnoreMouseEvents(true, { forward: true });
    panelWindow.showInactive();
    // v2.3.126：全屏恢复路径此前只 show 窗口、不推 panel:show，渲染端门控同样失同步
    // （面板窗 hide 期间收不到 mouseleave，gate-off 停留在「已摘除」态）。重推 panel:show
    // 幂等——.show 重复添加无副作用，渲染端借此同步门控复位 + 按真实悬停态恢复可交互。
    panelWindow.webContents.send('panel:show', { h: panelDir, v: panelVDir });
  }
  // 菜单不随恢复重新弹出（menuVisible 已在 hideFloatingBall 复位为 false）
  // N1：ball-show 重申必须在 showInactive() 之后 —— 加 isVisible() 守卫后，若放在显示之前，
  // 三窗此时全为隐藏态，该次调用会整体空转（恢复显示后失去显式兜底）。移到此处后，
  // 球窗与展开中的面板 isVisible()===true，moveTop() 生效；菜单仍隐藏 → 守卫跳过，不误显示。
  reassertFloatingBallOnTop('ball-show');
  // v3.0.23：球窗恢复显示 → 重新按现算几何下发权威 covered（show/focus 监听也会再推一次，幂等）
  lastMainCovered = null;
  lastMiniWindowCovered = null;
  pushCoveredNow();
}

// ===== 悬浮球相关 IPC =====
export function registerBallIPC(): void {
  // 拖拽开始：渲染端传入指针在球窗内的抓取偏移（gx,gy），主进程轮询系统光标直接定位窗口。
  // 球窗恒 68x68（球 DOM 在 (4,4)），gx/gy ∈ [4,64] 直接使用，无方向换算。
  ipcMain.on('ball:drag-start', (_e, gx: number, gy: number) => {
    if (!ballWindow || ballWindow.isDestroyed()) return;
    // 拖拽期间整窗可交互，确保持续接收鼠标事件（窗口始终贴合光标，指针不会移出边界）
    ballWindow.setIgnoreMouseEvents(false);
    // v2.3.116：拖球期间球窗独占光标 —— 通知面板窗压制自身动态光标，杜绝「快速往面板
    // 方向拖球时面板多亮一个动态光标 / 整机两个光标」。
    if (panelWindow && !panelWindow.isDestroyed()) panelWindow.webContents.send('ball:dragging', true);
    // v3.0.22：拖球期间主窗/小窗也必须常驻压制原生光标。
    // 旧实现只由 main/mini:cursor-window 的 covered 电平驱动；球窗每 16ms 被 safeSetPosition
    // 移动，200ms 轮询算出的覆盖关系反复跳变 → covered true/false 交替 → 压制层一加一删 →
    // 原生光标与悬浮球动态光标同时出现且一闪一闪。复用既有 ball:dragging 通道，整段拖拽拉高。
    if (mainWinRef && !mainWinRef.isDestroyed()) mainWinRef.webContents.send('ball:dragging', true);
    if (miniWinRef && !miniWinRef.isDestroyed()) miniWinRef.webContents.send('ball:dragging', true);
    // v3.0.15+：非法 gx/gy 回落为球心抓取偏移(0)，**不提前 return** ——
    // 保持上方 setIgnoreMouseEvents(false)、ball:dragging 推送与下方 dragTimer 初始化完整，
    // 避免留下半开的拖拽状态比崩溃更难排查。
    dragOffsetX = isFiniteCoord(gx) ? gx : 0;
    dragOffsetY = isFiniteCoord(gy) ? gy : 0;
    dragStartX = ballX;
    dragStartY = ballY;
    dragMaxDisp = 0;
    dragLostTicks = 0;
    // v2.3.110 需求 3：菜单显示中开始拖球 → 记录菜单窗当前位置，之后每个 tick 随球平移
    //（多显示器坐标与 DPI：ballX/ballY 与 BrowserWindow bounds/setPosition 同为 DIP 逻辑
    // 坐标，同一坐标系直接加减即可，与既有球窗/面板窗移动逻辑一致）。
    menuDragBase =
      menuVisible && menuWindow && !menuWindow.isDestroyed() ? menuWindow.getBounds() : null;
    if (dragTimer) clearInterval(dragTimer);
    const primary = screen.getPrimaryDisplay().workArea;
    dragTimer = setInterval(() => {
      if (!ballWindow || ballWindow.isDestroyed()) return;
      const cur = screen.getCursorScreenPoint();
      // ===== mouseup 丢失自愈（P0-1）=====
      // 正常拖拽中窗口每 tick 贴合光标，光标恒在球窗矩形内；贴边钳制时光标出窗深度
      // 仅 ≤8px 且沿边滑动仍在窗内垂直范围。连续 DRAG_LOST_TICKS 个 tick 光标都在
      // 球窗外 → 判定窗外 mouseup 已穿透丢失（球将永久吸附光标），强制收尾并通知渲染端复位。
      if (pointInRect(cur.x, cur.y, ballWindow.getBounds())) {
        dragLostTicks = 0;
      } else if (++dragLostTicks > DRAG_LOST_TICKS) {
        dragLostTicks = 0;
        finishDrag();
        if (ballWindow && !ballWindow.isDestroyed()) {
          ballWindow.webContents.send('ball:drag-force-end');
        }
        return;
      }
      let nx = cur.x - dragOffsetX;
      let ny = cur.y - dragOffsetY;
      nx = Math.max(primary.x + 4, Math.min(nx, primary.x + primary.width - DRAG_CLAMP));
      ny = Math.max(primary.y + 4, Math.min(ny, primary.y + primary.height - DRAG_CLAMP));
      ballX = nx;
      ballY = ny;
      safeSetPosition(ballWindow, Math.round(nx), Math.round(ny));
      // 面板窗跟随：面板窗相对球窗的偏移由当前方向决定（方向不变期间恒定）
      // 球移动后旧联合布局覆盖失效，改为跟随位移；进入角落再由联合求解重排
      panelRectOverride = null;
      menuRectOverride = null;
      if (panelVisible && panelWindow && !panelWindow.isDestroyed()) {
        safeSetPosition(
          panelWindow,
          Math.round(nx + panelOffsetX(panelDir)),
          Math.round(ny + panelOffsetY(panelVDir))
        );
      }
      // v2.3.110 需求 3 + v3.0.62 BUG-1：菜单窗跟随 —— 与球窗同一个 16ms tick、按同一 delta 平移，
      // 保持菜单与球的相对位置不变（即时无跳动）。一旦平移会被 workArea 钳制（顶边）或与球/面板
      // 重叠，立即走两阶段换向：menu:reflow（linear 缩回）→ REFHIP_PHASE_MS → calcMenuRect()
      // → setBounds + menu:layout 重弹，菜单不再停在边缘被球盖住。
      if (menuDragBase && menuWindow && !menuWindow.isDestroyed()) {
        if (!menuReflowing) {
          const rawMx = menuDragBase.x + (nx - dragStartX);
          const rawMy = menuDragBase.y + (ny - dragStartY);
          const mx = Math.max(primary.x + 4, Math.min(rawMx, primary.x + primary.width - MENU_W - 4));
          const my = Math.max(primary.y + 4, Math.min(rawMy, primary.y + primary.height - MENU_H - 4));
          safeSetPosition(menuWindow, Math.round(mx), Math.round(my));
          const hitEdge = Math.abs(rawMx - mx) > 0.5 || Math.abs(rawMy - my) > 0.5;
          const menuRectNow: Electron.Rectangle = {
            x: Math.round(mx), y: Math.round(my), width: MENU_W, height: MENU_H,
          };
          const ballRectNow: Electron.Rectangle = {
            x: Math.round(nx), y: Math.round(ny), width: BALL_WIN, height: BALL_WIN,
          };
          const panelRectNow =
            panelVisible && panelWindow && !panelWindow.isDestroyed() ? panelWindow.getBounds() : null;
          const collides =
            rectsOverlap(menuRectNow, ballRectNow) ||
            (!!panelRectNow && rectsOverlap(menuRectNow, panelRectNow));
          if (menuVisible && (hitEdge || collides)) startMenuReflow();
        }
      }
      dragMaxDisp = Math.max(dragMaxDisp, Math.abs(nx - dragStartX) + Math.abs(ny - dragStartY));
      // ===== 拖动中面板出界检测（两阶段换向）=====
      // 面板窗越出工作区且需换向时：第一阶段推送 panel:hide（渲染端 linear 收回），
      // 200ms 后（收回动画播完）按新方向重设面板窗 bounds 并推送 panel:layout 重弹。
      // 球窗全程不动 —— 换向期间球纹丝不动，这正是双窗架构的意义。
      if (panelVisible && !flipping && panelWindow && !panelWindow.isDestroyed()) {
        try {
          // v2.3.121：复用 drag-start 时捕获的 workArea，不再每 tick（16ms）查一次显示器
          const waNow = primary;
          const px = ballX + panelOffsetX(panelDir);
          const py = ballY + panelOffsetY(panelVDir);
          const out =
            px < waNow.x ||
            py < waNow.y ||
            px + PANEL_W > waNow.x + waNow.width ||
            py + PANEL_H > waNow.y + waNow.height;
          if (out) {
            const want = calcPanelDir();
            if (want.h !== panelDir || want.v !== panelVDir) {
              flipping = true;
              panelWindow.webContents.send('panel:hide'); // 第一阶段：linear 收回
              if (reflipTimer) clearTimeout(reflipTimer);
              reflipTimer = setTimeout(() => {
                reflipTimer = null;
                // v3.0.62：角落/菜单打开时用联合布局重排面板，避免把菜单挤到远处
                if (menuVisible || isBallCorner(ballX, ballY, waNow)) {
                  const joint = calcBallPopupsLayout(ballX, ballY, waNow, { menuVisible });
                  panelDir = joint.panelH;
                  panelVDir = joint.panelV;
                  panelRectOverride = joint.panelRect;
                  menuRectOverride = menuVisible ? joint.menuRect : null;
                  if (panelWindow && !panelWindow.isDestroyed()) {
                    panelWindow.setBounds(currentPanelBounds());
                    panelWindow.webContents.send('panel:layout', { h: panelDir, v: panelVDir }); // 第二阶段：重弹
                  }
                } else {
                  panelRectOverride = null;
                  panelDir = want.h;
                  panelVDir = want.v;
                  if (panelWindow && !panelWindow.isDestroyed()) {
                    panelWindow.setBounds({
                      x: Math.round(ballX + panelOffsetX(panelDir)),
                      y: Math.round(ballY + panelOffsetY(panelVDir)),
                      width: PANEL_W,
                      height: PANEL_H,
                    });
                    panelWindow.webContents.send('panel:layout', { h: panelDir, v: panelVDir }); // 第二阶段：重弹
                  }
                }
                // v3.0.62 BUG-D：面板换向同样强制菜单重定位，杜绝同侧重叠
                if (menuVisible) startMenuReflow();
                flipping = false;
              }, REFHIP_PHASE_MS);
            }
            // 出界但方向未变（双侧均不可行的极小屏幕兜底）：零动作，绝不重复触发
          }
        } catch {
          /* 出界检测失败静默跳过，下一轮 tick 重试 */
        }
        // v3.0.62：拖拽进入角落且菜单可见 → 联合布局重排两者（面板两阶段换向 + 菜单两阶段重弹）
        if (menuVisible && !flipping && !menuReflowing && isBallCorner(nx, ny, primary)) {
          const joint = calcBallPopupsLayout(ballX, ballY, primary, { menuVisible });
          if (panelVisible && panelWindow && !panelWindow.isDestroyed()) {
            const cur = panelWindow.getBounds();
            if (cur.x !== joint.panelRect.x || cur.y !== joint.panelRect.y) {
              panelRectOverride = joint.panelRect;
              panelDir = joint.panelH;
              panelVDir = joint.panelV;
              flipping = true;
              panelWindow.webContents.send('panel:hide');
              if (reflipTimer) clearTimeout(reflipTimer);
              reflipTimer = setTimeout(() => {
                reflipTimer = null;
                if (panelWindow && !panelWindow.isDestroyed() && panelVisible) {
                  panelWindow.setBounds(currentPanelBounds());
                  panelWindow.webContents.send('panel:layout', { h: panelDir, v: panelVDir });
                }
                flipping = false;
              }, REFHIP_PHASE_MS);
            }
          }
          if (menuWindow && !menuWindow.isDestroyed()) {
            const curM = menuWindow.getBounds();
            if (curM.x !== joint.menuRect.x || curM.y !== joint.menuRect.y) {
              menuRectOverride = joint.menuRect;
              startMenuReflow();
            }
          }
        }
      }
    }, 16);
  });

  // 拖拽收尾（drag-end 与 mouseup 丢失自愈共用）：停轮询、作废未完成换向、面板复位、持久化
  function finishDrag(): void {
    if (dragTimer) {
      clearInterval(dragTimer);
      dragTimer = null;
    }
    // v2.3.116：拖拽结束 → 通知面板窗恢复自身动态光标判定（按当前是否悬停面板）。
    if (panelWindow && !panelWindow.isDestroyed()) panelWindow.webContents.send('ball:dragging', false);
    // v3.0.22：主窗/小窗同步拉低拖拽门（与 drag-start 成对），之后压制层只跟随真实 covered。
    // 正常 drag-end、mouseup 丢失自愈都走本函数，三条退出路径不会漏发 false。
    if (mainWinRef && !mainWinRef.isDestroyed()) mainWinRef.webContents.send('ball:dragging', false);
    if (miniWinRef && !miniWinRef.isDestroyed()) miniWinRef.webContents.send('ball:dragging', false);
    // v3.0.23（根因 2）：拖拽期间 computeOwner 恒返回 'ball'，covered 缓存可能停在 true。
    // dragTimer 已清空，必须立刻用现算几何重推；缓存作废保证隐藏窗口在重新显示时还会再推一次。
    lastMainCovered = null;
    lastMiniWindowCovered = null;
    pushCoveredNow();
    // 拖拽结束时作废未完成的换向：面板收回动画可能已开始，重播弹出动画保持面板可见
    // （与旧行为一致：拖拽结束后面板保持展开，交由 hover 离开后防抖收起）
    if (reflipTimer) {
      clearTimeout(reflipTimer);
      reflipTimer = null;
    }
    flipping = false;
    dragLostTicks = 0;
    // 拖拽结束清理未完成的菜单换向：若缩回动画已在播，立即按现算几何重弹（不留半透明）
    cancelMenuReflow(true);
    menuDragBase = null; // v2.3.110 需求 3：拖拽结束，菜单跟随停止（菜单保持在新位置）
    if (panelVisible && panelWindow && !panelWindow.isDestroyed()) {
      panelWindow.setBounds(currentPanelBounds());
      panelWindow.webContents.send('panel:show', { h: panelDir, v: panelVDir });
    }
    saveBallPos();
  }

  // 拖拽结束：停止轮询并持久化；返回是否发生过有效位移（用于区分点击与拖拽）
  ipcMain.handle('ball:drag-end', () => {
    finishDrag();
    return dragMaxDisp > 4;
  });

  // mouseup 丢失自愈的渲染端通知已由 finishDrag 后的 drag-force-end 推送完成（见 drag-start tick）

  // 球窗渲染端在球体上方时关闭鼠标穿透（可交互），离开时重新开启穿透
  ipcMain.on('ball:ignore', (_e, ignore: boolean) => {
    if (ballWindow && !ballWindow.isDestroyed()) {
      ballWindow.setIgnoreMouseEvents(!!ignore, { forward: true });
    }
  });

  // 面板窗渲染端在面板上方时关闭鼠标穿透（可交互），离开时重新开启穿透
  ipcMain.on('panel:ignore', (_e, ignore: boolean) => {
    if (panelWindow && !panelWindow.isDestroyed()) {
      panelWindow.setIgnoreMouseEvents(!!ignore, { forward: true });
    }
  });

  // 球体 hover 上报（true=mouseenter 真实进入球体，可触发展开；false=离开，走防抖收起）
  ipcMain.on('ball:hover-ball', (_e, v: boolean) => {
    setHoverBall(!!v, true);
  });

  // 面板 hover 上报（只参与收起判定，永不触发展开）
  ipcMain.on('panel:hover-panel', (_e, v: boolean) => {
    setHoverPanel(!!v);
    // v2.3.126（P2-A）：hover 上报即**立即**重算并下发面板可交互态（主进程权威，渲染端不自行判定）。
    // 目的：① 光标进入面板不透明区时面板**立即**可点击（不等 200ms 轮询）；
    //      ② 光标离开面板时立即恢复点击穿透（不等轮询 → 不出现「隐形空气墙」滞留）。
    pushPanelInteractive();
  });

  // 球右键：弹出独立菜单窗（不强制展开面板，面板展开状态保持原样）。
  // 位置由 calcMenuRect 决定（与面板异侧、不重叠、完整在 workArea 内）；重复右键重入时
  // 重设 bounds 并重推 menu:show（同一窗口，无重复弹窗；渲染端会作废进行中的缩入动画）。
  ipcMain.on('ball:ctx-menu', () => {
    if (!menuWindow || menuWindow.isDestroyed()) return;
    // v2.3.126：菜单弹出即悬浮球侧获得光标 → 立即门控下层主窗/小窗动态光标（不等 200ms 轮询，
    // 修复 Bug D 轮询滞后窗内错误光标）
    pushCoveredNow();
    // show 时重置为 forward 穿透初始态（上一次显示期间渲染端可能切过可交互）
    menuWindow.setIgnoreMouseEvents(true, { forward: true });
    // v3.0.62：面板已开时按联合布局求解，且若需调整面板方位则走两阶段换向不瞬移
    const waNow = screen.getPrimaryDisplay().workArea;
    if (panelVisible && panelWindow && !panelWindow.isDestroyed()) {
      const joint = calcBallPopupsLayout(ballX, ballY, waNow, { menuVisible: true, panelVisible: true });
      menuRectOverride = joint.menuRect;
      const curP = panelWindow.getBounds();
      if (curP.x !== joint.panelRect.x || curP.y !== joint.panelRect.y) {
        panelRectOverride = joint.panelRect;
        panelDir = joint.panelH;
        panelVDir = joint.panelV;
        panelWindow.webContents.send('panel:hide');
        if (reflipTimer) clearTimeout(reflipTimer);
        reflipTimer = setTimeout(() => {
          reflipTimer = null;
          if (panelWindow && !panelWindow.isDestroyed() && panelVisible) {
            panelWindow.setBounds(currentPanelBounds());
            panelWindow.webContents.send('panel:layout', { h: panelDir, v: panelVDir });
          }
        }, REFHIP_PHASE_MS);
      } else {
        panelRectOverride = joint.panelRect;
        panelDir = joint.panelH;
        panelVDir = joint.panelV;
      }
    } else {
      menuRectOverride = null;
      panelRectOverride = null;
    }
    menuWindow.setBounds(calcMenuRect());
    // v3.0.60：菜单弹出前同步确认独立文档 data-theme 已是当前主题
    menuWindow.webContents.send('theme:apply', { theme: dm.getSettings().theme || 'galaxy', immediate: true });
    menuWindow.showInactive(); // 不抢焦点（focusable:false 双保险）
    menuVisible = true;
    cancelMenuReflow(false); // 重入：作废进行中的换向（渲染端 menu:show 会重播弹出）
    menuHidePending = false; // 重入：作废进行中的隐藏（渲染端同步作废缩入定时器）
    menuOffTicks = 0;
    // v2.3.119：菜单弹出即令球窗/面板窗立即隐藏自身动态光标（菜单窗独占光标）——
    // 否则鼠标划向菜单时，球窗光标还在（120ms 防抖 + 200ms 轮询未完）会与菜单光标双现。
    if (ballWindow && !ballWindow.isDestroyed()) ballWindow.webContents.send('ball:menu-open');
    if (panelWindow && !panelWindow.isDestroyed()) panelWindow.webContents.send('ball:menu-open');
    menuWindow.webContents.send('menu:show');
  });

  // 菜单窗渲染端在菜单上方时关闭鼠标穿透（可交互），离开/复位时重新开启穿透
  ipcMain.on('menu:ignore', (_e, ignore: boolean) => {
    if (menuWindow && !menuWindow.isDestroyed()) {
      menuWindow.setIgnoreMouseEvents(!!ignore, { forward: true });
    }
    // ignore=false = 渲染端 menu 窗 mousemove 上报（光标已进入菜单窗，快于 200ms 轮询）：
    // 即时取消排队中的收起防抖，杜绝「球窗 mouseleave 排队的 160ms 防抖先到期」的竞态；
    // 同时即时互斥：光标进入菜单 → 面板立即缩回（不等轮询，电平沿触发只执行一次）。
    if (ignore === false) {
      cancelCollapseTimer();
      if (!cursorInMenu) {
        cursorInMenu = true;
        if (panelVisible) doCollapse();
      }
    } else {
      // ignore=true = 光标离开菜单窗/窗口复位：复位电平（光标真实位置由 cursorPoll 下轮纠正）
      cursorInMenu = false;
    }
  });

  // 菜单窗缩入动画播完（渲染端 160ms linear + 180ms 余量后回发）：隐藏窗口并复位状态。
  // 三个关闭来源最终都汇聚于此：① 渲染端菜单项点击/窗外 mousedown ② 光标轮询超时 ③ 全屏/销毁（直接 hide 无动画，不经此路径）。
  ipcMain.on('menu:hide-done', () => {
    // v3.0.62 R2：换向进行中忽略迟到的 hide-done（来自换向前的 menu:hide），
    // 避免把 menuVisible 置 false 导致 menu:layout 跳过、菜单卡在缩回态
    if (menuReflowing) return;
    if (menuWindow && !menuWindow.isDestroyed()) menuWindow.hide();
    menuVisible = false;
    menuHidePending = false;
    menuOffTicks = 0;
  });

  // 强制立即收起（渲染端主动：左键点击球唤出主窗 / 面板条目点击跳转小窗后收起面板）
  ipcMain.on('ball:collapse', () => {
    hoverBall = false;
    hoverPanel = false;
    cancelCollapseTimer();
    doCollapse();
  });

  // 左键点击：呼出主界面（不清未读；未读只在该聊天被真正打开时清除）
  ipcMain.on('ball:activate', () => {
    mainShowFn?.();
  });

  // 右键退出：安全销毁所有窗口并退出
  ipcMain.on('ball:quit', () => {
    app.quit();
  });

  // 本次关闭悬浮球：仅销毁窗口、记录会话级关闭标记，不改动设置（重启后按设置恢复）
  ipcMain.on('ball:close-session', () => {
    sessionClosed = true;
    destroyFloatingBall();
  });

  // 切换悬浮球置顶
  ipcMain.on('ball:set-always-on-top', (_e, v: boolean) => {
    setBallAlwaysOnTop(!!v);
  });

  // 渲染端请求拉取未读列表
  ipcMain.handle('ball:get-unread', () => ({
    count: getUnreadCount(),
    items: getUnreadList(),
  }));
}

// 保存悬浮球（球窗）停留位置
function saveBallPos(): void {
  persistBallPos();
}
