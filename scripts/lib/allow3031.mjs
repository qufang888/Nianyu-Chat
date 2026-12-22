/**
 * 老版本「冻结区零 diff」闸门的 v3.0.31 显式继承升级白名单。
 *
 * 保留 v3.0.26 气泡闪动 + v3.0.27 视频参数 UI + v3.0.29 工具栏开关态三批白名单原样，
 * 再追加本版已评审的「自动随机事件信号订阅」精确 diff 行（ChatWindow 6 行）。
 * 随机事件弹窗状态在 ChatWindow 内，监听器必须落在该文件；这是有意为之且经评审的增量。
 * 其它任何改动仍判红；旧白名单未删除，是「旧白名单 + 本版白名单」的并集。
 */
import { ALLOWED_3026 } from './allow3026.mjs';
import { ALLOWED_3027 } from './allow3027.mjs';
import { ALLOWED_3029 } from './allow3029.mjs';

export const ALLOWED_3031 = new Set([
  // v3.0.31：主进程多行为调度 → 自动随机事件信号订阅（ChatWindow）
  '+    // v3.0.31：主进程多行为调度产生的自动随机事件信号——仅目标会话、且当前无事件弹窗时触发。',
  '+    const offAutoEvent = api.onAutoRandomEvent((_e, data) => {',
  '+      if (!data || data.chatType !== chatType || data.chatId !== chatId) return;',
  '+      if (eventStateRef.current || eventLoadingRef.current) return;',
  '+      void triggerEvent();',
  '+      offAutoEvent();',
  // v3.0.31 T03：小窗默认主题兜底 'wechat' → 'galaxy'（唯一允许的小窗增量）
  "-      document.documentElement.setAttribute('data-theme', settings.theme || 'wechat');",
  "+      document.documentElement.setAttribute('data-theme', settings.theme || 'galaxy');",
]);

/** 判断 diff 是否只含 v3.0.26 + v3.0.27 + v3.0.29 + v3.0.31 四批已评审增量。 */
export function only3031Diff(diff) {
  const changed = String(diff || '')
    .split(/\r?\n/)
    .filter((line) => /^[+-]/.test(line) && !line.startsWith('+++') && !line.startsWith('---'));
  const bad = changed.filter(
    (line) => !ALLOWED_3026.has(line) && !ALLOWED_3027.has(line) && !ALLOWED_3029.has(line) && !ALLOWED_3031.has(line)
  );
  return { ok: bad.length === 0, bad };
}
