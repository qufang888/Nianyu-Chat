import {
  app,
  BrowserWindow,
  ipcMain,
  protocol,
  Menu,
  Tray,
  globalShortcut,
  nativeImage,
  screen,
} from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { getDataManager, defaultDataDirPath, resolveMediaConfig, setChatMessageAddedListener } from './db';
import {
  setUpdateBroadcaster,
  startAutoCheck,
  syncAutoCheck,
  checkForUpdate,
  downloadUpdate,
  openDownloadedFolder,
  runInstaller,
  openReleasePage,
  getUpdateStatus,
} from './updater';
import {
  queryAI,
  aiCompleteRole,
  listModels,
  testConnection,
  detectCapabilities,
  listPollyVoices,
  CapabilityProbeResult,
  ProbeOptions,
  AIMessage,
  ContentPart,
  streamAI,
  transcribeAudio,
  textToSpeech,
  generateImage,
  generateVideo,
  setDeepThinkLevel,
  setAiSettingsProvider,
  setAiPluginsProvider,
  AUTOCOMPLETE_SYS_PROMPT_IMAGE,
  AUTOCOMPLETE_SYS_PROMPT_VIDEO,
  AUTOCOMPLETE_MAX_TOKENS,
  ModelErrorInfo,
  ModelApiError,
} from './ai';
// v3.0.66：内置离线语音识别（tinyasr WASM，主进程 Worker 线程）
import { decodeWavToMono16k } from './tinyasrWav';
import { transcribeBuiltinPcm, warmupBuiltinAsr, disposeBuiltinAsr } from './builtinAsr';
import { createBackup, restoreBackup, peekBackupVersion, convertLegacyBackup, BACKUP_EXTENSION, createPortableBackup, restorePortableBackup, peekBackupInfo, convertPortableBackup } from './backup';
// v3.0.31：旧版 ZIP 真解析转换（不再走仅整体加密的 convertLegacyBackup）。
import { analyzeLegacyZip, convertLegacyZipToV2 } from './legacyZipConverter';
// v3.0.18：对局归档 JSON 也纳入加密范围（dataDir/matches/*.json）。
import { readBinary, writeBinary, writeText, loadKeyOrThrow, isLockError, KEY_FILE_NAME } from './secureStore';
// v3.0.31：用户导入字体（nyfont:// 协议 + font:* IPC；字体存 userData/fonts，不进备份）
import { importFont, listFonts, removeFont, FONT_DIR_NAME, FONT_EXT_MAGIC } from './fontRegistry';
// v3.0.30：受控 HTTP 插件工具统一执行桥（IPC 与 AI tool_calls 共用同一安全链路）
import { callPluginToolIpc, callPluginToolByFullName, listPluginInvocations, clearPluginInvocations } from './pluginBridge';
// v3.0.30：狗头军师完整插件（专属知识库 / 工具 / 多步骤工作流 / 内置 Plugin 种子）
import { BUILTIN_PLUGIN_SEEDS, GOUTOUJUNSHI_PLUGIN_ID, goutouPluginManifestJson } from './builtinPlugins';
import { GOUTOUJUNSHI_MARKDOWN } from './builtinSkills';
import {
  importKnowledge,
  listKnowledgeDocs,
  deleteKnowledgeDoc,
  rebuildKnowledgeIndexOnDisk,
  searchKnowledgeInStore,
  knowledgeStoreSummary,
  normalizeKnowledgeScope,
} from './goutouKnowledge';
import {
  GOUTOU_PLUGIN_TOOLS,
  registerGoutouToolHandlers,
  listProfiles,
  deleteProfile,
} from './goutouTools';
import {
  createWorkflowRun,
  runWorkflow,
  formatWorkflowSummary,
  createWorkflowHistory,
} from './goutouWorkflow';
// v3.0.18：分册日记数据层 / 门控唯一真源 / 语气分类。
import {
  buildDiaryContextBlock,
  buildGroupDiaryContextBlock,
  buildDiaryRecallBlock,
  buildDiaryReplyContext,
  canRoleAccessDiary,
  getDiaryStore,
  makeDiaryAiResult,
  planDiaryAiWork,
  shouldGenerateComments,
  shouldSummarize,
  summarySourceStamp,
  type DiaryCreateParams,
  type DiaryMigrationResult,
  type DiaryPatch,
} from './diary';
// v3.0.22：错误码与内部哨兵单一真源（纯模块，不引入浏览器 API）。
import {
  DIARY_ERROR_NO_SELF_ROLE,
  DIARY_LEGACY_SENTINEL,
} from '../src/utils/diaryIdentity';
import { classifyDiaryCommentTone } from './diaryTone';
// v3.0.1-beta.9：所有置顶窗口的 level 统一由 windowLevels 定义（悬浮球 > 桌宠 > 小窗）。
import { applyAlwaysOnTop, MINI_WINDOW_LEVEL } from './windowLevels';
// v3.0.15+：坐标进入原生 setPosition 前的有限数护栏，杜绝 gin 参数转换失败炸主进程。
import { safeSetPosition } from './safeWindowGeometry';
// v3.0.31 T04：最大化拖动还原首帧坐标与工作区钳制，渲染层/主进程共用同一纯函数。
import { computeFirstFrame } from '../src/utils/maxDragRestore';
// v2.3.97：自绘弹窗桥。接管原先 2 处 dialog.showMessageBox + 9 处
// dialog.showOpenDialog/showSaveDialog —— 全部改为「推给渲染层弹主题内弹窗 + 等回传」。
import {
  registerDialogIpc,
  requestConfirmFromMain,
  setBackupProviders,
  setCharacterCardImporter,
  setDataDirProvider,
} from './dialogBridge';
import { parseCharacterCard, parseCharacterCardText } from '../src/utils/characterCard';
import { diagnoseError, diagnoseProviderError } from '../src/utils/errorDiagnosis';
// v3.0.56：致命错误自绘窗口（彻底取代原生 dialog.showErrorBox）
import { showFatalErrorWindow } from './fatalErrorWindow';
// v2.3.88：复用渲染端 i18n 字典给朋友圈配图/配视频的提醒卡片取文案。
// 此前该卡片文案在主进程另建了一套 zh/en 两语言表，其余 8 种语言会回退成中文；
// 改用同一份字典后 10 语言齐全，且与站内 Toast 逐字一致、不会漂移。
// （translations.ts 只是纯数据模块 + JSON 导入，主进程引入无副作用、不引入 React。）
import { translate } from '../src/i18n/translations';
import {
  DEFAULT_MEMORY_INJECT_PROMPT,
  DEFAULT_MEMORY_SUMMARIZE_PROMPT,
  MEMORY_INJECT_PLACEHOLDER,
  MEMORY_SUMMARIZE_EXISTING_PLACEHOLDER,
  MEMORY_SUMMARIZE_DIALOGUE_PLACEHOLDER,
} from '../src/utils/builtinPrompts';
// v3.0.3：桌宠语句频率派生的**唯一真源**（渲染层与主进程共用同一份 ⇒ 护栏与调度不可能漂移）。
// 本模块零 DOM / 零 import 依赖，主进程可直接引用（见下方 dispatchProactive 护栏）。
import { deriveLineSchedule, LINE_MIN_INTERVAL_MS } from '../src/utils/lineSchedule';
import {
  initProactiveEngine,
  rescheduleProactive,
  extractPendingCallback,
  heartbeatProactive,
  markQuickReply,
  deriveAwaitingReplyKeys,
  initDiaryNhpps,
  heartbeatDiaryComments,
  rescheduleDiaryComment,
  clearDiaryNhppsForRole,
} from './proactive';
// v3.0.31：多行为主动调度（场景生图 / 朋友圈 / 随机事件 独立 NHPP 机会 + 内容判定 + 全局协调）。
import {
  initActiveBehaviors,
  heartbeatActiveBehaviors,
  sceneImageGate,
  recordProactiveMessage,
  getBehaviorLogs,
  getBehaviorStatus,
} from './activeBehaviorRuntime';
// v3.0.32：主动行为模型路由（纯决策 + 现有模型管理，不复制配置、不新建调用链）。
import { resolveBehaviorModel } from './behaviorModelRouter';
// v3.0.24：日记留言排程器（普通三子模式 / 配置重排），不 import 本文件，靠 deps 注入。
import { DIARY_HEARTBEAT_PHASE_MS, getDiaryCommentScheduler } from './diarySchedule';
// v2.3.93：等待态状态机（用户回复 / 「我不回复」两条路径共用同一份清理逻辑）
import { createAwaitingReplyTracker } from './awaitingReply';
import type {
  Role,
  ChatMessage,
  SendMessageResult,
  ModelConfig,
  AppSettings,
  SelfRole,
  WorldBook,
  Rule,
  MemoryEntry,
  Group,
  Plugin,
  PluginTool,
  SceneImageStatusEvent,
  MomentMediaStatus,
  MomentMediaStatusEvent,
  MediaApiConfig,
  VoiceListResult,
  VectorModelConfig,
  // v2.3.97：快速导入预检的返回结构（QuickImportPreviewItem 等）
  QuickImportPreviewItem,
  QuickImportRoleField,
  QuickImportRolePreview,
  QuickImportPluginPreview,
  DiaryAiResult,
  DiaryEntry,
  DiaryCommentReply,
  VideoGenerateOptions,
  UsageContext,
  UsageRecordFilter,
} from '../src/types';
import { initUsageLedger, getUsageLedger, getUsageSummary, bindMessageToUsage } from './usageLedger';
import { applyMigration } from './migrateUsage';
// v3.0.43-local（T01/T03）：内置卡 id 判定真源。
// （各拦截点按各自 handler 的既有返回形状直接落拒绝值，未用到 builtinGuard 构造器）
import { isProtectedRoleId, isTutorChatId, isTutorRoleId, TUTOR_WORLD_BOOK_ID } from '../src/builtinIds';
import { normalizeRelation } from '../src/types';
import { RELATION_TYPES, RELATION_LABELS } from '../src/types';
import {
  createFloatingBall,
  destroyFloatingBall,
  registerBallIPC,
  setBallMainShow,
  setBallMainWindow,
  setBallMiniWindow,
  pushUnread,
  clearUnreadForChat,
  showFloatingBall,
  hideFloatingBall,
  setActiveChat,
  clearMiniActiveChat,
  sendBallVideoProgress,
  setBallSessionClosed,
  setBallPeerOnTopProbe,
} from './floatingBall';
import {
  getDesktopCharacterSnapshot,
  refreshDesktopCharacter,
  registerDesktopCharacterIPC,
  setCharacterMainShow,
  setCharacterMainWindow,
  setCharacterSettingsSink,
  getDesktopCharacterWindow,
  pushChatMessageToCharacters,
} from './desktopCharacter';
// V3 桌面角色素材层：角色包导入/解压、nychar:// 私有协议、运行库目录
import { registerCharacterAssetIPC, registerCharacterProtocol } from './characterAssets';
import { seedBuiltinContent } from './builtinContent';
// v3.0.27：视频参数校验唯一真源 + 主窗/球一致的 dismissed 任务 key
import { normalizeVideoOptions, VIDEO_EXT } from './videoGenOptions';
import { videoTaskKey } from '../src/utils/videoTaskState';
// v3.0.27：摘要提示词唯一真源（纯摘要，无人设 / 无元指令）
import {
  DIARY_SUMMARY_SYSTEM_PROMPT,
  buildDiarySummaryUserPrompt,
  sanitizeSummaryText,
} from './diaryPrompts';
import {
  enqueueAndWait,
  initQueueBroadcaster,
  initQueueInfoProvider,
  queueSnapshotPayload,
  rateMark,
  rateWaitMsKey,
  reorderQueue,
} from './queueManager';

// 会话显示名：群聊取群名、单聊取角色名，取不到时回退 chatId。
// v2.3.81 抽出为独立函数，供 pushMediaUnread 与生图失败提醒卡片共用，避免两处各写一遍。
function chatDisplayName(chatType: string, chatId: string): string {
  return chatType === 'group'
    ? ((dm.getGroup(chatId)?.group_name as string) || chatId)
    : ((dm.getRole(chatId)?.name as string) || chatId);
}

// 「此刻是否有任一窗口真正可见（未最小化）」—— 与 showNotifyCard 的可见性门控完全同源，
// v2.3.87 抽出为独立函数，供 emitSceneImageStatus / emitMomentMediaStatus 的 cardShown 共用，
// 避免两处各写一遍导致语义漂移（一旦漂移，会出现「判定说弹、实际被拦」的双弹或静默）。
// ⚠️ 语义与 isViewingChat 里的可见性口径保持一致（isVisible() && !isMinimized()），
//    但**不做** isDestroyed 检查 —— 与 showNotifyCard 内部写法一致，它也没有。
// v3.0.40：消息提示音效与提醒卡片只在「主界面与小窗都隐藏（后台运行）」时出现，
// 故本函数同时是 showNotifyCard 的唯一可见性闸门，不再有任何 force 旁路。
function anyNotifyWindowVisible(): boolean {
  return !!(
    (mainWindow && mainWindow.isVisible() && !mainWindow.isMinimized()) ||
    (miniWindow && miniWindow.isVisible() && !miniWindow.isMinimized())
  );
}

// 媒体生成（生图/生视频）完成写入 AI 消息后补未读：仅主窗不可见 / 未正盯该聊天时计入，
// 防止「结果已生成但悬浮球未读清单没显示」。头像按聊天类型解析（单聊取角色，群聊无头像留空）。
// 内容用占位文案，渲染端点击未读项跳回对应聊天即可看到实际图片/视频。
// v2.3.81：notifyLabel 用于给后台提醒卡片一个语义化标签（异步场景生图传「图片已生成」），
// 缺省为 undefined → showNotifyCard 回退通用「新消息」，既有调用点行为不变。
// v3.0.40：删除 notifyForce 参数——不再允许任何调用点绕过「双窗隐藏才弹卡片/放提示音」的门控。
function pushMediaUnread(
  chatType: string,
  chatId: string,
  aiName: string,
  kind: 'image' | 'video',
  notifyLabel?: string
): void {
  const settings = dm.getSettings();
  // v2.3.81：未读清单（悬浮球）受 floatingBall 开关控制，但**后台提醒卡片不应被它牵连** ——
  // 悬浮球与生图提醒卡片是两个独立功能。若在此提前 return，关闭悬浮球的用户将完全收不到
  // 「图片已生成 / 生图失败」提醒（属功能缺失）。故：悬浮球关闭时只跳过未读入列，
  // 提醒卡片仍照常走下面的 showNotifyCard（其内部另有静默模式与窗口可见性判断）。
  const floatingBallOn = settings.floatingBall?.enabled !== false;
  const content = kind === 'image' ? '[图片]' : '[视频]';
  if (floatingBallOn) {
    let avatar = '';
    if (chatType === 'single') {
      const rid = dm.resolveSingleRoleId(chatType, chatId);
      avatar = (rid && dm.getRole(rid)?.avatar_path) || '';
    }
    pushUnread(chatType, chatId, aiName, content, avatar);
  }
  // 后台消息提醒卡片：仅主窗/小窗均隐藏时由 showNotifyCard 放行（与渲染端互补，覆盖未挂载聊天）。
  // 窗口可见时由渲染端就地 Toast / 内联状态条承担，桌面卡片与 notification 提示音均不出现。
  try {
    const name = chatDisplayName(chatType, chatId);
    showNotifyCard({ chatType, chatId, name, roleName: aiName, content, label: notifyLabel });
  } catch {
    /* 通知卡片失败不影响消息下发 */
  }
}

// 自定义音效协议：用于播放用户选择的 MP3/WAV（映射到 userData/custom-sounds）
// 必须在 app ready 之前注册为特权协议，才能被 <audio> 正常加载。
protocol.registerSchemesAsPrivileged([
  { scheme: 'nysound', privileges: { standard: true, secure: true, supportFetchAPI: true, bypassCSP: true } },
  // v3.0.31：导入字体协议。standard+secure+fetch 才能被 FontFace / CSS @font-face 正常加载。
  { scheme: 'nyfont', privileges: { standard: true, secure: true, supportFetchAPI: true, bypassCSP: true } },
  // V3：桌面角色素材（解压后的 Live2D/3D/图片）。standard+secure 才能被 GLTFLoader / fetch 正常读取，
  // corsEnabled 让 file:// 与 dev server 两个来源都能跨源取得素材。
  {
    scheme: 'nychar',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, bypassCSP: true, stream: true },
  },
]);

// 禁用若干 Chromium 媒体/GPU 子功能。本应用无视频播放，这些功能初始化时
// 常会在 Windows 显卡驱动上触发 [ERROR:ffmpeg_common.cc(965)] Unsupported pixel format: -1 日志。
// 提前关闭它们可避免终端/调试窗口被此类无意义错误刷屏。
app.commandLine.appendSwitch(
  'disable-features',
  'HardwareMediaKeyHandling,MediaSessionService,AudioServiceOutOfProcess'
);

// 修复 Windows 上 Chromium 缓存目录拒绝访问 / GPU 磁盘缓存创建失败的问题
// (cache_util_win.cc:20 Unable to move the cache + gpu_disk_cache.cc:713 Gpu Cache Creation failed)
app.commandLine.appendSwitch('disable-gpu-shader-disk-cache');
app.commandLine.appendSwitch('disk-cache-dir', path.join(app.getPath('userData'), 'Cache'));
// v2.3.120：撤销 v2.3.118 的 disable-gpu-rasterization——它让整窗（含动态光标 Canvas /
// 毛玻璃）全部走 CPU 光栅，拖动悬浮球 / 主界面 / 小窗严重卡顿。GPU 报错
// (command_buffer_proxy_impl.cc GPU state invalid) 多为瞬态、Chromium 会自愈，可接受；
// 若后续要规避，应做「关闭硬件加速」设置项按需开启，而非全局默认关光栅化。

let mainWindow: BrowserWindow | null = null;
let miniWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let quitting = false;
const dm = getDataManager();
// v3.0.38：统一 Token 账本在 DataManager 初始化后加载，确保首次记账前已重放 JSONL。
initUsageLedger(dm.dataDirectory);
// v3.0.38：历史 token 迁移（只追加账本记录，绝不改动 store.json）。冲突/异常一律暂停，不阻断启动。
try {
  const migration = applyMigration(dm.dataDirectory, getUsageLedger());
  if (!migration.skipped && migration.count > 0) {
    console.log('[usage] 历史 token 迁移完成', { added: migration.added, count: migration.count });
  }
} catch (e) {
  console.error('[usage] 历史 token 迁移已暂停（未改动任何用户数据）', e);
}
// v3.0.18：日记独立集合（diary.json）由 secureStore 透明加解密，主进程持有唯一实例。
const diaryStore = getDiaryStore();
diaryStore.init(dm.dataDirectory);
// v3.0.22 触发①：启动即做一次幂等兼容迁移；失败只记日志，绝不阻塞启动（②③ 还会兜底）。
try {
  migrateDiarySelfRoles(false);
} catch (e) {
  console.error('[diary] 启动兼容迁移失败（不阻塞启动）', e);
}

// ===== 单实例锁：保证念语全局只有一个客户端在运行 =====
// 已有一个实例时，重复点击启动文件/快捷方式只会把已有窗口聚焦到前台，而不是再开一个新进程。
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  // 未取得锁：说明已有实例在运行，本进程直接退出，由已有实例接管。
  app.quit();
} else {
  app.on('second-instance', (_e, _argv) => {
    // 已有实例收到二次启动：把主窗口唤到前台并聚焦（若已最小化则还原）。
    showMainWindow();
  });
}

// 后台消息提醒（Steam 风格卡片）相关状态
let notifyWindow: BrowserWindow | null = null;
let notifyReady = false;
let currentNotify: any = null;
let notifyTimer: ReturnType<typeof setTimeout> | null = null;
const notifyQueue: any[] = [];
let lastNotifySig = '';
let lastNotifyTime = 0;

const DEV_SERVER = 'http://localhost:5173';

/**
 * v2.3.97：判断一个 URL 是否属于「应用自身的文档」，用于主窗口 `will-navigate` 兜底。
 *
 * 拖入本地文件时，若渲染层漏了 preventDefault，Electron 会把窗口导航到该文件，
 * SPA 文档被替换 → 整个窗口白屏且无法恢复（应用无 hash 路由，刷新也回不来）。
 * 故主进程在 `createMainWindow` 里对所有 will-navigate 做白名单校验。
 *
 * 放行两类（**改动前务必确认，拦错会废掉 dev 或启动流程**）：
 *   1. `file:` —— 生产模式 `loadFile(dist/index.html)`，以及应用内 `file:` 资源（图片/音频）。
 *   2. `http(s)://localhost|127.0.0.1|[::1]` 的**任意端口** —— dev 模式 Vite dev server。
 *      必须是任意端口而非只 5173：端口被占用时 Vite 会自动顺延（5174/5175…），
 *      而 Vite 的 HMR 与「源码变更后整页重载」都表现为一次 localhost 导航，
 *      一旦被拦，dev 模式下改代码不会自动刷新。
 *
 * 其余（外部站点、拖入的 .txt/.png 等任意本地文件、自定义协议）一律拒绝。
 */
function isAppOwnNavigation(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('file:')) return true;
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    return h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h === '::1';
  } catch {
    return false;
  }
}

type Lang = 'zh' | 'en' | 'fr' | 'de' | 'ja' | 'ko' | 'es' | 'pt' | 'ru' | 'zh-Hant';

const MENU_LANGS: Lang[] = ['zh', 'en', 'fr', 'de', 'ja', 'ko', 'es', 'pt', 'ru', 'zh-Hant'];

const MENU_LABELS: Record<Lang, Record<string, string>> = {
  zh: {
    file: '文件',
    edit: '编辑',
    view: '视图',
    window: '窗口',
    help: '帮助',
    undo: '撤销',
    redo: '重做',
    cut: '剪切',
    copy: '复制',
    paste: '粘贴',
    selectAll: '全选',
    reload: '重新加载',
    forceReload: '强制刷新',
    toggleDevTools: '开发者工具',
    actualSize: '实际大小',
    zoomIn: '放大',
    zoomOut: '缩小',
    toggleFullscreen: '全屏',
    minimize: '最小化',
    close: '关闭',
    about: '关于 念语',
    learnMore: '了解更多',
  },
  en: {
    file: 'File',
    edit: 'Edit',
    view: 'View',
    window: 'Window',
    help: 'Help',
    undo: 'Undo',
    redo: 'Redo',
    cut: 'Cut',
    copy: 'Copy',
    paste: 'Paste',
    selectAll: 'Select All',
    reload: 'Reload',
    forceReload: 'Force Reload',
    toggleDevTools: 'Toggle Developer Tools',
    actualSize: 'Actual Size',
    zoomIn: 'Zoom In',
    zoomOut: 'Zoom Out',
    toggleFullscreen: 'Toggle Fullscreen',
    minimize: 'Minimize',
    close: 'Close',
    about: 'About Nianyu',
    learnMore: 'Learn More',
  },
  // ===== v2.3.38 新增语言的应用菜单 =====
  fr: {
    file: 'Fichier', edit: 'Éditer', view: 'Affichage', window: 'Fenêtre', help: 'Aide',
    undo: 'Annuler', redo: 'Rétablir', cut: 'Couper', copy: 'Copier', paste: 'Coller',
    selectAll: 'Tout sélectionner', reload: 'Recharger', forceReload: 'Recharger forcé',
    toggleDevTools: 'Outils de développement', actualSize: 'Taille réelle',
    zoomIn: 'Zoom avant', zoomOut: 'Zoom arrière', toggleFullscreen: 'Plein écran',
    minimize: 'Réduire', close: 'Fermer', about: 'À propos de Nianyu', learnMore: 'En savoir plus',
  },
  de: {
    file: 'Datei', edit: 'Bearbeiten', view: 'Ansicht', window: 'Fenster', help: 'Hilfe',
    undo: 'Rückgängig', redo: 'Wiederholen', cut: 'Ausschneiden', copy: 'Kopieren', paste: 'Einfügen',
    selectAll: 'Alles auswählen', reload: 'Neu laden', forceReload: 'Erneut neu laden',
    toggleDevTools: 'Entwicklerwerkzeuge', actualSize: 'Tatsächliche Größe',
    zoomIn: 'Vergrößern', zoomOut: 'Verkleinern', toggleFullscreen: 'Vollbild',
    minimize: 'Minimieren', close: 'Schließen', about: 'Über Nianyu', learnMore: 'Mehr erfahren',
  },
  ja: {
    file: 'ファイル', edit: '編集', view: '表示', window: 'ウィンドウ', help: 'ヘルプ',
    undo: '元に戻す', redo: 'やり直す', cut: '切り取り', copy: 'コピー', paste: '貼り付け',
    selectAll: 'すべて選択', reload: '再読み込み', forceReload: '強制再読み込み',
    toggleDevTools: '開発者ツール', actualSize: '実際のサイズ',
    zoomIn: '拡大', zoomOut: '縮小', toggleFullscreen: 'フルスクリーン',
    minimize: '最小化', close: '閉じる', about: '念語について', learnMore: '詳細',
  },
  ko: {
    file: '파일', edit: '편집', view: '보기', window: '창', help: '도움말',
    undo: '실행 취소', redo: '다시 실행', cut: '잘라내기', copy: '복사', paste: '붙여넣기',
    selectAll: '모두 선택', reload: '새로고침', forceReload: '강제 새로고침',
    toggleDevTools: '개발자 도구', actualSize: '실제 크기',
    zoomIn: '확대', zoomOut: '축소', toggleFullscreen: '전체 화면',
    minimize: '최소화', close: '닫기', about: 'Nianyu 정보', learnMore: '더 알아보기',
  },
  es: {
    file: 'Archivo', edit: 'Editar', view: 'Ver', window: 'Ventana', help: 'Ayuda',
    undo: 'Deshacer', redo: 'Rehacer', cut: 'Cortar', copy: 'Copiar', paste: 'Pegar',
    selectAll: 'Seleccionar todo', reload: 'Recargar', forceReload: 'Forzar recarga',
    toggleDevTools: 'Herramientas de desarrollo', actualSize: 'Tamaño real',
    zoomIn: 'Ampliar', zoomOut: 'Reducir', toggleFullscreen: 'Pantalla completa',
    minimize: 'Minimizar', close: 'Cerrar', about: 'Acerca de Nianyu', learnMore: 'Saber más',
  },
  pt: {
    file: 'Arquivo', edit: 'Editar', view: 'Ver', window: 'Janela', help: 'Ajuda',
    undo: 'Desfazer', redo: 'Refazer', cut: 'Recortar', copy: 'Copiar', paste: 'Colar',
    selectAll: 'Selecionar tudo', reload: 'Recarregar', forceReload: 'Forçar recarga',
    toggleDevTools: 'Ferramentas de desenvolvedor', actualSize: 'Tamanho real',
    zoomIn: 'Ampliar', zoomOut: 'Reduzir', toggleFullscreen: 'Tela cheia',
    minimize: 'Minimizar', close: 'Fechar', about: 'Sobre o Nianyu', learnMore: 'Saiba mais',
  },
  ru: {
    file: 'Файл', edit: 'Правка', view: 'Вид', window: 'Окно', help: 'Справка',
    undo: 'Отменить', redo: 'Повторить', cut: 'Вырезать', copy: 'Копировать', paste: 'Вставить',
    selectAll: 'Выбрать всё', reload: 'Перезагрузить', forceReload: 'Принудительная перезагрузка',
    toggleDevTools: 'Инструменты разработчика', actualSize: 'Реальный размер',
    zoomIn: 'Увеличить', zoomOut: 'Уменьшить', toggleFullscreen: 'Полный экран',
    minimize: 'Свернуть', close: 'Закрыть', about: 'О Nianyu', learnMore: 'Узнать больше',
  },
  'zh-Hant': {
    file: '檔案', edit: '編輯', view: '檢視', window: '視窗', help: '說明',
    undo: '復原', redo: '重做', cut: '剪下', copy: '複製', paste: '貼上',
    selectAll: '全選', reload: '重新載入', forceReload: '強制重新載入',
    toggleDevTools: '開發人員工具', actualSize: '實際大小',
    zoomIn: '放大', zoomOut: '縮小', toggleFullscreen: '全螢幕',
    minimize: '最小化', close: '關閉', about: '關於 念語', learnMore: '瞭解更多',
  },
};

function buildMenu(lang: Lang = 'zh'): Menu {
  const l = MENU_LABELS[lang];
  const isMac = process.platform === 'darwin';
  const appName = '念语';
  const template: Electron.MenuItemConstructorOptions[] = [];

  if (isMac) {
    template.push({
      label: appName,
      submenu: [
        { label: l.about, role: 'about' },
        { type: 'separator' },
        { label: l.close, role: 'close' },
      ],
    });
  }

  template.push({
    label: l.file,
    submenu: [isMac ? { label: l.close, role: 'close' } : { label: l.close, role: 'quit' }],
  });

  template.push({
    label: l.edit,
    submenu: [
      { label: l.undo, role: 'undo' },
      { label: l.redo, role: 'redo' },
      { type: 'separator' },
      { label: l.cut, role: 'cut' },
      { label: l.copy, role: 'copy' },
      { label: l.paste, role: 'paste' },
      { label: l.selectAll, role: 'selectAll' },
    ],
  });

  template.push({
    label: l.view,
    submenu: [
      { label: l.reload, role: 'reload' },
      { label: l.forceReload, role: 'forceReload' },
      { label: l.toggleDevTools, role: 'toggleDevTools' },
      { type: 'separator' },
      { label: l.actualSize, role: 'resetZoom' },
      { label: l.zoomIn, role: 'zoomIn' },
      { label: l.zoomOut, role: 'zoomOut' },
      { type: 'separator' },
      { label: l.toggleFullscreen, role: 'togglefullscreen' },
    ],
  });

  template.push({
    label: l.window,
    submenu: [
      { label: l.minimize, role: 'minimize' },
      { label: l.close, role: 'close' },
    ],
  });

  template.push({
    label: l.help,
    submenu: [
      {
        label: l.about,
        click: () => {
          for (const w of BrowserWindow.getAllWindows()) {
            if (!w.isDestroyed()) w.webContents.send('app:showAbout');
          }
        },
      },
      {
        label: l.learnMore,
        click: async () => {
          const { shell } = await import('electron');
          shell.openExternal('https://github.com');
        },
      },
    ],
  });

  return Menu.buildFromTemplate(template);
}

let boundsSaveTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleSaveBounds(): void {
  if (boundsSaveTimer) clearTimeout(boundsSaveTimer);
  boundsSaveTimer = setTimeout(() => {
    const w = mainWindow;
    if (!w || w.isDestroyed()) return;
    // 同样使用 getNormalBounds()：窗口最大化时存盘的是「还原后」的尺寸，避免保存成全屏大小
    const b = (w as any).getNormalBounds ? (w as any).getNormalBounds() : w.getBounds();
    dm.saveSettings({
      windowBounds: {
        x: b.x,
        y: b.y,
        width: b.width,
        height: b.height,
        isMaximized: w.isMaximized(),
      },
    });
  }, 400);
}

// 窗口整体 UI 等比缩放：窗口尺寸变化时，以基准设计尺寸为参照，按「宽/高缩放比取较小值」统一缩放整个页面
// （字体、间距、图标、边框一并等比缩放），使内部内容随窗口大小成比例适配，而非仅 flex 重排。
// 关键：缩放因子基于 getBounds() 返回的设备像素（不受 zoom 影响），因此不会形成反馈回路。
// 基准尺寸与上下限为硬编码可调值：主窗 1200×800（0.85~1.3），小窗 340×520（0.75~1.8）。
// 从设置读取缩放基准与上下限（旧设置缺省时回退到内置默认值，保证不崩）
function getZoomCfg(isMini: boolean): { baseW: number; baseH: number; min: number; max: number } {
  const s = dm.getSettings().uiZoom;
  if (!s) {
    return isMini
      ? { baseW: 340, baseH: 520, min: 0.75, max: 1.8 }
      : { baseW: 1200, baseH: 800, min: 0.85, max: 1.3 };
  }
  return isMini
    ? { baseW: s.miniBaseW, baseH: s.miniBaseH, min: s.miniMin, max: s.miniMax }
    : { baseW: s.mainBaseW, baseH: s.mainBaseH, min: s.mainMin, max: s.mainMax };
}

function applyWindowZoom(win: BrowserWindow | null, isMini: boolean): void {
  if (!win || win.isDestroyed()) return;
  const { baseW, baseH, min, max } = getZoomCfg(isMini);
  const b = win.getBounds();
  const z = Math.min(b.width / baseW, b.height / baseH);
  const clamped = Math.max(min, Math.min(max, z));
  try {
    win.webContents.setZoomFactor(clamped);
  } catch {
    // webContents 尚未就绪时静默忽略
  }
}

const zoomTimers = new Map<number, ReturnType<typeof setTimeout>>();
function scheduleWindowZoom(win: BrowserWindow | null, isMini: boolean): void {
  if (!win || win.isDestroyed()) return;
  const id = win.webContents.id;
  const existing = zoomTimers.get(id);
  if (existing) clearTimeout(existing);
  zoomTimers.set(
    id,
    setTimeout(() => {
      zoomTimers.delete(id);
      applyWindowZoom(win, isMini);
    }, 60),
  );
}

// 仅进程冷启动播放开屏；窗口被销毁后由 showMainWindow 重建时（托盘/悬浮球唤出）带 ?nosplash=1，不重播。
let firstWindowEver = true;

// v2.3.120：删除冷启动「启动界面」。v2.3.119 起 bat 改为直接跑已构建版本（不再每次
// rebuild），冷启动已从十几秒降到约 1 秒，启动界面失去意义，故整体移除（含 launch.html）。
// 需要覆盖启动空白期的话，日后再做「关闭硬件加速」等按需设置，不再默认加外挂启动窗。

function createWindow(opts?: { coldStart?: boolean }): void {
  const coldStart = opts?.coldStart ?? firstWindowEver;
  firstWindowEver = false;
  const saved = dm.getSettings();
  const b = saved.windowBounds || { x: 0, y: 0, width: 1200, height: 800 };
  // 解构出 isMaximized（不传给 BrowserWindow 构造选项，避免无关参数），其余作为窗口位置/尺寸
  const { isMaximized: _max, ...bounds } = b;
  mainWindow = new BrowserWindow({
    ...bounds,
    minWidth: 1000,
    minHeight: 700,
    icon: getAppIcon(),
    // ===== 无边框自定义窗口 =====
    frame: false,
    titleBarStyle: 'hidden',
    transparent: true, // 启用窗口透明（必须显式开启，否则 backgroundColor 全透明会被渲染成纯黑窗）
    backgroundColor: '#00000000', // 全透明背景，支撑毛玻璃半透明与圆角
    roundedCorners: true, // Windows 11 原生圆角
    hasShadow: true, // 保留窗口阴影
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      autoplayPolicy: 'no-user-gesture-required',
      backgroundThrottling: false, // 托盘/隐藏状态下仍需保持主动消息定时器运行
    },
  });

  // v2.3.111 需求 6：仅进程冷启动播放开屏；窗口被销毁后由 showMainWindow 重建时
  // （托盘/悬浮球唤出）带 ?nosplash=1，不重播。**新增**：用户关掉「开屏欢迎语」
  // 动画组（总控全关 / 自定义档关掉该项）时，冷启动也直接进主页——主进程在读盘后
  // 同步判定（比渲染层异步拿 settings 更早，杜绝「关掉开屏仍闪一下」）。
  // 判定口径与 src/utils/animControl.ts 的 isGroupEnabled(settings,'splash') 一致：
  //   all-on → 开；all-off → 关；custom → animGroups.splash !== false。
  // （dm.getSettings() 已按 db.ts 的迁移规则补好 animMode，无需再映射旧字段；
  //   渲染层 App.tsx 另有一道同口径兜底。）
  const splashGroupOff =
    saved.animMode === 'all-off' ||
    (saved.animMode === 'custom' && saved.animGroups?.splash === false);
  const splashQuery = !coldStart || splashGroupOff ? '?nosplash=1' : '';
  if (process.env.NIANYU_DEV === '1') {
    mainWindow.loadURL(`${DEV_SERVER}${splashQuery}`);
  } else {
    mainWindow.loadFile(
      path.join(__dirname, '../../dist/index.html'),
      splashQuery ? { search: splashQuery } : {}
    );
  }

  // ===== v2.3.97：主窗口导航兜底（防止拖入文件导致整窗白屏）=====
  // 背景：拖拽文件时，若渲染层某个分支漏了 e.preventDefault()，Electron 会**导航到
  // 那个本地文件**并用它替换掉整个 SPA 文档 —— 结果就是标题栏还在、内容区全白，
  // 且因为应用是 SPA（无 hash 路由），刷新也回不来，只能重启进程。
  // 这里在主进程兜底：只放行「应用自身的文档」与「dev server」，其余导航一律拦下。
  //放行条件的详细说明见上方 isAppOwnNavigation 的注释（务必一起看）。
  mainWindow.webContents.on('will-navigate', (e, url) => {
    if (isAppOwnNavigation(url)) return;
    e.preventDefault();
    console.warn('[nav] 已拦截窗口导航：', url);
  });
  // 同样地，禁止 window.open / target=_blank 打开新窗口（外链一律不开）
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  // 同步悬浮球模块持有的主窗引用（主窗可能被 recreate，需刷新）
  setBallMainWindow(mainWindow);

  // 关闭默认不退出：隐藏到托盘；仅 quitting 时真正关闭
  mainWindow.on('close', (e) => {
    // getNormalBounds() 返回窗口未最大化时的尺寸（恢复尺寸），避免把最大化时的全屏尺寸当作「正常大小」存盘
    const cur = (mainWindow as any)?.getNormalBounds
      ? (mainWindow as any).getNormalBounds()
      : mainWindow?.getBounds();
    if (cur) {
      dm.saveSettings({
        windowBounds: {
          x: cur.x,
          y: cur.y,
          width: cur.width,
          height: cur.height,
          isMaximized: mainWindow?.isMaximized() || false,
        },
      });
    }
    if (!quitting) {
      // 关闭行为设置：true=最小化到托盘继续运行；false=直接退出程序（即时生效，读取实时设置）
      const closeToTray = dm.getSettings().closeToTray !== false;
      if (closeToTray) {
        e.preventDefault();
        mainWindow?.hide();
      }
      // 否则不拦截，窗口按默认行为关闭（window-all-closed 触发 app.quit）
    }
  });

  // 最小化时按需弹出小窗
  mainWindow.on('minimize', () => {
    const s = dm.getSettings();
    if (s.miniWindow?.enabled && s.miniWindow?.autoPopupOnMinimize) {
      showMiniWindow();
    }
  });

  // 最大化/还原：推送状态给渲染端 + 持久化
  const pushWindowState = () => {
    const w = mainWindow;
    if (!w || w.isDestroyed()) return;
    w.webContents.send('window-state-change', w.isMaximized());
    scheduleSaveBounds();
  };
  mainWindow.on('maximize', pushWindowState);
  mainWindow.on('unmaximize', pushWindowState);
  // Windows frameless：最大化状态下禁止边缘拖拽 resize（Electron 的 hit-test 不检查最大化状态，
  // 不禁止则用户可在最大化后拖边缘改变窗口大小，且该路径不触发 unmaximize 事件导致渲染端
  // 最大化状态卡死、拖动失效）。unmaximize 时恢复，保证还原后边缘 resize 正常。
  mainWindow.on('maximize', () => {
    if (process.platform !== 'win32') return;
    try { mainWindow?.setResizable(false); } catch { /* ignore */ }
  });
  mainWindow.on('unmaximize', () => {
    if (process.platform !== 'win32') return;
    try { mainWindow?.setResizable(true); } catch { /* ignore */ }
  });
  // Windows frameless 兜底：最大化状态下被边缘拖拽 resize（本应被上方 setResizable(false) 阻止，
  // 个别 Electron 版本仍可能发生）会让窗口实际退出最大化而内部状态不同步——不触发 unmaximize
  // 事件，渲染端 isMax 卡死导致标题栏拖动失效、按钮图标错乱。检测到「isMaximized()=true 但
  // bounds 与所在显示器工作区不符」时强制 unmaximize 同步内部状态（连带触发 unmaximize 事件
  // → setResizable(true) + window-state-change 推送，拖动与图标全部恢复）。注意：Win+↓ 还原
  // 被 setResizable(false) 拦截时兜底不触发（bounds 未变），属已知功能缺失，用户仍可用还原
  // 按钮/双击标题栏还原。
  mainWindow.on('resize', () => {
    if (process.platform !== 'win32') return;
    const w = mainWindow;
    if (!w || w.isDestroyed() || !w.isMaximized()) return;
    const b = w.getBounds();
    const wa = screen.getDisplayMatching(b).workArea;
    const inWorkArea =
      Math.abs(b.x - wa.x) <= 8 && Math.abs(b.y - wa.y) <= 8 &&
      Math.abs(b.width - wa.width) <= 16 && Math.abs(b.height - wa.height) <= 16;
    if (!inWorkArea) {
      try { w.unmaximize(); } catch { /* ignore */ }
    }
  });
  mainWindow.on('resize', scheduleSaveBounds);
  mainWindow.on('move', scheduleSaveBounds);
  // 主窗口全屏：按设置自动隐藏/恢复悬浮球（避免遮挡全屏内容）
  mainWindow.on('enter-full-screen', () => {
    const s = dm.getSettings();
    if (s.floatingBall?.autoHideInFullscreen !== false) hideFloatingBall();
  });
  mainWindow.on('leave-full-screen', () => {
    const s = dm.getSettings();
    if (s.floatingBall?.autoHideInFullscreen !== false) showFloatingBall();
  });
  // 主窗整体 UI 随窗口尺寸等比缩放（字体/间距/图标一并缩放），适配不同窗口大小
  mainWindow.on('resize', () => scheduleWindowZoom(mainWindow, false));
  // 注意:'closed' 事件触发时 BrowserWindow 已被销毁,访问 webContents 会抛 "Object has been destroyed"。
  // 必须在窗口创建时即缓存 webContents.id,closed 处理中只用该缓存值。
  const mainWindowWcId = mainWindow.webContents.id;
  mainWindow.on('closed', () => {
    clearAutoChatDriverByWindow(mainWindowWcId, 'closed');
    clearGroupEditorLockByWindow(mainWindowWcId);
    // 主窗关闭即失去前台聊天标记，避免残留把已关闭主窗的聊天误判为前台
    activeChatKeyMain = '';
    // 同理清掉一级视图标记，避免主窗重开后残留旧 view 让朋友圈提醒误判「用户在朋友圈页」
    activeViewMain = '';
  });

  // 还原最大化状态
  mainWindow.once('ready-to-show', () => {
    if (b.isMaximized) mainWindow?.maximize();
  });
  // 首次加载完成后推送初始窗口状态（最大化/还原图标同步）
  mainWindow.webContents.once('did-finish-load', () => {
    safeSend(mainWindow, 'window-state-change', mainWindow ? mainWindow.isMaximized() : false);
    // 首屏加载完成后按当前窗口尺寸设定初始缩放
    applyWindowZoom(mainWindow, false);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    // v2.3.37 修复：主窗关闭（关闭行为=直接退出 或 任务栏关闭）不再连坐销毁小窗——
    // 小窗/悬浮球/托盘独立存活，window-all-closed 仅在所有窗口真正关闭后触发 app.quit；
    // 托盘/悬浮球左键/二次启动均可经 showMainWindow() 重建主窗。
  });
}

// ---------- 快捷聊天小窗 ----------
/**
 * v3.0.36：小窗边缘吸附（靠近工作区边缘 <12px 自动贴边）。
 * 抽成纯函数：拖动期（window-drag-to 每帧）与静止期（moved）共用同一实现，
 * 并由 scripts/verify-v3036-mini-snap.mjs 抽取实跑（改公式即变红）。
 */
const MINI_SNAP_PX = 12;
/** 拖动期判定窗：window-drag-to 写位后此时长内 moved 处理器让路（不二次吸附/写位）。 */
const MINI_DRAG_SNAP_IDLE_MS = 150;
/** 最近一次 window-drag-to 写小窗位置的时刻（ms）。 */
let miniDragAt = 0;
/** 自吸附重入标志：本模块自己 setPosition 触发的 moved 不再吸附。 */
let miniSnapping = false;
function computeMiniSnap(
  b: { x: number; y: number; width: number; height: number },
  wa: { x: number; y: number; width: number; height: number },
  snapPx: number = MINI_SNAP_PX,
): { x: number; y: number } {
  let { x, y } = b;
  if (Math.abs(x - wa.x) < snapPx) x = wa.x;
  if (Math.abs(x + b.width - (wa.x + wa.width)) < snapPx) x = wa.x + wa.width - b.width;
  if (Math.abs(y - wa.y) < snapPx) y = wa.y;
  if (Math.abs(y + b.height - (wa.y + wa.height)) < snapPx) y = wa.y + wa.height - b.height;
  return { x, y };
}

// v3.0.53：小窗 OS 级背景色表（与 src/theme/variables.css 各主题 --color-chat-bg 一一对应）。
// 硬编码位置：electron/main.ts miniWindowBgFromTheme；用途：非透明小窗在 Windows 11 上
// 由 DWM 按 roundedCorners 真裁窗口区域，backgroundColor 决定圆弧外/未绘制区的底色。
// 主题新增或改色时必须同步此表；aura 的 color-mix 取底色 #0a1c2c 兜底（Electron 不支持 color-mix）。
const MINI_WINDOW_BG_BY_THEME: Record<string, string> = {
  wechat: '#f5f5f5',
  dark: '#0f0f0f',
  vibrant: '#fff8fc',
  azure: '#151923',
  galaxy: '#191724',
  pine: '#141c1b',
  ember: '#1a1817',
  frost: '#ffffff',
  rose: '#20191c',
  cyber: '#0f1412',
  graphite: '#17181a',
  indigo: '#101620',
  sand: '#fffcf7',
  aura: '#0a1c2c',
};
function miniWindowBgFromTheme(theme?: string): string {
  return MINI_WINDOW_BG_BY_THEME[theme || ''] || '#f5f5f5';
}

// v3.0.60：主题首帧同步唯一真源。preload 在 document_start 用 sendSync 取一次，
// 在任何 CSS/JS 绘制前同步写 documentElement[data-theme]；主题切换时主进程立刻
// 向全部窗口推送 theme:apply（隐藏窗口 immediate=true → 单帧瞬时收敛，弹出前已是目标主题 B）。
ipcMain.on('theme:get-sync', (e) => {
  e.returnValue = dm.getSettings().theme || 'galaxy';
});
function syncThemeToRenderer(w: BrowserWindow | null | undefined, immediate: boolean): void {
  if (!w || w.isDestroyed()) return;
  try {
    w.webContents.send('theme:apply', { theme: dm.getSettings().theme || 'galaxy', immediate });
  } catch { /* 忽略窗口销毁竞态 */ }
}
function syncThemeToAllRenderers(): void {
  for (const w of BrowserWindow.getAllWindows()) {
    syncThemeToRenderer(w, !w.isVisible());
  }
}

function createMiniWindow(): void {
  const s = dm.getSettings();
  miniWindow = new BrowserWindow({
    width: 340,
    height: 520,
    minWidth: 280,
    minHeight: 380,
    icon: getAppIcon(),
    // v3.0.53：Windows 上 transparent:true 会让 roundedCorners 彻底失效（DWM 仅对非透明
    // 窗口应用原生圆角，实测 S1/S2 逐像素相同），CSS clip-path 只裁渲染层、不裁 OS 窗口区域，
    // 造成「外方内圆」。改为不透明窗口 + 主题色 backgroundColor + roundedCorners + hasShadow，
    // 由 DWM 在操作系统层面真正裁掉四角；主题切换时由 settings:save 同步 setBackgroundColor。
    frame: false,
    titleBarStyle: 'hidden',
    transparent: false,
    backgroundColor: miniWindowBgFromTheme(s.theme),
    roundedCorners: true,
    hasShadow: true,
    alwaysOnTop: s.miniWindow?.alwaysOnTop !== false,
    skipTaskbar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      autoplayPolicy: 'no-user-gesture-required',
      backgroundThrottling: false, // 隐藏/后台状态下保持主动消息与随机事件定时器运行
    },
  });

  if (process.env.NIANYU_DEV === '1') {
    miniWindow.loadURL(`${DEV_SERVER}/#mini`);
  } else {
    miniWindow.loadFile(path.join(__dirname, '../../dist/index.html'), { hash: 'mini' });
  }
  // 置顶分层（v3.0.1-beta.9，见 windowLevels.ts）：小窗取 'floating'，
  // 低于桌宠 'pop-up-menu' 与悬浮球 'screen-saver'，仍高于其他普通软件窗口。
  applyAlwaysOnTop(miniWindow, s.miniWindow?.alwaysOnTop !== false, MINI_WINDOW_LEVEL);
  // v2.3.83：把小窗引用注入悬浮球模块，供 isViewingChat 判断「小窗是否真的可见」。
  // 未注入时该判定会偏保守（认为小窗不可见 → 退化为弹卡片），属安全方向：宁可多提醒、不可静默。
  setBallMiniWindow(miniWindow);

  // 关闭仅隐藏，不退出
  miniWindow.on('close', (e) => {
    if (!quitting && miniWindow && !miniWindow.isDestroyed()) {
      e.preventDefault();
      miniWindow.hide();
    }
  });
  // 注意:'closed' 事件触发时 BrowserWindow 已被销毁,访问 webContents 会抛 "Object has been destroyed"。
  // 必须在窗口创建时即缓存 webContents.id,closed 处理中只用该缓存值。
  const miniWindowWcId = miniWindow.webContents.id;

  // 边缘吸附：靠近屏幕边缘 12px 内自动贴边（v3.0.36 改用纯函数 computeMiniSnap）
  miniWindow.on('moved', () => {
    if (!miniWindow || miniWindow.isDestroyed()) return;
    // v3.0.36：拖动期位置由 window-drag-to 统一吸附并写下（每帧只写一次），此处让路——
    // 否则拖动每帧 setPosition 与 moved 的二次 setPosition 互相争抢，造成粘手/回弹。
    if (miniSnapping) return;
    if (Date.now() - miniDragAt < MINI_DRAG_SNAP_IDLE_MS) return;
    const b = miniWindow.getBounds();
    const wa = screen.getDisplayMatching(b).workArea;
    const snapped = computeMiniSnap(b, wa);
    if (snapped.x !== b.x || snapped.y !== b.y) {
      miniSnapping = true;
      try {
        safeSetPosition(miniWindow, snapped.x, snapped.y);
      } finally {
        miniSnapping = false;
      }
    }
  });

  // 小窗整体 UI 随窗口尺寸等比缩放（字体/间距/图标一并缩放），缩放因子基于窗口真实像素、无反馈回路
  miniWindow.on('resize', () => scheduleWindowZoom(miniWindow, true));
  miniWindow.webContents.once('did-finish-load', () => applyWindowZoom(miniWindow, true));

  // 有交互时恢复不透明
  miniWindow.on('focus', () => miniWindow?.setOpacity(1));

  // v2.3.85：此处**刻意不再挂 `hide` 清理**（v2.3.84 曾挂过，已撤回）。
  // 原因：v2.3.84 误把「小窗隐藏后 activeChatKeyMini 残留」当成根因。但真正修掉残留误判的是
  //   floatingBall.isViewingChat() 的**可见性守卫**（两支都要求窗口真实可见）：
  //   不可见窗口残留的 key 本就不该代表「用户正在看着」，这一条已被完整解决，无需靠清 key。
  // 反倒是在 `hide` 上清理会引入两个**超出生图范围**的副作用：
  //   1) 处理器里的 `activeChatKeyMini = ''` 写的是 main.ts 本文件的那一份（见下方 closed 处说明），
  //      它供类 IM 已读回执判定与空闲计时「切走冻结/切回解冻」簿记使用 —— 收起时清空会让
  //      已读回执误判、空闲计时记错账，属于改动既有功能；
  //   2) clearMiniActiveChat() 只清 floatingBall 那份、不碰驱动，但把它挂在 `hide`
  //      （"暂时收起"）而非 `closed`（"真的没了"）属语义误用。
  // 故小窗前台标记的清理维持原状（仅 `closed` 时清），静默问题由可见性守卫独立解决。

  miniWindow.on('closed', () => {
    miniWindow = null;
    clearAutoChatDriverByWindow(miniWindowWcId, 'closed');
    clearGroupEditorLockByWindow(miniWindowWcId);
    // 迷你窗真正销毁即失去前台聊天标记。⚠️ 这里有两个**同名但互相独立**的模块级变量：
    //   · main.ts 本文件的 activeChatKeyMini（本文件 L25xx，供本文件的自动接话 driver / 换会话判定用）
    //   · floatingBall.ts 的 activeChatKeyMini（供 isViewingChat / pushUnread 的已读判定用）
    // 二者必须**各自**清空。只清其一会编译通过、也不立刻报错，但会让另一套判定静默失准
    // （典型症状：未读红点该消不消、或自动接话莫名停了），属极难排查的隐性 bug。
    // 故此处保留「看起来重复」的双写，并显式标注，防止后人做「清理冗余」时删掉一行。
    activeChatKeyMini = ''; // 清 main.ts 这一份
    clearMiniActiveChat(); // 清 floatingBall.ts 那一份
    setBallMiniWindow(null); // v2.3.84：释放小窗引用，避免 isViewingChat 拿到已销毁窗口
  });
}

function showMiniWindow(): void {
  // 显式点击「打开小窗」即明确意图，不再受 miniWindow.enabled 限制；
  // enabled 仅用于「开机/最小化自动弹出」等被动行为，手动打开始终可用。
  if (!miniWindow || miniWindow.isDestroyed()) createMiniWindow();
  if (!miniWindow) return;
  // 默认出现在屏幕右下角
  if (!miniWindow.isVisible()) {
    const wa = screen.getPrimaryDisplay().workArea;
    const b = miniWindow.getBounds();
    safeSetPosition(miniWindow, wa.x + wa.width - b.width - 16, wa.y + wa.height - b.height - 16);
  }
  safeSend(miniWindow, 'mini:switch', null);
  // v3.0.60：弹出前同步确认独立文档 data-theme 已是当前主题（无首帧旧主题渐变）
  syncThemeToRenderer(miniWindow, true);
  miniWindow.setOpacity(1);
  miniWindow.show();
  miniWindow.focus();
}

function toggleMiniWindow(): void {
  if (miniWindow && !miniWindow.isDestroyed() && miniWindow.isVisible()) {
    miniWindow.hide();
  } else {
    showMiniWindow();
  }
}

function showMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow();
  } else {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
  // 注意：呼出主界面本身不算已读。未读只在该聊天被真正打开（setActiveChat → clearUnreadForChat）时清除，
  // 避免「一进主界面就把所有未读清空、却没看到具体消息」导致漏看。
}

// ---------- 后台消息提醒（Steam 风格卡片） ----------
function ensureNotifyWindow(): void {
  if (notifyWindow && !notifyWindow.isDestroyed()) return;
  notifyWindow = new BrowserWindow({
    // v3.0.60：460x160 = 卡片 340x96（right:0 bottom:0）+ 顶部 64px 透明区承载 260x64 气泡窗
    width: 460,
    height: 160,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    hasShadow: false,
    roundedCorners: true,
    focusable: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      autoplayPolicy: 'no-user-gesture-required',
    },
  });
  if (process.env.NIANYU_DEV === '1') {
    notifyWindow.loadURL(`${DEV_SERVER}/notify.html`);
  } else {
    notifyWindow.loadFile(path.join(__dirname, '../../dist/notify.html'));
  }
  notifyWindow.once('ready-to-show', () => {
    notifyReady = true;
    processNotifyQueue();
  });
  notifyWindow.on('closed', () => {
    notifyWindow = null;
    notifyReady = false;
  });
}

function positionNotifyWindow(): void {
  if (!notifyWindow || notifyWindow.isDestroyed()) return;
  const wa = screen.getPrimaryDisplay().workArea;
  // v3.0.60：按窗口真实尺寸贴右下角（460x160），避免旧 360/120 硬编码导致卡片上移 40px
  const b = notifyWindow.getBounds();
  safeSetPosition(notifyWindow, wa.x + wa.width - b.width - 16, wa.y + wa.height - b.height - 16);
}

// 收到一条 AI 消息 / 朋友圈或评论通知：仅「主界面与小窗均隐藏或最小化（软件在后台运行）」
// 时才投递提醒卡片，并由 notify.ts 的 show() 播放 notification 提示音。
// v3.0.40：彻底删除 v3.0.1 引入的「窗口可见时只放提示音」路径（pendingNotifySound /
// flushNotifySound / action:'sound'），以及所有 force 旁路——正常聊天时不再出现任何消息提示音。
// v2.3.81：item.label 可由调用方指定语义化标签（如生图成功传「图片已生成」），
// 缺省仍为 NOTIFY_NEW_MESSAGE「新消息」，保持既有行为不变。
function showNotifyCard(item: any): void {
  // 静默模式：暂停后台消息卡片通知（提示音由渲染进程在播放前拦截）
  if (dm.getSettings().silent === true) return;
  // 主界面或小窗任一可见且未最小化 = 用户正在使用，不弹卡片、不放提示音
  if (anyNotifyWindowVisible()) return;
  const sig = `${item.chatType}:${item.chatId}:${String(item.content).slice(0, 40)}`;
  const now = Date.now();
  if (sig === lastNotifySig && now - lastNotifyTime < 1500) return; // 防抖去重
  lastNotifySig = sig;
  lastNotifyTime = now;
  notifyQueue.push(item);
  processNotifyQueue();
}

function processNotifyQueue(): void {
  if (!notifyWindow || notifyWindow.isDestroyed()) {
    ensureNotifyWindow();
    return;
  }
  if (!notifyReady) return;
  if (currentNotify) return; // 当前正在展示一张，等待其收回
  const item = notifyQueue.shift();
  if (!item) return;
  currentNotify = item;
  const lang = getAppLang();
  const theme = dm.getSettings().theme || 'wechat';
  positionNotifyWindow();
  notifyWindow.setIgnoreMouseEvents(true, { forward: true });
  notifyWindow.showInactive();
  safeSend(notifyWindow, 'notify:data', {
    action: 'show',
    // v2.3.81：调用方给了语义化标签就用它（如生图成功「图片已生成」），否则回退通用「新消息」
    label: item.label || NOTIFY_NEW_MESSAGE[lang] || '新消息',
    roleName: item.roleName,
    content: item.content,
    chat: {
      chatType: item.chatType,
      chatId: item.chatId,
      name: item.name,
      soundPath: dm.getSettings().chatSoundPaths?.[`${item.chatType}:${item.chatId}`] || null,
    },
    theme,
  });
  if (notifyTimer) clearTimeout(notifyTimer);
  notifyTimer = setTimeout(() => {
    if (notifyWindow && !notifyWindow.isDestroyed()) {
      notifyWindow.webContents.send('notify:data', { action: 'hide' });
    }
    setTimeout(() => {
      if (notifyWindow && !notifyWindow.isDestroyed()) notifyWindow.hide();
      currentNotify = null;
      processNotifyQueue();
    }, 450);
  }, 10000);
}

// 点击卡片：打开对应会话（主窗置前并切换到该聊天）
function openNotifyChat(chat: any): void {
  // 点击通知卡片打开会话，同步清除悬浮球未读
  if (chat && chat.chatType && chat.chatId) clearUnreadForChat(chat.chatType, chat.chatId);
  if (notifyTimer) {
    clearTimeout(notifyTimer);
    notifyTimer = null;
  }
  currentNotify = null;
  if (notifyWindow && !notifyWindow.isDestroyed()) {
    notifyWindow.webContents.send('notify:data', { action: 'hide' });
    setTimeout(() => notifyWindow?.hide(), 200);
  }
  showMainWindow();
  // v3.0.24：日记通知卡片只置前主窗 + 广播 diary:open，绝不误当聊天会话打开。
  if (chat && chat.chatType === 'diary') {
    broadcast('diary:open', { diaryId: String(chat.diaryId || chat.chatId || ''), commentId: String(chat.commentId || '') });
  } else if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('app:openChat', chat);
  }
  setTimeout(processNotifyQueue, 120);
}

// 关闭按钮：收起当前卡片并处理下一条
function hideNotifyWindow(): void {
  if (notifyTimer) {
    clearTimeout(notifyTimer);
    notifyTimer = null;
  }
  currentNotify = null;
  if (notifyWindow && !notifyWindow.isDestroyed()) notifyWindow.hide();
  setTimeout(processNotifyQueue, 120);
}

// ---------- 应用图标 ----------
const APP_ICON_NAME = 'k0z5e-rk3ah-001.ico';
function getAppIconPath(): string {
  // 构建后 __dirname 为 dist-electron/electron/，图标位于项目根目录或 build/
  const dev = path.join(__dirname, '..', '..', APP_ICON_NAME);
  if (fs.existsSync(dev)) return dev;
  // 尝试 icon.ico（某些环境下复制为这个文件名）
  const alt = path.join(__dirname, '..', '..', 'icon.ico');
  if (fs.existsSync(alt)) return alt;
  const buildDir = path.join(__dirname, '..', '..', 'build', APP_ICON_NAME);
  if (fs.existsSync(buildDir)) return buildDir;
  // 打包后 resources 目录
  const res = path.join(process.resourcesPath || '', APP_ICON_NAME);
  if (res && fs.existsSync(res)) return res;
  return '';
}
function getAppIcon(): Electron.NativeImage {
  const iconPath = getAppIconPath();
  if (fs.existsSync(iconPath)) {
    return nativeImage.createFromPath(iconPath);
  }
  return nativeImage.createEmpty();
}

// ---------- Tray 托盘 ----------
function createTrayIcon(): Electron.NativeImage {
  // 优先使用项目根目录的 ICO 图标；若不存在则回退到程序化绿色圆点
  const iconPath = getAppIconPath();
  if (fs.existsSync(iconPath)) {
    return nativeImage.createFromPath(iconPath);
  }
  // 程序化生成 16x16 绿色圆点图标（BGRA），避免依赖外部图标文件
  const size = 16;
  const buf = Buffer.alloc(size * size * 4);
  const cx = 7.5;
  const cy = 7.5;
  const r = 7;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const d = Math.hypot(x - cx, y - cy);
      if (d <= r) {
        buf[i] = 0x60; // B
        buf[i + 1] = 0xc1; // G
        buf[i + 2] = 0x07; // R
        buf[i + 3] = d > r - 1 ? Math.round(255 * (r - d)) : 255; // 边缘抗锯齿
      }
    }
  }
  return nativeImage.createFromBitmap(buf, { width: size, height: size });
}

const TRAY_LABELS: Record<Lang, Record<string, string>> = {
  zh: { showMain: '打开主窗口', showMini: '快捷聊天小窗', silent: '静默模式', quit: '退出' },
  en: { showMain: 'Open Main Window', showMini: 'Quick Chat Mini Window', silent: 'Silent Mode', quit: 'Quit' },
  fr: { showMain: 'Ouvrir la fenêtre principale', showMini: 'Mini-fenêtre de chat', silent: 'Mode silencieux', quit: 'Quitter' },
  de: { showMain: 'Hauptfenster öffnen', showMini: 'Mini-Chat-Fenster', silent: 'Stiller Modus', quit: 'Beenden' },
  ja: { showMain: 'メインウィンドウを開く', showMini: 'クイックチャットミニウィンドウ', silent: 'サイレントモード', quit: '終了' },
  ko: { showMain: '기본 창 열기', showMini: '빠른 채팅 미니 창', silent: '무음 모드', quit: '종료' },
  es: { showMain: 'Abrir ventana principal', showMini: 'Mini ventana de chat', silent: 'Modo silencioso', quit: 'Salir' },
  pt: { showMain: 'Abrir janela principal', showMini: 'Mini janela de bate-papo', silent: 'Modo silencioso', quit: 'Sair' },
  ru: { showMain: 'Открыть главное окно', showMini: 'Мини-окно чата', silent: 'Тихий режим', quit: 'Выход' },
  'zh-Hant': { showMain: '開啟主視窗', showMini: '快捷聊天小窗', silent: '靜音模式', quit: '結束' },
};

// 取应用语言（v2.3.38：全 10 语言）。旧二分处（通知/托盘/错误等）统一走此函数：
// 合法语言直接使用；非法值回退 zh。
function getAppLang(): Lang {
  const l = dm.getSettings().lang;
  return (MENU_LANGS as string[]).includes(l) ? (l as Lang) : 'zh';
}

// 通知卡「新消息」标签的 9 语言文案
const NOTIFY_NEW_MESSAGE: Record<Lang, string> = {
  zh: '新消息',
  en: 'New message',
  fr: 'Nouveau message',
  de: 'Neue Nachricht',
  ja: '新着メッセージ',
  ko: '새 메시지',
  es: 'Nuevo mensaje',
  pt: 'Nova mensagem',
  ru: 'Новое сообщение',
  'zh-Hant': '新訊息',
};

// 通知卡「图片已生成」标签（v2.3.81：异步场景生图成功）。与「新消息」区分，
// 让用户一眼看出这条不是聊天消息而是后台生图产物。
const NOTIFY_IMAGE_READY: Record<Lang, string> = {
  zh: '图片已生成',
  en: 'Image ready',
  fr: 'Image générée',
  de: 'Bild erstellt',
  ja: '画像生成完了',
  ko: '이미지 생성 완료',
  es: 'Imagen generada',
  pt: 'Imagem gerada',
  ru: 'Изображение готово',
  'zh-Hant': '圖片已生成',
};

// 通知卡「生图失败」标签（v2.3.81）
const NOTIFY_IMAGE_FAILED: Record<Lang, string> = {
  zh: '生图失败',
  en: 'Image failed',
  fr: 'Échec de la génération',
  de: 'Bildfehler',
  ja: '画像生成に失敗',
  ko: '이미지 생성 실패',
  es: 'Error al generar la imagen',
  pt: 'Falha ao gerar a imagem',
  ru: 'Ошибка генерации',
  'zh-Hant': '生圖失敗',
};

// ===== 朋友圈自动配图 / 配视频状态提醒（v2.3.88）=====
// 主进程侧的通知卡「标签」（卡片顶部那行小字）。与「聊天消息 / 异步生图」区分，
// 让用户一眼看出这条来自朋友圈自动配图 / 配视频，而不是某条聊天消息。
const NOTIFY_MOMENT_IMAGE_STARTED: Record<Lang, string> = {
  zh: '朋友圈配图中',
  en: 'Moments image',
  fr: 'Image pour Moments',
  de: 'Moments-Bild',
  ja: 'モーメント画像',
  ko: '모멘트 이미지',
  es: 'Imagen de Moments',
  pt: 'Imagem do Moments',
  ru: 'Картинка Moments',
  'zh-Hant': '朋友圈配圖中',
};
const NOTIFY_MOMENT_IMAGE_SUCCESS: Record<Lang, string> = {
  zh: '朋友圈配图已生成',
  en: 'Moments image ready',
  fr: 'Image Moments prête',
  de: 'Moments-Bild fertig',
  ja: 'モーメント画像完成',
  ko: '모멘트 이미지 완료',
  es: 'Imagen de Moments lista',
  pt: 'Imagem do Moments pronta',
  ru: 'Картинка Moments готова',
  'zh-Hant': '朋友圈配圖已生成',
};
const NOTIFY_MOMENT_IMAGE_FAILED: Record<Lang, string> = {
  zh: '朋友圈配图失败',
  en: 'Moments image failed',
  fr: 'Échec de l’image Moments',
  de: 'Moments-Bild fehlgeschlagen',
  ja: 'モーメント画像に失敗',
  ko: '모멘트 이미지 실패',
  es: 'Error en la imagen de Moments',
  pt: 'Falha na imagem do Moments',
  ru: 'Ошибка картинки Moments',
  'zh-Hant': '朋友圈配圖失敗',
};
const NOTIFY_MOMENT_VIDEO_STARTED: Record<Lang, string> = {
  zh: '朋友圈配视频中',
  en: 'Moments video',
  fr: 'Vidéo pour Moments',
  de: 'Moments-Video',
  ja: 'モーメント動画',
  ko: '모멘트 동영상',
  es: 'Vídeo de Moments',
  pt: 'Vídeo do Moments',
  ru: 'Видео Moments',
  'zh-Hant': '朋友圈配影片中',
};
const NOTIFY_MOMENT_VIDEO_SUCCESS: Record<Lang, string> = {
  zh: '朋友圈配视频已生成',
  en: 'Moments video ready',
  fr: 'Vidéo Moments prête',
  de: 'Moments-Video fertig',
  ja: 'モーメント動画完成',
  ko: '모멘트 동영상 완료',
  es: 'Vídeo de Moments listo',
  pt: 'Vídeo do Moments pronto',
  ru: 'Видео Moments готово',
  'zh-Hant': '朋友圈配影片已生成',
};
const NOTIFY_MOMENT_VIDEO_FAILED: Record<Lang, string> = {
  zh: '朋友圈配视频失败',
  en: 'Moments video failed',
  fr: 'Échec de la vidéo Moments',
  de: 'Moments-Video fehlgeschlagen',
  ja: 'モーメント動画に失敗',
  ko: '모멘트 동영상 실패',
  es: 'Error en el vídeo de Moments',
  pt: 'Falha no vídeo do Moments',
  ru: 'Ошибка видео Moments',
  'zh-Hant': '朋友圈配影片失敗',
};

// 朋友圈自动配图 / 配视频的**提醒卡片正文**文案（三态 × 两类 = 6 键）。
//
//⚠️ 这里**不另建一套 10 语言表**，而是直接复用渲染端 i18n 字典（src/i18n/translations.ts，
//   它已通过 JSON 导入覆盖全部 10 语言）。两个理由：
//   ① 若只备 zh/en 两张表，其余 8 种语言的卡片会**回退成中文**——用户选了德语，
//      却收到一条中文提醒卡片，比英文还糟。
//   ② 卡片正文与站内 Toast 必须逐字一致。两处各写一份文案表，日后改一处忘另一处，
//      就会出现「卡片说 A、Toast 说 B」。共用同一份字典从根上消除漂移。
const MOMENT_MEDIA_TEXT_KEYS: Record<
  MomentMediaStatus,
  Record<'image' | 'video', string>
> = {
  started: { image: 'momentMedia.image.started', video: 'momentMedia.video.started' },
  success: { image: 'momentMedia.image.success', video: 'momentMedia.video.success' },
  failed: { image: 'momentMedia.image.failed', video: 'momentMedia.video.failed' },
};

// 朋友圈配图 / 配视频失败原因的兜底文案（error 为空时使用）。10 语言齐全。
const MOMENT_MEDIA_ERR_UNKNOWN: Record<Lang, string> = {
  zh: '未知原因',
  en: 'Unknown error',
  fr: 'Erreur inconnue',
  de: 'Unbekannter Fehler',
  ja: '不明なエラー',
  ko: '알 수 없는 오류',
  es: 'Error desconocido',
  pt: 'Erro desconhecido',
  ru: 'Неизвестная ошибка',
  'zh-Hant': '未知原因',
};

// 朋友圈配图「接口正常返回但没拿到可用图片」的兜底原因（b64 为空或落盘失败）。
// 与「接口抛异常」区分开：前者用户重试往往也没用（配置/额度问题），值得明确告知。
const MOMENT_MEDIA_ERR_NO_IMAGE: Record<Lang, string> = {
  zh: '接口未返回可用图片',
  en: 'No usable image returned',
  fr: 'Aucune image exploitable renvoyée',
  de: 'Kein nutzbares Bild zurückgegeben',
  ja: '利用可能な画像が返されませんでした',
  ko: '사용 가능한 이미지가 반환되지 않았습니다',
  es: 'No se devolvió ninguna imagen utilizable',
  pt: 'Nenhuma imagem utilizável foi retornada',
  ru: 'Изображение не получено',
  'zh-Hant': '介面未回傳可用圖片',
};

// 朋友圈配视频「接口正常返回但没拿到可用视频」的兜底原因（url 为空或下载失败）。
const MOMENT_MEDIA_ERR_NO_VIDEO: Record<Lang, string> = {
  zh: '接口未返回可用视频',
  en: 'No usable video returned',
  fr: 'Aucune vidéo exploitable renvoyée',
  de: 'Kein nutzbares Video zurückgegeben',
  ja: '利用可能な動画が返されませんでした',
  ko: '사용 가능한 동영상이 반환되지 않았습니다',
  es: 'No se devolvió ningún vídeo utilizable',
  pt: 'Nenhum vídeo utilizável foi retornado',
  ru: 'Видео не получено',
  'zh-Hant': '介面未回傳可用影片',
};

// 异步场景生图失败原因的固定文案（v2.3.81）：`error` 为空或下载失败等无法归因的场景使用，
// 避免把原始英文异常直接抛给用户。10 语言齐全。
const SCENE_IMAGE_ERR_DOWNLOAD: Record<Lang, string> = {
  zh: '图片下载失败',
  en: 'Image download failed',
  fr: 'Échec du téléchargement de l’image',
  de: 'Bild-Download fehlgeschlagen',
  ja: '画像のダウンロードに失敗しました',
  ko: '이미지 다운로드 실패',
  es: 'Error al descargar la imagen',
  pt: 'Falha ao baixar a imagem',
  ru: 'Не удалось загрузить изображение',
  'zh-Hant': '圖片下載失敗',
};
const SCENE_IMAGE_ERR_UNKNOWN: Record<Lang, string> = {
  zh: '未知原因',
  en: 'Unknown error',
  fr: 'Erreur inconnue',
  de: 'Unbekannter Fehler',
  ja: '不明なエラー',
  ko: '알 수 없는 오류',
  es: 'Error desconocido',
  pt: 'Erro desconhecido',
  ru: 'Неизвестная ошибка',
  'zh-Hant': '未知原因',
};

// 异步场景生图 started 档的**卡片正文**（v2.3.88：started 也要弹提醒）。
// 与渲染端 i18n 的 sceneImage.startedCardable 保持同一句式，避免「卡片说 A、状态条说 B」。
const SCENE_IMAGE_STARTING_TEXT: Record<Lang, string> = {
  zh: '开始生成图片…',
  en: 'Generating image…',
  fr: 'Génération de l’image…',
  de: 'Bild wird erzeugt…',
  ja: '画像を生成しています…',
  ko: '이미지를 생성하는 중…',
  es: 'Generando imagen…',
  pt: 'Gerando imagem…',
  ru: 'Создание изображения…',
  'zh-Hant': '開始生成圖片…',
};

// 切换静默模式：持久化到设置、重建托盘菜单（更新勾选态）、广播给渲染进程同步
function toggleSilentMode(): void {
  const next = !(dm.getSettings().silent === true);
  dm.saveSettings({ silent: next });
  buildTrayMenu(getAppLang());
  broadcast('settings:changed', { silent: next });
}

function buildTrayMenu(lang: Lang): void {
  if (!tray) return;
  const l = TRAY_LABELS[lang];
  const silentOn = dm.getSettings().silent === true;
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: l.showMain, click: () => showMainWindow() },
      { label: l.showMini, click: () => showMiniWindow() },
      { type: 'separator' },
      {
        label: l.silent,
        type: 'checkbox',
        checked: silentOn,
        click: () => toggleSilentMode(),
      },
      { type: 'separator' },
      {
        label: l.quit,
        click: () => {
          quitting = true;
          app.quit();
        },
      },
    ])
  );
}

function createTray(): void {
  tray = new Tray(createTrayIcon());
  tray.setToolTip('念语 Nianyu');
  buildTrayMenu(getAppLang());
  tray.on('double-click', () => showMainWindow());
}

// ---------- 全局快捷键 ----------
function applyMiniSettings(): void {
  globalShortcut.unregisterAll();
  const s = dm.getSettings();
  const mw = s.miniWindow;
  if (mw?.alwaysOnTop !== undefined && miniWindow && !miniWindow.isDestroyed()) {
    applyAlwaysOnTop(miniWindow, !!mw.alwaysOnTop, MINI_WINDOW_LEVEL);
  }
  if (!mw?.enabled || !mw.hotkey) return;
  try {
    globalShortcut.register(mw.hotkey, () => {
      // 主窗在前台时，快捷键改为激活主窗
      if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && mainWindow.isFocused()) {
        mainWindow.focus();
        return;
      }
      toggleMiniWindow();
    });
  } catch (e) {
    console.error('注册全局快捷键失败', e);
  }
}

// ---------- 好感度情感分析 ----------
const POSITIVE: [string, number, string][] = [
  ['喜欢', 3, '用户表达喜欢'], ['爱', 3, '用户表达爱意'], ['爱死', 3, '用户强烈喜爱'],
  ['谢谢', 2, '用户致谢'], ['感谢', 2, '用户致谢'], ['棒', 2, '用户称赞'], ['厉害', 2, '用户称赞'],
  ['可爱', 2, '用户称赞外貌'], ['漂亮', 2, '用户称赞外貌'], ['温柔', 2, '用户称赞性格'],
  ['开心', 1, '用户情绪正面'], ['高兴', 1, '用户情绪正面'], ['赞', 2, '用户点赞'],
  ['好', 1, '用户认可'], ['完美', 2, '用户高度认可'], ['支持', 1, '用户支持'],
];
const NEGATIVE: [string, number, string][] = [
  ['讨厌', -3, '用户表达厌恶'], ['恨', -3, '用户表达恨意'], ['烦', -2, '用户烦躁'],
  ['生气', -3, '用户生气'], ['滚', -3, '用户驱逐'], ['笨', -2, '用户贬低'],
  ['丑', -2, '用户贬低外貌'], ['无聊', -2, '用户无聊'], ['差', -2, '用户否定'],
  ['讨厌你', -3, '用户针对角色'], ['无聊透顶', -2, '用户强烈否定'],
  ['不理', -1, '用户冷淡'], ['懒得', -1, '用户敷衍'],
];

function analyzeSentiment(text: string): { change: number; reason: string } {
  if (!text) return { change: 0, reason: '无文本' };
  let change = 0;
  let reason = '中性';
  for (const [kw, val, r] of POSITIVE) {
    if (text.includes(kw)) {
      change += val;
      reason = r;
    }
  }
  for (const [kw, val, r] of NEGATIVE) {
    if (text.includes(kw)) {
      change += val;
      reason = r;
    }
  }
  change = Math.max(-3, Math.min(3, change));
  return { change, reason };
}

function affinityTone(affinity: number): string {
  if (affinity >= 80) return '你非常喜欢对方，请用亲密、热情、可撒娇的语气回复。';
  if (affinity >= 60) return '你对对方很有好感，请用亲切、友好的语气回复。';
  if (affinity >= 40) return '你对对方态度平常自然，请保持日常、得体的语气。';
  if (affinity >= 20) return '你对对方有些冷淡，请保持礼貌但略带距离感。';
  return '你对对方明显反感，请用疏离甚至略带刺的语气回复。';
}

// 解析某对话实际生效的世界书文本内容（优先级：按聊天 > 按角色 > 全局默认）
function resolveWorldBook(chatType: string, chatId: string, settings: AppSettings): string {
  // v3.0.43 热修复：小念世界书绑定权威兜底——完全忽略 settings.chatWorldBooks 覆盖，
  // 防止「资源库 → 应用到指定聊天」等路径绕过前端锁定改掉小念的内置教学世界书。
  if (chatType === 'single' && isTutorChatId(chatId)) {
    const wb = dm.getWorldBook(TUTOR_WORLD_BOOK_ID);
    return wb ? worldBookText(wb) : '';
  }
  const key = `${chatType}:${chatId}`;
  let wbId: string | undefined;
  if (settings.chatWorldBooks && settings.chatWorldBooks[key]) {
    const v = settings.chatWorldBooks[key];
    if (v === 'none') return ''; // 该聊天显式不使用世界书
    wbId = v;
  } else if (chatType === 'single') {
    const r = dm.getRole(dm.resolveSingleRoleId(chatType, chatId));
    if (r && r.worldBookId) {
      if (r.worldBookId === 'none') return ''; // 该角色显式不使用世界书
      wbId = r.worldBookId;
    }
  }
  if (!wbId) wbId = settings.defaultWorldBookId;
  if (!wbId) return '';
  const wb = dm.getWorldBook(wbId);
  return wb ? worldBookText(wb) : '';
}

function worldBookText(wb: WorldBook): string {
  if (wb.entries && wb.entries.length > 0) {
    return wb.entries.map((e) => (e.key ? `【${e.key}】${e.content}` : e.content)).join('\n');
  }
  return wb.content || '';
}

// ===================== 情绪系统 =====================
// 心情词汇表：AI 判定的唯一候选集合（不写死「某好感度=某心情」）
const MOODS = ['开心', '撒娇', '心动', '害羞', '平静', '低落', '难过', '生气'] as const;

// 心情 → 注入系统提示的语气描述（仅把 AI 判定的心情词转成上下文情绪，不决定具体心情）
const MOOD_DESC: Record<string, string> = {
  开心: '你此刻心情愉悦、眉眼弯弯，语气轻快温暖，会自然地把快乐分享给对方。',
  撒娇: '你此刻满心欢喜又有点黏人，会不自觉地撒娇，用软糯亲昵的语气靠近对方。',
  心动: '你此刻被对方牵动心弦，有些害羞又雀跃，言语间藏着甜蜜的试探与期待。',
  害羞: '你此刻有些脸红心跳、不太敢直视对方，说话会轻轻吞吞吐吐，带着青涩。',
  平静: '你此刻心境平和，如常地与对方相处，语气自然安稳。',
  低落: '你此刻情绪低落、兴致缺缺，语气会偏冷淡疏离，像隔着一层薄雾。',
  难过: '你此刻心里泛着酸涩与委屈，容易沉默，偶尔语气带刺也只是藏在乎。',
  生气: '你此刻压着一股火气与不满，语气会带刺、生冷，但深处仍记挂着对方。',
};
const NEG_MOODS: string[] = [...MOODS].filter((m) => m === '生气' || m === '低落' || m === '难过');
const POS_MOODS: string[] = [...MOODS].filter((m) => m === '开心' || m === '撒娇' || m === '心动');

// 计算当前情绪上下文：直接采用 AI 根据对话判定的 role.mood（不按好感度写死具体心情）
function buildEmotionContext(role: Role): string {
  const eff = role.mood && (MOODS as readonly string[]).includes(role.mood) ? role.mood : '平静';
  const desc = MOOD_DESC[eff] || MOOD_DESC['平静'];
  return `【当前情绪】${desc}`;
}

// v3.0.40：长期关系阶段（bond + relation）进入聊天上下文，与 affinity（当前亲疏）、mood（此刻情绪）三套独立。
// 只用项目既有的 RELATION_LABELS 与 bond 阶段，不创造新关系类型；不覆盖好感度与心情，不增加模型调用。
function buildBondContext(role: Role): string {
  const bond = Math.max(0, Number(role.bond) || 0);
  const relKey = role.relation as keyof typeof RELATION_LABELS | undefined;
  const relLabel = relKey && RELATION_LABELS[relKey] ? RELATION_LABELS[relKey] : '';
  const level = Math.floor(Math.max(0, bond - 1) / 100) + 1;
  const stage =
    bond >= 500 ? '双方已建立长期深厚的羁绊，可体现经年累月的默契与信任'
    : bond >= 300 ? '双方已积累稳定的长期关系，可体现熟悉与信赖'
    : bond >= 100 ? '双方已有一定相处基础，可体现逐渐熟悉的互动'
    : '双方尚处初识阶段，不假设已建立深厚交情';
  return `【长期关系阶段】关系值 ${bond}（Lv.${level}）${relLabel ? `，关系类别：${relLabel}` : ''}；${stage}。仅为长期关系背景，当前亲疏以好感度为准，此刻心情以当前情绪为准。`;
}

// 心情平滑过渡：把离散心情词映射为连续情绪值（-100~100），便于做指数平滑，避免忽喜忽悲
const MOOD_VALENCE: Record<string, number> = {
  生气: -100,
  难过: -75,
  低落: -45,
  平静: 0,
  害羞: 25,
  撒娇: 50,
  心动: 75,
  开心: 100,
};

// 连续情绪值 → 最近的心情词（分段取中值，保证过渡连续、不会瞬跳）
function valenceToMood(v: number): string {
  if (v <= -87.5) return '生气';
  if (v <= -60) return '难过';
  if (v <= -22.5) return '低落';
  if (v <= 12.5) return '平静';
  if (v <= 37.5) return '害羞';
  if (v <= 62.5) return '撒娇';
  if (v <= 87.5) return '心动';
  return '开心';
}

// 心情平滑过渡核心：以「心情过渡指数」(settings.moodSmoothing) 为步进系数，
// 把底层连续情绪 moodValue 朝 AI 判定的目标心情平滑移动，再反推出显示用的离散心情词。
// 返回最终生效的心情词与连续值；若目标非法则返回 null（保持原状）。
function applyMoodChange(
  role: Role,
  targetLabel: string,
  settings: AppSettings,
  ctx: { chatType: string; chatId: string }
): { label: string; value: number } | null {
  if (!targetLabel || !(MOODS as readonly string[]).includes(targetLabel)) return null;
  const smoothing = Math.max(0, Math.min(1, settings.moodSmoothing ?? 0.5));
  const targetVal = MOOD_VALENCE[targetLabel] ?? 0;
  const oldVal = typeof role.moodValue === 'number' ? role.moodValue : MOOD_VALENCE[role.mood || '平静'] ?? 0;
  const newVal = Math.round(oldVal + smoothing * (targetVal - oldVal));
  const newLabel = valenceToMood(newVal);
  dm.updateRole(role.id, { mood: newLabel, moodValue: newVal });
  broadcast('role:mood', { roleId: role.id, chatType: ctx.chatType, chatId: ctx.chatId, mood: newLabel });
  return { label: newLabel, value: newVal };
}

// AI 根据最近对话判定角色「此刻」心情（使用默认模型，不计入聊天 token 消耗）
async function judgeMood(role: Role, settings: AppSettings, recent: string): Promise<string | null> {
  const cfg = getDefaultModelConfig(settings) || resolveRoleModel(role, settings);
  if (!cfg) return null;
  const impact = settings.dialogueMoodImpact ?? 1;
  let strength = '适度根据最近对话调整角色心情';
  if (impact >= 0.66) strength = '让最近对话充分决定角色此刻的心情';
  else if (impact <= 0.33) strength = '除非对话里出现明显情绪信号，否则尽量保持角色当前心情稳定';
  const prompt = [
    `你是角色「${role.name}」。`,
    role.personality ? `性格：${role.personality}。` : '',
    `当前好感度：${role.affinity}/100。`,
    role.mood ? `角色当前心情：${role.mood}（仅作参考，可依据新对话更新）。` : '',
    `最近对话：\n${recent || '（尚无对话）'}`,
    `请依据上述对话里用户的言行、角色的性格与好感度，${strength}，判断角色「此刻」最贴切的心情。`,
    `只输出一个 JSON：{ "mood": "心情词", "reason": "一句话理由" }。`,
    `mood 只能从以下枚举选一个：${MOODS.join(' / ')}。`,
  ]
    .filter(Boolean)
    .join('\n');
  try {
    await enqueueAndWait(cfg.id, cfg.qps, '心情判断');
    const res = await queryAI(
      cfg,
      [
        { role: 'system', content: '你是判断角色心情的助手，严格按要求的 JSON 格式输出，不要输出任何多余内容。' },
        { role: 'user', content: prompt },
      ],
      200,
      undefined,
      { category: 'emotion', role_id: role.id }
    );
    if (res.content.startsWith('（')) return null;
    const p = parseFirstJson(res.content);
    if (p && typeof p.mood === 'string' && (MOODS as readonly string[]).includes(p.mood)) return p.mood;
    return null;
  } catch {
    return null;
  }
}

// 同聊天同时只存在一个随机事件（跨主窗/小窗防重复生成）；记录哪个窗口触发的
const activeEvents = new Map<string, { window: string }>();

const moodJudgeCooldown = new Map<string, number>();
// 一轮 AI 回复完成后，后台判定并更新角色心情，向所有窗口广播
async function requestMoodJudge(chatType: string, chatId: string, roleId: string): Promise<void> {
  const settings = dm.getSettings();
  if ((settings.dialogueMoodImpact ?? 1) <= 0) return; // 关闭「对话影响心情」则不判定
  const now = Date.now();
  const last = moodJudgeCooldown.get(roleId) || 0;
  if (now - last < (settings.moodJudgeCooldownMs ?? 20000)) return; // 心情判定冷却：避免每轮都调用 AI 判定
  // 观察者模式：群内「关闭观察者发言的情绪演算」时跳过；私密小窗「不影响情绪」时跳过
  const obs = getObserverConfig(chatType, chatId);
  if (obs.observerMode) {
    if (chatType === 'group' && obs.observerNoEmotion) return;
    if (chatType === 'single' && chatId.startsWith('obs:') && !obs.privateAffectsEmotion) return;
  }
  moodJudgeCooldown.set(roleId, now);
  const role = dm.getRole(roleId);
  if (!role) return;
  const history = dm.getMessages(chatType, chatId).slice(-(settings.moodJudgeHistory ?? 10)); // 取最近 N 条供 AI 判定心情
  const recent = history.map((m) => `${m.sender_name}: ${(m.content || '').slice(0, 140)}`).join('\n');
  const mood = await judgeMood(role, settings, recent);
  if (mood) {
    applyMoodChange(role, mood, settings, { chatType, chatId }); // 平滑过渡，避免忽喜忽悲
    logEmotionIfObserver(chatType, chatId, roleId); // 记录对局情绪轨迹
  }
}

const relationshipCooldown = new Map<string, number>();
const DAILY_MOMENT_LIMIT = 5; // 每个（角色 + 自我身份）每天自动发朋友圈上限，防止长聊灌满

// 把生图返回的 base64 写入图片库，返回本地路径（模块级，供生图 handler 与朋友圈自动配图共用）
function saveGeneratedImage(b64: string): string | null {
  try {
    const m = b64.match(/^data:(image\/\w+);base64,(.+)$/);
    const meta = m ? m[1] : 'image/png';
    const data = m ? m[2] : b64;
    const ext = meta === 'image/jpeg' ? '.jpg' : '.png';
    const name = `gen_${Date.now()}_${Math.floor(Math.random() * 1e6)}${ext}`;
    const dest = path.join(dm.imagesDir, name);
    writeBinary(dest, Buffer.from(data, 'base64'));
    return dest;
  } catch (e) {
    console.error('保存生图失败', e);
    return null;
  }
}

// 主进程内直接弹出确认框（v2.3.97：已从原生 dialog.showMessageBox 改为**自绘**弹窗）。
// 供自动生图 / 自动生视频等后台流程在调用模型前取得用户许可（手动生图生视频不走这里）。
//
// 改造要点：
//  - 原生框在深色主题下是刺眼白底黑字的系统对话框，视觉上与软件割裂 → 改为渲染层自绘；
//  - 旧实现关闭后需要 `mainWindow.focus(); mainWindow.webContents.focus();` 兜底，
//    因为**原生对话框关闭会破坏渲染器输入框的焦点路由**（键击无法进入任何输入框，
//    直到窗口失去并重新获得 OS 焦点才恢复）。自绘弹窗全程在渲染器内，
//    焦点由 ConfirmDialog 自己锁在弹窗内并在关闭时归还原触发元素，
//    该 bug **根除**，兜底 focus 调用随之删除。
//  - 窗口不存在 / 已销毁 / 用户 60s 未响应 → 一律按「不同意」处理（安全侧默认）。
async function confirmFromMain(message: string, title?: string): Promise<boolean> {
  return requestConfirmFromMain({ message, title });
}

// 自动生图 / 生视频调用模型前的许可判定：
//  - 设置在「生图/生视频」各自独立开关中关闭提醒时直接放行；
//  - 否则弹确认框取得许可（与恢复出厂设置同一类确认框）；
//  - 手动生图生视频不调用本函数，故不受影响。
async function allowAutoGeneration(kind: 'image' | 'video', scene: string): Promise<boolean> {
  const s = dm.getSettings();
  const needConfirm = kind === 'image' ? s.confirmBeforeAutoImage !== false : s.confirmBeforeAutoVideo !== false;
  if (!needConfirm) return true;
  const what = kind === 'image' ? '生图' : '生视频';
  return confirmFromMain(
    `即将在「${scene}」自动${what}，需要调用${kind === 'image' ? '图像生成' : '视频生成'}模型并可能产生费用。是否允许本次调用？`,
    `自动${what}确认`
  );
}

// 朗读缓存键：双哈希（djb2 + FNV-1a）拼接，避免引入 crypto 依赖；碰撞概率可忽略
// v2.3.34 起把语速/音调纳入键，避免「同一文本调了语速却命中旧缓存」导致听起来没生效。
function ttsCacheKey(baseUrl: string, model: string, voice: string, text: string, speed = 1, pitch = 0, apiKey = '', configId = ''): string {
  const s = `${baseUrl}|${model}|${voice}|${apiKey}|${configId}|${speed}|${pitch}|${text}`;
  let h1 = 5381;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = ((h1 << 5) + h1 + c) >>> 0;
    h2 = ((h2 ^ c) >>> 0);
    h2 = Math.imul(h2, 0x01000193) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0') + '_' + s.length.toString(36);
}

// 计算某聊天的「内容快照」：取最近若干条消息的 id+内容拼接，用于判断自上次关系判定后是否有新聊天内容。
function computeChatSnapshot(chatType: string, chatId: string): string {
  const msgs = dm.getMessages(chatType, chatId).slice(-50);
  return msgs.map((m) => `${m.id}:${(m.content || '').slice(0, 200)}`).join('|');
}

// 一轮单聊 AI 回复完成后，后台由 AI 依据聊天内容判定关系值/关系类别，并视情况自动发朋友圈动态。
// 关系值纯展示、绝不回灌聊天 prompt（只有剧情影响关系值，关系值不影响剧情）。
async function requestRelationshipAndMoments(
  chatType: string,
  chatId: string,
  roleId: string,
  opts: { force?: boolean; doRelationship?: boolean; doMoments?: boolean } = {}
): Promise<{ ok: boolean; moments: number; relation?: string }> {
  const force = opts.force ?? false;
  const settings = dm.getSettings();
  const doRelationship = opts.doRelationship ?? settings.autoRelationship;
  const doMoments = opts.doMoments ?? settings.autoMoments;
  if (chatType !== 'single' && chatType !== 'group') return { ok: false, moments: 0 };
  if (doRelationship && isTutorChatId(chatId)) return { ok: false, moments: 0 }; // T03 小念禁用关系判定（doRelationship=false 的手动时刻保留）
  if (!doRelationship && !doMoments) return { ok: false, moments: 0 };
  const now = Date.now();
  const last = relationshipCooldown.get(roleId) || 0;
  if (!force && now - last < (settings.moodJudgeCooldownMs ?? 20000)) return { ok: false, moments: 0 }; // 复用心情判定冷却，避免每轮都烧 token；手动触发(force)绕过冷却
  relationshipCooldown.set(roleId, now);
  const role = dm.getRole(roleId);
  if (!role) return { ok: false, moments: 0 };
  const cfg = getDefaultModelConfig(settings) || resolveRoleModel(role, settings);
  if (!cfg) return { ok: false, moments: 0 };
  const selfRole = resolveActiveSelfRole(settings, chatType, chatId);
  const history = dm.getMessages(chatType, chatId).slice(-(settings.moodJudgeHistory ?? 10));
  const recent = history.map((m) => `${m.sender_name}: ${(m.content || '').slice(0, 200)}`).join('\n');
  const userDesc = selfRole
    ? `用户当前使用的身份「${selfRole.name}」${selfRole.personality ? `（${selfRole.personality}）` : ''}。`
    : '用户身份未指定（默认身份）。';

  let storedRelation: string | undefined;
  if (doRelationship) {
    storedRelation = await judgeRelationship(role, cfg, userDesc, recent);
  }
  let added = 0;
  if (doMoments) {
    added = await judgeAndPostMoments(role, cfg, userDesc, recent, settings, selfRole, force);
  }
  return { ok: true, moments: added, relation: storedRelation };
}

// 关系值/关系类别判定：独立 prompt，直接采用 AI 给出的亲密度作为当前关系值（不做增量阻尼）
async function judgeRelationship(role: Role, cfg: ModelConfig, userDesc: string, recent: string): Promise<string | undefined> {
  const prompt = [
    `你是关系分析助手。请基于最近对话，分析角色「${role.name}」与用户之间的关系状态。`,
    `角色设定：${role.personality || role.background || '（无）'}`,
    userDesc,
    `最近对话：\n${recent || '（尚无对话）'}`,
    `请输出严格 JSON，不要任何多余内容：`,
    `{`,
    `  "relation": "关系类别，必须从以下枚举中精确选一个 key：${RELATION_TYPES.map((k) => `${k}(${RELATION_LABELS[k]})`).join('/')}；无法确定时给 stranger",`,
    `  "trend": "closer 表示关系更亲近 / farther 表示更疏远 / same 表示持平",`,
    `  "intimacy": 0到100的整数，表示当前的亲密程度`,
    `}`,
  ].join('\n');
  try {
    await enqueueAndWait(cfg.id, cfg.qps, '关系判定');
    const res = await queryAI(
      cfg,
      [
        { role: 'system', content: '你是分析助手，严格只输出要求的 JSON，不要输出任何解释或多余内容。' },
        { role: 'user', content: prompt },
      ],
      600,
      undefined,
      { category: 'relationship', role_id: role.id }
    );
    const parsed: any = parseFirstJson(res.content);
    if (!parsed || typeof parsed !== 'object') return undefined;
    const prevBond = role.bond ?? 0;
    const intimacy = typeof parsed.intimacy === 'number' ? Math.max(0, Math.min(100, Math.round(parsed.intimacy))) : null;
    const patch: Partial<Role> = {};
    if (intimacy != null) {
      // 直接采用 AI 给出的亲密度作为当前关系值（0~100 -> 0~1000，维持每 100 = 1 级的展示语义），不做 +/-20 增量阻尼
      const next = Math.round(Math.max(0, Math.min(1000, intimacy * 10)));
      if (next !== prevBond) patch.bond = next;
    }
    const rel = normalizeRelation(parsed.relation);
    if (rel) patch.relation = rel;
    if (Object.keys(patch).length) {
      dm.updateRole(role.id, patch);
      broadcast('role:bond', { roleId: role.id });
    }
    return rel;
  } catch {
    return undefined;
  }
}

// 朋友圈判定与发布：独立 prompt，由 AI 动态判定此刻是否想发（postMoments），与关系值判定完全无关
async function judgeAndPostMoments(
  role: Role,
  cfg: ModelConfig,
  userDesc: string,
  recent: string,
  settings: AppSettings,
  selfRole: SelfRole | undefined,
  force: boolean
): Promise<number> {
  const prompt = [
    `你是朋友圈动态助手。请基于最近对话，判断角色「${role.name}」此刻是否想发一条朋友圈，并写出内容。`,
    `角色设定：${role.personality || role.background || '（无）'}`,
    userDesc,
    `角色当前心情：${role.mood || '平静'}（只有聊到尽兴、情绪上扬、有共鸣或有有趣梗时才更想分享）。`,
    `最近对话：\n${recent || '（尚无对话）'}`,
    `请输出严格 JSON，不要任何多余内容：`,
    `{`,
    `  "postMoments": true或false，表示角色此刻是否真的想发朋友圈。仅当对话中出现了角色有冲动分享的内容（真实情绪起伏、重要事件、用户说了特别的话、关系进展、有趣的梗等）才为 true；日常寒暄、礼节性回复、无明显可分享点时必须为 false。不要因为被要求就发。`,
    `  "shareUrge": 0到100的整数，表示此刻想发朋友圈的强烈程度；聊到尽兴、有共鸣、有有趣梗或重要情绪起伏时更高，普通寒暄、礼节性回复时很低（接近0）。`,
    `  "moments": [ { "content": "角色视角的朋友圈文案，第一人称，自然口语化，不超过60字", "needImage": true或false, "imagePrompt": "若需要配图，这里是英文生图提示词，否则空串", "needVideo": true或false, "videoPrompt": "若需要视频，这里是英文视频生成提示词（画面描述，含镜头/氛围/风格），否则空串" } ]`,
    `}`,
    `只有当 postMoments 为 true 时才给出 moments，最多2条；否则 moments 给空数组。发朋友圈应当是低频、有质感的，不要每条对话都发。`,
  ].join('\n');
  let parsed: any = null;
  try {
    await enqueueAndWait(cfg.id, cfg.qps, '朋友圈生成');
    const res = await queryAI(
      cfg,
      [
        { role: 'system', content: '你是朋友圈助手，严格只输出要求的 JSON，不要输出任何解释或多余内容。' },
        { role: 'user', content: prompt },
      ],
      600,
      undefined,
      { category: 'other', role_id: role.id }
    );
    parsed = parseFirstJson(res.content);
  } catch {
    return 0;
  }
  if (!parsed || typeof parsed !== 'object') return 0;
  if (parsed.postMoments === false) return 0; // 显式不想发才硬拦截；缺省视为由阈值决定（向后兼容旧模型）
  // 朋友圈敏感程度：threshold = (1 - momentsSensitivity) * 100；
  // 敏感度高(→1) → 阈值低 → 稍想发就发；敏感度低(→0) → 阈值高(100) → 只有极度想发才发，普通唠嗑绝不发
  const sensitivity = Math.max(0, Math.min(1, settings.momentsSensitivity ?? 0.5));
  const threshold = Math.round((1 - sensitivity) * 100);
  // 旧模型未返回 shareUrge 时视为 100（始终满足阈值），向后兼容
  const urge = typeof parsed.shareUrge === 'number' ? parsed.shareUrge : 100;
  if (urge < threshold) return 0; // 分享冲动未达敏感阈值，不发（避免普通唠嗑也发朋友圈）
  if (!Array.isArray(parsed.moments) || parsed.moments.length === 0) return 0; // 无内容不发

  const ig = settings.imageGen;
  const igCfg = ig && ig.enabled && ig.baseUrl && ig.apiKey ? { baseUrl: ig.baseUrl, apiKey: ig.apiKey } : undefined;
  const selfRoleId = selfRole?.id || '';
  const todayKey = new Date().toISOString().slice(0, 10);
  // 单人物每日上限：手动触发(force)不受限；自动触发受角色 momentDailyLimit 约束（角色未填则用全局 dailyMomentLimit）
  const resolvedLimit =
    role.momentDailyLimit && role.momentDailyLimit > 0
      ? role.momentDailyLimit
      : settings.dailyMomentLimit === 0
        ? Infinity // 全局显式设为无限（0 哨兵），角色未单独设置时继承
        : settings.dailyMomentLimit && settings.dailyMomentLimit > 0
          ? settings.dailyMomentLimit
          : DAILY_MOMENT_LIMIT;
  const perCharLimit = force ? Infinity : resolvedLimit;
  let todayCount = force
    ? 0
    : dm.listMoments(role.id, true).filter((m) => m.published && (m.created_at || '').slice(0, 10) === todayKey).length;
  let added = 0;
  for (const mm of parsed.moments.slice(0, 2)) {
    if (todayCount >= perCharLimit) break; // 自动触发达单人物每日上限即暂停；手动触发无上限
    if (!mm || typeof mm.content !== 'string' || !mm.content.trim()) continue;
    const images: string[] = [];
    // 自动生图前先取得用户许可（未获许可则降级为纯文字动态；手动生图不受影响）
    if (mm.needImage && igCfg && (await allowAutoGeneration('image', '朋友圈自动配图'))) {
      // v2.3.88：配图三态提醒。started 在真正调用生图接口**之前**发，
      // 保证「未真正开始（如用户拒绝许可 / 未配置）」时不会有任何提示（与异步场景生图同口径）。
      emitMomentMediaStatus('started', 'image', role.id, role.name);
      try {
        const { b64 } = await generateImage(
          { baseUrl: igCfg.baseUrl, apiKey: igCfg.apiKey },
          String(mm.imagePrompt || mm.content).slice(0, 400),
          ig!.model || 'gpt-image-1',
          ig!.size || '1024x1024'
        );
        if (b64) {
          const p = saveGeneratedImage(b64);
          if (p) images.push(p);
        }
        // b64 为空 / 落盘失败都属「配图没成功」，与抛异常同等对待：都要告知用户，
        // 否则又回到「静默降级成纯文字动态而用户不知情」的老问题。
        if (images.length > 0) {
          emitMomentMediaStatus('success', 'image', role.id, role.name);
        } else {
          emitMomentMediaStatus('failed', 'image', role.id, role.name, MOMENT_MEDIA_ERR_NO_IMAGE[getAppLang()]);
        }
      } catch (e: any) {
        // 配图失败则降级为纯文字动态，不阻塞（既有行为不变）；
        // v2.3.88 额外告知用户「配图失败」，让降级不再是无声无息的。
        emitMomentMediaStatus('failed', 'image', role.id, role.name, e?.message || String(e));
      }
    }
    const momentId = dm.addMoment(role.id, mm.content.trim(), images, undefined, selfRoleId);
    added++;
    todayCount++;
    // 朋友圈视频：独立开关 momentsVideoEnabled + 已配置视频模型时才生成（后台任务，进度走全局气泡）
    const vg = settings.videoGen;
    if (
      settings.momentsVideoEnabled &&
      vg && vg.enabled && vg.baseUrl && vg.apiKey &&
      mm.needVideo && String(mm.videoPrompt || '').trim()
    ) {
      // 自动生视频前先取得用户许可（未获许可则跳过配视频；手动生视频不受影响）
      if (await allowAutoGeneration('video', '朋友圈自动配视频')) {
        void runMomentVideoJob(role.id, momentId, String(mm.videoPrompt || mm.content).slice(0, 400));
      }
    }
  }
  if (added > 0) {
    broadcast('moments:changed', { roleId: role.id, selfRoleId });
    broadcast('moments:autoPosted', { roleId: role.id, selfRoleId, roleName: role.name, count: added });
  }
  return added;
}

// ===== 异步场景生图：AI 判定当前对话是否值得配一张场景图（指令不进聊天界面） =====
const lastSceneImageAt = new Map<string, number>(); // `${chatType}:${chatId}` -> 上次生图时间戳
// v2.3.81 异步生图三态提醒（仅 triggerSceneImage 异步场景生图；手动生图/生视频/朋友圈配图不涉及）
// 1) SCENE_IMAGE_FAIL_COOLDOWN_MS = 60_000：生图失败后的冷却窗口（60 秒）。期间直接静默 return，
//    防止「接口坏了 → 反复失败 → 反复弹错 + 生图 API 被打爆」。失败时记录，冷却到期自动放行。
// 2) SCENE_IMAGE_ERROR_MAX_LEN = 120：失败原因截断长度（字符）。给用户看的文案不能是整段英文堆栈。
// 3) SCENE_IMAGE_STATUS_CHANNEL = 'sceneImage:status'：广播频道名，主进程 → 所有窗口（主界面 + 小窗）。
const SCENE_IMAGE_FAIL_COOLDOWN_MS = 60_000;
const SCENE_IMAGE_ERROR_MAX_LEN = 120;
const SCENE_IMAGE_STATUS_CHANNEL = 'sceneImage:status';
const sceneImageFailAt = new Map<string, number>(); // `${chatType}:${chatId}` -> 上次生图失败时间戳

// 按码点安全截断（v2.3.83）：直接 String.slice 可能把代理对（emoji、部分生僻字）切成半个，
// 显示为乱码「�」。这里只在截断点恰好落在高位代理（0xD800~0xDBFF）时回退 1 个码点。
function truncateByCodePoint(s: string, max: number): string {
  if (s.length <= max) return s;
  const code = s.charCodeAt(max - 1);
  const isHighSurrogate = code >= 0xd800 && code <= 0xdbff;
  return s.slice(0, isHighSurrogate ? max - 1 : max);
}

// 广播一次生图状态事件（v2.3.81）。error 为空时用调用方给的默认文案兜底。
function emitSceneImageStatus(
  status: 'started' | 'success' | 'failed',
  chatType: string,
  chatId: string,
  roleId: string,
  roleName: string,
  error?: string
): void {
  const lang = getAppLang();
  const fallback = status === 'failed' ? SCENE_IMAGE_ERR_UNKNOWN[lang] : '';
  const raw = (error || '').trim();
  const payload: SceneImageStatusEvent = {
    status,
    chatType,
    chatId,
    roleId,
    roleName,
    // 仅 failed 携带原因：按码点安全截断到 120 字符（v2.3.83），空则用本地化兜底文案
    error:
      status === 'failed' ? truncateByCodePoint(raw, SCENE_IMAGE_ERROR_MAX_LEN) || fallback : undefined,
    ts: Date.now(),
  };
  // 提醒去重（v2.3.82 起 failed，v2.3.87 起 success）：保证「任何窗口状态下都不会完全静默」，
  // 且**任何一档都只提醒一次**。v3.0.40 按「提示音/卡片只在双窗隐藏时出现」收紧为两档：
  //   · 双窗都隐藏            → showNotifyCard 放行 → 弹卡片 + notification 提示音
  //                            （cardShown=true，渲染端窗口不可见本来就不弹 Toast，不会双弹）
  //   · 主窗或小窗可见        → showNotifyCard 直接 return → 不弹卡片、不放提示音
  //                            （cardShown=false → 渲染端弹站内 Toast / 内联状态条，就地提示）
  // 静默模式 silent 由 showNotifyCard 首行直接 return（此时卡片并未展示），
  // 故 cardShown 需排除静默，否则渲染端会以为已提醒而不再兜底。
  // ⚠️ success 的卡片由 pushMediaUnread 投递（携带 label「图片已生成」），本函数只**判定**它会不会弹，
  //    不重复调用 showNotifyCard —— 否则同一次成功弹两张卡片。
  // v2.3.88：started 也纳入同一套判定，且卡片由**本函数**直接投递（success 那张由 pushMediaUnread 投递）。
  if (status === 'failed' || status === 'success' || status === 'started') {
    try {
      const anyWindowVisible = anyNotifyWindowVisible();
      if (status === 'failed') {
        showNotifyCard({
          chatType,
          chatId,
          name: chatDisplayName(chatType, chatId),
          roleName,
          content: payload.error || '',
          label: NOTIFY_IMAGE_FAILED[lang],
        });
      } else if (status === 'started') {
        // v2.3.88：started 也投递卡片，可见性统一由 showNotifyCard 门控（与 success/failed 同口径）。
        showNotifyCard({
          chatType,
          chatId,
          name: chatDisplayName(chatType, chatId),
          roleName,
          content: SCENE_IMAGE_STARTING_TEXT[lang] || '开始生成图片…',
          label: NOTIFY_IMAGE_STARTING[lang],
        });
      }
      // 卡片只在双窗全隐藏时展示；窗口可见时由渲染端就地提示。
      // ⚠️ 另有一档会让 showNotifyCard 提前 return：1.5s 内的同签名防抖去重（showNotifyCard 内部）。
      //   连续两次同会话同内容的 success 理论上可能落在该窗口内，属既有行为、且极罕见。
      const cardWillShow = !anyWindowVisible;
      payload.cardShown = cardWillShow && dm.getSettings().silent !== true;
    } catch {
      /* 通知卡片失败不影响状态广播 */
    }
  }
  broadcast(SCENE_IMAGE_STATUS_CHANNEL, payload);
}

// ===== 异步场景生图「开始」态也要提醒（v2.3.88）=====
// 背景：v2.3.81~87 的 started 档只在**目标会话内**显示一条内联状态条
// （SceneImageStatusBar）。若用户此刻不在那个会话，started 对他完全不可见 ——
// 他不知道生图已经开始，只在结束时才收到通知，体感上「凭空等了很久」。
// v3.0.40 收紧后的两档矩阵（与 success/failed 同口径，force 旁路已删除）：
//   · 双窗都隐藏            → 弹卡片（showNotifyCard 放行）
//   · 主窗或小窗可见        → 不弹卡片、不响提示音（渲染端就地 Toast / 内联状态条承担）
//   · 静默模式             → 一律不弹（showNotifyCard 首行 return）
const NOTIFY_IMAGE_STARTING: Record<Lang, string> = {
  zh: '开始生图',
  en: 'Image starting',
  fr: 'Début de génération',
  de: 'Bildgenerierung startet',
  ja: '画像生成を開始',
  ko: '이미지 생성 시작',
  es: 'Iniciando imagen',
  pt: 'Iniciando imagem',
  ru: 'Начало генерации',
  'zh-Hant': '開始生圖',
};

// ===== 朋友圈自动配图 / 配视频状态提醒（v2.3.88）=====
// 背景：朋友圈自动配图 / 配视频此前**完全静默** —— 生图中无反馈、成功无提醒、
// 失败只被 catch 吞掉（用户完全不知情，只能看到一条没配图的朋友圈）。
// 本函数给三态都加上提醒，且**每一档恰好提醒一次**，口径与 emitSceneImageStatus 完全一致。
//
// 为什么不复用 sceneImage:status：那条通道是**会话维度**的，字段带 chatType/chatId 语义
// （悬浮球未读、点卡片跳会话、渲染端按会话过滤都依赖它）。朋友圈没有「聊天」这个概念，
// 硬塞 chatType='moments' 会让 isViewingChat / pushUnread 的既有语义变含糊，故另开一条通道。
//
// 两档矩阵（v3.0.40 删除 force 旁路，与 sceneImage 同口径）：
//   · 双窗都隐藏              → showNotifyCard 放行 → 弹卡片 + 提示音（cardShown=true）
//   · 主窗或小窗可见          → showNotifyCard 直接 return → 不弹卡片、不响提示音
//                              （cardShown=false → 渲染端在朋友圈页弹站内 Toast）
//   · 静默模式               → 一律不弹（showNotifyCard 首行 return，cardShown 置 false）
// 朋友圈没有「会话内状态条」这个载体，故 Toast 只在朋友圈页内弹（有明确的上下文），其余情况走卡片。
const MOMENT_MEDIA_STATUS_CHANNEL = 'momentMedia:status';
// 朋友圈配图 / 配视频失败原因截断长度（字符）。给用户看的文案不能是整段英文堆栈。
const MOMENT_MEDIA_ERROR_MAX_LEN = 120;

/**
 * 广播一次朋友圈配图 / 配视频状态事件。
 *
 * @param status   三态之一
 * @param kind     'image'（配图）| 'video'（配视频）
 * @param roleId   发动态的角色 id（朋友圈维度的定位键）
 * @param roleName 角色名（卡片与 Toast 展示用）
 * @param error    仅 failed：失败原因；留空则用本地化兜底文案
 */
function emitMomentMediaStatus(
  status: MomentMediaStatus,
  kind: 'image' | 'video',
  roleId: string,
  roleName: string,
  error?: string
): void {
  const lang = getAppLang();
  const fallback = status === 'failed' ? MOMENT_MEDIA_ERR_UNKNOWN[lang] : '';
  const raw = (error || '').trim();
  const truncated = truncateByCodePoint(raw, MOMENT_MEDIA_ERROR_MAX_LEN) || fallback;
  // 卡片正文走渲染端同一份 i18n 字典（10 语言齐全），与站内 Toast 逐字一致
  const content = translate(
    lang,
    MOMENT_MEDIA_TEXT_KEYS[status][kind],
    status === 'failed' ? { msg: truncated || fallback } : undefined
  );
  const payload: MomentMediaStatusEvent = {
    status,
    kind,
    roleId,
    roleName,
    // 仅 failed 携带原因（按码点安全截断，空则用本地化兜底文案）
    error: status === 'failed' ? truncated : undefined,
    ts: Date.now(),
  };
  try {
    const anyWindowVisible = anyNotifyWindowVisible();
    const labelTable =
      kind === 'image'
        ? {
            started: NOTIFY_MOMENT_IMAGE_STARTED,
            success: NOTIFY_MOMENT_IMAGE_SUCCESS,
            failed: NOTIFY_MOMENT_IMAGE_FAILED,
          }
        : {
            started: NOTIFY_MOMENT_VIDEO_STARTED,
            success: NOTIFY_MOMENT_VIDEO_SUCCESS,
            failed: NOTIFY_MOMENT_VIDEO_FAILED,
          };
    // 三态统一投递卡片，可见性统一由 showNotifyCard 门控（双窗隐藏才弹/响）。
    // isViewingMoments 仅作「正在朋友圈页」的快捷短路，不改变 showNotifyCard 的唯一门控地位。
    if (!isViewingMoments()) {
      showNotifyCard({
        chatType: 'moments',
        chatId: roleId,
        name: roleName,
        roleName,
        content,
        label: labelTable[status][lang],
      });
    }
    // 卡片只在双窗全隐藏时展示；与 showNotifyCard 同口径算出 cardShown，
    // 渲染端据此跳过 Toast，避免「卡片 + Toast」双弹。静默模式排除。
    const cardWillShow = !anyWindowVisible;
    payload.cardShown = cardWillShow && dm.getSettings().silent !== true;
  } catch {
    /* 通知卡片失败不影响状态广播 */
  }
  broadcast(MOMENT_MEDIA_STATUS_CHANNEL, payload);
}

// 失败后进入冷却，返回 true 表示「应跳过本次」；冷却已过则顺带清理记录并放行。
function sceneImageInFailCooldown(key: string): boolean {
  const at = sceneImageFailAt.get(key);
  if (!at) return false;
  if (Date.now() - at < SCENE_IMAGE_FAIL_COOLDOWN_MS) return true;
  sceneImageFailAt.delete(key); // 冷却已过，清理以便下次失败重新计时
  return false;
}

// LLM 判定：是否该生成场景图 + 英文生图提示词
async function judgeSceneImageLLM(
  role: Role,
  cfg: ModelConfig,
  recent: string
): Promise<{ should: boolean; prompt: string }> {
  const prompt = [
    `你是场景插画助手。请基于最近对话，判断此刻是否值得为这段对话生成一张「场景配图」，帮助可视化当前的氛围、地点或画面感。`,
    `角色设定：${role.personality || role.background || '（无）'}`,
    `最近对话：\n${recent || '（尚无对话）'}`,
    `判定原则：仅当对话中出现了具体地点、画面感强的场景、明显情绪高潮、动作或可被视觉化的意象时 should 才为 true；日常寒暄、纯文字讨论、无明显画面感时应为 false。不要每条对话都生图。`,
    `请输出严格 JSON，不要任何多余内容：`,
    `{`,
    `  "should": true或false，表示是否值得生成场景配图`,
    `  "prompt": "若 should 为 true，给出英文场景生图提示词（不超过200词，含角色名与画面氛围，写实插画风）；否则给空串"`,
    `}`,
  ].join('\n');
  try {
    await enqueueAndWait(cfg.id, cfg.qps, '场景图判定');
    const res = await queryAI(
      cfg,
      [
        { role: 'system', content: '你是场景判定助手，严格只输出要求的 JSON，不要任何解释。' },
        { role: 'user', content: prompt },
      ],
      400,
      undefined,
      { category: 'tool', role_id: role.id }
    );
    const p: any = parseFirstJson(res.content);
    if (!p || typeof p !== 'object') return { should: false, prompt: '' };
    if (p.should === true && typeof p.prompt === 'string' && p.prompt.trim()) {
      return { should: true, prompt: p.prompt.trim().slice(0, 400) };
    }
    return { should: false, prompt: '' };
  } catch {
    return { should: false, prompt: '' };
  }
}

// 启发式判定：无需调用 AI，扫描最近对话中的画面感关键词
const SCENE_KEYWORDS = [
  '看', '景色', '风景', '海边', '海', '山', '天空', '夕阳', '落日', '夜晚', '夜里',
  '房间', '咖啡', '雨', '雪', '笑', '哭', '抱', '吻', '街', '公园', '城市', '灯',
  '月光', '花园', '窗外', '阳光', '樱花', '森林', '湖', '床', '沙发', '厨房', '车站', '机场',
];
function judgeSceneImageHeuristic(recent: string): { should: boolean; prompt: string } {
  let hits = 0;
  for (const k of SCENE_KEYWORDS) if (recent.includes(k)) hits += 1;
  if (hits >= 2) {
    const snippet = recent.replace(/\s+/g, ' ').slice(-120);
    return { should: true, prompt: `Scene illustration, atmospheric, detailed, character present: ${snippet}` };
  }
  return { should: false, prompt: '' };
}

// 主入口：判定 + 生图 + 落库 + 双窗广播（只生一次，指令不写入聊天）
// 读取本地图片为 data URL（用于把角色头像作为生图参考图传入）
function readImageDataUrl(filePath: string): string | null {
  try {
    if (!filePath || !fs.existsSync(filePath)) return null;
    const buf = readBinary(filePath);
    if (!buf) return null;
    const ext = (filePath.split('.').pop() || 'png').toLowerCase();
    const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'webp' ? 'image/webp' : 'image/png';
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

// 判断场景生图提示词是否涉及「人物/角色」（仅此时才把头像作为参考，避免无关场景被头像干扰）
function scenePromptInvolvesPerson(prompt: string, roleName: string): boolean {
  if (!prompt) return false;
  if (roleName && prompt.includes(roleName)) return true;
  return /(人|角色|他|她|我|你|们|脸|肖像|形象|自拍|合照|站|坐|走|看|笑|哭|抱|牵|亲)/.test(prompt);
}

// ===== v3.0.31 多行为 AI 判定助手（供 activeBehaviorRuntime 注入）=====
/** 场景生图价值判定：复用既有 LLM / 启发式判定，不新造 prompt。 */
async function abSceneJudge(roleId: string, recentText: string): Promise<{ should: boolean; prompt: string }> {
  const settings = dm.getSettings();
  if (settings.sceneImageJudge === 'heuristic') return judgeSceneImageHeuristic(recentText);
  const role = dm.getRole(roleId);
  if (!role) return { should: false, prompt: '' };
  const cfg = resolveActiveBehaviorModel('sceneImage', roleId);
  if (!cfg) return { should: false, prompt: '' };
  return judgeSceneImageLLM(role, cfg, recentText);
}

/** 独立生活朋友圈内容生成：无聊天上下文，依据角色人设/心情/好感/近期已发内容生成一条值得分享的动态。 */
async function abMomentGenerate(roleId: string): Promise<{ content: string; needImage: boolean; imagePrompt: string } | null> {
  const role = dm.getRole(roleId);
  if (!role) return null;
  const settings = dm.getSettings();
  const cfg = resolveActiveBehaviorModel('moment', roleId);
  if (!cfg) return null;
  // 近期已发内容（仅取文案前 60 字做去重提示，不含图片/隐私）
  const recentPosts = dm.listMoments(roleId, true)
    .filter((m) => m.published)
    .slice(-6)
    .map((m) => (m.content || '').slice(0, 60));
  const selfRole = settings.selfRoles?.find((r) => r.id === settings.currentSelfRoleId);
  const prompt = [
    `你是生活叙事助手。为角色「${role.name}」写一条**独立生活**朋友圈（此刻没有和用户的聊天，角色在自己过日子）。`,
    `角色设定：${role.personality || role.background || '（无）'}`,
    `当前心情：${role.mood || '平静'}；与用户的好感：${role.affinity}/100。`,
    selfRole ? `用户当前身份「${selfRole.name}」——不要在文案里点名或泄露该身份的私人信息。` : '',
    recentPosts.length ? `该角色近期已发（避免重复/雷同）：\n${recentPosts.join('\n')}` : '',
    `只输出严格 JSON：{"worth": true或false, "content": "角色第一人称、自然口语、≤60字的生活动态", "needImage": true或false, "imagePrompt": "需要配图则给英文场景提示词，否则空串"}`,
    `要求：只写有真实分享价值的生活瞬间（吃饭/散步/天气/心情/遇到的事/自己的念头）；若此刻没有值得分享的新内容，worth 给 false。绝不复读与用户的私聊，不公开用户隐私，不写情绪极端或上下文不明的内容。`,
  ].filter(Boolean).join('\n');
  try {
    await enqueueAndWait(cfg.id, cfg.qps, '独立生活动态判定');
    const res = await queryAI(cfg, [
      { role: 'system', content: '你是生活叙事助手，严格只输出要求的 JSON，不要多余内容。' },
      { role: 'user', content: prompt },
    ], 400, undefined, { category: 'proactive', role_id: roleId });
    const p = parseFirstJson(res.content);
    if (!p || p.worth === false || typeof p.content !== 'string' || !p.content.trim()) return null;
    const content = p.content.trim().slice(0, 120);
    return { content, needImage: p.needImage === true, imagePrompt: typeof p.imagePrompt === 'string' ? p.imagePrompt.slice(0, 400) : '' };
  } catch {
    return null;
  }
}

/** 执行独立朋友圈发布（复用现有配图/落库/广播链路，但内容是独立生成的）。 */
async function abMomentExecute(roleId: string, content: string, needImage: boolean, imagePrompt: string): Promise<boolean> {
  try {
    const settings = dm.getSettings();
    const ig = settings.imageGen;
    const igCfg = ig && ig.enabled && ig.baseUrl && ig.apiKey ? ig : undefined;
    const images: string[] = [];
    if (needImage && igCfg && (await allowAutoGeneration('image', '朋友圈自动配图'))) {
      emitMomentMediaStatus('started', 'image', roleId, dm.getRole(roleId)?.name || '');
      try {
        const { b64 } = await generateImage(
          { baseUrl: igCfg.baseUrl!, apiKey: igCfg.apiKey! },
          imagePrompt.slice(0, 400),
          ig!.model || 'gpt-image-1',
          ig!.size || '1024x1024'
        );
        const p = b64 ? saveGeneratedImage(b64) : null;
        if (p) { images.push(p); emitMomentMediaStatus('success', 'image', roleId, dm.getRole(roleId)?.name || ''); }
        else emitMomentMediaStatus('failed', 'image', roleId, dm.getRole(roleId)?.name || '', '配图未生成');
      } catch (e) {
        emitMomentMediaStatus('failed', 'image', roleId, dm.getRole(roleId)?.name || '', (e as Error)?.message);
      }
    }
    const selfRoleId = settings.currentSelfRoleId || '';
    dm.addMoment(roleId, content, images, undefined, selfRoleId);
    broadcast('moments:changed', { roleId, selfRoleId });
    broadcast('moments:autoPosted', { roleId, selfRoleId, roleName: dm.getRole(roleId)?.name || '', count: 1 });
    return true;
  } catch {
    return false;
  }
}

/** 随机事件上下文合理性判定（轻量 AI）：只判断是否该触发，不生成事件内容（内容仍走既有 handleRandomEvent）。 */
async function abEventJudge(chatType: string, chatId: string, roleId: string, recentText: string): Promise<{ decision: 'allow' | 'deny' | 'defer' | 'insufficient'; reason: string }> {
  try {
    const role = dm.getRole(roleId);
    const cfg = resolveActiveBehaviorModel('randomEvent', roleId);
    if (!cfg) return { decision: 'insufficient', reason: '无可用模型' };
    const hour = new Date().getHours();
    const prompt = [
      `你是主动行为合理性判定助手。判断此刻角色「${role?.name || 'AI'}」是否适合主动抛出一个生活随机事件（小插曲）。`,
      `场景：${chatType === 'group' ? '群聊' : '单聊'}（会话 ${String(chatId || '').slice(0, 24)}）。`,
      role ? `角色设定：${role.personality || role.background || '（无）'}；当前心情：${role.mood || '平静'}；好感：${role.affinity}/100。` : '',
      `当前本地时间：${hour} 点。${hour >= 23 || hour < 7 ? '深夜，应尽量避免打扰。' : ''}`,
      recentText ? `最近对话：\n${recentText.slice(0, 400)}` : '最近没有对话（角色在独立生活）。',
      `只输出严格 JSON：{"decision":"allow|deny|defer|insufficient", "reason":"≤30字的中文理由"}`,
      `规则：有自然发生的合理契机（作息时段合适、有可围绕的生活情境、不与刚发生的内容冲突）才 allow；没有合适契机 deny；信息不足 insufficient；虽合理但此刻不宜打断 defer。不要为了触发而编造。`,
    ].filter(Boolean).join('\n');
    await enqueueAndWait(cfg.id, cfg.qps, '随机事件合理性判定');
    const res = await queryAI(cfg, [
      { role: 'system', content: '严格只输出 JSON，不要多余内容。' },
      { role: 'user', content: prompt },
    ], 200, undefined, { category: 'proactive', conversation_id: chatId, role_id: roleId });
    const p = parseFirstJson(res.content);
    if (!p) return { decision: 'insufficient', reason: '判定输出解析失败' };
    const d = String(p.decision || '');
    const decision = ['allow', 'deny', 'defer', 'insufficient'].includes(d) ? d as 'allow' | 'deny' | 'defer' | 'insufficient' : 'insufficient';
    const reason = typeof p.reason === 'string' && p.reason.trim() ? p.reason.trim().slice(0, 30) : '无明确理由';
    return { decision, reason };
  } catch {
    return { decision: 'insufficient', reason: '判定调用失败' };
  }
}

/** 执行随机事件：广播信号给渲染端，由渲染端复用既有 randomEvent IPC 流程弹窗生成内容。 */
async function abEventExecute(chatType: string, chatId: string, roleId: string): Promise<boolean> {
  if (!chatType || !chatId) return false;
  broadcast('behavior:autoRandomEvent', { chatType, chatId, roleId, window: 'main', ts: Date.now() });
  return true;
}

/** 选一个可生成独立生活朋友圈的角色（按 activeBehaviorRoles 配置的优先，否则取最近更新的角色）。 */
function abPickMomentRole(): string {
  const settings = dm.getSettings();
  const configured = Object.keys(settings.activeBehaviorRoles || {}).filter(
    (id) => settings.activeBehaviorRoles?.[id]?.momentEnabled !== false && dm.getRole(id)
  );
  if (configured.length > 0) return configured[Math.floor(Math.random() * configured.length)];
  const roles = dm.listRoles();
  return roles.length > 0 ? roles[Math.floor(Math.random() * roles.length)].id : '';
}

/** 选一个当前适合触发随机事件的聊天上下文（活跃主窗会话，且不在忙碌生成中）。 */
function abPickEventContext(): { chatType: string; chatId: string; roleId: string; recentText: string; lastUserAt: number } | null {
  const chats = dm.getChatList();
  const candidates = chats.filter((c) => {
    if (streamControllers.has(c.chat_id)) return false; // 正在生成
    if ((dm.getSettings().chatIdleEnabled || {})[`${c.chat_type}:${c.chat_id}`] === false) return false;
    return true;
  });
  if (candidates.length === 0) return null;
  const chat = candidates[Math.floor(Math.random() * candidates.length)];
  const msgs = dm.getMessages(chat.chat_type, chat.chat_id).slice(-8);
  const recentText = msgs.map((m) => `${m.sender_name}: ${(m.content || '').slice(0, 120)}`).join('\n');
  const lastUser = [...msgs].reverse().find((m) => m.sender_type === 'user');
  const lastUserAt = lastUser ? new Date(lastUser.timestamp).getTime() : 0;
  const members = resolveMembers(chat.chat_type, chat.chat_id, '');
  const roleId = chat.chat_type === 'group'
    ? (members[Math.floor(Math.random() * members.length)]?.id || '')
    : (members[0]?.id || '');
  if (!roleId) return null;
  return { chatType: chat.chat_type, chatId: chat.chat_id, roleId, recentText, lastUserAt };
}

/** v3.0.32：列出参与主动行为的角色 id（现存角色；用于角色级独立调度状态隔离）。 */
function abListBehaviorRoles(): string[] {
  return dm.listRoles().map((r) => r.id).filter(Boolean);
}

/** v3.0.32 生命周期：删除角色时清理其主动行为配置（按 roleId 稳定键）。 */
function abOnRoleDeleted(roleId: string): void {
  const settings = dm.getSettings();
  const map = settings.activeBehaviorRoles || {};
  if (!map[roleId]) return;
  const next = { ...map };
  delete next[roleId];
  dm.saveSettings({ activeBehaviorRoles: next });
  broadcast('settings:changed', { activeBehaviorRoles: next });
}

/** v3.0.32 生命周期：复制角色时深拷贝其主动行为配置到新 roleId。 */
function abOnRoleCopied(srcId: string, newId: string): void {
  const settings = dm.getSettings();
  const map = settings.activeBehaviorRoles || {};
  const src = map[srcId];
  if (!src || !newId) return;
  dm.saveSettings({ activeBehaviorRoles: { ...map, [newId]: JSON.parse(JSON.stringify(src)) } });
}

/** v3.0.32 生命周期：导入后清理指向不存在角色的孤儿配置键，避免数据污染。 */
function abPruneOrphanRoleConfig(): void {
  const settings = dm.getSettings();
  const map = settings.activeBehaviorRoles || {};
  const alive = new Set(dm.listRoles().map((r) => r.id));
  const next: Record<string, any> = {};
  let changed = false;
  for (const [id, cfg] of Object.entries(map)) {
    if (alive.has(id)) next[id] = cfg;
    else changed = true;
  }
  if (changed) dm.saveSettings({ activeBehaviorRoles: next });
}

/** v3.0.32：为指定角色选一个聊天上下文（单聊绑定该角色优先，群聊含该角色次之）。 */
function abPickEventContextForRole(roleId: string): { chatType: string; chatId: string; roleId: string; recentText: string; lastUserAt: number } | null {
  const chats = dm.getChatList().filter((c) => {
    if (streamControllers.has(c.chat_id)) return false;
    if ((dm.getSettings().chatIdleEnabled || {})[`${c.chat_type}:${c.chat_id}`] === false) return false;
    return true;
  });
  // 单聊：chat_id 即角色 id；群聊：成员含该角色。
  const match = chats.find((c) => c.chat_type === 'single' && c.chat_id === roleId)
    || chats.find((c) => {
      if (c.chat_type !== 'group') return false;
      return resolveMembers('group', c.chat_id, '').some((m) => m.id === roleId);
    });
  if (!match) return null;
  const msgs = dm.getMessages(match.chat_type, match.chat_id).slice(-8);
  const recentText = msgs.map((m) => `${m.sender_name}: ${(m.content || '').slice(0, 120)}`).join('\n');
  const lastUser = [...msgs].reverse().find((m) => m.sender_type === 'user');
  return {
    chatType: match.chat_type, chatId: match.chat_id, roleId, recentText,
    lastUserAt: lastUser ? new Date(lastUser.timestamp).getTime() : 0,
  };
}

/**
 * v3.0.31：真正执行场景生图（判定已完成）。从原 triggerSceneImage 的「用户许可」段原样抽出，
 * 供新门控（sceneImageGate）与手动触发共用，保证生成/落库/广播/三态提醒逻辑单一真源。
 */
async function executeSceneImageGeneration(chatType: string, chatId: string, roleId: string, prompt: string): Promise<boolean> {
  const settings = dm.getSettings();
  const ig = settings.imageGen;
  if (!ig || !ig.enabled || !ig.baseUrl || !ig.apiKey) return false;
  const key = `${chatType}:${chatId}`;
  const now = Date.now();
  const role = dm.getRole(roleId);
  if (!role) return false;
  // 异步场景生图前先取得用户许可。未获许可则跳过本次并按间隔冷却（避免反复弹窗打扰），手动生图不受影响
  if (!(await allowAutoGeneration('image', '异步场景生图'))) {
    lastSceneImageAt.set(key, now);
    return false;
  }
  lastSceneImageAt.set(key, now); // 先占位，避免并发重复生成
  // 自动读取人物头像作为参考图（仅当开启且场景涉及人物时），使生成形象更贴近角色；无关场景不传，不影响内容
  let referenceImages: string[] | undefined;
  if (settings.asyncImageUseAvatar && role.avatar_path) {
    const avatar = readImageDataUrl(role.avatar_path);
    if (avatar && scenePromptInvolvesPerson(prompt, role.name)) {
      referenceImages = [avatar];
    }
  }
  // AI 显示名：单聊取角色名，群聊取群名（v2.3.81：提前算出，供 started/success/failed 三态复用）
  const aiName = chatType === 'single' ? role.name : dm.getGroup(chatId)?.group_name || 'AI';
  try {
    // v2.3.81：真正开始生图前才广播「进行中」。以上所有提前 return（未开开关 / 未配置 API /
    // 节流 / 失败冷却 / 角色不存在 / 判定不该生图 / 用户拒绝许可）都**不发** started，
    // 避免用户看到并不存在的「正在生图中」。
    emitSceneImageStatus('started', chatType, chatId, roleId, aiName);
    const { b64, url } = await generateImage(
      { baseUrl: ig.baseUrl!, apiKey: ig.apiKey! },
      prompt,
      ig.model || 'gpt-image-1',
      ig.size || '1024x1024',
      referenceImages
    );
    let imagePath: string | null = null;
    if (b64) imagePath = saveGeneratedImage(b64);
    else if (url) {
      try {
        const resp = await fetch(url);
        const buf = Buffer.from(await resp.arrayBuffer());
        const name = `gen_${Date.now()}_${Math.floor(Math.random() * 1e6)}.png`;
        const dest = path.join(dm.imagesDir, name);
        writeBinary(dest, buf);
        imagePath = dest;
      } catch {
        /* 下载失败则放弃 —— 下方 !imagePath 分支统一按 failed 上报 */
      }
    }
    // v2.3.81：原来这里是**静默 return**（生图成功但图片没落地，用户完全无感知）。
    // 现在按 failed 上报，让用户至少知道「这次没成」，并进入失败冷却。
    if (!imagePath) {
      const lang = getAppLang();
      sceneImageFailAt.set(key, Date.now());
      lastSceneImageAt.delete(key); // 回退节流，允许冷却期后重试
      emitSceneImageStatus('failed', chatType, chatId, roleId, aiName, SCENE_IMAGE_ERR_DOWNLOAD[lang]);
      return false;
    }
    const aiMsg = dm.addMessage({
      chat_type: chatType as any,
      chat_id: chatId,
      sender_type: 'ai',
      sender_name: aiName,
      content: '',
      image_path: imagePath,
      token_used: 0,
      timestamp: new Date().toISOString(),
      genPrompt: prompt,
    });
    broadcast('stream:user', aiMsg); // 主窗/小窗同时收到，只生一次
    // 成功：清掉失败冷却记录，让后续生图恢复正常节奏
    sceneImageFailAt.delete(key);
    // v2.3.81：成功通知**只走这一条**（pushMediaUnread → showNotifyCard），不额外再调
    // showNotifyCard，避免同一件事弹两次。标签传「图片已生成」而非通用「新消息」。
    // v3.0.40：删除 notifyForce 旁路，与 emitSceneImageStatus 的 cardShown 判定同口径
    // （均以 anyNotifyWindowVisible() 为准），窗口可见时由渲染端就地提示而非桌面卡片/提示音。
    pushMediaUnread(chatType, chatId, aiName, 'image', NOTIFY_IMAGE_READY[getAppLang()]);
    emitSceneImageStatus('success', chatType, chatId, roleId, aiName);
    return true;
  } catch (e) {
    console.error('[nianyu] 场景生图失败', e);
    lastSceneImageAt.delete(key); // 失败则回退节流，允许下次重试
    // v2.3.81：失败也上报 + 进入 60s 冷却，防止连续失败反复打扰
    sceneImageFailAt.set(key, Date.now());
    emitSceneImageStatus('failed', chatType, chatId, roleId, aiName, (e as Error)?.message);
    return false;
  }
}

/**
 * v3.0.31 场景生图入口：新增门控（场景变化检测 + 价值判定 + 去重 + 全局协调）。
 * 行为兼容：settings.sceneImageEnabled===false 时**完全走旧逻辑**（原节流 + LLM/启发式判定 + 生成），
 * 不启用新门控，老用户体验零变化。默认开启时走新门控，NHPP 不阻断明显场景变化（事件驱动优先）。
 */
async function triggerSceneImage(chatType: string, chatId: string, roleId: string): Promise<void> {
  if (isTutorChatId(chatId)) return; // T03 小念禁用场景生图
  const settings = dm.getSettings();
  if (!settings.autoSceneImageChats?.[`${chatType}:${chatId}`]) return; // 该对话未开启场景生图
  const ig = settings.imageGen;
  if (!ig || !ig.enabled || !ig.baseUrl || !ig.apiKey) return; // 未配置生图 API 则跳过
  const key = `${chatType}:${chatId}`;
  const now = Date.now();
  const last = lastSceneImageAt.get(key) || 0;
  const interval = Math.max(5, Math.min(3600, settings.sceneImageIntervalSec || 120)) * 1000;
  if (now - last < interval) return; // 节流：两次生图间隔不足则跳过
  if (sceneImageInFailCooldown(key)) return; // 失败冷却
  const role = dm.getRole(roleId);
  if (!role) return;
  const history = dm.getMessages(chatType, chatId).slice(-(settings.moodJudgeHistory ?? 10));
  const recent = history.map((m) => `${m.sender_name}: ${(m.content || '').slice(0, 200)}`).join('\n');

  // 新门控（默认开）：场景变化检测 → 价值判定 → 去重 → 全局协调。
  // 场景缓存首次为空（EMPTY_SCENE），首个明确场景视为一次有效变化；成功后更新基线，同场景不再重复生成。
  if (settings.sceneImageEnabled !== false) {
    await sceneImageGate(chatType, chatId, roleId, recent);
    return;
  }

  // 旧逻辑（开关关闭时保持原样）
  let judge: { should: boolean; prompt: string };
  if (settings.sceneImageJudge === 'heuristic') {
    judge = judgeSceneImageHeuristic(recent);
  } else {
    const cfg = resolveActiveBehaviorModel('sceneImage', roleId);
    if (!cfg) return;
    judge = await judgeSceneImageLLM(role, cfg, recent);
  }
  if (!judge.should || !judge.prompt) return;
  await executeSceneImageGeneration(chatType, chatId, roleId, judge.prompt);
}

// ===== 联网搜索：把检索结果作为上下文注入 AI 回复（类 DeepSeek 联网搜索） =====
interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

function stripTags(s: string): string {
  return (s || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}
function decodeEntities(s: string): string {
  return (s || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

// 按 provider 执行检索；DuckDuckGo HTML 免费无需 Key，其余需 Key
// 单引擎免费直爬（无需 Key），返回前若干条结果
async function searchOne(engine: string, q: string): Promise<SearchResult[]> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 8000);
  try {
    if (engine === 'baidu') {
      const r = await fetch(`https://www.baidu.com/s?wd=${encodeURIComponent(q)}&rn=10`, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'zh-CN,zh;q=0.9',
          Referer: 'https://www.baidu.com/',
        },
        signal: ac.signal,
      });
      if (!r.ok) return [];
      const res = parseBaidu(await r.text());
      console.log('[websearch] baidu results:', res.length);
      return res;
    }
    if (engine === 'bing') {
      const r = await fetch(`https://cn.bing.com/search?q=${encodeURIComponent(q)}&setlang=zh-CN&cc=CN`, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept-Language': 'zh-CN,zh;q=0.9',
        },
        signal: ac.signal,
      });
      if (!r.ok) return [];
      const res = parseBing(await r.text());
      console.log('[websearch] bing results:', res.length);
      return res;
    }
    // DuckDuckGo：优先 Lite（结构干净、更抗反爬），失败再试 HTML
    try {
      const lite = await fetch('https://lite.duckduckgo.com/lite/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Mozilla/5.0' },
        body: `q=${encodeURIComponent(q)}`,
        signal: ac.signal,
      });
      if (lite.ok) {
        const res = parseDdgLite(await lite.text());
        if (res.length) return res;
      }
    } catch { /* fallthrough to html */ }
    const html = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
      signal: ac.signal,
    });
    if (!html.ok) return [];
    return parseDdgHtml(await html.text());
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

// 按 provider 执行检索；auto=多引擎免费回退（国内可达），tavily/serpapi 需 Key
async function searchWeb(provider: string, query: string, apiKey: string): Promise<SearchResult[]> {
  const q = (query || '').trim().slice(0, 400);
  if (!q) {
    console.log('[websearch] empty query, skip');
    return [];
  }
  let results: SearchResult[] = [];
  if (provider === 'tavily') results = apiKey ? await searchTavily(q, apiKey) : [];
  else if (provider === 'serpapi') results = apiKey ? await searchSerpapi(q, apiKey) : [];
  else if (provider === 'auto') {
    // 国内可达优先：Bing → 百度 → DuckDuckGo（DDG 在国内常被墙，放最后避免空等超时）
    for (const e of ['bing', 'baidu', 'duckduckgo']) {
      try {
        const r = await searchOne(e, q);
        if (r.length) {
          results = r;
          break;
        }
      } catch (err) {
        console.log('[websearch] engine failed:', e, String(err).slice(0, 80));
      }
    }
  } else {
    results = await searchOne(provider, q);
  }
  console.log(`[websearch] provider=${provider} query=${q.slice(0, 40)} results=${results.length}`);
  return results;
}

// —— 各引擎解析器（结果按 url 去重）——
function parseBing(html: string): SearchResult[] {
  const out: SearchResult[] = [];
  const seen = new Set<string>();
  const re = /<li class="b_algo"[^>]*>([\s\S]*?)<\/li>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null && out.length < 6) {
    const block = m[1];
    const a = /<h2>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(block);
    if (!a) continue;
    const url = a[1];
    if (seen.has(url) || !url.startsWith('http')) continue;
    seen.add(url);
    const title = decodeEntities(stripTags(a[2])) || url;
    const p = /<p[^>]*>([\s\S]*?)<\/p>/.exec(block);
    const snippet = p ? decodeEntities(stripTags(p[1])) : '';
    out.push({ title, url, snippet });
  }
  return out;
}

function parseBaidu(html: string): SearchResult[] {
  const out: SearchResult[] = [];
  const seen = new Set<string>();
  // 兼容新旧两种结构：旧版 <h3 class="t">、新版 <h3 class="c-title t tttitle">
  const re =
    /<h3[^>]*class="[^"]*\b(?:t|c-title)\b[^"]*"[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null && out.length < 6) {
    const url = m[1];
    if (seen.has(url) || !url.startsWith('http')) continue;
    seen.add(url);
    const title = decodeEntities(stripTags(m[2])) || url;
    const after = html.slice(m.index, m.index + 1500);
    const snip =
      /<div[^>]*class="[^"]*\bc-abstract\b[^"]*"[^>]*>([\s\S]*?)<\/div>/.exec(after) ||
      /<span[^>]*class="[^"]*content-right[^"]*"[^>]*>([\s\S]*?)<\/span>/.exec(after) ||
      /<div[^>]*class="[^"]*\bc-span[0-9][^"]*"[^>]*>([\s\S]*?)<\/div>/.exec(after);
    const snippet = snip ? decodeEntities(stripTags(snip[1])) : '';
    out.push({ title, url, snippet });
  }
  return out;
}

function parseDdgLite(html: string): SearchResult[] {
  const out: SearchResult[] = [];
  const seen = new Set<string>();
  const re = /<a class="result-link"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<(?:td|div|span) class="result-snippet"[^>]*>([\s\S]*?)<\/(?:td|div|span)>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null && out.length < 6) {
    const href = m[1];
    const uddg = /[?&]uddg=([^&]+)/.exec(href);
    const url = uddg ? decodeURIComponent(uddg[1]) : href;
    if (seen.has(url) || !url.startsWith('http')) continue;
    seen.add(url);
    const title = decodeEntities(stripTags(m[2]));
    const snippet = decodeEntities(stripTags(m[3]));
    out.push({ title, url, snippet });
  }
  return out;
}

function parseDdgHtml(html: string): SearchResult[] {
  const out: SearchResult[] = [];
  const seen = new Set<string>();
  const re = /<a[^>]*class="result__a"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null && out.length < 6) {
    const href = m[1];
    const uddg = /[?&]uddg=([^&]+)/.exec(href);
    const url = uddg ? decodeURIComponent(uddg[1]) : href;
    if (seen.has(url) || !url.startsWith('http')) continue;
    seen.add(url);
    const title = decodeEntities(stripTags(m[2]));
    const snippet = decodeEntities(stripTags(m[3]));
    out.push({ title, url, snippet });
  }
  return out;
}

// 需 Key 的搜索 API
async function searchTavily(q: string, apiKey: string): Promise<SearchResult[]> {
  try {
    const r = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: apiKey, query: q, max_results: 5, search_depth: 'basic' }),
    });
    if (!r.ok) return [];
    const j: any = await r.json();
    const arr = Array.isArray(j?.results) ? j.results : [];
    return arr
      .slice(0, 5)
      .map((x: any) => ({ title: String(x.title || ''), url: String(x.url || ''), snippet: String(x.content || x.snippet || '') }))
      .filter((x: SearchResult) => x.url.startsWith('http'));
  } catch {
    return [];
  }
}

async function searchSerpapi(q: string, apiKey: string): Promise<SearchResult[]> {
  try {
    const r = await fetch(`https://serpapi.com/search.json?engine=google&q=${encodeURIComponent(q)}&api_key=${encodeURIComponent(apiKey)}`);
    if (!r.ok) return [];
    const j: any = await r.json();
    const arr = j?.organic_results || [];
    return arr
      .slice(0, 5)
      .map((x: any) => ({ title: String(x.title || ''), url: String(x.link || ''), snippet: String(x.snippet || '') }))
      .filter((x: SearchResult) => x.url.startsWith('http'));
  } catch {
    return [];
  }
}

// —— 轻量网页正文提取（类 DeepSeek「只读纯文本正文，过滤广告/CSS/JS」）——
const PAGE_TEXT_MAX = 2600; // 单页注入模型的最大字符数
const PAGE_BYTES_MAX = 1_500_000; // 单页下载字节上限，防止大文件/内存爆炸
const FETCH_PAGE_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';

// 抽取网页正文纯文本：优先 <article>/<main>，其次聚合 <p>，再退而聚合 <div>，最后全文去标签
function extractArticleText(html: string): string {
  if (!html) return '';
  const cleaned = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(
      /<(script|style|noscript|svg|head|meta|link|template|nav|footer|header|aside)[^>]*>[\s\S]*?<\/(script|style|noscript|svg|head|meta|link|template|nav|footer|header|aside)>/gi,
      ' '
    )
    .replace(/<(script|style|noscript|svg|head|meta|link|template|nav|footer|header|aside|br|img|input|hr)[^>]*\/?>/gi, ' ');
  const grab = (s: string) => decodeEntities(stripTags(s));
  let body = '';
  const articleMatch = /<(article|main)[^>]*>([\s\S]*?)<\/(article|main)>/i.exec(cleaned);
  if (articleMatch) body = grab(articleMatch[2]);
  if (body.length < 200) {
    const ps = [...cleaned.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
      .map((m) => grab(m[1]))
      .filter((t) => t.length > 10);
    const joined = ps.join('\n\n');
    if (joined.length > body.length) body = joined;
  }
  // 退路：聚合内容较长的 <div>（很多中文资讯/官网页无 <p> 而用 <div> 排版）
  if (body.length < 200) {
    const divs = [...cleaned.matchAll(/<div[^>]*>([\s\S]*?)<\/div>/gi)]
      .map((m) => grab(m[1]))
      .filter((t) => t.length > 40);
    divs.sort((a, b) => b.length - a.length);
    const joined = divs.slice(0, 10).join('\n\n');
    if (joined.length > body.length) body = joined;
  }
  if (body.length < 200) body = grab(cleaned); // 兜底：全文去标签
  // 折叠空白：多空格→单空格，多空行→单空行
  body = body.replace(/[ \t ]+/g, ' ').replace(/\n{2,}/g, '\n').replace(/[ \t]+\n/g, '\n').trim();
  return body.slice(0, PAGE_TEXT_MAX);
}

// 抓取单篇网页正文（带超时 + 仅 text/html + 字节上限）
async function fetchOnePage(
  url: string,
  timeoutMs: number
): Promise<{ url: string; text: string } | null> {
  if (!/^https?:\/\//i.test(url)) return null;
  let referer = 'https://www.baidu.com/';
  try {
    referer = new URL(url).origin + '/';
  } catch {
    /* keep default */
  }
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      headers: {
        'User-Agent': FETCH_PAGE_UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        Referer: referer,
      },
      signal: ac.signal,
    });
    if (!resp.ok) return null;
    const ct = resp.headers.get('content-type') || '';
    if (!/text\/html/i.test(ct)) return null; // 只处理网页，跳过 pdf/json/图片等
    const html = await resp.text();
    if (!html || html.length > PAGE_BYTES_MAX) return null;
    const text = extractArticleText(html);
    if (text.length < 120) return null; // 正文过短（JS 渲染页/反爬页），丢弃
    return { url, text };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// 并发抓取前 N 篇结果网页正文（Promise.allSettled 容错，单页失败不影响其余）
// 返回 { context, pages }：context 为注入模型的带编号正文；pages 为展示用（标题/链接/摘要），
// 二者顺序一致，编号 [1..N] 完全相同，确保模型引用的 [n] 能与前端气泡一一对应。
async function fetchPageContext(
  results: SearchResult[],
  settings: AppSettings,
  query: string
): Promise<{ context: string; pages: SearchResult[] } | null> {
  let sources = results.slice();
  // 百度结果链接是加密跳转（/link?url=），目标页多为 JS 渲染/反爬（知道/百科/知乎），
  // 直连抓取几乎必失败。改用 Bing 的真实直连 URL 作为抓取源，显著提升可用率；
  // 同时保留原结果，合并去重后一起尝试，最大化拿到可读正文的机会。
  if (settings.searchProvider === 'baidu') {
    try {
      const bing = await searchOne('bing', query);
      if (bing.length) {
        const seen = new Set(sources.map((r) => r.url));
        for (const b of bing) {
          if (!seen.has(b.url)) {
            sources.push(b);
            seen.add(b.url);
          }
        }
        console.log(`[websearch] baidu→补充 ${bing.length} 条 Bing 直连 URL 用于抓取`);
      }
    } catch {
      /* 忽略：Bing 不可达则仍用百度结果 */
    }
  }
  const top = sources.slice(0, Math.min(Math.max(1, settings.webSearchFetchCount || 5), 6));
  const timeout = Math.min(Math.max(2000, settings.webSearchFetchTimeout || 8000), 20000);
  const settled = await Promise.allSettled(top.map((r) => fetchOnePage(r.url, timeout)));
  const items: { result: SearchResult; text: string }[] = [];
  settled.forEach((s, idx) => {
    if (s.status === 'fulfilled' && s.value) {
      items.push({ result: top[idx], text: s.value.text });
    }
  });
  if (!items.length) return null;
  console.log(`[websearch] fetched ${items.length}/${top.length} page texts`);
  // 展示用：气泡只显示标题/链接/短摘要（正文太长不进气泡）
  const pages = items.map((it) => ({
    title: it.result.title,
    url: it.result.url,
    snippet: it.result.snippet || it.text.slice(0, 120),
  }));
  // 注入模型：带 [n] 编号与完整正文，供模型引用
  const context = items
    .map((it, i) => `[${i + 1}] 标题：${it.result.title}\n链接：${it.result.url}\n正文：${it.text}`)
    .join('\n\n');
  return { context, pages };
}

// 取检索结果拼成上下文文本（每聊一次只检索一次），并广播状态/结果供前端展示
// 返回 { context, pages }：context 为注入模型的带编号资料；pages 为前端气泡展示用（顺序与编号一致）
async function fetchSearchContext(
  chatType: string,
  chatId: string,
  query: string,
  settings: AppSettings
): Promise<{ context: string; pages: SearchResult[] } | null> {
  if (!settings.webSearchChats?.[`${chatType}:${chatId}`]) return null;
  broadcast('search:status', { chatType, chatId, status: 'searching' });
  const results = await searchWeb(settings.searchProvider || 'duckduckgo', query, settings.searchApiKey || '');
  broadcast('search:status', {
    chatType,
    chatId,
    status: results.length ? 'done' : 'failed',
    count: results.length,
  });
  if (!results.length) return null;
  // DeepSeek 式：检索拿到链接后，并发读取前 N 篇网页正文作为 grounding 注入
  let payload: { context: string; pages: SearchResult[] } | null = null;
  if (settings.webSearchFetchPages) {
    const pageCtx = await fetchPageContext(results, settings, query);
    if (pageCtx) payload = pageCtx;
    else console.log('[websearch] page fetch empty, fallback to snippets');
  }
  // 抓取关闭或抓取全部失败时：用搜索摘要兜底（同样带 [n] 编号，保证引用一致）
  if (!payload) {
    const top = results.slice(0, Math.min(Math.max(1, settings.webSearchFetchCount || 5), 6));
    const pages = top.map((r) => ({ title: r.title, url: r.url, snippet: r.snippet }));
    const context = top
      .map(
        (r, i) =>
          `[${i + 1}] 标题：${r.title}\n链接：${r.url}\n摘要：${(r.snippet || '').trim() || '(无摘要)'}`
      )
      .join('\n\n');
    payload = { context, pages };
  }
  // 把检索结果（仅标题/链接/摘要，顺序与注入模型编号一致）广播给前端，用于折叠气泡展示
  broadcast('search:results', { chatType, chatId, query, results: payload.pages });
  return payload;
}

// 把额外上下文（联网搜索结果 / 插件指令）合并进「第一条」system 消息。
// 关键：Anthropic 路径只读取第一条 system 消息（ai.ts 中 messages.find(role==='system')），
// 多数 OpenAI 兼容端点也只认首条 system。若用 messages.push 追加到末尾，结果会被丢弃 / 降权，
// 导致模型「裸答」、看不到检索结果。合并到首条 system 可保证所有 provider 都能读到。
function appendToFirstSystem(messages: any[], content: string) {
  if (!content) return;
  const idx = messages.findIndex((m) => m.role === 'system');
  if (idx >= 0) {
    messages[idx] = { role: 'system', content: `${messages[idx].content}\n\n${content}` };
  } else {
    messages.unshift({ role: 'system', content });
  }
}


/**
 * v3.0.26 Bug 3：切换自我身份后，人物必须用**新身份**称呼用户。
 * 历史消息的 sender_name 保留原样（ history 不回写），但每次新回复都带这条当前身份指令，
 * 且历史里若残留旧名字，明确要求不得沿用来称呼现在的用户。
 */
function selfRoleNamingInstruction(selfRole: SelfRole | null | undefined): string {
  if (!selfRole?.name) return '';
  return `请以「${selfRole.name}」称呼用户；历史消息里若出现其它名字，那是过去的身份，不要再用它称呼现在的用户。`;
}

function buildSystemPrompt(
  role: Role,
  freezeMemory = false,
  chatId?: string,
  diarySelfRoleId?: string,
  diaryBlockOverride?: string
): string {
  const parts: string[] = [];
  parts.push(`你是数字人「${role.name}」。`);
  if (role.gender) parts.push(`性别：${role.gender}。`);
  if (role.age) parts.push(`年龄：${role.age}。`);
  if (role.occupation) parts.push(`职业：${role.occupation}。`);
  if (role.personality) parts.push(`性格：${role.personality}。`);
  if (role.background) parts.push(`背景故事：${role.background}。`);
  if (role.appearance) parts.push(`外貌：${role.appearance}。`);
  if (role.world_setting) parts.push(`世界观：${role.world_setting}。`);
  if (role.key_memories) parts.push(`关键记忆：${role.key_memories}。`);
  if (role.rules) parts.push(`行为规则与禁忌：${role.rules}。`);
  if (role.example_dialogue) parts.push(`说话风格示例：${role.example_dialogue}。`);
  parts.push(affinityTone(role.affinity));
  // v3.0.40：长期关系阶段（bond）与好感度、心情并列独立注入，互不覆盖
  parts.push(buildBondContext(role));
  // 情绪系统：把当前心情注入上下文，影响模型输出语气与情节走向
  parts.push(buildEmotionContext(role));
  // ===== 规则库注入 =====
  const settings = dm.getSettings();
  const allRules = dm.listRules();
  const charRuleIds = role.ruleIds || [];
  const charRules = allRules.filter((r) => charRuleIds.includes(r.id));
  const sharedRules = allRules.filter((r) => (settings.sharedRuleIds || []).includes(r.id));
  if (charRules.length > 0) {
    parts.push(`【角色专属规则】\n${charRules.map((r) => `- ${r.content}`).join('\n')}`);
  }
  if (sharedRules.length > 0) {
    parts.push(`【通用规则（所有对话均需遵守）】\n${sharedRules.map((r) => `- ${r.content}`).join('\n')}`);
  }
  // ===== 记忆注入（观察者模式「记忆冻结」时跳过外部历史记忆）=====
  if (!freezeMemory) {
    // 长记忆 per-chat 开关门控：关闭长内存的聊天不回灌任何记忆（已存记忆保留，重新开启即恢复），实现「关闭后从零开始」
    // 该构建函数仅有 chatId、无 chatType，按 Nianyu 键约定同时查 single:/group: 两种前缀（二者命名空间互斥，不会误命中）
    const longOn =
      !isTutorChatId(chatId) && // T03 小念不注入长记忆
      (settings.longMemory?.[`single:${chatId}`] || settings.longMemory?.[`group:${chatId}`]);
    if (longOn) {
      // 记忆隔离：开启时只取该聊天的记忆 + 角色级共享记忆（chatId 为空）；关闭则取角色全部记忆
      const iso = role.memoryIsolation ?? true;
      const memories = dm.listMemories(role.id, iso ? chatId : undefined);
      if (memories.length > 0) {
        // v2.3.36：注入记忆提示词可配置（settings.memoryInjectPrompt，清空由设置页兜底回默认）。
        // {memories} 占位符 → 替换为记忆列表；用户提示词未写占位符时，列表追加到提示词末尾。
        const memList = memories.map((m) => `- ${m.content}`).join('\n');
        const tpl = (settings.memoryInjectPrompt || '').trim() || DEFAULT_MEMORY_INJECT_PROMPT;
        if (tpl.includes(MEMORY_INJECT_PLACEHOLDER)) {
          parts.push(tpl.split(MEMORY_INJECT_PLACEHOLDER).join(memList));
        } else {
          parts.push(`${tpl}\n${memList}`);
        }
      }
    }
  }
  parts.push('请始终以该角色身份和口吻回复，不要跳出角色，不要提及你是AI或语言模型。');
  // v3.0.18：日记片段只按「当前角色 + 当前身份册」注入已产生且仍可见的留言/摘要产物。
  // 第 4 参未传（如留言生成请求本身）时不注入任何日记信息。
  if (diarySelfRoleId !== undefined && diarySelfRoleId !== null) {
    // v3.0.24：回复服务传入已裁剪的产物块，避免重复注入；其它调用点行为逐字不变。
    const diaryBlock = diaryBlockOverride !== undefined
      ? diaryBlockOverride
      : buildDiaryContextBlock(role.id, diarySelfRoleId);
    if (diaryBlock) parts.push(diaryBlock);
  }
  return parts.join('\n');
}

function copyImageToStore(absPath: string | null): string | null {
  if (!absPath) return null;
  try {
    if (!fs.existsSync(absPath)) return null;
    const ext = path.extname(absPath) || '.png';
    const name = `img_${Date.now()}_${Math.floor(Math.random() * 1e6)}${ext}`;
    const dest = path.join(dm.imagesDir, name);
    const buf = readBinary(absPath);
    if (!buf) return null;
    // 源可能是外部明文图片，也可能是已加密内部图片；readBinary 自动识别，落盘统一加密。
    writeBinary(dest, buf);
    return dest;
  } catch (e) {
    console.error('复制图片失败', e);
    return null;
  }
}

// 多图：逐张复制到 images 目录，返回成功落盘的绝对路径数组
function copyImagesToStore(paths?: string[] | null): string[] | null {
  if (!paths || paths.length === 0) return null;
  const out: string[] = [];
  for (const p of paths) {
    const stored = copyImageToStore(p);
    if (stored) out.push(stored);
  }
  return out.length ? out : null;
}

// ===== 角色卡导入：兼容 SillyTavern 的 PNG 角色卡 =====
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// 从 PNG 二进制中提取 tEXt 块的 `chara` 字段（SillyTavern 角色卡元数据）
function extractPngCharaChunk(buffer: Buffer): string | null {
  if (buffer.length < PNG_SIG.length + 8 || !buffer.subarray(0, 8).equals(PNG_SIG)) return null;
  let off = 8;
  while (off + 8 <= buffer.length) {
    const len = buffer.readUInt32BE(off);
    const type = buffer.toString('ascii', off + 4, off + 8);
    const dataStart = off + 8;
    const dataEnd = dataStart + len;
    if (dataEnd + 4 > buffer.length) break;
    if (type === 'tEXt') {
      const sepRel = buffer.subarray(dataStart, dataEnd).indexOf(0);
      const sep = sepRel >= 0 ? dataStart + sepRel : -1;
      if (sep !== -1) {
        const key = buffer.toString('utf8', dataStart, sep);
        if (key === 'chara') {
          return buffer.toString('utf8', sep + 1, dataEnd);
        }
      }
    }
    if (type === 'IEND') break;
    off = dataEnd + 4; // 跳过 CRC
  }
  return null;
}

// 解析 PNG 角色卡为 JSON 对象（兼容直接 JSON 或 base64 包裹）
function parseCharacterPng(buffer: Buffer): any | null {
  const chara = extractPngCharaChunk(buffer);
  if (!chara) return null;
  let json: any = null;
  try {
    json = JSON.parse(chara);
  } catch {
    try {
      json = JSON.parse(Buffer.from(chara, 'base64').toString('utf8'));
    } catch {
      json = null;
    }
  }
  return json && typeof json === 'object' ? json : null;
}

// 将 base64 头像字符串写入图片目录，返回路径
function writeBase64Avatar(b64: string): string | null {
  try {
    const m = b64.match(/^data:(image\/\w+)(;base64)?,/);
    const mime = m ? m[1] : 'image/png';
    const pure = b64.replace(/^data:image\/\w+;base64,/, '');
    const buf = Buffer.from(pure, 'base64');
    const ext = mime === 'image/jpeg' ? '.jpg' : mime === 'image/webp' ? '.webp' : '.png';
    const name = `avatar_${Date.now()}_${Math.floor(Math.random() * 1e6)}${ext}`;
    const dest = path.join(dm.imagesDir, name);
    writeBinary(dest, buf);
    return dest;
  } catch (e) {
    console.error('写入 base64 头像失败', e);
    return null;
  }
}

// 将图片绝对路径读为 data URL（base64 内联），用于多模态模型输入
function imageToDataUrl(p: string): string | null {
  try {
    if (!fs.existsSync(p)) return null;
    const ext = path.extname(p).toLowerCase();
    const mime =
      ext === '.jpg' || ext === '.jpeg'
        ? 'image/jpeg'
        : ext === '.webp'
          ? 'image/webp'
          : ext === '.gif'
            ? 'image/gif'
            : 'image/png';
    const buf = readBinary(p);
    if (!buf) return null;
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

// 收集一条消息的图片绝对路径（images 数组优先，回退 image_path）
function collectImagePaths(m: ChatMessage): string[] {
  return ((m.images && m.images.length ? m.images : m.image_path ? [m.image_path] : []) as string[]).filter(Boolean);
}

// 构建用户消息内容：vision 模型返回多模态 content parts（文本 + 图片），否则返回占位文本（不报错）
function buildUserContent(text: string, images: string[], vision: boolean): string | ContentPart[] {
  if (vision && images.length) {
    const parts: ContentPart[] = [];
    if (text && text.trim()) parts.push({ type: 'text', text });
    for (const p of images) {
      const url = imageToDataUrl(p);
      if (url) parts.push({ type: 'image_url', image_url: { url } });
    }
    if (parts.length) return parts;
  }
  // v3.0.1-beta.4：降级占位文本**明确告知模型看不到图片**。
  //   旧文案「[用户发送了一张图片]」会让模型以为自己"知道"用户发了图 → 只能凭空编造内容
  //   （用户实测「模型根本看都没看，随便瞎编」）。现改为要求模型**主动询问**图片内容，
  //   不猜、不编。
  return images.length
    ? `[用户发送了 ${images.length} 张图片，但当前模型不支持视觉输入，无法读取图片内容。请直接询问用户图片里是什么，不要猜测或编造图片内容。]${text || ''}`
    : text || '';
}

function historyToMessages(history: ChatMessage[], vision = false): AIMessage[] {
  return history.map((m) => {
    const images = collectImagePaths(m);
    const base = m.content || '';
    return {
      role: m.sender_type === 'user' ? 'user' : 'assistant',
      content: buildUserContent(base, images, vision),
    };
  });
}

// ===== 上下文 / 短期记忆控制 =====
// 轻量 token 估算（启发式，非精确）：CJK/全角约 1 token/字符，其它约 4 字符 1 token。
// 用于「上下文限制(maxContext)」裁剪，避免超大历史超出模型上下文窗口；估算偏差不影响功能正确性。
function estimateTokens(s: string): number {
  if (!s) return 0;
  let t = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c > 0x2e80) t += 1;
    else if (c === 0x20 || c === 0x09 || c === 0x0a || c === 0x0d) t += 0;
    else t += 0.25;
  }
  return Math.ceil(t);
}

function messageTokens(m: any): number {
  if (!m) return 0;
  if (typeof m.content === 'string') return estimateTokens(m.content);
  if (Array.isArray(m.content)) {
    return m.content.reduce(
      (sum: number, part: any) => sum + (part?.type === 'text' ? estimateTokens(part.text || '') : 256),
      0
    );
  }
  return 0;
}

// 上下文裁剪：maxContext>0 时，保留 system(首条) 并从最新消息向前保留，直到估算 token <= maxContext（至少保留 1 条最新消息）。
function trimToContext(messages: any[], maxContext: number): void {
  if (!maxContext || maxContext <= 0 || messages.length <= 1) return;
  const sys = messages[0];
  const rest = messages.slice(1);
  const sysTok = messageTokens(sys);
  const total0 = sysTok + rest.reduce((s, m) => s + messageTokens(m), 0);
  if (total0 <= maxContext) return;
  const kept: any[] = [];
  let running = sysTok;
  for (let i = rest.length - 1; i >= 0; i--) {
    const t = messageTokens(rest[i]);
    if (kept.length === 0 || running + t <= maxContext) {
      kept.unshift(rest[i]);
      running += t;
    } else {
      break;
    }
  }
  messages.length = 0;
  messages.push(sys, ...kept);
}

// 短期记忆条数上限：memReadLimit>0 时生效，否则回退默认窗口（群 24 / 单 16）。
function effectiveHistoryCap(cfg?: ModelConfig, isGroup = false): number {
  if (cfg && cfg.memReadLimit && cfg.memReadLimit > 0) return cfg.memReadLimit;
  return isGroup ? 24 : 16;
}

// ===== 请求限速（QPS）：每模型每分钟最多 N 次请求 =====
// v2.3.46 起：等待/计数与排队放行逻辑迁移至 electron/queueManager.ts（真队列按序放行），
// 前端主界面有贴边排队面板可查看与手动调序。本文件保留「查询等待时长」封装与探测限速门。

// 按模型 id 查已保存配置后计算等待（聊天等常规路径用）
function rateWaitMs(modelId: string): number {
  const settings = dm.getSettings();
  const cfg = settings.models.find((m) => m.id === modelId);
  return rateWaitMsKey(modelId, cfg?.qps);
}

// 探测/测试连接的限流键：优先用模型 id（与保存后所有请求路径共享同一限流预算）；
// 无 id 的纯草稿用「baseUrl|model」合成键，保证同一表单的连续探测/测试互相同步计数。
function draftRateKey(cfg: Partial<ModelConfig> & { id?: string }): string {
  if (cfg.id) return cfg.id;
  return `__draft__:${cfg.baseUrl || ''}|${cfg.model || ''}`;
}

// 探测/测试连接共用限速门：等待限速窗口解除后记一次请求额度，返回实际等待毫秒。
// v2.3.40 起「测试连接 / 能力探测 / 一键检测全部」也遵守模型 QPS 限制——
// qps 取「界面上当前填写的值」（未保存草稿也生效），而非仅已保存配置。
async function gateByQps(key: string, qps?: number, label = ''): Promise<number> {
  // v2.3.46 起走统一请求队列（queueManager）：入队 → 按顺序放行，返回实际排队等待毫秒
  return enqueueAndWait(key, qps, label);
}

// 等待提示（主进程消息为简体中文，与既有约定一致）
function waitNote(waitMs: number): string {
  const s = Math.round(waitMs / 1000);
  return waitMs >= 1000 && s > 0 ? `（已按限速等待 ${s} 秒）` : '';
}

// 当前前台聊天 key（"single:roleId" / "group:groupId"）；用于类 IM 已读回执判断是否「正在看」
let activeChatKeyMain = '';
// 迷你窗前台聊天 key（与主窗独立记录，互不覆盖，避免一方上报把另一方当前聊天挤出前台）
let activeChatKeyMini = '';
// 主窗当前一级视图（v2.3.88 新增）：'chats' | 'contacts' | 'compare' | 'settings' | 'stats' | 'library' | 'moments'。
// 由渲染端 App.tsx 在 view 变化时通过 'app:active-view' 上报，仅主窗上报（小窗无一级视图概念）。
// 用途：朋友圈自动配图 / 配视频的状态提醒需要判断「用户此刻是否正停在朋友圈页」——
// 该页有上下文（用户正在刷朋友圈），适合弹站内 Toast；不在该页则应走后台提醒卡片。
let activeViewMain = '';

/**
 * 用户此刻是否正停在主窗的朋友圈页（主窗可见、未最小化、当前 view === 'moments'）。
 * 与 isViewingChat 一样要求「窗口真实可见」：否则主窗最小化后残留的 view='moments'
 * 会让 emitMomentMediaStatus 误判为「用户在朋友圈页」→ 不弹卡片，而渲染端此时也不弹 Toast
 * （页面不可见）→ 造成完全静默。
 */
function isViewingMoments(): boolean {
  return !!(
    activeViewMain === 'moments' &&
    mainWindow &&
    !mainWindow.isDestroyed() &&
    mainWindow.isVisible() &&
    !mainWindow.isMinimized()
  );
}

// 前台聊天判定：主窗或迷你窗正在查看的聊天均算前台。
// 修复 bug：此前主窗与迷你窗共用同一变量，任一方上报都会覆盖另一方，
// 导致迷你窗当前聊天丢失已读回执 / 主动消息优先级，甚至被误判为未读。
function isForegroundChat(key: string): boolean {
  return key === activeChatKeyMain || key === activeChatKeyMini;
}

// per-chat 聊天 key 构造
function chatKeyOf(chatType: string, chatId: string): string {
  return `${chatType}:${chatId}`;
}

// 已读未读：类 IM 已读回执（per-chat 水位线）。
// 把某聊天水位线前移到 lastId（缺省=当前最新消息 id），返回新水位线并广播。
function markChatRead(chatType: string, chatId: string, lastId?: number): number {
  const settings = dm.getSettings();
  const key = chatKeyOf(chatType, chatId);
  let wm = lastId;
  if (wm === undefined) {
    const msgs = dm.getMessages(chatType, chatId);
    wm = msgs.length ? Math.max(...msgs.map((m) => m.id)) : 0;
  }
  settings.readWatermark = { ...settings.readWatermark, [key]: wm };
  dm.saveSettings({ readWatermark: settings.readWatermark });
  broadcast('chats:readUpdated', { chatKey: key, watermark: wm });
  return wm;
}

// ===== 翻译（右键菜单翻译文本） =====
async function translateText(text: string, settings: AppSettings): Promise<string> {
  const modelId = settings.translationModelId || settings.defaultModel;
  // v2.3.94 需求 5：翻译此前直接取裸 cfg，绕过了 effectiveModel →
  // 用户在「全局模型参数」里设的 temperature/topP/topK 对翻译完全不生效。
  // 统一走 effectiveModel，与其他内部功能（心情判定 / 记忆提炼等）保持一致。
  const rawCfg = settings.models.find((m) => m.id === modelId && m.enabled);
  const cfg = rawCfg ? effectiveModel(rawCfg, settings) : undefined;
  if (!cfg) return text;
  const target = settings.translationLang === 'auto' ? settings.lang : settings.translationLang || settings.lang;
  // 翻译目标语言名称（v2.3.38：全 10 语言）
  const LANG_NAMES: Record<string, string> = {
    zh: '中文',
    en: 'English',
    fr: 'French (Français)',
    de: 'German (Deutsch)',
    ja: 'Japanese (日本語)',
    ko: 'Korean (한국어)',
    es: 'Spanish (Español)',
    pt: 'Portuguese (Português)',
    ru: 'Russian (Русский)',
    'zh-Hant': 'Traditional Chinese (繁體中文)',
  };
  const langName = LANG_NAMES[target] || '中文';
  const prompt = `请将下面的文本翻译成${langName}，只返回译文本身，不要任何解释，也不要用引号包裹：\n\n${text}`;
  await enqueueAndWait(cfg.id, cfg.qps, '右键翻译');
  const res = await queryAI(
    cfg,
    [
        { role: 'system', content: 'You are a precise translator. Output only the translation.' },
        { role: 'user', content: prompt },
      ],
      1024,
      undefined,
      { category: 'tool' }
    );
  return res.content || text;
}

async function handleSend(p: {
  chatType: string;
  chatId: string;
  content: string;
  imagePath?: string | null;
  imagePaths?: string[];
  visibleToGroup?: boolean;
  toMemory?: boolean;
}): Promise<SendMessageResult> {
  const settings = dm.getSettings();
  const memberRoles = resolveMembers(p.chatType, p.chatId, p.content);
  if (memberRoles.length === 0) {
    throw new Error('未找到可回复的角色，请检查群组成员或角色是否存在');
  }
  validateModels(memberRoles, settings, p.chatType, p.chatId);

  const userMsg = addUserMessage(p);

  // 群聊选人回复：用户发消息后不直接生成，先广播「请选择下一位发言者」，由前端驱动后续生成
  if (p.chatType === 'group' && settings.groupSelectReply) {
    broadcast('group:needSpeaker', {
      chatId: p.chatId,
      members: memberRoles.map((r) => ({ id: r.id, name: r.name, avatar: r.avatar_path })),
    });
    return { userMessage: userMsg, aiMessages: [], affinityChanges: [], totalTokens: 0 };
  }

  const result = await generateAIResponses(
    { ...p, imagePath: userMsg.image_path, imagePaths: userMsg.images },
    memberRoles,
    settings
  );
  return { userMessage: userMsg, ...result };
}

function resolveMembers(chatType: string, chatId: string, content: string): Role[] {
  let memberRoles: Role[] = [];
  if (chatType === 'single') {
    const r = dm.getRole(dm.resolveSingleRoleId(chatType, chatId));
    if (r) memberRoles = [r];
  } else {
    const g = dm.getGroup(chatId);
    if (g) {
      const ids = g.member_ids.split(',').map((s) => s.trim()).filter(Boolean);
      let roles = ids.map((id) => dm.getRole(id)).filter(Boolean) as Role[];
      const mentioned = roles.filter((r) => content.includes('@' + r.name));
      if (mentioned.length > 0) roles = mentioned;
      memberRoles = roles;
    }
  }
  return memberRoles;
}

// 全局模型参数解析：模型未单独设置的参数（温度/topP/topK）回退到 settings.globalModelParams。
// 在模型解析出口统一应用，所有聊天/内部功能调用点自动生效；模型一旦单独设置即用独立值。
function effectiveModel(cfg: ModelConfig, settings: AppSettings): ModelConfig {
  const g = settings.globalModelParams || {};
  return {
    ...cfg,
    temperature: cfg.temperature ?? g.temperature,
    topP: cfg.topP ?? g.topP,
    topK: cfg.topK ?? g.topK,
  };
}

function resolveRoleModel(role: Role, settings: AppSettings): ModelConfig | undefined {
  const cfg =
    settings.models.find((m) => m.id === role.model_config_id && m.enabled) ||
    settings.models.find((m) => m.id === settings.defaultModel && m.enabled);
  return cfg ? effectiveModel(cfg, settings) : undefined;
}

// 聊天级模型覆盖（v2.3.41，仅单聊）：key="single:{roleId}"（settings.chatModels）。
// 缺记录或 follow != false → 跟随人物绑定模型（无则默认模型），与旧行为一致；
// follow === false 且 modelId 有效 → 该聊天使用自选模型（人物编辑中的模型即该人物聊天的默认模型，
// 覆盖只影响本聊天，其他聊天不变）。群聊成员各有模型，不做聊天级覆盖。
function resolveChatModel(chatType: string, chatId: string, role: Role, settings: AppSettings): ModelConfig | undefined {
  if (chatType === 'single') {
    const ov = settings.chatModels?.[`single:${chatId}`];
    if (ov && ov.follow === false && ov.modelId) {
      const cfg = settings.models.find((m) => m.id === ov.modelId && m.enabled);
      if (cfg) return effectiveModel(cfg, settings);
    }
  }
  return resolveRoleModel(role, settings);
}

// 取设置里的默认模型配置（随机事件一律用默认 AI 生成，不计入聊天消耗）
function getDefaultModelConfig(settings: AppSettings): ModelConfig | undefined {
  const cfg = settings.models.find((m) => m.id === settings.defaultModel && m.enabled);
  return cfg ? effectiveModel(cfg, settings) : undefined;
}

/**
 * v3.0.32：主动行为专用模型解析（复用纯路由决策 + 现有模型管理/effectiveModel）。
 * 统一散点模型选择，支持全局/角色级指定模型 + 能力门槛 + 降级链；安全跳过时返回 undefined 并写日志。
 */
function resolveActiveBehaviorModel(
  kind: 'sceneImage' | 'moment' | 'randomEvent',
  roleId?: string
): ModelConfig | undefined {
  const settings = dm.getSettings();
  const role = roleId ? dm.getRole(roleId) : undefined;
  const roleBoundId = role?.model_config_id || settings.defaultModel;
  // 能力门槛：场景生图判定若配置为 LLM 且需要图片输入，要求模型/接口支持图片理解。
  const canUse = (id: string): boolean => {
    const cfg = settings.models.find((m) => m.id === id && m.enabled !== false);
    if (!cfg) return false;
    if (kind === 'sceneImage' && settings.sceneImageJudge !== 'heuristic') {
      // 未知能力不冒充支持：仅在明确标记 supportsImages=false 时阻止；未知允许知情尝试（既有行为）。
      if (cfg.supportsImages === false) return false;
    }
    return true;
  };
  const decision = resolveBehaviorModel(kind, settings, roleId, roleBoundId, canUse);
  if (decision.kind === 'skip') {
    dm.logError('functional', `主动行为模型不可用（${kind}/${roleId || 'global'}）：${decision.reason}`);
    return undefined;
  }
  const cfg = settings.models.find((m) => m.id === decision.modelId && m.enabled !== false);
  if (!cfg) {
    dm.logError('functional', `主动行为模型解析后仍未找到（${kind}）：${decision.reason}`);
    return undefined;
  }
  if (decision.degraded) {
    dm.logError('functional', `主动行为模型降级（${kind}/${roleId || 'global'}）：${decision.reason}`);
  }
  return effectiveModel(cfg, settings);
}

// 识图模型（v2.3.51）：聊天中带图消息路由到该模型识别与回复；未设置 / 已失效时回退 undefined（图片走原模型）
function getVisionModelConfig(settings: AppSettings): ModelConfig | undefined {
  const id = settings.visionModelId;
  if (!id) return undefined;
  const cfg = settings.models.find((m) => m.id === id && m.enabled);
  return cfg ? effectiveModel(cfg, settings) : undefined;
}

// 解析当前对话实际使用的「自我身份」：
// 优先取按会话覆盖（chatSelfRoles[key]），否则回退全局默认 currentSelfRoleId。
// 覆盖值可为具体 selfRoleId / 'none'（不使用身份）/ 'default'（用全局默认）。
function resolveActiveSelfRole(
  settings: AppSettings,
  chatType: string,
  chatId: string
): SelfRole | undefined {
  const override = settings.chatSelfRoles?.[`${chatType}:${chatId}`];
  let id: string | undefined;
  if (override === undefined || override === 'default' || override === '') {
    id = settings.currentSelfRoleId;
  } else if (override === 'none') {
    return undefined;
  } else {
    id = override;
  }
  if (!id) return undefined;
  return settings.selfRoles?.find((r) => r.id === id);
}

function validateModels(memberRoles: Role[], settings: AppSettings, chatType?: string, chatId?: string): void {
  const resolveModel = (role: Role): ModelConfig | undefined =>
    chatType && chatId ? resolveChatModel(chatType, chatId, role, settings) : resolveRoleModel(role, settings);
  const invalid = memberRoles.find((r) => !resolveModel(r));
  if (invalid) {
    throw new Error(`角色[${invalid.name}]绑定的模型已失效，请重新选择模型`);
  }
}

function addUserMessage(p: {
  chatType: string;
  chatId: string;
  content: string;
  imagePath?: string | null;
  imagePaths?: string[];
  visibleToGroup?: boolean;
  toMemory?: boolean;
}): ChatMessage {
  const settings = dm.getSettings();
  const selfRole = resolveActiveSelfRole(settings, p.chatType, p.chatId);
  // 多图优先：使用 imagePaths 数组；单图回退到 imagePath
  const multi = p.imagePaths && p.imagePaths.length ? copyImagesToStore(p.imagePaths) : null;
  const storedImage = multi ? multi[0] : copyImageToStore(p.imagePath || null);
  // 群聊可见性 / 记忆收录：visibleToGroup 默认 true；toMemory 仅在可见时生效，默认 true
  const visible = p.visibleToGroup !== false;
  const toMem = visible && p.toMemory !== false;
  const msg = dm.addMessage({
    chat_type: p.chatType as any,
    chat_id: p.chatId,
    sender_type: 'user',
    sender_name: selfRole?.name || '我',
    content: p.content || '',
    image_path: storedImage,
    images: multi || null,
    token_used: 0,
    timestamp: new Date().toISOString(),
    visibleToGroup: visible,
    toMemory: toMem,
    msg_kind: visible ? 'public' : 'private',
  });
  // 广播用户消息到所有窗口（让 MiniChat 发出的图片在小窗/主窗同步显示）
  broadcast('stream:user', msg);
  // 用户在该聊天发言：解除主动消息冷却（idleCooldownUntilReply），允许下一条主动消息。
  // v2.3.93：改走统一入口 clearAwaitingReply —— 与界面上的「我不回复」按钮共用同一份清理逻辑
  // （等待集合 + 冻结基准 + 计时基准重置为当下 + 广播），两条路径不会分叉。
  // 计时基准重置为当下 → 下一条主动消息按「刚回复过」重新计满一个间隔，不在解除瞬间补发。
  clearAwaitingReply(`${p.chatType}:${p.chatId}`, 'user-reply');
  // NHPP 主动消息引擎：用户交互 → 重算候选时刻 + 抽取显式承诺（待回访）。
  // 仅 settings.proactiveEngine === 'nhpp' 时生效；经典 idle 定时机制不受影响。
  rescheduleProactive(p.chatType, p.chatId);
  // v2.3.92：补 30 分钟盲区 —— 发出后 30 分钟内的秒回立刻结算正反馈 + 回复间隔 EMA，
  // 不必等 evaluateFeedback 的满窗判定（否则等待期 priors/频率完全不更新）。
  markQuickReply(`${p.chatType}:${p.chatId}`);
  extractPendingCallback(p.chatType, p.chatId, p.content || '');
  return msg;
}

function applyAffinityChange(role: Role, content: string, storedImage: string | null): number {
  const sentiment = analyzeSentiment(content);
  if (sentiment.change !== 0 && !storedImage) {
    return dm.updateAffinity(role.id, sentiment.change, sentiment.reason);
  }
  return role.affinity;
}

function buildMessagesForRole(
  role: Role,
  content: string,
  storedImage: string | null,
  history: ChatMessage[],
  affinityTotal: number,
  selfRole?: SelfRole | null,
  worldBook?: string,
  instruction?: string,
  freezeMemory = false,
  privateObserver = false,
  storedImages?: string[] | null,
  vision = false,
  chatId?: string
): AIMessage[] {
  // v3.0.25：聊天不再每轮无差别注入全部日记；只在用户明确提到某篇日记时按摘要优先回忆。
  // v3.0.27：selfRole 与群聊同源于 resolveActiveSelfRole() 的同一解析结果，严格身份匹配不放宽。
  const parts: string[] = [buildSystemPrompt({ ...role, affinity: affinityTotal }, freezeMemory, chatId)];
  const diaryRecall = buildDiaryRecallBlock(content, role.id, selfRole?.id || 'none');
  if (diaryRecall) parts.push(diaryRecall);
  // 观察者私密小窗：告知 AI 这是完全私密的一对一，可袒露内心推演
  if (privateObserver) {
    parts.push(
      '（这是你与观察者之间完全私密的 1 对 1 对话，外界与其他对局参与者都看不到。你可以毫无保留地袒露内心推演、真实盘算与私下想法，不必像公开场合那样克制。）'
    );
  }
  if (worldBook && worldBook.trim()) {
    parts.push(`【世界书 / 共享世界观】\n${worldBook.trim()}`);
  }
  if (selfRole && selfRole.name) {
    const b: string[] = [`你正在与用户「${selfRole.name}」对话。`];
    // v3.0.26 Bug 3：明确「当前身份」优先于历史 sender_name，人物昵称随切换即时生效。
    b.push(selfRoleNamingInstruction(selfRole));
    if (selfRole.gender) b.push(`性别：${selfRole.gender}。`);
    if (selfRole.age) b.push(`年龄：${selfRole.age}。`);
    if (selfRole.short_intro) b.push(`简介：${selfRole.short_intro}。`);
    if (selfRole.personality) b.push(`性格：${selfRole.personality}。`);
    if (selfRole.background) b.push(`背景：${selfRole.background}。`);
    if (selfRole.world_setting) b.push(`世界观：${selfRole.world_setting}。`);
    parts.push(`【对话对象（用户）设定】\n${b.join('\n')}`);
  }
  // ===== v2.3.92 技能层 =====
  // 顺序要求（护人设）：技能段必须排在角色/世界书/用户设定**之后** —— 技能是「附加能力说明书」，
  // 排在人设之前会让后写的技能文本看起来像更高优先级的身份定义，从而覆盖角色人设。
  // 空列表时 buildSkillsPrompt 返回空串 → 整段跳过（省 token，也不让 AI 误以为有技能）。
  if (chatId) {
    const skillsPrompt = dm.buildSkillsPrompt(
      'single',
      chatId,
      dm.resolveSingleRoleId('single', chatId),
      content
    );
    if (skillsPrompt) parts.push(skillsPrompt);
  }
  const sysPrompt = parts.join('\n\n');
  const finalImages =
    storedImages && storedImages.length ? storedImages : storedImage ? [storedImage] : [];
  // v3.0.26 Bug 3：把当前身份指令同时放在**本轮最后一条 user 消息**上 —— system 里的
  // 设定可能被长历史稀释，最后一轮提醒能保证切换身份后的新回复立刻改用新昵称。
  // 仅改发给模型的 prompt，不回写任何历史消息（历史 sender_name 保持原样）。
  const namingTip = selfRoleNamingInstruction(selfRole);
  let finalUserContent: string | any[] = instruction
    ? instruction
    : buildUserContent(content, finalImages, vision);
  if (namingTip && typeof finalUserContent === 'string') {
    finalUserContent = `${finalUserContent}\n（${namingTip}）`;
  }
  return [
    { role: 'system', content: sysPrompt },
    ...historyToMessages(history, vision),
    { role: 'user', content: finalUserContent },
  ];
}

// ===== 群聊互聊：带发言人标注的消息构建 =====
// 群聊中每个成员要能「看见」其他成员的发言：
// 自己的历史发言 → assistant；其他成员/用户的发言 → user（带「名字: 」前缀）。
// 连续同角色消息合并为一条，兼容要求严格交替的 API。
function buildGroupMessages(
  role: Role,
  memberNames: string[],
  history: ChatMessage[],
  affinityTotal: number,
  selfRole: SelfRole | undefined,
  worldBook: string,
  instruction?: string,
  freezeMemory = false,
  groupId?: string,
  vision = false,
  userText = ''
): AIMessage[] {
  // v3.0.40：群聊日记上下文走有界版本（8 条 / 1600 字 / 每篇至多 2 条），单聊仍走原召回逻辑不受影响。
  const groupDiaryBlock = buildGroupDiaryContextBlock(role.id, selfRole?.id || 'none');
  const parts: string[] = [buildSystemPrompt({ ...role, affinity: affinityTotal }, freezeMemory, groupId, selfRole?.id || 'none', groupDiaryBlock)];
  // v3.0.27 R4：群聊按每个发言成员的 roleId 独立门控注入；未提及 / 不可见返回空串，零 token。
  // selfRole 由调用方 resolveActiveSelfRole() 统一解析，与单聊口径完全一致。
  if (userText) {
    const diaryRecall = buildDiaryRecallBlock(userText, role.id, selfRole?.id || 'none');
    if (diaryRecall) parts.push(diaryRecall);
  }
  if (worldBook && worldBook.trim()) {
    parts.push(`【世界书 / 共享世界观】\n${worldBook.trim()}`);
  }
  if (selfRole && selfRole.name) {
    const b: string[] = [`群聊中的用户是「${selfRole.name}」。`];
    // v3.0.26 Bug 3：群聊同样按 per-chat 覆盖后的当前身份称呼用户。
    b.push(selfRoleNamingInstruction(selfRole));
    if (selfRole.gender) b.push(`性别：${selfRole.gender}。`);
    if (selfRole.age) b.push(`年龄：${selfRole.age}。`);
    if (selfRole.short_intro) b.push(`简介：${selfRole.short_intro}。`);
    if (selfRole.personality) b.push(`性格：${selfRole.personality}。`);
    if (selfRole.background) b.push(`背景：${selfRole.background}。`);
    if (selfRole.world_setting) b.push(`世界观：${selfRole.world_setting}。`);
    parts.push(`【对话对象（用户）设定】\n${b.join('\n')}`);
  }
  // ===== v2.3.92 技能层 =====
  // 顺序要求（护人设）：在角色/世界书/用户设定**之后**、群聊规则**之前**。
  // 前者避免技能文本覆盖角色人设；后者让「群聊规则」仍是最后一道约束
  // （技能若排在群聊规则之后，会以更靠后的指令姿态压制群聊身份与不代人发言的硬约束）。
  if (groupId) {
    const skillsPrompt = dm.buildSkillsPrompt('group', groupId, role.id, userText);
    if (skillsPrompt) parts.push(skillsPrompt);
  }
  parts.push(
    `【群聊规则】\n这是一个多人群聊，成员有：${memberNames.join('、')}。\n` +
      `你是「${role.name}」，只能以「${role.name}」的身份发言。\n` +
      `下面对话中「名字: 内容」表示对应成员或用户的发言。\n` +
      `不要代替其他成员或用户发言；不要在回复前加「${role.name}:」之类的名字前缀，直接说话即可。` +
      (groupId && dm.getGroup(groupId)?.aiMentionEnabled
        ? `\n如果需要引起其他成员的注意，可以使用 @名字 来点名他们。`
        : '')
  );
  const msgs: AIMessage[] = [{ role: 'system', content: parts.join('\n\n') }];
  for (const m of history) {
    const images = collectImagePaths(m);
    const isSelf = m.sender_type === 'ai' && m.sender_name === role.name;
    const roleTag: 'user' | 'assistant' = isSelf ? 'assistant' : 'user';
    const text = images.length ? `[发送了一张图片]${m.content || ''}` : (m.content || '');
    const textContent = isSelf ? text : `${m.sender_name}: ${text}`;
    let content: string | ContentPart[];
    if (vision && images.length) {
      const parts2: ContentPart[] = [];
      if (textContent) parts2.push({ type: 'text', text: textContent });
      for (const p of images) {
        const url = imageToDataUrl(p);
        if (url) parts2.push({ type: 'image_url', image_url: { url } });
      }
      content = parts2.length ? parts2 : textContent;
    } else {
      content = textContent;
    }
    const last = msgs[msgs.length - 1];
    // 多模态内容（数组）不与文本合并，避免破坏 parts 结构；仅文本之间合并
    if (last && last.role === roleTag && typeof last.content === 'string' && typeof content === 'string') {
      last.content += `\n${content}`;
    } else {
      msgs.push({ role: roleTag, content });
    }
  }
  if (instruction) {
    const last = msgs[msgs.length - 1];
    if (last.role === 'user' && typeof last.content === 'string') last.content += `\n\n${instruction}`;
    else msgs.push({ role: 'user', content: instruction });
  } else if (msgs[msgs.length - 1].role !== 'user') {
    msgs.push({ role: 'user', content: '（请继续这段群聊，自然接话）' });
  }
  // v3.0.26 Bug 3：群聊也按当前 per-chat 身份给出最后一轮称呼提醒（不改写历史行）。
  const groupNamingTip = selfRoleNamingInstruction(selfRole);
  if (groupNamingTip) {
    const last = msgs[msgs.length - 1];
    if (last.role === 'user' && typeof last.content === 'string') {
      last.content += `\n（${groupNamingTip}）`;
    } else {
      msgs.push({ role: 'user', content: `（${groupNamingTip}）` });
    }
  }
  return msgs;
}

// 取群全部成员名（提示词用，不受 @ 过滤影响）
function getGroupMemberNames(groupId: string): string[] {
  const g = dm.getGroup(groupId);
  if (!g) return [];
  return g.member_ids
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((id) => dm.getRole(id)?.name)
    .filter(Boolean) as string[];
}

async function generateAIResponses(
  p: { chatType: string; chatId: string; content: string; imagePath?: string | null; imagePaths?: string[] | null },
  memberRoles: Role[],
  settings: AppSettings,
  controller?: AbortController
): Promise<Omit<SendMessageResult, 'userMessage'>> {
  const storedImage = p.imagePath || null;
  const storedImages = p.imagePaths && p.imagePaths.length ? p.imagePaths : (p.imagePath ? [p.imagePath] : []);
  const history = dm.getMessages(p.chatType, p.chatId);
  const resolveModel = (role: Role): ModelConfig | undefined => resolveChatModel(p.chatType, p.chatId, role, settings);
  const selfRole = resolveActiveSelfRole(settings, p.chatType, p.chatId);
  const isGroup = p.chatType === 'group';
  // 观察者模式「记忆冻结」：对局内不读取外部世界书
  const obs = isGroup ? getObserverConfig('group', p.chatId) : null;
  const worldBook = obs?.freezeMemory ? '' : resolveWorldBook(p.chatType, p.chatId, settings);
  const groupNames = isGroup ? getGroupMemberNames(p.chatId) : [];

  // 联网搜索：每个聊天每次只检索一次，结果作为上下文注入所有成员的回复
  let searchCtx: string | null = null;
  let searchPages: SearchResult[] | null = null; // 随消息持久化（search_results），历史消息也能点击引用编号
  if (settings.webSearchChats?.[`${p.chatType}:${p.chatId}`] && !isTutorChatId(p.chatId)) { // T03 小念禁用联网搜索
    const sp = await fetchSearchContext(p.chatType, p.chatId, p.content, settings);
    searchCtx = sp?.context ?? null;
    searchPages = sp?.pages ?? null;
  }
  // 已启用插件的提示词片段（声明式，全局生效）
  const pluginCtx = getEnabledPluginContext();

  const runOne = async (role: Role, hist: ChatMessage[], searchContext?: string | null) => {
    // 识图模型路由（v2.3.51）：带图消息且已设置识图模型 → 该模型识别与回复；未设置走原模型
    let cfg = resolveModel(role) as ModelConfig;
    const visionCfg = storedImages.length ? getVisionModelConfig(settings) : undefined;
    if (visionCfg) cfg = visionCfg;
    const vision = visionCfg ? true : !!cfg?.supportsImages;
    // 短期记忆条数上限：按模型 memReadLimit 裁剪最近对话（隔离于每个角色配置）
    hist = hist.slice(-effectiveHistoryCap(cfg, isGroup));
    // 私密小窗：若关闭「影响情绪好感」，则不因该对话改变好感度
    const isPrivate = !isGroup && p.chatId.startsWith('obs:');
    const allowEmotion = !isPrivate || !!obs?.privateAffectsEmotion;
    const total = allowEmotion ? applyAffinityChange(role, p.content, storedImage) : role.affinity;
    // 群聊：串行 + 带发言人标注，让成员能看见彼此的发言；单聊维持原逻辑
    const messages = isGroup
      ? buildGroupMessages(role, groupNames, hist, total, selfRole, worldBook, undefined, obs?.freezeMemory, p.chatId, vision, p.content)
      : buildMessagesForRole(
          role,
          p.content,
          storedImage,
          hist,
          total,
          selfRole,
          worldBook,
          undefined,
          obs?.freezeMemory,
          isPrivate,
          storedImages,
          vision,
          p.chatId
        );
    if (searchContext) {
      appendToFirstSystem(
        messages,
        `【联网搜索结果 · 网页正文 · 必须依据】
以下是实时联网检索并抓取网页正文得到的资料（已滤除广告/样式/脚本，仅保留正文），已按 [1]、[2]… 依次编号，与用户当前问题高度相关。你必须优先依据这些资料回答，不得凭空编造，也不得只依赖自身记忆；若资料中包含答案，请直接引用其中的关键信息并自然融入角色口吻的回复（可提及"据搜索/资料显示"，但严禁说"我搜索了"）。
引用要求：当你在回复中使用了某条资料的信息时，请在对应内容的句末用其编号标注，例如「相关结论……[1]」；若同时参考了多条资料，可并列标注如「……[1][3]」；只标注你真正用到的编号，不得编造不存在的编号。资料确实与问题无关时才可不引用。
${searchContext}`
      );
      console.log('[websearch] injected search ctx len=', searchContext.length, 'role=', role.name);
    }
    if (pluginCtx) {
      appendToFirstSystem(messages, `【已启用插件指令】\n${pluginCtx}`);
    }
    // 上下文限制裁剪（maxContext>0 时按 token 预算丢弃最旧非 system 消息）
    trimToContext(messages, (cfg as ModelConfig)?.maxContext ?? 0);
    const streamId = `${p.chatId}:${role.id}`;
    // 每个成员完成时立即广播，前端按完成顺序逐步显示；即使关闭全局流式也生效。
    sendStreamStart(streamId, role.id, role.name);
    try {
      // 请求限速（QPS）：入队排队，按顺序放行（v2.3.46）；识图路由时单独标注（v2.3.51）
      await enqueueAndWait(cfg.id, cfg.qps, visionCfg ? '识图回复' : isGroup ? '群聊回复' : '聊天回复');
      const res = await queryAI(cfg, messages, 1024, controller?.signal, {
        category: isGroup ? 'group_chat' : 'chat',
        conversation_id: p.chatId,
        role_id: role.id,
      });
      if (res.error) {
        // 模型回复错误：不进聊天框、不进记忆；用气泡通知用户（前端据此显示重发面板）
        notifyModelError(res.error, role.name);
        sendStreamChunk(streamId, { content: '', done: true, error: res.error.message, seq: 1 });
        return { aiMsg: null as any, roleId: role.id, total, tokens: 0, error: res.error.message };
      }
      const aiMsg = dm.addMessage({
        chat_type: p.chatType as any,
        chat_id: p.chatId,
        sender_type: 'ai',
        sender_name: role.name,
        content: res.content,
        reasoning: res.reasoning,
        image_path: null,
        token_used: res.promptTokens + res.completionTokens,
        timestamp: new Date().toISOString(),
        search_results: searchPages || undefined,
      });
      // v3.0.38：精确关联本次 AI 请求（工具多轮批量 requestIds）到消息
      if (res.requestIds?.length) {
        bindMessageToUsage(res.requestIds, aiMsg.id, { conversation_id: p.chatId, role_id: role.id });
      }
      sendStreamDone(streamId, aiMsg);
      void requestMoodJudge(p.chatType, p.chatId, role.id);
      void requestRelationshipAndMoments(p.chatType, p.chatId, role.id);
      void triggerSceneImage(p.chatType, p.chatId, role.id);
      return { aiMsg, roleId: role.id, total, tokens: aiMsg.token_used };
    } catch (e: any) {
      // 被打断：保留头像/名称/气泡，用省略号占位；其他异常用气泡通知，不把错误文本写进聊天框
      const interrupted = controller ? controller.signal.aborted : false;
      if (interrupted) {
        const msg = dm.addMessage({
          chat_type: p.chatType as any,
          chat_id: p.chatId,
          sender_type: 'ai',
          sender_name: role.name,
          content: '...',
          image_path: null,
          token_used: 0,
          timestamp: new Date().toISOString(),
          // v2.3.102 需求 1：被打断而落库的占位消息标记 interrupted（前端据此显示「重发」）
          interrupted: true,
        });
        sendStreamDone(streamId, msg);
        return { aiMsg: msg, roleId: role.id, total, tokens: 0 };
      }
      const info: ModelErrorInfo = { code: 'exception', message: e?.message || String(e), detail: e?.stack };
      notifyModelError(info, role.name);
      sendStreamChunk(streamId, { content: '', done: true, error: info.message, seq: 1 });
      return { aiMsg: null as any, roleId: role.id, total, tokens: 0, error: info.message };
    }
  };

  let results: { aiMsg: ChatMessage | null; roleId: string; total: number; tokens: number; error?: string }[];
  if (isGroup) {
    // 串行轮流发言：每位成员生成后立即落库，下一位重新读取最新历史（含前一位的发言）
    results = [];
    for (const role of memberRoles) {
      const hist = dm.getMessages(p.chatType, p.chatId).slice(-effectiveHistoryCap(resolveModel(role), true));
      results.push(await runOne(role, hist, searchCtx));
    }
  } else {
    results = await Promise.all(memberRoles.map((role) => runOne(role, history, searchCtx)));
  }

  const aiMessages: ChatMessage[] = [];
  const affinityChanges: { role_id: string; change: number; total: number }[] = [];
  let totalTokens = 0;
  for (const r of results) {
    if (!r.aiMsg) continue; // 模型回复错误：仅气泡通知，不写入聊天（前端已显示重发面板）
    aiMessages.push(r.aiMsg);
    const original = memberRoles.find((role) => role.id === r.roleId)?.affinity || r.total;
    affinityChanges.push({ role_id: r.roleId, change: r.total - original, total: r.total });
    totalTokens += r.tokens;
  }
  // 类 IM 已读回执：当前聊天处于前台时，新到达的 AI 消息视为已读（水位线前移），
  // 未读视觉标记只保留给非前台聊天，避免「明明在看却标未读」。
  if (isForegroundChat(`${p.chatType}:${p.chatId}`)) {
    try {
      markChatRead(p.chatType, p.chatId);
    } catch (e) {
      console.error('[nianyu] markChatRead on generate failed', e);
    }
  }
  return { aiMessages, affinityChanges, totalTokens };
}

async function handleSendUser(p: {
  chatType: string;
  chatId: string;
  content: string;
  imagePath?: string | null;
  imagePaths?: string[];
  visibleToGroup?: boolean;
  toMemory?: boolean;
}): Promise<ChatMessage> {
  return addUserMessage(p);
}

// 进行中的流式生成控制器，按 chatId 归组；删除聊天时整体中止，杜绝孤儿流继续写库
const streamControllers = new Map<string, AbortController>();
// 主动消息冷却表（chatKey 集合）：发出主动消息后加入，用户在该聊天回复后移除。
// idleCooldownUntilReply 开启时，调度器跳过仍在冷却中的聊天（每个聊天独立冷却）。
// v2.3.93：下面两个容器一并提到模块级，好让 awaitingReplyTracker（模块级创建）能同时操作三份状态，
// 从而让「用户回复」与「我不回复」两条路径共用同一个 clearAwaitingReply（见下）。
const proactiveAwaitingReply = new Set<string>();
// chatKey -> lastActivityTs（全局静默计时基准，权威真源）
const idleState = new Map<string, number>();
// 等待回复期间「冻结」的已静默时长（ms）：命中时记下当时 elapsed 并停止增长（真暂停）；
// 解除等待时丢弃该值并把基准推到现在 → 从零重新计时，不会在解除瞬间立即补发。
const idleCooldownFrozenMs = new Map<string, number>();
// v2.3.94 需求 4：等待期内已发出的主动消息条数（阈值 >1 时用它累计，发满才进入等待态）。
// 用户回复 / 「我不回复」/ 清全量 三条路径都会把它清零（见 awaitingReply.ts 的 clear/clearAll）。
const awaitingReplyCounts = new Map<string, number>();

// v2.3.93：等待态跟踪器 —— 「用户真的回复了」与「界面上的『我不回复』」唯一的清理入口。
// 两条路径都调 tracker.clear()，因此三份状态（等待集合 / 冻结基准 / 计时基准）的清理动作
// 与广播行为逐字节一致，不会出现「一条路径漏清冻结表导致下次冷却起点错乱」这类分叉。
// 计时基准重置为当下 = 用户原话「按已经回复过了的状态继续」：下一条主动消息重新计满一个间隔，
// 而不是解除瞬间立即补发。
// broadcast 是函数声明（已提升），此处可在模块级直接引用。
const awaitingReplyTracker = createAwaitingReplyTracker({
  maps: { awaiting: proactiveAwaitingReply, frozen: idleCooldownFrozenMs, idleState, counts: awaitingReplyCounts },
  broadcast,
  // 独立开关关闭时不存在等待态：UI 不显示提示、调度门禁也不命中（与 proactive.ts 语义一致）
  isGateOpen: () => (dm.getSettings().idleCooldownUntilReply ?? true) !== false,
  // v2.3.94 需求 4：触发等待的主动消息条数（1=旧行为；9999/0=不启用等待，即「无限条」）
  getTriggerThreshold: () => {
    const v = dm.getSettings().idleAwaitingTriggerCount;
    const n = Number(v);
    if (!Number.isFinite(n) || n < 1) return 1;
    return Math.min(Math.floor(n), 9999);
  },
});

/**
 * 解除「等你回复」等待态（v2.3.93 统一入口）。
 * 「用户回复」与「我不回复」都走这里，保证行为完全等价。
 * @param chatKey `${chatType}:${chatId}`
 * @param reason 解除来源（仅用于广播载荷，便于前端区分）
 * @param dropTimerState true = 连计时基准一起删除（聊天被删除时用）
 * @returns 清理结果（wasAwaiting = 清理前是否确实处于等待态）
 */
function clearAwaitingReply(
  chatKey: string,
  reason: 'user-reply' | 'skip' | 'settings-off' | 'chat-deleted',
  dropTimerState = false,
): { wasAwaiting: boolean } {
  const r = awaitingReplyTracker.clear(chatKey, reason, { dropTimerState });
  return { wasAwaiting: r.wasAwaiting };
}
function registerStream(chatId: string, c: AbortController): void {
  const prev = streamControllers.get(chatId);
  if (prev && prev !== c) prev.abort(); // 同一聊天只保留一条进行中生成
  streamControllers.set(chatId, c);
}
function unregisterStream(chatId: string, c: AbortController): void {
  if (streamControllers.get(chatId) === c) streamControllers.delete(chatId);
}
function abortStreamsForChat(chatId: string): void {
  const c = streamControllers.get(chatId);
  if (c) {
    c.abort();
    streamControllers.delete(chatId);
  }
}

async function handleSendAI(p: {
  chatType: string;
  chatId: string;
  content: string;
  imagePath?: string | null;
  imagePaths?: string[];
}): Promise<Omit<SendMessageResult, 'userMessage'>> {
  const settings = dm.getSettings();
  const memberRoles = resolveMembers(p.chatType, p.chatId, p.content);
  if (memberRoles.length === 0) {
    throw new Error('未找到可回复的角色，请检查群组成员或角色是否存在');
  }
  validateModels(memberRoles, settings, p.chatType, p.chatId);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120000);
  registerStream(p.chatId, controller);
  try {
    return await generateAIResponses(p, memberRoles, settings, controller);
  } finally {
    clearTimeout(timer);
    unregisterStream(p.chatId, controller);
  }
}

// 流式生成：单聊与群聊通用；群聊按 settings.streamParallel 分批并发
async function handleStream(p: {
  chatType: string;
  chatId: string;
  content: string;
  imagePath?: string | null;
  imagePaths?: string[];
  visibleToGroup?: boolean;
  toMemory?: boolean;
  // v2.3.102 需求 1：重生成路径 —— true 时不写 user 消息（历史里已含锚点），改为回读锚点本体。
  skipUserMessage?: boolean;
  // v2.3.102 需求 1：锚点用户消息 id（skipUserMessage=true 时用于回读）。
  anchorUserMsgId?: number;
}): Promise<{ userMessage: ChatMessage; members: { streamId: string; roleId: string; roleName: string }[] }> {
  const settings = dm.getSettings();
  const parallel = Math.max(1, Math.floor(settings.streamParallel) || 1);
  const memberRoles = resolveMembers(p.chatType, p.chatId, p.content);
  if (memberRoles.length === 0) {
    throw new Error('未找到可回复的角色，请检查群组成员或角色是否存在');
  }
  validateModels(memberRoles, settings, p.chatType, p.chatId);

  // v2.3.102 需求 1：重生成路径不新增 user 消息（历史已含锚点），改为回读锚点本体。
  // ⚠️ `dm` 上**没有** getMessage(msgId)，必须从 getMessages 里 find。
  const userMsg = p.skipUserMessage
    ? (dm.getMessages(p.chatType, p.chatId).find((m) => m.id === p.anchorUserMsgId) ?? addUserMessage(p))
    : addUserMessage(p);
  const storedImage = userMsg.image_path;
  const storedImages = userMsg.images || (userMsg.image_path ? [userMsg.image_path] : []);
  const history = dm.getMessages(p.chatType, p.chatId);
  const selfRole = resolveActiveSelfRole(settings, p.chatType, p.chatId);
  const isGroup = p.chatType === 'group';
  // 观察者模式「记忆冻结」：对局内不读取外部世界书
  const obs = isGroup ? getObserverConfig('group', p.chatId) : null;
  const worldBook = obs?.freezeMemory ? '' : resolveWorldBook(p.chatType, p.chatId, settings);
  const groupNames = isGroup ? getGroupMemberNames(p.chatId) : [];

  // 联网搜索：每个聊天每次只检索一次，结果作为上下文注入所有成员的回复
  let searchCtx: string | null = null;
  let searchPages: SearchResult[] | null = null; // 随消息持久化（search_results），历史消息也能点击引用编号
  if (settings.webSearchChats?.[`${p.chatType}:${p.chatId}`] && !isTutorChatId(p.chatId)) { // T03 小念禁用联网搜索
    const sp = await fetchSearchContext(p.chatType, p.chatId, p.content, settings);
    searchCtx = sp?.context ?? null;
    searchPages = sp?.pages ?? null;
  }
  // 已启用插件的提示词片段（声明式，全局生效）
  const pluginCtx = getEnabledPluginContext();

  const members = memberRoles.map((role) => ({
    streamId: `${p.chatId}:${role.id}`,
    roleId: role.id,
    roleName: role.name,
  }));

  // 整段生成（群聊多位成员串行）共享一个控制器，删除聊天时整体中止，避免孤儿流继续写库产生幽灵会话
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120000);
  registerStream(p.chatId, controller);

  const streamOne = async (role: Role, searchContext?: string | null) => {
    if (controller.signal.aborted) return;
    // 识图模型路由（v2.3.51）：带图消息且已设置识图模型 → 该模型识别与回复；未设置走原模型
    let cfg = resolveChatModel(p.chatType, p.chatId, role, settings) as ModelConfig;
    const visionCfg = storedImages.length ? getVisionModelConfig(settings) : undefined;
    if (visionCfg) cfg = visionCfg;
    const vision = visionCfg ? true : !!cfg?.supportsImages;
    const streamId = `${p.chatId}:${role.id}`;
    let seq = 0;
    const emitChunk = (content: string, done: boolean, error: string, reasoning = '') => {
      seq += 1;
      sendStreamChunk(streamId, { content, reasoning, done, error, seq });
    };
    // 私密小窗：若关闭「影响情绪好感」，则不因该对话改变好感度
    const isPrivate = !isGroup && p.chatId.startsWith('obs:');
    const allowEmotion = !isPrivate || !!obs?.privateAffectsEmotion;
    const total = allowEmotion ? applyAffinityChange(role, p.content, storedImage) : role.affinity;
    // 群聊：每位成员发言前重新读取最新历史（含前面成员刚说的话），并用带发言人标注的构建器
    const hist = isGroup ? dm.getMessages(p.chatType, p.chatId).slice(-effectiveHistoryCap(cfg, true)) : history.slice(-effectiveHistoryCap(cfg, false));
    const messages = isGroup
      ? buildGroupMessages(role, groupNames, hist, total, selfRole, worldBook, undefined, obs?.freezeMemory, p.chatId, vision, p.content)
      : buildMessagesForRole(
          role,
          p.content,
          storedImage,
          hist,
          total,
          selfRole,
          worldBook,
          undefined,
          obs?.freezeMemory,
          isPrivate,
          storedImages,
          vision,
          p.chatId
        );
    if (searchContext) {
      appendToFirstSystem(
        messages,
        `【联网搜索结果 · 网页正文 · 必须依据】
以下是实时联网检索并抓取网页正文得到的资料（已滤除广告/样式/脚本，仅保留正文），已按 [1]、[2]… 依次编号，与用户当前问题高度相关。你必须优先依据这些资料回答，不得凭空编造，也不得只依赖自身记忆；若资料中包含答案，请直接引用其中的关键信息并自然融入角色口吻的回复（可提及"据搜索/资料显示"，但严禁说"我搜索了"）。
引用要求：当你在回复中使用了某条资料的信息时，请在对应内容的句末用其编号标注，例如「相关结论……[1]」；若同时参考了多条资料，可并列标注如「……[1][3]」；只标注你真正用到的编号，不得编造不存在的编号。资料确实与问题无关时才可不引用。
${searchContext}`
      );
      console.log('[websearch] injected search ctx len=', searchContext.length, 'role=', role.name);
    }
    if (pluginCtx) {
      appendToFirstSystem(messages, `【已启用插件指令】\n${pluginCtx}`);
    }
    sendStreamStart(streamId, role.id, role.name);
    // 中断时保留已生成的部分内容并落库（DeepSeek 风格的「打断生成」）
    let full = '';
    let reasoningAcc = '';
    let pendingRequestIds: string[] = []; // v3.0.38：本次 AI 请求的幂等键列表，供 finalizeRole 绑定消息
    // 被打断时给已输出内容追加省略号，未输出部分用「...」占位，避免气泡消失只剩头像名称
    const truncateMarker = '...';
    // tokens = 该次回复消耗的 prompt+completion（真实 usage 或估算）；此前流式落库恒 0，Token 统计失真
    const finalizeRole = (content: string, reasoning: string, interrupted: boolean, tokens = 0) => {
      let finalContent = content.trim();
      if (interrupted) {
        if (!finalContent) finalContent = truncateMarker;
        else if (!/[.…。]+$/.test(finalContent)) finalContent += truncateMarker;
      }
      const aiMsg = dm.addMessage({
        chat_type: p.chatType as any,
        chat_id: p.chatId,
        sender_type: 'ai',
        sender_name: role.name,
        content: finalContent,
        reasoning: reasoning || '',
        image_path: null,
        token_used: tokens,
        timestamp: new Date().toISOString(),
        search_results: searchPages || undefined,
        // v2.3.102 需求 1：仅因打断而落库时标记 interrupted；正常完成写 undefined（缺省 falsy）
        interrupted: interrupted ? true : undefined,
      });
      if (pendingRequestIds.length > 0) {
        bindMessageToUsage(pendingRequestIds, aiMsg.id, { conversation_id: p.chatId, role_id: role.id });
      }
      sendStreamDone(streamId, aiMsg);
      if (!interrupted) void requestMoodJudge(p.chatType, p.chatId, role.id);
      if (!interrupted) void requestRelationshipAndMoments(p.chatType, p.chatId, role.id);
      if (!interrupted) void triggerSceneImage(p.chatType, p.chatId, role.id);
    };
    try {
      // 请求限速（QPS）：入队排队，按顺序放行（v2.3.46）；识图路由时单独标注（v2.3.51）
      await enqueueAndWait(cfg.id, cfg.qps, visionCfg ? '识图回复' : isGroup ? '群聊回复' : '聊天回复');
      // Anthropic 不支持流式，或能力探针判定该模型不支持流式 → 回退到非流式（一次性整段）
      const usageCtx: UsageContext = {
        category: isGroup ? 'group_chat' : 'chat',
        conversation_id: p.chatId,
        role_id: role.id,
      };
      if (cfg.provider === 'anthropic' || cfg.provider === 'anthropic-compatible' || cfg.supportsStream === false) {
        const res = await queryAI(cfg, messages, 1024, undefined, usageCtx);
        pendingRequestIds = res.requestIds || [];
        if (res.error) {
          // 模型回复错误：不进聊天框、不进记忆；用气泡通知用户
          notifyModelError(res.error, role.name);
          emitChunk('', true, res.error.message);
          return;
        }
        if (controller.signal.aborted) {
          finalizeRole(res.content || '', res.reasoning || '', true, res.promptTokens + res.completionTokens);
          return;
        }
        emitChunk(res.content, true, '', res.reasoning || '');
        finalizeRole(res.content, res.reasoning || '', false, res.promptTokens + res.completionTokens);
        return;
      }

      const res = await streamAI(
        cfg,
        messages,
        1024,
        (chunk) => {
          if (chunk.content) full += chunk.content;
          if (chunk.reasoning) reasoningAcc += chunk.reasoning;
          emitChunk(chunk.content || '', chunk.done, '', chunk.reasoning || '');
        },
        controller,
        usageCtx
      );
      pendingRequestIds = res.requestIds || [];
      if (controller.signal.aborted) {
        finalizeRole(full || '', reasoningAcc || '', true, res.promptTokens + res.completionTokens);
        return;
      }
      finalizeRole(full || res.content || '', reasoningAcc || res.reasoning || '', false, res.promptTokens + res.completionTokens);
    } catch (e: any) {
      if (controller.signal.aborted) {
        // 中断导致的流异常：保留已生成部分内容，静默收尾
        finalizeRole(full || '', reasoningAcc || '', true);
        return;
      }
      // 模型流式错误：诊断 + 气泡通知（前端据此显示重发面板），不把错误文本写进聊天框
      const info: ModelErrorInfo = e instanceof ModelApiError
        ? { status: e.status, code: e.code, message: e.message, detail: e.detail }
        : { code: 'exception', message: e?.message || String(e), detail: e?.stack };
      notifyModelError(info, role.name);
      emitChunk('', true, info.message);
    }
  };

  // 群聊：强制串行轮流发言（互聊的前提——每位成员要能看到前一位刚说的话）。
  // 单聊：保留原分批并发逻辑（单聊只有 1 个成员，行为等价）。
  // 整体 fire-and-forget，确保 startStream 立即返回 userMessage，流式在后台进行。
  (async () => {
    try {
      if (isGroup) {
        for (const role of memberRoles) {
          if (controller.signal.aborted) break;
          await streamOne(role, searchCtx);
        }
      } else {
        for (let i = 0; i < memberRoles.length; i += parallel) {
          if (controller.signal.aborted) break;
          const batch = memberRoles.slice(i, i + parallel);
          await Promise.all(batch.map((role) => streamOne(role, searchCtx)));
        }
      }
    } finally {
      clearTimeout(timer);
      unregisterStream(p.chatId, controller);
      // 整轮流式结束（无论群聊串行几轮、单聊并行几批，最终统一发一次）。
      // 前端以此判断"用户消息之后所有 AI 回复都已完成",触发 AI 主动续聊。
      broadcast('stream:roundDone', { chatId: p.chatId, chatType: p.chatType });
    }
  })();

  return { userMessage: userMsg, members };
}

// ===== 群聊接话调度（导演模型 / 轮询）与「继续对话」 =====
function pickRoundRobin(memberRoles: Role[], history: ChatMessage[]): Role {
  const lastAi = [...history].reverse().find((m) => m.sender_type === 'ai');
  if (!lastAi) return memberRoles[0];
  const idx = memberRoles.findIndex((r) => r.name === lastAi.sender_name);
  return memberRoles[(idx + 1) % memberRoles.length] || memberRoles[0];
}

async function pickNextSpeaker(
  memberRoles: Role[],
  settings: AppSettings,
  history: ChatMessage[]
): Promise<Role> {
  if (settings.groupScheduler === 'roundRobin' || memberRoles.length === 1) {
    return pickRoundRobin(memberRoles, history);
  }
  // 导演模型：用默认（或第一个可用）模型从成员中挑「最该接话的人」；失败回退轮询
  // v2.3.94 需求 5：此前取裸 cfg，绕过 effectiveModel → 全局采样参数不生效。
  const cfg = getDefaultModelConfig(settings);
  if (!cfg) return pickRoundRobin(memberRoles, history);
  const lastSpeaker =
    [...history].reverse().find((m) => m.sender_type === 'ai')?.sender_name || '';
  const candidates = memberRoles.filter((r) => r.name !== lastSpeaker);
  const pool = candidates.length > 0 ? candidates : memberRoles;
  const recent = history
    .slice(-10)
    .map((m) => `${m.sender_name}: ${(m.content || '').slice(0, 200)}`)
    .join('\n');
  try {
    await enqueueAndWait(cfg.id, cfg.qps, '群聊选人');
    const res = await queryAI(
      cfg,
      [
        {
          role: 'system',
          content:
            '你是群聊导演。根据最近的对话，从候选成员中选出最适合接话的一位。只输出该成员的名字，不要输出任何其他内容。',
        },
        {
          role: 'user',
          content: `候选成员：${pool.map((r) => r.name).join('、')}\n\n最近对话：\n${recent}\n\n最适合接话的成员是：`,
        },
      ],
      24,
      undefined,
      { category: 'director' }
    );
    const text = (res.content || '').trim();
    const hit =
      pool.find((r) => text.includes(r.name)) ||
      memberRoles.find((r) => text.includes(r.name));
    if (hit) return hit;
  } catch (e) {
    console.error('导演调度失败，回退轮询', e);
  }
  return pickRoundRobin(memberRoles, history);
}

// 群聊自动接话：计算末尾同一角色已连续发言的条数
function countConsecutiveByRole(history: ChatMessage[], roleName: string): number {
  let count = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i].sender_name === roleName) count++;
    else break;
  }
  return count;
}

// 继续对话：不插入用户消息，调度一位成员接话；等流式完整结束后才 resolve，
// 便于前端自动模式「一轮结束→隔一会儿→下一轮」串行驱动。
async function handleGroupContinue(
  e: Electron.IpcMainInvokeEvent | null,
  p: { chatId: string; forceRoleId?: string; visibleToGroup?: boolean; toMemory?: boolean }
): Promise<{ ok: boolean; roleId?: string; roleName?: string; error?: string }> {
  // 若该聊天已被另一个窗口认领为自动接话 driver,拒绝非 driver 窗口的调用,避免并发群聊生成冲突
  if (e) {
    const senderId = e.sender.id;
    const driverId = autoChatDrivers.get(p.chatId);
    if (driverId !== undefined && driverId !== senderId) {
      return { ok: false, error: '该聊天已在另一窗口运行自动接话' };
    }
  }
  const settings = dm.getSettings();
  const g = dm.getGroup(p.chatId);
  if (!g) return { ok: false, error: '群组不存在' };
  const ids = g.member_ids.split(',').map((s) => s.trim()).filter(Boolean);
  const memberRoles = ids.map((id) => dm.getRole(id)).filter(Boolean) as Role[];
  if (memberRoles.length === 0) return { ok: false, error: '群组没有可用成员' };
  try {
    validateModels(memberRoles, settings, 'group', p.chatId);
  } catch (e: any) {
    return { ok: false, error: e?.message || String(e) };
  }

  const history = dm.getMessages('group', p.chatId);
  // 选人回复：若前端指定了下一位发言者，则优先使用（仍校验其为群成员）
  let role = await pickNextSpeaker(memberRoles, settings, history);
  if (p.forceRoleId) {
    const forced = memberRoles.find((r) => r.id === p.forceRoleId);
    if (forced) role = forced;
  }

  // 自动接话模式下限制同一角色连续发言条数（仅对群聊生效）
  const maxConsecutive = Math.max(1, Math.min(20, settings.groupMaxConsecutive ?? 1));
  if (memberRoles.length > 1 && countConsecutiveByRole(history, role.name) >= maxConsecutive) {
    const idx = memberRoles.findIndex((r) => r.id === role.id);
    role = memberRoles[(idx + 1) % memberRoles.length] || role;
  }
  const cfg = resolveRoleModel(role, settings) as ModelConfig;
  const selfRole = resolveActiveSelfRole(settings, 'group', p.chatId);
  const obs = getObserverConfig('group', p.chatId);
  const worldBook = obs.freezeMemory ? '' : resolveWorldBook('group', p.chatId, settings);
  const messages = buildGroupMessages(
    role,
    memberRoles.map((r) => r.name),
    history.slice(-24),
    role.affinity,
    selfRole,
    worldBook,
    '（继续这段群聊：以你自己的身份自然接话，可以回应他人观点、提出新话题或提问，避免重复已说过的内容。）',
    obs.freezeMemory,
    p.chatId,
    false,
    '' // 续写无用户本轮原文：保持未提及零 token
  );

  const streamId = `${p.chatId}:${role.id}`;
  let seq = 0;
  const emitChunk = (content: string, done: boolean, error: string, reasoning = '') => {
    seq += 1;
    sendStreamChunk(streamId, { content, reasoning, done, error, seq });
  };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120000);
  registerStream(p.chatId, controller);
  sendStreamStart(streamId, role.id, role.name);
  try {
    let full = '';
    let tokens = 0;
    let usedPrompt = 0;
    let usedCompletion = 0;
    let reasoning: string | undefined;
    let pendingRequestIds: string[] = [];
    const usageCtx: UsageContext = { category: 'group_chat', conversation_id: p.chatId, role_id: role.id };
      // Anthropic 不支持流式，或能力探针判定该模型不支持流式 → 回退到非流式
      if (cfg.provider === 'anthropic' || cfg.provider === 'anthropic-compatible' || cfg.supportsStream === false) {
        await enqueueAndWait(cfg.id, cfg.qps, '群聊续写');
        const res = await queryAI(cfg, messages, 1024, undefined, usageCtx);
        pendingRequestIds = res.requestIds || [];
        if (res.error) {
          // 模型回复错误：不进聊天框、不进记忆；用气泡通知用户
          notifyModelError(res.error, role.name);
          emitChunk('', true, res.error.message);
          return { ok: false, roleId: role.id, roleName: role.name, error: res.error.message };
        }
        full = res.content;
        usedPrompt = res.promptTokens;
        usedCompletion = res.completionTokens;
        tokens = usedPrompt + usedCompletion;
        reasoning = res.reasoning;
        emitChunk(full, true, '', res.reasoning || '');
      } else {
      await enqueueAndWait(cfg.id, cfg.qps, '群聊续写');
      const res = await streamAI(
        cfg,
        messages,
        1024,
        (chunk) => {
          if (chunk.content) full += chunk.content;
          emitChunk(chunk.content || '', chunk.done, '', chunk.reasoning || '');
        },
        controller,
        usageCtx
      );
      pendingRequestIds = res.requestIds || [];
      full = full || res.content;
      usedPrompt = res.promptTokens;
      usedCompletion = res.completionTokens;
      tokens = usedPrompt + usedCompletion;
      reasoning = res.reasoning;
    }
    const aiVisible = p.visibleToGroup !== false;
    const aiToMem = aiVisible && p.toMemory !== false;
    const aiMsg = dm.addMessage({
      chat_type: 'group',
      chat_id: p.chatId,
      sender_type: 'ai',
      sender_name: role.name,
      content: full,
      reasoning,
      image_path: null,
      token_used: tokens,
      timestamp: new Date().toISOString(),
      visibleToGroup: aiVisible,
      toMemory: aiToMem,
      msg_kind: aiVisible ? 'public' : 'private',
      // 自动接话/续聊产生的消息：记 from_auto，供悬浮球按「用户没正盯着该聊天就计入未读」处理
      from_auto: true,
    });
    if (pendingRequestIds.length > 0) {
      bindMessageToUsage(pendingRequestIds, aiMsg.id, { conversation_id: p.chatId, role_id: role.id });
    }
    sendStreamDone(streamId, aiMsg);
    void requestMoodJudge('group', p.chatId, role.id);
    void requestRelationshipAndMoments('group', p.chatId, role.id);
    void triggerSceneImage('group', p.chatId, role.id);
    // 选人回复：本轮结束后请用户选择下一位发言者（取代自动接话循环）
    if (settings.groupSelectReply) {
      broadcast('group:needSpeaker', {
        chatId: p.chatId,
        members: memberRoles.map((r) => ({ id: r.id, name: r.name, avatar: r.avatar_path })),
      });
    }
    return { ok: true, roleId: role.id, roleName: role.name };
    } catch (e: any) {
      const info: ModelErrorInfo = e instanceof ModelApiError
        ? { status: e.status, code: e.code, message: e.message, detail: e.detail }
        : { code: 'exception', message: e?.message || String(e), detail: e?.stack };
      notifyModelError(info, role.name);
      emitChunk('', true, info.message);
      return { ok: false, roleId: role.id, roleName: role.name, error: info.message };
    } finally {
    clearTimeout(timer);
    unregisterStream(p.chatId, controller);
  }
}

// ===== 空闲主动回复 =====
// 用户在线但一段时间无操作时，角色主动发一条贴合语境与心情的消息（不写入用户发言）。
async function handleProactive(p: {
  chatType: string;
  chatId: string;
  extraInstruction?: string; // NHPP 定向回访：附加上下文指令（普通主动消息不传，行为不变）
  /** 'character'：桌宠气泡语句来源，须静默降级 / 不打扰（v3.0.1-beta.9）。 */
  source?: 'character';
  /** 桌宠语句的最小请求间隔（毫秒，方案 A 透传）；普通主动消息不传，行为不变。 */
  targetIntervalMs?: number;
}): Promise<{ ok: boolean; roleId?: string; roleName?: string; content?: string; error?: string }> {
  if (isTutorChatId(p.chatId)) return { ok: false, error: 'tutor_feature_disabled' }; // T03 小念禁用主动消息（统一覆盖经典引擎/NHPP/dispatchProactive/桌宠语句全部来源）
  // 'character' 分支的全部行为差异集中在此开关，普通主动消息路径逐字保持不变。
  const isCharacter = p.source === 'character';
  const settings = dm.getSettings();
  // 桌宠语句是「绑定对话」这一显式授权下的独立功能，不受「空闲主动消息」总开关 /
  // 单聊开关影响；其余来源（NHPP 引擎 / 经典引擎 / 失败重试）保持既有门控不变。
  if (!isCharacter) {
    const globalOn = settings.idleEnabled !== false;
    const perChat = (settings.chatIdleEnabled || {})[`${p.chatType}:${p.chatId}`];
    const chatOn = perChat === undefined ? true : !!perChat;
    if (!globalOn || !chatOn) {
      return { ok: false, error: '主动消息已关闭' };
    }
  }
  const memberRoles = resolveMembers(p.chatType, p.chatId, '');
  if (memberRoles.length === 0) {
    return { ok: false, error: '未找到可回复的角色，请检查角色或群组成员是否存在' };
  }
  try {
    validateModels(memberRoles, settings, p.chatType, p.chatId);
  } catch (e: any) {
    return { ok: false, error: e?.message || String(e) };
  }

  const isGroup = p.chatType === 'group';
  // 群聊：由调度器（导演/轮询）挑「最该开口」的一位；单聊直接用唯一角色
  let role = memberRoles[0];
  if (isGroup) {
    const history = dm.getMessages('group', p.chatId);
    role = await pickNextSpeaker(memberRoles, settings, history);
  }

  const history = dm
    .getMessages(p.chatType, p.chatId)
    .slice(isGroup ? -24 : -16);
  const selfRole = resolveActiveSelfRole(settings, p.chatType, p.chatId);
  // 观察者模式「记忆冻结」：对局内不读取外部世界书
  const obs = isGroup ? getObserverConfig('group', p.chatId) : null;
  const worldBook = obs?.freezeMemory ? '' : resolveWorldBook(p.chatType, p.chatId, settings);
  // 主动发言指令：贴合刚才的对话氛围与「当前心情」，自然开口；不等待用户提问。
  // NHPP 定向回访时 extraInstruction 提供具体回访语境（覆盖默认泛化指令）。
  // 桌宠气泡只放得下一句话：用「短句模式」指令约束模型输出形态。
  // 注意这是**喂给模型的生成指令**，不是给用户看的文案，绝不会被当作兜底显示。
  const CHARACTER_LINE_INSTRUCTION =
    '（桌宠气泡·短句模式）请完全用你所扮演角色的口吻，随口说一句此刻想说的话：' +
    '可以是有趣的碎碎念、撒娇、吐槽、一个小发现，或一句轻轻的问候。只用一句话，' +
    '30 字以内，自然口语，不要加引号、括号说明、动作描写、表情符号或任何前缀。';
  const instruction =
    p.extraInstruction ||
    (isCharacter
      ? CHARACTER_LINE_INSTRUCTION
      : '（主动发起）你注意到用户暂时没有说话。请结合刚才的对话氛围与你当前的【情绪】，' +
        '主动向用户发一条自然、贴合情境的消息：可以延续刚才的话题，也可以自然地开启一个新话题。' +
        '直接说话，不要加任何前缀、括号说明或「用户不在」之类的元描述。');

  const isPrivate = !isGroup && p.chatId.startsWith('obs:');
  const messages = isGroup
    ? buildGroupMessages(
        role,
        memberRoles.map((r) => r.name),
        history,
        role.affinity,
        selfRole,
        worldBook,
        instruction,
        obs?.freezeMemory,
        p.chatId,
        false,
        '' // 主动消息无用户本轮原文：不注入日记回忆
      )
      : buildMessagesForRole(
          role,
          '',
          null,
          history,
          role.affinity,
          selfRole,
          worldBook,
          instruction,
          obs?.freezeMemory,
          isPrivate,
          undefined,
          false,
          p.chatId
      );

  const cfg = resolveChatModel(p.chatType, p.chatId, role, settings) as ModelConfig;
  // v3.0.1-beta.9 P1：桌宠来源**不加**独立 streamId 前缀，源码级论证：
  // ① dispatchProactive 已加 streamControllers busy guard，消除并发（状态竞争的前提不存在）；
  // ② ChatWindow / MiniChat 的 belongs() 用 lastIndexOf(':') 取 sid，加前缀会得到
  //    "character:<chatId>" ≠ chatId → 消息不进列表，直接违反「语句在对话中可见」；
  // ③ sendStreamDone 用 indexOf(':') 取 chatId，加前缀会得到 "character" → 未读 / 通知解析错。
  // 故维持既有 `${chatId}:${roleId}`，靠 onStart 的 doneStreamIds.delete() 支持跨轮复用。
  const streamId = `${p.chatId}:${role.id}`;
  sendStreamStart(streamId, role.id, role.name);
  const controller = new AbortController();
  registerStream(p.chatId, controller);
  try {
    await enqueueAndWait(cfg.id, cfg.qps, '主动消息');
    const res = await queryAI(cfg, messages, 1024, undefined, {
      category: isCharacter ? 'desktop_pet' : 'proactive',
      conversation_id: p.chatId,
      role_id: role.id,
    });
    if (res.error) {
      if (isCharacter) {
        // 桌宠来源静默降级：不弹模型错误气泡、不写失败消息、不广播 failed 横幅，
        // 只发静默清理事件撤掉「正在输入」占位（silent 挡卡片、noMemory 挡自动记忆轮次）。
        sendCharacterSilentDone(streamId);
        return { ok: false, roleId: role.id, roleName: role.name };
      }
      // 模型回复错误：不进聊天框、不进记忆；用气泡通知用户（主动消息无需重发面板，仅移除占位）
      notifyModelError(res.error, role.name);
      // 标记 proactive：前端据此把失败当作「主动消息生成失败」，重试按钮重新触发一条主动消息，
      // 而不是错误地复用用户消息的「重发」路径（主动消息没有用户输入，拿空内容重生成必然失效）。
      sendStreamChunk(streamId, { content: '', done: true, error: res.error.message, seq: 1, proactive: true });
      return { ok: false, roleId: role.id, roleName: role.name, error: res.error.message };
    }
    if (controller.signal.aborted) {
      if (isCharacter) sendCharacterSilentDone(streamId);
      return { ok: false, roleId: role.id, roleName: role.name };
    }
    const aiMsg = dm.addMessage({
      chat_type: p.chatType as any,
      chat_id: p.chatId,
      sender_type: 'ai',
      sender_name: role.name,
      content: res.content,
      reasoning: res.reasoning,
      image_path: null,
      token_used: res.promptTokens + res.completionTokens,
      timestamp: new Date().toISOString(),
      from_proactive: true,
    } as any);
    if (res.requestIds?.length) {
      bindMessageToUsage(res.requestIds, aiMsg.id, { conversation_id: p.chatId, role_id: role.id });
    }
    // silent=true：桌宠语句不弹后台通知卡片（不打扰）；消息本身仍经 stream:done 广播，
    // 主窗 / 小窗会把它加入绑定对话的消息列表，满足「语句在对话中可以看到」。
    sendStreamDone(streamId, aiMsg, isCharacter);
    // 桌宠语句只是角色随口一句，不参与「等你回复」冷却、心情/关系判定与场景配图：
    // 避免额外模型 QPS、避免污染 NHPP 调度状态与剧情节点。
    if (!isCharacter) {
      // 主动消息冷却：记录该聊天等待用户回复（idleCooldownUntilReply 开启时阻止下一条主动消息）
      // v2.3.93：走 tracker.mark，顺带广播 proactive:awaiting → 各窗口立即显示「正在等你回复」提示
      awaitingReplyTracker.mark(`${p.chatType}:${p.chatId}`);
      // v3.0.31：记录到全局行为协调，避免刚发主动消息就紧接着发朋友圈/随机事件。
      recordProactiveMessage(`${p.chatType}:${p.chatId}`);
      void requestMoodJudge(p.chatType, p.chatId, role.id);
      void requestRelationshipAndMoments(p.chatType, p.chatId, role.id);
      void triggerSceneImage(p.chatType, p.chatId, role.id);
    }
    return { ok: true, roleId: role.id, roleName: role.name, content: res.content };
  } catch (e: any) {
    if (isCharacter) {
      // 离线 / 模型未配置 / 调用异常：一律静默降级。不写「⚠️」错误消息、
      // 不报错弹窗，更不使用固定文案兜底冒充模型输出；仅发静默清理事件撤占位。
      sendCharacterSilentDone(streamId);
      return { ok: false, roleId: role.id, roleName: role.name };
    }
    const errMsg = dm.addMessage({
      chat_type: p.chatType as any,
      chat_id: p.chatId,
      sender_type: 'ai',
      sender_name: role.name,
      content: `⚠️ ${e?.message || String(e)}`,
      image_path: null,
      token_used: 0,
      timestamp: new Date().toISOString(),
    });
    sendStreamDone(streamId, errMsg);
    return { ok: false, roleId: role.id, roleName: role.name, error: e?.message || String(e) };
  } finally {
    unregisterStream(p.chatId, controller);
  }
}

// ===== 桌宠互动语句：主进程侧节流 / 并发锁（v3.0.1-beta.9；v3.0.3 改为按角色频率派生）=====
// 渲染层已做最小间隔 + 并发锁；这里是第二道防线，防止桌宠窗重建、多窗口并存或
// 异常重入时绕过渲染层节流，造成未经用户操作的高频模型调用（QPS 风暴）。
//
// v3.0.3：原来的固定 30s 护栏是「60 条/分」的隐形杀手（30s ⇒ 最多 2 条/分）。
// 现改为**按角色频率派生**：
//   - 方案 A（主路径）：渲染层把派生好的 targetIntervalMs 随请求带上来，主进程只兜底；
//   - 方案 B（兜底）：targetIntervalMs 缺失时，主进程自己反查绑定该对话的角色，
//     用它的 speakRate 重新派生（与渲染层共用 src/utils/lineSchedule.ts，绝不漂移）。
/** 各绑定对话上次发起桌宠语句的时间戳（毫秒）。key = `chatType:chatId`。 */
const characterLineLastAt = new Map<string, number>();
/** 桌宠语句全局并发锁：同一时刻只允许一个桌宠语句在途（HC-9 要求保留）。 */
let characterLineInFlight = false;
/** 「间隔无法判定」只告警一次，避免高频刷屏。 */
let characterLineGapWarned = false;

/**
 * 由「绑定对话」反查桌宠角色，并按它的 speakRate 派生护栏间隔（方案 B 兜底）。
 *
 * 为什么需要：渲染层把 targetIntervalMs 带上来是主路径（方案 A），
 * 但万一某个旧版本/异常路径没带，主进程不能退回到"30 秒"这个隐形杀手，
 * 也不能直接放行 —— 故自己再算一次（两端共用同一份 deriveLineSchedule）。
 *
 * @returns 派生出的最小间隔（毫秒）；找不到对应角色时返回 0 表示"无法判定"
 */
function deriveGapFromBoundCharacter(chatType: string, chatId: string): number {
  try {
    const settings = dm.getSettings();
    const list = Array.isArray(settings.desktopCharacters) ? settings.desktopCharacters : [];
    const c = list.find((x) => x.boundChat && x.boundChat.type === chatType && x.boundChat.id === chatId);
    if (!c) return 0;
    return deriveLineSchedule(c.speakRate).intervalMs;
  } catch {
    return 0;
  }
}

/**
 * chats:proactive 统一入口：按 source 分流。
 * 非桌宠来源（NHPP / 经典引擎 / 失败重试）直连 handleProactive，行为逐字不变；
 * 桌宠来源额外套一层最小间隔 + 并发锁，且锁在 finally 中必定释放。
 */
async function dispatchProactive(p: {
  chatType: string;
  chatId: string;
  extraInstruction?: string;
  source?: 'character';
  /**
   * 渲染层派生的最小请求间隔（毫秒，方案 A）。
   * 主进程只把它当"不得高于前端派生值"的上限兜底；缺失时走方案 B（反查角色 speakRate）。
   */
  targetIntervalMs?: number;
}): Promise<{ ok: boolean; roleId?: string; roleName?: string; content?: string; error?: string }> {
  if (p.source !== 'character') return handleProactive(p);
  // v3.0.1-beta.9 P1：与经典 idle（:7306 `if (streamControllers.has(chatId)) continue;`）/
  // NHPP（:7921 `isBusy: (chatId) => streamControllers.has(chatId)`）同口径让路。
  // 桌宠试探频率远高于经典 idle / NHPP，若不检查，registerStream 的 prev.abort()
  // 会中断用户正在进行的 AI 回复；返回 ok:false 走既有静默降级（不弹提示、不写消息、无兜底文案）。
  // 放在节流之前：busy 不应占用最小间隔窗口，下一轮可直接重试。
  if (streamControllers.has(p.chatId)) {
    return { ok: false, error: 'busy' };
  }
  const now = Date.now();
  // 护栏间隔：优先用渲染层带来的派生值（方案 A）；缺失则反查绑定角色自己派生（方案 B）；
  // 两者都拿不到时退回 30s 旧值并告警一次（此时无从判定该角色的真实频率，宁可保守）。
  const carried = Number(p.targetIntervalMs);
  let gap = Number.isFinite(carried) && carried > 0 ? carried : deriveGapFromBoundCharacter(p.chatType, p.chatId);
  if (!(gap > 0)) {
    if (!characterLineGapWarned) {
      characterLineGapWarned = true;
      console.warn('[nianyu] 桌宠语句间隔无法判定，回退 30s 护栏（角色未绑定对话或 speakRate 缺失）');
    }
    gap = 30_000;
  }
  gap = Math.max(LINE_MIN_INTERVAL_MS, Math.round(gap));
  // 节流键按对话维度：同绑一个对话的两个角色共享窗口 ⇒ 天然不会重复弹泡；
  // 不同对话互不影响 ⇒ 快角色不会被慢角色压住。
  const key = `${p.chatType}:${p.chatId}`;
  const lastAt = characterLineLastAt.get(key) ?? 0;
  if (characterLineInFlight || now - lastAt < gap) {
    return { ok: false, error: 'throttled' };
  }
  characterLineInFlight = true;
  characterLineLastAt.set(key, now);
  try {
    return await handleProactive(p);
  } finally {
    characterLineInFlight = false;
  }
}

// ===== 随机事件 =====
// 从模型返回里健壮地抽出第一个 JSON 对象（兼容 ```json 围栏与前后废话）
function parseFirstJson(text: string): any | null {
  if (!text) return null;
  let s = text.trim();
  // 去 ```json ... ``` 围栏
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start === -1 || end === -1 || end < start) return null;
  try {
    return JSON.parse(s.slice(start, end + 1));
  } catch {
    return null;
  }
}

// 从评测模型回复中稳健抽取「质量评分」：优先标准 JSON；失败时用正则兜底硬提取 score/comment。
// 避免模型在 JSON 前后夹带说明文字、或返回非严格 JSON 时整段评分丢失（此前会导致每模型 judgments 为空、前端无结果渲染）。
function extractJudge(text: string): { score: number; comment: string } | null {
  const parsed = parseFirstJson(text);
  let rec: any = null;
  if (parsed) {
    rec = Array.isArray(parsed.scores)
      ? parsed.scores[0]
      : typeof parsed.score !== 'undefined'
        ? parsed
        : null;
  }
  if (rec && typeof rec.score !== 'undefined') {
    return {
      score: Math.max(0, Math.min(100, Number(rec.score) || 0)),
      comment: String(rec.comment || ''),
    };
  }
  // 兜底：从文本硬匹配 "score": 88 / score=88 以及 comment
  const sm = text.match(/["']?score["']?\s*[:=]\s*(\d{1,3})/i);
  if (sm) {
    const score = Math.max(0, Math.min(100, Number(sm[1]) || 0));
    const cm = text.match(/["']?comment["']?\s*[:=]\s*["']([^"']{0,50})["']/i);
    return { score, comment: cm ? cm[1] : '' };
  }
  return null;
}

// 随机事件的主题偏好（快捷调出）：送礼 / 约会 / 日常 / 惊喜 / 争执
const EVENT_THEMES: Record<string, string> = {
  gift: '可以围绕「送礼 / 收到礼物 / 准备惊喜小礼物」展开，让礼物成为情感的载体。',
  date: '可以围绕「约会 / 外出 / 两人独处的浪漫时刻」展开，制造甜蜜氛围。',
  daily: '可以是生活化、轻松有趣的日常小插曲，像普通日子里的一点小波澜。',
  surprise: '可以是一个出人意料、令人心动的小转折，带来新鲜感。',
  quarrel: '可以是一场小小的争执、拌嘴或误会，让情绪有起伏与张力。',
};

async function handleRandomEvent(p: {
  chatType: string;
  chatId: string;
  theme?: string;
  window?: string;
}): Promise<
  | { busy: true; window?: string }
  | {
      roleId: string;
      roleName: string;
      event: string;
      options: { text: string; affinity: number; mood: string }[];
    }
> {
  if (isTutorChatId(p.chatId)) throw new Error('tutor_feature_disabled'); // T03 小念禁用随机事件
  const settings = dm.getSettings();
  const members = resolveMembers(p.chatType, p.chatId, '');
  if (members.length === 0) {
    throw new Error('未找到可生成事件的角色，请检查角色/群组成员是否存在');
  }
  // 同一聊天同时只存在一个随机事件（防止主窗/小窗重复弹出 / 重复点击）
  if (activeEvents.has(p.chatId)) {
    return { busy: true, window: activeEvents.get(p.chatId)?.window || '' };
  }
  activeEvents.set(p.chatId, { window: p.window || '' });
  const releaseTimer = setTimeout(() => activeEvents.delete(p.chatId), 5 * 60 * 1000); // 安全兜底：5 分钟自动释放
  try {
    // 单聊用该角色；群聊随机挑一位成员，让事件视角更多样
    const role = p.chatType === 'group' ? members[Math.floor(Math.random() * members.length)] : members[0];
  // v3.0.32：随机事件内容生成走主动行为模型路由（跟随默认/指定模型 + 降级），不计入聊天 token 消耗
  const cfg = resolveActiveBehaviorModel('randomEvent', role.id);
  if (!cfg) {
    throw new Error('未配置可用的默认模型，无法生成随机事件（请在设置中选定默认模型）');
  }
  const history = dm.getMessages(p.chatType, p.chatId).slice(-(settings.eventHistory ?? 12)); // 事件生成参考的最近对话条数
  const recent = history
    .map((m) => `${m.sender_name}: ${(m.content || '').slice(0, 160)}`)
    .join('\n');
  const themeHint = p.theme && EVENT_THEMES[p.theme] ? EVENT_THEMES[p.theme] : '';
  // 依据好感度与当前心情，让事件偏向「冲突」或「甜蜜」（阈值可由设置调整：eventNegAffinity / eventPosAffinity）
  let bias = '';
  const lowMood = NEG_MOODS.includes(role.mood || '');
  const highMood = POS_MOODS.includes(role.mood || '');
  if (role.affinity < (settings.eventNegAffinity ?? 30) || lowMood) { // 低好感/负面心情 → 事件偏冲突
    bias =
      '当前角色对用户的亲近度偏低或心情不佳，事件可以偏向制造一点小摩擦、拌嘴、试探或情绪低落的小插曲，让角色可能说出带刺、冷淡或委屈的话；选项里应包含能缓和矛盾与加深矛盾的不同走向。';
  } else if (role.affinity > (settings.eventPosAffinity ?? 70) || highMood) { // 高好感/正面心情 → 事件偏甜蜜
    bias =
      '当前角色对用户的亲近度很高或心情很好，事件可以偏向甜蜜、撒娇、心动或浪漫的小插曲；选项里应包含能进一步升温与稍拉开距离的不同走向。';
  } else {
    bias = '事件自然、平衡即可，不刻意偏向甜蜜或冲突。';
  }
  const prompt = [
    `你是角色「${role.name}」。`,
    role.personality ? `性格：${role.personality}。` : '',
    role.background ? `背景：${role.background.slice(0, 200)}。` : '',
    `当前好感度：${role.affinity}/100（数值越高越亲近）。`,
    role.mood ? `当前心情：${role.mood}。` : '',
    `当前对话片段：\n${recent || '（对话刚开始）'}`,
    `请在你们的世界观里，即兴生成一个自然发生、能推动聊天发展的「随机事件 / 小插曲」。${themeHint}`,
    bias,
    `只输出一个 JSON 对象，不要任何额外解释，格式严格如下：`,
    `{ "event": "对事件的一两句生动描述（可包含你的语气）", "options": [ { "text": "用户的某个选择（第一人称或动作）", "affinity": 3, "mood": "撒娇" }, { "text": "另一个选择", "affinity": 0, "mood": "平静" }, { "text": "再一个选择", "affinity": -2, "mood": "生气" } ] }`,
    `options 必须恰好 3 个。affinity 为该选择带来的好感度变化（正数增加、负数减少，范围约 -5 到 +5，需符合选择的性质）。mood 为该选择后角色会进入的心情，只能从以下枚举选一个：${MOODS.join(' / ')}。`,
  ]
    .filter(Boolean)
    .join('\n');

  await enqueueAndWait(cfg.id, cfg.qps, '随机事件');
  const res = await queryAI(
    cfg,
    [
      { role: 'system', content: '你是一个擅长即兴叙事与角色扮演的助手，严格按用户要求的 JSON 格式输出，不要输出 JSON 以外的任何内容。' },
      { role: 'user', content: prompt },
    ],
    settings.eventMaxTokens ?? 700,
    undefined,
    { category: 'other' }
  );
  if (res.content.startsWith('（')) {
    throw new Error(res.content);
  }
  const parsed = parseFirstJson(res.content);
  if (!parsed || typeof parsed.event !== 'string' || !Array.isArray(parsed.options) || parsed.options.length === 0) {
    throw new Error('事件生成结果解析失败，请重试');
  }
  const validMoods: string[] = [...MOODS];
  const options = parsed.options
    .filter((o: any) => o && typeof o.text === 'string')
    .map((o: any) => ({
      text: o.text,
      affinity: Number(o.affinity) || 0,
      mood: validMoods.includes(o.mood) ? o.mood : '平静',
    }))
    .slice(0, 3);
    if (options.length < 2) throw new Error('事件选项不足，请重试');
    return { roleId: role.id, roleName: role.name, event: String(parsed.event), options };
  } catch (e) {
    activeEvents.delete(p.chatId);
    clearTimeout(releaseTimer);
    throw e;
  } finally {
    clearTimeout(releaseTimer);
  }
}

async function handleChooseEvent(p: {
  chatType: string;
  chatId: string;
  roleId: string;
  change: number;
  choiceText: string;
  eventText: string;
  mood?: string;
}): Promise<{ roleId: string; roleName: string; total: number; change: number; mood: string }> {
  if (isTutorChatId(p.chatId)) throw new Error('tutor_feature_disabled'); // T03 小念禁用随机事件
  const role = dm.getRole(p.roleId);
  if (!role) throw new Error('角色不存在');
  // 情绪系统影响好感度：选项自带 affinity 变化
  const total = dm.updateAffinity(p.roleId, p.change, `随机事件：${p.eventText} → ${p.choiceText}`);
  let mood = role.mood || '平静';
  // 事件影响心情程度（0 = 事件只改好感度；>0 = 按所选心情改变角色心情，概率 = eventMoodImpact）
  const impact = dm.getSettings().eventMoodImpact ?? 1;
  if (p.mood && impact > 0 && Math.random() < impact) {
    // 事件选定的心情也走平滑过渡，避免点一下就忽喜忽悲
    const res = applyMoodChange(role, p.mood, dm.getSettings(), { chatType: p.chatType, chatId: p.chatId });
    if (res) mood = res.label;
  }
  logEmotionIfObserver(p.chatType, p.chatId, p.roleId); // 记录对局情绪轨迹（事件也会改变好感/心情）
  // 事件本身 + 用户所选选项写入角色记忆（未选择的选项不写入）。
  // 遵循角色「记忆隔离」：开启（默认）时 chatId=当前聊天（对话间互相独立），关闭则写入角色级共享记忆。
  try {
    const iso = role.memoryIsolation ?? true;
    const memContent = `随机事件：${p.eventText}\n我的选择：${p.choiceText}`;
    dm.addMemory({
      roleId: p.roleId,
      chatId: iso ? p.chatId : undefined,
      content: memContent,
      source: 'auto',
    } as any);
  } catch (e: any) {
    // 记忆写入失败不影响事件选择流程本身
    console.error('[event] 写入事件记忆失败', e?.message || e);
  }
  activeEvents.delete(p.chatId); // 选完即关闭该聊天的事件占用
  // 在聊天中插入系统消息通知好感/情绪变化
  const moodNote = p.mood ? ` · 心情 → ${mood}` : '';
  const affinityNote = p.change !== 0 ? `好感 ${p.change > 0 ? '+' : ''}${p.change}` : '';
  let sysMsg: any = null;
  if (affinityNote || moodNote) {
    sysMsg = {
      chat_type: p.chatType as any,
      chat_id: p.chatId,
      sender_type: 'system',
      sender_name: 'system',
      content: `${role.name} ${affinityNote}${moodNote}（当前好感：${total}）`,
      token_used: 0,
      id: Date.now() + Math.floor(Math.random() * 1000),
      timestamp: new Date().toISOString(),
      image_path: null,
    };
    dm.addMessage(sysMsg as any);
  }
  // 广播选择结果到所有窗口（让另一窗口关闭事件弹窗、显示系统消息）
  broadcast('event:chosen', {
    chatType: p.chatType,
    chatId: p.chatId,
    roleId: p.roleId,
    roleName: role.name,
    total,
    change: p.change,
    mood,
    message: sysMsg,
  });
  return { roleId: role.id, roleName: role.name, total, change: p.change, mood };
}

// ===================== 观察者模式（对局） =====================
// 两套隔离信息流：公屏频道（普通群聊） + 观察者专属私密小窗（id 形如 obs:<groupId>:<roleId>）。
// 私密小窗对话不进公屏、不串流给其他参与者；其记忆写入与情绪影响由独立开关控制。

interface ObserverConfig {
  observerMode: boolean;
  freezeMemory: boolean; // 全局记忆冻结：对局内禁止读取外部历史记忆（含世界书）
  publicWriteMemory: boolean; // 公屏记忆写入：对局公屏对话是否触发 AI 自动记忆；默认 true
  observerNoEmotion: boolean; // 关闭观察者发言的情绪演算（纯旁观）
  privateWriteMemory: boolean; // 私密小窗对话是否写入 AI 长期记忆
  privateAffectsEmotion: boolean; // 私密小窗对话是否影响 AI 情绪/好感
}

// 从私密小窗 chatId 回溯所属对局（群）id
function parseObsGroupId(chatId: string): string | null {
  if (chatId.startsWith('obs:')) {
    const parts = chatId.split(':');
    if (parts.length >= 3) return parts[1]; // obs:<groupId>:<roleId>
  }
  return null;
}




// 取某聊天关联的观察者配置（私密小窗需回溯到所属群）
function getObserverConfig(chatType: string, chatId: string): ObserverConfig {
  const groupId = chatType === 'group' ? chatId : parseObsGroupId(chatId);
  const g = groupId ? dm.getGroup(groupId) : null;
  return {
    observerMode: !!g?.observerMode,
    freezeMemory: !!g?.freezeMemory,
    // 公屏记忆默认允许写入（publicWriteMemory 缺省视为 true）
    publicWriteMemory: g?.publicWriteMemory !== false,
    // 默认纯旁观（observerNoEmotion 缺省视为 true）
    observerNoEmotion: g?.observerNoEmotion !== false,
    privateWriteMemory: !!g?.privateWriteMemory,
    privateAffectsEmotion: !!g?.privateAffectsEmotion,
  };
}

// 对局情绪轨迹日志（仅在对局进行中记录）
const matchEmotionLogs = new Map<
  string,
  { t: string; roleId: string; roleName: string; mood: string; affinity: number }[]
>();

function initialEmotionSnapshot(groupId: string): { t: string; roleId: string; roleName: string; mood: string; affinity: number }[] {
  const g = dm.getGroup(groupId);
  if (!g) return [];
  const now = new Date().toISOString();
  return g.member_ids
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((id) => dm.getRole(id))
    .filter(Boolean)
    .map((r) => ({ t: now, roleId: r!.id, roleName: r!.name, mood: r!.mood || '平静', affinity: r!.affinity }));
}

// 在情绪/好感发生变化时，若所属群处于对局中则记录轨迹
function logEmotionIfObserver(chatType: string, chatId: string, roleId: string): void {
  const groupId = chatType === 'group' ? chatId : parseObsGroupId(chatId);
  if (!groupId) return;
  const g = dm.getGroup(groupId);
  if (!g || !g.observerMode) return;
  if (!matchEmotionLogs.has(groupId)) return; // 仅在对局进行中记录
  const role = dm.getRole(roleId);
  if (!role) return;
  matchEmotionLogs.get(groupId)!.push({
    t: new Date().toISOString(),
    roleId,
    roleName: role.name,
    mood: role.mood || '平静',
    affinity: role.affinity,
  });
}

// 序列化一条消息用于对局日志（标记公屏 / 私密私聊）
function serialMsg(m: ChatMessage) {
  const isPrivate = m.msg_kind === 'private' || m.chat_id.startsWith('obs:');
  return {
    type: isPrivate ? '私密私聊' : '公屏',
    msg_kind: isPrivate ? 'private' : 'public',
    id: m.id,
    sender_type: m.sender_type,
    sender_name: m.sender_name,
    content: m.content,
    reasoning: m.reasoning || '',
    timestamp: m.timestamp,
  };
}

// 结束对局时自动本地归档完整 JSON 日志
async function archiveMatch(groupId: string): Promise<string | null> {
  const g = dm.getGroup(groupId);
  if (!g) return null;
  const members = g.member_ids
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((id) => dm.getRole(id))
    .filter(Boolean) as Role[];
  const emotion = matchEmotionLogs.get(groupId) || initialEmotionSnapshot(groupId);
  const archive = {
    matchId: `match_${groupId}_${Date.now()}`,
    groupId,
    groupName: g.group_name,
    startedAt: emotion[0]?.t || null,
    endedAt: new Date().toISOString(),
    config: {
      freezeMemory: !!g.freezeMemory,
      observerNoEmotion: g.observerNoEmotion !== false,
      privateWriteMemory: !!g.privateWriteMemory,
      privateAffectsEmotion: !!g.privateAffectsEmotion,
    },
    publicLog: dm.getMessages('group', groupId).map(serialMsg),
    privateLog: members
      .map((r) => ({
        roleId: r.id,
        roleName: r.name,
        messages: dm.getMessages('single', `obs:${groupId}:${r.id}`).map(serialMsg),
      }))
      .filter((c) => c.messages.length > 0),
    emotionTrajectory: emotion,
    members: members.map((r) => ({
      roleId: r.id,
      roleName: r.name,
      finalMood: r.mood || '平静',
      finalAffinity: r.affinity,
    })),
  };
  const dir = path.join(dm.dataDirectory, 'matches');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `match_${groupId}_${Date.now()}.json`);
  writeText(file, JSON.stringify(archive, null, 2));
  return file;
}

// 开启/关闭观察者模式（对局）。关闭即结束对局并自动归档。
async function setObserverMode(p: {
  groupId: string;
  on: boolean;
  applyPreset?: boolean;
}): Promise<{ ok: boolean; archivePath?: string }> {
  const g = dm.getGroup(p.groupId);
  if (!g) return { ok: false };
  if (p.on) {
    const patch: Partial<Group> = { observerMode: true };
    // 首次开启或显式套用预设：写入推荐默认值（纯旁观、不写记忆、不影响情绪、不冻结记忆）
    if (g.observerMode !== true || p.applyPreset) {
      patch.freezeMemory = false;
      patch.observerNoEmotion = true;
      patch.privateWriteMemory = false;
      patch.privateAffectsEmotion = false;
    }
    dm.createGroup({ ...g, ...patch });
    matchEmotionLogs.set(p.groupId, initialEmotionSnapshot(p.groupId));
    broadcast('group:observer', { groupId: p.groupId, observerMode: true });
    return { ok: true };
  }
  // 关闭 = 结束对局，自动归档
  const archivePath = await archiveMatch(p.groupId);
  matchEmotionLogs.delete(p.groupId);
  dm.createGroup({ ...g, observerMode: false });
  broadcast('group:observer', { groupId: p.groupId, observerMode: false });
  return { ok: true, archivePath: archivePath || undefined };
}

// 仅更新观察者配置（不开关对局）：记忆冻结 / 纯旁观 / 私密写记忆 / 私密影响情绪
async function setObserverConfig(p: {
  groupId: string;
  patch: Partial<ObserverConfig>;
}): Promise<{ ok: boolean }> {
  const g = dm.getGroup(p.groupId);
  if (!g) return { ok: false };
  dm.createGroup({ ...g, ...p.patch });
  broadcast('group:observer', { groupId: p.groupId, observerMode: !!g.observerMode, config: p.patch });
  return { ok: true };
}

// ===================== 世界书 / 规则 / 记忆 / 插件 =====================

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e6).toString(36)}`;
}

// 从多种 lorebook 形态中抽取条目数组（SillyTavern / NovelAI / 通用）
function extractLoreEntries(raw: any): any[] {
  if (!raw || typeof raw !== 'object') return [];
  if (Array.isArray(raw.entries)) return raw.entries;
  if (raw.entries && typeof raw.entries === 'object') return Object.values(raw.entries);
  if (raw.lorebook && raw.lorebook.entries) {
    const e = raw.lorebook.entries;
    return Array.isArray(e) ? e : Object.values(e);
  }
  return [];
}

// 解析世界书（兼容 SillyTavern/NAI lorebook、通用 JSON、纯文本/Markdown）
function parseWorldBook(content: string, name: string): WorldBook {
  const now = new Date().toISOString();
  const base: WorldBook = {
    id: '',
    name: name || '导入的世界书',
    description: '',
    content: '',
    entries: [],
    created_at: now,
    updated_at: now,
  };
  const text = (content || '').trim();
  if (!text) return base;
  try {
    const raw = JSON.parse(text);
    if (raw && typeof raw === 'object') {
      const entries = extractLoreEntries(raw);
      if (entries.length > 0 || raw.lorebook || raw.worldbook || raw.world_book) {
        base.entries = entries.map((e: any) => ({
          id: uid('wbe'),
          key: Array.isArray(e.keys) ? e.keys.join(', ') : (e.key || ''),
          content: e.content || e.entry || '',
          constant: !!e.constant,
        }));
        if (raw.name) base.name = raw.name;
        if (raw.description) base.description = raw.description;
        else if (raw.lorebook?.name) base.description = raw.lorebook.name;
        return base;
      }
      if (raw.content || raw.text || raw.scenario || raw.world) {
        base.content = raw.content || raw.text || raw.scenario || raw.world || '';
        if (raw.name) base.name = raw.name;
        if (raw.description) base.description = raw.description;
        return base;
      }
    }
  } catch {
    // 非 JSON，按纯文本处理
  }
  base.content = text;
  return base;
}

function parseRule(content: string, name: string): Rule {
  const now = new Date().toISOString();
  let n = name || '导入的规则';
  let c = (content || '').trim();
  try {
    const raw = JSON.parse(c);
    if (raw && typeof raw === 'object') {
      if (raw.content || raw.text) c = raw.content || raw.text;
      if (raw.name) n = raw.name;
    }
  } catch {
    // 纯文本即提示词内容
  }
  return {
    id: '',
    name: n,
    content: c,
    scope: 'character',
    source: 'plugin',
    created_at: now,
    updated_at: now,
  };
}

function buildRoleFromParsed(p: any, nameHint?: string): Role {
  const now = new Date().toISOString();
  return {
    id: uid('role'),
    name: p.name || nameHint || '未命名角色',
    avatar_path: '',
    gender: p.gender || '',
    age: p.age,
    occupation: p.occupation || '',
    short_intro: p.short_intro || '',
    personality: p.personality || '',
    background: p.background || '',
    appearance: p.appearance || '',
    world_setting: p.world_setting || '',
    key_memories: p.key_memories || '',
    rules: p.rules || '',
    example_dialogue: p.example_dialogue || '',
    first_message: p.first_message || '',
    affinity: 50,
    affinity_factor: 1,
    model_config_id: '',
    worldBookId: '',
    ruleIds: [],
    created_at: now,
    updated_at: now,
  };
}

// ===== v2.3.97：快速导入预检的角色卡摘要（纯计算，不写盘）=====
// 内嵌base64 头像超过此大小就不带进预览，避免几十 MB 的 data URL 走 IPC 拖慢弹窗。
const PREVIEW_AVATAR_MAX = 256 * 1024;

/**
 * 把解析结果整理成预检弹窗要展示的角色卡摘要。
 * @param parsed   parseCharacterCard 的产出（字段对齐 Role）
 * @param role     buildRoleFromParsed 的产出（用于取最终 name，回退到文件名）
 * @param pngPath  若是 PNG 角色卡，传原文件绝对路径当头像（**不复制文件**）；否则空串
 * @param avatarB64 JSON 角色卡内嵌的 base64 头像（可能是裸base64 或 data: URL）
 */
function buildRolePreview(
  parsed: any,
  role: Role,
  pngPath: string,
  avatarB64: string
): QuickImportRolePreview {
  const ageText = parsed.age === null || parsed.age === undefined ? '' : String(parsed.age);
  const fields: QuickImportRoleField[] = [];
  // labelKey 复用角色编辑器已有的 i18n 键，10 种语言无需另翻一遍
  if (parsed.gender) fields.push({ labelKey: 'role.gender', value: String(parsed.gender) });
  if (ageText) fields.push({ labelKey: 'role.age', value: ageText });
  if (parsed.occupation) fields.push({ labelKey: 'role.occupation', value: String(parsed.occupation) });
  if (parsed.appearance) fields.push({ labelKey: 'role.appearance', value: String(parsed.appearance).slice(0, 40) });
  if (parsed.world_setting) {
    fields.push({ labelKey: 'role.worldSetting', value: String(parsed.world_setting).slice(0, 40) });
  }
  if (parsed.personality) fields.push({ labelKey: 'role.personality', value: String(parsed.personality).slice(0, 40) });

  let avatarDataUrl: string | undefined;
  if (!pngPath && typeof avatarB64 === 'string' && avatarB64 && avatarB64.length <= PREVIEW_AVATAR_MAX) {
    avatarDataUrl = avatarB64.startsWith('data:')
      ? avatarB64
      : `data:image/png;base64,${avatarB64.replace(/^data:image\/\w+;base64,/, '')}`;
  }

  const rawSummary = String(parsed.short_intro || parsed.personality || parsed.background || '');
  return {
    name: role.name,
    avatarPath: pngPath || undefined,
    avatarDataUrl,
    summary: rawSummary.slice(0, 100),
    fields,
  };
}

function normalizePluginTool(t: any): PluginTool {
  return {
    name: String(t?.name || 'tool'),
    description: String(t?.description || ''),
    method: t?.method === 'POST' ? 'POST' : 'GET',
    url: String(t?.url || ''),
    headers: t?.headers && typeof t.headers === 'object' ? t.headers : undefined,
    bodyTemplate: t?.bodyTemplate ? String(t.bodyTemplate) : undefined,
    paramName: t?.paramName ? String(t.paramName) : undefined,
  };
}

// 取所有「已启用且带提示词片段」的插件上下文，作为系统提示注入 AI 回复
function getEnabledPluginContext(): string {
  const plugins = dm
    .listPlugins()
    .filter((p) => p.enabled && p.promptSegments && p.promptSegments.length);
  if (!plugins.length) return '';
  return plugins.map((p) => `【插件「${p.name}」】\n${p.promptSegments!.join('\n')}`).join('\n\n');
}

// ===== v2.3.97：快速导入「内容识别」的纯函数（无副作用）=====
// `importPluginLogic` 里内联的 kind 判断被提取到这里，供两条链路共用：
//   ① 真正导入（import:dropFiles / plugin:import）—— 识别后**继续**建库；
//   ② 预检（import:previewFiles）—— **只识别，不建库**。
//
// ⚠️ 为什么不直接调 importPluginLogic 做预检：它在走通世界书/角色/规则任一分支时
// 都会额外 `dm.savePlugin(...)` 建一条 Plugin 记录（见下方三处），也就是「看一眼预览
// 就会往库里塞一堆 Plugin 记录」。故这里只抽出**判定 kind 的那一段**，绝不碰 dm。
type ImportDetect =
  | { kind: 'plugin'; form: 'nianyu' | 'openai' }
  | { kind: 'worldbook' }
  | { kind: 'role' }
  | { kind: 'rule' };

// 判定一份**已反序列化的 JSON** 会被 importPluginLogic 归到哪一类。
// 判定顺序必须与 importPluginLogic 完全一致（插件 → 世界书 → 角色 → 规则兜底），
// 否则预检显示的类型会和真正导入的结果不符。
function detectImportContent(raw: any): ImportDetect {
  // 念语原生插件清单
  if (raw && typeof raw === 'object' && (raw.tools || raw.promptSegments || raw.source === 'tool' || raw.jsEntry)) {
    return { kind: 'plugin', form: 'nianyu' };
  }
  // OpenAI 插件清单 ai-plugin.json
  if (raw && typeof raw === 'object' && raw.name_for_model && (raw.description_for_model || raw.api?.url)) {
    return { kind: 'plugin', form: 'openai' };
  }
  if (raw && typeof raw === 'object') {
    const ent = extractLoreEntries(raw);
    if (ent.length > 0 || raw.lorebook || raw.worldbook || raw.world_book) return { kind: 'worldbook' };
    const d = raw.data && typeof raw.data === 'object' ? raw.data : raw;
    const isRole =
      d.name || d.char_name || d.character_name || d.title || d.description || d.char_persona || d.personality || d.first_mes;
    if (isRole) return { kind: 'role' };
  }
  // 兜底：提示词规则（纯文本也走这里）
  return { kind: 'rule' };
}

// 单次快速导入的文件数上限（import:dropFiles 与 import:previewFiles 共用同一个常量）
const QUICK_IMPORT_MAX_FILES = 20;
// 可被快速导入的扩展名白名单（PNG 另按文件头识别）
const QUICK_IMPORT_TEXT_EXTS = ['json', 'txt', 'md', 'yaml', 'yml', 'card', 'chara', 'text', 'lorebook'];

// 把一段文本安全地反序列化为 JSON；失败返回 null（纯文本规则走 null 分支）
function tryParseJson(text: string): any {
  try {
    return JSON.parse((text || '').trim());
  } catch {
    return null;
  }
}

// 插件导入：自动识别为外部插件清单 / 世界书 / 角色预设包 / 提示词规则包
// 统一落为声明式 Plugin 记录（兼容 SillyTavern / NovelAI / OpenAI ai-plugin.json / 念语原生清单）。
// 安全约束：默认不执行任何 JS；只有 settings.pluginAllowJs 为真且插件带 jsEntry 时才在受限上下文加载。
async function importPluginLogic(
  content: string,
  name: string
): Promise<{ kind: 'worldbook' | 'rule' | 'role' | 'plugin'; id: string; name: string }> {
  const text = (content || '').trim();
  const raw = tryParseJson(text);
  // v2.3.97：kind 判定改为调用纯函数 detectImportContent（预检链路复用同一份逻辑）。
  // 下面的建库动作一字未改，仍是「识别 + 落库」在同一个函数里。
  const detected = detectImportContent(raw);

  // 念语原生插件清单：直接采用声明的 Plugin 结构
  if (detected.kind === 'plugin' && detected.form === 'nianyu') {
    const plugin: Plugin = {
      id: uid('plugin'),
      name: String(raw.name || name || '导入的插件'),
      description: String(raw.description || ''),
      version: raw.version ? String(raw.version) : undefined,
      author: raw.author ? String(raw.author) : undefined,
      source: 'tool',
      tools: Array.isArray(raw.tools) ? raw.tools.map(normalizePluginTool) : [],
      promptSegments: Array.isArray(raw.promptSegments) ? raw.promptSegments.map(String) : [],
      jsEntry: raw.jsEntry ? String(raw.jsEntry) : undefined,
      enabled: true,
      created_at: new Date().toISOString(),
    };
    dm.savePlugin(plugin);
    return { kind: 'plugin', id: plugin.id, name: plugin.name };
  }

  // OpenAI 插件清单 ai-plugin.json
  if (detected.kind === 'plugin') {
    const plugin: Plugin = {
      id: uid('plugin'),
      name: String(raw.name_for_human || raw.name_for_model || name || 'OpenAI 插件'),
      description: String(raw.description_for_human || ''),
      version: typeof raw.version === 'string' ? raw.version : undefined,
      author: undefined,
      source: 'tool',
      tools: raw.api?.url
        ? [
            {
              name: String(raw.name_for_model),
              description: String(raw.description_for_model || ''),
              method: 'GET',
              url: String(raw.api.url),
              paramName: 'q',
            },
          ]
        : [],
      promptSegments: raw.description_for_model ? [String(raw.description_for_model)] : [],
      jsEntry: undefined,
      enabled: true,
      created_at: new Date().toISOString(),
    };
    dm.savePlugin(plugin);
    return { kind: 'plugin', id: plugin.id, name: plugin.name };
  }

  // 其余走原有世界书/角色/规则识别
  if (detected.kind === 'worldbook') {
    const wb = parseWorldBook(content, name || '导入的世界书');
    wb.id = uid('wb');
    dm.saveWorldBook(wb);
    const plugin: Plugin = {
      id: uid('plugin'),
      name: wb.name,
      description: '导入的世界书',
      source: 'worldbook',
      worldBookId: wb.id,
      enabled: true,
      created_at: new Date().toISOString(),
    };
    dm.savePlugin(plugin);
    return { kind: 'worldbook', id: wb.id, name: wb.name };
  }
  if (detected.kind === 'role') {
    const parsed = parseCharacterCard(raw);
    const role = buildRoleFromParsed(parsed, name);
    dm.createRole(role);
    const plugin: Plugin = {
      id: uid('plugin'),
      name: role.name,
      description: '导入的角色卡',
      source: 'role',
      roleId: role.id,
      enabled: true,
      created_at: new Date().toISOString(),
    };
    dm.savePlugin(plugin);
    return { kind: 'role', id: role.id, name: role.name };
  }
  const rule = parseRule(content, name || '导入的规则');
  rule.id = uid('rule');
  dm.saveRule(rule);
  const plugin: Plugin = {
    id: uid('plugin'),
    name: rule.name,
    description: '导入的提示词规则',
    source: 'rule',
    ruleId: rule.id,
    enabled: true,
    created_at: new Date().toISOString(),
  };
  dm.savePlugin(plugin);
  return { kind: 'rule', id: rule.id, name: rule.name };
}

// ===== v3.0.30：狗头军师完整插件初始化 =====
// 1. 幂等种入内置 Plugin（不覆盖用户启停/配置）；2. 注册 4 个静态白名单本地工具处理器；
// 3. 首次启动时用内置 SKILL.md 的核心原则与路由表生成 2 份种子知识，使知识检索开箱即用。
const goutouWorkflowHistory = createWorkflowHistory();

function seedBuiltinPlugins(): void {
  for (const seed of BUILTIN_PLUGIN_SEEDS) {
    const existing = dm.getPlugin(seed.id);
    if (!existing) {
      dm.savePlugin({
        id: seed.id,
        name: seed.name,
        description: seed.description,
        version: seed.version,
        author: seed.author,
        source: seed.source,
        tools: seed.tools,
        capabilities: seed.capabilities,
        config: seed.config,
        enabled: seed.enabled,
        created_at: new Date().toISOString(),
      });
    } else {
      // 只补齐缺失声明，绝不覆盖用户 enabled / config
      const patch: Record<string, unknown> = {};
      if (!Array.isArray(existing.tools) || existing.tools.length === 0) patch.tools = seed.tools;
      if (!existing.capabilities) patch.capabilities = seed.capabilities;
      if (!existing.config) patch.config = seed.config;
      if (Object.keys(patch).length) dm.updatePlugin(seed.id, patch);
    }
  }
  // 同步 settings.goutouPlugin.enabled 与插件记录（以 plugin.enabled 为准）
  const plugin = dm.getPlugin(GOUTOUJUNSHI_PLUGIN_ID);
  const cfg = dm.getSettings().goutouPlugin || {};
  if (plugin && cfg.enabled !== plugin.enabled) {
    dm.saveSettings({ goutouPlugin: { ...cfg, enabled: plugin.enabled } });
  }
}

function seedGoutouStarterKnowledge(): void {
  const docs = listKnowledgeDocs('global');
  if (docs.length > 0) return;
  const md = GOUTOUJUNSHI_MARKDOWN;
  const coreStart = md.indexOf('## 核心原则');
  const coreEnd = md.indexOf('## 首次使用与紧急例外');
  const routeStart = md.indexOf('## 按需加载');
  const routeEnd = md.indexOf('## 经典社交体系的使用边界');
  if (coreStart >= 0 && coreEnd > coreStart) {
    importKnowledge(md.slice(coreStart, coreEnd), '内置：核心原则.md', 'global');
  }
  if (routeStart >= 0 && routeEnd > routeStart) {
    importKnowledge(md.slice(routeStart, routeEnd), '内置：按需加载路由表.md', 'global');
  }
}

function initGoutouPlugin(): void {
  seedBuiltinPlugins();
  registerGoutouToolHandlers({
    getSettings: () => dm.getSettings(),
    getWorkflowStatus: () => {
      const last = goutouWorkflowHistory.last();
      return last ? formatWorkflowSummary(last) : '狗头军师工作流尚未执行（当前空闲）';
    },
  });
  seedGoutouStarterKnowledge();
}

/** 工作流步骤复用同一套插件工具链（权限/参数/诊断/调用记录一致） */
async function runGoutouWorkflow(query: string, mode: 'auto' | 'manual' = 'auto') {
  const allSettings = dm.getSettings();
  const cfg = allSettings.goutouPlugin || {};
  const scope = normalizeKnowledgeScope(cfg.scope || 'global');
  const callTool = async (toolName: string, args: Record<string, unknown> = {}): Promise<string> =>
    callPluginToolByFullName(
      `plugin__${GOUTOUJUNSHI_PLUGIN_ID}__${toolName}`,
      JSON.stringify(args),
      { getPlugins: () => dm.listPlugins(), getPolicy: () => dm.getSettings() }
    );
  const run = createWorkflowRun(query, scope, mode);
  // 模型选择复用现有模型路由：显式 modelId 命中已启用模型时使用，否则跟随系统默认
  const wantedModel = cfg.modelId
    ? allSettings.models.find((m) => m.id === cfg.modelId && m.enabled !== false)
    : undefined;
  run.modelId = wantedModel?.id || allSettings.defaultModel;
  run.modelName = wantedModel?.name || '跟随系统默认模型';
  const result = await runWorkflow(run, {
    knowledgeEnabled: cfg.knowledgeEnabled !== false,
    toolsEnabled: cfg.tools !== undefined,
    topK: cfg.topK || 3,
    knowledgeSearch: async (q, topK) => callTool('knowledge_search', { query: q, topK: topK || cfg.topK || 3 }),
    profileGet: async () => callTool('profile_get', {}),
    now: () => new Date().toISOString(),
  });
  return goutouWorkflowHistory.push(result);
}

// AI 自动提炼记忆 / 手动总结记忆 共用核心：取最近对话，让模型总结 durable 事实，去重后写入记忆。
// 不含「自动开关 enableAutoMemory」「per-chat 长记忆开关 longMemory」「主动消息开关 idleWriteMemory」判定（那些是自动路径专属门控），
// 但观察者模式写入开关对两种路径都生效。受默认模型 QPS 限速约束。
// AI 自动提炼记忆（10 轮自动）：受 全局 enableAutoMemory + per-chat longMemory 双开关 + 主动消息开关门控；
// 每累计 10 条用户消息轮数（autoMemRoundCount）触发一次提炼并归零，未满则仅累加计数、不提炼。
const AUTO_MEM_ROUNDS = 10;
async function extractMemories(chatType: string, chatId: string): Promise<number> {
  if (isTutorChatId(chatId)) return 0; // T03 小念禁用自动记忆提炼
  const settings = dm.getSettings();
  if (!settings.enableAutoMemory) return 0;
  const key = chatKeyOf(chatType, chatId);
  // per-chat 长记忆开关：未开启长记忆的聊天不做任何自动提炼（关闭=从零开始）
  if (!settings.longMemory?.[key]) return 0;
  const hist0 = dm.getMessages(chatType, chatId);
  if (hist0.length > 0 && hist0[hist0.length - 1].from_proactive && !settings.idleWriteMemory) {
    return 0;
  }
  // 累计用户消息轮数，满 AUTO_MEM_ROUNDS 才提炼（主动消息触发的轮次不计入）
  const next = (settings.autoMemRoundCount?.[key] || 0) + 1;
  if (next < AUTO_MEM_ROUNDS) {
    const counters = { ...(settings.autoMemRoundCount || {}), [key]: next };
    dm.saveSettings({ autoMemRoundCount: counters });
    return 0;
  }
  // 满 10 轮：归零并提炼
  const counters2 = { ...(settings.autoMemRoundCount || {}), [key]: 0 };
  dm.saveSettings({ autoMemRoundCount: counters2 });
  return doExtractMemories(chatType, chatId);
}

async function doExtractMemories(chatType: string, chatId: string): Promise<number> {
  const settings = dm.getSettings();
  // 观察者私密小窗：受「写入长期记忆」开关控制（默认不写入）
  if (chatId.startsWith('obs:')) {
    const obs = getObserverConfig(chatType, chatId);
    if (!obs.privateWriteMemory) return 0;
  }
  // 观察者模式公屏：受「公屏记忆写入」开关控制（默认开启），关闭则不提炼记忆
  if (chatType === 'group') {
    const obs = getObserverConfig('group', chatId);
    if (obs.observerMode && !obs.publicWriteMemory) return 0;
  }
  const history = dm.getMessages(chatType, chatId);
  // v2.3.101：消息总结游标 —— 记录本聊天已总结到的最新消息 id。若无新消息（最新消息 id 未超过游标），
  // 直接返回 -1、不再重复调用 AI，避免每次手动/自动总结都对同一批消息重新提炼。
  // 放在最前：「无新消息」优先于模型/角色/权限判定（即便未配模型，无新消息也应如实回「没有新的可总结内容」）。
  const chatKey = chatKeyOf(chatType, chatId);
  const lastMsgId = history.length > 0 ? history[history.length - 1].id : undefined;
  const cursor = settings.lastSummarizedMsgId?.[chatKey] ?? 0;
  if (lastMsgId !== undefined && lastMsgId <= cursor) return -1;
  if (history.length < 2) return 0;
  let roleId: string | undefined;
  if (chatType === 'single') {
    roleId = dm.resolveSingleRoleId(chatType, chatId);
  } else {
    const lastAi = [...history].reverse().find((m) => m.sender_type === 'ai');
    roleId = lastAi ? dm.getRoleByName(lastAi.sender_name)?.id : undefined;
  }
  if (!roleId) return -3;
  const role = dm.getRole(roleId);
  const iso = role?.memoryIsolation ?? true;
  // 记忆隔离：仅与该聊天/角色级共享记忆去重，避免不同聊天的记忆互相抑制
  const existing = dm.listMemories(roleId, iso ? chatId : undefined).map((m) => m.content.trim());
  // 图片消息（生图结果/用户发图）不送入自动记忆提炼：AI 不会自动总结或保存图片记忆，仅可手动保存
  // 群聊中标记为「不进入记忆」的消息也跳过（前提是消息全群可见）
  const convo = history
    .slice(-14)
    .filter((m) => !(m.images && m.images.length) && !m.image_path)
    .filter((m) => m.toMemory !== false)
    .map((m) => `${m.sender_name}: ${m.content || ''}`)
    .join('\n');
  // v2.3.94 需求 5：记忆提炼此前取裸 cfg，绕过 effectiveModel → 全局采样参数不生效。
  // 改用 getDefaultModelConfig（内部已套 effectiveModel），与「翻译」等保持同一口径。
  // 注意 role 在上面已判过 `if (!roleId) return 0`，但 role 本身可能查不到，
  // 故此处只在 role 存在时才追加角色模型兜底，避免把 undefined 传进 resolveRoleModel。
  const cfg = getDefaultModelConfig(settings) || (role ? resolveRoleModel(role, settings) : undefined);
  if (!cfg) return -3; // 无可用模型 → 归为「无法总结」，与「无新消息(-1)」区分，避免误导
  // v2.3.36：总结记忆提示词可配置（settings.memorySummarizePrompt，AI 自动提炼与手动总结两条路径共用此函数）。
  // 支持 {existing_memories} / {recent_dialogue} 占位符；两者都未写时，把输入数据（已有记忆 + 最近对话）固定追加到提示词末尾。
  const tpl = (settings.memorySummarizePrompt || '').trim() || DEFAULT_MEMORY_SUMMARIZE_PROMPT;
  const existingBlock = existing.length ? existing.join('\n') : '（无）';
  let prompt: string;
  if (
    tpl.includes(MEMORY_SUMMARIZE_EXISTING_PLACEHOLDER) ||
    tpl.includes(MEMORY_SUMMARIZE_DIALOGUE_PLACEHOLDER)
  ) {
    prompt = tpl
      .split(MEMORY_SUMMARIZE_EXISTING_PLACEHOLDER).join(existingBlock)
      .split(MEMORY_SUMMARIZE_DIALOGUE_PLACEHOLDER).join(convo);
  } else {
    prompt = `${tpl}\n\n## 输入数据\n【已存在的记忆（其中的要点不要重复输出）】\n${existingBlock}\n\n【最近对话】\n${convo}`;
  }
  // 消息总结游标已在函数上方（history 之后）判定；此处直接进入提炼。
  try {
    await enqueueAndWait(cfg.id, cfg.qps, '记忆提炼');
    const res = await queryAI(cfg, [{ role: 'system', content: prompt }], 1500, undefined, { category: 'memory' });
    const lines = (res.content || '')
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .filter((l) => !existing.includes(l))
      .slice(0, 6);
    let n = 0;
    // 关联「触发本轮对话的用户消息」+「AI 回复」，任一被撤回/删除时都会联动清理该记忆
    const lastUserMsg = [...history].reverse().find((m) => m.sender_type === 'user');
    const userMsgId = lastUserMsg ? lastUserMsg.id : undefined;
    const sourceMsgIds = [lastMsgId, userMsgId].filter((x): x is number => x !== undefined);
    for (const l of lines) {
      dm.addMemory({ roleId, chatId: iso ? chatId : undefined, content: l, source: 'auto', sourceMsgIds } as any);
      n += 1;
    }
    // 成功总结到最新消息后推进游标（即使本次无新增记忆——确有新消息但被去重/无要点——也推进，
    // 以免下次重复对同一批消息调用 AI）。用与 autoMemRoundCount 相同的浅合并落盘方式。
    if (lastMsgId !== undefined) {
      const cursors = { ...(settings.lastSummarizedMsgId || {}), [chatKey]: lastMsgId };
      dm.saveSettings({ lastSummarizedMsgId: cursors });
    }
    return n;
  } catch (e) {
    console.error('记忆提炼失败', e);
    return -2;
  }
}

// 安全发送：窗口不存在或已销毁时静默跳过，杜绝 "Object has been destroyed"
function safeSend(
  win: BrowserWindow | null | undefined,
  channel: string,
  payload?: unknown
): void {
  try {
    if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
  } catch (e) {
    // 极端竞态下仍可能抛错，静默吞掉避免触发 uncaughtException 弹窗
    console.warn('[nianyu] safeSend skip:', channel, (e as Error)?.message);
  }
}

// 广播到所有窗口（主窗 + 快捷小窗）
function broadcast(channel: string, payload: unknown): void {
  try {
    for (const w of BrowserWindow.getAllWindows()) {
      if (!w.isDestroyed()) w.webContents.send(channel, payload);
    }
  } catch (e) {
    console.warn('[nianyu] broadcast skip:', channel, (e as Error)?.message);
  }
}

// 请求队列（v2.3.46）：注入广播函数与模型信息提供器；队列变化实时推送前端贴边排队面板
initQueueBroadcaster(broadcast);
initQueueInfoProvider((key: string) => {
  const s = dm.getSettings();
  const m = s.models.find((x) => x.id === key);
  return { name: m?.name || key, qps: m?.qps };
});

// 模型回复错误：记录到错误日志 + 自动诊断原因/解决方案 + 广播给前端非模态气泡。
// 错误信息不进入聊天框、不写入记忆；用软件当前设置的语言告诉用户「发生了什么、该怎么办」。
function notifyModelError(err: ModelErrorInfo, roleName?: string): void {
  // v3.0.28：状态码 + 服务商 detail 联合诊断；detail 优先于状态码。
  const diag = diagnoseProviderError({
    status: err.status,
    code: err.code,
    message: err.message,
    detail: err.detail,
  });
  dm.logError('model', `[${err.code}] ${err.message}`, err.detail, {
    kind: diag.kind,
    source: diag.source,
  });
  const settings = dm.getSettings();
  const lang: 'zh' | 'en' = settings.lang === 'en' ? 'en' : 'zh';
  broadcast('app:modelError', {
    code: err.code,
    message: err.message,
    detail: err.detail,
    status: diag.status,
    cause: diag.cause[lang],
    solution: diag.solution[lang],
    diagnosis: {
      kind: diag.kind,
      source: diag.source,
      status: diag.status,
      signals: diag.signals,
      what: diag.what[lang],
      why: diag.why[lang],
      action: diag.action[lang],
      recovery: diag.recovery[lang],
    },
    lang,
    roleName,
  });
}

// ===== v3.0.27 生视频进度抑制与统一落盘 =====
/** 用户已关闭的进度卡（终止态）：只抑制 UI / 悬浮球，不取消后台生成。 */
const dismissedVideoKeys = new Set<string>();
/** 当前仍在生成的任务 key；用于 dismiss 后判断是否仍需在球上恢复常态。 */
const activeVideoKeys = new Set<string>();

/** 悬浮球进度统一出口：已关闭的卡片不再重建球进度。 */
function reportBallVideoProgress(key: string, percent: number, statusText?: string): void {
  if (dismissedVideoKeys.has(key)) {
    if (percent === -1 && activeVideoKeys.size === 0) sendBallVideoProgress(-1);
    return;
  }
  sendBallVideoProgress(percent, statusText);
}

/**
 * b64 / url 双解析落盘（P0-VID-1）：generateVideo 明确支持 b64 返回，
 * 旧消费方只取 url 会让 b64-only 供应商必然失败。文件名只影响本地路径。
 */
async function writeVideoBinary(result: { b64?: string; url?: string }, nameBase: string): Promise<string | null> {
  const b64 = typeof result?.b64 === 'string' ? result.b64.trim() : '';
  if (b64) {
    try {
      const raw = /^data:[^;,]+;base64,/i.test(b64) ? b64.replace(/^data:[^;,]+;base64,/i, '') : b64;
      const buf = Buffer.from(raw, 'base64');
      if (buf.length > 0) {
        const dest = path.join(dm.imagesDir, `${nameBase}${VIDEO_EXT}`);
        writeBinary(dest, buf);
        return dest;
      }
    } catch (e) {
      console.error('[nianyu] 解析 b64 视频失败', e);
    }
  }
  const url = typeof result?.url === 'string' ? result.url.trim() : '';
  if (url) {
    try {
      const resp = await fetch(url);
      const buf = Buffer.from(await resp.arrayBuffer());
      if (buf.length > 0) {
        const dest = path.join(dm.imagesDir, `${nameBase}${VIDEO_EXT}`);
        writeBinary(dest, buf);
        return dest;
      }
    } catch (e) {
      console.error('下载生视频失败', e);
    }
  }
  return null;
}

// ===== 生视频后台任务 =====
// 非阻塞执行：校验配置 → 调用 generateVideo（内部含任务式轮询）→ 下载到本地 → 写 AI 视频消息。
// 全程广播 video:progress（0~100 进度）与 video:done（成功携带 imagePath / 失败携带 error）。
async function runVideoGenJob(
  chatType: string,
  chatId: string,
  prompt: string,
  refDataUrl?: string,
  opts?: VideoGenerateOptions
): Promise<void> {
  const taskKey = videoTaskKey({ chatType, chatId, prompt });
  activeVideoKeys.add(taskKey);
  try {
    const settings = dm.getSettings();
    const vg = settings.videoGen;
    if (!vg || !vg.enabled || !vg.baseUrl || !vg.apiKey) {
      throw new Error('未配置生视频 API，请在设置中开启「生视频」并填写独立的 Base URL 与 API Key');
    }
    const normalized = normalizeVideoOptions(opts, vg);
    broadcast('video:progress', { chatType, chatId, prompt, percent: 0, status: 'queued' });
    reportBallVideoProgress(taskKey, 0, 'queued'); // 悬浮球显示轮巡进度（仅显示）
    const result = await generateVideo(
      { baseUrl: vg.baseUrl, apiKey: vg.apiKey },
      prompt,
      vg.model || '',
      normalized.size,
      String(normalized.duration),
      refDataUrl ? [refDataUrl] : undefined,
      (percent, status) => {
        broadcast('video:progress', { chatType, chatId, prompt, percent, status: status || 'generating' });
        reportBallVideoProgress(taskKey, percent, status);
      }
    );
    // b64-only 供应商也落盘；文件名只取安全化后的基名，聊天消息标题不受影响。
    const videoPath = await writeVideoBinary(result, normalized.fileNameBase);
    if (!videoPath) throw new Error('生视频失败：未获取到视频数据');
    const aiName =
      chatType === 'single'
        ? dm.getRole(dm.resolveSingleRoleId(chatType, chatId))?.name || 'AI'
        : dm.getGroup(chatId)?.group_name || 'AI';
    const aiMsg = dm.addMessage({
      chat_type: chatType as any,
      chat_id: chatId,
      sender_type: 'ai',
      sender_name: aiName,
      content: '',
      image_path: videoPath,
      token_used: 0,
      timestamp: new Date().toISOString(),
      genPrompt: prompt,
    });
    broadcast('stream:user', aiMsg);
    broadcast('video:done', {
      chatType, chatId, prompt, ok: true, imagePath: videoPath,
      warn: normalized.warnings.length ? normalized.warnings : undefined,
    });
    pushMediaUnread(chatType, chatId, aiName, 'video'); // 主窗不可见/未盯该聊天则补未读
    // 桌面提示：视频已生成完成，点击卡片跳回该视频所在的聊天
    const lang1 = dm.getSettings().lang === 'en' ? 'en' : 'zh';
    showNotifyCard({
      chatType,
      chatId,
      roleName: aiName,
      name: aiName,
      content: lang1 === 'en' ? 'Video generated' : '视频已生成完成',
    });
  } catch (e: any) {
    console.error('[nianyu] 生视频失败', e?.message || e);
    broadcast('video:done', { chatType, chatId, prompt, ok: false, error: e?.message || String(e) });
  } finally {
    activeVideoKeys.delete(taskKey);
    reportBallVideoProgress(taskKey, -1); // 生成结束（成功/失败）：悬浮球图标恢复常态
  }
}

// 朋友圈视频生成后台任务：进度走全局气泡（key: moments|<roleId>|<prompt>），完成写入 moment.videos
async function runMomentVideoJob(roleId: string, momentId: number, prompt: string): Promise<void> {
  const s = dm.getSettings();
  const vg = s.videoGen;
  if (!s.momentsVideoEnabled || !vg || !vg.enabled || !vg.baseUrl || !vg.apiKey) return;
  // v2.3.88：取角色名供三态提醒展示（取不到时回退 'AI'，与既有卡片文案口径一致）
  const roleName = dm.getRole(roleId)?.name || 'AI';
  const taskKey = videoTaskKey({ chatType: 'moments', chatId: roleId, prompt });
  activeVideoKeys.add(taskKey);
  try {
    // v2.3.88：配视频三态提醒。started 在真正调用生视频接口**之前**发；
    // 开关 / 配置校验已在上方 return，故走到这里即代表「真的要开始生成了」。
    emitMomentMediaStatus('started', 'video', roleId, roleName);
    broadcast('video:progress', { chatType: 'moments', chatId: roleId, prompt, percent: 0, status: 'queued' });
    reportBallVideoProgress(taskKey, 0, 'queued'); // 悬浮球显示轮巡进度（仅显示）
    // P2：朋友圈仍用全局配置，不接本次 opts；b64 兼容性由 writeVideoBinary 顺带修复。
    const result = await generateVideo(
      { baseUrl: vg.baseUrl, apiKey: vg.apiKey },
      prompt,
      vg.model || '',
      vg.size || '1280x720',
      vg.duration || '5',
      undefined,
      (percent, status) => {
        broadcast('video:progress', { chatType: 'moments', chatId: roleId, prompt, percent, status: status || 'generating' });
        reportBallVideoProgress(taskKey, percent, status);
      }
    );
    const videoPath = await writeVideoBinary(
      result,
      `moment_${Date.now()}_${Math.floor(Math.random() * 1e6)}`
    );
    if (videoPath) {
      const m = dm.listMoments(roleId, true).find((x) => x.id === momentId);
      if (m) dm.updateMoment(momentId, { videos: [...(m.videos || []), videoPath] });
      broadcast('moments:changed', { roleId });
      // v2.3.88：原先此处直接调 showNotifyCard（且硬编码中英双语、只在双窗隐藏时才弹）。
      // 现统一改走 emitMomentMediaStatus —— 它内部同样投递 showNotifyCard，但
      //   ① 文案走 i18n（不再硬编码）；② 补上「窗口可见但用户不在朋友圈页」时 force 弹卡片这一档；
      //   ③ 同时广播 momentMedia:status，让朋友圈页内的用户能收到站内 Toast。
      // ⚠️ 必须**替换**而非叠加调用，否则同一次成功会弹两张卡片（双弹）。
      emitMomentMediaStatus('success', 'video', roleId, roleName);
      broadcast('video:done', { chatType: 'moments', chatId: roleId, prompt, ok: true, imagePath: videoPath });
    } else {
      // v2.3.88：未取到视频数据也算失败，补一次 failed 提醒（此前这一档完全静默）
      emitMomentMediaStatus('failed', 'video', roleId, roleName, MOMENT_MEDIA_ERR_NO_VIDEO[getAppLang()]);
      broadcast('video:done', { chatType: 'moments', chatId: roleId, prompt, ok: false, error: '生视频失败：未获取到视频数据' });
    }
  } catch (e: any) {
    console.error('[nianyu] 朋友圈视频失败', e?.message || e);
    // v2.3.88：异常路径补 failed 提醒（此前只 console.error + 广播，用户无从得知）
    emitMomentMediaStatus('failed', 'video', roleId, roleName, e?.message || String(e));
    broadcast('video:done', { chatType: 'moments', chatId: roleId, prompt, ok: false, error: e?.message || String(e) });
  } finally {
    activeVideoKeys.delete(taskKey);
    reportBallVideoProgress(taskKey, -1); // 生成结束（成功/失败）：悬浮球图标恢复常态
  }
}

// ===== 自动接话：单驱动器 =====
// 同一聊天同一时刻只允许一个窗口驱动 groupContinue 循环。
// 其余窗口收到 driver 广播后仅同步显示状态（按钮/轮数），不驱动循环。
const autoChatDrivers = new Map<string, number>(); // chatId -> webContents.id

// ===== 群成员编辑：单窗口锁 =====
// 同一群组同一时刻只允许一个窗口打开编辑器，其余窗口尝试时会被拒绝并提示。
const groupEditorLocks = new Map<string, number>(); // groupId -> webContents.id

function clearAutoChatDriverByWindow(windowId: number, reason: 'closed' | 'lost'): void {
  for (const [chatId, driverId] of autoChatDrivers.entries()) {
    if (driverId === windowId) {
      autoChatDrivers.delete(chatId);
      broadcast('chat:autoChat:driver', { chatId, action: 'stop', reason });
    }
  }
}

function clearGroupEditorLockByWindow(windowId: number): void {
  for (const [groupId, ownerId] of groupEditorLocks.entries()) {
    if (ownerId === windowId) {
      groupEditorLocks.delete(groupId);
      broadcast('chat:groupEditor:state', { groupId, action: 'closed', ownerId: windowId });
    }
  }
}

function sendStreamChunk(
  streamId: string,
  chunk: { content: string; done: boolean; error: string; reasoning?: string; seq?: number; proactive?: boolean }
): void {
  broadcast('stream:chunk', { streamId, ...chunk });
}

function sendStreamStart(streamId: string, roleId: string, roleName: string): void {
  broadcast('stream:start', { streamId, roleId, roleName });
}

/**
 * 桌宠来源失败 / 中断时的静默清理广播。
 * 撤掉聊天窗可能残留的「正在输入」占位；silent 挡渲染端通知卡片，noMemory 挡
 * onDone 尾部的 maybeAutoMemory()（失败没有新增消息，不该让自动记忆轮次计数 +1）。
 */
function sendCharacterSilentDone(streamId: string): void {
  broadcast('stream:done', { streamId, message: null, silent: true, noMemory: true });
}

function sendStreamDone(streamId: string, message: ChatMessage, silent = false): void {
  // silent 随载荷透传：渲染端 onDone 据此跳过 notifyCard（主进程侧只挡住 showNotifyCard 一路，
  // 渲染端还有 api.notifyCard → notify:card → showNotifyCard 的互补路径，必须同时挡）。
  // 其余调用方不传 silent → 载荷为 false，行为逐字不变。
  broadcast('stream:done', { streamId, message, silent });
  // 悬浮球未读同步：主窗隐藏时，把本次 AI 回复计入未读并实时广播给悬浮球
  try {
    const idx = streamId.indexOf(':');
    const chatId = idx >= 0 ? streamId.slice(0, idx) : streamId;
    const roleId = idx >= 0 ? streamId.slice(idx + 1) : '';
    const chatType = dm.getGroup(chatId) ? 'group' : 'single';
    const role = dm.getRole(roleId) || (chatType === 'single' ? dm.getRole(chatId) : undefined);
    const avatar = role?.avatar_path || '';
    // 未读计入规则统一为「类 IM」：仅用户正盯着该聊天本身时不计，其余（含手动回复 / 主动消息 / 群聊自动接话）均计入，
    // 详见 electron/floatingBall.ts 的 pushUnread。
    pushUnread(chatType, chatId, message.sender_name, message.content, avatar);
    // 后台消息提醒卡片：主窗/小窗均隐藏时由 showNotifyCard 内部判断并弹出；
    // 与渲染端 onDone 触发的 notifyCard 互补，覆盖当前未挂载聊天的场景（避免卡片消失）。
    // v3.0.40：主动消息也不再 force 弹卡片/响提示音，统一受「双窗隐藏」门控；
    // 内容去重防抖仍由 showNotifyCard 内部负责，避免与渲染端重复弹同一张卡。
    if (message.sender_type === 'ai' && message.content) {
      const name =
        chatType === 'group'
          ? ((dm.getGroup(chatId)?.group_name as string) || chatId)
          : ((role?.name as string) || chatId);
      // silent（桌宠语句）：消息仍入库并可在对话里查看，但不弹后台桌面通知卡片（不打扰）。
      if (!silent) {
        showNotifyCard({ chatType, chatId, name, roleName: message.sender_name, content: message.content });
      }
    }
  } catch {
    /* 未读统计/通知卡片失败时静默，不影响消息下发 */
  }
}

// ===== v3.0.18 日记 AI：留言 / 总结（复用既有模型队列，不新建 AI 管线）=====
function broadcastDiaryChanged(payload: { diaryId: string; kind: 'comments' | 'summary' | 'entry' }): void {
  broadcast('diary:changed', payload);
}

// ===== v3.0.24 日记通知：只走 showNotifyCard 单一通道（首行 silent return 是唯一静默闸门）=====
const DIARY_TITLE_TRUNC = 24;
const DIARY_REPLY_SUMMARY_MAX = 120;

function diaryRoleName(roleId: string): string {
  return String(dm.getRole(roleId)?.name || roleId);
}

function notifyDiaryEvent(
  kind: 'comment' | 'reply',
  diary: DiaryEntry,
  roleId: string,
  text: string,
  commentId = ''
): void {
  const lang = getAppLang();
  const titleTrunc = String(diary.title || diary.date || '').slice(0, DIARY_TITLE_TRUNC);
  const roleName = diaryRoleName(roleId);
  const label = translate(
    lang,
    kind === 'comment' ? 'notify.diaryNewComment' : 'notify.diaryNewReply',
    { title: titleTrunc, role: roleName }
  );
  const summary = String(text || '').replace(/\s+/g, ' ').slice(0, DIARY_REPLY_SUMMARY_MAX);
  // 与新消息同级——仅在双窗隐藏（后台运行）时弹卡片并响 notification 提示音；
  // 静默由 showNotifyCard 首行统一拦截。
  showNotifyCard({
    label,
    roleName,
    content: `《${titleTrunc}》· ${roleName}：${summary}`,
    chatType: 'diary',
    chatId: diary.id,
    name: diary.title || diary.date || '',
    diaryId: diary.id,
    commentId,
    soundPath: null,
  });
}

// ===== v3.0.22 日记归属兼容迁移（三个触发点共用一个入口）=====
/** 有效自我身份 id 列表；内部哨兵不是身份，不参与判定。 */
function diaryValidIds(): string[] {
  return (dm.getSettings().selfRoles || [])
    .map((r) => r.id)
    .filter((id): id is string => typeof id === 'string' && id.length > 0 && id !== DIARY_LEGACY_SENTINEL);
}

/** 执行幂等迁移；broadcast=true 时仅在真有变更时下发 diary:changed。 */
function migrateDiarySelfRoles(broadcastChange: boolean): DiaryMigrationResult {
  const result = diaryStore.migrateLegacySelfRoles(
    diaryValidIds(),
    String(dm.getSettings().currentSelfRoleId || '')
  );
  if (broadcastChange && (result.migratedDiaries > 0 || result.migratedSummaries > 0)) {
    broadcastDiaryChanged({ diaryId: '', kind: 'entry' });
  }
  return result;
}

/** 新建日记的硬门控：缺失 / 哨兵 / 无效 id 一律拒绝，不回退 current 也不回退哨兵。 */
function assertDiaryCreateSelfRole(requested: string | undefined): string {
  const id = String(requested || '');
  if (!id || id === DIARY_LEGACY_SENTINEL || !diaryValidIds().includes(id)) {
    const e = new Error(`${DIARY_ERROR_NO_SELF_ROLE}: 请先创建一个身份，再写日记`) as Error & { code?: string };
    e.code = DIARY_ERROR_NO_SELF_ROLE;
    throw e;
  }
  return id;
}

async function callDiaryAI(role: Role, system: string, userPrompt: string, label: string): Promise<string> {
  const settings = dm.getSettings();
  const cfg = resolveRoleModel(role, settings) || getDefaultModelConfig(settings);
  if (!cfg) throw new Error('E_DIARY_NO_MODEL');
  await enqueueAndWait(cfg.id, cfg.qps, label);
  const res = await queryAI(cfg, [
    { role: 'system', content: system },
    { role: 'user', content: userPrompt },
  ], 800, undefined, { category: 'other', role_id: role.id });
  if (res.error) throw new Error(res.error.message || 'E_DIARY_AI_ERROR');
  return (res.content || '').trim();
}

/**
 * 为可见角色生成留言。名单外角色恒 0 条；tone='skip' 视为合法不留言。
 * force=true 为用户显式手动重生成：旧顶层留言及整串 replies 先软撤，不受一人物一留言锁约束。
 */
async function generateDiaryComments(
  diaryId: string,
  roleIds?: string[],
  options: { force?: boolean; scheduleKind?: 'normal' | 'nhpp' | 'manual' } = {}
): Promise<DiaryAiResult> {
  const d = diaryStore.getDiary(diaryId);
  if (!d) return makeDiaryAiResult([], [], 'ERROR');
  if (!shouldGenerateComments(d)) return makeDiaryAiResult([], [], 'NO_VISIBLE_ROLE');
  const roles = dm.listRoles();
  const plan = planDiaryAiWork(
    d,
    roles.map((r) => ({ id: r.id, affinity: r.affinity, mood: r.mood })),
    roleIds
  );
  const generated: string[] = [];
  // tone='skip' 是合法「本次不留言」：不调用模型，但要回报给 UI 显示。
  const skipped: string[] = roles
    .filter((r) => canRoleAccessDiary(d, r.id) &&
      (!roleIds || roleIds.length === 0 || roleIds.includes(r.id)) &&
      classifyDiaryCommentTone(r.affinity, r.mood || '平静') === 'skip')
    .map((r) => r.id);
  if (plan.length === 0) return makeDiaryAiResult([], skipped, 'NO_VISIBLE_ROLE');
  if (options.force === true) {
    for (const item of plan) diaryStore.revokeThreadForRole(diaryId, item.roleId);
  }
  let reason: DiaryAiResult['reason'];
  for (const item of plan) {
    // 自动/排程路径受一人物一留言硬锁；force 路径已先软撤旧串，可新建。
    if (!options.force && diaryStore.commentLocked(diaryId, item.roleId)) {
      skipped.push(item.roleId);
      continue;
    }
    const role = dm.getRole(item.roleId);
    if (!role) {
      skipped.push(item.roleId);
      continue;
    }
    try {
      const system = `${buildSystemPrompt(role)}\n\n${item.suffix}`;
      const prompt = `日记标题：${d.title || '（无标题）'}\n日期：${d.date}\n正文：${d.content}`;
      const text = await callDiaryAI(role, system, prompt, '日记留言');
      if (!text) {
        skipped.push(role.id);
        continue;
      }
      const commentId = `dc_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e6).toString(36)}`;
      diaryStore.addComment(diaryId, {
        id: commentId,
        roleId: role.id,
        text,
        tone: item.tone,
        affinityAt: item.affinity,
        moodAt: item.mood,
        revoked: false,
        created_at: new Date().toISOString(),
        replies: [],
        scheduleKind: options.scheduleKind || (options.force === true ? 'manual' : 'normal'),
        awaitingUserReply: true,
      });
      generated.push(role.id);
      // force 重生成后对应 pending 任务已作废；这里再兜底一次，避免随后排程重复生成。
      if (options.force === true) {
        diaryStore.dropTasksForRole(diaryId, role.id, ['pending', 'due']);
        clearDiaryNhppsForRole(diaryId, role.id);
      }
      notifyDiaryEvent('comment', d, role.id, text, commentId);
    } catch (e) {
      console.error('[diary] 生成留言失败', e);
      skipped.push(role.id);
      reason = String(e).includes('NO_MODEL') ? 'NO_MODEL' : 'ERROR';
    }
  }
  broadcastDiaryChanged({ diaryId, kind: 'comments' });
  return makeDiaryAiResult(generated, skipped, generated.length > 0 ? undefined : reason);
}

/** 总结只产出独立 diary_summaries 产物；游标 sourceUpdatedAt 决定后续是否可引用。 */
async function summarizeDiary(diaryId: string, roleIds?: string[]): Promise<DiaryAiResult> {
  const d = diaryStore.getDiary(diaryId);
  if (!d) return makeDiaryAiResult([], [], 'ERROR');
  if (d.allowAi !== true) return makeDiaryAiResult([], [], 'AI_DISABLED');
  const targets = (roleIds && roleIds.length > 0 ? roleIds : d.visibleRoleIds)
    .filter((id) => d.visibleRoleIds.includes(id));
  if (targets.length === 0) return makeDiaryAiResult([], [], 'NO_VISIBLE_ROLE');
  // 重新总结：只软删该角色旧摘要，绝不触碰留言 / 回复（v3.0.25 正交约定）。
  diaryStore.revokeSummariesForRoles(diaryId, targets);
  const generated: string[] = [];
  const skipped: string[] = [];
  let reason: DiaryAiResult['reason'];
  for (const roleId of targets) {
    const role = dm.getRole(roleId);
    if (!role) {
      skipped.push(roleId);
      continue;
    }
    try {
      // v3.0.27：纯摘要——不再调用 buildSystemPrompt(role)，不给人设与元指令。
      const system = DIARY_SUMMARY_SYSTEM_PROMPT;
      const prompt = buildDiarySummaryUserPrompt(d);
      const rawText = await callDiaryAI(role, system, prompt, '日记总结');
      const text = sanitizeSummaryText(rawText);
      if (!text) {
        skipped.push(roleId);
        continue;
      }
      diaryStore.addSummary({
        id: `ds_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e6).toString(36)}`,
        diaryId,
        roleId,
        selfRoleId: d.selfRoleId,
        visibleRoleIdsSnapshot: [...d.visibleRoleIds],
        text,
        sourceUpdatedAt: summarySourceStamp(d),
        revoked: false,
        created_at: new Date().toISOString(),
      });
      generated.push(roleId);
    } catch (e) {
      console.error('[diary] 总结失败', e);
      skipped.push(roleId);
      reason = String(e).includes('NO_MODEL') ? 'NO_MODEL' : 'ERROR';
    }
  }
  broadcastDiaryChanged({ diaryId, kind: 'summary' });
  return makeDiaryAiResult(generated, skipped, generated.length > 0 ? undefined : reason);
}

// ===== v3.0.24 留言回复：事件驱动，每轮 AI 回复只能由用户新回复触发 =====
interface DiaryReplyResult {
  ok: boolean;
  reply?: DiaryCommentReply;
  error?: string;
}

function newDiaryReplyId(prefix: 'du' | 'da'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e6).toString(36)}`;
}

/**
 * P0 用户本次回复原文 + P1 整串历史 + P2 顶层留言 + P3 门控产物 + P4/P5 单聊背景。
 * 回复 prompt 绝不拼接 diary.content；P3 只经 buildDiaryContextBlock 注入并裁剪。
 */
async function generateDiaryReply(diaryId: string, commentId: string): Promise<DiaryReplyResult> {
  const d = diaryStore.getDiary(diaryId);
  if (!d) return { ok: false, error: '日记不存在' };
  const c = diaryStore.getComment(diaryId, commentId);
  if (!c || c.revoked) return { ok: false, error: '留言已被撤销' };
  if (!canRoleAccessDiary(d, c.roleId) || !diaryValidIds().includes(d.selfRoleId)) {
    return { ok: false, error: '该人物当前不可见或身份不匹配' };
  }
  const role = dm.getRole(c.roleId);
  if (!role) return { ok: false, error: '角色不存在' };
  const thread = (c.replies || []).filter((r) => !r.revoked && typeof r.text === 'string' && r.text.trim());
  const lastUser = [...thread].reverse().find((r) => r.author === 'user');
  if (!lastUser) return { ok: false, error: '尚无用户新回复' };
  const settings = dm.getSettings();
  const cfg = resolveRoleModel(role, settings) || getDefaultModelConfig(settings);
  const artifactBlock = buildDiaryContextBlock(role.id, d.selfRoleId).slice(0, 2000);
  // system 内注入经门控的 P3；user 侧不再重复注入（去重）。
  const system = `${buildSystemPrompt(role, undefined, undefined, d.selfRoleId, artifactBlock)}\n\n请以该角色口吻，针对用户刚刚的回复作答，1–3 句，记得聊天里说过的事。`;
  const context = buildDiaryReplyContext({
    roleId: role.id,
    roleName: role.name,
    userText: lastUser.text,
    thread,
    topText: c.text,
    artifactBlock: '',
    chatMessages: dm.getMessages('single', role.id) || [],
    historyCap: effectiveHistoryCap(cfg, false),
  });
  const prompt = `${context}\n\n请记得聊天里说过的事，针对用户刚才的回复作答，以角色口吻，1–3 句。`;
  try {
    const text = await callDiaryAI(role, system, prompt, '日记留言回复');
    if (!text) throw new Error('AI 返回为空');
    const reply: DiaryCommentReply = {
      id: newDiaryReplyId('da'),
      author: 'ai',
      text,
      roleId: role.id,
      created_at: new Date().toISOString(),
    };
    diaryStore.addReply(commentId, reply);
    diaryStore.setAwaiting(commentId, true);
    broadcastDiaryChanged({ diaryId, kind: 'comments' });
    notifyDiaryEvent('reply', d, role.id, text, commentId);
    return { ok: true, reply };
  } catch (e) {
    // 失败不吞：等待态复位允许重试；不通知、不自动连发。
    diaryStore.setAwaiting(commentId, true);
    dm.logError('model', `日记留言回复失败：${(e as Error)?.message || String(e)}`);
    return { ok: false, error: (e as Error)?.message || '回复生成失败' };
  }
}

/** 用户回复事件入口：先落 user reply，再立即驱动一轮 AI 回复（不进任何排程）。 */
async function addDiaryUserReply(diaryId: string, commentId: string, rawText: string): Promise<DiaryReplyResult> {
  const d = diaryStore.getDiary(diaryId);
  if (!d) return { ok: false, error: '日记不存在' };
  const c = diaryStore.getComment(diaryId, commentId);
  if (!c || c.revoked) return { ok: false, error: '留言已被撤销' };
  if (!canRoleAccessDiary(d, c.roleId) || !diaryValidIds().includes(d.selfRoleId)) {
    return { ok: false, error: '该人物当前不可见或身份不匹配' };
  }
  const text = String(rawText || '').trim().slice(0, 2000);
  if (!text) return { ok: false, error: '回复内容不能为空' };
  // v3.0.25：重试不再 append——上一条生成失败遗留的 user reply 先软撤（审计痕迹保留）。
  diaryStore.revokePendingUserReply(commentId);
  const reply: DiaryCommentReply = {
    id: newDiaryReplyId('du'),
    author: 'user',
    text,
    roleId: '',
    created_at: new Date().toISOString(),
  };
  diaryStore.addReply(commentId, reply);
  diaryStore.setAwaiting(commentId, false); // 生成中：UI 禁用输入框；完成后重新置 true
  broadcastDiaryChanged({ diaryId, kind: 'comments' });
  return generateDiaryReply(diaryId, commentId);
}

/** 保存后自动留言 / 自动总结：有配置角色交给排程器，无配置角色保留 v3.0.23 立即生成。 */
function scheduleDiaryAi(d: DiaryEntry, contentUnchanged = false): void {
  const scheduler = getDiaryCommentScheduler();
  let legacyRoles: string[] = [];
  try {
    legacyRoles = scheduler.onDiarySaved(d);
  } catch (e) {
    console.error('[diary] 排程失败，回退立即生成', e);
    legacyRoles = (d.visibleRoleIds || []).slice();
  }
  if (shouldGenerateComments(d) && legacyRoles.length > 0) {
    void generateDiaryComments(d.id, legacyRoles).catch((e) => console.error('[diary] 自动留言失败', e));
  }
  // v3.0.25：缺省视为开启（老用户无字段也生效），仅显式 false 关闭；未变更的日记不重复总结。
  if (!contentUnchanged && shouldSummarize(d, true, dm.getSettings().diaryAutoSummarize !== false)) {
    void summarizeDiary(d.id).catch((e) => console.error('[diary] 自动总结失败', e));
  }
}

// ---------- IPC 注册 ----------
function registerIPC(): void {
  ipcMain.handle('roles:list', () => dm.listRoles());
  ipcMain.handle('roles:get', (_e, id) => dm.getRole(id));
  ipcMain.handle('roles:save', (_e, role: Role) => {
    // 小念人物卡设定不可编辑：仅内置内容刷新（seedBuiltinContent → dm.createRole）可更新，
    // 任何来自渲染层的保存请求一律静默拒绝，防止修改人设/世界书绑定/参数。
    if (isTutorRoleId(role?.id)) {
      console.warn('[builtin] IPC roles:save 拒绝修改内置教学助手「小念」设定', role?.id);
      return;
    }
    dm.createRole(role);
  });
  ipcMain.handle('roles:delete', (_e, id) => {
    // T01：内置人物卡受保护——结构化拒绝（不 throw），前端按 error 映射 roles.deleteProtected 提示。
    if (isProtectedRoleId(id)) {
      console.warn('[builtin] IPC roles:delete 拒绝删除内置人物卡', id);
      return { ok: false, error: 'protected' };
    }
    dm.deleteRole(id);
    abOnRoleDeleted(id);
    return { ok: true };
  });
  ipcMain.handle('roles:aiComplete', async (_e, basic, modelId) => {
    const settings = dm.getSettings();
    // v2.3.94 需求 5：此前取裸 cfg，绕过 effectiveModel → 全局采样参数不生效。
    const picked = settings.models.find((m) => m.id === modelId && m.enabled);
    const cfg = picked ? effectiveModel(picked, settings) : getDefaultModelConfig(settings);
    if (!cfg) return '（请先在设置-模型管理中添加并启用一个模型配置）';
    await enqueueAndWait(cfg.id, cfg.qps, '角色卡补全');
    return aiCompleteRole(cfg, basic, { category: 'other' });
  });

  // v3.0.31 多行为主动调度：判定日志 / 状态摘要（调试与设置页使用）
  ipcMain.handle('behavior:logs', (_e, p?: { behavior?: 'scene_image' | 'moment' | 'random_event'; limit?: number }) =>
    getBehaviorLogs(p));
  ipcMain.handle('behavior:status', () => getBehaviorStatus());
  ipcMain.handle('chats:list', () => dm.getChatList());
  ipcMain.handle('chats:messages', (_e, type, id) => dm.getMessages(type, id));
  ipcMain.handle('chats:send', async (_e, p) => handleSend(p));
  ipcMain.handle('chats:sendUser', async (_e, p) => handleSendUser(p));
  ipcMain.handle('chats:sendAI', async (_e, p) => handleSendAI(p));
  ipcMain.handle('chats:stream', async (_e, p) => handleStream(p));
  // 请求限速（QPS）状态查询：前端据此做"X 秒后自动发送"预排队 UI
  ipcMain.handle('chats:rateInfo', async (_e, modelId: string) => {
    const settings = dm.getSettings();
    const cfg = settings.models.find((m) => m.id === modelId);
    const qps = cfg?.qps;
    const wait = rateWaitMs(modelId);
    return { enabled: !!(qps && qps > 0), limit: qps || 0, waitMs: wait };
  });
  // ===== 请求队列（v2.3.46）：贴边排队面板数据源 =====
  ipcMain.handle('queue:snapshot', () => queueSnapshotPayload());
  ipcMain.handle('queue:reorder', (_e, key: string, orderedIds: string[]) => ({
    ok: reorderQueue(String(key || ''), Array.isArray(orderedIds) ? orderedIds.map(String) : []),
  }));
  // 取当前聊天参与限速的代表模型 id（单聊=角色模型；群聊=默认模型），供前端预排队 UI 使用
  ipcMain.handle('chats:activeModel', (_e, chatType: string, chatId: string) => {
    const settings = dm.getSettings();
    if (chatType === 'single') {
      const role = dm.getRole(dm.resolveSingleRoleId(chatType, chatId));
      // v2.3.41：聊天级模型覆盖也参与限速代表模型判定
      if (role) return resolveChatModel(chatType, chatId, role, settings)?.id || '';
      return '';
    }
    return settings.models.find((m) => m.id === settings.defaultModel && m.enabled)?.id || '';
  });
  // v3.0.1-beta.4：当前聊天**能否看图**（前端在用户发图时给出提示）。
  // 判定口径与发送链路完全一致（见 generateAIResponses）：设了识图模型 → 能看；
  // 否则看当前模型自身 supportsImages。两者都不满足 → 图片会被降级成纯文本占位，
  // 模型看不见图片内容（此前前端完全无感知，用户只会觉得「模型在瞎编」）。
  ipcMain.handle('chats:visionCapable', (_e, chatType: string, chatId: string) => {
    const settings = dm.getSettings();
    if (getVisionModelConfig(settings)) return true;
    let cfg: ModelConfig | undefined;
    if (chatType === 'single') {
      const role = dm.getRole(dm.resolveSingleRoleId(chatType, chatId));
      if (role) cfg = resolveChatModel(chatType, chatId, role, settings);
    } else {
      cfg = settings.models.find((m) => m.id === settings.defaultModel && m.enabled);
    }
    return !!cfg?.supportsImages;
  });
  // 生图 / 生视频提示词 AI 自动补全：调用默认模型，受 QPS 限速约束。
  // 超限速则直接返回 rateLimited（不消耗请求额度），由前端提示「暂时不可用」；成功才 rateMark。
  ipcMain.handle('prompts:autocomplete', async (_e, p: { type: 'image' | 'video'; text: string }) => {
    const settings = dm.getSettings();
    // v2.3.94 需求 5：提示词补全此前取裸 cfg，绕过 effectiveModel → 全局采样参数不生效。
    const cfg = getDefaultModelConfig(settings);
    if (!cfg) return { ok: false, error: '（请先在设置-模型管理中添加并启用一个模型配置）' };
    const wait = rateWaitMs(cfg.id);
    if (wait > 0) return { ok: false, rateLimited: true, waitMs: wait };
    const isVideo = p.type === 'video';
    const sys = isVideo ? AUTOCOMPLETE_SYS_PROMPT_VIDEO : AUTOCOMPLETE_SYS_PROMPT_IMAGE;
    const res = await queryAI(
      cfg,
      [
        { role: 'system', content: sys },
        { role: 'user', content: p.text || '' },
      ],
      AUTOCOMPLETE_MAX_TOKENS,
      undefined,
      { category: 'other' }
    );
    if (res.error) return { ok: false, error: res.error.message };
    rateMark(cfg.id);
    const prompt = (res.content || '').trim();
    if (!prompt) return { ok: false, error: '模型未返回有效提示词' };
    return { ok: true, prompt };
  });
  // 翻译文本（右键菜单"翻译文本"）：未设翻译专用模型则用默认模型
  ipcMain.handle('chats:translate', async (_e, text: string) => {
    const settings = dm.getSettings();
    if (!settings.translationEnabled) return { ok: false, error: 'disabled' };
    try {
      const out = await translateText(String(text || ''), settings);
      return { ok: true, text: out };
    } catch (e: any) {
      return { ok: false, error: e?.message || String(e) };
    }
  });
  // 打断生成：中止某聊天当前进行中的流式，已生成的部分内容仍会落库并 finalize
  ipcMain.handle('chats:interrupt', (_e, chatId: string): { ok: boolean } => {
    abortStreamsForChat(chatId);
    return { ok: true };
  });
  ipcMain.handle('chats:groupContinue', (e, p) => handleGroupContinue(e, p));
  ipcMain.handle('chats:proactive', async (_e, p) => dispatchProactive(p));
  ipcMain.handle('chats:randomEvent', async (_e, p) => handleRandomEvent(p));
  ipcMain.handle('chats:chooseEvent', async (_e, p) => handleChooseEvent(p));
  ipcMain.handle('chats:eventClosed', (_e, p: { chatId: string }) => {
    if (p && p.chatId) activeEvents.delete(p.chatId);
  });
  ipcMain.handle('chats:delete', (_e, type, id) => {
    // 中止该聊天的进行中流式生成，避免孤儿流继续写库产生幽灵会话 / 串台
    abortStreamsForChat(id);
    // v2.3.92：清理该聊天的主动消息冷却/冻结状态，避免删聊天后残留等待态
    // v2.3.93：同样走统一入口；dropTimerState=true → 连计时基准一起删（不留幽灵计时）
    clearAwaitingReply(`${type}:${id}`, 'chat-deleted', true);
    // 群聊删除时一并移除群组记录，避免残留
    if (type === 'group') dm.deleteGroup(id);
    else dm.deleteChat(type, id);
    // v3.0.38：账本软删（归档），模型调用历史保留；不物理删除账本记录。
    if (id) getUsageLedger().archiveConversation(String(id));
  });
  // 复制聊天：1:1 复制消息与卡片，新卡片名加「副本」后缀
  ipcMain.handle('chats:copy', (_e, chatType: string, chatId: string) => dm.copyChat(chatType, chatId));
  // 复制数字人：克隆角色状态 + 记忆参数；includeChats 为 true 时一并复制聊天记录与聊天隔离记忆（chatId 重映射）
  ipcMain.handle('roles:copy', (_e, id: string, includeChats: boolean) => {
    const res = dm.copyRole(id, !!includeChats);
    if (res?.id) abOnRoleCopied(id, res.id); // 深拷贝角色级主动行为配置
    return res;
  });
  // ===== 模型对比（测试窗口，与角色记忆完全无关）=====
  // 同一问题同时发给 ≤3 个模型；返回每模型耗时/token；随后用默认模型对输出质量打分
  // 模型对比：同一问题并发发给 ≤3 个模型；每个模型完成后立即广播 compare:result，
  // 评分完成广播 compare:judged，全部结束广播 compare:done。前端据此为每个窗口独立计时、独立展示。
  ipcMain.handle('compare:start', async (_e, p: { question: string; modelIds: string[]; compareId?: string; judgeModelId?: string }) => {
    const settings = dm.getSettings();
    const ids = (Array.isArray(p?.modelIds) ? p.modelIds : []).slice(0, 3);
    const question = String(p?.question || '').trim();
    const compareId = String(p?.compareId || `cmp_${Date.now()}`);
    if (!question) throw new Error('请输入要对比的问题');
    if (!ids.length) throw new Error('请至少选择一个模型');
    // v2.3.94 需求 5：模型对比此前直接用裸 cfgMap（settings.models 原样），
    // 绕过 effectiveModel → 每个被测模型的全局采样参数不生效。
    // 这里统一套一层 effectiveModel：用户对比时应当看到「这些模型按各自配置跑」的真实表现。
    const cfgMap = new Map(
      settings.models.filter((m) => m.enabled).map((m) => [m.id, effectiveModel(m, settings)])
    );
    const startedAt = Date.now();
    const jobs = ids.map(async (id) => {
      const cfg = cfgMap.get(id);
      const base = { modelId: id, modelName: cfg?.name || id };
      if (!cfg) {
        const r = { ...base, content: '', promptTokens: 0, completionTokens: 0, elapsedMs: 0, error: '模型未启用或不存在' };
        broadcast('compare:result', { compareId, ...r });
        return r;
      }
      await enqueueAndWait(cfg.id, cfg.qps, '对比测试');
      const t0 = Date.now();
      try {
        const res = await queryAI(
          cfg,
          [
            { role: 'system', content: '你是一个 AI 能力测试助手。请直接、完整地回答用户的问题，不要提及测试、对比、评分或任何角色设定。' },
            { role: 'user', content: question },
          ],
          2048,
          undefined,
          { category: 'comparison' }
        );
        if (res.error) {
          const r = { ...base, content: '', promptTokens: 0, completionTokens: 0, elapsedMs: Date.now() - t0, error: res.error.message };
          broadcast('compare:result', { compareId, ...r });
          return r;
        }
        const r = {
          ...base,
          content: res.content,
          promptTokens: res.promptTokens,
          completionTokens: res.completionTokens,
          elapsedMs: Date.now() - t0,
          error: '',
        };
        broadcast('compare:result', { compareId, ...r });
        return r;
      } catch (e: any) {
        const r = { ...base, content: '', promptTokens: 0, completionTokens: 0, elapsedMs: Date.now() - t0, error: e?.message || String(e) };
        broadcast('compare:result', { compareId, ...r });
        return r;
      }
    });
    const results = await Promise.all(jobs);
    // 质量评判：评测模型可由界面临时指定（judgeModelId），否则回退默认模型。
    // 改为「逐模型独立评判」：每个成功输出的模型各自发起一次评判请求，
    // 单个模型的输出报错或单次评判失败都只影响该模型自身，绝不连累其他模型的评分（满足隔离要求）。
    // 若评测模型本身是被测模型之一（互评），则不评判其自身输出。
    const judgments: Record<string, { score: number; comment: string }> = {};
    let judgeError: string | undefined;
    // v2.3.94 需求 5：评判模型回退分支同样绕过 effectiveModel，一并修正。
    const judgeCfg =
      (p.judgeModelId && cfgMap.get(p.judgeModelId)) ||
      getDefaultModelConfig(settings);
    if (judgeCfg) {
      const judgeIsCompared = ids.includes(judgeCfg.id);
      for (let i = 0; i < results.length; i++) {
        const r = results[i];
        if (r.error) continue; // 出错的被测模型不评分（符合预期）
        if (judgeIsCompared && r.modelId === judgeCfg.id) continue; // 互评跳过自评
        // 逐模型独立评分开始：广播「正在评分」事件，前端据此显示横幅，明确评分进行中
        broadcast('compare:judging', { compareId, modelId: r.modelId, modelName: r.modelName });
        await enqueueAndWait(judgeCfg.id, judgeCfg.qps, '对比评分');
        try {
          const res = await queryAI(
            judgeCfg,
            [
              {
                role: 'system',
                content: '你是 AI 输出质量评测员。请从准确度、完整性、逻辑、可读性四方面为下面这一条 AI 回答打分（0-100 整数），并给出不超过 30 字的中文评语。严格只输出 JSON：{"score":88,"comment":"评语"}，不要输出任何其他内容。',
              },
              { role: 'user', content: `【${r.modelName}】\n${(r.content || '').slice(0, 1500)}` },
            ],
            512,
            undefined,
            { category: 'comparison' }
          );
          if (res.error) {
            judgeError = res.error.message;
            dm.logError('model', `对比质量评判失败(${r.modelName})：${res.error.message}`);
            continue; // 仅跳过该模型评分，不阻断其余
          }
          const rec = extractJudge(res.content);
          if (rec) {
            judgments[r.modelId] = rec;
          } else {
            judgeError = '评分结果解析失败（模型未返回合法 JSON）';
            dm.logError('model', `对比质量评判解析失败(${r.modelName})：${res.content.slice(0, 200)}`);
          }
        } catch (e: any) {
          judgeError = e?.message || String(e);
          dm.logError('model', `对比质量评判异常(${r.modelName})：${judgeError}`);
        }
      }
    }
    // 只要至少有一个模型成功评分，就不再展示全局「评分失败」横幅（局部失败已记入错误日志）；
    // 仅当全部未能评分且发生过错误时才保留 judgeError 提示。
    if (Object.keys(judgments).length > 0) judgeError = undefined;
    broadcast('compare:judged', { compareId, judgments, judgeModel: judgeCfg?.name || '', judgeError });
    broadcast('compare:done', { compareId, totalMs: Date.now() - startedAt });
    return { results, judgments, totalMs: Date.now() - startedAt, judgeModel: judgeCfg?.name || '' };
  });
  // 重命名聊天卡片：写入 chat_name 覆盖显示名，不改动角色/群本身
  ipcMain.handle('chats:rename', (_e, chatType: string, chatId: string, name: string) =>
    dm.renameChat(chatType, chatId, name)
  );
  // 解析单聊真实 roleId（普通单聊 / 观察者私密 / 复制出的解绑单聊），前端用于角色缺失判定等
  ipcMain.handle('chats:resolveRole', (_e, chatType: string, chatId: string) =>
    dm.resolveSingleRoleId(chatType, chatId)
  );
  // 自适应故事线：开关 / 查询 / 标记节点 / 列表 / 删除节点
  ipcMain.handle('chats:setStory', (_e, chatType: string, chatId: string, enabled: boolean) => {
    if (isTutorChatId(chatId)) throw new Error('tutor_feature_disabled'); // T03 小念禁用故事线
    const v = dm.setStoryEnabled(chatType, chatId, enabled);
    broadcast('story:changed', { chatType, chatId, enabled });
    return v;
  });
  ipcMain.handle('chats:getStory', (_e, chatType: string, chatId: string) =>
    dm.getStoryEnabled(chatType, chatId)
  );
  ipcMain.handle('chats:addStoryNode', (_e, chatType: string, chatId: string, msgId: number, title: string) => {
    if (isTutorChatId(chatId)) throw new Error('tutor_feature_disabled'); // T03 小念禁用故事线
    return dm.addStoryNode(chatType, chatId, msgId, title);
  });
  ipcMain.handle('chats:listStoryNodes', (_e, chatType: string, chatId: string) =>
    dm.listStoryNodes(chatType, chatId)
  );
  ipcMain.handle('chats:removeStoryNode', (_e, id: number) => dm.removeStoryNode(id));
  // 重命名剧情节点（v2.3.37）
  ipcMain.handle('chats:renameStoryNode', (_e, id: number, title: string) => dm.renameStoryNode(id, title));
  // 从剧情节点分叉新聊天（v2.3.37）：原聊天不动，新聊天含节点及之前的消息与记忆
  ipcMain.handle('chats:forkFromNode', (_e, chatType: string, chatId: string, nodeId: number) => {
    if (isTutorChatId(chatId)) throw new Error('tutor_feature_disabled'); // T03 小念禁用故事线
    const nodes = dm.listStoryNodes(chatType, chatId);
    const node = nodes.find((n) => n.id === nodeId);
    if (!node) throw new Error('story node not found');
    return dm.forkChatFromNode(chatType, chatId, node.msg_id);
  });
  // v2.3.94 需求 1：右键任意消息气泡 →「从此处开启新对话」。
  // 与「从剧情节点分叉」共用同一 db 实现（forkChatFromNode 只依赖 msg_id，本就不需要节点），
  // 差别仅在于：新聊天名用消息摘要而非节点标题；且**强制开启该角色的记忆隔离**，
  // 保证从这条消息往后各写各的，不会与原对话互相污染。
  ipcMain.handle('chats:forkFromMessage', (_e, chatType: string, chatId: string, msgId: number) => {
    const msgs = dm.getMessages(chatType, chatId);
    const m = msgs.find((x) => x.id === msgId);
    if (!m) throw new Error('message not found');
    const forked = dm.forkChatFromMessage(chatType, chatId, msgId);
    // 记忆隔离：角色级 memoryIsolation 默认已是 true；这里再把新聊天的长记忆开关打开，
    // 使「从这里分叉出去的新对话」在语义上就是一条全新的时间线。
    if (chatType === 'single') {
      const key = `single:${forked.chat_id}`;
      dm.saveSettings({ longMemory: { ...(dm.getSettings().longMemory || {}), [key]: true } });
    }
    return forked;
  });
  // 朋友圈动态：新增 / 列表 / 删除 / 到点发布
  ipcMain.handle('moments:add', (_e, roleId: string, content: string, images: string[], scheduledAt?: string | null, selfRoleId?: string) =>
    dm.addMoment(roleId, content, images, scheduledAt, selfRoleId)
  );
  ipcMain.handle('moments:list', (_e, roleId?: string, includeUnpublished?: boolean, selfRoleId?: string, favoritedOnly?: boolean) =>
    dm.listMoments(roleId, includeUnpublished, selfRoleId, favoritedOnly)
  );
  ipcMain.handle('moments:remove', (_e, id: number) => dm.removeMoment(id));
  ipcMain.handle('moments:update', (_e, id: number, patch: Record<string, unknown>) => {
    dm.updateMoment(id, patch as any);
    broadcast('moments:changed', { id });
  });
  ipcMain.handle('moments:publishDue', () => dm.publishDueMoments());
  // 人物养成：关系值增减
  ipcMain.handle('role:adjustBond', (_e, roleId: string, delta: number) => {
    if (isProtectedRoleId(roleId)) return dm.getRole(roleId)?.bond ?? 0; // T03 内置卡羁绊锁定：不响应增减
    const v = dm.adjustBond(roleId, delta);
    // 广播关系值变更，主窗与小窗同步刷新展示（避免一端调了另一端没显示）
    broadcast('role:bond', { roleId });
    return v;
  });
  // 手动触发：withMoments 控制是否连带生成朋友圈。
  // 关系值界面只判定关系（withMoments=false），朋友圈板块的生成按钮才发朋友圈（withMoments=true）。
  // 手动触发：withMoments 控制是否发朋友圈，doRelationship 控制是否判定关系值（两者独立）。
  // 关系值界面只判定关系（withMoments=false，doRelationship=true）；朋友圈板块只生成（withMoments=true，doRelationship=false）。
  ipcMain.handle('relationship:trigger', async (_e, chatType: string, chatId: string, roleId: string, withMoments = true, doRelationship = true) => {
    if (doRelationship && isTutorChatId(chatId)) return { ok: false, moments: 0, error: 'tutor_feature_disabled' }; // T03 小念禁用关系判定（withMoments 的手动时刻保留）
    const role = dm.getRole(roleId);
    if (!role) return { ok: false, moments: 0, error: '角色不存在' };
    try {
      // v3.0.54：手动触发必须无条件进入 AI 判定（绕过自动判定写入的 bondSnapshot 快照守卫）。
      // 此前若自动判定已写入当前快照，手动按钮永远返回 noNewContent:true，与
      // bond.triggerHint「立即让 AI 依据当前聊天重新判定关系值（绕过冷却）」契约矛盾。
      const r = await requestRelationshipAndMoments(chatType, chatId, roleId, { force: true, doMoments: withMoments, doRelationship });
      if (doRelationship && r.ok) {
        const sig = computeChatSnapshot(chatType, chatId);
        dm.updateRole(roleId, { bondSnapshot: sig });
      }
      return r;
    } catch (err) {
      return { ok: false, moments: 0, error: String(err) };
    }
  });
  ipcMain.handle('chats:clearMessages', (_e, chatType: string, chatId: string, withMemories: boolean) => {
    const result = dm.clearChatMessages(chatType, chatId, withMemories);
    if (chatId) getUsageLedger().archiveConversation(chatId);
    return result;
  });
  // 窗口间同步：自动接话状态广播
  ipcMain.handle('chat:syncAutoChat', (_e, payload: { chatId: string; action: 'start' | 'stop' }) => {
    broadcast('chat:autoChatSync', payload);
  });
  // 窗口间同步：消息变更广播（清空/删除/回滚后通知其他窗口刷新）
  ipcMain.handle('chat:syncMessages', (_e, payload: { chatType: string; chatId: string; action: 'cleared' | 'deleted' | 'rolledBack' }) => {
    broadcast('chat:messagesSync', payload);
  });
  // ===== 自动接话：单驱动器 =====
  ipcMain.handle('chat:autoChat:claim', (e, chatId: string): { isDriver: boolean; ownerId?: number } => {
    const senderId = e.sender.id;
    const existing = autoChatDrivers.get(chatId);
    if (existing === undefined) {
      autoChatDrivers.set(chatId, senderId);
      // 中止上一轮可能仍在运行的流（防止前一轮被 forceStop 后残留的流到新 driver 时异常触发 failed）
      abortStreamsForChat(chatId);
      broadcast('chat:autoChat:driver', { chatId, action: 'start', driverId: senderId });
      broadcast('chat:clearFailed', { chatId });
      return { isDriver: true, ownerId: senderId };
    }
    if (existing === senderId) return { isDriver: true, ownerId: senderId };
    return { isDriver: false, ownerId: existing };
  });
  ipcMain.handle('chat:autoChat:release', (e, chatId: string): { released: boolean } => {
    const senderId = e.sender.id;
    const owner = autoChatDrivers.get(chatId);
    if (owner === undefined) return { released: true };
    if (owner !== senderId) return { released: false };
    autoChatDrivers.delete(chatId);
    broadcast('chat:autoChat:driver', { chatId, action: 'stop', driverId: senderId });
    return { released: true };
  });
  // 任一窗口可强制停止（让另一窗口的循环也退出）
  ipcMain.handle('chat:autoChat:forceStop', (_e, chatId: string): { ok: boolean } => {
    if (!autoChatDrivers.has(chatId)) return { ok: true };
    autoChatDrivers.delete(chatId);
    // 中止正在运行的流 + 清掉各窗口的 failed 态,避免下一轮续接时遗留红框+透明气泡
    abortStreamsForChat(chatId);
    broadcast('chat:autoChat:driver', { chatId, action: 'stop', reason: 'forced' });
    broadcast('chat:clearFailed', { chatId });
    return { ok: true };
  });
  ipcMain.handle('chat:autoChat:round', (_e, chatId: string, round: number): void => {
    broadcast('chat:autoChat:driver', { chatId, action: 'round', round });
  });
  // 查询某聊天当前是否处于自动接话（被某窗口驱动）。用于窗口（尤其小窗）在驱动已存在后才打开时，
  // 挂载即同步为「运行中」显示状态，避免卡在「非自动接话」状态导致按钮/轮数不同步。
  ipcMain.handle('chat:autoChat:state', (_e, chatId: string): { active: boolean; driverId?: number } => {
    const owner = autoChatDrivers.get(chatId);
    return { active: owner !== undefined, driverId: owner };
  });
  // ===== 群成员编辑：单窗口锁 =====
  ipcMain.handle('chat:groupEditor:open', (e, groupId: string): { ok: boolean; ownerId?: number } => {
    const senderId = e.sender.id;
    const existing = groupEditorLocks.get(groupId);
    if (existing === undefined) {
      groupEditorLocks.set(groupId, senderId);
      broadcast('chat:groupEditor:state', { groupId, action: 'opened', ownerId: senderId });
      return { ok: true, ownerId: senderId };
    }
    if (existing === senderId) return { ok: true, ownerId: senderId };
    return { ok: false, ownerId: existing };
  });
  ipcMain.handle('chat:groupEditor:close', (e, groupId: string): { ok: boolean } => {
    const senderId = e.sender.id;
    const owner = groupEditorLocks.get(groupId);
    if (owner !== undefined && owner !== senderId) return { ok: false };
    groupEditorLocks.delete(groupId);
    broadcast('chat:groupEditor:state', { groupId, action: 'closed', ownerId: senderId });
    return { ok: true };
  });
  ipcMain.handle('chat:groupEditor:saved', (e, groupId: string): void => {
    const senderId = e.sender.id;
    broadcast('chat:groupEditor:state', { groupId, action: 'saved', ownerId: senderId });
  });

  ipcMain.handle('groups:list', () => dm.listGroups());
  ipcMain.handle('groups:get', (_e, id) => dm.getGroup(id));
  ipcMain.handle('groups:save', (_e, g) => dm.createGroup(g));
  ipcMain.handle('groups:delete', (_e, id) => dm.deleteGroup(id));
  ipcMain.handle('groups:convertToSingle', (_e, groupId, roleId) =>
    dm.convertGroupToSingle(groupId, roleId)
  );
  ipcMain.handle('groups:setIgnoreConvert', (_e, groupId, value) =>
    dm.setGroupIgnoreConvert(groupId, value)
  );

  // ---------- 观察者模式（对局） ----------
  ipcMain.handle('observer:setMode', (_e, p) => setObserverMode(p));
  ipcMain.handle('observer:setConfig', (_e, p) => setObserverConfig(p));

  // ---------- 消息删除 / 回滚（v2.3.63 移除「撤回」，新增「仅删消息」）----------
  // 「删除消息」：只删这一条消息，**不动**记忆 / 朋友圈 / 剧情节点（与旧的「撤回」语义相反）
  ipcMain.handle('messages:deleteOnly', (_e, msgId: number) => {
    const result = dm.deleteMessageOnly(msgId);
    // v3.0.38：只 tombstone 精确关联的 usage，内部调用不动。
    if (Number.isFinite(msgId)) getUsageLedger().deleteByMessageIds([msgId]);
    return result;
  });
  ipcMain.handle('messages:rollback', (_e, chatType: string, chatId: string, fromMsgId: number) => {
    // v2.3.41：回滚同时删除该时间点之后该聊天角色的全部记忆（含手动/自动/人工改过/纯手写）
    // 与朋友圈动态（不论点赞/收藏），并广播朋友圈刷新
    // v2.3.79：按用户要求，回滚**同时删除该时间点之后的剧情节点**（与「修改重发」保持一致）。
    // 此前只有 rollbackForEdit 会删节点，普通回滚不删，导致回滚后剧情节点仍指向已消失的消息。
    const res = dm.rollbackMessages(chatType, chatId, fromMsgId, true);
    if (res.deletedMessageIds?.length) getUsageLedger().deleteByMessageIds(res.deletedMessageIds);
    if (res.deletedMoments > 0) broadcast('moments:changed', { chatId });
    // v2.3.80：删了剧情节点必须广播，让主窗/小窗的节点面板重拉列表。
    // 否则数据虽已删除，面板仍显示旧节点（要切换一次聊天才会正确）。
    if (res.deletedNodes > 0) {
      broadcast('story:changed', { chatType, chatId, enabled: dm.getStoryEnabled(chatType, chatId) });
    }
    return res;
  });
  // ---------- 记忆快捷添加（选中文本一键记忆） ----------
  // 「修改重发」专用（v2.3.63）：回滚 + 删除关联的剧情节点。
  // v2.3.90 更正注释：此前写的「与普通回滚分开成独立 IPC，避免影响既有回滚行为（普通回滚不碰节点）」
  // 自 v2.3.79 起已不成立——两条路径都调用 `rollbackMessages(..., true)`，**都会**删除剧情节点。
  // 保留独立 IPC 仅为兼容既有 preload/renderer 调用方（两者行为现已完全一致）。
  ipcMain.handle('messages:rollbackForEdit', (_e, chatType: string, chatId: string, fromMsgId: number) => {
    const res = dm.rollbackMessages(chatType, chatId, fromMsgId, true);
    if (res.deletedMessageIds?.length) getUsageLedger().deleteByMessageIds(res.deletedMessageIds);
    if (res.deletedMoments > 0) broadcast('moments:changed', { chatId });
    // v2.3.80：删了剧情节点必须广播，让主窗/小窗的节点面板重拉列表。
    // 否则数据虽已删除，面板仍显示旧节点（要切换一次聊天才会正确）。
    if (res.deletedNodes > 0) {
      broadcast('story:changed', { chatType, chatId, enabled: dm.getStoryEnabled(chatType, chatId) });
    }
    return res;
  });
  // ---------- v2.3.102 需求 1：打断后重发（保留锚点用户消息，删其后 AI 回复并按正常路径重生成）----------
  // 与「修改重发」的区别：本路径 keepAnchor=true，**保留**锚点用户消息本体（不删 u），只删 u 之后的
  // 全部 AI 回复及其记忆/朋友圈/剧情节点级联；随后用同一 handleStream（skipUserMessage=true）重生成，
  // 历史里已含锚点 u → 「重生成 ≡ 重发一遍」的上下文等价性得以成立。
  ipcMain.handle(
    'messages:regenerateReply',
    async (_e, p: { chatType: string; chatId: string; fromUserMsgId: number }) => {
      // 1) 先校验锚点再删，避免删完才发现锚点没了
      const anchor = dm.getMessages(p.chatType, p.chatId).find((m) => m.id === p.fromUserMsgId);
      if (!anchor) {
        return { ok: false, error: 'anchor-missing', deletedMsgs: 0, deletedMems: 0, deletedMoments: 0, deletedNodes: 0 };
      }
      // 2) 兜底中止该聊天在飞的流
      abortStreamsForChat(p.chatId);
      // 3) 保留锚点，删其后全部内容（含记忆/朋友圈/剧情节点级联）
      const res = dm.rollbackMessages(p.chatType, p.chatId, p.fromUserMsgId, true, true);
      if (res.deletedMessageIds?.length) getUsageLedger().deleteByMessageIds(res.deletedMessageIds);
      if (res.deletedMoments > 0) broadcast('moments:changed', { chatId: p.chatId });
      if (res.deletedNodes > 0) {
        broadcast('story:changed', { chatType: p.chatType, chatId: p.chatId, enabled: dm.getStoryEnabled(p.chatType, p.chatId) });
      }
      // 4) 按正常发送同一路径重生成（不新增 user 消息）
      const r = await handleStream({
        chatType: p.chatType,
        chatId: p.chatId,
        content: anchor.content,
        imagePath: anchor.image_path ?? null,
        imagePaths: anchor.images ?? undefined,
        visibleToGroup: anchor.visibleToGroup,
        toMemory: anchor.toMemory,
        skipUserMessage: true,
        anchorUserMsgId: p.fromUserMsgId,
      });
      return { ok: true, ...res, userMessage: r.userMessage, members: r.members };
    }
  );
  // ---------- 消息下方三个 AI 操作：续写 / 重写 / AI 回复（v2.3.63）----------
  ipcMain.handle('chats:aiAction', async (_e, p: {
    chatType: string; chatId: string; action: 'continue' | 'rewrite' | 'replyForUser';
  }) => {
    const settings = dm.getSettings();
    let history = dm.getMessages(p.chatType, p.chatId);
    if (history.length === 0) return { ok: false, error: '没有可参考的历史消息' };
    const isGroup = p.chatType === 'group';
    const memberRoles = resolveMembers(p.chatType, p.chatId, '');
    if (memberRoles.length === 0) return { ok: false, error: '未找到可用的角色' };

    // ===== v2.3.107 需求 4：重写 = **先删除原消息**，再重写这一条 =====
    // 此前实现是「保留原消息、把新版本追加在后面」，用户实测后要求改为替换：
    // 点重写应把被重写的那条 AI 消息删掉，然后重新生成一条顶替它。
    // 删完后该消息已不在 history 里，模型看不到「刚才那条」，故把原文**内联进指令**，
    // 否则「把你刚才最后一条消息换个说法」会失去指代对象。
    let rewriteOriginal: string | null = null;
    let rewriteRoleName: string | null = null;
    if (p.action === 'rewrite') {
      const last = history[history.length - 1];
      if (!last || last.sender_type === 'user') {
        return { ok: false, error: '没有可重写的 AI 消息' };
      }
      rewriteOriginal = last.content || '';
      rewriteRoleName = last.sender_name;
      // 兜底中止该聊天在飞的流，避免删除与流式落库互相打架
      abortStreamsForChat(p.chatId);
      // withStoryNodes=true 保证连带清理该消息关联的剧情节点（项目硬约束：删消息必须连带删节点）
      const del = dm.rollbackMessages(p.chatType, p.chatId, last.id, true, false);
      if (del.deletedMessageIds?.length) getUsageLedger().deleteByMessageIds(del.deletedMessageIds);
      if (del.deletedMoments > 0) broadcast('moments:changed', { chatId: p.chatId });
      if (del.deletedNodes > 0) {
        broadcast('story:changed', {
          chatType: p.chatType,
          chatId: p.chatId,
          enabled: dm.getStoryEnabled(p.chatType, p.chatId),
        });
      }
      history = dm.getMessages(p.chatType, p.chatId);
    }

    // 群聊取最后发言者，单聊取唯一角色（ChatMessage 无 sender_id，按 sender_name 匹配角色名）
    // 重写场景必须用**被删除那条**的发言者，否则删完后「最后一条」可能变成别人的消息、角色就跑偏了。
    const lastMsg = history.length ? history[history.length - 1] : null;
    const roleName = rewriteRoleName ?? lastMsg?.sender_name ?? '';
    const role =
      isGroup
        ? memberRoles.find((r) => r.name === roleName) || memberRoles[0]
        : memberRoles[0];
    const cfg = resolveChatModel(p.chatType, p.chatId, role, settings);
    if (!cfg) return { ok: false, error: '未找到可用模型' };

    const worldBook = resolveWorldBook(p.chatType, p.chatId, settings);
    const selfRole = resolveActiveSelfRole(settings, p.chatType, p.chatId);
    const recent = history.slice(-20);
    const instruction =
      p.action === 'continue'
        ? '（续写）请沿着你刚才说到的话自然地继续往下说一段，把话说完。只输出你要说的内容，不要重复已说过的内容，不要加任何前缀或说明。'
        : p.action === 'rewrite'
          ? '（重写）请把下面这条消息**换一个说法重新写一遍**：保持原意与语气，但用不同的措辞、不同的角度重新表达。只输出重写后的内容，不要解释，不要加前缀。\n\n【需要重写的原消息】\n' +
            (rewriteOriginal ?? '')
          : '（代写回复）请以**用户的身份**写一条要发给对方的回复消息：站在用户此刻的立场与心情出发，自然、口语化，长度与对话节奏相当。只输出回复正文，不要加引号、前缀或「用户回复：」之类的标注。';

    let messages;
    if (isGroup) {
      messages = buildGroupMessages(
        role, memberRoles.map((r) => r.name), recent, role.affinity,
        selfRole, worldBook, instruction, false, p.chatId, false, ''
      );
    } else {
      messages = buildMessagesForRole(
        role, '', null, recent, role.affinity, selfRole, worldBook,
        instruction, false, false, undefined, false, p.chatId
      );
    }
    try {
      await enqueueAndWait(cfg.id, cfg.qps, p.action === 'continue' ? '续写' : p.action === 'rewrite' ? '重写' : 'AI代写回复');
      const res = await queryAI(cfg, messages, 1024, undefined, {
        category: p.chatType === 'group' ? 'group_chat' : 'chat',
        conversation_id: p.chatId,
        role_id: role.id,
      });
      if (res.error) return { ok: false, error: res.error.message || '生成失败' };
      const content = (res.content || '').trim();
      if (!content) return { ok: false, error: '模型没有返回内容' };
      // 「AI 代写回复」只回填输入框、不落库；续写 / 重写作为新消息追加
      if (p.action === 'replyForUser') return { ok: true, content };
      const saved = dm.addMessage({
        chat_type: p.chatType as any,
        chat_id: p.chatId,
        sender_type: 'ai',
        sender_name: role.name,
        content,
        reasoning: res.reasoning,
        image_path: null,
        token_used: (res.promptTokens || 0) + (res.completionTokens || 0),
        timestamp: new Date().toISOString(),
        from_proactive: false,
      } as any);
      if (res.requestIds?.length) {
        bindMessageToUsage(res.requestIds, saved.id, { conversation_id: p.chatId, role_id: role.id });
      }
      return { ok: true, content, message: saved };
    } catch (e: any) {
      return { ok: false, error: e?.message || String(e) };
    }
  });
  ipcMain.handle('memories:addQuick', (_e, p: { roleId: string; content: string }) =>
    dm.addMemory({ roleId: p.roleId, content: p.content, source: 'manual' })
  );

  // v3.0.38：三套统计统一由账本派生（唯一真源），旧 handler 签名/返回结构保持兼容。
  ipcMain.handle('stats:tokens', () => getUsageSummary().global.tokens);
  ipcMain.handle('stats:roles', () => {
    const summary = getUsageSummary();
    // 消息数仍沿用 dm 消息表以保持 RoleList/StatsView 旧语义；tokens 来自账本 byRole。
    const legacyMessages = new Map(dm.getRoleStats().map((r) => [r.roleId, r.messages]));
    return summary.byRole.map((r) => {
      const role = dm.getRole(r.id);
      return {
        roleId: r.id,
        roleName: role?.name || (r.id === r.name ? `已删除角色(${r.id})` : r.name),
        tokens: r.tokens,
        messages: legacyMessages.get(r.id) ?? 0,
      };
    }).sort((a, b) => b.tokens - a.tokens);
  });
  const modelUsageProjection = () => {
    const summary = getUsageSummary();
    // P0 AC-12：模型榜保留归档历史 = active byModel + archivedByModel 合并（同 model_id 相加）。
    const merged = new Map<string, { modelId: string; name: string; tokens: number; calls: number }>();
    for (const r of [...summary.byModel, ...(summary.archivedByModel || [])]) {
      const row = merged.get(r.id) ?? { modelId: r.id, name: r.name, tokens: 0, calls: 0 };
      row.tokens += r.tokens;
      row.calls += r.calls;
      if (!row.name && r.name) row.name = r.name;
      merged.set(r.id, row);
    }
    return Array.from(merged.values()).sort((a, b) => b.tokens - a.tokens);
  };
  ipcMain.handle('stats:modelUsage', modelUsageProjection);
  ipcMain.handle('stats:models', modelUsageProjection); // 兼容别名
  ipcMain.handle('stats:usageSummary', () => getUsageSummary());
  ipcMain.handle('usage:list', (_e, filter?: UsageRecordFilter) => getUsageLedger().getRecords(filter));
  ipcMain.handle('usage:reconcile', () => getUsageLedger().reconcile());

  // ===== v2.3.94 需求 11：陪伴时长 =====
  // 渲染进程只上报**增量**（心跳经过的毫秒），主进程是唯一累加点：
  // 主窗与小窗同时对同一个 key 计时时不会互相覆盖丢秒（详见 db.addCompanionMs 注释）。
  ipcMain.handle('companion:add', (_e, p: { key: string; deltaMs: number }) =>
    dm.addCompanionMs(String(p?.key || ''), Number(p?.deltaMs) || 0)
  );
  ipcMain.handle('companion:all', () => dm.getSettings().companionMs || {});
  // 按角色聚合的陪伴时长（统计页板块二/板块三直接消费，免去前端复刻 chat→role 归属规则）
  ipcMain.handle('companion:byRole', () => dm.getCompanionMsByRole());

  // v2.3.94 需求 11：会话 → 角色 id 解析。
  // 前端（ChatList 右键「快捷设置为最喜爱人物」）只有 chat_type/chat_id，
  // 而复制出的单聊 chat_id 与 roleId 是解绑的（真实 id 在 chatSessions.role_id 里），
  // 故必须由主进程用 resolveSingleRoleId 解析，前端不得自行猜测。
  ipcMain.handle('chat:roleId', (_e, p: { chatType: string; chatId: string }) => {
    if (p?.chatType !== 'single') return '';
    return dm.resolveSingleRoleId('single', String(p.chatId || ''));
  });

  ipcMain.handle('affinity:log', (_e, roleId) => dm.getAffinityLog(roleId));

  ipcMain.handle('settings:get', () => dm.getSettings());
  ipcMain.handle('settings:save', (_e, patch) => {
    // v3.0.63 BUG-4 兜底：dm.saveSettings 已在内存合并 patch，**仅**当落盘偶发文件锁
    // （EPERM/EBUSY/EACCES）时不向渲染层弹全域错误窗，保留内存态继续广播，下次保存重试；
    // ENOSPC / EROFS / E_KEY_CORRUPT 等非锁持久化失败必须原样上抛，绝不吞掉真实故障。
    let next;
    try {
      next = dm.saveSettings(patch);
    } catch (e) {
      if (!isLockError(e)) throw e;
      console.error('[settings:save] 文件锁导致原子写盘失败（内存态已保留，下次保存重试）', e);
      next = dm.getSettings();
    }
    // v3.0.53：小窗不透明原生圆角窗口的 OS 级底色随主题即时同步
    if (patch && patch.theme !== undefined && miniWindow && !miniWindow.isDestroyed()) {
      try { miniWindow.setBackgroundColor(miniWindowBgFromTheme(next.theme)); } catch { /* 忽略窗口销毁竞态 */ }
    }
    // v3.0.60：OS 级 backgroundColor 与独立文档 data-theme 在同一 IPC 内同步完成，
    // 隐藏窗口（小窗/悬浮球面板/右键菜单）瞬时收敛，光标移上去弹出时已是目标主题。
    if (patch && patch.theme !== undefined) syncThemeToAllRenderers();
    // v3.0.22 触发②：身份列表/当前身份变更后，旧归属日记自动归入新当前身份。
    // 迁移失败不得吞掉已成功的设置保存结果，记日志后继续广播。
    if (patch && (patch.selfRoles !== undefined || patch.currentSelfRoleId !== undefined)) {
      try {
        migrateDiarySelfRoles(true);
      } catch (e) {
        console.error('[diary] 设置变更兼容迁移失败（设置已保存）', e);
      }
    }
    // v3.0.24 裁定 #4：按人物留言配置变更 → 作废 pending 并按新配置重排；enabled=false 直接作废。
    if (patch && Object.prototype.hasOwnProperty.call(patch, 'diaryCommentSchedules')) {
      try {
        getDiaryCommentScheduler().onConfigChanged(next.diaryCommentSchedules);
      } catch (e) {
        console.error('[diary] 留言配置变更重排失败（设置已保存）', e);
      }
    }
    // 快捷键 / 置顶等小窗设置即时生效
    if (patch && (patch.miniWindow || patch.lang)) {
      applyMiniSettings();
      if (patch.lang) buildTrayMenu(getAppLang());
    }
    // 深度思考等级同步给 AI 调用层（全局，避免改动所有调用点）
    if (patch && patch.deepThinkLevel !== undefined) setDeepThinkLevel(next.deepThinkLevel);
    // 开机自启动：设置变更即时注册/取消登录项
    if (patch && patch.launchOnBoot !== undefined) applyLaunchOnBoot(patch.launchOnBoot);
    // 软件更新：自动检查开关变更时重排定时器（v2.3.45）
    if (patch && patch.autoCheckUpdate !== undefined) syncAutoCheck();
    // V3 桌面角色：角色列表 / 运行时状态变更后刷新角色窗
    if (patch && (patch.desktopCharacters !== undefined || patch.characterRuntime !== undefined)) {
      refreshDesktopCharacter();
    }
    // 广播设置变更，让主窗与小窗同步刷新（世界书/身份/背景/开关等）
    broadcast('settings:changed', patch || {});
    // 缩放基准/上下限变更时，主窗与小窗立即按新参数重新缩放（两端同步显示）
    if (patch && patch.uiZoom) {
      applyWindowZoom(mainWindow, false);
      applyWindowZoom(miniWindow, true);
    }
    return next;
  });
  // ===== 软件更新（v2.3.45）：检查 / 下载 / 打开安装包 / 打开发布页 / 忽略该版本 =====
  ipcMain.handle('update:check', async () => checkForUpdate(true));
  ipcMain.handle('update:status', async () => getUpdateStatus());
  ipcMain.handle('update:download', async () => downloadUpdate());
  ipcMain.handle('update:openFolder', async () => openDownloadedFolder());
  ipcMain.handle('update:install', async () => runInstaller());
  ipcMain.handle('update:openRelease', async () => openReleasePage());
  ipcMain.handle('update:dismiss', async (_e, version: string) => {
    dm.saveSettings({ updateDismissedVersion: version || '' });
    broadcast('settings:changed', { updateDismissedVersion: version || '' });
    return true;
  });
  // 当前聊天生效模型（渲染端用于：聊天流式开关的显示与写入「生效来源」）。
  // 群聊成员各有模型，返回 null → 渲染端回退到全局 enableStreaming。
  ipcMain.handle('chat:getModel', (_e, chatType: string, chatId: string) => {
    const settings = dm.getSettings();
    if (chatType === 'group') return null;
    const role = dm.getRole(dm.resolveSingleRoleId(chatType, chatId));
    if (!role) return null;
    // v2.3.41：返回聊天级覆盖后的生效模型（跟随人物时即人物绑定模型）
    return resolveChatModel(chatType, chatId, role, settings) || null;
  });

  // ---------- MCP 服务器管理（v2.3.17 新增） ----------
  ipcMain.handle('mcp:status', async () => {
    const { mcpStatus } = await import('./mcpManager');
    return mcpStatus(dm.getSettings());
  });
  ipcMain.handle('mcp:add', async (_e, p: { key: string; config: { command: string; args?: string[]; env?: Record<string, string>; enabled?: boolean } }) => {
    const s = dm.getSettings();
    const key = (p.key || '').trim();
    if (!key) throw new Error('请填写服务器名称');
    if (!p.config?.command?.trim()) throw new Error('请填写启动命令');
    const servers = { ...(s.mcpServers || {}) };
    if (!servers[key] && Object.keys(servers).length >= 10) throw new Error('MCP 服务器数量已达上限（10 个）');
    servers[key] = { ...p.config, enabled: p.config.enabled !== false };
    dm.saveSettings({ mcpServers: servers });
    return { ok: true };
  });
  ipcMain.handle('mcp:remove', async (_e, key: string) => {
    const s = dm.getSettings();
    const servers = { ...(s.mcpServers || {}) };
    delete servers[key];
    dm.saveSettings({ mcpServers: servers });
    return { ok: true };
  });
  ipcMain.handle('mcp:toggle', async (_e, key: string, enabled: boolean) => {
    const s = dm.getSettings();
    const servers = { ...(s.mcpServers || {}) };
    if (servers[key]) servers[key] = { ...servers[key], enabled };
    dm.saveSettings({ mcpServers: servers });
    return { ok: true };
  });
  ipcMain.handle('settings:reset', (_e, keepKeys: boolean) => {
    const next = dm.resetSettings(keepKeys);
    // 语言/小窗设置即时生效
    applyMiniSettings();
    buildTrayMenu(getAppLang());
    setDeepThinkLevel(next.deepThinkLevel);
    broadcast('settings:changed', { reset: true });
    return next;
  });

  ipcMain.handle('app:deleteAllData', async () => {
    // 删除所有角色
    const roles = dm.listRoles();
    for (const r of roles) dm.deleteRole(r.id);
    // 删除所有群组
    const groups = dm.listGroups();
    for (const g of groups) dm.deleteGroup(g.group_id);
    // 删除所有聊天及消息
    const chats = dm.getChatList();
    for (const c of chats) {
      dm.deleteChat(c.chat_type, c.chat_id);
    }
    // 删除所有世界书
    const wbs = dm.listWorldBooks();
    for (const w of wbs) dm.deleteWorldBook(w.id);
    // 删除所有规则
    const rules = dm.listRules();
    for (const r of rules) dm.deleteRule(r.id);
    // 删除所有记忆
    const mems = dm.listMemories();
    for (const m of mems) dm.deleteMemory(m.id);
    // 清理文件系统数据（图片、自定义音效等）—— 必须用 dm.dataDir 而非硬编码路径，
    // 因为用户可能已将数据目录迁移到自定义位置（如文档文件夹）。
    try {
      const imagesDir = path.join(dm.getCurrentDataPath(), 'images');
      if (fs.existsSync(imagesDir)) {
        for (const f of fs.readdirSync(imagesDir)) {
          fs.rmSync(path.join(imagesDir, f), { recursive: true, force: true });
        }
      }
      const soundsDir = path.join(app.getPath('userData'), 'custom-sounds');
      if (fs.existsSync(soundsDir)) {
        for (const f of fs.readdirSync(soundsDir)) {
          fs.rmSync(path.join(soundsDir, f), { recursive: true, force: true });
        }
      }
    } catch (e) {
      console.error('[nianyu] deleteAllData 清理文件系统失败', e);
    }
    // 重置设置
    dm.resetSettings(false);
    broadcast('settings:changed', { reset: true });
    return true;
  });

  ipcMain.handle('models:list', async (_e, cfg) => listModels(cfg));
  ipcMain.handle('models:test', async (_e, cfg) => {
    try {
      // v2.3.40 测试连接也遵守 QPS 限速：qps 取表单当前值（未保存草稿也生效），等待期间前端按钮保持「测试中」
      const waitMs = await gateByQps(draftRateKey(cfg || {}), cfg?.qps, '测试连接');
      const res = await testConnection(cfg, { category: 'tool' });
      if (waitMs > 0 && res) res.message = `${waitNote(waitMs)} ${res.message || ''}`.trim();
      if (!res.ok) dm.logError('model', `模型连接测试失败：${res.message}`);
      return res;
    } catch (e: any) {
      dm.logError('model', `模型连接测试异常：${e?.message || String(e)}`, e?.stack);
      throw e;
    }
  });

  // ===== 模型能力探针（真实请求探测，非启发式）=====
  // 把探测结果落到模型配置：仅覆盖已确认项（布尔），null（无法判定）不覆盖用户手动标记；记录探测时间
  function applyDetectResult(cfg: ModelConfig, res: CapabilityProbeResult): void {
    if (res.supportsImages !== null) cfg.supportsImages = res.supportsImages;
    if (res.supportsTools !== null) cfg.supportsTools = res.supportsTools;
    if (res.supportsJson !== null) cfg.supportsJson = res.supportsJson;
    if (res.supportsNsfw !== null) cfg.supportsNsfw = res.supportsNsfw;
    if (res.supportsStream !== null) cfg.supportsStream = res.supportsStream;
    // 思考等级探测结果回写到 supportsReasoning（控制深度思考档位是否对该模型生效）
    if (res.supportsThinkLevel !== null) cfg.supportsReasoning = res.supportsThinkLevel;
    if (res.maxContext && res.maxContext > 0) cfg.maxContext = res.maxContext;
    cfg.lastDetectedAt = Date.now();
  }

  ipcMain.handle('models:detect', async (_e, id: string, opts?: ProbeOptions, qpsOverride?: number) => {
    try {
      const settings = dm.getSettings();
      const cfg = settings.models.find((m) => m.id === id);
      if (!cfg) return { ok: false, message: '未找到模型配置', config: null };
      // v2.3.40 能力探测也遵守 QPS 限速：优先用表单当前填写的 qps（未保存修改也生效），回退已保存值
      const waitMs = await gateByQps(cfg.id, typeof qpsOverride === 'number' ? qpsOverride : cfg.qps, '能力探测');
      const res = await detectCapabilities(cfg, opts, { category: 'tool' });
      applyDetectResult(cfg, res);
      dm.saveSettings({ models: settings.models });
      broadcast('settings:changed', {});
      return {
        ok: res.ok,
        message: `${waitNote(waitMs)} ${res.message}`.trim(),
        config: cfg,
        undetected: res.undetected || [],
      };
    } catch (e: any) {
      dm.logError('model', `模型能力探测异常：${e?.message || String(e)}`, e?.stack);
      throw e;
    }
  });

  // 编辑中的模型（尚未保存、无 id）也可探测能力：不落库，仅返回结果，由前端合并进草稿。
  // 此前新增模型必须先保存再进编辑界面才能「检测能力」，现在填完 Base URL / 模型名即可直接检测。
  ipcMain.handle('models:detectConfig', async (_e, draft: Partial<ModelConfig>, opts?: ProbeOptions) => {
    try {
      if (!draft || !draft.baseUrl || !draft.model) {
        return { ok: false, message: '请先填写 API Base URL 与模型名称', config: null };
      }
      const probe = { ...draft, id: draft.id || '__draft__' } as ModelConfig;
      // v2.3.40 草稿探测也遵守 QPS 限速：qps 取表单当前填写值（未保存也生效）
      const waitMs = await gateByQps(draftRateKey(probe), draft.qps, '草稿能力探测');
      const res = await detectCapabilities(probe, opts, { category: 'tool' });
      applyDetectResult(probe, res);
      return {
        ok: res.ok,
        message: `${waitNote(waitMs)} ${res.message}`.trim(),
        config: probe,
        undetected: res.undetected || [],
      };
    } catch (e: any) {
      dm.logError('model', `编辑中模型能力探测异常：${e?.message || String(e)}`, e?.stack);
      throw e;
    }
  });

  // 一键检测全部模型连通性与能力，逐个探测后统一落库
  ipcMain.handle('models:detectAll', async (_e, opts?: ProbeOptions) => {
    try {
      const settings = dm.getSettings();
      const results: any[] = [];
      for (const cfg of settings.models) {
        // v2.3.40 一键检测全部也遵守各模型自身的 QPS 限速（逐个等待，超限的模型其探测自动延后）
        const waitMs = await gateByQps(cfg.id, cfg.qps, '一键检测全部');
        const res = await detectCapabilities(cfg, opts, { category: 'tool' });
        applyDetectResult(cfg, res);
        results.push({
          id: cfg.id,
          name: cfg.name,
          ok: res.ok,
          message: `${waitNote(waitMs)} ${res.message}`.trim(),
          supportsImages: res.supportsImages,
          supportsTools: res.supportsTools,
          supportsJson: res.supportsJson,
          supportsNsfw: res.supportsNsfw,
          supportsStream: res.supportsStream,
          supportsThinkLevel: res.supportsThinkLevel,
          maxContext: res.maxContext,
          undetected: res.undetected || [],
        });
      }
      dm.saveSettings({ models: settings.models });
      broadcast('settings:changed', {});
      return { results };
    } catch (e: any) {
      dm.logError('model', `一键探测全部模型异常：${e?.message || String(e)}`, e?.stack);
      throw e;
    }
  });

  // ===== 长记忆：手动让 AI 总结记忆（受 per-chat longMemory 开关门控）=====
  // 注意：preload 传的是两个独立参数 (chatType, chatId)（见 preload.ts summarizeMemories），
  // 不是对象——此前误按对象解构导致 p.chatType/p.chatId 恒为 undefined、key 变成
  // "undefined:undefined"，长记忆开关永远校验失败（v2.3.36 修复）。
  ipcMain.handle('memories:summarize', async (_e, chatType: string, chatId: string) => {
    try {
      if (isTutorChatId(chatId)) return { ok: false, count: 0, message: 'tutor_feature_disabled' }; // T03 小念禁用 AI 总结
      const settings = dm.getSettings();
      const key = chatKeyOf(chatType, chatId);
      if (!settings.longMemory?.[key]) {
        return { ok: false, count: 0, message: '该聊天未开启长记忆（请在聊天「其他操作」中打开长记忆开关）' };
      }
      const count = await doExtractMemories(chatType, chatId);
      // 四态分派：-1=无新消息（也不曾调用 AI）；-2=调用/异常失败；-3=无法总结（未配模型/角色缺失）；>=0=本次新增记忆条数
      if (count === -1) {
        return { ok: true, count: 0, message: '没有新的可总结内容' };
      }
      if (count === -2) {
        return { ok: false, count: 0, message: '总结失败，请稍后重试' };
      }
      if (count === -3) {
        return { ok: false, count: 0, message: '无法总结：请检查该聊天的角色与模型配置' };
      }
      return { ok: true, count, message: count > 0 ? `已总结 ${count} 条记忆` : '没有新的可总结内容' };
    } catch (e: any) {
      dm.logError('model', `手动总结记忆异常：${e?.message || String(e)}`, e?.stack);
      return { ok: false, count: 0, message: `总结失败：${e?.message || String(e)}` };
    }
  });

  // ===== 已读未读：类 IM 已读回执（per-chat 水位线）=====
  // markChatRead 已在模块顶层定义（generateAIResponses 等模块级函数也需要引用）
  ipcMain.handle('chats:markRead', async (_e, p: { chatType: string; chatId: string; lastId?: number }) => {
    const wm = markChatRead(p.chatType, p.chatId, p.lastId);
    return { ok: true, watermark: wm };
  });
  ipcMain.handle('app:setMenuLang', (_e, lang: string) => {
    if ((MENU_LANGS as string[]).includes(lang)) Menu.setApplicationMenu(buildMenu(lang as Lang));
  });

  // ⚠️ v2.3.97：`dialog:pickImage` / `file:pickText` / `sound:pick` / `character:importCard` /
  // `file:saveText` / `backup:pickTarget` / `backup:pickDir` / `backup:pickFile` / `data:pickDir`
  // 这 9 处原生对话框已全部迁到 `electron/dialogBridge.ts`（registerDialogIpc 内注册）。
  // **channel 名、入参、返回值结构全部保持不变** → 渲染层 30+ 处 api.pick* 调用点零改动。
  // 下面是「选好文件之后」的解析/写入逻辑，逐字保留。

  // 解析角色卡文件（供 dialogBridge 的 character:importCard 复用，避免逻辑二次实现走偏）
  const importCharacterCardFrom = async (p: string) => {
    const fileName = path.basename(p);
    try {
      const buf = readBinary(p) || Buffer.alloc(0);
      const isPng = buf.subarray(0, 8).equals(PNG_SIG);
      if (isPng) {
        const json = parseCharacterPng(buf);
        if (!json) return { error: 'not_character_png', fileName };
        // 以该 PNG 本身作为头像
        const avatarName = `avatar_${Date.now()}_${Math.floor(Math.random() * 1e6)}.png`;
        const avatarDest = path.join(dm.imagesDir, avatarName);
        writeBinary(avatarDest, buf);
        return { parsed: parseCharacterCard(json), avatarPath: avatarDest, fileName, isPng: true };
      }
      // 文本 / JSON 角色卡
      const text = buf.toString('utf-8');
      const parsed = parseCharacterCardText(text);
      // 提取内嵌 base64 头像（SillyTavern V2 data.avatar）
      let raw: any = null;
      try {
        raw = JSON.parse(text);
      } catch {
        const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
        if (fence) {
          try {
            raw = JSON.parse(fence[1]);
          } catch {
            raw = null;
          }
        }
      }
      const d = raw && raw.data && typeof raw.data === 'object' ? raw.data : raw;
      let avatarPath: string | undefined;
      if (d && typeof d.avatar === 'string' && d.avatar) {
        avatarPath = writeBase64Avatar(d.avatar) || undefined;
      }
      return { parsed, avatarPath, fileName, isPng: false };
    } catch (e) {
      console.error('导入角色卡失败', e);
      return { error: 'read_failed', fileName };
    }
  };

  // 自定义音效：将用户选择的文件复制到 userData/custom-sounds 并返回目标文件名
  // key: 'error' | 'click' | 'notification' | 'role:<roleId>'
  ipcMain.handle('sound:setCustom', async (_e, payload: { key: string; srcPath: string }) => {
    const { key, srcPath } = payload || ({} as any);
    if (!key || !srcPath) return null;
    const ext = srcPath.split('.').pop()?.toLowerCase();
    if (ext !== 'mp3' && ext !== 'wav') return null;
    const baseName =
      key === 'error' || key === 'click' || key === 'notification'
        ? `snd-${key}.${ext}`
        : `snd-${key.replace(/[^a-zA-Z0-9_-]/g, '_')}.${ext}`;
    const dir = path.join(app.getPath('userData'), 'custom-sounds');
    try {
      fs.mkdirSync(dir, { recursive: true });
    } catch {
      /* ignore */
    }
    const dest = path.join(dir, baseName);
    try {
      fs.copyFileSync(srcPath, dest);
      return baseName;
    } catch (err) {
      console.error('[nianyu] 复制自定义音效失败', err);
      return null;
    }
  });

  // `character:importCard` 与 `file:saveText` 已迁至 dialogBridge.ts（v2.3.97 自绘选择器）；
  // 前者的解析逻辑抽成本文件的 `importCharacterCardFrom`，由 dialogBridge 复用。

  // ===== v3.0.31 字体导入（只落盘，不改 settings.fontFamily）=====
  const fontUserData = app.getPath('userData');
  ipcMain.handle('font:import', (_e, srcPath: string) => importFont(String(srcPath || ''), fontUserData));
  ipcMain.handle('font:list', () => listFonts(fontUserData));
  ipcMain.handle('font:remove', (_e, id: string) => removeFont(String(id || ''), fontUserData));

  ipcMain.handle('image:get', (_e, p) => {
    try {
      if (!p || !fs.existsSync(p)) return null;
      const ext = path.extname(p).toLowerCase();
      const mime: Record<string, string> = {
        '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
        '.gif': 'image/gif', '.webp': 'image/webp', '.bmp': 'image/bmp',
        '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime',
      };
      const mediaBuf = readBinary(p);
      if (!mediaBuf) return null;
      const b64 = mediaBuf.toString('base64');
      return `data:${mime[ext] || 'image/png'};base64,${b64}`;
    } catch {
      return null;
    }
  });
  ipcMain.handle('image:save', (_e, dataUrl: string) => {
    try {
      const match = dataUrl.match(/^data:(image\/\w+);base64,(.+)$/);
      if (!match) return null;
      const ext = match[1] === 'image/jpeg' ? '.jpg' : match[1] === 'image/png' ? '.png' : '.png';
      const name = `avatar_${Date.now()}_${Math.floor(Math.random() * 1e6)}${ext}`;
      const dest = path.join(dm.imagesDir, name);
      writeBinary(dest, Buffer.from(match[2], 'base64'));
      return dest;
    } catch (e) {
      console.error('保存图片失败', e);
      return null;
    }
  });

  // ---------- 生图（专用图像生成 API） ----------
  ipcMain.handle('image:generate', async (_e, chatType: string, chatId: string, prompt: string) => {
    if (isTutorChatId(chatId)) throw new Error('tutor_feature_disabled'); // T03 小念禁用生图
    const s = dm.getSettings();
    const ig = s.imageGen;
    if (!ig || !ig.enabled || !ig.baseUrl || !ig.apiKey) {
      throw new Error('未配置生图 API，请在设置中开启「生图」并填写独立的 Base URL 与 API Key');
    }
    const { b64, url } = await generateImage(
      { baseUrl: ig.baseUrl, apiKey: ig.apiKey },
      prompt,
      ig.model || 'gpt-image-1',
      ig.size || '1024x1024'
    );
    let imagePath: string | null = null;
    if (b64) {
      imagePath = saveGeneratedImage(b64);
    } else if (url) {
      try {
        const resp = await fetch(url);
        const buf = Buffer.from(await resp.arrayBuffer());
        const name = `gen_${Date.now()}_${Math.floor(Math.random() * 1e6)}.png`;
        const dest = path.join(dm.imagesDir, name);
        writeBinary(dest, buf);
        imagePath = dest;
      } catch (e) {
        console.error('下载生图失败', e);
      }
    }
    if (!imagePath) throw new Error('生图失败：未获取到图片数据');

    // 软件内生图：不把用户输入的提示词作为聊天消息写入（用户不会在对话中看到自己的生图指令），
    // 仅产生一条 AI 图片消息，并保留 genPrompt 供右键「查看提示词」使用。
    const aiName =
      chatType === 'single'
        ? dm.getRole(dm.resolveSingleRoleId(chatType, chatId))?.name || 'AI'
        : dm.getGroup(chatId)?.group_name || 'AI';
    const aiMsg = dm.addMessage({
      chat_type: chatType as any,
      chat_id: chatId,
      sender_type: 'ai',
      sender_name: aiName,
      content: '',
      image_path: imagePath,
      token_used: 0,
      timestamp: new Date().toISOString(),
      genPrompt: prompt,
    });
    broadcast('stream:user', aiMsg);
    pushMediaUnread(chatType, chatId, aiName, 'image'); // 主窗不可见/未盯该聊天则补未读
    return { ok: true, imagePath };
  });

  // ---------- 生视频（专用视频生成 API，使用方式与生图一致） ----------
  // 非阻塞：handler 立即返回 started，生成在后台运行，进度经 video:progress / video:done 广播，
  // 完成时自动写入一条 AI 视频消息（broadcast stream:user）并广播 video:done；失败只广播 video:done。
  ipcMain.handle('video:generate', async (_e, chatType: string, chatId: string, prompt: string, opts?: VideoGenerateOptions) => {
    if (isTutorChatId(chatId)) throw new Error('tutor_feature_disabled'); // T03 小念禁用生视频
    void runVideoGenJob(chatType, chatId, prompt, undefined, opts);
    return { ok: true, started: true };
  });
  // v3.0.27：关闭进度卡只关 UI / 球，不取消生成；后续 progress/done 仍落盘并插消息。
  ipcMain.handle('video:dismiss', async (_e, key: { chatType: string; chatId: string; prompt: string }) => {
    if (key && key.chatType && key.chatId && key.prompt) {
      const taskKey = videoTaskKey(key);
      dismissedVideoKeys.add(taskKey);
      activeVideoKeys.delete(taskKey);
      if (activeVideoKeys.size === 0) sendBallVideoProgress(-1);
    }
    return { ok: true };
  });
  // 发图片生图 / 生视频：以用户发送的图片 + 文字提示词为输入
  // 仅当 prompt 非空才生效（只发图片无提示词则无效，不生图/生视频）
  ipcMain.handle(
    'image:generateFromImage',
    async (_e, chatType: string, chatId: string, prompt: string, imagePath: string, kind: 'image' | 'video', opts?: VideoGenerateOptions) => {
      if (isTutorChatId(chatId)) throw new Error('tutor_feature_disabled'); // T03 小念禁用图片生图/生视频
      if (!prompt || !prompt.trim()) {
        throw new Error('请先输入文字提示词：仅发送图片不会生图/生视频');
      }
      if (!imagePath) throw new Error('未找到要参考的图片');
      const dataUrl = readImageDataUrl(imagePath);
      if (!dataUrl) throw new Error('参考图片读取失败');
      if (kind === 'video') {
        // 非阻塞：图生视频同样走后台任务 + 进度气泡；v3.0.27 透传本次参数
        void runVideoGenJob(chatType, chatId, prompt, dataUrl, opts);
        return { ok: true, started: true };
      }
      // kind === 'image'
      const ig = dm.getSettings().imageGen;
      if (!ig || !ig.enabled || !ig.baseUrl || !ig.apiKey) {
        throw new Error('未配置生图 API，请在设置中开启「生图」');
      }
      const { b64, url } = await generateImage(
        { baseUrl: ig.baseUrl, apiKey: ig.apiKey },
        prompt,
        ig.model || 'gpt-image-1',
        ig.size || '1024x1024',
        [dataUrl]
      );
      let imagePathOut: string | null = null;
      if (b64) imagePathOut = saveGeneratedImage(b64);
      else if (url) {
        try {
          const resp = await fetch(url);
          const buf = Buffer.from(await resp.arrayBuffer());
          const name = `gen_${Date.now()}_${Math.floor(Math.random() * 1e6)}.png`;
          const dest = path.join(dm.imagesDir, name);
          writeBinary(dest, buf);
          imagePathOut = dest;
        } catch (e) {
          console.error('下载生图失败', e);
        }
      }
      if (!imagePathOut) throw new Error('生图失败：未获取到图片数据');
      const aiMsg = dm.addMessage({
        chat_type: chatType as any,
        chat_id: chatId,
        sender_type: 'ai',
        sender_name: 'AI',
        content: '',
        image_path: imagePathOut,
        token_used: 0,
        timestamp: new Date().toISOString(),
        genPrompt: prompt,
      });
      broadcast('stream:user', aiMsg);
      pushMediaUnread(chatType, chatId, 'AI', 'image'); // 主窗不可见/未盯该聊天则补未读
      return { ok: true, imagePath: imagePathOut };
    }
  );

  // 手动把一张图片存入角色记忆（AI 不会自动保存图片记忆）
  ipcMain.handle('memory:saveImage', (_e, p: { roleId: string; imagePath: string; note?: string }) => {
    if (!p.roleId || !p.imagePath) return null;
    const name = (p.imagePath || '').split(/[\\/]/).pop() || '图片';
    const content = p.note && p.note.trim() ? p.note.trim() : `生成/收到图片：${name}`;
    return dm.addMemory({ roleId: p.roleId, content, source: 'manual', image_path: p.imagePath } as any);
  });

  // ===== 数据备份与还原 =====
  // v2.3.33：备份文件名改用【本地时间】命名（此前 toISOString 为 UTC 时间，比本地时钟慢 8 小时，
  // 用户感知为「名称滞后/是上一次备份的名称」）；并加毫秒 + 随机后缀，杜绝同名覆盖。
  // v2.3.48：文件名加入软件版本号；v3.0.18：后缀统一 .ny（磁盘小写，UI 文案写 .NY）。
  const backupFileName = (): string => {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    const ms = String(d.getMilliseconds()).padStart(3, '0');
    const rand = Math.random().toString(36).slice(2, 6);
    return `NianyuBackup_v${app.getVersion()}_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}_${ms}${rand}${BACKUP_EXTENSION}`;
  };
  // 防覆盖：目标已存在时自动追加 _1/_2 序号（v2.3.33），绝不静默覆盖旧备份
  const uniquifyBackupDest = (dest: string): string => {
    if (!fs.existsSync(dest)) return dest;
    const dir = path.dirname(dest);
    const ext = path.extname(dest);
    const base = path.basename(dest, ext);
    let i = 1;
    let cand = path.join(dir, `${base}_${i}${ext}`);
    while (fs.existsSync(cand)) {
      i++;
      cand = path.join(dir, `${base}_${i}${ext}`);
    }
    return cand;
  };

  // ⚠️ v2.3.97：`backup:pickTarget` / `backup:pickDir` / `backup:pickFile` / `data:pickDir`
  // 四处原生对话框已迁至 dialogBridge.ts（channel 名与返回值不变 → 渲染层零改动）。
  // 备份文件名生成器注入给 dialogBridge，让「另存为」的默认名与自动防覆盖改名保持一致。
  setBackupProviders(
    () => dm.getSettings() as unknown as { backupDir?: string | null },
    backupFileName
  );

  // 一键导出备份到默认备份目录（无对话框）
  ipcMain.handle('backup:export', () => {
    const s = dm.getSettings();
    if (!s.backupDir) throw new Error('尚未设置默认备份目录');
    fs.mkdirSync(s.backupDir, { recursive: true });
    const dest = uniquifyBackupDest(path.join(s.backupDir, backupFileName()));
    createBackup(dm.dataDirectory, dest);
    dm.saveSettings({ lastBackupTime: new Date().toISOString() });
    return dest;
  });
  ipcMain.handle('backup:create', (_e, destPath) => {
    // 防覆盖：目标已存在时自动改名（返回实际写入路径）
    const dest = uniquifyBackupDest(String(destPath || ''));
    if (!dest) throw new Error('备份保存路径为空');
    createBackup(dm.dataDirectory, dest);
    dm.saveSettings({ lastBackupTime: new Date().toISOString() });
    return dest;
  });
  // `backup:pickFile` 已迁至 dialogBridge.ts（v2.3.97）
  ipcMain.handle('backup:restore', (_e, zipPath) => {
    restoreBackup(zipPath, dm.dataDirectory);
    dm.reloadAll();
    getUsageLedger().load(); // v3.0.38：恢复后重放账本（usage-ledger.jsonl 随整包备份）
    app.relaunch();
    app.exit(0);
  });
  // v2.3.48：读取备份包内的创建版本号（旧备份无清单返回 null）；渲染层用于高版本备份恢复警告
  ipcMain.handle('backup:peekVersion', (_e, zipPath: string) => {
    try {
      return peekBackupVersion(String(zipPath || ''));
    } catch {
      return null;
    }
  });

  // v3.0.18：旧明文 zip → .ny 转换器（只读原包，写同目录 _converted.ny；不解密内部媒体）。
  ipcMain.handle('backup:convertLegacy', (_e, zipPath: string) =>
    convertLegacyBackup(String(zipPath || ''))
  );

  // v3.0.31：旧 ZIP 真解析 → 独立 v2 新文件；原 ZIP 字节 / mtime 不变。
  ipcMain.handle('backup:convertLegacyToV2', (_e, zipPath: string) => {
    const src = String(zipPath || '');
    const stem = path.basename(src, path.extname(src));
    const dest = uniquifyBackupDest(path.join(path.dirname(src), `${stem}_v2${BACKUP_EXTENSION}`));
    return convertLegacyZipToV2({
      zipPath: src,
      destPath: dest,
      userData: app.getPath('userData'),
      appVersion: app.getVersion(),
    });
  });
  // v3.0.31：旧 ZIP 兼容导入 = 真解析转 v2 → 用一次性口令还原 → 清理临时容器 → 重启。
  ipcMain.handle('backup:importLegacyZip', (_e, zipPath: string) => {
    const src = String(zipPath || '');
    const userData = app.getPath('userData');
    const masterKey = loadKeyOrThrow(path.join(userData, KEY_FILE_NAME));
    const report = analyzeLegacyZip(src, masterKey);
    const dest = path.join(app.getPath('temp'), `nianyu-legacy-${Date.now()}.ny`);
    const converted = convertLegacyZipToV2({
      zipPath: src,
      destPath: dest,
      userData,
      appVersion: app.getVersion(),
      masterKey,
    });
    try {
      restorePortableBackup(converted.path, dm.dataDirectory, converted.passphrase);
    } finally {
      try { if (fs.existsSync(converted.path)) fs.unlinkSync(converted.path); } catch { /* ignore */ }
    }
    dm.reloadAll();
    getUsageLedger().load(); // v3.0.38：便携备份恢复后重放账本
    app.relaunch();
    app.exit(0);
    return { report };
  });

  // ===== v3.0.19 可携带备份（全部追加；上面既有 backup 通道一行未动）=====
  // 创建：防覆盖改名 → 封装主密钥 → 全量收集打包。
  // v3.0.67：mode=v3 便捷备份（默认，内置钥匙封装、免口令跨机可还原）；mode=v2 安全备份（一次性口令，仅返回值回传一次）。
  const resolveBackupMode = (explicit?: string): 'v2' | 'v3' => {
    if (explicit === 'v2' || explicit === 'v3') return explicit;
    return dm.getSettings().backupFormat === 'v2' ? 'v2' : 'v3';
  };
  ipcMain.handle('backup:createPortable', (_e, destPath: string, mode?: string) => {
    const dest = uniquifyBackupDest(String(destPath || ''));
    if (!dest) throw new Error('备份保存路径为空');
    const result = createPortableBackup(dm.dataDirectory, dest, app.getVersion(), resolveBackupMode(mode));
    dm.saveSettings({ lastBackupTime: new Date().toISOString() });
    return result;
  });
  // 一键导出：复用默认备份目录与文件名生成器，无原生对话框。
  ipcMain.handle('backup:exportPortable', (_e, mode?: string) => {
    const s = dm.getSettings();
    if (!s.backupDir) throw new Error('尚未设置默认备份目录');
    fs.mkdirSync(s.backupDir, { recursive: true });
    const dest = uniquifyBackupDest(path.join(s.backupDir, backupFileName()));
    const result = createPortableBackup(dm.dataDirectory, dest, app.getVersion(), resolveBackupMode(mode));
    dm.saveSettings({ lastBackupTime: new Date().toISOString() });
    return result;
  });
  // v3.0.67：备份格式互转（旧 ZIP / v2 / v3 → v2 安全备份 或 v3 便捷备份）。
  // 新文件写源文件同目录、绝不覆盖源文件；v2→v3 需源口令；zip 先真解析转 v2 再按目标转发。
  ipcMain.handle('backup:convertFormat', (_e, srcPath: string, target: string, passphrase?: string) => {
    const src = String(srcPath || '');
    if (!src || !fs.existsSync(src)) throw new Error('备份文件不存在');
    const tgt: 'v2' | 'v3' = target === 'v2' ? 'v2' : 'v3';
    const dir = path.dirname(src);
    const stem = path.basename(src, path.extname(src));
    const rawHead = fs.readFileSync(src).subarray(0, 8);
    const isZip = rawHead.length >= 2 && rawHead[0] === 0x50 && rawHead[1] === 0x4b;
    if (isZip) {
      const tmpV2 = path.join(app.getPath('temp'), `nianyu-conv-${Date.now()}.ny`);
      const converted = convertLegacyZipToV2({
        zipPath: src,
        destPath: tmpV2,
        userData: app.getPath('userData'),
        appVersion: app.getVersion(),
      });
      try {
        if (tgt === 'v2') {
          // 旧 ZIP → v2：转换器产物即目标格式，搬到源同目录（不覆盖）
          const dest = uniquifyBackupDest(path.join(dir, `${stem}_v2${BACKUP_EXTENSION}`));
          fs.copyFileSync(converted.path, dest);
          return { path: dest, passphrase: converted.passphrase, kind: 'v2' };
        }
        const dest = uniquifyBackupDest(path.join(dir, `${stem}_v3${BACKUP_EXTENSION}`));
        const res = convertPortableBackup(converted.path, 'v3', converted.passphrase, dest);
        return { path: res.path, passphrase: '', kind: 'v3' };
      } finally {
        try { if (fs.existsSync(tmpV2)) fs.unlinkSync(tmpV2); } catch { /* ignore */ }
      }
    }
    const dest = uniquifyBackupDest(path.join(dir, `${stem}_${tgt}${BACKUP_EXTENSION}`));
    const res = convertPortableBackup(src, tgt, String(passphrase || ''), dest);
    return { path: res.path, passphrase: res.passphrase, kind: res.kind };
  });
  // 还原：仅成功返回后才 reload + relaunch + exit；任何失败都在替换前抛出，数据零写入。
  ipcMain.handle('backup:restorePortable', (_e, backupPath: string, passphrase: string) => {
    restorePortableBackup(String(backupPath || ''), dm.dataDirectory, String(passphrase || ''));
    dm.reloadAll();
    getUsageLedger().load(); // v3.0.38：便携备份恢复后重放账本
    abPruneOrphanRoleConfig(); // v3.0.32：导入后清理指向不存在角色的主动行为配置，避免数据污染
    app.relaunch();
    app.exit(0);
  });
  // 免口令探测：v2 只读明文头；v1/zip 读清单；任何异常返回 unknown（不输出密钥材料）。
  ipcMain.handle('backup:peekInfo', (_e, backupPath: string) => {
    try {
      return peekBackupInfo(String(backupPath || ''));
    } catch {
      return { kind: 'unknown', appVersion: null, format: null, size: 0 };
    }
  });

  // ===== v3.0.18 日记与加密（全部追加；既有 cursor / backup 通道逐字不动）=====
  // list/get 附带该篇的摘要产物（只给 UI 展示；门控注入仍只在 buildSystemPrompt 内发生）。
  ipcMain.handle('diary:list', (_e, selfRoleId?: string) => {
    const summaries = diaryStore.snapshot().summaries;
    // v3.0.25：同一通道附带只读排程视图（浅拷贝，不写回 store，不落盘）。
    const tasks = diaryStore.listTasks();
    return diaryStore.listDiaries(selfRoleId).map((d) => ({
      ...d,
      diary_summaries: summaries.filter((s) => s.diaryId === d.id),
      scheduleTasks: tasks.filter((t) => t.diaryId === d.id),
    }));
  });
  ipcMain.handle('diary:get', (_e, id: string) => {
    const d = diaryStore.getDiary(String(id || ''));
    if (!d) return undefined;
    return {
      ...d,
      diary_summaries: diaryStore.snapshot().summaries.filter((s) => s.diaryId === d.id),
      scheduleTasks: diaryStore.listTasks().filter((t) => t.diaryId === d.id),
    };
  });
  // v3.0.22：渲染层之外第二道门——无效归属一律抛 E_DIARY_NO_SELF_ROLE，不再回退任何身份。
  ipcMain.handle('diary:create', (_e, p: DiaryCreateParams) => {
    const selfRoleId = assertDiaryCreateSelfRole(p?.selfRoleId);
    const entry = diaryStore.createDiary({
      selfRoleId,
      date: p.date || new Date().toISOString().slice(0, 10),
      title: p.title || '',
      content: p.content || '',
    });
    broadcastDiaryChanged({ diaryId: entry.id, kind: 'entry' });
    return entry;
  });
  // v3.0.22 触发③：首次进入日记页由渲染层调用；幂等，有变更才广播。
  ipcMain.handle('diary:ensureMigrated', () => migrateDiarySelfRoles(true));
  ipcMain.handle('diary:update', (_e, id: string, patch: DiaryPatch) => {
    const before = diaryStore.getDiary(String(id || ''));
    const unchanged = !!before && !!patch &&
      (patch.date === undefined || patch.date === before.date) &&
      (patch.title === undefined || patch.title === before.title) &&
      (patch.content === undefined || patch.content === before.content) &&
      (patch.allowAi === undefined || patch.allowAi === before.allowAi) &&
      (patch.visibleRoleIds === undefined ||
        JSON.stringify([...patch.visibleRoleIds].sort()) === JSON.stringify([...(before.visibleRoleIds || [])].sort()));
    const entry = diaryStore.updateDiary(String(id || ''), patch || {});
    if (!entry) throw new Error('日记不存在');
    broadcastDiaryChanged({ diaryId: entry.id, kind: 'entry' });
    // 保存先返回、AI 后台执行：allowAi=false 时 scheduleDiaryAi 不触发任何网络请求。
    // 仅删除留言产物（aiComments-only patch）不是正文编辑，不重复触发整批留言生成。
    const onlyCommentPatch = Object.keys(patch || {}).every((k) => k === 'aiComments');
    if (!onlyCommentPatch) scheduleDiaryAi(entry, unchanged);
    return entry;
  });
  ipcMain.handle('diary:delete', (_e, id: string) => {
    const ok = diaryStore.deleteDiary(String(id || ''));
    if (ok) {
      try { getDiaryCommentScheduler().dropTasksForDiary(String(id || '')); } catch { /* ignore */ }
      broadcastDiaryChanged({ diaryId: String(id || ''), kind: 'entry' });
    }
    return ok;
  });
  ipcMain.handle('diary:regenerateComments', (_e, id: string, roleIds?: string[]) =>
    // 批量「让 AI 重新留言」是用户显式意图，UI 已自绘二次确认；旧串软撤后强制重生成。
    generateDiaryComments(String(id || ''), roleIds, { force: true, scheduleKind: 'manual' })
  );
  ipcMain.handle('diary:replyAdd', (_e, id: string, commentId: string, text: string) =>
    addDiaryUserReply(String(id || ''), String(commentId || ''), String(text || ''))
  );
  ipcMain.handle('diary:commentRegenerateOne', (_e, id: string, roleId: string) => {
    const rid = String(roleId || '');
    const d = diaryStore.getDiary(String(id || ''));
    if (!d || !canRoleAccessDiary(d, rid)) {
      return makeDiaryAiResult([], rid ? [rid] : [], 'NO_VISIBLE_ROLE');
    }
    diaryStore.dropTasksForRole(d.id, rid, ['pending', 'due']);
    clearDiaryNhppsForRole(d.id, rid);
    return generateDiaryComments(d.id, [rid], { force: true, scheduleKind: 'manual' });
  });
  ipcMain.handle('diary:summarize', (_e, id: string, roleIds?: string[]) =>
    summarizeDiary(String(id || ''), roleIds)
  );
  ipcMain.handle('diary:listOrphans', () =>
    diaryStore.listOrphans((dm.getSettings().selfRoles || []).map((r) => r.id))
  );
  ipcMain.handle('diary:reassignOrphans', (_e, from: string, to: string) =>
    diaryStore.reassignOrphans(String(from || ''), String(to || 'none'))
  );
  ipcMain.handle('encryption:status', () => dm.getEncryptionStatus());

  // ---------- 应用数据保存路径（实时数据，非备份）----------
  ipcMain.handle('data:getPath', () => {
    return {
      current: dm.getCurrentDataPath(),
      custom: dm.getCustomDataPath(),
      def: defaultDataDirPath(),
    };
  });
  ipcMain.handle('data:setPath', (_e, dir: string) => {
    const res = dir && dir.trim() ? dm.setCustomDataPath(dir) : dm.resetDataPathToDefault();
    if (res.ok) {
      // 数据已整体迁移到新目录并写入 path-config；延迟重启以让 IPC 响应先返回前端，
      // 重启后 resolveDataDir() 读取新配置，后续写入落到新目录，避免内存态与磁盘配置不一致。
      setTimeout(() => {
        app.relaunch();
        app.exit(0);
      }, 400);
    }
    return res;
  });
  // `data:pickDir` 已迁至 dialogBridge.ts（v2.3.97）

  // ---------- 错误日志 ----------
  ipcMain.handle('error:log', (_e, category: 'functional' | 'model' | 'other', message: string, detail?: string) => {
    dm.logError(category, message, detail);
  });
  ipcMain.handle('error:get', () => dm.getErrorLog());
  ipcMain.handle('error:clear', () => dm.clearErrorLog());

  // ---------- 语音：ASR 转写 ----------
  // v3.0.66：默认使用内置离线模型（tinyasr，中文，随安装包内置）；可在设置里切换为自定义 ASR API。
  ipcMain.handle('audio:transcribe', async (_e, data: Uint8Array) => {
    const s = dm.getSettings();
    const v = s.voice;
    const engine = v?.asrEngine === 'api' ? 'api' : 'builtin';
    if (engine === 'builtin') {
      let pcm: Float32Array;
      try {
        pcm = decodeWavToMono16k(Buffer.from(data));
      } catch (err: any) {
        throw new Error(`内置语音识别无法解析录音：${err?.message || String(err)}`);
      }
      if (!pcm.length) throw new Error('录音为空');
      return transcribeBuiltinPcm(pcm, v?.asrBuiltinLang === 'zh-Hant' ? 'zh-Hant' : 'zh-Hans');
    }
    if (!v?.asrBaseUrl || !v?.asrApiKey) {
      throw new Error('未配置语音输入 API（请在设置中填写 ASR 专用 Base URL 与 API Key，或将语音识别引擎切回「内置离线模型」）');
    }
    const fmt = (v.asrFormat || 'wav') as 'wav' | 'mp3' | 'm4a' | 'flac' | 'webm';
    return transcribeAudio(
      { baseUrl: v.asrBaseUrl, apiKey: v.asrApiKey },
      Buffer.from(data),
      v.asrModel || 'whisper-1',
      fmt,
      v.asrLanguage || undefined
    );
  });
  // v3.0.66：录音开始即预热内置识别 Worker（提前加载中文模型，停止录音后无需等待）
  ipcMain.handle('audio:builtinWarmup', async () => {
    const v = dm.getSettings().voice;
    if (v?.asrEngine === 'api') return false;
    return warmupBuiltinAsr();
  });

  // ---------- 语音：TTS 合成，返回 base64 mp3 ----------
  // roleId 可选：按数字人角色解析独立语音 API/音色（ttsVoices[roleId] 支持 RoleTtsConfig 或旧版纯音色名，v2.3.19）。
  // 朗读缓存：同一（端点+模型+音色+语速+音调+文本）直接复用磁盘缓存，重复朗读不再调用 API、不消耗 token；
  // 设置 voice.ttsRegenerate=true 或调用方传入 forceRegenerate=true（右键「重新生成语音」）时跳过缓存强制重新合成（结果仍回写缓存）。
  // v2.3.44：全局 TTS 总开关 voice.ttsEnabled=false 时直接拒绝（聊天界面已隐藏播报按钮，此处作防御）。
  ipcMain.handle('audio:tts', async (_e, text: string, roleId?: string, forceRegenerate?: boolean) => {
    const v = dm.getSettings().voice;
    if (v?.ttsEnabled === false) throw new Error('全局 TTS 语音已关闭（可在聊天界面标题栏开启）');
    const rv = (roleId && v.ttsVoices && v.ttsVoices[roleId]) || undefined;
    const rvCfg = typeof rv === 'string' ? { voice: rv } : rv || {};
    // v2.3.94 需求 8：角色绑定了某个 ttsConfigs 项（configId）时，baseUrl/apiKey/model/默认音色
    // 全部取自那一项，而不是全局当前启用配置。角色自己显式填了的字段优先级最高。
    const boundCfg = rvCfg.configId && Array.isArray(v.ttsConfigs)
      ? v.ttsConfigs.find((c) => c && c.id === rvCfg.configId)
      : undefined;
    // 「当前启用配置」：优先数组里 activeTtsId 命中的项，没有则退回扁平字段（老用户迁移前的唯一来源）。
    const activeCfg = resolveMediaConfig(v.ttsConfigs, v.activeTtsId, {
      baseUrl: v.ttsBaseUrl,
      apiKey: v.ttsApiKey,
      model: v.ttsModel,
      voice: v.ttsVoice,
    });
    const baseUrl = rvCfg.baseUrl || boundCfg?.baseUrl || activeCfg?.baseUrl || v.ttsBaseUrl;
    const apiKey = rvCfg.apiKey || boundCfg?.apiKey || activeCfg?.apiKey || v.ttsApiKey;
    if (!baseUrl || !apiKey) throw new Error('未配置 TTS 专用 API，请在设置中填写独立的 Base URL 与 API Key');
    // 音色留空时由各协议合成函数明确报错提示补填（不内置默认）
    const voiceName = rvCfg.voice || boundCfg?.voice || activeCfg?.voice || v.ttsVoice || '';
    const model = rvCfg.model || boundCfg?.model || activeCfg?.model || v.ttsModel || '';
    // 语速/音调（v2.3.34）：角色级配置优先，其次全局；均未设时用默认（1 倍速 / 0 音调 = 原样）
    const speed = rvCfg.speed ?? v.ttsSpeed ?? 1;
    const pitch = rvCfg.pitch ?? v.ttsPitch ?? 0;
    const cacheDir = path.join(dm.dataDirectory, 'tts-cache');
    try { fs.mkdirSync(cacheDir, { recursive: true }); } catch { /* 目录已存在等，忽略 */ }
    const cacheKey = ttsCacheKey(baseUrl, model, voiceName, text, speed, pitch, apiKey, rvCfg?.configId || activeCfg?.id || '');
    // 缓存按实际容器分扩展名（Gemini 协议为 WAV，其余为 MP3），读取时按扩展名还原 MIME
    const candidates: { file: string; mime: string }[] = [
      { file: path.join(cacheDir, `${cacheKey}.mp3`), mime: 'audio/mpeg' },
      { file: path.join(cacheDir, `${cacheKey}.wav`), mime: 'audio/wav' },
    ];
    if (v.ttsRegenerate !== true && forceRegenerate !== true) {
      for (const c of candidates) {
        if (fs.existsSync(c.file)) {
          try {
            return `data:${c.mime};base64,${fs.readFileSync(c.file).toString('base64')}`;
          } catch { /* 缓存读取失败则走正常合成 */ }
        }
      }
    }
    const { audio, mime } = await textToSpeech({ baseUrl, apiKey }, text, model, voiceName, { speed, pitch });
    try { fs.writeFileSync(path.join(cacheDir, `${cacheKey}.${mime === 'audio/wav' ? 'wav' : 'mp3'}`), audio); } catch { /* 缓存写入失败不影响本次播放 */ }
    return `data:${mime};base64,${audio.toString('base64')}`;
  });

  // ---------- 调试模式（v2.3.19）：快照/恢复实现「修改不生效」+ 手动触发 + 错误报告 ----------
  // 原理：进入调试时把 store.json / settings.json / proactive-nhpp.json 快照到 dataDir/debug-backup/；
  // 会话内一切写入照常真实发生（因此可完整测试全链路），退出调试时用快照覆盖回去并 reloadAll，
  // 等效于「该模式内造成的一切修改都不会生效」；同时汇总本会话新增的错误日志按功能分类输出。
  let debugActive = false;
  let debugStartAt = 0;
  const debugSnapshotFiles = ['store.json', 'settings.json', 'proactive-nhpp.json'];
  const resolveChatRole = (ct: string, cid: string): string | null => {
    if (ct === 'single') return cid;
    const g = dm.getGroup(cid);
    const first = (g?.member_ids || '').split(',').map((s) => s.trim()).filter(Boolean)[0];
    return first || null;
  };
  ipcMain.handle('debug:start', () => {
    if (debugActive) return { ok: true, already: true };
    try {
      const dir = path.join(dm.dataDirectory, 'debug-backup');
      fs.mkdirSync(dir, { recursive: true });
      for (const f of debugSnapshotFiles) {
        const src = path.join(dm.dataDirectory, f);
        if (fs.existsSync(src)) fs.copyFileSync(src, path.join(dir, f));
      }
      debugActive = true;
      debugStartAt = Date.now();
      dm.logError('functional', '[调试] 调试模式已开始：本会话内的所有修改将在结束后全部恢复');
      broadcast('settings:changed', {});
      return { ok: true };
    } catch (e: any) {
      return { ok: false, error: e?.message || String(e) };
    }
  });
  ipcMain.handle('debug:trigger', async (_e, kind: string, chatType: string, chatId: string) => {
    try {
      if (kind === 'proactive') {
        await handleProactive({ chatType, chatId });
        return { ok: true, message: '已触发主动消息（按当前设置生成并发送）' };
      }
      if (kind === 'moments' || kind === 'relationship') {
        const roleId = resolveChatRole(chatType, chatId);
        if (!roleId) return { ok: false, error: '该聊天没有可用角色（群聊取第一位成员）' };
        const res = await requestRelationshipAndMoments(chatType, chatId, roleId, {
          force: true,
          doRelationship: kind === 'relationship',
          doMoments: kind === 'moments',
        });
        return {
          ok: true,
          message: kind === 'moments' ? `已触发朋友圈自动发（新增 ${res.moments} 条）` : '已触发关系判定',
        };
      }
      if (kind === 'sceneImage') {
        const roleId = resolveChatRole(chatType, chatId);
        if (!roleId) return { ok: false, error: '该聊天没有可用角色（群聊取第一位成员）' };
        await triggerSceneImage(chatType, chatId, roleId);
        return { ok: true, message: '已触发异步场景生图' };
      }
      return { ok: false, error: `未知触发类型: ${kind}` };
    } catch (e: any) {
      return { ok: false, error: e?.message || String(e) };
    }
  });
  ipcMain.handle('debug:end', async () => {
    if (!debugActive) return { ok: false, error: '调试模式未开启' };
    debugActive = false;
    const dir = path.join(dm.dataDirectory, 'debug-backup');
    let restored = 0;
    for (const f of debugSnapshotFiles) {
      const bak = path.join(dir, f);
      if (fs.existsSync(bak)) {
        try {
          fs.copyFileSync(bak, path.join(dm.dataDirectory, f));
          restored += 1;
        } catch { /* 单文件恢复失败继续处理其余 */ }
      }
    }
    dm.reloadAll();
    broadcast('settings:changed', {});
    // 汇总本会话新增错误，按功能分类输出（functional=功能链路 / model=模型调用 / other=其他）
    const report: Record<string, { time: string; message: string }[]> = {};
    try {
      for (const e of dm.getErrorLog()) {
        const t = new Date(e.time || 0).getTime();
        if (!(t >= debugStartAt)) continue;
        const cat = e.category || 'other';
        (report[cat] = report[cat] || []).push({ time: e.time, message: e.message });
      }
    } catch { /* 读取失败则返回空报告 */ }
    return { ok: true, restored, report };
  });

  // ---------- 语音：拉取 TTS 音色列表（v2.3.22 起全量实时拉取，软件不再内置任何音色清单） ----------
  // 政策（用户明令）：音色一律自动从厂商接口拉取；没有列表 API 的厂商返回空列表，音色由用户手填。
  // 音色输入框本身是自由文本（ComboBox 仅作建议），永远不会硬编码音色清单。
  //
  // v2.3.94 需求 8（人物音色绑定）：本 handler 接受可选参数，以支持「按人物绑定的某个 ttsConfigs 项」
  // 去拉音色列表 —— 否则多配置下音色永远来自全局扁平字段（即当前启用配置），绑到别的配置就拉错。
  // 解析优先级（自高而低）：
  //   ① 显式 baseUrl / apiKey（调用方自带凭据，用于角色编辑器里尚未落盘的草稿）
  //   ② configId 命中的 ttsConfigs 项（人物音色绑定指定的配置）
  //   ③ 当前启用配置（activeTtsId，未指定时取 ttsConfigs[0]）
  //   ④ 全局扁平字段 ttsBaseUrl / ttsApiKey（老用户迁移前的唯一来源）
  //
  // 返回值（**向后兼容**）：
  //   - 不传 opts（即旧调用点，如设置页音色框）→ 返回 string[]，与 v2.3.22 行为完全一致；
  //   - 传 opts（新调用点，角色编辑器）→ 返回 VoiceListResult，带 reason 分类，
  //     供 UI 区分「该提供商根本没有音色列表端点 → 引导手填」与「网络/密钥错误 → 提示重试」。
  ipcMain.handle(
    'audio:listVoices',
    async (
      _e,
      opts?: { configId?: string; baseUrl?: string; apiKey?: string }
    ): Promise<string[] | VoiceListResult> => {
    const v = dm.getSettings().voice;
    // —— 解析本次请求使用的凭据（优先级见上方注释）——
    const explicitBase = (opts?.baseUrl || '').trim();
    const explicitKey = (opts?.apiKey || '').trim();
    let hitConfig: MediaApiConfig | undefined;
    if (opts?.configId && Array.isArray(v?.ttsConfigs)) {
      hitConfig = v.ttsConfigs.find((c) => c && c.id === opts.configId);
    }
    const activeCfg = resolveMediaConfig(v?.ttsConfigs, v?.activeTtsId, {
      baseUrl: v?.ttsBaseUrl,
      apiKey: v?.ttsApiKey,
      model: v?.ttsModel,
      voice: v?.ttsVoice,
    });
    const baseUrlRaw = explicitBase || hitConfig?.baseUrl || activeCfg?.baseUrl || v?.ttsBaseUrl || '';
    const apiKeyRaw = explicitKey || hitConfig?.apiKey || activeCfg?.apiKey || v?.ttsApiKey || '';
    const detail = !!opts; // 是否需要返回带 reason 的结构化结果

    /** 无凭据时的统一出口：旧调用点返回 []，新调用点返回结构化「未配置」 */
    const bail = (reason: VoiceListResult['reason'], message: string): string[] | VoiceListResult => {
      if (!detail) return [];
      return { voices: [], ok: false, reason, message, providerId: '' };
    };

    if (!baseUrlRaw || !apiKeyRaw) {
      return bail('no-config', '未配置 TTS API（请先在设置里添加 TTS 配置，或在下方手填 Base URL 与 API Key）');
    }
    try {
      const vb = baseUrlRaw.trim().replace(/\/+$/, '').replace(/\/audio\/speech$/i, '');
      // 无公开列表端点的厂商：返回空列表，音色手填
      const noEndpoint = (providerId: string): string[] | VoiceListResult => {
        if (!detail) return [];
        return {
          voices: [],
          ok: false,
          reason: 'no-endpoint',
          message: '该提供商没有公开的音色列表端点，请在下方直接手填音色 ID',
          providerId,
        };
      };
      if (/\/t2a_v2$/i.test(vb)) return noEndpoint('minimax'); // MiniMax
      if (/api\.openai\.com/i.test(vb)) return noEndpoint('openai-native'); // OpenAI 官方（音色见官方文档手填）
      if (/generativelanguage\.googleapis\.com/i.test(vb)) return noEndpoint('gemini'); // Gemini（官方文档预置音色，手填）
      if (/openspeech\.bytedance\.com/i.test(vb)) return noEndpoint('bytedance'); // 字节火山（voice_type 见控制台）
      if (/tencentcloudapi\.com/i.test(vb)) return noEndpoint('tencent'); // 腾讯云（VoiceType 见控制台）
      if (/baidubce\.com|tsn\.baidu\.com/i.test(vb)) return noEndpoint('baidu'); // 百度（voicer 见控制台）
      if (/dashscope\.aliyuncs\.com/i.test(vb)) return noEndpoint('aliyun'); // 阿里 qwen-tts（音色名见文档）
      // Azure：GET /cognitiveservices/voices/list → ShortName
      if (/tts\.speech\.microsoft\.com/i.test(vb)) {
        try {
          const origin = new URL(vb).origin;
          const vr = await fetch(`${origin}/cognitiveservices/voices/list`, {
            headers: { 'Ocp-Apim-Subscription-Key': apiKeyRaw },
          });
          if (vr.ok) {
            const vd: any = await vr.json();
            const names = (Array.isArray(vd) ? vd : []).map((x: any) => x?.ShortName).filter(Boolean);
            if (names.length) return detail ? { voices: names, ok: true, reason: 'ok', providerId: 'azure' } : names;
          }
          if (vr.status === 401 || vr.status === 403) {
            return bail('auth', `Azure 拒绝了该请求（HTTP ${vr.status}），请检查 API Key 是否正确`);
          }
          return bail('network', `Azure 音色列表接口返回 HTTP ${vr.status}`);
        } catch (e: any) {
          return bail('network', `网络错误：${e?.message || String(e)}`);
        }
      }
      // ElevenLabs：GET /v1/voices → voice_id
      if (/api\.elevenlabs\.io/i.test(vb)) {
        const lvb = /\/v1/i.test(vb) ? vb : `${vb}/v1`;
        try {
          const vr = await fetch(`${lvb}/voices`, { headers: { 'xi-api-key': apiKeyRaw } });
          if (vr.ok) {
            const vd: any = await vr.json();
            const ids = (vd?.voices || []).map((x: any) => x?.voice_id).filter(Boolean);
            if (ids.length) return detail ? { voices: ids, ok: true, reason: 'ok', providerId: 'elevenlabs' } : ids;
          }
          if (vr.status === 401 || vr.status === 403) {
            return bail('auth', `ElevenLabs 拒绝了该请求（HTTP ${vr.status}），请检查 API Key 是否正确`);
          }
          return bail('network', `ElevenLabs 音色列表接口返回 HTTP ${vr.status}`);
        } catch (e: any) {
          return bail('network', `网络错误：${e?.message || String(e)}`);
        }
      }
      // Fish Audio：GET /model → _id
      if (/api\.fish\.audio/i.test(vb)) {
        try {
          const fr = await fetch('https://api.fish.audio/model?page_size=30', { headers: { Authorization: `Bearer ${apiKeyRaw}` } });
          if (fr.ok) {
            const fd: any = await fr.json();
            const ids = (fd?.items || []).map((x: any) => x?._id || x?.id).filter(Boolean);
            if (ids.length) return detail ? { voices: ids, ok: true, reason: 'ok', providerId: 'fishaudio' } : ids;
          }
          if (fr.status === 401 || fr.status === 403) {
            return bail('auth', `Fish Audio 拒绝了该请求（HTTP ${fr.status}），请检查 API Key 是否正确`);
          }
          return bail('network', `Fish Audio 音色列表接口返回 HTTP ${fr.status}`);
        } catch (e: any) {
          return bail('network', `网络错误：${e?.message || String(e)}`);
        }
      }
      // Cartesia：GET /voices → id
      if (/api\.cartesia\.ai/i.test(vb)) {
        try {
          const cr = await fetch(`${vb}/voices`, { headers: { 'X-API-Key': apiKeyRaw, 'Cartesia-Version': '2025-04-16' } });
          if (cr.ok) {
            const cd: any = await cr.json();
            const ids = (Array.isArray(cd) ? cd : cd?.voices || []).map((x: any) => x?.id).filter(Boolean);
            if (ids.length) return detail ? { voices: ids, ok: true, reason: 'ok', providerId: 'cartesia' } : ids;
          }
          if (cr.status === 401 || cr.status === 403) {
            return bail('auth', `Cartesia 拒绝了该请求（HTTP ${cr.status}），请检查 API Key 是否正确`);
          }
          return bail('network', `Cartesia 音色列表接口返回 HTTP ${cr.status}`);
        } catch (e: any) {
          return bail('network', `网络错误：${e?.message || String(e)}`);
        }
      }
      // AWS Polly：DescribeVoices（SigV4 签名，实现在 ai.ts）
      if (/polly\.[a-z0-9-]+\.amazonaws\.com/i.test(vb)) {
        try {
          const ids = await listPollyVoices(vb, apiKeyRaw);
          if (ids.length) return detail ? { voices: ids, ok: true, reason: 'ok', providerId: 'polly' } : ids;
          return bail('empty', '该 AWS 账号下没有返回可用音色，请确认区域与凭据');
        } catch (e: any) {
          return bail('network', `Polly 签名或网络错误：${e?.message || String(e)}`);
        }
      }
      // OpenAI 兼容：GET /audio/voices；服务端不支持该端点时按「网络/端点异常」提示（不回退任何内置清单）
      const url = `${vb}/audio/voices`;
      try {
        const resp = await fetch(url, { headers: { Authorization: `Bearer ${apiKeyRaw}` } });
        if (resp.ok) {
          const data: any = await resp.json().catch(() => null);
          const arr: any[] = Array.isArray(data) ? data : data?.voices ?? data?.data ?? [];
          if (Array.isArray(arr) && arr.length) {
            const names = arr
              .map((x) => (typeof x === 'string' ? x : x?.id || x?.name || x?.voice || ''))
              .filter((x) => !!x);
            if (names.length) {
              return detail ? { voices: names, ok: true, reason: 'ok', providerId: 'openai-compatible' } : names;
            }
          }
          return bail('empty', '该服务端响应中没有音色列表（/audio/voices 返回空），请直接手填音色 ID');
        }
        if (resp.status === 401 || resp.status === 403) {
          return bail('auth', `服务端拒绝了该请求（HTTP ${resp.status}），请检查 API Key 是否正确`);
        }
        if (resp.status === 404) {
          return bail('no-endpoint', '该服务端没有 /audio/voices 音色列表端点，请直接手填音色 ID');
        }
        return bail('network', `音色列表接口返回 HTTP ${resp.status}`);
      } catch (e: any) {
        return bail('network', `网络错误：${e?.message || String(e)}`);
      }
    } catch (e: any) {
      /* 解析 baseUrl 失败等极端情况：旧调用点返回空，新调用点给出可读原因 */
      return bail('network', `请求失败：${e?.message || String(e)}`);
    }
  });

  // ---------- 快捷小窗 ----------
  // 可携带 initialChat（如观察者私密小窗 obs:<groupId>:<roleId>），将小窗直接切到该会话
  let pendingMiniChat:
    | { chatType: string; chatId: string; isObserverPrivate?: boolean }
    | null = null;
  ipcMain.handle(
    'mini:open',
    (_e, p?: { initialChat?: { chatType: string; chatId: string; isObserverPrivate?: boolean } }) => {
      const initial = p?.initialChat || null;
      if (miniWindow && !miniWindow.isDestroyed()) {
        miniWindow.webContents.send('mini:switch', initial);
        syncThemeToRenderer(miniWindow, true);
        miniWindow.setOpacity(1);
        miniWindow.show();
        miniWindow.focus();
        return;
      }
      pendingMiniChat = initial;
      showMiniWindow();
    }
  );
  // 悬浮球面板点击某聊天：呼出该聊天的「小窗」界面（而非主窗口），契合快捷选择聊天定位
  // v2.3.126：小窗**已存在**时必须显式下发 mini:switch 切到被点击的会话。
  // 原来只写 pendingMiniChat 就 showMiniWindow()，而 pendingMiniChat 只在**小窗挂载时**
  // 被 mini:getInitial 消费一次（已存在的小窗不会再读它），且 showMiniWindow() 发的
  // mini:switch 载荷是 null → 小窗不知道要切到谁 → 点哪个人物都是当前/默认会话。
  // 下面写法与上面的 mini:open 处理器同款：已有小窗直接 send mini:switch（载荷
  // { chatType, chatId }，与 MiniChat 的 onMiniSwitch → applyInitialChat(data) 兼容，
  // 单聊走 getRole、群聊走 getGroup，两种 chatType 都能正确切换）。
  ipcMain.on('ball:open-chat', (_e, chat: { chatType: string; chatId: string; name?: string }) => {
    clearUnreadForChat(chat.chatType, chat.chatId);
    if (miniWindow && !miniWindow.isDestroyed()) {
      miniWindow.webContents.send('mini:switch', { chatType: chat.chatType, chatId: chat.chatId });
      syncThemeToRenderer(miniWindow, true);
      miniWindow.setOpacity(1);
      miniWindow.show();
      miniWindow.focus();
      return;
    }
    // 小窗尚未创建：把目标会话挂到 pendingMiniChat，等小窗挂载时经 mini:getInitial 取走
    pendingMiniChat = { chatType: chat.chatType, chatId: chat.chatId };
    showMiniWindow();
  });

  ipcMain.handle('mini:getInitial', () => {
    const v = pendingMiniChat;
    pendingMiniChat = null;
    return v;
  });
  ipcMain.handle('mini:hide', () => {
    if (miniWindow && !miniWindow.isDestroyed()) miniWindow.hide();
  });
  ipcMain.handle('mini:setOnTop', (_e, v: boolean) => {
    if (miniWindow && !miniWindow.isDestroyed()) applyAlwaysOnTop(miniWindow, !!v, MINI_WINDOW_LEVEL);
  });
  // ===== 空闲主动回复：主进程维护全局权威计时基准（跨窗口唯一数据源）=====
  // 两窗口各自渲染进程独立，无法共享模块变量，因此由主进程统一持有 lastActivity
  // 并每秒广播 elapsed，渲染进程只负责显示，杜绝相位差与初始化差。
  // v2.3.93：idleState / idleCooldownFrozenMs 已提到模块级（与 proactiveAwaitingReply 同处），
  // 由模块级的 awaitingReplyTracker 统一负责「记入等待 / 解除等待」的三份状态清理。
  // 渲染端当前查看的聊天（`${chatType}:${chatId}`）。窗口隐藏/托盘后仍保留，
  // 供主动消息调度器判断该对哪个聊天开口（与悬浮球未读判定共用同一来源）。
  // 注意：activeChatKeyMain 已在模块顶层声明，此处不再重复声明。
  ipcMain.handle('idle:get', (_e, chatKey: string) => {
    return idleState.get(chatKey) ?? null;
  });
  ipcMain.on('idle:set', (_e, data: { chatKey: string; ts: number }) => {
    if (!data || !data.chatKey) return;
    idleState.set(data.chatKey, data.ts);
    // 广播给所有窗口，使其 lastActivityRef 同步为权威值
    broadcast('idle:activity', { chatKey: data.chatKey, timestamp: data.ts });
  });
  // ===== v2.3.93：等待回复状态查询 + 「我不回复」 =====
  // 进入/切换聊天时查询当前 chatKey 是否在等待；开关关闭时 tracker 恒返回 false（不显示提示）。
  ipcMain.handle('idle:isAwaitingReply', (_e, p: { chatType: string; chatId: string }): boolean => {
    if (!p || !p.chatType || !p.chatId) return false;
    return awaitingReplyTracker.isAwaiting(`${p.chatType}:${p.chatId}`);
  });
  // 「我不回复」：与「用户真的回复了」完全等价的解除（同一 clearAwaitingReply）。
  // 解除后计时基准重置为当下 → 下一条主动消息按「刚回复过」重新计满一个间隔，不立即补发。
  // 解除后同时广播 proactive:awaiting(false) 与 idle:activity，所有已打开窗口同步刷新。
  ipcMain.handle(
    'proactive:skipAwaitingReply',
    (_e, p: { chatType: string; chatId: string }): { ok: boolean; wasAwaiting: boolean } => {
      if (!p || !p.chatType || !p.chatId) return { ok: false, wasAwaiting: false };
      const chatKey = `${p.chatType}:${p.chatId}`;
      const r = clearAwaitingReply(chatKey, 'skip');
      return { ok: true, wasAwaiting: r.wasAwaiting };
    },
  );
  // 全局 tick：广播各聊天已静默毫秒数，渲染进程据此计算剩余秒数（多窗口完全一致）
  setInterval(() => {
    if (quitting) return;
    if (idleState.size === 0) return;
    const now = Date.now();
    const payload: Record<string, number> = {};
    for (const [k, ts] of idleState) {
      // v2.3.92：等回复冷却中的聊天广播冻结值（倒计时不走字），否则用户会看到"一直在倒计时却永远不发"
      const frozenCooldown = idleCooldownFrozenMs.get(k);
      payload[k] = frozenCooldown != null ? frozenCooldown : now - ts;
    }
    broadcast('idle:tick', payload);
  }, 250);

  // ===== 主动消息：主进程统一调度（每个聊天独立计时）=====
  // 原先由渲染进程用 setInterval 自行判断并调用 chats:proactive。主界面关闭到托盘时窗口仅 hide，
  // 渲染进程的定时器会被 Chromium 节流乃至冻结，于是主动消息不触发，直到重新打开窗口才「姗姗来迟」。
  // 改由主进程以 idleState（全局权威计时基准）驱动：窗口隐藏、最小化、托盘常驻都不影响计时与触发。
  // 渲染端只保留倒计时显示，不再自行触发，避免双触发。
  // v2.3.12：调度从「只评估当前查看的聊天」改为「所有开启主动消息的聊天各自独立计时」——
  // 每个聊天用自己的静默时钟 + 自己抽中的随机间隔，到点独立触发（后台触发进未读/悬浮球通知）。
  const proactiveBusyKeys = new Set<string>(); // 正在生成主动消息的 chatKey，防重入
  // 随机模式：每个聊天当前抽中的间隔（毫秒）。触发一条后重抽，实现「每次间隔都随机」。
  const idleRandomOverrideMs = new Map<string, number>();
  // 切换聊天 pause/reset 模式：离开聊天时冻结其计时（记录已静默时长），回到该聊天时解冻续走
  const idleFrozenElapsedMs = new Map<string, number>();
  // 随机范围（秒）：钳制 1~86400（1 秒 ~ 24 小时），且 max >= min
  const randomRangeSec = (s: AppSettings): { min: number; max: number } => {
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    const min = clamp(Math.floor(s.idleRandomMinSec ?? 60), 1, 86400);
    const max = clamp(Math.floor(s.idleRandomMaxSec ?? 1800), min, 86400);
    return { min, max };
  };
  setInterval(() => {
    if (quitting) return;
    const s = dm.getSettings();
    if (s.idleEnabled === false) return;
    // 双引擎互斥：NHPP 智能调度接管后，经典定时机制立即停用（避免两套同时发主动消息）
    if (s.proactiveEngine === 'nhpp') return;
    if (proactiveBusyKeys.size > 0) return; // 串行：同一时刻只生成一条，避免并发刷屏
    // 冷却开关关闭：清空冷却表，避免历史残留误挡（开启时才按冷却跳过）
    // v2.3.93：走 tracker.clearAll —— 逐个 chatKey 广播 proactive:awaiting(false)，
    // 让已打开的窗口立即隐藏「正在等你回复」提示（否则要等下次切聊天才刷新）。
    if (s.idleCooldownUntilReply === false && proactiveAwaitingReply.size > 0) {
      // clearAll 内会一并清空冻结表：残留值会让下次开启开关后计时起点错乱（v2.3.92 原行为）
      awaitingReplyTracker.clearAll('settings-off');
    }
    const switchAction = s.idleSwitchAction || 'continue';
    if (switchAction === 'continue' && idleFrozenElapsedMs.size > 0) {
      idleFrozenElapsedMs.clear(); // continue 模式没有冻结概念，清理历史残留恢复独立计时
    }
    const now = Date.now();
    // 每个聊天独立评估：静默时长 >= 该聊天自己的间隔即超时，挑「超时最久」的一个触发；
    // 当前查看的聊天在超时程度相近时优先（+1ms 平局加成）
    let bestKey: string | null = null;
    let bestOverdue = -1;
    let bestIntervalMs = 0;
    for (const [k, tsRaw] of idleState) {
      let ts = tsRaw;
      if ((s.chatIdleEnabled || {})[k] === false) continue; // 该聊天单独关闭了主动消息
      // v2.3.92「等你回复才发下一条」：真暂停，而非 continue 跳过。
      // 原实现直接 continue，基准时间戳不动 → overdue 单调堆积；
      // 用户一回复（冷却在 addUserMessage 里被清）下一个 3s tick 就立即补发一条（体感 bug）。
      // 现在：首次命中时冻结当前 elapsed（之后 elapsed 不再增长）→ 冷却解除后从零重新计时。
      if (s.idleCooldownUntilReply !== false && proactiveAwaitingReply.has(k)) {
        if (!idleCooldownFrozenMs.has(k)) {
          const base = idleFrozenElapsedMs.get(k);
          idleCooldownFrozenMs.set(k, base != null ? base : Math.max(0, now - ts));
        }
        continue; // 冻结基准后跳过本轮评估（不发送、不推后间隔）
      }
      // 冷却已解除：丢弃冻结值并把基准推到现在 → elapsed 从零重新计时（不立即补发）
      if (idleCooldownFrozenMs.has(k)) {
        idleCooldownFrozenMs.delete(k);
        ts = now;
        idleState.set(k, now);
        broadcast('idle:activity', { chatKey: k, timestamp: now });
      }
      const sep = k.indexOf(':');
      if (sep <= 0) continue;
      const chatType = k.slice(0, sep);
      const chatId = k.slice(sep + 1);
      if (!chatId) continue;
      // 该聊天还没有任何消息则不主动开口（与旧逻辑一致）
      if (dm.getMessages(chatType, chatId).length === 0) continue;
      // 正在生成其它内容（用户发消息 / AI 回复 / 自动接话）时让路，下轮再判
      if (streamControllers.has(chatId)) continue;
      const frozen = idleFrozenElapsedMs.get(k);
      // pause/reset 模式：非当前查看的聊天计时冻结、不后台触发（回来时续走/重置）；
      // continue 模式：所有聊天独立计时，离开后照常在后台触发（消息进未读清单/悬浮球）
      if (frozen == null && !isForegroundChat(k) && switchAction !== 'continue') continue;
      const elapsed = frozen != null ? frozen : now - ts;
      // 触发间隔：fixed=idleInterval 固定值；random=该聊天抽中的随机值（缺失时现抽）
      let intervalMs = (s.idleInterval || 600) * 1000;
      if (s.idleTimingMode === 'random') {
        let ov = idleRandomOverrideMs.get(k);
        if (ov == null) {
          const { min, max } = randomRangeSec(s);
          ov = Math.floor(min * 1000 + Math.random() * (max - min + 1) * 1000);
          idleRandomOverrideMs.set(k, ov);
        }
        intervalMs = ov;
      }
      const overdue = elapsed - intervalMs;
      if (overdue <= 0) continue;
      const score = overdue + (isForegroundChat(k) ? 1 : 0);
      if (score > bestOverdue) {
        bestOverdue = score;
        bestKey = k;
        bestIntervalMs = intervalMs;
      }
    }
    if (!bestKey) return;
    const key = bestKey;
    const sep = key.indexOf(':');
    const chatType = key.slice(0, sep);
    const chatId = key.slice(sep + 1);
    proactiveBusyKeys.add(key);
    // 先重置计时再发请求，杜绝并发重复触发与「窗口恢复后补触发」；
    // intervalMs 随广播下发给渲染端，用于倒计时显示（随机模式下每次触发间隔都不同）
    const startedAt = Date.now();
    idleState.set(key, startedAt);
    idleFrozenElapsedMs.delete(key);
    idleCooldownFrozenMs.delete(key); // v2.3.92：本轮已发出 → 冻结基准作废（随后由 handleProactive 写入冷却表）
    broadcast('idle:activity', { chatKey: key, timestamp: startedAt, intervalMs: bestIntervalMs });
    void handleProactive({ chatType, chatId })
      .catch(() => {
        /* 生成失败已由 handleProactive 内部落库/气泡处理，此处仅防 unhandledrejection */
      })
      .finally(() => {
        proactiveBusyKeys.delete(key);
        // 一条主动消息后需再次静默整段时长才会触发下一条（避免连续刷屏）；
        // 随机模式下立即重抽下一次间隔并随广播下发，保证倒计时与实际触发一致
        const finishedAt = Date.now();
        let nextMs = (dm.getSettings().idleInterval || 600) * 1000;
        const s2 = dm.getSettings();
        if (s2.idleTimingMode === 'random') {
          const { min, max } = randomRangeSec(s2);
          nextMs = Math.floor(min * 1000 + Math.random() * (max - min + 1) * 1000);
          idleRandomOverrideMs.set(key, nextMs);
        }
        idleState.set(key, finishedAt);
        broadcast('idle:activity', { chatKey: key, timestamp: finishedAt, intervalMs: nextMs });
      });
  }, 3000);
  ipcMain.handle('mini:setOpacity', (_e, v: number) => {
    if (miniWindow && !miniWindow.isDestroyed()) {
      miniWindow.setOpacity(Math.max(0.4, Math.min(1, Number(v) || 1)));
    }
  });
  ipcMain.handle('main:show', () => showMainWindow());

  // 打开外部网页（联网搜索结果点击编号）：仅允许 http/https，避免任意协议被拉起
  // 注意：preload 端用 ipcRenderer.send 发送，故此处必须用 ipcMain.on 配对（handle 只响应 invoke）
  ipcMain.on('app:openExternal', async (_e, url: string) => {
    if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
      const { shell } = await import('electron');
      shell.openExternal(url);
    }
  });

  // ---------- 世界书 ----------
  ipcMain.handle('worldbooks:list', () => dm.listWorldBooks());
  ipcMain.handle('worldbooks:get', (_e, id) => dm.getWorldBook(id));
  ipcMain.handle('worldbooks:save', (_e, wb: WorldBook) => {
    // 小念绑定的「念语使用教学」世界书不可编辑：仅内置内容版本刷新（seedBuiltinContent）可更新。
    if (wb?.id === TUTOR_WORLD_BOOK_ID) {
      console.warn('[builtin] IPC worldbooks:save 拒绝修改内置「念语使用教学」世界书');
      return;
    }
    dm.saveWorldBook(wb);
  });
  ipcMain.handle('worldbooks:delete', (_e, id: string) => {
    if (id === TUTOR_WORLD_BOOK_ID) {
      console.warn('[builtin] IPC worldbooks:delete 拒绝删除内置「念语使用教学」世界书');
      return;
    }
    dm.deleteWorldBook(id);
  });
  ipcMain.handle('worldbooks:copy', (_e, id) => dm.copyWorldBook(id) || null);
  ipcMain.handle('worldbooks:import', (_e, content: string, name: string) => {
    const wb = parseWorldBook(content, name);
    if (!wb.id) wb.id = uid('wb');
    dm.saveWorldBook(wb);
    return wb;
  });
  ipcMain.handle('worldbook:effectiveId', (_e, chatType: string, chatId: string) => {
    const settings = dm.getSettings();
    const key = `${chatType}:${chatId}`;
    if (settings.chatWorldBooks && settings.chatWorldBooks[key]) return settings.chatWorldBooks[key];
    if (chatType === 'single') {
      const r = dm.getRole(dm.resolveSingleRoleId(chatType, chatId));
      if (r && r.worldBookId) return r.worldBookId;
    }
    return settings.defaultWorldBookId || '';
  });

  // ---------- 规则库 ----------
  ipcMain.handle('rules:list', () => dm.listRules());
  ipcMain.handle('rules:save', (_e, rule: Rule) => dm.saveRule(rule));
  ipcMain.handle('rules:delete', (_e, id) => dm.deleteRule(id));
  ipcMain.handle('rules:copy', (_e, id) => dm.copyRule(id) || null);
  ipcMain.handle('rules:import', (_e, content: string, name: string) => {
    const rule = parseRule(content, name);
    if (!rule.id) rule.id = uid('rule');
    dm.saveRule(rule);
    return rule;
  });

  // ---------- 记忆 ----------
  ipcMain.handle('memories:list', (_e, roleId?: string) => dm.listMemories(roleId));
  ipcMain.handle('memories:add', (_e, m: Omit<MemoryEntry, 'id' | 'created_at' | 'updated_at'>) =>
    dm.addMemory(m)
  );
  ipcMain.handle('memories:update', (_e, id: string, content: string) => dm.updateMemory(id, content));
  ipcMain.handle('memories:delete', (_e, id) => dm.deleteMemory(id));
  ipcMain.handle('memories:extract', async (_e, chatType: string, chatId: string) =>
    extractMemories(chatType, chatId)
  );

  // ---------- v3.0.60 记忆混合检索 ----------
  ipcMain.handle('memories:search', async (_e, p: {
    query: string; roleId?: string; chatId?: string; worldId?: string;
    memoryLevel?: string; scope?: string; topK?: number;
  }) => {
    const { searchMemory } = await import('./memoryService');
    return searchMemory(p.query, {
      roleId: p.roleId, chatId: p.chatId, worldId: p.worldId,
      memoryLevel: p.memoryLevel, scope: p.scope, topK: p.topK,
    });
  });

  // ---------- v3.0.60 向量模型设置（本地+云端，统一在“模型管理”中） ----------
  ipcMain.handle('vectorModels:list', () => {
    const s = dm.getSettings();
    return (s.vectorModels || []).map(({ apiKey, ...rest }) => rest); // 不把 API Key 返回给前端
  });
  ipcMain.handle('vectorModels:save', (_e, patch: { vectorModels: VectorModelConfig[]; activeVectorModelId?: string }) => {
    const next = dm.saveSettings({
      vectorModels: patch.vectorModels,
      ...(patch.activeVectorModelId !== undefined ? { activeVectorModelId: patch.activeVectorModelId } : {}),
    });
    broadcast('settings:changed', { vectorModels: next.vectorModels, activeVectorModelId: next.activeVectorModelId });
    return { ok: true };
  });
  ipcMain.handle('vectorModels:toggle', (_e, id: string, enabled: boolean) => {
    const s = dm.getSettings();
    const list = (s.vectorModels || []).map((m) => (m.id === id ? { ...m, enabled } : m));
    const next = dm.saveSettings({ vectorModels: list });
    broadcast('settings:changed', { vectorModels: next.vectorModels });
    return { ok: true };
  });

  // ---------- v3.0.60 小窗聊天同步跳转（mini-window:sync-chat）----------
  ipcMain.handle('mini-window:sync-chat', (_e, payload: { chatType: string; chatId: string; name?: string }) => {
    // 通知所有渲染窗口（含小窗）当前选中聊天已变更，小窗据此切换/打开对应会话
    broadcast('mini-window:sync-chat', payload);
    return { ok: true };
  });

  // ---------- 插件导入 ----------
  ipcMain.handle('plugin:import', async (_e, content: string, name: string) =>
    importPluginLogic(content, name)
  );

  // 快速导入（v2.3.51）：把拖入窗口的文件直接导入——PNG 角色卡（含头像）/ 世界书 / 规则 / 插件清单。
  // 逐文件独立处理，单个失败不影响其余；扩展名白名单先行过滤，防止二进制文件被当文本误建规则。
  // v2.3.97：拖放入口已改为「先 import:previewFiles 预检 → 渲染层弹确认 → 再调本 handler」。
  // 本 handler 保持原样（单文件单次导入语义不变），只是把上限/白名单改为与预检共用常量。
  ipcMain.handle('import:dropFiles', async (_e, paths: string[]) => {
    const out: { name: string; ok: boolean; kind?: string; error?: string }[] = [];
    const list = (Array.isArray(paths) ? paths : []).filter((p: unknown) => typeof p === 'string' && p);
    for (const p of list.slice(0, QUICK_IMPORT_MAX_FILES)) {
      const fileName = path.basename(p);
      try {
        const ext = (fileName.split('.').pop() || '').toLowerCase();
        const textOk = QUICK_IMPORT_TEXT_EXTS.includes(ext);
        if (ext !== 'png' && !textOk) {
          out.push({ name: fileName, ok: false, error: 'unsupported' });
          continue;
        }
        const buf = readBinary(p) || Buffer.alloc(0);
        if (buf.subarray(0, 8).equals(PNG_SIG)) {
          const json = parseCharacterPng(buf);
          if (!json) {
            out.push({ name: fileName, ok: false, error: 'not_character_png' });
            continue;
          }
          // 以该 PNG 本身作为头像，直接建卡（快速导入不做编辑预填）
          const avatarName = `avatar_${Date.now()}_${Math.floor(Math.random() * 1e6)}.png`;
          const avatarDest = path.join(dm.imagesDir, avatarName);
          writeBinary(avatarDest, buf);
          const parsed = parseCharacterCard(json);
          const role = buildRoleFromParsed(parsed, fileName.replace(/\.[^.]+$/, ''));
          role.avatar_path = avatarDest;
          dm.createRole(role);
          out.push({ name: fileName, ok: true, kind: 'role' });
          continue;
        }
        const text = buf.toString('utf-8');
        const name = fileName.replace(/\.[^.]+$/, '');
        const r = await importPluginLogic(text, name);
        out.push({ name: fileName, ok: true, kind: r.kind });
      } catch {
        out.push({ name: fileName, ok: false, error: 'read_failed' });
      }
    }
    return out;
  });

  // ---------- 快速导入「预检」（v2.3.97）----------
  // 用户拖入文件后、真正落库**之前**先跑这一条：只读文件、只解析，产出每个文件的
  // 类型 / 大小 / 关键字段摘要 / 失败原因，交渲染层弹确认弹窗。
  //
  // ⚠️ 本 handler **绝不允许有副作用**。具体三条禁令（verify 脚本第 4 条断言守着）：
  //   1) 不调 `importPluginLogic` —— 它走通世界书/角色/规则任一分支都会 dm.savePlugin
  //      建一条 Plugin 记录，预检调一次就等于「看一眼就往库里塞记录」。
  //      改用纯函数 `detectImportContent`（与 importPluginLogic 同一份判定逻辑）。
  //   2) 不调 `dm.createRole` / `dm.saveWorldBook` / `dm.saveRule` / `dm.savePlugin`。
  //   3) 不调 `writeBase64Avatar`，也不 fs.copyFileSync —— 头像一律走「只给路径/内存 data URL」。
  // 落库统一发生在用户点确认之后：走既有 import:dropFiles，或交给编辑器保存。
  ipcMain.handle('import:previewFiles', async (_e, paths: string[]) => {
    const list = (Array.isArray(paths) ? paths : []).filter((p: unknown) => typeof p === 'string' && p);
    const capped = list.slice(0, QUICK_IMPORT_MAX_FILES);
    const items: QuickImportPreviewItem[] = [];

    for (const p of capped) {
      const fileName = path.basename(p);
      const ext = (fileName.split('.').pop() || '').toLowerCase();
      const base = { path: p, fileName, size: 0, ext };
      try {
        // 取大小失败不致命（拿不到就报 0），不影响后续解析
        try {
          base.size = fs.statSync(p).size;
        } catch {
          base.size = 0;
        }
        const textOk = QUICK_IMPORT_TEXT_EXTS.includes(ext);
        if (ext !== 'png' && !textOk) {
          items.push({ ...base, kind: 'plugin', error: { code: 'unsupported' } });
          continue;
        }
        const buf = readBinary(p) || Buffer.alloc(0);
        if (buf.subarray(0, 8).equals(PNG_SIG)) {
          // PNG 角色卡：解析 tEXt/chara。**不复制头像文件**，直接把原路径给渲染层显示。
          const json = parseCharacterPng(buf);
          if (!json) {
            items.push({ ...base, kind: 'role', error: { code: 'not_character_png' } });
            continue;
          }
          const parsed = parseCharacterCard(json);
          const role = buildRoleFromParsed(parsed, fileName.replace(/\.[^.]+$/, ''));
          role.avatar_path = p; // ← 只是路径，不落盘
          items.push({
            ...base,
            kind: 'role',
            rolePreview: buildRolePreview(parsed, role, p, ''),
            draft: { role },
          });
          continue;
        }
        const text = buf.toString('utf-8');
        const name = fileName.replace(/\.[^.]+$/, '');
        const raw = tryParseJson(text);
        const detected = detectImportContent(raw);
        if (detected.kind === 'worldbook') {
          const wb = parseWorldBook(text, name || '导入的世界书');
          // 空 id：编辑器点保存时 saveWorldBook 会当成新记录插入（db 按 id 匹配，匹配不到就 push）
          wb.id = '';
          items.push({
            ...base,
            kind: 'worldbook',
            bookPreview: {
              name: wb.name,
              description: wb.description || undefined,
              entryCount: wb.entries.length,
              keysSample: wb.entries
                .map((e) => (e.key || '').split(',')[0]?.trim())
                .filter(Boolean)
                .slice(0, 5),
            },
            draft: { worldBook: wb },
          });
          continue;
        }
        if (detected.kind === 'role') {
          const parsed = parseCharacterCard(raw);
          const role = buildRoleFromParsed(parsed, name);
          items.push({
            ...base,
            kind: 'role',
            rolePreview: buildRolePreview(parsed, role, '', parsed.avatar || ''),
            draft: { role },
          });
          continue;
        }
        if (detected.kind === 'plugin') {
          const preview: QuickImportPluginPreview = {
            name: String(raw.name || raw.name_for_human || raw.name_for_model || name),
            description: String(raw.description || raw.description_for_human || '') || undefined,
            toolCount: Array.isArray(raw.tools)
              ? raw.tools.length
              : raw.api?.url
                ? 1
                : 0,
            segmentCount: Array.isArray(raw.promptSegments)
              ? raw.promptSegments.length
              : raw.description_for_model
                ? 1
                : 0,
          };
          // 插件没有草稿：项目内本来就没有插件编辑器，故不支持「导入并编辑」
          items.push({ ...base, kind: 'plugin', pluginPreview: preview });
          continue;
        }
        // 规则
        const rule = parseRule(text, name || '导入的规则');
        rule.id = '';
        items.push({
          ...base,
          kind: 'rule',
          rulePreview: {
            name: rule.name,
            excerpt: (rule.content || '').slice(0, 120),
            charCount: (rule.content || '').length,
          },
          draft: { rule },
        });
      } catch (e: any) {
        // 读不了 / 解不开：给出具体原因，不再一律 read_failed（v2.3.97 修正的 gap④）
        const isFsError = e && typeof e === 'object' && typeof e.code === 'string';
        items.push({
          ...base,
          kind: 'plugin',
          error: {
            code: 'read_failed',
            message: isFsError ? `${e.code}` : String(e?.message || e || '').slice(0, 200),
          },
        });
      }
    }
    return { items, truncated: Math.max(0, list.length - capped.length), limit: QUICK_IMPORT_MAX_FILES };
  });

  // 插件列表
  ipcMain.handle('plugin:list', () => dm.listPlugins());

  // 删除插件（仅删插件记录，不级联删底层世界书/角色/规则，避免误伤既有资产）
  ipcMain.handle('plugin:remove', (_e, id: string) => {
    dm.deletePlugin(id);
    return { ok: true };
  });

  // 启停插件
  ipcMain.handle('plugin:toggle', (_e, id: string, enabled: boolean) => {
    const next = dm.updatePlugin(id, { enabled });
    return { ok: !!next, plugin: next };
  });

  // ---------- 技能（v2.3.92 新增；SKILL.md 形态，纯提示词注入，不执行任何脚本）----------
  // 安全边界：导入只接受**用户通过系统对话框选中的文件内容**（file:pickText 已读好传进来），
  // 主进程不接受渲染进程传入的任意路径，避免变成任意文件读取入口。
  ipcMain.handle('skill:import', (_e, content: string, fileName: string) =>
    dm.importSkill(typeof content === 'string' ? content : '', typeof fileName === 'string' ? fileName : '')
  );

  ipcMain.handle('skill:list', () => dm.listSkills());

  // v3.0.1：查询某场对话当前生效的技能名（供聊天气泡下方「正在调用 Skill / 已完成 Skill 调用」状态展示）。
  // 仅读取落盘的 skills.json 并做作用域解析，纯函数、无副作用、不执行任何脚本。
  ipcMain.handle('skill:active', (_e, chatType: string, chatId: string, roleId: string) =>
    dm.getSkillsForChat(
      typeof chatType === 'string' ? chatType : '',
      typeof chatId === 'string' ? chatId : '',
      typeof roleId === 'string' ? roleId : ''
    ).map((s) => s.name)
  );

  ipcMain.handle('skill:remove', (_e, id: string) => ({ ok: dm.deleteSkill(id) }));

  ipcMain.handle('skill:toggle', (_e, id: string, enabled: boolean) => ({
    ok: dm.setSkillEnabled(id, !!enabled),
  }));

  // ---------- 内置技能（v2.3.93）：恢复被删除/被改动的内置技能为随念语附带的版本 ----------
  ipcMain.handle('skill:restoreBuiltin', (_e, id: string) => ({
    ok: !!dm.restoreBuiltinSkill(typeof id === 'string' ? id : ''),
  }));

  // 已被用户删除但仍可恢复的内置技能（设置页展示「恢复内置技能」入口）
  ipcMain.handle('skill:listDismissedBuiltins', () => dm.listDismissedBuiltinSkills());

  // 受控 HTTP 工具调用：统一走 pluginBridge（权限/白名单/参数校验/错误分类/诊断），绝不执行任意代码
  ipcMain.handle(
    'plugin:callTool',
    async (_e, pluginId: string, toolName: string, arg: string) =>
      callPluginToolIpc(pluginId, toolName, typeof arg === 'string' ? arg : '', {
        getPlugins: () => dm.listPlugins(),
        getPolicy: () => dm.getSettings(),
      })
  );

  ipcMain.handle('plugin:invocations', () => listPluginInvocations());
  ipcMain.handle('plugin:clearInvocations', () => {
    clearPluginInvocations();
    return { ok: true };
  });

  // 插件 manifest 解析预览（只解析与校验，不落库、不执行）
  ipcMain.handle('plugin:parseManifest', async (_e, raw: string) => {
    const rt = await import('./pluginRuntime');
    return rt.parsePluginManifest(typeof raw === 'string' ? raw : '');
  });

  // ---------- 技能资源（v3.0.30：纯文本按引用按需注入，绝不执行脚本）----------
  ipcMain.handle('skill:listResources', (_e, id: string) => dm.listSkillResources(id));
  ipcMain.handle('skill:addResource', (_e, id: string, name: string, content: string) =>
    dm.addSkillResource(id, String(name || ''), String(content || ''))
  );
  ipcMain.handle('skill:removeResource', (_e, id: string, name: string) => ({
    ok: dm.removeSkillResource(id, String(name || '')),
  }));
  ipcMain.handle('skill:invocations', () => dm.listSkillInvocations());
  ipcMain.handle('skill:clearInvocations', () => {
    dm.clearSkillInvocations();
    return { ok: true };
  });

  // ---------- 狗头军师完整插件（v3.0.30：知识库 / 工具 / 工作流 / 配置 / 执行记录）----------
  const goutouScope = () => normalizeKnowledgeScope(dm.getSettings().goutouPlugin?.scope || 'global');
  const goutouToolAllowed = (name: string) => GOUTOU_PLUGIN_TOOLS.some((t) => t.name === name);

  ipcMain.handle('goutou:manifest', () => goutouPluginManifestJson());

  ipcMain.handle('goutou:status', () => {
    const settings = dm.getSettings();
    const cfg = settings.goutouPlugin || {};
    const scope = normalizeKnowledgeScope(cfg.scope || 'global');
    const plugin = dm.getPlugin(GOUTOUJUNSHI_PLUGIN_ID);
    return {
      plugin,
      config: cfg,
      scope,
      tools: GOUTOU_PLUGIN_TOOLS.map((t) => ({
        name: t.name,
        description: t.description,
        enabled: plugin?.enabled !== false && cfg.tools?.[t.name] !== false,
      })),
      knowledge: knowledgeStoreSummary(scope),
      docs: listKnowledgeDocs(scope).map((d) => ({
        id: d.id,
        fileName: d.fileName,
        category: d.category,
        tags: d.tags,
        chunks: d.chunks.length,
        size: d.size,
        createdAt: d.createdAt,
      })),
      profiles: listProfiles(scope),
      workflow: goutouWorkflowHistory.list().slice(-12).map((r) => ({ ...r, summary: formatWorkflowSummary(r) })),
      toolInvocations: listPluginInvocations().filter((i) => i.pluginId === GOUTOUJUNSHI_PLUGIN_ID).slice(-20),
      skillInvocations: dm.listSkillInvocations().slice(-20),
    };
  });

  ipcMain.handle('goutou:config', (_e, patch: Record<string, unknown>) => {
    const safe = patch && typeof patch === 'object' ? patch : {};
    const prev = dm.getSettings().goutouPlugin || {};
    const next = { ...prev, ...safe };
    if (typeof next.topK === 'number') next.topK = Math.max(1, Math.min(8, Math.round(next.topK)));
    if (next.scope) next.scope = normalizeKnowledgeScope(String(next.scope));
    dm.saveSettings({ goutouPlugin: next });
    if (typeof safe.enabled === 'boolean') {
      dm.updatePlugin(GOUTOUJUNSHI_PLUGIN_ID, { enabled: !!safe.enabled });
    }
    return { ok: true, config: next };
  });

  ipcMain.handle('goutou:knowledgeImport', (_e, fileName: string, content: string, scope?: string) =>
    importKnowledge(String(content || ''), String(fileName || ''), scope ? normalizeKnowledgeScope(scope) : goutouScope())
  );

  ipcMain.handle('goutou:knowledgeList', (_e, scope?: string) =>
    listKnowledgeDocs(scope ? normalizeKnowledgeScope(scope) : goutouScope()).map((d) => ({
      id: d.id,
      fileName: d.fileName,
      category: d.category,
      tags: d.tags,
      chunks: d.chunks.length,
      size: d.size,
      createdAt: d.createdAt,
    }))
  );

  ipcMain.handle('goutou:knowledgeDelete', (_e, docId: string, scope?: string) => ({
    ok: deleteKnowledgeDoc(String(docId || ''), scope ? normalizeKnowledgeScope(scope) : goutouScope()),
  }));

  ipcMain.handle('goutou:knowledgeRebuild', () => {
    const store = rebuildKnowledgeIndexOnDisk();
    return { ok: true, summary: knowledgeStoreSummary(goutouScope()), indexKeys: Object.keys(store.index).length };
  });

  ipcMain.handle('goutou:knowledgeSearch', async (_e, query: string, topK?: number, scope?: string) => {
    const s = scope ? normalizeKnowledgeScope(scope) : goutouScope();
    const text = await callPluginToolByFullName(
      `plugin__${GOUTOUJUNSHI_PLUGIN_ID}__knowledge_search`,
      JSON.stringify({ query: String(query || ''), topK: topK || dm.getSettings().goutouPlugin?.topK || 3 }),
      { getPlugins: () => dm.listPlugins(), getPolicy: () => dm.getSettings() }
    );
    return { scope: s, text, result: searchKnowledgeInStore(s, String(query || ''), topK) };
  });

  ipcMain.handle('goutou:profileList', (_e, scope?: string) =>
    listProfiles(scope ? normalizeKnowledgeScope(scope) : goutouScope())
  );

  ipcMain.handle('goutou:profileDelete', (_e, subject: string, scope?: string) => ({
    ok: deleteProfile(scope ? normalizeKnowledgeScope(scope) : goutouScope(), String(subject || '')),
  }));

  ipcMain.handle('goutou:toolCall', async (_e, toolName: string, argsJson: string) => {
    if (!goutouToolAllowed(String(toolName || ''))) return { ok: false, error: '未授权的狗头军师工具' };
    const text = await callPluginToolByFullName(
      `plugin__${GOUTOUJUNSHI_PLUGIN_ID}__${toolName}`,
      typeof argsJson === 'string' ? argsJson : JSON.stringify(argsJson || {}),
      { getPlugins: () => dm.listPlugins(), getPolicy: () => dm.getSettings() }
    );
    return { ok: !text.includes('失败') && !text.includes('已关闭'), text };
  });

  ipcMain.handle('goutou:workflowRun', async (_e, query: string, mode?: 'auto' | 'manual') => {
    const run = await runGoutouWorkflow(String(query || ''), mode === 'manual' ? 'manual' : 'auto');
    return { ...run, summary: formatWorkflowSummary(run) };
  });

  ipcMain.handle('goutou:workflowStatus', () => {
    const list = goutouWorkflowHistory.list();
    const last = list[list.length - 1];
    return { state: last?.state || 'idle', last, summary: last ? formatWorkflowSummary(last) : '', count: list.length };
  });

  // ---------- 窗口控制（最小化 / 最大化 / 还原 / 关闭） ----------
  ipcMain.on(
    'window-control',
    (e, action: 'minimize' | 'maximize' | 'unmaximize' | 'close') => {
      const win = BrowserWindow.fromWebContents(e.sender) || mainWindow;
      if (!win || win.isDestroyed()) return;
      if (action === 'minimize') win.minimize();
      else if (action === 'maximize') win.maximize();
      else if (action === 'unmaximize') win.unmaximize();
      else if (action === 'close') win.close();
    }
  );

  // v3.0.31 T04：最大化拖动还原的一次性状态交接。只做一次 unmaximize，
  // 不轮询光标、不新增第二光标源；后续跟手仍走既有 rAF + window-drag-to 链。
  ipcMain.handle(
    'window:beginMaxDragRestore',
    (
      e,
      req: { screenX: number; screenY: number; ratioX: number; ratioY: number }
    ): { restored: boolean; normalBounds?: Electron.Rectangle; workArea?: Electron.Rectangle; firstFrame?: { x: number; y: number } } => {
      const win = BrowserWindow.fromWebContents(e.sender);
      if (!win || win.isDestroyed() || !win.isMaximized()) return { restored: false };
      const sx = Number(req?.screenX);
      const sy = Number(req?.screenY);
      const rx = Number(req?.ratioX);
      const ry = Number(req?.ratioY);
      if (![sx, sy, rx, ry].every((v) => Number.isFinite(v))) return { restored: false };
      const normal = win.getNormalBounds();
      const display = screen.getDisplayMatching({
        x: normal.x,
        y: normal.y,
        width: Math.max(1, normal.width),
        height: Math.max(1, normal.height),
      });
      const wa = display.workArea;
      const firstFrame = computeFirstFrame(sx, sy, rx, ry, normal, wa);
      // v3.0.71 基准时间线打点（仅 NY_DRAG_BENCH=1）：定位最大化拖动还原卡顿
      const tUnmax0 = Date.now();
      win.unmaximize();
      const tUnmax1 = Date.now();
      safeSetPosition(win, firstFrame.x, firstFrame.y);
      if (dragBenchOn) {
        dragBenchEvents.push({ t: tUnmax0, tag: 'unmax-start' });
        dragBenchEvents.push({ t: tUnmax1, tag: 'unmax-end' });
        dragBenchEvents.push({ t: Date.now(), tag: 'restore-done' });
      }
      return {
        restored: true,
        normalBounds: { x: normal.x, y: normal.y, width: normal.width, height: normal.height },
        workArea: { x: wa.x, y: wa.y, width: wa.width, height: wa.height },
        firstFrame,
      };
    }
  );

  // v3.0.57：原生滑块/滚动条拖动期间 Chromium 不向 DOM 派发 mousemove，
  // 动态光标引擎仅在「按住且 DOM mousemove 停止」时轮询本通道，按校准偏移换算 client 坐标。
  // 只读系统光标 DIP 坐标，不触碰任何单光标仲裁通道。
  ipcMain.handle('cursor:screen-point', () => screen.getCursorScreenPoint());

  // ============================================================================
  // 【拖拽链路铁律 · v3.0.55 永久固化，禁止回退】
  // 1. 渲染层 CustomTitleBar.tsx 必须保持 mousemove → api.windowDragTo 1:1 直发，
  //    **严禁重新引入 rAF 合帧**（会引入 ~1 帧确定性输入延迟）；
  // 2. 本 handler 必须保持主进程 latest-wins 合帧（setImmediate 只写最后到达的坐标），
  //    **严禁对每条 IPC 消息同步串行 setPosition**（主线程繁忙时未消费的消息会排队，
  //    逐条执行旧坐标造成「鼠标已到右边、窗口还在追」的拖拽延迟）；
  // 3. miniSnapping / MINI_DRAG_SNAP_IDLE_MS / computeMiniSnap 守护不得删除；
  // 4. 防回归闸门：scripts/verify-drag-latest-wins.mjs。
  // 补充（v3.0.71）：轮询会话期内以主进程 screen.getCursorScreenPoint() 光标采样为写位准绳，
  // 渲染层 1:1 直发仅作心跳/兜底，并非对铁律的违背；无会话时完全等价于 v3.0.57 稳态链路。
  //
  // 历史：v3.0.51 渲染层 rAF 合帧 → 延迟；v3.0.52 改 1:1 直发消除该延迟，但留下
  // 「主线程繁忙时 IPC 队列积压」隐患，v3.0.54 负载波动下复现；v3.0.55 在**主进程**
  // 补 latest-wins 合帧，零额外帧延迟且彻底消除队列积压。
  // ============================================================================
  // v3.0.57：稳态节流（首帧立即写位 = 零输入延迟；连续拖动稳定 ~60Hz；末尾补写保证最终坐标必达）。
  // 高回报率鼠标下不再每轮事件循环都调用 SetWindowPos，消除「一卡一卡」；渲染层 1:1 直发不变。
  const DRAG_STEADY_INTERVAL_MS = 16;
  const DRAG_SESSION_IDLE_MS = 200;
  let lastDragWriteAt = 0;
  let lastDragWin: BrowserWindow | null = null;
  let lastDragX = Number.NaN;
  let lastDragY = Number.NaN;
  let dragTrailTimer: NodeJS.Timeout | null = null;
  /** 小窗一次拖动内的工作区缓存（拖动开始 / 窗口换屏才重算 getDisplayMatching） */
  let miniDragDisplay: Electron.Display | null = null;

  let pendingDrag: { win: BrowserWindow; x: number; y: number } | null = null;
  let dragFlushScheduled = false;
  const flushDragTo = (): void => {
    dragFlushScheduled = false;
    const p = pendingDrag;
    if (!p || p.win.isDestroyed()) {
      pendingDrag = null;
      return;
    }
    const now = Date.now();
    const freshSession = p.win !== lastDragWin || now - lastDragWriteAt > DRAG_SESSION_IDLE_MS;
    if (freshSession) {
      miniDragDisplay = null;
      if (dragTrailTimer) {
        clearTimeout(dragTrailTimer);
        dragTrailTimer = null;
      }
    }
    const elapsed = now - lastDragWriteAt;
    // 首帧立即写位；连续拖动时稳态节流到 ~60Hz（v3.0.71 turbo 高速档 4ms，见轮询段），
    // 末尾补写确保最终坐标必达。dragWriteSteadyMs 无会话时恒为 DRAG_STEADY_INTERVAL_MS(16)。
    if (!freshSession && p.win === lastDragWin && elapsed < dragWriteSteadyMs) {
      if (!dragTrailTimer) {
        dragTrailTimer = setTimeout(() => {
          dragTrailTimer = null;
          if (pendingDrag) flushDragTo();
        }, dragWriteSteadyMs - elapsed);
      }
      return;
    }
    // latest-wins：只消费当前最后到达的坐标
    pendingDrag = null;
    const rx = Math.round(p.x);
    const ry = Math.round(p.y);
    // 重复坐标跳过（避免冗余 SetWindowPos）
    if (p.win === lastDragWin && rx === lastDragX && ry === lastDragY) return;
    lastDragWriteAt = now;
    lastDragWin = p.win;
    lastDragX = rx;
    lastDragY = ry;
    // v3.0.36：小窗拖动期在**这里**统一做边缘吸附 + 每帧只写一次位置
    // （moved 处理器在拖动期内让路，见 MINI_DRAG_SNAP_IDLE_MS）
    if (p.win === miniWindow) {
      miniDragAt = Date.now();
      const b = p.win.getBounds();
      const probe = { x: rx, y: ry, width: b.width, height: b.height };
      // v3.0.57：一次拖动内缓存工作区；仅拖动开始或窗口换屏时才调用 getDisplayMatching
      if (!miniDragDisplay ||
          probe.x < miniDragDisplay.bounds.x || probe.y < miniDragDisplay.bounds.y ||
          probe.x > miniDragDisplay.bounds.x + miniDragDisplay.bounds.width ||
          probe.y > miniDragDisplay.bounds.y + miniDragDisplay.bounds.height) {
        miniDragDisplay = screen.getDisplayMatching(probe);
      }
      const snapped = computeMiniSnap(probe, miniDragDisplay.workArea);
      miniSnapping = true;
      try {
        safeSetPosition(p.win, snapped.x, snapped.y);
      } finally {
        miniSnapping = false;
      }
      if (dragBenchOn) dragBenchWrites.push(now);
      return;
    }
    safeSetPosition(p.win, rx, ry);
    if (dragBenchOn) dragBenchWrites.push(now);
  };
  // v3.0.15+ 数值护栏：类型 + 有限数双重校验在 Math.round 之前完成，
  // 非法载荷整帧跳过（窗口不动一帧远好过 NaN 触发 gin 异常 / 闪到左上角）。
  ipcMain.on('window-drag-to', (_e, x: number, y: number) => {
    if (typeof x !== 'number' || typeof y !== 'number') return;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const win = BrowserWindow.fromWebContents(_e.sender);
    if (!win || win.isDestroyed()) return;
    // v3.0.71：渲染层拖动消息即「心跳」——轮询会话据此判定渲染层是否存活（见下方护栏）。
    const dragToAt = Date.now();
    lastRendererDragMsgAt = dragToAt;
    if (dragBenchOn) dragBenchIpc.push({ t: dragToAt, x, y });
    // v3.0.71（基准实测修正）：轮询会话存续期，渲染层坐标**不参与写位**——重负载下
    // 渲染层事件处理天然滞后（实测可落后 ~0.9s），迟到坐标会把 pendingDrag 拉回旧位置，
    // 与轮询实时光标目标打架（基准表现为周期性 ~900px 滞后抖动）。消息仍承担心跳与
    // 兜底职责：会话一旦结束（心跳超时 / window-drag-end），后续渲染层消息立即恢复
    // 原 1:1 直发写位路径（无会话时行为与 v3.0.57 完全一致，铁律不受影响）。
    if (pollSession && pollSession.win === win) return;
    // latest-wins：只保留最后一次坐标，同一事件循环批次内的旧坐标全部丢弃。
    pendingDrag = { win, x, y };
    if (!dragFlushScheduled) {
      dragFlushScheduled = true;
      setImmediate(flushDragTo);
    }
  });

  // ============================================================================
  // v3.0.71 主进程轮询接管（拖动彻底顺滑）：
  // 渲染层 mousemove → window-drag-to 的 1:1 直发链路是唯一位置来源，渲染层一忙
  // （光标引擎 + 合成 + 重绘），mousemove 处理延迟 → 窗口失去目标 → 冻结；事件恢复后
  // 窗口跳到最新坐标 = 瞬移。本节在既有链路之上**增加**主进程 8ms 轮询会话（与悬浮球
  // 拖动同思路，floatingBall.ts dragTimer 先例）：拖动期间主进程自行采样
  // screen.getCursorScreenPoint()，目标 = 光标 - 抓取偏移，仍经**同一个** pendingDrag
  // latest-wins 单槽 + flushDragTo 稳态节流写位（严禁每 tick 同步串行 setPosition）。
  // 两个位置来源目标一致（同一条光标），收敛无冲突；渲染层 1:1 直发路径作为兜底
  // 继续存在，上方铁律契约全部保留（npm run verify:drag-latest-wins 全绿）。
  // 结束条件三重保险：
  //   1. 渲染层 window-drag-end（mouseup / pointercancel / blur 三处都发）；
  //   2. 心跳护栏（v3.0.71 QA E7 实证修正）：渲染层主线程被大 DOM 长任务卡住 >300ms 时，
  //      旧实现仅凭心跳超时拆会话 → 窗口冻结 → 渲染层恢复后自愈重建 = 用户「卡住→瞬移」本体。
  //      现改为：**仅心跳超时不拆会话**（只记诊断事件 heartbeat-lost）；只要光标仍在移动，
  //      主进程持续驱动窗口跟手，哪怕渲染层卡 1s+。仅当「心跳已丢 AND 光标也静止
  //      > DRAG_NO_MOVE_STOP_MS」（渲染层崩溃 + 用户已松手且不再移动，等价 GetAsyncKeyState
  //      (VK_LBUTTON)==0 的兜底意图；Electron 主进程无 user32 FFI 依赖，不新增原生插件）才停会话，
  //      杜绝失控漂移。正常松手则由 window-drag-end 立即停（<1 帧）。
  //   3. 窗口销毁。
  // 最大化还原路径（maxDragRef/beginMaxDragRestore）：渲染层拿到 firstFrame（还原
  // 完成）后才发 window-drag-start，还原期间不启动轮询（无双写窗口）。
  // ============================================================================
  const DRAG_POLL_INTERVAL_MS = 8;
  const DRAG_HEARTBEAT_TIMEOUT_MS = 300;
  // 心跳丢失后，光标持续静止超过此时长才停会话（渲染层崩溃 + 用户松手兜底）。
  const DRAG_NO_MOVE_STOP_MS = 3000;
  // v3.0.71（极限速度调优，基准实测驱动）：高速档自适应加速。0.1~0.5s 整屏（≥约 2500 DIP px/s）
  // 下 16ms 稳态节流每写位步长 400~600px（180Hz 屏 ≈3~4 帧/步，台阶感明显）；实测主进程
  // setInterval(8) 实际 tick ≈8.4ms（Electron 主进程已是 1ms 定时分辨率，不是 15.6ms）。
  // 高速时轮询 8→4ms、稳态节流 16→4ms（每 tick 写位 ≈250Hz，覆盖 180Hz 屏，步长 ≈100px
  // ≤1 帧位移），速度回落（滞回 1500）自动退回基础档；仅高速拖动瞬间生效，不增加常态负载。
  const DRAG_POLL_TURBO_INTERVAL_MS = 4;
  const DRAG_TURBO_STEADY_INTERVAL_MS = 4;
  const DRAG_FAST_SPEED_PX_S = 2500;
  const DRAG_SLOW_SPEED_PX_S = 1500;
  // 隐藏逃生口：NY_DRAG_POLL=0 可关闭轮询接管（基线对比 / 诊断用），默认启用。
  const DRAG_POLL_ENABLED = process.env.NY_DRAG_POLL !== '0';
  let pollSession: { win: BrowserWindow; offsetX: number; offsetY: number } | null = null;
  let pollTimer: NodeJS.Timeout | null = null;
  let lastRendererDragMsgAt = 0;
  // 稳态写位节流间隔（ms）：基础 16ms；turbo 档 4ms。flushDragTo 按此值节流（无会话时恒为 16，
  // 与 v3.0.57 行为逐字一致——铁律契约不变）。注意：声明为无类型标注，供 verify 脚本按 JS 直跑。
  let dragWriteSteadyMs = DRAG_STEADY_INTERVAL_MS;
  let pollTurbo = false;
  let pollLastCursor: { x: number; y: number; t: number } | null = null;
  let pollLastCursorMoveAt = 0;
  let pollHeartbeatLost = false;
  // QA P3-H：turbo 退出去抖——连续 3 个低速 tick（或 3-tick 均值）才掉档，
  // 防高回报率鼠标事件批对齐抖动导致 8ms↔4ms 反复振荡、写位退回 16ms。
  let pollLowTicks = 0;
  const DRAG_TURBO_EXIT_TICKS = 3;
  const endWindowDragSession = (): void => {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    pollSession = null;
    pollTurbo = false;
    pollLastCursor = null;
    pollHeartbeatLost = false;
    pollLowTicks = 0;
    dragWriteSteadyMs = DRAG_STEADY_INTERVAL_MS;
  };
  const pollTick = (): void => {
    if (dragBenchOn) dragBenchTicks.push(Date.now());
    if (dragBenchOn && dragBenchTicks.length === 1) dragBenchEvents.push({ t: Date.now(), tag: 'poll-tick1' });
    const s = pollSession;
    if (!s) {
      endWindowDragSession();
      return;
    }
    if (s.win.isDestroyed()) {
      endWindowDragSession();
      return;
    }
    const cur = screen.getCursorScreenPoint();
    const nowT = Date.now();
    // 心跳超时只记诊断、不拆会话：渲染层大 DOM 长任务卡顿期间，窗口仍由主进程连续跟随；
    // 只有「心跳已丢 AND 光标也静止 > DRAG_NO_MOVE_STOP_MS」才结束（崩溃+松手兜底）。
    if (nowT - lastRendererDragMsgAt > DRAG_HEARTBEAT_TIMEOUT_MS) {
      if (!pollHeartbeatLost) {
        pollHeartbeatLost = true;
        if (dragBenchOn) dragBenchEvents.push({ t: nowT, tag: 'heartbeat-lost' });
      }
      if (nowT - pollLastCursorMoveAt > DRAG_NO_MOVE_STOP_MS) {
        if (dragBenchOn) dragBenchEvents.push({ t: nowT, tag: 'heartbeat-idle-end' });
        endWindowDragSession();
        return;
      }
    }
    if (!pollLastCursor || Math.hypot(cur.x - pollLastCursor.x, cur.y - pollLastCursor.y) > 0.5) {
      pollLastCursorMoveAt = nowT;
    }
    // 极限速度自适应：按相邻 tick 光标速度切换 turbo（滞回防抖：进 >2500 / 出 <1500 DIP px/s）
    if (pollLastCursor) {
      const dtMs = nowT - pollLastCursor.t;
      if (dtMs > 0) {
        const spd = (Math.hypot(cur.x - pollLastCursor.x, cur.y - pollLastCursor.y) / dtMs) * 1000;
        if (pollTurbo ? spd <= DRAG_SLOW_SPEED_PX_S : spd > DRAG_FAST_SPEED_PX_S) {
          pollLowTicks++;
        } else {
          pollLowTicks = 0;
        }
        const wantTurbo = pollTurbo
          ? pollLowTicks < DRAG_TURBO_EXIT_TICKS
          : spd > DRAG_FAST_SPEED_PX_S;
        if (wantTurbo !== pollTurbo) {
          pollTurbo = wantTurbo;
          pollLowTicks = 0;
          dragWriteSteadyMs = pollTurbo ? DRAG_TURBO_STEADY_INTERVAL_MS : DRAG_STEADY_INTERVAL_MS;
          if (pollTimer) {
            clearInterval(pollTimer);
            pollTimer = setInterval(pollTick, pollTurbo ? DRAG_POLL_TURBO_INTERVAL_MS : DRAG_POLL_INTERVAL_MS);
          }
        }
      }
    }
    pollLastCursor = { x: cur.x, y: cur.y, t: nowT };
    // 复用同一个 latest-wins 单槽 + 稳态节流（与渲染层 1:1 直发完全同一条写位通道）
    pendingDrag = { win: s.win, x: cur.x - s.offsetX, y: cur.y - s.offsetY };
    if (!dragFlushScheduled) {
      dragFlushScheduled = true;
      setImmediate(flushDragTo);
    }
  };
  const startWindowDragSession = (win: BrowserWindow, offsetX: number, offsetY: number): void => {
    if (!Number.isFinite(offsetX) || !Number.isFinite(offsetY)) return;
    endWindowDragSession();
    pollSession = { win, offsetX, offsetY };
    lastRendererDragMsgAt = Date.now();
    pollLastCursor = null;
    pollLastCursorMoveAt = Date.now();
    pollHeartbeatLost = false;
    pollLowTicks = 0;
    dragWriteSteadyMs = DRAG_STEADY_INTERVAL_MS;
    pollTimer = setInterval(pollTick, DRAG_POLL_INTERVAL_MS);
  };
  ipcMain.on('window-drag-start', (e, offsetX: number, offsetY: number) => {
    if (dragBenchOn) dragBenchEvents.push({ t: Date.now(), tag: 'drag-start' });
    if (!DRAG_POLL_ENABLED) return;
    const win = BrowserWindow.fromWebContents(e.sender);
    if (!win || win.isDestroyed()) return;
    startWindowDragSession(win, Number(offsetX), Number(offsetY));
  });
  // 幂等：dragRef 已 false 时（如任意 blur）调用无副作用
  ipcMain.on('window-drag-end', () => {
    if (dragBenchOn) dragBenchEvents.push({ t: Date.now(), tag: 'drag-end' });
    endWindowDragSession();
  });

  // v3.0.71 拖拽基准仪器：仅 NY_DRAG_BENCH=1 时启用采样（生产环境零额外开销，时间线
  // 打点挂在本文件上方 window-drag-to handler 的 dragBenchOn 判断里）。供
  // scripts/bench-v3071-drag.mjs 采集「window-drag-to 到达时间线 + 8ms 窗口位置/光标
  // 同步采样」，做轮询接管前后的量化对比。
  let dragBenchOn = false;
  let dragBenchTimer: NodeJS.Timeout | null = null;
  let dragBenchWin: BrowserWindow | null = null;
  let dragBenchSamples: Array<{ t: number; wx: number; wy: number; ww: number; wh: number; cx: number; cy: number }> = [];
  const dragBenchIpc: Array<{ t: number; x: number; y: number }> = [];
  // v3.0.71 极限档补测：轮询 tick 实际到达节奏 + 写位（SetWindowPos）节奏打点
  const dragBenchTicks: number[] = [];
  const dragBenchWrites: number[] = [];
  // v3.0.71 真实环境复现：事件时间线（restore 路径 / drag-start）
  const dragBenchEvents: Array<{ t: number; tag: string }> = [];
  // QA P3-E：与 preload 一致，仅 NY_DRAG_BENCH=1 时注册基准通道（生产零开销）
  if (process.env.NY_DRAG_BENCH === '1') {
  ipcMain.handle('drag-bench:arm', (_e, target?: string) => {
    dragBenchOn = true;
    dragBenchSamples = [];
    dragBenchIpc.length = 0;
    dragBenchTicks.length = 0;
    dragBenchWrites.length = 0;
    dragBenchEvents.length = 0;
    // v3.0.71 极限档补测：支持指定目标窗口（main | mini），采样该窗口的 bounds
    const wantMini = target === 'mini';
    dragBenchWin = wantMini && miniWindow && !miniWindow.isDestroyed() ? miniWindow : mainWindow;
    // 基准前置：目标窗置顶 + 聚焦（保证 SendInput 真鼠标落点命中标题栏）
    try {
      const win = dragBenchWin && !dragBenchWin.isDestroyed() ? dragBenchWin : null;
      if (win) {
        if (win.isMinimized()) win.restore();
        win.show();
        win.moveTop();
        win.focus();
      }
    } catch { /* 聚焦失败不影响采样 */ }
    if (dragBenchTimer) clearInterval(dragBenchTimer);
    dragBenchTimer = setInterval(() => {
      if (!dragBenchOn) return;
      const win = dragBenchWin && !dragBenchWin.isDestroyed() ? dragBenchWin : (pollSession?.win ?? mainWindow);
      if (!win || win.isDestroyed()) return;
      const b = win.getBounds();
      const c = screen.getCursorScreenPoint();
      dragBenchSamples.push({ t: Date.now(), wx: b.x, wy: b.y, ww: b.width, wh: b.height, cx: c.x, cy: c.y });
    }, 16);
  });
  ipcMain.handle('drag-bench:dump', () => {
    dragBenchOn = false;
    if (dragBenchTimer) {
      clearInterval(dragBenchTimer);
      dragBenchTimer = null;
    }
    let displayFrequency = 60;
    let workArea = { x: 0, y: 0, width: 2560, height: 1440 };
    try {
      const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
      const f = d.displayFrequency;
      if (Number.isFinite(f) && f > 0) displayFrequency = Math.round(f);
      workArea = { x: d.workArea.x, y: d.workArea.y, width: d.workArea.width, height: d.workArea.height };
    } catch { /* 取不到刷新率时按 60Hz 折算 */ }
    return {
      ipc: dragBenchIpc.slice(),
      samples: dragBenchSamples.slice(),
      ticks: dragBenchTicks.slice(),
      writes: dragBenchWrites.slice(),
      events: dragBenchEvents.slice(),
      displayFrequency,
      workArea,
    };
  });
  // 基准前置：把目标窗摆回主屏固定位置（多显示器 / 多轮拖移后窗口可能漂到别的屏；
  // 极限档需要窗口贴近左缘，让「划过一个屏幕宽度」的扫掠有足够空间）
  ipcMain.handle('drag-bench:place', (_e, req?: { target?: 'main' | 'mini'; bounds?: { x: number; y: number; width: number; height: number } }) => {
    try {
      const wantMini = req?.target === 'mini';
      const win = wantMini
        ? (miniWindow && !miniWindow.isDestroyed() ? miniWindow : null)
        : (mainWindow && !mainWindow.isDestroyed() ? mainWindow : null);
      if (!win) return false;
      if (win.isMaximized()) win.unmaximize();
      const b = req?.bounds;
      const ok = b && [b.x, b.y, b.width, b.height].every((v) => Number.isFinite(v));
      if (ok) win.setBounds({ x: Math.round(b!.x), y: Math.round(b!.y), width: Math.round(b!.width), height: Math.round(b!.height) });
      else win.setBounds(wantMini ? { x: 800, y: 200, width: 340, height: 520 } : { x: 200, y: 150, width: 1200, height: 800 });
      return true;
    } catch {
      return false;
    }
  });

  }
  // ---------- 确认对话框（v2.3.97：已从原生 dialog.showMessageBox 改为自绘）----------
  // 已迁至 `electron/dialogBridge.ts` 的 `registerDialogIpc()`：主进程把请求推给渲染层，
  // 由 `ConfirmHost` 弹主题内的 `ConfirmDialog`，再回传结果。
  // channel 名 `app:confirm` 与签名 `(message, title?) => Promise<boolean>` **保持不变**，
  // 故 preload 与 17 处 `api.showConfirm` 调用点零改动。
  //
  // 附带根除的历史 bug：旧实现里 `dialog.showMessageBox` 关闭后会破坏渲染器输入框的
  // 焦点路由（键击无法进入任何输入框，直到窗口失去并重新获得 OS 焦点才恢复），
  // 当时靠 `mainWindow.focus(); mainWindow.webContents.focus();` 兜底。
  // 自绘弹窗全程在渲染器内、焦点自行管理，该 bug 与兜底代码一并消失。

  // ---------- 后台消息提醒（Steam 风格卡片） ----------
  ipcMain.handle('notify:card', (_e, item) => {
    showNotifyCard(item);
  });
  ipcMain.handle('notify:open', (_e, chat) => {
    openNotifyChat(chat);
  });
  ipcMain.handle('notify:close', () => {
    hideNotifyWindow();
  });
  // 鼠标进入/离开卡片时切换鼠标穿透：进入后取消穿透，关闭按钮才能正常响应点击
  ipcMain.handle('notify:ignoreMouse', (_e, ignore: boolean) => {
    if (notifyWindow && !notifyWindow.isDestroyed()) {
      notifyWindow.setIgnoreMouseEvents(!!ignore, { forward: !!ignore });
    }
  });

  // ===== 桌面悬浮球 IPC =====
  registerBallIPC();
  // 渲染端切换当前聊天时回传，供悬浮球未读判断「主动消息」是否计入，
  // 同时作为主进程主动消息调度器的目标聊天（窗口隐藏后仍有效）
  ipcMain.on('app:active-chat', (e, p: { type: string; id: string }) => {
    if (p && typeof p.type === 'string' && typeof p.id === 'string') {
      // 区分上报来源：迷你窗与主窗分别记录，避免互相覆盖（修复迷你窗当前聊天丢失前台状态）
      const isMini = miniWindow != null && e.sender.id === miniWindow.webContents.id;
      setActiveChat(p.type, p.id, isMini); // 清除悬浮球该会话未读
      const nextKey = `${p.type}:${p.id}`;
      // 切换聊天时的计时行为（idleSwitchAction）：
      // - continue：所有聊天独立计时，不做冻结/恢复
      // - pause：离开的聊天冻结计时（记录已静默时长），回到该聊天时解冻续走
      // - reset：同 pause 冻结（不后台触发），回到该聊天后由渲染端重置计时
      try {
        const action = dm.getSettings().idleSwitchAction || 'continue';
        const prevKey = isMini ? activeChatKeyMini : activeChatKeyMain;
        if (action !== 'continue' && prevKey && prevKey !== nextKey) {
          if (!idleFrozenElapsedMs.has(prevKey) && idleState.has(prevKey)) {
            idleFrozenElapsedMs.set(prevKey, Date.now() - (idleState.get(prevKey) as number));
          }
        }
        const frozenElapsed = idleFrozenElapsedMs.get(nextKey);
        if (frozenElapsed != null) {
          // 回到该聊天：解冻并按冻结时长顺延（pause=回来后继续）
          idleFrozenElapsedMs.delete(nextKey);
          idleState.set(nextKey, Date.now() - frozenElapsed);
          broadcast('idle:activity', { chatKey: nextKey, timestamp: Date.now() - frozenElapsed });
        }
      } catch { /* 调度状态异常不影响聊天切换 */ }
      if (isMini) activeChatKeyMini = nextKey;
      else activeChatKeyMain = nextKey;
      // 注意：类 IM 已读水位线不再在「打开」时立即前移，改由渲染端在用户滚动到底部（真正读完）后标记，
      // 这样返回有未读消息的聊天时，能先看到「未读分隔线 / 标记」，符合类 IM 体验。
    }
  });
  // v2.3.88：主窗一级视图上报（供朋友圈配图 / 配视频提醒判断「用户是否正停在朋友圈页」）。
  // 只接受主窗上报（小窗无一级视图概念）；视图切换时渲染端即上报，无需等业务动作触发。
  ipcMain.on('app:active-view', (e, p: { view: string }) => {
    if (!p || typeof p.view !== 'string') return;
    const isMini = miniWindow != null && e.sender.id === miniWindow.webContents.id;
    if (isMini) return; // 小窗上报无意义，直接忽略（避免污染主窗视图状态）
    activeViewMain = p.view;
  });
  // 设置中切换悬浮球开关：启用则创建、关闭则销毁。
  // 显式设置操作覆盖会话级关闭标记（P1-C）：「本次关闭悬浮球」后仍可从设置重新开启。
  ipcMain.on('ball:set-enabled', (_e, enabled: boolean) => {
    if (enabled) {
      setBallSessionClosed(false);
      createFloatingBall();
    } else {
      destroyFloatingBall();
    }
  });

  // ===== v2.3.97：自绘弹窗桥 =====
  // 注入依赖（必须在 registerDialogIpc 之前）：
  //  - 数据目录：文件选择器左侧「念语数据目录」入口 + 打开时的默认起点；
  //  - 角色卡解析：复用本文件已有的实现，避免解析逻辑出现第二份。
  setDataDirProvider(() => {
    try {
      return dm.getCurrentDataPath();
    } catch {
      return null;
    }
  });
  setCharacterCardImporter(async (p: string) => importCharacterCardFrom(p));
  // 注册确认框 + 9 处文件选择器 + fs:listDir + 两条回传通道
  registerDialogIpc();
}

// ===== 全局错误监听（主进程） =====
function getAppLangFromSettings(): 'zh' | 'en' {
  try {
    const s = dm.getSettings();
    return s.lang === 'en' ? 'en' : 'zh';
  } catch {
    return 'zh';
  }
}

// v3.0.57：致命错误自绘窗在途期间阻止 before-quit 早退，确保用户看到错误码后才退出
let fatalErrorWindowOpen = false;

process.on('uncaughtException', (error) => {
  const lang = getAppLangFromSettings();
  const msg = error?.message || String(error);
  // 退出流程中窗口已销毁的竞态错误：静电忽略，不再弹窗也不再退出
  if (/object has been destroyed/i.test(msg)) {
    console.warn('[nianyu] ignored destroyed-object exception during quit:', msg);
    return;
  }
  const diag = diagnoseError(msg);
  console.error('[nianyu] uncaughtException:', msg);
  // 已经在展示致命错误窗 → 忽略后续异常，避免重复弹窗与重复退出
  if (fatalErrorWindowOpen) return;
  fatalErrorWindowOpen = true;
  quitting = true;
  const isZh = lang === 'zh';
  // v3.0.56：全项目唯一原生框已彻底移除 —— 用独立 frameless BrowserWindow 加载内嵌主题 HTML，
  // 不依赖主渲染进程存活、不调用任何 electron.dialog.show*。
  // v3.0.57：退出时机交给错误窗 closed 事件；before-quit 在 fatalErrorWindowOpen 期间阻止早退。
  let theme: string | undefined;
  try {
    theme = dm.getSettings()?.theme;
  } catch {
    theme = undefined;
  }
  try {
    showFatalErrorWindow({
      title: isZh ? '念语 - 发生错误' : 'Nianyu - Error',
      error: msg,
      cause: diag.cause[lang],
      solution: diag.solution[lang],
      footer: isZh ? '应用将自动退出。请根据解决方法排查后重启。' : 'The app will exit. Please follow the solution and restart.',
      theme,
    }, () => {
      fatalErrorWindowOpen = false;
      app.quit();
    });
  } catch (e2) {
    console.error('[nianyu] fatal error window failed:', e2);
    fatalErrorWindowOpen = false;
    app.exit(1);
  }
});

process.on('unhandledRejection', (reason) => {
  const lang = getAppLangFromSettings();
  const msg = reason instanceof Error ? reason.message : String(reason || 'Unknown rejection');
  const diag = diagnoseError(msg);
  console.error('[nianyu] unhandledRejection:', msg);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('app:error', {
      message: msg,
      cause: diag.cause[lang],
      solution: diag.solution[lang],
      lang,
    });
  } else {
    console.warn(`[nianyu] Unhandled rejection: ${msg} | ${diag.cause[lang]} | ${diag.solution[lang]}`);
  }
});

// 开机自启动：根据设置注册/取消登录项（Windows 写注册表，macOS 写 Login Items）
function applyLaunchOnBoot(enabled: boolean): void {
  try {
    app.setLoginItemSettings({ openAtLogin: !!enabled });
    console.log('[launch] openAtLogin =', !!enabled);
  } catch (e) {
    console.error('[launch] setLoginItemSettings failed', e);
  }
}

app.whenReady().then(() => {
  // 内置内容：3 张人物卡 + 教学世界书（仅首次注入，settings.builtinSeeded 标记防重复）
  try { seedBuiltinContent(dm); } catch { /* 注入失败不影响启动 */ }
  const settings = dm.getSettings();
  setDeepThinkLevel(settings.deepThinkLevel);
  // 开机自启动：默认开启（settings.launchOnBoot !== false）
  applyLaunchOnBoot(settings.launchOnBoot !== false);
  // ===== 软件更新（v2.3.45）：注册广播通道并启动自动检查（设置关闭时不启动）=====
  setUpdateBroadcaster(broadcast);
  startAutoCheck();
  Menu.setApplicationMenu(buildMenu((MENU_LANGS as string[]).includes(settings.lang) ? settings.lang as Lang : 'zh'));
  // v3.0.18：媒体在磁盘上是密文，必须以 buffer 协议解密返回；**绝不落明文临时文件**。
  protocol.registerBufferProtocol('nianyuimg', (request, callback) => {
    try {
      const decoded = decodeURIComponent(request.url.replace(/^nianyuimg:\/*/, ''));
      const abs = path.resolve(decoded);
      const buf = readBinary(abs);
      if (!buf) {
        callback({ statusCode: 404, data: Buffer.alloc(0), mimeType: 'text/plain' });
        return;
      }
      const ext = path.extname(abs).toLowerCase();
      const mime =
        ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg'
          : ext === '.webp' ? 'image/webp'
            : ext === '.gif' ? 'image/gif'
              : ext === '.bmp' ? 'image/bmp'
                : ext === '.mp4' ? 'video/mp4'
                  : ext === '.webm' ? 'video/webm'
                    : ext === '.mov' ? 'video/quicktime'
                      : 'image/png';
      callback({ statusCode: 200, data: buf, mimeType: mime });
    } catch {
      callback({ statusCode: 500, data: Buffer.alloc(0), mimeType: 'text/plain' });
    }
  });
  // 自定义音效协议：nysound://<filename> -> userData/custom-sounds/<filename>
  const customSoundsDir = path.join(app.getPath('userData'), 'custom-sounds');
  try {
    fs.mkdirSync(customSoundsDir, { recursive: true });
  } catch {
    /* 忽略：目录已存在或无权限（后续复制会报错提示） */
  }
  protocol.registerFileProtocol('nysound', (request, callback) => {
    try {
      // request.url 格式为 nysound://<filename>,用 path.basename 提取纯文件名。
      // 直接用 request.url 手动解析而非 new URL(),避免标准 URL 解析对 pathname 的干扰。
      const raw = request.url.replace(/^nysound:\/*/, '');
      const file = path.basename(decodeURIComponent(raw));
      callback({ path: path.join(customSoundsDir, file) });
    } catch {
      callback({ path: '' });
    }
  });
  // v3.0.31：nyfont://<id>.<ext> -> userData/fonts/<id>.<ext>
  // 同样用 basename + 扩展名白名单双重防线，杜绝路径穿越与任意文件读取。
  const customFontsDir = path.join(app.getPath('userData'), FONT_DIR_NAME);
  try {
    fs.mkdirSync(customFontsDir, { recursive: true });
  } catch { /* ignore */ }
  protocol.registerFileProtocol('nyfont', (request, callback) => {
    try {
      const raw = request.url.replace(/^nyfont:\/*/, '');
      const file = path.basename(decodeURIComponent(raw));
      const ext = path.extname(file).replace(/^\./, '').toLowerCase();
      if (!Object.prototype.hasOwnProperty.call(FONT_EXT_MAGIC, ext)) {
        callback({ path: '' });
        return;
      }
      callback({ path: path.join(customFontsDir, file) });
    } catch {
      callback({ path: '' });
    }
  });
  registerIPC();
  createWindow();
  createTray();
  applyMiniSettings();
  // MCP + 插件：注入设置/插件提供器（ai.ts 请求构造时读取 mcpServers 与受控 HTTP 工具）
  setAiSettingsProvider(() => dm.getSettings());
  setAiPluginsProvider(() => dm.listPlugins());
  initGoutouPlugin();
  app.on('will-quit', () => {
    try {
      void import('./mcpManager').then((m) => m.disconnectAll());
    } catch {
      /* ignore */
    }
  });
  // NHPP 主动消息引擎：注入依赖并启动统一调度心跳（60s/轮，扫描到期候选与待回访）。
  // 仅当 settings.proactiveEngine === 'nhpp' 时实际调度；经典 idle 定时消息机制完全不受影响。
  initProactiveEngine({
    getSettings: () => dm.getSettings(),
    sendProactive: (chatType, chatId, extraInstruction) => handleProactive({ chatType, chatId, extraInstruction }),
    getMessages: (chatType, chatId) => dm.getMessages(chatType, chatId),
    isBusy: (chatId) => streamControllers.has(chatId),
    // v2.3.92「等你回复才发下一条」：状态真源在主进程内存 Set（调度全在主进程，多窗口天然一致）。
    // NHPP 两个发送分支（定向回访 / 泛化候选）命中它时保持候选原样、不重采样。
    // v2.3.93：改走 tracker.isAwaiting（内部同时判开关，开关关闭时不门禁 —— 与 legacy 侧一致）。
    isAwaitingReply: (chatKey) => awaitingReplyTracker.isAwaiting(chatKey),
    getDefaultModel: () => {
      const s = dm.getSettings();
      return getDefaultModelConfig(s) || undefined;
    },
    logError: (category, message, detail) => dm.logError(category, message, detail),
  });
  // v2.3.92：重启后从 proactive-nhpp.json 的 feedback[] 派生「仍在等用户回复」的聊天，
  // 补回丢失的内存冷却状态（不新增持久化字段）。不恢复会导致重启瞬间给未回复的聊天补发一条。
  try {
    // v2.3.93：用 tracker.mark 而非裸 add，保持与运行期同一套状态转移（含广播语义）
    for (const chatKey of deriveAwaitingReplyKeys()) awaitingReplyTracker.mark(chatKey);
  } catch {
    /* 派生失败则退化为「不恢复」，不会永久卡死 */
  }
  setInterval(() => {
    try {
      heartbeatProactive();
    } catch {
      /* 心跳异常不中断 */
    }
  }, 60_000);

  // ===== v3.0.31 多行为主动调度：场景生图 / 朋友圈 / 随机事件 独立 NHPP 机会 + 全局协调 =====
  // 与聊天主动消息共用同一 nhppCore 采样核心，但独立 store / 独立 tuning / 独立心跳相位（错峰 30s）。
  initActiveBehaviors({
    getSettings: () => dm.getSettings(),
    logError: (category, message, detail) => dm.logError(category, message, detail),
    sceneJudge: (roleId, recentText) => abSceneJudge(roleId, recentText),
    sceneExecute: (chatType, chatId, roleId, prompt) => executeSceneImageGeneration(chatType, chatId, roleId, prompt),
    momentGenerate: (roleId) => abMomentGenerate(roleId),
    momentExecute: (roleId, content, needImage, imagePrompt) => abMomentExecute(roleId, content, needImage, imagePrompt),
    listBehaviorRoles: () => abListBehaviorRoles(),
    pickMomentRole: () => abPickMomentRole(),
    eventJudge: (chatType, chatId, roleId, recentText) => abEventJudge(chatType, chatId, roleId, recentText),
    eventExecute: (chatType, chatId, roleId) => abEventExecute(chatType, chatId, roleId),
    pickEventContext: () => abPickEventContext(),
    pickEventContextForRole: (roleId) => abPickEventContextForRole(roleId),
  });
  setTimeout(() => {
    setInterval(() => {
      try { void heartbeatActiveBehaviors(); } catch { /* 多行为心跳异常不中断 */ }
    }, 60_000);
  }, 30_000); // 错峰 30s，避开聊天(0s)与日记(15s)心跳

  // ===== v3.0.24 日记留言排程 + 日记 NHPP：独立时钟，错峰 15s，与聊天心跳互不阻塞 =====
  getDiaryCommentScheduler().init({
    getSettings: () => dm.getSettings(),
    getStore: () => diaryStore,
    isToneSkipped: (_diaryId, roleId) => {
      const role = dm.getRole(roleId);
      return !role || classifyDiaryCommentTone(role.affinity, role.mood || '平静') === 'skip';
    },
    generateComment: async (diaryId, roleId) =>
      generateDiaryComments(diaryId, [roleId], { scheduleKind: 'normal' }),
    rescheduleNhpps: (diaryId, roleId) => rescheduleDiaryComment(diaryId, roleId),
    clearNhppsForRole: (diaryId, roleId) => clearDiaryNhppsForRole(diaryId, roleId),
    logError: (message) => dm.logError('functional', message),
  });
  initDiaryNhpps({
    getSettings: () => dm.getSettings(),
    sendDiaryComment: async (diaryId, roleId) => {
      const res = await generateDiaryComments(diaryId, [roleId], { scheduleKind: 'nhpp' });
      return { ok: res.generatedRoleIds.includes(roleId), error: res.reason };
    },
    isDiaryCommentLocked: (diaryId, roleId) => diaryStore.commentLocked(diaryId, roleId),
    getDiaryOverride: (diaryId, roleId) => {
      const cfg = dm.getSettings().diaryCommentSchedules?.[roleId];
      if (!cfg || cfg.mode !== 'nhpp' || !cfg.enabled) return undefined;
      void diaryId; // 配置按 roleId 全局共享（裁定 #6）
      return cfg.nhppOverride;
    },
    getDiaryMessages: (chatType, chatId) => {
      if (chatType !== 'diary') return [];
      const sep = chatId.lastIndexOf(':');
      if (sep <= 0) return [];
      const diaryId = chatId.slice(0, sep);
      const roleId = chatId.slice(sep + 1);
      const d = diaryStore.getDiary(diaryId);
      const c = (d?.aiComments || []).find((x) => x.roleId === roleId && !x.revoked);
      return (c?.replies || []).filter((r) => !r.revoked).map((r, i) => ({
        id: i,
        chat_type: 'single' as const,
        chat_id: chatId,
        sender_type: r.author === 'user' ? 'user' as const : 'ai' as const,
        sender_name: r.author === 'user' ? '我' : diaryRoleName(roleId),
        content: r.text,
        image_path: null,
        token_used: 0,
        timestamp: r.created_at,
      })) as ChatMessage[];
    },
    logError: (category, message, detail) => dm.logError(category, message, detail),
  });
  setTimeout(() => {
    setInterval(() => {
      try { getDiaryCommentScheduler().heartbeat(); } catch { /* 日记排程异常不中断 */ }
      try { heartbeatDiaryComments(); } catch { /* 日记 NHPP 异常不中断 */ }
    }, 60_000);
  }, DIARY_HEARTBEAT_PHASE_MS);
  // 桌面悬浮球：注入主窗引用/唤出函数，并按设置创建悬浮球窗口
  setBallMainShow(showMainWindow);
  setBallMainWindow(mainWindow);
  // v3.0.1-beta.9 P0：注入「桌宠窗存在且置顶」探测，供悬浮球 200ms 轮询以 1s 节流
  // 决定是否 moveTop() 重申 Z 序。由 main.ts 同时持有两侧引用作为协调层，
  // 避免 floatingBall ↔ desktopCharacter 循环依赖（后者已 import 前者）。
  setBallPeerOnTopProbe(() => {
    const w = getDesktopCharacterWindow();
    return (
      !!w &&
      !w.isDestroyed() &&
      w.isVisible() &&
      dm.getSettings().characterRuntime?.alwaysOnTop !== false
    );
  });
  createFloatingBall();
  // V3 桌面角色：注册 IPC 并按设置创建角色窗（默认关闭，由「桌宠角色」面板开启）
  setCharacterMainWindow(mainWindow);
  // 主窗被用户关闭（closeToTray=false / 任务栏关闭）后 desktopCharacter 的引用会悬空：
  // 桌宠右键「绑定 / 舞台 / 管理」先调这里重建主窗，再刷新模块内引用后补发导航 IPC。
  // 注入而非在子模块 import main.ts，避免循环依赖（同 floatingBall 的 setBallMainShow）。
  setCharacterMainShow(() => {
    showMainWindow();
    setCharacterMainWindow(mainWindow);
  });
  // 运行时开关由主进程落盘并广播，渲染层只重读、不回写（避免把旧 x/y 覆盖回来）
  setCharacterSettingsSink((patch) => broadcast('settings:changed', patch));
  registerDesktopCharacterIPC();
  // 桌宠气泡：绑定对话里来了新消息（AI 回复 / 用户消息）→ 实时推到该角色窗头顶气泡。
  // 钩在 DataManager.addMessage（所有新消息的唯一落库入口），按角色 boundChat 匹配后定向推送；
  // proactive 自造句由桌宠自身链路弹气泡，此处已过滤 from_proactive，不会重复弹。
  setChatMessageAddedListener((msg) => {
    pushChatMessageToCharacters(msg);
  });
  // 素材层：nychar:// 供渲染层读取解压后的角色素材；导入/删除后同步刷新角色窗与会话列表
  registerCharacterProtocol();
  registerCharacterAssetIPC(() => {
    refreshDesktopCharacter();
    broadcast('settings:changed', { desktopCharacters: getDesktopCharacterSnapshot().characters });
  });
  // 启动按设置刷新角色窗集合（每个 enabled 角色各一个窗口；旧版只建单个激活角色窗）
  refreshDesktopCharacter();
  // 启动即处于全屏时，按设置隐藏悬浮球
  if (mainWindow && mainWindow.isFullScreen()) {
    const s = dm.getSettings();
    if (s.floatingBall?.autoHideInFullscreen !== false) hideFloatingBall();
  }
  // 朋友圈：启动时发布已到点的定时动态，并每 60 秒轮询一次，实现「定时发动态」
  dm.publishDueMoments();
  setInterval(() => { try { dm.publishDueMoments(); } catch { /* 忽略：数据异常不影响主流程 */ } }, 60 * 1000);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', (e) => {
  // v3.0.57：致命错误自绘窗尚未加载/关闭时阻止早退，等 closed 回调再正常退出
  if (fatalErrorWindowOpen) {
    e.preventDefault();
    return;
  }
  quitting = true;
  autoChatDrivers.clear();
  // v2.3.94 需求 11：退出前把内存里尚未落盘的陪伴时长（≤30s 合并窗口内的增量）强制写盘，
  // 否则最后不足 30s 的陪伴时间会随进程一起消失（心跳是内存累加，节流窗口内还没写文件）。
  try {
    dm.flushCompanionSync();
  } catch (e) {
    console.error('退出前落盘陪伴时长失败', e);
  }
  if (notifyWindow && !notifyWindow.isDestroyed()) notifyWindow.destroy();
  notifyWindow = null;
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  tray?.destroy();
  tray = null;
  try { disposeBuiltinAsr(); } catch { /* 忽略 */ }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
