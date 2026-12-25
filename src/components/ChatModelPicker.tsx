import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../ipc';
import { useI18n } from '../i18n/I18nContext';
import type { ModelConfig } from '../types';
import { PROVIDER_DEFAULTS } from '../types';
// v2.3.90：面板缩入（关闭）动画
import { useRetract } from '../hooks/useRetract';
// v3.0.54：父面板串行收回时，先让本二级面板进入线性缩入
import { onNestedPopupClose } from '../utils/popupCloseChain';
import { flashElement } from '../utils/flash';
// v2.3.112 F5：搜索改走全局唯一真源（模糊匹配 + 关联度排序），删除自建打分
import { MAX_SUGGESTIONS, rankCandidates } from '../utils/fuzzySearch';
import SuggestMore from './SuggestMore';

// 聊天模型切换（v2.3.41，仅单聊）：
// 人物编辑中绑定的模型 = 该人物聊天的默认模型；其他操作菜单可勾选「跟随人物（或默认）模型」——
// 勾选时使用人物绑定模型（无则默认模型）且不可更改；取消勾选后可仅为本聊天选择其他模型，
// 覆盖存 settings.chatModels["single:roleId"]，该人物的其他聊天不受影响。群聊成员各有模型，不提供覆盖。
export const ChatModelPicker: React.FC<{ chatType: string; chatId: string }> = ({ chatType, chatId }) => {
  const { t } = useI18n();
  const key = `${chatType}:${chatId}`;
  const [map, setMap] = useState<Record<string, { follow?: boolean; modelId?: string }>>({});
  const [follow, setFollow] = useState(true);
  const [modelId, setModelId] = useState<string>('');
  const [models, setModels] = useState<ModelConfig[]>([]);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ left: 0, top: 0 });
  // v2.3.90：面板关闭时先播缩入动画再卸载（坐标随 open 一起失效，故以坐标对象作为 retract 值）
  const picker = useRetract(open ? pos : null);
  const [list, setList] = useState<ModelConfig[]>([]);
  const [q, setQ] = useState('');
  const [loaded, setLoaded] = useState(false);

  // 载入本聊天的覆盖记录与模型列表（切换聊天时重新载入）
  const reload = React.useCallback(() => {
    let alive = true;
    api
      .getSettings()
      .then((s) => {
        if (!alive) return;
        const m = s.chatModels || {};
        const ov = m[key];
        setMap(m);
        setFollow(ov ? ov.follow !== false : true);
        setModelId(ov && ov.follow === false ? ov.modelId || '' : '');
        setModels(s.models || []);
        setLoaded(true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [key]);

  useEffect(() => reload(), [reload]);

  // 父面板（「其他操作」.more-dropdown / 小窗抽屉 .mini-drawer）关闭时先收本选择器
  useEffect(() => onNestedPopupClose(() => setOpen(false)), []);

  // v2.3.44：订阅设置变更——任一窗口（主窗/小窗）切换模型后都会广播，另一端立即重载，
  // 保证两端显示与覆盖状态完全一致（不会出现一边跟随人物、一边已覆盖的错位）。
  useEffect(() => {
    const off = api.onSettingsChanged(() => reload());
    return off;
  }, [reload]);

  // 提供方显示名（与设置页 providerLabel 一致）。
  // T05：兼容/本地提供方显示名走 i18n（types.ts 的 label 仅作兜底，已改英文），与模型编辑器下拉同口径。
  const providerLabel = (p: string) => {
    if (p === 'anthropic-compatible') return t('model.providerAnthropicComp');
    if (p === 'openai-compatible') return t('model.providerOaiComp');
    if (p === 'local') return t('model.providerLocal');
    return PROVIDER_DEFAULTS[p as keyof typeof PROVIDER_DEFAULTS]?.label || p;
  };

  // 勾选=删除覆盖记录（回退人物绑定模型）；取消勾选=本聊天固定用自选模型
  const save = async (nextFollow: boolean, nextId?: string) => {
    const next = { ...map };
    if (nextFollow) delete next[key];
    else next[key] = { follow: false, modelId: nextId };
    setMap(next);
    setFollow(nextFollow);
    setModelId(nextFollow ? '' : nextId || '');
    await api.saveSettings({ chatModels: next });
  };

  const openPicker = async (e: React.MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const panelW = 300;
    // 居中显示在按钮下方，避免主窗口偏左、小窗口遮挡侧边栏
    const left = Math.max(8, Math.min(r.left + r.width / 2 - panelW / 2, window.innerWidth - panelW - 8));
    setPos({
      left,
      top: Math.max(8, Math.min(r.bottom + 4, window.innerHeight - 368)),
    });
    setQ('');
    try {
      const s = await api.getSettings();
      setList((s.models || []).filter((m) => m.enabled));
    } catch {
      setList([]);
    }
    setOpen(true);
  };

  // v2.3.112 F5：删除自建打分过滤（100/80/60 分档 + slice(0,8)），改走唯一真源
  // rankCandidates —— 与设置页 / 聊天列表 / 指南搜索同一套模糊匹配与关联度排序。
  // 模型 ID 与提供方名进 keywords：仍可被搜到，但权重低于名称命中（不喧宾夺主）。
  // 结果区不截断（列表小，全部渲染），可见行数由结果区 maxHeight 控制。
  // v3.0.31 统一规则：默认只渲染 5 条，>5 由 SuggestMore 显示「展开全部候选项（还有 N 个）」
  const [suggestExpanded, setSuggestExpanded] = useState(false);
  const allResults = (() => {
    if (!q.trim()) return [];
    return rankCandidates(q, list, (m) => ({
      label: m.name,
      keywords: [m.model, providerLabel(m.provider)],
    })).map((r) => r.item);
  })();
  const results = suggestExpanded ? allResults : allResults.slice(0, MAX_SUGGESTIONS);

  // 与设置内搜索一致：点击搜索结果 → 关闭搜索、列表滚动到对应模型并高亮闪动（需求 4：统一 1s×5=5s）
  const jumpTo = (id: string) => {
    setQ('');
    requestAnimationFrame(() => {
      const el = document.getElementById(`chat-model-item-${id}`);
      if (el) {
        // v2.3.112 F6：跳转落点改为页面最上方（nearest → start）
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        // v2.3.102 需求 4：统一走 flashElement('model-flash')；时长由 3200ms 回归到 5000ms（1s×5）
        flashElement(el, 'model-flash');
      }
    });
  };

  if (chatType !== 'single') return null;

  return (
    <>
      <label
        className="chat-model-picker-row"
        style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', fontSize: 13, cursor: 'pointer' }}
        data-custom-title={t('chat.followRoleModelHint')}
      >
        <input type="checkbox" checked={follow} disabled={!loaded} onChange={(e) => save(e.target.checked)} />
        🧩 {t('chat.followRoleModel')}
      </label>
      {!follow && (
        <button
          className="tool-btn"
          style={{ width: '100%', justifyContent: 'flex-start', padding: '6px 10px', fontSize: 13 }}
          onClick={(e) => openPicker(e)}
        >
          🤖 {t('chat.chatModel')}
          {modelId ? `：${models.find((m) => m.id === modelId)?.name || modelId}` : ''}
        </button>
      )}
      {open &&
        createPortal(
          // 遮罩与面板拆成两个 portal：遮罩随 open 立即消失（否则缩入期间会拦截全屏点击），
          // 面板则由 useRetract 保留 160ms 播放缩入动画后再卸载。
          <div style={{ position: 'absolute', inset: 0, zIndex: 2147483645 }} onMouseDown={() => setOpen(false)} />,
          document.body,
        )}
      {picker.shown &&
        createPortal(
          <div
            className={`chat-model-picker${picker.leaving ? ' leaving' : ''}`}
            style={{
              position: 'absolute', left: picker.shown.left, top: picker.shown.top, width: 300, transform: 'none',
              zIndex: 2147483646, padding: 8,
              display: 'flex', flexDirection: 'column', maxHeight: 340, boxSizing: 'border-box',
            }}
            onMouseDown={(e) => e.stopPropagation()}
          >
              <input
                className="chat-model-picker-input"
                autoFocus
                value={q}
                onChange={(e) => { setQ(e.target.value); setSuggestExpanded(false); }}
                placeholder={t('chat.modelSearchPlaceholder')}
                style={{
                  width: '100%', boxSizing: 'border-box', padding: '6px 8px', fontSize: 13, marginBottom: 6,
                }}
              />
              {q.trim() && (
                <>
                  <div
                    className="chat-model-picker-results"
                    style={{ maxHeight: suggestExpanded ? '45vh' : 150, overflowY: 'auto', marginBottom: 6 }}
                  >
                    {results.map((m) => (
                      <div
                        key={m.id}
                        className="ctx-menu-item chat-model-picker-item"
                        style={{ fontSize: 12, padding: '5px 8px', cursor: 'pointer' }}
                        onClick={() => jumpTo(m.id)}
                        data-custom-title={`${m.name} · ${providerLabel(m.provider)} · ${m.model}`}
                      >
                        {/* v2.3.112 F4：只渲染模型名 ——「· 模型ID」是与选项名称无关的
                            多余符号；完整信息保留在 title 悬停提示里 */}
                        <b>{m.name}</b>
                      </div>
                    ))}
                    {results.length === 0 && (
                      <div className="chat-model-picker-empty" style={{ fontSize: 12, padding: '6px 8px' }}>
                        {t('chat.noMatchModel')}
                      </div>
                    )}
                  </div>
                  {/* v2.3.113 ⑤：「还有 N 项」移出结果滚动区，常驻可见（之前需滚到
                      结果区底部才能看到）；口径与 MessageSearch 一致 */}
                  <SuggestMore
                    total={allResults.length}
                    visible={MAX_SUGGESTIONS}
                    expanded={suggestExpanded}
                    onToggle={() => setSuggestExpanded((v) => !v)}
                  />
                </>
              )}
              <div style={{ overflowY: 'auto', maxHeight: 220 }}>
                {list.map((m) => (
                  <div
                    key={m.id}
                    id={`chat-model-item-${m.id}`}
                    className="ctx-menu-item chat-model-picker-item"
                    style={{
                      display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, padding: '6px 8px',
                      cursor: 'pointer', borderRadius: 6, fontWeight: m.id === modelId ? 600 : 400,
                    }}
                    onClick={() => { save(false, m.id); setOpen(false); }}
                    data-custom-title={`${m.name} · ${providerLabel(m.provider)} · ${m.model}`}
                  >
                    <span style={{ flexShrink: 0, width: 14 }}>{m.id === modelId ? '✓' : ''}</span>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {m.name} <span className="chat-model-picker-sub">· {providerLabel(m.provider)}</span>
                    </span>
                  </div>
                ))}
                {list.length === 0 && (
                  <div className="chat-model-picker-empty" style={{ fontSize: 12, padding: '6px 8px' }}>
                    {t('chat.noMatchModel')}
                  </div>
                )}
              </div>
          </div>,
          document.body
        )}
    </>
  );
};
