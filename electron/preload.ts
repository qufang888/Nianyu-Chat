import { contextBridge, ipcRenderer, webUtils } from 'electron';

// v3.0.60：preload 在 document_start 同步写入 documentElement[data-theme]，
// 保证主窗 / 小窗 / 悬浮球三窗 / 通知窗 / 角色窗在首帧绘制前就是当前主题，
// 杜绝「弹出后才从旧主题渐变到新主题」的闪变。
function applyInitialThemeSync(): void {
  try {
    const theme = ipcRenderer.sendSync('theme:get-sync') as string | undefined;
    if (!theme) return;
    // tsconfig.node.json 不含 DOM lib：preload 运行在浏览器上下文，用 globalThis 取 document
    const doc = (globalThis as any).document as any;
    if (!doc) return;
    const set = () => doc.documentElement.setAttribute('data-theme', theme);
    if (doc.documentElement) set();
    else doc.addEventListener('readystatechange', set, { once: true });
  } catch { /* 开发环境 / 无主进程监听时静默回退到 CSS 默认主题 */ }
}
applyInitialThemeSync();
import type {
  UpdateStatus,
  Role,
  ChatMessage,
  Group,
  AffinityLogEntry,
  AppSettings,
  ChatListItem,
  SendMessageResult,
  ModelConfig,
  RoleStat,
  WorldBook,
  Rule,
  MemoryEntry,
  ErrorLogEntry,
  ProbeOptions,
  QueueSnapshot,
  QuickImportResult,
  QuickImportPreviewResult,
  CharacterImportResult,
  SceneImageStatusEvent,
  MomentMediaStatusEvent,
  VoiceListResult,
  ListVoicesOptions,
  DiaryEntry,
  DiaryAiResult,
  EncryptionStatus,
  BackupPeekInfo,
  PortableCreateResult,
  LegacyConvertResult,
  LegacyConversionReport,
  FontAsset,
  VideoGenerateOptions,
  UsageSummary,
  UsageRecord,
  UsageRecordFilter,
  ReconcileResult,
} from '../src/types';
import type { ImportCharacterResult } from '../src/utils/characterCard';

/**
 * 目录列表项（v2.3.97 自绘文件选择器的数据源）。
 * 与 `electron/dialogBridge.ts` 的同名接口同构 —— 两边各自独立声明，
 * 避免主进程侧模块被 renderer 的构建配置卷进来。
 */
export interface DirEntryFile {
  name: string;
  size: number;
  /** 修改时间（epoch ms） */
  mtime: number;
}

/** 左侧「位置」栏的快捷入口 */
export interface DirPlace {
  key: string;
  label: string;
  path: string;
}

/** `listDir` 返回值 */
export interface DirListing {
  dirs: string[];
  files: DirEntryFile[];
  cwd: string;
  /** 上级目录；已在根目录时为 null */
  parent: string | null;
  places: DirPlace[];
  error?: string | null;
}

/** `makeDir` 返回值 */
export interface MakeDirResult {
  ok: boolean;
  /** 成功时为新目录的绝对路径 */
  path?: string;
  /** 失败原因码（可读，见 dialogBridge.makeDirectory 注释） */
  error?: string;
}

// 悬浮球未读条目（与主进程 UnreadItem 结构一致）
type BallUnreadItem = {
  key: string;
  chatType: string;
  chatId: string;
  roleName: string;
  content: string;
  avatar: string;
  count: number;
  ts: number;
};

export interface NianyuAPI {
  getRoles: () => Promise<Role[]>;
  getRole: (id: string) => Promise<Role | undefined>;
  saveRole: (role: Role) => Promise<void>;
  // T01：删除内置人物卡会被主进程结构化拒绝（error:'protected'），不再是无返回值
  deleteRole: (id: string) => Promise<{ ok: boolean; error?: string }>;
  aiCompleteRole: (basic: Record<string, string>, modelId?: string) => Promise<string>;

  getChatList: () => Promise<ChatListItem[]>;
  getMessages: (type: string, id: string) => Promise<ChatMessage[]>;
  sendMessage: (p: {
    chatType: string;
    chatId: string;
    content: string;
    imagePath?: string | null;
  }) => Promise<SendMessageResult>;
  // 当前聊天生效模型（群聊返回 null）；用于流式开关显示/写入生效来源
  getChatModel: (chatType: string, chatId: string) => Promise<ModelConfig | null>;
  // MCP 服务器管理
  mcpStatus: () => Promise<any[]>;
  mcpAdd: (p: { key: string; config: { command: string; args?: string[]; env?: Record<string, string>; enabled?: boolean } }) => Promise<{ ok: boolean }>;
  mcpRemove: (key: string) => Promise<{ ok: boolean }>;
  mcpToggle: (key: string, enabled: boolean) => Promise<{ ok: boolean }>;
  sendUserMessage: (p: {
    chatType: string;
    chatId: string;
    content: string;
    imagePath?: string | null;
    imagePaths?: string[];
    visibleToGroup?: boolean;
    toMemory?: boolean;
  }) => Promise<ChatMessage>;
  sendAIMessages: (p: {
    chatType: string;
    chatId: string;
    content: string;
    imagePath?: string | null;
    imagePaths?: string[];
  }) => Promise<Omit<SendMessageResult, 'userMessage'>>;
  startStream: (p: {
    chatType: string;
    chatId: string;
    content: string;
    imagePath?: string | null;
    imagePaths?: string[];
    visibleToGroup?: boolean;
    toMemory?: boolean;
  }) => Promise<{ userMessage: ChatMessage; members: { streamId: string; roleId: string; roleName: string }[] }>;
  // 请求限速（QPS）状态查询
  rateInfo: (modelId: string) => Promise<{ enabled: boolean; limit: number; waitMs: number }>;
  // 请求队列（v2.3.46）：贴边排队面板
  queueSnapshot: () => Promise<QueueSnapshot>;
  queueReorder: (key: string, orderedIds: string[]) => Promise<{ ok: boolean }>;
  onQueueChanged: (cb: (data: QueueSnapshot) => void) => () => void;
  // 当前聊天参与限速的代表模型 id（单聊=角色模型；群聊=默认模型）
  getChatModelId: (chatType: string, chatId: string) => Promise<string>;
  /** v3.0.1-beta.4：当前聊天所用模型能否看图（发图时提示用户） */
  getChatVisionCapable: (chatType: string, chatId: string) => Promise<boolean>;
  // 翻译文本（右键菜单翻译）
  translate: (text: string) => Promise<{ ok: boolean; text?: string; error?: string }>;
  // 打断生成
  interruptStream: (chatId: string) => Promise<{ ok: boolean }>;
  groupContinue: (p: {
    chatId: string;
    forceRoleId?: string;
    visibleToGroup?: boolean;
    toMemory?: boolean;
  }) => Promise<{ ok: boolean; roleId?: string; roleName?: string; error?: string }>;
  // ===== 空闲主动回复 =====
  proactive: (p: {
    chatType: string;
    chatId: string;
    /** 'character'：桌宠气泡语句（静默降级 / 不打扰 / 主进程额外节流），v3.0.1-beta.9。 */
    source?: 'character';
    /**
     * 桌宠语句的最小请求间隔（毫秒）—— 渲染层按角色 speakRate 派生后带上（v3.0.3 方案 A）。
     * 主进程据此做护栏兜底，避免固定 30s 把 60 条/分压成 2 条/分。
     */
    targetIntervalMs?: number;
  }) => Promise<{ ok: boolean; roleId?: string; roleName?: string; content?: string; error?: string }>;
  // ===== 随机事件 =====
  randomEvent: (p: { chatType: string; chatId: string; theme?: string }) => Promise<{
    roleId: string;
    roleName: string;
    event: string;
    options: { text: string; affinity: number; mood: string }[];
  }>;
  chooseEvent: (p: {
    chatType: string;
    chatId: string;
    roleId: string;
    change: number;
    choiceText: string;
    eventText: string;
    mood?: string;
  }) => Promise<{ roleId: string; roleName: string; total: number; change: number; mood: string }>;

  // ===== 观察者模式（对局） =====
  observerSetMode: (p: {
    groupId: string;
    on: boolean;
    applyPreset?: boolean;
  }) => Promise<{ ok: boolean; archivePath?: string }>;
  observerSetConfig: (p: {
    groupId: string;
    patch: {
      freezeMemory?: boolean;
      observerNoEmotion?: boolean;
      privateWriteMemory?: boolean;
      privateAffectsEmotion?: boolean;
    };
  }) => Promise<{ ok: boolean }>;
  onGroupObserver: (cb: (e: any, data: { groupId: string; observerMode: boolean; config?: any }) => void) => () => void;
  offGroupObserver: (cb: (e: any, data: any) => void) => void;
  onNeedSpeaker: (cb: (data: { chatId: string; members: { id: string; name: string; avatar?: string }[] }) => void) => () => void;

  onSettingsChanged: (cb: (e: any, data: any) => void) => () => void;
  /** v3.0.60：主进程主题首帧同步（同步设置 data-theme，immediate=隐藏窗口瞬时收敛） */
  onThemeApply: (cb: (data: { theme: string; immediate?: boolean }) => void) => () => void;
  offSettingsChanged: (cb: (e: any, data: any) => void) => void;

  onSearchStatus: (cb: (e: any, data: any) => void) => () => void;
  offSearchStatus: (cb: (e: any, data: any) => void) => void;
  onSearchResults: (cb: (e: any, data: any) => void) => () => void;
  offSearchResults: (cb: (e: any, data: any) => void) => void;

  // 消息操作（v2.3.63：移除 recallMessage，新增 deleteMessageOnly / rollbackForEdit / aiAction）
  deleteMessageOnly: (msgId: number) => Promise<{ ok: boolean }>;
  rollbackMessages: (p: { chatType: string; chatId: string; fromMsgId: number }) => Promise<{ deletedMsgs: number; deletedMems: number; deletedMoments: number; deletedNodes: number }>;
  rollbackForEdit: (p: { chatType: string; chatId: string; fromMsgId: number }) => Promise<{ deletedMsgs: number; deletedMems: number; deletedMoments: number; deletedNodes: number }>;
  // v2.3.102 需求 1：打断后重发 —— 保留锚点用户消息、删其后全部 AI 回复及级联，并按正常路径重生成。
  regenerateReply: (p: { chatType: string; chatId: string; fromUserMsgId: number }) => Promise<{
    ok: boolean;
    error?: string;
    deletedMsgs: number;
    deletedMems: number;
    deletedMoments: number;
    deletedNodes: number;
    userMessage?: any;
    members?: { streamId: string; roleId: string; roleName: string }[];
  }>;
  // 消息下方三个 AI 操作：续写 / 重写 / AI 代写回复（replyForUser 只回填输入框，不落库）
  aiAction: (p: { chatType: string; chatId: string; action: 'continue' | 'rewrite' | 'replyForUser' }) => Promise<{ ok: boolean; content?: string; error?: string; message?: any }>;
  addQuickMemory: (p: { roleId: string; content: string }) => Promise<any>;

  // ===== v3.0.60 记忆混合检索与向量模型 =====
  searchMemories: (p: {
    query: string; roleId?: string; chatId?: string; worldId?: string;
    memoryLevel?: string; scope?: string; topK?: number;
  }) => Promise<any[]>;
  listVectorModels: () => Promise<any[]>;
  saveVectorModels: (patch: { vectorModels: any[]; activeVectorModelId?: string }) => Promise<{ ok: boolean }>;
  toggleVectorModel: (id: string, enabled: boolean) => Promise<{ ok: boolean }>;
  onMiniWindowSyncChat: (cb: (data: { chatType: string; chatId: string; name?: string }) => void) => () => void;

  onStreamChunk: (cb: (e: any, data: any) => void) => () => void;
  offStreamChunk: (cb: (e: any, data: any) => void) => void;
  onStreamStart: (cb: (e: any, data: any) => void) => () => void;
  offStreamStart: (cb: (e: any, data: any) => void) => void;
  onStreamDone: (cb: (e: any, data: any) => void) => () => void;
  offStreamDone: (cb: (e: any, data: any) => void) => void;
  onStreamUser: (cb: (e: any, data: any) => void) => () => void;
  offStreamUser: (cb: (e: any, data: any) => void) => void;
  onEventChosen: (cb: (e: any, data: any) => void) => () => void;
  offEventChosen: (cb: (e: any, data: any) => void) => void;
  sendIdleActivity: (chatKey: string) => void;
  idleGet: (chatKey: string) => Promise<number | null>;
  idleSet: (chatKey: string, ts: number) => void;
  onIdleActivity: (cb: (e: any, data: any) => void) => () => void;
  offIdleActivity: (cb: (e: any, data: any) => void) => void;
  // ===== v2.3.93：主动消息「等你回复」状态 =====
  /** 查询该聊天是否处于等待用户回复状态（开关关闭时恒 false） */
  isAwaitingReply: (chatType: string, chatId: string) => Promise<boolean>;
  /** 「我不回复」：与用户真的回复完全等价地解除等待，计时按「刚回复过」重新开始 */
  skipAwaitingReply: (chatType: string, chatId: string) => Promise<{ ok: boolean; wasAwaiting: boolean }>;
  /** 等待态变化广播（主进程驱动，多窗口同步刷新提示与按钮） */
  onAwaitingReply: (cb: (e: any, data: { chatKey: string; awaiting: boolean; reason?: string }) => void) => () => void;
  offAwaitingReply: (cb: (e: any, data: any) => void) => void;
  onIdleTick: (cb: (e: any, data: Record<string, number>) => void) => () => void;
  onRoleMood: (cb: (e: any, data: any) => void) => () => void;
  offRoleMood: (cb: (e: any, data: any) => void) => void;
  // 关系值（bond）变更广播：一端调整，主窗/小窗同步刷新展示
  onRoleBond: (cb: (e: any, data: { roleId: string }) => void) => () => void;
  offRoleBond: (cb: (e: any, data: any) => void) => void;
  onMomentsChanged: (cb: (e: any, data: { roleId: string; selfRoleId: string }) => void) => () => void;
  offMomentsChanged: (cb: (e: any, data: any) => void) => void;
  onMomentsAutoPosted: (cb: (e: any, data: { roleId: string; selfRoleId: string; roleName: string; count: number }) => void) => () => void;
  offMomentsAutoPosted: (cb: (e: any, data: any) => void) => void;
  // v3.0.31 多行为主动调度：自动随机事件信号 / 判定日志 / 状态摘要
  onAutoRandomEvent: (cb: (e: any, data: { chatType: string; chatId: string; roleId: string; window?: string; ts: number }) => void) => () => void;
  offAutoRandomEvent: (cb: (e: any, data: any) => void) => void;
  behaviorLogs: (p?: { behavior?: 'scene_image' | 'moment' | 'random_event'; limit?: number }) => Promise<any[]>;
  behaviorStatus: () => Promise<any>;
  // 故事线开关变更广播：一端开/关，主窗/小窗同步刷新展示
  onStoryChanged: (cb: (e: any, data: { chatType: string; chatId: string; enabled: boolean }) => void) => () => void;
  offStoryChanged: (cb: (e: any, data: any) => void) => void;
  eventClosed: (p: { chatType: string; chatId: string }) => Promise<void>;
  deleteChat: (type: string, id: string) => Promise<void>;
  copyChat: (type: string, id: string) => Promise<ChatListItem>;
  copyRole: (id: string, includeChats: boolean) => Promise<{ id: string; name: string } | undefined>;
  // 模型对比：同一问题并发发给 ≤3 个模型，返回耗时/token + 默认模型质量评分
  compareStart: (p: { question: string; modelIds: string[]; compareId?: string }) => Promise<{
    results: { modelId: string; modelName: string; content: string; promptTokens: number; completionTokens: number; elapsedMs: number; error: string }[];
    judgments: Record<string, { score: number; comment: string }>;
    totalMs: number;
    judgeModel: string;
  }>;
  // 模型对比渐进式广播（每个模型完成即推送结果，与角色记忆无关）
  onCompareResult: (cb: (_e: any, data: { compareId: string; modelId: string; modelName: string; content: string; promptTokens: number; completionTokens: number; elapsedMs: number; error: string }) => void) => () => void;
  // 逐模型独立评分开始时推送：前端据此显示「正在评分：模型名」横幅
  onCompareJudging: (cb: (_e: any, data: { compareId: string; modelId: string; modelName: string }) => void) => () => void;
  onCompareJudged: (cb: (_e: any, data: { compareId: string; judgments: Record<string, { score: number; comment: string }>; judgeModel: string }) => void) => () => void;
  onCompareDone: (cb: (_e: any, data: { compareId: string; totalMs: number }) => void) => () => void;
  renameChat: (type: string, id: string, name: string) => Promise<void>;
  resolveRoleId: (chatType: string, chatId: string) => Promise<string>;
  setStoryEnabled: (chatType: string, chatId: string, enabled: boolean) => Promise<void>;
  getStoryEnabled: (chatType: string, chatId: string) => Promise<boolean>;
  addStoryNode: (chatType: string, chatId: string, msgId: number, title: string) => Promise<number>;
  listStoryNodes: (chatType: string, chatId: string) => Promise<any[]>;
  removeStoryNode: (id: number) => Promise<void>;
  renameStoryNode: (id: number, title: string) => Promise<void>;
  forkChatFromNode: (chatType: string, chatId: string, nodeId: number) => Promise<{ chat_type: string; chat_id: string; name: string }>;
  // v2.3.94 需求 1：从任意消息分叉新对话（右键消息气泡 →「从此处开启新对话」）
  forkChatFromMessage: (chatType: string, chatId: string, msgId: number) => Promise<{ chat_type: string; chat_id: string; name: string }>;
  addMoment: (roleId: string, content: string, images: string[], scheduledAt?: string | null, selfRoleId?: string) => Promise<number>;
  listMoments: (roleId?: string, includeUnpublished?: boolean, selfRoleId?: string, favoritedOnly?: boolean) => Promise<any[]>;
  removeMoment: (id: number) => Promise<void>;
  updateMoment: (id: number, patch: Record<string, unknown>) => Promise<void>;
  publishDueMoments: () => Promise<number>;
  triggerRelationship: (chatType: string, chatId: string, roleId: string, withMoments?: boolean, doRelationship?: boolean) => Promise<{ ok: boolean; moments: number; relation?: string; error?: string }>;
  adjustBond: (roleId: string, delta: number) => Promise<number>;
  generateImage: (chatType: string, chatId: string, prompt: string) => Promise<{ ok: boolean; imagePath: string }>;
  generateVideo: (chatType: string, chatId: string, prompt: string, opts?: VideoGenerateOptions) => Promise<{ ok: boolean; started: boolean }>;
  generateImageFromImage: (
    chatType: string,
    chatId: string,
    prompt: string,
    imagePath: string,
    kind: 'image' | 'video',
    opts?: VideoGenerateOptions
  ) => Promise<{ ok: boolean; started?: boolean; imagePath?: string }>;
  /** v3.0.27：与 src/ipc.ts 同构，关闭进度卡时同步抑制悬浮球。 */
  dismissVideoProgress: (key: { chatType: string; chatId: string; prompt: string }) => Promise<{ ok: boolean }>;
  // AI 自动补全提示词（生图/生视频），调用默认模型，受 QPS 限速约束
  autocompletePrompt: (type: 'image' | 'video', text: string) => Promise<{ ok: boolean; prompt?: string; error?: string; rateLimited?: boolean; waitMs?: number }>;
  // 生视频进度/完成广播（主窗 + 小窗悬浮气泡订阅）
  onVideoProgress: (cb: (e: any, data: { chatType: string; chatId: string; prompt: string; percent: number; status?: string }) => void) => () => void;
  offVideoProgress: (cb: (e: any, data: any) => void) => void;
  onVideoDone: (cb: (e: any, data: { chatType: string; chatId: string; prompt: string; ok: boolean; imagePath?: string; error?: string; warn?: string[] }) => void) => () => void;
  offVideoDone: (cb: (e: any, data: any) => void) => void;
  // 异步场景生图状态广播（v2.3.81）：started / success / failed 三态，主界面与小窗都订阅。
  // 订阅函数返回退订函数，组件 unmount 时调用即可，无需再走 off。
  onSceneImageStatus: (cb: (e: any, data: SceneImageStatusEvent) => void) => () => void;
  offSceneImageStatus: (cb: (e: any, data: any) => void) => void;
  // 朋友圈自动配图 / 配视频状态广播（v2.3.88）：started / success / failed 三态。
  // 与 sceneImage:status 一样，订阅函数返回退订函数，组件 unmount 时调用即可。
  onMomentMediaStatus: (cb: (e: any, data: MomentMediaStatusEvent) => void) => () => void;
  offMomentMediaStatus: (cb: (e: any, data: any) => void) => void;
  saveImageMemory: (p: { roleId: string; imagePath: string; note?: string }) => Promise<any>;
  clearChatMessages: (chatType: string, chatId: string, withMemories: boolean) => Promise<{ deletedMsgs: number; deletedMems: number }>;
  syncAutoChat: (p: { chatId: string; action: 'start' | 'stop' }) => Promise<void>;
  syncMessages: (p: { chatType: string; chatId: string; action: 'cleared' | 'deleted' | 'rolledBack' }) => Promise<void>;
  onAutoChatSync: (cb: (data: { chatId: string; action: 'start' | 'stop' }) => void) => () => void;
  onMessagesSync: (cb: (data: { chatType: string; chatId: string; action: string }) => void) => () => void;
  onStreamRoundDone: (cb: (data: { chatId: string; chatType: string }) => void) => () => void;
  // 自动接话：单驱动器模式
  claimAutoChat: (chatId: string) => Promise<{ isDriver: boolean; ownerId?: number }>;
  releaseAutoChat: (chatId: string) => Promise<{ released: boolean }>;
  forceStopAutoChat: (chatId: string) => Promise<{ ok: boolean }>;
  updateAutoChatRound: (chatId: string, round: number) => Promise<void>;
  getAutoChatState: (chatId: string) => Promise<{ active: boolean; driverId?: number }>;
  onAutoChatDriver: (cb: (data: { chatId: string; action: 'start' | 'stop' | 'round'; driverId?: number; round?: number; reason?: string }) => void) => () => void;
  onClearFailed: (cb: (data: { chatId: string }) => void) => () => void;
  // 群成员编辑：单窗口锁
  openGroupEditor: (groupId: string) => Promise<{ ok: boolean; ownerId?: number }>;
  closeGroupEditor: (groupId: string) => Promise<{ ok: boolean }>;
  notifyGroupEditorSaved: (groupId: string) => Promise<void>;
  onGroupEditorState: (cb: (data: { groupId: string; action: 'opened' | 'closed' | 'saved'; ownerId: number }) => void) => () => void;

  getGroups: () => Promise<Group[]>;
  getGroup: (id: string) => Promise<Group | undefined>;
  saveGroup: (g: Group) => Promise<void>;
  deleteGroup: (id: string) => Promise<void>;
  convertGroupToSingle: (groupId: string, roleId: string) => Promise<void>;
  setGroupIgnoreConvert: (groupId: string, value: boolean) => Promise<void>;

  getAffinityLog: (roleId?: string) => Promise<AffinityLogEntry[]>;

  getGlobalTokens: () => Promise<number>;
  getRoleStats: () => Promise<RoleStat[]>;
  getModelStats: () => Promise<{ modelId: string; name: string; tokens: number; calls: number }[]>;
  // v3.0.38：统一账本四视图 / 明细 / 对账
  getUsageSummary: () => Promise<UsageSummary>;
  getUsageList: (filter?: UsageRecordFilter) => Promise<UsageRecord[]>;
  reconcileUsage: () => Promise<ReconcileResult>;

  // v2.3.94 需求 11：陪伴时长。上报的是**增量**，主进程累加（主窗/小窗同 key 不互相覆盖）
  addCompanionMs: (key: string, deltaMs: number) => Promise<number>;
  getCompanionMap: () => Promise<Record<string, number>>;
  getCompanionByRole: () => Promise<Record<string, number>>;
  resolveChatRoleId: (chatType: string, chatId: string) => Promise<string>;

  getSettings: () => Promise<AppSettings>;
  saveSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  resetSettings: (keepKeys?: boolean) => Promise<AppSettings>;
  deleteAllData: () => Promise<boolean>;
  setMenuLang: (lang: string) => Promise<void>;

  pickImage: () => Promise<string[] | null>;
  // v3.0.56：全自绘文件选择器（彻底替代 <input type="file">）
  pickFilesSelfDrawn: (p?: { accept?: string; multiple?: boolean; withDataUrl?: boolean; title?: string }) =>
    Promise<{ path: string; name: string; dataUrl?: string }[] | null>;
  getImage: (path: string) => Promise<string | null>;
  saveImage: (dataUrl: string) => Promise<string | null>;
  // 拖拽文件取本机路径（Electron 32 起 File.path 已移除，用 webUtils.getPathForFile）
  getPathForFile: (file: File) => string;
  // 快速导入（v2.3.51）：拖入窗口的文件路径批量导入
  importDroppedFiles: (paths: string[]) => Promise<QuickImportResult[]>;
  // 快速导入「预检」（v2.3.97）：**只读**解析拖入的文件，返回类型/摘要/失败原因，不落库。
  // 渲染层拿到结果弹确认弹窗后，才调 importDroppedFiles 真正导入。
  previewFiles: (paths: string[]) => Promise<QuickImportPreviewResult>;

  pickTextFile: (filters?: { name: string; extensions: string[] }[]) => Promise<{ path: string; content: string } | null>;
  // ===== 自定义音效 =====
  pickAudioFile: () => Promise<string | null>;
  setCustomSound: (p: { key: string; srcPath: string }) => Promise<string | null>;
  // ===== v3.0.31 字体导入（只落盘，不修改 settings.fontFamily）=====
  importFont: (srcPath: string) => Promise<FontAsset>;
  listFonts: () => Promise<FontAsset[]>;
  removeFont: (id: string) => Promise<boolean>;
  saveTextFile: (content: string, defaultName?: string) => Promise<string | null>;
  importCharacterCard: () => Promise<ImportCharacterResult | null>;

  pickBackupTarget: () => Promise<string | null>;
  createBackup: (destPath: string) => Promise<string>;
  pickRestoreFile: () => Promise<string | null>;
  restoreBackup: (zipPath: string) => Promise<void>;
  pickBackupDir: () => Promise<string | null>;
  exportBackup: () => Promise<string>;
  peekBackupVersion: (zipPath: string) => Promise<string | null>;
  // v3.0.19 可携带备份（只追加；上面 v1 签名保持不变）
  createPortableBackup: (destPath: string) => Promise<PortableCreateResult>;
  exportPortable: () => Promise<PortableCreateResult>;
  restorePortableBackup: (path: string, passphrase: string) => Promise<void>;
  peekBackupInfo: (path: string) => Promise<BackupPeekInfo>;
  // v3.0.31 旧 ZIP 真解析转换 / 兼容导入
  convertLegacyToV2: (zipPath: string) => Promise<LegacyConvertResult>;
  importLegacyZip: (zipPath: string) => Promise<{ report: LegacyConversionReport }>;

  // ===== 应用数据保存路径（实时数据，非备份）=====
  getDataPath: () => Promise<{ current: string; custom: string | null; def: string }>;
  setDataPath: (dir: string) => Promise<{ ok: boolean; error?: string }>;
  pickDataDir: () => Promise<string | null>;

  // ===== 错误日志 =====
  logAppError: (category: 'functional' | 'model' | 'other', message: string, detail?: string) => Promise<void>;
  getErrorLog: () => Promise<ErrorLogEntry[]>;
  clearErrorLog: () => Promise<void>;

  listModels: (cfg: ModelConfig) => Promise<string[]>;
  testModel: (cfg: ModelConfig) => Promise<{ ok: boolean; message: string }>;
  detectModel: (id: string, opts?: ProbeOptions, qpsOverride?: number) => Promise<{ ok: boolean; message: string; config: ModelConfig | null; undetected?: string[] }>;
  detectModelConfig: (cfg: Partial<ModelConfig>, opts?: ProbeOptions) => Promise<{ ok: boolean; message: string; config: ModelConfig | null; undetected?: string[] }>;
  detectAllModels: (opts?: ProbeOptions) => Promise<{
    results: Array<{
      id: string;
      name: string;
      ok: boolean;
      message: string;
      supportsImages: boolean | null;
      supportsTools: boolean | null;
      supportsJson: boolean | null;
      supportsNsfw: boolean | null;
      supportsThinkLevel: boolean | null;
      maxContext: number | null;
      undetected: string[];
    }>;
  }>;

  debugStart: () => Promise<{ ok: boolean; already?: boolean; error?: string }>;
  debugTrigger: (kind: string, chatType: string, chatId: string) => Promise<{ ok: boolean; message?: string; error?: string }>;
  debugEnd: () => Promise<{ ok: boolean; restored?: number; error?: string; report?: Record<string, { time: string; message: string }[]> }>;
  transcribeAudio: (data: Uint8Array) => Promise<string>;
  /** v3.0.66：预热内置离线 ASR（录音开始时调用，提前加载模型） */
  warmupBuiltinAsr: () => Promise<boolean>;
  textToSpeech: (text: string, roleId?: string, forceRegenerate?: boolean) => Promise<string>;
  /**
   * 拉取 TTS 音色列表。
   * 不传 opts → 返回 string[]（与 v2.3.22 起的旧行为完全一致，设置页等旧调用点无需改动）。
   * 传 opts   → 返回 VoiceListResult（带 reason 分类，供「人物音色绑定」区分
   *             「该提供商无音色列表端点 → 引导手填」与「网络/密钥错误 → 提示重试」）。
   */
  listVoices: (opts?: ListVoicesOptions) => Promise<string[] | VoiceListResult>;

  miniOpen: (p?: {
    initialChat?: { chatType: string; chatId: string; isObserverPrivate?: boolean };
  }) => Promise<void>;
  miniGetInitial: () => Promise<{ chatType: string; chatId: string; isObserverPrivate?: boolean } | null>;
  miniHide: () => Promise<void>;
  miniSetOnTop: (v: boolean) => Promise<void>;
  miniSetOpacity: (v: number) => Promise<void>;
  onMiniSwitch: (cb: (e: any, data: { chatType: string; chatId: string; isObserverPrivate?: boolean } | null) => void) => () => void;
  offMiniSwitch: (cb: (e: any, data: any) => void) => void;
  showMainWindow: () => Promise<void>;

  windowControl: (action: 'minimize' | 'maximize' | 'unmaximize' | 'close') => void;
  windowDragTo: (x: number, y: number) => void;
  /** v3.0.57：真实屏幕光标 DIP 坐标（原生滑块/滚动条拖动兜底，仅按下期间轮询） */
  cursorScreenPoint: () => Promise<{ x: number; y: number }>;
  beginMaxDragRestore: (req: { screenX: number; screenY: number; ratioX: number; ratioY: number }) => Promise<{
    restored: boolean;
    normalBounds?: { x: number; y: number; width: number; height: number };
    workArea?: { x: number; y: number; width: number; height: number };
    firstFrame?: { x: number; y: number };
  }>;
  onWindowStateChange: (cb: (isMaximized: boolean) => void) => void;
  offWindowStateChange: (cb: (isMaximized: boolean) => void) => void;
  onShowAbout: (cb: () => void) => void;
  offShowAbout: (cb: () => void) => void;

  // ===== 桌面悬浮球（双窗口：球窗 + 面板窗共用本 preload，渲染端按 ?role 取用）=====
  ballDragStart: (gx: number, gy: number) => void;
  ballDragEnd: () => Promise<boolean>;
  // 切换球窗鼠标穿透：true=透明区穿透到下层窗口（仅球体/角标可交互），false=整体可交互
  ballSetIgnore: (ignore: boolean) => void;
  // 切换面板窗鼠标穿透：true=透明区穿透（仅面板/菜单可交互），false=整体可交互
  panelIgnore: (ignore: boolean) => void;
  // hover 上报：球体 mouseenter/leave（主进程状态机据此展开/防抖收起面板）
  ballHoverBall: (v: boolean) => void;
  // v3.0.62：悬浮球气泡功能已取消，仅保留快捷聊天面板与右键菜单
  // hover 上报：面板 mouseenter/leave/mousemove（只参与收起判定，永不触发展开）
  panelHoverPanel: (v: boolean) => void;
  // 球右键：主进程计算异侧位置并弹出独立菜单窗（menuWindow）
  ballCtxMenu: () => void;
  // 切换菜单窗鼠标穿透：true=透明区穿透，false=整体可交互（菜单 DOM 悬停时）
  menuIgnore: (ignore: boolean) => void;
  // 渲染端通知主进程：菜单缩入动画已播完（主进程 hide 菜单窗并复位状态）
  menuHideDone: () => void;
  // 渲染端主动强制收起面板（球左键唤出主窗 / 面板条目跳转小窗后）
  ballCollapse: () => void;
  // 主进程推送：面板弹出（携带四向方向，渲染端镜像布局 + linear 弹出）
  onPanelShow: (cb: (d: { h: 'right' | 'left'; v: 'down' | 'up' }) => void) => () => void;
  // 主进程推送：面板收回（渲染端播 linear 收回动画，窗口由主进程隐藏）
  onPanelHide: (cb: () => void) => () => void;
  // 主进程推送：拖动中换向重弹（携带新方向，渲染端镜像布局 + 重播弹出动画）
  onPanelLayout: (cb: (d: { h: 'right' | 'left'; v: 'down' | 'up' }) => void) => () => void;
  // 主进程推送：菜单窗弹出（渲染端播 linear 弹出动画）
  onMenuShow: (cb: () => void) => () => void;
  // 主进程推送：菜单窗收回（渲染端播 linear 缩入动画后回发 menuHideDone）
  onMenuHide: (cb: () => void) => () => void;
  // v3.0.62：主进程推送：拖球顶边/遮球时菜单先播 linear 缩回（不回发 menuHideDone、不隐藏窗口）
  onMenuReflow: (cb: () => void) => () => void;
  // v3.0.62：主进程推送：菜单按 calcMenuRect() 重设 bounds 后重播 linear 弹出
  onMenuLayout: (cb: () => void) => () => void;
  // 主进程推送：拖拽中 mouseup 丢失自愈（球贴边钳制时窗外 mouseup 穿透丢失），
  // 渲染端据此复位拖拽状态（dragging=false、移除 .dragging、解绑 window mouseup）
  onBallDragForceEnd: (cb: () => void) => () => void;
  // 主进程推送：球窗拖拽中（true=拖动开始 / false=拖动结束）。面板窗据此在拖拽期间
  // 压制自身动态光标，确保「整机只有一个光标」（拖球时球窗独占，面板不亮第二个光标）。
  onBallDragging: (cb: (dragging: boolean) => void) => () => void;
  // v2.3.119：主进程推送：悬浮球右键菜单弹出。球窗/面板窗据此立即隐藏自身动态光标
  // （菜单窗独占光标），避免鼠标划向菜单时出现两个光标。
  onBallMenuOpen: (cb: () => void) => () => void;
  ballActivate: () => void;
  ballQuit: () => void;
  ballSetEnabled: (enabled: boolean) => void;
  ballSetAlwaysOnTop: (v: boolean) => void; // 切换悬浮球置顶
  ballCloseSession: () => void; // 本次关闭悬浮球（不持久化，重启恢复）
  // ===== 桌面角色（V3）：透明置顶角色窗 / 穿透路由 / 弹簧拖拽 / 右键菜单 =====
  dcSetIgnore: (ignore: boolean) => void;
  dcDragStart: (gx: number, gy: number) => void;
  dcDragEnd: () => void;
  dcSetAlwaysOnTop: (v: boolean) => void;
  dcSetPassThroughLock: (v: boolean) => void;
  dcSetEnabled: (v: boolean) => void;
  dcSetActive: (id: string) => void;
  dcSetScale: (id: string, scale: number) => void;
  /**
   * v3.0.3 预览通道（v3.0.12 语义细化）：滚轮每档 / 舞台手势中间值，主进程经
   * ResizeCoalescer 每帧至多同步一次窗口尺寸并推给该角色窗做本地预览。
   * **不落盘、不广播**；最终提交仍走 dcSetScale（滚轮停手 180ms / 舞台手势末一次）。
   */
  dcSetScaleLive: (id: string, scale: number) => void;
  /** 订阅预览值（主进程 → 角色窗）。 */
  onDcScalePreview: (cb: (d: { id: string; scale: number }) => void) => () => void;
  dcGetState: (id?: string) => Promise<{ runtime: any; characters: any[]; active: any | null; character?: any | null }>;
  dcOpenChat: (chat: { type: 'single' | 'group'; id: string; name?: string }) => void;
  dcOpenCollection: () => void;
  /** 右键菜单「打开角色舞台」：带角色 id 唤起主窗，自动打开该角色的 CharacterStage */
  dcOpenStage: (id: string) => void;
  dcShowWindow: () => void;
  /** 右键菜单「隐藏角色」：关闭本窗对应角色的桌面显示（enabled=false），面板「显示」勾同步取消；主开关不动 */
  dcHideCharacter: (id: string) => void;
  dcReposition: (x: number, y: number) => void;
  // 素材层（V3）：角色包导入 / 删除 / 运行库
  dcPickImport: (mode: 'file' | 'folder') => Promise<{ canceled: boolean; results: CharacterImportResult[] }>;
  dcImportPaths: (paths: string[]) => Promise<{ handled: boolean; results: CharacterImportResult[] }>;
  dcDeleteCharacter: (id: string) => Promise<boolean>;
  dcRuntimeDir: () => Promise<string>;
  dcRuntimeStatus: () => Promise<{ dir: string; cubism4: boolean; cubism2: boolean }>;
  dcOpenRuntimeDir: () => Promise<boolean>;
  onDcState: (cb: (data: any) => void) => () => void;
  onDcOpenChat: (cb: (chat: any) => void) => () => void;
  onDcOpenCollection: (cb: () => void) => () => void;
  onDcOpenStage: (cb: (id: string) => void) => () => void;
  /** 桌宠气泡：绑定对话来了新消息时，主进程定向推送到该角色窗。 */
  onDcChatMessage: (cb: (d: { content: string; senderType?: string }) => void) => () => void;
  // 主进程推送：全局光标相对角色窗左上角的 DIP 坐标（≈30Hz），渲染层据此让眼神全屏跟随。
  onDcCursor: (cb: (data: { x: number; y: number }) => void) => () => void;
  setActiveChat: (type: string, id: string) => void; // 通知主进程当前聊天（主动消息未读判断）
  // v2.3.88：上报主窗当前一级视图（'chats' | 'contacts' | ... | 'moments'）。
  // 供朋友圈自动配图 / 配视频的状态提醒判断「用户此刻是否正停在朋友圈页」——
  // 在该页弹站内 Toast，不在该页则由主进程弹后台提醒卡片。
  setActiveView: (view: string) => void;
  ballOpenChat: (chat: { chatType: string; chatId: string; name: string }) => void;
  ballGetUnread: () => Promise<{ count: number; items: BallUnreadItem[] }>;
  onBallUnread: (cb: (data: { count: number; items: BallUnreadItem[] }) => void) => () => void;
  offBallUnread: (cb: (data: any) => void) => void;
  onBallBlur: (cb: () => void) => () => void;
  // 系统光标是否在悬浮球窗口内（主进程轮询推送；false=已移出窗口，渲染端据此隐去动态光标）
  onBallCursorWindow: (cb: (inside: boolean) => void) => () => void;
  // v2.3.117：单光标所有权——面板窗是否为当前光标 owner（主进程轮询推送）。
  // false=光标在球/菜单/窗外，面板窗据此立即隐藏自身动态光标（保证整机只有一个光标）。
  onPanelCursorWindow: (cb: (owns: boolean) => void) => () => void;
  // v2.3.126（P2-A）：面板「可交互态」通道（主进程权威，level 推 + 3px 迟滞）。
  // true=光标在面板不透明命中区内（面板窗可交互）；false=不在（含透明边距 → 点击穿透到下层）。
  onPanelInteractive: (cb: (interactive: boolean) => void) => () => void;
  // v2.3.x：主进程推送：系统光标位于悬浮球某窗矩形内（owner=ball/panel/menu）时，
  // 主窗/小窗据此立即隐藏自身动态光标（加 cursor-gate-off 门控类 + 派发合成 mouseout），
  // 保证「整机只有一个光标」且光标不被困在小窗矩形内；covered=false 时移除门控、恢复显示。
  onMainCursorWindow: (cb: (covered: boolean) => void) => () => void;
  // v2.3.x：小窗专用单光标通道（与主窗 main:cursor-window 相互独立）。主进程向小窗推
  // mini:cursor-window，小窗据此隐藏自身动态光标，避免「小窗压在主窗上方时主窗与小窗双光标」。
  onMiniCursorWindow: (cb: (covered: boolean) => void) => () => void;
  onBallVideoProgress: (cb: (data: { percent: number; statusText: string }) => void) => () => void;
  offBallBlur: (cb: () => void) => void;

  // ===== 世界书 =====
  listWorldBooks: () => Promise<WorldBook[]>;
  getWorldBook: (id: string) => Promise<WorldBook | undefined>;
  saveWorldBook: (wb: WorldBook) => Promise<void>;
  deleteWorldBook: (id: string) => Promise<void>;
  copyWorldBook: (id: string) => Promise<WorldBook | null>;
  importWorldBook: (content: string, name: string) => Promise<WorldBook>;
  getEffectiveWorldBookId: (chatType: string, chatId: string) => Promise<string>;

  // ===== 规则库 =====
  listRules: () => Promise<Rule[]>;
  saveRule: (rule: Rule) => Promise<void>;
  deleteRule: (id: string) => Promise<void>;
  copyRule: (id: string) => Promise<Rule | null>;
  importRule: (content: string, name: string) => Promise<Rule>;

  // ===== 记忆 =====
  listMemories: (roleId?: string) => Promise<MemoryEntry[]>;
  addMemory: (m: Omit<MemoryEntry, 'id' | 'created_at' | 'updated_at'>) => Promise<MemoryEntry>;
  updateMemory: (id: string, content: string) => Promise<void>;
  deleteMemory: (id: string) => Promise<void>;
  extractMemories: (chatType: string, chatId: string) => Promise<number>;
  summarizeMemories: (chatType: string, chatId: string) => Promise<{ ok: boolean; count: number; message: string }>;
  markChatRead: (chatType: string, chatId: string, lastId?: number) => Promise<{ ok: boolean; watermark: number }>;
  onChatReadUpdated: (cb: (data: { chatKey: string; watermark: number }) => void) => () => void;

  // ===== 插件（导入 / 列表 / 启停 / 删除 / 受控调用） =====
  importPlugin: (content: string, name: string) => Promise<{ kind: 'worldbook' | 'rule' | 'role' | 'plugin'; id: string; name: string }>;
  listPlugins: () => Promise<import('../src/types').Plugin[]>;
  removePlugin: (id: string) => Promise<{ ok: boolean }>;
  togglePlugin: (id: string, enabled: boolean) => Promise<{ ok: boolean; plugin?: import('../src/types').Plugin }>;
  callPluginTool: (pluginId: string, toolName: string, arg: string) => Promise<{ ok: boolean; text?: string; error?: string; category?: string }>;
  /** v3.0.30：manifest 解析预览（只解析校验，不落库不执行） */
  parsePluginManifest: (raw: string) => Promise<import('../src/types').PluginManifestParseResult>;
  /** v3.0.30：插件工具最近调用诊断 */
  listPluginInvocations: () => Promise<import('../src/types').PluginToolInvocationView[]>;
  clearPluginInvocations: () => Promise<{ ok: boolean }>;
  // ===== 技能（v2.3.92；纯提示词注入，不执行脚本）=====
  importSkill: (content: string, fileName: string) => Promise<import('../src/types').SkillImportResult>;
  listSkills: () => Promise<import('../src/types').Skill[]>;
  removeSkill: (id: string) => Promise<{ ok: boolean }>;
  toggleSkill: (id: string, enabled: boolean) => Promise<{ ok: boolean }>;
  // v2.3.93 内置技能：恢复为随念语附带的版本 / 列出可恢复的被删内置技能
  restoreBuiltinSkill: (id: string) => Promise<{ ok: boolean }>;
  listDismissedBuiltins: () => Promise<{ id: string; name: string; description: string }[]>;
  // v3.0.1：查询某场对话当前生效的技能名（聊天气泡下方「正在调用 Skill」状态展示用）
  getActiveSkillNames: (chatType: string, chatId: string, roleId?: string) => Promise<string[]>;
  // v3.0.30：资源按需加载（纯文本，不执行脚本）与调用状态追踪
  listSkillResources: (id: string) => Promise<import('../src/types').SkillResource[]>;
  addSkillResource: (id: string, name: string, content: string) => Promise<import('../src/types').SkillResourceResult>;
  removeSkillResource: (id: string, name: string) => Promise<{ ok: boolean }>;
  listSkillInvocations: () => Promise<import('../src/types').SkillInvocationView[]>;
  clearSkillInvocations: () => Promise<{ ok: boolean }>;

  // v3.0.30：狗头军师完整插件（知识库 / 工具 / 工作流 / 配置 / 执行记录）
  goutouManifest: () => Promise<string>;
  goutouStatus: () => Promise<import('../src/types').GoutouStatusView>;
  goutouConfig: (patch: Record<string, unknown>) => Promise<{ ok: boolean; config: import('../src/types').GoutouPluginConfig }>;
  goutouKnowledgeImport: (fileName: string, content: string, scope?: string) => Promise<{ ok: boolean; error?: unknown; doc?: unknown }>;
  goutouKnowledgeList: (scope?: string) => Promise<import('../src/types').GoutouKnowledgeDocView[]>;
  goutouKnowledgeDelete: (docId: string, scope?: string) => Promise<{ ok: boolean }>;
  goutouKnowledgeRebuild: () => Promise<{ ok: boolean; summary: unknown; indexKeys: number }>;
  goutouKnowledgeSearch: (query: string, topK?: number, scope?: string) => Promise<{ scope: string; text: string; result: unknown }>;
  goutouProfileList: (scope?: string) => Promise<unknown[]>;
  goutouProfileDelete: (subject: string, scope?: string) => Promise<{ ok: boolean }>;
  goutouToolCall: (toolName: string, argsJson: string) => Promise<{ ok: boolean; text?: string; error?: string }>;
  goutouWorkflowRun: (query: string, mode?: 'auto' | 'manual') => Promise<import('../src/types').GoutouWorkflowView>;
  goutouWorkflowStatus: () => Promise<{ state: string; last?: unknown; summary: string; count: number }>;

  // ===== 软件更新（v2.3.45）=====
  checkUpdate: (manual?: boolean) => Promise<UpdateStatus>;
  updateStatus: () => Promise<UpdateStatus>;
  downloadUpdate: () => Promise<UpdateStatus>;
  openUpdateFolder: () => Promise<boolean>;
  installUpdate: () => Promise<boolean>;
  openReleasePage: () => Promise<boolean>;
  dismissUpdate: (version: string) => Promise<boolean>;
  onUpdateStatus: (cb: (e: any, data: UpdateStatus) => void) => () => void;

  // ===== 确认对话框 =====
  showConfirm: (message: string, title?: string) => Promise<boolean>;
  // v2.3.97：自绘弹窗回传通道（主进程请求 → 渲染层弹 → 回传）。
  // 注意 `showConfirm` 的 channel 名与签名**保持不变**（仍是 invoke('app:confirm')），
  // 所以 17 处调用点零改动；渲染层只是额外订阅这两个「推送 + 回传」通道。
  /** 订阅主进程推送的确认框请求；返回退订函数 */
  onConfirmAsk: (cb: (req: { id: number; message: string; title?: string; danger?: boolean }) => void) => () => void;
  /** 回传确认框结果 */
  confirmReply: (id: number, ok: boolean) => void;
  /** 订阅主进程推送的文件选择器请求；返回退订函数 */
  onFilePickAsk: (
    cb: (req: {
      id: number;
      kind: 'open' | 'save' | 'directory';
      title?: string;
      filters?: { name: string; extensions: string[] }[];
      multiple?: boolean;
      defaultName?: string;
      startDir?: string;
      unique?: boolean;
    }) => void
  ) => () => void;
  /** 回传文件选择结果（取消回传 null） */
  filePickReply: (id: number, paths: string[] | null) => void;
  /** 列出目录内容（自绘文件选择器的数据源；纯只读） */
  listDir: (p?: { dir?: string }) => Promise<DirListing>;
  /**
   * v2.3.97：新建单层文件夹（补回旧 showOpenDialog 的 createDirectory 能力）。
   * ⚠️ 这是**写操作**，主进程侧有三层校验（父目录存在且为目录 / 名称单段白名单 / 只建一层），
   * 且**绝不覆盖**已存在的同名目录。见 electron/dialogBridge.ts 的 makeDirectory。
   */
  makeDir: (p: { parentDir: string; name: string }) => Promise<MakeDirResult>;

  // ===== 后台消息提醒卡片 =====
  notifyCard: (p: { chatType: string; chatId: string; name: string; roleName: string; content: string }) => Promise<void>;
  onNotifyData: (cb: (e: any, data: any) => void) => () => void;
  notifyOpen: (chat: { chatType: string; chatId: string; name: string }) => Promise<void>;
  notifyClose: () => Promise<void>;
  notifyIgnoreMouse: (ignore: boolean) => Promise<void>;

  // ===== 主窗打开指定会话（消息提醒卡片点击） =====
  onAppOpenChat: (cb: (e: any, data: any) => void) => () => void;

  // ===== 主进程错误推送 =====
  onAppError: (cb: (data: { message: string; cause: string; solution: string; lang: string }) => void) => () => void;
  offAppError: (cb: (data: any) => void) => void;
  // 模型回复错误（非致命）：推送一个非模态气泡，由 ErrorBubble 组件接收
  onModelError: (cb: (data: { code: string; message: string; detail?: string; status?: number; diagnosis?: { kind: string; source: string; status?: number; signals?: string[]; what?: string; why?: string; action?: string; recovery?: string }; cause: string; solution: string; lang: string; roleName?: string }) => void) => () => void;
  offModelError: (cb: (data: any) => void) => void;

  // ===== 打开外部网页（点击联网搜索结果编号） =====
  openExternal: (url: string) => void;

  // ===== v3.0.18 日记与加密（追加，不影响任何既有通道；cursor 段零改动）=====
  /** v3.0.22：幂等兼容迁移结果（有变更才落盘/广播）。 */
  diaryEnsureMigrated: () => Promise<{
    migratedDiaries: number;
    migratedSummaries: number;
    targetSelfRoleId: string | null;
  }>;
  diaryList: (selfRoleId?: string) => Promise<DiaryEntry[]>;
  diaryGet: (id: string) => Promise<DiaryEntry | undefined>;
  diaryCreate: (p: { selfRoleId: string; date: string; title?: string; content: string }) => Promise<DiaryEntry>;
  diaryUpdate: (id: string, patch: Partial<DiaryEntry>) => Promise<DiaryEntry>;
  diaryDelete: (id: string) => Promise<boolean>;
  diaryRegenerateComments: (id: string, roleIds?: string[]) => Promise<DiaryAiResult>;
  diaryCommentRegenerateOne: (id: string, roleId: string) => Promise<DiaryAiResult>;
  diaryReplyAdd: (id: string, commentId: string, text: string) => Promise<{
    ok: boolean;
    reply?: import('../src/types').DiaryCommentReply;
    error?: string;
  }>;
  diarySummarize: (id: string, roleIds?: string[]) => Promise<DiaryAiResult>;
  diaryListOrphans: () => Promise<DiaryEntry[]>;
  diaryReassignOrphans: (from: string, to: string) => Promise<number>;
  encryptionStatus: () => Promise<EncryptionStatus>;
  onDiaryChanged: (cb: (payload: { diaryId: string; kind: 'comments' | 'summary' | 'entry' }) => void) => () => void;
  onDiaryOpen: (cb: (payload: { diaryId: string; commentId?: string }) => void) => () => void;
  convertLegacyBackup: (zipPath: string) => Promise<string>;
}

const windowStateListeners = new Map<
  (isMaximized: boolean) => void,
  (_e: unknown, isMaximized: boolean) => void
>();

/**
 * 桌面角色导航意图的「缓存 + 订阅后重放」机制（P2-2）。
 *
 * 背景：主界面被关闭后重建时，主进程在新 webContents 的 did-finish-load 时刻 send
 * 'dc:open-chat' / 'dc:open-collection' / 'dc:open-stage'。preload 的 ipcRenderer.on
 * 此时已注册（preload 早于 did-finish-load 执行），消息不会丢；但此刻 React 组件尚未
 * mount、渲染层的 onDcOpenXxx 订阅还没建立 —— 裸 listener 把事件直接 cb 出去无人接收，
 * 意图就此丢失，表现为「关闭主界面后第一次点击仍然没反应（第二次才会好）」。
 *
 * 做法：给这类「一次性导航意图」加一层 pending 缓存。消息到达时若尚无订阅者，则存入
 * pending；渲染层注册订阅的那一刻，若存在 pending 立即重放并清空（重放后清空，
 * 保证实时到达与重放不会触发两次）。
 *
 * 注：本块必须位于 api 对象定义之前 —— pending 是 const 声明，存在 TDZ，
 * 放在 api 之后虽因箭头函数延迟求值而恰好可用，但语义脆弱、易被后续改动踩坏。
 */
type PendingIntent<T> = { value: T | null; subscribed: boolean };

const pendingDcOpenChat: PendingIntent<any> = { value: null, subscribed: false };
const pendingDcOpenCollection: PendingIntent<void> = { value: null, subscribed: false };
const pendingDcOpenStage: PendingIntent<string> = { value: null, subscribed: false };

/**
 * 订阅一个「可缓存重放」的 ipc 通道。
 * @param channel IPC 通道名
 * @param pending 该通道的状态槽（模块级常量，保证同一通道共享同一槽）
 * @param cb 订阅回调
 * @param map 把 IPC 载荷转换为要投递给 cb 的参数（void 表示无载荷）
 */
function subscribeWithReplay<T>(
  channel: string,
  pending: PendingIntent<T>,
  cb: (payload: T) => void,
  map: (raw: any) => T,
): () => void {
  const listener = (_e: any, raw: any) => {
    if (pending.subscribed) {
      // 已有订阅者：直接转发（并清空可能残留的 pending，保证只触发一次）
      pending.value = null;
      cb(map(raw));
      return;
    }
    // 无订阅者：缓存意图，等订阅建立后重放
    pending.value = map(raw);
  };
  ipcRenderer.on(channel, listener);
  pending.subscribed = true;
  // 订阅建立：若期间有缓存意图，立即重放一次并清空
  if (pending.value !== null && pending.value !== undefined) {
    const v = pending.value;
    pending.value = null;
    cb(v);
  }
  return () => {
    ipcRenderer.removeListener(channel, listener);
    pending.subscribed = false;
  };
}

const api: NianyuAPI = {
  getRoles: () => ipcRenderer.invoke('roles:list'),
  getRole: (id) => ipcRenderer.invoke('roles:get', id),
  saveRole: (role) => ipcRenderer.invoke('roles:save', role),
  deleteRole: (id) => ipcRenderer.invoke('roles:delete', id),
  aiCompleteRole: (basic, modelId) => ipcRenderer.invoke('roles:aiComplete', basic, modelId),

  getChatList: () => ipcRenderer.invoke('chats:list'),
  getMessages: (type, id) => ipcRenderer.invoke('chats:messages', type, id),
  sendMessage: (p) => ipcRenderer.invoke('chats:send', p),
  getChatModel: (chatType: string, chatId: string) => ipcRenderer.invoke('chat:getModel', chatType, chatId),
  mcpStatus: () => ipcRenderer.invoke('mcp:status'),
  mcpAdd: (p) => ipcRenderer.invoke('mcp:add', p),
  mcpRemove: (key: string) => ipcRenderer.invoke('mcp:remove', key),
  mcpToggle: (key: string, enabled: boolean) => ipcRenderer.invoke('mcp:toggle', key, enabled),
  sendUserMessage: (p) => ipcRenderer.invoke('chats:sendUser', p),
  sendAIMessages: (p) => ipcRenderer.invoke('chats:sendAI', p),
  startStream: (p) => ipcRenderer.invoke('chats:stream', p),
  rateInfo: (modelId) => ipcRenderer.invoke('chats:rateInfo', modelId),
  // ===== 请求队列（v2.3.46）=====
  queueSnapshot: () => ipcRenderer.invoke('queue:snapshot'),
  queueReorder: (key: string, orderedIds: string[]) => ipcRenderer.invoke('queue:reorder', key, orderedIds),
  onQueueChanged: (cb: (data: QueueSnapshot) => void) => {
    const listener = (_e: any, data: any) => cb(data);
    ipcRenderer.on('queue:changed', listener);
    return () => ipcRenderer.removeListener('queue:changed', listener);
  },
  getChatModelId: (chatType, chatId) => ipcRenderer.invoke('chats:activeModel', chatType, chatId),
  getChatVisionCapable: (chatType, chatId) => ipcRenderer.invoke('chats:visionCapable', chatType, chatId),
  translate: (text) => ipcRenderer.invoke('chats:translate', text),
  interruptStream: (chatId) => ipcRenderer.invoke('chats:interrupt', chatId),
  groupContinue: (p) => ipcRenderer.invoke('chats:groupContinue', p),
  proactive: (p) => ipcRenderer.invoke('chats:proactive', p),
  randomEvent: (p) => ipcRenderer.invoke('chats:randomEvent', p),
  chooseEvent: (p) => ipcRenderer.invoke('chats:chooseEvent', p),

  // ===== 观察者模式（对局） =====
  observerSetMode: (p) => ipcRenderer.invoke('observer:setMode', p),
  observerSetConfig: (p) => ipcRenderer.invoke('observer:setConfig', p),
  // 消息操作
  deleteMessageOnly: (msgId) => ipcRenderer.invoke('messages:deleteOnly', msgId),
  rollbackMessages: (p) => ipcRenderer.invoke('messages:rollback', p.chatType, p.chatId, p.fromMsgId),
  rollbackForEdit: (p) => ipcRenderer.invoke('messages:rollbackForEdit', p.chatType, p.chatId, p.fromMsgId),
  regenerateReply: (p) => ipcRenderer.invoke('messages:regenerateReply', p),
  aiAction: (p) => ipcRenderer.invoke('chats:aiAction', p),
  addQuickMemory: (p) => ipcRenderer.invoke('memories:addQuick', p),
  onGroupObserver: (cb) => {
    const listener = (e: any, data: any) => cb(e, data);
    ipcRenderer.on('group:observer', listener);
    return () => ipcRenderer.removeListener('group:observer', listener);
  },
  offGroupObserver: () => {},
  onNeedSpeaker: (cb) => {
    const listener = (_e: any, data: any) => cb(data);
    ipcRenderer.on('group:needSpeaker', listener);
    return () => ipcRenderer.removeListener('group:needSpeaker', listener);
  },

  // 设置变更广播：主窗/小窗同步刷新（世界书/身份/背景/开关等）
  onSettingsChanged: (cb) => {
    const listener = (e: any, data: any) => cb(e, data);
    ipcRenderer.on('settings:changed', listener);
    return () => ipcRenderer.removeListener('settings:changed', listener);
  },
  offSettingsChanged: () => {},
  // v3.0.60：主题首帧同步推送（同步写 data-theme，不等 getSettings 异步回包）
  onThemeApply: (cb) => {
    const listener = (_e: any, data: { theme: string; immediate?: boolean }) => cb(data);
    ipcRenderer.on('theme:apply', listener);
    return () => ipcRenderer.removeListener('theme:apply', listener);
  },

  // 联网搜索状态广播（searching / done / failed），供聊天界面提示
  onSearchStatus: (cb) => {
    const listener = (e: any, data: any) => cb(e, data);
    ipcRenderer.on('search:status', listener);
    return () => ipcRenderer.removeListener('search:status', listener);
  },
  offSearchStatus: () => {},

  // 联网搜索结果广播（原始检索结果），供聊天界面折叠展示
  onSearchResults: (cb) => {
    const listener = (e: any, data: any) => cb(e, data);
    ipcRenderer.on('search:results', listener);
    return () => ipcRenderer.removeListener('search:results', listener);
  },
  offSearchResults: () => {},

  // 在 preload 内部创建 listener 包装并返回 unsubscribe，避免 contextBridge
  // 跨边界导致 on/off 传入的回调被包装成不同代理、无法正确移除监听（监听器累积）。
  onStreamChunk: (cb) => {
    const listener = (e: any, data: any) => cb(e, data);
    ipcRenderer.on('stream:chunk', listener);
    return () => ipcRenderer.removeListener('stream:chunk', listener);
  },
  offStreamChunk: () => {},
  onStreamStart: (cb) => {
    const listener = (e: any, data: any) => cb(e, data);
    ipcRenderer.on('stream:start', listener);
    return () => ipcRenderer.removeListener('stream:start', listener);
  },
  offStreamStart: () => {},
  onStreamDone: (cb) => {
    const listener = (e: any, data: any) => cb(e, data);
    ipcRenderer.on('stream:done', listener);
    return () => ipcRenderer.removeListener('stream:done', listener);
  },
  offStreamDone: () => {},
  onStreamUser: (cb) => {
    const listener = (e: any, data: any) => cb(e, data);
    ipcRenderer.on('stream:user', listener);
    return () => ipcRenderer.removeListener('stream:user', listener);
  },
  offStreamUser: () => {},
  onVideoProgress: (cb) => {
    const listener = (e: any, data: any) => cb(e, data);
    ipcRenderer.on('video:progress', listener);
    return () => ipcRenderer.removeListener('video:progress', listener);
  },
  offVideoProgress: () => {},
  onVideoDone: (cb) => {
    const listener = (e: any, data: any) => cb(e, data);
    ipcRenderer.on('video:done', listener);
    return () => ipcRenderer.removeListener('video:done', listener);
  },
  offVideoDone: () => {},
  onSceneImageStatus: (cb) => {
    const listener = (e: any, data: any) => cb(e, data);
    ipcRenderer.on('sceneImage:status', listener);
    return () => ipcRenderer.removeListener('sceneImage:status', listener);
  },
  offSceneImageStatus: () => {},
  onMomentMediaStatus: (cb) => {
    const listener = (e: any, data: any) => cb(e, data);
    ipcRenderer.on('momentMedia:status', listener);
    return () => ipcRenderer.removeListener('momentMedia:status', listener);
  },
  offMomentMediaStatus: () => {},
  onEventChosen: (cb) => {
    const listener = (e: any, data: any) => cb(e, data);
    ipcRenderer.on('event:chosen', listener);
    return () => ipcRenderer.removeListener('event:chosen', listener);
  },
  offEventChosen: () => {},
  sendIdleActivity: (chatKey) => ipcRenderer.send('idle:set', { chatKey, ts: Date.now() }),
  idleGet: (chatKey) => ipcRenderer.invoke('idle:get', chatKey),
  idleSet: (chatKey, ts) => ipcRenderer.send('idle:set', { chatKey, ts }),
  // ===== v2.3.93：主动消息「等你回复」查询 / 解除 / 广播 =====
  isAwaitingReply: (chatType, chatId) => ipcRenderer.invoke('idle:isAwaitingReply', { chatType, chatId }),
  skipAwaitingReply: (chatType, chatId) => ipcRenderer.invoke('proactive:skipAwaitingReply', { chatType, chatId }),
  onAwaitingReply: (cb) => {
    const listener = (e: any, data: any) => cb(e, data);
    ipcRenderer.on('proactive:awaiting', listener);
    return () => ipcRenderer.removeListener('proactive:awaiting', listener);
  },
  offAwaitingReply: (cb) => {
    if (typeof cb === 'function') ipcRenderer.removeListener('proactive:awaiting', cb as any);
  },
  onIdleActivity: (cb) => {
    const listener = (e: any, data: any) => cb(e, data);
    ipcRenderer.on('idle:activity', listener);
    return () => ipcRenderer.removeListener('idle:activity', listener);
  },
  offIdleActivity: () => {},
  onIdleTick: (cb) => {
    const listener = (e: any, data: any) => cb(e, data);
    ipcRenderer.on('idle:tick', listener);
    return () => ipcRenderer.removeListener('idle:tick', listener);
  },
  onRoleMood: (cb) => {
    const listener = (e: any, data: any) => cb(e, data);
    ipcRenderer.on('role:mood', listener);
    return () => ipcRenderer.removeListener('role:mood', listener);
  },
  offRoleMood: () => {},
  onRoleBond: (cb) => {
    const listener = (e: any, data: any) => cb(e, data);
    ipcRenderer.on('role:bond', listener);
    return () => ipcRenderer.removeListener('role:bond', listener);
  },
  offRoleBond: () => {},
  onMomentsChanged: (cb) => {
    const listener = (e: any, data: any) => cb(e, data);
    ipcRenderer.on('moments:changed', listener);
    return () => ipcRenderer.removeListener('moments:changed', listener);
  },
  offMomentsChanged: () => {},
  onMomentsAutoPosted: (cb) => {
    const listener = (e: any, data: any) => cb(e, data);
    ipcRenderer.on('moments:autoPosted', listener);
    return () => ipcRenderer.removeListener('moments:autoPosted', listener);
  },
  offMomentsAutoPosted: () => {},
  onAutoRandomEvent: (cb) => {
    const listener = (e: any, data: any) => cb(e, data);
    ipcRenderer.on('behavior:autoRandomEvent', listener);
    return () => ipcRenderer.removeListener('behavior:autoRandomEvent', listener);
  },
  offAutoRandomEvent: () => {},
  behaviorLogs: (p) => ipcRenderer.invoke('behavior:logs', p),
  behaviorStatus: () => ipcRenderer.invoke('behavior:status'),
  onStoryChanged: (cb) => {
    const listener = (e: any, data: any) => cb(e, data);
    ipcRenderer.on('story:changed', listener);
    return () => ipcRenderer.removeListener('story:changed', listener);
  },
  offStoryChanged: () => {},
  eventClosed: (p) => ipcRenderer.invoke('chats:eventClosed', p),
  deleteChat: (type, id) => ipcRenderer.invoke('chats:delete', type, id),
  copyChat: (type, id) => ipcRenderer.invoke('chats:copy', type, id),
  copyRole: (id, includeChats) => ipcRenderer.invoke('roles:copy', id, includeChats),
  compareStart: (p) => ipcRenderer.invoke('compare:start', p),
  onCompareResult: (cb) => { const l = (_e: any, d: any) => cb(_e, d); ipcRenderer.on('compare:result', l); return () => ipcRenderer.removeListener('compare:result', l); },
  onCompareJudging: (cb) => { const l = (_e: any, d: any) => cb(_e, d); ipcRenderer.on('compare:judging', l); return () => ipcRenderer.removeListener('compare:judging', l); },
  onCompareJudged: (cb) => { const l = (_e: any, d: any) => cb(_e, d); ipcRenderer.on('compare:judged', l); return () => ipcRenderer.removeListener('compare:judged', l); },
  onCompareDone: (cb) => { const l = (_e: any, d: any) => cb(_e, d); ipcRenderer.on('compare:done', l); return () => ipcRenderer.removeListener('compare:done', l); },
  renameChat: (type, id, name) => ipcRenderer.invoke('chats:rename', type, id, name),
  resolveRoleId: (chatType, chatId) => ipcRenderer.invoke('chats:resolveRole', chatType, chatId),
  setStoryEnabled: (chatType, chatId, enabled) => ipcRenderer.invoke('chats:setStory', chatType, chatId, enabled),
  getStoryEnabled: (chatType, chatId) => ipcRenderer.invoke('chats:getStory', chatType, chatId),
  addStoryNode: (chatType, chatId, msgId, title) => ipcRenderer.invoke('chats:addStoryNode', chatType, chatId, msgId, title),
  listStoryNodes: (chatType, chatId) => ipcRenderer.invoke('chats:listStoryNodes', chatType, chatId),
  removeStoryNode: (id) => ipcRenderer.invoke('chats:removeStoryNode', id),
  renameStoryNode: (id, title) => ipcRenderer.invoke('chats:renameStoryNode', id, title),
  forkChatFromNode: (chatType, chatId, nodeId) => ipcRenderer.invoke('chats:forkFromNode', chatType, chatId, nodeId),
  // v2.3.94 需求 1：从任意消息分叉新对话
  forkChatFromMessage: (chatType, chatId, msgId) => ipcRenderer.invoke('chats:forkFromMessage', chatType, chatId, msgId),
  addMoment: (roleId, content, images, scheduledAt, selfRoleId) => ipcRenderer.invoke('moments:add', roleId, content, images, scheduledAt, selfRoleId),
  listMoments: (roleId, includeUnpublished, selfRoleId, favoritedOnly) => ipcRenderer.invoke('moments:list', roleId, includeUnpublished, selfRoleId, favoritedOnly),
  removeMoment: (id) => ipcRenderer.invoke('moments:remove', id),
  updateMoment: (id, patch) => ipcRenderer.invoke('moments:update', id, patch),
  publishDueMoments: () => ipcRenderer.invoke('moments:publishDue'),
  triggerRelationship: (chatType, chatId, roleId, withMoments, doRelationship) => ipcRenderer.invoke('relationship:trigger', chatType, chatId, roleId, withMoments, doRelationship),
  adjustBond: (roleId, delta) => ipcRenderer.invoke('role:adjustBond', roleId, delta),
  generateImage: (chatType, chatId, prompt) => ipcRenderer.invoke('image:generate', chatType, chatId, prompt),
  generateVideo: (chatType, chatId, prompt, opts) => ipcRenderer.invoke('video:generate', chatType, chatId, prompt, opts),
  generateImageFromImage: (chatType, chatId, prompt, imagePath, kind, opts) =>
    ipcRenderer.invoke('image:generateFromImage', chatType, chatId, prompt, imagePath, kind, opts),
  dismissVideoProgress: (key) => ipcRenderer.invoke('video:dismiss', key),
  autocompletePrompt: (type, text) => ipcRenderer.invoke('prompts:autocomplete', { type, text }),
  saveImageMemory: (p) => ipcRenderer.invoke('memory:saveImage', p),
  clearChatMessages: (chatType, chatId, withMemories) => ipcRenderer.invoke('chats:clearMessages', chatType, chatId, withMemories),
  // 窗口间同步
  syncAutoChat: (p) => ipcRenderer.invoke('chat:syncAutoChat', p),
  syncMessages: (p) => ipcRenderer.invoke('chat:syncMessages', p),
  onAutoChatSync: (cb) => {
    const listener = (_e: any, data: any) => cb(data);
    ipcRenderer.on('chat:autoChatSync', listener);
    return () => ipcRenderer.removeListener('chat:autoChatSync', listener);
  },
  onMessagesSync: (cb) => {
    const listener = (_e: any, data: any) => cb(data);
    ipcRenderer.on('chat:messagesSync', listener);
    return () => ipcRenderer.removeListener('chat:messagesSync', listener);
  },
  onStreamRoundDone: (cb) => {
    const listener = (_e: any, data: any) => cb(data);
    ipcRenderer.on('stream:roundDone', listener);
    return () => ipcRenderer.removeListener('stream:roundDone', listener);
  },
  // 自动接话：单驱动器模式
  claimAutoChat: (chatId) => ipcRenderer.invoke('chat:autoChat:claim', chatId),
  releaseAutoChat: (chatId) => ipcRenderer.invoke('chat:autoChat:release', chatId),
  forceStopAutoChat: (chatId) => ipcRenderer.invoke('chat:autoChat:forceStop', chatId),
  updateAutoChatRound: (chatId, round) => ipcRenderer.invoke('chat:autoChat:round', chatId, round),
  getAutoChatState: (chatId) => ipcRenderer.invoke('chat:autoChat:state', chatId),
  onAutoChatDriver: (cb) => {
    const listener = (_e: any, data: any) => cb(data);
    ipcRenderer.on('chat:autoChat:driver', listener);
    return () => ipcRenderer.removeListener('chat:autoChat:driver', listener);
  },
  onClearFailed: (cb) => {
    const listener = (_e: any, data: any) => cb(data);
    ipcRenderer.on('chat:clearFailed', listener);
    return () => ipcRenderer.removeListener('chat:clearFailed', listener);
  },
  // 群成员编辑：单窗口锁
  openGroupEditor: (groupId) => ipcRenderer.invoke('chat:groupEditor:open', groupId),
  closeGroupEditor: (groupId) => ipcRenderer.invoke('chat:groupEditor:close', groupId),
  notifyGroupEditorSaved: (groupId) => ipcRenderer.invoke('chat:groupEditor:saved', groupId),
  onGroupEditorState: (cb) => {
    const listener = (_e: any, data: any) => cb(data);
    ipcRenderer.on('chat:groupEditor:state', listener);
    return () => ipcRenderer.removeListener('chat:groupEditor:state', listener);
  },

  getGroups: () => ipcRenderer.invoke('groups:list'),
  getGroup: (id) => ipcRenderer.invoke('groups:get', id),
  saveGroup: (g) => ipcRenderer.invoke('groups:save', g),
  deleteGroup: (id) => ipcRenderer.invoke('groups:delete', id),
  convertGroupToSingle: (groupId, roleId) =>
    ipcRenderer.invoke('groups:convertToSingle', groupId, roleId),
  setGroupIgnoreConvert: (groupId, value) =>
    ipcRenderer.invoke('groups:setIgnoreConvert', groupId, value),

  getAffinityLog: (roleId) => ipcRenderer.invoke('affinity:log', roleId),

  getGlobalTokens: () => ipcRenderer.invoke('stats:tokens'),
  getRoleStats: () => ipcRenderer.invoke('stats:roles'),
  getModelStats: () => ipcRenderer.invoke('stats:modelUsage'),
  getUsageSummary: () => ipcRenderer.invoke('stats:usageSummary'),
  getUsageList: (filter?: UsageRecordFilter) => ipcRenderer.invoke('usage:list', filter),
  reconcileUsage: () => ipcRenderer.invoke('usage:reconcile'),

  // v2.3.94 需求 11：陪伴时长心跳（传增量，主进程累加并节流落盘）
  addCompanionMs: (key, deltaMs) => ipcRenderer.invoke('companion:add', { key, deltaMs }),
  getCompanionMap: () => ipcRenderer.invoke('companion:all'),
  getCompanionByRole: () => ipcRenderer.invoke('companion:byRole'),
  resolveChatRoleId: (chatType, chatId) => ipcRenderer.invoke('chat:roleId', { chatType, chatId }),

  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (patch) => ipcRenderer.invoke('settings:save', patch),
  resetSettings: (keepKeys) => ipcRenderer.invoke('settings:reset', keepKeys),
  deleteAllData: () => ipcRenderer.invoke('app:deleteAllData'),
  setMenuLang: (lang) => ipcRenderer.invoke('app:setMenuLang', lang),

  pickImage: () => ipcRenderer.invoke('dialog:pickImage'),
  pickFilesSelfDrawn: (p) => ipcRenderer.invoke('dialog:pickFilesSelfDrawn', p),
  getImage: (path) => ipcRenderer.invoke('image:get', path),
  saveImage: (dataUrl) => ipcRenderer.invoke('image:save', dataUrl),
  getPathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return '';
    }
  },
  importDroppedFiles: (paths) => ipcRenderer.invoke('import:dropFiles', paths),
  // v2.3.97：拖入文件的「预检」——只读解析，返回类型/摘要/失败原因，不落库。
  // 渲染层拿到结果弹确认弹窗后，才调 importDroppedFiles 真正导入。
  previewFiles: (paths) => ipcRenderer.invoke('import:previewFiles', paths),

  pickTextFile: (filters) => ipcRenderer.invoke('file:pickText', filters),
  pickAudioFile: () => ipcRenderer.invoke('sound:pick'),
  setCustomSound: (p) => ipcRenderer.invoke('sound:setCustom', p),
  importFont: (srcPath) => ipcRenderer.invoke('font:import', srcPath),
  listFonts: () => ipcRenderer.invoke('font:list'),
  removeFont: (id) => ipcRenderer.invoke('font:remove', id),
  saveTextFile: (content, defaultName) => ipcRenderer.invoke('file:saveText', content, defaultName),
  importCharacterCard: () => ipcRenderer.invoke('character:importCard'),

  pickBackupTarget: () => ipcRenderer.invoke('backup:pickTarget'),
  createBackup: (destPath) => ipcRenderer.invoke('backup:create', destPath),
  pickRestoreFile: () => ipcRenderer.invoke('backup:pickFile'),
  restoreBackup: (zipPath) => ipcRenderer.invoke('backup:restore', zipPath),
  pickBackupDir: () => ipcRenderer.invoke('backup:pickDir'),
  exportBackup: () => ipcRenderer.invoke('backup:export'),
  peekBackupVersion: (zipPath: string) => ipcRenderer.invoke('backup:peekVersion', zipPath),
  // v3.0.19 可携带备份（只追加）
  createPortableBackup: (destPath) => ipcRenderer.invoke('backup:createPortable', destPath),
  exportPortable: () => ipcRenderer.invoke('backup:exportPortable'),
  restorePortableBackup: (path, passphrase) => ipcRenderer.invoke('backup:restorePortable', path, passphrase),
  peekBackupInfo: (path) => ipcRenderer.invoke('backup:peekInfo', path),
  convertLegacyToV2: (zipPath) => ipcRenderer.invoke('backup:convertLegacyToV2', zipPath),
  importLegacyZip: (zipPath) => ipcRenderer.invoke('backup:importLegacyZip', zipPath),

  getDataPath: () => ipcRenderer.invoke('data:getPath'),
  setDataPath: (dir) => ipcRenderer.invoke('data:setPath', dir),
  pickDataDir: () => ipcRenderer.invoke('data:pickDir'),
  logAppError: (category, message, detail) => ipcRenderer.invoke('error:log', category, message, detail),
  getErrorLog: () => ipcRenderer.invoke('error:get'),
  clearErrorLog: () => ipcRenderer.invoke('error:clear'),

  listModels: (cfg) => ipcRenderer.invoke('models:list', cfg),
  testModel: (cfg) => ipcRenderer.invoke('models:test', cfg),
  detectModel: (id, opts, qpsOverride) => ipcRenderer.invoke('models:detect', id, opts, qpsOverride),
  detectModelConfig: (cfg, opts) => ipcRenderer.invoke('models:detectConfig', cfg, opts),
  detectAllModels: (opts) => ipcRenderer.invoke('models:detectAll', opts),

  transcribeAudio: (data) => ipcRenderer.invoke('audio:transcribe', data),
  warmupBuiltinAsr: () => ipcRenderer.invoke('audio:builtinWarmup'),
  textToSpeech: (text, roleId, forceRegenerate) => ipcRenderer.invoke('audio:tts', text, roleId, forceRegenerate),
  debugStart: () => ipcRenderer.invoke('debug:start'),
  debugTrigger: (kind, chatType, chatId) => ipcRenderer.invoke('debug:trigger', kind, chatType, chatId),
  debugEnd: () => ipcRenderer.invoke('debug:end'),
  listVoices: (opts) => ipcRenderer.invoke('audio:listVoices', opts),

  miniOpen: (p) => ipcRenderer.invoke('mini:open', p),
  miniGetInitial: () => ipcRenderer.invoke('mini:getInitial'),
  miniHide: () => ipcRenderer.invoke('mini:hide'),
  miniSetOnTop: (v) => ipcRenderer.invoke('mini:setOnTop', v),
  miniSetOpacity: (v) => ipcRenderer.invoke('mini:setOpacity', v),
  onMiniSwitch: (cb) => {
    const listener = (e: any, data: any) => cb(e, data);
    ipcRenderer.on('mini:switch', listener);
    return () => ipcRenderer.removeListener('mini:switch', listener);
  },
  offMiniSwitch: () => {},
  showMainWindow: () => ipcRenderer.invoke('main:show'),

  windowControl: (action) => ipcRenderer.send('window-control', action),
  windowDragTo: (x, y) => ipcRenderer.send('window-drag-to', x, y),
  cursorScreenPoint: () => ipcRenderer.invoke('cursor:screen-point'),
  beginMaxDragRestore: (req) => ipcRenderer.invoke('window:beginMaxDragRestore', req),
  onWindowStateChange: (cb) => {
    const wrapper = (_e: unknown, isMax: boolean) => cb(isMax);
    windowStateListeners.set(cb, wrapper);
    ipcRenderer.on('window-state-change', wrapper);
  },
  offWindowStateChange: (cb) => {
    const wrapper = windowStateListeners.get(cb);
    if (wrapper) {
      ipcRenderer.off('window-state-change', wrapper);
      windowStateListeners.delete(cb);
    }
  },
  onShowAbout: (cb) => ipcRenderer.on('app:showAbout', cb),
  offShowAbout: (cb) => ipcRenderer.off('app:showAbout', cb),

  // ===== 桌面悬浮球（双窗口）=====
  ballDragStart: (gx, gy) => ipcRenderer.send('ball:drag-start', gx, gy),
  ballDragEnd: () => ipcRenderer.invoke('ball:drag-end'),
  ballSetIgnore: (ignore) => ipcRenderer.send('ball:ignore', ignore),
  panelIgnore: (ignore) => ipcRenderer.send('panel:ignore', ignore),
  ballHoverBall: (v) => ipcRenderer.send('ball:hover-ball', v),
  panelHoverPanel: (v) => ipcRenderer.send('panel:hover-panel', v),
  ballCtxMenu: () => ipcRenderer.send('ball:ctx-menu'),
  menuIgnore: (ignore) => ipcRenderer.send('menu:ignore', ignore),
  menuHideDone: () => ipcRenderer.send('menu:hide-done'),
  ballCollapse: () => ipcRenderer.send('ball:collapse'),
  onPanelShow: (cb) => {
    const listener = (_e: any, d: any) => cb(d);
    ipcRenderer.on('panel:show', listener);
    return () => ipcRenderer.removeListener('panel:show', listener);
  },
  onPanelHide: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('panel:hide', listener);
    return () => ipcRenderer.removeListener('panel:hide', listener);
  },
  onPanelLayout: (cb) => {
    const listener = (_e: any, d: any) => cb(d);
    ipcRenderer.on('panel:layout', listener);
    return () => ipcRenderer.removeListener('panel:layout', listener);
  },
  onMenuShow: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('menu:show', listener);
    return () => ipcRenderer.removeListener('menu:show', listener);
  },
  onMenuHide: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('menu:hide', listener);
    return () => ipcRenderer.removeListener('menu:hide', listener);
  },
  onMenuReflow: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('menu:reflow', listener);
    return () => ipcRenderer.removeListener('menu:reflow', listener);
  },
  onMenuLayout: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('menu:layout', listener);
    return () => ipcRenderer.removeListener('menu:layout', listener);
  },
  onBallDragForceEnd: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('ball:drag-force-end', listener);
    return () => ipcRenderer.removeListener('ball:drag-force-end', listener);
  },
  ballActivate: () => ipcRenderer.send('ball:activate'),
  ballQuit: () => ipcRenderer.send('ball:quit'),
  ballSetEnabled: (enabled) => ipcRenderer.send('ball:set-enabled', enabled),
  ballSetAlwaysOnTop: (v) => ipcRenderer.send('ball:set-always-on-top', v),
  ballCloseSession: () => ipcRenderer.send('ball:close-session'),
  // ===== 桌面角色（V3）=====
  dcSetIgnore: (ignore) => ipcRenderer.send('dc:set-ignore', ignore),
  dcDragStart: (gx, gy) => ipcRenderer.send('dc:drag-start', gx, gy),
  dcDragEnd: () => ipcRenderer.send('dc:drag-end'),
  dcSetAlwaysOnTop: (v) => ipcRenderer.send('dc:set-always-on-top', v),
  dcSetPassThroughLock: (v) => ipcRenderer.send('dc:set-pass-through-lock', v),
  dcSetEnabled: (v) => ipcRenderer.send('dc:set-enabled', v),
  dcSetActive: (id) => ipcRenderer.send('dc:set-active', id),
  dcSetScale: (id, scale) => ipcRenderer.send('dc:set-scale', id, scale),
  dcSetScaleLive: (id, scale) => ipcRenderer.send('dc:set-scale-live', id, scale),
  onDcScalePreview: (cb) => {
    const listener = (_e: any, d: { id: string; scale: number }) => cb(d);
    ipcRenderer.on('dc:scale-preview', listener);
    return () => ipcRenderer.removeListener('dc:scale-preview', listener);
  },
  dcGetState: (id) => ipcRenderer.invoke('dc:get-state', id),
  dcOpenChat: (chat) => ipcRenderer.send('dc:open-chat', chat),
  dcOpenCollection: () => ipcRenderer.send('dc:open-collection'),
  dcOpenStage: (id) => ipcRenderer.send('dc:open-stage', id),
  dcShowWindow: () => ipcRenderer.send('dc:show-window'),
  dcHideCharacter: (id) => ipcRenderer.send('dc:hide-character', id),
  dcReposition: (x, y) => ipcRenderer.send('dc:reposition', x, y),
  dcPickImport: (mode) => ipcRenderer.invoke('dc:pick-import', mode),
  dcImportPaths: (paths) => ipcRenderer.invoke('dc:import-paths', paths),
  dcDeleteCharacter: (id) => ipcRenderer.invoke('dc:delete-character', id),
  dcRuntimeDir: () => ipcRenderer.invoke('dc:runtime-dir'),
  dcRuntimeStatus: () => ipcRenderer.invoke('dc:runtime-status'),
  dcOpenRuntimeDir: () => ipcRenderer.invoke('dc:open-runtime-dir'),
  onDcState: (cb) => {
    const listener = (_e: any, data: any) => cb(data);
    ipcRenderer.on('dc:state', listener);
    return () => ipcRenderer.removeListener('dc:state', listener);
  },
  onDcOpenChat: (cb) => subscribeWithReplay('dc:open-chat', pendingDcOpenChat, cb, (raw) => raw),
  onDcOpenCollection: (cb) =>
    subscribeWithReplay('dc:open-collection', pendingDcOpenCollection, cb, () => undefined),
  onDcOpenStage: (cb) => subscribeWithReplay('dc:open-stage', pendingDcOpenStage, cb, (raw) => raw),
  onDcChatMessage: (cb) => {
    const listener = (_e: any, d: { content: string; senderType?: string }) => cb(d);
    ipcRenderer.on('dc:chat-message', listener);
    return () => ipcRenderer.removeListener('dc:chat-message', listener);
  },
  onDcCursor: (cb) => {
    const listener = (_e: any, d: { x: number; y: number }) => cb(d);
    ipcRenderer.on('dc:cursor', listener);
    return () => ipcRenderer.removeListener('dc:cursor', listener);
  },
  setActiveChat: (type, id) => ipcRenderer.send('app:active-chat', { type, id }),
    // v2.3.88：上报主窗当前一级视图（供朋友圈配图 / 配视频提醒判断用户是否正停在朋友圈页）
    setActiveView: (view: string) => ipcRenderer.send('app:active-view', { view }),
  ballOpenChat: (chat) => ipcRenderer.send('ball:open-chat', chat),
  ballGetUnread: () => ipcRenderer.invoke('ball:get-unread'),
  onBallUnread: (cb) => {
    const listener = (_e: any, data: any) => cb(data);
    ipcRenderer.on('ball:unread', listener);
    return () => ipcRenderer.removeListener('ball:unread', listener);
  },
  onBallVideoProgress: (cb) => {
    const listener = (_e: any, data: any) => cb(data);
    ipcRenderer.on('ball:videoProgress', listener);
    return () => ipcRenderer.removeListener('ball:videoProgress', listener);
  },
  offBallUnread: () => {},
  onBallBlur: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('ball:blur', listener);
    return () => ipcRenderer.removeListener('ball:blur', listener);
  },
  onBallDragging: (cb) => {
    const listener = (_e: any, dragging: boolean) => cb(dragging);
    ipcRenderer.on('ball:dragging', listener);
    return () => ipcRenderer.removeListener('ball:dragging', listener);
  },
  onBallMenuOpen: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('ball:menu-open', listener);
    return () => ipcRenderer.removeListener('ball:menu-open', listener);
  },
  offBallBlur: () => {},
  onBallCursorWindow: (cb) => {
    const listener = (_e: any, inside: boolean) => cb(inside);
    ipcRenderer.on('ball:cursor-window', listener);
    return () => ipcRenderer.removeListener('ball:cursor-window', listener);
  },
  onPanelCursorWindow: (cb) => {
    const listener = (_e: any, owns: boolean) => cb(owns);
    ipcRenderer.on('panel:cursor-window', listener);
    return () => ipcRenderer.removeListener('panel:cursor-window', listener);
  },
  onPanelInteractive: (cb) => {
    const listener = (_e: any, interactive: boolean) => cb(interactive);
    ipcRenderer.on('panel:interactive', listener);
    return () => ipcRenderer.removeListener('panel:interactive', listener);
  },
  onMainCursorWindow: (cb) => {
    const listener = (_e: any, covered: boolean) => cb(covered);
    ipcRenderer.on('main:cursor-window', listener);
    return () => ipcRenderer.removeListener('main:cursor-window', listener);
  },
  onMiniCursorWindow: (cb) => {
    const listener = (_e: any, covered: boolean) => cb(covered);
    ipcRenderer.on('mini:cursor-window', listener);
    return () => ipcRenderer.removeListener('mini:cursor-window', listener);
  },

  // ===== 世界书 =====
  listWorldBooks: () => ipcRenderer.invoke('worldbooks:list'),
  getWorldBook: (id) => ipcRenderer.invoke('worldbooks:get', id),
  saveWorldBook: (wb) => ipcRenderer.invoke('worldbooks:save', wb),
  deleteWorldBook: (id) => ipcRenderer.invoke('worldbooks:delete', id),
  copyWorldBook: (id) => ipcRenderer.invoke('worldbooks:copy', id),
  importWorldBook: (content, name) => ipcRenderer.invoke('worldbooks:import', content, name),
  getEffectiveWorldBookId: (chatType, chatId) =>
    ipcRenderer.invoke('worldbook:effectiveId', chatType, chatId),

  // ===== 规则库 =====
  listRules: () => ipcRenderer.invoke('rules:list'),
  saveRule: (rule) => ipcRenderer.invoke('rules:save', rule),
  deleteRule: (id) => ipcRenderer.invoke('rules:delete', id),
  copyRule: (id) => ipcRenderer.invoke('rules:copy', id),
  importRule: (content, name) => ipcRenderer.invoke('rules:import', content, name),

  // ===== 记忆 =====
  listMemories: (roleId) => ipcRenderer.invoke('memories:list', roleId),
  addMemory: (m) => ipcRenderer.invoke('memories:add', m),
  updateMemory: (id, content) => ipcRenderer.invoke('memories:update', id, content),
  deleteMemory: (id) => ipcRenderer.invoke('memories:delete', id),
  extractMemories: (chatType, chatId) => ipcRenderer.invoke('memories:extract', chatType, chatId),
  summarizeMemories: (chatType, chatId) => ipcRenderer.invoke('memories:summarize', chatType, chatId),

  // ===== v3.0.60 记忆混合检索与向量模型 =====
  searchMemories: (p) => ipcRenderer.invoke('memories:search', p),
  listVectorModels: () => ipcRenderer.invoke('vectorModels:list'),
  saveVectorModels: (patch) => ipcRenderer.invoke('vectorModels:save', patch),
  toggleVectorModel: (id, enabled) => ipcRenderer.invoke('vectorModels:toggle', id, enabled),
  onMiniWindowSyncChat: (cb) => {
    const listener = (_e: any, data: any) => cb(data);
    ipcRenderer.on('mini-window:sync-chat', listener);
    return () => ipcRenderer.removeListener('mini-window:sync-chat', listener);
  },

  markChatRead: (chatType, chatId, lastId) => ipcRenderer.invoke('chats:markRead', chatType, chatId, lastId),
  onChatReadUpdated: (cb) => {
    const listener = (_e: any, data: any) => cb(data);
    ipcRenderer.on('chats:readUpdated', listener);
    return () => ipcRenderer.removeListener('chats:readUpdated', listener);
  },

  // ===== 插件（导入 / 列表 / 启停 / 删除 / 受控调用） =====
  importPlugin: (content, name) => ipcRenderer.invoke('plugin:import', content, name),
  listPlugins: () => ipcRenderer.invoke('plugin:list'),
  removePlugin: (id) => ipcRenderer.invoke('plugin:remove', id),
  togglePlugin: (id, enabled) => ipcRenderer.invoke('plugin:toggle', id, enabled),
  callPluginTool: (pluginId, toolName, arg) =>
    ipcRenderer.invoke('plugin:callTool', pluginId, toolName, arg),
  parsePluginManifest: (raw) => ipcRenderer.invoke('plugin:parseManifest', raw),
  listPluginInvocations: () => ipcRenderer.invoke('plugin:invocations'),
  clearPluginInvocations: () => ipcRenderer.invoke('plugin:clearInvocations'),

  // ===== 技能（v2.3.92；SKILL.md 导入 / 列表 / 启停 / 删除；纯提示词注入，不执行脚本）=====
  importSkill: (content, fileName) => ipcRenderer.invoke('skill:import', content, fileName),
  listSkills: () => ipcRenderer.invoke('skill:list'),
  removeSkill: (id) => ipcRenderer.invoke('skill:remove', id),
  toggleSkill: (id, enabled) => ipcRenderer.invoke('skill:toggle', id, enabled),
  // v2.3.93 内置技能：恢复为随念语附带的版本 / 列出可恢复的被删内置技能
  restoreBuiltinSkill: (id) => ipcRenderer.invoke('skill:restoreBuiltin', id),
  listDismissedBuiltins: () => ipcRenderer.invoke('skill:listDismissedBuiltins'),
  // v3.0.1：查询某场对话当前生效的技能名（聊天气泡下方「正在调用 Skill」状态展示用）
  getActiveSkillNames: (chatType, chatId, roleId) =>
    ipcRenderer.invoke('skill:active', chatType, chatId, roleId || ''),
  listSkillResources: (id) => ipcRenderer.invoke('skill:listResources', id),
  addSkillResource: (id, name, content) => ipcRenderer.invoke('skill:addResource', id, name, content),
  removeSkillResource: (id, name) => ipcRenderer.invoke('skill:removeResource', id, name),
  listSkillInvocations: () => ipcRenderer.invoke('skill:invocations'),
  clearSkillInvocations: () => ipcRenderer.invoke('skill:clearInvocations'),

  // v3.0.30：狗头军师完整插件
  goutouManifest: () => ipcRenderer.invoke('goutou:manifest'),
  goutouStatus: () => ipcRenderer.invoke('goutou:status'),
  goutouConfig: (patch) => ipcRenderer.invoke('goutou:config', patch),
  goutouKnowledgeImport: (fileName, content, scope) => ipcRenderer.invoke('goutou:knowledgeImport', fileName, content, scope),
  goutouKnowledgeList: (scope) => ipcRenderer.invoke('goutou:knowledgeList', scope),
  goutouKnowledgeDelete: (docId, scope) => ipcRenderer.invoke('goutou:knowledgeDelete', docId, scope),
  goutouKnowledgeRebuild: () => ipcRenderer.invoke('goutou:knowledgeRebuild'),
  goutouKnowledgeSearch: (query, topK, scope) => ipcRenderer.invoke('goutou:knowledgeSearch', query, topK, scope),
  goutouProfileList: (scope) => ipcRenderer.invoke('goutou:profileList', scope),
  goutouProfileDelete: (subject, scope) => ipcRenderer.invoke('goutou:profileDelete', subject, scope),
  goutouToolCall: (toolName, argsJson) => ipcRenderer.invoke('goutou:toolCall', toolName, argsJson),
  goutouWorkflowRun: (query, mode) => ipcRenderer.invoke('goutou:workflowRun', query, mode),
  goutouWorkflowStatus: () => ipcRenderer.invoke('goutou:workflowStatus'),

  // ===== 确认对话框 =====
  // ===== 软件更新（v2.3.45）=====
  checkUpdate: (manual) => ipcRenderer.invoke('update:check', manual),
  updateStatus: () => ipcRenderer.invoke('update:status'),
  downloadUpdate: () => ipcRenderer.invoke('update:download'),
  openUpdateFolder: () => ipcRenderer.invoke('update:openFolder'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  openReleasePage: () => ipcRenderer.invoke('update:openRelease'),
  dismissUpdate: (version) => ipcRenderer.invoke('update:dismiss', version),
  onUpdateStatus: (cb) => {
    const listener = (e: any, data: any) => cb(e, data);
    ipcRenderer.on('update:status', listener);
    return () => ipcRenderer.removeListener('update:status', listener);
  },

  // ===== 确认对话框（v2.3.97）=====
  // ⚠️ channel 名与签名保持不变：主进程侧已从 dialog.showMessageBox（原生系统框）
  // 改为「推送请求给渲染层弹自绘框」。因为仍是 invoke('app:confirm')，
  // 17 处 api.showConfirm(...) 调用点一行都不用改。
  showConfirm: (message, title) => ipcRenderer.invoke('app:confirm', message, title),
  onConfirmAsk: (cb) => {
    const listener = (_e: any, data: { id: number; message: string; title?: string; danger?: boolean }) => cb(data);
    ipcRenderer.on('app:confirm:show', listener);
    return () => ipcRenderer.removeListener('app:confirm:show', listener);
  },
  confirmReply: (id, ok) => ipcRenderer.send('app:confirm:reply', { id, ok }),
  onFilePickAsk: (cb) => {
    const listener = (_e: any, data: any) => cb(data);
    ipcRenderer.on('app:filepick:show', listener);
    return () => ipcRenderer.removeListener('app:filepick:show', listener);
  },
  filePickReply: (id, paths) => ipcRenderer.send('app:filepick:reply', { id, paths }),
  // 列目录（纯只读；路径穿越由主进程 normalizeDirInput 拦截）
  listDir: (p) => ipcRenderer.invoke('fs:listDir', p),
  // 新建单层文件夹（写操作；主进程侧三层校验 + 绝不覆盖）
  makeDir: (p) => ipcRenderer.invoke('fs:makeDir', p),

  // ===== 后台消息提醒卡片 =====
  notifyCard: (p) => ipcRenderer.invoke('notify:card', p),
  onNotifyData: (cb) => {
    const listener = (e: any, data: any) => cb(e, data);
    ipcRenderer.on('notify:data', listener);
    return () => ipcRenderer.removeListener('notify:data', listener);
  },
  notifyOpen: (chat) => ipcRenderer.invoke('notify:open', chat),
  notifyClose: () => ipcRenderer.invoke('notify:close'),
  notifyIgnoreMouse: (ignore) => ipcRenderer.invoke('notify:ignoreMouse', ignore),

  // ===== 主窗打开指定会话 =====
  onAppOpenChat: (cb) => {
    const listener = (e: any, data: any) => cb(e, data);
    ipcRenderer.on('app:openChat', listener);
    return () => ipcRenderer.removeListener('app:openChat', listener);
  },

  // ===== 主进程错误推送 =====
  onAppError: (cb: (data: { message: string; cause: string; solution: string; lang: string }) => void) => {
    const listener = (_e: any, data: any) => cb(data);
    ipcRenderer.on('app:error', listener);
    return () => ipcRenderer.removeListener('app:error', listener);
  },
  offAppError: (cb: (data: any) => void) => {
    ipcRenderer.off('app:error', cb);
  },
  onModelError: (cb: (data: { code: string; message: string; detail?: string; status?: number; diagnosis?: { kind: string; source: string; status?: number; signals?: string[]; what?: string; why?: string; action?: string; recovery?: string }; cause: string; solution: string; lang: string; roleName?: string }) => void) => {
    const listener = (_e: any, data: any) => cb(data);
    ipcRenderer.on('app:modelError', listener);
    return () => ipcRenderer.removeListener('app:modelError', listener);
  },
  offModelError: (cb: (data: any) => void) => {
    ipcRenderer.off('app:modelError', cb);
  },

  // ===== 打开外部网页（点击联网搜索结果编号） =====
  openExternal: (url) => ipcRenderer.send('app:openExternal', url),

  // ===== v3.0.18 日记与加密（追加，独立段落；cursor 段零改动）=====
  diaryEnsureMigrated: () => ipcRenderer.invoke('diary:ensureMigrated'),
  diaryList: (selfRoleId) => ipcRenderer.invoke('diary:list', selfRoleId),
  diaryGet: (id) => ipcRenderer.invoke('diary:get', id),
  diaryCreate: (p) => ipcRenderer.invoke('diary:create', p),
  diaryUpdate: (id, patch) => ipcRenderer.invoke('diary:update', id, patch),
  diaryDelete: (id) => ipcRenderer.invoke('diary:delete', id),
  diaryRegenerateComments: (id, roleIds) => ipcRenderer.invoke('diary:regenerateComments', id, roleIds),
  diaryCommentRegenerateOne: (id, roleId) => ipcRenderer.invoke('diary:commentRegenerateOne', id, roleId),
  diaryReplyAdd: (id, commentId, text) => ipcRenderer.invoke('diary:replyAdd', id, commentId, text),
  diarySummarize: (id, roleIds) => ipcRenderer.invoke('diary:summarize', id, roleIds),
  diaryListOrphans: () => ipcRenderer.invoke('diary:listOrphans'),
  diaryReassignOrphans: (from, to) => ipcRenderer.invoke('diary:reassignOrphans', from, to),
  encryptionStatus: () => ipcRenderer.invoke('encryption:status'),
  onDiaryChanged: (cb) => {
    const listener = (_e: any, payload: any) => cb(payload);
    ipcRenderer.on('diary:changed', listener);
    return () => ipcRenderer.removeListener('diary:changed', listener);
  },
  onDiaryOpen: (cb) => {
    const listener = (_e: any, payload: any) => cb(payload);
    ipcRenderer.on('diary:open', listener);
    return () => ipcRenderer.removeListener('diary:open', listener);
  },
  convertLegacyBackup: (zipPath) => ipcRenderer.invoke('backup:convertLegacy', zipPath),
};

contextBridge.exposeInMainWorld('api', api);
