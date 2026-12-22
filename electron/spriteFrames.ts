/**
 * 序列帧（精灵图）识别（v3.0.36）——纯函数、零 Electron 依赖。
 *
 * 两种来源（优先级从高到低）：
 *   ① 显式 `sprite.json`（包内任意层级，根目录优先）：`{"frames":["a_01.png",...],"fps":12}`。
 *      帧路径相对 `sprite.json` 所在目录，必须落在包内、且是**静态位图**（png/jpg/jpeg/webp/bmp/avif）；
 *      帧数 3~300，fps 1~24（缺省 12，越界夹紧）。
 *   ② 自动探测：同目录 + 同前缀 + 连续数字后缀 + 同扩展名的序列（如 `run_00.png, run_01.png, …`，
 *      从 0 或 1 起连续，≥3 帧，取帧数最多的一组）。gif / apng / svg 不参与（它们有自己的解码语义）。
 *
 * 只有 `pickEntry` / `importOne` 读文件；本模块只做判定，便于 scripts/verify-v3036-pet-compat.mjs
 * 直接转译执行（改阈值/正则即变红）。
 */

/** 允许作为序列帧的扩展名（静态位图；不含 gif/apng/svg） */
export const SPRITE_FRAME_EXT = new Set(['png', 'jpg', 'jpeg', 'webp', 'bmp', 'avif']);
/** 帧数下限（少于 3 帧视为普通立绘，不启动切帧） */
export const SPRITE_MIN_FRAMES = 3;
/** 帧数上限（防止误把大量散图当序列帧导致内存/解码压力） */
export const SPRITE_MAX_FRAMES = 300;
/** 缺省帧率 */
export const SPRITE_DEFAULT_FPS = 12;
/** 帧率下限 / 上限 */
export const SPRITE_MIN_FPS = 1;
export const SPRITE_MAX_FPS = 24;
/** 末尾连续数字后缀：前缀取最短（数字串尽量长），如 `walk_01` → prefix=`walk_`, digits=`01` */
export const SPRITE_SEQ_RE = /^(.+?)(\d+)$/;

export interface SpriteSequence {
  /** 入口（= 第一帧相对路径，兼容既有 entry 语义） */
  entry: string;
  /** 按播放顺序排列的帧（相对角色包根目录） */
  frames: string[];
  /** 帧率（1~24） */
  fps: number;
}

/** 统一路径分隔符并去掉开头的 `./`。 */
export function normalizeRel(rel: string): string {
  return String(rel || '').replace(/\\/g, '/').replace(/^\.\//, '');
}

/** 相对路径是否安全（不含 `..` / 空段 / 绝对路径 / 盘符）。 */
export function isSafeRel(rel: string): boolean {
  const norm = normalizeRel(rel);
  if (!norm) return false;
  if (norm.startsWith('/') || /^[a-zA-Z]:/.test(norm)) return false;
  return !norm.split('/').some((seg) => seg === '..' || seg === '');
}

function dirOf(rel: string): string {
  const norm = normalizeRel(rel);
  const i = norm.lastIndexOf('/');
  return i >= 0 ? norm.slice(0, i) : '';
}

function extOfRel(rel: string): string {
  const base = normalizeRel(rel).split('/').pop() || '';
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
}

/**
 * 解析显式 `sprite.json`。
 * @param raw 已 JSON.parse 的内容
 * @param files 包内全部相对路径（listFiles 结果）
 * @param manifestRel `sprite.json` 自身的相对路径（帧路径相对其所在目录）
 */
export function parseSpriteManifest(raw: any, files: string[], manifestRel: string): SpriteSequence | null {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.frames)) return null;
  const dir = dirOf(manifestRel);
  const present = new Set(files.map(normalizeRel));
  const frames: string[] = [];
  for (const item of raw.frames) {
    if (typeof item !== 'string' || !item.trim()) return null;
    const rel = normalizeRel(dir ? `${dir}/${item}` : item);
    if (!isSafeRel(rel)) return null;
    if (!present.has(rel)) return null;
    if (!SPRITE_FRAME_EXT.has(extOfRel(rel))) return null;
    frames.push(rel);
  }
  if (frames.length < SPRITE_MIN_FRAMES || frames.length > SPRITE_MAX_FRAMES) return null;
  let fps = SPRITE_DEFAULT_FPS;
  const n = Number(raw.fps);
  if (Number.isFinite(n)) fps = Math.min(SPRITE_MAX_FPS, Math.max(SPRITE_MIN_FPS, Math.round(n)));
  return { entry: frames[0], frames, fps };
}

/**
 * 自动探测序列帧：同目录 + 同前缀 + 连续数字后缀 + 同扩展名；从 0 或 1 起连续；≥3 帧；取帧数最多。
 */
export function detectSpriteSequence(files: string[]): SpriteSequence | null {
  const groups = new Map<string, { items: { rel: string; num: number }[] }>();
  for (const raw of files) {
    const rel = normalizeRel(raw);
    const slash = rel.lastIndexOf('/');
    const dir = slash >= 0 ? rel.slice(0, slash) : '';
    const base = slash >= 0 ? rel.slice(slash + 1) : rel;
    const dot = base.lastIndexOf('.');
    if (dot <= 0) continue;
    const ext = base.slice(dot + 1).toLowerCase();
    if (!SPRITE_FRAME_EXT.has(ext)) continue; // gif/apng/svg/其它一律不参与
    const m = SPRITE_SEQ_RE.exec(base.slice(0, dot));
    if (!m) continue;
    const prefix = m[1];
    const num = Number.parseInt(m[2], 10);
    if (!prefix || !Number.isFinite(num)) continue;
    const key = `${dir}\u0000${prefix}\u0000${ext}`;
    let g = groups.get(key);
    if (!g) {
      g = { items: [] };
      groups.set(key, g);
    }
    g.items.push({ rel, num });
  }
  let best: SpriteSequence | null = null;
  for (const g of groups.values()) {
    const sorted = [...g.items].sort((a, b) => a.num - b.num);
    let dup = false;
    for (let i = 1; i < sorted.length; i++) if (sorted[i].num === sorted[i - 1].num) { dup = true; break; }
    if (dup) continue; // 同号不同名：不认定为序列
    const start = sorted[0].num;
    if (start !== 0 && start !== 1) continue;
    let contiguous = true;
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].num !== sorted[i - 1].num + 1) { contiguous = false; break; }
    }
    if (!contiguous) continue;
    if (sorted.length < SPRITE_MIN_FRAMES || sorted.length > SPRITE_MAX_FRAMES) continue;
    const frames = sorted.map((it) => it.rel);
    if (!best || frames.length > best.frames.length) {
      best = { entry: frames[0], frames, fps: SPRITE_DEFAULT_FPS };
    }
  }
  return best;
}

/**
 * 综合入口：先读显式 `sprite.json`（需传 readJson），失败或未提供则自动探测序列。
 * @param files 包内相对路径列表
 * @param readJson 读取并解析包内 JSON 的回调（相对路径 → 对象）；不传则跳过显式清单
 */
export function detectSprite(files: string[], readJson?: (rel: string) => unknown): SpriteSequence | null {
  if (readJson) {
    const manifests = files
      .map(normalizeRel)
      .filter((f) => (f.split('/').pop() || '').toLowerCase() === 'sprite.json')
      .sort((a, b) => a.split('/').length - b.split('/').length || a.length - b.length);
    for (const m of manifests) {
      try {
        const parsed = parseSpriteManifest(readJson(m), files, m);
        if (parsed) return parsed;
      } catch {
        /* 坏 JSON：回落自动探测（导入不因清单写错而失败） */
      }
    }
  }
  return detectSpriteSequence(files);
}
