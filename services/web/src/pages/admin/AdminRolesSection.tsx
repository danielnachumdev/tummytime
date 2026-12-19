import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type AdminRole, type AdminRoleInput, type Permission } from '../../api'
import { Badge } from '../../components/Badge'
import { Button } from '../../components/Button'
import { TextField } from '../../components/Field'
import { List, ListRow } from '../../components/List'
import { Section } from '../../components/Section'
import { useConfirmDialog } from '../../hooks/useConfirmDialog'
import { permissionLabel, roleDescription, roleLabel } from './adminLabels'
import type { AdminSectionProps } from '../../hooks/useAdminConsole'
import './AdminRolesSection.css'

export function AdminRolesSection({ data, busy, run }: AdminSectionProps) {
  const { t, i18n } = useTranslation()
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  const familyRoles = data.roles.filter((role) => role.scope === 'membership')
  const appRoles = data.roles.filter((role) => role.scope === 'app')
  const tokenRoles = data.roles.filter((role) => role.scope === 'token')

  async function save(role: AdminRole | null, input: AdminRoleInput) {
    const ok = await run(
      role ? `role-${role.id}` : 'role-new',
      async () => {
        if (role) await api.admin.updateRole(role.id, input)
        else await api.admin.createRole(input)
      },
      t('adminRoleSaved', { name: input.name }),
    )
    if (ok) setEditing(null)
  }

  function remove(role: AdminRole) {
    void (async () => {
      const ok = await confirm({
        title: t('delete'),
        message: t('adminRoleDeleteConfirm', { name: role.name }),
        confirmLabel: t('delete'),
        danger: true,
      })
      if (!ok) return
      await run(
        `role-${role.id}`,
        async () => {
          await api.admin.deleteRole(role.id)
        },
        t('adminRoleDeleted', { name: role.name }),
      )
    })()
  }

  function renderRow(role: AdminRole) {
    const isEditing = editing === role.id
    return (
      <ListRow
        key={role.id}
        icon={role.scope === 'token' ? 'key' : role.scope === 'app' ? 'star' : 'user'}
        tone={role.is_system ? undefined : 'brand'}
        title={roleLabel(t, role.name)}
        meta={roleDescription(t, i18n, role)}
        trailing={
          role.is_system ? undefined : (
            <>
              <Button
                variant="ghost"
                size="sm"
                iconOnly
                icon="edit"
                aria-label={t('edit')}
                title={t('edit')}
                onClick={() => setEditing(isEditing ? null : role.id)}
              />
              <Button
                variant="ghost"
                size="sm"
                iconOnly
                icon="trash"
                aria-label={t('delete')}
                title={t('delete')}
                disabled={busy != null}
                onClick={() => remove(role)}
              />
            </>
          )
        }
      >
        <span className="admin-role-tags">
          <Badge variant="tag" tone={role.is_system ? undefined : 'brand'}>
            {role.scope === 'token'
              ? t('adminRoleTokenBadge')
              : role.scope === 'app'
                ? t('adminRoleAppBadge')
                : role.is_system
                  ? t('adminRoleSystemBadge')
                  : t('adminRoleCustomBadge')}
          </Badge>
          {(role.scope === 'membership' || role.scope === 'app') && (
            <Badge variant="tag">{t('adminRoleMembers', { n: role.member_count })}</Badge>
          )}
        </span>
        <ul className="admin-perm-chips" aria-label={t('adminPermissions')}>
          {role.permissions.map((code) => (
            <li key={code} dir="ltr">
              {code}
            </li>
          ))}
        </ul>
        {isEditing && (
          <RoleForm
            role={role}
            permissions={data.permissions}
            busy={busy === `role-${role.id}`}
            onCancel={() => setEditing(null)}
            onSubmit={(input) => void save(role, input)}
          />
        )}
      </ListRow>
    )
  }

  return (
    <>
      {confirmDialog}
      <Section
        title={t('adminRolesTitle')}
        icon="key"
        id="admin-roles"
        description={t('adminRolesHint')}
        action={
          editing !== 'new' && (
            <Button variant="secondary" size="sm" icon="plus" onClick={() => setEditing('new')}>
              {t('adminRoleNew')}
            </Button>
          )
        }
      >
        {editing === 'new' && (
          <RoleForm
            role={null}
            permissions={data.permissions}
            busy={busy === 'role-new'}
            onCancel={() => setEditing(null)}
            onSubmit={(input) => void save(null, input)}
          />
        )}
        <h3 className="admin-subheading">{t('adminFamilyRoles')}</h3>
        <List label={t('adminFamilyRoles')}>{familyRoles.map(renderRow)}</List>
        {appRoles.length > 0 && (
          <>
            <h3 className="admin-subheading">{t('adminAppRoles')}</h3>
            <p className="field-hint">{t('adminAppRolesHint')}</p>
            <List label={t('adminAppRoles')}>{appRoles.map(renderRow)}</List>
          </>
        )}
        <h3 className="admin-subheading">{t('adminTokenRoles')}</h3>
        <p className="field-hint">{t('adminTokenRolesHint')}</p>
        <List label={t('adminTokenRoles')}>{tokenRoles.map(renderRow)}</List>
      </Section>
    </>
  )
}

type RoleFormProps = {
  role: AdminRole | null
  permissions: Permission[]
  busy: boolean
  onSubmit: (input: AdminRoleInput) => void
  onCancel: () => void
}

function RoleForm({ role, permissions, busy, onSubmit, onCancel }: RoleFormProps) {
  const { t, i18n } = useTranslation()
  const [name, setName] = useState(role?.name ?? '')
  const [description, setDescription] = useState(role?.description ?? '')
  const [selected, setSelected] = useState<Set<string>>(new Set(role?.permissions ?? []))
  const assignable = permissions.filter((permission) => !permission.code.startsWith('app:'))

  function toggle(code: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(code)) next.delete(code)
      else next.add(code)
      return next
    })
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    onSubmit({
      name: name.trim().toLowerCase(),
      description: description.trim(),
      permissions: [...selected].sort(),
    })
  }

  return (
    <form className="form admin-role-form" onSubmit={submit}>
      <TextField
        label={t('adminRoleName')}
        value={name}
        onChange={(e) => setName(e.target.value)}
        hint={t('adminRoleNameHint')}
        dir="ltr"
        autoComplete="off"
        required
        minLength={2}
        maxLength={32}
        pattern="[a-zA-Z][a-zA-Z0-9_\-]{1,31}"
      />
      <TextField
        label={t('adminRoleDescription')}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        maxLength={255}
      />
      <fieldset className="admin-perm-picker">
        <legend className="field-label">{t('adminPermissions')}</legend>
        {assignable.map((permission) => (
          <label key={permission.code} className="admin-perm-option">
            <input
              type="checkbox"
              checked={selected.has(permission.code)}
              onChange={() => toggle(permission.code)}
            />
            <span className="admin-perm-text">
              <span>{permissionLabel(t, i18n, permission)}</span>
              <code dir="ltr">{permission.code}</code>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="form-actions">
        <Button variant="primary" type="submit" icon="check" busy={busy}>
          {role ? t('save') : t('adminRoleCreate')}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          {t('cancel')}
        </Button>
      </div>
    </form>
  )
}
