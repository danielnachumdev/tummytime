import type { i18n as I18n, TFunction } from 'i18next'
import type { AdminRole, Permission } from '../../api'
import { tokenRoleDescription } from '../../lib/tokenRoles'

export function roleLabel(t: TFunction, name: string | null | undefined): string {
  if (!name) return t('adminNoRole')
  if (name === 'parent') return t('adminRoleParent')
  if (name === 'app_admin') return t('adminRoleAppAdmin')
  return name
}

/** Localized permission explanation; falls back to the API catalog text. */
export function permissionLabel(t: TFunction, i18n: I18n, permission: Permission): string {
  const key = `perm_${permission.code.replace(/[^a-z0-9]/gi, '_')}`
  return i18n.exists(key) ? t(key) : permission.description || permission.code
}

export function roleDescription(t: TFunction, i18n: I18n, role: AdminRole): string {
  if (!role.is_system) return role.description.trim() || t('adminRoleNoDescription')
  return tokenRoleDescription(t, i18n, role.name, role.description)
}

export function membershipRoles(roles: AdminRole[]): AdminRole[] {
  return roles.filter((role) => role.scope === 'membership')
}
