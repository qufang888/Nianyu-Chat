/**
 * 角色动画「状态 → clip / motion 组」挑选规则（v3.0.36）——纯函数、零 React / three 依赖。
 *
 * 为什么单独成文件：GLB / VRM / Live2D 三条渲染链需要**同一套**状态映射，
 * 且必须能被行为级闸门直接转译执行（改正则/优先级即变红）。
 *
 * 映射来源（优先级从高到低）：
 *   ① 角色显式声明 `states`（DesktopCharacter.states：状态名 → clip/motion/expression 名，可为数组）；
 *   ② 语义名正则（idle / talk / wave / happy / angry / shy / surprised / thinking / yawn / dragged / nod / shake / greet）；
 *   ③ 仅 idle 状态兜底到「时长最长的 clip」（与 v3.0.6 起的既有行为一致）；
 *      其余状态无匹配时返回 null ⇒ 调用方**保持 idle**（不报错、不切黑）。
 *
 * 单一 clip / 无 clip 的模型不走状态机（调用方保持既有行为），本模块的 `pickIdleClipIndex`
 * 在只有 1 个 clip 时即返回 0，与旧逻辑等价。
 */

/** 角色显式状态映射（DesktopCharacter.states 的运行期形状） */
export type AnimStates = Record<string, string | string[]> | null | undefined;

/** 参与挑选的最小 clip 形状（three.AnimationClip 的子集） */
export interface ClipLike {
  name?: string;
  duration?: number;
}

/** 状态映射结果：idle 用哪个 clip，各表情/动作状态用哪个 clip */
export interface ClipMap {
  idle: number | null;
  map: Record<string, number>;
}

/** 交叉淡入时长（秒）：状态切换时前一段淡出、后一段淡入 */
export const ANIM_CROSSFADE_SEC = 0.25;
/** 内部统一用 'idle' 表示待机角色；外部表达式 `neutral` 映射到它 */
export const ANIM_ROLE_IDLE = 'idle';
/** 待机 clip 语义名正则（沿用 v3.0.6 的 prefers，单词边界避免 standard 误命中 stand） */
export const IDLE_CLIP_RE = /(?:^|[_/\s-])(idle|loop|breath|stand|taiki|待機|アイドル)(?:[_/\s-]|$)/i;

/**
 * 非待机状态的语义名正则（按角色表达式名组织；命名不统一，故每个状态一组常见别名）。
 * 命中即用；不命中保持 idle。
 */
export const ANIM_ROLE_RE: Record<string, RegExp> = {
  talk: /(?:^|[_/\s-])(talk|speak|say|voice|chat|mouth|口パク|会話)(?:[_/\s-]|$)/i,
  wave: /(?:^|[_/\s-])(wave|handwave|hands?up|hello|bye|招手)(?:[_/\s-]|$)/i,
  happy: /(?:^|[_/\s-])(happy|joy|smile|laugh|fun|cheer|喜|笑)(?:[_/\s-]|$)/i,
  angry: /(?:^|[_/\s-])(angry|anger|mad|rage|怒)(?:[_/\s-]|$)/i,
  shy: /(?:^|[_/\s-])(shy|blush|embarrass|照れ)(?:[_/\s-]|$)/i,
  surprised: /(?:^|[_/\s-])(surprised?|surprise|shock|startle|驚)(?:[_/\s-]|$)/i,
  thinking: /(?:^|[_/\s-])(think(?:ing)?|ponder|consider|考)(?:[_/\s-]|$)/i,
  yawn: /(?:^|[_/\s-])(yawn|sleep|sleepy|tired|あくび)(?:[_/\s-]|$)/i,
  dragged: /(?:^|[_/\s-])(drag(?:ged)?|hold|carry|pick(?:ed)?up|持ち上げ)(?:[_/\s-]|$)/i,
  nod: /(?:^|[_/\s-])(nod|yes|agree|うなず)(?:[_/\s-]|$)/i,
  shake: /(?:^|[_/\s-])(shake|deny|refuse|首振)(?:[_/\s-]|$)/i,
  greet: /(?:^|[_/\s-])(greet|greeting|hello|hi|bow|挨拶)(?:[_/\s-]|$)/i,
};

/** 表达式 → 内部角色名：`neutral`（以及空值）都表示待机。 */
export function animRoleOf(expression: string | null | undefined): string {
  if (!expression || expression === 'neutral') return ANIM_ROLE_IDLE;
  return String(expression);
}

function toList(v: string | string[] | undefined): string[] {
  if (v == null) return [];
  if (Array.isArray(v)) return v.filter((x) => typeof x === 'string' && x.length > 0);
  return typeof v === 'string' && v.length > 0 ? [v] : [];
}

/** 在 names 里按「显式候选」找下标：先区分大小写精确，再不区分大小写精确，最后子串包含。 */
function matchNamed(names: string[], candidates: string[]): number {
  if (!candidates.length) return -1;
  for (const c of candidates) {
    const i = names.findIndex((n) => n === c);
    if (i >= 0) return i;
  }
  for (const c of candidates) {
    const lc = c.toLowerCase();
    const i = names.findIndex((n) => n.toLowerCase() === lc);
    if (i >= 0) return i;
  }
  for (const c of candidates) {
    const lc = c.toLowerCase();
    const i = names.findIndex((n) => n.toLowerCase().includes(lc));
    if (i >= 0) return i;
  }
  return -1;
}

/** 显式 states 命中（key 用角色名；idle 也接受 states.idle / states.neutral）。 */
function matchExplicit(clips: ClipLike[], role: string, states: AnimStates): number | null {
  if (!states) return null;
  const names = clips.map((c) => String(c?.name || ''));
  const keys = role === ANIM_ROLE_IDLE ? ['idle', 'neutral'] : [role];
  for (const k of keys) {
    const hit = matchNamed(names, toList(states[k]));
    if (hit >= 0) return hit;
  }
  return null;
}

/**
 * idle clip 挑选：显式 idleClip 精确命中 > 待机语义名 > 时长最长。
 * 只有 1 个 clip 时返回 0（与既有单 clip 行为一致）；无 clip 返回 null。
 */
export function pickIdleClipIndex(clips: ClipLike[], idleClip?: string): number | null {
  if (!clips || !clips.length) return null;
  if (idleClip) {
    const exact = clips.findIndex((c) => c?.name === idleClip);
    if (exact >= 0) return exact;
  }
  const named = clips.findIndex((c) => IDLE_CLIP_RE.test(String(c?.name || '')));
  if (named >= 0) return named;
  const longest = clips.reduce((ai, c, i) => ((c?.duration || 0) > (clips[ai]?.duration || 0) ? i : ai), 0);
  return longest;
}

/**
 * 某角色状态应播哪个 clip。
 * @returns 下标；非 idle 状态无匹配返回 null（调用方保持 idle）
 */
export function pickClipForRole(
  clips: ClipLike[],
  role: string,
  opts: { states?: AnimStates; idleClip?: string } = {}
): number | null {
  if (!clips || !clips.length) return null;
  const r = !role || role === 'neutral' ? ANIM_ROLE_IDLE : role;
  const explicit = matchExplicit(clips, r, opts.states);
  if (explicit != null) return explicit;
  if (r === ANIM_ROLE_IDLE) return pickIdleClipIndex(clips, opts.idleClip);
  const re = ANIM_ROLE_RE[r];
  if (re) {
    const i = clips.findIndex((c) => re.test(String(c?.name || '')));
    if (i >= 0) return i;
  }
  return null;
}

/** 一次性建立「状态 → clip 下标」表（渲染层缓存复用，状态切换时只查表）。 */
export function buildClipMap(
  clips: ClipLike[],
  opts: { states?: AnimStates; idleClip?: string } = {}
): ClipMap {
  const out: ClipMap = { idle: pickClipForRole(clips, ANIM_ROLE_IDLE, opts), map: {} };
  if (!clips || !clips.length) return out;
  const roles = new Set<string>([...Object.keys(ANIM_ROLE_RE), ...Object.keys(opts.states || {})]);
  roles.delete(ANIM_ROLE_IDLE);
  roles.delete('nearest');
  roles.delete('neutral');
  for (const r of roles) {
    const idx = pickClipForRole(clips, r, opts);
    if (idx != null) out.map[r] = idx;
  }
  return out;
}

/**
 * Live2D 等「命名组」场景的通用挑选：
 * 显式 states 命中 > 调用方给的既有别名（fallbackKeys，子串匹配，沿用 v3.0.x 的 Live2D 行为）。
 * @returns 组下标；无匹配返回 -1
 */
export function pickGroupIndex(
  groups: string[],
  role: string,
  states?: AnimStates,
  fallbackKeys: string[] = []
): number {
  if (!groups || !groups.length) return -1;
  const r = !role || role === 'neutral' ? ANIM_ROLE_IDLE : role;
  const explicit = matchNamed(groups, toList(states?.[r]));
  if (explicit >= 0) return explicit;
  if (r === ANIM_ROLE_IDLE && states) {
    const idleHit = matchNamed(groups, [...toList(states.idle), ...toList(states.neutral)]);
    if (idleHit >= 0) return idleHit;
  }
  for (const key of fallbackKeys) {
    const lk = key.toLowerCase();
    const i = groups.findIndex((g) => g.toLowerCase().includes(lk));
    if (i >= 0) return i;
  }
  return -1;
}
