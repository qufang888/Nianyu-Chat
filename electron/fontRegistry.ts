/**
 * 用户导入字体注册表（v3.0.31，纯 Node 模块，零 electron import）。
 *
 * 字体是**机器本地资产**：落在 userData/fonts/<id>.<ext>，与 custom-sounds 同级，
 * 不进 dataDir、不进备份。settings.fontFamily 只保存 `'custom:<id>'`，换机缺失该 id
 * 时由渲染层 resolveFontStack 自动回退内置字体栈，不会白屏。
 *
 * 安全边界：扩展名白名单 + magic bytes 校验 + 大小/数量上限 + 随机 id 重命名 +
 * manifest 原子写盘（.tmp + renameSync），杜绝路径穿越与半成品注册表。
 */
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';

/** userData 下的字体目录名。 */
export const FONT_DIR_NAME = 'fonts';
/** 字体清单文件名。 */
export const FONT_MANIFEST = 'manifest.json';
/** 单文件上限 20MB（防止超大字体拖垮渲染进程）。 */
export const MAX_FONT_BYTES = 20 * 1024 * 1024;
/** 最多导入 30 个字体。 */
export const MAX_FONT_COUNT = 30;
/** 随机 id 的 hex 字符数（8 位 = 4 字节）。 */
export const FONT_ID_LEN = 8;
/** CSS FontFace family 名前缀。 */
export const FONT_FAMILY_PREFIX = 'NianyuFont_';
/** 允许的扩展名 → 文件头 magic（4 字节）。 */
export const FONT_EXT_MAGIC: Record<string, Buffer> = {
  ttf: Buffer.from([0x00, 0x01, 0x00, 0x00]), // TrueType 常见头；下方另兼容 'true'
  otf: Buffer.from('OTTO', 'ascii'),
  woff: Buffer.from('wOFF', 'ascii'),
  woff2: Buffer.from('wOF2', 'ascii'),
  ttc: Buffer.from('ttcf', 'ascii'),
};
/** 展示用格式名。 */
export const FONT_FORMAT: Record<string, string> = {
  ttf: 'truetype',
  otf: 'opentype',
  woff: 'woff',
  woff2: 'woff2',
  ttc: 'ttc',
};

export interface FontAsset {
  /** 随机 8 位 hex，文件名即 <id>.<ext>。 */
  id: string;
  /** 用户可读名（源文件名去扩展名，截断 40 字）。 */
  name: string;
  /** CSS FontFace family 名，固定 NianyuFont_<id>。 */
  family: string;
  format: 'truetype' | 'opentype' | 'woff' | 'woff2' | 'ttc';
  ext: string;
  size: number;
  /** ISO 8601 导入时间。 */
  importedAt: string;
}

function makeError(code: string, message: string): Error {
  const e = new Error(`${code}: ${message}`);
  (e as Error & { code?: string }).code = code;
  return e;
}

function fontDir(userData: string): string {
  return path.join(userData, FONT_DIR_NAME);
}

function manifestPath(userData: string): string {
  return path.join(fontDir(userData), FONT_MANIFEST);
}

function writeAtomic(filePath: string, data: Buffer): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.nyfont.tmp`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, filePath);
}

function readManifest(userData: string): FontAsset[] {
  try {
    const p = manifestPath(userData);
    if (!fs.existsSync(p)) return [];
    const obj = JSON.parse(fs.readFileSync(p, 'utf-8')) as unknown;
    if (!Array.isArray(obj)) return [];
    return obj.filter((x): x is FontAsset => {
      const a = x as Partial<FontAsset>;
      return !!a && typeof a.id === 'string' && /^[0-9a-f]+$/.test(a.id) &&
        typeof a.name === 'string' && typeof a.family === 'string' &&
        typeof a.ext === 'string' && typeof a.size === 'number';
    });
  } catch {
    // 清单损坏时按空表处理，不删除已落盘字体文件（避免误删用户资产）。
    return [];
  }
}

function writeManifest(userData: string, list: FontAsset[]): void {
  writeAtomic(manifestPath(userData), Buffer.from(JSON.stringify(list, null, 2), 'utf-8'));
}

/** 校验扩展名与 magic bytes；不通过抛 E_FONT_FORMAT。 */
export function assertFontFile(srcPath: string): { ext: string; size: number } {
  const ext = String(path.extname(srcPath || '').replace(/^\./, '')).toLowerCase();
  const magic = FONT_EXT_MAGIC[ext];
  if (!magic) throw makeError('E_FONT_FORMAT', '仅支持 ttf / otf / woff / woff2 / ttc 字体文件');
  if (!fs.existsSync(srcPath)) throw makeError('E_FONT_FORMAT', '字体文件不存在');
  const st = fs.statSync(srcPath);
  if (!st.isFile()) throw makeError('E_FONT_FORMAT', '字体路径不是文件');
  if (st.size <= magic.length) throw makeError('E_FONT_FORMAT', '字体文件过小或已损坏');
  if (st.size > MAX_FONT_BYTES) throw makeError('E_FONT_TOO_LARGE', '字体文件超过 20MB 上限');
  const fd = fs.openSync(srcPath, 'r');
  const head = Buffer.alloc(magic.length);
  try {
    fs.readSync(fd, head, 0, head.length, 0);
  } finally {
    fs.closeSync(fd);
  }
  // TTF 兼容 'true' 头（部分老字体使用该标记）；其余按扩展名严格匹配。
  const ttfOk = ext === 'ttf' && head.equals(Buffer.from('true', 'ascii'));
  if (!head.equals(magic) && !ttfOk) throw makeError('E_FONT_FORMAT', '字体文件头与扩展名不符');
  return { ext, size: st.size };
}

/** 列出已导入字体（自动剔除文件已丢失的条目）。 */
export function listFonts(userData: string): FontAsset[] {
  const dir = fontDir(userData);
  return readManifest(userData).filter((a) =>
    /^[0-9a-f]+$/.test(a.id) && fs.existsSync(path.join(dir, `${a.id}.${a.ext}`))
  );
}

/**
 * 导入字体：只复制到 userData/fonts 并写 manifest，**不修改 settings.fontFamily**。
 * 当前字体不因导入而改变（产品口径）。
 */
export function importFont(srcPath: string, userData: string): FontAsset {
  const { ext, size } = assertFontFile(srcPath);
  const list = readManifest(userData);
  if (list.length >= MAX_FONT_COUNT) throw makeError('E_FONT_LIMIT', '已导入字体数量达到上限');
  const id = randomBytes(Math.ceil(FONT_ID_LEN / 2)).toString('hex').slice(0, FONT_ID_LEN);
  const dir = fontDir(userData);
  fs.mkdirSync(dir, { recursive: true });
  const dest = path.join(dir, `${id}.${ext}`);
  // 先复制到临时文件再 rename，失败不留半成品。
  const tmp = `${dest}.nyfont.tmp`;
  try {
    fs.copyFileSync(srcPath, tmp);
    fs.renameSync(tmp, dest);
  } catch (e) {
    try { fs.rmSync(tmp, { force: true }); } catch { /* ignore */ }
    throw makeError('E_FONT_WRITE', `字体写入失败：${(e as Error).message}`);
  }
  const name = path.basename(srcPath, path.extname(srcPath)).slice(0, 40) || `字体 ${id}`;
  const asset: FontAsset = {
    id,
    name,
    family: `${FONT_FAMILY_PREFIX}${id}`,
    format: FONT_FORMAT[ext] as FontAsset['format'],
    ext,
    size,
    importedAt: new Date().toISOString(),
  };
  const next = [...list, asset];
  try {
    writeManifest(userData, next);
  } catch (e) {
    // 清单写失败必须回滚已复制的文件，避免孤儿文件。
    try { fs.rmSync(dest, { force: true }); } catch { /* ignore */ }
    throw makeError('E_FONT_WRITE', `字体清单写入失败：${(e as Error).message}`);
  }
  return asset;
}

/** 删除已导入字体；若正被使用由调用方回退到系统字体。 */
export function removeFont(id: string, userData: string): boolean {
  const safeId = String(id || '').replace(/[^0-9a-f]/gi, '');
  if (!safeId) return false;
  const list = readManifest(userData);
  const hit = list.find((a) => a.id === safeId);
  if (!hit) return false;
  try {
    fs.rmSync(path.join(fontDir(userData), `${hit.id}.${hit.ext}`), { force: true });
  } catch {
    return false;
  }
  writeManifest(userData, list.filter((a) => a.id !== safeId));
  return true;
}
