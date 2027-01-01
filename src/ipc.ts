import type {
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
  VectorModelConfig,
  Plugin,
  Skill,
  SkillImportResult,
  SkillResource,
  SkillResourceResult,
  SkillInvocationView,
  GoutouPluginConfig,
  GoutouStatusView,
  GoutouKnowledgeDocView,
  GoutouWorkflowView,
  PluginManifestParseResult,
  PluginToolInvocationView,
  ProbeOptions,
  UpdateStatus,
  QueueSnapshot,
  QuickImportResult,
  QuickImportPreviewResult,
  SceneImageStatusEvent,
  MomentMediaStatusEvent,
  VoiceListResult,
  ListVoicesOptions,
  CharacterRuntimeSettings,
  DesktopCharacter,
  CharacterImportResult,
  DiaryEntry,
  DiaryAiResult,
  DiaryCommentReply,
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
} from './types';
import type { ImportCharacterResult } from './utils/characterCard';
export type { ImportCharacterResult };

// ===== v2.3.97 自绘弹窗相关类型 =====
// 与 electron/preload.ts / electron/dialogBridge.ts 的同名接口同构（三处各自独立声明，
// 避免把主进程模块卷进 renderer 构建）。
export interface DirEntryFile {
  name: string;
  size: number;
  /** 修改时间（epoch ms） */
  mtime: number;
}
export interface DirPlace {
  key: string;
  /** 英文兜底标签；渲染层用 i18n 字典覆盖显示文案 */
  label: string;
  path: string;
}
export interface DirListing {
  dirs: string[];
  files: DirEntryFile[];
  cwd: string;
  parent: string | null;
  places: DirPlace[];
  error?: string | null;
}
/** `makeDir` 返回值 */
export interface MakeDirResult {
  ok: boolean;
  /** 成功时为新目录的绝对路径 */
  path?: string;
  /**
   * 失败原因码：INVALID_NAME / NAME_TOO_LONG / TRAVERSAL_DENIED / NOT_A_DIR / EXISTS /
   * PERMISSION / MAKE_FAILED。UI 据此给对应语言的提示，不用笼统的「失败」。
   */
  error?: string;
}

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
  // 当前聊天生效模型配置（单聊=角色绑定/默认模型，已应用全局参数回退；群聊=null）
  getChatModel: (chatType: string, chatId: string) => Promise<ModelConfig | null>;
  // MCP 服务器管理
  mcpStatus: () => Promise<any[]>;
  mcpAdd: (p: { key: string; config: { command: string; args?: string[]; env?: Record<string, string>; enabled?: boolean } }) => Promise<{ ok: boolean }>;
  mcpRemove: (key: string) => Promise<{ ok: boolean }>;
  mcpToggle: (key: string, enabled: boolean) => Promise<{ ok: boolean }>;
  // 翻译文本（右键菜单翻译）
  translate: (text: string) => Promise<{ ok: boolean; text?: string; error?: string }>;
  // 打断生成：中止某聊天当前流式输出（已生成内容保留）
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
  randomEvent: (p: { chatType: string; chatId: string; theme?: string; window?: string }) => Promise<
    | { busy: true; window?: string }
    | {
        roleId: string;
        roleName: string;
        event: string;
        options: { text: string; affinity: number; mood: string }[];
      }
  >;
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
  // 群聊选人回复：主进程广播「请选择下一位发言者」
  onNeedSpeaker: (cb: (data: { chatId: string; members: { id: string; name: string; avatar?: string }[] }) => void) => () => void;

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
  // 续写 / 重写 / AI 代写回复（replyForUser 只回填输入框，不落库）
  aiAction: (p: { chatType: string; chatId: string; action: 'continue' | 'rewrite' | 'replyForUser' }) => Promise<{ ok: boolean; content?: string; error?: string; message?: any }>;
  // 快捷记忆（选中文本一键存入）
  addQuickMemory: (p: { roleId: string; content: string }) => Promise<any>;

  onSettingsChanged: (cb: (e: any, data: any) => void) => () => void;
  offSettingsChanged: (cb: (e: any, data: any) => void) => void;
  /** v3.0.60：主进程主题首帧同步（同步设置 data-theme，immediate=隐藏窗口瞬时收敛） */
  onThemeApply: (cb: (data: { theme: string; immediate?: boolean }) => void) => () => void;
  onSearchStatus: (cb: (e: any, data: any) => void) => () => void;
  offSearchStatus: (cb: (e: any, data: any) => void) => void;
  onSearchResults: (cb: (e: any, data: any) => void) => () => void;
  offSearchResults: (cb: (e: any, data: any) => void) => void;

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
  onIdleTick: (cb: (e: any, data: Record<string, number>) => void) => () => void;
  // ===== v2.3.93：主动消息「等你回复」状态 =====
  /** 查询该聊天是否处于等待用户回复状态（开关 idleCooldownUntilReply 关闭时恒 false） */
  isAwaitingReply: (chatType: string, chatId: string) => Promise<boolean>;
  /** 「我不回复」：与用户真的回复完全等价地解除等待，计时按「刚回复过」重新开始 */
  skipAwaitingReply: (chatType: string, chatId: string) => Promise<{ ok: boolean; wasAwaiting: boolean }>;
  /** 等待态变化广播（主进程驱动，多窗口同步刷新提示与按钮） */
  onAwaitingReply: (cb: (e: any, data: { chatKey: string; awaiting: boolean; reason?: string }) => void) => () => void;
  offAwaitingReply: (cb: (e: any, data: any) => void) => void;
  onRoleMood: (cb: (e: any, data: any) => void) => () => void;
  offRoleMood: (cb: (e: any, data: any) => void) => void;
  // 关系值（bond）变更广播：一端调整，主窗/小窗同步刷新展示
  onRoleBond: (cb: (e: any, data: { roleId: string }) => void) => () => void;
  offRoleBond: (cb: (e: any, data: any) => void) => void;
  // 朋友圈变更广播：AI 自动发动态或手动增删后，通知所有窗口刷新朋友圈列表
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
  compareStart: (p: { question: string; modelIds: string[]; compareId?: string; judgeModelId?: string }) => Promise<{
    results: { modelId: string; modelName: string; content: string; promptTokens: number; completionTokens: number; elapsedMs: number; error: string }[];
    judgments: Record<string, { score: number; comment: string }>;
    totalMs: number;
    judgeModel: string;
  }>;
  // 模型对比渐进式广播
  onCompareResult: (cb: (_e: any, data: { compareId: string; modelId: string; modelName: string; content: string; promptTokens: number; completionTokens: number; elapsedMs: number; error: string }) => void) => () => void;
  // 逐模型独立评分开始时广播：前端据此显示「正在评分：模型名」横幅，避免用户无法判断评分是否在运行
  onCompareJudging: (cb: (_e: any, data: { compareId: string; modelId: string; modelName: string }) => void) => () => void;
  onCompareJudged: (cb: (_e: any, data: { compareId: string; judgments: Record<string, { score: number; comment: string }>; judgeModel: string; judgeError?: string }) => void) => () => void;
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
  // v2.3.94 需求 1：从任意消息分叉新对话
  forkChatFromMessage: (chatType: string, chatId: string, msgId: number) => Promise<{ chat_type: string; chat_id: string; name: string }>;
  addMoment: (roleId: string, content: string, images: string[], scheduledAt?: string | null, selfRoleId?: string) => Promise<number>;
  listMoments: (roleId?: string, includeUnpublished?: boolean, selfRoleId?: string, favoritedOnly?: boolean) => Promise<any[]>;
  removeMoment: (id: number) => Promise<void>;
  updateMoment: (id: number, patch: Record<string, unknown>) => Promise<void>;
  publishDueMoments: () => Promise<number>;
  triggerRelationship: (chatType: string, chatId: string, roleId: string, withMoments?: boolean, doRelationship?: boolean) => Promise<{ ok: boolean; moments: number; relation?: string; error?: string; noNewContent?: boolean }>;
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
  /** v3.0.27：关闭进度卡时同步抑制悬浮球，仅关 UI，不取消生成。 */
  dismissVideoProgress: (key: { chatType: string; chatId: string; prompt: string }) => Promise<{ ok: boolean }>;
  // AI 自动补全提示词（生图/生视频），调用默认模型，受 QPS 限速约束
  autocompletePrompt: (type: 'image' | 'video', text: string) => Promise<{ ok: boolean; prompt?: string; error?: string; rateLimited?: boolean; waitMs?: number }>;
  // 生视频进度/完成广播（主窗 + 小窗悬浮气泡订阅）
  onVideoProgress: (cb: (e: any, data: { chatType: string; chatId: string; prompt: string; percent: number; status?: string }) => void) => () => void;
  onVideoDone: (cb: (e: any, data: { chatType: string; chatId: string; prompt: string; ok: boolean; imagePath?: string; error?: string; warn?: string[] }) => void) => () => void;
  // ===== 异步场景生图状态提醒（v2.3.81）=====
  // 主进程在异步场景生图的开始 / 成功 / 失败节点广播；主界面与小窗都订阅，
  // 用于显示「正在生图中…」内联状态条并对成功失败给出提醒。返回退订函数。
  onSceneImageStatus: (cb: (e: any, data: SceneImageStatusEvent) => void) => () => void;
  offSceneImageStatus: (cb: (e: any, data: any) => void) => void;
  // ===== 朋友圈自动配图 / 配视频状态提醒（v2.3.88）=====
  // 主进程在朋友圈自动配图 / 配视频的开始 / 成功 / 失败节点广播；主界面朋友圈页（MomentsView）订阅，
  // 在朋友圈页内弹站内 Toast，用户不在该页时由主进程投递后台提醒卡片（cardShown 去重）。返回退订函数。
  onMomentMediaStatus: (cb: (e: any, data: MomentMediaStatusEvent) => void) => () => void;
  offMomentMediaStatus: (cb: (e: any, data: any) => void) => void;
  saveImageMemory: (p: { roleId: string; imagePath: string; note?: string }) => Promise<any>;
  clearChatMessages: (chatType: string, chatId: string, withMemories: boolean) => Promise<{ deletedMsgs: number; deletedMems: number }>;
  syncAutoChat: (p: { chatId: string; action: 'start' | 'stop' }) => Promise<void>;
  syncMessages: (p: { chatType: string; chatId: string; action: 'cleared' | 'deleted' | 'rolledBack' }) => Promise<void>;
  onAutoChatSync: (cb: (data: { chatId: string; action: 'start' | 'stop' }) => void) => () => void;
  onMessagesSync: (cb: (data: { chatType: string; chatId: string; action: string }) => void) => () => void;
  onStreamRoundDone: (cb: (data: { chatId: string; chatType: string }) => void) => () => void;
  onClearFailed: (cb: (data: { chatId: string }) => void) => () => void;
  // 自动接话：单驱动器模式
  claimAutoChat: (chatId: string) => Promise<{ isDriver: boolean; ownerId?: number }>;
  releaseAutoChat: (chatId: string) => Promise<{ released: boolean }>;
  forceStopAutoChat: (chatId: string) => Promise<{ ok: boolean }>;
  updateAutoChatRound: (chatId: string, round: number) => Promise<void>;
  getAutoChatState: (chatId: string) => Promise<{ active: boolean; driverId?: number }>;
  onAutoChatDriver: (cb: (data: { chatId: string; action: 'start' | 'stop' | 'round'; driverId?: number; round?: number; reason?: string }) => void) => () => void;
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
  // v2.3.94 需求 11：陪伴时长（上报增量，主进程累加 —— 主窗/小窗同 key 不互相覆盖）
  addCompanionMs: (key: string, deltaMs: number) => Promise<number>;
  getCompanionMap: () => Promise<Record<string, number>>;
  getCompanionByRole: () => Promise<Record<string, number>>;
  /** 会话 → 角色 id（单聊专用；群聊返回空串。复制出的单聊由主进程解chatSessions.role_id） */
  resolveChatRoleId: (chatType: string, chatId: string) => Promise<string>;

  getSettings: () => Promise<AppSettings>;
  saveSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  resetSettings: (keepKeys?: boolean) => Promise<AppSettings>;
  deleteAllData: () => Promise<boolean>;
  setMenuLang: (lang: string) => Promise<void>;

  pickImage: () => Promise<string[] | null>;
  // v3.0.56：全自绘文件选择器（替代 <input type="file">，不弹 OS 原生框）
  pickFilesSelfDrawn: (p?: { accept?: string; multiple?: boolean; withDataUrl?: boolean; title?: string }) =>
    Promise<{ path: string; name: string; dataUrl?: string }[] | null>;
  getImage: (path: string) => Promise<string | null>;
  saveImage: (dataUrl: string) => Promise<string | null>;
  // 拖拽文件取本机路径（Electron 32 起 File.path 已移除，经 preload webUtils）
  getPathForFile: (file: File) => string;
  // 快速导入（v2.3.51）：拖入窗口的文件路径批量导入
  importDroppedFiles: (paths: string[]) => Promise<QuickImportResult[]>;
  // 快速导入「预检」（v2.3.97）：**只读**解析拖入的文件，返回类型/摘要/失败原因。
  // 主进程保证无副作用（不建角色/世界书/规则/插件记录、不写头像文件），
  // 因此可以安全地在用户确认之前反复调用。
  previewFiles: (paths: string[]) => Promise<QuickImportPreviewResult>;

  pickTextFile: (filters?: { name: string; extensions: string[] }[]) => Promise<{ path: string; content: string } | null>;
  // ===== 自定义音效 =====
  pickAudioFile: () => Promise<string | null>;
  setCustomSound: (p: { key: string; srcPath: string }) => Promise<string | null>;
  // v3.0.31 字体导入（只落盘，不改当前字体）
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
      maxContext: number | null;
      undetected: string[];
    }>;
  }>;

  transcribeAudio: (data: Uint8Array, format?: string, language?: string) => Promise<string>;
  /** v3.0.66：预热内置离线 ASR（录音开始时调用，提前加载模型） */
  warmupBuiltinAsr: () => Promise<boolean>;
  textToSpeech: (text: string, roleId?: string, forceRegenerate?: boolean) => Promise<string>;
  debugStart: () => Promise<{ ok: boolean; already?: boolean; error?: string }>;
  debugTrigger: (kind: string, chatType: string, chatId: string) => Promise<{ ok: boolean; message?: string; error?: string }>;
  debugEnd: () => Promise<{ ok: boolean; restored?: number; error?: string; report?: Record<string, { time: string; message: string }[]> }>;
  /**
   * 拉取 TTS 音色列表（旧签名，返回 string[]）。
   * 内部走 preload 的带参版本但不传 opts，故主进程走「当前启用配置 → 全局扁平字段」的老路径，
   * 行为与 v2.3.22 完全一致，设置页等旧调用点零改动。
   */
  listVoices: () => Promise<string[]>;
  /**
   * 拉取 TTS 音色列表（需求 8：按人物绑定的 TTS 配置拉取），返回带失败原因的结构化结果。
   * 与 listVoices 的区别仅在「能按配置 id 拉」与「能区分失败原因」，二者共用同一个 IPC。
   */
  listVoicesDetailed: (opts?: ListVoicesOptions) => Promise<VoiceListResult>;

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
  // v3.0.60 记忆混合检索
  searchMemories: (p: {
    query: string; roleId?: string; chatId?: string; worldId?: string;
    memoryLevel?: string; scope?: string; topK?: number;
  }) => Promise<MemoryEntry[]>;
  // v3.0.60 向量模型设置（API Key 不返回给前端）
  listVectorModels: () => Promise<VectorModelConfig[]>;
  saveVectorModels: (patch: { vectorModels: VectorModelConfig[]; activeVectorModelId?: string }) => Promise<{ ok: boolean }>;
  toggleVectorModel: (id: string, enabled: boolean) => Promise<{ ok: boolean }>;
  // v3.0.60 小窗聊天同步跳转
  onMiniWindowSyncChat: (cb: (data: { chatType: string; chatId: string; name?: string }) => void) => () => void;
  // 长记忆：手动让 AI 总结记忆（受 per-chat longMemory 开关门控，调用默认模型、受 QPS 约束）
  summarizeMemories: (chatType: string, chatId: string) => Promise<{ ok: boolean; count: number; message: string }>;
  // 已读未读：类 IM 已读回执（per-chat 水位线）
  markChatRead: (chatType: string, chatId: string, lastId?: number) => Promise<{ ok: boolean; watermark: number }>;
  onChatReadUpdated: (cb: (data: { chatKey: string; watermark: number }) => void) => () => void;

  // ===== 插件（导入 / 列表 / 启停 / 删除 / 受控调用） =====
  importPlugin: (content: string, name: string) => Promise<{ kind: 'worldbook' | 'rule' | 'role' | 'plugin'; id: string; name: string }>;
  listPlugins: () => Promise<Plugin[]>;
  removePlugin: (id: string) => Promise<{ ok: boolean }>;
  togglePlugin: (id: string, enabled: boolean) => Promise<{ ok: boolean; plugin?: Plugin }>;
  callPluginTool: (pluginId: string, toolName: string, arg: string) => Promise<{ ok: boolean; text?: string; error?: string; category?: string }>;
  parsePluginManifest: (raw: string) => Promise<PluginManifestParseResult>;
  listPluginInvocations: () => Promise<PluginToolInvocationView[]>;
  clearPluginInvocations: () => Promise<{ ok: boolean }>;
  // ===== 技能（v2.3.92；SKILL.md 形态，纯提示词注入，不执行任何脚本）=====
  importSkill: (content: string, fileName: string) => Promise<SkillImportResult>;
  listSkills: () => Promise<Skill[]>;
  removeSkill: (id: string) => Promise<{ ok: boolean }>;
  toggleSkill: (id: string, enabled: boolean) => Promise<{ ok: boolean }>;
  /** v2.3.93：把内置技能恢复为随念语附带的版本（保留启停状态；已删除则重新种入） */
  restoreBuiltinSkill: (id: string) => Promise<{ ok: boolean }>;
  /** v2.3.93：已被用户删除、但仍可一键恢复的内置技能 */
  listDismissedBuiltins: () => Promise<{ id: string; name: string; description: string }[]>;
  /** v3.0.1：查询某场对话当前生效的技能名（v3.0.40 起对话状态条已删除，IPC 保留兼容） */
  getActiveSkillNames: (chatType: string, chatId: string, roleId?: string) => Promise<string[]>;
  listSkillResources: (id: string) => Promise<SkillResource[]>;
  addSkillResource: (id: string, name: string, content: string) => Promise<SkillResourceResult>;
  removeSkillResource: (id: string, name: string) => Promise<{ ok: boolean }>;
  listSkillInvocations: () => Promise<SkillInvocationView[]>;
  clearSkillInvocations: () => Promise<{ ok: boolean }>;
  // v3.0.30：狗头军师完整插件
  goutouManifest: () => Promise<string>;
  goutouStatus: () => Promise<GoutouStatusView>;
  goutouConfig: (patch: Record<string, unknown>) => Promise<{ ok: boolean; config: GoutouPluginConfig }>;
  goutouKnowledgeImport: (fileName: string, content: string, scope?: string) => Promise<{ ok: boolean; error?: unknown; doc?: unknown }>;
  goutouKnowledgeList: (scope?: string) => Promise<GoutouKnowledgeDocView[]>;
  goutouKnowledgeDelete: (docId: string, scope?: string) => Promise<{ ok: boolean }>;
  goutouKnowledgeRebuild: () => Promise<{ ok: boolean; summary: unknown; indexKeys: number }>;
  goutouKnowledgeSearch: (query: string, topK?: number, scope?: string) => Promise<{ scope: string; text: string; result: unknown }>;
  goutouProfileList: (scope?: string) => Promise<unknown[]>;
  goutouProfileDelete: (subject: string, scope?: string) => Promise<{ ok: boolean }>;
  goutouToolCall: (toolName: string, argsJson: string) => Promise<{ ok: boolean; text?: string; error?: string }>;
  goutouWorkflowRun: (query: string, mode?: 'auto' | 'manual') => Promise<GoutouWorkflowView>;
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
  showConfirm?: (message: string, title?: string) => Promise<boolean>;

  // ===== v2.3.97 自绘弹窗回传通道 =====
  // 主进程把「弹什么」推给渲染层，渲染层弹完把结果回传。
  // showConfirm / pick* 这类既有 API 的签名**完全没变**（它们仍走 invoke），
  // 新增的只有这两对「订阅推送 + 回传结果」以及文件选择器的数据源 listDir。
  /** 订阅确认框请求；返回退订函数 */
  onConfirmAsk?: (cb: (req: { id: number; message: string; title?: string; danger?: boolean }) => void) => () => void;
  /** 回传确认框结果 */
  confirmReply?: (id: number, ok: boolean) => void;
  /** 订阅文件选择器请求；返回退订函数 */
  onFilePickAsk?: (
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
  filePickReply?: (id: number, paths: string[] | null) => void;
  /** 列出目录内容（自绘文件选择器的数据源；纯只读，主进程拦截 `..` 穿越） */
  listDir?: (p?: { dir?: string }) => Promise<DirListing>;
  /**
   * v2.3.97：新建单层文件夹（补回旧 showOpenDialog 的 createDirectory 能力）。
   * ⚠️ **写操作**：主进程侧三层校验 —— 父目录必须已存在且为目录 / 目录名必须是
   * 不含分隔符的单段白名单 / 只建一层（`mkdir` 不带 recursive）；且绝不覆盖同名目录。
   */
  makeDir?: (p: { parentDir: string; name: string }) => Promise<MakeDirResult>;

  // ===== 后台消息提醒 =====
  notifyCard: (p: { chatType: string; chatId: string; name: string; roleName: string; content: string }) => Promise<void>;
  onNotifyData: (cb: (e: any, data: any) => void) => () => void;
  notifyOpen: (chat: { chatType: string; chatId: string; name: string }) => Promise<void>;
  notifyClose: () => Promise<void>;
  notifyIgnoreMouse: (ignore: boolean) => Promise<void>;
  onAppOpenChat: (cb: (e: any, data: any) => void) => () => void;
  ballSetEnabled: (enabled: boolean) => void;
  ballSetAlwaysOnTop: (v: boolean) => void; // 切换悬浮球置顶
  ballCloseSession: () => void; // 本次关闭悬浮球（不持久化，重启恢复）
  ballOpenChat: (chat: { chatType: string; chatId: string; name?: string }) => void; // 悬浮球面板点击聊天 → 呼出对应小窗
  setActiveChat: (type: string, id: string) => void; // 通知主进程当前聊天（主动消息未读判断）
  // v2.3.88：上报主窗当前一级视图（'chats' | 'contacts' | ... | 'moments'）。
  // 供朋友圈自动配图 / 配视频的状态提醒判断「用户此刻是否正停在朋友圈页」。
  setActiveView: (view: string) => void;
  // v2.3.x：主进程推送：系统光标位于悬浮球某窗矩形内（owner=ball/panel/menu）时，
  // 主窗/小窗据此立即隐藏自身动态光标（gate-off + 合成 mouseout），保证整机单光标。
  // 仅在此声明供渲染层类型检查；实现经 ...raw 透传 preload 的同名方法（无需在导出对象里重复写）。
  onMainCursorWindow?: (cb: (covered: boolean) => void) => () => void;
  // v2.3.x：小窗专用单光标通道（与主窗 main:cursor-window 相互独立）。主进程向小窗推
  // mini:cursor-window，小窗据此隐藏自身动态光标，避免「小窗压在主窗上方时主窗与小窗双光标」。
  onMiniCursorWindow?: (cb: (covered: boolean) => void) => () => void;
  // v3.0.22：拖球期间门控通道（复用 preload 既有 onBallDragging，不新增 IPC）。
  // 主窗/小窗据此与 covered 取「或」：拖拽全程常驻压制原生光标，避免窗口移动导致 covered 电平跳变闪烁。
  onBallDragging?: (cb: (dragging: boolean) => void) => () => void;
  // v2.3.126（P2-A）：面板「可交互态」通道 —— 主进程权威下发（level 推，带 3px 迟滞）。
  // true=系统光标落在面板**不透明命中区**内（面板窗 bounds 内缩 PANEL_PAD）→ 面板窗切可交互；
  // false=光标不在面板不透明区（含透明边距）→ 面板窗恢复点击穿透，鼠标事件落到下层窗口。
  // 渲染端只在值变化时才切换（避免每 200ms 重复派发合成 mouseout）。
  onPanelInteractive?: (cb: (interactive: boolean) => void) => () => void;

  // ===== 桌面角色（V3）=====
  dcSetIgnore: (ignore: boolean) => void;
  dcDragStart: (gx: number, gy: number) => void;
  dcDragEnd: () => void;
  dcSetAlwaysOnTop: (v: boolean) => void;
  dcSetPassThroughLock: (v: boolean) => void;
  dcSetEnabled: (v: boolean) => void;
  dcSetActive: (id: string) => void;
  dcSetScale: (id: string, scale: number) => void;
  /**
   * v3.0.3 预览通道（v3.0.14 语义）：滚轮每档 / 舞台手势中间值，主进程只推给该角色窗
   * 改本地 --dc-scale；窗口尺寸恒定，**主进程零 setBounds**。
   * **不落盘、不广播**；最终提交仍走 dcSetScale（滚轮停手 180ms / 舞台手势末一次）。
   */
  dcSetScaleLive: (id: string, scale: number) => void;
  /** 订阅预览值（主进程 → 角色窗）。 */
  onDcScalePreview: (cb: (d: { id: string; scale: number }) => void) => () => void;
  dcGetState: (id?: string) => Promise<{
    runtime: CharacterRuntimeSettings;
    characters: DesktopCharacter[];
    active: DesktopCharacter | null;
    character?: DesktopCharacter | null;
  }>;
  dcOpenChat: (chat: { type: 'single' | 'group'; id: string; name?: string }) => void;
  dcOpenCollection: () => void;
  /** 右键菜单「打开角色舞台」：带角色 id 唤起主窗，自动打开该角色的 CharacterStage */
  dcOpenStage: (id: string) => void;
  dcShowWindow: () => void;
  /** 右键菜单「隐藏角色」：关闭本窗对应角色的桌面显示（enabled=false），面板「显示」勾同步取消；主开关不动 */
  dcHideCharacter: (id: string) => void;
  dcReposition: (x: number, y: number) => void;
  // ===== 素材层（V3）=====
  dcPickImport: (mode: 'file' | 'folder') => Promise<{ canceled: boolean; results: CharacterImportResult[] }>;
  dcImportPaths: (paths: string[]) => Promise<{ handled: boolean; results: CharacterImportResult[] }>;
  dcDeleteCharacter: (id: string) => Promise<boolean>;
  dcRuntimeDir: () => Promise<string>;
  dcRuntimeStatus: () => Promise<{ dir: string; cubism4: boolean; cubism2: boolean }>;
  dcOpenRuntimeDir: () => Promise<boolean>;
  onDcState: (cb: (data: { runtime: CharacterRuntimeSettings; character: DesktopCharacter | null }) => void) => () => void;
  onDcOpenChat: (cb: (chat: { type: 'single' | 'group'; id: string; name?: string }) => void) => () => void;
  onDcOpenCollection: (cb: () => void) => () => void;
  onDcOpenStage: (cb: (id: string) => void) => () => void;
  /** 主进程推送：绑定对话来了新消息（AI 回复 / 用户消息），渲染层据此弹桌宠头顶气泡。 */
  onDcChatMessage: (cb: (d: { content: string; senderType?: string }) => void) => () => void;
  /** 主进程推送：全局光标相对角色窗左上角的 DIP 坐标（≈30Hz），渲染层据此让眼神全屏跟随。 */
  onDcCursor: (cb: (data: { x: number; y: number }) => void) => () => void;

  // ===== 主进程错误推送 =====
  onAppError?: (cb: (data: { message: string; cause: string; solution: string; lang: string }) => void) => () => void;
  offAppError?: (cb: (data: any) => void) => void;
  // 模型回复错误（非致命）：非模态气泡，由 ErrorBubble 组件接收
  onModelError?: (cb: (data: { code: string; message: string; detail?: string; status?: number; diagnosis?: { kind: string; source: string; status?: number; signals?: string[]; what?: string; why?: string; action?: string; recovery?: string }; cause: string; solution: string; lang: string; roleName?: string }) => void) => () => void;
  offModelError?: (cb: (data: any) => void) => void;

  // ===== 应用数据保存路径（正在使用的实时数据，非备份）=====
  getDataPath: () => Promise<{ current: string; custom: string | null; def: string }>;
  setDataPath: (dir: string) => Promise<{ ok: boolean; error?: string }>;
  pickDataDir: () => Promise<string | null>;

  // ===== 错误日志 =====
  logAppError: (category: 'functional' | 'model' | 'other', message: string, detail?: string) => Promise<void>;
  getErrorLog: () => Promise<import('./types').ErrorLogEntry[]>;
  clearErrorLog: () => Promise<void>;

  // ===== 打开外部网页（点击联网搜索结果编号） =====
  openExternal: (url: string) => void;

  // ===== v3.0.18 日记与加密（同名同签名透传；cursor 段零改动）=====
  /** v3.0.22：进入日记页时的幂等兼容迁移；返回计数与内存目标身份。 */
  diaryEnsureMigrated: () => Promise<{
    migratedDiaries: number;
    migratedSummaries: number;
    targetSelfRoleId: string | null;
  }>;
  diaryList: (selfRoleId?: string) => Promise<DiaryEntry[]>;
  diaryGet: (id: string) => Promise<DiaryEntry | undefined>;
  diaryCreate: (p: { selfRoleId: string; date: string; title?: string; content: string; tags?: string[] }) => Promise<DiaryEntry>;
  diaryUpdate: (id: string, patch: Partial<DiaryEntry>) => Promise<DiaryEntry>;
  diaryDelete: (id: string) => Promise<boolean>;
  diaryRegenerateComments: (id: string, roleIds?: string[]) => Promise<DiaryAiResult>;
  diaryCommentRegenerateOne: (id: string, roleId: string) => Promise<DiaryAiResult>;
  diaryReplyAdd: (id: string, commentId: string, text: string) => Promise<{
    ok: boolean;
    reply?: DiaryCommentReply;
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

const raw = (window as any).api as NianyuAPI;

/**
 * raw 上挂的是 preload 的实现（带 opts 的重载），但本文件的 NianyuAPI 是**渲染层**契约
 * （listVoices 无参）。这里单独取出带参版本，避免用渲染层签名去调 preload。
 */
const rawListVoices = (raw as unknown as {
  listVoices: (opts?: ListVoicesOptions) => Promise<string[] | VoiceListResult>;
}).listVoices.bind(raw);

// v3.0.40：原 showConfirm 前置钩子（弹窗提示音）已随 popup 音效一并删除

export const api: NianyuAPI = {
  ...raw,
  getGlobalTokens: () => raw.getGlobalTokens(),
  getRoleStats: () => raw.getRoleStats(),
  getModelStats: () => raw.getModelStats(),
  getUsageSummary: () => raw.getUsageSummary(),
  getUsageList: (filter?: UsageRecordFilter) => raw.getUsageList(filter),
  reconcileUsage: () => raw.reconcileUsage(),
  // v2.3.94 需求 11：陪伴时长心跳转发（增量语义，见 preload 注释）
  addCompanionMs: (key: string, deltaMs: number) => raw.addCompanionMs(key, deltaMs),
  getCompanionMap: () => raw.getCompanionMap(),
  getCompanionByRole: () => raw.getCompanionByRole(),
  resolveChatRoleId: (chatType: string, chatId: string) => raw.resolveChatRoleId(chatType, chatId),
  ballOpenChat: (chat) => raw.ballOpenChat(chat),
  // ===== 桌面角色（V3）=====
  dcSetIgnore: (ignore) => raw.dcSetIgnore(ignore),
  dcDragStart: (gx, gy) => raw.dcDragStart(gx, gy),
  dcDragEnd: () => raw.dcDragEnd(),
  dcSetAlwaysOnTop: (v) => raw.dcSetAlwaysOnTop(v),
  dcSetPassThroughLock: (v) => raw.dcSetPassThroughLock(v),
  dcSetEnabled: (v) => raw.dcSetEnabled(v),
  dcSetActive: (id) => raw.dcSetActive(id),
  dcSetScale: (id, scale) => raw.dcSetScale(id, scale),
  dcSetScaleLive: (id, scale) => raw.dcSetScaleLive(id, scale),
  onDcScalePreview: (cb) => raw.onDcScalePreview(cb),
  dcGetState: (id) => raw.dcGetState(id),
  dcOpenChat: (chat) => raw.dcOpenChat(chat),
  dcOpenCollection: () => raw.dcOpenCollection(),
  dcOpenStage: (id) => raw.dcOpenStage(id),
  dcShowWindow: () => raw.dcShowWindow(),
  dcHideCharacter: (id) => raw.dcHideCharacter(id),
  dcReposition: (x, y) => raw.dcReposition(x, y),
  dcPickImport: (mode) => raw.dcPickImport(mode),
  dcImportPaths: (paths) => raw.dcImportPaths(paths),
  dcDeleteCharacter: (id) => raw.dcDeleteCharacter(id),
  dcRuntimeDir: () => raw.dcRuntimeDir(),
  dcRuntimeStatus: () => raw.dcRuntimeStatus(),
  dcOpenRuntimeDir: () => raw.dcOpenRuntimeDir(),
  onDcState: (cb) => raw.onDcState(cb),
  onDcOpenChat: (cb) => raw.onDcOpenChat(cb),
  onDcOpenCollection: (cb) => raw.onDcOpenCollection(cb),
  onDcOpenStage: (cb) => raw.onDcOpenStage(cb),
  onDcChatMessage: (cb) => raw.onDcChatMessage(cb),
  rateInfo: (modelId) => raw.rateInfo(modelId),
  queueSnapshot: () => raw.queueSnapshot(),
  queueReorder: (key, orderedIds) => raw.queueReorder(key, orderedIds),
  onQueueChanged: (cb) => raw.onQueueChanged(cb),
  // v2.3.81：异步场景生图三态订阅（started / success / failed）
  onSceneImageStatus: (cb) => raw.onSceneImageStatus(cb),
  getChatModelId: (chatType, chatId) => raw.getChatModelId(chatType, chatId),
  getChatVisionCapable: (chatType, chatId) => raw.getChatVisionCapable(chatType, chatId),
  getChatModel: (chatType, chatId) => raw.getChatModel(chatType, chatId),
  mcpStatus: () => raw.mcpStatus(),
  mcpAdd: (p) => raw.mcpAdd(p),
  mcpRemove: (key) => raw.mcpRemove(key),
  mcpToggle: (key, enabled) => raw.mcpToggle(key, enabled),
  // ===== 技能（v2.3.92）=====
  importSkill: (content, fileName) => raw.importSkill(content, fileName),
  listSkills: () => raw.listSkills(),
  removeSkill: (id) => raw.removeSkill(id),
  toggleSkill: (id, enabled) => raw.toggleSkill(id, enabled),
  restoreBuiltinSkill: (id) => raw.restoreBuiltinSkill(id),
  listDismissedBuiltins: () => raw.listDismissedBuiltins(),
  getActiveSkillNames: (chatType, chatId, roleId) => raw.getActiveSkillNames(chatType, chatId, roleId || ''),
  translate: (text) => raw.translate(text),
  // ===== 音色列表（v2.3.94 需求 8）=====
  // listVoices 不传 opts → 主进程返回 string[]，这里原样透出（旧调用点零改动）。
  listVoices: async () => {
    const r = await rawListVoices();
    // 兼容：即便主进程返回了结构化结果（旧调用点不会，但类型上仍需收敛），也只取 voices
    return Array.isArray(r) ? r : r?.voices || [];
  },
  // listVoicesDetailed 传 opts → 主进程返回带 reason 的结果，供 UI 区分「无列表端点」与「网络/密钥错误」
  listVoicesDetailed: async (opts) => {
    const r = await rawListVoices(opts);
    if (Array.isArray(r)) {
      // 主进程走了旧路径（理论上不会，因为传了 opts）→ 兜底成 ok 结果
      return { voices: r, ok: r.length > 0, reason: r.length ? 'ok' : 'empty' } as VoiceListResult;
    }
    return r;
  },
  interruptStream: (chatId) => raw.interruptStream(chatId),
  copyChat: (type, id) => raw.copyChat(type, id),
  copyRole: (id, includeChats) => raw.copyRole(id, includeChats),
  compareStart: (p) => raw.compareStart(p),
  onCompareResult: (cb) => raw.onCompareResult(cb),
  onCompareJudging: (cb) => raw.onCompareJudging(cb),
  onCompareJudged: (cb) => raw.onCompareJudged(cb),
  onCompareDone: (cb) => raw.onCompareDone(cb),
  renameChat: (type, id, name) => raw.renameChat(type, id, name),
  resolveRoleId: (chatType, chatId) => raw.resolveRoleId(chatType, chatId),
  setStoryEnabled: (chatType, chatId, enabled) => raw.setStoryEnabled(chatType, chatId, enabled),
  getStoryEnabled: (chatType, chatId) => raw.getStoryEnabled(chatType, chatId),
  addStoryNode: (chatType, chatId, msgId, title) => raw.addStoryNode(chatType, chatId, msgId, title),
  listStoryNodes: (chatType, chatId) => raw.listStoryNodes(chatType, chatId),
  removeStoryNode: (id) => raw.removeStoryNode(id),
  renameStoryNode: (id, title) => raw.renameStoryNode(id, title),
  forkChatFromNode: (chatType, chatId, nodeId) => raw.forkChatFromNode(chatType, chatId, nodeId),
  // v2.3.94 需求 1：从任意消息分叉新对话
  forkChatFromMessage: (chatType, chatId, msgId) => raw.forkChatFromMessage(chatType, chatId, msgId),
  addMoment: (roleId, content, images, scheduledAt, selfRoleId) => raw.addMoment(roleId, content, images, scheduledAt, selfRoleId),
  listMoments: (roleId, includeUnpublished, selfRoleId, favoritedOnly) => raw.listMoments(roleId, includeUnpublished, selfRoleId, favoritedOnly),
  removeMoment: (id) => raw.removeMoment(id),
  updateMoment: (id, patch) => raw.updateMoment(id, patch),
  publishDueMoments: () => raw.publishDueMoments(),
  triggerRelationship: (chatType, chatId, roleId, withMoments, doRelationship) => raw.triggerRelationship(chatType, chatId, roleId, withMoments, doRelationship),
  adjustBond: (roleId, delta) => raw.adjustBond(roleId, delta),
  generateImage: (chatType, chatId, prompt) => raw.generateImage(chatType, chatId, prompt),
  generateVideo: (chatType, chatId, prompt, opts) => raw.generateVideo(chatType, chatId, prompt, opts),
  generateImageFromImage: (chatType, chatId, prompt, imagePath, kind, opts) => raw.generateImageFromImage(chatType, chatId, prompt, imagePath, kind, opts),
  dismissVideoProgress: (key) => raw.dismissVideoProgress(key),
  autocompletePrompt: (type, text) => raw.autocompletePrompt(type, text),
  saveImageMemory: (p) => raw.saveImageMemory(p),
  // v3.0.60 记忆混合检索
  searchMemories: (p) => raw.searchMemories(p),
  // v3.0.60 向量模型设置
  listVectorModels: () => raw.listVectorModels(),
  saveVectorModels: (patch) => raw.saveVectorModels(patch),
  toggleVectorModel: (id, enabled) => raw.toggleVectorModel(id, enabled),
  // v3.0.60 小窗聊天同步跳转
  onMiniWindowSyncChat: (cb) => raw.onMiniWindowSyncChat(cb),
  deleteMessageOnly: (msgId) => raw.deleteMessageOnly(msgId),
  rollbackMessages: (p) => raw.rollbackMessages(p),
  rollbackForEdit: (p) => raw.rollbackForEdit(p),
  regenerateReply: (p) => raw.regenerateReply(p),
  aiAction: (p) => raw.aiAction(p),
  addQuickMemory: (p) => raw.addQuickMemory(p),
  pickTextFile: (filters) => raw.pickTextFile(filters),
  pickAudioFile: () => raw.pickAudioFile(),
  setCustomSound: (p) => raw.setCustomSound(p),
  importFont: (srcPath) => raw.importFont(srcPath),
  listFonts: () => raw.listFonts(),
  removeFont: (id) => raw.removeFont(id),
  saveTextFile: (content, defaultName) => raw.saveTextFile(content, defaultName),
  importCharacterCard: () => raw.importCharacterCard(),
  getPathForFile: (file) => raw.getPathForFile(file),
  importDroppedFiles: (paths) => raw.importDroppedFiles(paths),
  previewFiles: (paths) => raw.previewFiles(paths),
  resetSettings: (keepKeys) => raw.resetSettings(keepKeys),
  deleteAllData: () => raw.deleteAllData(),
  showConfirm: async (message, title) => raw.showConfirm!(message, title),
  getDataPath: () => raw.getDataPath(),
  setDataPath: (dir) => raw.setDataPath(dir),
  pickDataDir: () => raw.pickDataDir(),
  logAppError: (category, message, detail) => raw.logAppError(category, message, detail),
  getErrorLog: () => raw.getErrorLog(),
  clearErrorLog: () => raw.clearErrorLog(),
  onModelError: (cb) => raw.onModelError!(cb),
  offModelError: (cb) => raw.offModelError?.(cb),

  // ===== v3.0.18 日记与加密（渲染层包装器，同名同签名透传）=====
  diaryEnsureMigrated: () => raw.diaryEnsureMigrated(),
  diaryList: (selfRoleId) => raw.diaryList(selfRoleId),
  diaryGet: (id) => raw.diaryGet(id),
  diaryCreate: (p) => raw.diaryCreate(p),
  diaryUpdate: (id, patch) => raw.diaryUpdate(id, patch),
  diaryDelete: (id) => raw.diaryDelete(id),
  diaryRegenerateComments: (id, roleIds) => raw.diaryRegenerateComments(id, roleIds),
  diaryCommentRegenerateOne: (id, roleId) => raw.diaryCommentRegenerateOne(id, roleId),
  diaryReplyAdd: (id, commentId, text) => raw.diaryReplyAdd(id, commentId, text),
  diarySummarize: (id, roleIds) => raw.diarySummarize(id, roleIds),
  diaryListOrphans: () => raw.diaryListOrphans(),
  diaryReassignOrphans: (from, to) => raw.diaryReassignOrphans(from, to),
  encryptionStatus: () => raw.encryptionStatus(),
  onDiaryChanged: (cb) => raw.onDiaryChanged(cb),
  onDiaryOpen: (cb) => raw.onDiaryOpen(cb),
  convertLegacyBackup: (zipPath) => raw.convertLegacyBackup(zipPath),

  // ===== v3.0.19 可携带备份（同名同签名透传，追加）=====
  createPortableBackup: (destPath) => raw.createPortableBackup(destPath),
  exportPortable: () => raw.exportPortable(),
  restorePortableBackup: (path, passphrase) => raw.restorePortableBackup(path, passphrase),
  peekBackupInfo: (path) => raw.peekBackupInfo(path),
  convertLegacyToV2: (zipPath) => raw.convertLegacyToV2(zipPath),
  importLegacyZip: (zipPath) => raw.importLegacyZip(zipPath),
};
