/**
 * 第三方角色脚本（`pet.js`）沙箱的**纯规则模块**（v3.0.36）——零 DOM / React / Electron 依赖。
 *
 * 安全红线（本模块是它们的单一真源，行为级闸门直接转译实跑）：
 *   ① 默认不执行：只有用户对该角色显式授权（`DesktopCharacter.scriptConsent === true`）才运行；
 *   ② 脚本只在 `sandbox="allow-scripts"`（**不含 allow-same-origin**）的 srcdoc iframe 里跑
 *      → opaque origin：拿不到父文档 DOM / `window.api` / localStorage；
 *   ③ iframe 头部写死 CSP：`default-src 'none'`（外加显式 `connect-src 'none'`）→ 禁止 fetch/XHR/WebSocket；
 *   ④ 脚本文本里任何 `</script` 序列都打断转义，防跳出 script 标签注入父 HTML；
 *   ⑤ 子 → 父 postMessage 必须通过 `e.source === iframe.contentWindow` + `__nyPet === 1` +
 *      白名单 type（expression / say / motion）+ 取值校验（12 态枚举 / 截断）。
 */

/** 约定：角色包**根目录**的 `pet.js` 即该角色的第三方脚本 */
export const PET_SCRIPT_FILE = 'pet.js';
/** 脚本文本大小上限（字节）：超过则不加载、不执行 */
export const SCRIPT_MAX_BYTES = 512 * 1024;
/** `say` 文本上限（字符）：超长截断 */
export const SCRIPT_SAY_MAX_CHARS = 120;
/** `motion` 名上限（字符） */
export const SCRIPT_MOTION_MAX_CHARS = 64;
/** iframe 的 sandbox 属性值：只允许脚本，**绝不允许 same-origin** */
export const SCRIPT_SANDBOX_ATTR = 'allow-scripts';
/** iframe CSP（写死在 srcdoc 的 meta 里） */
export const SCRIPT_CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'";
/** iframe 隐藏定位（不占布局、不拦交互） */
export const SCRIPT_IFRAME_STYLE = Object.freeze({
  width: 0,
  height: 0,
  border: 0,
  position: 'absolute',
  left: '-9999px',
  top: 0,
  pointerEvents: 'none',
} as const);
/** 消息标记字段：`{ __nyPet: 1, type: … }` */
export const SCRIPT_MSG_FLAG = '__nyPet';
/** 允许脚本上报的 12 个表情状态（与 CharacterExpression 一一对应） */
export const SCRIPT_EXPRESSIONS_12 = [
  'neutral', 'happy', 'angry', 'shy', 'surprised', 'thinking',
  'wave', 'nod', 'shake', 'yawn', 'greet', 'dragged',
] as const;

/** 在文件列表里找**根级** `pet.js`（大小写不敏感；子目录里的不算）。返回约定相对路径或 undefined。 */
export function detectPetScript(files: string[]): string | undefined {
  if (!Array.isArray(files)) return undefined;
  for (const f of files) {
    const norm = String(f || '').replace(/\\/g, '/').replace(/^\.\//, '');
    if (norm.toLowerCase() === PET_SCRIPT_FILE) return PET_SCRIPT_FILE;
  }
  return undefined;
}

/**
 * 打断脚本文本里的 `</script` 序列（大小写不敏感）。
 * 把 `</script` 写成 `<\/script`：在 JS 里 `\/` 等价于 `/`（字符串/正则/模板里语义保真），
 * 而 HTML 解析器只认 `<`+`/`+`script` 连续串，`<\` 不会提前闭合 `<script>` 标签。
 */
export function escapeScriptForSrcdoc(code: string): string {
  return String(code ?? '').replace(/<\/(script)/gi, '<\\/$1');
}

/** 拼接 iframe 的 srcdoc：CSP meta + 转义后的脚本。 */
export function buildScriptSrcdoc(code: string): string {
  const safe = escapeScriptForSrcdoc(code);
  return (
    '<!doctype html><html><head>' +
    `<meta http-equiv="Content-Security-Policy" content="${SCRIPT_CSP}">` +
    '</head><body>' +
    `<script>${safe}</script>` +
    '</body></html>'
  );
}

/** 文本是否超过脚本大小上限（按 UTF-8 字节计）。 */
export function isScriptTooLarge(text: string): boolean {
  const t = String(text ?? '');
  // 不依赖 TextEncoder（主进程/沙箱环境都可用；保守：先按字符数粗判再按 UTF-8 计字节）
  let bytes = 0;
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i);
    if (c < 0x80) bytes += 1;
    else if (c < 0x800) bytes += 2;
    else if (c >= 0xd800 && c <= 0xdbff) {
      bytes += 4;
      i++;
    } else bytes += 3;
    if (bytes > SCRIPT_MAX_BYTES) return true;
  }
  return bytes > SCRIPT_MAX_BYTES;
}

/** 子 → 父允许的白名单事件 */
export type ScriptEvent =
  | { type: 'expression'; value: string }
  | { type: 'say'; text: string }
  | { type: 'motion'; name: string };

/**
 * 解析/校验子 → 父 postMessage 载荷。不接受的一律返回 null（调用方静默忽略、不抛错）。
 */
export function parseScriptMessage(data: unknown): ScriptEvent | null {
  if (!data || typeof data !== 'object') return null;
  const m = data as Record<string, unknown>;
  if (m[SCRIPT_MSG_FLAG] !== 1) return null;
  if (m.type === 'expression') {
    if (typeof m.value !== 'string') return null;
    if (!(SCRIPT_EXPRESSIONS_12 as readonly string[]).includes(m.value)) return null;
    return { type: 'expression', value: m.value };
  }
  if (m.type === 'say') {
    if (typeof m.text !== 'string' || !m.text) return null;
    return { type: 'say', text: m.text.slice(0, SCRIPT_SAY_MAX_CHARS) };
  }
  if (m.type === 'motion') {
    if (typeof m.name !== 'string' || !m.name) return null;
    return { type: 'motion', name: m.name.slice(0, SCRIPT_MOTION_MAX_CHARS) };
  }
  return null;
}

/** 父 → 子状态推送载荷（仅状态镜像，不含任何特权信息）。 */
export function buildStateMessage(
  expression: string,
  dragging: boolean,
  blink: boolean
): { __nyPet: 1; type: 'state'; expression: string; dragging: boolean; blink: boolean } {
  return { __nyPet: 1, type: 'state', expression: String(expression || 'neutral'), dragging: !!dragging, blink: !!blink };
}
