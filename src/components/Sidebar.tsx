import React from 'react';
import { useI18n } from '../i18n/I18nContext';

type View = 'chats' | 'contacts' | 'compare' | 'settings' | 'stats' | 'library' | 'moments' | 'characters' | 'diary';

const items: { key: View; icon: string; labelKey: string }[] = [
  { key: 'chats', icon: '💬', labelKey: 'nav.chats' },
  { key: 'contacts', icon: '👥', labelKey: 'nav.contacts' },
  { key: 'moments', icon: '🌟', labelKey: 'nav.moments' },
  // V3：桌面角色（桌宠角色）板块入口
  { key: 'characters', icon: '🐾', labelKey: 'nav.characters' },
  { key: 'compare', icon: '⚔️', labelKey: 'nav.compare' },
  { key: 'stats', icon: '📊', labelKey: 'nav.stats' },
  { key: 'library', icon: '📚', labelKey: 'library.title' },
  // v3.0.18：分册日记入口（追加；cursor 相关代码零改动）
  { key: 'diary', icon: '📔', labelKey: 'nav.diary' },
  { key: 'settings', icon: '⚙️', labelKey: 'nav.settings' },
];

export const Sidebar: React.FC<{ view: View; onChange: (v: View) => void; extra?: React.ReactNode }> = ({
  view,
  onChange,
  extra,
}) => {
  const { t } = useI18n();
  // v3.0.63 BUG-2：标注左侧导航区域，ThemeTooltip 据此把图标气泡强制排在图标右侧
  return (
    <div className="sidebar" data-zone="LEFT_NAV">
      {items.map((it) => (
        <div
          key={it.key}
          className={`nav-item ${view === it.key ? 'active' : ''}`}
          role="button"
          data-custom-title={t(it.labelKey)}
          onClick={() => onChange(it.key)}
        >
          {it.icon}
        </div>
      ))}
      {/* 附加按钮（如聊天侧边栏收起后的恢复按钮）：渲染在导航图标列底部（设置图标下方） */}
      {extra}
    </div>
  );
};
