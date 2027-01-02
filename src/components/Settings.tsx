import React, { useEffect, useRef, useState } from 'react';
import { api } from '../ipc';
import ErrorDiagnosisGuide from './ErrorDiagnosisGuide';
import { DIAGNOSIS_CATALOG } from '../utils/errorDiagnosis';
import { backupBus } from '../utils/backupBus';
import PassphraseDialog from './PassphraseDialog';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import { LANGS, localeOf, type Lang } from '../i18n/translations';
import {
  type UpdateStatus,
  PROVIDER_DEFAULTS,
  DEFAULT_SETTINGS,
  type ThemeName,
  type AppSettings,
  type ImageGenSettings,
  type DeepThinkLevel,
  type VideoGenSettings,
  type ModelConfig,
  type MediaApiConfig,
  type ChatListItem,
  type SelfRole,
  type WorldBook,
  type ErrorLogEntry,
  type EncryptionStatus,
  type Role,
  type DiaryCommentConfig,
  type DiaryCommentMode,
  type NormalTrigger,
  type Plugin,
  type Skill,
  type SkillScope,
  type ActiveBehaviorModelsConfig,
  type VectorModelConfig,
  MODEL_GROUP_COLORS,
  MODEL_GROUP_NAME_MAX,
  MODEL_GROUP_MAX,
  TTS_PROVIDERS,
  TTS_SPEED_MIN,
  TTS_SPEED_MAX,
  TTS_SPEED_DEFAULT,
  TTS_PITCH_MIN,
  TTS_PITCH_MAX,
  TTS_PITCH_DEFAULT,
  PSEUDO_SPEED_MIN,
  PSEUDO_SPEED_MAX,
  PSEUDO_SPEED_DEFAULT,
  clampPseudoSpeed,
  ANIM_SPEED_PRESETS,
  ANIM_SPEED_SECONDS_MIN,
  ANIM_SPEED_SECONDS_MAX,
  clampAnimSpeed,
  clampAnimSpeedSeconds,
  animSpeedFromSeconds,
} from '../types';
import { DEFAULT_MEMORY_SUMMARIZE_PROMPT, DEFAULT_MEMORY_INJECT_PROMPT } from '../utils/builtinPrompts';
import { Hint } from './Hint';
import CursorSettings from './CursorSettings';
import { useRetract } from '../hooks/useRetract';
import CustomSelect from './CustomSelect';
import {
  ANIM_GROUPS,
  ANIM_MODES,
  animMs,
  getAnimMode,
  getAnimSpeed,
  isGroupEnabled,
  type AnimMode,
} from '../utils/animControl';
// v2.3.102 需求 4：统一的跳转高亮闪动（1s×5，5000ms 后自动移除类，含去抖）。
import { flashElement } from '../utils/flash';
// v3.0.56：全界面自绘控件（日期时间 + 颜色）
import ThemeDateTimeInput from './ThemeDateTimeInput';
import ThemeColorPicker from './ThemeColorPicker';
import { ModelEditor } from './ModelEditor';
import { MediaApiConfigEditor, resolveMediaConfigs } from './MediaApiConfigEditor';
import { FontSettings } from './FontSettings';
import { GuideView } from './GuideView';
import { SelfRoleSettings } from './SelfRoleSettings';
import { useToast, ToastView } from './Toast';
import GoutouPluginPanel from './GoutouPluginPanel';
import SelectMenu from './SelectMenu';
import ComboBox from './ComboBox';
import SearchSuggest from './SearchSuggest';
import { MAX_SUGGESTIONS } from '../utils/fuzzySearch';
// v3.0.31：设置搜索历史（localStorage，最近 5 / 全部 20）
import {
  loadHistory, pushHistory, removeHistory, clearHistory,
} from '../utils/settingsSearchHistory';
import {
  INACTIVE_DAYS_DEFAULT,
  INACTIVE_DAYS_MAX,
  INACTIVE_DAYS_MIN,
  clampInactiveDays,
} from '../utils/inactiveChats';
import {
  invalidateSoundCache,
  previewSound,
  previewThemeSound,
  SOUND_THEMES,
  SOUND_THEME_LABEL_KEYS,
  type CustomSoundId,
  type SoundThemeConfig,
  type SoundThemeId,
  type SoundType,
} from '../utils/sound';
// v3.0.3：桌宠动画细调的唯一真源（与角色窗共用同一份 ⇒ 设置页的换算示例与实际表现一致）。
import {
  bubbleHoldSeconds,
  readCharacterAnimParams,
  BUBBLE_STEP_CHARS,
} from '../utils/bubbleTiming';

// ===== 桌宠动画细调的取值范围（v3.0.3；与 PRD §4.2 一致）=====
const CHAR_MENU_SEC_MIN = 0.05;
// v3.0.71 QA P2-C：圆角滑杆瞬时预览的 ny-radius-live 类管理（带定时兜底，pointerup 被吞也不黏类）
let nyRadiusLiveTimer = 0;
function setRadiusLive(on: boolean): void {
  const root = document.documentElement;
  if (nyRadiusLiveTimer) { window.clearTimeout(nyRadiusLiveTimer); nyRadiusLiveTimer = 0; }
  if (!on) { root.classList.remove('ny-radius-live'); return; }
  root.classList.add('ny-radius-live');
  nyRadiusLiveTimer = window.setTimeout(() => {
    nyRadiusLiveTimer = 0;
    root.classList.remove('ny-radius-live');
  }, 1000);
}
const CHAR_MENU_SEC_MAX = 1.0;
const CHAR_MENU_SEC_STEP = 0.05;
const CHAR_BUBBLE_SEC_MIN = 0.05;
const CHAR_BUBBLE_SEC_MAX = 1.0;
const CHAR_BUBBLE_SEC_STEP = 0.05;
const CHAR_HOLD_BASE_MIN = 1;
const CHAR_HOLD_BASE_MAX = 10;
const CHAR_HOLD_BASE_STEP = 0.5;
const CHAR_HOLD_STEP_MIN = 0;
const CHAR_HOLD_STEP_MAX = 3;
const CHAR_HOLD_STEP_STEP = 0.5;
const CHAR_HOLD_MAX_MIN = 3;
const CHAR_HOLD_MAX_MAX = 30;
const CHAR_HOLD_MAX_STEP = 1;
/** 换算示例用的字数（PRD §4.2：显示「60 字 ≈ 5.0s」）。 */
const CHAR_HOLD_PREVIEW_CHARS = 60;

export const THEMES: { key: ThemeName; nameKey: string; swatch: string }[] = [
  { key: 'wechat', nameKey: 'theme.wechat', swatch: 'linear-gradient(135deg,#07c160,#2e2e2e)' },
  { key: 'dark', nameKey: 'theme.dark', swatch: 'linear-gradient(135deg,#0d0d0d,#4a9eff)' },
  { key: 'vibrant', nameKey: 'theme.vibrant', swatch: 'linear-gradient(135deg,#ff8fb1,#ffb86c)' },
  { key: 'azure', nameKey: 'theme.azure', swatch: 'linear-gradient(135deg,#3688d8,#42b4e8)' },
  { key: 'galaxy', nameKey: 'theme.galaxy', swatch: 'linear-gradient(135deg,#9376e0,#c3a2ff)' },
  { key: 'pine', nameKey: 'theme.pine', swatch: 'linear-gradient(135deg,#2a9d8f,#4ecdc4)' },
  { key: 'ember', nameKey: 'theme.ember', swatch: 'linear-gradient(135deg,#f27127,#ffa257)' },
  { key: 'frost', nameKey: 'theme.frost', swatch: 'linear-gradient(135deg,#2478d0,#539ee8)' },
  { key: 'rose', nameKey: 'theme.rose', swatch: 'linear-gradient(135deg,#c97386,#e898a8)' },
  { key: 'cyber', nameKey: 'theme.cyber', swatch: 'linear-gradient(135deg,#39ff99,#8effc2)' },
  { key: 'graphite', nameKey: 'theme.graphite', swatch: 'linear-gradient(135deg,#7a869a,#a0abc0)' },
  { key: 'indigo', nameKey: 'theme.indigo', swatch: 'linear-gradient(135deg,#255b9c,#3d78c2)' },
  { key: 'sand', nameKey: 'theme.sand', swatch: 'linear-gradient(135deg,#a16f49,#c89468)' },
  // v2.3.108：琉璃幻境（aura / Liquid Aura，第 14 套主题）—— Apple Liquid Glass 视觉语言，
  // 玻璃家族（frost/aura）成员：通透玻璃材质、边缘镜面高光、深海靛极光渐变。
  // 前代「液态玻璃（liquid）」主题已在 v2.3.107 整体删除；「毛玻璃（glass）」主题已在
  // v2.3.122 整体删除——其磨砂观感改为每主题开关（sec-glisseffect，所有主题可用）。
  { key: 'aura', nameKey: 'theme.aura', swatch: 'linear-gradient(135deg,#062e38,#1c2a68 55%,#45e0c8)' },
];

// 设置分类区块（左侧导航 + 右侧分组），顺序即展示顺序
// 注：模型管理已独立为二级页（sub='models'），不再出现在左侧分类导航中
// v3.0.44 IA 重构：按「全屏一页占不满就取消该大类」取消 cat-general / cat-chat，
// 7 类 → 5 类；所有 sec-* 与保留的 cat-* 锚点 id 一律不变（保住搜索与书签）。
// 顺序必须与右侧区块渲染顺序**逐条一致**：
const SETTING_CATS: { id: string; labelKey: string }[] = [
  { id: 'cat-appearance', labelKey: 'settings.catAppearance' },
  { id: 'cat-proactive', labelKey: 'settings.catProactive' },
  { id: 'cat-social', labelKey: 'settings.catSocial' },
  { id: 'cat-extensions', labelKey: 'settings.catExtensions' },
  { id: 'cat-window', labelKey: 'settings.catWindow' },
];

// v2.3.102 需求 3：锚点 id → 所在「高级设置」折叠区 id 的静态映射。
// 用途：设置搜索命中折叠区内的锚点时，「先自动展开所在折叠区」再定位（见 goToSetting）。
// 说明：折叠区**始终挂载**，故也可用 `el.closest('.advanced-section')` 做 DOM 就近查找兜底
// （动态索引生成的无静态条目 id 不在本表里，只能靠 DOM 就近查找）；本表覆盖静态登记项，
// 保证即使锚点因切二级页短暂不在 DOM 里，展开动作也不会漏。
// v3.0.44 IA 重构：仅保留 4 个真低频折叠区（adv-appearance / adv-proactive / adv-social / adv-window），
// 映射与折叠区内的静态锚点严格双向一致（直接可见区锚点一律不登记，否则会误展开无关折叠区）。
const ADVANCED_ANCHORS: Record<string, string> = {
  // 外观与动效（仅条件区 sec-anim-control 与 aura 专属项留在 adv-appearance）
  'sec-anim-control': 'adv-appearance',
  'sec-aura-accent': 'adv-appearance',
  'sec-auto-contrast': 'adv-appearance',
  // 聊天与主动互动（合并原 adv-chat 的情绪/事件低频项）
  'sec-emoevent': 'adv-proactive',
  // 记忆与社交：adv-social 内均为动态控件，无静态锚点映射
  // 窗口与系统
  'sec-debug': 'adv-window',
  'sec-datapath': 'adv-window',
  'sec-errorlog': 'adv-window',
  'sec-reset': 'adv-window',
};

/**
 * v2.3.102 需求 3：「高级设置」折叠区组件（内联于 Settings.tsx，复用其 i18n）。
 *
 * 硬约束（务必保持）：
 *   1. `.advanced-body` **必须始终挂载**，收起时仅靠 CSS `grid-template-rows: 0fr` 视觉隐藏 ——
 *      设置搜索的索引靠 DOM 扫描建立，一旦 unmount，折叠区内的高级项就会从索引消失，
 *      重现本项目历史顽疾「搜到点不到 / 搜不到」。
 *   2. `data-open` 必须是字符串 `'true'` / `'false'`：CSS 选择器是 `.advanced-section[data-open='true']`，
 *      直接传布尔会被 React 把 `false` 整个属性删掉，导致展开态样式永远匹配 `data-open='false'` 的语义错乱。
 *   3. DOM 结构固定为 `.advanced-section > .advanced-toggle + .advanced-body > .advanced-body-inner > 内容`。
 */

/**
 * v3.0.57：把设置跳转锚点解析为「一整块功能设置」元素集合，供 flashElement(blocks) 同步闪动。
 * 分类边界（.settings-category / .advanced-body / .advanced-section / [data-setting-section] / 页面根）
 * 绝不可越过；分区标题锚点（如 sec-uizoom）返回标题 + 其后所有兄弟直到下一个分区标题/边界，
 * 从而让「窗口整体缩放」标题与其下方全部缩放控件一起闪，而非只闪一行标题。
 */
const FLASH_BOUNDARY_SELECTOR =
  '.settings-category, .advanced-body, .advanced-section, [data-setting-section], .settings-page, #settings-root';
const FLASH_SECTION_HEAD_SELECTOR = '.section-title, [data-setting-section]';
const FLASH_TITLE_HINT_SELECTOR =
  '[data-setting-label], .section-title, .zoom-group, .setting-label, .field-title';

export function findSettingFlashBlocks(el: HTMLElement): HTMLElement[] {
  if (!el || typeof el.closest !== 'function') return [];
  // ① 分区标题锚点：标题 + 其后所有兄弟，直到下一个分区标题或分类边界
  if (el.matches(FLASH_SECTION_HEAD_SELECTOR)) {
    const blocks: HTMLElement[] = [el];
    let sib = el.nextElementSibling as HTMLElement | null;
    while (sib) {
      if (sib.matches(FLASH_SECTION_HEAD_SELECTOR) || sib.matches(FLASH_BOUNDARY_SELECTOR)) break;
      blocks.push(sib);
      sib = sib.nextElementSibling as HTMLElement | null;
    }
    return blocks;
  }
  // ② 显式块标记或 .field 容器（标题 + 说明 + 控件）
  const explicit = el.closest('[data-setting-block], .field') as HTMLElement | null;
  if (explicit && !explicit.matches(FLASH_BOUNDARY_SELECTOR)) return [explicit];
  // ③ 单控件锚点：向上找包含标题/说明的最小完整块，遇边界停止
  let cur: HTMLElement | null = el;
  let best: HTMLElement | null = null;
  while (cur && cur.parentElement && !cur.matches(FLASH_BOUNDARY_SELECTOR)) {
    const parent: HTMLElement | null = cur.parentElement;
    if (parent.matches(FLASH_BOUNDARY_SELECTOR)) break;
    if (cur !== el && cur.querySelectorAll(FLASH_TITLE_HINT_SELECTOR).length > 1) break;
    best = cur;
    if (cur !== el && cur.querySelectorAll(FLASH_TITLE_HINT_SELECTOR).length >= 1) break;
    cur = parent;
  }
  return [best || el];
}

function AdvancedSection({
  sectionId,
  open,
  onToggle,
  children,
  hasContent = true,
}: {
  sectionId: string;
  open: boolean;
  onToggle: (id: string) => void;
  children: React.ReactNode;
  /** 内容为空时（如某分组被关闭后高级项全无），不渲染外壳，不占位置，避免「点了没反应」 */
  hasContent?: boolean;
}) {
  // v3.0.60：Hook 必须置于条件式早返回之前
  const { t } = useI18n();
  if (!hasContent) return null;
  return (
    <div className="advanced-section" data-open={open ? 'true' : 'false'} data-section-id={sectionId}>
      <button
        type="button"
        className="advanced-toggle"
        aria-expanded={open}
        aria-controls={`adv-${sectionId}-body`}
        data-custom-title={t('settings.advancedTip')}
        onClick={() => onToggle(sectionId)}
      >
        <span className="advanced-caret" aria-hidden="true">▶</span>
        {t('settings.advanced')}
      </button>
      {/* 始终挂载：收起仅由 CSS 视觉隐藏（绝不能写成 {open && ...}） */}
      <div className="advanced-body" id={`adv-${sectionId}-body`}>
        <div className="advanced-body-inner">{children}</div>
      </div>
    </div>
  );
}

// 设置搜索索引：每项含锚点 id、i18n 键、中英文关键词；可选 sub=目标二级页（'models'|'font'|'self'）。
// 带 sub 的条目：点击/回车后先切入对应二级页，再滚动到锚点并高亮（二级页内锚点此时才存在于 DOM）。
type SettingSearchItem = { id: string; key: string; kw: string[]; sub?: 'models' | 'font' | 'self' };
const SETTING_SEARCH_INDEX: SettingSearchItem[] = [
  // v3.0.44 IA：5 类，顺序与 SETTING_CATS / 面板一致；原 cat-general / cat-chat 的关键词并入对应目标大类
  { id: 'cat-appearance', key: 'settings.catAppearance', kw: ['外观', '主题', '界面', '动效', 'appearance', 'theme'] },
  { id: 'cat-proactive', key: 'settings.catProactive', kw: ['聊天', '群聊', '群组', '互聊', '情绪', '思维链', '主动消息', '空闲', '定时', '勿扰', 'nhpp', '回访', 'chat', 'group', 'proactive'] },
  { id: 'cat-social', key: 'settings.catSocial', kw: ['记忆', '世界书', '朋友圈', '社交', 'memory', 'moments'] },
  { id: 'cat-extensions', key: 'settings.catExtensions', kw: ['扩展', '工具', '生成', '生图', '生视频', '翻译', '音效', '插件', '技能', '联网', 'extension', 'tools', 'generation', 'translation', 'sound'] },
  { id: 'cat-window', key: 'settings.catWindow', kw: ['窗口', '小窗', '悬浮球', '桌面角色', '桌宠', '系统', 'window', '迷你', '通用', '常规', '基础', 'general', 'basic', '开机', '自启', '更新', '关闭行为'] },
  { id: 'sec-language', key: 'settings.language', kw: ['语言', 'language', '界面语言', '中文', '英文'] },
  { id: 'sec-animations', key: 'settings.animations', kw: ['动画', 'animation', '动效', '全部开启', '全部关闭', '自定义', '分组', 'all on', 'all off', 'custom', 'group'] },
  // v2.3.97 补：动效分组开关区。**条件渲染**（仅动效「自定义」档存在），
  // 由 filterStaticByDom() 在条件不满足时自动从候选里剔除，故不会退化成「搜得到点了没反应」。
  { id: 'sec-anim-control', key: 'animCtl.title', kw: ['动效分组', '动画分组', '分组开关', '自定义档', 'animation group', 'group toggle', '回到底部', '滚动到底部', 'scroll to bottom'] },
  // v2.3.105 补：动效「速度」分区此前只靠动态规则⑥兜底（能搜到标题，但无手写关键词，
  //搜「快一点 / 放慢 / 倍率」这类口语表达搜不到）。该分区**无条件渲染**，
  // 故可安全静态登记；补上中英文关键词与倍率/秒数等口语说法。
  { id: 'sec-anim-speed', key: 'animCtl.speedTitle', kw: ['动效速度', '动画速度', '速度', '快一点', '慢一点', '放慢', '加快', '倍率', '秒数', '动画时长', 'speed', 'animation speed', 'duration', 'faster', 'slower', '回到底部', '滚动到底部', 'scroll to bottom'] },
  { id: 'sec-update', key: 'settings.updateTitle', kw: ['更新', '升级', '版本', '检查更新', '自动更新', '下载更新', 'github', 'update', 'upgrade', 'version', 'release'] },
  // ===== 模型管理（二级页 sub='models'）=====
  { id: 'sec-globalparams', key: 'settings.globalModelParams', sub: 'models', kw: ['全局参数', '全局模型参数', '默认参数', '温度', 'temperature', 'top p', 'topp', 'top k', 'topk', '采样', '流式', 'stream', '打字机'] },
  // T05：模型参数预设（预设本体在各模型的「编辑」弹窗内，此条目定位到模型管理页的预设入口说明锚点）
  { id: 'sec-model-presets', key: 'model.preset.title', sub: 'models', kw: ['预设', '参数预设', '模型预设', '一键套用', '一键预设', '沉浸', '温柔', '创作', '严谨', 'preset', 'model preset'] },
  { id: 'sec-pseudostream', key: 'settings.pseudoStream', sub: 'models', kw: ['伪流式', '伪流式输出', '打字机', '动画速度', '渐显', 'pseudo', 'fake stream', 'typewriter', 'animation speed'] },
  // v3.0.44：原 sec-modelmanage 与主页 sec-models 标题重复（「模型管理」）；改为由规则⑥在二级页动态收录
  { id: 'sec-modeldetect', key: 'settings.modelCapability', sub: 'models', kw: ['能力', '检测', '探针', 'capability', 'detect', '视觉', '工具', 'json', 'nsfw', '上下文', '流式检测'] },
  { id: 'sec-mcp', key: 'settings.mcp', sub: 'models', kw: ['mcp', '服务器', '工具', 'tool', '协议', '扩展', 'function calling', '工具调用'] },
  // v3.0.60：向量模型设置（本地+云端，统一在“模型管理”中；设置搜索须能检索到）
  { id: 'sec-vector-models', key: 'settings.vectorModelTitle', sub: 'models', kw: ['向量模型', '向量', 'embedding', 'Embedding', '本地向量', '云端向量', 'vector model', 'vector', 'local', 'cloud', '模型管理'] },
  // ===== TTS / ASR / 生图 / 生视频（v2.3.94 需求 7：由「生成」分类移入模型管理页）=====
  { id: 'sec-voice', key: 'settings.voice', sub: 'models', kw: ['语音', 'voice', 'tts', '朗读', '播报', 'asr', '识别', '语音输入'] },
  // v3.0.66：语音识别引擎（默认内置离线 tinyasr 中文模型 / 自定义 ASR API）与内置模型语言
  { id: 'sec-asr-engine', key: 'settings.asrEngineTitle', sub: 'models', kw: ['语音识别引擎', '识别引擎', '内置模型', '内置识别', '离线识别', '离线语音识别', '本地识别', '语音转文字', '听写', '内置', '离线', 'tinyasr', 'builtin', 'offline', 'local asr', 'asr engine'] },
  { id: 'sec-asr-builtin-lang', key: 'settings.asrBuiltinLang', sub: 'models', kw: ['内置模型语言', '识别语言', '输出语言', '简体', '繁体', '简体中文', '繁體中文', '中文', 'language', 'zh-hans', 'zh-hant', 'simplified', 'traditional'] },
  { id: 'sec-tts', key: 'settings.mcfg.ttsTitle', sub: 'models', kw: ['tts', '文本转语音', '语音合成', '播报', '音色', 'voice', '语速', '音调', '多配置', 'api 配置'] },
  { id: 'sec-asr', key: 'settings.mcfg.asrTitle', sub: 'models', kw: ['asr', '语音识别', '语音输入', '转文字', 'whisper', 'transcribe', 'api 配置', '自定义 asr', 'asr api'] },
  { id: 'sec-ttsrole', key: 'settings.ttsVoicePerRole', sub: 'models', kw: ['音色', '按角色', '人物音色', '绑定', 'per role', 'voice', '角色配音', '角色卡'] },
  { id: 'sec-imgcfg', key: 'settings.mcfg.imageTitle', sub: 'models', kw: ['生图', '画图', 'image', '图像生成', '文生图', 'dalle', '尺寸', 'size', 'api 配置'] },
  { id: 'sec-vidcfg', key: 'settings.mcfg.videoTitle', sub: 'models', kw: ['生视频', '视频', 'video', '文生视频', '时长', 'duration', '尺寸', 'api 配置'] },
  // ===== 常规区 =====
  { id: 'sec-font', key: 'settings.font', sub: 'font', kw: ['字体', 'font', '字号', '导入', '拖入', '自定义字体', 'font import'] },
  // v3.0.31：字体导入区（子页锚点 id="sec-font-import" 在 FontSettings.tsx 内，sub='font'）
  { id: 'sec-font-import', key: 'settings.fontImportTitle', sub: 'font', kw: ['字体导入', '拖入字体', '导入字体', 'font import', 'ttf', 'otf', 'woff', 'woff2', 'ttc', 'custom font'] },
  { id: 'sec-self', key: 'self.title', sub: 'self', kw: ['自我', '身份', 'self', '角色'] },
  { id: 'sec-worldbook', key: 'worldbook.title', kw: ['世界书', 'worldbook', '背景设定'] },
  { id: 'sec-groupchat', key: 'settings.groupChat', kw: ['群聊', 'group', '多人', '群组', '互聊', '并行'] },
  { id: 'sec-launch', key: 'settings.launchOnBoot', kw: ['开机', '自启', '启动', 'launch', 'boot', 'startup'] },
  { id: 'sec-theme', key: 'settings.theme', kw: ['主题', 'theme', '配色', '皮肤'] },
  { id: 'sec-models', key: 'settings.modelManage', kw: ['模型管理', '进入模型', '模型设置', 'model management', 'open models'] },
  { id: 'sec-radius', key: 'settings.radius', kw: ['圆角', 'radius', '边角'] },
  { id: 'sec-uizoom', key: 'settings.uiZoom', kw: ['缩放', 'zoom', '等比', '基准尺寸', '上下限'] },
  // v2.3.97 补：外观分类里三个「多配置」区块的入口（旧静态表漏收）。
  // v3.0.44：这三个区块实际位于模型管理二级页，补 sub:'models' 修复「永久不可搜」
  { id: 'sec-ttsplay', key: 'settings.mcfg.ttsPlayTitle', sub: 'models', kw: ['自动播报', '朗读行为', '朗读范围', 'tts play', 'auto speak', '播报缓存'] },
  { id: 'sec-imagegen', key: 'settings.imageGen', sub: 'models', kw: ['生图配置', '图像配置', '绘图配置', 'image config', 'image generation'] },
  { id: 'sec-videogen', key: 'settings.videoGen', sub: 'models', kw: ['生视频配置', '视频配置', 'video config', 'video generation'] },
  { id: 'sec-emoevent', key: 'settings.emoEventAdvanced', kw: ['情绪', '事件', 'emotion', 'event', '高级'] },
  // v3.0.18：日记隐私与加密状态（中英文关键词，搜索候选最多 5 条由共享模糊搜索保证）
  { id: 'sec-diary-privacy', key: 'settings.diaryPrivacyTitle', kw: ['日记', '隐私', '加密', '自动总结', '密钥', 'diary', 'privacy', 'encrypt', 'encryption', 'auto summarize', 'key'] },
  { id: 'sec-diary-comment-schedule', key: 'diary.commentSchedule', kw: ['日记留言', '定时留言', 'NHPP', '时段', '固定时间', 'diary comment schedule', 'nhpp', 'window', 'fixed'] },
  { id: 'sec-proactive-engine', key: 'settings.proactiveEngine', kw: ['主动消息', '机制', '引擎', '触发方式', 'proactive', 'engine', '机制选择'] },
  { id: 'sec-active-behaviors', key: 'settings.activeBehaviorsTitle', kw: ['主动行为', '场景生图', '朋友圈', '随机事件', '主动程度', '生活节奏', 'active behavior', 'scene image', 'moment', 'random event', 'activity'] },
  { id: 'sec-inputappearance', key: 'settings.inputAppearance', kw: ['输入框', 'input', '输入栏', '外观'] },
  { id: 'sec-cursor', key: 'settings.cursor', kw: ['光标', 'cursor', '鼠标指针', '自定义光标', '自定义图片', '上传', 'upload', '图片', '粒子', '拖尾', '特效', '点击位置', '热点', 'hotspot'] },
  // v2.3.122：原「毛玻璃（glass）」主题删除，其色调/不透明度/模糊度三条静态索引条目
  // （sec-glass-tint / sec-glass-opacity / sec-glass-blur）与对应设置项**同步删除**，
  // 杜绝「设置删了但搜索还能搜到、点了没反应」的orphan 条目。磨砂效果改为
  // sec-glisseffect 开关（所有主题可用，直接可见区，由动态索引规则⑤自然收录）。
  { id: 'sec-glisseffect', key: 'settings.glassEffect', kw: ['毛玻璃', '磨砂', '玻璃效果', '磨砂效果', '半透明', '模糊', '玻璃', 'frosted', 'frosted glass', 'glass effect', 'blur', 'translucent'] },
  // v2.3.109 需求 2c：琉璃幻境主题色（仅 aura 主题渲染；非 aura 下 DOM 不存在，
  // 由 buildDynamicIndex 的 staticAlive 过滤自动剔除，不会产生死条目）。
  { id: 'sec-aura-accent', key: 'settings.auraAccent', kw: ['主题色', '琉璃幻境主题色', '主题颜色', '强调色', '任意颜色', 'accent', 'aura accent', 'aura 主题色', 'aura color'] },
  { id: 'sec-debug', key: 'settings.debugMode', kw: ['调试', '测试', 'debug', '快照', '错误报告', '手动触发', '触发'] },
  { id: 'sec-sceneimage', key: 'settings.sceneImage', kw: ['场景图', 'scene', '配图'] },
  // v2.3.107 需求 5：原 `sec-mediastub`（「语音与生图服务」跳转卡）已被删除，
  // 对应的静态搜索条目一并移除（否则会变成指向不存在 DOM 的死条目）。
  { id: 'sec-websearch', key: 'settings.webSearch', kw: ['联网', '搜索', 'web', 'search', '联网搜索', '搜索历史', 'search history'] },
  { id: 'sec-plugins', key: 'settings.plugins', kw: ['插件', 'plugin', '扩展'] },
  { id: 'sec-goutou', key: 'goutou.title', kw: ['狗头军师', 'goutou', '知识库', '档案', '工作流', '专属插件', '插件能力'] },
  { id: 'sec-chat-time', key: 'settings.chatTimeGroup', kw: ['时间显示', '时间分组', '聊天时间', '时间戳', '阈值', '分钟', 'time group', 'chat time'] },
  { id: 'sec-skills', key: 'skill.title', kw: ['技能', 'skill', '技能包', 'skill.md', '说明书', '注入'] },
  { id: 'sec-translation', key: 'settings.translation', kw: ['翻译', 'translation', '译文'] },
  { id: 'sec-sound', key: 'settings.sound', kw: ['音效', 'sound', '提示音', '通知音', '声音', '自定义音效主题'] },
  // v3.0.44：音效主题区与 5 类音效行补稳定锚点静态条目（手写关键词，便于直接定位）
  { id: 'sec-sound-theme', key: 'settings.soundTheme', kw: ['音效主题', '轻吟', '自定义音效主题', '新建空主题', '继承轻吟', '未设置静音', 'sound theme', 'lingyin', 'custom sound theme'] },
  { id: 'sec-sound-row-error', key: 'settings.soundError', kw: ['报错弹窗音效', '错误音', 'error sound'] },
  { id: 'sec-sound-row-click', key: 'settings.soundClick', kw: ['UI 点击音效', '点击音', 'click sound'] },
  { id: 'sec-sound-row-notification', key: 'settings.soundNotification', kw: ['消息提示音效', '通知音', 'notification sound'] },
  { id: 'sec-sound-row-miniPopup', key: 'settings.soundMiniPopup', kw: ['小窗弹出音', 'mini popup sound'] },
  { id: 'sec-sound-row-messageSend', key: 'settings.soundMessageSend', kw: ['消息发送音', '发送音', 'message send sound'] },
  { id: 'sec-mini', key: 'settings.mini', kw: ['小窗', '迷你', 'mini', '快捷'] },
  { id: 'sec-inactive-chat', key: 'settings.inactiveChatDays', kw: ['不常用', '不常用聊天', '不活跃', '闲置', '归档', '收起来', '多少天', '天数', 'inactive', 'archive', 'folder', 'days', 'stale'] },
  { id: 'sec-floatingball', key: 'settings.floatingBall', kw: ['悬浮球', '浮动球', '球', 'floating', '桌面'] },
  // V3：桌面角色（桌宠角色）——角色窗开关 / 置顶 / 穿透锁定 / 导入角色包
  { id: 'sec-desktopcharacter', key: 'settings.desktopCharacter', kw: ['桌面角色', '桌宠角色', '桌宠', '角色窗', '穿透锁定', '置顶人物', '角色包', 'live2d', 'vrm', 'glb', '3d', 'desktop character', 'pet', '角色', '捉宠角色', '捉宠'] },
  { id: 'sec-datapath', key: 'settings.dataPath', kw: ['数据', '路径', 'data', 'path', '存储'] },
  { id: 'sec-closebehavior', key: 'settings.closeBehavior', kw: ['关闭', '退出', 'close', '退出行为'] },
  { id: 'sec-errorlog', key: 'settings.errorLog', kw: ['错误', '日志', 'error', 'log', '报错'] },
  { id: 'sec-backup', key: 'settings.backup', kw: ['备份', 'backup', '恢复', '转换', 'converter', 'zip', 'ny', '格式转换', '口令', 'passphrase', '换机', 'portable', '可携带'] },
  { id: 'sec-backup-format', key: 'settings.backupFormat', kw: ['备份格式', '便捷备份', '安全备份', '免口令', '口令', 'v2', 'v3', 'zip', '换机', 'backup format', 'portable'] },
  { id: 'sec-backup-convert-v3', key: 'settings.backupConvertTitle', kw: ['备份转换', '格式转换', '转换', '互转', 'zip', 'v2', 'v3', 'convert', 'backup convert'] },
  { id: 'sec-reset', key: 'settings.resetSettings', kw: ['重置', 'reset', '恢复默认', '清空'] },
  // v3.0.44 IA：补漏采的 5 个锚点（无 id 标题补 id 并静态登记）
  { id: 'sec-auto-contrast', key: 'settings.autoContrast', kw: ['自动对比度', '对比度', 'auto contrast'] },
  { id: 'sec-about', key: 'about.open', kw: ['关于', '版本信息', 'about'] },
  { id: 'sec-tts-providers', key: 'settings.ttsProviders', sub: 'models', kw: ['TTS 提供商', '语音提供商', 'tts providers', 'provider'] },
  { id: 'sec-memory-prompts', key: 'settings.memoryPromptsTitle', kw: ['记忆提示词', '提示词', 'memory prompts'] },
  { id: 'sec-ab-models', key: 'settings.abModelsTitle', kw: ['各行为默认模型', '行为模型', 'ab models'] },
];

/** 静态索引里已登记的锚点 id 集合。动态索引构建时用它做两件事：
 *  1) 预置 seen，避免同一个标题被静态表和动态规则重复收录（候选列表出现两项同名）；
 *  2) 合并去重时跳过，避免动态条目覆盖静态条目（静态条目带手写关键词，搜索质量更高）。 */
const STATIC_ID_SET = new Set<string>(SETTING_SEARCH_INDEX.map((i) => i.id));

/** v3.0.44：锚点「真实可见」判定——排除 display:none / visibility:hidden / 隐藏占位 / 零尺寸。
 *  注意：高级设置折叠区（.advanced-section[data-open='false']）内的锚点**始终挂载**，
 *  只是被 grid 0fr 视觉收起，goToSetting 会自动展开它们，故不算死锚点，仍应保留在索引中。 */
const isVisibleAnchor = (el: HTMLElement | null): boolean => {
  if (!el) return false;
  if (el.closest('[style*="display: none"]')) return false;
  const st = window.getComputedStyle(el);
  if (st.display === 'none' || st.visibility === 'hidden') return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
};

// v2.3.112 F2：表单控件「最近 label 文本」的状态词集合（忽略大小写）。
// 为什么需要：诸如「启用流式输出」字段，复选框自己的 label 内是
// `<span>{draft.enableStreaming ? t('model.streamOn') : t('model.streamOff')}</span>`，
// 直接用 textContent 取名会得到「开」/「关」——既是状态词（与选项名称无关），
// 又随勾选状态变化。nameOf 取到这些词（或长度 ≤1）时按回退链改取更可信的来源。
const STATE_WORDS = new Set<string>([
  '开', '关', '开启', '关闭', '启用', '禁用', '是', '否', '有', '无',
  'on', 'off', 'yes', 'no', 'true', 'false',
]);

const SOUND_ROWS: { type: SoundType; labelKey: string }[] = [
  { type: 'error', labelKey: 'settings.soundError' },
  { type: 'click', labelKey: 'settings.soundClick' },
  { type: 'notification', labelKey: 'settings.soundNotification' },
  { type: 'miniPopup', labelKey: 'settings.soundMiniPopup' },
  { type: 'messageSend', labelKey: 'settings.soundMessageSend' },
];

export const Settings: React.FC<{
  onRerunWizard?: () => void;
  // T04：重跑新手引导后一键直达小念对话（引导的核心是教用户与小念互动）
  onOpenTutorChat?: () => void;
  onAbout?: () => void;
  // 跳到「通讯录」（人物音色绑定已迁移到角色卡编辑器，设置页只留跳转入口）
  onGoToContacts?: () => void;
  // 模型管理独立二级页面模式：只渲染「模型管理」分区 + 模型配置搜索框（不渲染其余设置分区）
  modelsOnly?: boolean;
  // 导航重置信号：再次点击左侧「设置」图标时从二级页退回设置主界面
  navResetTick?: number;
  // v3.0.22：日记空状态跳转信号——进入身份管理二级页并高亮锚点。
  focusSelfRoleTick?: number;
}> = ({
  onRerunWizard,
  onOpenTutorChat,
  onAbout,
  onGoToContacts,
  modelsOnly,
  navResetTick,
  focusSelfRoleTick,
}) => {
  const [sub, setSub] = useState<'main' | 'font' | 'self' | 'models'>('main');
  // 点击左侧「设置」图标：无论当前在哪个二级页，都退回设置主界面
  useEffect(() => {
    setSub('main');
  }, [navResetTick]);
  const onlyModels = modelsOnly === true || sub === 'models';
  const { toast, showToast } = useToast();
  const { theme, setTheme, settings, reloadSettings } = useTheme();
  // v2.3.90：动效开关——更新进度条用的是**内联 transition**，优先级高于 `.anim-off *` 的 !important，
  // 关闭动效时仍会播放，故走 isGroupEnabled 判定（与 CustomTitleBar / QueueDock 同思路）。
  const animOn = isGroupEnabled(settings, 'progress');
  const { t, lang, setLang } = useI18n();
  const panelRef = useRef<HTMLDivElement>(null);
  const catRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [activeCat, setActiveCat] = useState(SETTING_CATS[0].id);
  // v3.0.44：以「目标到达 / 主动偏离」替代旧的 800ms 时间抑制。
  // 平滑滚动逐帧触发 scroll，spy 会经过中间分类把点击高亮覆盖掉；但固定 800ms 窗口
  // 会让用户在跳转期间拖滚动条/滚轮的主动滚动被吞掉（「点了没反应 / 高亮不更新」）。
  const suppressTargetRef = useRef<{ catId: string; targetScrollTop: number } | null>(null);
  const scrollToCat = (id: string) => {
    // 点击必响应：先给确定高亮，再从二级页切回主页并滚到目标分类
    setActiveCat(id);
    const doScroll = () => {
      const panel = panelRef.current;
      const el = catRefs.current[id];
      if (!panel || !el) return;
      const panelTop = panel.getBoundingClientRect().top;
      const delta = el.getBoundingClientRect().top - panelTop;
      const maxScroll = Math.max(0, panel.scrollHeight - panel.clientHeight);
      const target = Math.max(0, Math.min(maxScroll, panel.scrollTop + delta));
      suppressTargetRef.current = { catId: id, targetScrollTop: target };
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      // 目标已在视口内或重复点击同一项时，scroll 事件可能不触发，仍保证高亮准确
      if (Math.abs(panel.scrollTop - target) <= 24) setActiveCat(id);
    };
    if (sub !== 'main' || onlyModels) {
      setSub('main');
      window.requestAnimationFrame(() => window.requestAnimationFrame(doScroll));
    } else {
      doScroll();
    }
  };
  const onPanelScroll = () => {
    const panel = panelRef.current;
    if (!panel) return;
    const sup = suppressTargetRef.current;
    if (sup) {
      const deviation = Math.abs(panel.scrollTop - sup.targetScrollTop);
      if (deviation > 24) {
        // 用户主动滚动或拖动滚动条偏离目标：立即解除抑制并执行 spy
        suppressTargetRef.current = null;
      } else if (deviation <= 2) {
        // 已到达目标：解除抑制并保持点击高亮（末位分类被最大滚动距钳制时同样落在这里）
        suppressTargetRef.current = null;
        setActiveCat(sup.catId);
        return;
      } else {
        return; // 程序化平滑滚动途中：保留点击高亮
      }
    }
    const top = panel.getBoundingClientRect().top;
    // v2.3.121：滚到底部时改判「可见的最后一个分类」。末位分类（cat-window）内容高度可能
    // 小于面板视口，scrollIntoView 被最大滚动距钳制、其顶部永远到不了距顶 90px，旧规则
    // 会把高亮永久停在前一个分类上。
    const atBottom = panel.scrollTop >= panel.scrollHeight - panel.clientHeight - 2;
    let current = SETTING_CATS[0].id;
    for (const c of SETTING_CATS) {
      const el = catRefs.current[c.id];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (atBottom) {
        if (rect.bottom > top + 1) current = c.id; // 底部可见的最后一个分类
      } else if (rect.top - top <= 90) {
        current = c.id;
      }
    }
    setActiveCat(current);
  };
  // v3.0.44：所有主动滚动入口都立即解除抑制——滚轮 / 触摸 / 指针按下（含滚动条拖动）/
  // 键盘翻页；滚动条拖动产生的 scroll 事件本身由 onPanelScroll 的偏差判定实时接管。
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const clearSuppress = () => { suppressTargetRef.current = null; };
    const onKey = (e: KeyboardEvent) => {
      if (['PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Home', 'End', ' '].includes(e.key)) clearSuppress();
    };
    panel.addEventListener('wheel', clearSuppress, { passive: true });
    panel.addEventListener('touchmove', clearSuppress, { passive: true });
    panel.addEventListener('pointerdown', clearSuppress, { passive: true });
    panel.addEventListener('mousedown', clearSuppress, { passive: true });
    panel.addEventListener('keydown', onKey);
    return () => {
      panel.removeEventListener('wheel', clearSuppress);
      panel.removeEventListener('touchmove', clearSuppress);
      panel.removeEventListener('pointerdown', clearSuppress);
      panel.removeEventListener('mousedown', clearSuppress);
      panel.removeEventListener('keydown', onKey);
    };
  }, []);
  const [draft, setDraft] = useState<AppSettings | null>(settings);
  // v3.0.44：高级设置折叠态改为组件内会话状态（默认全部折叠）——不读写 draft.advSections，
  // 关闭设置重开时自动回到全折叠；搜索命中仍由 goToSetting 自动展开目标折叠区。
  const [advOpenMap, setAdvOpenMap] = useState<Record<string, boolean>>({});
  const [detectingAll, setDetectingAll] = useState(false);
  const [status, setStatus] = useState('');
  // v3.0.18：加密状态只读提示（不暴露密钥内容）
  const [encStatus, setEncStatus] = useState<EncryptionStatus | null>(null);
  useEffect(() => {
    let alive = true;
    api.encryptionStatus()
      .then((s) => { if (alive) setEncStatus(s); })
      .catch(() => { if (alive) setEncStatus(null); });
    return () => { alive = false; };
  }, []);

  // v3.0.24：设置页「按人物留言配置」的人物数据源（与日记可见名单共用同一批角色卡）。
  const [commentRoles, setCommentRoles] = useState<Role[]>([]);
  useEffect(() => {
    let alive = true;
    void api.getRoles()
      .then((list) => { if (alive) setCommentRoles(Array.isArray(list) ? list : []); })
      .catch(() => { if (alive) setCommentRoles([]); });
    return () => { alive = false; };
  }, []);

  const defaultDiaryCommentConfig = (): DiaryCommentConfig => ({
    enabled: false,
    mode: 'normal',
    normal: { trigger: 'window', window: { start: '08:00', end: '22:00' }, delayMinutes: 30, fixedTime: '09:00' },
  });
  const patchDiarySchedule = (roleId: string, next: DiaryCommentConfig): void => {
    const schedules = { ...(draft?.diaryCommentSchedules || {}) };
    schedules[roleId] = next;
    patch({ diaryCommentSchedules: schedules });
  };

  // 识图模型（v2.3.51）：ComboBox 受控输入的临时查询文本；选中/清空后回到「按 ID 解析名称」显示
  const [visionQuery, setVisionQuery] = useState('');
  useEffect(() => {
    setVisionQuery('');
  }, [draft?.visionModelId]);

  // v3.0.60：向量模型新建表单的临时状态
  const vectorNameRef = useRef<HTMLInputElement>(null);
  const [vectorNewName, setVectorNewName] = useState('');
  const [vectorNewType, setVectorNewType] = useState<'local' | 'cloud'>('local');

  // 一键检测所有模型能力：逐个发送探针请求，探测视觉/工具/JSON 支持与上下文窗口
  const detectAllModels = async (opts?: { images: boolean; tools: boolean; json: boolean; nsfw: boolean; thinkLevel: boolean }) => {
    if (detectingAll) return;
    setDetectingAll(true);
    try {
      const res = await api.detectAllModels(opts);
      const undetLabel = (k: string): string =>
        ({
          supportsImages: t('model.capImages'),
          supportsTools: t('model.capTools'),
          supportsJson: t('model.capJson'),
          supportsNsfw: t('model.capNsfw'),
          supportsStream: t('model.capStream'),
          supportsThinkLevel: t('model.capThinkLevel'),
        } as Record<string, string>)[k] || k;
      const lines = (res.results || [])
        .map((r: any) => {
          const caps = [
            `${t('model.capImages')}:${r.supportsImages === null ? t('model.capUnknown') : r.supportsImages ? t('model.capYes') : t('model.capNo')}`,
            `${t('model.capTools')}:${r.supportsTools === null ? t('model.capUnknown') : r.supportsTools ? t('model.capYes') : t('model.capNo')}`,
            `${t('model.capJson')}:${r.supportsJson === null ? t('model.capUnknown') : r.supportsJson ? t('model.capYes') : t('model.capNo')}`,
          ];
          if (opts?.nsfw) {
            caps.push(
              `${t('model.capNsfw')}:${r.supportsNsfw === null ? t('model.capUnknown') : r.supportsNsfw ? t('model.capYes') : t('model.capNo')}`
            );
          }
          if (opts?.thinkLevel) {
            caps.push(
              `${t('model.capThinkLevel')}:${r.supportsThinkLevel === null ? t('model.capUnknown') : r.supportsThinkLevel ? t('model.capYes') : t('model.capNo')}`
            );
          }
          // 未判定项明细（v2.3.38）：明确区分「未判定」与「判定为不支持」
          const undet = Array.isArray(r.undetected) && r.undetected.length
            ? `（${t('model.capUnknownAt', { items: r.undetected.map(undetLabel).join('、') })}）`
            : '';
          return `· ${r.name}（${caps.join(' ')}）${undet}`;
        })
        .join('\n');
      showToast(`${t('settings.detectAllDone', { count: (res.results || []).length })}\n${lines}`);
    } catch (e: any) {
      showToast(t('settings.detectAllFail', { msg: e?.message || String(e) }), { error: true });
    } finally {
      setDetectingAll(false);
    }
  };

  const [busy, setBusy] = useState(false);
  const [convertedPath, setConvertedPath] = useState<string>('');
  // v3.0.67：备份格式互转弹层（v2 源 → v3 需先输入源口令）
  const [convPassOpen, setConvPassOpen] = useState(false);
  const [convPassErr, setConvPassErr] = useState('');
  const [convBusy, setConvBusy] = useState(false);
  const [convSrc, setConvSrc] = useState('');
  const [convTarget, setConvTarget] = useState<'v2' | 'v3'>('v3');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorInitial, setEditorInitial] = useState<ModelConfig | undefined>(undefined);
  // 模型能力筛选：选中的能力键集合（视觉/工具/JSON/推理/NSFW），空集合=不过滤
  const [modelFilter, setModelFilter] = useState<Set<string>>(new Set());
  // 分组 / 标签筛选：各自内部 OR；与能力筛选 AND；「未分组」为虚拟分组项
  const [groupFilter, setGroupFilter] = useState<Set<string>>(new Set());
  const [tagFilter, setTagFilter] = useState<Set<string>>(new Set());
  // 探测项选择弹窗（一键检测全部前让用户勾选，NSFW 默认不勾）
  const [detectOptsOpen, setDetectOptsOpen] = useState(false);
  const [detectOpts, setDetectOpts] = useState<{ images: boolean; tools: boolean; json: boolean; nsfw: boolean; thinkLevel: boolean }>({
    images: true,
    tools: true,
    json: true,
    nsfw: false,
    thinkLevel: true,
  });

  // ===== 调试模式（v2.3.19）：快照/恢复 + 手动触发 + 错误报告 =====
  const [debugSession, setDebugSession] = useState(false);
  const [debugBusy, setDebugBusy] = useState(false);
  const [debugChat, setDebugChat] = useState('');
  const [debugReport, setDebugReport] = useState<Record<string, { time: string; message: string }[]> | null>(null);
  const runDebugTrigger = async (kind: string) => {
    if (!debugChat) {
      showToast(t('settings.debugPickChatFirst'), { error: true });
      return;
    }
    const [ct, cid] = debugChat.split(':');
    setDebugBusy(true);
    try {
      const r = await api.debugTrigger(kind, ct, cid);
      showToast(r.ok ? r.message || t('settings.debugTrigDone') : r.error || t('settings.debugTrigFail'), { error: !r.ok });
    } catch (e: any) {
      showToast(e?.message || String(e), { error: true });
    } finally {
      setDebugBusy(false);
    }
  };
  const endDebug = async () => {
    setDebugBusy(true);
    try {
      const r = await api.debugEnd();
      if (r.ok) {
        setDebugSession(false);
        setDebugReport(r.report || {});
        showToast(t('settings.debugEndedToast'));
      } else {
        showToast(r.error || t('settings.debugTrigFail'), { error: true });
      }
    } catch (e: any) {
      showToast(e?.message || String(e), { error: true });
    } finally {
      setDebugBusy(false);
    }
  };

  // 全部模型用到的标签（去重），用于标签筛选胶囊与编辑器联想
  const allTags = Array.from(
    new Set((draft?.models || []).flatMap((m) => (Array.isArray(m.tags) ? m.tags : [])))
  ).sort();
  const modelGroups = draft?.modelGroups || [];

  const toggleSet =
    (setter: React.Dispatch<React.SetStateAction<Set<string>>>) => (key: string) =>
      setter((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });

  const filteredModels = (() => {
    const all = draft?.models || [];
    return all.filter((m) => {
      // 能力维度（AND）
      if (modelFilter.has('vision') && !m.supportsImages) return false;
      if (modelFilter.has('tools') && !m.supportsTools) return false;
      if (modelFilter.has('json') && !m.supportsJson) return false;
      if (modelFilter.has('reasoning') && !m.supportsReasoning) return false;
      if (modelFilter.has('nsfw') && !m.supportsNsfw) return false;
      // 分组维度（内部 OR）：选中「未分组」= 无 groupIds；选中具体分组=命中其一
      if (groupFilter.size > 0) {
        const gids = m.groupIds || [];
        const ungrouped = groupFilter.has('__ungrouped__');
        const hitGroup = Array.from(groupFilter).some((g) => g !== '__ungrouped__' && gids.includes(g));
        if (ungrouped && gids.length === 0) {
          // 命中未分组项，允许
        } else if (hitGroup) {
          // 命中具体分组，允许
        } else {
          return false;
        }
      }
      // 标签维度（内部 OR）
      if (tagFilter.size > 0) {
        const tags = m.tags || [];
        if (!Array.from(tagFilter).some((t) => tags.includes(t))) return false;
      }
      return true;
    });
  })();
  const [chatList, setChatList] = useState<ChatListItem[]>([]);
  const [worldBooks, setWorldBooks] = useState<WorldBook[]>([]);
  // ===== MCP 服务器管理（sec-mcp）=====
  const [mcpStatusList, setMcpStatusList] = useState<any[]>([]);
  const [mcpDraft, setMcpDraft] = useState<{ key: string; command: string; args: string }>({ key: '', command: '', args: '' });
  const refreshMcpStatus = async () => {
    try {
      setMcpStatusList(await api.mcpStatus());
    } catch {
      /* ignore */
    }
  };
  useEffect(() => {
    if (sub === 'models') void refreshMcpStatus();
  }, [sub]);
  const [resetOpen, setResetOpen] = useState(false);
  const [deleteAllOpen, setDeleteAllOpen] = useState(false);
  // 应用数据保存路径（实时数据，非备份）
  const [dataPathInfo, setDataPathInfo] = useState<{ current: string; custom: string | null; def: string }>({
    current: '',
    custom: null,
    def: '',
  });
  const [dataPathBusy, setDataPathBusy] = useState(false);
  // 错误日志
  const [errorLogOpen, setErrorLogOpen] = useState(false);
  const [errorLog, setErrorLog] = useState<ErrorLogEntry[]>([]);
  useEffect(() => {
    api.getDataPath().then(setDataPathInfo).catch(() => {});
  }, []);
  useEffect(() => {
    api.listWorldBooks().then(setWorldBooks).catch(() => {});
  }, []);

  // 已导入插件列表（声明式，受控 HTTP，兼容外部常见格式）
  const [plugins, setPlugins] = useState<Plugin[]>([]);
  const refreshPlugins = React.useCallback(() => {
    api.listPlugins().then(setPlugins).catch(() => {});
  }, []);
  useEffect(() => {
    refreshPlugins();
  }, [refreshPlugins]);

  // ===== v2.3.92 技能（Skill）=====
  // 独立 IPC（skill:*），数据落在主进程 userData/skills.json，不进 settings、不污染聊天主数据。
  const [skills, setSkills] = useState<Skill[]>([]);
  const [skillScopeFilter, setSkillScopeFilter] = useState<'all' | SkillScope>('all');
  // v2.3.93：已被用户删除、但仍可一键恢复的内置技能
  const [dismissedBuiltins, setDismissedBuiltins] = useState<{ id: string; name: string; description: string }[]>([]);
  const refreshSkills = React.useCallback(() => {
    api.listSkills().then(setSkills).catch(() => {});
    api.listDismissedBuiltins().then(setDismissedBuiltins).catch(() => {});
  }, []);
  useEffect(() => {
    refreshSkills();
  }, [refreshSkills]);
  const visibleSkills =
    skillScopeFilter === 'all' ? skills : skills.filter((s) => s.scope === skillScopeFilter);
  /** 导入技能：只接受系统对话框里用户亲自选中的文件，主进程不接受任意路径 */
  const importSkillFile = async () => {
    try {
      const picked = await api.pickTextFile([{ name: 'SKILL.md', extensions: ['md', 'markdown', 'txt'] }]);
      if (!picked) return;
      const fileName = picked.path.split(/[\\/]/).pop() || 'SKILL.md';
      const res = await api.importSkill(picked.content, fileName);
      if (!res.ok) {
        showToast(`${t('skill.importFailed')}: ${t(`skill.${res.error || 'errNoFrontmatter'}`)}`, {
          error: true,
        });
        return;
      }
      refreshSkills();
      if ((res.warnings || []).includes('script')) showToast(t('skill.warnScript'), { error: true });
      else if ((res.warnings || []).includes('truncated')) showToast(t('skill.warnTruncated'));
      else showToast(t('skill.imported'));
    } catch (e: any) {
      showToast(e?.message || String(e), { error: true });
    }
  };

  /** 恢复内置技能为随念语附带的版本（v2.3.93） */
  const restoreBuiltin = async (id: string, name: string) => {
    const confirmed = await api.showConfirm!(
      t('skill.restoreConfirm', { name }),
      t('skill.title')
    );
    if (!confirmed) return;
    const res = await api.restoreBuiltinSkill(id);
    if (!res.ok) {
      showToast(t('skill.restoreFailed'), { error: true });
      return;
    }
    refreshSkills();
    showToast(t('skill.restored'));
  };

  useEffect(() => {
    if (settings) setDraft(settings);
  }, [settings]);

  useEffect(() => {
    api.getChatList().then((list) => {
      // 过滤观察者私密小窗（obs: 前缀），它们不参与按聊天设置
      setChatList(list.filter((c) => !c.chat_id.startsWith('obs:')));
    });
  }, []);

  // TTS 可选音色列表（供「默认音色」下拉用；需求 8 起人物音色改在角色卡里绑定）
  const [voiceOptions, setVoiceOptions] = useState<string[]>([]);

  // ===== 设置搜索框（百度建议式候选） =====
  const [searchQ, setSearchQ] = useState('');
  const [showSuggest, setShowSuggest] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  // v3.0.33：onBlur 的 150ms 延迟关闭必须可取消 —— 历史上点击「最近搜索」项时，
  // 面板切换期间的短暂失焦会让这条迟到的定时器把刚弹出的候选面板关掉（表现为「跳出来又缩回」）。
  const searchBlurTimerRef = useRef<number | null>(null);
  const cancelSearchBlur = () => {
    if (searchBlurTimerRef.current !== null) {
      window.clearTimeout(searchBlurTimerRef.current);
      searchBlurTimerRef.current = null;
    }
  };
  // v3.0.31：搜索历史。聚焦且查询为空时显示最近 5 条 + 详情；有输入时切换为候选态。
  const [searchHistory, setSearchHistory] = useState<string[]>(() => loadHistory());
  const [historyDetail, setHistoryDetail] = useState(false);
  // v3.0.47：最近搜索历史面板的弹出/缩回动画（search 分组，160ms 基准，可在高级动画控制里独立开关/调速）
  const historyPanel = useRetract((showSuggest && !searchQ.trim()) ? true : null, 160, 'search');
  const [guideOpen, setGuideOpen] = useState(false);
  // ===== 模型管理页（独立二级菜单）搜索：模糊搜索模型配置，点击结果跳转并高亮闪动 3 秒 =====
  const [modelSearchQ, setModelSearchQ] = useState('');
  const [modelSuggestOpen, setModelSuggestOpen] = useState(false);
  const modelSearchInputRef = useRef<HTMLInputElement>(null);
  // ===== 软件更新（v2.3.45）：状态来自主进程 updater（订阅 update:status 广播）=====
  const [updateSt, setUpdateSt] = useState<UpdateStatus | null>(null);
  const [updateBusy, setUpdateBusy] = useState(false);
  useEffect(() => {
    void api.updateStatus().then(setUpdateSt).catch(() => {});
    const off = api.onUpdateStatus((_e, data) => setUpdateSt(data));
    return off;
  }, []);
  // 搜索索引：基础为静态分区/分类（含中英文关键词），再于挂载后运行时补全所有
  // 具体控件（勾选框 / 滑块 / 下拉 / 各分区标题），保证「所有设置项」均可被搜到并跳转。
  const [searchIndex, setSearchIndex] = useState<SettingSearchItem[]>(SETTING_SEARCH_INDEX);
  const draftReady = !!draft;
  // 按场景（主设置页 / 模型管理二级页）分别缓存动态索引条目。
  // 为什么缓存而不是每次覆盖：设置搜索框**只渲染在主设置页**，而 TTS / ASR / 生图 / 生视频
  // 的控件现在住在模型管理二级页 —— 若二级页的条目一离开就被丢弃，用户在主页面永远搜不到它们。
  // 缓存后，主页面搜索能命中二级页条目（带 sub='models'），点击即自动切页并高亮。
  // 条目 id 由标签文本散列而来（见 stableId），跨场景稳定，重复项按 id 去重。
  const dynIndexCache = useRef<Record<string, SettingSearchItem[]>>({});
  // ===== v2.3.97 索引重建机制（缺口 A）=====
  // 旧实现的致命问题：依赖数组是 [lang, draftReady, onlyModels]，而 draft 由
  // useState(settings) 初始化后**永不为 null**（patch 只做 setDraft(d => ({...d, ...p}))），
  // 于是 draftReady 只会 false→true 一次，之后恒为 true —— 索引再也不会重建。
  // 而设置页有大量**条件渲染**区块（动效「自定义」档的分组开关、glass/frost 主题的毛玻璃、
  // 光标跟随、备份目录、错误日志明细……），条件一变 DOM 就变了、索引却不变，
  // 表现为「切换后搜不到」或「索引里留着已卸载 DOM 的条目 → 搜得到、点了没反应」。
  //
  // 为什么用 MutationObserver 而不是补依赖数组：
  //   1) 条件分散在十几个互不相干的状态上（theme / animCustom / cursor.enabled / backupDir /
  //      lastBackupTime / dataPathInfo.custom / errorLog.length / detectOptsOpen …），
  //      人工枚举进依赖数组必然漏，且将来新增条件还会重犯同样的 bug（已复发两次）。
  //   2) 依赖数组只能「整表重建」，而重建本身有成本；Observer 能精准定位到「DOM 真的变了」。
  // Observer 只监听 childList（挂载/卸载），**不监听 attributes** —— 见下方 observe 配置的注释。
  const observerRef = useRef<MutationObserver | null>(null);
  const rebuildTimerRef = useRef<number | null>(null);
  // 内容指纹：索引内容没变就**不 setState**。这是终止「重建→重渲染→DOM 变动→再重建」自激循环的
  // 最可靠一层（React 对新数组引用一定会重渲染，光靠依赖数组比较是拦不住的）。
  const indexSigRef = useRef<string>('');
  // v3.0.44：goToSetting 600ms 重试后仍不可达的死候选 id，从候选集剔除且不再由重建放回
  const deadCandidateIdsRef = useRef<Set<string>>(new Set());

  const buildDynamicIndex = React.useCallback((): void => {
    const panel = panelRef.current;
    if (!panel) return;
    // 扫描范围 = 主面板 + **本设置页内已挂载的弹窗**（.modal-mask）。
    // 为什么加弹窗（缺口 F）：ModelEditor / GuideView / 恢复出厂 / 清空数据 / 错误日志 / 能力检测
    // 全部渲染在 panelRef **之外**（它们是 panel 的兄弟节点），旧实现只扫 panelRef，这些控件一个都搜不到。
    // 为什么不用 document.body：那会把设置页背后的聊天列表、顶栏、输入框等无关控件全扫进来，
    // 污染候选并显著拖慢扫描。用 closest('.main-pane') 把范围精确限定在本设置页自己的弹窗上。
    const sceneRoot = (panel.closest('.main-pane') as HTMLElement | null) ?? panel;
    const roots: HTMLElement[] = [panel];
    if (sceneRoot !== panel) {
      roots.push(...Array.from(sceneRoot.querySelectorAll<HTMLElement>('.modal-mask')));
    }
    // v3.0.66：二级页（字体 / 我的角色卡）的控件也进入缓存场景，合并进主设置页候选
    // （带 sub，点击后自动切二级页再定位）。字体/角色卡页本身没有搜索框，
    // 若不缓存，这些控件在主页永远搜不到。
    const sceneSub: SettingSearchItem['sub'] = onlyModels
      ? 'models'
      : sub === 'font'
        ? 'font'
        : sub === 'self'
          ? 'self'
          : undefined;
    const dyn: SettingSearchItem[] = [];
    const seen = new Set<string>();
    const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
    // v2.3.112 F1：候选取名专用文本提取。Hint 图标（.hint-icon）里渲染的是字面量「!」，
    // 直接用 textContent 会把「开机自启动!」「毛玻璃背景!」这种与选项名称无关的多余符号
    // 带进候选名。这里克隆节点 → 剔除 .hint-icon → 再走 clean 的口径（折叠空白 + trim）。
    // 静态条目预填 seen、nameOf / nameOfSelect、规则⑥ 全部改走它，保证同一控件只有一种
    // 口径（否则「圆角!」与「圆角」不一致会导致去重失效）。
    const cleanText = (el: HTMLElement): string => {
      const clone = el.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('.hint-icon').forEach((n) => n.remove());
      return clean(clone.textContent || '');
    };
    // v3.0.44：静态 pre-seen 改用 t(item.key) 的短标题（而非 DOM textContent），
    // 消除「音效主题」等静态条目与动态规则重复收录同一候选的问题。
    const shortTitle = (s: string) => clean(s.split(/[：:·|（(]/)[0]);
    for (const item of SETTING_SEARCH_INDEX) {
      const s = shortTitle(t(item.key)).toLowerCase();
      if (s) seen.add(s);
    }
    // 稳定 id：按「标签文本」散列，而非遍历序号。
    // 旧实现用 `${prefix}-${seen.size}`，序号会随前面控件的增删整体错位 ——
    // 用户先前搜过一次记下了 id，之后设置项一变动，跳转就落到别的控件上（用户反馈过的 bug）。
    const stableId = (prefix: string, label: string) => {
      let h = 5381;
      for (let i = 0; i < label.length; i++) h = ((h << 5) + h + label.charCodeAt(i)) >>> 0;
      return `${prefix}-${h.toString(36)}`;
    };
    /** 剥掉控件标题尾部随状态变化的数值/单位（如「基准宽 720px」→「基准宽」） */
    const stripDynamicSuffix = (s: string) =>
      clean(s.replace(/[\s:：]*[-+]?\d+(?:\.\d+)?\s*(?:px|%|ms|s|秒|分钟|小时|天|倍|条|个|字|级)?\s*$/, ''));
    // 取「设置名」：优先直接 label → .field 内 label → 13px 标题 div → 前驱 .section-title
    //           → 父容器文本
    // v2.3.112 F2：复选框/滑块/下拉等表单控件（add() 前三条规则）的「最近 label 文本」
    // 可能是**状态词**（如「启用流式输出」字段 label 内的 开/关）或长度 ≤1 —— 那是控件
    // 当前值而非设置名，且会随勾选状态变化。此时按上述回退链继续找更可信的来源。
    // 附加护栏：任一来源长度 >40 视为「把多个控件的文本拼在一起了」，同样继续回退；
    // 全部来源都不可信时返回 ''（add 会跳过登记，不让长串错误名称进入候选）。
    // 正常模式 `<label><input/><span>设置名</span></label>` 的 textContent 就是设置名，
    // 不受影响，不要破坏。
    // v2.3.112 D13-1（QA 回归发现）：13px 标题的查找必须**先搜登记元素自己的子树、
    // 再回落父容器级**。原来只做容器级搜索（按文档序取整个父容器的第一个 13px div），
    // div 包裹的复选框行（规则①）会拿到同一容器里**第一个控件**的标题——例如
    // 「等你回复才发下一条」「主动消息写入记忆」两行都误得「全局主动消息」、
    // 「频率自适应」误得「勿扰窗口」，随即被 add() 的 seen 去重吞掉 → 这三项搜不到。
    // 子树优先保证每行取到自己的标题；子树内没有 13px div 时（如 MCP/技能行的标题是
    // <strong>）自动回落原逻辑，行为与修复前完全一致。
    const nameOf = (el: HTMLElement): string => {
      // 状态词（忽略大小写）或长度 ≤1：控件当前值，不是设置名
      const isStateWord = (s: string) => s.length <= 1 || STATE_WORDS.has(s.toLowerCase());
      // 名称过长 = 多个控件的文本被拼在一起，不可信
      const tooLong = (s: string) => s.length > 40;
      // 13px 标题 div 判定（与 add() 规则④同口径）
      const isTitleDiv = (d: HTMLElement) => /font-size:\s*13px/i.test(d.getAttribute('style') || '');
      // v3.0.44：最高优先级——补漏采控件显式标注的 data-setting-label / aria-label（含父行标注）
      const labeledHost = el.closest('[data-setting-label]') || el.closest('[aria-label]');
      const explicit = el.getAttribute('data-setting-label') || el.getAttribute('aria-label') ||
        labeledHost?.getAttribute('data-setting-label') || labeledHost?.getAttribute('aria-label');
      if (explicit) {
        const t = stripDynamicSuffix(clean(explicit));
        if (t && !tooLong(t)) return t;
      }
      const lbl = el.closest('label') as HTMLElement | null;
      if (lbl) {
        const t = stripDynamicSuffix(cleanText(lbl));
        // 只有「最近 label」需要过状态词闸门（其余来源本就是标题类文本）
        if (t && !isStateWord(t) && !tooLong(t)) return t;
      }
      const field = el.closest('.field');
      if (field) {
        const fl = field.querySelector('label');
        if (fl) {
          const t = stripDynamicSuffix(cleanText(fl));
          if (t && !tooLong(t)) return t;
        }
      }
      const p = el.parentElement;
      if (p) {
        // v3.0.66：仅当 el 本身是表单控件时，取同一行内紧邻其前的短标题
        // （如「默认备份目录 [输入框]」「气泡圆角 [滑块]」）。复选框的宿主是整行 div，
        // 不能拿整行的前一个兄弟当标签（会把上一行内容张冠李戴）。
        if (el.matches('input, select, textarea')) {
          let prevLabel = el.previousElementSibling as HTMLElement | null;
          for (let k = 0; prevLabel && k < 3; k++, prevLabel = prevLabel.previousElementSibling as HTMLElement | null) {
            if (prevLabel.matches('button, input, select, textarea, .select-menu-trigger, .hint-icon')) continue;
            if (prevLabel.querySelector('input, select, textarea, button, .select-menu-trigger')) continue;
            const t = stripDynamicSuffix(cleanText(prevLabel));
            if (t && t.length <= 24 && !tooLong(t) && !isStateWord(t)) return t;
          }
        }
        // v3.0.66：行内主标题（如插件工具行的 <code>knowledge_search</code> 或 <strong> 标题）
        const codeTitle =
          el.querySelector(':scope > code, :scope > strong, :scope > b') ||
          p.querySelector(':scope > code, :scope > strong, :scope > b');
        if (codeTitle) {
          const t = stripDynamicSuffix(cleanText(codeTitle as HTMLElement));
          if (t && !tooLong(t)) return t;
        }
        // D13-1：先自己的子树（每行各自的标题），再父容器（保持旧行为兜底）
        const titleDiv =
          Array.from(el.querySelectorAll<HTMLElement>('div')).find(isTitleDiv) ||
          Array.from(p.querySelectorAll<HTMLElement>('div')).find(isTitleDiv);
        if (titleDiv) {
          const t = stripDynamicSuffix(cleanText(titleDiv));
          if (t && !tooLong(t)) return t;
        }
        // 前驱 .section-title（F2 回退链新增的一级）：向上找最近的分区标题
        let prev = p.previousElementSibling as HTMLElement | null;
        while (prev) {
          if (prev.classList.contains('section-title')) {
            const t = stripDynamicSuffix(cleanText(prev));
            if (t && !tooLong(t)) return t;
            break;
          }
          prev = prev.previousElementSibling as HTMLElement | null;
        }
        const t = stripDynamicSuffix(cleanText(p));
        if (t && !tooLong(t)) return t;
      }
      return '';
    };
    // SelectMenu 专用取名：它渲染的是 <button class="select-menu-trigger">，
    // 既不在 <label> 里、也不在 .field 内 label 旁（触发器与 label 是兄弟），
    // 故 nameOf 拿不到名字。这里向上找最近的前序 .section-title / fontSize:13 标题。
    // v2.3.112 F1：全部文本提取改走 cleanText（剔除 Hint 的「!」图标文本）。
    const nameOfSelect = (el: HTMLElement): string => {
      // v3.0.66：显式标注优先（data-setting-label / aria-label，含祖先）
      const own = el.getAttribute('data-setting-label') || el.getAttribute('aria-label') ||
        el.closest('[data-setting-label]')?.getAttribute('data-setting-label') ||
        el.closest('[aria-label]')?.getAttribute('aria-label');
      if (own) {
        const t = clean(own);
        if (t && t.length <= 40) return t;
      }
      const field = el.closest('.field');
      if (field) {
        const fl = field.querySelector('label');
        if (fl) {
          const t = cleanText(fl);
          if (t) return t;
        }
      }
      // v3.0.66：同一行左侧的短标签 span（如「工作流模式 [下拉]」「时间分组阈值 [下拉]」）
      let sib = el.previousElementSibling as HTMLElement | null;
      for (let k = 0; sib && k < 3; k++, sib = sib.previousElementSibling as HTMLElement | null) {
        if (sib.matches('button, input, select, textarea, .select-menu-trigger, .hint-icon')) continue;
        if (sib.querySelector('input, select, textarea, button, .select-menu-trigger')) continue;
        const t = stripDynamicSuffix(cleanText(sib));
        if (t && t.length <= 24) return t;
      }
      let node: HTMLElement | null = el;
      while (node && node !== sceneRoot) {
        let prev = node.previousElementSibling as HTMLElement | null;
        while (prev) {
          if (prev.classList.contains('section-title') || /font-size:\s*13px/i.test(prev.getAttribute('style') || '')) {
            const t = cleanText(prev);
            if (t) return t;
          }
          prev = prev.previousElementSibling as HTMLElement | null;
        }
        node = node.parentElement;
      }
      // 兜底：用触发器当前显示值（如「简体中文」），总比没有名字强
      // v2.3.112：与 F1「全部提取走 cleanText」的声明一致（该处只可能是选项 label
      // 纯文本，无实际「!」污染风险，但口径统一避免将来 dropdown 内嵌图标时复发）
      const v = el.querySelector('.select-menu-value');
      const t = v ? cleanText(v as HTMLElement) : '';
      return t;
    };
    const add = (el: HTMLElement, prefix: string, explicitName?: string) => {
      // 已被静态索引登记的元素（如 sec-aura-accent / sec-glisseffect）
      // 保留其稳定 id 与中文关键词，动态索引不再重复登记、也不覆盖其 id（否则跳转会落到错误控件）。
      if (el.id && STATIC_ID_SET.has(el.id)) return;
      const baseLabel = stripDynamicSuffix(explicitName ?? nameOf(el));
      if (!baseLabel) return;
      const norm = baseLabel.toLowerCase();
      // v3.0.44：同名冲突时用 data-setting-group 提供的组名做 scope（如「主窗口 · 基准宽」/
      // 「小窗口 · 基准宽」），避免同名控件被 seen 静默丢弃。
      const scope = el.closest('[data-setting-group]')?.getAttribute('data-setting-group')?.trim() || '';
      let label = baseLabel;
      let key = norm;
      if (seen.has(norm)) {
        if (!scope) return;
        label = `${scope} · ${baseLabel}`;
        key = label.toLowerCase();
        if (seen.has(key)) return;
      }
      seen.add(key);
      let id = stableId(prefix, key);
      if (el.id && el.id !== id) id = el.id;
      else if (document.getElementById(id) && document.getElementById(id) !== el) id = `${id}-${dyn.length}`;
      el.id = id;
      dyn.push({ id, key: label, kw: [], sub: sceneSub });
    };
    // 1) 所有勾选框（兼容 label 包裹与 div 包裹两种写法）
    // 2) 所有滑块
    // 3) 下拉 / 文本框 / 文本域（排除搜索框）
    // 4) 分段选项组（btn-primary / btn-ghost 按钮组）：取其上方设置名 div
    // 以上 4 条规则全部改为「遍历所有扫描根」，弹窗内控件同样能被收录。
    for (const root of roots) {
      root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach((el) => {
        add((el.closest('label') as HTMLElement) || (el.parentElement as HTMLElement) || el, 'set-chk');
      });
      root.querySelectorAll<HTMLInputElement>('input[type="range"]').forEach((el) => {
        // v3.0.66：滑块通常没有 <label>，名称写在紧邻的前一个标题 div/span 里（如「气泡圆角」「气泡透明度」）
        const field = el.closest('.field') as HTMLElement | null;
        let explicit: string | undefined;
        if (!field) {
          // 标题可能在滑块左侧（同一行），也可能在整行上方（flex 行 + 值 span）
          let prev = (el.previousElementSibling as HTMLElement | null) ||
            (el.parentElement?.previousElementSibling as HTMLElement | null);
          for (let k = 0; prev && k < 2; k++, prev = prev.previousElementSibling as HTMLElement | null) {
            if (prev.matches('input, select, textarea, button, .select-menu-trigger, .hint-icon')) continue;
            if (prev.querySelector('input, select, textarea, button')) continue;
            const t = stripDynamicSuffix(cleanText(prev));
            if (t && t.length <= 24) { explicit = t; break; }
          }
        }
        add(field || el, 'set-rng', explicit);
      });
      root
        .querySelectorAll<HTMLElement>(
          'select, input:not([type="checkbox"]):not([type="range"]):not([type="search"]):not([type="radio"]):not([type="file"]), textarea'
        )
        .forEach((el) => {
          const field = el.closest('.field') as HTMLElement | null;
          const lbl = el.closest('label') as HTMLElement | null;
          // v3.0.66：没有 .field / <label> 包裹时传控件自身（nameOf 会自行向上找同行标签），
          // 避免把包了一行多个控件的容器当宿主、读出一整行拼接文本导致索引漏项。
          const host = field || lbl || el;
          add(host, 'set-ctl');
        });
      const grpSeen = new Set<HTMLElement>();
      root
        .querySelectorAll<HTMLButtonElement>('button.btn-primary, button.btn-ghost')
        .forEach((btn) => {
          let block: HTMLElement | null = btn;
          while (block && block !== root) {
            const prev = block.previousElementSibling as HTMLElement | null;
            if (prev && /font-size:\s*13px/i.test(prev.getAttribute?.('style') || '')) {
              if (!grpSeen.has(prev)) {
                grpSeen.add(prev);
                add(prev, 'set-grp');
              }
              return;
            }
            block = block.parentElement;
          }
        });
      // 5) 自绘下拉菜单 SelectMenu（缺口 C）
      // SelectMenu.tsx 渲染的是 <button class="select-menu-trigger">：既不是原生 <select>（规则③扫不到），
      // 类名也不是 btn-primary / btn-ghost（规则④扫不到）—— 于是语言、群聊调度、世界书、
      // 翻译方向/朗读、小窗模式等 9 处下拉在搜索里完全消失。前缀 set-sel 便于脚本断言规则数 ≥ 5。
      root.querySelectorAll<HTMLElement>('.select-menu-trigger').forEach((el) => {
        add(el, 'set-sel', nameOfSelect(el));
      });
      // 6) 所有带 id 的分区标题 / 显式标注的分区容器（v3.0.44 扩展 [data-setting-section][id]）
      // 静态表只收「无条件渲染」的锚点；凡是**条件渲染**的分区（琉璃幻境主题色仅 aura、
      // 动效分组仅「自定义」档、错误日志明细仅非空……），一律交给本规则 ——
      // 条件为真时它自然进索引，条件为假时索引里根本没有这条。
      root.querySelectorAll<HTMLElement>('.section-title[id], [data-setting-section][id]').forEach((el) => {
        // v2.3.112 F1：走 cleanText —— 否则标题内嵌的 Hint「!」会污染候选名
        const label = cleanText(el);
        const norm = label.toLowerCase();
        if (!label || seen.has(norm)) return;
        seen.add(norm);
        dyn.push({ id: el.id, key: label, kw: [], sub: sceneSub });
      });
      // 7) 单选按钮组（v3.0.66）：逐项登记每个选项（如 全部开启/全部关闭/自定义、0.5× 倍速…），
      // 同文案去重交给 add()。旧实现同名 radio 只登记第一条，且本项目大量 radio 没有 name 属性
      // → 全页只收进第一条「全部开启」，其余选项（关闭/自定义/倍速/关闭行为）全部搜不到。
      const radioSeen = new Set<string>();
      root.querySelectorAll<HTMLInputElement>('input[type="radio"]').forEach((el) => {
        const host = (el.closest('label') as HTMLElement) || (el.parentElement as HTMLElement) || el;
        const optLabel = cleanText(host);
        const group = el.getAttribute('name') || el.closest('[data-setting-group]')?.getAttribute('data-setting-group') || 'radio';
        const key = `${group}::${optLabel}`;
        if (radioSeen.has(key)) return;
        radioSeen.add(key);
        add(
          host,
          'set-radio',
          host.getAttribute('aria-label') ||
            host.getAttribute('data-setting-label') ||
            el.getAttribute('aria-label') ||
            el.getAttribute('data-setting-label') ||
            undefined
        );
      });
      // 8) 主题 / 功能卡片（v3.0.66）：主题卡片是 div.theme-card（非表单控件），此前完全搜不到
      // 具体主题名（如「赛博青柠」「豆沙玫瑰」）。取卡片主标题（fontWeight 600）并剥掉状态后缀。
      root.querySelectorAll<HTMLElement>('.theme-card').forEach((el) => {
        const titleEl = Array.from(el.querySelectorAll<HTMLElement>('div, span, strong'))
          .find((d) => /font-weight:\s*(600|[7-9]00)/i.test(d.getAttribute('style') || ''));
        let label = titleEl ? cleanText(titleEl) : '';
        if (!label) label = cleanText(el);
        label = stripDynamicSuffix(clean(label.replace(/(?:当前|点击切换)\s*$/g, '').trim()));
        label = clean(label.replace(/[（(][^）)]*[）)]\s*$/g, '').trim());
        if (!label || label.length > 24) return;
        add(el, 'set-card', label);
      });
    }
    // 合并各场景的缓存条目（按 id 去重，二级页条目带 sub，跳转更可靠）
    const scene = onlyModels ? 'models' : sub === 'font' ? 'font' : sub === 'self' ? 'self' : 'main';
    dynIndexCache.current[scene] = dyn;
    const merged: SettingSearchItem[] = [];
    const usedIds = new Set<string>();
    for (const list of [
      dynIndexCache.current.models || [],
      dynIndexCache.current.main || [],
      dynIndexCache.current.font || [],
      dynIndexCache.current.self || [],
    ]) {
      for (const item of list) {
        if (usedIds.has(item.id) || STATIC_ID_SET.has(item.id) || deadCandidateIdsRef.current.has(item.id)) continue;
        // v3.0.44：空标题与动态缓存中已卸载 DOM 的锚点一律剔除（二级页条目等切页后由 retry 负责）
        if (!t(item.key).trim()) continue;
        if (!item.sub && !document.getElementById(item.id)) continue;
        usedIds.add(item.id);
        merged.push(item);
      }
    }
    // 静态条目逐条校验：空标题 0、重复 id 0、无 sub 者 DOM 存在且可见。
    // 条件渲染的锚点（如 sec-anim-control 仅「自定义」档存在）在条件不满足时必须消失；
    // 二级页条目（带 sub）的锚点要等切页后才存在，由 goToSetting 的 retry 负责。
    const staticAlive: SettingSearchItem[] = [];
    const seenStaticIds = new Set<string>();
    for (const item of SETTING_SEARCH_INDEX) {
      if (seenStaticIds.has(item.id) || deadCandidateIdsRef.current.has(item.id)) continue;
      if (!t(item.key).trim()) continue;
      seenStaticIds.add(item.id);
      if (!item.sub && !isVisibleAnchor(document.getElementById(item.id))) continue;
      staticAlive.push(item);
    }
    const next = [...staticAlive, ...merged];
    // 指纹比对：内容没变就不 setState，掐断「重建→重渲染→Observer 回调→再重建」的自激循环。
    const sig = next.map((i) => i.id).join('|');
    if (sig === indexSigRef.current) return;
    indexSigRef.current = sig;
    setSearchIndex(next);
  }, [onlyModels, sub, t]);

  // 监听 DOM 变化 → 防抖重建索引（缺口 A 的修复主体）
  React.useEffect(() => {
    const root = panelRef.current;
    if (!root || !draftReady) return;
    const scheduleRebuild = () => {
      if (rebuildTimerRef.current !== null) window.clearTimeout(rebuildTimerRef.current);
      // 防抖 260ms：用户在一个输入框里连打 5 个字会产生 5 批 mutation，
      // 不防抖就会重建 5 次全量索引（每次都 querySelectorAll 上千个节点），明显卡顿。
      rebuildTimerRef.current = window.setTimeout(() => {
        rebuildTimerRef.current = null;
        buildDynamicIndex();
      }, 260);
    };
    const observer = new MutationObserver(scheduleRebuild);
    observerRef.current = observer;
    // **关键：只监听 childList，不监听 attributes。**
    // 索引构建过程本身会写 el.id（add() 里），若监听 attributes（含 attributeFilter:['id']），
    // 每次重建都会因为自己的写入再触发回调 → 无限重建循环（页面卡死）。
    // 条件区块的挂载/卸载一定是 childList 变化，所以只听 childList 既能覆盖全部条件分支，
    // 又天然排除了自身写 id 引起的回调 —— 这是本条最关键的技术点。
    // 另外 setSearchIndex 由指纹兜底，即使 childList 因 React 重渲染产生噪声也不会 setState。
    observer.observe(root, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      observerRef.current = null;
      if (rebuildTimerRef.current !== null) {
        window.clearTimeout(rebuildTimerRef.current);
        rebuildTimerRef.current = null;
      }
    };
  }, [lang, draftReady, onlyModels, buildDynamicIndex]);

  // 语言切换后静态条目的 i18n 文本会变，需立即重建一次（不等 Observer）
  React.useEffect(() => {
    if (!draftReady) return;
    buildDynamicIndex();
  }, [lang, draftReady, buildDynamicIndex]);
  // v3.0.44：3s 低频兜底重建——覆盖 MutationObserver 未捕获的样式/条件变化；
  // 指纹比对保证内容不变时不 setState，不会造成额外渲染或自激循环。
  React.useEffect(() => {
    if (!draftReady) return;
    const timer = window.setInterval(buildDynamicIndex, 3000);
    return () => window.clearInterval(timer);
  }, [draftReady, buildDynamicIndex]);
  // v3.0.44：dev 只读审计钩子，供 QA 脚本核对「空标题 0 / 死锚点 0 / 隐藏锚点 0 / 重复 id 0」
  React.useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as Window & { __nianyuSearchAudit?: () => {
      emptyLabel: string[]; missingAnchor: string[]; hiddenAnchor: string[]; duplicateIds: string[];
      index: { id: string; label: string; sub: string | null }[];
    } };
    w.__nianyuSearchAudit = () => {
      const emptyLabel: string[] = [];
      const missingAnchor: string[] = [];
      const hiddenAnchor: string[] = [];
      const duplicateIds: string[] = [];
      const seen = new Set<string>();
      const index = searchIndex.map((item) => {
        const label = t(item.key).trim();
        if (!label) emptyLabel.push(item.id);
        if (seen.has(item.id)) duplicateIds.push(item.id);
        seen.add(item.id);
        if (!item.sub) {
          const el = document.getElementById(item.id);
          if (!el) missingAnchor.push(item.id);
          else if (!isVisibleAnchor(el)) hiddenAnchor.push(item.id);
        }
        return { id: item.id, label, sub: item.sub ?? null };
      });
      return { emptyLabel, missingAnchor, hiddenAnchor, duplicateIds, index };
    };
    return () => { delete w.__nianyuSearchAudit; };
  }, [searchIndex, t]);
  // v2.3.107 修复：设置搜索此前**完全搜不到任何东西**（用户实测「什么都没用」）。
  // 根因：候选面板 SearchSuggest 收到的候选是 `{id,key,kw,sub}` 结构，**没有 `label` 字段**，
  // 而调用方**没有传 `getText`** —— 组件内部退化为「把候选对象本身当作 {label}」，
  // 于是每一项的可搜索文本都成了 `String({...})` = `"[object Object]"`，任何查询都 0 命中。
  //（同时父层还把结果预截断到 5 条，等于「先正确排完又丢掉、再交给面板用错的字段排一遍」。）
  // 修法：**把完整候选集交给 SearchSuggest，并显式传 getText** —— 排序/截断/滚动全部由
  // 唯一真源组件内部完成（符合「最多 5 行 + 滚动条看其余」的铁律）。

  // 按关键字（多词）高亮标题
  const renderSearchHL = (label: string, q: string): React.ReactNode => {
    const tokens = q.toLowerCase().trim().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return label;
    const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const re = new RegExp(`(${escaped.join('|')})`, 'gi');
    return label.split(re).map((part, i) =>
      tokens.includes(part.toLowerCase()) ? (
        <mark key={i} className="search-hl">{part}</mark>
      ) : (
        <span key={i}>{part}</span>
      )
    );
  };
  // v3.0.44：高级设置折叠态仅存组件会话状态，默认全折叠、不写盘、不读 draft.advSections。
  const setAdvOpen = (sectionId: string, open: boolean) => {
    setAdvOpenMap((m) => ({ ...m, [sectionId]: open }));
  };
  const toggleAdv = (sectionId: string) => {
    setAdvOpenMap((m) => ({ ...m, [sectionId]: m[sectionId] !== true }));
  };

  const goToSetting = (id: string, sub?: SettingSearchItem['sub']) => {
    // 滚动 + 高亮闪动。目标可能尚未挂载（刚切二级页、或条件区块正在重渲染），故交由 retry 轮询兜底。
    const jump = () => {
      const el = document.getElementById(id);
      if (!el) return false;
      // v2.3.102 需求 3：目标若位于某个「高级设置」折叠区内，**先自动展开**它，等展开动画播完再定位。
      // 折叠区**始终挂载**，故 el.closest('.advanced-section') 必命中 —— 动态索引生成的无静态条目 id
      // （如各滑块）也能被这层 DOM 就近查找覆盖，不会漏展开。
      const secEl = el.closest('.advanced-section') as HTMLElement | null;
      const sectionId = secEl?.getAttribute('data-section-id') || ADVANCED_ANCHORS[id] || '';
      const collapsed = secEl
        ? secEl.getAttribute('data-open') !== 'true'
        : !!sectionId && advOpenMap[sectionId] !== true;
      const reveal = () => {
        // v2.3.112 F6：跳转落点改为页面最上方（目标在可滚动内容末尾时浏览器会翻到最底部）
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        // v3.0.57：整块功能设置一起闪（分区标题锚点含标题 + 其后全部相关控件），
        // 而非只闪标题行；解析遇到 .settings-category / .advanced-body 等边界即停。
        flashElement(findSettingFlashBlocks(el));
      };
      if (collapsed && sectionId) {
        setAdvOpen(sectionId, true);
        // 展开是线性高度动画；必须等它播完再定位，否则（收起态高度为 0）scrollIntoView 会落到错误位置。
        // animMs(0.28) 与 CSS `.advanced-body { transition: grid-template-rows calc(0.28s * var(--anim-speed)) linear }` 严格配对。
        window.setTimeout(reveal, animMs(0.28) + 20);
      } else {
        reveal();
      }
      return true;
    };
    // v2.3.97（缺口 D）：retry 两个分支共用。主页面锚点并非恒定存在（条件渲染区块会随状态挂载/卸载），
    // 一次不中就静默失败 = 「点了没反应」。
    const startJump = () => {
      if (!jump()) {
        let tries = 0;
        const retry = () => {
          if (jump()) return;
          // 约 600ms（20ms/次）后放弃。
          if (++tries >= 30) {
            // 约 600ms 仍不可达：**必须给可见反馈**，并从候选集剔除该死候选（杜绝「点了没反应」反复出现）
            showToast(t('settings.searchTargetMissing'), { error: true });
            deadCandidateIdsRef.current.add(id);
            setSearchIndex((list) => list.filter((item) => !(item.id === id && item.sub === sub)));
            return;
          }
          window.setTimeout(retry, 20);
        };
        window.setTimeout(retry, 20);
      }
    };
    if (sub) {
      // v3.0.31：目标在二级页。先切页，**等子页挂载后**（双 rAF）再定位，
      // 绝不同步 jump 即将卸载的主页 DOM（否则闪动丢失/落到旧页面，形成幽灵候选）。
      // 双 rAF 与 retry 共用同一 startJump，避免双跳。
      setSub(sub);
      window.requestAnimationFrame(() => window.requestAnimationFrame(startJump));
    } else {
      startJump();
    }
    setShowSuggest(false);
    setSearchQ('');
  };

  // v3.0.22：日记空状态「去设置创建身份」——切到身份管理二级页，等锚点挂载后滚动并闪动高亮。
  // 不调用任何原生弹窗；tick 自增触发，重复点击也能重新高亮。
  useEffect(() => {
    if (!focusSelfRoleTick || focusSelfRoleTick <= 0 || modelsOnly) return;
    setSub('self');
    const timer = window.setTimeout(() => {
      const el = document.getElementById('self-role-manage');
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      // 同上：闪动整块功能设置项（标题 + 说明 + 控件）
      flashElement(findSettingFlashBlocks(el));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [focusSelfRoleTick, modelsOnly]);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      // 人物音色绑定已迁移到角色卡编辑器，这里只需为「默认音色」下拉拉一次全局音色列表。
      try {
        const voices = await api.listVoices();
        if (!cancelled) setVoiceOptions(voices || []);
      } catch {
        /* 忽略 */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // 模型名拉取相关 state：必须置于「加载中」提前 return 之前，否则 draft 由 null 变为有值时的
  // 二次渲染会多调用 hook，触发 Rules of Hooks 崩溃（生产环境表现为 Minified React error #301）
  const [asrModelList, setAsrModelList] = useState<string[]>([]);
  const [ttsModelList, setTtsModelList] = useState<string[]>([]);
  const [imgModelList, setImgModelList] = useState<string[]>([]);
  const [modelLoading, setModelLoading] = useState<{ asr?: boolean; tts?: boolean; img?: boolean }>({});
  // v3.0.60：以下 6 个 Hook 必须置于 `if (!draft)` 早返回之前，
  // 否则设置重载 draft 由有值变 null 时跳过 Hook，触发 React #321/#301 崩溃。
  const [summarizePromptLocal, setSummarizePromptLocal] = useState('');
  const [injectPromptLocal, setInjectPromptLocal] = useState('');
  useEffect(() => {
    setSummarizePromptLocal(draft?.memorySummarizePrompt ?? '');
  }, [draft?.memorySummarizePrompt]);
  useEffect(() => {
    setInjectPromptLocal(draft?.memoryInjectPrompt ?? '');
  }, [draft?.memoryInjectPrompt]);
  const [renameThemeId, setRenameThemeId] = useState<CustomSoundId | null>(null);
  const [renameText, setRenameText] = useState('');

  if (!draft) return <div className="panel">{t('common.loading')}</div>;

  const loc = localeOf(lang);
  // T05：兼容/本地提供方显示名走 i18n（types.ts 的 label 仅作兜底，已改英文），与模型编辑器下拉同口径。
  const providerLabel = (p: string) => {
    if (p === 'anthropic-compatible') return t('model.providerAnthropicComp');
    if (p === 'openai-compatible') return t('model.providerOaiComp');
    if (p === 'local') return t('model.providerLocal');
    return PROVIDER_DEFAULTS[p as keyof typeof PROVIDER_DEFAULTS]?.label || p;
  };

  // ===== 模型管理页搜索：匹配 名称 / 模型 ID / 提供方 / 标签 / 分组名 / BaseURL =====
  // v2.3.107：改为把**完整模型列表**交给 SearchSuggest，由它内部排序/截断（与设置搜索同口径）。
  // 必须显式提供 getText —— 模型对象没有 label 字段，不传会导致面板 0 命中（与设置搜索同一根因）。
  const modelText = (m: (typeof draft.models)[number]) => {
    const groups = draft?.modelGroups || [];
    return {
      label: m.name,
      keywords: [
        m.model,
        providerLabel(m.provider),
        ...(m.tags || []),
        ...(m.groupIds || []).map((gid) => groups.find((g) => g.id === gid)?.name || '').filter(Boolean),
        m.baseUrl || '',
      ].filter(Boolean) as string[],
    };
  };
  // 点击搜索结果：滚动到对应模型卡片并高亮闪动。
  // v2.3.102 需求 4：统一走 flashElement（1s×5 = 5000ms，与 .model-flash 的 flashPulse 严格配对）；
  // 旧实现写死 3200ms，与 CSS 动画时长不一致，会导致类残留 / 提前移除。
  const goToModel = (id: string) => {
    setModelSearchQ('');
    const el = document.getElementById(`model-card-${id}`);
    if (el) {
      // v2.3.112 F6：跳转落点改为页面最上方（目标在可滚动内容末尾时浏览器会翻到最底部）
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      flashElement(el, 'model-flash');
    }
  };

  // 所有改动即时落盘并广播到其他窗口，与全页一致；不再依赖底部「保存」按钮
  const patch = (p: Partial<AppSettings>) => {
    setDraft((d) => ({ ...(d as AppSettings), ...p }));
    api.saveSettings(p).then(reloadSettings);
  };

  // ===== 高级动画控制：三档（全开 / 全关 / 自定义，v2.3.92）=====
  // 三档互斥，档位真源是 `draft.animMode`；旧的 enableAnimations / animControlMode
  // 在每次 patch 时一并同步写入，纯粹为了兼容旧版回滚与其它仍读旧字段的代码。
  // 只有「自定义」档才需要逐组开关 —— 其余两档下分组开关本就不起作用，直接整块隐藏。
  const animMode: AnimMode = getAnimMode(draft);
  const animCustom = animMode === 'custom';
  const setAnimMode = (mode: AnimMode) => {
    patch({
      animMode: mode,
      // 兼容字段同步：all-off ⇔ enableAnimations=false；custom ⇔ animControlMode='single'
      enableAnimations: mode !== 'all-off',
      animControlMode: mode === 'custom' ? 'single' : 'master',
    });
  };
  const toggleAnimGroup = (groupId: string) => {
    const cur = draft?.animGroups?.[groupId] !== false;
    patch({
      animMode: 'custom',
      animControlMode: 'single',
      animGroups: { ...(draft?.animGroups || {}), [groupId]: !cur },
    });
  };

  // ===== v3.0.60：向量模型设置（本地+云端）=====
  const toggleVectorModel = async (id: string, enabled: boolean) => {
    await api.toggleVectorModel(id, enabled);
    setDraft((d) => {
      const nd = d as AppSettings;
      nd.vectorModels = (nd.vectorModels || []).map((m) => (m.id === id ? { ...m, enabled } : m));
      return nd;
    });
    reloadSettings();
  };
  const setActiveVectorModel = async (id: string) => {
    await api.saveVectorModels({
      vectorModels: (draft?.vectorModels || []).map((m) => ({ ...m })),
      activeVectorModelId: id,
    });
    setDraft((d) => { const nd = d as AppSettings; nd.activeVectorModelId = id; return nd; });
    reloadSettings();
  };
  const addVectorModel = async () => {
    const name = vectorNewName.trim();
    if (!name) return;
    const vm: VectorModelConfig = {
      id: `vm_${Date.now().toString(36)}`,
      name,
      type: vectorNewType,
      provider: vectorNewType === 'cloud' ? 'openai-compatible' : 'onnx-transformers',
      model: '',
      enabled: true,
    };
    const next = [...(draft?.vectorModels || []), vm];
    await api.saveVectorModels({ vectorModels: next, activeVectorModelId: draft?.activeVectorModelId });
    setDraft((d) => { const nd = d as AppSettings; nd.vectorModels = next; return nd; });
    setVectorNewName('');
    if (vectorNameRef.current) vectorNameRef.current.focus();
    reloadSettings();
  };

  // ===== 桌宠动画细调（v3.0.3）=====
  // 参数来自共享真源 readCharacterAnimParams（与角色窗同一份 ⇒ 钳制口径一致）。
  const charAnim = readCharacterAnimParams(draft);
  // 「桌面角色动画」分组被关时，细调值不生效 —— 置灰 + 说明（HC-7 不静默失效）。
  const charGroupOff = draft?.animGroups?.character === false;

  // ===== 分组独立速度（v2.3.98）：仅在自定义档的分组列表里使用 =====
  // 与全局速度同构，但按分组：缺省（未写任何覆盖）=「跟随全局」；预设档 = 固定倍率；
  // 自定义档 = 以秒数换算倍率（复用 animSpeedFromSeconds 同一公式）。
  // 三态真源：animGroupSpeedCustom[id]（是否用自定义秒数）/ animGroupSpeedPresets[id]（倍率）。
  type GroupSpeedState =
    | { kind: 'follow' }
    | { kind: 'preset'; speed: number }
    | { kind: 'custom'; secs: number };
  const groupSpeedState = (groupId: string): GroupSpeedState => {
    if (draft?.animGroupSpeedCustom?.[groupId] === true) {
      return { kind: 'custom', secs: clampAnimSpeedSeconds(draft?.animGroupSpeedSecs?.[groupId]) };
    }
    const preset = draft?.animGroupSpeedPresets?.[groupId];
    if (typeof preset === 'number' && Number.isFinite(preset)) {
      return { kind: 'preset', speed: clampAnimSpeed(preset) };
    }
    return { kind: 'follow' };
  };
  // 保存方式与 toggleAnimGroup 一致：整对象覆盖 + patch（保持三个 map 字段彼此同步）
  const setGroupSpeed = (
    groupId: string,
    opt: { preset?: number; customSecs?: number; reset?: true }
  ) => {
    const presets = { ...(draft?.animGroupSpeedPresets || {}) };
    const customs = { ...(draft?.animGroupSpeedCustom || {}) };
    const secs = { ...(draft?.animGroupSpeedSecs || {}) };
    if (opt.reset) {
      delete presets[groupId];
      delete customs[groupId];
      delete secs[groupId];
    } else if (opt.customSecs != null) {
      customs[groupId] = true;
      secs[groupId] = clampAnimSpeedSeconds(opt.customSecs);
    } else if (opt.preset != null) {
      customs[groupId] = false;
      presets[groupId] = clampAnimSpeed(opt.preset);
    }
    patch({ animGroupSpeedPresets: presets, animGroupSpeedCustom: customs, animGroupSpeedSecs: secs });
  };
  // 供三档选择器下方的说明文字使用（纯展示，不参与门控）
  const animModeHintKey: 'animCtl.modeAllOnHint' | 'animCtl.modeAllOffHint' | 'animCtl.modeCustomHint' =
    animMode === 'all-on'
      ? 'animCtl.modeAllOnHint'
      : animMode === 'all-off'
        ? 'animCtl.modeAllOffHint'
        : 'animCtl.modeCustomHint';

  // ===== 界面动效速度（v2.3.97）=====
  // 与 animMode **正交**：档位管「动不动」，速度管「动不动得快慢」。
  // 选中态真源是 `draft.animSpeedPreset`（'preset' | 'custom'）而非数值本身 ——
  // 否则用户选了 1.25× 而数值被 clamp 成 1 时，radio 会跳回 1×，界面与实际值不一致。
  const animSpeedPreset: 'preset' | 'custom' = draft?.animSpeedPreset === 'custom' ? 'custom' : 'preset';
  const animSpeedValue = getAnimSpeed(draft); // 归一化后的真实倍率（写入 CSS 变量的就是它）
  const animSpeedCustomSec = clampAnimSpeedSeconds(draft?.animSpeedSeconds);
  /** 全关档下速度无意义（什么都不动），故禁用该控件并给出说明 —— 避免用户以为调了有用 */
  const animSpeedDisabled = animMode === 'all-off';

  /** 选一个预设档：写入倍率本身并清掉 custom 标记（秒数保留，下次切回自定义时用户输入还在） */
  const setAnimSpeedPreset = (speed: number) => {
    patch({ animSpeedPreset: 'preset', animSpeed: clampAnimSpeed(speed) });
  };
  /** 选自定义档：以输入的秒数为「单个弹窗的标准时长」换算倍率 */
  const setAnimSpeedCustom = (sec: number) => {
    patch({
      animSpeedPreset: 'custom',
      animSpeedSeconds: clampAnimSpeedSeconds(sec),
      animSpeed: animSpeedFromSeconds(sec),
    });
  };

  // ===== 记忆提示词（v2.3.36）：本地草稿 + 失焦落盘 =====
  // textarea 不逐字符即时保存（避免长文本输入时频繁写盘/重载导致卡顿与光标跳动），失焦时一次性 patch。
  // 清空保护：失焦时若为纯空白，自动填回出厂默认并提示，保证运行时两提示词恒非空。
  const saveMemoryPrompt = (key: 'memorySummarizePrompt' | 'memoryInjectPrompt', value: string) => {
    const empty = !value.trim();
    const filled = empty
      ? (key === 'memorySummarizePrompt' ? DEFAULT_MEMORY_SUMMARIZE_PROMPT : DEFAULT_MEMORY_INJECT_PROMPT)
      : value;
    if (key === 'memorySummarizePrompt') setSummarizePromptLocal(filled);
    else setInjectPromptLocal(filled);
    if (empty) showToast(t('settings.memoryPromptsResetToDefault'), { duration: 2500 });
    patch({ [key]: filled } as Partial<AppSettings>);
  };
  // 随机触发范围保存：钳制 1~86400 秒（1 秒 ~ 24 小时，边界为硬编码），并保证 min <= max
  const saveRandomRange = (rawMin: number, rawMax: number) => {
    const clamp = (v: number) => Math.max(1, Math.min(86400, Math.round(v)));
    let min = clamp(rawMin);
    let max = clamp(rawMax);
    if (min > max) { const t = min; min = max; max = t; }
    patch({ idleRandomMinSec: min, idleRandomMaxSec: max });
  };
  const voice = { ...DEFAULT_SETTINGS.voice, ...(draft.voice || {}) };
  const imageGen = { ...DEFAULT_SETTINGS.imageGen, ...(draft.imageGen || {}) } as ImageGenSettings;
  const mini = { ...DEFAULT_SETTINGS.miniWindow, ...(draft.miniWindow || {}) };
  const sound = { ...DEFAULT_SETTINGS.sound, ...(draft.sound || {}) };
  const floating =
    draft.floatingBall || { enabled: true, x: 0, y: 0, alwaysOnTop: true, autoHideInFullscreen: true };
  // V3 桌面角色运行时（窗口位置/置顶/穿透锁定/当前角色）——只在本页读写，实际生效在主进程角色窗
  const dcRuntime = {
    enabled: false,
    x: 0,
    y: 0,
    alwaysOnTop: true,
    passThroughLocked: false,
    activeId: '',
    ...(DEFAULT_SETTINGS.characterRuntime || {}),
    ...(draft.characterRuntime || {}),
  };
  // 语音 / 生图 / 小窗 此前只改本地 draft，必须点底部「保存」才生效，与其他即时保存的开关不一致，
  // 容易让用户误以为设置没生效。改为与全页一致：改动即时落盘并触发 reloadSettings。
  const patchVoice = (p: Partial<typeof voice>) => {
    const next = { ...voice, ...p };
    patch({ voice: next });
    api.saveSettings({ voice: next }).then(reloadSettings);
  };
  const patchImageGen = (p: Partial<typeof imageGen>) => {
    const next = { ...imageGen, ...p } as ImageGenSettings;
    patch({ imageGen: next });
    api.saveSettings({ imageGen: next }).then(reloadSettings);
  };
  const videoGen = { ...DEFAULT_SETTINGS.videoGen, ...(draft.videoGen || {}) } as VideoGenSettings;
  const patchVideoGen = (p: Partial<typeof videoGen>) => {
    const next = { ...videoGen, ...p } as VideoGenSettings;
    patch({ videoGen: next });
    api.saveSettings({ videoGen: next }).then(reloadSettings);
  };
  // ===== v2.3.94 需求 7：四类服务的多API 配置写入器 =====
  // 统一口径：编辑器只吐 { configs, activeId }，这里负责落盘到各自的settings 子对象。
  // **不需要**在此处同步写扁平字段（ttsBaseUrl / baseUrl 等）—— 主进程每次 saveSettings
  // 都会调 syncActiveMediaConfigs() 把当前启用项回写扁平字段（见 electron/db.ts），
  // 后端调用点仍读扁平字段，故整条链路自动打通。
  const patchTtsConfigs = (next: { configs: MediaApiConfig[]; activeId: string }) =>
    patchVoice({ ttsConfigs: next.configs, activeTtsId: next.activeId });
  const patchAsrConfigs = (next: { configs: MediaApiConfig[]; activeId: string }) =>
    patchVoice({ asrConfigs: next.configs, activeAsrId: next.activeId });
  const patchImageConfigs = (next: { configs: MediaApiConfig[]; activeId: string }) =>
    patchImageGen({ imageConfigs: next.configs, activeImageId: next.activeId });
  const patchVideoConfigs = (next: { configs: MediaApiConfig[]; activeId: string }) =>
    patchVideoGen({ videoConfigs: next.configs, activeVideoId: next.activeId });

  // 四类服务当前要展示的多配置列表。
  // resolveMediaConfigs 负责「数组为空但扁平字段有值」的兜底（老配置迁移前 / 只填过扁平字段），
  // 避免用户看到空列表以为自己的配置丢了。
  const ttsConfigs = resolveMediaConfigs(
    voice.ttsConfigs,
    { provider: 'openai-compatible', baseUrl: voice.ttsBaseUrl, apiKey: voice.ttsApiKey, model: voice.ttsModel, voice: voice.ttsVoice },
    voice.activeTtsId
  );
  const asrConfigs = resolveMediaConfigs(
    voice.asrConfigs,
    { provider: 'custom', baseUrl: voice.asrBaseUrl, apiKey: voice.asrApiKey, model: voice.asrModel },
    voice.activeAsrId
  );
  const imageConfigs = resolveMediaConfigs(
    imageGen.imageConfigs,
    { provider: 'custom', baseUrl: imageGen.baseUrl, apiKey: imageGen.apiKey, model: imageGen.model, size: imageGen.size },
    imageGen.activeImageId
  );
  const videoConfigs = resolveMediaConfigs(
    videoGen.videoConfigs,
    {
      provider: 'custom',
      baseUrl: videoGen.baseUrl,
      apiKey: videoGen.apiKey,
      model: videoGen.model,
      size: videoGen.size,
      duration: Number(videoGen.duration) || undefined,
    },
    videoGen.activeVideoId
  );
  /** TTS 是否已具备可用端点（决定「自动播报」等开关是否可勾） */
  const activeTtsReady = !!(voice.ttsBaseUrl || '').trim();
  const patchMini = (p: Partial<typeof mini>) => {
    const next = { ...mini, ...p };
    patch({ miniWindow: next });
    api.saveSettings({ miniWindow: next }).then(reloadSettings);
  };
  /** v3.0.44：音效设置统一落盘口径——传完整 sound 对象并立刻失效 sound.ts 缓存，
   *  避免连续读旧闭包 sound 互相覆盖（db.saveSettings 对 sound 是整体替换）。 */
  const saveSound = (next: typeof sound) => {
    patch({ sound: next });
    api.saveSettings({ sound: next }).then(reloadSettings);
    invalidateSoundCache();
  };

  // 生图 / TTS / ASR 模型名拉取：复用 OpenAI 兼容 /models，按类型关键字过滤后填入 ComboBox 建议列表
  // （v2.3.39 起由原生 datalist 改为可滚动组合框），用户既能从下拉选也能手填。
  // 过滤为空时回退全部列表，避免第三方平台命名不标准时漏掉可用模型。
  const filterModelsByKind = (list: string[], kind: 'asr' | 'tts' | 'img'): string[] => {
    const test = (id: string) => {
      const s = id.toLowerCase();
      if (kind === 'asr') return /whisper|transcrib|audio/.test(s);
      if (kind === 'tts') return /tts|speech/.test(s);
      return /dall-e|image/.test(s);
    };
    const filtered = list.filter(test);
    return filtered.length ? filtered : list;
  };

  const refreshModelList = async (kind: 'asr' | 'tts' | 'img', baseUrl: string, apiKey: string) => {
    if (!baseUrl) {
      showToast(t('settings.baseUrlRequired'));
      return;
    }
    setModelLoading((p) => ({ ...p, [kind]: true }));
    try {
      const list = await api.listModels({ baseUrl, apiKey } as any);
      const filtered = filterModelsByKind(list, kind);
      if (kind === 'asr') setAsrModelList(filtered);
      else if (kind === 'tts') setTtsModelList(filtered);
      else setImgModelList(filtered);
      if (list.length === 0) showToast(t('model.listEmpty'));
      else showToast(t('model.refreshed', { count: filtered.length }));
    } catch (e: any) {
      showToast(t('model.listFail', { msg: e?.message || String(e) }));
    } finally {
      setModelLoading((p) => ({ ...p, [kind]: false }));
    }
  };


  // ===== v3.0.44：音效主题管理（轻吟 + 自定义主题）=====
  const soundTheme: SoundThemeId = sound.theme || 'user';
  const soundThemes: SoundThemeConfig[] = sound.themes || [];

  const newThemeId = (): CustomSoundId =>
    `ct-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}` as CustomSoundId;
  const nextThemeName = (): string => {
    const used = new Set(soundThemes.map((x) => x.name));
    let n = soundThemes.length + 1;
    while (used.has(t('settings.soundThemeMy', { n }))) n++;
    return t('settings.soundThemeMy', { n });
  };
  const notifySilentPreview = (ok: boolean) => {
    if (!ok) showToast(t('settings.soundThemePreviewSilent'), { duration: 2000 });
  };

  const switchTheme = (id: SoundThemeId) => {
    saveSound({ ...sound, theme: id });
    void previewThemeSound(id).then(notifySilentPreview);
  };
  const createEmptyTheme = () => {
    const cfg: SoundThemeConfig = {
      id: newThemeId(),
      name: nextThemeName(),
      base: null,
      files: {},
      createdAt: Date.now(),
    };
    saveSound({ ...sound, theme: cfg.id, themes: [...soundThemes, cfg] });
    showToast(t('settings.soundThemePreviewSilent'), { duration: 2000 });
  };
  const renameTheme = (id: CustomSoundId, name: string) => {
    const trimmed = name.trim().slice(0, 24);
    if (!trimmed) return;
    saveSound({
      ...sound,
      themes: soundThemes.map((x) => (x.id === id ? { ...x, name: trimmed } : x)),
    });
    setRenameThemeId(null);
  };
  const deleteTheme = async (id: CustomSoundId) => {
    const cfg = soundThemes.find((x) => x.id === id);
    if (!cfg) return;
    const ok = await api.showConfirm!(t('settings.soundThemeDeleteConfirm', { name: cfg.name }));
    if (!ok) return;
    saveSound({
      ...sound,
      theme: soundTheme === id ? 'user' : soundTheme,
      themes: soundThemes.filter((x) => x.id !== id),
    });
    if (renameThemeId === id) setRenameThemeId(null);
  };

  /** 在「轻吟」下导入/重置 → 自动克隆 base:'user' 自定义主题并切为当前；绝不写 sound.custom */
  const ensureWritableTheme = (): { next: typeof sound; themeId: CustomSoundId } => {
    if (soundTheme !== 'user' && soundThemes.some((x) => x.id === soundTheme)) {
      return { next: sound, themeId: soundTheme as CustomSoundId };
    }
    const cfg: SoundThemeConfig = {
      id: newThemeId(),
      name: nextThemeName(),
      base: 'user',
      files: {},
      createdAt: Date.now(),
    };
    return { next: { ...sound, theme: cfg.id, themes: [...soundThemes, cfg] }, themeId: cfg.id };
  };

  // 自定义音效：按 `theme:${themeId}:${type}` 命名隔离，main.ts 现有 sanitize 会把 ':' 换成 '_'
  const pickSound = async (type: SoundType) => {
    const src = await api.pickAudioFile();
    if (!src) return;
    const { next, themeId } = ensureWritableTheme();
    const fname = await api.setCustomSound({ key: `theme:${themeId}:${type}`, srcPath: src });
    if (!fname) {
      showToast(t('common.failed'));
      return;
    }
    const themes = (next.themes || []).map((cfg) =>
      cfg.id === themeId ? { ...cfg, files: { ...cfg.files, [type]: fname } } : cfg
    );
    saveSound({ ...next, themes });
  };
  const resetSound = async (type: SoundType) => {
    const { next, themeId } = ensureWritableTheme();
    const themes = (next.themes || []).map((cfg) => {
      if (cfg.id !== themeId) return cfg;
      const files = { ...cfg.files };
      delete files[type];
      return { ...cfg, files };
    });
    saveSound({ ...next, themes });
  };
  const previewSoundType = async (type: SoundType) => {
    notifySilentPreview(await previewSound(type));
  };
  const rowStatusText = (type: SoundType): string => {
    if (soundTheme === 'user') return t(SOUND_THEME_LABEL_KEYS.user);
    const cfg = soundThemes.find((x) => x.id === soundTheme);
    if (!cfg) return t('settings.soundThemeSilent');
    const file = cfg.files[type];
    if (file) return file;
    return cfg.base === 'user' ? t('settings.soundThemeInheritUser') : t('settings.soundThemeSilent');
  };
  const resetRowDisabled = (type: SoundType): boolean => {
    if (soundTheme === 'user') return true;
    const cfg = soundThemes.find((x) => x.id === soundTheme);
    return !cfg?.files?.[type];
  };

  // 一键恢复初始设置：弹出选择框，让用户决定保留或清空 API Key 与模型
  const doReset = async (keepKeys: boolean) => {
    setResetOpen(false);
    try {
      // 完全重置（keepKeys=false）时，先清除所有聊天/角色/群组等 store 数据，再重置设置
      if (!keepKeys) {
        await api.deleteAllData();
      }
      const s = await api.resetSettings(keepKeys);
      setDraft(s);
      await reloadSettings();
      // 若重置后的语言与当前不同，热更新界面语言
      if (s.lang !== lang) setLang(s.lang);
      showToast(t('settings.resetDone'));
    } catch (e: any) {
      showToast(t('settings.resetFailed', { err: e?.message || String(e) }), { error: true });
    }
  };

  const doDeleteAll = async () => {
    setDeleteAllOpen(false);
    try {
      await api.deleteAllData();
      await reloadSettings();
      window.location.reload();
    } catch (e: any) {
      showToast(t('settings.resetFailed', { err: e?.message || String(e) }), { error: true });
    }
  };


  const persistModels = (next: ModelConfig[]) => {
    if (draft) api.saveSettings({ ...draft, models: next }).then(reloadSettings);
  };

  const onModelSave = (cfg: ModelConfig) => {
    const cur = draft?.models || [];
    const exists = cur.find((m) => m.id === cfg.id);
    const next = exists ? cur.map((m) => (m.id === cfg.id ? cfg : m)) : [...cur, cfg];
    setDraft((d) => (d ? { ...d, models: next } : d));
    persistModels(next);
    setEditorOpen(false);
  };

  const onModelDelete = async (id: string) => {
    if (!(await api.showConfirm!(t('settings.confirmDeleteModel')))) return;
    const next = (draft?.models || []).filter((m) => m.id !== id);
    // 若删除的是默认模型，同时清空默认值；是识图模型则同步清除识图设置（v2.3.51）
    const nextDefault = draft?.defaultModel === id ? '' : draft?.defaultModel || '';
    const nextVision = draft?.visionModelId === id ? '' : draft?.visionModelId || '';
    setDraft((d) => (d ? { ...d, models: next, defaultModel: nextDefault, visionModelId: nextVision } : d));
    if (draft) api.saveSettings({ ...draft, models: next, defaultModel: nextDefault, visionModelId: nextVision }).then(reloadSettings);
    // 删除后归还焦点到聊天输入框，避免原生确认框关闭导致的输入框锁死
    window.dispatchEvent(new CustomEvent('nianyu:restore-focus'));
  };

  // 复制模型配置：克隆全部字段，生成新 ID 并加「副本」后缀
  const onModelCopy = (m: ModelConfig) => {
    const copy: ModelConfig = {
      ...m,
      id: crypto.randomUUID(),
      name: `${m.name}${t('contacts.copySuffix')}`,
    };
    const next = [...(draft?.models || []), copy];
    setDraft((d) => (d ? { ...d, models: next } : d));
    persistModels(next);
  };

  // ===== 模型分组管理（全局实体，可被多模型引用）=====
  const addGroup = () => {
    const groups = draft?.modelGroups || [];
    if (groups.length >= MODEL_GROUP_MAX) {
      showToast(t('settings.groupLimitReached', { n: MODEL_GROUP_MAX }), { error: true });
      return;
    }
    // 名称去重：从「分组 1」递增，跳过已存在的同名项
    let idx = 1;
    let name = `分组 ${idx}`;
    while (groups.some((g) => g.name === name)) {
      idx += 1;
      name = `分组 ${idx}`;
    }
    const color = MODEL_GROUP_COLORS[groups.length % MODEL_GROUP_COLORS.length];
    const next = [...groups, { id: crypto.randomUUID(), name, color }];
    patch({ modelGroups: next });
  };
  const renameGroup = (id: string, rawName: string) => {
    const name = rawName.trim();
    if (!name) {
      showToast(t('settings.groupNameEmpty'), { error: true });
      return;
    }
    if (name.length > MODEL_GROUP_NAME_MAX) {
      showToast(t('settings.groupNameTooLong', { n: MODEL_GROUP_NAME_MAX }), { error: true });
      return;
    }
    const groups = draft?.modelGroups || [];
    if (groups.some((g) => g.id !== id && g.name === name)) {
      showToast(t('settings.groupNameExists'), { error: true });
      return;
    }
    patch({ modelGroups: groups.map((g) => (g.id === id ? { ...g, name } : g)) });
  };
  const recolorGroup = (id: string, color: string) => {
    const groups = draft?.modelGroups || [];
    patch({ modelGroups: groups.map((g) => (g.id === id ? { ...g, color } : g)) });
  };
  const deleteGroup = async (id: string) => {
    const groups = draft?.modelGroups || [];
    const target = groups.find((g) => g.id === id);
    if (!target) return;
    if (!(await api.showConfirm!(t('settings.groupDeleteConfirm', { name: target.name })))) return;
    const nextGroups = groups.filter((g) => g.id !== id);
    // 孤儿清理：从所有模型的 groupIds 中移除该分组 id
    const nextModels = (draft?.models || []).map((m) =>
      (m.groupIds || []).includes(id) ? { ...m, groupIds: (m.groupIds || []).filter((x) => x !== id) } : m
    );
    setDraft((d) => (d ? { ...d, modelGroups: nextGroups, models: nextModels } : d));
    if (draft) api.saveSettings({ ...draft, modelGroups: nextGroups, models: nextModels }).then(reloadSettings);
    window.dispatchEvent(new CustomEvent('nianyu:restore-focus'));
  };

  const toggleDefault = (id: string) => {
    const nextDefault = draft?.defaultModel === id ? '' : id;
    setDraft((d) => (d ? { ...d, defaultModel: nextDefault } : d));
    if (draft) api.saveSettings({ ...draft, defaultModel: nextDefault }).then(reloadSettings);
    showToast(t('settings.defaultSet'));
  };

  const backup = async () => {
    setBusy(true);
    setStatus(t('settings.backupPick'));
    const dest = await api.pickBackupTarget();
    if (!dest) {
      setBusy(false);
      setStatus('');
      return;
    }
    try {
      // v3.0.67：按当前选择的格式创建（v3 便捷免口令 / v2 安全口令）；v2 口令仅随返回值交给 Host 一次性展示
      const mode = draft?.backupFormat === 'v2' ? 'v2' : 'v3';
      const result = await api.createPortableBackup(dest, mode);
      await reloadSettings();
      setStatus(t(result.passphrase ? 'settings.backupDone' : 'settings.backupDoneV3', { dest: result.path }));
      backupBus.showCreated(result);
    } catch (e: any) {
      setStatus(t('settings.backupFailed', { err: e?.message || String(e) }));
    } finally {
      setBusy(false);
    }
  };

  // v3.0.18 旧 v1 转换通道保持可达（既有兼容闸门与极端旧格式兜底）；默认入口走 v3.0.31 真解析 v2。
  const convertLegacyV1Fallback = async (zip: string): Promise<string> => api.convertLegacyBackup(zip);
  void convertLegacyV1Fallback;

  // v3.0.31：旧 ZIP 真解析 → 独立 v2 新文件；原包字节 / mtime 不变，口令只展示一次。
  const convertLegacy = async () => {
    setBusy(true);
    setStatus(t('settings.legacyConvertDesc'));
    const zip = await api.pickRestoreFile();
    if (!zip) {
      setBusy(false);
      setStatus('');
      return;
    }
    try {
      const result = await api.convertLegacyToV2(zip);
      setConvertedPath(result.path);
      backupBus.showCreated(result);
      setStatus(t('settings.legacyConvertDone', { path: result.path, n: result.report.skipped.length }));
    } catch (e: any) {
      showToast(t('settings.legacyConvertFailed', { err: e?.message || String(e) }), { error: true });
      setStatus('');
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    setBusy(true);
    setStatus(t('settings.restorePick'));
    const zip = await api.pickRestoreFile();
    if (!zip) {
      setBusy(false);
      setStatus('');
      return;
    }
    // v3.0.19：三态分流 / 高版本告警 / 二次确认统一由 BackupRestoreHost 处理，
    // 设置页与拖拽共用同一条口令体验（v2 弹自绘口令框；v1/zip 走旧通道）。
    setStatus('');
    backupBus.requestRestore({ path: zip, source: 'settings' });
    setBusy(false);
  };

  // v3.0.67：备份格式互转 —— 选源文件 → 目标 v2/v3。
  // v3→v2 免输入直接出结果（新口令弹窗）；v2→v3 需先在弹层输入源口令；旧 ZIP 由主进程真解析转换。
  const convertFormat = async (target: 'v2' | 'v3'): Promise<void> => {
    setBusy(true);
    try {
      const src = await api.pickRestoreFile();
      if (!src) return;
      const info = await api.peekBackupInfo(src);
      if (info.kind === target) {
        showToast(t('settings.backupConvertSame'), { error: true });
        return;
      }
      if (info.kind === 'v2') {
        // 需要源口令解密后才能改头 → 弹口令输入框
        setConvSrc(src);
        setConvTarget(target);
        setConvPassErr('');
        setConvPassOpen(true);
        return;
      }
      const res = await api.convertBackupFormat(src, target, '');
      setStatus(t(res.passphrase ? 'settings.backupConvertDoneV2' : 'settings.backupConvertDoneV3', { path: res.path }));
      backupBus.showCreated(res);
    } catch (e: any) {
      showToast(t('settings.backupConvertFailed', { err: e?.message || String(e) }), { error: true });
    } finally {
      setBusy(false);
    }
  };

  const submitConvertPass = async (pass: string): Promise<void> => {
    if (!convSrc || convBusy) return;
    setConvBusy(true);
    setConvPassErr('');
    try {
      const res = await api.convertBackupFormat(convSrc, convTarget, pass);
      setConvPassOpen(false);
      setConvSrc('');
      setStatus(t(res.passphrase ? 'settings.backupConvertDoneV2' : 'settings.backupConvertDoneV3', { path: res.path }));
      backupBus.showCreated(res);
    } catch (e: any) {
      const msg = String(e?.message || e || '');
      setConvPassErr(msg.includes('E_BAD_PASSPHRASE') ? t('settings.restorePassWrong') : t('settings.restoreFailed', { err: msg }));
    } finally {
      setConvBusy(false);
    }
  };

  // 选择默认备份目录
  const chooseBackupDir = async () => {
    const dir = await api.pickBackupDir();
    if (!dir) return;
    patch({ backupDir: dir });
    await api.saveSettings({ backupDir: dir });
    await reloadSettings();
    setStatus(t('settings.backupDirSet', { dir }));
  };

  const clearBackupDir = async () => {
    patch({ backupDir: '' });
    await api.saveSettings({ backupDir: '' });
    await reloadSettings();
  };

  // ===== 我的角色卡（自我身份）=====
  const persistSelf = (p: { selfRoles: SelfRole[]; currentSelfRoleId: string }) => {
    if (draft) api.saveSettings({ ...draft, selfRoles: p.selfRoles, currentSelfRoleId: p.currentSelfRoleId }).then(reloadSettings);
  };

  // 一键导出备份到默认目录
  const exportBackup = async () => {
    setBusy(true);
    try {
      const mode = draft?.backupFormat === 'v2' ? 'v2' : 'v3';
      const result = await api.exportPortable(mode);
      await reloadSettings();
      setStatus(t(result.passphrase ? 'settings.backupDone' : 'settings.backupDoneV3', { dest: result.path }));
      backupBus.showCreated(result);
    } catch (e: any) {
      setStatus(t('settings.exportFailed', { err: e?.message || String(e) }));
    } finally {
      setBusy(false);
    }
  };

  // 应用数据保存路径：选择自定义目录（主进程迁移数据后延迟重启以加载新目录）
  const pickDataPath = async () => {
    const dir = await api.pickDataDir();
    if (!dir) return;
    setDataPathBusy(true);
    try {
      const res = await api.setDataPath(dir);
      if (!res.ok) showToast(t('common.failed') + (res.error ? `: ${res.error}` : ''), { error: true });
      else api.getDataPath().then(setDataPathInfo).catch(() => {});
    } catch (e: any) {
      showToast(t('common.failed') + `: ${e?.message || String(e)}`, { error: true });
    } finally {
      setDataPathBusy(false);
    }
  };
  // 恢复默认数据目录（迁移回「文档/念语数据」后重启）
  const resetDataPath = async () => {
    setDataPathBusy(true);
    try {
      const res = await api.setDataPath('');
      if (!res.ok) showToast(t('common.failed') + (res.error ? `: ${res.error}` : ''), { error: true });
      else api.getDataPath().then(setDataPathInfo).catch(() => {});
    } catch (e: any) {
      showToast(t('common.failed') + `: ${e?.message || String(e)}`, { error: true });
    } finally {
      setDataPathBusy(false);
    }
  };
  // 打开错误日志面板
  const openErrorLog = async () => {
    try {
      const list = await api.getErrorLog();
      setErrorLog(list);
      setErrorLogOpen(true);
    } catch {
      /* 忽略 */
    }
  };
  const clearErrorLogAll = async () => {
    try {
      await api.clearErrorLog();
      setErrorLog([]);
      showToast(t('common.done'));
    } catch {
      /* 忽略 */
    }
  };
  const errorCategoryLabel = (c: 'functional' | 'model' | 'other'): string =>
    c === 'functional' ? t('settings.errorFunctional') : c === 'model' ? t('settings.errorModel') : t('settings.errorOther');

  // v3.0.28：按诊断分类统计错误日志（只统计有诊断类别的记录）。
  const diagnosisStats = errorLog.reduce<Record<string, number>>((acc, e) => {
    if (e.diagnosisKind) acc[e.diagnosisKind] = (acc[e.diagnosisKind] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="main-pane">
      <div className="list-header">
        <span>
          {sub === 'font'
            ? t('settings.font')
            : sub === 'self'
              ? t('self.title')
              : onlyModels
                ? t('nav.models')
                : t('settings.title')}
        </span>
        {/* 二级页（字体/角色卡/模型管理）返回按钮：固定在页面名称正右边，不随内容滚动 */}
        {(sub === 'font' || sub === 'self' || onlyModels) && (
          <button
            type="button"
            className="btn-ghost"
            style={{ marginLeft: 10, flex: '0 0 auto', padding: '6px 12px', fontSize: 13, whiteSpace: 'nowrap' }}
            onClick={() => setSub('main')}
          >
            ← {t('settings.back')}
          </button>
        )}
        {!onlyModels && sub === 'main' && (
          <div className="settings-header-search">
            {/* 需求 12：候选面板换成 SearchSuggest（portal + 最多 5 行 + 滚动条 + 键盘导航） */}
            <div style={{ position: 'relative', width: 220 }}>
              <input
                ref={searchInputRef}
                type="text"
                className="settings-search-input"
                placeholder={t('settings.searchPlaceholder')}
                value={searchQ}
                aria-label={t('settings.searchPlaceholder')}
                onChange={(e) => {
                  setSearchQ(e.target.value);
                  setHistoryDetail(false);
                  setShowSuggest(true);
                }}
                onFocus={() => {
                  cancelSearchBlur();
                  setShowSuggest(true);
                  setHistoryDetail(false);
                  setSearchHistory(loadHistory());
                }}
                onBlur={() => {
                  searchBlurTimerRef.current = window.setTimeout(() => {
                    searchBlurTimerRef.current = null;
                    setShowSuggest(false);
                    setHistoryDetail(false);
                  }, 150);
                }}
              />
              {/* v3.0.31：空查询聚焦 = 历史态（最近 5 条 + 详情）；有输入 = SearchSuggest 候选态 */}
              {historyPanel.shown !== null && (
                <div
                  className={`settings-suggest settings-search-history${historyPanel.leaving ? ' leaving' : ''}`}
                  style={{ position: 'absolute', top: 'calc(100% + 2px)', left: 0, width: '100%', maxHeight: '70vh', overflowY: 'auto' }}
                >
                  <div data-theme-text className="search-suggest-more" style={{ cursor: 'default', color: 'var(--color-text-secondary)' }}>
                    {t('settings.searchHistoryRecent')}
                  </div>
                  {searchHistory.length === 0 && (
                    <div className="search-suggest-empty">{t('settings.searchHistoryEmpty')}</div>
                  )}
                  {(historyDetail ? searchHistory : searchHistory.slice(0, 5)).map((term) => (
                    <div
                      key={term}
                      className={`search-suggest-item history-detail-row`}
                      onMouseDown={(e) => {
                        // 只阻止输入失焦与面板外关闭；填词放到 onClick，
                        // 避免按下 × 时（或误命中行时）把词填进搜索框。
                        e.preventDefault();
                        e.stopPropagation();
                        cancelSearchBlur();
                      }}
                      onClick={() => {
                        setSearchQ(term);
                        setSearchHistory(pushHistory(term));
                        setHistoryDetail(false);
                        setShowSuggest(true);
                      }}
                      data-custom-title={t('settings.searchHistoryHint')}
                    >
                      <span className="history-term">{term}</span>
                      <button
                        type="button"
                        className="history-remove-btn"
                        data-custom-title={t('settings.searchHistoryRemove')}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                        }}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setSearchHistory(removeHistory(term));
                        }}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  {/* 未满 5 条也允许进入详情态逐条删除（不必凑满 5 条才能删） */}
                  {searchHistory.length > 5 && (
                    <button
                      type="button"
                      className="search-suggest-more"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setHistoryDetail((v) => !v)}
                    >
                      {historyDetail ? t('settings.searchCollapseAll') : t('settings.searchHistoryDetail')}
                    </button>
                  )}
                  {historyDetail && searchHistory.length > 0 && (
                    <button
                      type="button"
                      className="search-suggest-more"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setSearchHistory(clearHistory())}
                    >
                      {t('settings.searchHistoryClear')}
                    </button>
                  )}
                </div>
              )}
              <SearchSuggest
                open={showSuggest && !!searchQ.trim()}
                query={searchQ}
                items={searchIndex}
                max={MAX_SUGGESTIONS}
                anchorRef={searchInputRef}
                emptyHint={t('settings.searchEmpty')}
                itemKey={(r) => r.id}
                // v2.3.107：必须显式传 getText —— 设置项没有 label 字段（是 key/kw），
                // 不传会让面板把每项算成 "[object Object]" → 0 命中（本次修复的根因）。
                getText={(r) => ({ label: t(r.key), keywords: r.kw })}
                renderItem={(r, ctx) => renderSearchHL(t(r.key), ctx.query)}
                onPick={(r) => {
                  if (searchQ.trim()) setSearchHistory(pushHistory(searchQ));
                  goToSetting(r.id, r.sub);
                }}
                onClose={() => setShowSuggest(false)}
              />
            </div>
            <button
              type="button"
              className="btn-ghost"
              style={{ flex: '0 0 auto', padding: '8px 12px', fontSize: 13, whiteSpace: 'nowrap' }}
              onClick={() => setGuideOpen(true)}
            >
              {t('settings.openGuide')}
            </button>
          </div>
        )}
        {/* 模型管理独立页：模型配置搜索框 + 候选面板（点击跳转并高亮闪动 3 秒） */}
        {onlyModels && (
          <div className="settings-header-search" style={{ position: 'relative', flex: 1, marginLeft: 12, minWidth: 0 }}>
            <input
              ref={modelSearchInputRef}
              type="text"
              className="settings-search-input"
              style={{ width: '100%' }}
              placeholder={t('models.searchPh')}
              value={modelSearchQ}
              aria-label={t('models.searchPh')}
              onChange={(e) => setModelSearchQ(e.target.value)}
              onFocus={() => setModelSuggestOpen(true)}
              onBlur={() => window.setTimeout(() => setModelSuggestOpen(false), 150)}
            />
            <SearchSuggest
              open={modelSuggestOpen}
              query={modelSearchQ}
              items={draft.models || []}
              max={MAX_SUGGESTIONS}
              anchorRef={modelSearchInputRef}
              emptyHint={t('models.searchEmpty')}
              itemKey={(m) => m.id}
              // v2.3.107：显式 getText（模型对象无 label 字段，不传则 0 命中 —— 与设置搜索同一根因）
              getText={modelText}
              // v2.3.112 F4：候选只渲染模型名 —— 旧写法把 `name · provider · model`
              // 整串当候选名，「·」是与选项名称无关的多余符号；provider / 模型 ID
              // 仍保留在 modelText 的 keywords 里可搜，不变。
              renderItem={(m, ctx) => renderSearchHL(m.name, ctx.query)}
              onPick={(m) => goToModel(m.id)}
              onClose={() => setModelSuggestOpen(false)}
            />
          </div>
        )}
      </div>
      <div className="settings-layout">
        {sub === 'main' && !onlyModels && (
          <nav className="settings-nav">
            {SETTING_CATS.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`settings-nav-item ${activeCat === c.id ? 'active' : ''}`}
                onClick={() => scrollToCat(c.id)}
              >
                {t(c.labelKey)}
              </button>
            ))}
          </nav>
        )}
        <div className="panel" style={{ overflowY: 'auto' }} ref={panelRef} onScroll={onPanelScroll}>
        {sub === 'self' ? (
          /* v3.0.31：搜索候选 sec-self 的锚点在子页内也保留一份，避免跳转落在即将卸载的主页 DOM */
          <div id="sec-self">
          <div id="self-role-manage">
            <SelfRoleSettings
              selfRoles={draft.selfRoles || []}
              currentSelfRoleId={draft.currentSelfRoleId || ''}
              onPersist={persistSelf}
            />
          </div>
          </div>
        ) : sub === 'font' ? (
          <FontSettings draft={draft} patch={patch} />
        ) : (
        <>
        {status && (
          <div data-theme-text style={{ marginBottom: 14, color: 'var(--color-primary-ink)', fontSize: 13 }}>
            {status}
          </div>
        )}

        {/* ===== 语言 ===== */}
        {/* 模型管理独立页：只渲染 cat-models 分区，其余分区跳过 */}
        {!onlyModels && (<>
        <div id="cat-appearance" ref={(el) => { catRefs.current['cat-appearance'] = el; }} className="settings-category">
        <div id="sec-language" className="section-title">{t('settings.language')}</div>
        <div className="field" style={{ maxWidth: 240 }} data-setting-label={t('settings.language')}>
          <SelectMenu
            value={lang}
            onChange={(v) => setLang(v as Lang)}
            options={LANGS.map((l) => ({ value: l.key, label: l.label }))}
          />
        </div>

        {/* ===== 字体（子页面入口） ===== */}
        <div id="sec-font" className="section-title" style={{ marginTop: 16 }}>{t('settings.font')}</div>
        <div
          className="theme-card"
          style={{ cursor: 'pointer', maxWidth: 420 }}
          onClick={() => setSub('font')}
        >
          <div
            className="theme-swatch"
            style={{ background: 'linear-gradient(135deg,#7a869a,#a0abc0)' }}
          />
          <div>
            <div style={{ fontWeight: 600 }}>{t('settings.font')}<Hint text={t('settings.fontEnter')} /></div>
            </div>
          </div>
        <div id="sec-theme" className="section-title">{t('settings.theme')}</div>
        <div className="theme-options">
          {THEMES.map((titem) => (
            <div
              key={titem.key}
              className={`theme-card ${theme === titem.key ? 'active' : ''}`}
              onClick={() => {
                setTheme(titem.key);
                patch({ theme: titem.key });
              }}
            >
              <div className="theme-swatch" style={{ background: titem.swatch }} />
              <div data-theme-text>
                <div data-theme-text style={{ fontWeight: 600 }}>{t(titem.nameKey)}</div>
                <div data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                  {theme === titem.key ? t('settings.current') : t('settings.clickSwitch')}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* ===== v2.3.122：毛玻璃效果开关（原「毛玻璃」主题的磨砂观感，现为每主题开关）=====
            打开后：当前主题配色不变，仅给面板/承载面叠加半透明 + 背景模糊（frosted glass），
            并适配各主题自身样式；普通↔毛玻璃、磨砂态下切换主题均有丝滑过渡。
            开关与主题相互独立：切换主题不会重置它。全局生效（主窗 / 小窗 / 悬浮球）。 */}
        <div id="sec-glisseffect" className="section-title">{t('settings.glassEffect')}<Hint text={t('settings.glassEffectDesc')} /></div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', maxWidth: 480 }}>
          <input
            type="checkbox"
            checked={draft.glassEffect === true}
            onChange={(e) => patch({ glassEffect: e.target.checked })}
            style={{ width: 15, height: 15, accentColor: 'var(--color-primary)', cursor: 'pointer' }}
          />
          <span style={{ fontSize: 13 }}>{t('settings.glassEffectToggle')}</span>
        </label>

        {/* ===== UI 圆角 ===== */}
        <div id="sec-radius" className="section-title">{t('settings.radius')}<Hint text={t('settings.radiusDesc')} /></div>
        <div style={{ maxWidth: 420 }}>
          <div style={{ fontSize: 13, marginBottom: 4 }}>
            {t('settings.uiRadius', { n: draft.uiRadius ?? 10 })}
          </div>
          <input
            type="range"
            min={0}
            max={28}
            step={1}
            value={draft.uiRadius ?? 10}
            style={{ width: '100%' }}
            // QA P2-C：拖杆期间临时关 :root 过渡（瞬时预览），松手/失焦/定时兜底恢复
            onPointerDown={() => setRadiusLive(false)}
            onPointerUp={() => setRadiusLive(false)}
            onPointerCancel={() => setRadiusLive(false)}
            onBlur={() => setRadiusLive(false)}
            onKeyUp={() => setRadiusLive(false)}
            onChange={(e) => {
              const v = Number(e.target.value);
              patch({ uiRadius: v });
              // 实时预览（瞬时，无过渡；定时兜底防 pointerup 被吞黏类）
              setRadiusLive(true);
              document.documentElement.style.setProperty('--radius', `${v}px`);
              document.documentElement.style.setProperty(
                '--radius-sm',
                `${Math.max(2, Math.round(v * 0.6))}px`
              );
            }}
          />
          <div style={{ fontSize: 13, margin: '10px 0 4px' }}>
            {t('settings.bubbleRadius', { n: draft.bubbleRadius ?? 10 })}
          </div>
          <input
            type="range"
            min={0}
            max={28}
            step={1}
            value={draft.bubbleRadius ?? 10}
            style={{ width: '100%' }}
            onChange={(e) => {
              const v = Number(e.target.value);
              patch({ bubbleRadius: v });
              document.documentElement.style.setProperty('--bubble-radius', `${v}px`);
            }}
          />
          <div style={{ fontSize: 13, margin: '10px 0 4px' }}>
            {t('settings.bubbleOpacity')}<Hint text={t('settings.bubbleOpacityDesc')} />
          </div>
          <input
            type="range"
            min={50}
            max={100}
            step={5}
            value={draft.bubbleOpacity ?? 100}
            style={{ width: '100%' }}
            onChange={(e) => {
              const v = Number(e.target.value);
              patch({ bubbleOpacity: v });
              document.documentElement.style.setProperty('--bubble-opacity', String(v / 100));
            }}
          />
        </div>

        {/* ===== 窗口整体等比缩放：基准尺寸 + 上下限（主窗/小窗分别配置） ===== */}
        <div id="sec-uizoom" className="section-title" style={{ marginTop: 16 }}>
          {t('settings.uiZoom')}<Hint text={t('settings.uiZoomDesc')} />
        </div>
        <div style={{ maxWidth: 480 }}>
          {(() => {
            const z = draft.uiZoom || DEFAULT_SETTINGS.uiZoom!;
            const setZoom = (p: Partial<NonNullable<AppSettings['uiZoom']>>) => {
              const next = { ...z, ...p };
              patch({ uiZoom: next });
              api.saveSettings({ uiZoom: next }).then(reloadSettings);
            };
            const field = (
              label: string,
              val: number,
              mn: number,
              mx: number,
              st: number,
              keyName: keyof NonNullable<AppSettings['uiZoom']>
            ) => (
              <label
                className="zoom-field"
                key={keyName}
                data-setting-label={label}
                data-setting-group={keyName.startsWith('main') ? t('settings.uiZoomMain') : t('settings.uiZoomMini')}
              >
                <span>{label}</span>
                <input
                  type="number"
                  min={mn}
                  max={mx}
                  step={st}
                  value={val}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (!Number.isNaN(v)) setZoom({ [keyName]: v } as Partial<NonNullable<AppSettings['uiZoom']>>);
                  }}
                />
              </label>
            );
            return (
              <>
                <div className="zoom-group">{t('settings.uiZoomMain')}</div>
                <div className="zoom-grid">
                  {field(t('settings.zoomBaseW'), z.mainBaseW, 200, 4000, 10, 'mainBaseW')}
                  {field(t('settings.zoomBaseH'), z.mainBaseH, 200, 4000, 10, 'mainBaseH')}
                  {field(t('settings.zoomMin'), z.mainMin, 0.5, 3, 0.05, 'mainMin')}
                  {field(t('settings.zoomMax'), z.mainMax, 0.5, 3, 0.05, 'mainMax')}
                </div>
                <div className="zoom-group">{t('settings.uiZoomMini')}</div>
                <div className="zoom-grid">
                  {field(t('settings.zoomBaseW'), z.miniBaseW, 100, 2000, 10, 'miniBaseW')}
                  {field(t('settings.zoomBaseH'), z.miniBaseH, 100, 2000, 10, 'miniBaseH')}
                  {field(t('settings.zoomMin'), z.miniMin, 0.5, 3, 0.05, 'miniMin')}
                  {field(t('settings.zoomMax'), z.miniMax, 0.5, 3, 0.05, 'miniMax')}
                </div>
              </>
            );
          })()}
        </div>
        {/* ===== 界面动效（三档：全部开启 / 全部关闭 / 自定义，v2.3.92）===== */}
        <div id="sec-animations" className="section-title" style={{ marginTop: 16 }}>{t('settings.animations')}</div>
        {/* 旧版是一个勾选框式总开关（v2.3.90/91），用户反馈无法表达「关一部分但不是全关」，
            故改为三档单选：三档互斥、语义直白，且「自定义」档才展开分组开关。 */}
        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'center' }}>
          {ANIM_MODES.map((m) => (
            <label
              key={m}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 13,
                cursor: 'pointer',
                color: animMode === m ? 'var(--color-primary-ink)' : undefined,
                fontWeight: animMode === m ? 600 : undefined,
              }}
            >
              <input type="radio" checked={animMode === m} onChange={() => { setAnimMode(m); if (m === 'custom') setAdvOpen('adv-appearance', true); }} />
              {t(
                m === 'all-on'
                  ? 'animCtl.modeAllOn'
                  : m === 'all-off'
                    ? 'animCtl.modeAllOff'
                    : 'animCtl.modeCustom'
              )}
            </label>
          ))}
        </div>
        <div data-theme-text style={{ fontSize: 12.5, lineHeight: 1.7, color: 'var(--color-text-secondary)', maxWidth: 560, marginTop: 6 }}>
          {t(animModeHintKey)}
        </div>
        <div data-theme-text style={{ fontSize: 12, lineHeight: 1.6, color: 'var(--color-text-secondary)', maxWidth: 560, marginTop: 6 }}>
          {t('animCtl.streamNote')}
        </div>

        {/* ===== 界面动效速度（v2.3.97）：五档预设 + 自定义秒数 =====
            与上方三档开关**正交**：三档管「动不动」，这里管「动不动得快慢」。
            实现方式是往 documentElement 写一个倍率变量 --anim-speed，
            全项目时长统一写成 calc(<原值> * var(--anim-speed, 1))。
            「全部关闭」档下什么都不动，速度无意义 → 整块禁用并说明原因（不静默失效）。 */}
        <div id="sec-anim-speed" className="section-title" style={{ marginTop: 16 }}>
          {t('animCtl.speedTitle')}
          <Hint text={t('animCtl.speedDesc')} />
        </div>
        <fieldset
          disabled={animSpeedDisabled}
          style={{
            border: 'none',
            padding: 0,
            margin: 0,
            opacity: animSpeedDisabled ? 0.45 : 1,
          }}
        >
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
            {ANIM_SPEED_PRESETS.map((s) => {
              const selected = animSpeedPreset === 'preset' && Math.abs(animSpeedValue - s) < 1e-6;
              return (
                <label
                  key={s}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 13,
                    cursor: animSpeedDisabled ? 'default' : 'pointer',
                    color: selected ? 'var(--color-primary-ink)' : undefined,
                    fontWeight: selected ? 600 : undefined,
                  }}
                >
                  <input
                    type="radio"
                    checked={selected}
                    onChange={() => setAnimSpeedPreset(s)}
                  />
                  {t('animCtl.speedPreset', { v: `${s}×` })}
                </label>
              );
            })}
            {/* 自定义档：与五个预设互斥，选中后展开秒数输入框 */}
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 13,
                cursor: animSpeedDisabled ? 'default' : 'pointer',
                color: animSpeedPreset === 'custom' ? 'var(--color-primary-ink)' : undefined,
                fontWeight: animSpeedPreset === 'custom' ? 600 : undefined,
              }}
            >
              <input
                type="radio"
                checked={animSpeedPreset === 'custom'}
                onChange={() => patch({ animSpeedPreset: 'custom', animSpeedSeconds: animSpeedCustomSec, animSpeed: animSpeedFromSeconds(animSpeedCustomSec) })}
              />
              {t('animCtl.speedCustom')}
            </label>
          </div>
          {/* 自定义输入框：仅选中自定义档时渲染（其余档位下它无意义，展示即干扰） */}
          {animSpeedPreset === 'custom' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10, maxWidth: 420 }}>
              <input
                type="number"
                min={ANIM_SPEED_SECONDS_MIN}
                max={ANIM_SPEED_SECONDS_MAX}
                step={0.01}
                value={animSpeedCustomSec}
                onChange={(e) => setAnimSpeedCustom(Number(e.target.value))}
                style={{ width: 96 }}
              />
              <span data-theme-text style={{ fontSize: 12.5, color: 'var(--color-text-secondary)' }}>
                {t('animCtl.speedSecondsUnit')}
              </span>
              <span data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                {t('animCtl.speedCustomResult', {
                  v: `${animSpeedValue.toFixed(2)}×`,
                })}
              </span>
            </div>
          )}
          <div data-theme-text style={{ fontSize: 12, lineHeight: 1.6, color: 'var(--color-text-secondary)', maxWidth: 560, marginTop: 8 }}>
            {animSpeedDisabled
              ? t('animCtl.speedDisabledHint')
              : t('animCtl.speedCustomHint', {
                  v: `${ANIM_SPEED_SECONDS_MIN}`,
                  max: `${ANIM_SPEED_SECONDS_MAX}`,
                })}
          </div>
        </fieldset>

        {/* ===== 输入框外观（文字色 / 背景色）===== */}
        <div id="sec-inputappearance" className="section-title">{t('settings.inputAppearance')}<Hint text={t('settings.inputColorDesc')} /></div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 480 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 13 }}>{t('settings.inputBgColor')}</span>
              <ThemeColorPicker
                value={draft.inputBgColor || '#f2f3f5'}
                onChange={(v) => patch({ inputBgColor: v })}
                style={{ width: 42, height: 28, border: 'none', background: 'transparent', cursor: 'pointer' }}
              />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 13 }}>{t('settings.inputTextColor')}</span>
              <ThemeColorPicker
                value={draft.inputTextColor || '#1f2329'}
                onChange={(v) => patch({ inputTextColor: v })}
                style={{ width: 42, height: 28, border: 'none', background: 'transparent', cursor: 'pointer' }}
              />
            </label>
            <button type="button" className="btn-ghost" onClick={() => patch({ inputBgColor: '', inputTextColor: '' })}>
              {t('settings.resetColor')}
            </button>
          </div>
          {/* 预览：实时反映当前配色下的对比度，便于判断文字是否清晰 */}
          <div data-theme-text
            style={{
              marginTop: 4,
              padding: '10px 12px',
              borderRadius: 8,
              border: '1px solid var(--color-border)',
              background: draft.inputBgColor || '#f2f3f5',
              color: draft.inputTextColor || '#1f2329',
              fontSize: 13,
              lineHeight: 1.6,
            }}
          >
            {t('settings.inputPreview')}
          </div>
        </div>

        {/* ===== 动态光标（DOM 字形 + Canvas 特效）=====
            v2.3.126 重做：字形层改为 DOM（transform 同步定位 → 显示位置 == 点击位置），
            特效层单 Canvas（拖尾 + 粒子）；热点改为比例语义；支持上传自定义光标图片。
            完整 UI 在 src/components/CursorSettings.tsx。 */}
        <div id="sec-cursor" className="section-title">{t('settings.cursor')}<Hint text={t('settings.cursorDesc')} /></div>
        <CursorSettings />

        {/* 高级设置折叠区（v3.0.44）：仅低频/条件项留存，内容为空时不渲染外壳 */}
        <AdvancedSection
          sectionId="adv-appearance"
          open={advOpenMap['adv-appearance'] === true}
          onToggle={toggleAdv}
          hasContent={animCustom}
        >
        {/* 分组开关：仅「自定义」档有内容（hasContent 由外壳门控，此处不再重复门控） */}
        <>
            <div id="sec-anim-control" className="section-title" style={{ marginTop: 16 }}>
              {t('animCtl.title')}
            </div>
            <div data-theme-text style={{ fontSize: 12, lineHeight: 1.6, color: 'var(--color-text-secondary)', maxWidth: 560, marginTop: 6 }}>
              {t('animCtl.groupSpeedDesc')}
            </div>
            <div
              style={{
                marginTop: 12,
                display: 'grid',
                // 每行含「开关 + 速度下拉」，故最小宽度较原 190px 放大，避免控件被挤到换行
                gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
                gap: '8px 16px',
              }}
            >
              {ANIM_GROUPS.map((g) => {
                const gs = groupSpeedState(g.id);
                const groupOff = draft.animGroups?.[g.id] === false;
                const selValue =
                  gs.kind === 'follow' ? 'follow' : gs.kind === 'custom' ? 'custom' : `preset:${gs.speed}`;
                return (
                  <div
                    key={g.id}
                    style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}
                  >
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={!groupOff}
                        onChange={() => toggleAnimGroup(g.id)}
                      />
                      <span>{t(g.labelKey)}</span>
                    </label>
                    {/* 分组独立速度：跟随全局 / 预设档 / 自定义秒数（分组关掉时无意义，禁用） */}
                    <CustomSelect
                      value={selValue}
                      disabled={groupOff}
                      title={t('animCtl.groupSpeedTitle')}
                      aria-label={`${t(g.labelKey)} - ${t('animCtl.groupSpeedTitle')}`}
                      onChange={(value) => {
                        if (value === 'follow') setGroupSpeed(g.id, { reset: true });
                        else if (value === 'custom')
                          setGroupSpeed(g.id, {
                            customSecs: clampAnimSpeedSeconds(draft?.animGroupSpeedSecs?.[g.id]),
                          });
                        else setGroupSpeed(g.id, { preset: Number(value.slice(7)) });
                      }}
                      style={{ fontSize: 12, maxWidth: 150 }}
                      options={[
                        { value: 'follow', label: t('animCtl.groupSpeedFollow') },
                        ...ANIM_SPEED_PRESETS.map((s) => ({
                          value: `preset:${s}`,
                          label: t('animCtl.speedPreset', { v: `${s}×` }),
                        })),
                        { value: 'custom', label: t('animCtl.groupSpeedCustom') },
                      ]}
                    />
                    {gs.kind === 'custom' && (
                      <input
                        type="number"
                        min={ANIM_SPEED_SECONDS_MIN}
                        max={ANIM_SPEED_SECONDS_MAX}
                        step={0.01}
                        value={gs.secs}
                        disabled={groupOff}
                        onChange={(e) => setGroupSpeed(g.id, { customSecs: Number(e.target.value) })}
                        style={{ width: 72, fontSize: 12 }}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {/* ===== 桌宠动画细调（仅「自定义」档渲染，Q3 拍板）=====
                与分组区同规则：全开 / 全关档下不渲染（用户需先切到「自定义」才能细调）。
                分组「桌面角色动画」被关时，本块置灰 + 说明（HC-7 不静默失效）。 */}
            <div style={{ marginTop: 16, maxWidth: 620 }}>
              <div className="section-title" style={{ marginTop: 0 }}>{t('animCtl.groupCharacterDetail')}</div>
              <fieldset
                disabled={charGroupOff}
                style={{
                  border: 'none',
                  padding: 0,
                  margin: '8px 0 0',
                  opacity: charGroupOff ? 0.45 : 1,
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {/* v3.0.8：character 分组内两个独立子开关；三档门禁由 draft.animGroups.character 统一负责。 */}
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                    <input
                      type="checkbox"
                      checked={(draft?.animCharacterIdle ?? true) !== false}
                      onChange={(e) => patch({ animCharacterIdle: e.target.checked })}
                    />
                    <span>{t('animCtl.groupCharacterIdle')}</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                    <input
                      type="checkbox"
                      checked={(draft?.animCharacterGaze ?? true) !== false}
                      onChange={(e) => patch({ animCharacterGaze: e.target.checked })}
                    />
                    <span>{t('animCtl.groupCharacterGaze')}</span>
                  </label>
                  <div data-theme-text style={{ fontSize: 12, lineHeight: 1.6, color: 'var(--color-text-secondary)' }}>
                    {t('animCtl.groupCharacterSubHint')}
                  </div>
                  {/* 菜单弹出/收回时长 */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 150 }}>
                      <span style={{ fontSize: 13 }}>{t('animCtl.menuAnimMs')}</span>
                    </label>
                    <input
                      type="range"
                      min={CHAR_MENU_SEC_MIN}
                      max={CHAR_MENU_SEC_MAX}
                      step={CHAR_MENU_SEC_STEP}
                      value={charAnim.menuSec}
                      aria-label={t('animCtl.menuAnimMs')}
                      onChange={(e) => patch({ animCharacterMenuSec: Number(e.target.value) })}
                      style={{ width: 160 }}
                    />
                    <span style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums', minWidth: 44 }}>
                      {charAnim.menuSec.toFixed(2)}s
                    </span>
                  </div>
                  {/* 气泡弹出/收回时长 */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 150 }}>
                      <span style={{ fontSize: 13 }}>{t('animCtl.bubbleAnimMs')}</span>
                    </label>
                    <input
                      type="range"
                      min={CHAR_BUBBLE_SEC_MIN}
                      max={CHAR_BUBBLE_SEC_MAX}
                      step={CHAR_BUBBLE_SEC_STEP}
                      value={charAnim.bubbleSec}
                      aria-label={t('animCtl.bubbleAnimMs')}
                      onChange={(e) => patch({ animCharacterBubbleSec: Number(e.target.value) })}
                      style={{ width: 160 }}
                    />
                    <span style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums', minWidth: 44 }}>
                      {charAnim.bubbleSec.toFixed(2)}s
                    </span>
                  </div>
                  {/* 气泡停留三参数：基准 / 每 20 字递增 / 上限 */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 150 }}>
                      <span style={{ fontSize: 13 }}>{t('animCtl.bubbleHoldBase')}</span>
                    </label>
                    <input
                      type="range"
                      min={CHAR_HOLD_BASE_MIN}
                      max={CHAR_HOLD_BASE_MAX}
                      step={CHAR_HOLD_BASE_STEP}
                      value={charAnim.holdBaseSec}
                      aria-label={t('animCtl.bubbleHoldBase')}
                      onChange={(e) => patch({ animCharacterBubbleBaseSec: Number(e.target.value) })}
                      style={{ width: 160 }}
                    />
                    <span style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums', minWidth: 44 }}>
                      {charAnim.holdBaseSec.toFixed(1)}s
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 150 }}>
                      <span style={{ fontSize: 13 }}>
                        {t('animCtl.bubbleHoldStep', { n: String(BUBBLE_STEP_CHARS) })}
                      </span>
                    </label>
                    <input
                      type="range"
                      min={CHAR_HOLD_STEP_MIN}
                      max={CHAR_HOLD_STEP_MAX}
                      step={CHAR_HOLD_STEP_STEP}
                      value={charAnim.holdStepSec}
                      aria-label={t('animCtl.bubbleHoldStep', { n: String(BUBBLE_STEP_CHARS) })}
                      onChange={(e) => patch({ animCharacterBubbleStepSec: Number(e.target.value) })}
                      style={{ width: 160 }}
                    />
                    <span style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums', minWidth: 44 }}>
                      +{charAnim.holdStepSec.toFixed(1)}s
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 150 }}>
                      <span style={{ fontSize: 13 }}>{t('animCtl.bubbleHoldMax')}</span>
                    </label>
                    <input
                      type="range"
                      min={CHAR_HOLD_MAX_MIN}
                      max={CHAR_HOLD_MAX_MAX}
                      step={CHAR_HOLD_MAX_STEP}
                      value={charAnim.holdMaxSec}
                      aria-label={t('animCtl.bubbleHoldMax')}
                      onChange={(e) => patch({ animCharacterBubbleMaxSec: Number(e.target.value) })}
                      style={{ width: 160 }}
                    />
                    <span style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums', minWidth: 44 }}>
                      {charAnim.holdMaxSec.toFixed(0)}s
                    </span>
                  </div>
                </div>
                {/* 换算示例：与角色窗实际使用的是同一个函数 ⇒ 示例与实测必然一致 */}
                <div data-theme-text style={{ fontSize: 12, lineHeight: 1.6, color: 'var(--color-text-secondary)', marginTop: 8 }}>
                  {t('animCtl.bubbleHoldPreview', {
                    n: String(CHAR_HOLD_PREVIEW_CHARS),
                    v: `${bubbleHoldSeconds(CHAR_HOLD_PREVIEW_CHARS, {
                      baseSec: charAnim.holdBaseSec,
                      stepSec: charAnim.holdStepSec,
                      maxSec: charAnim.holdMaxSec,
                    }).toFixed(1)}s`,
                  })}
                </div>
                <div data-theme-text style={{ fontSize: 12, lineHeight: 1.6, color: 'var(--color-text-secondary)', marginTop: 4 }}>
                  {t('animCtl.bubbleHoldDesc', {
                    base: charAnim.holdBaseSec.toFixed(1),
                    n: String(BUBBLE_STEP_CHARS),
                    step: charAnim.holdStepSec.toFixed(1),
                    max: charAnim.holdMaxSec.toFixed(0),
                  })}
                </div>
              </fieldset>
              {charGroupOff && (
                <div data-theme-text style={{ fontSize: 12, lineHeight: 1.6, color: 'var(--color-warn)', marginTop: 8 }}>
                  {t('animCtl.groupCharacterDetailOff')}
                </div>
              )}
            </div>
          </>


        {/* ===== v2.3.122：琉璃幻境（aura）专属 =====
            原「玻璃家族」面板（毛玻璃自定义背景 / 色调 / 不透明度 / 模糊度 / Token 与气泡配色）
            已随「毛玻璃（glass）」主题删除整体移除——磨砂效果改为全主题开关
            sec-glisseffect（外观区直接可见，见上方）。此处仅保留 aura 专属的
            「主题色」与「自动对比度调节」。 */}
        {theme === 'aura' && (
          <>
            <div id="sec-aura-accent-wrap" style={{ marginTop: 12, paddingTop: 8 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <span style={{ fontSize: 13 }}>{t('settings.auraAccent')}</span>
                <ThemeColorPicker
                  id="sec-aura-accent"
                  value={draft.auraAccent || '#45e0c8'}
                  onChange={(v) => patch({ auraAccent: v })}
                  style={{ width: 42, height: 28, border: 'none', background: 'transparent', cursor: 'pointer' }}
                />
                <Hint text={t('settings.auraAccentDesc')} />
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => patch({ auraAccent: '' })}
                >
                  {t('settings.resetColor')}
                </button>
              </label>
            </div>
            {/* v2.3.104：「自动对比度调节」开关（aura 主题生效）。
                可读性兜底功能（非动画）：看门狗（src/utils/autoContrast.ts）在 aura 的
                半透明/渐变承载面上检测文字对比度 < 4.5:1 时，自动加深背景（boost）或
                翻转为浅底深字（flip）。与「高级动画控制」三档正交——anim-off 不影响它，
                故需要独立开关。缺省视为开启（settings.autoContrast !== false）。 */}
            <div style={{ marginTop: 12, paddingTop: 8 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={draft.autoContrast !== false}
                  onChange={(e) => patch({ autoContrast: e.target.checked })}
                  style={{ width: 15, height: 15, accentColor: 'var(--color-primary)', cursor: 'pointer' }}
                />
                <span id="sec-auto-contrast" style={{ fontSize: 13 }}>{t('settings.autoContrast')}</span>
                <Hint text={t('settings.autoContrastTip')} />
              </label>
            </div>
          </>
        )}
        </AdvancedSection>
        </div>{/* end cat-appearance */}
        <div id="cat-proactive" ref={(el) => { catRefs.current['cat-proactive'] = el; }} className="settings-category">
          {/* ===== 群聊互聊（流式并行 / 调度 / 自动接话 / 主动续聊） ===== */}
          <div id="sec-groupchat" className="section-title" style={{ marginTop: 16 }}>{t('settings.groupChat')}</div>

          {/* 群聊流式并行数量 */}
          <div className="field" style={{ maxWidth: 300 }}>
            <label>{t('settings.streamParallel')}<Hint text={t('settings.streamParallelDesc')} /></label>
            <SelectMenu
              value={String(draft.streamParallel ?? 1)}
              onChange={(v) => patch({ streamParallel: Number(v) })}
              options={[
                { value: '1', label: t('settings.streamSeq') },
                { value: '3', label: t('settings.streamMod') },
                { value: '999', label: t('settings.streamAll') },
              ]}
            />
          </div>

          <div className="field" style={{ maxWidth: 300 }}>
            <label>{t('settings.groupScheduler')}<Hint text={t('settings.groupSchedulerDesc')} /></label>
            <SelectMenu
              value={draft.groupScheduler || 'director'}
              onChange={(v) => patch({ groupScheduler: v as 'director' | 'roundRobin' })}
              options={[
                { value: 'director', label: t('settings.schedulerDirector') },
                { value: 'roundRobin', label: t('settings.schedulerRoundRobin') },
              ]}
            />
          </div>
          <div className="field" style={{ maxWidth: 300, marginTop: 10 }}>
            <label>{t('settings.groupAutoRounds')}<Hint text={t('settings.groupAutoRoundsDesc')} /></label>
            <SelectMenu
              value={String(draft.groupAutoRounds ?? 6)}
              onChange={(v) => patch({ groupAutoRounds: Number(v) })}
              options={[
                ...[2, 4, 6, 10, 20, 50].map((n) => ({
                  value: String(n),
                  label: t('settings.groupRoundsN', { n }),
                })),
                { value: '0', label: t('settings.groupRoundsUnlimited') },
                ...(![2, 4, 6, 10, 20, 50, 0].includes(Number(draft.groupAutoRounds ?? 6))
                  ? [{
                      value: String(draft.groupAutoRounds),
                      label: t('settings.groupRoundsN', { n: draft.groupAutoRounds }),
                    }]
                  : []),
              ]}
            />
          </div>

          {/* AI 主动续聊开关 */}
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', marginTop: 12 }}>
            <input
              type="checkbox"
              checked={!!draft.groupAutoChain}
              onChange={(e) => patch({ groupAutoChain: e.target.checked, groupSelectReply: e.target.checked ? false : draft.groupSelectReply })}
            />
            <span>{t('settings.groupAutoChain')}<Hint text={t('settings.groupAutoChainDesc')} /></span>
          </label>

          {/* 群聊选人回复：开启后每次发言与 AI 回复后由用户手动选择下一位发言者（与自动接话互斥） */}
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', marginTop: 12 }}>
            <input
              type="checkbox"
              checked={!!draft.groupSelectReply}
              onChange={(e) => patch({ groupSelectReply: e.target.checked, groupAutoChain: e.target.checked ? false : draft.groupAutoChain })}
            />
            <span>{t('settings.groupSelectReply')}<Hint text={t('settings.groupSelectReplyDesc')} /></span>
          </label>

          {/* 同角色连续发言上限（仅群聊自动接话生效） */}
          <div className="field" style={{ maxWidth: 300, marginTop: 14 }}>
            <label>{t('settings.groupMaxConsecutive')}<Hint text={t('settings.groupMaxConsecutiveDesc')} /></label>
            <SelectMenu
              value={String(draft.groupMaxConsecutive ?? 1)}
              onChange={(v) => patch({ groupMaxConsecutive: Number(v) })}
              options={Array.from({ length: 20 }, (_, i) => i + 1).map((n) => ({
                value: String(n),
                label: t('settings.groupMaxConsecutiveN', { n }),
              }))}
            />
          </div>

          {/* ===== 隐藏思维链 ===== */}
          <label
            style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12, cursor: 'pointer' }}
          >
            <input
              type="checkbox"
              checked={draft.hideReasoning !== false}
              onChange={(e) => {
                patch({ hideReasoning: e.target.checked });
                api.saveSettings({ hideReasoning: e.target.checked });
              }}
            />
            <span>{t('settings.hideReasoning')}<Hint text={t('settings.hideReasoningDesc')} /></span>
          </label>

          {/* ===== 需求 14：不常用聊天文件夹（多少天没聊天算不常用） ===== */}
          <div id="sec-inactive-chat" className="section-title" style={{ marginTop: 16 }}>
            {t('settings.inactiveChat')}
          </div>
          <div className="field" style={{ maxWidth: 480 }}>
            <label>
              {t('settings.inactiveChatDays')}
              <Hint text={t('settings.inactiveChatDaysDesc')} />
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="number"
                min={INACTIVE_DAYS_MIN}
                max={INACTIVE_DAYS_MAX}
                step={1}
                style={{ width: 100 }}
                value={clampInactiveDays(draft.inactiveChatDays ?? INACTIVE_DAYS_DEFAULT)}
                onChange={(e) => {
                  const raw = Number(e.target.value);
                  // 输入中途（如清空成''）Number 得NaN：此时不落盘，保留用户输入框内容由其自行恢复
                  if (!Number.isFinite(raw)) return;
                  const v = clampInactiveDays(raw);
                  patch({ inactiveChatDays: v });
                  api.saveSettings({ inactiveChatDays: v });
                }}
                onBlur={(e) => {
                  // 失焦时把越界值夹回合法区间并落盘（避免 0 / -5 / 99999 这类脏值留在设置里）
                  const v = clampInactiveDays(Number(e.target.value));
                  if (v !== draft.inactiveChatDays) {
                    patch({ inactiveChatDays: v });
                    api.saveSettings({ inactiveChatDays: v });
                  }
                }}
              />
              <span style={{ fontSize: 13 }}>{t('settings.inactiveChatDaysUnit')}</span>
            </div>
            <div data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 6, lineHeight: 1.6 }}>
              {t('settings.inactiveChatHint')}
            </div>
          </div>

          {/* ===== ① 主动消息机制（最高层决策：先选机制，再配该机制的参数） ===== */}
          <div id="sec-proactive-engine" className="section-title" style={{ marginTop: 14 }}>{t('settings.proactiveEngine')}<Hint text={t('settings.proactiveEngineDesc')} /><Hint text={t('settings.proactiveNhppDesc')} /></div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {[
              { v: 'legacy' as const, l: t('settings.proactiveLegacy') },
              { v: 'nhpp' as const, l: t('settings.proactiveNhpp') },
            ].map((opt) => {
              const active = (draft.proactiveEngine ?? 'legacy') === opt.v;
              return (
                <button
                  key={opt.v}
                  className={active ? 'btn-primary' : 'btn-ghost'}
                  style={{ padding: '5px 12px', fontSize: 12 }}
                  onClick={() => {
                    patch({ proactiveEngine: opt.v });
                    api.saveSettings({ proactiveEngine: opt.v });
                  }}
                >
                  {opt.l}
                </button>
              );
            })}
          </div>

          {/* ===== ② 总开关（两种机制共用） ===== */}
          <div style={{ marginTop: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              checked={draft.idleEnabled !== false}
              onChange={(e) => {
                patch({ idleEnabled: e.target.checked });
                api.saveSettings({ idleEnabled: e.target.checked });
              }}
            />
            <div>
              <div style={{ fontSize: 13 }}>{t('settings.idleEnabled')}<Hint text={t('settings.idleEnabledDesc')} /></div>
            </div>
          </div>

          {/* 等回复才发下一条（两种机制通用，v2.3.92：从 legacy 专属块提到总开关旁） */}
          <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              checked={draft.idleCooldownUntilReply !== false}
              onChange={(e) => {
                patch({ idleCooldownUntilReply: e.target.checked });
                api.saveSettings({ idleCooldownUntilReply: e.target.checked });
              }}
            />
            <div>
              <div style={{ fontSize: 13 }}>{t('settings.idleCooldown')}<Hint text={t('settings.idleCooldownDesc')} /></div>
            </div>
          </div>

          {/* v2.3.94 需求 4：触发等待的主动消息条数阈值。
              最小 1 条；填到最大档 9999（或留空）= 不启用等待功能（用户原话「最大无限条」）。
              注意：9999 这个哨兵值必须与 electron/awaitingReply.ts 的 AWAITING_NEVER 保持一致。 */}
          {(draft.idleCooldownUntilReply !== false) && (
            <div style={{ marginTop: 10 }}>
              <div style={{ fontSize: 13, marginBottom: 6 }}>
                {t('settings.idleAwaitingThreshold')}
                <Hint text={t('settings.idleAwaitingThresholdDesc')} />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="number"
                  min={1}
                  max={9999}
                  step={1}
                  style={{ width: 110 }}
                  value={draft.idleAwaitingTriggerCount ?? 9999}
                  onChange={(e) => {
                    // 非法输入（空/非数）先回落到 9999（=不启用），避免写入 NaN 污染 settings
                    const n = Number(e.target.value);
                    const v = Number.isFinite(n) ? Math.min(Math.max(Math.floor(n), 1), 9999) : 9999;
                    patch({ idleAwaitingTriggerCount: v });
                    api.saveSettings({ idleAwaitingTriggerCount: v });
                  }}
                />
                <span data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                  {(draft.idleAwaitingTriggerCount ?? 9999) >= 9999
                    ? t('settings.idleAwaitingThresholdOff')
                    : t('settings.idleAwaitingThresholdOn', { n: draft.idleAwaitingTriggerCount ?? 1 })}
                </span>
              </div>
            </div>
          )}

          {/* ===== ③ 经典定时机制参数（仅 legacy 机制下生效/显示） ===== */}
          {(draft.proactiveEngine ?? 'legacy') === 'nhpp' ? (
            <div data-theme-text style={{ marginTop: 14, fontSize: 12, color: 'var(--color-text-secondary)' }}>
              {t('settings.proactiveLegacyHiddenHint')}
            </div>
          ) : (
            <>
          {/* 触发时机模式：固定间隔 / 随机时间 */}
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 13, marginBottom: 6 }}>{t('settings.idleMode')}</div>
            <div style={{ display: 'flex', gap: 6 }}>
              {(
                [
                  { v: 'fixed', l: t('settings.idleModeFixed') },
                  { v: 'random', l: t('settings.idleModeRandom') },
                ] as const
              ).map((opt) => {
                const active = (draft.idleTimingMode ?? 'fixed') === opt.v;
                return (
                  <button
                    key={opt.v}
                    className={active ? 'btn-primary' : 'btn-ghost'}
                    style={{ padding: '4px 10px', fontSize: 12 }}
                    onClick={() => {
                      patch({ idleTimingMode: opt.v });
                    }}
                  >
                    {opt.l}
                  </button>
                );
              })}
            </div>
          </div>

          {(draft.idleTimingMode ?? 'fixed') === 'fixed' && (
          <>
          {/* 触发时长：离散选项 */}
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 13, marginBottom: 6 }}>{t('settings.idleInterval')}<Hint text={t('settings.idleIntervalDesc')} /></div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {[
                { v: 300, l: t('settings.idleInterval5min') },
                { v: 600, l: t('settings.idleInterval10min') },
                { v: 1800, l: t('settings.idleInterval30min') },
                { v: 3600, l: t('settings.idleInterval1h') },
                { v: 7200, l: t('settings.idleInterval2h') },
                { v: 18000, l: t('settings.idleInterval5h') },
              ].map((opt) => {
                const active = (draft.idleInterval ?? 600) === opt.v;
                return (
                  <button
                    key={opt.v}
                    className={active ? 'btn-primary' : 'btn-ghost'}
                    style={{ padding: '4px 10px', fontSize: 12 }}
                    onClick={() => {
                      patch({ idleInterval: opt.v });
                      api.saveSettings({ idleInterval: opt.v });
                    }}
                  >
                    {opt.l}
                  </button>
                );
              })}
            </div>
          </div>
          </>
          )}

          {/* 高级设置折叠区（v3.0.44）：低频项统一收进此处，**始终挂载**避免切 NHPP 后搜索抖动 */}
          <AdvancedSection
            sectionId="adv-proactive"
            open={advOpenMap['adv-proactive'] === true}
            onToggle={toggleAdv}
          >
          <label
            style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12, cursor: 'pointer' }}
          >
            <input
              type="checkbox"
              checked={draft.enableRandomEvents !== false}
              onChange={(e) => {
                patch({ enableRandomEvents: e.target.checked });
                api.saveSettings({ enableRandomEvents: e.target.checked });
              }}
            />
            <span>{t('settings.enableRandomEvents')}<Hint text={t('settings.enableRandomEventsDesc')} /></span>
          </label>

          {/* 事件影响心情程度 */}
          <div style={{ marginTop: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
              <span>{t('settings.eventMoodImpact')}<Hint text={t('settings.eventMoodImpactDesc')} /></span>
              <span>{Math.round((draft.eventMoodImpact ?? 1) * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round((draft.eventMoodImpact ?? 1) * 100)}
              onChange={(e) => {
                const v = Number(e.target.value) / 100;
                patch({ eventMoodImpact: v });
                api.saveSettings({ eventMoodImpact: v });
              }}
              style={{ width: '100%', marginTop: 6 }}
            />
          </div>

          {/* 对话影响心情程度 */}
          <div style={{ marginTop: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
              <span>{t('settings.dialogueMoodImpact')}<Hint text={t('settings.dialogueMoodImpactDesc')} /></span>
              <span>{Math.round((draft.dialogueMoodImpact ?? 1) * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round((draft.dialogueMoodImpact ?? 1) * 100)}
              onChange={(e) => {
                const v = Number(e.target.value) / 100;
                patch({ dialogueMoodImpact: v });
                api.saveSettings({ dialogueMoodImpact: v });
              }}
              style={{ width: '100%', marginTop: 6 }}
            />
          </div>

          {/* 心情过渡指数 */}
          <div style={{ marginTop: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
              <span>{t('settings.moodSmoothing')}<Hint text={t('settings.moodSmoothingDesc')} /></span>
              <span>{Math.round((draft.moodSmoothing ?? 0.5) * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round((draft.moodSmoothing ?? 0.5) * 100)}
              onChange={(e) => {
                const v = Number(e.target.value) / 100;
                patch({ moodSmoothing: v });
                api.saveSettings({ moodSmoothing: v });
              }}
              style={{ width: '100%', marginTop: 6 }}
            />
          </div>

          {/* ===== 情绪与事件（高级可调） ===== */}
          <div id="sec-emoevent" className="section-title" style={{ marginTop: 16 }}>
            {t('settings.emoEventAdvanced')}
          </div>

          {/* 心情判定冷却 */}
          <div style={{ marginTop: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
              <span>{t('settings.moodJudgeCooldown')}<Hint text={t('settings.moodJudgeCooldownDesc')} /></span>
              <span>{Math.round((draft.moodJudgeCooldownMs ?? 20000) / 1000)}s</span>
            </div>
            <input
              type="range"
              min={0}
              max={60}
              step={1}
              value={Math.round((draft.moodJudgeCooldownMs ?? 20000) / 1000)}
              onChange={(e) => {
                const v = Number(e.target.value) * 1000;
                patch({ moodJudgeCooldownMs: v });
                api.saveSettings({ moodJudgeCooldownMs: v });
              }}
              style={{ width: '100%', marginTop: 6 }}
            />
          </div>

          {/* 心情判定回顾轮数 */}
          <div style={{ marginTop: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
              <span>{t('settings.moodJudgeHistory')}<Hint text={t('settings.moodJudgeHistoryDesc')} /></span>
              <span>{draft.moodJudgeHistory ?? 10}</span>
            </div>
            <input
              type="range"
              min={4}
              max={30}
              step={1}
              value={draft.moodJudgeHistory ?? 10}
              onChange={(e) => {
                const v = Number(e.target.value);
                patch({ moodJudgeHistory: v });
                api.saveSettings({ moodJudgeHistory: v });
              }}
              style={{ width: '100%', marginTop: 6 }}
            />
          </div>

          {/* 低好感冲突阈值 */}
          <div style={{ marginTop: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
              <span>{t('settings.eventNegAffinity')}<Hint text={t('settings.eventNegAffinityDesc')} /></span>
              <span>{draft.eventNegAffinity ?? 30}</span>
            </div>
            <input
              type="range"
              min={0}
              max={60}
              step={1}
              value={draft.eventNegAffinity ?? 30}
              onChange={(e) => {
                const v = Number(e.target.value);
                patch({ eventNegAffinity: v });
                api.saveSettings({ eventNegAffinity: v });
              }}
              style={{ width: '100%', marginTop: 6 }}
            />
          </div>

          {/* 高好感甜蜜阈值 */}
          <div style={{ marginTop: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
              <span>{t('settings.eventPosAffinity')}<Hint text={t('settings.eventPosAffinityDesc')} /></span>
              <span>{draft.eventPosAffinity ?? 70}</span>
            </div>
            <input
              type="range"
              min={40}
              max={100}
              step={1}
              value={draft.eventPosAffinity ?? 70}
              onChange={(e) => {
                const v = Number(e.target.value);
                patch({ eventPosAffinity: v });
                api.saveSettings({ eventPosAffinity: v });
              }}
              style={{ width: '100%', marginTop: 6 }}
            />
          </div>

          {/* 事件参考上下文条数 */}
          <div style={{ marginTop: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
              <span>{t('settings.eventHistory')}<Hint text={t('settings.eventHistoryDesc')} /></span>
              <span>{draft.eventHistory ?? 12}</span>
            </div>
            <input
              type="range"
              min={4}
              max={30}
              step={1}
              value={draft.eventHistory ?? 12}
              onChange={(e) => {
                const v = Number(e.target.value);
                patch({ eventHistory: v });
                api.saveSettings({ eventHistory: v });
              }}
              style={{ width: '100%', marginTop: 6 }}
            />
          </div>

          {/* 事件生成长度上限 */}
          <div style={{ marginTop: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
              <span>{t('settings.eventMaxTokens')}<Hint text={t('settings.eventMaxTokensDesc')} /></span>
              <span>{draft.eventMaxTokens ?? 700}</span>
            </div>
            <input
              type="range"
              min={200}
              max={1500}
              step={100}
              value={draft.eventMaxTokens ?? 700}
              onChange={(e) => {
                const v = Number(e.target.value);
                patch({ eventMaxTokens: v });
                api.saveSettings({ eventMaxTokens: v });
              }}
              style={{ width: '100%', marginTop: 6 }}
            />
          </div>

          {(draft.proactiveEngine ?? 'legacy') === 'legacy' && (draft.idleTimingMode ?? 'fixed') === 'random' && (
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 13, marginBottom: 6 }}>{t('settings.idleRandomTitle')}<Hint text={t('settings.idleRandomDesc')} /></div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                {t('settings.idleRandomMin')}
                <input
                  type="number"
                  min={1}
                  max={86400}
                  step={1}
                  style={{ width: 90 }}
                  value={draft.idleRandomMinSec ?? 60}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v > 0) saveRandomRange(v, draft.idleRandomMaxSec ?? 1800);
                  }}
                />
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                {t('settings.idleRandomMax')}
                <input
                  type="number"
                  min={1}
                  max={86400}
                  step={1}
                  style={{ width: 90 }}
                  value={draft.idleRandomMaxSec ?? 1800}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v > 0) saveRandomRange(draft.idleRandomMinSec ?? 60, v);
                  }}
                />
              </label>
            </div>
          </div>
          )}

{(draft.proactiveEngine ?? 'legacy') === 'legacy' && (
          <>
          {/* 切换聊天时的计时行为 */}
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 13, marginBottom: 6 }}>{t('settings.idleSwitchAction')}<Hint text={t('settings.idleSwitchActionDesc')} /></div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {[
                { v: 'pause' as const, l: t('settings.idleSwitchPause') },
                { v: 'reset' as const, l: t('settings.idleSwitchReset') },
                { v: 'continue' as const, l: t('settings.idleSwitchContinue') },
              ].map((opt) => {
                const active = (draft.idleSwitchAction || 'continue') === opt.v;
                return (
                  <button
                    key={opt.v}
                    className={active ? 'btn-primary' : 'btn-ghost'}
                    style={{ padding: '4px 10px', fontSize: 12 }}
                    onClick={() => {
                      patch({ idleSwitchAction: opt.v });
                      api.saveSettings({ idleSwitchAction: opt.v });
                    }}
                  >
                    {opt.l}
                  </button>
                );
              })}
            </div>
          </div>
          </>
          )}
          </AdvancedSection>

          {/* 主动消息记忆开关 */}
          <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              checked={!!draft.idleWriteMemory}
              onChange={(e) => {
                patch({ idleWriteMemory: e.target.checked });
                api.saveSettings({ idleWriteMemory: e.target.checked });
              }}
            />
            <div>
              <div style={{ fontSize: 13 }}>{t('settings.idleWriteMemory')}<Hint text={t('settings.idleWriteMemoryDesc')} /></div>
            </div>
          </div>

          </>
          )}

          {/* ===== ④ NHPP 智能调度参数（仅 nhpp 机制下显示） ===== */}

          {(draft.proactiveEngine ?? 'legacy') === 'nhpp' && (
            <div style={{ marginTop: 10, opacity: draft.idleEnabled === false ? 0.4 : 1 }}>
              {/* 勿扰窗口 */}
              <div style={{ fontSize: 13, marginBottom: 6 }}>{t('settings.proactiveDnd')}<Hint text={t('settings.proactiveDndDesc')} /></div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <input
                  type="checkbox"
                  checked={!!draft.proactiveDnd?.enabled}
                  onChange={(e) => {
                    const dnd = { enabled: e.target.checked, start: draft.proactiveDnd?.start || '01:00', end: draft.proactiveDnd?.end || '08:00' };
                    patch({ proactiveDnd: dnd });
                    api.saveSettings({ proactiveDnd: dnd });
                  }}
                />
                <ThemeDateTimeInput
                  type="time"
                  value={draft.proactiveDnd?.start || '01:00'}
                  onChange={(v) => {
                    const dnd = { enabled: draft.proactiveDnd?.enabled !== false, start: v, end: draft.proactiveDnd?.end || '08:00' };
                    patch({ proactiveDnd: dnd });
                    api.saveSettings({ proactiveDnd: dnd });
                  }}
                  style={{ width: 110 }}
                />
                <span style={{ fontSize: 12 }}>—</span>
                <ThemeDateTimeInput
                  type="time"
                  value={draft.proactiveDnd?.end || '08:00'}
                  onChange={(v) => {
                    const dnd = { enabled: draft.proactiveDnd?.enabled !== false, start: draft.proactiveDnd?.start || '01:00', end: v };
                    patch({ proactiveDnd: dnd });
                    api.saveSettings({ proactiveDnd: dnd });
                  }}
                  style={{ width: 110 }}
                />
              </div>
              {/* 频率自适应（v2.3.92）：按用户回复间隔 EMA 动态调整发送强度 */}
              <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="checkbox"
                  checked={draft.proactiveAdaptiveEnabled !== false}
                  onChange={(e) => {
                    patch({ proactiveAdaptiveEnabled: e.target.checked });
                    api.saveSettings({ proactiveAdaptiveEnabled: e.target.checked });
                  }}
                />
                <div>
                  <div style={{ fontSize: 13 }}>{t('settings.proactiveAdaptive')}<Hint text={t('settings.proactiveAdaptiveDesc')} /></div>
                </div>
              </div>
              {/* 每日硬上限 + 新鲜度 */}
              <div style={{ display: 'flex', gap: 16, marginTop: 12, flexWrap: 'wrap' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                  {t('settings.proactiveDailyLimit')}
                  <input
                    type="number"
                    min={1}
                    max={50}
                    style={{ width: 70 }}
                    value={draft.proactiveDailyLimit ?? 5}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v >= 1) {
                        patch({ proactiveDailyLimit: v });
                        api.saveSettings({ proactiveDailyLimit: v });
                      }
                    }}
                  />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                  {t('settings.proactiveFreshness')}
                  <input
                    type="number"
                    min={1}
                    max={120}
                    style={{ width: 70 }}
                    value={draft.proactiveFreshnessMin ?? 10}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v >= 1) {
                        patch({ proactiveFreshnessMin: v });
                        api.saveSettings({ proactiveFreshnessMin: v });
                      }
                    }}
                  />
                </label>
              </div>
            </div>
          )}

          {/* ===== ⑤ 按聊天单独开关（经典定时机制生效；NHPP 有独立调度，不适用） ===== */}
          {(draft.proactiveEngine ?? 'legacy') === 'legacy' && chatList.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <div className="section-title" style={{ marginTop: 4 }}>
                {t('settings.idleAllChats')}<Hint text={t('settings.idleAllChatsDesc')} />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, opacity: draft.idleEnabled === false ? 0.4 : 1, pointerEvents: draft.idleEnabled === false ? 'none' : 'auto' }}>
                {draft.idleEnabled === false && (
                  <div data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>🔒 {t('settings.idleMasterOffHint')}</div>
                )}
                {chatList.map((c) => {
                  const key = `${c.chat_type}:${c.chat_id}`;
                  const cur = (draft.chatIdleEnabled || {})[key];
                  const effective = cur === undefined ? true : cur;
                  return (
                    <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 6px' }}>
                      <input
                        type="checkbox"
                        checked={effective}
                        onChange={(e) => {
                          const next = { ...(draft.chatIdleEnabled || {}), [key]: e.target.checked };
                          patch({ chatIdleEnabled: next });
                          api.saveSettings({ chatIdleEnabled: next });
                        }}
                      />
                      <span style={{ fontSize: 13 }}>
                        {c.chat_type === 'group' ? '👥' : '👤'} {c.name}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

        <div id="sec-sceneimage" className="section-title">{t('settings.sceneImage')}<Hint text={t('settings.sceneImageDesc')} /></div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 480 }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
              <span>{t('settings.sceneImageInterval')}<Hint text={t('settings.sceneImageIntervalDesc')} /></span>
              <span>{Math.round(draft.sceneImageIntervalSec ?? 120)}s</span>
            </div>
            <input
              type="range"
              min={10}
              max={600}
              step={10}
              value={Math.round(draft.sceneImageIntervalSec ?? 120)}
              onChange={(e) => {
                const v = Number(e.target.value);
                patch({ sceneImageIntervalSec: v });
                api.saveSettings({ sceneImageIntervalSec: v });
              }}
              style={{ width: '100%', marginTop: 6 }}
            />
          </div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
              {t('settings.sceneImageJudge')}
            </div>
            <CustomSelect
              value={draft.sceneImageJudge ?? 'llm'}
              onChange={(value) => {
                const v = value as 'llm' | 'heuristic';
                patch({ sceneImageJudge: v });
                api.saveSettings({ sceneImageJudge: v });
              }}
              style={{ padding: '6px 8px', borderRadius: 8, width: 260 }}
              options={[
                { value: 'llm', label: t('settings.sceneImageJudgeLLM') },
                { value: 'heuristic', label: t('settings.sceneImageJudgeHeuristic') },
              ]}
            />
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', marginTop: 4 }}>
            <input
              type="checkbox"
              checked={!!draft.asyncImageUseAvatar}
              onChange={(e) => patch({ asyncImageUseAvatar: e.target.checked })}
            />
            <span style={{ fontSize: 13 }}>{t('settings.asyncImageUseAvatar')}<Hint text={t('settings.asyncImageUseAvatarDesc')} /></span>
          </label>

          {/* ===== 自动生图 / 生视频调用确认（仅自动流程生效，手动不受影响） ===== */}
          <div style={{ marginTop: 14 }}>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>{t('settings.autoGenConfirm')}<Hint text={t('settings.autoGenConfirmDesc')} /></div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={draft.confirmBeforeAutoImage !== false}
                onChange={(e) => {
                  patch({ confirmBeforeAutoImage: e.target.checked });
                  api.saveSettings({ confirmBeforeAutoImage: e.target.checked });
                }}
              />
              <span style={{ fontSize: 13 }}>{t('settings.confirmBeforeAutoImage')}</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', marginTop: 4 }}>
              <input
                type="checkbox"
                checked={draft.confirmBeforeAutoVideo !== false}
                onChange={(e) => {
                  patch({ confirmBeforeAutoVideo: e.target.checked });
                  api.saveSettings({ confirmBeforeAutoVideo: e.target.checked });
                }}
              />
              <span style={{ fontSize: 13 }}>{t('settings.confirmBeforeAutoVideo')}</span>
            </label>
          </div>
        </div>

        {/* ===== 联网搜索 ===== */}
          {/* ===== v3.0.31 多行为主动调度：场景生图 / 朋友圈 / 随机事件 独立开关 + 主动程度 ===== */}
          <div id="sec-active-behaviors" className="section-title" style={{ marginTop: 16 }}>
            {t('settings.activeBehaviorsTitle')}<Hint text={t('settings.activeBehaviorsDesc')} />
          </div>
          {([
            { key: 'sceneImage' as const, label: t('settings.abSceneImage'), enabled: draft.sceneImageEnabled !== false, activity: draft.sceneImageActivity ?? 0.4 },
            { key: 'moment' as const, label: t('settings.abMoment'), enabled: draft.momentEnabled !== false, activity: draft.momentActivity ?? 0.4 },
            { key: 'randomEvent' as const, label: t('settings.abRandomEvent'), enabled: draft.randomEventEnabled !== false, activity: draft.randomEventActivity ?? 0.4 },
          ]).map((b) => (
            <div key={b.key} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '6px 0' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', minWidth: 160 }}>
                <input
                  type="checkbox"
                  checked={b.enabled}
                  onChange={(e) => {
                    patch({ [`${b.key}Enabled`]: e.target.checked } as any);
                    api.saveSettings({ [`${b.key}Enabled`]: e.target.checked });
                  }}
                />
                <span>{b.label}</span>
              </label>
              <span data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)', minWidth: 72 }}>{t('settings.abActivity')}</span>
              <input
                type="range" min={0} max={100} step={5}
                value={Math.round(b.activity * 100)}
                disabled={!b.enabled}
                aria-label={`${b.label} ${t('settings.abActivity')}`}
                onChange={(e) => {
                  const v = Number(e.target.value) / 100;
                  patch({ [`${b.key}Activity`]: v } as any);
                  api.saveSettings({ [`${b.key}Activity`]: v });
                }}
              />
              <span data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)', minWidth: 34 }}>{Math.round(b.activity * 100)}%</span>
            </div>
          ))}
          <div data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)', lineHeight: 1.6 }}>
            {t('settings.abActivityHint')}
          </div>
          {/* v3.0.32：各行为默认模型（跟随默认 / 指定模型）。角色可在人物编辑里单独覆盖。 */}
          <div id="sec-ab-models" className="section-title" style={{ marginTop: 12 }}>{t('settings.abModelsTitle')}</div>
          {([
            { key: 'sceneImage' as const, label: t('settings.abSceneImage') },
            { key: 'moment' as const, label: t('settings.abMoment') },
            { key: 'randomEvent' as const, label: t('settings.abRandomEvent') },
          ]).map((b) => {
            const sel = draft.activeBehaviorModels?.[b.key] || { mode: 'systemDefault' as const };
            return (
              <div key={b.key} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '4px 0' }}>
                <span style={{ fontSize: 13, minWidth: 160 }}>{b.label}</span>
                <CustomSelect
                  value={sel.mode === 'custom' ? `custom:${sel.modelId || ''}` : sel.mode}
                  onChange={(value) => {
                    const next = value.startsWith('custom:')
                      ? { mode: 'custom' as const, modelId: value.slice(7) }
                      : { mode: value as 'systemDefault' };
                    const updated = {
                      sceneImage: { mode: 'systemDefault' as const },
                      moment: { mode: 'systemDefault' as const },
                      randomEvent: { mode: 'systemDefault' as const },
                      ...(draft.activeBehaviorModels || {}),
                      [b.key]: next,
                    } as ActiveBehaviorModelsConfig;
                    patch({ activeBehaviorModels: updated });
                    api.saveSettings({ activeBehaviorModels: updated });
                  }}
                  options={[
                    { value: 'systemDefault', label: t('settings.abModelSystemDefault') },
                    ...(draft.models || []).filter((m) => m.enabled).map((m) => ({
                      value: `custom:${m.id}`,
                      label: `${m.name}（${m.model}）`,
                    })),
                  ]}
                />
              </div>
            );
          })}
          <div data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)', lineHeight: 1.6 }}>
            {t('settings.abModelsHint')}
          </div>

        {/* ===== 聊天时间显示设置（v3.0.30：微信式时间分组阈值）===== */}
        <div id="sec-chat-time" className="section-title" style={{ marginTop: 18 }}>
          {t('settings.chatTimeGroup')}<Hint text={t('settings.chatTimeGroupDesc')} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, maxWidth: 560, fontSize: 12 }}>
          <span>{t('settings.chatTimeGroupThreshold')}</span>
          <CustomSelect
            value={String(draft?.chatTimeGroupMinutes ?? 5)}
            onChange={(value) => {
              const v = Number(value);
              patch({ chatTimeGroupMinutes: v });
              api.saveSettings({ chatTimeGroupMinutes: v });
            }}
            options={[
              { value: '1', label: t('settings.chatTimeGroupOption', { n: 1 }) },
              { value: '5', label: t('settings.chatTimeGroupOption', { n: 5 }) },
              { value: '10', label: t('settings.chatTimeGroupOption', { n: 10 }) },
              { value: '30', label: t('settings.chatTimeGroupOption', { n: 30 }) },
              { value: '60', label: t('settings.chatTimeGroupOption', { n: 60 }) },
            ]}
          />
        </div>

        </div>{/* end cat-proactive */}
        <div id="cat-social" ref={(el) => { catRefs.current['cat-social'] = el; }} className="settings-category">
          {/* ===== 我的角色卡（自我身份） ===== */}
          <div id="sec-self" className="section-title" style={{ marginTop: 16 }}>{t('self.title')}</div>
          <div
            className="theme-card"
            style={{ cursor: 'pointer', maxWidth: 420 }}
            onClick={() => setSub('self')}
          >
            <div
              className="theme-swatch"
              style={{ background: 'linear-gradient(135deg,#ff8fb1,#42b4e8)' }}
            />
            <div>
              <div style={{ fontWeight: 600 }}>{t('self.manage')}<Hint text={t('self.enter')} /></div>
            </div>
          </div>

          {/* ===== 世界书 / 记忆（全局默认 + 自动记忆） ===== */}
          <div id="sec-worldbook" className="section-title" style={{ marginTop: 16 }}>{t('worldbook.title')}</div>
          <div className="field" style={{ maxWidth: 340 }}>
            <label>{t('settings.defaultWorldbook')}<Hint text={t('settings.defaultWorldbookDesc')} /></label>
            <SelectMenu
              value={draft.defaultWorldBookId || ''}
              onChange={(v) => {
                patch({ defaultWorldBookId: v });
                api.saveSettings({ defaultWorldBookId: v });
              }}
              options={[
                { value: '', label: t('worldbook.none') },
                ...worldBooks.map((w) => ({ value: w.id, label: w.name })),
              ]}
            />
          </div>

          {/* 自动记忆开关 */}
          <label
            style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12, cursor: 'pointer' }}
          >
            <input
              type="checkbox"
              checked={!!draft.enableAutoMemory}
              onChange={(e) => {
                patch({ enableAutoMemory: e.target.checked });
                api.saveSettings({ enableAutoMemory: e.target.checked });
              }}
            />
            <span>{t('settings.autoMemory')}<Hint text={t('settings.autoMemoryDesc')} /></span>
          </label>

          {/* ===== 记忆提示词（v2.3.36）：总结/注入两条提示词，AI 自动提炼与手动总结共用，失焦落盘 ===== */}
          <div style={{ marginTop: 12, paddingTop: 8 }}>
            <div id="sec-memory-prompts" style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>{t('settings.memoryPromptsTitle')}</div>
            <div style={{ fontSize: 13, marginBottom: 6 }}>
              {t('settings.memorySummarizePromptLabel')}<Hint text={t('settings.memorySummarizePromptDesc')} />
            </div>
            <textarea
              value={summarizePromptLocal}
              onChange={(e) => setSummarizePromptLocal(e.target.value)}
              onBlur={() => saveMemoryPrompt('memorySummarizePrompt', summarizePromptLocal)}
              rows={12}
              spellCheck={false}
              style={{ width: '100%', maxWidth: 560, display: 'block', fontFamily: 'ui-monospace, Consolas, monospace', fontSize: 12, lineHeight: 1.5, resize: 'vertical' }}
            />
            <button
              onClick={() => saveMemoryPrompt('memorySummarizePrompt', DEFAULT_MEMORY_SUMMARIZE_PROMPT)}
              style={{ marginTop: 4, fontSize: 12 }}
            >
              {t('settings.memoryPromptsReset')}
            </button>
            <div style={{ fontSize: 13, margin: '12px 0 6px' }}>
              {t('settings.memoryInjectPromptLabel')}<Hint text={t('settings.memoryInjectPromptDesc')} />
            </div>
            <textarea
              value={injectPromptLocal}
              onChange={(e) => setInjectPromptLocal(e.target.value)}
              onBlur={() => saveMemoryPrompt('memoryInjectPrompt', injectPromptLocal)}
              rows={10}
              spellCheck={false}
              style={{ width: '100%', maxWidth: 560, display: 'block', fontFamily: 'ui-monospace, Consolas, monospace', fontSize: 12, lineHeight: 1.5, resize: 'vertical' }}
            />
            <button
              onClick={() => saveMemoryPrompt('memoryInjectPrompt', DEFAULT_MEMORY_INJECT_PROMPT)}
              style={{ marginTop: 4, fontSize: 12 }}
            >
              {t('settings.memoryPromptsReset')}
            </button>
          </div>

          {/* AI 自动判定关系值开关 */}
          <label
            style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12, cursor: 'pointer' }}
          >
            <input
              type="checkbox"
              checked={draft.autoRelationship !== false}
              onChange={(e) => {
                patch({ autoRelationship: e.target.checked });
                api.saveSettings({ autoRelationship: e.target.checked });
              }}
            />
            <span>{t('settings.autoRelationship')}<Hint text={t('settings.autoRelationshipDesc')} /></span>
          </label>

          {/* AI 自动发朋友圈开关 */}
          <label
            style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12, cursor: 'pointer' }}
          >
            <input
              type="checkbox"
              checked={draft.autoMoments !== false}
              onChange={(e) => {
                patch({ autoMoments: e.target.checked });
                api.saveSettings({ autoMoments: e.target.checked });
              }}
            />
            <span>{t('settings.autoMoments')}<Hint text={t('settings.autoMomentsDesc')} /></span>
          </label>

          {/* ===== v3.0.18 日记与隐私（无条件挂载，折叠仅视觉隐藏）===== */}
          <div id="sec-diary-privacy" className="section-title" style={{ marginTop: 16 }}>
            {t('settings.diaryPrivacyTitle')}
          </div>
          <label
            style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, cursor: 'pointer' }}
          >
            <input
              type="checkbox"
              checked={draft?.diaryAutoSummarize !== false}
              onChange={(e) => {
                patch({ diaryAutoSummarize: e.target.checked });
                api.saveSettings({ diaryAutoSummarize: e.target.checked });
              }}
            />
            <span>{t('settings.diaryAutoSummarize')}
              <Hint text={t('settings.diaryAutoSummarizeDesc')} />
              <Hint text={t('settings.diaryAutoSummarizeV3025')} />
            </span>
          </label>
          <div data-theme-text style={{ marginTop: 10, fontSize: 12.5, lineHeight: 1.7, color: 'var(--color-text)' }}>
            <div>{t('settings.diaryStatus')}：{encStatus?.status ?? 'unknown'}</div>
            <div>{t('settings.diarySecurity')}</div>
            <div>{t('settings.diaryKeyHint')}</div>
          </div>

          {/* ===== v3.0.24 按人物留言配置：全局按 roleId（跨身份），与可见人物名单解耦 ===== */}
          <div id="sec-diary-comment-schedule" className="section-title" style={{ marginTop: 14 }}>
            {t('diary.commentSchedule')}
          </div>
          <div className="diary-role-list" style={{ border: '1px solid var(--color-border)', borderRadius: 6, padding: 8 }}>
            {commentRoles.length === 0 && <div className="diary-hint">{t('diary.noRoles')}</div>}
            {commentRoles.map((role) => {
              const cfg = draft?.diaryCommentSchedules?.[role.id] || defaultDiaryCommentConfig();
              const setCfg = (next: DiaryCommentConfig): void => patchDiarySchedule(role.id, next);
              const setNormal = (next: Partial<DiaryCommentConfig['normal']>): void =>
                setCfg({ ...cfg, normal: { ...cfg.normal, ...next } });
              const mode: DiaryCommentMode = cfg.mode === 'nhpp' ? 'nhpp' : 'normal';
              const trigger: NormalTrigger = cfg.normal?.trigger || 'delay';
              return (
                <div key={role.id} className="diary-comment-config">
                  <label className="diary-check">
                    <input
                      type="checkbox"
                      aria-label={t('diary.enablePerRole')}
                      checked={cfg.enabled === true}
                      onChange={(e) => setCfg({ ...cfg, enabled: e.target.checked })}
                    />
                    <span className="diary-role-name">{role.name}</span>
                  </label>
                  {cfg.enabled === true && (
                    <div className="diary-comment-config-body">
                      <div className="diary-reply-compose">
                        {(['normal', 'nhpp'] as DiaryCommentMode[]).map((m) => (
                          <button
                            type="button"
                            key={m}
                            className={mode === m ? 'btn-primary' : 'btn-ghost'}
                            onClick={() => setCfg({ ...cfg, mode: m })}
                          >
                            {t(m === 'normal' ? 'diary.commentModeNormal' : 'diary.commentModeNhpp')}
                          </button>
                        ))}
                      </div>
                      {mode === 'normal' ? (
                        <div className="diary-comment-config-body">
                          <div className="diary-reply-compose">
                            {(['window', 'delay', 'fixed'] as NormalTrigger[]).map((v) => (
                              <button
                                type="button"
                                key={v}
                                className={trigger === v ? 'btn-primary' : 'btn-ghost'}
                                onClick={() => setNormal({ trigger: v })}
                              >
                                {t(v === 'window' ? 'diary.triggerWindow' : v === 'delay' ? 'diary.triggerDelay' : 'diary.triggerFixed')}
                              </button>
                            ))}
                          </div>
                          {trigger === 'window' && (
                            <div className="diary-reply-compose">
                              <label className="diary-field">
                                <span>{t('diary.windowStart')}</span>
                                <ThemeDateTimeInput type="time" value={cfg.normal?.window?.start || '08:00'} onChange={(v) => setNormal({ trigger, window: { start: v, end: cfg.normal?.window?.end || '22:00' } })} />
                              </label>
                              <label className="diary-field">
                                <span>{t('diary.windowEnd')}</span>
                                <ThemeDateTimeInput type="time" value={cfg.normal?.window?.end || '22:00'} onChange={(v) => setNormal({ trigger, window: { start: cfg.normal?.window?.start || '08:00', end: v } })} />
                              </label>
                            </div>
                          )}
                          {trigger === 'delay' && (
                            <label className="diary-field">
                              <span>{t('diary.delayMinutes')}</span>
                              <input type="number" min={1} max={1440} value={cfg.normal?.delayMinutes ?? 30} onChange={(e) => setNormal({ trigger, delayMinutes: Math.max(1, Math.min(1440, Number(e.target.value) || 1)) })} />
                            </label>
                          )}
                          {trigger === 'fixed' && (
                            <label className="diary-field">
                              <span>{t('diary.fixedTime')}</span>
                              <ThemeDateTimeInput type="time" value={cfg.normal?.fixedTime || '09:00'} onChange={(v) => setNormal({ trigger, fixedTime: v })} />
                            </label>
                          )}
                        </div>
                      ) : (
                        <div className="diary-reply-compose">
                          <label className="diary-field">
                            <span>{t('settings.proactiveDailyLimit')}</span>
                            <input type="number" min={1} max={99} value={cfg.nhppOverride?.dailyLimit ?? 5} onChange={(e) => setCfg({ ...cfg, nhppOverride: { ...cfg.nhppOverride, dailyLimit: Math.max(1, Number(e.target.value) || 1) } })} />
                          </label>
                          <label className="diary-field">
                            <span>{t('settings.proactiveFreshnessMin')}</span>
                            <input type="number" min={0} max={1440} value={cfg.nhppOverride?.freshnessMin ?? 10} onChange={(e) => setCfg({ ...cfg, nhppOverride: { ...cfg.nhppOverride, freshnessMin: Math.max(0, Number(e.target.value) || 0) } })} />
                          </label>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* 高级设置折叠区（v2.3.102 需求 3）：朋友圈视频生成 / 每日上限 / 敏感度 —— 低频项收进此项的高级设置。 */}
          <AdvancedSection
            sectionId="adv-social"
            open={advOpenMap['adv-social'] === true}
            onToggle={toggleAdv}
          >
          {/* 朋友圈视频生成开关（独立开关，需配置生视频模型） */}
          <label
            style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12, cursor: 'pointer' }}
          >
            <input
              type="checkbox"
              checked={draft.momentsVideoEnabled === true}
              onChange={(e) => {
                patch({ momentsVideoEnabled: e.target.checked });
                api.saveSettings({ momentsVideoEnabled: e.target.checked });
              }}
            />
            <span>{t('settings.momentsVideo')}</span>
          </label>
          <div data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 4 }}>
            {t('settings.momentsVideoDesc')}
            {!(draft.videoGen && draft.videoGen.enabled && draft.videoGen.baseUrl && draft.videoGen.apiKey) && (
              <span data-theme-text style={{ color: 'var(--color-warn, #e6a23c)' }}> {t('settings.momentsVideoNoModel')}</span>
            )}
          </div>

          {/* 朋友圈每日上限 */}
          <div style={{ marginTop: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
              <span>{t('settings.dailyMomentLimit')}<Hint text={t('settings.dailyMomentLimitDesc')} /></span>
              <span>{draft.dailyMomentLimit === 0 ? t('moments.unlimited') : (draft.dailyMomentLimit ?? 5)}</span>
            </div>
            <input
              type="range"
              min={1}
              max={20}
              step={1}
              value={draft.dailyMomentLimit ?? 5}
              onChange={(e) => {
                const v = Number(e.target.value);
                patch({ dailyMomentLimit: v });
                api.saveSettings({ dailyMomentLimit: v });
              }}
              style={{ width: '100%', marginTop: 6 }}
            />
          </div>

          {/* 朋友圈敏感程度 */}
          <div style={{ marginTop: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
              <span>{t('settings.momentsSensitivity')}<Hint text={t('settings.momentsSensitivityDesc')} /></span>
              <span>{Math.round((draft.momentsSensitivity ?? 0.5) * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round((draft.momentsSensitivity ?? 0.5) * 100)}
              onChange={(e) => {
                const v = Number(e.target.value) / 100;
                patch({ momentsSensitivity: v });
                api.saveSettings({ momentsSensitivity: v });
              }}
              style={{ width: '100%', marginTop: 6 }}
            />
          </div>
          </AdvancedSection>
        </div>{/* end cat-social */}
        </>)}
        {/* ===== 群聊互聊（流式并行 / 调度 / 自动接话 / 主动续聊） ===== */}
        {/* 模型管理分区已独立为二级菜单页（view=models）：仅 modelsOnly 模式渲染 */}
        {onlyModels && (<>
        <div id="cat-models" className="settings-category">

        {/* ===== 全局模型参数（默认值；模型编辑器内可单独覆盖） ===== */}
        <div id="sec-globalparams" className="section-title">{t('settings.globalModelParams')}<Hint text={t('settings.globalModelParamsDesc')} /></div>
        <div className="field" style={{ maxWidth: 340 }}>
          <label>{t('settings.enableStreaming')}<Hint text={t('settings.globalStreamDesc')} /></label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={!!draft.enableStreaming}
              onChange={(e) => patch({ enableStreaming: e.target.checked })}
            />
            <span>{draft.enableStreaming ? t('model.streamOn') : t('model.streamOff')}</span>
          </label>
        </div>
        {([
          { key: 'temperature' as const, label: t('settings.globalTemperature'), min: 0, max: 2, step: 0.01, def: 1 },
          { key: 'topP' as const, label: t('settings.globalTopP'), min: 0, max: 1, step: 0.01, def: 1 },
          { key: 'topK' as const, label: t('settings.globalTopK'), min: 0, max: 50, step: 1, def: 0 },
        ]).map((row) => {
          const val = draft.globalModelParams?.[row.key] ?? row.def;
          return (
            <div className="field" style={{ maxWidth: 340 }} key={row.key}>
              <label>{row.label}</label>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="range"
                  min={row.min}
                  max={row.max}
                  step={row.step}
                  value={val}
                  onChange={(e) =>
                    patch({ globalModelParams: { ...(draft.globalModelParams || {}), [row.key]: Number(e.target.value) } })
                  }
                  style={{ flex: 1, minWidth: 0 }}
                />
                <input
                  type="number"
                  min={row.min}
                  max={row.max}
                  step={row.step}
                  value={val}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (!Number.isNaN(v))
                      patch({ globalModelParams: { ...(draft.globalModelParams || {}), [row.key]: Math.max(row.min, Math.min(row.max, v)) } });
                  }}
                  style={{ width: 92 }}
                />
              </div>
            </div>
          );
        })}

        {/* ===== 模型参数预设入口说明（T05）：预设本体在各模型的「编辑」弹窗内，此处为搜索锚点与入口提示 ===== */}
        <div id="sec-model-presets" className="section-title" style={{ marginTop: 16 }}>
          {t('model.preset.title')}
          <Hint text={t('model.preset.entryHint')} />
        </div>
        <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', lineHeight: 1.6, marginBottom: 4 }}>
          {t('model.preset.entryDesc')}
        </div>

        {/* ===== 伪流式输出（v2.3.39：由常规设置移入模型管理；与流式输出互斥）===== */}
        <div id="sec-pseudostream" className="section-title" style={{ marginTop: 16 }}>{t('settings.pseudoStream')}</div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: draft.enableStreaming !== false ? 'not-allowed' : 'pointer' }}>
          <input
            type="checkbox"
            checked={draft.pseudoStreamEnabled === true}
            disabled={draft.enableStreaming !== false}
            onChange={(e) => patch({ pseudoStreamEnabled: e.target.checked })}
          />
          <span>{t('settings.pseudoStreamOn')}<Hint text={t('settings.pseudoStreamDesc')} /></span>
        </label>
        {draft.enableStreaming !== false && (
          <div data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 6 }}>
            {t('settings.pseudoStreamStreamOnHint')}
          </div>
        )}
        <div style={{ fontSize: 13, marginTop: 12, marginBottom: 6 }}>{t('settings.pseudoStreamAnimSpeed')}<Hint text={t('settings.pseudoStreamAnimSpeedDesc')} /></div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, maxWidth: 340 }}>
          <input
            type="range"
            min={PSEUDO_SPEED_MIN}
            max={PSEUDO_SPEED_MAX}
            step={0.05}
            disabled={draft.pseudoStreamEnabled !== true || draft.enableStreaming !== false}
            value={draft.pseudoStreamSpeed ?? PSEUDO_SPEED_DEFAULT}
            onChange={(e) => patch({ pseudoStreamSpeed: clampPseudoSpeed(Number(e.target.value)) })}
            style={{ flex: 1 }}
          />
          <span data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)', minWidth: 92, textAlign: 'right' }}>
            {t('settings.pseudoStreamAnimSpeedValue', {
              s: (draft.pseudoStreamSpeed ?? PSEUDO_SPEED_DEFAULT).toFixed(2),
            })}
          </span>
        </div>

        {/* ===== 模型管理（含默认模型） ===== */}
        <div id="sec-modelmanage" className="section-title">{t('settings.modelManage')}<Hint text={t('settings.defaultModelHint')} /></div>

        {/* 深度思考等级：全局档位，实际仅对「模型管理」中标记为支持推理的模型生效 */}
        <div style={{ fontSize: 13, fontWeight: 600, marginTop: 4 }}>{t('settings.deepThink')}<Hint text={t('settings.deepThinkDesc')} /></div>
        <CustomSelect
          value={draft.deepThinkLevel || 'off'}
          onChange={(value) => patch({ deepThinkLevel: value as DeepThinkLevel })}
          style={{ padding: '6px 8px', borderRadius: 8, width: 260, marginTop: 6 }}
          options={[
            { value: 'off', label: t('settings.deepThinkOff') },
            { value: 'low', label: t('settings.deepThinkLow') },
            { value: 'medium', label: t('settings.deepThinkMedium') },
            { value: 'high', label: t('settings.deepThinkHigh') },
          ]}
        />

        {/* 识图模型（v2.3.51）：聊天中带图消息路由到该模型识别与回复；未设置时图片走原模型 */}
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>
            {t('settings.visionModel')}
            <Hint text={t('settings.visionModelHint')} />
          </span>
          <ComboBox
            style={{ width: 260 }}
            placeholder={t('settings.visionModelNone')}
            title={t('settings.visionModel')}
            value={visionQuery || (draft?.models || []).find((m) => m.id === draft?.visionModelId)?.name || ''}
            options={(draft?.models || []).filter((m) => m.enabled).map((m) => m.name)}
            onChange={(v) => {
              setVisionQuery(v);
              const hit = (draft?.models || []).find((m) => m.name === v);
              if (hit) patch({ visionModelId: hit.id });
              else if (!v.trim()) patch({ visionModelId: '' });
            }}
          />
          {draft?.visionModelId && (
            <button
              className="btn-ghost"
              style={{ padding: '3px 10px', fontSize: 12 }}
              onClick={() => patch({ visionModelId: '' })}
            >
              {t('settings.visionModelClear')}
            </button>
          )}
        </div>

        {/* ===== v3.0.60 向量模型设置（本地+云端，统一在“模型管理”中） ===== */}
        <div
          id="sec-vector-models"
          className="section-title"
          style={{ marginTop: 18 }}
        >
          {t('settings.vectorModelTitle')}
          <Hint text={t('settings.vectorModelDesc')} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
          {(draft?.vectorModels || []).map((vm) => (
            <div
              key={vm.id}
              style={{
                display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8,
                border: '1px solid var(--color-border)', borderRadius: 8,
                padding: '8px 10px', background: 'var(--color-input-bg)',
              }}
            >
              <span style={{ fontWeight: 600, fontSize: 13, minWidth: 150 }}>{vm.name}</span>
              <span
                style={{
                  fontSize: 11, borderRadius: 4, padding: '1px 6px',
                  background: vm.type === 'cloud' ? 'var(--color-primary)' : 'var(--color-hover)',
                  color: vm.type === 'cloud' ? 'var(--color-primary-text)' : 'var(--color-text)',
                }}
              >
                {vm.type === 'cloud' ? t('settings.vectorModelCloud') : t('settings.vectorModelLocal')}
              </span>
              <span style={{ fontSize: 12, color: 'var(--color-text-secondary)', minWidth: 120 }}>{vm.provider}</span>
              <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{vm.model}</span>
              <label
                style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto', cursor: 'pointer', fontSize: 12 }}
                onClick={() => toggleVectorModel(vm.id, !vm.enabled)}
              >
                <input
                  type="checkbox"
                  defaultChecked={vm.enabled !== false}
                  readOnly
                />
                {vm.enabled !== false ? t('settings.enabled') : t('settings.disabled')}
              </label>
              {vm.id === (draft?.activeVectorModelId || '') ? (
                <span style={{ fontSize: 11, color: 'var(--color-success)', marginLeft: 8 }}>{t('settings.vectorModelActive')}</span>
              ) : (
                <button
                  className="btn-ghost"
                  style={{ padding: '2px 8px', fontSize: 11 }}
                  onClick={() => setActiveVectorModel(vm.id)}
                >
                  {t('settings.vectorModelSetActive')}
                </button>
              )}
            </div>
          ))}
          <div style={{ display: 'flex', gap: 6, marginTop: 8 }} data-setting-label={t('settings.vectorModelTitle')}>
            <input
              id="vector-model-name"
              ref={vectorNameRef}
              type="text"
              placeholder={t('settings.vectorModelName')}
              value={vectorNewName}
              onChange={(e) => setVectorNewName(e.target.value)}
              style={{ flex: 1, padding: '6px 8px', borderRadius: 8, border: '1px solid var(--color-border)', background: 'var(--color-input-bg)', color: 'var(--color-text)' }}
            />
            <CustomSelect
              value={vectorNewType}
              onChange={(value) => setVectorNewType(value as 'local' | 'cloud')}
              style={{ padding: '6px 8px', borderRadius: 8, border: '1px solid var(--color-border)', background: 'var(--color-input-bg)', color: 'var(--color-text)', fontSize: 12 }}
              options={[
                { value: 'local', label: t('settings.vectorModelLocal') },
                { value: 'cloud', label: t('settings.vectorModelCloud') },
              ]}
            />
            <button
              className="btn-primary"
              disabled={!vectorNewName.trim()}
              onClick={addVectorModel}
              style={{ padding: '6px 12px', fontSize: 12 }}
            >
              {t('settings.vectorModelAdd')}
            </button>
          </div>
        </div>

        {/* 模型筛选：能力维度（视觉/工具/JSON/推理/NSFW）+ 分类维度（分组/标签），组内 OR、维度间 AND */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>{t('settings.modelFilter')}</span>
            {[
              { key: 'vision', label: t('model.capImages') },
              { key: 'tools', label: t('model.capTools') },
              { key: 'json', label: t('model.capJson') },
              { key: 'reasoning', label: t('model.supportsReasoning') },
              { key: 'nsfw', label: t('model.capNsfw') },
            ].map((f) => {
              const active = modelFilter.has(f.key);
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() =>
                    setModelFilter((prev) => {
                      const next = new Set(prev);
                      if (next.has(f.key)) next.delete(f.key);
                      else next.add(f.key);
                      return next;
                    })
                  }
                  style={{
                    padding: '3px 12px',
                    fontSize: 12,
                    borderRadius: 14,
                    cursor: 'pointer',
                    border: active ? '1px solid var(--color-primary)' : '1px solid var(--color-border)',
                    background: active ? 'var(--color-primary)' : 'var(--color-panel-alt)',
                    color: active ? 'var(--color-primary-text)' : 'var(--color-text)',
                  }}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>{t('settings.filterByGroup')}</span>
            {modelGroups.length === 0 ? (
              <span data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{t('settings.groupEmpty')}</span>
            ) : (
              modelGroups.map((g) => {
                const active = groupFilter.has(g.id);
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => toggleSet(setGroupFilter)(g.id)}
                    style={{
                      padding: '3px 12px',
                      fontSize: 12,
                      borderRadius: 14,
                      cursor: 'pointer',
                      border: `1px solid ${active ? g.color : 'var(--color-border)'}`,
                      background: active ? g.color : 'var(--color-panel-alt)',
                      color: active ? '#fff' : 'var(--color-text)',
                    }}
                  >
                    {g.name}
                  </button>
                );
              })
            )}
            <button
              type="button"
              onClick={() => toggleSet(setGroupFilter)('__ungrouped__')}
              style={{
                padding: '3px 12px',
                fontSize: 12,
                borderRadius: 14,
                cursor: 'pointer',
                border: groupFilter.has('__ungrouped__') ? '1px solid var(--color-primary)' : '1px solid var(--color-border)',
                background: groupFilter.has('__ungrouped__') ? 'var(--color-primary)' : 'var(--color-panel-alt)',
                color: groupFilter.has('__ungrouped__') ? 'var(--color-primary-text)' : 'var(--color-text)',
              }}
            >
              {t('settings.ungrouped')}
            </button>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>{t('settings.filterByTag')}</span>
            {allTags.length === 0 ? (
              <span data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{t('settings.noTags')}</span>
            ) : (
              allTags.map((tg) => {
                const active = tagFilter.has(tg);
                return (
                  <button
                    key={tg}
                    type="button"
                    onClick={() => toggleSet(setTagFilter)(tg)}
                    style={{
                      padding: '3px 12px',
                      fontSize: 12,
                      borderRadius: 14,
                      cursor: 'pointer',
                      border: active ? '1px solid var(--color-primary)' : '1px solid var(--color-border)',
                      background: active ? 'var(--color-primary)' : 'var(--color-panel-alt)',
                      color: active ? 'var(--color-primary-text)' : 'var(--color-text)',
                    }}
                  >
                    {tg}
                  </button>
                );
              })
            )}
          </div>
          {(modelFilter.size > 0 || groupFilter.size > 0 || tagFilter.size > 0) && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                type="button"
                className="btn-ghost"
                style={{ padding: '3px 10px', fontSize: 12 }}
                onClick={() => {
                  setModelFilter(new Set());
                  setGroupFilter(new Set());
                  setTagFilter(new Set());
                }}
              >
                {t('settings.filterClear')}
              </button>
              <span data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                {t('settings.filterMatch', {
                  n: filteredModels.length,
                  total: (draft.models || []).length,
                })}
              </span>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 8 }}>
          {filteredModels.map((m) => {
            const isDefault = draft.defaultModel === m.id;
            const isVision = draft.visionModelId === m.id;
            return (
              <div
                key={m.id}
                id={`model-card-${m.id}`}
                style={{
                  border: isDefault
                    ? '2px solid var(--color-primary)'
                    : '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '8px 12px',
                  minWidth: 200,
                  background: 'var(--color-panel-alt)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {m.name}
                    {isDefault && (
                      <span data-theme-text
                        style={{
                          fontSize: 10,
                          fontWeight: 600,
                          color: 'var(--color-primary-text)',
                          background: 'var(--color-primary)',
                          borderRadius: 8,
                          padding: '1px 7px',
                        }}
                      >
                        {t('settings.defaultBadge')}
                      </span>
                    )}
                    {isVision && (
                      <span data-theme-text
                        style={{
                          fontSize: 10,
                          fontWeight: 600,
                          color: 'var(--color-primary-ink)',
                          border: '1px solid var(--color-primary)',
                          borderRadius: 8,
                          padding: '1px 7px',
                        }}
                      >
                        {t('settings.visionBadge')}
                      </span>
                    )}
                  </strong>
                  <span data-theme-text
                    style={{
                      fontSize: 11,
                      color: m.enabled ? 'var(--color-primary-ink)' : 'var(--color-text-secondary)',
                    }}
                  >
                    {m.enabled ? t('settings.enabled') : t('settings.disabled')}
                  </span>
                </div>
                <div data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                  {providerLabel(m.provider)} · {m.model}
                </div>
                {((m.groupIds && m.groupIds.length > 0) || (m.tags && m.tags.length > 0)) && (
                  <div style={{ marginTop: 4, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    {(m.groupIds || [])
                      .map((gid) => modelGroups.find((g) => g.id === gid))
                      .filter((g): g is NonNullable<typeof g> => !!g)
                      .map((g) => (
                        <span
                          key={g.id}
                          style={{
                            fontSize: 11,
                            padding: '1px 7px',
                            borderRadius: 8,
                            color: '#fff',
                            background: g.color,
                          }}
                        >
                          {g.name}
                        </span>
                      ))}
                    {(m.tags || []).map((tg) => (
                      <span
                        key={tg}
                        style={{
                          fontSize: 11,
                          padding: '1px 7px',
                          borderRadius: 8,
                          border: '1px solid var(--color-border)',
                          background: 'var(--color-input-bg)',
                        }}
                      >
                        {tg}
                      </span>
                    ))}
                  </div>
                )}
                <div style={{ marginTop: 6, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button data-theme-text
                    className="btn-ghost"
                    style={{
                      padding: '3px 10px',
                      fontSize: 12,
                      color: isDefault ? 'var(--color-text-secondary)' : 'var(--color-primary-ink)',
                    }}
                    onClick={() => toggleDefault(m.id)}
                  >
                    {isDefault ? t('settings.unsetDefault') : t('settings.setDefault')}
                  </button>
                  <button
                    className="btn-ghost"
                    style={{ padding: '3px 10px', fontSize: 12 }}
                    onClick={() => {
                      setEditorInitial(m);
                      setEditorOpen(true);
                    }}
                  >
                    {t('common.edit')}
                  </button>
                  <button
                    className="btn-ghost"
                    style={{ padding: '3px 10px', fontSize: 12 }}
                    onClick={() => onModelCopy(m)}
                  >
                    {t('common.copy')}
                  </button>
                  <button data-theme-text
                    className="btn-ghost"
                    style={{ padding: '3px 10px', fontSize: 12, color: 'var(--color-danger-ink, #e06c75)' }}
                    onClick={() => onModelDelete(m.id)}
                  >
                    {t('common.delete')}
                  </button>
                </div>
              </div>
            );
          })}
          {(draft.models || []).length === 0 && (
            <div data-theme-text style={{ color: 'var(--color-text-secondary)', fontSize: 13 }}>
              {t('settings.noModels')}
            </div>
          )}
          {(modelFilter.size > 0 || groupFilter.size > 0 || tagFilter.size > 0) && filteredModels.length === 0 && (
            <div data-theme-text style={{ color: 'var(--color-text-secondary)', fontSize: 13 }}>
              {t('settings.filterNoMatch')}
            </div>
          )}
        </div>

        {/* 模型分组管理：创建 / 重命名 / 改色 / 删除（删除仅移出关联，不删模型） */}
        <div className="section-title" style={{ marginTop: 18 }}>{t('settings.modelGroups')}<Hint text={t('settings.modelGroupsDesc')} /></div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 8 }}>
          {modelGroups.map((g) => (
            <div
              key={g.id}
              style={{
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius-sm)',
                padding: '8px 10px',
                background: 'var(--color-panel-alt)',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                minWidth: 200,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <ThemeColorPicker
                  value={g.color}
                  onChange={(v) => recolorGroup(g.id, v)}
                  style={{ width: 24, height: 24, padding: 0, border: 'none', background: 'none', cursor: 'pointer' }}
                />
                <input
                  defaultValue={g.name}
                  key={g.name}
                  onBlur={(e) => renameGroup(g.id, e.target.value)}
                  placeholder={t('settings.groupNamePh')}
                  style={{ flex: 1, minWidth: 0, fontSize: 13 }}
                />
                <button data-theme-text
                  type="button"
                  className="btn-ghost"
                  style={{ padding: '2px 8px', fontSize: 12, color: 'var(--color-danger-ink, #e06c75)' }}
                  onClick={() => deleteGroup(g.id)}
                >
                  {t('settings.groupDelete')}
                </button>
              </div>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {MODEL_GROUP_COLORS.map((c) => (
                  <span
                    key={c}
                    onClick={() => recolorGroup(g.id, c)}
                    data-custom-title={c}
                    style={{
                      width: 16,
                      height: 16,
                      borderRadius: 8,
                      background: c,
                      cursor: 'pointer',
                      outline: g.color === c ? '2px solid var(--color-text)' : 'none',
                    }}
                  />
                ))}
              </div>
            </div>
          ))}
          <button className="btn-primary" style={{ alignSelf: 'flex-start' }} onClick={addGroup}>
            {t('settings.addGroup')}
          </button>
        </div>

        <button
          className="btn-primary"
          style={{ marginBottom: 6 }}
          onClick={() => {
            setEditorInitial(undefined);
            setEditorOpen(true);
          }}
        >
          {t('settings.addModel')}
        </button>

        {/* 模型能力检测：真实探针探测视觉/工具/JSON 支持与上下文窗口（已加入设置搜索索引，id=sec-modeldetect） */}
        <div id="sec-modeldetect" style={{ marginTop: 16 }}>
          <div className="section-title">{t('settings.modelCapability')}<Hint text={t('settings.detectAllDesc')} /></div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setDetectOptsOpen(true)}
              disabled={detectingAll}
            >
              {detectingAll ? t('model.detecting') : t('settings.detectAllModels')}
            </button>
          </div>
        </div>

        {/* 一键检测全部：先选择探测项（NSFW 默认不勾），避免对全部模型无差别发送成人内容探针 */}
        {detectOptsOpen && (
          <div
            className="modal-mask"
            onClick={() => setDetectOptsOpen(false)}
          >
            <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
              <div className="modal-head">
                <span>{t('settings.detectAllTitle')}</span>
                <span className="modal-close" onClick={() => setDetectOptsOpen(false)}>×</span>
              </div>
              <div className="modal-body">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 8 }}>
                  {([
                    ['images', t('model.capImages')],
                    ['tools', t('model.capTools')],
                    ['json', t('model.capJson')],
                    ['nsfw', t('model.capNsfw')],
                    ['thinkLevel', t('model.capThinkLevel')],
                  ] as const).map(([k, label]) => (
                    <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                      <input
                        type="checkbox"
                        checked={detectOpts[k]}
                        onChange={(e) => setDetectOpts((p) => ({ ...p, [k]: e.target.checked }))}
                      />
                      {label}
                    </label>
                  ))}
                </div>
                {/* NSFW 探针属于「真实发送成人内容请求」的敏感操作，保留醒目横幅提醒（不做图标化） */}
                <div data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)', background: 'var(--color-input-bg)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', padding: '8px 10px', marginBottom: 10 }}>
                  {t('settings.detectNsfwWarn')}
                </div>
                {/* 全不勾时禁止开跑（v2.3.38）：此前会静默跳过所有探针、什么都不测却报告结果，
                    用户误以为「探针判定全部不支持」 */}
                {!detectOpts.images && !detectOpts.tools && !detectOpts.json && !detectOpts.nsfw && !detectOpts.thinkLevel && (
                  <div data-theme-text style={{ fontSize: 12, color: 'var(--color-danger-ink, #e06c75)', marginBottom: 8 }}>
                    {t('settings.detectNeedOne')}
                  </div>
                )}
                <div className="row-actions">
                  <button
                    className="btn-primary"
                    disabled={detectingAll || (!detectOpts.images && !detectOpts.tools && !detectOpts.json && !detectOpts.nsfw && !detectOpts.thinkLevel)}
                    onClick={() => {
                      setDetectOptsOpen(false);
                      detectAllModels(detectOpts);
                    }}
                  >
                    {t('settings.detectStart')}
                  </button>
                  <button className="btn-ghost" onClick={() => setDetectOptsOpen(false)}>
                    {t('common.cancel')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ===== MCP 服务器（v2.3.17 新增）：stdio 接入，工具注入 supportsTools 模型的非流式请求 ===== */}
        <div id="sec-mcp" className="section-title" style={{ marginTop: 18 }}>{t('settings.mcp')}<Hint text={t('settings.mcpDesc')} /></div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
          <button className="btn-ghost" style={{ padding: '3px 10px', fontSize: 12 }} onClick={() => void refreshMcpStatus()}>
            {t('settings.mcpRefresh')}
          </button>
          <span data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
            {t('settings.mcpToolCount', { n: mcpStatusList.reduce((a, s2) => a + (s2.enabled ? s2.tools.length : 0), 0) })}
          </span>
        </div>
        {mcpStatusList.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
            {mcpStatusList.map((sv) => (
              <div key={sv.key} className="theme-card" style={{ maxWidth: 560, padding: '8px 12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span
                    style={{
                      width: 9, height: 9, borderRadius: '50%', flex: '0 0 auto',
                      background: !sv.enabled ? 'var(--color-text-secondary)' : sv.status === 'connected' ? 'var(--color-success)' : 'var(--color-danger)',
                    }}
                    data-custom-title={sv.error || sv.status}
                  />
                  <strong style={{ fontSize: 13 }}>{sv.key}</strong>
                  <span data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {sv.command}
                  </span>
                  <span data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                    {sv.enabled ? t('settings.mcpTools', { n: sv.tools.length }) : t('settings.mcpDisabled')}
                  </span>
                  <input
                    type="checkbox"
                    checked={sv.enabled}
                    onChange={async (e) => {
                      await api.mcpToggle(sv.key, e.target.checked);
                      void refreshMcpStatus();
                    }}
                    data-custom-title={t('settings.mcpToggleTitle')}
                  />
                  <button data-theme-text
                    className="btn-ghost"
                    style={{ padding: '2px 8px', fontSize: 12, color: 'var(--color-danger-ink, #e06c75)' }}
                    onClick={async () => {
                      await api.mcpRemove(sv.key);
                      void refreshMcpStatus();
                    }}
                  >
                    {t('common.delete')}
                  </button>
                </div>
                {sv.error && <div data-theme-text style={{ fontSize: 12, color: 'var(--color-danger-ink, #e06c75)', marginTop: 4 }}>{sv.error}</div>}
                {sv.enabled && sv.tools.length > 0 && (
                  <div data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 4 }}>
                    {sv.tools.map((tl: { name: string }) => tl.name).join(' · ')}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        {/* 添加 MCP 服务器 */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', maxWidth: 640 }}>
          <input aria-label={t('settings.mcpNamePh')} placeholder={t('settings.mcpNamePh')} value={mcpDraft.key} onChange={(e) => setMcpDraft({ ...mcpDraft, key: e.target.value })} style={{ width: 130 }} />
          <input aria-label={t('settings.mcpCmdPh')} placeholder={t('settings.mcpCmdPh')} value={mcpDraft.command} onChange={(e) => setMcpDraft({ ...mcpDraft, command: e.target.value })} style={{ width: 200 }} />
          <input aria-label={t('settings.mcpArgsPh')} placeholder={t('settings.mcpArgsPh')} value={mcpDraft.args} onChange={(e) => setMcpDraft({ ...mcpDraft, args: e.target.value })} style={{ width: 180 }} />
          <button
            className="btn-primary"
            style={{ padding: '6px 12px', fontSize: 12 }}
            onClick={async () => {
              try {
                await api.mcpAdd({
                  key: mcpDraft.key,
                  config: {
                    command: mcpDraft.command.trim(),
                    args: mcpDraft.args.trim() ? mcpDraft.args.trim().split(/\s+/) : [],
                  },
                });
                setMcpDraft({ key: '', command: '', args: '' });
                showToast(t('settings.mcpAdded'));
                void refreshMcpStatus();
              } catch (e: any) {
                showToast(e?.message || String(e), { error: true });
              }
            }}
          >
            {t('settings.mcpAdd')}
          </button>
        <Hint text={t('settings.mcpAddDesc')} /></div>

        {/* ==========================================================================
            v2.3.94 需求 7：TTS / ASR / 生图 / 生视频 移入「模型设置」分区
            ==========================================================================
            为什么移：文本模型本来就在模型设置里，这四类服务的「Base URL / API Key / 模型」
            性质完全相同，却曾散落在「生成」分类下，导致用户配模型时找不到配TTS 的地方。
            移过来之后，「模型设置」= 所有 AI 能力的接入点，一处配齐。
            注意：以下四段内部仍使用 voice / imageGen / videoGen 的**扁平兼容字段**读写
            （如voice.ttsBaseUrl），改动仍即时落盘；多配置数组是唯一真源，
            由主进程 syncActiveMediaConfigs() 回写扁平字段，后端调用点零改动。*/}

        {/* ---------- 语音功能总入口（锚点：兼容旧搜索条目 sec-voice） ---------- */}
        <div id="sec-voice" className="section-title" style={{ marginTop: 20 }}>
          {t('settings.voice')}
          <Hint text={t('settings.mcfgMovedDesc')} />
        </div>

        {/* ---------- 语音识别引擎（v3.0.66：默认内置离线 tinyasr 中文模型；可切自定义 ASR API） ---------- */}
        <div id="sec-asr-engine" className="section-title" style={{ marginTop: 16 }}>
          {t('settings.asrEngineTitle')}
          <Hint text={t('settings.asrEngineDesc')} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 640, marginBottom: 14 }}>
          <label
            data-setting-label={t('settings.asrEngineBuiltin')}
            data-setting-group={t('settings.asrEngineTitle')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              cursor: 'pointer',
              padding: '8px 10px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--color-panel-alt)',
              border: voice.asrEngine === 'api' ? '1px solid var(--color-border)' : '1px solid var(--color-primary)',
            }}
          >
            <input
              type="radio"
              name="asr-engine"
              checked={voice.asrEngine !== 'api'}
              onChange={() => patchVoice({ asrEngine: 'builtin' })}
              aria-label={t('settings.asrEngineBuiltin')}
              data-setting-label={t('settings.asrEngineBuiltin')}
            />
            <span style={{ fontSize: 13, fontWeight: 600 }}>{t('settings.asrEngineBuiltin')}</span>
            <span
              style={{
                fontSize: 10,
                fontWeight: 600,
                color: 'var(--color-primary-text)',
                background: 'var(--color-primary)',
                borderRadius: 8,
                padding: '1px 7px',
              }}
            >
              {t('settings.asrEngineBuiltinBadge')}
            </span>
          </label>
          <div className="field-hint" style={{ marginLeft: 4 }}>{t('settings.asrEngineBuiltinDesc')}</div>
          {/* 内置模型语言（简体 / 繁体） */}
          <div id="sec-asr-builtin-lang" className="field" style={{ maxWidth: 280, marginLeft: 22 }}>
            <label>{t('settings.asrBuiltinLang')}</label>
            <SelectMenu
              value={voice.asrBuiltinLang === 'zh-Hant' ? 'zh-Hant' : 'zh-Hans'}
              onChange={(v) => patchVoice({ asrBuiltinLang: v === 'zh-Hant' ? 'zh-Hant' : 'zh-Hans' })}
              options={[
                { value: 'zh-Hans', label: t('settings.asrBuiltinLangHans') },
                { value: 'zh-Hant', label: t('settings.asrBuiltinLangHant') },
              ]}
            />
          </div>
          <label
            data-setting-label={t('settings.asrEngineApi')}
            data-setting-group={t('settings.asrEngineTitle')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              cursor: 'pointer',
              padding: '8px 10px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--color-panel-alt)',
              border: voice.asrEngine === 'api' ? '1px solid var(--color-primary)' : '1px solid var(--color-border)',
            }}
          >
            <input
              type="radio"
              name="asr-engine"
              checked={voice.asrEngine === 'api'}
              onChange={() => patchVoice({ asrEngine: 'api' })}
              aria-label={t('settings.asrEngineApi')}
              data-setting-label={t('settings.asrEngineApi')}
            />
            <span style={{ fontSize: 13, fontWeight: 600 }}>{t('settings.asrEngineApi')}</span>
          </label>
          <div className="field-hint" style={{ marginLeft: 4 }}>{t('settings.asrEngineApiDesc')}</div>
        </div>

        {/* ---------- ASR（语音输入）多配置 ---------- */}
        <MediaApiConfigEditor
          kind="asr"
          sectionId="sec-asr"
          titleKey="settings.mcfg.asrTitle"
          hintKey="settings.asrDesc"
          configs={asrConfigs}
          activeId={voice.activeAsrId}
          onChange={patchAsrConfigs}
          onActivate={() => { if (voice.asrEngine !== 'api') patchVoice({ asrEngine: 'api' }); }}
          modelPlaceholderKey="settings.mcfg.asrModelPh"
          modelOptions={asrModelList}
          refreshing={!!modelLoading.asr}
          onRefreshModels={(c) => void refreshModelList('asr', c.baseUrl, c.apiKey)}
        />

        {/* ---------- TTS（文本转语音）多配置 ---------- */}
        <MediaApiConfigEditor
          kind="tts"
          sectionId="sec-tts"
          titleKey="settings.mcfg.ttsTitle"
          hintKey="settings.ttsDesc"
          configs={ttsConfigs}
          activeId={voice.activeTtsId}
          onChange={patchTtsConfigs}
          showVoiceList
          roleBind
          modelOptions={ttsModelList}
          refreshing={!!modelLoading.tts}
          onRefreshModels={(c) => void refreshModelList('tts', c.baseUrl, c.apiKey)}
          voiceOptions={voiceOptions}
        />

        {/* ---------- TTS 全局朗读行为（自动播报 / 范围 / 缓存） ---------- */}
        <div id="sec-ttsplay" className="section-title" style={{ marginTop: 18 }}>
          {t('settings.mcfg.ttsPlayTitle')}
          <Hint text={t('settings.mcfg.ttsPlayDesc')} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 480 }}>
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              cursor: activeTtsReady ? 'pointer' : 'not-allowed',
            }}
          >
            <input
              type="checkbox"
              checked={!!voice.ttsAutoPlay}
              disabled={!activeTtsReady}
              onChange={(e) => patchVoice({ ttsAutoPlay: e.target.checked })}
            />
            <span style={{ fontSize: 13 }}>{t('settings.ttsAutoPlay')}</span>
          </label>
          {!activeTtsReady && (
            <div data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
              {t('settings.mcfg.noActiveTts')}
            </div>
          )}

          {/* 朗读范围（全局）：对话 / 旁白 / 人物心理，默认仅对话 */}
          <div>
            <div style={{ fontSize: 13, marginBottom: 6 }}>
              {t('settings.ttsScopes')}
              <Hint text={t('settings.ttsScopeDesc')} />
            </div>
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
              {([
                ['dialogue', 'settings.ttsScopeDialogue'],
                ['narration', 'settings.ttsScopeNarration'],
                ['psyche', 'settings.ttsScopePsyche'],
              ] as const).map(([k, key]) => (
                <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={k === 'dialogue' ? voice.ttsScopes?.dialogue !== false : !!voice.ttsScopes?.[k]}
                    onChange={(e) =>
                      patchVoice({
                        ttsScopes: {
                          dialogue: voice.ttsScopes?.dialogue !== false,
                          narration: !!voice.ttsScopes?.narration,
                          psyche: !!voice.ttsScopes?.psyche,
                          [k]: e.target.checked,
                        },
                      })
                    }
                  />
                  {t(key)}
                </label>
              ))}
            </div>
          </div>

          {/* 朗读缓存：默认复用已合成音频，重复朗读不消耗 token */}
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={!!voice.ttsRegenerate}
              onChange={(e) => patchVoice({ ttsRegenerate: e.target.checked })}
            />
            <span style={{ fontSize: 13 }}>
              {t('settings.ttsRegenerate')}
              <Hint text={t('settings.ttsRegenerateDesc')} />
            </span>
          </label>

          {/* ===== 语速 / 音调（由提供商原生参数实现，仅对支持该参数的协议生效） ===== */}
          <div style={{ marginTop: 12, paddingTop: 10 }}>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6, display: 'flex', alignItems: 'center' }}>
              {t('settings.ttsSpeedPitch')}
              <Hint text={t('settings.ttsSpeedPitchDesc')} />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, maxWidth: 420 }}>
              <span style={{ fontSize: 13, minWidth: 56 }}>{t('settings.ttsSpeed')}</span>
              <input
                type="range"
                min={TTS_SPEED_MIN}
                max={TTS_SPEED_MAX}
                step={0.05}
                value={voice.ttsSpeed ?? TTS_SPEED_DEFAULT}
                onChange={(e) => patchVoice({ ttsSpeed: Number(e.target.value) })}
                style={{ flex: 1 }}
              />
              <span data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)', minWidth: 52, textAlign: 'right' }}>
                {(voice.ttsSpeed ?? TTS_SPEED_DEFAULT).toFixed(2)}×
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, maxWidth: 420, marginTop: 6 }}>
              <span style={{ fontSize: 13, minWidth: 56 }}>{t('settings.ttsPitch')}</span>
              <input
                type="range"
                min={TTS_PITCH_MIN}
                max={TTS_PITCH_MAX}
                step={1}
                value={voice.ttsPitch ?? TTS_PITCH_DEFAULT}
                onChange={(e) => patchVoice({ ttsPitch: Number(e.target.value) })}
                style={{ flex: 1 }}
              />
              <span data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)', minWidth: 52, textAlign: 'right' }}>
                {(voice.ttsPitch ?? TTS_PITCH_DEFAULT) > 0 ? '+' : ''}
                {voice.ttsPitch ?? TTS_PITCH_DEFAULT}
              </span>
            </div>
          </div>

          {/* ===== 已适配的 TTS 提供商（用户明令：界面需列出当前支持的提供商） ===== */}
          <div style={{ marginTop: 12, paddingTop: 10 }}>
            <div id="sec-tts-providers" style={{ fontSize: 13, fontWeight: 600, marginBottom: 6, display: 'flex', alignItems: 'center' }}>
              {t('settings.ttsProviders')}
              <Hint text={t('settings.ttsProvidersDesc')} />
            </div>
            <div data-theme-text style={{ marginBottom: 8, fontSize: 12, color: 'var(--color-text-secondary)' }}>
              {t('settings.ttsProvidersLegend')}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 300, overflowY: 'auto', paddingRight: 4 }}>
              {TTS_PROVIDERS.map((p) => (
                <div
                  key={p.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    flexWrap: 'wrap',
                    padding: '6px 8px',
                    borderRadius: 8,
                    background: 'var(--color-panel-alt)',
                    border: '1px solid var(--color-border)',
                  }}
                >
                  <span style={{ fontSize: 13, fontWeight: 600 }}>{p.nameKey ? t(p.nameKey) : p.name}</span>
                  <Hint text={t(p.noteKey)} />
                  <span data-theme-text style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>{p.match}</span>
                  <span className="tts-prov-badge">
                    {p.site === 'both'
                      ? t('settings.ttsSiteBoth')
                      : p.site === 'cn'
                        ? t('settings.ttsSiteCn')
                        : p.site === 'intl'
                          ? t('settings.ttsSiteIntl')
                          : t('settings.ttsSiteGlobal')}
                  </span>
                  <span className={`tts-prov-badge${p.speed ? ' on' : ''}`}>
                    {t('settings.ttsSpeed')} {p.speed ? '✓' : '✕'}
                  </span>
                  <span className={`tts-prov-badge${p.pitch ? ' on' : ''}`}>
                    {t('settings.ttsPitch')} {p.pitch ? '✓' : '✕'}
                  </span>
                  <span className={`tts-prov-badge${p.voiceList ? ' on' : ''}`}>
                    {t('settings.ttsVoiceListShort')} {p.voiceList ? '✓' : '✕'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ---------- 人物音色绑定（v2.3.94 需求 8/9：已迁移到角色卡编辑器）----------
            这里不再渲染第二套可编辑表单：两处并存会让用户困惑，且可能互相覆盖
            settings.voice.ttsVoices[roleId]。设置页只保留一个跳转入口。 */}
        <div id="sec-ttsrole" className="section-title" style={{ marginTop: 18 }}>
          {t('settings.ttsVoicePerRole')}
          <Hint text={t('settings.ttsVoicePerRoleDesc')} />
        </div>
        <button
          type="button"
          className="btn-ghost"
          style={{ maxWidth: 420 }}
          onClick={() => onGoToContacts?.()}
          disabled={!onGoToContacts}
        >
          {t('settings.ttsPerRoleGoRoleCard')}
        </button>
        <div className="field-hint" style={{ maxWidth: 560 }}>
          {t('settings.ttsPerRoleGoRoleCardDesc')}
        </div>

        {/* ---------- 生图多配置 ---------- */}
        <div id="sec-imagegen" className="section-title" style={{ marginTop: 20 }}>
          {t('settings.imageGen')}
          <Hint text={t('settings.imageGenDesc')} />
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', marginBottom: 8 }}>
          <input
            type="checkbox"
            checked={!!imageGen.enabled}
            onChange={(e) => patchImageGen({ enabled: e.target.checked })}
          />
          <span style={{ fontSize: 13 }}>{t('settings.imageGenEnabled')}</span>
        </label>
        {/* v3.0.27：缺配置前置提示，避免用户误以为「生图只有前端、点了没反应」 */}
        {(!imageGen.enabled || !imageConfigs.some((c) => c.baseUrl && c.apiKey)) && (
          <div className="field-hint">
            {t('settings.imageGenMissingConfigHint')}
          </div>
        )}
        <MediaApiConfigEditor
          kind="image"
          sectionId="sec-imgcfg"
          titleKey="settings.mcfg.imageTitle"
          configs={imageConfigs}
          activeId={imageGen.activeImageId}
          onChange={patchImageConfigs}
          sizeLabelKey="settings.imageGenSize"
          sizeHintKey="settings.imageGenSizeDesc"
          modelPlaceholderKey="settings.imageGenModelPlaceholder"
          modelOptions={imgModelList}
          refreshing={!!modelLoading.img}
          onRefreshModels={(c) => void refreshModelList('img', c.baseUrl, c.apiKey)}
        />

        {/* ---------- 生视频多配置 ---------- */}
        <div id="sec-videogen" className="section-title" style={{ marginTop: 20 }}>
          {t('settings.videoGen')}
          <Hint text={t('settings.videoGenDesc')} />
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', marginBottom: 8 }}>
          <input
            type="checkbox"
            checked={!!videoGen.enabled}
            onChange={(e) => patchVideoGen({ enabled: e.target.checked })}
          />
          <span style={{ fontSize: 13 }}>{t('settings.videoGenEnabled')}</span>
        </label>
        {(!videoGen.enabled || !videoConfigs.some((c) => c.baseUrl && c.apiKey)) && (
          <div className="field-hint">
            {t('settings.videoGenMissingConfigHint')}
          </div>
        )}
        <MediaApiConfigEditor
          kind="video"
          sectionId="sec-vidcfg"
          titleKey="settings.mcfg.videoTitle"
          configs={videoConfigs}
          activeId={videoGen.activeVideoId}
          onChange={patchVideoConfigs}
          showDuration
          sizeLabelKey="settings.videoGenSize"
          sizeHintKey="settings.videoGenSizeDesc"
          modelPlaceholderKey="settings.imageGenModelPlaceholder"
          modelOptions={imgModelList}
          refreshing={!!modelLoading.img}
          onRefreshModels={(c) => void refreshModelList('img', c.baseUrl, c.apiKey)}
        />

        </div>{/* end cat-models */}
        </>)}
        {/* ===== 语音功能（ASR + TTS） ===== */}
        {!onlyModels && (<>
        <div id="cat-extensions" ref={(el) => { catRefs.current['cat-extensions'] = el; }} className="settings-category">
          {/* ===== 模型管理（子页面入口，类似字体 / 角色卡） ===== */}
          <div id="sec-models" className="section-title" style={{ marginTop: 16 }}>{t('settings.modelManage')}</div>
          <div
            className="theme-card"
            style={{ cursor: 'pointer', maxWidth: 420 }}
            onClick={() => setSub('models')}
          >
            <div
              className="theme-swatch"
              style={{ background: 'linear-gradient(135deg,#6a3aa8,#a1429c)' }}
            />
            <div>
              <div style={{ fontWeight: 600 }}>{t('settings.modelManage')}<Hint text={t('settings.modelManageEnter')} /></div>
            </div>
          </div>

        <div id="sec-websearch" className="section-title">{t('settings.webSearch')}<Hint text={t('settings.webSearchDesc')} /></div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 480 }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
              {t('settings.searchProvider')}
            </div>
            <CustomSelect
              value={draft.searchProvider ?? 'auto'}
              onChange={(value) => {
                const v = value as AppSettings['searchProvider'];
                patch({ searchProvider: v });
                api.saveSettings({ searchProvider: v });
              }}
              style={{ padding: '6px 8px', borderRadius: 8, width: 320 }}
              options={[
                { value: 'auto', label: t('settings.searchProviderAuto') },
                { value: 'bing', label: t('settings.searchProviderBing') },
                { value: 'baidu', label: t('settings.searchProviderBaidu') },
                { value: 'duckduckgo', label: t('settings.searchProviderDuckduckgo') },
                { value: 'tavily', label: t('settings.searchProviderTavily') },
                { value: 'serpapi', label: t('settings.searchProviderSerpapi') },
              ]}
            />
          </div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
              {t('settings.searchApiKey')}<Hint text={t('settings.searchApiKeyHint')} />
            </div>
            <input
              type="password"
              placeholder={t('settings.apiKey')}
              value={draft.searchApiKey ?? ''}
              style={{ width: 320 }}
              onChange={(e) => {
                const v = e.target.value;
                patch({ searchApiKey: v });
                api.saveSettings({ searchApiKey: v });
              }}
            />
          </div>
          <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', marginTop: 4 }}>
            <input
              type="checkbox"
              checked={!!draft.webSearchFetchPages}
              onChange={(e) => {
                const v = e.target.checked;
                patch({ webSearchFetchPages: v });
                api.saveSettings({ webSearchFetchPages: v });
              }}
              style={{ marginTop: 2 }}
            />
            <div>
              <div style={{ fontSize: 13, fontWeight: 600 }}>{t('settings.webSearchFetchPages')}<Hint text={t('settings.webSearchFetchPagesDesc')} /></div>
            </div>
          </label>
          <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', marginTop: 4 }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                {t('settings.webSearchFetchCount')}
              </div>
              <input
                type="number"
                aria-label={t('settings.webSearchFetchCount')}
                min={1}
                max={6}
                value={draft.webSearchFetchCount ?? 5}
                style={{ width: 120, padding: '6px 8px', borderRadius: 8 }}
                onChange={(e) => {
                  const v = Math.min(6, Math.max(1, Number(e.target.value) || 5));
                  patch({ webSearchFetchCount: v });
                  api.saveSettings({ webSearchFetchCount: v });
                }}
              />
            </div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                {t('settings.webSearchFetchTimeout')}
              </div>
              <input
                type="number"
                aria-label={t('settings.webSearchFetchTimeout')}
                min={2000}
                max={20000}
                step={1000}
                value={draft.webSearchFetchTimeout ?? 8000}
                style={{ width: 140, padding: '6px 8px', borderRadius: 8 }}
                onChange={(e) => {
                  const v = Math.min(20000, Math.max(2000, Number(e.target.value) || 8000));
                  patch({ webSearchFetchTimeout: v });
                  api.saveSettings({ webSearchFetchTimeout: v });
                }}
              />
            </div>
          </div>
        </div>

        {/* ===== 插件 ===== */}
        <div id="sec-plugins" className="section-title">{t('settings.plugins')}<Hint text={t('settings.pluginsDesc')} /></div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 560 }}>
          <label
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 10,
              cursor: 'pointer',
              padding: '10px 12px',
              borderRadius: 8,
              background: 'rgba(255,80,80,0.08)',
              border: '1px solid rgba(255,80,80,0.3)',
            }}
          >
            <input
              type="checkbox"
              checked={!!draft.pluginAllowJs}
              onChange={(e) => {
                const v = e.target.checked;
                patch({ pluginAllowJs: v });
                api.saveSettings({ pluginAllowJs: v });
              }}
              style={{ marginTop: 2 }}
            />
            <div>
              <div data-theme-text style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-danger-ink)' }}>
                {t('settings.pluginAllowJs')}<Hint text={t('settings.pluginAllowJsDesc')} />
              </div>
            </div>
          </label>

          <div style={{ fontSize: 13, fontWeight: 600 }}>{t('settings.pluginManage')}</div>
          {plugins.length === 0 ? (
            <div data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{t('settings.pluginEmpty')}</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {plugins.map((p) => (
                <div
                  key={p.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '8px 10px',
                    borderRadius: 8,
                    background: 'var(--color-bg-elevated, rgba(255,255,255,0.05))',
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{p.name}</div>
                    <div data-theme-text style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>
                      {p.source}
                      {p.description ? ` · ${p.description}` : ''}
                    </div>
                  </div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 12 }}>
                    <input
                      type="checkbox"
                      checked={!!p.enabled}
                      onChange={async (e) => {
                        await api.togglePlugin(p.id, e.target.checked);
                        refreshPlugins();
                      }}
                    />
                    {p.enabled ? t('settings.pluginEnabled') : t('settings.pluginDisabled')}
                  </label>
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ padding: '3px 10px', fontSize: 12 }}
                    onClick={async () => {
                      await api.removePlugin(p.id);
                      refreshPlugins();
                    }}
                  >
                    {t('settings.pluginRemove')}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, maxWidth: 560, fontSize: 12 }}>
          <span>{t('settings.chatTimeGroupThreshold')}</span>
          <CustomSelect
            value={String(draft?.chatTimeGroupMinutes ?? 5)}
            onChange={(value) => {
              const v = Number(value);
              patch({ chatTimeGroupMinutes: v });
              api.saveSettings({ chatTimeGroupMinutes: v });
            }}
            options={[
              { value: '1', label: t('settings.chatTimeGroupOption', { n: 1 }) },
              { value: '5', label: t('settings.chatTimeGroupOption', { n: 5 }) },
              { value: '10', label: t('settings.chatTimeGroupOption', { n: 10 }) },
              { value: '30', label: t('settings.chatTimeGroupOption', { n: 30 }) },
              { value: '60', label: t('settings.chatTimeGroupOption', { n: 60 }) },
            ]}
          />
        </div>

        {/* ===== 狗头军师完整插件（v3.0.30）===== */}
        <div id="sec-goutou" className="section-title" style={{ marginTop: 18 }}>
          {t('goutou.title')}<Hint text={t('goutou.desc')} />
        </div>
        <GoutouPluginPanel models={settings?.models || []} />

        {/* ===== 技能（Skill，v2.3.92）——纯指令注入，不执行脚本 ===== */}
        <div id="sec-skills" className="section-title" style={{ marginTop: 18 }}>
          {t('skill.title')}
          <Hint text={t('skill.desc')} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 640 }}>
          {/* 安全边界常驻展示：技能是「说明书」，不是可执行程序 */}
          <div data-theme-text
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 8,
              padding: '9px 12px',
              borderRadius: 8,
              background: 'rgba(90,140,255,0.10)',
              border: '1px solid rgba(90,140,255,0.32)',
              fontSize: 12,
              color: 'var(--color-text-secondary)',
            }}
          >
            <span style={{ fontSize: 13, lineHeight: '18px' }}>🔒</span>
            <div>
              <div data-theme-text style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-text)' }}>
                {t('skill.safetyNotice')}
                <Hint text={t('skill.safetyDetail')} />
              </div>
            </div>
          </div>

          {/* v2.3.93：内置技能说明——常驻告知「随念语内置 / 仅主 SKILL.md / 不执行脚本」 */}
          <div data-theme-text
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 8,
              padding: '9px 12px',
              borderRadius: 8,
              background: 'rgba(120,90,220,0.10)',
              border: '1px solid rgba(140,110,235,0.32)',
              fontSize: 12,
              color: 'var(--color-text-secondary)',
              lineHeight: 1.7,
            }}
          >
            <span style={{ fontSize: 13, lineHeight: '18px' }}>📦</span>
            <div>
              <div data-theme-text style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-text)' }}>
                {t('skill.builtinNotice')}
                <Hint text={t('skill.builtinDetail')} />
              </div>
            </div>
          </div>

          {/* 工具条：导入 + 作用域筛选 + 总数 */}
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <button className="btn-primary" style={{ padding: '5px 12px', fontSize: 12 }} onClick={() => void importSkillFile()}>
              {t('skill.import')}
            </button>
            <span data-setting-label={t('skill.scope')} style={{ display: 'contents' }}>
              <CustomSelect
                value={skillScopeFilter}
                onChange={(value) => setSkillScopeFilter(value as 'all' | SkillScope)}
                style={{ fontSize: 12, padding: '4px 6px' }}
                options={[
                  { value: 'all', label: t('skill.filterAll') },
                  { value: 'global', label: t('skill.scopeGlobal') },
                  { value: 'role', label: t('skill.scopeRole') },
                  { value: 'chat', label: t('skill.scopeChat') },
                ]}
              />
            </span>
            <span data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
              {t('skill.count', { n: skills.length })}
            </span>
          </div>

          {/* 技能包格式说明（供用户照着写 SKILL.md） */}
          <div data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)', lineHeight: 1.7 }}>
            <div data-theme-text style={{ fontWeight: 600, color: 'var(--color-text)' }}>{t('skill.format')}</div>
            {t('skill.formatDesc')}
          </div>

          {/* v2.3.93：被删除的内置技能 → 一键恢复入口（「安装即在列表」的可撤销实现） */}
          {dismissedBuiltins.length > 0 && (
            <div data-theme-text
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
                padding: '8px 11px',
                borderRadius: 8,
                background: 'var(--color-bg-elevated, rgba(255,255,255,0.05))',
                fontSize: 12,
                color: 'var(--color-text-secondary)',
              }}
            >
              <span>{t('skill.builtinRemoved')}</span>
              {dismissedBuiltins.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className="btn-ghost"
                  style={{ padding: '2px 10px', fontSize: 12 }}
                  onClick={() => void restoreBuiltin(b.id, b.name)}
                >
                  {t('skill.restoreBuiltin', { name: b.name })}
                </button>
              ))}
            </div>
          )}

          {visibleSkills.length === 0 ? (
            <div data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
              {skills.length === 0 && dismissedBuiltins.length === 0
                ? t('skill.empty')
                : t('skill.emptyFiltered')}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {visibleSkills.map((s) => (
                <div
                  key={s.id}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                    padding: '9px 11px',
                    borderRadius: 8,
                    background: 'var(--color-bg-elevated, rgba(255,255,255,0.05))',
                    opacity: s.enabled ? 1 : 0.55,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong style={{ fontSize: 13 }}>{s.name}</strong>
                    {/* v2.3.93：内置技能徽标——让用户一眼看出它不是自己导入的 */}
                    {s.builtin && (
                      <span data-theme-text
                        style={{
                          fontSize: 10.5,
                          padding: '1px 7px',
                          borderRadius: 9,
                          whiteSpace: 'nowrap',
                          background: 'rgba(140,110,235,0.20)',
                          color: 'var(--color-text)',
                        }}
                      >
                        {t('skill.builtinBadge')}
                      </span>
                    )}
                    <span
                      style={{
                        fontSize: 10.5,
                        padding: '1px 7px',
                        borderRadius: 9,
                        whiteSpace: 'nowrap',
                        background:
                          s.scope === 'global'
                            ? 'rgba(90,140,255,0.18)'
                            : s.scope === 'role'
                              ? 'rgba(80,200,140,0.18)'
                              : 'rgba(230,160,60,0.20)',
                      }}
                    >
                      {s.scope === 'global'
                        ? t('skill.scopeGlobal')
                        : s.scope === 'role'
                          ? t('skill.scopeRole')
                          : t('skill.scopeChat')}
                    </span>
                    <span data-theme-text style={{ fontSize: 11, color: 'var(--color-text-secondary)', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {s.description}
                    </span>
                    <span data-theme-text style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>
                      {s.enabled ? t('skill.enabled') : t('skill.disabled')}
                    </span>
                    <input
                      type="checkbox"
                      checked={!!s.enabled}
                      onChange={async (e) => {
                        await api.toggleSkill(s.id, e.target.checked);
                        refreshSkills();
                      }}
                    />
                    <button data-theme-text
                      type="button"
                      className="btn-ghost"
                      style={{ padding: '3px 10px', fontSize: 12, color: 'var(--color-danger-ink, #e06c75)' }}
                      onClick={async () => {
                        // 用应用内原生确认框（与项目其他破坏性操作一致），不用浏览器 window.confirm
                        const confirmed = await api.showConfirm!(
                          t('skill.removeConfirm', { name: s.name }),
                          t('skill.title')
                        );
                        if (!confirmed) return;
                        await api.removeSkill(s.id);
                        refreshSkills();
                      }}
                    >
                      {t('skill.remove')}
                    </button>
                  </div>
                  <div data-theme-text style={{ fontSize: 11, color: 'var(--color-text-secondary)', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    <span>
                      {t('skill.scope')}: {s.scope}
                      {(s.roleId || s.chatKey) ? ` · ${t('skill.target')}: ${s.roleId || s.chatKey}` : ''}
                    </span>
                    {s.version ? <span>{t('skill.version')}: {s.version}</span> : null}
                    {/* v2.3.93：内置技能标注来源为「随念语内置」而非来源文件名 */}
                    {s.builtin ? (
                      <span>
                        {t('skill.source')}: {t('skill.builtinSource')}
                      </span>
                    ) : (
                      s.sourceFile ? <span>{t('skill.source')}: {s.sourceFile}</span> : null
                    )}
                  </div>
                  {/* v2.3.93：内置有新版但用户改过正文 → 保留用户版本 + 可一键恢复内置版 */}
                  {s.builtinUpdateAvailable && (
                    <div data-theme-text
                      style={{ fontSize: 11, color: 'var(--color-warn, #e0a83c)', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}
                    >
                      <span>{t('skill.builtinUpdate')}</span>
                      <button
                        type="button"
                        className="btn-ghost"
                        style={{ padding: '2px 9px', fontSize: 11 }}
                        onClick={() => void restoreBuiltin(s.id, s.name)}
                      >
                        {t('skill.restoreBuiltin', { name: s.name })}
                      </button>
                    </div>
                  )}
                  {s.scriptBlocked && (
                    <div data-theme-text style={{ fontSize: 11, color: 'var(--color-warn, #e0a83c)' }}>
                      {t('skill.scriptBlocked', { fields: s.scriptFields || '' })}
                    </div>
                  )}
                  {s.truncated && <div data-theme-text style={{ fontSize: 11, color: 'var(--color-warn, #e0a83c)' }}>{t('skill.truncated')}</div>}
                </div>
              ))}
            </div>
          )}
        </div>

          {/* ===== 翻译（右键消息翻译文本） ===== */}
        <div id="sec-translation" className="section-title">{t('settings.translation')}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 480 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={!!draft.translationEnabled}
              onChange={(e) => patch({ translationEnabled: e.target.checked })}
            />
            <span style={{ fontSize: 13 }}>{t('settings.translationEnabled')}<Hint text={t('settings.translationEnabledDesc')} /></span>
          </label>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
              {t('settings.translationModel')}<Hint text={t('settings.translationModelDesc')} />
            </div>
            <SelectMenu
              value={draft.translationModelId || ''}
              style={{ width: '100%' }}
              onChange={(v) => patch({ translationModelId: v })}
              options={[
                { value: '', label: t('settings.voiceOff') },
                ...(draft.models || []).map((m) => ({ value: m.id, label: m.name })),
              ]}
            />
          </div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
              {t('settings.translationLang')}
            </div>
            <SelectMenu
              value={draft.translationLang || 'auto'}
              style={{ width: 200 }}
              onChange={(v) => patch({ translationLang: v as 'auto' | Lang })}
              options={[
                { value: 'auto', label: t('settings.translationLangAuto') },
                ...LANGS.map((l) => ({ value: l.key, label: l.label })),
              ]}
            />
          </div>
        </div>
        {/* ===== 音效 =====
             v2.3.107 需求 7：本区块已**移出**「扩展与工具」的高级设置折叠区，恢复为直接可见。
             用户实测反馈「调整不了软件内的消息音频之类的」——此前它被收进折叠区，
             叠加当时设置搜索整体失效（见 v2.3.107 需求 1），等于完全找不到。
             音效属于常用项（开关 / 音量 / 各提示音自定义），不应藏在高级设置里。 */}
        <div id="sec-sound" className="section-title">{t('settings.sound')}<Hint text={t('settings.soundCustomTip')} /></div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={!!sound.enabled}
            onChange={(e) => {
              const v = e.target.checked;
              saveSound({ ...sound, enabled: v });
            }}
          />
          <span>{t('settings.soundEnabled')}</span>
        </label>
        <div style={{ marginTop: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
            <span>{t('settings.soundVolume')}<Hint text={t('settings.soundDesc')} /></span>
            <span>{Math.round((sound.volume ?? 0.7) * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round((sound.volume ?? 0.7) * 100)}
            onChange={(e) => {
              const v = Number(e.target.value) / 100;
              saveSound({ ...sound, volume: v });
            }}
            style={{ width: '100%', marginTop: 6 }}
          />
        </div>

        {/* 各音效自定义（MP3 / WAV） */}
        <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 560 }}>
          {/* v3.0.44：音效主题管理 —— 仅「轻吟」+ 用户自建自定义主题。
              选择即落盘 + 失效缓存 + 试听代表音；自定义主题可新建空主题/改名/删除。 */}
          <div id="sec-sound-theme" style={{ marginTop: 14, paddingTop: 12 }}>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>{t('settings.soundTheme')}</div>
            <div data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginBottom: 8 }}>
              {t('settings.soundThemeDesc')}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              {SOUND_THEMES.map((th) => {
                const active = soundTheme === th;
                const label = t(SOUND_THEME_LABEL_KEYS[th]);
                return (
                  <span key={th} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <button
                      type="button"
                      className={active ? 'btn-primary' : 'btn-ghost'}
                      aria-pressed={active}
                      onClick={() => switchTheme(th)}
                    >
                      {label}
                    </button>
                    <button
                      type="button"
                      className="btn-ghost"
                      data-custom-title={`${t('settings.soundPreview')} · ${label}`}
                      aria-label={`${t('settings.soundPreview')} · ${label}`}
                      onClick={() => void previewThemeSound(th).then(notifySilentPreview)}
                    >
                      ▶
                    </button>
                  </span>
                );
              })}
            </div>
            <div style={{ fontSize: 13, fontWeight: 600, marginTop: 12, marginBottom: 6 }}>
              {t('settings.soundThemeCustom')}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <button type="button" className="btn-ghost" onClick={createEmptyTheme}>
                + {t('settings.soundThemeNew')}
              </button>
              {soundThemes.length === 0 && (
                <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                  {t('settings.soundThemeEmpty')}
                </span>
              )}
            </div>
            {soundThemes.map((cfg) => {
              const active = soundTheme === cfg.id;
              const renaming = renameThemeId === cfg.id;
              return (
                <div key={cfg.id} style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                  <button
                    type="button"
                    className={active ? 'btn-primary' : 'btn-ghost'}
                    aria-pressed={active}
                    onClick={() => switchTheme(cfg.id)}
                  >
                    {cfg.name}
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    data-custom-title={`${t('settings.soundPreview')} · ${cfg.name}`}
                    aria-label={`${t('settings.soundPreview')} · ${cfg.name}`}
                    onClick={() => void previewThemeSound(cfg.id).then(notifySilentPreview)}
                  >
                    ▶
                  </button>
                  {renaming ? (
                    <>
                      <input
                        type="text"
                        value={renameText}
                        maxLength={24}
                        aria-label={t('settings.soundThemeName')}
                        style={{ width: 160, fontSize: 12, padding: '4px 6px' }}
                        onChange={(e) => setRenameText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') renameTheme(cfg.id, renameText);
                          if (e.key === 'Escape') setRenameThemeId(null);
                        }}
                      />
                      <button type="button" className="btn-primary" onClick={() => renameTheme(cfg.id, renameText)}>
                        {t('common.save')}
                      </button>
                      <button type="button" className="btn-ghost" onClick={() => setRenameThemeId(null)}>
                        {t('common.cancel')}
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => { setRenameThemeId(cfg.id); setRenameText(cfg.name); }}
                      >
                        {t('settings.soundThemeRename')}
                      </button>
                      <button type="button" className="btn-ghost" onClick={() => void deleteTheme(cfg.id)}>
                        {t('settings.soundThemeDelete')}
                      </button>
                    </>
                  )}
                </div>
              );
            })}
            <div data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 8 }}>
              {t('settings.soundThemeCloneTip')}
            </div>
          </div>
          {SOUND_ROWS.map((row) => (
            <div
              key={row.type}
              style={{
                paddingTop: 12,
                marginTop: 14,
              }}
            >
              <div id={`sec-sound-row-${row.type}`} style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                {t(row.labelKey)}
              </div>
              <div data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginBottom: 8 }}>
                {t('settings.soundCurrent')}：{rowStatusText(row.type)}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn-ghost" onClick={() => void pickSound(row.type)}>
                  {t('settings.soundPick')}
                </button>
                <button className="btn-ghost" onClick={() => void previewSoundType(row.type)}>
                  {t('settings.soundPreview')}
                </button>
                <button className="btn-ghost" onClick={() => void resetSound(row.type)} disabled={resetRowDisabled(row.type)}>
                  {t('settings.soundReset')}
                </button>
              </div>
            </div>
          ))}
        </div>
        </div>{/* end cat-extensions */}
        <div id="cat-window" ref={(el) => { catRefs.current['cat-window'] = el; }} className="settings-category">
          {/* ===== 开机自启动 ===== */}
          <div id="sec-launch" className="section-title" style={{ marginTop: 16 }}>{t('settings.launchOnBoot')}</div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={!!draft.launchOnBoot}
              onChange={(e) => patch({ launchOnBoot: e.target.checked })}
            />
            <span>{t('settings.launchOnBoot')}<Hint text={t('settings.launchOnBootDesc')} /></span>
          </label>

        {/* ===== 软件更新（v2.3.45）：检查 GitHub Releases → 提醒 → 下载安装包 ===== */}
        <div id="sec-update" className="section-title" style={{ marginTop: 16 }}>{t('settings.updateTitle')}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button
            className="btn-ghost"
            disabled={updateBusy || updateSt?.state === 'checking'}
            onClick={async () => {
              setUpdateBusy(true);
              try {
                const st = await api.checkUpdate(true);
                setUpdateSt(st);
                if (st.state === 'latest') showToast(t('settings.updateIsLatest', { v: st.currentVersion }));
                else if (st.state === 'available') showToast(t('settings.updateFound', { v: st.latestVersion || '' }));
                else if (st.state === 'error') showToast(st.message || t('settings.updateCheckFailed'), { error: true });
              } catch (e: any) {
                showToast(e?.message || t('settings.updateCheckFailed'), { error: true });
              } finally {
                setUpdateBusy(false);
              }
            }}
          >
            {updateSt?.state === 'checking' || updateBusy ? t('settings.updateChecking') : t('settings.updateCheck')}
          </button>
          <span data-theme-text style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
            {t('settings.updateCurrent', { v: updateSt?.currentVersion || '' })}
          </span>
          {updateSt?.state === 'latest' && (
            <span data-theme-text style={{ fontSize: 13, color: 'var(--color-success)' }}>{t('settings.updateIsLatestShort')}</span>
          )}
          {updateSt?.state === 'error' && updateSt.message && (
            <span data-theme-text style={{ fontSize: 13, color: 'var(--color-danger-ink)' }}>{updateSt.message}</span>
          )}
        </div>

        {updateSt?.state === 'available' && (
          <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span data-theme-text style={{ fontSize: 13, color: 'var(--color-primary-ink)' }}>
              {t('settings.updateAvailable', { v: updateSt.latestVersion || '' })}
            </span>
            <button className="btn-primary" onClick={async () => { setUpdateBusy(true); try { setUpdateSt(await api.downloadUpdate()); } finally { setUpdateBusy(false); } }}>
              {t('settings.updateDownload')}
            </button>
            <button className="btn-ghost" onClick={() => { void api.openReleasePage(); }}>
              {t('settings.updateOpenRelease')}
            </button>
          </div>
        )}

        {updateSt?.state === 'downloading' || updateSt?.state === 'verifying' ? (
          <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ flex: 1, height: 6, borderRadius: 3, background: 'var(--color-hover)', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${updateSt.percent ?? 0}%`,
                  height: '100%',
                  background: 'var(--color-primary)',
                  transition: animOn ? `width calc(0.2s * var(--anim-speed, 1)) linear` : 'none',
                }}
              />
            </div>
            <span data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)', whiteSpace: 'nowrap' }}>
              {t('settings.updateDownloading', {
                p: String(updateSt.percent ?? 0),
                mb: ((updateSt.received || 0) / 1048576).toFixed(1),
              })}
            </span>
          </div>
        ) : null}

        {updateSt?.state === 'downloaded' && (
          <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span data-theme-text style={{ fontSize: 13, color: 'var(--color-success)' }}>{t('settings.updateDownloaded')}</span>
            <button className="btn-ghost" onClick={() => { void api.openUpdateFolder(); }}>
              {t('settings.updateOpenFolder')}
            </button>
            <button className="btn-primary" onClick={() => { void api.installUpdate(); }}>
              {t('settings.updateInstall')}
            </button>
          </div>
        )}

        <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', marginTop: 10 }}>
          <input
            type="checkbox"
            checked={draft.autoCheckUpdate !== false}
            onChange={(e) => patch({ autoCheckUpdate: e.target.checked })}
          />
          <span>{t('settings.updateAutoCheck')}<Hint text={t('settings.updateAutoCheckDesc')} /></span>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', marginTop: 6 }}>
          <input
            type="checkbox"
            checked={draft.autoDownloadUpdate === true}
            onChange={(e) => patch({ autoDownloadUpdate: e.target.checked })}
          />
          <span>{t('settings.updateAutoDownload')}<Hint text={t('settings.updateAutoDownloadDesc')} /></span>
        </label>
        {/* v2.3.48：永久关闭更新提醒（弹窗 + 聊天界面提示条都不再出现；手动检查不受影响） */}
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', marginTop: 6 }}>
          <input
            type="checkbox"
            checked={draft.disableUpdateReminder === true}
            onChange={(e) => patch({ disableUpdateReminder: e.target.checked })}
          />
          <span>{t('settings.updateDisableReminder')}<Hint text={t('settings.updateDisableReminderDesc')} /></span>
        </label>
        <div data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 6, lineHeight: 1.6 }}>
          {t('settings.updateNotesHint', { v: updateSt?.currentVersion || '' })}
        </div>

        {/* ===== 关闭主界面行为 ===== */}
        <div id="sec-closebehavior" className="section-title" style={{ marginTop: 24 }}>{t('settings.closeBehavior')}</div>
        <div data-theme-text style={{ fontSize: 13, color: 'var(--color-text-secondary)', lineHeight: 1.6, marginBottom: 10 }}>
          {t('settings.closeBehaviorDesc')}
        </div>
        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
            <input
              type="radio"
              checked={draft.closeToTray !== false}
              onChange={() => patch({ closeToTray: true })}
            />
            {t('settings.closeToTray')}
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
            <input
              type="radio"
              checked={draft.closeToTray === false}
              onChange={() => patch({ closeToTray: false })}
            />
            {t('settings.closeExit')}
          </label>
        </div>

        <div className="row-actions">
          {onRerunWizard && (
            <button
              className="btn-ghost"
              style={{ marginLeft: 12 }}
              onClick={async () => {
                await api.saveSettings({ firstRunDone: false });
                onRerunWizard();
              }}
            >
              {t('settings.rerunWizard')}
            </button>
          )}
          {/* v2.3.90：重新运行新手引导。
              注意：新手引导只在「一张人物卡都没有」时自动出现，因此对已有卡的用户点这个按钮
              只是把 tutorialDone 写回 false，界面上不会立刻弹出——它主要在刚做完初始设置、
              还没建卡时才有意义。 */}
          <button
            className="btn-ghost"
            style={{ marginLeft: 8 }}
            onClick={async () => {
              await api.saveSettings({ tutorialDone: false });
              // T04：重跑引导的同时一键直达小念对话（无回调环境如小窗设置页则只重置开关）
              if (onOpenTutorChat) onOpenTutorChat();
              showToast(t('tutorial.rerunDone'));
            }}
          >
            {t('tutorial.rerun')}
          </button>
        </div>
        <div id="sec-mini" className="section-title">{t('settings.mini')}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 480 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={!!mini.enabled}
              onChange={(e) => patchMini({ enabled: e.target.checked })}
            />
            <span style={{ fontSize: 13 }}>{t('settings.miniEnable')}</span>
          </label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 13, whiteSpace: 'nowrap' }}>{t('settings.miniHotkey')}</span>
            <input
              type="text"
              value={mini.hotkey}
              placeholder="CommandOrControl+Shift+Z"
              style={{ flex: 1 }}
              onChange={(e) => patchMini({ hotkey: e.target.value })}
            />
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={!!mini.autoPopupOnMinimize}
              onChange={(e) => patchMini({ autoPopupOnMinimize: e.target.checked })}
            />
            <span style={{ fontSize: 13 }}>{t('settings.miniAutoPopup')}</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={!!mini.alwaysOnTop}
              onChange={(e) => patchMini({ alwaysOnTop: e.target.checked })}
            />
            <span style={{ fontSize: 13 }}>{t('settings.miniOnTop')}</span>
          </label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 13, whiteSpace: 'nowrap' }}>{t('settings.miniDefaultChat')}<Hint text={t('settings.miniDesc')} /></span>
            <SelectMenu
              value={mini.defaultChat}
              style={{ flex: 1 }}
              onChange={(v) => patchMini({ defaultChat: v })}
              options={[
                { value: '', label: t('settings.miniDefaultRecent') },
                ...chatList.map((c) => ({
                  value: `${c.chat_type}:${c.chat_id}`,
                  label: `${c.chat_type === 'group' ? '👥 ' : '👤 '}${c.name}`,
                })),
              ]}
            />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn-ghost" onClick={() => api.miniOpen()}>
              {t('settings.miniOpenNow')}
            </button>
          </div>
        </div>

        {/* ===== 桌面悬浮球 ===== */}
        <div id="sec-floatingball" className="section-title" style={{ marginTop: 24 }}>{t('settings.floatingBall')}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 480 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={!!floating.enabled}
              onChange={(e) => {
                const enabled = e.target.checked;
                patch({ floatingBall: { enabled, x: floating.x, y: floating.y, coordVer: floating.coordVer } });
                if (api?.ballSetEnabled) api.ballSetEnabled(enabled);
              }}
            />
            <span style={{ fontSize: 13 }}>{t('settings.floatingBallEnable')}<Hint text={t('settings.floatingBallDesc')} /></span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', marginTop: 4 }}>
            <input
              type="checkbox"
              checked={floating.alwaysOnTop !== false}
              onChange={(e) => {
                const v = e.target.checked;
                patch({
                  floatingBall: {
                    enabled: floating.enabled,
                    x: floating.x,
                    y: floating.y,
                    alwaysOnTop: v,
                    autoHideInFullscreen: floating.autoHideInFullscreen !== false,
                    coordVer: floating.coordVer,
                  },
                });
                if (api?.ballSetAlwaysOnTop) api.ballSetAlwaysOnTop(v);
              }}
            />
            <span style={{ fontSize: 13 }}>{t('settings.floatingBallAlwaysOnTop')}</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', marginTop: 4 }}>
            <input
              type="checkbox"
              checked={floating.autoHideInFullscreen !== false}
              onChange={(e) => {
                const v = e.target.checked;
                patch({
                  floatingBall: {
                    enabled: floating.enabled,
                    x: floating.x,
                    y: floating.y,
                    alwaysOnTop: floating.alwaysOnTop !== false,
                    autoHideInFullscreen: v,
                    coordVer: floating.coordVer,
                  },
                });
              }}
            />
            <span style={{ fontSize: 13 }}>{t('settings.floatingBallAutoHideFullscreen')}<Hint text={t('settings.floatingBallAutoHideDesc')} /></span>
          </label>
          <button
            type="button"
            className="btn-ghost"
            style={{ marginTop: 10, padding: '4px 12px', fontSize: 12 }}
            onClick={() => setGuideOpen(true)}
          >
            {t('settings.openGuide')}
          </button>
        </div>

        {/* ===== 桌面角色（V3）===== */}
        <div id="sec-desktopcharacter" className="section-title" style={{ marginTop: 24 }}>{t('settings.desktopCharacter')}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 520 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={!!dcRuntime.enabled}
              onChange={(e) => {
                // 只发 IPC：运行时状态的唯一真源在主进程，它会落盘并广播 settings:changed，
                // 本页重读后开关自然回显。若这里顺手 patch 整份 characterRuntime，
                // 会把设置页里的**旧 x/y** 写回去，导致桌面上角色瞬移回旧位置。
                api.dcSetEnabled(e.target.checked);
              }}
            />
            <span style={{ fontSize: 13 }}>{t('settings.dcEnable')}<Hint text={t('settings.dcDesc')} /></span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={dcRuntime.alwaysOnTop !== false}
              onChange={(e) => {
                api.dcSetAlwaysOnTop(e.target.checked);
              }}
            />
            <span style={{ fontSize: 13 }}>{t('settings.dcAlwaysOnTop')}<Hint text={t('settings.dcAlwaysOnTopDesc')} /></span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={!!dcRuntime.passThroughLocked}
              onChange={(e) => {
                api.dcSetPassThroughLock(e.target.checked);
              }}
            />
            <span style={{ fontSize: 13 }}>{t('settings.dcPassThrough')}<Hint text={t('settings.dcPassThroughDesc')} /></span>
          </label>
          <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
            <button className="btn-ghost" type="button" onClick={() => api.dcOpenCollection()}>
              {t('settings.dcManage')}
            </button>
            <button className="btn-ghost" type="button" onClick={() => void api.dcOpenRuntimeDir()}>
              {t('settings.dcRuntimeDir')}
            </button>
          </div>
          <div data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)', lineHeight: 1.6 }}>
            {t('settings.dcAssetHint')}
          </div>
        </div>

        {/* ===== 数据备份与还原 ===== */}
        <div id="sec-backup" className="section-title" style={{ marginTop: 24 }}>{t('settings.backup')}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, maxWidth: 560 }}>
          <span style={{ fontSize: 13, whiteSpace: 'nowrap' }}>{t('settings.backupDir')}</span>
          <input
            type="text"
            readOnly
            value={draft.backupDir || t('settings.backupDirUnset')}
            style={{ flex: 1, fontSize: 12, color: draft.backupDir ? undefined : 'var(--color-text-secondary)' }}
          />
          <button className="btn-ghost" onClick={chooseBackupDir} disabled={busy}>
            {t('settings.backupDirPick')}
          </button>
          {draft.backupDir && (
            <button className="btn-ghost" onClick={clearBackupDir} disabled={busy}>
              {t('settings.backupDirClear')}
            </button>
          )}
        </div>
        {/* v3.0.67：新建备份格式选择（便捷免口令跨机 / 安全口令） */}
        <div id="sec-backup-format" data-setting-group="backup-format" style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', marginBottom: 10, maxWidth: 620 }}>
          <span style={{ fontSize: 13, whiteSpace: 'nowrap' }}>{t('settings.backupFormat')}</span>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }} data-setting-label={t('settings.backupFormatV3')}>
            <input
              type="radio"
              name="backup-format"
              value="v3"
              aria-label={t('settings.backupFormatV3')}
              checked={(draft.backupFormat || 'v3') !== 'v2'}
              onChange={() => { patch({ backupFormat: 'v3' }); void api.saveSettings({ backupFormat: 'v3' }).then(reloadSettings); }}
            />
            {t('settings.backupFormatV3')}
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }} data-setting-label={t('settings.backupFormatV2')}>
            <input
              type="radio"
              name="backup-format"
              value="v2"
              aria-label={t('settings.backupFormatV2')}
              checked={draft.backupFormat === 'v2'}
              onChange={() => { patch({ backupFormat: 'v2' }); void api.saveSettings({ backupFormat: 'v2' }).then(reloadSettings); }}
            />
            {t('settings.backupFormatV2')}
          </label>
          <span data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
            {draft.backupFormat === 'v2' ? t('settings.backupFormatV2Desc') : t('settings.backupFormatV3Desc')}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button className="btn-primary" onClick={backup} disabled={busy}>
            {t('settings.backupBtn')}
          </button>
          {draft.backupDir && (
            <button className="btn-primary" onClick={exportBackup} disabled={busy}>
              {t('settings.exportBtn')}
            </button>
          )}
          <button data-theme-text className="btn-ghost" onClick={restore} disabled={busy} style={{ color: 'var(--color-danger-ink, #e06c75)' }} data-custom-title={t('settings.backupFormatGuide')}>
            {t('settings.backupImportV2Btn')}
          </button>
          <button className="btn-ghost" onClick={restore} disabled={busy} data-custom-title={t('settings.legacyConvertDesc')}>
            {t('settings.backupImportZipBtn')}
          </button>
          <button className="btn-ghost" onClick={() => void convertLegacy()} disabled={busy} data-custom-title={t('settings.legacyConvertDesc')}>
            {t('settings.legacyConvertBtn')}
          </button>
          {/* v3.0.67：旧 ZIP / v2 / v3 三种备份格式互转（另存新文件，不覆盖源） */}
          <button id="sec-backup-convert-v3" className="btn-ghost" onClick={() => void convertFormat('v3')} disabled={busy} data-custom-title={t('settings.backupConvertFlowDesc')}>
            {t('settings.backupConvertToV3')}
          </button>
          <button id="sec-backup-convert-v2" className="btn-ghost" onClick={() => void convertFormat('v2')} disabled={busy} data-custom-title={t('settings.backupConvertFlowDesc')}>
            {t('settings.backupConvertToV2')}
          </button>
          {convertedPath && (
            <button
              className="btn-ghost"
              disabled={busy}
              onClick={() => backupBus.requestRestore({ path: convertedPath, source: 'settings' })}
            >
              {t('settings.backupConvertImport')}
            </button>
          )}
        </div>
        <div data-theme-text style={{ marginTop: 8, fontSize: 12, color: 'var(--color-text-secondary)' }}>
          {t('settings.backupFormatGuide')}
          {' '}{t('settings.backupDesc')}
          {' '}{t('settings.backupFormatNy')}
          {' '}{t('settings.backupPortableDesc')}
          {draft.lastBackupTime && (
            <>
              {' '}
              {t('settings.lastBackup', { time: new Date(draft.lastBackupTime).toLocaleString(loc) })}
            </>
          )}
        </div>
        {convPassOpen && (
          <PassphraseDialog
            mode="input"
            open={convPassOpen}
            error={convPassErr}
            busy={convBusy}
            title={t('settings.backupConvertPassTitle')}
            description={t('settings.backupConvertPassDesc')}
            submitLabel={t('settings.restorePassSubmit')}
            cancelLabel={t('confirm.cancel')}
            showLabel={t('settings.passShow')}
            hideLabel={t('settings.passHide')}
            onSubmit={(pass) => void submitConvertPass(pass)}
            onClose={() => { if (!convBusy) { setConvPassOpen(false); setConvSrc(''); } }}
          />
        )}
        {/* 高级设置折叠区（v2.3.102 需求 3）：调试模式 / 数据路径 / 错误日志 / 重置 —— 技术性项收进此处。
           v2.3.123：备份与还原已移出折叠区（备份是常用功能，不该埋在高级设置里），见上方直接可见区。 */}
        <AdvancedSection
          sectionId="adv-window"
          open={advOpenMap['adv-window'] === true}
          onToggle={toggleAdv}
        >
          {/* ===== 调试模式（v2.3.19）：数据快照保护 + 手动触发 + 错误报告 ===== */}
          <div id="sec-debug" className="section-title" style={{ marginTop: 16 }}>{t('settings.debugMode')}<Hint text={t('settings.debugModeDesc')} /></div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {!debugSession ? (
              <button
                className="btn-primary"
                style={{ padding: '4px 12px', fontSize: 12 }}
                disabled={debugBusy}
                onClick={async () => {
                  setDebugBusy(true);
                  try {
                    const r = await api.debugStart();
                    if (r.ok) setDebugSession(true);
                    else showToast(r.error || t('settings.debugTrigFail'), { error: true });
                  } finally {
                    setDebugBusy(false);
                  }
                }}
              >
                {t('settings.debugStart')}
              </button>
            ) : (
              <button
                className="btn-primary"
                style={{ padding: '4px 12px', fontSize: 12 }}
                disabled={debugBusy}
                onClick={() => void endDebug()}
              >
                {t('settings.debugEnd')}
              </button>
            )}
            <CustomSelect
              value={debugChat}
              onChange={(value) => setDebugChat(value)}
              style={{ padding: '4px 8px', borderRadius: 8, fontSize: 12, maxWidth: 240 }}
              options={[
                { value: '', label: t('settings.debugPickChat') },
                ...chatList.map((c) => ({
                  value: `${c.chat_type}:${c.chat_id}`,
                  label: `${c.chat_type === 'group' ? '👥 ' : '👤 '}${c.name}`,
                })),
              ]}
            />
          <Hint text={t('settings.debugHint')} /></div>
          <div
            style={{
              display: 'flex',
              gap: 6,
              flexWrap: 'wrap',
              marginTop: 8,
              opacity: debugSession ? 1 : 0.5,
              pointerEvents: debugSession ? 'auto' : 'none',
            }}
          >
            {([
              ['proactive', 'settings.debugTrigProactive'],
              ['moments', 'settings.debugTrigMoments'],
              ['relationship', 'settings.debugTrigRelationship'],
              ['sceneImage', 'settings.debugTrigSceneImage'],
            ] as const).map(([k, key]) => (
              <button
                key={k}
                className="btn-ghost"
                style={{ padding: '3px 10px', fontSize: 12 }}
                disabled={debugBusy}
                onClick={() => void runDebugTrigger(k)}
              >
                {t(key)}
              </button>
            ))}
          </div>

          {/* 调试报告弹窗：结束调试后展示各功能错误分类汇总
              v2.3.97：原先整块内联 style（无入场动画、不受动效开关 custom 档管控），
              现改用通用 .modal-mask + .modal，本轮统一补上的 popupLinearIn 线性动画
              与 theme 组门禁即刻生效。 */}
          {debugReport && (
            <div
              className="modal-mask"
              onClick={() => setDebugReport(null)}
            >
              <div
                className="modal modal-debug-report"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="modal-head">
                  <div className="modal-title">{t('settings.debugReportTitle')}<Hint text={t('settings.debugReportNote')} /></div>
                  <button className="btn-ghost" style={{ padding: '2px 10px', fontSize: 12 }} onClick={() => setDebugReport(null)}>
                    {t('common.cancel')}
                  </button>
                </div>
                <div className="modal-body">
                {Object.keys(debugReport).length === 0 && (
                  <div data-theme-text style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>{t('settings.debugReportEmpty')}</div>
                )}
                {Object.entries(debugReport).map(([cat, items]) => (
                  <div key={cat} style={{ marginBottom: 10 }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>
                      {cat === 'functional' ? t('settings.debugCatFunctional') : cat === 'model' ? t('settings.debugCatModel') : t('settings.debugCatOther')}（{items.length}）
                    </div>
                    {items.slice(0, 20).map((it, i) => (
                      <div data-theme-text key={i} style={{ fontSize: 12, color: 'var(--color-text-secondary)', wordBreak: 'break-all' }}>
                        · [{String(it.time || '').slice(11, 19)}] {it.message}
                      </div>
                    ))}
                  </div>
                ))}
                </div>
              </div>
            </div>
          )}

        {/* ===== 应用数据保存路径（实时数据，非备份） ===== */}
        <div id="sec-datapath" className="section-title" style={{ marginTop: 24 }}>{t('settings.dataPath')}</div>
        <div data-theme-text style={{ fontSize: 13, color: 'var(--color-text-secondary)', lineHeight: 1.6, marginBottom: 10 }}>
          {t('settings.dataPathDesc')}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, maxWidth: 760, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 13, whiteSpace: 'nowrap' }}>{t('settings.dataPathCurrent')}</span>
          <input
            type="text"
            readOnly
            value={dataPathInfo.current || t('common.loading')}
            style={{ flex: 1, minWidth: 240, fontSize: 12, color: dataPathInfo.current ? undefined : 'var(--color-text-secondary)' }}
          />
          <button className="btn-ghost" onClick={pickDataPath} disabled={dataPathBusy}>
            {t('settings.dataPathPick')}
          </button>
          {dataPathInfo.custom && (
            <button className="btn-ghost" onClick={resetDataPath} disabled={dataPathBusy}>
              {t('settings.dataPathReset')}
            </button>
          )}
        </div>
        {!dataPathInfo.custom && (
          <div data-theme-text style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
            {t('settings.dataPathDefault')}：{dataPathInfo.def}
          </div>
        )}

        {/* ===== 错误日志 ===== */}
        <div id="sec-errorlog" className="section-title" style={{ marginTop: 24 }}>{t('settings.errorLog')}</div>
        <div data-theme-text style={{ fontSize: 13, color: 'var(--color-text-secondary)', lineHeight: 1.6, marginBottom: 10 }}>
          {t('settings.errorLogDesc')}
        </div>
        <button className="btn-ghost" onClick={openErrorLog}>
          {t('settings.errorLogBtn')}
          {errorLog.length > 0 && (
            <span data-theme-text style={{ marginLeft: 6, color: 'var(--color-danger-ink, #e06c75)' }}>({errorLog.length})</span>
          )}
        </button>

        {/* ===== 一键恢复初始设置 ===== */}
        <div id="sec-reset" className="section-title" style={{ marginTop: 24 }}>{t('settings.resetSettings')}</div>
        <div data-theme-text style={{ fontSize: 13, color: 'var(--color-text-secondary)', lineHeight: 1.6, marginBottom: 10 }}>
          {t('settings.resetSettingsDesc')}
        </div>
        <div className="row-actions" style={{ marginTop: 0 }}>
          <button className="btn-ghost" onClick={() => setResetOpen(true)}>
            {t('settings.resetSettingsBtn')}
          </button>
          <button data-theme-text
            className="btn-ghost"
            style={{ marginLeft: 8, border: '1px solid var(--color-danger, #e06c75)', color: 'var(--color-danger-ink, #e06c75)' }}
            onClick={() => setDeleteAllOpen(true)}
          >
            {t('settings.deleteAllData')}
          </button>
        </div>
        </AdvancedSection>
        <div id="sec-about" className="settings-about-row">
          <button type="button" className="btn-ghost" onClick={() => onAbout?.()}>
            {t('about.open')} · 念语
          </button>
        </div>
        </div>{/* end cat-window */}
        </>)}
      </>
        )}
      </div>

      {editorOpen && (
        <ModelEditor
          initial={editorInitial}
          onClose={() => setEditorOpen(false)}
          onSave={onModelSave}
          groups={modelGroups}
          knownTags={allTags}
          globalParams={{ ...draft.globalModelParams, streamEnabled: draft.enableStreaming }}
        />
      )}

      <GuideView open={guideOpen} onClose={() => setGuideOpen(false)} />

      {/* v2.3.97：恢复出厂确认弹窗 —— 去内联化，改用通用 .modal-mask + .modal。
          这样它与其余 17 个通用弹窗共用同一套 popupLinearIn 线性入场动画与
          animControl theme 组门禁，不再是「唯独这个弹窗凭空出现」。 */}
      {resetOpen && (
        <div
          className="modal-mask"
          onClick={() => setResetOpen(false)}
        >
          <div
            className="modal modal-confirm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-title">{t('settings.resetConfirmTitle')}</div>
            <div className="modal-desc">{t('settings.resetKeepDesc')}</div>
            <div className="modal-desc">{t('settings.resetWarnData')}</div>
            <div className="modal-actions">
              <button
                className="btn-primary"
                onClick={() => doReset(true)}
              >
                {t('settings.resetKeep')}
              </button>
              <button
                className="btn-danger"
                onClick={() => doReset(false)}
              >
                {t('settings.resetFull')}
              </button>
              <button className="btn-ghost" onClick={() => setResetOpen(false)}>
                {t('settings.resetCancel')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* v2.3.97：删除全部数据确认弹窗 —— 同上，去内联化。 */}
      {deleteAllOpen && (
        <div
          className="modal-mask"
          onClick={() => setDeleteAllOpen(false)}
        >
          <div
            className="modal modal-confirm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-title">{t('settings.deleteAllDataConfirm')}</div>
            <div className="modal-desc">{t('settings.deleteAllDataDesc')}</div>
            <div className="modal-actions">
              <button
                className="btn-danger"
                onClick={doDeleteAll}
              >
                {t('settings.deleteAllData')}
              </button>
              <button className="btn-ghost" onClick={() => setDeleteAllOpen(false)}>
                {t('common.cancel')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* v2.3.97 错误日志弹窗 —— 去内联化 + 去硬编码深色。
          原实现把底色写死为 #1e1e1e / 字色 #f0f0f0 / 按钮 #3a3a3a / 边框 #555 /
          分隔线 #333 / 次要字 #aaa·#999·#bbb，并在注释里自陈「底色为固定深色」。
          那套配色是 v2.3.20 为「让 btn-ghost 的主题字色在深底上可读」而临时加的，
          但代价是：**14 套主题里13 套浅色主题下这是一个黑底白字的反向刺眼块**，
          与用户「所有弹窗不得调用系统样式，全部适配软件主题和风格」的要求冲突。
          现全部改走 --color-panel / --color-text / --color-border 等主题变量：
            · 面板用 .modal（毛玻璃效果下由既有 [data-glass='on'] .modal 加深规则接管）；
            · 面板/文字对比度由主题保证（正文 ≥ 4.5:1，WCAG AA）；
            · 按钮改用 .btn-danger（清空日志）/ .btn-ghost（关闭），随主题变色；
            · 分类标签底色改用语义令牌，不再是写死的 #d98a00 / #c0392b / #5a6b7b。 */}
      {errorLogOpen && (
        <div
          className="modal-mask"
          onClick={() => setErrorLogOpen(false)}
        >
          <div
            className="modal modal-error-log"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <div className="modal-title">{t('settings.errorLog')}</div>
              <div className="error-log-actions">
                <button
                  className="btn-danger error-log-btn"
                  onClick={clearErrorLogAll}
                  disabled={errorLog.length === 0}
                >
                  {t('settings.errorLogClear')}
                </button>
                <button
                  className="btn-ghost error-log-btn"
                  onClick={() => setErrorLogOpen(false)}
                >
                  {t('common.close')}
                </button>
              </div>
            </div>
            <div className="modal-body error-log-body">
              <div className="error-diagnosis-guide-wrap">
                <div className="section-title">{t('settings.errorGuideTitle')}</div>
                <div className="error-log-desc">{t('settings.errorGuideDesc')}</div>
                <ErrorDiagnosisGuide lang={localeOf(lang as Lang) === 'en' ? 'en' : 'zh'} />
              </div>
              <div className="error-diagnosis-stats">
                <div className="section-title">{t('settings.errorStatsTitle')}</div>
                <div className="error-log-desc">{t('settings.errorStatsDesc')}</div>
                <div className="error-diagnosis-stats-row">
                  {DIAGNOSIS_CATALOG.filter((item) => diagnosisStats[item.kind]).map((item) => (
                    <span className="error-log-badge" key={item.kind}>
                      {item.title[localeOf(lang as Lang) === 'en' ? 'en' : 'zh']} × {diagnosisStats[item.kind]}
                    </span>
                  ))}
                  {Object.keys(diagnosisStats).length === 0 && <span className="error-log-desc">{t('settings.errorStatsEmpty')}</span>}
                </div>
              </div>
              {errorLog.length === 0 ? (
                <div className="error-log-empty">
                  {t('settings.errorLogEmpty')}
                </div>
              ) : (
                [...errorLog].reverse().map((e) => (
                  <div key={e.id} className="error-log-row">
                    <div className="error-log-row-head">
                      <span className={`error-log-badge error-log-badge-${e.category}`}>
                        {errorCategoryLabel(e.category)}
                      </span>
                      <span className="error-log-time">{new Date(e.time).toLocaleString(loc)}</span>
                    </div>
                    <div className="error-log-msg">{e.message}</div>
                    {e.detail && (
                      <div className="error-log-detail">
                        {e.detail}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <ToastView toast={toast} />
      </div>
    </div>
  );
};
