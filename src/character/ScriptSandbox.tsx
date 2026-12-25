// 第三方角色脚本沙箱（v3.0.36）—— 仅在用户对该角色**显式授权**后才运行 `pet.js`。
//
// 安全边界（与 src/character/scriptSandboxCore.ts 的常量一一对应）：
//   · 默认不加载、不 fetch 脚本文本；未授权（scriptConsent !== true）直接不渲染任何东西；
//   · 脚本文本只在父窗口 fetch 为**文本**，**绝不在父窗口 eval / new Function**；
//   · 运行环境是隐藏的 `<iframe sandbox="allow-scripts">`（**不加 allow-same-origin**）：
//     opaque origin → 拿不到父文档 DOM、window.api、localStorage、cookie；
//   · srcdoc 头部写死 CSP：`default-src 'none'` + `connect-src 'none'` → 无任何外联（fetch/XHR/WS/图片）；
//   · 脚本文本里的 `</script` 序列已转义（见 escapeScriptForSrcdoc），防跳出 script 标签；
//   · 父 → 子只推状态镜像（expression / dragging / blink）；
//     子 → 父只收白名单 type（expression / say / motion），校验 `e.source === iframe.contentWindow`
//     与 `__nyPet === 1`，并对值做 12 态枚举 / 长度截断；其余一律静默忽略。
//
// 脚本作者如何使用：在 pet.js 里调用
//   parent.postMessage({ __nyPet: 1, type: 'expression', value: 'happy' }, '*');
//   parent.postMessage({ __nyPet: 1, type: 'say', text: '你好' }, '*');
//   parent.postMessage({ __nyPet: 1, type: 'motion', name: 'wave' }, '*');
// 并监听 window.addEventListener('message', e => e.data?.__nyPet === 1 && e.data.type === 'state')。
import React, { useEffect, useRef, useState } from 'react';
import type { DesktopCharacter } from '../types';
import { charAssetUrl } from './ModelView';
import {
  buildScriptSrcdoc,
  buildStateMessage,
  isScriptTooLarge,
  parseScriptMessage,
  SCRIPT_IFRAME_STYLE,
  SCRIPT_SANDBOX_ATTR,
} from './scriptSandboxCore';

interface Props {
  character: DesktopCharacter;
  expression: string;
  blink?: boolean;
  dragging?: boolean;
  /** 脚本请求切换表情（已通过白名单 + 12 态校验）——是否应用由使用方决定 */
  onScriptExpression?: (name: string) => void;
  /** 脚本请求说一句话（已截断到 120 字） */
  onScriptSay?: (text: string) => void;
  /** 脚本请求播放某个动作/动画名（已截断到 64 字） */
  onScriptMotion?: (name: string) => void;
  /** 脚本不可读 / 超过 512KB 等 */
  onError?: (message: string) => void;
}

export const ScriptSandbox: React.FC<Props> = ({
  character,
  expression,
  blink = false,
  dragging = false,
  onScriptExpression,
  onScriptSay,
  onScriptMotion,
  onError,
}) => {
  const enabled = !!(character.script && character.scriptConsent === true);
  const scriptUrl = enabled && character.script ? charAssetUrl(character, character.script) : '';
  const [srcdoc, setSrcdoc] = useState('');
  const [loaded, setLoaded] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const cbRef = useRef({ onScriptExpression, onScriptSay, onScriptMotion, onError });
  cbRef.current = { onScriptExpression, onScriptSay, onScriptMotion, onError };
  /** 上一次由脚本上报的表情（避免重复值引起无谓重渲染） */
  const lastExprRef = useRef<string | null>(null);

  // ① 仅授权后读取脚本文本（作为纯文本；不在父窗口解析/执行）
  useEffect(() => {
    setSrcdoc('');
    setLoaded(false);
    lastExprRef.current = null;
    if (!enabled || !scriptUrl) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(scriptUrl);
        if (!res.ok) throw new Error('http ' + res.status);
        const text = await res.text();
        if (cancelled) return;
        if (isScriptTooLarge(text)) {
          cbRef.current.onError?.('script-too-large');
          return;
        }
        setSrcdoc(buildScriptSrcdoc(text));
      } catch {
        if (!cancelled) cbRef.current.onError?.('script-unreadable');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, scriptUrl]);

  // ② 子 → 父消息校验（来源必须是本 iframe 的 window；白名单 type + 取值校验）
  useEffect(() => {
    if (!enabled) return;
    const onMessage = (e: MessageEvent) => {
      const win = iframeRef.current?.contentWindow;
      if (!win || e.source !== win) return;
      const ev = parseScriptMessage(e.data);
      if (!ev) return;
      if (ev.type === 'expression') {
        if (ev.value === lastExprRef.current) return;
        lastExprRef.current = ev.value;
        cbRef.current.onScriptExpression?.(ev.value);
      } else if (ev.type === 'say') {
        cbRef.current.onScriptSay?.(ev.text);
      } else if (ev.type === 'motion') {
        cbRef.current.onScriptMotion?.(ev.name);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [enabled]);

  // ③ 父 → 子：状态镜像（初始化与每次状态变化各发一次）
  useEffect(() => {
    const win = iframeRef.current?.contentWindow;
    if (!enabled || !loaded || !win) return;
    try {
      win.postMessage(buildStateMessage(expression, dragging, blink), '*');
    } catch {
      /* iframe 已卸载等时序：忽略 */
    }
  }, [enabled, loaded, expression, dragging, blink, srcdoc]);

  if (!enabled || !srcdoc) return null;
  return (
    <iframe
      ref={iframeRef}
      data-custom-title="pet-script-sandbox"
      // ⚠️ 只允许脚本；**不得**加入 allow-same-origin（否则可拿父源权限）
      sandbox={SCRIPT_SANDBOX_ATTR}
      srcDoc={srcdoc}
      referrerPolicy="no-referrer"
      aria-hidden="true"
      tabIndex={-1}
      style={SCRIPT_IFRAME_STYLE as React.CSSProperties}
      onLoad={() => setLoaded(true)}
    />
  );
};

export default ScriptSandbox;
