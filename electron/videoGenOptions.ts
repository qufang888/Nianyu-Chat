/**
 * v3.0.27 生视频参数校验 / 安全化唯一真源（纯模块，不依赖 electron）。
 *
 * 优先级（架构设计 §1.3）：
 *   1. opts 未传（旧调用方 / 朋友圈任务）→ 回退全局 settings.videoGen；
 *   2. opts 字段显式且合法 → 使用 opts（size 仅 trim，原样透传大小写 X）；
 *   3. opts 字段显式但非法 → 硬编码默认值 + warning（经 video:done.warn 提示）。
 *
 * 名称只用于本地落盘文件名，绝不改写聊天消息内容 / 标题。
 */

/** 与 src/types.ts 的 VideoGenerateOptions 结构一致（主进程侧独立声明避免循环依赖）。 */
export interface VideoGenerateOptionsInput {
  name?: string;
  size?: string;
  duration?: number | string;
}

/** 全局 settings.videoGen 中本模块需要的字段。 */
export interface VideoGenGlobalOptions {
  size?: string;
  duration?: string;
}

/** 校验 / 安全化后的最终参数。 */
export interface NormalizedVideoOptions {
  size: string;
  duration: 5 | 10 | 15;
  fileNameBase: string;
  warnings: string[];
}

/** 单一字段校验结果。 */
export interface NormalizedField<T> {
  value: T;
  valid: boolean;
}

export const VIDEO_SIZE_RE = /^(\d{1,4})[xX](\d{1,4})$/;
export const VIDEO_SIZE_MIN = 64;
export const VIDEO_SIZE_MAX = 4096;
export const VIDEO_SIZE_DEFAULT = '1280x720';
export const VIDEO_DURATION_ALLOWED = [5, 10, 15] as const;
export const VIDEO_DURATION_DEFAULT: 5 | 10 | 15 = 5;
export const VIDEO_NAME_MAX = 80;
export const VIDEO_NAME_DEFAULT_PREFIX = 'gen_';
export const VIDEO_EXT = '.mp4';

/** Windows 保留设备名（忽略大小写），命中后前置下划线。 */
const WINDOWS_RESERVED_RE = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;
/** 文件名非法字符：Windows 禁用字符 + ASCII 控制字符 + DEL。 */
const ILLEGAL_NAME_CHARS_RE = /[<>:"/\\|?*\x00-\x1F\x7F]/g;
/** 连续空白折叠为下划线。 */
const WHITESPACE_RE = /\s+/g;

/**
 * 校验 "WxH" 尺寸：宽高各 64–4096 的正整数；合法时保留用户原始大小写。
 * @param input 用户输入（可含首尾空白）
 * @param fallback 非法时返回值，默认 VIDEO_SIZE_DEFAULT
 */
export function normalizeSize(
  input?: string,
  fallback: string = VIDEO_SIZE_DEFAULT
): NormalizedField<string> {
  const raw = typeof input === 'string' ? input.trim() : '';
  const match = VIDEO_SIZE_RE.exec(raw);
  if (!match) return { value: fallback, valid: false };
  const w = Number(match[1]);
  const h = Number(match[2]);
  if (!Number.isInteger(w) || !Number.isInteger(h)) return { value: fallback, valid: false };
  if (w < VIDEO_SIZE_MIN || w > VIDEO_SIZE_MAX || h < VIDEO_SIZE_MIN || h > VIDEO_SIZE_MAX) {
    return { value: fallback, valid: false };
  }
  return { value: raw, valid: true };
}

/**
 * 校验时长白名单 [5,10,15]；接受字符串数字（全局配置为字符串）。
 */
export function normalizeDuration(
  input?: number | string
): NormalizedField<5 | 10 | 15> {
  if (input === undefined || input === null || input === '') {
    return { value: VIDEO_DURATION_DEFAULT, valid: false };
  }
  const n = typeof input === 'number' ? input : Number(String(input).trim());
  if (!Number.isFinite(n)) return { value: VIDEO_DURATION_DEFAULT, valid: false };
  if (VIDEO_DURATION_ALLOWED.includes(n as 5 | 10 | 15)) {
    return { value: n as 5 | 10 | 15, valid: true };
  }
  return { value: VIDEO_DURATION_DEFAULT, valid: false };
}

/**
 * 生成本地文件名基名（不含 .mp4）。中文 / emoji 保留；仅去非法字符、折叠空白、
 * 去首尾空格与点、截断 80 字符、规避 Windows 保留名；空值用 gen_时间戳。
 */
export function sanitizeVideoName(input?: string, now: number = Date.now()): string {
  let name = typeof input === 'string' ? input : '';
  name = name.replace(/^[.\s]+|[.\s]+$/g, '');
  name = name.replace(ILLEGAL_NAME_CHARS_RE, '');
  name = name.replace(WHITESPACE_RE, '_');
  name = name.replace(/^[.]+|[.]+$/g, '');
  if (name.length > VIDEO_NAME_MAX) name = name.slice(0, VIDEO_NAME_MAX);
  if (!name) return `${VIDEO_NAME_DEFAULT_PREFIX}${now}`;
  if (WINDOWS_RESERVED_RE.test(name)) name = `_${name}`;
  return name;
}

/** 全局配置回退：保留 v3.0.26 行为（用户可在设置页填任意供应商支持的值）。 */
function fromGlobal(global?: VideoGenGlobalOptions): Pick<NormalizedVideoOptions, 'size' | 'duration'> {
  const size = typeof global?.size === 'string' && global.size.trim() ? global.size.trim() : VIDEO_SIZE_DEFAULT;
  const durationRaw = global?.duration;
  const duration = durationRaw !== undefined && durationRaw !== '' && Number.isFinite(Number(durationRaw))
    ? Number(durationRaw) as 5 | 10 | 15
    : VIDEO_DURATION_DEFAULT;
  return { size, duration };
}

/**
 * 归一化本次生成参数。永远返回完整对象，不抛异常。
 */
export function normalizeVideoOptions(
  opts?: VideoGenerateOptionsInput | null,
  global?: VideoGenGlobalOptions
): NormalizedVideoOptions {
  const warnings: string[] = [];
  const fallback = fromGlobal(global);

  if (!opts || typeof opts !== 'object') {
    return {
      size: fallback.size,
      duration: fallback.duration,
      fileNameBase: `${VIDEO_NAME_DEFAULT_PREFIX}${Date.now()}_${Math.floor(Math.random() * 1e6)}`,
      warnings,
    };
  }

  let size = fallback.size;
  if (opts.size !== undefined) {
    const checked = normalizeSize(opts.size, VIDEO_SIZE_DEFAULT);
    size = checked.value;
    if (!checked.valid) warnings.push('video.invalidSize');
  }

  let duration = fallback.duration;
  if (opts.duration !== undefined) {
    const checked = normalizeDuration(opts.duration);
    duration = checked.value;
    if (!checked.valid) warnings.push('video.useDefault');
  }

  return {
    size,
    duration,
    fileNameBase: sanitizeVideoName(opts.name),
    warnings,
  };
}
