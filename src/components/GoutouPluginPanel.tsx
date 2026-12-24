// 狗头军师完整插件设置区（v3.0.30 新增）——能力说明 / 知识库 / 工具 / 工作流 / 执行记录
// ============================================================================
// 沿用设置页既有卡片风格与主题变量；所有可见文案走 i18n goutou.*（10 处语言）。
// 与 Settings.tsx 解耦：Settings 仅提供 id="sec-goutou" 锚点并挂载本组件。
import { useCallback, useEffect, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { api } from '../ipc';
import type { GoutouStatusView, ModelConfig } from '../types';
import { useToast } from './Toast';
import SelectMenu from './SelectMenu';

interface Props {
  /** 模型列表（复用现有模型路由，跟随默认或指定模型） */
  models?: ModelConfig[];
}

/** 狗头军师专属区：能力、知识库、工具开关、工作流、配置与执行记录 */
export default function GoutouPluginPanel({ models = [] }: Props) {
  const { t } = useI18n();
  const { showToast } = useToast();
  const [status, setStatus] = useState<GoutouStatusView | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResult, setSearchResult] = useState('');
  const [workflowQuery, setWorkflowQuery] = useState('');
  const [workflowResult, setWorkflowResult] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setStatus(await api.goutouStatus());
    } catch {
      setStatus(null);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const patchConfig = async (patch: Record<string, unknown>) => {
    try {
      await api.goutouConfig(patch);
      await refresh();
    } catch (e: any) {
      showToast(`${t('goutou.saveFailed')}: ${e?.message || ''}`, { error: true });
    }
  };

  const importKnowledge = async () => {
    try {
      const picked = await api.pickTextFile([{ name: 'Knowledge', extensions: ['txt', 'md', 'markdown', 'json'] }]);
      if (!picked) return;
      const fileName = picked.path.split(/[\\/]/).pop() || 'knowledge.md';
      const res = await api.goutouKnowledgeImport(fileName, picked.content);
      if (!res.ok) {
        showToast(`${t('goutou.importFailed')}: ${(res.error as any)?.message || ''}`, { error: true });
      } else {
        showToast(t('goutou.imported'));
        await refresh();
      }
    } catch (e: any) {
      showToast(`${t('goutou.importFailed')}: ${e?.message || ''}`, { error: true });
    }
  };

  const runSearch = async () => {
    if (!searchQuery.trim()) return;
    setBusy(true);
    try {
      const res = await api.goutouKnowledgeSearch(searchQuery.trim());
      setSearchResult(res.text);
    } finally {
      setBusy(false);
    }
  };

  const runWorkflow = async () => {
    if (!workflowQuery.trim()) return;
    setBusy(true);
    try {
      const res = await api.goutouWorkflowRun(workflowQuery.trim(), 'manual');
      setWorkflowResult(res.summary);
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const cfg = status?.config || {};
  const tools = status?.tools || [];
  const docs = status?.docs || [];
  const knowledge = status?.knowledge || { docCount: 0, chunkCount: 0, categories: {}, indexKeys: 0 };

  return (
    <div id="sec-goutou-content" style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 640 }}>
      {/* 能力与安全边界 */}
      <div
        style={{
          padding: '10px 12px',
          borderRadius: 8,
          background: 'var(--color-bg-elevated, rgba(255,255,255,0.05))',
          border: '1px solid var(--color-border)',
        }}
      >
        <div style={{ fontSize: 13, fontWeight: 600 }}>{t('goutou.capabilities')}</div>
        <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 4 }}>
          {t('goutou.skillCompat')}
        </div>
        <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 4 }}>
          {t('goutou.safety')}
        </div>
      </div>

      {/* 基础配置：启用 / 知识库 / 工作流模式 / topK / 作用域 / 模型 */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={cfg.enabled !== false}
            onChange={(e) => void patchConfig({ enabled: e.target.checked })}
          />
          {t('goutou.enabled')}
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={cfg.knowledgeEnabled !== false}
            onChange={(e) => void patchConfig({ knowledgeEnabled: e.target.checked })}
          />
          {t('goutou.knowledgeEnabled')}
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={cfg.memoryConsent === true}
            onChange={(e) => void patchConfig({ memoryConsent: e.target.checked })}
          />
          {t('goutou.memoryConsent')}
        </label>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 12 }}>
          <span>{t('goutou.workflowMode')}</span>
          <SelectMenu
            aria-label={t('goutou.workflowMode')}
            value={cfg.workflowMode || 'auto'}
            onChange={(value) => void patchConfig({ workflowMode: value })}
            options={[
              { value: 'auto', label: t('goutou.modeAuto') },
              { value: 'manual', label: t('goutou.modeManual') },
            ]}
          />
          <span>{t('goutou.scope')}</span>
          <input
            aria-label={t('goutou.scope')}
            style={{ width: 190 }}
            placeholder={t('goutou.scopePh')}
            value={cfg.scope || 'global'}
            onChange={(e) => void patchConfig({ scope: e.target.value })}
          />
          <span>{t('goutou.topK')}</span>
          <SelectMenu
            aria-label={t('goutou.topK')}
            value={String(cfg.topK || 3)}
            onChange={(value) => void patchConfig({ topK: Number(value) })}
            options={[
              { value: '1', label: '1' },
              { value: '2', label: '2' },
              { value: '3', label: '3' },
              { value: '4', label: '4' },
              { value: '5', label: '5' },
              { value: '6', label: '6' },
              { value: '8', label: '8' },
            ]}
          />
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12 }}>
          <span>{t('goutou.model')}</span>
          <SelectMenu
            aria-label={t('goutou.model')}
            value={cfg.modelId || ''}
            onChange={(value) => void patchConfig({ modelId: value })}
            options={[
              { value: '', label: t('goutou.modelFollow') },
              ...models.map((m) => ({ value: m.id, label: m.name })),
            ]}
          />
        </div>
      </div>

      {/* 工具开关 */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ fontSize: 13, fontWeight: 600 }}>{t('goutou.tools')}</div>
        {tools.map((tool) => {
          const current = cfg.tools?.[tool.name] !== false;
          return (
            <div
              key={tool.name}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '6px 10px',
                borderRadius: 8,
                background: 'var(--color-bg-elevated, rgba(255,255,255,0.05))',
                fontSize: 12,
              }}
            >
              <input
                type="checkbox"
                checked={current && tool.enabled}
                disabled={!tool.enabled}
                onChange={(e) => void patchConfig({ tools: { ...(cfg.tools || {}), [tool.name]: e.target.checked } })}
              />
              <code style={{ fontWeight: 600 }}>{tool.name}</code>
              <span style={{ color: 'var(--color-text-secondary)', flex: 1 }}>{tool.description}</span>
            </div>
          );
        })}
      </div>

      {/* 知识库管理 */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ fontSize: 13, fontWeight: 600 }}>{t('goutou.knowledge')}</div>
        <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
          {t('goutou.knowledgeSummary', { docs: knowledge.docCount, chunks: knowledge.chunkCount, keys: knowledge.indexKeys })}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn-primary" style={{ padding: '5px 12px', fontSize: 12 }} onClick={() => void importKnowledge()}>
            {t('goutou.knowledgeImport')}
          </button>
          <button
            type="button"
            className="btn-ghost"
            style={{ padding: '5px 12px', fontSize: 12 }}
            onClick={async () => {
              await api.goutouKnowledgeRebuild();
              showToast(t('goutou.rebuilt'));
              await refresh();
            }}
          >
            {t('goutou.knowledgeRebuild')}
          </button>
        </div>
        {docs.length === 0 ? (
          <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{t('goutou.knowledgeEmpty')}</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {docs.map((d) => (
              <div
                key={d.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '6px 10px',
                  borderRadius: 8,
                  background: 'var(--color-bg-elevated, rgba(255,255,255,0.05))',
                  fontSize: 12,
                }}
              >
                <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {d.fileName} · {d.category} · {t('goutou.chunkCount', { n: d.chunks })}
                </span>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ padding: '3px 8px', fontSize: 11 }}
                  onClick={async () => {
                    await api.goutouKnowledgeDelete(d.id);
                    await refresh();
                  }}
                >
                  {t('goutou.knowledgeDelete')}
                </button>
              </div>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            style={{ flex: 1 }}
            placeholder={t('goutou.knowledgeSearchPh')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <button type="button" className="btn-ghost" style={{ padding: '5px 12px', fontSize: 12 }} disabled={busy} onClick={() => void runSearch()}>
            {t('goutou.knowledgeSearch')}
          </button>
        </div>
        {searchResult && (
          <pre style={{ whiteSpace: 'pre-wrap', fontSize: 11, maxHeight: 180, overflow: 'auto', padding: 8, borderRadius: 6, background: 'var(--color-bg-elevated, rgba(255,255,255,0.05))' }}>
            {searchResult}
          </pre>
        )}
      </div>

      {/* 多步骤工作流 */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ fontSize: 13, fontWeight: 600 }}>{t('goutou.workflow')}</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            style={{ flex: 1 }}
            placeholder={t('goutou.workflowQueryPh')}
            value={workflowQuery}
            onChange={(e) => setWorkflowQuery(e.target.value)}
          />
          <button type="button" className="btn-ghost" style={{ padding: '5px 12px', fontSize: 12 }} disabled={busy} onClick={() => void runWorkflow()}>
            {t('goutou.workflowRun')}
          </button>
        </div>
        {(workflowResult || status?.workflow?.[status.workflow.length - 1]?.summary) && (
          <pre style={{ whiteSpace: 'pre-wrap', fontSize: 11, maxHeight: 200, overflow: 'auto', padding: 8, borderRadius: 6, background: 'var(--color-bg-elevated, rgba(255,255,255,0.05))' }}>
            {workflowResult || status?.workflow?.[status.workflow.length - 1]?.summary}
          </pre>
        )}
      </div>

      {/* 执行记录（工具 / 技能 / 工作流） */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{t('goutou.records')}</span>
          <button
            type="button"
            className="btn-ghost"
            style={{ padding: '3px 8px', fontSize: 11 }}
            onClick={async () => {
              await api.clearPluginInvocations();
              await api.clearSkillInvocations();
              await refresh();
            }}
          >
            {t('goutou.recordsClear')}
          </button>
        </div>
        {(!status?.toolInvocations?.length && !status?.skillInvocations?.length) ? (
          <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{t('goutou.recordsEmpty')}</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11 }}>
            {[...(status?.skillInvocations || []).slice(-5).map((r) => `${r.skillName} · ${r.state} · ${(r.loadedResources || []).join(', ') || '-'}`),
              ...(status?.toolInvocations || []).slice(-8).map((r) => `${r.toolName} · ${r.ok ? 'ok' : r.error?.category || 'error'} · ${r.durationMs}ms`)]
              .map((line, i) => (
                <div key={i} style={{ padding: '4px 8px', borderRadius: 6, background: 'var(--color-bg-elevated, rgba(255,255,255,0.05))' }}>
                  {line}
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}
