/**
 * v3.0.60（恶性 Bug 修复）冻结区显式升级白名单：MiniChat.tsx 精确 diff 行。
 * 本版改动：① React #321 Hooks 条件式早返回修复（lastSyncedChatRef 提到组件顶层、
 * MiniMessageRow 系统消息早返回移到全部 Hook 之后）；② 删除与按钮可见文字重复的
 * 「剧情节点」无意义气泡。仅允许以下精确行，旧白名单与冻结断言口径均未删除/放宽。
 */
export const ALLOWED_3060 = new Set([
  '+  // v3.0.60：同步跳转去重 ref 必须置于组件顶层（Hook 不得写在 effect 回调内）',
  '+  const lastSyncedChatRef = useRef<string | null>(null);',
  '-    const lastSynced = useRef<string | null>(null);',
  '-      if (lastSynced.current === key) return; // 去重：已是当前则不重复处理',
  '+      if (lastSyncedChatRef.current === key) return; // 去重：已是当前则不重复处理',
  '-      lastSynced.current = key;',
  '+      lastSyncedChatRef.current = key;',
  '-      lastSynced.current = null;',
  '+      lastSyncedChatRef.current = null;',
  '-          <div className="stories-tab" data-custom-title={t(\'chat.stories\')} onMouseEnter={onTabEnter} onPointerDown={onTabPointerDown} data-dragging={storiesDragging ? \'\' : undefined}>{t(\'chat.stories\')}</div>',
  '+          <div className="stories-tab" onMouseEnter={onTabEnter} onPointerDown={onTabPointerDown} data-dragging={storiesDragging ? \'\' : undefined}>{t(\'chat.stories\')}</div>',
  '-  const isSystemMsg = msg.sender_type === \'system\';',
  '-  // 系统消息直接渲染，不进入任何 Hook，避免条件式早返回违反 React Hooks 规则（导致 #321）',
  '-  if (isSystemMsg) {',
  '-    return <div className="system-msg" style={{ padding: \'2px 8px\' }}>{msg.content}</div>;',
  '-  }',
  '+  // v3.0.60：所有 Hook 必须无条件执行完毕后再按消息类型早返回；',
  '+  // 旧实现在 isSystemMsg 时跳过下方 10 个 Hook，切换含系统消息的会话即触发',
  '+  // Minified React error #321（Rendered fewer hooks than expected → 小窗白屏 Something went wrong）。',
  '+  // 系统消息直接渲染（此时全部 Hook 已执行，条件式早返回不再违反 Hooks 规则）',
  '+  if (msg.sender_type === \'system\') {',
  '+    return <div className="system-msg" style={{ padding: \'2px 8px\' }}>{msg.content}</div>;',
  '+  }',
]);
