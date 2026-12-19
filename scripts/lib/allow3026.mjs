/**
 * 老版本「冻结区零 diff」闸门的 v3.0.26 白名单。
 *
 * v3.0.22–v3.0.25 把 MiniChat / ChatWindow 的消息查找跳转区标成冻结区，
 * 防止无关改动。v3.0.26 Bug 2b 必须在这两处把 flashElement 的目标从整行换成气泡，
 * 属于**有意为之且经过评审**的增量。本工具让老闸门只放行这批精确 diff 行，
 * 其它任何改动（包括把修复改坏）仍然会被判红。
 */
const ALLOWED = new Set([
  // ChatWindow
  '-              // v2.3.112 F6：跳转落点改为页面最上方（目标在可滚动内容末尾时会翻到最底部），',
  '-              // 并补上闪烁高亮 5 秒（此前消息跳转不闪动）',
  '+              // v2.3.112 F6：跳转落点改为页面最上方（目标在可滚动内容末尾时会翻到最底部）',
  '+              // v3.0.26 Bug 2b：滚动仍定位整条消息行，但闪动只作用在聊天气泡本体，',
  '+              // 不再整行背景填充；flashElement 内部保证全应用同时只有一个目标在闪。',
  '-              flashElement(el as HTMLElement);',
  '+              const bubble = (el as HTMLElement).querySelector(\'.bubble\') as HTMLElement | null;',
  "+              flashElement(bubble || (el as HTMLElement), 'bubble-flash');",
  // MiniChat
  '+              // v3.0.26 Bug 2b：滚动定位整行，闪动只作用在气泡本体（柔和内描边）。',
]);

/**
 * 判断 git diff 是否只含白名单中的 v3.0.26 改动行。
 * @param {string} diff git diff 原始输出
 * @returns {{ok: boolean, bad: string[]}}
 */
export function only3026Diff(diff) {
  const changed = String(diff || '')
    .split(/\r?\n/)
    .filter((line) => /^[+-]/.test(line) && !line.startsWith('+++') && !line.startsWith('---'));
  const bad = changed.filter((line) => !ALLOWED.has(line));
  return { ok: bad.length === 0, bad };
}

/** v3.0.27 显式继承用：保留 3026 白名单原样，供新白名单做并集。 */
export const ALLOWED_3026 = ALLOWED;
