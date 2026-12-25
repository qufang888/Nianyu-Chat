import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, Fragment } from 'react';
import { useStoriesPanel } from '../hooks/useStoriesPanel';
import { CtxMenuPortal } from './CtxMenuPortal';
import { api } from '../ipc';
import { TUTOR_ROLE_ID } from '../builtinIds';
import { useI18n } from '../i18n/I18nContext';
import { useTheme } from '../theme/ThemeContext';
import type { ChatListItem, ChatMessage, ChatType, Role, SelfRole, UsageSource, WorldBook } from '../types';
// v3.0.38：小窗与主窗同口径的逐消息来源标识 + 三态单位（纯函数）
import { formatTokenCount, formatUsageBadge, nextTokenMode, usageSourceLabel, type TokenDisplayMode } from '../utils/tokenFormat';
// v3.0.30：微信式聊天时间显示统一纯函数（与主窗同口径，位置/视觉不变）
import { chatTimeThresholdMs, computeDateSeparators, formatClock, formatDateSeparatorParts, shouldShowTime } from '../utils/chatTime';
// v3.0.27：小窗图生视频与生视频弹窗共用同一受控参数组件
import VideoOptionsFields, { DEFAULT_VIDEO_OPTIONS, toVideoGenerateOptions, type VideoOptionsValue } from './VideoOptionsFields';

// 联网搜索结果项（后端 search:results 广播的结构，前端仅用于折叠展示）
interface SearchResultItem {
  title: string;
  url: string;
  snippet: string;
}
import { renderMarkdown } from '../utils/markdown';
import { filterSpeechText } from '../utils/speechScope';
// v2.3.112 F6：消息查找跳转补上统一闪动（与设置/聊天列表/记忆同一入口）
import { flashElement } from '../utils/flash';
// v3.0.54：抽屉内嵌的 ChatModelPicker 等二级面板先线性缩入，收完后再收抽屉
import { closeNestedPopupsSequentially } from '../utils/popupCloseChain';
// v2.3.90：菜单/抽屉缩入（关闭）动画通用 Hook
import { useRetract } from '../hooks/useRetract';
import { useMenuRelocate } from '../hooks/useMenuRelocate';
import { CustomTitleBar } from './CustomTitleBar';
import DynamicCursor from '../cursor/DynamicCursor';
import { CURSOR_FORCE_HIDE_EVENT, GATE_CLASS, NATIVE_HIDDEN_CLASS } from '../cursor/types';
import { applyCursorNeverBlankGuard, clearAllNativeSuppression } from '../cursor/nativeCursorGuard';
import ErrorBubble from './ErrorBubble';
import { AvatarImg } from './ChatList';
import { playSoundSync } from '../utils/sound';
import { NodeBanner } from './NodeBanner';
import CustomScrollArea from './CustomScrollArea';
import { GroupEditor } from './GroupEditor';
import { ChatModelPicker } from './ChatModelPicker';

// 拖拽添加接受的图片扩展名（v2.3.51）：与主进程 dialog:pickImage 的过滤器保持一致
const IMAGE_FILE_EXT_RE = /\.(png|jpe?g|gif|webp|bmp)$/i;
import { useToast, ToastView } from './Toast';
import { SceneImageStatusBar, useSceneImageStatus } from './SceneImageStatusBar';
import SelectMenu from './SelectMenu';
import { ReasoningBlock } from './ReasoningBlock';
import RandomEventModal, { RandomEventData } from './RandomEventModal';
import PendingImageThumb from './PendingImageThumb';
import ImageGrid from './ImageGrid';
import { MomentsView } from './MomentsView';
import { EVENT_COOLDOWN_MS, EVENT_TRIGGER_THRESHOLD } from '../eventThemes';
import { getEventStore, setEventStore } from '../utils/eventStore';
import { setIdleActivity } from '../utils/idleTimerStore';

// v2.3.94 需求 11：陪伴时长计时（小窗与主窗共用同一套模块级逻辑；
// 两边只上报增量、由主进程累加，故同key 同时计时是相加而非互相覆盖）
import { startCompanionTimer } from '../utils/companionTimer';
import { applyAnimControl } from '../utils/animControl';
import { resolveWantStream, resolveStreamInfo, persistStreamToggle, type StreamPref } from '../utils/chatStream';
import { usePseudoReveal, markPseudoPending, isPseudoPending, clearPseudoPending } from '../utils/pseudoStream';
import { createStickToBottom, isNearBottom, type StickToBottom } from '../utils/stickToBottom';
import { clampPseudoSpeed, PSEUDO_QUEUE } from '../types';
import { useVoiceInput } from '../hooks/useVoiceInput';
import { ClearChatModal } from './ClearChatModal';
import { MessageSearch } from './MessageSearch';
import { BondPanel } from './BondPanel';
import { TranslateModal } from './TranslateModal';
// v2.3.102 需求 1：小窗复用主窗的「打断后重发」锚点判定，避免两份逻辑分叉（单向依赖，无循环引用）
// v2.3.110 需求 2：原同时复用的 ENTER_BATCH / ENTER_STAGGER_MS 已随入场动画删除。
import { computeInterruptedAnchorId } from './ChatWindow';
// v2.3.108：原 dominantColor 取色染色子系统已随 liquid 主题删除而整体移除（v2.3.101-105 功能）。

// 快捷聊天小窗（独立无边框窗口，#mini 路由渲染）
// 交互逻辑与 ChatWindow 主界面保持一致：图片发送/预览、语音输入、TTS、回到底部、重发、@提及、群聊转单聊提示等。
export const MiniChat: React.FC = () => {
  const { t } = useI18n();
  const { settings, reloadSettings } = useTheme();
  // v3.0.30：聊天时间分组阈值来自 settings，改动后立即重算
  const chatTimeThreshold = chatTimeThresholdMs(settings?.chatTimeGroupMinutes);
  // v3.0.21：覆盖门控回调挂载时捕获了旧 settings，用 ref 始终保持最新动态光标开关值。
  const cursorEnabledRef = useRef(!!settings?.customCursor?.enabled);
  cursorEnabledRef.current = !!settings?.customCursor?.enabled;
  // v3.0.22：与 App.tsx 同款门控——拖球导致 covered 电平跳变时，用 dragging 门保持压制层常驻。
  const coveredRef = useRef(false);
  const ballDraggingRef = useRef(false);
  function syncNativeCursorHidden(): void {
    if (cursorEnabledRef.current && (coveredRef.current || ballDraggingRef.current)) {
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
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings?.customCursor?.enabled]);

  // v3.0.23：小窗隐藏 / 重新显示、失焦时的最后一道防线（与主窗同款）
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
  const [chats, setChats] = useState<ChatListItem[]>([]);
  const [current, setCurrent] = useState<ChatListItem | null>(null);
  // T03：小念会话（单聊 + 内置小念角色 id）隐藏其不可用的工具入口（后端同步拦截）
  const isTutor = current?.chat_type === 'single' && current?.chat_id === TUTOR_ROLE_ID;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [streamingMsgs, setStreamingMsgs] = useState<Record<string, ChatMessage>>({});
  const [input, setInput] = useState('');

  // v3.0.27：小窗图生视频参数（与生视频弹窗口径一致）
  const [videoOpts, setVideoOpts] = useState<VideoOptionsValue>({ ...DEFAULT_VIDEO_OPTIONS });
  const [sending, setSending] = useState(false);
  // 请求限速（QPS）预排队状态
  const [queue, setQueue] = useState<{ waitMs: number; startedAt: number } | null>(null);
  const [queueLeft, setQueueLeft] = useState(0);
  // 语音转文字：识别文本送入输入框（不自动发送），由用户手动发送
  const voice = useVoiceInput(
    (text) => {
      setInput((prev) => (prev && !prev.endsWith(' ') && !prev.endsWith('\n') ? prev + ' ' : prev) + text);
      setTimeout(() => inputRef.current?.focus(), 0);
    },
    (msg) => showToast(t('chat.voiceFailed', { msg }))
  );
  const [pendingImages, setPendingImages] = useState<string[]>([]);
  const [preview, setPreview] = useState<string | null>(null);
  // v2.3.94 需求 10：只存原文 + 发言人；译文/朗读/段落删除状态全在共享组件 TranslateModal 内
  // （与小窗外的另一处实现是同一份代码，能力天然一致）。
  const [translateModal, setTranslateModal] = useState<{ source: string; senderName?: string } | null>(null);
  const [genOpen, setGenOpen] = useState(false);
  const [genText, setGenText] = useState('');
  const [genLoading, setGenLoading] = useState(false);
  const [genTyping, setGenTyping] = useState(false); // 生图期间在聊天框显示「AI 正在回复」动画（与主界面一致，用户不会看到自己的生图指令）
  const [aiCompleteLoading, setAiCompleteLoading] = useState(false); // AI 补全提示词中
  const [promptView, setPromptView] = useState<string | null>(null); // 查看提示词弹窗
  const [pinned, setPinned] = useState(true);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  // 首屏闸门：切会话首帧 showScrollBtn=false 且 gate=true，强制隐藏按钮，避免闪现
  const [scrollBtnGate, setScrollBtnGate] = useState(true);
  const scrollBtnGateRef = useRef(true);
  const initialScrollPhaseRef = useRef(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [clearOpen, setClearOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // v2.3.90：抽屉关闭时先播缩入（向左滑出 + 遮罩淡出）再卸载
  const drawer = useRetract(drawerOpen ? true : null);
  // v3.0.54：关闭抽屉前先让内部的 ChatModelPicker 等 portal 子面板收完
  const closeDrawer = () => closeNestedPopupsSequentially(
    () => setDrawerOpen(false),
    document.querySelector('.mini-drawer')
  );
  const [momentsOpen, setMomentsOpen] = useState(false);
  // 消息查找（🔍）与关系值（💞）开关
  const [searchOpen, setSearchOpen] = useState(false);
  // 消息查找面板的弹出/收回动画（popupLinearIn / popupLinearOut），归「搜索面板弹出/收回」分组，受高级动画控制独立开关/调速
  const searchPanel = useRetract(searchOpen ? true : null, 160, 'search');
  const [bondOpen, setBondOpen] = useState(false);
  const [bondRoleId, setBondRoleId] = useState('');
  // 已结束的 streamId 集合，防止同一 AI 消息被重复追加（与 ChatWindow 一致）
  const doneStreamIds = useRef<Set<string>>(new Set());
  const seenSeqRef = useRef<Record<string, number>>({});
  // F1：群聊选人回复 —— 可见性 / 记忆开关 + 选人浮层状态
  const [needSpeaker, setNeedSpeaker] = useState<{ chatId: string; members: { id: string; name: string; avatar?: string }[] } | null>(null);
  // v2.3.94 P2-3：选取文字复制（镜像主窗 openSelectCopy / doCopySelected）
  const [selectCopyText, setSelectCopyText] = useState<string | null>(null);
  const selectCopyRef = useRef<HTMLTextAreaElement | null>(null);
  const [selectCopied, setSelectCopied] = useState(false);
  const openSelectCopy = (m: ChatMessage) => {
    setSelectCopyText(m.content || '');
    setSelectCopied(false);
  };
  const closeSelectCopy = () => {
    setSelectCopyText(null);
    setSelectCopied(false);
  };
  const doCopySelected = async () => {
    const ta = selectCopyRef.current;
    if (!ta) return;
    // 优先取用户手动选中的部分；没选则视为「全选」
    const picked = ta.value.substring(ta.selectionStart ?? 0, ta.selectionEnd ?? 0).trim();
    const text = picked || ta.value;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setSelectCopied(true);
      showToast(t('toast.copied'));
    } catch (e: any) {
      showToast(t('toast.copyFailed', { msg: e?.message || String(e) }), { error: true });
    }
  };
  const [replyVisible, setReplyVisible] = useState(true);
  const [replyToMemory, setReplyToMemory] = useState(true);
  // 角色/成员删除后的提示
  const [roleMissing, setRoleMissing] = useState(false);
  const [membersMissing, setMembersMissing] = useState(0);
  // 刷新 UI 计数器：自增可强制重建输入框并重新聚焦，用于修复「输入框无法输入」等偶发卡死
  const [refreshNonce] = useState(0);
  const [convertPrompt, setConvertPrompt] = useState(false);
  const [showGroupEditor, setShowGroupEditor] = useState(false);
  // 自我身份（用户自己的角色卡）：按会话覆盖
  const [selfRoles, setSelfRoles] = useState<SelfRole[]>([]);
  const { toast, showToast } = useToast();
  // v3.0.27：与生视频参数回退提示共用 video:done.warn（不新增 IPC）。
  useEffect(() => {
    const off = api.onVideoDone((_e, data) => {
      for (const code of data.warn || []) showToast(t(code));
    });
    return off;
  }, [showToast, t]);
  // v2.3.81：订阅异步场景生图三态（sceneImage:status）。小窗未打开任何会话时不订阅（enabled=false），
  // 避免空会话下无谓监听；其余逻辑与主界面共用同一个 hook，保证两端行为一致。
  const sceneImage = useSceneImageStatus(
    current?.chat_type || '',
    current?.chat_id || '',
    showToast,
    !!current
  );
  const [defaultSelfId, setDefaultSelfId] = useState('');
  const [selfRoleId, setSelfRoleId] = useState('default');
  // 本对话世界书（''=继承；'none'=不使用；其它=具体ID）
  const [worldBooks, setWorldBooks] = useState<WorldBook[]>([]);
  const [chatWorldBookId, setChatWorldBookId] = useState('');
  // 本对话独立开关：异步场景生图 / 联网搜索（与主界面共用同一份数据，经 settings:changed 同步）
  const [sceneImageOn, setSceneImageOn] = useState(false);
  const [webSearchOn, setWebSearchOn] = useState(false);
  const [searchStatus, setSearchStatus] = useState<'idle' | 'searching' | 'done' | 'failed'>('idle');
  // 联网搜索结果：按 streamId 分桶，每条 AI 回复独立拥有自己的折叠气泡（不在全聊共享一个气泡）
  const [searchResultsByStream, setSearchResultsByStream] = useState<Record<string, SearchResultItem[]>>({});
  const [expandedStreams, setExpandedStreams] = useState<Record<string, boolean>>({});
  // 检索在流式开始前完成，先把结果暂存为 pending；首个 stream:start 将其挂到对应消息的 streamId
  const pendingSearchRef = useRef<SearchResultItem[] | null>(null);
  // 已完成的 AI 消息 id -> streamId 映射，用于历史消息继续显示其搜索气泡
  const streamMsgIdRef = useRef<Record<string, string>>({});
  // v3.0.40：已删除「本轮已注入 Skill / 回复完成」状态条及其 replyKey 分桶状态（与主窗同构）。
  const autoMemoryRef = useRef(false);
  const [hideReasoning, setHideReasoning] = useState(true);
  // 伪流式输出（v2.3.34；v2.3.36 单一「动画速度」）：on=总开关，speed=动画速度/单字渐显时长（秒），触发间隔=speed/4 自动推导
  const [pseudoCfg, setPseudoCfg] = useState<{ on: boolean; speed: number }>({ on: false, speed: 0.8 });
  // 供回调（onDone / 非流式落库）读取最新值，避免闭包捕获旧值
  const pseudoRef = useRef(pseudoCfg);
  useEffect(() => { pseudoRef.current = pseudoCfg; }, [pseudoCfg]);
  const [enableStreaming, setEnableStreaming] = useState(false);
  // 流式生效值镜像（ref）：stream:done 事件回调闭包里判断「本次回复是否真实流式」——
  // 伪流式仅在非流式（生效值关闭）时打标逐字渐显；流式回复已实时输出，不打标
  const streamOnRef = useRef(true);
  useEffect(() => { streamOnRef.current = enableStreaming; }, [enableStreaming]);
  // 流式偏好的「来源」（model=模型独立设置 / global=跟随全局），用于按钮 tooltip
  const [streamPref, setStreamPref] = useState<StreamPref>({ on: false, source: 'global' });
  // 好感度变化提示（与主界面一致）
  const [affinityPop, setAffinityPop] = useState<string | null>(null);
  // 自适应故事线：开关 / 节点列表 / 侧栏（与主界面同步）
  const [storyOn, setStoryOn] = useState(false);
  const [storyNodes, setStoryNodes] = useState<{ id: number; msg_id: number; title: string; timestamp: string }[]>([]);
  // 剧情节点侧栏的 showStories / storiesRef / 垂直拖动 统一由 useStoriesPanel 管理（见 editingNodeId 之后）
  // 节点横幅 / 内联改名 / 分叉（v2.3.37）
  const [nodeBanner, setNodeBanner] = useState<{ title: string; subtitle?: string } | null>(null);
  const [editingNodeId, setEditingNodeId] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [forking, setForking] = useState(false);
  const storiesApi = useStoriesPanel(editingNodeId !== null, {
    initialTop: typeof settings?.storiesDockTop === 'number' ? settings.storiesDockTop : undefined,
    onCommitTop: (top) => {
      api.saveSettings({ storiesDockTop: top }).catch(() => {});
    },
  });
  const {
    open: showStories,
    setOpen: setShowStories,
    top: storiesTop,
    bottom: storiesBottom,
    dragging: storiesDragging,
    storiesRef,
    onTabEnter,
    onPanelEnter,
    onWrapperLeave,
    onWrapperEnter,
    onTabPointerDown,
  } = storiesApi;

  // v3.0.1-beta.11：删除 beta.8 的「[settings?.storiesDockTop] effect → restoreTop」回灌，
  // 与主窗统一为「initialTop 同步传入 + Hook 内 useLayoutEffect 在 paint 前补齐」。
  // 这样两窗恢复路径完全一致，且不存在渲染后再写 top 造成的二次跳位。
  useEffect(() => {
    if (!current) return;
    api.getStoryEnabled(current.chat_type, current.chat_id).then(setStoryOn);
    api.listStoryNodes(current.chat_type, current.chat_id).then(setStoryNodes);
  }, [current?.chat_type, current?.chat_id]);

  // ===== v2.3.94 需求 11：陪伴时长计时（小窗同步）=====
  // 与主窗 ChatWindow 完全同一套模块级逻辑：前台可见 + 有焦点才走 1s 心跳，
  // 切换会话/卸载即停表并结算。小窗与主窗是两个 BrowserWindow，
  // 两边都只上报增量、由主进程唯一累加，故同 key 同时计时是「相加」不会互相覆盖。
  useEffect(() => {
    if (!current) return;
    const stop = startCompanionTimer(current.chat_type, current.chat_id);
    return stop;
  }, [current?.chat_type, current?.chat_id]);
  const toggleStory = async () => {
    if (!current) return;
    const next = !storyOn;
    setStoryOn(next);
    await api.setStoryEnabled(current.chat_type, current.chat_id, next);
  };
  const markNode = async (msg: ChatMessage) => {
    if (!current) return;
    const title = (msg.content || '').replace(/\s+/g, ' ').trim().slice(0, 30) || t('chat.stories');
    await api.addStoryNode(current.chat_type, current.chat_id, msg.id, title);
    setStoryNodes(await api.listStoryNodes(current.chat_type, current.chat_id));
    showToast(t('chat.markNode'));
  };
  const gotoNode = async (node: { msg_id: number; title: string }) => {
    const el = document.querySelector(`[data-mid="${node.msg_id}"]`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    // 切换/跳转到剧情节点：弹出横幅展示节点名称（1s 弹入 → 3.5s 停留 → 渐隐 + 音效）
    setNodeBanner({ title: node.title, subtitle: t('chat.nodeBannerJump') });
  };
  const renameNode = async (id: number, title: string) => {
    await api.renameStoryNode(id, title);
    if (current) setStoryNodes(await api.listStoryNodes(current.chat_type, current.chat_id));
    setEditingNodeId(null);
    showToast(t('chat.nodeRenamed'));
    // 编辑结束：若鼠标已不在侧栏上，恢复自动收起（编辑期间移出被挂起，收起动作被延迟到此时）
    if (storiesRef.current && !storiesRef.current.matches(':hover')) setShowStories(false);
  };
  const forkFromNode = async (node: { id: number; title: string }) => {
    if (forking || !current) return;
    setForking(true);
    try {
      const chat = await api.forkChatFromNode(current.chat_type, current.chat_id, node.id);
      showToast(t('chat.forkOk', { name: chat.name }));
      setNodeBanner({ title: node.title, subtitle: t('chat.nodeBannerFork') });
      // 刷新会话列表并切换到新聊天（原聊天保持不变）
      const list = await api.getChatList();
      setChats(list);
      const hit = list.find((c) => c.chat_type === chat.chat_type && c.chat_id === chat.chat_id);
      setCurrent(hit || ({ chat_type: chat.chat_type, chat_id: chat.chat_id, name: chat.name } as ChatListItem));
    } catch (e: any) {
      showToast(t('chat.forkFail', { msg: e?.message || String(e) }), { error: true });
    } finally {
      setForking(false);
    }
  };
  // v2.3.94 P2-3：从此处开启新对话（fork）——镜像主窗 forkFromMessage
  const forkFromMessage = async (m: ChatMessage) => {
    if (forking || !current) return;
    // 流式占位气泡是负数 id，尚未落库，无法作为分叉点 —— 直接忽略并提示
    if ((m.id as number) < 0) {
      showToast(t('msg.forkFailStreaming'), { error: true });
      return;
    }
    setForking(true);
    try {
      const chat = await api.forkChatFromMessage(current.chat_type, current.chat_id, m.id);
      showToast(t('chat.forkOk', { name: chat.name }));
      // 刷新会话列表并切换到新聊天（原聊天保持不变）
      const list = await api.getChatList();
      setChats(list);
      const hit = list.find((c) => c.chat_type === chat.chat_type && c.chat_id === chat.chat_id);
      setCurrent(hit || ({ chat_type: chat.chat_type, chat_id: chat.chat_id, name: chat.name } as ChatListItem));
    } catch (e: any) {
      showToast(t('chat.forkFail', { msg: e?.message || String(e) }), { error: true });
    } finally {
      setForking(false);
    }
  };
  const removeNode = async (id: number) => {
    if (!current) return;
    await api.removeStoryNode(id);
    setStoryNodes(await api.listStoryNodes(current.chat_type, current.chat_id));
  };
  // 随机事件（与主界面一致，按 chatKey 隔离）
  const chatKey = current ? `${current.chat_type}:${current.chat_id}` : '';

  // ===== v2.3.101 消息气泡入场动画（已于 v2.3.110 需求 2 整体删除，与主窗同修）=====
  // 原 entering 批次 map / enterSnap 基线 / suppressEnterIdRef 流式收尾抑制已删净：
  // 用户明确要求删除动画（不是关闭），消息行现在直接显示，无任何入场派生逻辑。
  const [eventState, setEventState] = useState<RandomEventData | null>(() => (chatKey ? getEventStore(chatKey).event : null));
  const [eventLoading, setEventLoading] = useState(() => (chatKey ? getEventStore(chatKey).loading : false));
  const eventStateRef = useRef(eventState);
  const eventLoadingRef = useRef(eventLoading);
  eventStateRef.current = eventState;
  eventLoadingRef.current = eventLoading;
  const prevChatKeyRef = useRef(chatKey);
  // current 切换时保存旧 chat 状态，加载新 chat 状态
  useEffect(() => {
    if (prevChatKeyRef.current !== chatKey) {
      if (prevChatKeyRef.current) {
        setEventStore(prevChatKeyRef.current, { event: eventStateRef.current, loading: eventLoadingRef.current });
      }
      if (chatKey) {
        const saved = getEventStore(chatKey);
        // 清理失效的 loading 状态：只有 loading 没有 event → 视为无事件
        if (saved.loading && !saved.event) {
          setEventStore(chatKey, { event: null, loading: false });
          setEventState(null);
          setEventLoading(false);
        } else {
          setEventState(saved.event);
          setEventLoading(saved.loading);
        }
      } else {
        setEventState(null);
        setEventLoading(false);
      }
      prevChatKeyRef.current = chatKey;
    }
  }, [chatKey]);
  // 状态变化时同步到 store
  useEffect(() => {
    if (chatKey) setEventStore(chatKey, { event: eventState, loading: eventLoading });
  }, [chatKey, eventState, eventLoading]);
  const [enableRandomEvents, setEnableRandomEvents] = useState(true);
  // 用 ref 持有最新开关值，避免流式回调 onDone 闭包捕获旧值导致「关闭后仍然弹出」
  const enableRandomEventsRef = useRef(true);
  enableRandomEventsRef.current = enableRandomEvents;
  const [roleMood, setRoleMood] = useState(''); // 当前角色心情徽标（单聊）
  const lastEventRef = useRef(0);
  // 空闲主动回复：默认开启；idleSeconds 为静默多久后角色主动开口
  const [idleReplyOn, setIdleReplyOn] = useState(true);
  const [groupAutoChain, setGroupAutoChain] = useState(false);
  const [idleCountdown, setIdleCountdown] = useState(0);
  const idleSwitchActionRef = useRef<'pause' | 'reset' | 'continue'>('continue');
  const [nhppActive, setNhppActive] = useState(false); // NHPP 接管时经典主动消息开关置灰不可拨动
  // v2.3.93：主动消息「等你回复」状态（真源在主进程，本地仅用于提示 + 「我不回复」按钮）
  const [awaitingReply, setAwaitingReply] = useState(false);
  const awaitingReplyRef = useRef(false);
  // v2.3.94 P2-5：阈值累计期（reason:'counting'）的「已发 n/m 条」提示状态
  const [awaitingCount, setAwaitingCount] = useState<{ count: number; threshold: number } | null>(null);
  const [skippingAwaiting, setSkippingAwaiting] = useState(false); // 「我不回复」请求进行中（防连点）
  const lastActivityRef = useRef(Date.now()); // 最近一次用户操作时间
  const idleReplyOnRef = useRef(true);
  const idleSecondsRef = useRef(60);
  const sendingRef = useRef(false); // 与 setSending 同步，供轮询读取
  const streamingCountRef = useRef(0); // 当前进行中的流式数量
  const activeStreamsRef = useRef<Set<string>>(new Set());
  const messagesRef = useRef<ChatMessage[]>([]);
  const roleMissingRef = useRef(false);
  const membersMissingRef = useRef(0);

// 随机事件快捷主题见 ../eventThemes（主窗/小窗共用）
  // 语音、模型、头像、token
  const [voiceCfg, setVoiceCfg] = useState({ asr: false, tts: false, auto: false });
  const [speakingId, setSpeakingId] = useState<number | null>(null);
  // TTS 播放状态机（v2.3.44，与主窗一致）：speakingId=已加载音频的消息；ttsPlaying=播放中；ttsPaused=已暂停；ttsEnabled=全局总开关
  const [ttsPlaying, setTtsPlaying] = useState(false);
  const [ttsPaused, setTtsPaused] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const ttsEnabledRef = useRef(true);
  useEffect(() => { ttsEnabledRef.current = ttsEnabled; }, [ttsEnabled]);
  const [globalTokens, setGlobalTokens] = useState(0);
  // v3.0.38：与主窗同源的账本派生数据（三态单位 + 逐消息来源）
  const [tokenDisplayMode, setTokenDisplayMode] = useState<TokenDisplayMode>('exact');
  const [summaryByMessage, setSummaryByMessage] = useState<Record<number, number> | null>(null);
  const [usageByMessage, setUsageByMessage] = useState<Record<number, { source: UsageSource; tokens: number }>>({});
  const [avatarMap, setAvatarMap] = useState<Record<string, string>>({});
  const [showMention, setShowMention] = useState(false);
  const [failed, setFailed] = useState<{
    content: string;
    imagePaths: string[];
    phase: 'full' | 'ai';
    error: string;
    proactive?: boolean;
  } | null>(null);
  const [members, setMembers] = useState<Role[]>([]);
  // 观察者私密小窗标记：以 obs:<groupId>:<roleId> 打开时为 true，强制显示思维链
  const [observerPrivate, setObserverPrivate] = useState(false);
  const [chatBg, setChatBg] = useState<string | null>(null);
  // v2.3.108：原「背景取色染色」子系统已整体移除（v2.3.105 起 liquid 专属，
  // liquid 主题删除后不可达）。旧「has-chat-bg 玻璃滚动区类」随之退役。

  const audioRef = useRef<HTMLAudioElement | null>(null);
  // v2.3.44：卸载 / 切换聊天时停止播报并清空状态（避免音频跨聊天继续播放）
  useEffect(() => () => { audioRef.current?.pause(); }, []);

  // v2.3.x：小窗动态光标与悬浮球「单光标」协调（逻辑同主窗 App.tsx 的 onMainCursorWindow 订阅）。
  // 系统光标进入悬浮球某窗且恰落在小窗之上时立即门控隐藏小窗动态光标，避免双光标 / 光标被困小球窗。
  // v2.3.x：小窗动态光标与悬浮球「单光标」协调（逻辑同主窗 App.tsx，但订阅小窗专用通道）。
  // 系统光标进入悬浮球某窗且恰落在小窗之上时，主进程经 mini:cursor-window 推送 covered=true，
  // 这里立即给 body 加 cursor-gate-off 门控类（DynamicCursor 引擎据此忽略指针事件）+
  // 派发合成 mouseout（立即淡出、恢复原生光标），避免双光标 / 光标被困小球窗；covered=false
  // 时移除门控，鼠标再动即恢复显示。仅控制门控类，绝不触碰 DynamicCursor 自身的 cursor-hidden。
  useEffect(() => {
    if (!api?.onMiniCursorWindow && !api?.onBallDragging) return;
    const offCovered = api?.onMiniCursorWindow
      ? api.onMiniCursorWindow((covered: boolean) => {
          coveredRef.current = covered;
          syncNativeCursorHidden();
          if (covered) {
            document.body.classList.add('cursor-gate-off');
            document.dispatchEvent(new MouseEvent('mouseout'));
            // v3.0.23：mouseout 在引擎 inside=false 时会被忽略，必须无条件兜底隐藏字形
            document.dispatchEvent(new Event(CURSOR_FORCE_HIDE_EVENT));
          } else {
            document.body.classList.remove('cursor-gate-off');
          }
          applyCursorNeverBlankGuard(document, covered || ballDraggingRef.current);
        })
      : () => {};
    // v3.0.22：复用 ball:dragging 通道，整段拖拽常驻压制原生光标，避免 covered 电平跳变闪烁。
    const offDragging = api?.onBallDragging
      ? api.onBallDragging((dragging: boolean) => {
          ballDraggingRef.current = dragging;
          syncNativeCursorHidden();
          // v3.0.23：拖拽期 gate 与压制层成对升降，强制结束也不留半开态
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
  useEffect(() => {
    audioRef.current?.pause();
    audioRef.current = null;
    setSpeakingId(null);
    setTtsPlaying(false);
    setTtsPaused(false);
  }, [current?.chat_id]);
  const recentlySentRef = useRef(false);
  const lastSentRef = useRef<{ content: string; imagePaths: string[] }>({
    content: '',
    imagePaths: [],
  });
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const miniPrevChatIdRef = useRef<string | undefined>(undefined);
  // 群聊连续对话（与主界面 ChatWindow 一致）
  const [continuing, setContinuing] = useState(false);
  const [autoChat, setAutoChat] = useState(false);
  const [autoRound, setAutoRound] = useState(0);
  const autoRef = useRef(false);
  const pendingAutoChain = useRef(false); // 发消息后是否自动进入多轮接话（AI 主动续聊）

  // 载入会话列表并定位默认会话
  const loadChats = async () => {
    const list = await api.getChatList();
    setChats(list);
    if (!current && list.length > 0) {
      const def = settings?.miniWindow?.defaultChat || '';
      const hit = def
        ? list.find((c) => `${c.chat_type}:${c.chat_id}` === def)
        : undefined;
      setCurrent(hit || list[0]);
    }
  };

  // 拉取模型/头像/voice/全局token/自我身份等辅助数据（与 ChatWindow.load 对齐）
  const loadAux = async () => {
    const [roles, settings] = await Promise.all([api.getRoles(), api.getSettings()]);
    const avatars: Record<string, string> = {};
    for (const r of roles) {
      if (r.avatar_path) avatars[r.name] = r.avatar_path;
    }
    setAvatarMap(avatars);
    setTtsEnabled(settings.voice?.ttsEnabled !== false);
    setVoiceCfg({
      asr: !!(settings.voice?.asrBaseUrl && settings.voice?.asrApiKey),
      tts: !!(settings.voice?.ttsBaseUrl && settings.voice?.ttsApiKey),
      auto: !!(settings.voice?.ttsBaseUrl && settings.voice?.ttsApiKey) && !!settings.voice?.ttsAutoPlay,
    });
    setSelfRoles(settings.selfRoles || []);
    // 同步 body/html 背景与 shell 一致，填补原生窗口圆角与 CSS 圆角间的透明缝隙
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--color-bg').trim();
    if (bg) document.documentElement.style.background = bg;
    setDefaultSelfId(settings.currentSelfRoleId || '');
    autoMemoryRef.current = !!settings.enableAutoMemory;
    setHideReasoning(settings.hideReasoning !== false);
    setPseudoCfg({ on: settings.pseudoStreamEnabled === true, speed: clampPseudoSpeed(settings.pseudoStreamSpeed) });
    // 流式开关显示「生效值」：模型独立 streamEnabled 优先，否则全局 enableStreaming
    if (current) {
      resolveStreamInfo(current.chat_type, current.chat_id)
        .then((info) => {
          setEnableStreaming(info.on);
          setStreamPref(info);
        })
        .catch(() => {});
    } else setEnableStreaming(!!settings.enableStreaming);
    setEnableRandomEvents(settings.enableRandomEvents !== false);
    const globalOn = settings.idleEnabled !== false;
    const engine = settings.proactiveEngine || 'legacy';
    setNhppActive(engine === 'nhpp');
    // v2.3.28：头部开关为当前聊天的独立开关（经典 / NHPP 引擎通用——NHPP 调度同样遵守 chatIdleEnabled）
    const perChat = current ? (settings.chatIdleEnabled || {})[`${current.chat_type}:${current.chat_id}`] : undefined;
    const eff = globalOn && perChat !== false;
    setIdleReplyOn(eff);
    idleReplyOnRef.current = eff;
    // 随机模式初值取范围中点（后续以主进程广播的实际抽中间隔为准）
    idleSecondsRef.current =
      settings.idleTimingMode === 'random'
        ? Math.round(((settings.idleRandomMinSec ?? 60) + (settings.idleRandomMaxSec ?? 1800)) / 2)
        : settings.idleInterval || 600;
    idleSwitchActionRef.current = settings.idleSwitchAction || 'continue';
    setGroupAutoChain(settings.groupAutoChain !== false);
    // 加载聊天背景
    if (current) {
      const key = `${current.chat_type}:${current.chat_id}`;
      const bgPath = (settings.chatBackgrounds || {})[key];
      if (bgPath) {
        api.getImage(bgPath).then((src) => setChatBg(src));
      } else {
        setChatBg(null);
      }
    }
    api.listWorldBooks().then(setWorldBooks).catch(() => {});
  };

  // 应用主进程下发的初始/切换会话（含观察者私密小窗 obs:<groupId>:<roleId>）
  const applyInitialChat = async (
    data: { chatType: string; chatId: string; isObserverPrivate?: boolean } | null
  ) => {
    if (!data) return;
    let name = data.chatId;
    let avatar: string | undefined;
    const parts = data.chatId.split(':');
    if (data.isObserverPrivate && parts[0] === 'obs' && parts.length >= 3) {
      const role = await api.getRole(parts[parts.length - 1]);
      name = role?.name || parts[parts.length - 1];
      avatar = role?.avatar_path;
    } else if (data.chatType === 'single') {
      const role = await api.getRole(data.chatId);
      name = role?.name || data.chatId;
      avatar = role?.avatar_path;
    } else {
      const g = await api.getGroup(data.chatId);
      name = g?.group_name || data.chatId;
    }
    setCurrent({ chat_type: data.chatType as ChatType, chat_id: data.chatId, name, avatar_path: avatar || '', last_message: '', last_time: '' });
    setObserverPrivate(!!data.isObserverPrivate);
  };

  useEffect(() => {
    loadChats();
    loadAux();
    setPinned(settings?.miniWindow?.alwaysOnTop !== false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings]);

  // 小窗音效：首次挂载 + mini:switch + visibilitychange 配合判断
  // - 首次挂载（新窗口创建）→ miniPopup
  // - mini:switch 窗口已可见 → miniPopup（小窗已打开，点击打开按钮）
  // - mini:switch 窗口隐藏 → 设标志；visibilitychange→visible 时 miniPopup
  const pendingMiniPopup = useRef(false);
  const hasPlayedInit = useRef(false);
  useEffect(() => {
    if (!hasPlayedInit.current) {
      hasPlayedInit.current = true;
      playSoundSync('miniPopup');
    }
  }, []);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible' && pendingMiniPopup.current) {
        pendingMiniPopup.current = false;
        playSoundSync('miniPopup');
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // 启动时消费主进程下发的初始会话（观察者私密小窗），并监听后续切换
  useEffect(() => {
    api.miniGetInitial().then((d) => { if (d) applyInitialChat(d); }).catch(() => {});
    const off = api.onMiniSwitch((_e, data) => {
      if (data) {
        if (document.visibilityState === 'visible') {
          // 不再播放刷新完毕提示音
        } else {
          pendingMiniPopup.current = true;
        }
        applyInitialChat(data);
      }
    });
    return off;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 窗口获得焦点时刷新（主窗产生的新消息同步进来）
  useEffect(() => {
    const onFocus = () => {
      loadChats();
      if (current) loadMessages(current);
      reloadSettings();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  // 闲置 5 分钟半透明；有交互恢复
  useEffect(() => {
    // v2.3.121：本地镜像当前是否已不透明。原先每次 mousemove（含拖标题栏）都发一次
    // mini:setOpacity invoke → 主进程一次原生 setOpacity（比 setPosition 更重的分层窗操作），
    // 叠加拖动时的 setPosition 造成小窗拖动卡顿。现已不透明时不再发 IPC。
    let opacityFull = true;
    const reset = () => {
      if (!opacityFull) { api.miniSetOpacity(1); opacityFull = true; }
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      idleTimerRef.current = setTimeout(() => { api.miniSetOpacity(0.8); opacityFull = false; }, 5 * 60 * 1000);
    };
    reset();
    window.addEventListener('mousemove', reset);
    window.addEventListener('keydown', reset);
    return () => {
      window.removeEventListener('mousemove', reset);
      window.removeEventListener('keydown', reset);
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, []);

  const loadMessages = async (c: ChatListItem) => {
    const all = await api.getMessages(c.chat_type, c.chat_id);
    setMessages(all.slice(-10)); // 只保留最近 10 条
  };

  // 群聊成员（用于 @ 提及与转单聊）
  const loadMembers = async (c: ChatListItem) => {
    if (c.chat_type !== 'group') {
      setMembers([]);
      return;
    }
    const g = await api.getGroup(c.chat_id);
    if (!g) {
      setMembers([]);
      return;
    }
    const ids = g.member_ids.split(',').map((s) => s.trim()).filter(Boolean);
    const all = await api.getRoles();
    setMembers(all.filter((r) => ids.includes(r.id)));
  };

  useEffect(() => {
    if (current) {
      loadMessages(current).then(() => {
        const el = scrollRef.current;
        if (el) {
          el.scrollTop = el.scrollHeight;
        }
      });
      loadMembers(current);
      setStreamingMsgs({});
      setRoleMissing(false);
      setMembersMissing(0);
      setConvertPrompt(false);
      setFailed(null);
      doneStreamIds.current.clear();
      seenSeqRef.current = {};
      // 切换会话时终止自动接话
      autoRef.current = false;
      pendingAutoChain.current = false;
      setAutoChat(false);
      setAutoRound(0);
      setContinuing(false);
      api.getGlobalTokens().then(setGlobalTokens);
      // 切会话首帧：重置闸门并强制隐藏按钮，避免闪现
      scrollBtnGateRef.current = true;
      setScrollBtnGate(true);
      setShowScrollBtn(false);
      initialScrollPhaseRef.current = true;
      // 检测角色/成员删除、群聊转单聊
      (async () => {
        if (current.chat_type === 'single') {
          const rid = await api.resolveRoleId(current.chat_type, current.chat_id);
          const r = await api.getRole(rid);
          setRoleMissing(!r);
          setRoleMood(r?.mood || '');
        } else if (current.chat_type === 'group') {
          const g = await api.getGroup(current.chat_id);
          const all = await api.getRoles();
          const existingIds = new Set(all.map((r) => r.id));
          if (g) {
            const ids = g.member_ids.split(',').map((s) => s.trim()).filter(Boolean);
            const missing = ids.filter((id) => !existingIds.has(id)).length;
            setMembersMissing(missing);
            const ignored = !!(g && g.ignoreConvert);
            const existingCount = ids.filter((id) => existingIds.has(id)).length;
            setConvertPrompt(existingCount === 1 && ids.length >= 1 && !ignored);
          }
        }
      })();
      // 载入自我身份列表与当前对话的身份覆盖
      (async () => {
        const s = await api.getSettings();
        const sRoles = s.selfRoles || [];
        setSelfRoles(sRoles);
        setDefaultSelfId(s.currentSelfRoleId || '');
        const key = `${current.chat_type}:${current.chat_id}`;
        setSelfRoleId(s.chatSelfRoles?.[key] ?? 'default');
        setChatWorldBookId(s.chatWorldBooks?.[key] ?? '');
        setSceneImageOn(!!s.autoSceneImageChats?.[key]);
        setWebSearchOn(!!s.webSearchChats?.[key]);
      })();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.chat_type, current?.chat_id]);

  // 闸门续期与解除：切会话首屏及消息条数变化时重新贴底并续期闸门，
  // 连续两帧确认稳定贴底后才解除，解除时按真实位置判定按钮显隐。
  useLayoutEffect(() => {
    if (!initialScrollPhaseRef.current) return;
    let cancelled = false;
    const stickToBottom = () => {
      const el = scrollRef.current;
      if (!el) return;
      el.scrollTop = el.scrollHeight;
    };
    scrollBtnGateRef.current = true;
    setScrollBtnGate(true);
    setShowScrollBtn(false);
    stickToBottom();
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      if (cancelled) return;
      stickToBottom();
      raf2 = requestAnimationFrame(() => {
        if (cancelled) return;
        stickToBottom();
        const el = scrollRef.current;
        scrollBtnGateRef.current = false;
        setScrollBtnGate(false);
        setShowScrollBtn(el ? !isNearBottom(el) : false);
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.chat_type, current?.chat_id, messages.length]);

  // v3.0.1-beta.4：粘底跟随器 —— 用户向上翻看历史时不再被强制拉回底部
  const stickRef = useRef<StickToBottom | null>(null);
  if (!stickRef.current) {
    stickRef.current = createStickToBottom(() => scrollRef.current);
  }

  // 滚动监听：显示/隐藏回到底部按钮
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      // 闸门期间强制隐藏按钮，避免切会话首帧闪现
      if (scrollBtnGateRef.current) return;
      const nearBottom = isNearBottom(el);
      setShowScrollBtn(!nearBottom);
      // 记录用户当前是否贴底：向上翻 → 停止跟随；滚回底部 → 恢复跟随
      stickRef.current?.onUserScroll();
    };
    el.addEventListener('scroll', onScroll);
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    // v3.0.1-beta.4：仅当用户本来就贴着底部时才跟随（否则回复期间无法上翻看历史）
    stickRef.current?.followOnContentChange();
  }, [messages, streamingMsgs]);

  const scrollToBottom = () => {
    // v3.0.1-beta.4：手动回底 → 恢复跟随
    stickRef.current?.resumeFollowing();
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  };

  // 流式事件（主进程广播到所有窗口）
  useEffect(() => {
    if (!current) return;
    const belongs = (streamId: string) => {
      // streamId = `${chatId}:${roleId}`，按最后一个 ':' 精确解析出 chatId 再比较，
      // 避免 chatId 互为字符串前缀时（如 "1" 与 "12"）回复串到无关聊天
      const sep = streamId.lastIndexOf(':');
      const sid = sep >= 0 ? streamId.slice(0, sep) : streamId;
      return sid === current.chat_id;
    };
    const onChunk = (_e: any, data: any) => {
      if (!belongs(data.streamId)) return;
      // 按 seq 去重：同一 chunk 被多个监听器/窗口重复处理时只追加一次
      if (typeof data.seq === 'number') {
        const last = seenSeqRef.current[data.streamId] || 0;
        if (data.seq <= last) return;
        seenSeqRef.current[data.streamId] = data.seq;
      }
      if (data.error) {
        setStreamingMsgs((prev) => {
          const copy = { ...prev };
          delete copy[data.streamId];
          return copy;
        });
        setFailed({
          content: lastSentRef.current.content,
          imagePaths: lastSentRef.current.imagePaths,
          phase: 'ai',
          error: String(data.error),
          proactive: !!data.proactive,
        });
        return;
      }
      setStreamingMsgs((prev) => {
        const existing = prev[data.streamId];
        if (!existing) return prev;
        return {
          ...prev,
          [data.streamId]: {
            ...existing,
            content: existing.content + (data.content || ''),
            reasoning: (existing.reasoning || '') + (data.reasoning || '') || undefined,
          },
        };
      });
    };
    const onStart = (_e: any, data: any) => {
      if (!belongs(data.streamId)) return;
      // 同一 streamId 可能被复用（继续对话/重发）：重置 seq 与完成标记，避免新一轮 chunk 被误丢弃
      delete seenSeqRef.current[data.streamId];
      doneStreamIds.current.delete(data.streamId);
      activeStreamsRef.current.add(data.streamId);
      streamingCountRef.current = activeStreamsRef.current.size;
      // 检索在流式开始前已完成：把暂存的搜索结果挂到本消息的 streamId（每条回复独立气泡）
      if (pendingSearchRef.current) {
        const payload = pendingSearchRef.current;
        pendingSearchRef.current = null;
        setSearchResultsByStream((prev) => ({ ...prev, [data.streamId]: payload }));
      }
      setStreamingMsgs((prev) => {
        if (prev[data.streamId]) return prev;
        return {
          ...prev,
          [data.streamId]: {
            id: -Date.now() - Math.floor(Math.random() * 100000),
            chat_type: current.chat_type,
            chat_id: current.chat_id,
            sender_type: 'ai',
            sender_name: data.roleName,
            content: '',
            image_path: null,
            token_used: 0,
            timestamp: new Date().toISOString(),
            streamId: data.streamId,
          } as any,
        };
      });
    };
    const onDone = (_e: any, data: any) => {
      if (!belongs(data.streamId)) return;
      let remaining = 0;
      activeStreamsRef.current.delete(data.streamId);
      streamingCountRef.current = activeStreamsRef.current.size;
      setStreamingMsgs((prev) => {
        const copy = { ...prev };
        delete copy[data.streamId];
        remaining = Object.keys(copy).length;
        return copy;
      });
      if (data.message && !doneStreamIds.current.has(data.streamId)) {
        doneStreamIds.current.add(data.streamId);
        // 记录 消息id -> streamId，让已完成的回复在历史中仍显示自己的搜索气泡
        if (data.message.id != null) streamMsgIdRef.current[String(data.message.id)] = data.streamId;
        // 伪流式打标（v2.3.36）：非流式回复也经 stream:done 广播整段到齐，此通道是非流式回复
        // 到达的唯一可靠路径——伪流式开启且当前流式生效值关闭时打标；打标与 setMessages 同帧，
        // 气泡挂载即从首字开始渐显。真实流式（streamOnRef=true）不打标，正文已实时输出。
        if (pseudoRef.current.on && !streamOnRef.current && data.message.sender_type === 'ai' && data.message.content) {
          markPseudoPending(`${data.message.chat_id}:${data.message.id}`);
        }
        // v2.3.110 需求 2：原 suppressEnterIdRef 流式收尾抑制已随入场动画删除。
        setMessages((prev) => {
          if (prev.find((m) => m.id === data.message.id)) return prev;
          return [...prev, data.message];
        });
        if (ttsEnabledRef.current && voiceCfg.auto && data.message.content) speak(data.message);
      }
      // 后台消息提醒：主窗/小窗均隐藏且软件在后台时，弹出 Steam 风格卡片
      // v3.0.1-beta.9 P2：silent（桌宠语句）不弹渲染端通知卡片（与主进程守卫互补）。
      if (data.message?.sender_type === 'ai' && data.message.content && !data.silent) {
        if (typeof api.notifyCard === 'function') {
          api.notifyCard({
            chatType: current.chat_type,
            chatId: current.chat_id,
            name: current.name,
            roleName: data.message.sender_name,
            content: data.message.content,
          }).catch(() => {});
        }
      }
      // 流式全部完成 → 自动提炼记忆（若开启）
      // v3.0.1-beta.9 P4：失败清理广播带 noMemory（本轮无新消息），不触发自动记忆轮次计数。
      if (remaining === 0 && !data.noMemory) maybeAutoMemory();
      // 注意：AI 主动续聊（maybeChain）由主进程 roundDone 广播触发，避免群聊串行时首个成员 done 即触发。
      // 一轮对话完成 → 按设置自动触发随机事件（仅发送消息的窗口触发）
      if (remaining === 0) {
        if (recentlySentRef.current) {
          recentlySentRef.current = false;
          maybeRandomEvent();
        }
      }
    };
    const offChunk = api.onStreamChunk(onChunk);
    const offStart = api.onStreamStart(onStart);
    const offDone = api.onStreamDone(onDone);
    // 整轮结束后由主进程广播 stream:roundDone 触发 AI 主动续聊,避免群聊串行时首个 done 即误触发
    const offRoundDone = api.onStreamRoundDone((data) => {
      if (!data || !current || data.chatId !== current.chat_id) return;
      if (pendingAutoChain.current) {
        pendingAutoChain.current = false;
        setTimeout(() => maybeChain(), 250);
      }
    });
    const offUser = api.onStreamUser((_e, data) => {
      if (!data || !current || data.chat_id !== current.chat_id) return;
      setMessages((prev) => {
        if (prev.find((m) => m.id === data.id)) return prev;
        return [...prev, data];
      });
    });
    const offEvent = api.onEventChosen((_e, data) => {
      if (!data || !current || data.chatId !== current.chat_id) return;
      setEventState(null);
      setEventLoading(false);
      if (data.message) {
        setMessages((prev) => {
          if (prev.find((m) => m.id === data.message.id)) return prev;
          return [...prev, data.message];
        });
      }
    });
    const offIdle = api.onIdleActivity((_e, data) => {
      if (data && current) {
        const curKey = `${current.chat_type}:${current.chat_id}`;
        if (data.chatKey === curKey) {
          const ts = data.timestamp || Date.now();
          setIdleActivity(curKey, ts);
          lastActivityRef.current = ts;
          // 随机模式：主进程随广播下发本聊天下一次触发间隔，倒计时据此显示
          if (typeof data.intervalMs === 'number' && data.intervalMs > 0) {
            idleSecondsRef.current = Math.round(data.intervalMs / 1000);
          }
          // 立即刷新倒计时显示，避免等下次 setInterval 造成短暂不一致
          const total = (idleSecondsRef.current || 600) * 1000;
          setIdleCountdown(Math.ceil(total / 1000));
        }
      }
    });
    // v2.3.93：等待回复状态同步 —— 主进程是唯一真源（主窗/小窗/别的窗口解除都会广播过来）
    const offAwaiting = api.onAwaitingReply((_e, data) => {
      if (!data || !current) return;
      const curKey = `${current.chat_type}:${current.chat_id}`;
      if (data.chatKey !== curKey) return;
      // v2.3.94 P2-5：阈值累计期广播 reason:'counting'，记录「已发 n/m 条」，此时尚未进入等待态
      if (data.reason === 'counting') {
        const d = data as typeof data & { count?: number; threshold?: number };
        setAwaitingCount({ count: d.count ?? 0, threshold: d.threshold ?? 0 });
        return;
      }
      setAwaitingCount(null);
      const on = data.awaiting === true;
      awaitingReplyRef.current = on;
      setAwaitingReply(on);
    });
    // F1：群聊选人回复 —— 主进程广播「请选择下一位发言者」，弹出选人浮层
    const offNeedSpeaker = api.onNeedSpeaker((data) => {
      if (!data || !current || data.chatId !== current.chat_id) return;
      setNeedSpeaker(data);
    });
    return () => {
      offChunk();
      offStart();
      offDone();
      offRoundDone();
      offUser();
      offEvent();
      offIdle();
      offAwaiting();
      offNeedSpeaker();
    };
  }, [current]);

  // 心情实时同步：AI 判定或事件选择后，主进程广播 role:mood，两窗口同步刷新
  useEffect(() => {
    const off = api.onRoleMood((_e, d) => {
      if (d && current && d.chatId === current.chat_id && current.chat_type === 'single') {
        setRoleMood(d.mood || '');
      }
    });
    return off;
  }, [current]);

  // 设置变更广播同步：主窗与小窗的世界书/身份/开关保持一致
  useEffect(() => {
    const off = api.onSettingsChanged(async (_e, patch: Record<string, any>) => {
      if (!patch || !current) return;
      // 统一从最新 settings 重派生所有本地开关与样式（含 groupAutoChain / enableStreaming），杜绝字段遗漏
      const settings = await api.getSettings();
      const key = `${current.chat_type}:${current.chat_id}`;
      // 主题与 CSS 变量（圆角/气泡透明度/字体/主题/动效）与主界面一致
      document.documentElement.setAttribute('data-theme', settings.theme || 'galaxy');
      // v2.3.122：毛玻璃效果开关全局同步（与主窗 ThemeContext 的 data-glass 一致）
      if (settings.glassEffect) document.documentElement.setAttribute('data-glass', 'on');
      else document.documentElement.removeAttribute('data-glass');
      const root = document.documentElement;
      const ui = Number(settings.uiRadius);
      if (Number.isFinite(ui) && ui >= 0) {
        root.style.setProperty('--radius', `${ui}px`);
        root.style.setProperty('--radius-sm', `${Math.max(2, Math.round(ui * 0.6))}px`);
      }
      const bubble = Number(settings.bubbleRadius);
      if (Number.isFinite(bubble) && bubble >= 0) root.style.setProperty('--bubble-radius', `${bubble}px`);
      const bo = Number(settings.bubbleOpacity);
      root.style.setProperty('--bubble-opacity', bo >= 50 && bo <= 100 ? String(bo / 100) : '1');
      const fs = Number(settings.fontSize);
      if (Number.isFinite(fs) && fs > 0) {
        root.style.setProperty('--font-size', `${fs}px`);
        root.style.setProperty('--font-scale', String(fs / 14));
      }
      const FONT_FAMILIES: Record<string, string> = {
        system: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
        serif: 'Georgia, "Noto Serif SC", "Source Han Serif SC", serif',
        round: '"M PLUS Rounded 1c", "PingFang SC", "Microsoft YaHei UI", sans-serif',
        mono: '"JetBrains Mono", "Source Code Pro", "Fira Code", Consolas, monospace',
        cjk: '"Noto Sans SC", "Source Han Sans SC", "PingFang SC", "Microsoft YaHei UI", sans-serif',
      };
      const ff = FONT_FAMILIES[settings.fontFamily] || FONT_FAMILIES.system;
      if (ff) root.style.setProperty('--font-family', ff);
      // 高级动画控制（v2.3.90）：总控 / 单控互斥。小窗是独立 document，
      // 有自己的 <html>，故必须对自己的 document 调用（主窗口 ThemeContext 只管主窗）。
      applyAnimControl(document, settings, 'main');
      // v2.3.108：原 liquid「背景流动」开关的小窗同步（data-liquid-flow 重挂）已随
      // liquid 主题整体删除而移除。
      // 全局开关统一重派生
      setHideReasoning(settings.hideReasoning !== false);
      // v2.3.44：全局 TTS 开关（主窗/设置页切换后小窗立即同步）
      setTtsEnabled(settings.voice?.ttsEnabled !== false);
    setPseudoCfg({ on: settings.pseudoStreamEnabled === true, speed: clampPseudoSpeed(settings.pseudoStreamSpeed) });
      // 流式开关显示「生效值」：模型独立 streamEnabled 优先，否则全局 enableStreaming
      const [kt, kc] = key.split(':');
      resolveStreamInfo(kt, kc)
        .then((info) => {
          setEnableStreaming(info.on);
          setStreamPref(info);
        })
        .catch(() => {});
      autoMemoryRef.current = !!settings.enableAutoMemory;
      setEnableRandomEvents(settings.enableRandomEvents !== false);
      const globalOn = settings.idleEnabled !== false;
      const engine = settings.proactiveEngine || 'legacy';
      setNhppActive(engine === 'nhpp');
      // v2.3.28：显示态 = 全局开关 × 当前聊天独立开关（经典 / NHPP 通用）
      const perChat = (settings.chatIdleEnabled || {})[key];
      const eff = globalOn && perChat !== false;
      setIdleReplyOn(eff);
      idleReplyOnRef.current = eff;
      // 随机模式初值取范围中点（后续以主进程广播的实际抽中间隔为准）
      idleSecondsRef.current =
        settings.idleTimingMode === 'random'
          ? Math.round(((settings.idleRandomMinSec ?? 60) + (settings.idleRandomMaxSec ?? 1800)) / 2)
          : settings.idleInterval || 600;
      idleSwitchActionRef.current = settings.idleSwitchAction || 'continue';
      setGroupAutoChain(settings.groupAutoChain !== false);
      setVoiceCfg({
        asr: !!(settings.voice?.asrBaseUrl && settings.voice?.asrApiKey),
        tts: !!(settings.voice?.ttsBaseUrl && settings.voice?.ttsApiKey),
        auto: !!(settings.voice?.ttsBaseUrl && settings.voice?.ttsApiKey) && !!settings.voice?.ttsAutoPlay,
      });
      // 按聊天覆盖的设置
      setChatWorldBookId((settings.chatWorldBooks || {})[key] ?? '');
      setSceneImageOn(!!(settings.autoSceneImageChats || {})[key]);
      setWebSearchOn(!!(settings.webSearchChats || {})[key]);
      setSelfRoleId((settings.chatSelfRoles || {})[key] ?? 'default');
      const bgPath = (settings.chatBackgrounds || {})[key];
      if (bgPath) {
        api.getImage(bgPath).then((src) => setChatBg(src));
      } else {
        setChatBg(null);
      }
    });
    return off;
  }, [current]);

  // 窗口间同步：自动接话 driver 事件
  useEffect(() => {
    const off = api.onAutoChatDriver((data) => {
      if (!current || data.chatId !== current.chat_id) return;
      if (data.action === 'start') {
        setAutoChat(true);
      } else if (data.action === 'round') {
        if (typeof data.round === 'number') setAutoRound(data.round);
      } else if (data.action === 'stop') {
        setAutoChat(false);
        setAutoRound(0);
        setContinuing(false);
        if (data.reason === 'forced') autoRef.current = false;
      }
    });
    return off;
  }, [current]);

  // 挂载即同步当前自动接话状态（小窗常晚于主窗开启，避免卡在非自动接话状态）
  useEffect(() => {
    if (!current) return;
    let alive = true;
    api.getAutoChatState(current.chat_id).then((s) => {
      if (alive && s?.active) {
        setAutoChat(true);
        setAutoRound(0);
      }
    }).catch(() => {});
    return () => { alive = false; };
  }, [current]);

  // 切换会话时上报当前聊天：主进程据此决定对哪个聊天触发主动消息，
  // 并用于悬浮球判断「用户正盯着该聊天」时不计入未读
  useEffect(() => {
    if (!current) return;
    api.setActiveChat(current.chat_type, current.chat_id);
  }, [current]);

  // 窗口间同步：消息变更（清空/撤回/回滚后重载）
  useEffect(() => {
    const off = api.onMessagesSync((data) => {
      if (!current || data.chatType !== current.chat_type || data.chatId !== current.chat_id) return;
      reloadMessages();
    });
    return off;
  }, [current]);

  // 窗口间同步：背景变更
  useEffect(() => {
    const off = api.onSettingsChanged(async (_e: any, patch: Record<string, any>) => {
      if (!patch || !current) return;
      if (patch.chatBackgrounds) {
        const settings = await api.getSettings();
        const key = `${current.chat_type}:${current.chat_id}`;
        const bgPath = (settings.chatBackgrounds || {})[key];
        if (bgPath) {
          api.getImage(bgPath).then((src) => setChatBg(src));
        } else {
          setChatBg(null);
        }
      }
    });
    return off;
  }, [current]);

  // 联网搜索状态：仅关心当前聊天，用于提示「搜索中…」
  useEffect(() => {
    if (!current) return;
    const off = api.onSearchStatus((_e, data: any) => {
      if (!data || data.chatType !== current.chat_type || data.chatId !== current.chat_id) return;
      if (data.status === 'searching') {
        setSearchStatus('searching');
      } else if (data.status === 'done') {
        setSearchStatus('done');
        setTimeout(() => setSearchStatus('idle'), 2500);
      } else if (data.status === 'failed') {
        setSearchStatus('failed');
        setTimeout(() => setSearchStatus('idle'), 2500);
      }
    });
    return off;
  }, [current]);

  // 联网搜索结果：仅关心当前聊天；按每条回复独立展示，切换对话时清空重置
  useEffect(() => {
    setSearchResultsByStream({});
    setExpandedStreams({});
    pendingSearchRef.current = null;
    streamMsgIdRef.current = {};
    if (!current) return;
    const off = api.onSearchResults((_e, data: any) => {
      if (!data || data.chatType !== current.chat_type || data.chatId !== current.chat_id) return;
      const incoming: SearchResultItem[] = Array.isArray(data.results) ? data.results : [];
      if (!incoming.length) return;
      // 暂存：检索在流式开始前完成，等首个 stream:start 再挂到对应消息，实现「每条回复独立气泡」
      pendingSearchRef.current = incoming;
    });
    return off;
  }, [current]);

  // 窗口间同步：故事线开关变更（一端开/关，另一端实时刷新）
  useEffect(() => {
    if (!current) return;
    const off = api.onStoryChanged(async (_e, data) => {
      if (data.chatType !== current.chat_type || data.chatId !== current.chat_id) return;
      setStoryOn(data.enabled);
      // v2.3.80：广播后重拉节点列表（原来只更新开关，导致回滚删了节点但面板仍显示旧的）
      setStoryNodes(await api.listStoryNodes(current.chat_type, current.chat_id));
      setEditingNodeId(null);
    });
    return off;
  }, [current]);

  // 清空发送失败状态（由 forceStopAutoChat / 新 driver claim 触发）
  useEffect(() => {
    if (!current) return;
    const off = api.onClearFailed((data) => {
      if (data.chatId === current.chat_id) setFailed(null);
    });
    return off;
  }, [current]);

  const maybeAutoMemory = () => {
    if (!autoMemoryRef.current || !current) return;
    api.extractMemories(current.chat_type, current.chat_id).catch(() => {});
  };

  // ===== 随机事件（与主界面一致） =====
  const triggerEvent = async (theme?: string) => {
    if (!current || eventLoading || eventState) return;
    setEventLoading(true);
    try {
      const ev = await api.randomEvent({ chatType: current.chat_type, chatId: current.chat_id, theme, window: 'mini' });
      if ('busy' in ev) {
        const win = (ev as any).window;
        if (win && win !== 'mini') showToast(t('chat.eventBusyAt', { window: t('chat.window' + win) }));
        return;
      }
      setEventState(ev);
    } catch (e: any) {
      showToast(e?.message === 'tutor_feature_disabled' ? t('chat.tutorFeatureOff') : t('toast.eventFail', { msg: e?.message || String(e) })); // T03 小念禁用随机事件
    } finally {
      setEventLoading(false);
    }
  };
  const chooseOption = async (opt: { text: string; affinity: number; mood: string }, auto = false) => {
    if (!eventState || !current) return;
    const ev = eventState;
    setEventState(null);
    try {
      const res = await api.chooseEvent({
        chatType: current.chat_type,
        chatId: current.chat_id,
        roleId: ev.roleId,
        change: opt.affinity,
        choiceText: opt.text,
        eventText: ev.event,
        mood: opt.mood,
      });
      const change = res.change >= 0 ? `+${res.change}` : `${res.change}`;
      const msg = t('chat.eventApplied', { change, name: res.roleName });
      if (auto) {
        showToast(msg + ' (' + t('chat.eventAutoSelected') + ')');
      } else {
        showToast(msg);
      }
      // 事件会影响角色情绪：刷新心情徽标
      const rid = current.chat_type === 'single'
        ? await api.resolveRoleId(current.chat_type, current.chat_id)
        : ev.roleId;
      const r = await api.getRole(rid);
      if (r) setRoleMood(r.mood || '');
      void api.eventClosed({ chatType: current.chat_type, chatId: current.chat_id });
      // 立即拉取最新消息，显示后端已写入的「好感/心情」系统消息
      api.getMessages(current.chat_type, current.chat_id).then(setMessages);
    } catch (e: any) {
      showToast(e?.message === 'tutor_feature_disabled' ? t('chat.tutorFeatureOff') : t('toast.eventFail', { msg: e?.message || String(e) })); // T03 小念禁用随机事件
    }
  };
  const maybeRandomEvent = () => {
    if (!enableRandomEventsRef.current || !current) return;
    if (eventState || eventLoading) return;
    const now = Date.now();
    if (now - lastEventRef.current < EVENT_COOLDOWN_MS) return;
    lastEventRef.current = now;
    if (Math.random() > EVENT_TRIGGER_THRESHOLD) return;
    triggerEvent();
  };

  const makePlaceholder = (roleName: string): ChatMessage => ({
    id: -Date.now() - Math.floor(Math.random() * 100000),
    chat_type: current?.chat_type as any,
    chat_id: current?.chat_id || '',
    sender_type: 'ai',
    sender_name: roleName,
    content: '',
    image_path: null,
    token_used: 0,
    timestamp: new Date().toISOString(),
  });

  const performSend = async (content: string, imagePaths: string[], phase: 'full' | 'ai') => {
    if (!current) return;
    // 用户插话：停止自动接话循环
    autoRef.current = false;
    setAutoChat(false);
    setSending(true);
    sendingRef.current = true;
    recentlySentRef.current = true;
    playSoundSync('messageSend');
    setFailed(null);
    lastSentRef.current = { content, imagePaths };
    // 发送消息即视为用户主动活动，重置空闲计时
    lastActivityRef.current = Date.now();
    if (current) {
      setIdleActivity(`${current.chat_type}:${current.chat_id}`, Date.now());
      api.sendIdleActivity(`${current.chat_type}:${current.chat_id}`);
    }
    doneStreamIds.current.clear();
    seenSeqRef.current = {};
    pendingSearchRef.current = null;
    let userSent = phase === 'ai';
    try {
      const s = await api.getSettings();
      // F1：群聊选人回复 —— 仅在群聊且开启开关时生效
      const selectReply = !!(s.groupSelectReply && current.chat_type === 'group');
      // 发送时实时解析「生效流式偏好」：模型独立 streamEnabled 优先，否则全局
      const wantStream = await resolveWantStream(current.chat_type, current.chat_id);
      if (wantStream && phase === 'full') {
        const { userMessage, members: streamMembers } = await api.startStream({
          chatType: current.chat_type,
          chatId: current.chat_id,
          content,
          imagePaths,
          visibleToGroup: replyVisible,
          toMemory: replyVisible ? replyToMemory : false,
        });
        setMessages((prev) => [...prev.slice(-9), userMessage]);
        const init: Record<string, ChatMessage> = {};
        for (const mb of streamMembers) init[mb.streamId] = makePlaceholder(mb.roleName);
        setStreamingMsgs((prev) => ({ ...prev, ...init }));
        // 选人回复：后端 handleSend 已提前返回并广播 needSpeaker，此处同步弹出选人浮层
        if (selectReply) {
          setNeedSpeaker({ chatId: current.chat_id, members: members.map((r) => ({ id: r.id, name: r.name, avatar: r.avatar_path })) });
        }
      } else {
        if (phase === 'full') {
          const userMessage = await api.sendUserMessage({
            chatType: current.chat_type,
            chatId: current.chat_id,
            content,
            imagePaths,
            visibleToGroup: replyVisible,
            toMemory: replyVisible ? replyToMemory : false,
          });
          setMessages((prev) => [...prev.slice(-9), userMessage]);
          userSent = true;
          // 选人回复：不自动生成 AI 回复，交由前端弹窗选择下一位发言者
          if (selectReply) {
            setNeedSpeaker({ chatId: current.chat_id, members: members.map((r) => ({ id: r.id, name: r.name, avatar: r.avatar_path })) });
            return;
          }
        }
        const res = await api.sendAIMessages({
          chatType: current.chat_type,
          chatId: current.chat_id,
          content,
          imagePaths,
        });
        setStreamingMsgs({});
        // 伪流式输出：非流式回复为整段到齐，逐条打标后由气泡逐字渐显
        if (pseudoRef.current.on) {
          for (const m of res.aiMessages) {
            if (m.sender_type === 'ai' && m.content) markPseudoPending(`${m.chat_id}:${m.id}`);
          }
        }
        setMessages((prev) => {
          const seen = new Set(prev.map((m) => m.id));
          const newMsgs = res.aiMessages.filter((m) => !seen.has(m.id));
          return [...prev, ...newMsgs];
        });
        // 好感度变化提示（与主界面一致）
        const changed = res.affinityChanges?.find((a) => a.change !== 0);
        if (changed) {
          const sign = changed.change > 0 ? '+' : '';
          setAffinityPop(t('chat.affinityPop', { change: `${sign}${changed.change}` }));
          setTimeout(() => setAffinityPop(null), 1500);
        }
        maybeAutoMemory();
        maybeRandomEvent();
      }
    } catch (e: any) {
      setStreamingMsgs({});
      setFailed({
        content,
        imagePaths,
        phase: userSent && !enableStreaming ? 'ai' : 'full',
        error: e?.message || String(e),
      });
    } finally {
      setSending(false);
      sendingRef.current = false;
    }
  };

  // 同步供空闲轮询读取的最新值
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // 窗口重新获得操作系统焦点时，若没有任何可编辑元素获焦（偶发焦点丢失导致无法输入），
  // 且当前没有随机事件遮罩，则把焦点还给输入框，无需靠发图片等方式手动恢复。
  useEffect(() => {
    const onFocus = () => {
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (document.querySelector('.event-overlay')) return;
      requestAnimationFrame(() => inputRef.current?.focus());
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  // 全局键盘安全网（与主窗一致）：敲键盘时焦点丢失则自动归还输入框
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.length > 1 && e.key !== 'Backspace' && e.key !== 'Delete' && e.key !== 'Enter') return;
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (!inputRef.current || inputRef.current.readOnly) return;
      if (document.querySelector('.modal-backdrop, .dialog-overlay, [role="dialog"]')) return;
      e.preventDefault();
      inputRef.current.focus();
      const fakeEvent = new KeyboardEvent('keydown', {
        key: e.key, code: e.code, keyCode: e.keyCode,
        bubbles: true, cancelable: true,
      });
      inputRef.current.dispatchEvent(fakeEvent);
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, []);

  // 随机事件弹窗关闭后，若当前无其他模态/遮罩打开，立即把焦点归还小窗输入框
  useEffect(() => {
    const onRestore = () => {
      if (document.querySelector('.modal-backdrop, .dialog-overlay, [role="dialog"], .event-overlay')) return;
      if (!inputRef.current || inputRef.current.readOnly) return;
      inputRef.current.focus();
    };
    window.addEventListener('nianyu:restore-focus', onRestore);
    return () => window.removeEventListener('nianyu:restore-focus', onRestore);
  }, []);
  useEffect(() => {
    roleMissingRef.current = roleMissing;
  }, [roleMissing]);
  useEffect(() => {
    membersMissingRef.current = membersMissing;
  }, [membersMissing]);

  // 主动消息计时基准：进入聊天时初始化/继承，计时与触发统一交给主进程。
  // 小窗同样受渲染进程定时器节流影响，触发交给主进程才能保证后台/托盘状态下按时送达。
  useEffect(() => {
    if (!current) return;
    const curKey = `${current.chat_type}:${current.chat_id}`;
    let cancelled = false;
    (async () => {
      let initTime: number;
      if (idleSwitchActionRef.current === 'reset') {
        initTime = Date.now();
        api.idleSet(curKey, initTime);
      } else {
        const saved = await api.idleGet(curKey);
        if (cancelled) return;
        if (saved != null) {
          // pause / continue：继承主进程权威值
          initTime = saved;
        } else {
          initTime = Date.now();
          api.idleSet(curKey, initTime);
        }
      }
      if (!cancelled) lastActivityRef.current = initTime;
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  // 主动消息倒计时：订阅主进程每秒广播的 elapsed，保证多窗口完全一致
  useEffect(() => {
    if (!current) return;
    const curKey = `${current.chat_type}:${current.chat_id}`;
    const offTick = api.onIdleTick((_e, payload) => {
      if (!idleReplyOnRef.current || document.visibilityState !== 'visible') {
        setIdleCountdown(0);
        return;
      }
      const elapsed = payload[curKey];
      const totalMs = (idleSecondsRef.current || 600) * 1000;
      if (elapsed === undefined) {
        setIdleCountdown(Math.ceil(totalMs / 1000));
        return;
      }
      const remaining = totalMs - elapsed;
      setIdleCountdown(remaining > 0 ? Math.ceil(remaining / 1000) : 0);
    });
    return offTick;
  }, [current]);

  // v2.3.93：进入/切换聊天时查询「主动消息是否正在等你回复」（主进程为唯一真源；
  // 开关 idleCooldownUntilReply 关闭时恒 false —— 那就不存在等待态、不显示提示）。
  useEffect(() => {
    if (!current) {
      awaitingReplyRef.current = false;
      setAwaitingReply(false);
      return;
    }
    let cancelled = false;
    (async () => {
      let on = false;
      try {
        on = (await api.isAwaitingReply(current.chat_type, current.chat_id)) === true;
      } catch {
        on = false;
      }
      if (cancelled) return;
      awaitingReplyRef.current = on;
      setAwaitingReply(on);
      setAwaitingCount(null);
    })();
    return () => {
      cancelled = true;
    };
  }, [current]);

  // v2.3.93：「我不回复」—— 与用户真的回复完全等价的解除（主进程同一清理入口）。
  // 乐观更新：先本地清提示并把倒计时刷回满格，失败则回滚并 toast。
  const skipAwaitingReply = useCallback(async () => {
    if (!current || skippingAwaiting || !awaitingReplyRef.current) return;
    const prev = awaitingReplyRef.current;
    setSkippingAwaiting(true);
    awaitingReplyRef.current = false;
    setAwaitingReply(false);
    try {
      const r = await api.skipAwaitingReply(current.chat_type, current.chat_id);
      if (!r?.ok) throw new Error('skip failed');
      // 主进程已重置基准并广播 idle:activity；本地同步基准让倒计时立刻显示满格
      const curKey = `${current.chat_type}:${current.chat_id}`;
      const ts = Date.now();
      lastActivityRef.current = ts;
      setIdleActivity(curKey, ts);
      setIdleCountdown(Math.ceil(idleSecondsRef.current || 600));
    } catch (e) {
      awaitingReplyRef.current = prev;
      setAwaitingReply(prev);
      showToast(t('chat.idleAwaitingSkipFailed'), { error: true });
      console.warn('[nianyu] mini skipAwaitingReply failed:', e);
    } finally {
      setSkippingAwaiting(false);
    }
  }, [current, skippingAwaiting, showToast, t]);

  const doSendMini = async () => {
    if (!current || roleMissing || (!input.trim() && pendingImages.length === 0) || sending) return;
    const content = input.trim();
    const imgs = pendingImages;
    setInput('');
    setPendingImages([]);
    // 群聊且开启「AI 主动续聊」：标记首轮完成后自动多轮接话
    pendingAutoChain.current =
      current.chat_type === 'group' && !!settings?.groupAutoChain;
    // 微信风格：所有选中图片合并为一条消息的图集（无绿色气泡），一次性发送
    await performSend(content, imgs, 'full');
    // 非流式：performSend 已 await 完整首轮，直接触发（流式由 onDone 触发）
    if (!enableStreaming && pendingAutoChain.current) {
      pendingAutoChain.current = false;
      maybeChain();
    }
  };

  const send = async () => {
    if (!current || roleMissing || (!input.trim() && pendingImages.length === 0) || sending) return;
    // 请求限速（QPS）：超限进入预排队，输入框保留文本、可编辑、倒计时后自动发送
    try {
      const modelId = await api.getChatModelId(current.chat_type, current.chat_id);
      if (modelId) {
        const info = await api.rateInfo(modelId);
        if (info.enabled && info.waitMs > 0) {
          setQueue({ waitMs: info.waitMs, startedAt: Date.now() });
          return;
        }
      }
    } catch {
      // 限速查询失败则按正常发送
    }
    await doSendMini();
  };

  // QPS 预排队倒计时：归零后清空队列并自动发送（使用当前输入框文本）
  useEffect(() => {
    if (!queue) return;
    const tick = () => {
      const left = queue.waitMs - (Date.now() - queue.startedAt);
      if (left <= 0) {
        setQueue(null);
        void doSendMini();
      } else {
        setQueueLeft(Math.ceil(left / 1000));
      }
    };
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [queue]);

  const resend = () => {
    if (!failed || sending) return;
    pendingAutoChain.current = false;
    // 主动消息失败：重试 = 重新触发一条主动消息（经 chats:proactive），
    // 不能走用户消息的 performSend —— 主动消息没有用户输入，拿空内容重生成必然失效。
    if (failed.proactive) {
      if (!current) return;
      setFailed(null);
      setSending(true);
      api
        .proactive({ chatType: current.chat_type, chatId: current.chat_id })
        .catch(() => {})
        .finally(() => setSending(false));
      return;
    }
    performSend(failed.content, failed.imagePaths, failed.phase);
  };

  // ===== 消息操作：快捷记忆 / 回滚 / 撤回 =====
  const handleQuickMemory = async (m: ChatMessage, text: string) => {
    if (!current) return;
    let roleId = '';
    if (current.chat_type === 'single') {
      roleId = current.chat_id.startsWith('obs:')
        ? current.chat_id.split(':').pop()!
        : current.chat_id;
    } else if (m.sender_type === 'ai') {
      const roles = await api.getRoles();
      const r = roles.find((x: Role) => x.name === m.sender_name);
      roleId = r?.id || '';
    }
    if (!roleId) return;
    await api.addQuickMemory({ roleId, content: text.trim().slice(0, 500) });
    showToast(t('msg.quickMemoryDone', { name: m.sender_name }));
  };

  // 生图：由主进程生成并落库（经 stream:user 广播同步到本窗）
  const doGenerate = async () => {
    if (!current) return;
    const prompt = genText.trim();
    if (!prompt) return;
    setGenLoading(true);
    setGenTyping(true);
    try {
      await api.generateImage(current.chat_type, current.chat_id, prompt);
      setGenOpen(false);
      setGenText('');
    } catch (e: any) {
      showToast(e?.message || t('chat.drawFailed'));
    } finally {
      setGenLoading(false);
      setGenTyping(false);
    }
  };

  // AI 自动补全提示词（生图）：把用户写的粗略想法交给默认模型扩展成完整提示词
  const doAutocomplete = async () => {
    if (!current) return;
    if (!genText.trim()) {
      showToast(t('chat.genNeedPrompt'));
      return;
    }
    setAiCompleteLoading(true);
    try {
      const r = await api.autocompletePrompt('image', genText);
      if (r.rateLimited) {
        showToast(t('chat.aiCompleteRateLimited'));
        return;
      }
      if (!r.ok || !r.prompt) {
        showToast(r.error || t('chat.aiCompleteFailed'));
        return;
      }
      setGenText(r.prompt);
    } catch (e: any) {
      showToast(e?.message || t('chat.aiCompleteFailed'));
    } finally {
      setAiCompleteLoading(false);
    }
  };

  // F1：群聊选人回复 —— 用户点击某成员，驱动该成员接话（可带可见性 / 记忆选项）
  const pickSpeaker = async (roleId: string) => {
    const data = needSpeaker;
    setNeedSpeaker(null);
    if (!data || !current) return;
    try {
      await api.groupContinue({
        chatId: current.chat_id,
        forceRoleId: roleId,
        visibleToGroup: replyVisible,
        toMemory: replyVisible ? replyToMemory : false,
      });
    } catch (e: any) {
      showToast(e?.message || t('chat.genNeedPrompt'));
    }
  };

  // F4：发图生图 / 生视频（取附图 + 输入框提示词，交给后端异步生成）
  const doGenerateFromImage = async (kind: 'image' | 'video') => {
    if (!current) return;
    const text = input.trim();
    if (!text) {
      showToast(t('chat.genNeedPrompt'));
      return;
    }
    if (pendingImages.length === 0) return;
    const img = pendingImages[0];
    setPendingImages([]);
    setInput('');
    setSending(true);
    try {
      const res = await api.generateImageFromImage(
        current.chat_type, current.chat_id, text, img, kind,
        kind === 'video' ? toVideoGenerateOptions(videoOpts) : undefined
      );
      if (!res || !res.ok) showToast(kind === 'video' ? t('chat.genVideoFailed') : t('chat.drawFailed'));
    } catch (e: any) {
      showToast(e?.message || (kind === 'video' ? t('chat.genVideoFailed') : t('chat.drawFailed')));
    } finally {
      setSending(false);
    }
  };

  // 手动把图片存进角色记忆（AI 不会自动保存图片记忆）
  const handleSaveImageMemory = async (m: ChatMessage) => {
    if (!current) return;
    const imgs = m.images && m.images.length ? m.images : m.image_path ? [m.image_path] : [];
    if (!imgs.length) return;
    let roleId = '';
    if (current.chat_type === 'single') {
      roleId = await api.resolveRoleId(current.chat_type, current.chat_id);
    } else if (m.sender_type === 'ai') {
      const r = members.find((x) => x.name === m.sender_name);
      roleId = r?.id || '';
    }
    if (!roleId) {
      showToast(t('chat.drawMemoryNoRole'));
      return;
    }
    await api.saveImageMemory({ roleId, imagePath: imgs[0] });
    showToast(t('chat.drawMemorySaved'));
  };
  // v2.3.63：删除消息（顶替旧「撤回」位置）——只删这条消息，不动记忆/朋友圈/剧情节点
  const handleDeleteMsg = async (msgId: number) => {
    if (!(await api.showConfirm!(t('msg.deleteMsgConfirm')))) return;
    await api.deleteMessageOnly(msgId);
    showToast(t('msg.deleteMsgDone'));
    setRoleMissing(false);
    reloadMessages();
    if (current) api.syncMessages({ chatType: current.chat_type, chatId: current.chat_id, action: 'deleted' });
  };

  // ===== v2.3.64：消息下方的三个 AI 操作（与主窗同构）=====
  // continue = AI 接着往下说一段；rewrite = 换个说法再写一个版本（保留原消息）；
  // replyForUser = 以用户身份代写一条回复，**只填进输入框不发送**
  const [aiActionBusy, setAiActionBusy] = useState(false);
  const doAiAction = async (action: 'continue' | 'rewrite' | 'replyForUser') => {
    if (aiActionBusy) return; // 防连点
    if (!current) return;
    setAiActionBusy(true);
    try {
      const res = await api.aiAction({ chatType: current.chat_type, chatId: current.chat_id, action });
      if (!res?.ok) {
        showToast(res?.error || t('msg.aiActionFail'), { error: true });
        return;
      }
      if (action === 'replyForUser') {
        // 覆盖输入框内容，光标置于末尾（用户可继续编辑后再手动发送）
        const text = res.content || '';
        setInput(text);
        try {
          const ta = inputRef.current;
          if (ta) {
            ta.focus();
            ta.setSelectionRange(text.length, text.length);
          }
        } catch { /* 某些环境不支持 setSelectionRange，忽略 */ }
        showToast(t('msg.aiReplyFilled'));
      } else {
        // 续写 / 重写：主进程已落库，重载即可看到新消息
        reloadMessages();
        showToast(t(action === 'continue' ? 'msg.aiContinueDone' : 'msg.aiRewriteDone'));
      }
    } catch (e: any) {
      showToast(e?.message || t('msg.aiActionFail'), { error: true });
    } finally {
      setAiActionBusy(false);
    }
  };

  // 末条消息是否为 AI 消息 —— 决定是否在其下方显示三图标（与主窗同规则）
  // v2.3.94 P2-4a：取最后一条 AI 消息 id；无 AI 消息则退回最后一条消息 id
  const lastAiMsg = [...messages].reverse().find((m) => m.sender_type === 'ai');
  const lastMsgId = lastAiMsg ? lastAiMsg.id : (messages.length > 0 ? messages[messages.length - 1].id : -1);

  // 清空当前聊天消息（可选是否连同自动记忆一起删除）
  const handleClearChat = async (withMemories: boolean) => {
    if (!current) return;
    setClearOpen(false);
    const res = await api.clearChatMessages(current.chat_type, current.chat_id, withMemories);
    showToast(
      withMemories
        ? t('chat.clearMessagesDoneWithMem', { n: res.deletedMsgs, m: res.deletedMems })
        : t('chat.clearMessagesDone', { n: res.deletedMsgs })
    );
    reloadMessages();
    api.syncMessages({ chatType: current.chat_type, chatId: current.chat_id, action: 'cleared' });
  };
  const handleRollback = async (chatType: string, chatId: string, msgId: number) => {
    if (!(await api.showConfirm!(t('msg.rollbackConfirm')))) return;
    const res = await api.rollbackMessages({ chatType, chatId, fromMsgId: msgId });
    // v2.3.79：回滚现在也会删剧情节点（与「修改重发」一致），toast 补上节点数量
    showToast(t('msg.editResendDone', { n: res.deletedMsgs, m: res.deletedMems, k: res.deletedMoments ?? 0, d: res.deletedNodes ?? 0 }));
    setRoleMissing(false);
    reloadMessages();
    api.syncMessages({ chatType, chatId, action: 'rolledBack' });
    // v2.3.80：回滚会删剧情节点；reloadMessages() 只重载消息，需同时重拉节点列表并退出重命名编辑态
    setStoryNodes(await api.listStoryNodes(chatType, chatId));
    setEditingNodeId(null);
  };

  const reloadMessages = () => {
    if (current) api.getMessages(current.chat_type, current.chat_id).then((msgs) => setMessages(msgs.slice(-10)));
  };

  // v2.3.102 需求 1：打断后重发（与主窗同构）—— 复用 handleRollback / performSend 的调用链口径。
  // 主进程侧先中止在飞的流 → rollback(keepAnchor) 保留锚点用户消息 m → 以 m 的内容走正常路径重生成。
  const handleResendInterrupted = async (m: ChatMessage) => {
    if (!current) return;
    if (aiActionBusy) return; // 防连点（复用本组件已有的消息操作忙碌态）
    setAiActionBusy(true);
    const chatType = current.chat_type;
    const chatId = current.chat_id;
    try {
      // 1) 若仍有流在飞 → 先打断，等 stream:done 广播清理占位
      if (Object.keys(streamingMsgs).length > 0) {
        await api.interruptStream(chatId);
        await new Promise((r) => setTimeout(r, 400));
        setStreamingMsgs({});
      }
      // 2) 主进程删除 + 重生成
      const res = await api.regenerateReply({ chatType, chatId, fromUserMsgId: m.id });
      if (!res.ok) {
        showToast(t('chat.resendInterruptedFail', { msg: res.error ?? '' }));
        return;
      }
      // 3) 刷新消息 / 剧情节点，并广播回滚（与 handleRollback 同口径）
      reloadMessages();
      setStoryNodes(await api.listStoryNodes(chatType, chatId));
      setEditingNodeId(null);
      api.syncMessages({ chatType, chatId, action: 'rolledBack' });
      showToast(t('chat.resendInterruptedDone', {
        n: res.deletedMsgs,
        m: res.deletedMems,
        k: res.deletedMoments,
        d: res.deletedNodes,
      }));
    } catch (e: any) {
      // ⚠️ 失败时数据可能**已经被删**（主进程先 rollback 再 handleStream，而 handleStream 会抛），
      //    所以这里必须同时做两件事：① 如实告知；② 重新拉取，让界面反映「已删」的真实状态。
      showToast(t('chat.resendInterruptedFail', { msg: e?.message || String(e) }), { error: true });
      reloadMessages();
      try { setStoryNodes(await api.listStoryNodes(chatType, chatId)); } catch { /* 拉取失败不掩盖原错误 */ }
    } finally {
      setAiActionBusy(false);
    }
  };

  // 消息列表更新后聚焦输入框（回滚/撤回等操作导致 messages 变化后自动恢复焦点）
  useEffect(() => {
    setTimeout(() => inputRef.current?.focus(), 0);
  }, [messages]);

  // 会话切换 / 刷新 UI 后，使用 requestAnimationFrame 在下一帧可靠地把焦点交回输入框。
  // 直接依赖 autoFocus 在「删除会话后就地切换」等场景下不可靠（节点挂载时机/窗口焦点问题），
  // 会导致输入框看似存在却无法输入，故改为程序化聚焦。
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => cancelAnimationFrame(raf);
  }, [current?.chat_type, current?.chat_id, refreshNonce]);

  // ===== 群聊连续对话：手动接力一轮 / 自动接话循环（与主界面一致） =====
  const continueOnce = async () => {
    if (!current || continuing || sending) return;
    setContinuing(true);
    try {
      await api.groupContinue({ chatId: current.chat_id });
      showToast(t('chat.toastGroupContinue'));
    } finally {
      setContinuing(false);
    }
  };

  const stopAuto = () => {
    autoRef.current = false;
    setAutoChat(false);
    if (current) api.forceStopAutoChat(current.chat_id);
  };

  const startAuto = async () => {
    if (!current || autoRef.current || sending) return;
    const chatId = current.chat_id;
    // 先争抢 driver 角色
    const claim = await api.claimAutoChat(chatId);
    if (!claim.isDriver) {
      showToast(t('chat.autoAlreadyRunning'), { error: true });
      return;
    }
    autoRef.current = true;
    setAutoChat(true);
    setAutoRound(0);
    showToast(t('chat.toastAutoStart'));
    // 每次启动时读取最新设置：0 = 无限轮
    const s = await api.getSettings();
    const limit = Math.max(0, Math.floor(s.groupAutoRounds ?? 6));
    let n = 0;
    while (autoRef.current && (limit === 0 || n < limit)) {
      setContinuing(true);
      let ok = false;
      try {
        const res = await api.groupContinue({ chatId });
        ok = !!res.ok;
        if (!ok) break;
      } catch {
        ok = false;
        break;
      } finally {
        setContinuing(false);
      }
      if (!autoRef.current) break;
      n += 1;
      setAutoRound(n);
      api.updateAutoChatRound(chatId, n);
      if (limit !== 0 && n >= limit) break;
      // 轮间间隔：给用户插话/停止的窗口
      await new Promise((r) => setTimeout(r, 1500));
    }
    autoRef.current = false;
    setAutoChat(false);
    api.releaseAutoChat(chatId);
    showToast(t('chat.toastAutoStop'));
  };

  // 用户发消息后，若开启「AI 主动续聊」，在首轮完成后自动进入自动接话循环
  const maybeChain = () => {
    if (current?.chat_type === 'group' && groupAutoChain) startAuto();
  };

  // 卸载时终止自动接话循环
  useEffect(() => {
    return () => {
      autoRef.current = false;
      pendingAutoChain.current = false;
    };
  }, []);

  // 切换会话时,如旧的会话正持有群成员编辑锁,主动释放
  useEffect(() => {
    const prev = miniPrevChatIdRef.current;
    if (prev && prev !== current?.chat_id && showGroupEditor) {
      api.closeGroupEditor(prev).catch(() => {});
      setShowGroupEditor(false);
    }
    miniPrevChatIdRef.current = current?.chat_id;
  }, [current?.chat_id, showGroupEditor]);

  // 群聊仅剩 1 人 → 转为该成员的单聊
  const handleConvertToSingle = async () => {
    if (!current || current.chat_type !== 'group') return;
    const only = members[0];
    if (!only) return;
    await api.convertGroupToSingle(current.chat_id, only.id);
    setConvertPrompt(false);
    showToast(t('chat.toastConverted', { name: only.name }));
    const list = await api.getChatList();
    setChats(list);
    const next = list.find((c) => c.chat_type === 'single' && c.chat_id === only.id);
    if (next) setCurrent(next);
  };

  // ===== 群成员编辑：单窗口锁 =====
  const openGroupEditorLocked = async () => {
    if (!current) return;
    const res = await api.openGroupEditor(current.chat_id);
    if (!res.ok) {
      showToast(t('group.editLockedTip'), { error: true });
      return;
    }
    setShowGroupEditor(true);
  };
  const closeGroupEditorLocked = () => {
    setShowGroupEditor(false);
    if (current) api.closeGroupEditor(current.chat_id);
  };
  const onGroupEditorUpdatedLocked = () => {
    setShowGroupEditor(false);
    if (current) api.closeGroupEditor(current.chat_id);
    if (current) loadMembers(current);
    if (current) api.notifyGroupEditorSaved(current.chat_id);
  };

  // 监听其他窗口编辑群成员事件：saved 时刷新成员列表
  useEffect(() => {
    if (!current || current.chat_type !== 'group') return;
    const off = api.onGroupEditorState((data) => {
      if (data.groupId !== current.chat_id) return;
      if (data.action === 'saved') {
        loadMembers(current);
        showToast(t('group.editSavedSync'));
      }
    });
    return off;
  }, [current]);

  const handleKeepGroup = async () => {
    if (!current || current.chat_type !== 'group') return;
    await api.setGroupIgnoreConvert(current.chat_id, true);
    setConvertPrompt(false);
  };

  const pickImage = async () => {
    const paths = await api.pickImage();
    if (paths && paths.length) setPendingImages((prev) => [...prev, ...paths]);
  };

  // 文件拖拽添加（v2.3.51）：图片文件拖入小窗输入区 → 加入待发图片；其他类型 toast 提示后忽略。
  // 拖悬于输入区时给 body 挂 ny-drop-chat 类（与主窗快速导入遮罩让位约定一致）。
  const [dragOver, setDragOver] = useState(false);
  const dragDepth = useRef(0);
  const setBodyDropChat = (on: boolean) => {
    try {
      document.body.classList.toggle('ny-drop-chat', on);
    } catch { /* ignore */ }
  };
  const acceptDroppedFiles = async (files: FileList | null) => {
    if (!files || !files.length) return;
    const paths: string[] = [];
    let ignored = 0;
    for (const f of Array.from(files)) {
      const p = await api.getPathForFile(f);
      if (p && IMAGE_FILE_EXT_RE.test(p)) paths.push(p);
      else ignored += 1;
    }
    if (paths.length) setPendingImages((prev) => [...prev, ...paths]);
    if (ignored > 0) showToast(t('chat.dropUnsupported', { n: ignored }), { error: true });
  };

  const togglePin = () => {
    const next = !pinned;
    setPinned(next);
    api.miniSetOnTop(next);
  };

  const switchChat = (key: string) => {
    setObserverPrivate(false);
    const hit = chats.find((c) => `${c.chat_type}:${c.chat_id}` === key);
    if (hit) setCurrent(hit);
  };

  // 切换当前对话使用的「自我身份」：写入按会话覆盖 chatSelfRoles[key]
  const changeSelfRole = async (val: string) => {
    setSelfRoleId(val);
    if (!current) return;
    const settings = await api.getSettings();
    const key = `${current.chat_type}:${current.chat_id}`;
    const next = { ...(settings.chatSelfRoles || {}) };
    if (val === 'default') delete next[key];
    else next[key] = val;
    await api.saveSettings({ chatSelfRoles: next });
    const name = val === 'default'
      ? t('chat.selfRoleDefault')
      : (selfRoles.find((r) => r.id === val)?.name || val);
    showToast(t('chat.selfRoleSwitched', { name }));
  };

  // 切换本对话世界书：写入 chatWorldBooks[key]
  const changeChatWorldBook = async (val: string) => {
    // 小念世界书绑定锁定：底层兜底，拒绝任何异常调用覆盖其内置教学世界书
    if (isTutor) return;
    setChatWorldBookId(val);
    if (!current) return;
    const settings = await api.getSettings();
    const key = `${current.chat_type}:${current.chat_id}`;
    const next = { ...(settings.chatWorldBooks || {}) };
    if (val === '') delete next[key];
    else next[key] = val;
    await api.saveSettings({ chatWorldBooks: next });
    const name = val === ''
      ? t('worldbook.inherit')
      : val === 'none'
        ? t('worldbook.none')
        : (worldBooks.find((w) => w.id === val)?.name || val);
    showToast(t('toast.worldbookSwitched', { name }));
  };

  // 本对话独立开关：异步场景生图
  const toggleSceneImage = async (v: boolean) => {
    setSceneImageOn(v);
    if (!current) return;
    const settings = await api.getSettings();
    const key = `${current.chat_type}:${current.chat_id}`;
    const next = { ...(settings.autoSceneImageChats || {}) };
    if (v) next[key] = true;
    else delete next[key];
    await api.saveSettings({ autoSceneImageChats: next });
    showToast(t(v ? 'chat.sceneImageOn' : 'chat.sceneImageOff'), { duration: 2000, animation: 'linear' });
  };

  // 本对话独立开关：联网搜索
  const toggleWebSearch = async (v: boolean) => {
    setWebSearchOn(v);
    if (!current) return;
    const settings = await api.getSettings();
    const key = `${current.chat_type}:${current.chat_id}`;
    const next = { ...(settings.webSearchChats || {}) };
    if (v) next[key] = true;
    else delete next[key];
    await api.saveSettings({ webSearchChats: next });
    showToast(t(v ? 'chat.webSearchOn' : 'chat.webSearchOff'), { duration: 2000, animation: 'linear' });
  };

  // ---------- 文本转语音（TTS）----------
  // v2.3.44 播放状态机（与主窗一致）：播放中点击=暂停；暂停/播完后点击=从停止处续播（播完则从头），均复用已加载音频不重新合成。
  // forceRegenerate=true（右键「重新生成语音」）时忽略已加载音频，强制重新合成。
  const speak = async (msg: ChatMessage, forceRegenerate = false) => {
    const cur = audioRef.current;
    if (!forceRegenerate && speakingId === msg.id && cur) {
      if (!cur.paused && !cur.ended) {
        cur.pause();
        setTtsPlaying(false);
        setTtsPaused(true);
        return;
      }
      try {
        if (cur.ended) cur.currentTime = 0;
        await cur.play();
        setTtsPlaying(true);
        setTtsPaused(false);
      } catch {
        /* 忽略 */
      }
      return;
    }
    try {
      cur?.pause();
      audioRef.current = null;
      setTtsPlaying(false);
      setTtsPaused(false);
      setSpeakingId(msg.id);
      showToast(t('chat.toastSpeaking'));
      // 解析说话角色 id：单聊=当前聊天角色；群聊=按发送者名匹配成员
      const ttsRoleId =
        current?.chat_type === 'single'
          ? members.find((r) => r.id === current.chat_id || current.chat_id.includes(r.id))?.id || current.chat_id
          : members.find((r) => r.name === msg.sender_name)?.id;
      // 朗读范围过滤（全局设置）：只朗读勾选的类别（对话/旁白/人物心理），默认仅对话
      const scopes = (await api.getSettings())?.voice?.ttsScopes;
      const text = filterSpeechText(msg.content || '', scopes);
      if (!text.trim()) {
        setSpeakingId(null);
        showToast(t('chat.ttsNothingInScope'));
        return;
      }
      const src = await api.textToSpeech(text, ttsRoleId, forceRegenerate);
      const audio = new Audio(src);
      audioRef.current = audio;
      audio.onended = () => {
        setTtsPlaying(false);
        setTtsPaused(false);
      };
      audio.onpause = () => setTtsPlaying(false);
      audio.onplay = () => {
        setTtsPlaying(true);
        setTtsPaused(false);
      };
      await audio.play();
    } catch (e: any) {
      setSpeakingId(null);
      setTtsPlaying(false);
      setTtsPaused(false);
      showToast(t('chat.ttsFailed', { msg: e?.message || String(e) }), { error: true });
    }
  };

  // 重播：复用已加载音频从头播放（不重新生成语音）
  const replayTts = async (msg: ChatMessage) => {
    const cur = audioRef.current;
    if (speakingId === msg.id && cur) {
      try {
        cur.currentTime = 0;
        await cur.play();
        setTtsPlaying(true);
        setTtsPaused(false);
      } catch {
        /* 忽略 */
      }
      return;
    }
    await speak(msg);
  };

  // 全局 TTS 一键开关（抽屉菜单内；写入 settings.voice.ttsEnabled，主窗/小窗同步）
  const toggleGlobalTts = async () => {
    const next = !ttsEnabled;
    setTtsEnabled(next);
    const s = await api.getSettings();
    await api.saveSettings({ voice: { ...(s.voice || {}), ttsEnabled: next } as any });
    showToast(next ? t('chat.ttsGlobalOn') : t('chat.ttsGlobalOff'), { duration: 2000, animation: 'linear' });
  };

  const onInputChange = (v: string) => {
    setInput(v);
    const tail = v.slice(v.lastIndexOf('@'));
    setShowMention(tail.startsWith('@') && !tail.includes(' '));
  };

  const insertMention = (role: Role) => {
    const idx = input.lastIndexOf('@');
    const next = input.slice(0, idx) + '@' + role.name + ' ';
    setInput(next);
    setShowMention(false);
  };

  // 打开翻译弹窗：只带原文 + 发言人，翻译与朗读由 TranslateModal 自行管理
  const handleTranslate = (text: string, senderName?: string) => {
    setTranslateModal({ source: text, senderName });
  };

  const allMessages = [...messages];
  for (const sm of Object.values(streamingMsgs)) {
    const lastIdx = allMessages.findIndex((m) => m.id === sm.id);
    if (lastIdx >= 0) allMessages[lastIdx] = sm;
    else allMessages.push(sm);
  }
  const uniqueMessages = new Map<number | string, ChatMessage>();
  for (const m of allMessages) uniqueMessages.set(m.id, m);
  const allMessagesUnique = Array.from(uniqueMessages.values());

  // v2.3.102 需求 1：唯一入口判定（复用主窗 computeInterruptedAnchorId）—— 需挂按钮的用户消息 id（无则 null）
  const interruptedAnchorId = useMemo(
    () => computeInterruptedAnchorId(allMessagesUnique),
    [allMessagesUnique],
  );

  // 是否处于「对方正在回复」状态：发送中，或仍有流式占位气泡在飞
  const replying = sending || Object.keys(streamingMsgs).length > 0;
  const isStreaming = Object.keys(streamingMsgs).length > 0;
  // v3.0.38：账本同源刷新（3s 轮询，与主窗同口径；引导 bind 落定后的来源/数值回填）
  useEffect(() => {
    const chatId = current?.chat_id;
    if (!chatId) return;
    let alive = true;
    const refreshUsage = () => {
      api.getUsageSummary().then((s) => {
        if (!alive) return;
        setSummaryByMessage(s?.byMessage || {});
        setGlobalTokens(s?.global?.tokens ?? 0);
      }).catch(() => {});
      api.getUsageList({ conversation_id: chatId, includeArchived: true }).then((recs) => {
        if (!alive) return;
        const map: Record<number, { source: UsageSource; tokens: number }> = {};
        for (const r of recs || []) {
          if (r.message_id == null || !r.source) continue;
          const prev = map[r.message_id];
          const source: UsageSource = prev && prev.source !== 'missing' ? prev.source : r.source;
          const tokens = (prev?.tokens ?? 0) + (typeof r.total_tokens === 'number' ? r.total_tokens : 0);
          map[r.message_id] = { source, tokens };
        }
        setUsageByMessage(map);
      }).catch(() => {});
    };
    refreshUsage();
    const id = setInterval(refreshUsage, 3000);
    return () => { alive = false; clearInterval(id); };
  }, [current?.chat_id]);

  /** 从账本派生本条消息的 Token 来源信息；账本未就绪时返回 null，由气泡降级为旧 token_used 显示 */
  const usageInfoFor = (m: ChatMessage): { source: UsageSource; tokens: number } | null => {
    const rec = usageByMessage[m.id];
    if (rec) return rec;
    const tokens = summaryByMessage ? summaryByMessage[m.id] : undefined;
    if (tokens !== undefined) return { source: 'api', tokens };
    return null;
  };

  const totalTokens = summaryByMessage
    ? messages.reduce((s, m) => s + (summaryByMessage[m.id] ?? 0), 0)
    : messages.reduce((s, m) => s + (m.token_used || 0), 0);

  const activeSelfRole = selfRoleId !== 'none' && selfRoleId !== 'default'
    ? selfRoles.find((r) => r.id === selfRoleId)
    : (defaultSelfId ? selfRoles.find((r) => r.id === defaultSelfId) : undefined);
  const userAvatarPath = activeSelfRole?.avatar_path;

  return (
    <div
      className="mini-shell"
      onDragOver={(e) => {
        // 小窗非输入区拖放兜底：拦截浏览器默认行为（防止文件拖入触发窗口导航）
        if (Array.from(e.dataTransfer?.types || []).includes('Files')) e.preventDefault();
      }}
      onDrop={(e) => {
        if (!Array.from(e.dataTransfer?.types || []).includes('Files')) return;
        // 输入区以外的小窗区域不处理拖放，仅阻止默认打开行为
        const target = e.target as HTMLElement | null;
        if (target?.closest?.('.mini-composer')) return;
        e.preventDefault();
      }}
    >
      {/* 自定义无边框标题栏（小窗紧凑版） */}
      <CustomTitleBar
        variant="mini"
        title={
          observerPrivate && current
            ? t('observer.privateTitle', { name: current.name })
            : (current?.name || t('mini.noChat')) + (roleMood ? ` · ${roleMood}` : '')
        }
        avatar={current?.avatar_path}
        pinned={pinned}
        onTogglePin={togglePin}
        onOpenMain={() => api.showMainWindow()}
      />

      {/* 会话切换 + 操作 */}
      <div className="mini-switch">
        <SelectMenu
          value={current ? `${current.chat_type}:${current.chat_id}` : ''}
          onChange={(v) => switchChat(v)}
          style={{ width: '100%' }}
          options={[
            ...(chats.length === 0 ? [{ value: '', label: t('mini.noChat') }] : []),
            ...chats.map((c) => ({
              value: `${c.chat_type}:${c.chat_id}`,
              label: `${c.chat_type === 'group' ? '👥 ' : '👤 '}${c.name}`,
            })),
            ...(current && !chats.some((c) => c.chat_id === current.chat_id)
              ? [{
                  value: `${current.chat_type}:${current.chat_id}`,
                  label: `🔒 ${observerPrivate ? t('observer.private') : current.name}`,
                }]
              : []),
          ]}
        />
        {selfRoles.length > 0 && current && (
          <SelectMenu
            value={selfRoleId}
            onChange={(v) => changeSelfRole(v)}
            title={t('chat.selfRoleLabel')}
            style={{ fontSize: 12, marginTop: 6, width: '100%' }}
            options={[
              {
                value: 'default',
                label: defaultSelfId
                  ? t('chat.selfRoleDefaultNamed', {
                      name: selfRoles.find((r) => r.id === defaultSelfId)?.name || '',
                    })
                  : t('chat.selfRoleDefault'),
              },
              ...selfRoles.map((r) => ({ value: r.id, label: r.name })),
              { value: 'none', label: t('chat.selfRoleNone') },
            ]}
          />
        )}
        {/* 小念（内置教学助手）：不启用主动消息，且世界书绑定锁定，隐藏整行单聊覆盖控件 */}
        {current && !isTutor && (
          <div style={{ display: 'flex', gap: 6, marginTop: 6, alignItems: 'flex-start' }}>
            <SelectMenu
              value={chatWorldBookId}
              onChange={(v) => changeChatWorldBook(v)}
              title={t('worldbook.select')}
              style={{ fontSize: 12, flex: 1, minWidth: 0 }}
              options={[
                { value: '', label: `📖 ${t('worldbook.inherit')}` },
                { value: 'none', label: t('worldbook.none') },
                ...worldBooks.map((w) => ({ value: w.id, label: w.name })),
              ]}
            />
            <div style={{ display: 'flex', flexDirection: 'column', flexShrink: 0, minHeight: 34 }}>
              <button
                className={`idle-toggle${idleReplyOn ? ' on' : ''}`}
                title={t('chat.idleReplyTip')}
                style={!idleReplyOn ? { flex: 1, justifyContent: 'center' } : undefined}
                onClick={async () => {
                  // v2.3.28：当前聊天的独立开关（经典 / NHPP 引擎通用——NHPP 调度同样遵守 chatIdleEnabled）
                  const settings = await api.getSettings();
                  if (settings.idleEnabled === false) return;
                  const next = !idleReplyOn;
                  setIdleReplyOn(next);
                  idleReplyOnRef.current = next;
                  const key = `${current.chat_type}:${current.chat_id}`;
                  const map = { ...(settings.chatIdleEnabled || {}), [key]: next };
                  await api.saveSettings({ chatIdleEnabled: map });
                }}
              >
                <span className="idle-toggle-knob" />
                <span className="idle-toggle-label">{t('chat.idleReply')}</span>
              </button>
              {/* v2.3.26：右侧小字显示当前开启的主动消息机制；经典机制下附带倒计时 */}
              {idleReplyOn && (
                <span
                  className="idle-countdown"
                  title={nhppActive ? t('chat.idleReplyNhpp') : t('chat.idleCountdownTip')}
                  style={{ fontSize: 11, textAlign: 'center', marginTop: 1 }}
                >
                  {nhppActive
                    ? t('chat.idleReplyNhppShort')
                    : idleCountdown > 0
                      ? `${t('chat.idleReplyLegacyShort')} · ${idleCountdown >= 60 ? `${Math.floor(idleCountdown / 60)}m${idleCountdown % 60}s` : `${idleCountdown}s`}`
                      : t('chat.idleReplyLegacyShort')}
                </span>
              )}
              {/* v2.3.93：等待回复提示 + 「我不回复」按钮（与主窗同一区域、同一视觉语言） */}
              {awaitingReply && (
                <span className="idle-awaiting" title={t('chat.idleAwaitingTip')}>
                  <span className="idle-awaiting-text">{t('chat.idleAwaiting')}</span>
                  <button
                    className="btn-ghost idle-awaiting-skip"
                    title={t('chat.idleAwaitingSkipTip')}
                    disabled={skippingAwaiting}
                    onClick={skipAwaitingReply}
                  >
                    {skippingAwaiting ? t('chat.idleAwaitingSkipping') : t('chat.idleAwaitingSkip')}
                  </button>
                </span>
              )}
              {/* v2.3.94 P2-5：阈值累计期轻提示（尚未进入等待态，仅告知进度） */}
              {awaitingCount && !awaitingReply && (
                <span className="idle-awaiting" title={t('chat.idleAwaitingTip')}>
                  <span className="idle-awaiting-text">已发 {awaitingCount.count}/{awaitingCount.threshold} 条，之后开始等待你回复</span>
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {replying && (
        <div className="replying-bar">
          <span className="dot" />
          {t('chat.replying')}
        </div>
      )}

      {/* 群聊仅剩 1 人：提示转为单聊 */}
      {convertPrompt && !roleMissing && current?.chat_type === 'group' && (
        <div className="alert-bar alert-warn" style={{ flexShrink: 0 }}>
          <div style={{ flex: 1, fontSize: 12 }}>
            <div style={{ fontWeight: 600 }}>{t('chat.convertTitle')}</div>
            <div style={{ fontSize: 11, marginTop: 2 }}>
              {t('chat.convertPrompt', { name: members[0]?.name || '' })}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn-primary" style={{ padding: '3px 8px', fontSize: 11 }} onClick={handleConvertToSingle}>
              {t('chat.convertToSingle')}
            </button>
            <button className="btn-ghost" style={{ padding: '3px 8px', fontSize: 11 }} onClick={handleKeepGroup}>
              {t('chat.keepGroup')}
            </button>
          </div>
        </div>
      )}

      {/* 群聊部分成员被删除 */}
      {!convertPrompt && membersMissing > 0 && (
        <div className="alert-bar alert-info" style={{ flexShrink: 0 }}>
          ⚠️ {t('chat.membersDeleted')}
        </div>
      )}

      {/* 观察者私密小窗提示：本窗对话隔离于公屏，且强制展示 AI 内心推演 */}
      {observerPrivate && (
        <div className="alert-bar obs-private-hint" style={{ flexShrink: 0 }}>
          🔒 {t('observer.privateHint')}
        </div>
      )}

      {searchPanel.shown && (
        <MessageSearch
          messages={allMessagesUnique}
          compact
          className={searchPanel.leaving ? 'leaving' : undefined}
          onClose={() => setSearchOpen(false)}
          onJump={(msgId) => {
            const el = document.querySelector(`[data-mid="${msgId}"]`);
            if (el) {
              // v2.3.112 F6：跳转落点改为页面最上方（目标在可滚动内容末尾时会翻到最底部）
              // v3.0.26 Bug 2b：滚动定位整行，闪动只作用在气泡本体（柔和内描边）。
              (el as HTMLElement).scrollIntoView({ behavior: 'smooth', block: 'start' });
              const bubble = (el as HTMLElement).querySelector('.bubble') as HTMLElement | null;
              flashElement(bubble || (el as HTMLElement), 'bubble-flash');
            }
          }}
        />
      )}

      {/* 消息列表（最近 10 条） */}
      <CustomScrollArea className="mini-messages" scrollRef={scrollRef} style={chatBg ? {
        flex: 1,
        backgroundImage: `url(${chatBg})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center'
      } : { flex: 1 }}>
        {/* v2.3.81：异步场景生图「正在生图中…」状态条（小窗用 compact 紧凑排版，省纵向空间）*/}
        <SceneImageStatusBar
          active={sceneImage.generating}
          startedAt={sceneImage.startedAt}
          roleName={sceneImage.roleName}
          compact
        />
        {allMessages.length === 0 && (
          <div className="empty-state" style={{ fontSize: 12 }}>
            {current ? t('chat.empty', { name: current.name }) : t('mini.empty')}
          </div>
        )}
        {(() => {
          const dateSepByIndex = computeDateSeparators(allMessagesUnique);
          return allMessagesUnique.map((m, i) => {
          const dateSepText = formatDateSeparatorParts(dateSepByIndex[i], t);
          const sid = (m as any).streamId || streamMsgIdRef.current[String(m.id)];
          // 搜索结果优先取随消息持久化的 search_results（重启后历史消息仍可点击引用），
          // 否则回退到本次会话内存中按 streamId 分桶的结果
          const msgSr = (m as any).search_results as SearchResultItem[] | undefined;
          const sr = msgSr && msgSr.length ? msgSr : sid ? searchResultsByStream[sid] : undefined;
          const expKey = sid || `msg-${m.id}`;
          return (
            <Fragment key={m.id}>
              {dateSepText && <div className="chat-date-separator"><span>{dateSepText}</span></div>}
              <MiniMessageRow
                key={m.id}
                msg={m}
                onImage={setPreview}
                avatarPath={m.sender_type === 'ai' ? avatarMap[m.sender_name] : undefined}
                userAvatarPath={userAvatarPath}
                showTts={ttsEnabled && voiceCfg.tts && m.sender_type === 'ai' && !!m.content}
                ttsState={
                  speakingId !== m.id
                    ? 'idle'
                    : ttsPlaying
                      ? 'playing'
                      : ttsPaused
                        ? 'paused'
                        : 'ready'
                }
                hideReasoning={observerPrivate ? false : hideReasoning}
                onSpeak={() => speak(m)}
                onReplayTts={() => replayTts(m)}
                onRegenerateTts={ttsEnabled && voiceCfg.tts ? () => speak(m, true) : undefined}
                onReasoningCopied={() => showToast(t('toast.reasoningCopied'))}
                onQuickMemory={(text) => handleQuickMemory(m, text)}
                onSaveImageMemory={handleSaveImageMemory}
                onRollback={(msgId) => handleRollback(m.chat_type, m.chat_id, msgId)}
                onDeleteMsg={(msgId) => handleDeleteMsg(msgId)}
                showAiActions={m.id === lastMsgId}
                aiActionBusy={aiActionBusy}
                onAiAction={doAiAction}
                onCopy={(text) => { navigator.clipboard.writeText(text); showToast(t('toast.copied')); }}
                onTranslate={handleTranslate}
                onMarkNode={storyOn ? markNode : undefined}
                onViewPrompt={setPromptView}
                onForkFromHere={forkFromMessage}
                onSelectCopy={openSelectCopy}
                failed={failed}
                searchResults={sr}
                // 伪流式仅在流式输出（生效值：模型覆盖优先）关闭时生效；流式开启 → 正文实时显示
                pseudoOn={pseudoCfg.on && !enableStreaming}
                pseudoSpeed={pseudoCfg.speed}
                pseudoKey={`${m.chat_id}:${m.id}`}
                onOpenSearch={sr && sr.length > 0 ? () => setExpandedStreams((v) => ({ ...v, [expKey]: true })) : undefined}
                // v2.3.102 需求 2：把「上一条消息的时间戳」传给行组件，复用主窗「同一分钟仅顶部显示」判定
                prevTimestamp={i > 0 ? allMessagesUnique[i - 1].timestamp : undefined}
                timeThresholdMs={chatTimeThreshold}
                // v2.3.102 需求 1：打断后重发
                interruptedAnchorId={interruptedAnchorId}
                onResendInterrupted={handleResendInterrupted}
                // v3.0.38：与主窗同口径的逐消息来源标识 + 三态单位
                usageInfo={usageInfoFor(m)}
                tokenDisplayMode={tokenDisplayMode}
              />
              {sr && sr.length > 0 && (
                <div className="search-result-bubble" key={`sr-${m.id}`}>
                  <button
                    type="button"
                    className="srb-head"
                    onClick={() => setExpandedStreams((v) => ({ ...v, [expKey]: !v[expKey] }))}
                    title={t('chat.webSearchResultToggle')}
                  >
                    <span className="srb-icon">🌐</span>
                    <span className="srb-title">{t('chat.webSearchResultTitle', { n: sr.length })}</span>
                    <span className="srb-chevron">{expandedStreams[expKey] ? '▾' : '▸'}</span>
                  </button>
                  {expandedStreams[expKey] && (
                    <div className="srb-list">
                      {sr.map((r, i2) => (
                        <div
                          className="srb-item"
                          key={i2}
                          role="link"
                          tabIndex={0}
                          title={t('chat.webSearchResultToggle')}
                          onClick={() => (api as any).openExternal?.(r.url)}
                          onKeyDown={(e) => { if (e.key === 'Enter') (api as any).openExternal?.(r.url); }}
                        >
                          <div className="srb-item-head">
                            <span className="srb-item-idx">{i2 + 1}</span>
                            <div className="srb-item-title">{r.title}</div>
                          </div>
                          {r.snippet && <div className="srb-item-snippet">{r.snippet}</div>}
                          <div className="srb-item-url">{r.url}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Fragment>
          );
        });
        })()}
        {genTyping && (
          <div className="msg-row ai" style={{ opacity: 0.85 }}>
            <div className="avatar">🤖</div>
            <div>
              <div className="bubble">
                <div className="typing" aria-label={t('chat.replying')}>
                  <span className="typing-bar" />
                </div>
              </div>
            </div>
          </div>
        )}
        {failed && (
          <div className="msg-row user" style={{ alignSelf: 'flex-end' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 12,
                color: 'var(--color-danger-ink, #e06c75)',
                background: 'var(--color-panel)',
                border: '1px solid var(--color-danger, #e06c75)',
                borderRadius: 'var(--radius-sm)',
                padding: '6px 10px',
              }}
            >
              <span title={failed.proactive ? undefined : failed.error}>⚠ {failed.proactive ? t('chat.proactiveError', { error: failed.error }) : t('chat.sendFailedShort')}</span>
              <button
                className="btn-ghost"
                style={{ padding: '2px 10px', fontSize: 12, color: 'var(--color-primary-ink)' }}
                disabled={sending}
                onClick={resend}
              >
                ↻ {t('chat.resend')}
              </button>
            </div>
          </div>
        )}
      </CustomScrollArea>

      {roleMissing && (
        <div className="alert-bar alert-danger" style={{ flexShrink: 0 }}>
          ⛔ {t('chat.roleDeleted')}
        </div>
      )}

      {/* 输入区 */}
      <div
        className={`mini-composer${dragOver ? ' composer-dragover' : ''}`}
        style={{ position: 'relative', flexDirection: 'column' }}
        onDragEnter={(e) => {
          if (!Array.from(e.dataTransfer?.types || []).includes('Files')) return;
          e.preventDefault();
          dragDepth.current += 1;
          setDragOver(true);
          setBodyDropChat(true);
        }}
        onDragOver={(e) => {
          if (!Array.from(e.dataTransfer?.types || []).includes('Files')) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          setDragOver(true);
          setBodyDropChat(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          dragDepth.current -= 1;
          if (dragDepth.current <= 0) {
            dragDepth.current = 0;
            setDragOver(false);
            setBodyDropChat(false);
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          dragDepth.current = 0;
          setDragOver(false);
          setBodyDropChat(false);
          void acceptDroppedFiles(e.dataTransfer?.files || null);
        }}
      >
        {dragOver && <div className="drop-hint">📎 {t('chat.dropToAdd')}</div>}
        <button
          className={`scroll-to-bottom mini-scroll-to-bottom${showScrollBtn && !scrollBtnGate ? ' visible' : ''}`}
          onClick={scrollToBottom}
          title={t('chat.scrollToBottom')}
        >
          ⬇ {t('chat.scrollToBottom')}
        </button>
        {showMention && members.length > 0 && (
          <div className="mention-pop" style={{ bottom: '100%', left: 10, marginBottom: 4 }}>
            {members.map((r) => (
              <div key={r.id} className="item" onClick={() => insertMention(r)}>
                @{r.name}
              </div>
            ))}
          </div>
        )}
      <div className="mini-toolbar">
        <button className="mini-btn" title={t('mini.menu')} onClick={() => setDrawerOpen((o) => !o)}>
          ☰
        </button>
        <button
          className={`mini-btn${voice.recording ? ' recording' : ''}`}
          title={voice.recording ? t('chat.voiceRecording') : t('chat.voiceInput')}
          onClick={voice.toggle}
        >
          {voice.recording ? '⏹' : '🎤'}
        </button>
        <button className="mini-btn" title={t('chat.sendImage')} onClick={pickImage}>
          🖼️
        </button>
        {!isTutor && (
          <>
            <button className="mini-btn" title={t('chat.drawImage')} onClick={() => setGenOpen(true)}>
              🎨
            </button>
            <button
              className={`mini-btn${sceneImageOn ? ' active' : ''}`}
              title={t('chat.sceneImageTip', { state: sceneImageOn ? t('common.on') : t('common.off') })}
              onClick={() => toggleSceneImage(!sceneImageOn)}
            >
              🖼️
            </button>
            <button
              className={`mini-btn${webSearchOn ? ' active' : ''}`}
              title={
                searchStatus === 'searching'
                  ? t('chat.searching')
                  : searchStatus === 'failed'
                  ? t('chat.searchFailed')
                  : t('chat.webSearchTip', { state: webSearchOn ? t('common.on') : t('common.off') })
              }
              onClick={() => toggleWebSearch(!webSearchOn)}
            >
              {searchStatus === 'searching' ? '⏳' : '🌐'}
            </button>
          </>
        )}
        <button
          className={`mini-btn${searchOpen ? ' active' : ''}`}
          title={t('search.title')}
          onClick={() => setSearchOpen((o) => !o)}
        >
          🔍
        </button>
        <button
          className={`mini-btn${enableStreaming ? ' active' : ''}`}
          title={
            streamPref.source === 'model'
              ? t('chat.streamTipModel', { state: enableStreaming ? t('common.on') : t('common.off') })
              : t('chat.streamTipGlobal', { state: enableStreaming ? t('common.on') : t('common.off') })
          }
          onClick={() => {
            const next = !enableStreaming;
            setEnableStreaming(next);
            // 写到「生效来源」：模型已独立设置→写该模型；否则写全局
            if (current) persistStreamToggle(current.chat_type, current.chat_id, next).catch(() => {});
            else api.saveSettings({ enableStreaming: next }).catch(() => {});
            // 本地立即重算来源提示
            if (current) {
              resolveStreamInfo(current.chat_type, current.chat_id)
                .then((info) => {
                  setEnableStreaming(info.on);
                  setStreamPref(info);
                })
                .catch(() => {});
            }
            showToast(t(next ? 'settings.streamingEnabled' : 'settings.streamingDisabled'), {
              duration: 3000,
              animation: 'linear',
            });
          }}
        >
          🌊
        </button>
        <div style={{ flex: 1 }} />
        <span
          className="mini-token-bar"
          role="button"
          tabIndex={0}
          title={t('chat.tokenBarHoverTip')}
          onClick={() => setTokenDisplayMode((m) => nextTokenMode(m))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setTokenDisplayMode((m) => nextTokenMode(m));
            }
          }}
          style={{ fontSize: 11, color: 'var(--color-text-secondary)', cursor: 'pointer' }}
        >
          {t('chat.tokenBar', {
            total: formatTokenCount(totalTokens, tokenDisplayMode),
            global: formatTokenCount(globalTokens, tokenDisplayMode),
          })}
        </span>
      </div>
        {pendingImages.length > 0 && (
          <div className="img-preview-bar mini">
            {pendingImages.map((p, i) => (
              <PendingImageThumb
                key={i}
                path={p}
                onRemove={() => setPendingImages((arr) => arr.filter((_, idx) => idx !== i))}
              />
            ))}
          </div>
        )}
        {queue && (
          <div className="qps-queue mini">
            <span className="qps-tip">⏳ {t('chat.rateLimited')}</span>
            <span className="qps-count">{t('chat.queueAutoSend', { sec: queueLeft })}</span>
            <button className="qps-cancel" onClick={() => setQueue(null)}>
              {t('chat.queueCancel')}
            </button>
          </div>
        )}
        {/* F1：群聊消息可见性 / 记忆开关（仅群聊显示） */}
        {current?.chat_type === 'group' && (
          <div className="send-row">
            <span className="reply-flags">
              <label title={t('chat.visibleToGroupHint')}>
                <input
                  type="checkbox"
                  checked={replyVisible}
                  onChange={(e) => { setReplyVisible(e.target.checked); if (!e.target.checked) setReplyToMemory(false); }}
                />
                {t('chat.visibleToGroup')}
              </label>
              <label title={t('chat.toMemoryHint')} style={{ opacity: replyVisible ? 1 : 0.4 }}>
                <input
                  type="checkbox"
                  checked={replyToMemory}
                  disabled={!replyVisible}
                  onChange={(e) => setReplyToMemory(e.target.checked)}
                />
                {t('chat.toMemory')}
              </label>
            </span>
          </div>
        )}
        {/* F4：发图生图 / 生视频（有附图且已输入提示词时显示） */}
        {pendingImages.length > 0 && input.trim() && (
          <div className="send-row">
            <span className="reply-flags">
              <button className="btn-ghost" disabled={sending} onClick={() => doGenerateFromImage('image')}>
                {t('chat.genImageFromImage')}
              </button>
              <button className="btn-ghost" disabled={sending} onClick={() => doGenerateFromImage('video')}>
                {t('chat.genVideoFromImage')}
              </button>
            </span>
            {/* v3.0.27：小窗紧凑参数行；生图入口忽略，图生视频透传 */}
            <VideoOptionsFields compact value={videoOpts} onChange={setVideoOpts} />
          </div>
        )}
        <div style={{ display: 'flex', gap: 6, width: '100%' }} onClick={() => inputRef.current?.focus()}>
          <textarea
            key={current ? `${current.chat_type}:${current.chat_id}:${refreshNonce}` : `none:${refreshNonce}`}
            ref={inputRef}
            className="chat-input"
            value={input}
            placeholder={current?.chat_type === 'group' ? t('chat.placeholder') + ' · ' + t('chat.mentionHint') : t('chat.placeholder')}
            readOnly={!current || roleMissing}
            onChange={(e) => onInputChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (isStreaming) return;
                send();
              }
            }}
          />
          {isStreaming ? (
            <button
              className="btn-primary mini-send"
              onClick={() => current && api.interruptStream(current.chat_id)}
              title={t('chat.interruptTip')}
              aria-label={t('chat.interrupt')}
            >
              <span className="interrupt-icon" />
            </button>
          ) : (
            <button className="btn-primary mini-send" disabled={sending || !current || roleMissing} onClick={send}>
              {sending ? '…' : t('chat.send')}
            </button>
          )}
        </div>
      </div>

      {drawer.shown && (
        <div
          className={`mini-drawer-mask${drawer.leaving ? ' leaving' : ''}`}
          onClick={closeDrawer}
        >
          <div className={`mini-drawer${drawer.leaving ? ' leaving' : ''}`} onClick={(e) => e.stopPropagation()}>
            <div className="mini-drawer-head">
              <span>{t('mini.menu')}</span>
              <span className="mini-drawer-close" onClick={closeDrawer}>×</span>
            </div>
            {!isTutor && (
              <div className="mini-drawer-item" onClick={() => { setDrawerOpen(false); setMomentsOpen(true); }}>
                🌟 {t('nav.moments')}
              </div>
            )}
            {!isTutor && (
              <div className="mini-drawer-item" onClick={() => { setDrawerOpen(false); triggerEvent(); }}>
                🎲 {t('chat.randomEvent')}
              </div>
            )}
            {!isTutor && (
              <div className="mini-drawer-item" onClick={() => { setDrawerOpen(false); toggleStory(); }}>
                📖 {storyOn ? t('chat.storyOff') : t('chat.storyOn')}
              </div>
            )}
            {!isTutor && current?.chat_type === 'single' && (
              <div
                className="mini-drawer-item"
                onClick={async () => {
                  setDrawerOpen(false);
                  const rid = await api.resolveRoleId(current.chat_type, current.chat_id);
                  setBondRoleId(rid);
                  setBondOpen(true);
                }}
              >
                💞 {t('bond.title')}
              </div>
            )}
            {/* 聊天级模型切换（v2.3.41，仅单聊）：勾选=跟随人物（或默认）模型；取消勾选可仅本聊天切换。
                抽屉点任意处即关闭，故内层需阻止冒泡，否则点击模型控件会连带关闭抽屉、选择器弹不出 */}
            {current?.chat_type === 'single' && (
              <div
                style={{ display: 'flex', flexDirection: 'column', width: '100%' }}
                onClick={(e) => e.stopPropagation()}
              >
                <ChatModelPicker chatType={current.chat_type} chatId={current.chat_id} />
              </div>
            )}
            {current?.chat_type === 'group' && (
              <div className="mini-drawer-item" onClick={() => { setDrawerOpen(false); openGroupEditorLocked(); }}>
                👥✎ {t('group.edit')}
              </div>
            )}
            {current?.chat_type === 'group' && groupAutoChain && (
              <>
                <div className="mini-drawer-item" onClick={() => { setDrawerOpen(false); continueOnce(); }}>
                  ▶ {t('group.continueTalk')}
                </div>
                <div className="mini-drawer-item" onClick={() => { setDrawerOpen(false); autoChat ? stopAuto() : startAuto(); }}>
                  {autoChat ? `⏹ ${autoRound}` : '🔁'} {autoChat ? t('group.autoStop') : t('group.autoTalk')}
                </div>
              </>
            )}
            <div className="mini-drawer-item" onClick={() => { setDrawerOpen(false); scrollToBottom(); }}>
              🔝 {t('chat.scrollToBottom')}
            </div>
            <div
              className="mini-drawer-item"
              onClick={(e) => { e.stopPropagation(); void toggleGlobalTts(); }}
              title={ttsEnabled ? t('chat.ttsGlobalOnTip') : t('chat.ttsGlobalOffTip')}
            >
              {ttsEnabled ? '🔊' : '🔇'} {ttsEnabled ? t('chat.ttsGlobalOn') : t('chat.ttsGlobalOff')}
            </div>
            <div className="mini-drawer-item" onClick={() => { setDrawerOpen(false); setClearOpen(true); }}>
              🧹 {t('chat.clearMessages')}
            </div>
          </div>
        </div>
      )}

      {momentsOpen && (
        <div className="modal-mask" onClick={() => setMomentsOpen(false)}>
          <div className="modal moments-modal" onClick={(e) => e.stopPropagation()}>
            <MomentsView />
          </div>
        </div>
      )}

      {bondOpen && bondRoleId && (
        <BondPanel roleId={bondRoleId} roleName={current?.name} onClose={() => setBondOpen(false)} />
      )}

      {preview && (
        <div className="modal-mask" onClick={() => setPreview(null)}>
          <img className="image-preview" src={preview} alt={t('chat.preview')} />
        </div>
      )}

      {needSpeaker && (
        <div className="modal-mask" onClick={() => setNeedSpeaker(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420 }}>
            <div className="draw-title">{t('chat.needSpeaker')}</div>
            <div className="draw-desc">{t('chat.selectReplyDesc')}</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 10 }}>
              {needSpeaker.members.map((m) => (
                <button key={m.id} className="speaker-item" onClick={() => pickSpeaker(m.id)}>
                  {m.avatar ? <AvatarImg path={m.avatar} /> : '🤖'}
                  <span>{m.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {/* 翻译弹窗 + 原文/译文朗读（v2.3.94 需求 10）：与主窗共用 TranslateModal，能力完全一致。
          roleId：单聊取该角色；群聊按发言人名匹配成员，取不到时用第一位成员。 */}
      {translateModal && (
        <TranslateModal
          source={translateModal.source}
          roleId={
            current?.chat_type === 'single'
              ? members.find((r) => r.id === current.chat_id || current.chat_id.includes(r.id))?.id || current.chat_id
              : members.find((r) => r.name === translateModal.senderName)?.id || members[0]?.id
          }
          onClose={() => setTranslateModal(null)}
        />
      )}

      {genOpen && (
        <div className="modal-mask" onClick={() => !genLoading && setGenOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420, width: '90%' }}>
            <div className="draw-input-panel">
              <div className="draw-title">{t('chat.drawImage')}</div>
              <div className="draw-desc">{t('chat.drawImageDesc')}</div>
              <textarea
                value={genText}
                onChange={(e) => setGenText(e.target.value)}
                placeholder={t('chat.drawPromptPlaceholder')}
                rows={4}
                disabled={genLoading}
                autoFocus
              />
            </div>
            {genLoading && <div style={{ padding: '8px 0', color: 'var(--color-text-secondary)' }}>{t('chat.generating')}</div>}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between', alignItems: 'center', marginTop: genLoading ? 0 : 8 }}>
              <button
                className="btn-ghost"
                disabled={genLoading || aiCompleteLoading || !genText.trim()}
                onClick={doAutocomplete}
              >
                {aiCompleteLoading ? t('chat.aiCompleting') : t('chat.aiCompletePrompt')}
              </button>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn-ghost" disabled={genLoading} onClick={() => setGenOpen(false)}>
                  {t('msg.editCancel')}
                </button>
                <button className="btn-primary" disabled={genLoading || !genText.trim()} onClick={doGenerate}>
                  {t('chat.drawImage')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 好感度变化提示（与主界面一致） */}
      {affinityPop && <div className="affinity-pop">{affinityPop}</div>}

      {(eventState || eventLoading) && (
        <RandomEventModal
          event={eventState}
          loading={eventLoading && !eventState}
          onChoose={(opt) => chooseOption(opt)}
          onAutoChoose={(opt) => chooseOption(opt, true)}
          onClose={() => {
            setEventState(null);
            setEventLoading(false);
            if (current) void api.eventClosed({ chatType: current.chat_type, chatId: current.chat_id });
          }}
        />
      )}

      {showGroupEditor && current?.chat_type === 'group' && (
        <GroupEditor
          group={{
            group_id: current.chat_id,
            group_name: current.name,
            member_ids: members.map((m) => m.id).join(','),
            created_at: '',
          }}
          onClose={closeGroupEditorLocked}
          onUpdated={onGroupEditorUpdatedLocked}
        />
      )}
      {promptView && (
        <div className="modal-mask" onClick={() => setPromptView(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520, width: '90%' }}>
            <div className="modal-head">
              <span>{t('msg.viewPrompt')}</span>
              <span className="modal-close" onClick={() => setPromptView(null)}>×</span>
            </div>
            <div className="modal-body">
              <div
                style={{
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  background: 'var(--color-input-bg)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '12px 14px',
                  fontSize: 14,
                  lineHeight: 1.6,
                }}
              >
                {promptView}
              </div>
            </div>
          </div>
        </div>
      )}
      {/* v2.3.94 P2-3：选取文字复制弹窗（镜像主窗 selectCopy 模态） */}
      {selectCopyText !== null && (
        <div className="modal-mask" onClick={closeSelectCopy}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520, width: '90%' }}>
            <div className="modal-title">{t('msg.selectCopyTitle')}</div>
            <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginBottom: 6 }}>
              {t('msg.selectCopyHint')}
            </div>
            <textarea
              ref={selectCopyRef}
              defaultValue={selectCopyText}
              readOnly
              autoFocus
              spellCheck={false}
              onSelect={() => setSelectCopied(false)}
              style={{
                width: '100%',
                minHeight: 160,
                maxHeight: 320,
                padding: 8,
                fontSize: 13,
                lineHeight: 1.5,
                fontFamily: 'inherit',
                color: 'var(--color-text)',
                background: 'var(--color-panel-alt)',
                border: '1px solid var(--color-border)',
                borderRadius: 8,
                resize: 'vertical',
              }}
            />
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12 }}>
              <button className="btn-secondary" onClick={closeSelectCopy}>{t('common.cancel')}</button>
              <button className="btn-primary" onClick={() => { void doCopySelected(); }}>
                {selectCopied ? t('msg.copied') : t('msg.copySelected')}
              </button>
            </div>
          </div>
        </div>
      )}
      <ToastView toast={toast} />
      <DynamicCursor />
      <ErrorBubble />
      <ClearChatModal
        open={clearOpen}
        onCancel={() => setClearOpen(false)}
        onConfirm={handleClearChat}
      />
      {/* 自适应故事线：悬停自动弹出、移开收回的侧边栏（不占聊天区） */}
      {storyOn && (
        <div
          ref={storiesRef}
          className={`stories${storiesDragging ? ' dragging' : ''}`}
          style={{ top: storiesTop, bottom: storiesBottom }}
          data-dragging={storiesDragging ? '' : undefined}
          onMouseEnter={onWrapperEnter}
          onMouseLeave={onWrapperLeave}
        >
          <div className="stories-tab" title={t('chat.stories')} onMouseEnter={onTabEnter} onPointerDown={onTabPointerDown} data-dragging={storiesDragging ? '' : undefined}>{t('chat.stories')}</div>
          <div className={`stories-panel${showStories ? ' open' : ''}`} onMouseEnter={onPanelEnter}>
              <div className="stories-head">
                <span>{t('chat.stories')}</span>
                <span className="stories-count">{storyNodes.length}</span>
              </div>
              <div className="stories-list">
                {storyNodes.length === 0 ? (
                  <div className="stories-empty">{t('chat.noNodes')}</div>
                ) : (
                  storyNodes.map((n) => (
                    <div
                      key={n.id}
                      className="story-node"
                      onClick={() => { if (editingNodeId !== n.id) gotoNode(n); }}
                      title={n.title}
                    >
                      {editingNodeId === n.id ? (
                        <>
                          <input
                            className="story-rename-input"
                            autoFocus
                            value={editingTitle}
                            onChange={(e) => setEditingTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                renameNode(n.id, editingTitle);
                                setEditingNodeId(null);
                              } else if (e.key === 'Escape') setEditingNodeId(null);
                            }}
                            onClick={(e) => e.stopPropagation()}
                          />
                          <button
                            className="story-del"
                            onClick={(e) => {
                              e.stopPropagation();
                              renameNode(n.id, editingTitle);
                              setEditingNodeId(null);
                            }}
                            title={t('common.save')}
                          >✓</button>
                          <button
                            className="story-del"
                            onClick={(e) => { e.stopPropagation(); setEditingNodeId(null); }}
                            title={t('common.cancel')}
                          >✕</button>
                        </>
                      ) : (
                        <>
                          <span className="story-title">{n.title}</span>
                          <button
                            className="story-del"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingNodeId(n.id);
                              setEditingTitle(n.title);
                            }}
                            title={t('chat.renameNode')}
                          >✏</button>
                          <button
                            className="story-del"
                            disabled={forking}
                            onClick={(e) => { e.stopPropagation(); forkFromNode(n); }}
                            title={t('chat.forkFromNode')}
                          >🌱</button>
                          <button
                            className="story-del"
                            onClick={(e) => { e.stopPropagation(); removeNode(n.id); }}
                            title={t('chat.deleteNode')}
                          >✕</button>
                        </>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
        </div>
      )}
      {/* 剧情节点横幅（1s 弹入 → 3.5s 停留 → 渐隐 + 音效，v2.3.37） */}
      <NodeBanner banner={nodeBanner} onDone={() => setNodeBanner(null)} />
    </div>
  );
};

/** v3.0.38：逐消息来源徽标样式（与主窗同口径，主题变量驱动满足 WCAG AA） */
const USAGE_BADGE_STYLE: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  padding: '1px 6px',
  borderRadius: 6,
  fontSize: 11,
  lineHeight: 1.5,
  background: 'var(--color-panel-alt)',
  border: '1px solid var(--color-border)',
  color: 'var(--color-text-secondary)',
};

const MiniMessageRow: React.FC<{
  msg: ChatMessage;
  onImage: (src: string) => void;
  avatarPath?: string;
  userAvatarPath?: string;
  showTts?: boolean;
  // v2.3.64：三个 AI 操作（续写 / 重写⟲ / AI 代写回复）——仅最后一条 AI 消息下方显示
  onAiAction?: (action: 'continue' | 'rewrite' | 'replyForUser') => Promise<void>;
  showAiActions?: boolean;
  aiActionBusy?: boolean;
  ttsState?: 'idle' | 'playing' | 'paused' | 'ready';
  onReplayTts?: () => void;
  onRegenerateTts?: () => void;
  hideReasoning?: boolean;
  onSpeak?: () => void;
  onReasoningCopied?: () => void;
  onQuickMemory?: (text: string) => void;
  onSaveImageMemory?: (msg: ChatMessage) => void;
  onRollback?: (msgId: number) => void;
  onDeleteMsg?: (msgId: number) => void;
  onCopy?: (text: string) => void;
  // v2.3.94 需求 10：第二个参数是发言人名（群聊按它解析该发言人的绑定音色；单聊忽略）
  onTranslate?: (text: string, senderName?: string) => void;
  onMarkNode?: (msg: ChatMessage) => void;
  onViewPrompt?: (prompt: string) => void; // 右键「查看提示词」：由父组件打开弹窗
  // v2.3.94 P2-3：右键菜单新增「从此处开启新对话(fork)」与「选取文字复制」，与主窗对齐
  onForkFromHere?: (msg: ChatMessage) => void;
  onSelectCopy?: (msg: ChatMessage) => void;
  failed?: { content: string; imagePaths: string[]; phase: 'full' | 'ai'; error: string } | null;
  searchResults?: SearchResultItem[];
  // 点击越界引用编号时展开本条回复下方的联网搜索结果列表
  onOpenSearch?: () => void;
  // ===== 伪流式输出（v2.3.34；v2.3.36 单一「动画速度」= 单字渐显时长，触发间隔自动推导）=====
  pseudoOn?: boolean;
  pseudoSpeed?: number; // 动画速度（秒/字 = 单字渐显时长）
  pseudoKey?: string;
  // v2.3.110 需求 2：原 animEnter / enterDelayMs 入场动画 props 已随入场动画删除。
  // v2.3.102 需求 2：上一条消息的时间戳，用于「同一分钟仅顶部显示」判定（与主窗同口径）
  prevTimestamp?: string;
  /** v3.0.30：聊天时间分组阈值（毫秒），由 settings.chatTimeGroupMinutes 派生 */
  timeThresholdMs?: number;
  // v2.3.102 需求 1：若本条用户消息 id 等于唯一锚点 id，则在其 .msg-body 内渲染「重发」按钮
  interruptedAnchorId?: number | null;
  onResendInterrupted?: (m: ChatMessage) => void;
  // v3.0.38：账本派生的逐消息来源与 Token 数（null 时安全降级为旧 token_used 显示）
  usageInfo?: { source: UsageSource; tokens: number } | null;
  tokenDisplayMode?: TokenDisplayMode;
}> = ({
  msg, onImage, avatarPath, userAvatarPath, showTts, ttsState, onAiAction, showAiActions, aiActionBusy, hideReasoning, onSpeak, onReplayTts, onRegenerateTts, onReasoningCopied,
  onQuickMemory, onSaveImageMemory, onRollback, onDeleteMsg, onCopy, onTranslate, onMarkNode, onViewPrompt, onForkFromHere, onSelectCopy, failed, searchResults, onOpenSearch,
  pseudoOn, pseudoSpeed, pseudoKey, prevTimestamp, timeThresholdMs, interruptedAnchorId, onResendInterrupted, usageInfo, tokenDisplayMode,
}) => {
  const { t } = useI18n();
  const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null);
  // v2.3.90：右键菜单的缩入（关闭）动画。
  // v2.3.104 R1：原「文字选中一键记忆弹窗」及其独立 retract 已整体移除，
  // 记忆入口收敛为右键菜单「一键记忆」按钮（保留于下方 portal）。
  const ctxMenu = useRetract(menuPos);
  // v2.3.104 R3：同气泡二次右键重定位 → 旧隐新弹并行（退役快照 + key 重挂载）
  const menuRelocate = useMenuRelocate(menuPos);
  // v2.3.63：已移除「撤回」渲染分支——历史 recalled 消息按普通消息显示，避免空白块

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    // 跨气泡协调：通知其他气泡关闭各自的右键菜单，保证一个聊天界面同时只有一个菜单
    window.dispatchEvent(new CustomEvent('nianyu:closeCtxMenu', { detail: msg.id }));
    setMenuPos({ x: e.clientX, y: e.clientY });
  };
  const closeMenu = () => { setMenuPos(null); };

  // 全局关闭菜单：左键点菜单外关闭；右键气泡交给 React onContextMenu 打开/重定位，不再在同事件里关闭导致二次右键失效；Esc 关闭
  useEffect(() => {
    if (!menuPos) return;
    const onDoc = (e: MouseEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && el.closest('.ctx-menu')) return;
      if (e.type === 'contextmenu' && el && el.closest('.msg-row')) return;
      setMenuPos(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setMenuPos(null); }
    };
    window.addEventListener('click', onDoc);
    window.addEventListener('contextmenu', onDoc);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', onDoc);
      window.removeEventListener('contextmenu', onDoc);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuPos]);

  // 跨气泡菜单协调：收到其他气泡的打开通知时关闭本气泡菜单，确保整窗唯一
  useEffect(() => {
    const onCloseOthers = (ev: Event) => {
      const detail = (ev as CustomEvent<unknown>).detail;
      if (detail !== msg.id) { setMenuPos(null); }
    };
    window.addEventListener('nianyu:closeCtxMenu', onCloseOthers);
    return () => window.removeEventListener('nianyu:closeCtxMenu', onCloseOthers);
  }, [msg.id]);

  // ===== 伪流式输出（v2.3.34）=====
  // 注意：本组 hook 必须放在下方任何 early-return 之前（规则：hook 调用顺序不可变）。
  // 判定：开启伪流式 + AI 消息 + 已定稿（不在流式中）+ 有正文 + 该消息被标记为「待逐字放出」
  const pseudoText = msg.content || '';
  const pseudoIsUser = msg.sender_type === 'user';
  const pseudoStreaming = msg.sender_type === 'ai' && (msg.id as number) < 0;
  const pseudoActive = !!pseudoOn && !pseudoIsUser && !pseudoStreaming && !!pseudoText.trim() && isPseudoPending(pseudoKey || '');
  const pseudoState = usePseudoReveal(pseudoText, pseudoActive, pseudoSpeed ?? 0.2);
  // 放完即清除标记，避免切换聊天回来后二次重播
  useEffect(() => {
    if (pseudoActive && !pseudoState.revealing) clearPseudoPending(pseudoKey || '');
  }, [pseudoActive, pseudoState.revealing, pseudoKey]);
  // 流式进行中：伪流式开启时气泡内先不显示正文（留到全部生成完毕后逐字放出），思维链照常实时显示
  const pseudoHideLive = !!pseudoOn && !!pseudoStreaming && !pseudoIsUser && !!pseudoText.trim();
  // 单字渐显动画时长 = 「动画速度」设置（pseudoSpeed 即 D，秒）；触发间隔由 usePseudoReveal 按 D/4 自动推导
  const pseudoCharDur = `${clampPseudoSpeed(pseudoSpeed ?? 0.8)}s`;

  if (msg.sender_type === 'system') {
    return <div className="system-msg" style={{ padding: '2px 8px' }}>{msg.content}</div>;
  }
  const isUser = msg.sender_type === 'user';
    const streaming = msg.sender_type === 'ai' && (msg.id as number) < 0;
  // v2.3.77：回复全部生成完毕（占位气泡与流式输出都结束）才让操作栏出现；生成过程中不可见。
  // v2.3.94 修正：CSS 表现由「缩回 / 弹出」（scale 过渡）改为「未就绪 visibility:hidden（保留占位）、
  // 就绪直接以正常大小出现」，本处状态逻辑不变。
  const streamed = !(streaming && !msg.content);
  const [actionBarVisible, setActionBarVisible] = useState(false);
  // v2.3.94 需求 2（与主窗同步）：弹出时机 = 生成完毕 **且** 伪流式逐字放完。
  // 原实现只看 streamed，开伪流式时按钮会在正文还没放完就弹出来。
  // 注意本文件的 streamed 口径比主窗松（真实消息恒为 true），但这不影响正确性：
  // 伪流式开启时 revealing 在放完前恒为 true，取与后行为与主窗一致。
  const actionBarGate = streamed && !pseudoState.revealing;
  useEffect(() => {
    if (!actionBarGate) { setActionBarVisible(false); return; }
    const id = requestAnimationFrame(() => setActionBarVisible(true));
    return () => cancelAnimationFrame(id);
  }, [actionBarGate]);
    const typing = streaming && !msg.content && !msg.reasoning;
    // 流式逐字渐显（v2.3.19）：每个新字固定 0.3s 渐显；输出停滞时仅最后一个字闪烁过渡（同主窗口逻辑）
    const [tailStalled, setTailStalled] = useState(false);
    useEffect(() => {
      const has = !!(msg.content && msg.content.trim());
      if (!streaming || !has) { setTailStalled(false); return; }
      setTailStalled(false);
      const t = window.setTimeout(() => setTailStalled(true), 340);
      return () => window.clearTimeout(t);
    }, [streaming, msg.content]);
    const streamTailClass = `stream-char${tailStalled ? ' stall' : ''}`;
  // 多图优先
  const imgs = msg.images && msg.images.length ? msg.images : msg.image_path ? [msg.image_path] : [];
  const hasText = !!(msg.content && msg.content.trim());

  // v2.3.104 R3：右键菜单项抽为局部 JSX，供「活菜单」与「退役快照」两个 portal 共用，
  // 保证快照与活菜单渲染内容一致（尺寸一致、无跳动）。快照侧 pointer-events:none，
  // 这些 onClick 不会被触发，保留是为内容完全同源。
  const menuItems = (
    <>
      <button className="ctx-menu-item" onClick={() => { onCopy?.(msg.content); closeMenu(); }}>{t('msg.copy')}</button>
      {msg.genPrompt && (
        <button className="ctx-menu-item" onClick={() => { onViewPrompt?.(msg.genPrompt!); closeMenu(); }}>{t('msg.viewPrompt')}</button>
      )}
      {onQuickMemory && <button className="ctx-menu-item" onClick={() => { onQuickMemory(msg.content); closeMenu(); }}>{t('msg.quickMemory')}</button>}
      {onTranslate && <button className="ctx-menu-item" onClick={() => { onTranslate(msg.content, msg.sender_name); closeMenu(); }}>{t('msg.translate')}</button>}
      {/* 朗读：任何有文本的气泡都可右键朗读（同主窗口） */}
      {hasText && (
        <>
          <button className="ctx-menu-item" onClick={() => { onSpeak?.(); closeMenu(); }}>
            {ttsState === 'playing' ? t('chat.ttsPause') : t('chat.ttsPlay')}
          </button>
          {/* v2.3.44：强制重新合成语音（忽略缓存）；平时播放/重播一律复用缓存 */}
          {onRegenerateTts && (
            <button className="ctx-menu-item" onClick={() => { onRegenerateTts(); closeMenu(); }}>
              {t('msg.regenerateTts')}
            </button>
          )}
        </>
      )}
      {onMarkNode && <button className="ctx-menu-item" onClick={() => { onMarkNode(msg); closeMenu(); }}>{t('chat.markNode')}</button>}
      {/* v2.3.94 P2-3：从此处开启新对话（镜像主窗 onForkFromHere） */}
      {onForkFromHere && (
        <button className="ctx-menu-item" onClick={() => { onForkFromHere(msg); closeMenu(); }}>
          {t('msg.forkFromHere')}
        </button>
      )}
      {/* v2.3.94 P2-3：选取文字复制（区别于上面的「复制」——后者直接复制整条） */}
      {onSelectCopy && hasText && (
        <button className="ctx-menu-item" onClick={() => { onSelectCopy(msg); closeMenu(); }}>
          {t('msg.selectCopy')}
        </button>
      )}
      {onSaveImageMemory && (msg.images?.length || msg.image_path) && (
        <button className="ctx-menu-item" onClick={() => { onSaveImageMemory(msg); closeMenu(); }}>{t('chat.drawMemory')}</button>
      )}
      {onRollback && <button className="ctx-menu-item ctx-menu-danger" onClick={() => { onRollback(msg.id); closeMenu(); }}>{t('msg.rollback')}</button>}
      {onDeleteMsg && <button className="ctx-menu-item ctx-menu-danger" onClick={() => { onDeleteMsg(msg.id); closeMenu(); }}>{t('msg.deleteMsg')}</button>}
    </>
  );

  // 联网搜索内联引用：仅 AI 消息启用 [n] 可点击。资料来源优先取随消息持久化的 search_results，
  // 缺失时回退到本次会话内存中按 streamId 分桶的搜索结果（两者顺序都与注入模型的编号一致）
  const msgSrSelf = (msg as any).search_results as SearchResultItem[] | undefined;
  const citeSrc = msgSrSelf && msgSrSelf.length ? msgSrSelf : searchResults && searchResults.length ? searchResults : undefined;
  const citeCitations = (!isUser && citeSrc && citeSrc.length)
    ? Object.fromEntries(citeSrc.map((r, idx) => [idx + 1, r.url]))
    : undefined;
  const citeOnClick = citeCitations
    ? (url: string) => { try { api?.openExternal?.(url); } catch { /* web/Capacitor 构建无此接口时忽略 */ } }
    : undefined;
  const citeOnMiss = citeCitations && onOpenSearch ? onOpenSearch : undefined;
  // 发送时间（气泡上方）：同一分钟仅顶部消息显示；否则显示 HH:MM（24 小时制）。
  // v2.3.102 需求 2（QA 复核修正）：**不再**显示本地化的「刚刚」文案。
  // 原因：时间标签恒在 44px 的头像列内（.msg-avatar-col，flex:0 0 44px），而 msg.justNow 的译文本宽度
  // 在 10 个 locale 里有 5 个超过 44px（西语「Hace un momento」≈82px 最甚），溢出会左右对称串出、压到旁边的气泡上。
  // HH:MM 由 getHours()/getMinutes() 生成、与 locale 无关、恒为 ~28px，故统一采用。
  const timeAbove = (() => {
    // v3.0.30：统一走 src/utils/chatTime.ts（只看时间戳、不看发送者，阈值来自设置）
    if (!shouldShowTime(prevTimestamp, msg.timestamp, timeThresholdMs)) return null;
    return formatClock(msg.timestamp);
  })();
  // v2.3.102 需求 2：本行是否真的会渲染头像。用户消息未设本人头像（userAvatarPath 为空）时不算，
  // 否则恒渲染的 44px 列 + 6px 外边距会在 row-reverse 下凭空占 50px 空白侧栏、挤压用户气泡。
  const hasAvatar = !isUser || !!userAvatarPath;
  return (
    <div className={`msg-row ${isUser ? 'user' : 'ai'}`} data-mid={msg.id} onContextMenu={handleContextMenu}>
      {/* v2.3.102 需求 2：头像 + 时间合成固定 44px 竖列（.msg-avatar-col），时间恒在头像正下方。
          仅「本行确有头像」（hasAvatar）时才用 44px 列；用户未设本人头像时该列为空，
          若仍渲染会在 row-reverse 下占 50px 空白侧栏挤压气泡，故退回把时间作为 .msg-row 直接子项
          （row-reverse 自动将其放到最右，.msg-time-above 自带 width:44px 居中）。 */}
      {hasAvatar ? (
        <div className="msg-avatar-col" style={{ marginRight: 6 }}>
          {!isUser ? (
            <div className="avatar" style={{ fontSize: 16 }}>
              {avatarPath ? <AvatarImg path={avatarPath} /> : '🤖'}
            </div>
          ) : userAvatarPath ? (
            <div className="avatar" style={{ fontSize: 16 }}>
              <AvatarImg path={userAvatarPath} />
            </div>
          ) : null}
          {timeAbove ? <div className="msg-time-above">{timeAbove}</div> : null}
        </div>
      ) : (
        timeAbove ? <div className="msg-time-above">{timeAbove}</div> : null
      )}
      {/* v2.3.78：加msg-body class —— flex 子项默认 min-width:auto，
          长消息会把该列撑出 .msg-row 宽度而换行，把气泡挤到头像下方（人物名称夹在中间）。*/}
      <div className="msg-body" style={{ maxWidth: '100%' }}>
        {!isUser && (
          <div className="sender">
            {msg.sender_name}
            {msg.from_proactive && (
              <span className="proactive-tag" title={t('msg.proactiveTitle')}>{t('msg.proactiveTag')}</span>
            )}
          </div>
        )}
        {typing ? (
          <div className="bubble">
            <div className="typing">
              <div className="typing-bar" />
            </div>
          </div>
        ) : (
          <>
            {(!isUser && msg.reasoning) || hasText || imgs.length > 0 ? (
              <div
                className={`bubble ${failed ? 'bubble-failed' : ''}`}
                style={pseudoActive ? ({ ['--pseudo-char-dur' as any]: pseudoCharDur }) : undefined}
              >
                {!isUser && msg.reasoning && (
                  <ReasoningBlock
                    reasoning={msg.reasoning}
                    defaultOpen={hideReasoning === false || (streaming && !msg.content)}
                    streaming={streaming && !msg.content}
                    onCopied={onReasoningCopied}
                  />
                )}
                {hasText && !pseudoHideLive && renderMarkdown(pseudoActive ? pseudoState.text : msg.content, {
                  citations: citeCitations,
                  onCite: citeOnClick,
                  onCiteMiss: citeOnMiss,
                  // 伪流式：单 tail 会被逐字触发频繁换字打断动画（字只渐显 1/4 就定格，观感为蹦字），
                  // 改用「5 字尾窗」：窗口内每个字挂载时各自渐显，落出窗口时动画已播完（v2.3.36）
                  streamTail: pseudoActive ? false : !!streaming,
                  pseudoTailCount: pseudoActive ? PSEUDO_QUEUE : 0,
                  streamTailClass: pseudoActive ? 'pseudo-char' : streamTailClass,
                })}
                {/* v3.0.1-beta.4：图片**放进气泡内部**（此前渲染在气泡外，导致图片显示在气泡下方）。
                    仅图片消息（无文本）时也要渲染本气泡 —— 否则会落进下面的 bubble-loading 分支，
                    表现为「发完图对方都回完了，用户气泡还在转圈加载」。 */}
                {imgs.length > 0 && <ImageGrid paths={imgs} onImage={onImage} failed={!!failed} />}

                {/* F6 修复：流式进行中始终在气泡内显示加载动画 */}
                {streaming && (
                  <span className="typing-inline" aria-label={t('chat.replying')} />
                )}
              </div>
            ) : (
              <div className="bubble bubble-loading">
                <div className="typing" aria-label={t('chat.replying')}>
                  <span className="typing-bar" />
                </div>
              </div>
            )}
          </>
        )}
        <div className="msg-meta">
          {/* v2.3.102 需求 2：时间已移到 .msg-avatar-col（头像正下方），此处仅保留 tokens / 操作栏 */}
          {!isUser && (usageInfo ? (
            (() => {
              const badge = formatUsageBadge(usageInfo.tokens, usageInfo.source, tokenDisplayMode || 'exact', t);
              return (
                <span
                  className="usage-badge"
                  data-usage-source={usageInfo.source}
                  title={usageSourceLabel(usageInfo.source, t)}
                  style={USAGE_BADGE_STYLE}
                >
                  {badge === '—' ? badge : t('chat.tokensUsed', { n: badge })}
                </span>
              );
            })()
          ) : (
            msg.token_used > 0 && <span>{t('chat.tokensUsed', { n: msg.token_used })}</span>
          ))}

          {/* v2.3.78：操作栏移至「消耗 N tokens」同一行右侧（与主窗同构）。
              语音组 🔊 ⟳：每条 AI 消息都有；AI 操作组 ✍ ⟲ 💬：仅最后一条 AI 消息显示。*/}
          {((showTts && msg.sender_type !== 'user') || (showAiActions && onAiAction && msg.sender_type !== 'user')) && (
          <div className={`msg-action-bar ${actionBarVisible ? 'is-in' : ''}`}>
            {/* 语音（位置从气泡内右侧移到气泡下方）*/}
            {showTts && (
              <>
                <button
                  type="button"
                  className="msg-ai-action-btn"
                  onClick={onSpeak}
                  title={
                    ttsState === 'playing'
                      ? t('chat.ttsPause')
                      : ttsState === 'paused'
                        ? t('chat.ttsResume')
                        : ttsState === 'ready'
                          ? t('chat.ttsReplay')
                          : t('chat.ttsPlay')
                  }
                >
                  {ttsState === 'playing' ? '⏸' : ttsState === 'paused' ? '▶' : '🔊'}
                </button>
                {(ttsState === 'playing' || ttsState === 'paused' || ttsState === 'ready') && (
                  <button
                    type="button"
                    className="msg-ai-action-btn"
                    onClick={onReplayTts}
                    title={t('chat.ttsReplayTip')}
                  >
                    ⟳
                  </button>
                )}
              </>
            )}
            {/* v2.3.65：分组隔断——左侧语音组（听这条消息），右侧 AI 操作组（让 AI 再干活）。
                两者用途不同，用竖线分开避免误点：顺时针 ⟳ 是语音重播、逆时针 ⟲ 是 AI 重写，
                方向相反极易混淆，隔断同时起到视觉分组作用。*/}
            {/* v2.3.103：隔断线常驻 DOM，用 .is-shown 切换显隐并带过渡动画（与主窗同构）。
                仅「朗读(🔊)」存在而无其它按钮时收起，出现 代写/重写/续写 等才展开。*/}
            {showTts && (
              <span
                className={`msg-action-divider ${showAiActions && onAiAction && !isUser ? 'is-shown' : ''}`}
                aria-hidden="true"
              />
            )}
            {/* v2.3.94 需求 2 连带修复（与主窗同步）：AI 操作组显式带上 showAiActions 门。
                语义依据（见上方 v2.3.78 注释）：语音组每条 AI 消息都有；AI 操作组仅最后一条显示。
                小窗此前靠外层 branch2 兜底，行为恰好正确，但这是隐式依赖 ——
                一旦有人调整容器门控（如主窗那样把语音组独立成门），✍ ⟲ 💬 就会到处冒。
                显式门控让意图不再依赖外层，两端语义也才对齐。 */}
            {showAiActions && onAiAction && !isUser && (<>


              <button
                type="button"
                className="msg-ai-action-btn"
                disabled={aiActionBusy}
                title={t('msg.aiContinue')}
                onClick={(e) => { e.stopPropagation(); void onAiAction?.('continue'); }}
              >
                ✍
              </button>
              <button
                type="button"
                className="msg-ai-action-btn"
                disabled={aiActionBusy}
                title={t('msg.aiRewrite')}
                onClick={(e) => { e.stopPropagation(); void onAiAction?.('rewrite'); }}
              >
                ⟲
              </button>
              <button
                type="button"
                className="msg-ai-action-btn"
                disabled={aiActionBusy}
                title={t('msg.aiReplyForUser')}
                onClick={(e) => { e.stopPropagation(); void onAiAction?.('replyForUser'); }}
              >
                💬
              </button>
              {aiActionBusy && <span className="msg-ai-actions-tip">{t('msg.aiActionWorking')}</span>}
            </>)}
          </div>
          )}
        {/* v2.3.107 需求 3：移入 .msg-body 内部 + 仅在确为锚点时渲染（与主窗同构）。
            原先挂在 .msg-row 下会被 row-reverse 横向 flex 挤到最右并裁掉。 */}
        {onResendInterrupted && interruptedAnchorId === msg.id && (
          <div className="msg-action-bar msg-resend-bar is-in">
            <button
              type="button"
              className="msg-resend-btn"
              disabled={aiActionBusy}
              title={t('chat.resendInterruptedTip')}
              onClick={() => onResendInterrupted(msg)}
            >
              {t('chat.resendInterrupted')}
            </button>
          </div>
        )}

        </div>
      </div>
      {/* 右键菜单：Portal 到 body，脱离 .app-root 的 transform/filter 包含块，避免 fixed 坐标相对祖先偏移。
          v2.3.104 R3：key={menuRelocate.seq} —— 同气泡二次右键重定位时 seq+1 强制重挂载，
          重放 popupLinearIn（跨气泡路径由 useRetract 既有 leaving 分支天然并行，不经此处）。 */}
      {ctxMenu.shown && (
        <CtxMenuPortal key={menuRelocate.seq} anchor={ctxMenu.shown} leaving={ctxMenu.leaving}>
          {menuItems}
        </CtxMenuPortal>
      )}
      {/* v2.3.104 R3：同气泡重定位的「退役快照」——旧坐标处的静态退场实例。
          className 命中 index.css 既有 `.ctx-menu.leaving`（popupLinearOut 0.15s forwards +
          pointer-events:none），零新增动画 CSS；内容与活菜单共用 menuItems 保证尺寸一致。
          卸载由 useMenuRelocate 的 scaledRetractMs(160) 定时器负责（不依赖 animationend）；
          zIndex 299 使其垫在活菜单（300）之下，旧隐新弹并行时新菜单始终在上。 */}
      {menuRelocate.retiring && (
        <CtxMenuPortal anchor={menuRelocate.retiring} leaving zIndex={299}>
          {menuItems}
        </CtxMenuPortal>
      )}
    </div>
  );
};

