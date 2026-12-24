/**
 * 念语 v3.0.32 角色级主动行为配置（场景生图 / 朋友圈 / 随机事件）。
 * 每个行为可：继承全局 / 单独覆盖（开关、主动程度、频率、冷却、每日上限、模型）。
 * 数据存 settings.activeBehaviorRoles[roleId]，以 roleId 为稳定键；修改即时保存生效。
 * 全部文案走 i18n，沿用现有控件风格与主题变量。
 */
import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../ipc';
import { useI18n } from '../i18n/I18nContext';
import type { ActiveBehaviorOverride, AppSettings, ModelConfig, ActiveBehaviorKindKey, ActiveBehaviorRoleConfig } from '../types';
import SelectMenu from './SelectMenu';

const KINDS: ActiveBehaviorKindKey[] = ['sceneImage', 'moment', 'randomEvent'];

/** 继承判定：一个 override 里所有字段都 undefined 才算纯继承。 */
function isInherited(o?: ActiveBehaviorOverride): boolean {
  if (!o) return true;
  return o.enabled === undefined && o.activity === undefined && o.frequency === undefined &&
    o.cooldownMin === undefined && o.dailyLimit === undefined && o.model === undefined;
}

export const RoleActiveBehaviorConfig: React.FC<{ roleId: string }> = ({ roleId }) => {
  const { t } = useI18n();
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    api.getSettings().then((s) => { if (alive) setSettings(s); });
    return () => { alive = false; };
  }, [roleId]);

  const models = useMemo(() => (settings?.models || []).filter((m) => m.enabled), [settings]);
  const roleCfg = settings?.activeBehaviorRoles?.[roleId] || {};

  const saveOverride = async (kind: ActiveBehaviorKindKey, patch: Partial<ActiveBehaviorOverride>) => {
    if (!settings) return;
    const map = { ...(settings.activeBehaviorRoles || {}) };
    const cur = { ...(map[roleId] || {}) } as Record<string, any>;
    const next = { ...(cur[kind] || {}), ...patch };
    cur[kind] = next;
    map[roleId] = cur as ActiveBehaviorRoleConfig;
    const updated = { ...settings, activeBehaviorRoles: map };
    setSettings(updated);
    await api.saveSettings({ activeBehaviorRoles: map });
  };

  const restoreInherit = async (kind: ActiveBehaviorKindKey) => {
    if (!settings) return;
    const map = { ...(settings.activeBehaviorRoles || {}) };
    const cur = { ...(map[roleId] || {}) } as Record<string, any>;
    delete cur[kind]; // 删除键 = 恢复继承（全局后续修改仍能影响该角色）
    if (Object.keys(cur).length === 0) delete map[roleId];
    else map[roleId] = cur as any;
    const updated = { ...settings, activeBehaviorRoles: map };
    setSettings(updated);
    await api.saveSettings({ activeBehaviorRoles: map });
  };

  const modelLabel = (m: ModelConfig) => `${m.name}（${m.model}）`;

  return (
    <div className="role-active-behavior">
      <button type="button" className="role-ab-toggle" onClick={() => setOpen((v) => !v)}>
        {open ? '▾' : '▸'} {t('roleActiveBehavior.title')}
      </button>
      {open && (
        <div className="role-ab-body">
          <div className="role-ab-hint">{t('roleActiveBehavior.hint')}</div>
          {KINDS.map((kind) => {
            const o = (roleCfg as Record<string, any>)[kind] as ActiveBehaviorOverride | undefined;
            const inherited = isInherited(o);
            const enabled = o?.enabled ?? (settings?.[`${kind}Enabled` as keyof AppSettings] as unknown) !== false;
            const activity = o?.activity ?? ((settings?.[`${kind}Activity` as keyof AppSettings] as number) ?? 0.4);
            const freq = o?.frequency ?? 'normal';
            const cooldown = o?.cooldownMin ?? '';
            const daily = o?.dailyLimit ?? '';
            const modelSel = o?.model || { mode: 'inherit' as const };
            return (
              <div className="role-ab-item" key={kind}>
                <div className="role-ab-item-head">
                  <b>{t(`roleActiveBehavior.${kind}`)}</b>
                  <span className="role-ab-source">
                    {inherited ? t('roleActiveBehavior.inherited') : t('roleActiveBehavior.overridden')}
                  </span>
                  {!inherited && (
                    <button type="button" onClick={() => void restoreInherit(kind)}>{t('roleActiveBehavior.restore')}</button>
                  )}
                </div>
                <div className="role-ab-row">
                  <label>
                    <input type="checkbox" checked={enabled !== false}
                      onChange={(e) => void saveOverride(kind, { enabled: e.target.checked })} />
                    {t('roleActiveBehavior.enabled')}
                  </label>
                  <label>
                    {t('roleActiveBehavior.activity')}
                    <input type="range" min={0} max={100} step={5} value={Math.round(activity * 100)}
                      onChange={(e) => void saveOverride(kind, { activity: Number(e.target.value) / 100 })} />
                    {Math.round(activity * 100)}%
                  </label>
                </div>
                <div className="role-ab-row">
                  <label>
                    {t('roleActiveBehavior.frequency')}
                    <SelectMenu
                      value={String(freq)}
                      onChange={(value) => {
                        void saveOverride(kind, { frequency: value === 'low' || value === 'high' ? value : value === 'normal' ? 'normal' : Number(value) });
                      }}
                      options={[
                        { value: 'normal', label: t('roleActiveBehavior.freqNormal') },
                        { value: 'low', label: t('roleActiveBehavior.freqLow') },
                        { value: 'high', label: t('roleActiveBehavior.freqHigh') },
                      ]}
                    />
                  </label>
                  <label>
                    {t('roleActiveBehavior.cooldown')}
                    <input type="number" min={1} max={1440} placeholder={t('roleActiveBehavior.inheritValue')}
                      value={cooldown} onChange={(e) => void saveOverride(kind, { cooldownMin: e.target.value === '' ? undefined : Number(e.target.value) })} />
                  </label>
                  <label>
                    {t('roleActiveBehavior.dailyLimit')}
                    <input type="number" min={0} placeholder={t('roleActiveBehavior.inheritValue')}
                      value={daily} onChange={(e) => void saveOverride(kind, { dailyLimit: e.target.value === '' ? undefined : Number(e.target.value) })} />
                  </label>
                </div>
                <div className="role-ab-row">
                  <label>
                    {t('roleActiveBehavior.model')}
                    <SelectMenu
                      value={modelSel.mode === 'custom' ? `custom:${modelSel.modelId || ''}` : modelSel.mode}
                      onChange={(value) => {
                        if (value === 'custom:') return;
                        const sel = value.startsWith('custom:')
                          ? { mode: 'custom' as const, modelId: value.slice(7) }
                          : { mode: value as 'inherit' | 'systemDefault' };
                        void saveOverride(kind, { model: sel });
                      }}
                      options={[
                        { value: 'inherit', label: t('roleActiveBehavior.modelInherit') },
                        { value: 'systemDefault', label: t('roleActiveBehavior.modelSystemDefault') },
                        ...models.map((m) => ({ value: `custom:${m.id}`, label: modelLabel(m) })),
                      ]}
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
