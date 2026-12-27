/**
 * v3.0.33（UI 增强版）冻结区白名单：旧五批白名单并集 + 本版两处 ChatWindow.tsx 精确 diff 行。
 * 本版改动：① token-bar 三态循环（精确 / K / M）；② 主界面移除「已开启 XXX 主动消息」小字、
 * 开关 hover title 四态提示。MiniChat.tsx / App.tsx / 光标链路零改动。
 * 旧白名单未删除。
 */
import { ALLOWED_3026 } from './allow3026.mjs';
import { ALLOWED_3027 } from './allow3027.mjs';
import { ALLOWED_3029 } from './allow3029.mjs';
import { ALLOWED_3031 } from './allow3031.mjs';
import { ALLOWED_3032 } from './allow3032.mjs';
import { ALLOWED_3040 } from './allow3040.mjs';
import { ALLOWED_3060 } from './allow3060.mjs';

export const ALLOWED_3033 = new Set([
  "+// v3.0.33：主界面 tokens 三态循环（纯函数；小窗保持现状不接入）",
  "+import { formatTokenBar, nextTokenMode, type TokenDisplayMode } from '../utils/tokenFormat';",
  "+  // v3.0.33：tokens 显示单位（点击 token-bar 循环：精确 → K → M；仅内存态，不持久化）",
  "+  const [tokenDisplayMode, setTokenDisplayMode] = useState<TokenDisplayMode>('exact');",
  "+",
  "-  const [idleCountdown, setIdleCountdown] = useState(0); // 主动消息触发倒计时（秒）",
  "+  const [, setIdleCountdown] = useState(0); // v3.0.33：主界面不再展示倒计时小字，仅保留写入以维持既有心跳逻辑",
  "+  // v3.0.33：主动消息开关 hover 提示——全局关 / 本对话关 / NHPP / 经典 四态（小窗保持原样）",
  "+  const idleToggleTitle = appSettings?.idleEnabled === false",
  "+    ? t('chat.idleReplyHoverGlobalOff')",
  "+    : !idleReplyOn",
  "+      ? t('chat.idleReplyHoverOff')",
  "+      : nhppActive",
  "+        ? t('chat.idleReplyHoverOnNhpp')",
  "+        : t('chat.idleReplyHoverOnLegacy');",
  "+",
  "-            title={t('chat.idleReplyTip')}",
  "+            title={idleToggleTitle}",
  "-          {/* v2.3.26：右侧小字显示当前开启的主动消息机制；经典机制下附带倒计时 */}",
  "-",
  "-          {idleReplyOn && (",
  "-",
  "-            <span",
  "-",
  "-              className=\"idle-countdown\"",
  "-",
  "-              title={nhppActive ? t('chat.idleReplyNhpp') : t('chat.idleCountdownTip')}",
  "-",
  "-            >",
  "-",
  "-              {nhppActive",
  "-",
  "-                ? t('chat.idleReplyNhppShort')",
  "-",
  "-                : idleCountdown > 0",
  "-",
  "-                  ? `${t('chat.idleReplyLegacyShort')} · ${idleCountdown >= 60 ? `${Math.floor(idleCountdown / 60)}m${idleCountdown % 60}s` : `${idleCountdown}s`}`",
  "-",
  "-                  : t('chat.idleReplyLegacyShort')}",
  "-",
  "-            </span>",
  "-",
  "-          )}",
  "+          {/* v3.0.33：主界面不再显示「已开启 XXX 主动消息」小字；开关态改由上方 hover title 呈现（小窗保留原样） */}",
  "-              位置紧邻倒计时小字（同一区域、同一视觉语言）；仅在主进程确认处于等待态时出现。",
  "+              位置紧邻主动消息开关（同一区域、同一视觉语言）；仅在主进程确认处于等待态时出现。",
  "-          <div className=\"token-bar\">",
  "-",
  "-            {t('chat.tokenBar', { total: totalTokens, global: globalTokens })}",
  "-",
  "+          <div",
  "+            className=\"token-bar\"",
  "+            role=\"button\"",
  "+            tabIndex={0}",
  "+            title={t('chat.tokenBarHoverTip')}",
  "+            onClick={() => setTokenDisplayMode((m) => nextTokenMode(m))}",
  "+            onKeyDown={(e) => {",
  "+              if (e.key === 'Enter' || e.key === ' ') {",
  "+                e.preventDefault();",
  "+                setTokenDisplayMode((m) => nextTokenMode(m));",
  "+              }",
  "+            }}",
  "+          >",
  "+            {formatTokenBar(totalTokens, globalTokens, tokenDisplayMode, t)}",
]);

/** 判断 diff 是否只含八批已评审增量（v3.0.26/27/29/31/32/33 + v3.0.40 + v3.0.60 Hook 修复）。 */
export function only3033Diff(diff) {
  const changed = String(diff || '')
    .split(/\r?\n/)
    .filter((line) => /^[+-]/.test(line) && !line.startsWith('+++') && !line.startsWith('---'));
  const bad = changed.filter(
    (line) => !ALLOWED_3026.has(line) && !ALLOWED_3027.has(line) && !ALLOWED_3029.has(line) &&
      !ALLOWED_3031.has(line) && !ALLOWED_3032.has(line) && !ALLOWED_3033.has(line) &&
      !ALLOWED_3040.has(line) && !ALLOWED_3060.has(line)
  );
  return { ok: bad.length === 0, bad };
}
