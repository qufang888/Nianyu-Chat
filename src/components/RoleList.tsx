import React, { useEffect, useState } from 'react';
import { api } from '../ipc';
import { useI18n } from '../i18n/I18nContext';
import type { Role, RoleStat } from '../types';
import { RoleEditor } from './RoleEditor';
import { AvatarImg } from './ChatList';
import { isProtectedRoleId, isTutorRoleId } from '../builtinIds';
import { useToast, ToastView } from './Toast';

export const RoleList: React.FC<{ onStartChat: (role: Role) => void }> = ({ onStartChat }) => {
  const { t } = useI18n();
  const { toast, showToast } = useToast();
  const [roles, setRoles] = useState<Role[]>([]);
  const [stats, setStats] = useState<Record<string, RoleStat>>({});
  const [editing, setEditing] = useState<Role | null | undefined>(undefined); // null=新建, Role=编辑, undefined=关闭

  const refresh = () => {
    api.getRoles().then(setRoles);
    api.getRoleStats().then((list) => {
      const map: Record<string, RoleStat> = {};
      for (const s of list) map[s.roleId] = s;
      setStats(map);
    });
  };
  useEffect(() => {
    refresh();
  }, []);

  // 复制数字人：克隆全部配置（角色状态、记忆参数）并生成新 ID 加「副本」后缀；
  // 同时复制全部相关聊天记录与聊天隔离记忆（chatId 随新聊天重映射），行为与「复制聊天」一致
  const duplicateRole = async (r: Role) => {
    try {
      const res = await api.copyRole(r.id, true);
      if (!res) return;
      refresh();
    } catch (e: any) {
      console.error('复制角色失败', e);
    }
  };

  return (
    <div className="main-pane">
      <div className="list-header">
        <span>{t('contacts.title', { n: roles.length })}</span>
        {/* v2.3.90：新手引导第1 步高亮目标——「新建人物卡」按钮 */}
        <button
          className="btn-add"
          data-custom-title={t('contacts.new')}
          data-tutorial="add-role"
          onClick={() => setEditing(null)}
        >
          ＋
        </button>
      </div>
      <div className="list-scroll">
        <div className="panel" style={{ paddingTop: 8 }}>
          {roles.length === 0 && (
            <div style={{ color: 'var(--color-text-secondary)', fontSize: 13 }}>
              {t('contacts.empty')}
            </div>
          )}
          <div className="role-cards">
            {roles.map((r) => (
              <div key={r.id} className="role-card" onClick={() => setEditing(r)}>
                <div className="rc-head">
                  <div className="avatar" style={{ width: 40, height: 40 }}>
                    {r.avatar_path ? <AvatarImg path={r.avatar_path} /> : '🤖'}
                  </div>
                  <div>
                    <div className="rc-name">{r.name}</div>
                    <div className="affinity-tag">{t('contacts.affinity', { n: r.affinity })}</div>
                  </div>
                </div>
                <div className="rc-intro">{r.short_intro || t('contacts.noIntro')}</div>
                <div className="rc-tokens">
                  {t('contacts.tokens', { n: stats[r.id]?.tokens ?? 0 })}
                </div>
                <div style={{ marginTop: 10, display: 'flex', gap: 8 }}>
                  {/* v2.3.90：新手引导第 2 步高亮目标——该人物卡的「聊天」按钮（带 role.id 供引导定位） */}
                  <button
                    className="btn-ghost"
                    style={{ padding: '5px 12px', fontSize: 13 }}
                    data-tutorial="start-chat"
                    data-tutorial-role={r.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      onStartChat(r);
                    }}
                  >
                    {t('common.chat')}
                  </button>
                  <button
                    className="btn-ghost"
                    style={{
                      padding: '5px 12px',
                      fontSize: 13,
                      opacity: isTutorRoleId(r.id) ? 0.45 : 1,
                      cursor: isTutorRoleId(r.id) ? 'not-allowed' : 'pointer',
                    }}
                    data-custom-title={isTutorRoleId(r.id) ? t('roles.editProtected') : undefined}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isTutorRoleId(r.id)) {
                        showToast(t('roles.editProtected'), { error: true });
                        return;
                      }
                      setEditing(r);
                    }}
                  >
                    {t('common.edit')}
                  </button>
                  <button
                    className="btn-ghost"
                    style={{ padding: '5px 12px', fontSize: 13 }}
                    data-custom-title={t('contacts.copyHint')}
                    onClick={(e) => {
                      e.stopPropagation();
                      duplicateRole(r);
                    }}
                  >
                    {t('common.copy')}
                  </button>
                  <button
                    className="btn-ghost"
                    style={{
                      padding: '5px 12px',
                      fontSize: 13,
                      color: '#e06c75',
                      opacity: isProtectedRoleId(r.id) ? 0.45 : 1,
                      cursor: isProtectedRoleId(r.id) ? 'not-allowed' : 'pointer',
                    }}
                    data-custom-title={isProtectedRoleId(r.id) ? t('roles.deleteProtected') : t('contacts.deleteHint')}
                    onClick={async (e) => {
                      e.stopPropagation();
                      // T03：内置人物卡（小念等）禁止删除，与后端 roles:delete 保护双保险
                      if (isProtectedRoleId(r.id)) {
                        showToast(t('roles.deleteProtected'), { error: true });
                        return;
                      }
                      if (await api.showConfirm!(t('contacts.confirmDelete', { name: r.name }))) {
                        await api.deleteRole(r.id);
                        refresh();
                        // 删除后归还焦点到聊天输入框，避免原生确认框关闭导致的输入框锁死
                        window.dispatchEvent(new CustomEvent('nianyu:restore-focus'));
                      }
                    }}
                  >
                    {t('common.delete')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {editing !== undefined && (
        <RoleEditor
          initial={editing || undefined}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined);
            refresh();
          }}
        />
      )}

      <ToastView toast={toast} />
    </div>
  );
};
