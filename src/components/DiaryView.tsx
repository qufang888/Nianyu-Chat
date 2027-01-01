/**
 * 念语 v3.0.23 日记视图（页内身份切换 · 无分册 · 内联大输入框）。
 * 所有可见文案走 i18n（本文件无裸中文）；正文使用主题变量，适配 14 套主题。
 * 身份默认跟随设置；可在页内临时切到任一自我身份（会话内有效，不写设置），
 * 切换即清草稿，防止串册。无身份时引导去设置创建。正文永远不在此处拼 prompt。
 */
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import ThemeDateTimeInput from './ThemeDateTimeInput';
import { api } from '../ipc';
import type { DiaryComment, DiaryCommentTask, DiaryEntry, Role } from '../types';
import {
  DIARY_ERROR_NO_SELF_ROLE,
  resolveDiaryIdentity,
  type DiaryIdentity,
} from '../utils/diaryIdentity';
import { MAX_SUGGESTIONS, highlightParts, rankCandidates } from '../utils/fuzzySearch';
import SuggestMore from './SuggestMore';
import { useRetract } from '../hooks/useRetract';
import SelectMenu from './SelectMenu';
import { flashElement } from '../utils/flash';
import {
  buildSearchIndex, hasEffectiveCondition, resolveQuery, searchDiaries,
  SEARCH_DEBOUNCE_MS,
  type DiarySearchPage, type DiarySearchResult, type HitField,
  type SearchLogic, type SearchScope, type SearchSort,
} from '../utils/diarySearch';
import { normalizeTags, TAG_MAX_COUNT, TAGS_ENABLED } from '../utils/diaryTags';
import { clearHistory, loadHistory, pushHistory, removeHistory } from '../utils/diarySearchHistory';

interface EditorState {
  id: string | null;
  selfRoleId: string;
  date: string;
  title: string;
  content: string;
  allowAi: boolean;
  visibleRoleIds: string[];
  tags: string[];
}

function emptyEditor(selfRoleId: string): EditorState {
  return {
    id: null,
    selfRoleId,
    date: localDateString(new Date()),
    title: '',
    content: '',
    allowAi: false,
    visibleRoleIds: [],
    tags: [],
  };
}

type QuickKey = 'today' | 'yesterday' | '7d' | '30d' | 'month' | 'year';

/** 以上一次 30ms 定位后保留的正文行数作为滚动锚点；不新增 rAF / 关键帧动画。 */
const TEXTAREA_LEADING_LINES = 2;
const EMPTY_PAGE: DiarySearchPage = { total: 0, items: [], hasMore: false, nextPage: 1 };
const QUICK_KEYS: Array<{ key: QuickKey; label: string }> = [
  { key: 'today', label: 'diary.searchTimeToday' },
  { key: 'yesterday', label: 'diary.searchTimeYesterday' },
  { key: '7d', label: 'diary.searchTime7d' },
  { key: '30d', label: 'diary.searchTime30d' },
  { key: 'month', label: 'diary.searchTimeMonth' },
  { key: 'year', label: 'diary.searchTimeYear' },
];

/** 本地时区日历日期，避免 toISOString 的 UTC 偏移改变「今天」。 */
function localDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 时间快捷 chip → YYYY-MM-DD 范围；today/end 一律取本地时区。 */
function quickRange(key: QuickKey): { from: string; to: string } {
  const now = new Date();
  now.setHours(12, 0, 0, 0);
  const today = localDateString(now);
  if (key === 'today') return { from: today, to: today };
  const start = new Date(now);
  if (key === 'yesterday') start.setDate(start.getDate() - 1);
  else if (key === '7d') start.setDate(start.getDate() - 6);
  else if (key === '30d') start.setDate(start.getDate() - 29);
  else if (key === 'month') start.setDate(1);
  else start.setMonth(0, 1);
  return { from: localDateString(start), to: today };
}

function scopeLabelKey(scope: SearchScope): string {
  if (scope === 'title') return 'diary.searchScopeTitle';
  if (scope === 'content') return 'diary.searchScopeContent';
  if (scope === 'tags') return 'diary.searchScopeTags';
  return 'diary.searchScopeAll';
}

function hitLabelKey(field: HitField): string {
  if (field === 'title') return 'diary.searchHitTitle';
  if (field === 'tags') return 'diary.searchHitTags';
  return 'diary.searchHitContent';
}

/** v3.0.25：把毫秒差格式化为 m:ss / h:m:ss，纯展示，不含文案。 */
function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${m}:${String(s).padStart(2, '0')}`;
}

/** v3.0.25：卡片下方的留言排程 / 实时倒计时；自身持有 1s interval，卸载即清理。 */
const DiarySchedule: React.FC<{
  tasks: DiaryCommentTask[];
  roles: Role[];
  entry: DiaryEntry;
  t: (key: string) => string;
}> = ({ tasks, roles, entry, t }) => {
  const [now, setNow] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const rows = (tasks || []).filter((task) =>
    task.status === 'pending' || task.status === 'due' || task.status === 'sent');
  if (rows.length === 0) return null;
  return (
    <div className="diary-schedule">
      <div className="diary-schedule-title">{t('diary.scheduleTitle')}</div>
      {rows.map((task) => {
        const roleName = roles.find((r) => r.id === task.roleId)?.name || task.roleId;
        const mode = task.kind === 'nhpp'
          ? t('diary.scheduleModeNhpp')
          : task.kind === 'window'
            ? t('diary.scheduleModeWindow')
            : task.kind === 'fixed'
              ? t('diary.scheduleModeFixed')
              : t('diary.scheduleModeDelay');
        const awaiting = (entry.aiComments || []).some(
          (c) => c.roleId === task.roleId && !c.revoked && c.awaitingUserReply === true);
        let state = '';
        if (task.status === 'sent') {
          state = t('diary.scheduleDone');
        } else if (awaiting) {
          state = t('diary.scheduleWaiting');
        } else if (task.kind === 'nhpp' && (!task.dueAt || Date.parse(task.dueAt) - now > 7 * 86400_000)) {
          state = t('diary.scheduleDynamic');
        } else {
          state = t('diary.scheduleCountdown').replace('{time}', formatCountdown(Date.parse(task.dueAt) - now));
        }
        return (
          <div className="diary-schedule-row" key={task.id}>
            <span className="diary-schedule-name">{roleName}</span>
            <span className="diary-schedule-mode">{mode}</span>
            <span className="diary-schedule-state">{state}</span>
          </div>
        );
      })}
    </div>
  );
};

export const DiaryView: React.FC<{
  /** 无身份空状态入口：由 App 切到设置页身份分区并触发高亮。 */
  onGoToIdentitySettings?: () => void;
}> = ({ onGoToIdentitySettings }) => {
  const { t } = useI18n();
  const [identity, setIdentity] = useState<DiaryIdentity | null>(null);
  const identityRef = useRef<DiaryIdentity | null>(null);
  // v3.0.23：页内身份选择器（Q1 非持久化）——组件 state/refs，绝不写回 settings。
  type PickerMode = 'current' | 'specific';
  const [pickerMode, setPickerMode] = useState<PickerMode>('current');
  const [specificRoleId, setSpecificRoleId] = useState<string | null>(null);
  const [selfRoles, setSelfRoles] = useState<Array<{ id: string; name: string }>>([]);
  const pickerModeRef = useRef<PickerMode>('current');
  const specificRoleIdRef = useRef<string | null>(null);
  const effectiveRoleIdRef = useRef<string>('');
  const [roles, setRoles] = useState<Role[]>([]);
  const [entries, setEntries] = useState<DiaryEntry[]>([]);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [notice, setNotice] = useState<string>('');
  // v3.0.30：搜索框与已提交文本分离；只有 committedText 驱动查询，防抖窗口显示加载态。
  const [searchText, setSearchText] = useState<string>('');
  const [committedText, setCommittedText] = useState<string>('');
  const [scope, setScope] = useState<SearchScope>('all');
  const [logic, setLogic] = useState<SearchLogic>('AND');
  const [excludeText, setExcludeText] = useState<string>('');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [activeQuick, setActiveQuick] = useState<QuickKey | null>(null);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [sort, setSort] = useState<SearchSort>('relevance');
  const [advancedOpen, setAdvancedOpen] = useState<boolean>(false);
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);
  const [history, setHistory] = useState<string[]>(() => loadHistory());
  const [page, setPage] = useState<number>(1);
  const [tagDraft, setTagDraft] = useState<string>('');
  const listRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollTopRef = useRef<number>(0);
  const pendingJumpIdRef = useRef<string | null>(null);
  const pendingOffsetRef = useRef<number>(0);
  const pendingTermsRef = useRef<string[]>([]);

  /** 一键/快捷键清空：搜索框、面板、chips、分页全部回到初值，历史保留。 */
  const clearAllConditions = useCallback((): void => {
    setSearchText('');
    setCommittedText('');
    setScope('all');
    setLogic('AND');
    setExcludeText('');
    setDateFrom('');
    setDateTo('');
    setActiveQuick(null);
    setSelectedTags([]);
    setSort('relevance');
    setAdvancedOpen(false);
    setHistoryOpen(false);
    setPage(1);
    setTagDraft('');
  }, []);

  /**
   * 兼容 v3023 身份切换行为闸门的历史变量名：保留名称与调用点，行为与 resolveSettings 对齐。
   * 身份切换必须连同范围/逻辑/排除/日期/标签/排序一起清空，避免旧身份条件过滤新身份日记。
   */
  const setQuery = useCallback((value: string): void => {
    clearAllConditions();
    setSearchText(value);
    setCommittedText(value);
  }, [clearAllConditions]);

  // v3.0.24：回复串的每帖独立草稿 / 生成中 / 失败态（失败不清草稿，可点重试）。
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyBusy, setReplyBusy] = useState<Record<string, boolean>>({});
  const [replyErrors, setReplyErrors] = useState<Record<string, string>>({});

  const loadEntries = useCallback(async (selfRoleId: string): Promise<void> => {
    try {
      const list = await api.diaryList(selfRoleId);
      setEntries(list || []);
    } catch (e) {
      setNotice(String(e));
    }
  }, []);

  /** 主进程抛带 code 的 Error；只在无效身份时映射为 i18n，其余沿用原字符串。 */
  const errorText = (e: unknown): string => {
    const code = (e as { code?: string } | null)?.code;
    return code === DIARY_ERROR_NO_SELF_ROLE ? t('diary.errInvalidIdentity') : String(e);
  };

  // 首次进入日记页：先做幂等兼容迁移，再解析当前身份并加载该身份的日记。
  useEffect(() => {
    let alive = true;
    const resolveSettings = async (): Promise<void> => {
      const settings = await api.getSettings();
      if (!alive) return;
      // 只读解析：resolveDiaryIdentity 绝不回写设置；下拉数据源是自我身份而非全部角色卡。
      const next = resolveDiaryIdentity(settings);
      const nextSelfRoles = (settings.selfRoles || []).map((r) => ({ id: r.id, name: r.name }));
      identityRef.current = next;
      setIdentity(next);
      setSelfRoles(nextSelfRoles);
      // specific 模式下所选身份仍存在 → 保持列表与草稿，只刷新第一项标签/选项。
      if (pickerModeRef.current === 'specific') {
        const sid = specificRoleIdRef.current;
        if (sid && nextSelfRoles.some((r) => r.id === sid)) return;
        pickerModeRef.current = 'current';
        specificRoleIdRef.current = null;
        setPickerMode('current');
        setSpecificRoleId(null);
      }
      // current 跟随新设置身份 / specific 身份被删回落：按 Q2 清草稿。
      setEditor(null);
      clearAllConditions();
      const eid = next?.id ?? '';
      effectiveRoleIdRef.current = eid;
      if (eid) await loadEntries(eid);
      else setEntries([]);
    };
    (async () => {
      try {
        const migrated = await api.diaryEnsureMigrated();
        if (!alive) return;
        if (migrated && migrated.migratedDiaries > 0) setNotice(t('diary.migratedHint'));
        const roleList = await api.getRoles();
        if (!alive) return;
        setRoles(roleList || []);
        await resolveSettings();
      } catch (e) {
        if (alive) setNotice(String(e));
      }
    })();

    // 设置里切换当前身份后回日记页即跟随；列表与编辑器绑定新身份，不回写设置。
    const offSettings = api.onSettingsChanged(() => { void resolveSettings(); });
    const offDiary = api.onDiaryChanged(() => {
      // v3.0.23：留言/摘要变更刷新的是当前所选身份（specific 模式下不是设置里的当前身份）。
      const id = effectiveRoleIdRef.current;
      if (id) void loadEntries(id);
    });
    // v3.0.24：通知卡片点击日记 → 置前主窗并跳到该篇（不误当聊天打开）。
    const offOpen = api.onDiaryOpen(({ diaryId }) => {
      clearAllConditions();
      window.setTimeout(() => {
        const el = listRef.current?.querySelector<HTMLElement>(`[data-diary-id="${diaryId}"]`);
        if (el) {
          el.scrollIntoView({ block: 'center' });
          flashElement(el, 'setting-flash');
        }
      }, 60);
    });
    return () => {
      alive = false;
      offSettings();
      offDiary();
      offOpen();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadEntries, t, clearAllConditions]);

  // 派生有效身份：current 跟随设置解析结果；specific 只在本次会话内覆盖。
  const effectiveRoleId =
    pickerMode === 'current' ? (identity?.id ?? '') : (specificRoleId ?? identity?.id ?? '');

  /** 页内切换身份：真正换人时清草稿（Q2），列表/新建/刷新全部绑定新 effective。 */
  const handleIdentityChange = (value: string): void => {
    const nextMode: PickerMode = value === 'current' ? 'current' : 'specific';
    const nextSpecificId = value === 'current' ? null : value;
    const nextEffective = value === 'current' ? (identity?.id ?? '') : value;
    const switched = (effectiveRoleIdRef.current || '') !== nextEffective;
    pickerModeRef.current = nextMode;
    specificRoleIdRef.current = nextSpecificId;
    setPickerMode(nextMode);
    setSpecificRoleId(nextSpecificId);
    if (switched) {
      setEditor(null);
      setQuery('');
    }
    effectiveRoleIdRef.current = nextEffective;
    if (nextEffective) void loadEntries(nextEffective);
  };

  const save = async (): Promise<void> => {
    if (!editor) return;
    try {
      let entry: DiaryEntry;
      if (editor.id) {
        entry = await api.diaryUpdate(editor.id, {
          date: editor.date,
          title: editor.title,
          content: editor.content,
          allowAi: editor.allowAi,
          visibleRoleIds: editor.visibleRoleIds,
          tags: normalizeTags(editor.tags),
        });
      } else {
        entry = await api.diaryCreate({
          selfRoleId: editor.selfRoleId,
          date: editor.date,
          title: editor.title,
          content: editor.content,
          tags: normalizeTags(editor.tags),
        });
        if (editor.allowAi || editor.visibleRoleIds.length > 0) {
          entry = await api.diaryUpdate(entry.id, {
            allowAi: editor.allowAi,
            visibleRoleIds: editor.visibleRoleIds,
          });
        }
      }
      setEditor(null);
      setNotice('');
      await loadEntries(entry.selfRoleId);
      if (entry.allowAi && entry.visibleRoleIds.length === 0) {
        setNotice(t('diary.allowAiHintFirst'));
      }
    } catch (e) {
      setNotice(errorText(e));
    }
  };

  const remove = async (entry: DiaryEntry): Promise<void> => {
    // 项目铁律：禁止原生弹窗，统一走自绘确认框。
    if (!(await api.showConfirm!(t('diary.confirmDelete')))) return;
    try {
      await api.diaryDelete(entry.id);
      await loadEntries(effectiveRoleId);
    } catch (e) {
      setNotice(String(e));
    }
  };

  const toggleRole = (roleId: string): void => {
    setEditor((prev) => {
      if (!prev) return prev;
      const has = prev.visibleRoleIds.includes(roleId);
      const next = has
        ? prev.visibleRoleIds.filter((r) => r !== roleId)
        : [...prev.visibleRoleIds, roleId];
      return { ...prev, visibleRoleIds: next };
    });
  };

  const regenerate = async (entry: DiaryEntry): Promise<void> => {
    // 项目铁律：强制重生成必须自绘二次确认，禁止 window.confirm。
    if (!(await api.showConfirm!(t('diary.confirmRegenerateComment')))) return;
    try {
      const res = await api.diaryRegenerateComments(entry.id, entry.visibleRoleIds);
      setNotice(
        res.generatedRoleIds.length > 0
          ? t('diary.aiDone').replace('{roles}', res.generatedRoleIds.join(', '))
          : t(res.reason ? `diary.reason.${res.reason}` : 'diary.aiSkipped').replace('{roles}', res.skippedRoleIds.join(', '))
      );
      await loadEntries(effectiveRoleId);
    } catch (e) {
      setNotice(String(e));
    }
  };

  /** 单条留言强制重生成：同样走自绘确认 + 主进程 force 软撤旧串。 */
  const regenerateOne = async (entry: DiaryEntry, roleId: string): Promise<void> => {
    if (!(await api.showConfirm!(t('diary.confirmRegenerateComment')))) return;
    try {
      const res = await api.diaryCommentRegenerateOne(entry.id, roleId);
      setNotice(
        res.generatedRoleIds.length > 0
          ? t('diary.aiDone').replace('{roles}', res.generatedRoleIds.join(', '))
          : t(res.reason ? `diary.reason.${res.reason}` : 'diary.aiSkipped').replace('{roles}', res.skippedRoleIds.join(', '))
      );
      await loadEntries(effectiveRoleId);
    } catch (e) {
      setNotice(String(e));
    }
  };

  /**
   * 用户回复由事件驱动立即触发一轮 AI 回复。
   * v3.0.25：提交瞬间即清空草稿——diaryReplyAdd 内部含整轮 AI 生成，不能等它返回才清；
   * 失败（返回 ok=false 或抛错）把用户原文放回草稿并保留错误提示，绝不丢文本。
   */
  const sendReply = async (entry: DiaryEntry, comment: DiaryComment): Promise<void> => {
    const draft = replyDrafts[comment.id] || '';
    const text = draft.trim();
    if (!text || replyBusy[comment.id]) return;
    setReplyBusy((prev) => ({ ...prev, [comment.id]: true }));
    setReplyErrors((prev) => ({ ...prev, [comment.id]: '' }));
    // 关键：先清后 await，IPC pending 期间输入框必须为空（此时 input 也被 busy 禁用）。
    setReplyDrafts((prev) => ({ ...prev, [comment.id]: '' }));
    try {
      const res = await api.diaryReplyAdd(entry.id, comment.id, text);
      if (!res.ok) {
        setReplyDrafts((prev) => ({ ...prev, [comment.id]: draft }));
        setReplyErrors((prev) => ({ ...prev, [comment.id]: res.error || t('diary.replyFailed') }));
      }
      await loadEntries(effectiveRoleId);
    } catch (e) {
      setReplyDrafts((prev) => ({ ...prev, [comment.id]: draft }));
      setReplyErrors((prev) => ({ ...prev, [comment.id]: String(e) }));
    } finally {
      setReplyBusy((prev) => ({ ...prev, [comment.id]: false }));
    }
  };

  const summarize = async (entry: DiaryEntry): Promise<void> => {
    try {
      const res = await api.diarySummarize(entry.id);
      setNotice(
        res.generatedRoleIds.length > 0
          ? t('diary.aiDone').replace('{roles}', res.generatedRoleIds.join(', '))
          : t(res.reason ? `diary.reason.${res.reason}` : 'diary.aiSkipped').replace('{roles}', res.skippedRoleIds.join(', '))
      );
      await loadEntries(effectiveRoleId);
    } catch (e) {
      setNotice(String(e));
    }
  };

  const deleteComment = async (entry: DiaryEntry, commentId: string): Promise<void> => {
    try {
      await api.diaryUpdate(entry.id, {
        aiComments: entry.aiComments.filter((c) => c.id !== commentId),
      });
      await loadEntries(effectiveRoleId);
    } catch (e) {
      setNotice(String(e));
    }
  };

  // 索引随 entries 重建；查询对象由结构化控件与防抖后文本合并，UI 不含任何匹配逻辑。
  const index = useMemo(() => buildSearchIndex(entries), [entries]);
  const searchQuery = useMemo(() => resolveQuery({
    inlineText: committedText,
    excludeText,
    scope,
    logic,
    sort,
    tags: selectedTags,
    dateFrom,
    dateTo,
  }), [committedText, excludeText, scope, logic, sort, selectedTags, dateFrom, dateTo]);
  const isValid = useMemo(() => hasEffectiveCondition(searchQuery), [searchQuery]);
  const result = useMemo(
    () => isValid
      ? searchDiaries(index, searchQuery, { today: localDateString(new Date()), page })
      : EMPTY_PAGE,
    [index, searchQuery, isValid, page]
  );
  const loading = searchText !== committedText;
  const searchActive = Boolean(
    committedText || excludeText.trim() || selectedTags.length || dateFrom || dateTo ||
    scope !== 'all' || logic !== 'AND' || sort !== 'relevance'
  );

  // v3.0.31 统一规则：全部命中按关联度排序；默认只渲染 5 条，>5 提供「展开全部候选项（还有 N 个）」
  const [suggestExpanded, setSuggestExpanded] = useState(false);
  const allSuggestions = useMemo(
    () => rankCandidates(searchText, entries, (e) => ({
      label: `${e.date} ${e.title || ''} ${e.content}`.trim(),
      keywords: [e.date, e.title || ''],
    })).map((r) => r.item),
    [searchText, entries]
  );
  const suggestions = suggestExpanded ? allSuggestions : allSuggestions.slice(0, MAX_SUGGESTIONS);

  // v3.0.66：搜索建议下拉与高级搜索面板关闭先播 linear 缩回再卸载（全软件气泡统一契约）。
  // 缩回期间沿用最后一次的候选列表 / 面板内容渲染，位置几何完全不变。
  const suggestUi = useRetract(searchText.trim() && allSuggestions.length > 0 ? true : null);
  const lastSuggestRef = useRef<{ list: DiaryEntry[]; query: string } | null>(null);
  if (suggestions.length > 0) lastSuggestRef.current = { list: suggestions, query: searchText };
  const suggestRows = suggestUi.shown
    ? (suggestions.length > 0 ? suggestions : lastSuggestRef.current?.list || [])
    : [];
  const suggestQuery = suggestUi.shown ? (searchText.trim() ? searchText : lastSuggestRef.current?.query || '') : '';
  const advUi = useRetract(advancedOpen ? true : null);

  /** 防抖：280ms 后提交文本并重置页码；历史只在提交时写入，不逐字污染。 */
  useEffect(() => {
    setSuggestExpanded(false);
    const timer = window.setTimeout(() => {
      setCommittedText(searchText);
      setPage(1);
      if (searchText.trim()) setHistory(pushHistory(searchText));
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchText]);

  /** 快捷键：组合键聚焦/清空；Escape 先历史后面板，只有真正关闭才 stopPropagation。 */
  useEffect(() => {
    const handler = (event: KeyboardEvent): void => {
      if (editor) return;
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (mod && event.shiftKey && key === 'f') {
        event.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }
      if (mod && event.shiftKey && key === 'x') {
        event.preventDefault();
        clearAllConditions();
        return;
      }
      if (event.key === 'Escape') {
        let closed = false;
        if (historyOpen) { setHistoryOpen(false); closed = true; }
        else if (advancedOpen) { setAdvancedOpen(false); closed = true; }
        if (closed) {
          event.preventDefault();
          event.stopPropagation();
        }
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [editor, clearAllConditions, advancedOpen, historyOpen]);

  /** 外点关闭：点击搜索区之外时收起历史与高级面板；不拦截输入，不触碰光标链路。 */
  useEffect(() => {
    if (!advancedOpen && !historyOpen) return;
    const handler = (event: MouseEvent): void => {
      const shell = panelRef.current;
      if (shell && !shell.contains(event.target as Node)) {
        setAdvancedOpen(false);
        setHistoryOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [advancedOpen, historyOpen]);

  /** 打开编辑态后锚点滚动 + 正文命中的大致行定位；不承诺字符级精度。 */
  useEffect(() => {
    if (!editor || !pendingJumpIdRef.current || editor.id !== pendingJumpIdRef.current) return;
    const id = pendingJumpIdRef.current;
    const offset = pendingOffsetRef.current;
    const terms = pendingTermsRef.current;
    pendingJumpIdRef.current = null;
    pendingOffsetRef.current = 0;
    pendingTermsRef.current = [];
    window.setTimeout(() => {
      const anchor = editorRef.current?.querySelector<HTMLElement>(`[data-diary-id="${id}"]`);
      if (anchor) {
        anchor.scrollIntoView({ block: 'center' });
        flashElement(anchor, 'setting-flash');
      }
      const textarea = contentRef.current;
      if (!textarea || offset <= 0) return;
      const pos = Math.min(Math.max(0, offset), textarea.value.length);
      const line = textarea.value.slice(0, pos).split('\n').length;
      const lineHeight = Number.parseFloat(window.getComputedStyle(textarea).lineHeight);
      try {
        textarea.setSelectionRange(pos, Math.min(textarea.value.length, pos + (terms[0]?.length || 0)));
      } catch {
        // 某些浏览器在不可见 textarea 上拒绝选区；忽略即可，片段与锚点已展示。
      }
      textarea.focus();
      if (Number.isFinite(lineHeight) && lineHeight > 0) {
        textarea.scrollTop = Math.max(0, (line - TEXTAREA_LEADING_LINES) * lineHeight);
      }
    }, 30);
  }, [editor]);

  /** 从编辑态返回时恢复列表滚动位置；搜索条件不清空。 */
  useLayoutEffect(() => {
    if (editor || scrollTopRef.current === 0) return;
    const top = scrollTopRef.current;
    scrollTopRef.current = 0;
    window.setTimeout(() => {
      if (listRef.current) listRef.current.scrollTop = top;
    }, 0);
  }, [editor]);

  const applyQuick = (key: QuickKey): void => {
    const range = quickRange(key);
    setDateFrom(range.from);
    setDateTo(range.to);
    setActiveQuick(key);
    setPage(1);
  };

  const toggleSelectedTag = (tag: string): void => {
    setSelectedTags((prev) => prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]);
    setPage(1);
  };

  const commitTag = (raw: string): void => {
    if (!editor) return;
    const next = normalizeTags([...editor.tags, raw]);
    setEditor({ ...editor, tags: next });
    setTagDraft('');
  };

  const applyHistory = (term: string): void => {
    setSearchText(term);
    setCommittedText(term);
    setHistoryOpen(false);
    setPage(1);
    setHistory(pushHistory(term));
  };

  const openFromResult = (item: DiarySearchResult): void => {
    scrollTopRef.current = listRef.current?.scrollTop ?? 0;
    pendingJumpIdRef.current = item.entry.id;
    pendingOffsetRef.current = item.primary.field === 'content' ? item.primary.offset : 0;
    pendingTermsRef.current = item.matchedTerms;
    setEditor({
      id: item.entry.id,
      selfRoleId: item.entry.selfRoleId,
      date: item.entry.date,
      title: item.entry.title || '',
      content: item.entry.content,
      allowAi: item.entry.allowAi,
      visibleRoleIds: [...item.entry.visibleRoleIds],
      tags: normalizeTags(item.entry.tags),
    });
    setTagDraft('');
  };

  const jumpTo = (entry: DiaryEntry): void => {
    clearAllConditions();
    window.setTimeout(() => {
      const el = listRef.current?.querySelector<HTMLElement>(`[data-diary-id="${entry.id}"]`);
      if (el) {
        el.scrollIntoView({ block: 'center' });
        flashElement(el, 'setting-flash');
      }
    }, 30);
  };

  const identityLabel = identity ? t('diary.currentIdentity', { name: identity.name }) : '';
  const effectiveLabel = pickerMode === 'current'
    ? identityLabel
    : (selfRoles.find((r) => r.id === effectiveRoleId)?.name || identityLabel);

  const chips: Array<{ key: string; label: string; clear: () => void; muted?: boolean }> = [];
  if (scope !== 'all') chips.push({ key: 'scope', label: t(scopeLabelKey(scope)), clear: () => setScope('all') });
  if (logic !== 'AND') {
    chips.push({
      key: 'logic',
      label: t(logic === 'OR' ? 'diary.searchLogicOr' : 'diary.searchLogicAnd'),
      clear: () => setLogic('AND'),
    });
  }
  if (excludeText.trim()) {
    chips.push({
      key: 'exclude',
      label: `${t('diary.searchExclude')}: ${excludeText.trim()}`,
      clear: () => setExcludeText(''),
    });
  }
  if (dateFrom || dateTo) {
    chips.push({
      key: 'date',
      label: `${dateFrom || t('diary.searchDateFrom')} - ${dateTo || t('diary.searchDateTo')}`,
      clear: () => { setDateFrom(''); setDateTo(''); setActiveQuick(null); },
      muted: Boolean(dateFrom && dateTo && dateFrom > dateTo),
    });
  }
  for (const tag of selectedTags) {
    chips.push({ key: `tag:${tag}`, label: tag, clear: () => toggleSelectedTag(tag) });
  }
  if (sort !== 'relevance') {
    chips.push({
      key: 'sort',
      label: t(sort === 'newest' ? 'diary.searchSortNewest' : 'diary.searchSortOldest'),
      clear: () => setSort('relevance'),
    });
  }

  return (
    <div className="diary-panel">
      <div className="diary-toolbar">
        <h2 className="diary-heading">{t('diary.title')}</h2>
        <div className="diary-toolbar-right">
          {/* v3.0.23：原只读 span 收敛为下拉；第一项复用「当前身份（name）」文案，其后列出 settings.selfRoles。
              current 是保留 value（自我身份 id 为 UUID），选项数 = selfRoles.length + 1。 */}
          {identity && selfRoles.length > 0 && (
            <label className="diary-identity-picker">
              <span className="diary-identity-label">{t('diary.identityPickerLabel')}</span>
            <SelectMenu
              className="diary-identity-select"
              value={pickerMode === 'current' ? 'current' : (specificRoleId ?? 'current')}
              onChange={handleIdentityChange}
              options={[
                { value: 'current', label: identityLabel },
                ...selfRoles.map((r) => ({ value: r.id, label: r.name })),
              ]}
              title={t('diary.identityPickerLabel')}
            />
            </label>
          )}
          {identity && (
            <button
              type="button"
              className="diary-primary"
              onClick={() => setEditor(emptyEditor(effectiveRoleId))}
            >
              + {t('diary.newEntry')}
            </button>
          )}
        </div>
      </div>

      <div className="diary-layout">
        <div className="diary-main">
          {notice && <div className="diary-hint">{notice}</div>}

          {!identity ? (
            <div className="diary-empty-state">
              <div className="diary-empty-icon" aria-hidden="true">📔</div>
              <div className="diary-empty-title">{t('diary.noIdentity')}</div>
              <div className="diary-hint">{t('diary.noIdentityHint')}</div>
              <button type="button" className="diary-primary" onClick={() => onGoToIdentitySettings?.()}>
                {t('diary.goCreateIdentity')}
              </button>
            </div>
          ) : (
            <>
              <div className="diary-search-shell" ref={panelRef}>
                <div className="diary-search">
                <div className="diary-search-row">
                  <input
                    ref={searchInputRef}
                    className="diary-input"
                    value={searchText}
                    placeholder={t('diary.searchPlaceholderCurrent')}
                    aria-label={t('diary.searchKeywords')}
                    onChange={(e) => setSearchText(e.target.value)}
                  />
                  <button
                    type="button"
                    className="diary-search-icon-btn"
                    data-custom-title={t('diary.searchShortcutClear')}
                    onClick={clearAllConditions}
                  >
                    {t('diary.searchClearAll')}
                  </button>
                  <button
                    type="button"
                    className="diary-search-icon-btn"
                    aria-expanded={historyOpen}
                    onClick={() => setHistoryOpen((open) => !open)}
                  >
                    {t('diary.searchHistory')}
                  </button>
                  <button
                    type="button"
                    className="diary-search-icon-btn"
                    data-custom-title={advancedOpen ? t('diary.advancedSearchClose') : t('diary.advancedSearchOpen')}
                    aria-expanded={advancedOpen}
                    onClick={() => setAdvancedOpen((open) => !open)}
                  >
                    {t('diary.advancedSearch')}
                  </button>
                </div>
                {historyOpen && (
                  <div className="diary-search-history">
                    <div className="diary-hint diary-hint--tight">{t('diary.searchHistory')}</div>
                    {history.length === 0 && <div className="diary-hint">{t('diary.searchNoResultHint')}</div>}
                    {history.map((term) => (
                      <div className="diary-search-history-row" key={term}>
                        <button type="button" onClick={() => applyHistory(term)}>{term}</button>
                        <button
                          type="button"
                          data-custom-title={t('diary.searchHistoryRemove')}
                          aria-label={t('diary.searchHistoryRemove')}
                          onClick={() => setHistory(removeHistory(term))}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    {history.length > 0 && (
                      <button type="button" onClick={() => setHistory(clearHistory())}>
                        {t('diary.searchHistoryClear')}
                      </button>
                    )}
                  </div>
                )}
                {suggestUi.shown && suggestRows.length > 0 && (
                  <div className={`diary-suggest${suggestUi.leaving ? ' leaving' : ''}`}>
                    {suggestRows.map((s) => (
                      <button type="button" key={s.id} onClick={() => jumpTo(s)}>
                        {highlightParts(`${s.date} ${s.title || ''}`, suggestQuery).map((p, i) =>
                          p.hit ? <mark key={i}>{p.text}</mark> : <React.Fragment key={i}>{p.text}</React.Fragment>
                        )}
                      </button>
                    ))}
                    <SuggestMore
                      total={allSuggestions.length}
                      visible={MAX_SUGGESTIONS}
                      expanded={suggestExpanded}
                      onToggle={() => setSuggestExpanded((v) => !v)}
                    />
                  </div>
                )}
                <div className="diary-hint diary-hint--tight">{t('diary.searchInlineHint')}</div>
              </div>

              {advUi.shown && (
                <div className={`diary-search-panel${advUi.leaving ? ' leaving' : ''}`}>
                  <label className="diary-search-field">
                    <span>{t('diary.searchScope')}</span>
                    <SelectMenu
                      value={scope}
                      onChange={(value) => { setScope(value as SearchScope); setPage(1); }}
                      options={[
                        { value: 'all', label: t('diary.searchScopeAll') },
                        { value: 'title', label: t('diary.searchScopeTitle') },
                        { value: 'content', label: t('diary.searchScopeContent') },
                        ...(TAGS_ENABLED ? [{ value: 'tags', label: t('diary.searchScopeTags') }] : []),
                      ]}
                    />
                  </label>
                  <div className="diary-search-field">
                    <span>{t('diary.searchLogic')}</span>
                    <label className="diary-check">
                      <input type="radio" name="diary-search-logic" checked={logic === 'AND'} onChange={() => { setLogic('AND'); setPage(1); }} />
                      <span>{t('diary.searchLogicAnd')}</span>
                    </label>
                    <label className="diary-check">
                      <input type="radio" name="diary-search-logic" checked={logic === 'OR'} onChange={() => { setLogic('OR'); setPage(1); }} />
                      <span>{t('diary.searchLogicOr')}</span>
                    </label>
                  </div>
                  <label className="diary-search-field">
                    <span>{t('diary.searchExclude')}</span>
                    <input
                      className="diary-input"
                      value={excludeText}
                      onChange={(e) => { setExcludeText(e.target.value); setPage(1); }}
                    />
                  </label>
                  <div className="diary-search-field-row">
                    <label className="diary-search-field">
                      <span>{t('diary.searchDateFrom')}</span>
                      <ThemeDateTimeInput
                        className="diary-input"
                        type="date"
                        value={dateFrom}
                        onChange={(v) => { setDateFrom(v); setActiveQuick(null); setPage(1); }}
                      />
                    </label>
                    <label className="diary-search-field">
                      <span>{t('diary.searchDateTo')}</span>
                      <ThemeDateTimeInput
                        className="diary-input"
                        type="date"
                        value={dateTo}
                        onChange={(v) => { setDateTo(v); setActiveQuick(null); setPage(1); }}
                      />
                    </label>
                  </div>
                  <div className="diary-search-quick">
                    <span>{t('diary.searchTimeQuick')}</span>
                    {QUICK_KEYS.map((quick) => (
                      <button
                        type="button"
                        key={quick.key}
                        className={activeQuick === quick.key ? 'diary-chip diary-chip--active' : 'diary-chip'}
                        onClick={() => applyQuick(quick.key)}
                      >
                        {t(quick.label)}
                      </button>
                    ))}
                  </div>
                  {TAGS_ENABLED && index.allTags.length > 0 && (
                    <div className="diary-search-field">
                      <span>{t('diary.tagFilter')}</span>
                      <div className="diary-tag-options">
                        {index.allTags.map((tag) => (
                          <button
                            type="button"
                            key={tag}
                            className={selectedTags.includes(tag) ? 'diary-chip diary-chip--active' : 'diary-chip'}
                            aria-pressed={selectedTags.includes(tag)}
                            onClick={() => toggleSelectedTag(tag)}
                          >
                            {tag}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <label className="diary-search-field">
                    <span>{t('diary.searchSort')}</span>
                    <SelectMenu
                      value={sort}
                      onChange={(value) => { setSort(value as SearchSort); setPage(1); }}
                      options={[
                        { value: 'relevance', label: t('diary.searchSortRelevance') },
                        { value: 'newest', label: t('diary.searchSortNewest') },
                        { value: 'oldest', label: t('diary.searchSortOldest') },
                      ]}
                    />
                  </label>
                </div>
              )}

              {chips.length > 0 && (
                <div className="diary-filter-chips">
                  {chips.map((chip) => (
                    <button
                      type="button"
                      key={chip.key}
                      className={chip.muted ? 'diary-chip diary-chip--muted' : 'diary-chip'}
                      data-custom-title={t('diary.searchClearOne')}
                      onClick={chip.clear}
                    >
                      {chip.label} ×
                    </button>
                  ))}
                  <button type="button" onClick={clearAllConditions}>{t('diary.searchClearAll')}</button>
                </div>
              )}
              </div>
              <div className="diary-hint">{t('diary.identityHint')}</div>

              {editor && (
                <div className="diary-editor" ref={editorRef} data-diary-id={editor.id ?? ''}>
                  <div className="diary-editor-head">{effectiveLabel}</div>
                  <div className="diary-field-row">
                    <div className="diary-field">
                      <label>{t('diary.date')}</label>
                      <ThemeDateTimeInput
                        className="diary-input"
                        type="date"
                        value={editor.date}
                        onChange={(v) => setEditor({ ...editor, date: v })}
                      />
                    </div>
                    <div className="diary-field">
                      <label>{t('diary.titleField')}</label>
                      <input
                        className="diary-input"
                        value={editor.title}
                        onChange={(e) => setEditor({ ...editor, title: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="diary-field diary-field--content">
                    <label>{t('diary.content')}</label>
                    <textarea
                      ref={contentRef}
                      className="diary-input diary-content-input"
                      value={editor.content}
                      onChange={(e) => setEditor({ ...editor, content: e.target.value })}
                    />
                  </div>
                  {TAGS_ENABLED && (
                    <div className="diary-field diary-tags-field">
                      <label>
                        {t('diary.tags')} {editor.tags.length}/{TAG_MAX_COUNT}
                      </label>
                      <input
                        className="diary-input"
                        value={tagDraft}
                        placeholder={t('diary.tagsPlaceholder')}
                        aria-label={t('diary.tags')}
                        onChange={(e) => setTagDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ',') {
                            e.preventDefault();
                            commitTag(tagDraft);
                          }
                        }}
                      />
                      <div className="diary-tag-chips">
                        {editor.tags.map((tag) => (
                          <button
                            type="button"
                            key={tag}
                            data-custom-title={t('diary.searchClearOne')}
                            aria-label={t('diary.searchClearOne')}
                            onClick={() => setEditor({ ...editor, tags: editor.tags.filter((item) => item !== tag) })}
                          >
                            {tag} ×
                          </button>
                        ))}
                      </div>
                      <div className="diary-hint diary-hint--tight">{t('diary.tagsHint')}</div>
                    </div>
                  )}
                  {/* v3.0.27：独立 flex 行，保证正文 textarea 与「允许 AI 留言」全比例不重叠 */}
                  <div className="diary-check-block">
                    <label className="diary-check">
                      <input
                        type="checkbox"
                        checked={editor.allowAi}
                        onChange={(e) => setEditor({
                          ...editor,
                          allowAi: e.target.checked,
                          visibleRoleIds: e.target.checked ? editor.visibleRoleIds : [],
                        })}
                      />
                      <span>{t('diary.allowAi')}</span>
                    </label>
                    <div className="diary-hint diary-hint--tight">{t('diary.allowAiHint')}</div>
                  </div>
                  <fieldset className="diary-role-pick" disabled={!editor.allowAi}>
                    <legend>{t('diary.visibleRoles')}</legend>
                    {!editor.allowAi && <div className="diary-hint">{t('diary.visibleRolesHint')}</div>}
                    {editor.allowAi && (
                      <>
                        {/* 全选/清空固定在滚动容器之外，不随人物列表滚动 */}
                        <div className="diary-bulk">
                          <button type="button" onClick={() => setEditor({ ...editor, visibleRoleIds: roles.map((r) => r.id) })}>
                            {t('diary.selectAll')}
                          </button>
                          <button type="button" onClick={() => setEditor({ ...editor, visibleRoleIds: [] })}>
                            {t('diary.clearAll')}
                          </button>
                        </div>
                        {roles.length === 0 && <div className="diary-hint">{t('diary.noRoles')}</div>}
                        <div className="diary-role-list">
                          {roles.map((r) => (
                            <label key={r.id} className="diary-check" data-custom-title={r.name}>
                              <input
                                type="checkbox"
                                checked={editor.visibleRoleIds.includes(r.id)}
                                onChange={() => toggleRole(r.id)}
                              />
                              <span className="diary-role-name">{r.name}</span>
                            </label>
                          ))}
                        </div>
                      </>
                    )}
                  </fieldset>
                  <div className="diary-hint">{t('diary.scheduleHint')}</div>
                  <div className="diary-actions">
                    <button type="button" className="diary-primary" onClick={() => void save()}>{t('diary.save')}</button>
                    <button type="button" onClick={() => setEditor(null)}>{t('diary.cancel')}</button>
                  </div>
                </div>
              )}

              {!editor && (
                <div className="diary-entries" ref={listRef}>
                  {!searchActive && entries.length === 0 && <div className="diary-empty">{t('diary.noEntries')}</div>}
                  {!searchActive && entries.map((entry) => (
                    <article className="diary-card" key={entry.id} data-diary-id={entry.id}>
                      <div className="diary-card-head">
                        <div>
                          <div className="diary-date">{entry.date}</div>
                          <h3>{entry.title || entry.date}</h3>
                        </div>
                        <div className="diary-card-actions">
                          {!entry.allowAi && <span className="diary-badge">🔒 {t('diary.localOnly')}</span>}
                          <button type="button" onClick={() => setEditor({
                            id: entry.id,
                            selfRoleId: entry.selfRoleId,
                            date: entry.date,
                            title: entry.title || '',
                            content: entry.content,
                            allowAi: entry.allowAi,
                            visibleRoleIds: [...entry.visibleRoleIds],
                            tags: normalizeTags(entry.tags),
                          })}>{t('diary.edit')}</button>
                          <button type="button" onClick={() => void remove(entry)}>{t('diary.delete')}</button>
                        </div>
                      </div>
                      <div className="diary-content">{entry.content}</div>
                      {entry.allowAi && (
                        <>
                          <div className="diary-actions">
                            <button type="button" onClick={() => void regenerate(entry)}>{t('diary.regenerateComments')}</button>
                            <button type="button" onClick={() => void summarize(entry)}>{t('diary.summarize')}</button>
                          </div>
                          <div className="diary-section-title">{t('diary.comments')}</div>
                          {entry.aiComments.filter((c) => !c.revoked).length === 0 && (
                            <div className="diary-hint">{t('diary.noComments')}</div>
                          )}
                          {entry.aiComments.filter((c) => !c.revoked).map((c) => {
                            const roleName = roles.find((r) => r.id === c.roleId)?.name || c.roleId;
                            const thread = (c.replies || []).filter((r) => !r.revoked);
                            const busy = replyBusy[c.id] === true;
                            return (
                              <div className="diary-comment" key={c.id} data-comment-id={c.id}>
                                <div className="diary-meta">
                                  <span>{roleName}</span>
                                  <span>{t(`diary.tone.${c.tone}`)}</span>
                                  <span>{t('diary.commentMeta').replace('{mood}', c.moodAt).replace('{affinity}', String(c.affinityAt))}</span>
                                  {busy && <span className="diary-badge diary-reply-badge">{t('diary.replyGenerating')}</span>}
                                  {!busy && c.awaitingUserReply !== false && (
                                    <span className="diary-badge">{t('diary.awaitingReply')}</span>
                                  )}
                                </div>
                                <div className="diary-text">{c.text}</div>
                                {thread.length > 0 && (
                                  <div className="diary-comment-thread">
                                    {thread.map((r) => (
                                      <div className={`diary-reply diary-reply--${r.author}`} key={r.id}>
                                        <span className="diary-reply-author">
                                          {r.author === 'user' ? t('diary.replyFromMe') : `${t('diary.replyFromAi')} · ${roleName}`}
                                        </span>
                                        <span className="diary-reply-time">{r.created_at}</span>
                                        <div className="diary-text">{r.text}</div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                                <div className="diary-reply-compose">
                                  <input
                                    className="diary-input diary-reply-input"
                                    value={replyDrafts[c.id] || ''}
                                    disabled={busy}
                                    placeholder={t('diary.replyPlaceholder')}
                                    aria-label={t('diary.replyPlaceholder')}
                                    onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') { e.preventDefault(); void sendReply(entry, c); }
                                    }}
                                  />
                                  <button type="button" disabled={busy || !(replyDrafts[c.id] || '').trim()} onClick={() => void sendReply(entry, c)}>
                                    {busy ? t('diary.replyGenerating') : t('diary.replySend')}
                                  </button>
                                  <button type="button" disabled={busy} onClick={() => void regenerateOne(entry, c.roleId)}>
                                    {t('diary.regenerateComments')}
                                  </button>
                                  <button type="button" onClick={() => void deleteComment(entry, c.id)}>{t('diary.deleteComment')}</button>
                                </div>
                                {replyErrors[c.id] && (
                                  <button
                                    type="button"
                                    className="diary-reply-error"
                                    data-custom-title={replyErrors[c.id]}
                                    onClick={() => void sendReply(entry, c)}
                                  >
                                    {t('diary.replyFailed')}
                                  </button>
                                )}
                              </div>
                            );
                          })}
                          <div className="diary-section-title">{t('diary.summaries')}</div>
                          {entry.visibleRoleIds.length === 0 && <div className="diary-hint">{t('diary.noVisible')}</div>}
                          {entry.visibleRoleIds.map((rid) => (
                            <DiarySummaryLine key={rid} diary={entry} roleId={rid} roles={roles} />
                          ))}
                        </>
                      )}
                      {/* v3.0.25：留言排程与实时倒计时，数据随 diary:list 同通道返回 */}
                      <DiarySchedule tasks={entry.scheduleTasks || []} roles={roles} entry={entry} t={t} />
                    </article>
                  ))}

                  {searchActive && (
                    <div className="diary-results">
                      {loading && <div className="diary-search-loading">{t('diary.searchLoading')}</div>}
                      {!loading && result.total > 0 && (
                        <div className="diary-result-count">
                          {t('diary.searchResultCount').replace('{count}', String(result.total))}
                        </div>
                      )}
                      {!loading && !isValid && (
                        <div className="diary-empty">
                          <div>{t('diary.searchNoResult')}</div>
                          <div className="diary-hint">{t('diary.searchNoResultHint')}</div>
                        </div>
                      )}
                      {!loading && isValid && result.total === 0 && (
                        <div className="diary-empty">
                          <div>{t('diary.searchNoResult')}</div>
                          <div className="diary-hint">{t('diary.searchNoResultHint')}</div>
                        </div>
                      )}
                      {!loading && result.items.map((item) => (
                        <article
                          className="diary-card diary-result-card"
                          key={item.entry.id}
                          data-diary-id={item.entry.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => openFromResult(item)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              openFromResult(item);
                            }
                          }}
                        >
                          <div className="diary-card-head">
                            <div>
                              <div className="diary-date">{item.entry.date}</div>
                              <h3>{item.entry.title || item.entry.date}</h3>
                            </div>
                            <div className="diary-badge">
                              {t('diary.searchRelevance')} {item.score}
                            </div>
                          </div>
                          <div className="diary-meta">
                            <span>{item.entry.created_at}</span>
                            <span>{item.entry.updated_at}</span>
                          </div>
                          <div className="diary-result-badges">
                            {item.matchedFields.map((field) => (
                              <span className="diary-badge" key={field}>{t(hitLabelKey(field))}</span>
                            ))}
                          </div>
                          <div className="diary-result-snippet">
                            {item.primary.parts.map((part, i) => (
                              part.hit
                                ? <mark key={i} className="diary-result-mark">{part.text}</mark>
                                : <React.Fragment key={i}>{part.text}</React.Fragment>
                            ))}
                          </div>
                          {TAGS_ENABLED && item.entry.tags && item.entry.tags.length > 0 && (
                            <div className="diary-tag-chips">
                              {item.entry.tags.map((tag) => <span className="diary-chip" key={tag}>{tag}</span>)}
                            </div>
                          )}
                        </article>
                      ))}
                      {!loading && result.hasMore && (
                        <button type="button" onClick={() => setPage(result.nextPage)}>{t('chat.more')}</button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

/** 摘要区按角色渲染：只显示当前仍可见角色的、未撤销且游标匹配的摘要。 */
const DiarySummaryLine: React.FC<{
  diary: DiaryEntry;
  roleId: string;
  roles: Role[];
}> = ({ diary, roleId, roles }) => {
  const raw = ((diary as DiaryEntry & { diary_summaries?: Array<{
    diaryId: string; roleId: string; text: string; revoked: boolean;
    selfRoleId: string; sourceUpdatedAt: string; visibleRoleIdsSnapshot: string[];
  }> }).diary_summaries) || [];
  const texts = raw
    .filter((s) => s.diaryId === diary.id && s.roleId === roleId && !s.revoked &&
      s.selfRoleId === diary.selfRoleId && s.sourceUpdatedAt === diary.updated_at &&
      s.visibleRoleIdsSnapshot.every((r) => diary.visibleRoleIds.includes(r)))
    .map((s) => s.text);
  if (texts.length === 0) return null;
  return (
    <div className="diary-summary">
      <div className="diary-meta">{roles.find((r) => r.id === roleId)?.name || roleId}</div>
      {texts.map((text, i) => <div className="diary-text" key={i}>{text}</div>)}
    </div>
  );
};
