import React, { useEffect, useState } from 'react';
import { api } from '../ipc';
import { FONT_FAMILIES, type AppSettings, type FontAsset } from '../types';
import { useI18n } from '../i18n/I18nContext';
import { resolveFontStack } from '../utils/fontRegistry';
import { fontBus } from '../utils/fontBus';
import SelectMenu from './SelectMenu';
import { Hint } from './Hint';

interface Props {
  draft: AppSettings;
  patch: (p: Partial<AppSettings>) => void;
}

const FONT_EXTS = ['ttf', 'otf', 'woff', 'woff2', 'ttc'];

export const FontSettings: React.FC<Props> = ({ draft, patch }) => {
  const { t } = useI18n();
  const [fonts, setFonts] = useState<FontAsset[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  const refresh = () => {
    void api.listFonts().then((list) => setFonts(list || [])).catch(() => {});
  };
  useEffect(() => { refresh(); }, []);

  /** 导入只落盘：绝不调用 saveSettings({fontFamily})，当前字体保持不变。 */
  const importPath = async (srcPath: string) => {
    if (!srcPath) return;
    setBusy(true);
    setStatus('');
    try {
      const asset = await api.importFont(srcPath);
      refresh();
      fontBus.showImported(asset);
      setStatus(t('settings.fontImportDone'));
    } catch (e: any) {
      const msg = String(e?.message || e || '');
      setStatus(msg.includes('E_FONT_TOO_LARGE')
        ? t('settings.fontImportFailSize')
        : msg.includes('E_FONT_FORMAT')
          ? t('settings.fontImportFailFormat')
          : t('settings.fontImportFail'));
    } finally {
      setBusy(false);
    }
  };

  const pickFont = async () => {
    const picked = await api.pickTextFile([{ name: t('settings.fontImportTitle'), extensions: FONT_EXTS }]);
    if (picked?.path) void importPath(picked.path);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = Array.from(e.dataTransfer?.files || [])[0];
    if (!file) return;
    const ext = String(file.name).split('.').pop()?.toLowerCase() || '';
    if (!FONT_EXTS.includes(ext)) {
      setStatus(t('settings.fontImportFailFormat'));
      return;
    }
    void importPath(api.getPathForFile(file));
  };

  const remove = async (id: string) => {
    const ok = await api.removeFont(id);
    if (ok) refresh();
    if (String(draft.fontFamily || '') === `custom:${id}`) {
      // 正在使用的字体被删除 → 回退系统字体（这是删除动作，不是导入动作）
      patch({ fontFamily: 'system' });
      await api.saveSettings({ fontFamily: 'system' });
    }
  };

  const options = [
    ...Object.keys(FONT_FAMILIES).map((k) => ({ value: k, label: t(`settings.font.${k}`) })),
    ...fonts.map((f) => ({ value: `custom:${f.id}`, label: `${t('settings.fontCustomPrefix')} ${f.name}` })),
  ];

  return (
    /* v3.0.31：subpage 锚点 sec-font 与主设置页同 id，保证设置搜索跳转落在当前页面 */
    <div id="sec-font" style={{ paddingBottom: 20 }}>
      {/* 返回按钮已固定在设置页 header（页面名称右侧），此处不再渲染 */}
      <div className="section-title">{t('settings.font')}</div>

      {/* 字体大小 */}
      <div className="section-title" style={{ marginTop: 12 }}>{t('settings.fontSize', { n: draft.fontSize ?? 14 })}</div>
      <input
        type="range"
        min={11}
        max={30}
        step={1}
        value={draft.fontSize ?? 14}
        style={{ width: '100%', maxWidth: 480 }}
        onChange={(e) => {
          const v = Number(e.target.value);
          patch({ fontSize: v });
          document.documentElement.style.setProperty('--font-size', `${v}px`);
          document.documentElement.style.setProperty('--font-scale', String(v / 14));
          api.saveSettings({ fontSize: v });
        }}
      />

      {/* 字体样式 */}
      <div className="section-title" style={{ marginTop: 18 }}>
        {t('settings.fontFamily')}
      </div>
      <div className="field" style={{ maxWidth: 320 }}>
        <SelectMenu
          value={draft.fontFamily || 'system'}
          onChange={(key) => {
            patch({ fontFamily: key });
            document.documentElement.style.setProperty(
              '--font-family',
              resolveFontStack({ ...draft, fontFamily: key } as AppSettings, fonts)
            );
            api.saveSettings({ fontFamily: key });
          }}
          options={options}
        />
      </div>

      <div
        style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 8, maxWidth: 480 }}
      >
        {t('settings.fontDesc')}
      </div>

      {/* ===== v3.0.31 导入字体（搜索锚点 sec-font-import）===== */}
      <div id="sec-font-import" className="section-title" style={{ marginTop: 18 }}>
        {t('settings.fontImportTitle')}<Hint text={t('settings.fontImportHint')} />
      </div>
      <div
        onDragOver={(e) => { e.preventDefault(); }}
        onDrop={onDrop}
        style={{
          border: '1px dashed var(--color-border)',
          borderRadius: 'var(--radius-sm)',
          padding: 14,
          marginTop: 8,
          maxWidth: 480,
          background: 'var(--color-panel-alt)',
          color: 'var(--color-text-secondary)',
          fontSize: 12,
          lineHeight: 1.7,
        }}
      >
        {t('settings.fontImportDesc')}
        <div style={{ marginTop: 8 }}>
          <button type="button" className="btn-ghost" disabled={busy} onClick={() => void pickFont()}>
            {busy ? t('common.loading') : t('settings.fontImportPick')}
          </button>
        </div>
      </div>
      {status && (
        <div style={{ marginTop: 8, fontSize: 12, color: 'var(--color-primary-ink)', maxWidth: 480 }}>{status}</div>
      )}
      {fonts.length > 0 && (
        <div style={{ marginTop: 10, maxWidth: 480, fontSize: 12 }}>
          {fonts.map((f) => (
            <div key={f.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0' }}>
              <span style={{ flex: 1 }}>{f.name} · {f.ext.toUpperCase()}</span>
              <button type="button" className="btn-ghost" style={{ padding: '2px 8px' }} onClick={() => void remove(f.id)}>
                {t('settings.fontRemove')}
              </button>
            </div>
          ))}
          <div style={{ color: 'var(--color-text-secondary)', marginTop: 4 }}>{t('settings.fontTtcHint')}</div>
        </div>
      )}
    </div>
  );
};
