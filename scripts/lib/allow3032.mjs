/**
 * v3.0.32（功能升级版）冻结区白名单：旧四批白名单并集 + 本版「微信式聊天时间显示」精确 diff 行。
 * 本版必须改 ChatWindow.tsx / MiniChat.tsx 的时间显示（纯函数接入 + 日期分隔线），
 * 位置/布局/视觉未改；其它任何改动仍判红。旧白名单未删除。
 */
import { ALLOWED_3026 } from './allow3026.mjs';
import { ALLOWED_3027 } from './allow3027.mjs';
import { ALLOWED_3029 } from './allow3029.mjs';
import { ALLOWED_3031 } from './allow3031.mjs';

export const ALLOWED_3032 = new Set([
  "+// v3.0.30：微信式聊天时间显示统一纯函数（阈值集中、位置/视觉不变）",
  "+import { chatTimeThresholdMs, computeDateSeparators, formatClock, formatDateSeparatorParts, shouldShowTime } from '../utils/chatTime';",
  "+  // v3.0.30：聊天时间分组阈值来自 settings，改动后立即重算（历史/实时/分页一致）",
  "+  const chatTimeThreshold = chatTimeThresholdMs(appSettings?.chatTimeGroupMinutes);",
  "-  {allMessagesUnique.filter((m) => (collapsed ? expandedIds.has(m.id) : !expandedIds.has(m.id))).map((m, i) => {",
  "-",
  "-          const sid = (m as any).streamId || streamMsgIdRef.current[String(m.id)];",
  "+  {(() => {",
  "+    const visibleMsgs = allMessagesUnique.filter((m) => (collapsed ? expandedIds.has(m.id) : !expandedIds.has(m.id)));",
  "+    const dateSepByIndex = computeDateSeparators(visibleMsgs);",
  "+    return visibleMsgs.map((m, i) => {",
  "+    const dateSepText = formatDateSeparatorParts(dateSepByIndex[i], t);",
  "+    const sid = (m as any).streamId || streamMsgIdRef.current[String(m.id)];",
  "+              {dateSepText && <div className=\"chat-date-separator\"><span>{dateSepText}</span></div>}",
  "+",
  "+                timeThresholdMs={chatTimeThreshold}",
  "+",
  "-        })}",
  "+        });",
  "+    })()}",
  "+  /** v3.0.30：聊天时间分组阈值（毫秒），由 settings.chatTimeGroupMinutes 派生 */",
  "+  timeThresholdMs?: number;",
  "-  msg, onImage, prevTimestamp, avatarPath, userAvatarPath, showTts, ttsState, typing, streaming, hideReasoning, onSpeak, onReplayTts, onRegenerateTts, onReasoningCopied,",
  "+  msg, onImage, prevTimestamp, timeThresholdMs, avatarPath, userAvatarPath, showTts, ttsState, typing, streaming, hideReasoning, onSpeak, onReplayTts, onRegenerateTts, onReasoningCopied,",
  "-",
  "-    const d = new Date(msg.timestamp).getTime();",
  "-",
  "-    if (isNaN(d)) return null;",
  "-",
  "-    if (prevTimestamp) {",
  "-",
  "-      const pd = new Date(prevTimestamp).getTime();",
  "-",
  "-      if (!isNaN(pd) && Math.floor(d / 60000) === Math.floor(pd / 60000)) return null;",
  "-",
  "-    }",
  "-",
  "-    const dt = new Date(d);",
  "-",
  "-    const hh = String(dt.getHours()).padStart(2, '0');",
  "-",
  "-    const mm = String(dt.getMinutes()).padStart(2, '0');",
  "-",
  "-    return `${hh}:${mm}`;",
  "-",
  "+    // v3.0.30：统一走 src/utils/chatTime.ts（只看时间戳、不看发送者，阈值来自设置）",
  "+    if (!shouldShowTime(prevTimestamp, msg.timestamp, timeThresholdMs)) return null;",
  "+    return formatClock(msg.timestamp);",
  "+// v3.0.30：微信式聊天时间显示统一纯函数（与主窗同口径，位置/视觉不变）",
  "+import { chatTimeThresholdMs, computeDateSeparators, formatClock, formatDateSeparatorParts, shouldShowTime } from '../utils/chatTime';",
  "+  // v3.0.30：聊天时间分组阈值来自 settings，改动后立即重算",
  "+  const chatTimeThreshold = chatTimeThresholdMs(settings?.chatTimeGroupMinutes);",
  "-        {allMessagesUnique.map((m, i) => {",
  "+        {(() => {",
  "+          const dateSepByIndex = computeDateSeparators(allMessagesUnique);",
  "+          return allMessagesUnique.map((m, i) => {",
  "+          const dateSepText = formatDateSeparatorParts(dateSepByIndex[i], t);",
  "+              {dateSepText && <div className=\"chat-date-separator\"><span>{dateSepText}</span></div>}",
  "+                timeThresholdMs={chatTimeThreshold}",
  "-        })}",
  "+        });",
  "+        })()}",
  "+  /** v3.0.30：聊天时间分组阈值（毫秒），由 settings.chatTimeGroupMinutes 派生 */",
  "+  timeThresholdMs?: number;",
  "-  pseudoOn, pseudoSpeed, pseudoKey, prevTimestamp, interruptedAnchorId, onResendInterrupted, skillCall,",
  "+  pseudoOn, pseudoSpeed, pseudoKey, prevTimestamp, timeThresholdMs, interruptedAnchorId, onResendInterrupted, skillCall,",
  "-    const d = new Date(msg.timestamp).getTime();",
  "-    if (isNaN(d)) return null;",
  "-    if (prevTimestamp) {",
  "-      const pd = new Date(prevTimestamp).getTime();",
  "-      if (!isNaN(pd) && Math.floor(d / 60000) === Math.floor(pd / 60000)) return null;",
  "-    }",
  "-    const dt = new Date(d);",
  "-    const hh = String(dt.getHours()).padStart(2, '0');",
  "-    const mm = String(dt.getMinutes()).padStart(2, '0');",
  "-    return `${hh}:${mm}`;",
  "+    // v3.0.30：统一走 src/utils/chatTime.ts（只看时间戳、不看发送者，阈值来自设置）",
  "+    if (!shouldShowTime(prevTimestamp, msg.timestamp, timeThresholdMs)) return null;",
  "+    return formatClock(msg.timestamp);",
]);

/** 判断 diff 是否只含五批已评审增量（v3.0.26/27/29/31 + v3.0.32 时间显示）。 */
export function only3032Diff(diff) {
  const changed = String(diff || '')
    .split(/\r?\n/)
    .filter((line) => /^[+-]/.test(line) && !line.startsWith('+++') && !line.startsWith('---'));
  const bad = changed.filter(
    (line) => !ALLOWED_3026.has(line) && !ALLOWED_3027.has(line) && !ALLOWED_3029.has(line) && !ALLOWED_3031.has(line) && !ALLOWED_3032.has(line)
  );
  return { ok: bad.length === 0, bad };
}
