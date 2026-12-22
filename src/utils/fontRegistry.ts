/**
 * 渲染层字体栈解析（v3.0.31）。
 *
 * settings.fontFamily 可能是内置 FONT_FAMILIES 的 key，也可能是 'custom:<id>'。
 * 自定义字体由主进程经 nyfont:// 协议注册为 FontFace（family = NianyuFont_<id>）；
 * 本函数只负责拼出 CSS 字体栈，找不到 id 时**静默回退内置栈**，保证跨机/删字体后不白屏。
 */
import { FONT_FAMILIES, type AppSettings, type FontAsset } from '../types';

/** 内置字体栈（找不到 key 时与 ThemeContext 旧行为一致）。 */
export function builtinFontStack(key: string | undefined): string {
  return FONT_FAMILIES[key || ''] || FONT_FAMILIES.system;
}

/** 把 settings.fontFamily 解析为可直接写入 --font-family 的 CSS 栈。 */
export function resolveFontStack(
  settings: AppSettings | null | undefined,
  fonts: readonly FontAsset[] | undefined
): string {
  const raw = String(settings?.fontFamily || 'system');
  if (raw.startsWith('custom:')) {
    const id = raw.slice(7);
    const asset = (fonts || []).find((f) => f.id === id);
    if (asset) {
      return `'${asset.family}', 'PingFang SC', 'Microsoft YaHei', sans-serif`;
    }
    // 字体不存在（换机 / 被删除）→ 回退内置默认，不写脏值进 CSS。
    return builtinFontStack('system');
  }
  return builtinFontStack(raw);
}

/** 每个 document 已注册的 FontFace id（跨窗互不共享，各自一份）。 */
const registeredByDoc = new Map<Document, Set<string>>();

/**
 * 把已导入字体注册为 CSS FontFace（nyfont:// 协议由主进程提供）。
 * 幂等：同一 document 同一 id 只注册一次；加载失败静默（换机/文件缺失时字体栈仍可回退）。
 */
export function ensureFontFaces(doc: Document, fonts: readonly FontAsset[] | undefined): void {
  let set = registeredByDoc.get(doc);
  if (!set) {
    set = new Set<string>();
    registeredByDoc.set(doc, set);
  }
  for (const f of fonts || []) {
    if (set.has(f.id)) continue;
    set.add(f.id);
    try {
      const face = new FontFace(f.family, `url('nyfont://${f.id}.${f.ext}')`);
      doc.fonts.add(face);
      void face.load().catch(() => { /* 协议未就绪或文件缺失，保留回退栈 */ });
    } catch {
      /* 老浏览器不支持 FontFace 时保持内置栈 */
    }
  }
}

/** 自定义字体是否仍可用（供设置页高亮失效项）。 */
export function isCustomFontAvailable(settings: AppSettings | null | undefined, fonts: readonly FontAsset[] | undefined): boolean {
  const raw = String(settings?.fontFamily || '');
  if (!raw.startsWith('custom:')) return true;
  const id = raw.slice(7);
  return (fonts || []).some((f) => f.id === id);
}
