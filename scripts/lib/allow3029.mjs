/**
 * 老版本「冻结区零 diff」闸门的 v3.0.29 显式继承升级白名单。
 *
 * 保留 v3.0.26 气泡闪动 + v3.0.27 视频参数 UI 白名单原样，再追加本版已评审的
 * 工具栏悬停开关态精确 diff 行（主窗 4 行 + 小窗 4 行）。其它任何改动仍判红；
 * 这不是删除旧断言，而是「旧白名单 + 本版白名单」的并集。
 */
import { ALLOWED_3026 } from './allow3026.mjs';
import { ALLOWED_3027 } from './allow3027.mjs';

export const ALLOWED_3029 = new Set([
  "-            title={t('chat.sceneImageToggle')}",
  "+            title={t('chat.sceneImageTip', { state: sceneImageOn ? t('common.on') : t('common.off') })}",
  "-                : t('chat.webSearchToggle')",
  "+                : t('chat.webSearchTip', { state: webSearchOn ? t('common.on') : t('common.off') })",
  "-          title={t('chat.sceneImageToggle')}",
  "+          title={t('chat.sceneImageTip', { state: sceneImageOn ? t('common.on') : t('common.off') })}",
  "-              : t('chat.webSearchToggle')",
  "+              : t('chat.webSearchTip', { state: webSearchOn ? t('common.on') : t('common.off') })",
]);

/** 判断 diff 是否只含 v3.0.26 + v3.0.27 + v3.0.29 三批已评审增量。 */
export function only3029Diff(diff) {
  const changed = String(diff || '')
    .split(/\r?\n/)
    .filter((line) => /^[+-]/.test(line) && !line.startsWith('+++') && !line.startsWith('---'));
  const bad = changed.filter((line) => !ALLOWED_3026.has(line) && !ALLOWED_3027.has(line) && !ALLOWED_3029.has(line));
  return { ok: bad.length === 0, bad };
}
