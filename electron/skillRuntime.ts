// 技能运行时纯函数核心（v3.0.30 新增）——资源按需加载 + 调用状态追踪
// ============================================================================
// 安全红线（不得削弱）：
//   1. 技能**不执行任何脚本**。本模块只解析文本引用、按引用清单从已登记的文本资源中
//      挑选并注入提示词，没有任何 eval / require / child_process / 动态代码执行。
//   2. 资源路径必须位于 resources/ 或 references/ 下且无 `..` / 绝对路径 / 反斜杠；
//      脚本类扩展名一律拒绝并给出可见诊断，绝不「静默忽略」。
//   3. 本模块零外部依赖（纯函数），便于 QA 用 esbuild 真转译后直接断言。
//
// 与 electron/skills.ts 的关系：
//   skills.ts 负责 SKILL.md 解析、skills.json 存储、作用域优先级（chat > role > global）；
//   本模块负责「引用解析 → 按需选择 → 注入块构造 → 调用状态机」，被 skills.ts 调用。
//   本版技能仍以**纯指令注入**为主，新增的是资源按需加载与状态追踪，不伪造脚本执行。
import type { SkillScope } from '../src/types';

// ===== 硬编码常量（同步登记 硬编码清单.md）=====
export const SKILL_RESOURCE_MAX_FILES = 3; // 单次最多按需加载 3 份资源（与 SKILL.md「1–3 份」同口径）
export const SKILL_RESOURCE_MAX_CHARS = 6000; // 单份资源注入字符上限
export const SKILL_RESOURCE_TOTAL_CHARS = 12000; // 单次注入资源总字符上限
export const SKILL_RESOURCE_BODY_MAX = 20_000; // 单份资源导入字符上限
export const SKILL_RESOURCE_PATH_MAX = 160; // 资源相对路径最大长度
export const SKILL_INVOCATION_HISTORY_MAX = 60; // 内存中保留的最近调用记录条数

/** 明确禁止作为技能资源加载的扩展名（可执行/脚本/二进制） */
export const SKILL_BLOCKED_RESOURCE_EXT = [
  '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.sh', '.bash', '.zsh',
  '.bat', '.cmd', '.ps1', '.exe', '.dll', '.scr', '.com', '.msi',
  '.py', '.rb', '.php', '.pl', '.vbs', '.node', '.wasm', '.jar',
] as const;

export interface SkillResource {
  /** 相对资源路径，例如 resources/话术示例.md 或 references/knowledge/01-证据分级.md */
  name: string;
  /** 纯文本内容（不执行） */
  content: string;
  /** 字符数（落盘时归一化） */
  size?: number;
  kind?: 'text' | 'markdown' | 'json';
  addedAt?: string;
}

export interface SkillRuntimeLike {
  id: string;
  name: string;
  scope?: SkillScope;
  body: string;
  resources?: SkillResource[];
  enabled?: boolean;
  scriptBlocked?: boolean;
}

export interface ResourceRef {
  path: string;
  line: number;
  /** 规范化后的问题原因（仅当不合法时存在） */
  issue?: 'unsafe_path' | 'script_extension' | 'empty_path';
}

export interface ResourceDecision {
  path: string;
  status: 'loaded' | 'not_found' | 'unsafe_path' | 'script_extension' | 'budget_exceeded' | 'low_relevance';
  score: number;
  reason: string;
}

export interface ResourceLoadOptions {
  maxFiles?: number;
  maxCharsPerFile?: number;
  totalChars?: number;
  /** 关联对话上下文（用户最新输入等），为空时按引用顺序取前 k 份 */
  query?: string;
}

export interface ResourceSelection {
  selected: SkillResource[];
  decisions: ResourceDecision[];
  refs: ResourceRef[];
}

export type SkillInvocationState = 'discovered' | 'selected' | 'executing' | 'result' | 'error';

export interface SkillInvocation {
  id: string;
  skillId: string;
  skillName: string;
  scope: SkillScope;
  state: SkillInvocationState;
  /** 执行模式固定为 prompt-injection：明确区别于脚本/工具执行 */
  mode: 'prompt-injection';
  startedAt: string;
  updatedAt: string;
  loadedResources: string[];
  diagnostics: string[];
  result?: string;
  error?: string;
  errorCategory?: SkillErrorCategory;
}

export type SkillErrorCategory =
  | 'not_found'
  | 'unsafe_path'
  | 'script_blocked'
  | 'size_limit'
  | 'invalid_resource'
  | 'state_conflict'
  | 'unknown';

const RESOURCE_PREFIXES = ['resources/', 'references/'] as const;
const ALLOWED_STATE_TRANSITIONS: Record<SkillInvocationState, readonly SkillInvocationState[]> = {
  discovered: ['selected', 'error'],
  selected: ['executing', 'error'],
  executing: ['result', 'error'],
  result: ['discovered'],
  error: ['discovered'],
};

/** 去掉路径锚点、首尾空白与前导 ./ */
export function normalizeResourcePath(raw: string): string {
  let p = String(raw || '').trim();
  const hash = p.indexOf('#');
  if (hash >= 0) p = p.slice(0, hash);
  p = p.replace(/\\/g, '/').replace(/^\.\//, '');
  while (p.startsWith('./')) p = p.slice(2);
  return p.trim();
}

/** 路径安全判定：禁止绝对路径 / 目录逃逸 / 反斜杠 / 控制字符 / URL / 脚本扩展名 */
export function isSafeResourcePath(raw: string): boolean {
  const input = String(raw || '').trim();
  if (input.includes('\\')) return false; // 反斜杠一律拒（跨平台逃逸防护）
  const p = normalizeResourcePath(input);
  if (!p || p.length > SKILL_RESOURCE_PATH_MAX) return false;
  if (!RESOURCE_PREFIXES.some((prefix) => p.toLowerCase().startsWith(prefix))) return false;
  if (/^[a-zA-Z]:/.test(p) || p.startsWith('/') || p.includes('\\')) return false;
  if (p.includes('..') || p.includes('//') || /[\x00-\x1f\x7f]/.test(p)) return false;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(p)) return false;
  if (p.endsWith('/') || p.endsWith('.')) return false;
  const lower = p.toLowerCase();
  return !SKILL_BLOCKED_RESOURCE_EXT.some((ext) => lower.endsWith(ext));
}

/** 返回路径被拒的具体原因（用于 UI 可见诊断） */
export function classifyResourcePath(raw: string): 'ok' | 'unsafe_path' | 'script_extension' | 'empty_path' {
  const p = normalizeResourcePath(raw);
  if (!p) return 'empty_path';
  if (isSafeResourcePath(p)) return 'ok';
  const lower = p.toLowerCase();
  if (RESOURCE_PREFIXES.some((prefix) => lower.startsWith(prefix)) && !p.includes('..') &&
      !p.startsWith('/') && !p.includes('\\') && !/^[a-zA-Z]:/.test(p) &&
      SKILL_BLOCKED_RESOURCE_EXT.some((ext) => lower.endsWith(ext))) {
    return 'script_extension';
  }
  return 'unsafe_path';
}

/**
 * 从 SKILL.md 正文中抽取资源引用（反引号包裹路径、Markdown 链接、裸路径）；
 * 保留首次出现行号与稳定顺序，重复路径去重。非法路径同样返回，附带 issue 供诊断。
 */
export function parseResourceRefs(body: string): ResourceRef[] {
  const text = String(body || '');
  const lines = text.split(/\r?\n/);
  const found: ResourceRef[] = [];
  const seen = new Set<string>();
  const push = (raw: string, line: number): void => {
    const p = normalizeResourcePath(raw);
    if (!p) return;
    // 只关心引用了「资源目录」的片段，避免把普通英文句子误判为路径
    const lower = p.toLowerCase();
    if (!RESOURCE_PREFIXES.some((prefix) => lower.includes(prefix))) return;
    // 截取到第一个资源目录起点（例如 "见 references/a.md 与说明" → "references/a.md"）
    const idx = lower.search(/resources\/|references\//);
    const trimmed = p.slice(idx).split(/[\s)"'，。；,]/)[0];
    if (!trimmed || seen.has(trimmed)) return;
    seen.add(trimmed);
    const issue = classifyResourcePath(trimmed);
    found.push({ path: trimmed, line, issue: issue === 'ok' ? undefined : issue });
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const m of line.matchAll(/`([^`\n]+)`/g)) push(m[1], i + 1);
    for (const m of line.matchAll(/\[[^\]]*\]\(([^)\n]+)\)/g)) push(m[1], i + 1);
    for (const m of line.matchAll(/(?:^|[\s(（])((?:resources|references)\/[^\s)"'`，。；]+)/g)) push(m[1], i + 1);
  }
  return found;
}

/** 查询分词：中文逐字 + 英文/数字词（小写），供倒排/相关度计算共用 */
export function tokenizeQuery(text: string): string[] {
  const out = new Set<string>();
  const s = String(text || '').toLowerCase();
  for (const m of s.matchAll(/[a-z0-9_]{2,}/g)) out.add(m[0]);
  for (const m of s.matchAll(/[\u3400-\u9fff]/g)) out.add(m[0]);
  return [...out];
}

/** 相关度打分：路径命中权重高于正文，避免长文靠字数取胜 */
export function scoreResourceRelevance(tokens: string[], path: string, content: string): number {
  if (!tokens.length) return 0;
  const p = String(path || '').toLowerCase();
  const c = String(content || '').toLowerCase();
  let score = 0;
  for (const t of tokens) {
    if (p.includes(t)) score += 3;
    if (c.includes(t)) score += 1;
  }
  return score;
}

/**
 * 按需资源选择：只从 SKILL.md 引用列表里挑，绝不把技能包全部资源塞进提示词。
 * 有 query 时按相关度排序并跳过 0 分资源；无 query 时按引用顺序取前 k 份。
 */
export function selectResourcesForSkill(
  skill: SkillRuntimeLike,
  query = '',
  opts: ResourceLoadOptions = {}
): ResourceSelection {
  const maxFiles = Math.max(0, opts.maxFiles ?? SKILL_RESOURCE_MAX_FILES);
  const maxChars = Math.max(0, opts.maxCharsPerFile ?? SKILL_RESOURCE_MAX_CHARS);
  const totalChars = Math.max(0, opts.totalChars ?? SKILL_RESOURCE_TOTAL_CHARS);
  const refs = parseResourceRefs(skill.body || '');
  const resources = Array.isArray(skill.resources) ? skill.resources : [];
  const byName = new Map<string, SkillResource>();
  for (const r of resources) {
    const key = normalizeResourcePath(r?.name);
    if (key && byName.has(key)) continue;
    if (key) byName.set(key, r);
  }
  const tokens = tokenizeQuery(query);
  const decisions: ResourceDecision[] = [];
  const candidates: { ref: ResourceRef; resource: SkillResource; score: number; order: number }[] = [];

  for (let i = 0; i < refs.length; i++) {
    const ref = refs[i];
    if (ref.issue === 'unsafe_path') {
      decisions.push({ path: ref.path, status: 'unsafe_path', score: 0, reason: '路径越界或不在 resources/、references/ 下' });
      continue;
    }
    if (ref.issue === 'script_extension') {
      decisions.push({ path: ref.path, status: 'script_extension', score: 0, reason: '脚本/可执行文件扩展名已拦截，技能不执行脚本' });
      continue;
    }
    const resource = byName.get(normalizeResourcePath(ref.path));
    if (!resource || typeof resource.content !== 'string' || !resource.content.trim()) {
      decisions.push({ path: ref.path, status: 'not_found', score: 0, reason: '未导入该资源文件（SKILL.md 仅含路径文本）' });
      continue;
    }
    candidates.push({ ref, resource, score: scoreResourceRelevance(tokens, ref.path, resource.content), order: i });
  }

  const hasScore = tokens.length > 0 && candidates.some((c) => c.score > 0);
  candidates.sort((a, b) => {
    if (tokens.length > 0 && b.score !== a.score) return b.score - a.score;
    return a.order - b.order;
  });

  let usedChars = 0;
  const selected: SkillResource[] = [];
  for (const c of candidates) {
    if (tokens.length > 0 && hasScore && c.score === 0) {
      decisions.push({ path: c.ref.path, status: 'low_relevance', score: 0, reason: '与当前对话相关性为 0，按需跳过' });
      continue;
    }
    if (selected.length >= maxFiles) {
      decisions.push({ path: c.ref.path, status: 'budget_exceeded', score: c.score, reason: `超过单次最多加载 ${maxFiles} 份资源上限` });
      continue;
    }
    const remaining = Math.min(maxChars, totalChars - usedChars);
    if (remaining <= 0) {
      decisions.push({ path: c.ref.path, status: 'budget_exceeded', score: c.score, reason: '注入字符预算已用尽' });
      continue;
    }
    const content = c.resource.content.length > remaining
      ? `${c.resource.content.slice(0, remaining - 1)}…`
      : c.resource.content;
    selected.push({ ...c.resource, name: normalizeResourcePath(c.ref.path), content, size: content.length });
    usedChars += content.length;
    decisions.push({ path: c.ref.path, status: 'loaded', score: c.score, reason: '按引用按需加载' });
  }
  // 决策按引用顺序输出，便于 UI 稳定展示
  decisions.sort((a, b) => refs.findIndex((r) => r.path === a.path) - refs.findIndex((r) => r.path === b.path));
  return { selected, decisions, refs };
}

/** 转义资源正文中的标签，防止伪造 <skill> / <skill-resources> 结构 */
function escapeResourceText(text: string): string {
  return String(text || '')
    .replace(/<skill-resources/gi, '<\\skill-resources')
    .replace(/<\/skill-resources>/gi, '<\\/skill-resources>')
    .replace(/<skill/gi, '<\\skill')
    .replace(/<\/skill>/gi, '<\\/skill>');
}

function escapeAttr(v: string): string {
  return String(v || '').replace(/["<>\n\r]/g, ' ').trim();
}

/** 构造资源按需加载块：包含来源（文件名+路径）与加载失败原因，绝不隐藏错误 */
export function buildSkillResourceBlock(
  skillName: string,
  selection: ResourceSelection
): string {
  const lines: string[] = [`<skill-resources skill="${escapeAttr(skillName)}">`];
  for (const r of selection.selected) {
    lines.push(
      `<resource path="${escapeAttr(r.name)}" chars="${r.content.length}">\n${escapeResourceText(r.content)}\n</resource>`
    );
  }
  const failed = selection.decisions.filter((d) => d.status !== 'loaded');
  if (failed.length) {
    const diag = failed.map((d) => `${d.path}: ${d.status} (${d.reason})`).join('；');
    lines.push(`<load-diagnostics>${escapeResourceText(diag)}</load-diagnostics>`);
  }
  lines.push('</skill-resources>');
  return lines.join('\n');
}

/**
 * 带 description 的完整提示词构造（供 skills.ts 调用）。
 * 无资源引用时与纯指令注入同构，保证既有行为与基线测试零回归。
 */
export function buildSkillsPromptDetailed(
  skills: (SkillRuntimeLike & { description?: string })[],
  query = '',
  opts: ResourceLoadOptions = {}
): string {
  if (!Array.isArray(skills) || skills.length === 0) return '';
  const lines: string[] = [
    '【可用技能】',
    '以下是用户为本对话启用的技能。当对话情境符合某个技能的 description 时，按该技能的正文执行；不相关时不要提及。',
  ];
  for (const s of skills) {
    if (!s || !s.name) continue;
    const body = String(s.body || '').replace(/<skill/gi, '<\\skill').replace(/<\/skill>/gi, '<\\/skill>');
    lines.push(`<skill name="${escapeAttr(s.name)}" description="${escapeAttr(s.description || '')}">\n${body}\n</skill>`);
    const selection = selectResourcesForSkill(s, query, opts);
    if (selection.decisions.length > 0) {
      lines.push(buildSkillResourceBlock(s.name, selection));
    }
  }
  return lines.join('\n');
}

// ===== 调用状态机（发现 → 选择 → 执行/注入 → 结果/错误）=====
export function classifySkillError(code: string): SkillErrorCategory {
  const c = String(code || '').toLowerCase();
  if (c.includes('not_found')) return 'not_found';
  if (c.includes('unsafe') || c.includes('path')) return 'unsafe_path';
  if (c.includes('script')) return 'script_blocked';
  if (c.includes('size') || c.includes('limit') || c.includes('budget')) return 'size_limit';
  if (c.includes('invalid')) return 'invalid_resource';
  if (c.includes('state')) return 'state_conflict';
  return 'unknown';
}

export function createSkillInvocation(
  skill: Pick<SkillRuntimeLike, 'id' | 'name' | 'scope'>,
  now = new Date().toISOString()
): SkillInvocation {
  return {
    id: `sinv_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e6).toString(36)}`,
    skillId: skill.id,
    skillName: skill.name,
    scope: (skill.scope || 'global') as SkillScope,
    state: 'discovered',
    mode: 'prompt-injection',
    startedAt: now,
    updatedAt: now,
    loadedResources: [],
    diagnostics: [],
  };
}

export function canTransitionSkillState(from: SkillInvocationState, to: SkillInvocationState): boolean {
  return (ALLOWED_STATE_TRANSITIONS[from] || []).includes(to);
}

/** 状态转移：非法转移返回带 state_conflict 诊断的新对象，不抛异常 */
export function transitionSkillInvocation(
  inv: SkillInvocation,
  to: SkillInvocationState,
  patch: Partial<Pick<SkillInvocation, 'loadedResources' | 'diagnostics' | 'result' | 'error' | 'errorCategory'>> = {},
  now = new Date().toISOString()
): SkillInvocation {
  if (!canTransitionSkillState(inv.state, to)) {
    return {
      ...inv,
      diagnostics: [...inv.diagnostics, `非法状态转移 ${inv.state} → ${to}`],
      error: `非法状态转移 ${inv.state} → ${to}`,
      errorCategory: 'state_conflict',
      state: 'error',
      updatedAt: now,
    };
  }
  return {
    ...inv,
    ...patch,
    state: to,
    updatedAt: now,
    loadedResources: patch.loadedResources ? [...patch.loadedResources] : inv.loadedResources,
    diagnostics: patch.diagnostics ? [...inv.diagnostics, ...patch.diagnostics] : inv.diagnostics,
  };
}

/** 一次完整「注入 + 资源按需加载」的编排结果（供 skills.ts 记录状态） */
export function runSkillInjection(
  skill: SkillRuntimeLike & { description?: string },
  query = '',
  opts: ResourceLoadOptions = {},
  now = new Date().toISOString()
): { prompt: string; selection: ResourceSelection; invocation: SkillInvocation } {
  const selection = selectResourcesForSkill(skill, query, opts);
  const failed = selection.decisions.filter((d) => d.status !== 'loaded');
  let inv = createSkillInvocation(skill, now);
  inv = transitionSkillInvocation(inv, 'selected', {
    loadedResources: selection.selected.map((r) => r.name),
    diagnostics: selection.decisions
      .filter((d) => d.status !== 'loaded')
      .map((d) => `${d.path}: ${d.status} (${d.reason})`),
  }, now);
  inv = transitionSkillInvocation(inv, 'executing', {}, now);
  if (failed.some((d) => d.status === 'unsafe_path' || d.status === 'script_extension')) {
    const reason = failed.find((d) => d.status === 'unsafe_path' || d.status === 'script_extension')!;
    inv = transitionSkillInvocation(inv, 'error', {
      error: `${reason.path}: ${reason.reason}`,
      errorCategory: classifySkillError(reason.status),
    }, now);
  } else {
    const body = String(skill.body || '').replace(/<skill/gi, '<\\skill').replace(/<\/skill>/gi, '<\\/skill>');
    const prompt = [
      `<skill name="${escapeAttr(skill.name)}" description="${escapeAttr(skill.description || '')}">\n${body}\n</skill>`,
      buildSkillResourceBlock(skill.name, selection),
    ].join('\n');
    inv = transitionSkillInvocation(inv, 'result', {
      result: `已注入指令正文与 ${selection.selected.length} 份按需资源`,
    }, now);
    return { prompt, selection, invocation: inv };
  }
  const body = String(skill.body || '').replace(/<skill/gi, '<\\skill').replace(/<\/skill>/gi, '<\\/skill>');
  const prompt = `<skill name="${escapeAttr(skill.name)}" description="${escapeAttr(skill.description || '')}">\n${body}\n</skill>`;
  return { prompt, selection, invocation: inv };
}

/** 纯内存调用记录环形缓冲（主进程持有实例；无任何 I/O） */
export function createSkillInvocationTracker(max = SKILL_INVOCATION_HISTORY_MAX) {
  const items: SkillInvocation[] = [];
  return {
    push(inv: SkillInvocation): SkillInvocation {
      items.push(inv);
      while (items.length > max) items.shift();
      return inv;
    },
    list(): SkillInvocation[] {
      return [...items];
    },
    lastForSkill(skillId: string): SkillInvocation | undefined {
      for (let i = items.length - 1; i >= 0; i--) if (items[i].skillId === skillId) return items[i];
      return undefined;
    },
    clear(): void {
      items.length = 0;
    },
  };
}
