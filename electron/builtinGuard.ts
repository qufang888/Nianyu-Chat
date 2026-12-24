/**
 * 内置卡保护 · 结构化拒绝结果（供 IPC handler 直接返回给渲染层）。
 * ============================================================================
 * 约定：
 *  - 主进程不做 i18n：拒绝只带机器可读的 reason，渲染层按 reason 映射本地化文案
 *    （roles.deleteProtected / chat.tutorFeatureOff）；
 *  - message 仅作日志/调试补充，一般留空，绝不直接展示给用户。
 *  - 保护 id 真源在 src/builtinIds.ts（isProtectedRoleId / isTutorChatId），本文件只管「拒绝结果长什么样」。
 */

/** 拒绝原因（机器可读，渲染层据此选 i18n 键）。 */
export type BuiltinGuardReason =
  | 'builtin_protected' // 操作目标是受保护的内置人物卡（如删除）
  | 'tutor_feature_disabled'; // 小念（教学）聊天禁用该功能

/** 结构化拒绝结果：IPC handler 返回 { ok:false, reason, message? }。 */
export interface BuiltinGuardReject {
  ok: false;
  reason: BuiltinGuardReason;
  /** 可选补充说明（日志用，不直接展示）。 */
  message?: string;
}

/** 构造「内置卡受保护」拒绝结果。 */
export function rejectProtected(message?: string): BuiltinGuardReject {
  return { ok: false, reason: 'builtin_protected', message };
}

/** 构造「小念聊天功能禁用」拒绝结果。 */
export function rejectTutorFeature(message?: string): BuiltinGuardReject {
  return { ok: false, reason: 'tutor_feature_disabled', message };
}

/** 类型守卫：判断 IPC 返回值是否为内置卡保护的结构化拒绝。 */
export function isBuiltinGuardReject(v: unknown): v is BuiltinGuardReject {
  return (
    !!v &&
    typeof v === 'object' &&
    (v as { ok?: unknown }).ok === false &&
    ((v as { reason?: unknown }).reason === 'builtin_protected' ||
      (v as { reason?: unknown }).reason === 'tutor_feature_disabled')
  );
}
