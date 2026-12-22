/**
 * v3.0.31 旧版备份「真解析 + 真映射」转换器（纯 Node，零 electron import）。
 *
 * 输入形态：
 *   ① 明文 ZIP（早期 ~ v2.3.47）：data/ 或根布局，可带 _backup_meta.json；
 *   ② v3.0.18 起的 .zip：NYENC001 信封，需本机主密钥解密后才是 ZIP。
 * 输出形态：v3.0.19 v2 容器 = 112B 明文头 + NYENC001 载荷，
 *           载荷 zip 含 data/ + _backup_meta.json(format:2, sources[])，
 *           userdata/ 分区为空（旧格式从未收录，报告逐项声明）。
 *
 * 安全边界：路径穿越 / 绝对 / 盘符 / 超长 / 炸弹大小一律拒绝；
 * 密钥只读取不生成（loadKeyOrThrow），缺密钥零写入；口令不落盘。
 */
import fs from 'node:fs';
import path from 'node:path';
import AdmZip from 'adm-zip';
import {
  KEY_FILE_NAME,
  decryptBackup,
  encryptBackup,
  isEncrypted,
  loadKeyOrThrow,
} from './secureStore';
import {
  FORMAT_VERSION,
  META_NAME,
  buildHeader,
  generatePassphrase,
  isExcludedFromBackup,
  wrapMasterKey,
} from './portableBackup';
import type {
  LegacyConversionReport,
  LegacyConvertOptions,
  LegacyConvertResult,
  LegacyProgress,
  LegacySkippedItem,
} from '../src/types';

/** 硬编码：ZIP 炸弹防护上限（改动需同步 硬编码清单.md）。 */
const MAX_ENTRIES = 200000;
const MAX_ENTRY_BYTES = 512 * 1024 * 1024;
const MAX_TOTAL_UNCOMPRESSED = 2 * 1024 * 1024 * 1024;
const MAX_PATH_LENGTH = 4096;
/** 旧格式从未收录、必须向用户明示的 userData 资产。 */
const UNMIGRATED_USERDATA: readonly string[] = [
  'userdata/skills.json',
  'userdata/skills/',
  'userdata/proactive-nhpp.json',
  'userdata/custom-sounds/',
  'userdata/character-runtime/',
];
/** 机器本地配置，按设计 M7 有意不迁移。 */
const UNMIGRATED_LOCAL_CONFIG: readonly string[] = ['path-config.json', 'custom-data-path.txt'];

/**
 * 抛出带稳定错误码的转换器错误。
 * @param code 错误码
 * @param message 面向调用方的说明
 */
function makeError(code: string, message: string): Error {
  const err = new Error(message) as Error & { code: string };
  err.code = code;
  return err;
}

/** 从旧包提取主密钥：QA 可注入，生产只读 userData 已有密钥，绝不隐式创建。 */
function resolveMasterKey(userData: string, injected?: Buffer): Buffer {
  if (injected) {
    if (!Buffer.isBuffer(injected) || injected.length !== 32) {
      throw makeError('E_BACKUP_FORMAT', '注入的主密钥长度无效');
    }
    return injected;
  }
  return loadKeyOrThrow(path.join(userData, KEY_FILE_NAME));
}

/**
 * 路径穿越 / 非法名防护：统一改用 '/' 后逐段校验，并确认解析结果仍在基准目录内。
 * @param rawName ZIP 条目原名
 * @param base 解压基准目录（仅用于相对性校验，不落盘）
 */
function safeRelative(rawName: string, base: string): string {
  const name = String(rawName || '');
  if (!name || name.includes('\0') || name.length > MAX_PATH_LENGTH) {
    throw makeError('E_BACKUP_FORMAT', '备份条目名非法或过长');
  }
  const normalized = name.replace(/\\/g, '/').replace(/^\.\/+/, '');
  if (!normalized || normalized.endsWith('/')) return normalized;
  if (normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized)) {
    throw makeError('E_BACKUP_FORMAT', `备份条目含绝对路径或盘符：${name}`);
  }
  const segments = normalized.split('/');
  if (segments.includes('..') || segments.includes('.') && segments.length > 1) {
    throw makeError('E_BACKUP_FORMAT', `备份条目含路径穿越：${name}`);
  }
  const resolved = path.resolve(base, ...segments);
  const rel = path.relative(base, resolved);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw makeError('E_BACKUP_FORMAT', `备份条目越界：${name}`);
  }
  return segments.join('/');
}

/** 读取旧 _backup_meta.json（两种布局均可），失败按无清单处理，不抛错。 */
function readLegacyMeta(zip: AdmZip): { version: string | null; createdAt: string | null; raw: unknown } {
  for (const name of [META_NAME, `data/${META_NAME}`]) {
    const entry = zip.getEntry(name);
    if (!entry) continue;
    try {
      const parsed = JSON.parse(entry.getData().toString('utf8')) as Record<string, unknown>;
      return {
        version: typeof parsed.appVersion === 'string' ? parsed.appVersion : null,
        createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : null,
        raw: parsed,
      };
    } catch {
      return { version: null, createdAt: null, raw: null };
    }
  }
  return { version: null, createdAt: null, raw: null };
}

interface ParsedLegacy {
  zip: AdmZip;
  report: LegacyConversionReport;
  entries: Array<{ target: string; data: Buffer }>;
  meta: ReturnType<typeof readLegacyMeta>;
}

/**
 * 只读解析旧包并产出映射计划；不写任何文件。
 * @param zipPath 旧备份路径
 * @param masterKey NYENC001 信封解密用；缺省由调用方提供 userData 后自行读取
 */
function parseLegacyZip(zipPath: string, masterKey?: Buffer): ParsedLegacy {
  if (!zipPath || !fs.existsSync(zipPath)) throw makeError('E_BACKUP_FORMAT', '旧备份文件不存在');
  const file = fs.readFileSync(zipPath);
  if (file.subarray(0, 8).toString('ascii') === 'NYENC002') {
    throw makeError('E_ALREADY_CONVERTED', '该备份已是新版 v2 容器，无需转换');
  }
  let plain: Buffer = file;
  if (isEncrypted(file)) {
    if (!masterKey) throw makeError('E_KEY_MISSING', '旧备份已加密，需要本机主密钥才能解析');
    try {
      plain = decryptBackup(file, masterKey);
    } catch (e) {
      throw makeError('E_BACKUP_FORMAT', `旧备份解密失败：${(e as Error).message}`);
    }
  }
  let zip: AdmZip;
  try {
    zip = new AdmZip(plain);
  } catch (e) {
    throw makeError('E_BACKUP_FORMAT', `旧备份不是有效 ZIP：${(e as Error).message}`);
  }
  const entries = zip.getEntries();
  if (!entries.length) throw makeError('E_BACKUP_FORMAT', '旧备份 ZIP 为空');
  if (entries.length > MAX_ENTRIES) throw makeError('E_BACKUP_FORMAT', '备份条目数超过安全上限');

  const base = path.join(path.dirname(zipPath), '__legacy_safety_base__');
  const meta = readLegacyMeta(zip);
  const skipped: LegacySkippedItem[] = [];
  const mapped: Array<{ target: string; data: Buffer }> = [];
  let migratedBytes = 0;

  for (const entry of entries) {
    if (entry.isDirectory) continue;
    const rel = safeRelative(entry.entryName, base);
    if (!rel) continue;
    if (rel === META_NAME || rel === `data/${META_NAME}`) continue; // M4：单独升级，不混入 data/
    if (isExcludedFromBackup(rel)) {
      skipped.push({ path: rel, reason: '机器本地 / 临时文件，按备份排除规则不迁移' });
      continue;
    }
    if (rel.startsWith('userdata/')) {
      skipped.push({ path: rel, reason: '旧版备份格式未收录 userData 资产，无法迁移' });
      continue;
    }
    const data = entry.getData();
    if (!Buffer.isBuffer(data)) throw makeError('E_BACKUP_FORMAT', `条目读取失败：${rel}`);
    if (data.length > MAX_ENTRY_BYTES) throw makeError('E_BACKUP_FORMAT', `单条目超过大小上限：${rel}`);
    migratedBytes += data.length;
    if (migratedBytes > MAX_TOTAL_UNCOMPRESSED) throw makeError('E_BACKUP_FORMAT', '解压后总大小超过安全上限');
    const target = rel.startsWith('data/') ? rel : `data/${rel}`;
    mapped.push({ target, data });
    if (mapped.length > MAX_ENTRIES) throw makeError('E_BACKUP_FORMAT', '映射条目数超过安全上限');
  }

  if (!mapped.some((m) => m.target === 'data/store.json')) {
    throw makeError('E_BACKUP_FORMAT', '旧备份缺少可识别的 store.json，不是有效的念语备份');
  }
  for (const item of UNMIGRATED_USERDATA) {
    skipped.push({ path: item, reason: '旧版备份格式从未收录该 userData 资产，非解析丢失' });
  }
  for (const item of UNMIGRATED_LOCAL_CONFIG) {
    skipped.push({ path: item, reason: '机器本地路径配置，有意不迁移' });
  }

  return {
    zip,
    report: {
      migratedFiles: mapped.length,
      migratedBytes,
      skipped,
      appVersion: meta.version,
    },
    entries: mapped,
    meta,
  };
}

/**
 * 只读预检：识别旧 ZIP 形态并产出迁移报告，零写入。
 * @param zipPath 旧备份路径
 * @param masterKey 可选主密钥（加密信封需要）
 */
export function analyzeLegacyZip(zipPath: string, masterKey?: Buffer): LegacyConversionReport {
  return parseLegacyZip(zipPath, masterKey).report;
}

/**
 * 旧 ZIP → v2 真解析转换：逐条目映射重建，原子写盘，失败清理半成品。
 * @param opts 转换选项；destPath 必须是不覆盖的新路径
 */
export function convertLegacyZipToV2(opts: LegacyConvertOptions): LegacyConvertResult {
  const { zipPath, destPath, userData, appVersion, onProgress } = opts;
  if (!destPath) throw makeError('E_BACKUP_FORMAT', '转换目标路径为空');
  if (fs.existsSync(destPath)) throw makeError('E_BACKUP_FORMAT', '转换目标已存在，拒绝覆盖');

  const masterKey = resolveMasterKey(userData, opts.masterKey);
  const parsed = parseLegacyZip(zipPath, masterKey);
  const passphrase = generatePassphrase();
  const wrap = wrapMasterKey(masterKey, passphrase, appVersion || parsed.meta.version || '');

  // 进度回调：每条目一次，异常不影响转换（与既有下载进度语义一致）。
  const total = parsed.entries.length;
  parsed.entries.forEach((item, index) => {
    const progress: LegacyProgress = { done: index + 1, total, current: item.target };
    try { onProgress?.(progress); } catch { /* 进度回调异常不影响转换 */ }
  });

  const rebuilt = new AdmZip();
  for (const item of parsed.entries) rebuilt.addFile(item.target, item.data);
  const meta = {
    appVersion: String(appVersion || parsed.meta.version || ''),
    createdAt: new Date().toISOString(),
    format: FORMAT_VERSION,
    sources: [{ key: 'data', prefix: 'data', target: 'dataDir', rel: 'data' }],
    convertedFrom: 'legacy-zip',
  };
  rebuilt.addFile(META_NAME, Buffer.from(JSON.stringify(meta, null, 2), 'utf8'));

  const payload = encryptBackup(rebuilt.toBuffer(), masterKey);
  const header = buildHeader(meta.appVersion, wrap.salt, wrap, payload.length);
  const output = Buffer.concat([header, payload]);

  const tmp = `${destPath}.nyenc.tmp`;
  try {
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.writeFileSync(tmp, output);
    fs.renameSync(tmp, destPath);
  } catch (e) {
    try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch { /* ignore */ }
    try { if (fs.existsSync(destPath)) fs.unlinkSync(destPath); } catch { /* ignore */ }
    throw makeError('E_CONVERT_WRITE', `写入转换结果失败：${(e as Error).message}`);
  }
  return { path: destPath, passphrase, report: parsed.report };
}
