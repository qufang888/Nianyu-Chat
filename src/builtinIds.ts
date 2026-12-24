/**
 * 内置人物卡 id 常量与判定函数（零依赖纯模块）。
 * ============================================================================
 * 唯一真源：electron 侧（db.ts / main.ts / activeBehaviors.ts / builtinContent.ts）
 * 与渲染层（RoleList / ChatWindow / MiniChat / App）都从这里取 id，
 * 避免字符串在两侧各写一份而走偏。
 *
 * 零依赖约定：本文件禁止 import 任何模块（与 electron/activeBehaviors.ts 的
 * 纯模块隔离契约同口径），保证主进程与渲染进程都能安全引用。
 */

/** 教学助手「小念」的人物卡 id（单聊 chatId === 该 id 时即「小念聊天」）。 */
export const TUTOR_ROLE_ID = 'builtin-nianyu-tutor';

/** 小念强制绑定的内置教学世界书 id（不可更改、不可编辑、不可删除）。 */
export const TUTOR_WORLD_BOOK_ID = 'builtin-wb-tutor';

/** 是否为「小念」人物卡 id（设定不可编辑）。 */
export function isTutorRoleId(id: string | undefined | null): boolean {
  return id === TUTOR_ROLE_ID;
}

/** 三张内置人物卡 id（男生阿澈 / 女生星璃 / 教学小念），与 electron/builtinContent.ts 保持一致。 */
export const BUILTIN_ROLE_IDS: readonly string[] = [
  'builtin-nianyu-male',
  'builtin-nianyu-female',
  'builtin-nianyu-tutor',
];

/** 是否为受保护的内置人物卡：内置卡拒绝删除与三类主动行为调度。 */
export function isProtectedRoleId(id: string | undefined | null): boolean {
  return !!id && BUILTIN_ROLE_IDS.includes(id);
}

/** 是否为「小念（教学）」的单聊 chatId（功能禁用判定用）。 */
export function isTutorChatId(chatId: string | undefined | null): boolean {
  return chatId === TUTOR_ROLE_ID;
}
