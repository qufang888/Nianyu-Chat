/**
 * 桌面角色素材层（V3）—— 角色包导入 / 落盘 / 本地资源协议。
 *
 * 为什么放在主进程：
 * - 浏览器端拿不到真实路径、也不能解压；角色包（zip）解压、文件夹递归复制必须走 Node。
 * - 解压后的素材要能被角色窗与主窗的渲染层直接读取，因此在这里注册 `nychar://` 私有协议。
 *
 * 目录约定（跟随用户的数据目录，随「数据保存路径」一起搬走）：
 *   <数据目录>/characters/<角色 id>/<角色包内的相对路径…>
 *   <数据目录>/characters/<角色 id>/manifest.json   —— 记录入口文件、类型、原始包名
 *
 * 合规说明：
 * - 本模块只做「用户自有素材的搬运与登记」，不内置、不下载任何第三方角色模型/贴图/音频；
 * - 默认角色是渲染层用几何图形现画的占位形象（见 src/character/PlaceholderCharacter.tsx）；
 * - Live2D / VRM 的运行时（Cubism Core、Cubism 2 runtime）属于各自权利方，不随软件分发，
 *   由用户自行放入运行库目录（见 runtimeDir 与 UI 提示）。
 */
import { app, ipcMain, protocol } from 'electron';
import fs from 'node:fs';
// v3.0.18：角色素材也是本地敏感二进制，落盘 / 读取统一走加密内核。
import { readBinary, writeBinary, writeText } from './secureStore';
import path from 'node:path';
import AdmZip from 'adm-zip';
import iconv from 'iconv-lite';
import { getDataManager } from './db';
import { requestFilePick } from './dialogBridge';
import type { CharacterImportResult, DesktopCharacter, DesktopCharacterKind } from '../src/types';
// v3.0.36：序列帧（sprite）识别纯函数（显式 sprite.json / 自动连续数字序列）
import { detectSprite, type SpriteSequence } from './spriteFrames';
// v3.0.36：第三方脚本登记（只识别包根级 pet.js；执行另需用户逐角色授权，本层不执行任何脚本）
import { detectPetScript } from '../src/character/scriptSandboxCore';

/** 单个角色包解压后的体积上限（字节）——防止用户误拖巨大压缩包把数据盘塞满 */
const MAX_PACKAGE_BYTES = 800 * 1024 * 1024;
/** 递归扫描的目录深度上限 */
const MAX_SCAN_DEPTH = 8;

/** 图片扩展名：可直接作为「静态立绘」角色 */
const IMAGE_EXT = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'apng', 'bmp', 'avif', 'svg']);
/**
 * 3D / Live2D 扩展名。
 * v3.0.36：新增 fbx / obj / dae / usdz（three 0.170 自带 loader，按扩展名动态 import 加载，
 * 归入 kind='glb' 复用 GLB 渲染路径；打分低于 glb/gltf，保证原生 glTF 优先）。
 */
const MODEL_EXT = new Set([
  'vrm', 'glb', 'gltf', 'moc3', 'moc', 'model3.json', 'model.json',
  'fbx', 'obj', 'dae', 'usdz',
]);
/**
 * v3.0.36：明确「暂不支持」的 3D 格式（导入时给出专门错误 unsupported_format:<ext>，不再笼统 no_model）。
 * blend 需要 Blender 场景求值器（无法在渲染进程直接加载）；stl/3ds/abc 亦无可靠 web loader。
 */
const UNSUPPORTED_MODEL_EXT = new Set(['blend', 'stl', '3ds', 'abc', 'ply']);
/** v3.0.36：分配顺序：glb/gltf=800、fbx/obj/dae/usdz=780、Live2D 模型=700、图片=500、序列帧=520 */
const EXTRA_MODEL_EXT = new Set(['fbx', 'obj', 'dae', 'usdz']);

const dm = getDataManager();

/** 角色素材根目录（跟随数据目录） */
export function charactersRoot(): string {
  const dir = path.join(dm.getCurrentDataPath(), 'characters');
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch {
    /* 忽略：已存在或无权限，后续写入会给出明确错误 */
  }
  return dir;
}

/** 运行库目录：用户自行放入 live2dcubismcore.min.js / live2d.min.js 的位置 */
export function runtimeRoot(): string {
  const dir = path.join(app.getPath('userData'), 'character-runtime');
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch {
    /* 忽略 */
  }
  return dir;
}

// ===================== 角色包识别 =====================

interface ScanHit {
  kind: DesktopCharacterKind;
  entry: string;
  score: number;
}

function extOf(file: string): string {
  const base = path.basename(file).toLowerCase();
  if (base.endsWith('.model3.json')) return 'model3.json';
  if (base.endsWith('.model.json')) return 'model.json';
  const i = base.lastIndexOf('.');
  return i >= 0 ? base.slice(i + 1) : '';
}

/**
 * 从一组相对路径里挑出入口文件。
 * 优先级：Cubism 4（.model3.json）> VRM > GLB/GLTF > fbx/obj/dae/usdz > Cubism 2（.model.json/.moc）
 *        > 序列帧（sprite）> 静态图片。
 * 同级里优先取层级更浅、文件名更短的那个（角色包常见的 xx/xx.model3.json 结构）。
 * @param sprite v3.0.36：已识别出的序列帧（显式 sprite.json 或自动连续序列）；传入时作为候选参与打分
 */
function pickEntry(files: string[], sprite?: SpriteSequence | null): ScanHit | null {
  const candidates: { kind: DesktopCharacterKind; entry: string; score: number }[] = [];
  for (const rel of files) {
    const e = extOf(rel);
    const depth = rel.split('/').length;
    const base = 100 - depth * 2 - Math.min(30, rel.length / 8);
    if (e === 'model3.json') candidates.push({ kind: 'live2d', entry: rel, score: 1000 + base });
    else if (e === 'vrm') candidates.push({ kind: 'vrm', entry: rel, score: 900 + base });
    else if (e === 'glb' || e === 'gltf') candidates.push({ kind: 'glb', entry: rel, score: 800 + base });
    else if (EXTRA_MODEL_EXT.has(e)) candidates.push({ kind: 'glb', entry: rel, score: 780 + base });
    else if (e === 'model.json' || e === 'moc' || e === 'moc3') candidates.push({ kind: 'live2d', entry: rel, score: 700 + base });
    else if (IMAGE_EXT.has(e)) candidates.push({ kind: 'image', entry: rel, score: 500 + base });
  }
  if (sprite && sprite.frames.length >= 3) {
    const rel = sprite.entry;
    const depth = rel.split('/').length;
    const base = 100 - depth * 2 - Math.min(30, rel.length / 8);
    candidates.push({ kind: 'sprite', entry: rel, score: 520 + base });
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => b.score - a.score);
  const top = candidates[0];
  return { kind: top.kind, entry: top.entry, score: top.score };
}

/** 递归列出目录下的相对文件路径（限深度，跳过隐藏文件） */
function listFiles(root: string, rel = '', depth = 0, out: string[] = []): string[] {
  if (depth > MAX_SCAN_DEPTH) return out;
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(path.join(root, rel), { withFileTypes: true });
  } catch {
    return out;
  }
  for (const ent of entries) {
    if (ent.name.startsWith('.')) continue;
    const childRel = rel ? `${rel}/${ent.name}` : ent.name;
    if (ent.isDirectory()) listFiles(root, childRel, depth + 1, out);
    else if (ent.isFile()) out.push(childRel);
  }
  return out;
}

function dirSize(dir: string): number {
  let total = 0;
  const walk = (rel: string) => {
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(path.join(dir, rel), { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      const childRel = rel ? path.join(rel, ent.name) : ent.name;
      if (ent.isDirectory()) walk(childRel);
      else {
        try {
          total += fs.statSync(path.join(dir, childRel)).size;
        } catch {
          /* 忽略 */
        }
      }
    }
  };
  walk('');
  return total;
}

function newId(): string {
  return `dc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * ZIP 文件名解码（v3.0.6）：按 **UTF-8 flag（bit 11）** 确定性选择编码，而非猜测。
 *
 * 背景：adm-zip 的默认 decoder 无条件 `Buffer.toString('utf8')`，不读 ZIP 标准里的 UTF-8 flag，
 * 也没有多字节编码回退。后果：
 *  - Windows 资源管理器压缩的中文名是 **GBK** 字节（未置 flag）⇒ 解出 U+FFFD 乱码；
 *  - 日系模型包常用 **Shift_JIS/CP932**（未置 flag）⇒ GBK 回退会「静默解错」（不产生 U+FFFD，
 *    例如「早瀬優香」被 GBK 解成「憗悾桪崄」），比乱码更隐蔽——贴图/bin 404、模型白屏。
 *
 * 因此这里**不用 decoder 猜编码**（那无法区分 GBK 与 SJIS：两者互解都不产生替换符），
 * 而是按 ZIP 规范：
 *   ① flag 置位（efs=true）⇒ 一定是 UTF-8，直接按 UTF-8 解；
 *   ② flag 未置位 ⇒ 按 ZIP 传统编码，依次尝试 UTF-8 / GBK / CP932，
 *      用「解码出的可读 CJK 字符数最多、且不含 U+FFFD」作为打分，取最优。
 *   ③ 打分也分不出（极短/全 ASCII）⇒ 保持 UTF-8 结果（对 ASCII 三者等价）。
 *
 * 这样既覆盖 GBK 中文包，也覆盖 SJIS/CP932 日系包，且不误伤合法 UTF-8 包。
 */
function decodeZipName(entry: { rawEntryName: Buffer; header: any }): string {
  const raw: Buffer = entry.rawEntryName;
  const isUtf8Flag = !!(entry.header?.flags_efs || entry.header?.efs);
  if (isUtf8Flag) return raw.toString('utf8');
  // flag 未置位时不猜：先看字节本身是否合法 UTF-8 —— 合法就几乎必然是 UTF-8
  // （GBK/SJIS 的多字节序列极少恰好构成合法 UTF-8），避免「UTF-8 包但工具没置 flag」被误判。
  const utf8 = raw.toString('utf8');
  if (!utf8.includes('\uFFFD')) return utf8;

  // UTF-8 不合法 ⇒ 传统编码（GBK 中文 / CP932 日文）二选一。
  // 这两个编码的字节空间大量重叠，round-trip 无法区分（互解都能还原原字节），
  // 必须用**编码特征**区分（已用真实 GBK/SJIS 文件名验证）：
  //  ① CP932 解出**半角片假名**(U+FF66-FF9F) ⇒ 原字节是 GBK（GBK 中文字节被误当 SJIS 时必然出现）
  //  ② CP932 解出**全角假名**(U+3040-30FF) ⇒ 原字节就是 CP932（日文名含假名）
  //  ③ 两者都无假名（纯汉字名）⇒ 比较 GBK 一级/二级字库命中数：
  //     「早瀬優香」按 CP932 解命中常用字「早/香」；按 GBK 误解成「憗悾桪崄」全是 GBK 扩展区生僻字。
  const gbk = iconv.decode(raw, 'gbk');
  const sjis = iconv.decode(raw, 'cp932');
  const halfKana = (sjis.match(/[\uff66-\uff9f]/g) || []).length;
  const fullKana = (sjis.match(/[\u3040-\u30ff]/g) || []).length;
  if (halfKana > 0 && fullKana === 0) return gbk;
  if (fullKana > 0) return sjis;

  const commonCount = (s: string): number => {
    let n = 0;
    for (const ch of s) {
      if (!/[\u4e00-\u9fff]/.test(ch)) continue;
      try {
        const b = iconv.encode(ch, 'gbk');
        // GBK 一级(0xB0-0xD7)/二级(0xD8-0xF7)是 GB2312 常用字；其余为扩展区生僻字
        if (b.length === 2 && b[0] >= 0xb0 && b[0] <= 0xf7) n += 2;
        else n -= 1;
      } catch {
        n -= 1;
      }
    }
    return n;
  };
  return commonCount(sjis) > commonCount(gbk) ? sjis : gbk;
}

/** 把 zip 解到目标目录（校验解压体积与路径穿越，逐条目按 UTF-8 flag 解码文件名） */
function extractZip(zipPath: string, destDir: string): void {
  const zip = new AdmZip(zipPath);
  const entries = zip.getEntries();
  let total = 0;
  for (const e of entries) {
    if (e.isDirectory) continue;
    total += e.header.size || 0;
    if (total > MAX_PACKAGE_BYTES) throw new Error('package too large');
    const name = decodeZipName(e).replace(/\\/g, '/');
    // 按路径段判断穿越：不要用 includes('..')，会误伤「角色..vrm」这类合法文件名
    if (name.split('/').some((seg) => seg === '..') || path.isAbsolute(name)) throw new Error('unsafe entry');
    // 逐条目写盘：用 decodeZipName 的结果而非 adm-zip 的默认 entryName（后者不读 flag）
    const target = path.join(destDir, ...name.split('/').filter(Boolean));
    const resolved = path.resolve(target);
    if (!resolved.startsWith(path.resolve(destDir) + path.sep)) throw new Error('unsafe entry');
    fs.mkdirSync(path.dirname(target), { recursive: true });
    writeBinary(target, e.getData());
  }
}

/** 递归复制目录：文件逐个经加密内核落盘（源可能明文或已加密，readBinary 自动识别）。 */
function copyTreeEncrypted(srcDir: string, destDir: string): void {
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const from = path.join(srcDir, entry.name);
    const to = path.join(destDir, entry.name);
    if (entry.isDirectory()) copyTreeEncrypted(from, to);
    else if (entry.isFile()) {
      const buf = readBinary(from);
      if (buf) writeBinary(to, buf);
    }
  }
}

/** 单文件/单目录/单 zip → characters/<id>/ */
async function importOne(srcPath: string): Promise<CharacterImportResult> {
  const rawName = path.basename(srcPath).replace(/\.[^.]+$/, '');
  const id = newId();
  const destDir = path.join(charactersRoot(), id);
  try {
    const st = fs.statSync(srcPath);
    if (st.isDirectory()) {
      if (dirSize(srcPath) > MAX_PACKAGE_BYTES) {
        return { ok: false, name: rawName, error: 'too_large' };
      }
      fs.mkdirSync(destDir, { recursive: true });
      copyTreeEncrypted(srcPath, destDir);
    } else {
      const ext = (srcPath.split('.').pop() || '').toLowerCase();
      if (ext === 'zip') {
        fs.mkdirSync(destDir, { recursive: true });
        extractZip(srcPath, destDir);
      } else {
        fs.mkdirSync(destDir, { recursive: true });
        const buf = readBinary(srcPath);
        if (!buf) throw new Error('read_failed');
        writeBinary(path.join(destDir, path.basename(srcPath)), buf);
      }
    }
  } catch (e: any) {
    try {
      fs.rmSync(destDir, { recursive: true, force: true });
    } catch {
      /* 忽略 */
    }
    return { ok: false, name: rawName, error: e?.message || 'read_failed' };
  }

  const files = listFiles(destDir);
  // v3.0.36：序列帧识别（显式 sprite.json 优先，失败则自动探测连续数字序列）
  const readJson = (rel: string): unknown => {
    const buf = readBinary(path.join(destDir, ...rel.split('/')));
    if (!buf) throw new Error('read_failed');
    return JSON.parse(buf.toString('utf8'));
  };
  let sprite: SpriteSequence | null = null;
  try {
    sprite = detectSprite(files, readJson);
  } catch {
    sprite = null;
  }
  const hit = pickEntry(files, sprite);
  if (!hit) {
    try {
      fs.rmSync(destDir, { recursive: true, force: true });
    } catch {
      /* 忽略 */
    }
    // v3.0.36：明确不支持的 3D 格式给专门错误（带扩展名），不再笼统 no_model
    const unsupported = files
      .map((f) => ({ rel: f, ext: extOf(f) }))
      .filter((x) => UNSUPPORTED_MODEL_EXT.has(x.ext))
      .sort((a, b) => a.rel.split('/').length - b.rel.split('/').length || a.rel.length - b.rel.length)[0];
    return {
      ok: false,
      name: rawName,
      error: unsupported ? `unsupported_format:${unsupported.ext}` : 'no_model',
    };
  }

  // v3.0.36：包根级 pet.js 仅登记为附加字段（不影响 kind 选择与任何格式优先级）
  const script = detectPetScript(files);
  const manifest = {
    id,
    name: rawName,
    kind: hit.kind,
    entry: hit.entry,
    ...(hit.kind === 'sprite' && sprite ? { frames: sprite.frames, frameFps: sprite.fps } : {}),
    ...(script ? { script } : {}),
    source: path.basename(srcPath),
    createdAt: new Date().toISOString(),
    files,
  };
  try {
    writeText(path.join(destDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  } catch {
    /* 忽略：manifest 只是辅助信息，丢了也能靠扫描工作 */
  }
  return {
    ok: true,
    id,
    name: rawName,
    kind: hit.kind,
    entry: hit.entry,
    ...(hit.kind === 'sprite' && sprite ? { frames: sprite.frames, frameFps: sprite.fps } : {}),
    ...(script ? { script } : {}),
  };
}

// ===================== 设置写入 =====================

function addToSettings(items: CharacterImportResult[]): DesktopCharacter[] {
  const s = dm.getSettings();
  const list: DesktopCharacter[] = [...(s.desktopCharacters || [])];
  for (const it of items) {
    if (!it.ok || !it.id || !it.kind || !it.entry) continue;
    const ch: DesktopCharacter = {
      id: it.id,
      name: it.name || '角色',
      kind: it.kind,
      files: [it.entry],
      entry: it.entry,
      // v3.0.36：序列帧随角色一起持久化（可选字段，旧数据零迁移）
      ...(it.kind === 'sprite' && (it.frames?.length || 0) > 1
        ? { frames: it.frames, frameFps: it.frameFps }
        : {}),
      // v3.0.36：脚本只登记不授权（scriptConsent 缺省 undefined → 不运行；需用户在角色卡片显式确认）
      ...(it.script ? { script: it.script } : {}),
      boundChat: null,
      enabled: true,
      scale: 1,
      behavior: true,
      bubble: true,
      // Live2D / 3D 需要外部运行时，登记时带标记，UI 据此给出说明
      note: it.kind === 'live2d' || it.kind === 'vrm' || it.kind === 'glb' ? 'needs-runtime' : undefined,
    };
    list.push(ch);
  }
  dm.saveSettings({ desktopCharacters: list });
  const rt = s.characterRuntime;
  if (rt && !rt.activeId && list.length) {
    dm.saveSettings({ characterRuntime: { ...rt, activeId: list[0].id } });
  }
  return list;
}

/** 删除角色：先删设置，再删磁盘目录（删目录失败不影响设置，最多留个孤儿目录） */
function removeCharacter(id: string): void {
  const s = dm.getSettings();
  const list = (s.desktopCharacters || []).filter((c) => c.id !== id);
  const rt = s.characterRuntime;
  dm.saveSettings({ desktopCharacters: list });
  if (rt && rt.activeId === id) {
    dm.saveSettings({ characterRuntime: { ...rt, activeId: list[0]?.id || '' } });
  }
  // id 由本模块生成，形如 dc_xxx_yyy；非该形状的一律不碰磁盘，避免路径拼接被利用
  if (/^dc_[a-z0-9]+_[a-z0-9]+$/i.test(id)) {
    try {
      fs.rmSync(path.join(charactersRoot(), id), { recursive: true, force: true });
    } catch {
      /* 忽略 */
    }
  }
}

// ===================== 私有协议 =====================

/** nychar://model/<角色 id>/<相对路径> —— 供 <img>/GLTFLoader/pixi 读取解压后的素材 */
export function registerCharacterProtocol(): void {
  protocol.handle('nychar', async (request) => {
    try {
      const u = new URL(request.url);
      const segs = u.pathname.split('/').filter(Boolean).map((s) => decodeURIComponent(s));
      if (!segs.length) return new Response('bad request', { status: 400 });
      // __runtime__ 段指向「运行库目录」（用户自备的 Cubism Core 等脚本），其余指向角色素材目录
      const isRuntime = segs[0] === '__runtime__';
      const root = isRuntime ? runtimeRoot() : charactersRoot();
      const parts = isRuntime ? segs.slice(1) : segs;
      if (!parts.length) return new Response('bad request', { status: 400 });
      const abs = path.resolve(root, ...parts);
      if (abs !== root && !abs.startsWith(root + path.sep)) {
        return new Response('forbidden', { status: 403 });
      }
      if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
        return new Response('not found', { status: 404 });
      }
      // v3.0.18：素材落盘为密文，必须解密到内存返回；不写明文临时文件。
      const buf = readBinary(abs);
      if (!buf) return new Response('not found', { status: 404 });
      const ext = path.extname(abs).toLowerCase();
      const mimeMap: Record<string, string> = {
        '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
        '.webp': 'image/webp', '.gif': 'image/gif', '.bmp': 'image/bmp',
        '.svg': 'image/svg+xml', '.apng': 'image/apng', '.avif': 'image/avif',
        '.json': 'application/json', '.js': 'application/javascript',
        '.css': 'text/css', '.wasm': 'application/wasm',
        '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg',
        '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.vrm': 'model/gltf-binary',
        '.bin': 'application/octet-stream', '.moc3': 'application/octet-stream',
        '.moc': 'application/octet-stream', '.frag': 'text/plain', '.vert': 'text/plain',
      };
      const headers = new Headers({
        'Content-Type': mimeMap[ext] || 'application/octet-stream',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-cache',
      });
      return new Response(new Uint8Array(buf), { status: 200, headers });
    } catch (e: any) {
      return new Response(`error: ${e?.message || 'unknown'}`, { status: 500 });
    }
  });
}

// ===================== IPC =====================

/** 是否含显式 `sprite.json` 清单（清单内容在 importOne 里校验；认领阶段只看文件名） */
function hasSpriteManifest(files: string[]): boolean {
  return files.some((f) => (String(f).split('/').pop() || '').toLowerCase() === 'sprite.json');
}

/** 解析拖拽进来的「角色包」路径；返回 handled=false 表示不归本模块管（交给快速导入流程） */
function looksLikeCharacterPackage(p: string): boolean {
  try {
    const st = fs.statSync(p);
    if (st.isDirectory()) {
      const files = listFiles(p);
      // v3.0.36：目录里只要有模型/图片/序列帧（含 sprite.json 清单）就接管
      return (!!pickEntry(files, detectSprite(files)) || hasSpriteManifest(files)) && files.length > 0;
    }
    // v3.0.6：统一用 extOf()（能识别 .model3.json / .model.json 的复合后缀），
    // 此前 split('.').pop() 对它们得到 'json' ⇒ 拖 Live2D 单文件不被角色层接管。
    const ext = extOf(p);
    if (ext === 'zip') {
      // zip 只认「解压后确实含模型/图片」的，避免把普通压缩包（如聊天记录备份）抢走
      try {
        const zip = new AdmZip(p);
        // 与 extractZip 一致地按 UTF-8 flag 解码 + 归一化分隔符
        const names = zip.getEntries().map((e) => decodeZipName(e).replace(/\\/g, '/'));
        return !!pickEntry(names, detectSprite(names)) || hasSpriteManifest(names);
      } catch {
        return false;
      }
    }
    // v3.0.6：单张图片也要接管（与文件对话框导入行为一致）
    // v3.0.36：暂不支持的 3D 格式（.blend 等）也接管 → 由 importOne 给出专门错误提示
    return MODEL_EXT.has(ext) || IMAGE_EXT.has(ext) || UNSUPPORTED_MODEL_EXT.has(ext);
  } catch {
    return false;
  }
}

export function registerCharacterAssetIPC(onChanged: () => void): void {
  // 文件对话框导入：走项目自绘的 FilePickerHost（theme 适配 + 与其它入口一致），
  // 不直接调系统 dialog —— 原生对话框在深色主题下会突兀白底，且本项目有「禁止原生弹窗」闸门。
  ipcMain.handle('dc:pick-import', async (e, mode: 'file' | 'folder') => {
    const paths = await requestFilePick(e.sender, {
      kind: mode === 'folder' ? 'directory' : 'open',
      title: mode === 'folder' ? '选择角色文件夹' : '选择角色包 / 模型文件',
      multiple: mode !== 'folder',
      filters:
        mode === 'file'
          ? [
              { name: '角色包', extensions: ['zip'] },
              { name: '3D 模型', extensions: ['vrm', 'glb', 'gltf', 'fbx', 'obj', 'dae', 'usdz'] },
              { name: 'Live2D', extensions: ['json', 'moc3', 'moc'] },
              { name: '静态立绘', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'apng', 'avif', 'svg'] },
            ]
          : undefined,
    });
    if (!paths || !paths.length) return { canceled: true, results: [] as CharacterImportResult[] };
    const results: CharacterImportResult[] = [];
    for (const p of paths) results.push(await importOne(p));
    addToSettings(results);
    onChanged();
    return { canceled: false, results };
  });

  // 拖拽导入：App 的全局 drop 里先问这里要不要接管
  ipcMain.handle('dc:import-paths', async (_e, paths: string[]) => {
    const list = (paths || []).filter((p) => looksLikeCharacterPackage(p));
    if (!list.length) return { handled: false, results: [] as CharacterImportResult[] };
    const results: CharacterImportResult[] = [];
    for (const p of list) results.push(await importOne(p));
    addToSettings(results);
    onChanged();
    return { handled: true, results };
  });

  ipcMain.handle('dc:delete-character', (_e, id: string) => {
    removeCharacter(String(id || ''));
    onChanged();
    return true;
  });

  ipcMain.handle('dc:runtime-dir', () => runtimeRoot());

  // 运行时脚本是否存在（Cubism Core / Cubism 2 runtime）——渲染层据此决定能否渲染 Live2D
  ipcMain.handle('dc:runtime-status', () => {
    const dir = runtimeRoot();
    const has = (f: string) => fs.existsSync(path.join(dir, f));
    return {
      dir,
      cubism4: has('live2dcubismcore.min.js') || has('live2dcubismcore.js'),
      cubism2: has('live2d.min.js'),
    };
  });

  // 打开运行库目录，方便用户把 Cubism Core 放进去
  ipcMain.handle('dc:open-runtime-dir', async () => {
    const { shell } = await import('electron');
    await shell.openPath(runtimeRoot());
    return true;
  });
}
