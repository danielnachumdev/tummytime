import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { AdminUser } from '../../api'
import { api } from '../../api'
import { Badge } from '../../components/Badge'
import { Button } from '../../components/Button'
import { FieldRow, SelectField } from '../../components/Field'
import { List, ListRow } from '../../components/List'
import { Section } from '../../components/Section'
import { SettingList, SettingRow } from '../../components/SettingRow'
import { Switch } from '../../components/Switch'
import { useConfirmDialog } from '../../hooks/useConfirmDialog'
import { membershipRoles, roleLabel } from './adminLabels'
import type { AdminSectionProps } from '../../hooks/useAdminConsole'
import './AdminUsersSection.css'

type Props = AdminSectionProps & { currentUserId: number }

export function AdminUsersSection({ data, busy, run, currentUserId }: Props) {
  const { t } = useTranslation()
  const [openId, setOpenId] = useState<number | null>(null)

  return (
    <Section title={t('adminUsersTitle')} icon="user" id="admin-users" description={t('adminUsersHint')}>
      <List label={t('adminUsersTitle')}>
        {data.users.map((user) => {
          const isSelf = user.id === currentUserId
          const open = openId === user.id
          return (
            <ListRow
              key={user.id}
              icon="user"
              tone={user.is_app_admin ? 'brand' : undefined}
              title={user.display_name}
              meta={[
                user.email,
                user.family_name ?? t('adminNoFamily'),
                user.family_id ? roleLabel(t, user.role) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              trailing={
                <Button
                  variant="ghost"
                  size="sm"
                  icon={open ? 'x' : 'edit'}
                  aria-expanded={open}
                  onClick={() => setOpenId(open ? null : user.id)}
                >
                  {open ? t('adminClose') : t('adminManageUser')}
                </Button>
              }
            >
              <span className="admin-user-badges">
                {isSelf && <Badge variant="tag">{t('adminYou')}</Badge>}
                {user.is_app_admin && (
                  <Badge variant="tag" tone="brand">
                    {t('adminAppAdminBadge')}
                  </Badge>
                )}
                {user.disabled_at && (
                  <Badge variant="tag" tone="danger">
                    {t('adminDisabledBadge')}
                  </Badge>
                )}
              </span>
              {open && (
                <UserEditor
                  key={`${user.id}-${user.family_id}-${user.role}`}
                  user={user}
                  isSelf={isSelf}
                  data={data}
                  busy={busy}
                  run={run}
                />
              )}
            </ListRow>
          )
        })}
      </List>
    </Section>
  )
}

type EditorProps = AdminSectionProps & { user: AdminUser; isSelf: boolean }

function UserEditor({ user, isSelf, data, busy, run }: EditorProps) {
  const { t } = useTranslation()
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
  const currentFamily = user.family_id == null ? '' : String(user.family_id)
  const [familyId, setFamilyId] = useState(currentFamily)
  const [role, setRole] = useState(user.role ?? 'parent')
  const moving = familyId !== currentFamily
  const changed = moving || role !== (user.role ?? 'parent')
  const roles = membershipRoles(data.roles)

  function save() {
    if (!familyId) return
    void run(
      `save-${user.id}`,
      async () => {
        if (moving) await api.admin.moveUser(user.id, Number(familyId), role)
        else await api.admin.setUserRole(user.id, role)
      },
      t('adminUserSaved', { name: user.display_name }),
    )
  }

  function setAppAdmin(next: boolean) {
    void run(
      `admin-${user.id}`,
      async () => {
        await api.admin.setAppAdmin(user.id, next)
      },
      next
        ? t('adminPromoted', { name: user.display_name })
        : t('adminDemoted', { name: user.display_name }),
    )
  }

  function toggleDisabled() {
    if (user.disabled_at) {
      void run(
        `access-${user.id}`,
        async () => {
          await api.admin.enableUser(user.id)
        },
        t('adminEnabled', { name: user.display_name }),
      )
      return
    }
    void (async () => {
      const ok = await confirm({
        title: t('adminDisable'),
        message: t('adminDisableConfirm', { name: user.display_name }),
        confirmLabel: t('adminDisable'),
        danger: true,
      })
      if (!ok) return
      await run(
        `access-${user.id}`,
        async () => {
          await api.admin.disableUser(user.id)
        },
        t('adminDisabled', { name: user.display_name }),
      )
    })()
  }

  function removeFromFamily() {
    void (async () => {
      const ok = await confirm({
        title: t('adminRemove'),
        message: t('adminRemoveConfirm', { name: user.display_name }),
        confirmLabel: t('adminRemove'),
        danger: true,
      })
      if (!ok) return
      await run(
        `remove-${user.id}`,
        async () => {
          await api.admin.removeFromFamily(user.id)
        },
        t('adminRemoved', { name: user.display_name }),
      )
    })()
  }

  return (
    <div className="admin-user-editor">
      {confirmDialog}
      <FieldRow>
        <SelectField label={t('adminFamily')} value={familyId} onChange={(e) => setFamilyId(e.target.value)}>
          {!user.family_id && <option value="">{t('adminNoFamily')}</option>}
          {data.families.map((family) => (
            <option key={family.id} value={family.id}>
              {family.name}
            </option>
          ))}
        </SelectField>
        <SelectField label={t('adminRole')} value={role} onChange={(e) => setRole(e.target.value)}>
          {roles.map((r) => (
            <option key={r.id} value={r.name}>
              {roleLabel(t, r.name)}
            </option>
          ))}
        </SelectField>
      </FieldRow>
      {moving && user.family_id != null && <p className="field-hint">{t('adminMoveHint')}</p>}
      <div className="form-actions">
        <Button
          variant="primary"
          size="sm"
          icon="check"
          disabled={!changed || !familyId}
          busy={busy === `save-${user.id}`}
          onClick={save}
        >
          {moving ? t('adminMoveUser') : t('save')}
        </Button>
      </div>
      <SettingList>
        <SettingRow title={t('adminAppAdmin')} hint={t('adminAppAdminHint')}>
          <Switch
            checked={user.is_app_admin}
            label={t('adminAppAdmin')}
            disabled={busy != null || (!user.is_app_admin && user.disabled_at != null)}
            onChange={setAppAdmin}
          />
        </SettingRow>
        {!isSelf && (
          <SettingRow
            title={t('adminAccountAccess')}
            hint={
              user.disabled_at
                ? user.family_id
                  ? t('adminEnableHint')
                  : t('adminEnableNeedsFamily')
                : t('adminDisableHint')
            }
          >
            <Button
              variant={user.disabled_at ? 'secondary' : 'danger'}
              size="sm"
              disabled={user.disabled_at != null && user.family_id == null}
              busy={busy === `access-${user.id}`}
              onClick={toggleDisabled}
            >
              {user.disabled_at ? t('adminEnable') : t('adminDisable')}
            </Button>
          </SettingRow>
        )}
        {!isSelf && user.family_id != null && (
          <SettingRow title={t('adminRemoveFromFamily')} hint={t('adminRemoveFromFamilyHint')}>
            <Button
              variant="ghost"
              size="sm"
              icon="trash"
              busy={busy === `remove-${user.id}`}
              onClick={removeFromFamily}
            >
              {t('adminRemove')}
            </Button>
          </SettingRow>
        )}
      </SettingList>
    </div>
  )
}
