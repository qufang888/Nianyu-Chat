import React, { useState, useEffect, useCallback, useRef } from 'react';
import { api } from './ipc';
import { TUTOR_ROLE_ID } from './builtinIds';
import { useI18n } from './i18n/I18nContext';
import { useTheme } from './theme/ThemeContext';
import { useRetract } from './hooks/useRetract';
import { Sidebar } from './components/Sidebar';
import { ChatList } from './components/ChatList';
import { RoleList } from './components/RoleList';
import { ChatWindow } from './components/ChatWindow';
import { Settings } from './components/Settings';
import { GroupEditor } from './components/GroupEditor';
import { StatsView } from './components/StatsView';
import { CustomTitleBar } from './components/CustomTitleBar';
import { SplashScreen } from './components/SplashScreen';
import { AboutModal } from './components/AboutModal';
import { OnboardingWizard } from './components/OnboardingWizard';
import { Library, type LibraryTab } from './components/Library';
import { WorldBookEditor } from './components/WorldBookEditor';
import { RuleEditor } from './components/RuleEditor';
import { RoleEditor } from './components/RoleEditor';
import {
  QuickImportPreviewModal,
  type QuickImportPreviewState as QuickImportPreviewModalState,
} from './components/QuickImportPreviewModal';
import { ModelCompare } from './components/ModelCompare';
import { MomentsView } from './components/MomentsView';
// v3.0.18：分册日记视图（追加，不影响 cursor 门控订阅与 onMainCursorWindow 链路）。
import { DiaryView } from './components/DiaryView';
// V3：桌面角色（桌宠角色）板块——主界面内的角色管理面板。
// 用 React.lazy 按需加载：该面板会带出 ModelView / 角色舞台（内含 WebGL 相关代码，约 1MB），
// 静态引入会让每次冷启动都白白预加载一大块「可能根本不用」的代码。
const CharacterCollection = React.lazy(() =>
  import('./components/CharacterCollection').then((m) => ({ default: m.CharacterCollection }))
);
import { useToast, ToastView } from './components/Toast';
import DynamicCursor from './cursor/DynamicCursor';
import { CURSOR_FORCE_HIDE_EVENT, GATE_CLASS, NATIVE_HIDDEN_CLASS } from './cursor/types';
import {
  applyCursorNeverBlankGuard,
  clearAllNativeSuppression,
  isDynamicGlyphVisible,
} from './cursor/nativeCursorGuard';
import VideoBubble from './components/VideoBubble';
import ErrorBubble from './components/ErrorBubble';
import QueueDock from './components/QueueDock';
import { UpdatePopup } from './components/UpdatePopup';
import { TutorialOverlay } from './components/TutorialOverlay';
import { isGroupEnabled } from './utils/animControl';
import { hasUsableModel } from './utils/modelConfig';
import type { Role, QuickImportResult, QuickImportPreviewItem } from './types';

type View = 'chats' | 'contacts' | 'compare' | 'settings' | 'stats' | 'library' | 'moments' | 'characters' | 'diary';
interface Selected {
  type: string;
  id: string;
  name: string;
  members: Role[];
}

export default function App() {
  const { t } = useI18n();
  const { settings, reloadSettings } = useTheme();
  // v3.0.21：覆盖门控回调挂载时捕获了旧 settings，用 ref 始终保持最新动态光标开关值。
  const cursorEnabledRef = useRef(!!settings?.customCursor?.enabled);
  cursorEnabledRef.current = !!settings?.customCursor?.enabled;
  // v3.0.22：拖球期间窗口每 16ms 被移动，主进程 200ms 轮询算出的 covered 电平会反复跳变；
  // 两个 ref + 唯一门控函数收口原生光标压制：covered 或 dragging 任一为真且动态光标开启即常驻压制。
  const coveredRef = useRef(false);
  const ballDraggingRef = useRef(false);
  function syncNativeCursorHidden(): void {
    // v3.0.34：字形可见也必须压制原生（导入备份重启首帧 coveredRef=false 的双光标竞态加固）
    if (cursorEnabledRef.current && (coveredRef.current || ballDraggingRef.current || isDynamicGlyphVisible(document))) {
      document.body.classList.add(NATIVE_HIDDEN_CLASS);
    } else {
      document.body.classList.remove(NATIVE_HIDDEN_CLASS);
    }
  }
  useEffect(() => {
    syncNativeCursorHidden();
    // v3.0.23：开关关闭 → 两层压制无条件解除；开启 → 用 DOM 真值复核不变量
    if (!settings?.customCursor?.enabled) {
      document.body.classList.remove(GATE_CLASS);
      clearAllNativeSuppression(document);
    } else {
      applyCursorNeverBlankGuard(document, coveredRef.current || ballDraggingRef.current);
      // v3.0.34：guard 先摘除无字形的陈旧压制，再按 DOM 真值补回字形可见时的原生压制
      syncNativeCursorHidden();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings?.customCursor?.enabled]);

  // v3.0.23：窗口隐藏 / 重新显示、失焦时的最后一道防线。
  // 主进程在 show/focus 沿会重推权威 covered；本端先清掉陈旧压制，保证任何时序下
  // 「gate-off + native-hidden + 引擎 hidden」三态不会同时成立。
  useEffect(() => {
    const releaseStaleSuppression = (): void => {
      coveredRef.current = false;
      ballDraggingRef.current = false;
      document.body.classList.remove(GATE_CLASS);
      syncNativeCursorHidden();
      applyCursorNeverBlankGuard(document, false);
    };
    const onVisibility = (): void => {
      if (document.hidden) releaseStaleSuppression();
      else applyCursorNeverBlankGuard(document, coveredRef.current || ballDraggingRef.current);
    };
    const onBlur = (): void => {
      applyCursorNeverBlankGuard(document, coveredRef.current || ballDraggingRef.current);
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', releaseStaleSuppression);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', releaseStaleSuppression);
      window.removeEventListener('blur', onBlur);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { toast, showToast } = useToast();
  const [view, setView] = useState<View>('chats');
  // Bug 1：角色窗右键「打开角色舞台」带来的舞台请求（带 nonce 保证同一角色可重复打开）。
  // 传给 CharacterCollection，由其 effect 打开对应角色的 CharacterStage。
  const [dcStageRequest, setDcStageRequest] = useState<{ id: string; nonce: number } | null>(null);
  const [selected, setSelected] = useState<Selected | null>(null);
  const [showGroup, setShowGroup] = useState(false);
  // 开屏动画：仅「进程冷启动」（双击 exe / 开始菜单 / 命令行）播放一次；
  // 从托盘或悬浮球唤出已隐藏窗口时，主进程会带 ?nosplash=1 重建渲染进程，不再重播。
  // v2.3.111 需求 6：主进程在创建窗口时还会按「开屏欢迎语」动画组的开关补
  // ?nosplash=1（关闭时冷启动也直接进主页）；这里再加一道渲染层兜底——
  // settings 异步到达后若发现开屏组被关，立刻标记完成，绝不播放开屏。
  // hasShownSplash 仅作历史记录，不参与展示判定。
  const [showSplash, setShowSplash] = useState<boolean>(
    () => !new URLSearchParams(window.location.search).has('nosplash')
  );
  const [aboutOpen, setAboutOpen] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  // v3.0.63 BUG-3：本次会话「已主动关闭初始设置向导」的会话级状态。
  // 阻止下方 useEffect 在 !firstRunDone || !hasUsableModel 时立刻把刚关掉的向导又弹回来；
  // 设置页「重新运行初始设置」会显式置回 false，入口不受影响。
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);
  // 聊天侧边栏缩进：true=收起会话列表，聊天区占满整页
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  // 设置页导航重置信号：再次点击左侧「设置」图标时从二级页退回设置主界面
  const [settingsNavTick, setSettingsNavTick] = useState(0);
  // v3.0.22：日记空状态跳到设置身份分区并高亮（自增 tick，避免重复点击被 React 去重）。
  const [settingsFocusTick, setSettingsFocusTick] = useState(0);

  // ===== 快速导入（v2.3.51）：文件拖入窗口任意位置 → 识别角色卡/世界书/规则/插件并直接导入 =====
  // v2.3.97：改为「先预检 → 弹确认 → 再导入」。松手不再直接落库，误拖可以反悔。
  const [dropActive, setDropActive] = useState(false);
  // v3.0.70：快速导入遮罩补缩回动画（'theme' 组，.quick-import-overlay 已登记）。
  // 拖拽 enter/leave 抖动时延迟 160ms 卸载还能顺带消除遮罩闪烁。
  const dropOverlayUi = useRetract(dropActive ? true : null, 160, 'theme');
  const [importTick, setImportTick] = useState(0); // 导入成功后重挂载联系人/资料库列表以刷新
  const dropDepth = useRef(0);
  // 预检弹窗状态（loading 时 result 为 null）
  const [preview, setPreview] = useState<QuickImportPreviewModalState | null>(null);
  // 「导入并编辑」的工作队列：按顺序逐个打开编辑器，点保存才落库；取消即跳过（完全不导入）
  const [editQueue, setEditQueue] = useState<QuickImportPreviewItem[]>([]);
  // 本轮队列里**实际保存成功**的项（收尾时用它决定跳到哪个页面）。
  // 用 ref 而不是 state：onSaved 回调里紧接着就要读它，state 更新是异步的读不到。
  const savedRef = useRef<QuickImportPreviewItem[]>([]);
  // 资料库深链页签（导入完插件/规则后跳到对应页签「稍后编辑」）
  const [libraryTab, setLibraryTab] = useState<LibraryTab | undefined>(undefined);

  const hasDragFiles = (e: React.DragEvent): boolean =>
    Array.from(e.dataTransfer?.types || []).includes('Files');

  // 把既有「导入完成」的 Toast 汇报抽成独立函数：仅导入 / 导入并编辑两条路径共用
  const reportImportResults = (results: QuickImportResult[]) => {
    const ok = results.filter((r) => r.ok);
    const bad = results.filter((r) => !r.ok);
    const counts: Record<string, number> = {};
    ok.forEach((r) => {
      const k = r.kind || 'plugin';
      counts[k] = (counts[k] || 0) + 1;
    });
    const summary = Object.entries(counts)
      .map(([k, n]) => `${t(`quickimport.${k}`)}×${n}`)
      .join('、');
    const failText = bad
      .map((r) => t('toast.quickImportFail', { name: r.name, reason: t(`quickimport.err_${r.error || 'read_failed'}`) }))
      .join('；');
    if (ok.length && !bad.length) showToast(t('toast.quickImportDone', { summary }));
    else if (!ok.length) showToast(failText, { error: true });
    else showToast(`${t('toast.quickImportDone', { summary })}；${failText}`, { duration: 5000 });
    if (ok.length) setImportTick((v) => v + 1);
  };

  /** 「取消」：关弹窗，什么都不做（预检本身无副作用，所以这里不需要任何回滚） */
  const closePreview = useCallback(() => setPreview(null), []);

  /**
   * 拖放入口：先拿路径 → 调预检（只读）→ 弹确认弹窗。
   * 注意顺序：previewFiles 的调用点行号必须早于弹窗渲染与 importDroppedFiles 的调用点，
   * `scripts/verify-quick-import-preview.mjs` 第 3 条断言按行号校验这个先后关系。
   */
  const handleQuickImport = async (files: FileList) => {
    const paths: string[] = [];
    for (const f of Array.from(files)) {
      const p = await api.getPathForFile(f);
      if (p) paths.push(p);
    }
    if (!paths.length) return;
    // V3：先把「角色包」交给桌面角色素材层认领（zip / .vrm / .glb / 整个角色文件夹），
    // 认领了就到此为止，不再走角色卡/世界书那套快速导入，避免同一个包被解析两次。
    try {
      const dc = await api.dcImportPaths(paths);
      if (dc.handled) {
        const ok = dc.results.filter((r) => r.ok);
        const bad = dc.results.filter((r) => !r.ok);
        if (ok.length) showToast(t('characters.importOk', { n: String(ok.length) }));
        if (bad.length) showToast(`${bad[0].name}：${t('characters.errImport')}`, { error: true, duration: 5000 });
        if (ok.length) setView('characters');
        return;
      }
    } catch {
      /* 角色包识别失败时继续走原有快速导入流程 */
    }
    // ① 预检：主进程只读解析，不落库
    setPreview({ loading: true, result: null, error: '' });
    try {
      const result = await api.previewFiles(paths);
      setPreview({ loading: false, result, error: '' });
    } catch (e: any) {
      setPreview({ loading: false, result: null, error: t('quickimport.preview.failed') });
    }
  };

  /** 「仅导入」：走既有 api.importDroppedFiles，语义与 v2.3.51 完全一致 */
  const onPreviewImportOnly = useCallback(
    async (items: QuickImportPreviewItem[]) => {
      setPreview(null);
      if (!items.length) return;
      try {
        // ② 确认之后才真正落库
        const results = await api.importDroppedFiles(items.map((i) => i.path));
        reportImportResults(results);
      } catch (e: any) {
        showToast(t('chat.sendFailedShort'), { error: true });
      }
    },
    [showToast, t]
  );

  /**
   * 把 PNG 角色卡的头像「归位」到图片目录。
   *
   * 背景：预检阶段不允许写盘（不复制头像文件），所以 draft.role.avatar_path 暂借用户
   * **原文件**的路径当头像。但编辑器保存时会把 avatar_path 原样写进角色记录 ——
   * 而用户随时可能把那个 PNG 挪走/删掉，于是头像就断了。
   * 「仅导入」路径没这个问题：既有 import:dropFiles 会 fs.copyFileSync 一份进 imagesDir。
   *
   * 这里用**既有 IPC** 补上这一步，不新增接口：
   *   api.getImage(原路径) → data URL → api.saveImage(data URL) → imagesDir 里的新路径。
   * 只在用户点了「导入并编辑」之后才执行（此时用户已明确同意导入），预检阶段不碰。
   * 失败则退回原路径 —— 头像仍能显示，只是不再随图片目录一起被管理。
   */
  const rehomeAvatar = async (items: QuickImportPreviewItem[]): Promise<QuickImportPreviewItem[]> =>
    Promise.all(
      items.map(async (it) => {
        const role = it.draft?.role;
        // avatar_path 等于 item.path ⇒ 它是预检时暂借的原始 PNG，不是已归位的图片
        if (!role || !role.avatar_path || role.avatar_path !== it.path) return it;
        try {
          const dataUrl = await api.getImage(it.path);
          if (!dataUrl) return it;
          const stored = await api.saveImage(dataUrl);
          if (!stored) return it;
          return { ...it, draft: { ...it.draft, role: { ...role, avatar_path: stored } } };
        } catch {
          return it;
        }
      })
    );

  /** 「导入并编辑」：编辑器保存才落库；取消 = 完全不导入 */
  const onPreviewImportAndEdit = useCallback(async (items: QuickImportPreviewItem[]) => {
    setPreview(null);
    if (!items.length) return;
    savedRef.current = [];
    setEditQueue(await rehomeAvatar(items));
  }, []);

  /**
   * 编辑队列的收尾：刷新列表 + 把用户带到「刚导入的东西所在的页面」。
   * 无论队列是被onEditSaved（保存）还是 onEditClosed（取消）走完的都要调 ——
   * 否则「保存了第 1 项、取消了第 2 项」这种混合结局下，第 1 项已落库但列表不刷新，
   * 用户会以为没导进去。
   * @param saved 本轮队列里实际保存成功的项数（0 = 全取消了，什么都没落库）
   */
  const finishEditQueue = useCallback(
    (saved: QuickImportPreviewItem[]) => {
      setImportTick((v) => v + 1);
      if (!saved.length) return; // 全取消：没有任何东西落库，别乱跳页面
      showToast(t('quickimport.preview.edited'));
      const kinds = saved.map((i) => i.kind);
      // 角色卡 → 通讯录；世界书/规则 → 资料库对应页签；插件 → 资料库插件页
      if (kinds.includes('role')) setView('contacts');
      else if (kinds.includes('worldbook')) {
        setLibraryTab('worldbook');
        setView('library');
      } else if (kinds.includes('rule')) {
        setLibraryTab('rule');
        setView('library');
      } else if (kinds.includes('plugin')) {
        setLibraryTab('plugin');
        setView('library');
      }
    },
    [showToast, t]
  );

  /** 编辑器保存成功：关掉当前编辑器，弹下一个；队列走完则收尾 */
  const onEditSaved = useCallback(() => {
    // 记下本轮保存过的项：编辑器的 onSaved 回调不携带是哪一项，用队列头推断即可
    const savedAcc = savedRef.current;
    savedAcc.push(editQueue[0]);
    setEditQueue((q) => {
      const next = q.slice(1);
      if (next.length) return next;
      finishEditQueue(savedAcc.splice(0, savedAcc.length));
      return next;
    });
  }, [editQueue, finishEditQueue]);

  /** 编辑器被关闭（放弃）：跳过这一项，继续下一个；全跳完则收尾（saved 列表为空 → 不跳页） */
  const onEditClosed = useCallback(() => {
    setEditQueue((q) => {
      const next = q.slice(1);
      if (next.length) return next;
      finishEditQueue(savedRef.current.splice(0, savedRef.current.length));
      return next;
    });
  }, [finishEditQueue]);

  const currentEdit = editQueue[0] || null;

  // 首次启动向导：未走过初始设置 或 没有配置模型时弹出，添加模型为必填。
  // v3.0.63 BUG-3：尊重本会话主动关闭（onboardingDismissed），不再「关了又弹回来」。
  useEffect(() => {
    if (!showSplash && settings && !onboardingDismissed &&
        (!settings.firstRunDone || !hasUsableModel(settings.models))) setShowOnboarding(true);
  }, [showSplash, settings, onboardingDismissed]);

  // v2.3.111 需求 6（渲染层兜底）：设置异步到达后若「开屏欢迎语」动画组被关
  // （总控全关 / 自定义档关掉该项），立刻结束开屏——与主进程创建窗口时的
  // ?nosplash=1 判定双保险，保证「关掉开屏 → 直接进主页」不放任何一帧开屏。
  useEffect(() => {
    if (showSplash && settings && !isGroupEnabled(settings, 'splash')) setShowSplash(false);
  }, [showSplash, settings]);

  // v2.3.x：主窗动态光标与悬浮球「单光标」协调。系统光标进入悬浮球某窗（球/面板/菜单）且恰落在主窗之上时，
  // 主进程经 main:cursor-window 推送 covered=true，这里立即给 body 加 cursor-gate-off 门控类
  // （DynamicCursor 引擎据此忽略指针事件）+ 派发合成 mouseout（立即隐藏、恢复原生光标），
  // 杜绝「主窗与悬浮球各亮一个光标 / 光标被困小球窗」；covered=false 时移除门控，鼠标再动即恢复显示。
  // 仅控制门控类，绝不触碰 DynamicCursor 自身的 cursor-hidden / 渲染状态，故与鼠标自然移出
  // （onMouseOut→hideCursorImmediate）路径互不干扰、可叠加。
  useEffect(() => {
    if (!api?.onMainCursorWindow && !api?.onBallDragging) return;
    const offCovered = api?.onMainCursorWindow
      ? api.onMainCursorWindow((covered: boolean) => {
          coveredRef.current = covered;
          syncNativeCursorHidden();
          if (covered) {
            document.body.classList.add('cursor-gate-off');
            // 合成 mouseout 仍保留：引擎字形需要立即隐藏（压制层只管原生光标）。
            document.dispatchEvent(new MouseEvent('mouseout'));
            // v3.0.23：mouseout 在引擎 inside=false 时会被忽略 → 无条件事件兜底，
            // 否则 HIDDEN_CLASS 残留 + 两层压制同时生效 = 两个光标都消失。
            document.dispatchEvent(new Event(CURSOR_FORCE_HIDE_EVENT));
          } else {
            document.body.classList.remove('cursor-gate-off');
          }
          applyCursorNeverBlankGuard(document, covered || ballDraggingRef.current);
        })
      : () => {};
    // v3.0.22：拖拽期间覆盖电平会随窗口移动反复跳变，拖拽门让压制层整段拉高不闪烁。
    const offDragging = api?.onBallDragging
      ? api.onBallDragging((dragging: boolean) => {
          ballDraggingRef.current = dragging;
          syncNativeCursorHidden();
          // v3.0.23：拖拽期 gate 与压制层成对升降，强制结束也不留半开态。
          if (dragging) {
            document.body.classList.add(GATE_CLASS);
            document.dispatchEvent(new Event(CURSOR_FORCE_HIDE_EVENT));
          } else document.body.classList.remove(GATE_CLASS);
          applyCursorNeverBlankGuard(document, dragging || coveredRef.current);
        })
      : () => {};
    return () => {
      offCovered();
      offDragging();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ===== 新手引导（v2.3.90，可跳过）=====
  // 与上面的初始设置向导严格互斥：仅当 firstRunDone === true（初始设置已走完）且
  // 初始设置向导当前没有展示时，才可能挂载 TutorialOverlay。
  // 触发条件全部满足才弹：已完成初始设置 + 未完成也未跳过引导 + 还没有任何人物卡。
  // 人物卡数量为 0 的限制意味着「设置 → 重新运行新手引导」对已有卡的老用户不会自动弹出
  // （按钮仍会把 tutorialDone 写回 false），这点在设置按钮旁有注释说明。
  const [tutorialDismissed, setTutorialDismissed] = useState(false);
  const [roleCount, setRoleCount] = useState<number | null>(null);
  useEffect(() => {
    if (tutorialDismissed) return;
    let alive = true;
    void api
      .getRoles()
      .then((rs) => {
        if (alive) setRoleCount(rs.length);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [tutorialDismissed, showOnboarding]);

  const tutorialEligible =
    !showSplash &&
    !showOnboarding &&
    !!settings &&
    settings.firstRunDone === true &&
    settings.tutorialDone !== true &&
    roleCount === 0;

  // 开屏动画每次启动都展示；此处仅把 hasShownSplash 写入设置做历史记录，不作为展示门槛。
  useEffect(() => {
    if (!showSplash) return;
    api.saveSettings({ hasShownSplash: true }).catch(() => {});
  }, [showSplash]);

  // 原生菜单「帮助 → 关于念语」打开关于弹窗
  useEffect(() => {
    api.onShowAbout(() => setAboutOpen(true));
    return () => api.offShowAbout(() => {});
  }, []);

  // 后台消息提醒卡片点击：在主窗打开对应会话
  useEffect(() => {
    if (typeof api.onAppOpenChat !== 'function') return;
    const off = api.onAppOpenChat((_e, data) => {
      onSelectChat({ chat_type: data.chatType, chat_id: data.chatId, name: data.name });
    });
    return off;
  }, []);

  // V3：桌面角色窗口发来的两种导航请求
  // 1) dc:open-collection → 切到「桌宠角色」板块（右键菜单「管理角色」/ 设置里点「管理」）
  // 2) dc:open-chat       → 角色已绑定对话时，左键点击角色直接跳到那个会话
  // 绑定记录里带了会话名，但可能为空（历史数据），此时回查会话列表补全，避免标题空白。
  //
  // v3.0.4 P1（用户反馈「桌宠右键菜单的导航点了没反应」）：
  // 根因是本组件渲染的「关于念语」弹窗 —— AboutModal 的根节点是 `.modal-mask`
  // （index.css 里 position:fixed; inset:0; z-index:10001），会整窗盖住主界面。
  // 三个 handler 原先只切 view、不关 aboutOpen，于是 view 虽然变了，
  // 用户看到的仍是「关于」遮罩，主观上就是「点了没反应」。
  // 因此三个 handler 都**先关掉关于弹窗**（setAboutOpen 是 useState 的稳定引用，
  // 放进下面 deps=[] 的 effect 不会引入闭包过期：它永远指向同一个 dispatch）。
  //
  // 其它同层全屏模态的排查结论（有意不在这里关闭）：
  //   · QuickImportPreviewModal（preview）—— 关闭会取消用户刚拖入的导入预检，
  //     且它内部有在途的 previewFiles 异步请求，晚到的结果会把弹窗重新打开，
  //     强行关掉反而出现「关了自己又弹回来」的诡异表现；
  //   · RoleEditor / WorldBookEditor / RuleEditor（currentEdit）与 GroupEditor（showGroup）
  //     —— 承载用户**未保存的输入**，导航时静默关闭＝丢数据，风险远大于收益；
  //   · OnboardingWizard（showOnboarding）—— 首次启动向导，关闭语义是「跳过引导」，
  //     不能由一次导航动作代用户决定；
  //   · TutorialOverlay —— 关掉等价于把 tutorialDone 写成已看，同属用户选择。
  // 上述几类都在同一渲染层，但只有「关于」是纯展示、无未保存数据、无在途请求，
  // 关掉它零副作用，故只处理它（不扩大改动范围）。
  useEffect(() => {
    if (typeof api.onDcOpenCollection !== 'function') return;
    // 「管理角色」只进角色面板：先清掉可能残留的舞台请求，否则下一帧 CharacterCollection
    // 会拿旧 nonce 再弹一次 CharacterStage，表现为「管理角色却进了角色舞台」。
    const offCollection = api.onDcOpenCollection(() => {
      setAboutOpen(false); // 先撤全屏遮罩，否则 view 变了也被盖住（v3.0.4 根因）
      setDcStageRequest(null);
      setView('characters');
    });
    // Bug 1：带角色 id 的舞台请求——切到角色面板并让面板自动打开该角色的 CharacterStage
    const offStage = api.onDcOpenStage((id) => {
      setAboutOpen(false);
      setView('characters');
      setDcStageRequest({ id, nonce: Date.now() });
    });
    const offChat = api.onDcOpenChat(async (chat) => {
      setAboutOpen(false);
      let name = chat.name || '';
      if (!name) {
        try {
          const list = await api.getChatList();
          const hit = list.find((x) => x.chat_type === chat.type && x.chat_id === chat.id);
          name = hit?.chat_name || hit?.name || chat.id;
        } catch {
          name = chat.id;
        }
      }
      onSelectChat({ chat_type: chat.type, chat_id: chat.id, name });
    });
    return () => {
      offCollection();
      offStage();
      offChat();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // AI 自动发朋友圈后弹 toast 提示
  useEffect(() => {
    if (typeof api.onMomentsAutoPosted !== 'function') return;
    const off = api.onMomentsAutoPosted((_e, data) => {
      const name = data?.roleName || t('moments.unknownAuthor');
      showToast(t('moment.postedTo', { name, count: data?.count || 0 }));
    });
    return off;
  }, []);

  // v2.3.88：上报主窗当前一级视图。朋友圈自动配图 / 配视频的状态提醒需要据此判断
  // 「用户此刻是否正停在朋友圈页」——在该页弹站内 Toast（有上下文），不在该页弹后台提醒卡片。
  // 视图切换即上报（含首帧），主进程侧还额外要求窗口真实可见才算「正在看」。
  useEffect(() => {
    if (typeof api.setActiveView !== 'function') return;
    api.setActiveView(view);
  }, [view]);

  const loadMembers = async (type: string, id: string): Promise<Role[]> => {
    if (type !== 'group') return [];
    const g = await api.getGroup(id);
    if (!g) return [];
    const ids = g.member_ids.split(',').map((s) => s.trim()).filter(Boolean);
    const all = await api.getRoles();
    return all.filter((r) => ids.includes(r.id));
  };

  const openChat = async (type: string, id: string, name: string) => {
    const members = await loadMembers(type, id);
    setSelected({ type, id, name, members });
    // 通知主进程当前聊天，供悬浮球判断「主动消息」是否计入未读
    api.setActiveChat(type, id);
  };

  const onSelectChat = (item: { chat_type: string; chat_id: string; name: string }) => {
    setView('chats');
    openChat(item.chat_type, item.chat_id, item.name);
  };

  // 从聊天列表中删除会话
  const onDeleteChat = async (item: { chat_type: string; chat_id: string }) => {
    await api.deleteChat(item.chat_type, item.chat_id);
    showToast(t('chat.toastChatDeleted'));
    if (selected && selected.id === item.chat_id) setSelected(null);
  };

  // 聊天窗口内删除会话
  const onChatDeleted = (chatId: string) => {
    if (selected && selected.id === chatId) setSelected(null);
  };

  // 群聊转为单聊后，重新以单聊打开
  const onConvertedToSingle = async (roleId: string) => {
    const r = await api.getRole(roleId);
    openChat('single', roleId, r?.name || t('chat.singleSub'));
  };

  // 群聊成员编辑后，刷新成员并重新打开
  const onGroupUpdated = async () => {
    if (selected && selected.type === 'group') {
      const members = await loadMembers('group', selected.id);
      setSelected((s) => (s ? { ...s, members } : s));
    }
  };

  const onStartChat = (role: Role) => {
    setView('chats');
    setSelected({ type: 'single', id: role.id, name: role.name, members: [] });
  };

  // 群聊创建后跳入；v2.3.111 需求 5：只勾 1 位成员时 GroupEditor 传回 singleRole → 进单聊
  const onGroupSaved = (singleRole?: Role) => {
    setShowGroup(false);
    if (singleRole) {
      setView('chats');
      setSelected({ type: 'single', id: singleRole.id, name: singleRole.name, members: [] });
      return;
    }
    api.getGroups().then((gs) => {
      const g = gs[0];
      if (g) openChat('group', g.group_id, g.group_name);
    });
  };

  const onSent = useCallback(() => {}, []);

  const title = (() => {
    if (view === 'chats' && selected) return selected.name;
  if (view === 'contacts') return t('nav.contacts');
  if (view === 'characters') return t('nav.characters');
  if (view === 'compare') return t('nav.compare');
  if (view === 'settings') return t('nav.settings');
  if (view === 'moments') return t('nav.moments');
  if (view === 'diary') return t('nav.diary');
  if (view === 'library') return t('library.title');
  return t('app.name');
  })();

  return (
    <div
      className="app-root"
      onDragEnter={(e) => {
        if (!hasDragFiles(e)) return;
        e.preventDefault();
        dropDepth.current += 1;
        setDropActive(true);
      }}
      onDragOver={(e) => {
        if (!hasDragFiles(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDragLeave={() => {
        dropDepth.current -= 1;
        if (dropDepth.current <= 0) {
          dropDepth.current = 0;
          setDropActive(false);
        }
      }}
      onDrop={(e) => {
        dropDepth.current = 0;
        setDropActive(false);
        if (!e.dataTransfer?.files?.length) return;
        e.preventDefault();
        // 输入区（.composer）内部的下落由 ChatWindow 处理（添加待发图片），不做快速导入
        const target = e.target as HTMLElement | null;
        if (target?.closest?.('.composer, .mini-composer')) return;
        void handleQuickImport(e.dataTransfer.files);
      }}
    >
      {dropOverlayUi.shown && (
        <div className={`quick-import-overlay${dropOverlayUi.leaving ? ' leaving' : ''}`}>
          <div className="quick-import-card">📥 {t('quickimport.overlay')}</div>
        </div>
      )}
      <CustomTitleBar title={title} />
      <div className="app-shell">
        <Sidebar
          view={view}
          onChange={(v) => {
            if (v === 'settings') {
              // 侧栏正常进入设置：先清掉日记跳转信号，再退回设置主界面。
              setSettingsFocusTick(0);
              setSettingsNavTick((t) => t + 1);
            }
            setView(v);
          }}
          extra={
            view === 'chats' && sidebarCollapsed ? (
              <button
                className="sidebar-restore"
                data-custom-title={t('chats.expandSidebar')}
                onClick={() => setSidebarCollapsed(false)}
              >
                ›
              </button>
            ) : undefined
          }
        />
      {view === 'chats' && (
        <>
          {/* v3.0.55：侧边栏收起/弹出线性动画。始终挂载，仅由 .sidebar-pane 宽度
              0fr↔var(--list-width) 的 linear 过渡收放，避免条件卸载导致瞬跳；
              受全局动画三档总控（animControl.ts panel 组）控制。 */}
          <div className={`sidebar-pane${sidebarCollapsed ? ' collapsed' : ''}`}>
            <ChatList
              selectedId={selected?.id || null}
              onSelect={(it) => onSelectChat(it)}
              onNewGroup={() => setShowGroup(true)}
              onDelete={(it) => onDeleteChat(it)}
              onToggleCollapse={() => setSidebarCollapsed(true)}
            />
          </div>
          {selected ? (
            <ChatWindow
              key={`${selected.type}:${selected.id}`}
              chatType={selected.type}
              chatId={selected.id}
              name={selected.name}
              members={selected.members}
              onSent={onSent}
              onChatDeleted={onChatDeleted}
              onConvertedToSingle={onConvertedToSingle}
              onGroupUpdated={onGroupUpdated}
              onForked={(chat) => openChat(chat.chat_type, chat.chat_id, chat.name)}
            />
          ) : (
            <div className="main-pane">
              <div className="empty-state">
                <div style={{ fontSize: 40 }}>💬</div>
                <div>{t('app.emptyChat')}</div>
              </div>
            </div>
          )}
        </>
      )}

      {view === 'contacts' && <RoleList key={`roles-${importTick}`} onStartChat={onStartChat} />}
      {view === 'compare' && <ModelCompare />}
      {view === 'settings' && (
        <Settings
          onRerunWizard={() => { setView('chats'); setOnboardingDismissed(false); setShowOnboarding(true); }}
          // T04：重跑新手引导后一键直达小念对话（小念卡不存在时静默跳过）
          onOpenTutorChat={() => {
            setView('chats');
            api.getRole(TUTOR_ROLE_ID).then((r) => {
              if (r) openChat('single', TUTOR_ROLE_ID, r.name);
            });
          }}
          onAbout={() => setAboutOpen(true)}
          onGoToContacts={() => setView('contacts')}
          navResetTick={settingsNavTick}
          focusSelfRoleTick={settingsFocusTick}
        />
      )}
      {view === 'stats' && <StatsView />}
      {view === 'characters' && (
        <React.Suspense fallback={<div className="main-pane" />}>
          <CharacterCollection stageRequest={dcStageRequest} />
        </React.Suspense>
      )}
      {view === 'moments' && <MomentsView />}
      {view === 'diary' && (
        <DiaryView
          onGoToIdentitySettings={() => {
            setView('settings');
            setSettingsFocusTick((n) => n + 1);
          }}
        />
      )}
      {view === 'library' && (
        <Library
          key={`lib-${importTick}`}
          initialTab={libraryTab}
        />
      )}

      {/* v2.3.97：拖拽导入预检确认弹窗。
          用项目现成的 .modal-mask / .modal 类，因此自动继承统一的线性入场动画
          （index.css 的 maskFadeIn / popupLinearIn，且已在 animControl 的 theme 组登记）。 */}
      {preview && (
        <QuickImportPreviewModal
          state={preview}
          onImportOnly={onPreviewImportOnly}
          onImportAndEdit={onPreviewImportAndEdit}
          onClose={closePreview}
        />
      )}

      {/* v2.3.97：「导入并编辑」——预检已返回未落库的草稿，这里逐个交给对应编辑器。
          编辑器点保存才真正落库；点取消/叉号则这一项**完全不导入**。
          三种类型分流：角色卡→RoleEditor(initial) / 世界书→WorldBookEditor(wb) / 规则→RuleEditor(rule)；
          插件无编辑器，预检阶段就不给 draft，故不会走到这里。 */}
      {currentEdit?.draft?.role && (
        <RoleEditor
          initial={currentEdit.draft.role}
          onClose={onEditClosed}
          onSaved={onEditSaved}
        />
      )}
      {currentEdit?.draft?.worldBook && (
        <div className="modal-mask" onClick={onEditClosed}>
          <div className="modal" style={{ width: 640, maxWidth: '94vw' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <span>
                📖 {t('library.edit')} · {currentEdit.draft.worldBook.name || currentEdit.fileName}
              </span>
              <span className="modal-close" onClick={onEditClosed}>
                ×
              </span>
            </div>
            <div className="modal-body">
              <p className="qip-desc">{t('quickimport.preview.editHint')}</p>
              <WorldBookEditor
                wb={currentEdit.draft.worldBook}
                onClose={onEditClosed}
                onSaved={onEditSaved}
              />
            </div>
          </div>
        </div>
      )}
      {currentEdit?.draft?.rule && (
        <div className="modal-mask" onClick={onEditClosed}>
          <div className="modal" style={{ width: 560, maxWidth: '94vw' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <span>
                📝 {t('library.edit')} · {currentEdit.draft.rule.name || currentEdit.fileName}
              </span>
              <span className="modal-close" onClick={onEditClosed}>
                ×
              </span>
            </div>
            <div className="modal-body">
              <p className="qip-desc">{t('quickimport.preview.editHint')}</p>
              <RuleEditor
                rule={currentEdit.draft.rule}
                onClose={onEditClosed}
                onSaved={onEditSaved}
              />
            </div>
          </div>
        </div>
      )}

      {showGroup && (
        <GroupEditor onClose={() => setShowGroup(false)} onSaved={onGroupSaved} />
      )}
      {/* v2.3.111 需求 6：splashVisible 在 settings 到达后按动画组开关收敛——
          关掉「开屏欢迎语」时连一帧都不渲染（主进程 ?nosplash=1 是第一道，
          这里是渲染层第二道）；?nosplash=1 既有逻辑不受影响。 */}
      {showSplash && (settings ? isGroupEnabled(settings, 'splash') : true) && (
        <SplashScreen onDone={() => setShowSplash(false)} />
      )}
      {aboutOpen && <AboutModal onClose={() => setAboutOpen(false)} />}
      {showOnboarding && (
        <OnboardingWizard
          onDone={async () => {
            // v3.0.65：只有向导判定已有可用模型才会走到这里；无模型拦截与 3s 底部提示
            // 由向导常驻 ToastView 自行完成，不再由 App 代发 needModel 提示。
            setShowOnboarding(false);
            setOnboardingDismissed(true);
            await reloadSettings();
          }}
        />
      )}
      <ToastView toast={toast} />
      <DynamicCursor />
      <VideoBubble />
      <ErrorBubble />
      <QueueDock />
{/* v2.3.48：更新提醒弹窗（仅主窗；每版本只弹一次，设置中可永久关闭提醒） */}
      <UpdatePopup />
      {/* v2.3.90：新手引导（可跳过；与初始设置向导互斥，仅在「无人物卡」时出现）。
          v3.0.70：改为恒挂载 + show 控制 —— 组件内 useRetract 需要
          在 show=false 后仍挂载一帧（160ms）以播完缩回动画。 */}
      <TutorialOverlay
        show={tutorialEligible}
        onClose={() => setTutorialDismissed(true)}
        onGoToContacts={() => setView('contacts')}
      />
    </div>
    </div>
  );
}
